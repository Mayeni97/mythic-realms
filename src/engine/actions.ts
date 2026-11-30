// Player actions: summonCreature, evolveCreature, fuseCreatures, attack, castSpell, setTrap,
// respondToTrap, equip, respondToRevive, playEnvironment, upgradeEnvironment, endTurn. Each validates the move, then returns a NEW state
// (the input is never changed).
// Card effects fire from here: onSummon after summoning, evolving or fusing, onDeath
// when an attack destroys a creature, onCast when a spell is cast, and
// startOfTurn when the next turn begins.
//
// Traps: when an attack is declared, or a creature is summoned, evolved or fused, the
// enemy's armed matching traps are offered. The match then pauses with a
// pendingTrap, and only respondToTrap is allowed until the defender chooses one
// trap to fire, or none. A paused attack finishes after that choice.
//
// Revive: a spell with a "choose" revive pauses the match the same way, with a
// pendingRevive, until the caster sends respondToRevive with a creature card.
//
// Environments: each player has one environment slot. Its aura boosts the
// owner's creatures of the same element (see stats.ts). When it enters, those
// creatures gain its HP and defense bonus at once; when it leaves, their HP and
// defense are capped at the new, lower maximum.

import { STARTER_CARDS, isFusion } from './cards'
import { applyDamage } from './damage'
import {
  answerReviveChoice,
  armedTraps,
  castSpellEffects,
  damagePlayer,
  finishReviveChoice,
  fireEnvironmentStartOfTurn,
  fireTrap,
  fireTrigger,
  resolveDeaths,
  spellHasTarget,
} from './effects'
import { MAX_EQUIPMENT, attackOf, maxDefenseOf, maxHpOf } from './stats'
import { availableMana, opponentOf, passTurn, spendMana } from './turn'
import type {
  Action,
  ActionResult,
  AttackTarget,
  Card,
  CardInstance,
  CreatureOnBoard,
  EngineError,
  ErrorCode,
  MatchState,
  PlayerIndex,
  PlayerState,
  TrapTrigger,
} from './types'

// ---------- Small helpers ----------

function error(code: ErrorCode, message: string): EngineError {
  return { code, message }
}

function fail(err: EngineError): ActionResult {
  return { ok: false, error: err }
}

/**
 * Every successful action ends here. A "choose" revive set during the action
 * gets its options now, once everything else has resolved; if nothing can come
 * back, the choice is dropped. So the match never waits on a choice with
 * nothing to pick, whatever cards it was built with.
 */
function success(draft: MatchState): ActionResult {
  finishReviveChoice(draft)
  return { ok: true, state: draft }
}

/** Copy the state for an action to change. The effect log only holds this action's effects. */
function startDraft(state: MatchState): MatchState {
  const draft = structuredClone(state)
  draft.effectLog = []
  return draft
}

function findCreature(player: PlayerState, uid: number): CreatureOnBoard | undefined {
  return player.creatures.find((c) => c.uid === uid)
}

function gameOverError(state: MatchState): EngineError | null {
  return state.phase === 'gameOver' ? error('GAME_OVER', 'The match is already over.') : null
}

/** Stops every normal action: the match is over, or a trap choice must be answered first. */
function busyError(state: MatchState): EngineError | null {
  const over = gameOverError(state)
  if (over) return over
  if (state.pendingTrap) return error('TRAP_CHOICE_PENDING', 'Waiting for a trap choice.')
  if (state.pendingRevive) return error('REVIVE_CHOICE_PENDING', 'Waiting for a creature to revive.')
  return null
}

/**
 * Offer the defender's armed traps for this trigger. If any match, pause the
 * match with a pendingTrap and return true; otherwise return false.
 */
function offerTraps(
  draft: MatchState,
  trigger: TrapTrigger,
  triggeringUid: number,
  attack: { attackerUid: number; target: AttackTarget } | null,
): boolean {
  if (draft.phase === 'gameOver') return false
  const defender: PlayerIndex = opponentOf(draft.activePlayer)
  const matching = armedTraps(draft, defender, trigger)
  if (matching.length === 0) return false
  draft.pendingTrap = { defender, trigger, trapUids: matching.map((t) => t.uid), triggeringUid, attack }
  return true
}

// ---------- Summon ----------

export function validateSummon(state: MatchState, cardUid: number): EngineError | null {
  const over = busyError(state)
  if (over) return over

  const player = state.players[state.activePlayer]
  const instance = player.hand.find((c) => c.uid === cardUid)
  if (!instance) return error('CARD_NOT_IN_HAND', `Card ${cardUid} is not in your hand.`)

  const { card } = instance
  if (card.type !== 'creature') return error('NOT_A_CREATURE', `${card.name} is not a creature.`)
  if (isFusion(card)) return error('FUSION_ONLY', `${card.name} can only be played by fusing, not summoned.`)
  if (availableMana(player) < card.cost) {
    return error(
      'NOT_ENOUGH_MANA',
      `${card.name} costs ${card.cost} mana but you have ${availableMana(player)}.`,
    )
  }
  if (player.creatures.length >= state.settings.maxCreatures) {
    return error('BOARD_FULL', `You already have ${state.settings.maxCreatures} creatures.`)
  }
  return null
}

export function summonCreature(state: MatchState, cardUid: number): ActionResult {
  const err = validateSummon(state, cardUid)
  if (err) return fail(err)

  const draft = startDraft(state)
  const player = draft.players[draft.activePlayer]
  const handIndex = player.hand.findIndex((c) => c.uid === cardUid)
  const [instance] = player.hand.splice(handIndex, 1)

  spendMana(player, instance.card.cost)
  const creature: CreatureOnBoard = {
    ...instance,
    currentHp: 0,
    currentDefense: 0,
    summonedThisTurn: true,
    exhausted: false,
    hasAttackedThisTurn: false,
    equipment: [],
  }
  // Full HP and defense, counting the aura of its owner's environment.
  creature.currentHp = maxHpOf(creature, player.environment)
  creature.currentDefense = maxDefenseOf(creature, player.environment)
  player.creatures.push(creature)
  fireTrigger(draft, 'onSummon', draft.activePlayer, [instance.uid])
  // Offered even if its own onSummon effect destroyed it: the summon still happened.
  offerTraps(draft, 'onEnemySummon', instance.uid, null)
  return success(draft)
}

// ---------- Evolve ----------

/**
 * What evolving costs: only the difference between the evolved card and its
 * earlier form (spec section 7). Never below 0.
 */
export function evolveCost(evolved: Card, earlier: Card): number {
  return Math.max(0, evolved.cost - earlier.cost)
}

export function validateEvolve(state: MatchState, cardUid: number, targetUid: number): EngineError | null {
  const over = busyError(state)
  if (over) return over

  const player = state.players[state.activePlayer]
  const instance = player.hand.find((c) => c.uid === cardUid)
  if (!instance) return error('CARD_NOT_IN_HAND', `Card ${cardUid} is not in your hand.`)

  const { card } = instance
  if (card.type !== 'creature') return error('NOT_A_CREATURE', `${card.name} is not a creature.`)
  if (card.evolvesFrom === '') return error('NOT_AN_EVOLUTION', `${card.name} does not evolve from anything.`)

  const target = findCreature(player, targetUid)
  if (!target) return error('TARGET_NOT_FOUND', `You have no creature ${targetUid}.`)
  if (target.card.id !== card.evolvesFrom) {
    return error('WRONG_EARLIER_FORM', `${card.name} cannot evolve from ${target.card.name}.`)
  }

  const cost = evolveCost(card, target.card)
  if (availableMana(player) < cost) {
    return error(
      'NOT_ENOUGH_MANA',
      `Evolving into ${card.name} costs ${cost} mana but you have ${availableMana(player)}.`,
    )
  }
  return null
}

/**
 * Evolve a creature: the evolved card takes the same board slot, the earlier
 * form's card goes to the graveyard, and the new creature starts at full HP
 * and defense (including the bonuses of the equipment it keeps). It counts as new, so it can't attack this turn unless it has Charge.
 */
export function evolveCreature(state: MatchState, cardUid: number, targetUid: number): ActionResult {
  const err = validateEvolve(state, cardUid, targetUid)
  if (err) return fail(err)

  const draft = startDraft(state)
  const player = draft.players[draft.activePlayer]
  const handIndex = player.hand.findIndex((c) => c.uid === cardUid)
  const [instance] = player.hand.splice(handIndex, 1)
  const slot = player.creatures.findIndex((c) => c.uid === targetUid)
  const earlier = player.creatures[slot]

  spendMana(player, evolveCost(instance.card, earlier.card))
  const evolved: CreatureOnBoard = {
    ...instance,
    currentHp: 0,
    currentDefense: 0,
    summonedThisTurn: true,
    exhausted: false,
    hasAttackedThisTurn: false,
    // Spec section 7: equipment stays attached through evolution.
    equipment: earlier.equipment,
  }
  // Full HP and defense, counting the bonuses of the equipment it keeps and its owner's environment.
  evolved.currentHp = maxHpOf(evolved, player.environment)
  evolved.currentDefense = maxDefenseOf(evolved, player.environment)
  player.creatures[slot] = evolved
  player.graveyard.push({ uid: earlier.uid, card: earlier.card })
  // Entering the board by evolving counts as being summoned, for its own effects and for enemy traps.
  fireTrigger(draft, 'onSummon', draft.activePlayer, [instance.uid])
  // Offered even if its own onSummon effect destroyed it: the summon still happened.
  offerTraps(draft, 'onEnemySummon', instance.uid, null)
  return success(draft)
}

// ---------- Fuse ----------

/** A card's name for messages. Falls back to the id for cards that aren't in cards.json (test cards). */
function nameOf(id: string): string {
  return STARTER_CARDS.find((c) => c.id === id)?.name ?? id
}

/**
 * Every pair of creatures on this player's board that could be fused into
 * `card`, as [first material uid, second material uid] in fusionOf order.
 * Empty for a card that is not a fusion card.
 */
export function fusionPairs(player: PlayerState, card: Card): [number, number][] {
  if (!isFusion(card)) return []
  const [firstId, secondId] = card.fusionOf
  const firsts = player.creatures.filter((c) => c.card.id === firstId)
  const seconds = player.creatures.filter((c) => c.card.id === secondId)
  return firsts.flatMap((a) => seconds.filter((b) => b.uid !== a.uid).map((b): [number, number] => [a.uid, b.uid]))
}

/** The names of the fusion card's materials that are not on this player's board yet. */
export function missingMaterials(player: PlayerState, card: Card): string[] {
  const left = [...player.creatures]
  const missing: string[] = []
  for (const id of card.fusionOf) {
    const index = left.findIndex((c) => c.card.id === id)
    if (index === -1) missing.push(nameOf(id))
    else left.splice(index, 1)
  }
  return missing
}

export function validateFuse(state: MatchState, cardUid: number, materialUids: readonly number[]): EngineError | null {
  const over = busyError(state)
  if (over) return over

  const player = state.players[state.activePlayer]
  const instance = player.hand.find((c) => c.uid === cardUid)
  if (!instance) return error('CARD_NOT_IN_HAND', `Card ${cardUid} is not in your hand.`)

  const { card } = instance
  if (card.type !== 'creature' || !isFusion(card)) return error('NOT_A_FUSION', `${card.name} is not a fusion card.`)

  const missing = missingMaterials(player, card)
  if (missing.length > 0) {
    return error(
      'MISSING_MATERIALS',
      `${card.name} needs ${card.fusionOf.map(nameOf).join(' and ')} on your board. Missing: ${missing.join(' and ')}.`,
    )
  }

  if (materialUids.length !== 2 || materialUids[0] === materialUids[1]) {
    return error('WRONG_MATERIAL', `${card.name} needs two different creatures to fuse.`)
  }
  for (const [index, uid] of materialUids.entries()) {
    const material = findCreature(player, uid)
    if (!material) return error('TARGET_NOT_FOUND', `You have no creature ${uid}.`)
    if (material.card.id !== card.fusionOf[index]) {
      return error(
        'WRONG_MATERIAL',
        `${card.name} needs ${nameOf(card.fusionOf[index])} there, not ${material.card.name}.`,
      )
    }
  }

  if (availableMana(player) < card.cost) {
    return error(
      'NOT_ENOUGH_MANA',
      `Fusing into ${card.name} costs ${card.cost} mana but you have ${availableMana(player)}.`,
    )
  }
  return null
}

/**
 * Fuse two creatures: pay the fusion card's full cost, and the fusion creature
 * takes the first material's slot. Both materials go to the graveyard, then any
 * equipment they had. They are not destroyed, so no onDeath effects fire
 * (theirs or their equipment's). The fusion starts at full HP and defense and
 * counts as new, so it can't attack this turn unless it has Charge. Like
 * summoning, it fires its onSummon effects and offers the enemy's summon traps.
 */
export function fuseCreatures(state: MatchState, cardUid: number, materialUids: readonly [number, number]): ActionResult {
  const err = validateFuse(state, cardUid, materialUids)
  if (err) return fail(err)

  const draft = startDraft(state)
  const player = draft.players[draft.activePlayer]
  const handIndex = player.hand.findIndex((c) => c.uid === cardUid)
  const [instance] = player.hand.splice(handIndex, 1)
  const [firstUid, secondUid] = materialUids
  const slot = player.creatures.findIndex((c) => c.uid === firstUid)
  const first = player.creatures[slot]
  const second = findCreature(player, secondUid)!

  spendMana(player, instance.card.cost)
  const fused: CreatureOnBoard = {
    ...instance,
    currentHp: 0,
    currentDefense: 0,
    summonedThisTurn: true,
    exhausted: false,
    hasAttackedThisTurn: false,
    equipment: [],
  }
  // Full HP and defense, counting the aura of its owner's environment.
  fused.currentHp = maxHpOf(fused, player.environment)
  fused.currentDefense = maxDefenseOf(fused, player.environment)
  player.creatures[slot] = fused
  player.creatures = player.creatures.filter((c) => c.uid !== secondUid)
  player.graveyard.push(
    { uid: first.uid, card: first.card },
    { uid: second.uid, card: second.card },
    ...first.equipment,
    ...second.equipment,
  )
  fireTrigger(draft, 'onSummon', draft.activePlayer, [instance.uid])
  // Offered even if its own onSummon effect destroyed it: the summon still happened.
  offerTraps(draft, 'onEnemySummon', instance.uid, null)
  return success(draft)
}

// ---------- Attack ----------

function canAttackError(attacker: CreatureOnBoard): EngineError | null {
  const name = attacker.card.name
  if (attacker.summonedThisTurn && !attacker.card.keywords.includes('Charge')) {
    return error('SUMMONING_SICKNESS', `${name} was summoned this turn and has no Charge.`)
  }
  if (attacker.exhausted) return error('EXHAUSTED', `${name} is exhausted.`)
  if (attacker.hasAttackedThisTurn) return error('ALREADY_ATTACKED', `${name} already attacked this turn.`)
  return null
}

function hasKeyword(creature: CreatureOnBoard, keyword: 'Guard' | 'Flying'): boolean {
  return creature.card.keywords.includes(keyword)
}

/**
 * Guard and Flying rules. Returns the creatures the attacker is forced to pick
 * from, or null if it may target anything (the player or any creature).
 *   - A Flying attacker is only blocked by creatures with both Guard and Flying.
 *   - Any other attacker is blocked by every Guard creature.
 */
function forcedTargets(attacker: CreatureOnBoard, defender: PlayerState): CreatureOnBoard[] | null {
  const guards = defender.creatures.filter((c) => hasKeyword(c, 'Guard'))
  const blockers = hasKeyword(attacker, 'Flying') ? guards.filter((c) => hasKeyword(c, 'Flying')) : guards
  return blockers.length > 0 ? blockers : null
}

function guardError(attacker: CreatureOnBoard, defender: PlayerState, target: AttackTarget): EngineError | null {
  const forced = forcedTargets(attacker, defender)
  if (!forced) return null
  if (target.kind === 'creature' && forced.some((c) => c.uid === target.uid)) return null
  const which = hasKeyword(attacker, 'Flying') ? 'a Flying Guard creature' : 'a Guard creature'
  return error('MUST_TARGET_GUARD', `You must attack ${which} first.`)
}

export function validateAttack(
  state: MatchState,
  attackerUid: number,
  target: AttackTarget,
): EngineError | null {
  const over = busyError(state)
  if (over) return over

  const attacker = findCreature(state.players[state.activePlayer], attackerUid)
  if (!attacker) return error('ATTACKER_NOT_FOUND', `You have no creature ${attackerUid}.`)

  const attackerErr = canAttackError(attacker)
  if (attackerErr) return attackerErr

  const defender = state.players[opponentOf(state.activePlayer)]
  if (target.kind === 'creature' && !findCreature(defender, target.uid)) {
    return error('TARGET_NOT_FOUND', `The opponent has no creature ${target.uid}.`)
  }
  return guardError(attacker, defender, target)
}

/** Attack damage: defense soaks it first (spec damage rule). Destroyed creatures are handled by resolveDeaths. */
function damageCreature(draft: MatchState, target: CreatureOnBoard, amount: number): void {
  const result = applyDamage(
    { hp: target.currentHp, defense: target.currentDefense },
    amount,
    draft.settings.damageMode,
  )
  target.currentHp = result.hp
  target.currentDefense = result.defense
}

/**
 * Deal an attack's damage. A trap may have destroyed the attacker or the
 * creature it was attacking first; then there is nothing left to hit.
 * The attacker must still be the body that declared the attack: declaring it
 * set hasAttackedThisTurn, and a creature revived since then comes back fresh
 * (with it cleared), so a destroyed and revived attacker deals no damage.
 */
function finishAttack(draft: MatchState, attackerUid: number, target: AttackTarget): void {
  const attacker = findCreature(draft.players[draft.activePlayer], attackerUid)
  if (!attacker || !attacker.hasAttackedThisTurn || draft.phase === 'gameOver') return
  const defenderIndex = opponentOf(draft.activePlayer)
  // Printed attack plus equipment bonuses plus its owner's environment aura.
  const amount = attackOf(attacker, draft.players[draft.activePlayer].environment)

  if (target.kind === 'player') {
    damagePlayer(draft, defenderIndex, amount)
  } else {
    const victim = findCreature(draft.players[defenderIndex], target.uid)
    if (!victim) return
    damageCreature(draft, victim, amount)
    resolveDeaths(draft)
  }
}

export function attack(state: MatchState, attackerUid: number, target: AttackTarget): ActionResult {
  const err = validateAttack(state, attackerUid, target)
  if (err) return fail(err)

  const draft = startDraft(state)
  // Declaring the attack uses it up, even if a trap stops it.
  findCreature(draft.players[draft.activePlayer], attackerUid)!.hasAttackedThisTurn = true

  // The defender's onEnemyAttack traps get a chance before any damage.
  if (offerTraps(draft, 'onEnemyAttack', attackerUid, { attackerUid, target })) return success(draft)
  finishAttack(draft, attackerUid, target)
  return success(draft)
}

// ---------- Cast a spell ----------

export function validateCastSpell(state: MatchState, cardUid: number): EngineError | null {
  const over = busyError(state)
  if (over) return over

  const player = state.players[state.activePlayer]
  const instance = player.hand.find((c) => c.uid === cardUid)
  if (!instance) return error('CARD_NOT_IN_HAND', `Card ${cardUid} is not in your hand.`)

  const { card } = instance
  if (card.type !== 'spell') return error('NOT_A_SPELL', `${card.name} is not a spell.`)
  if (availableMana(player) < card.cost) {
    return error('NOT_ENOUGH_MANA', `${card.name} costs ${card.cost} mana but you have ${availableMana(player)}.`)
  }
  if (!spellHasTarget(state, card, state.activePlayer)) {
    return error('NO_VALID_TARGET', `${card.name} has nothing to target right now.`)
  }
  return null
}

/**
 * Cast a spell: pay its cost, take it out of the hand, resolve its effects in
 * order, then put it in its owner's graveyard. Spells never take a board slot.
 */
export function castSpell(state: MatchState, cardUid: number): ActionResult {
  const err = validateCastSpell(state, cardUid)
  if (err) return fail(err)

  const draft = startDraft(state)
  const owner = draft.activePlayer
  const player = draft.players[owner]
  const handIndex = player.hand.findIndex((c) => c.uid === cardUid)
  const [instance] = player.hand.splice(handIndex, 1)

  spendMana(player, instance.card.cost)
  castSpellEffects(draft, owner, instance)
  player.graveyard.push(instance)
  // A "choose" revive gets its options in success(), once everything else has resolved.
  return success(draft)
}

// ---------- Traps ----------

export function validateSetTrap(state: MatchState, cardUid: number): EngineError | null {
  const over = busyError(state)
  if (over) return over

  const player = state.players[state.activePlayer]
  const instance = player.hand.find((c) => c.uid === cardUid)
  if (!instance) return error('CARD_NOT_IN_HAND', `Card ${cardUid} is not in your hand.`)

  const { card } = instance
  if (card.type !== 'trap') return error('NOT_A_TRAP', `${card.name} is not a trap.`)
  if (availableMana(player) < card.cost) {
    return error('NOT_ENOUGH_MANA', `${card.name} costs ${card.cost} mana but you have ${availableMana(player)}.`)
  }
  if (player.traps.length >= state.settings.maxTraps) {
    return error('TRAP_SLOTS_FULL', `All ${state.settings.maxTraps} trap slots are full.`)
  }
  return null
}

/** Set a trap: pay its cost and place it face down in a free trap slot. It is armed from the next turn. */
export function setTrap(state: MatchState, cardUid: number): ActionResult {
  const err = validateSetTrap(state, cardUid)
  if (err) return fail(err)

  const draft = startDraft(state)
  const player = draft.players[draft.activePlayer]
  const handIndex = player.hand.findIndex((c) => c.uid === cardUid)
  const [instance] = player.hand.splice(handIndex, 1)

  spendMana(player, instance.card.cost)
  player.traps.push({ ...instance, setOnTurn: draft.turn })
  return success(draft)
}

export function validateRespondToTrap(state: MatchState, trapUid: number | null): EngineError | null {
  // A revive choice is waiting instead: say so, as every other action does.
  if (state.pendingRevive) return error('REVIVE_CHOICE_PENDING', 'Waiting for a creature to revive.')
  const pending = state.pendingTrap
  if (!pending) return error('NO_TRAP_CHOICE', 'There is no trap choice to answer.')
  if (trapUid !== null && !pending.trapUids.includes(trapUid)) {
    return error('TRAP_NOT_MATCHING', `Trap ${trapUid} cannot fire now.`)
  }
  return null
}

/**
 * The defender answers a trap choice: fire one matching trap, or none (null).
 * Unused traps stay face down. A paused attack then finishes, unless the trap
 * cancelled it or the match ended.
 */
export function respondToTrap(state: MatchState, trapUid: number | null): ActionResult {
  const err = validateRespondToTrap(state, trapUid)
  if (err) return fail(err)

  const draft = startDraft(state)
  const pending = draft.pendingTrap!
  draft.pendingTrap = null

  let cancelled = false
  if (trapUid !== null) {
    cancelled = fireTrap(draft, pending.defender, trapUid, pending.trigger, pending.triggeringUid).cancelled
  }
  if (pending.attack && !cancelled) finishAttack(draft, pending.attack.attackerUid, pending.attack.target)
  return success(draft)
}

// ---------- Equipment ----------

export function validateEquip(state: MatchState, cardUid: number, targetUid: number): EngineError | null {
  const over = busyError(state)
  if (over) return over

  const player = state.players[state.activePlayer]
  const instance = player.hand.find((c) => c.uid === cardUid)
  if (!instance) return error('CARD_NOT_IN_HAND', `Card ${cardUid} is not in your hand.`)

  const { card } = instance
  if (card.type !== 'equipment') return error('NOT_EQUIPMENT', `${card.name} is not equipment.`)
  const target = findCreature(player, targetUid)
  if (!target) return error('TARGET_NOT_FOUND', `You have no creature ${targetUid}.`)
  if (target.equipment.length >= MAX_EQUIPMENT) {
    return error('EQUIPMENT_FULL', `${target.card.name} already holds ${MAX_EQUIPMENT} equipment.`)
  }
  if (availableMana(player) < card.cost) {
    return error('NOT_ENOUGH_MANA', `${card.name} costs ${card.cost} mana but you have ${availableMana(player)}.`)
  }
  return null
}

/**
 * Attach equipment from the hand to one of your creatures. Its HP and defense
 * bonuses are added straight away, so they work this turn.
 */
export function equip(state: MatchState, cardUid: number, targetUid: number): ActionResult {
  const err = validateEquip(state, cardUid, targetUid)
  if (err) return fail(err)

  const draft = startDraft(state)
  const player = draft.players[draft.activePlayer]
  const handIndex = player.hand.findIndex((c) => c.uid === cardUid)
  const [instance] = player.hand.splice(handIndex, 1)
  const target = findCreature(player, targetUid)!

  spendMana(player, instance.card.cost)
  target.equipment.push(instance)
  target.currentHp += instance.card.hpBonus ?? 0
  target.currentDefense += instance.card.defenseBonus ?? 0
  return success(draft)
}

// ---------- Revive choice ----------

export function validateRespondToRevive(state: MatchState, cardUid: number): EngineError | null {
  const pending = state.pendingRevive
  if (!pending) {
    // A trap choice is waiting instead: say so, as every other action does.
    if (state.pendingTrap) return error('TRAP_CHOICE_PENDING', 'Waiting for a trap choice.')
    return error('NO_REVIVE_CHOICE', 'There is no revive choice to answer.')
  }
  // When both are waiting, the revive is answered first (even with a trap choice behind it).
  if (!pending.optionUids.includes(cardUid)) {
    return error('NOT_A_REVIVE_OPTION', `Card ${cardUid} cannot be revived now.`)
  }
  return null
}

/** The caster picks which creature card comes back from their graveyard. */
export function respondToRevive(state: MatchState, cardUid: number): ActionResult {
  const err = validateRespondToRevive(state, cardUid)
  if (err) return fail(err)

  const draft = startDraft(state)
  answerReviveChoice(draft, cardUid)
  return success(draft)
}

// ---------- Environments ----------

/**
 * Take the player's environment out of play and into their graveyard. Its aura
 * stops: every creature's HP and defense are capped at the new maximum, and any
 * creature left at 0 HP is destroyed (with its onDeath effects).
 */
function removeEnvironment(draft: MatchState, owner: PlayerIndex): void {
  const player = draft.players[owner]
  const old = player.environment
  if (!old) return
  player.environment = null
  player.graveyard.push(old)
  for (const creature of player.creatures) {
    creature.currentHp = Math.min(creature.currentHp, maxHpOf(creature, null))
    creature.currentDefense = Math.min(creature.currentDefense, maxDefenseOf(creature, null))
  }
  resolveDeaths(draft)
}

/** Put an environment in the empty slot. Matching creatures gain its HP and defense bonus straight away. */
function placeEnvironment(player: PlayerState, environment: CardInstance): void {
  player.environment = environment
  for (const creature of player.creatures.filter((c) => c.card.element === environment.card.element)) {
    creature.currentHp += environment.card.hpBonus ?? 0
    creature.currentDefense += environment.card.defenseBonus ?? 0
  }
}

/** Shared checks for play and upgrade: nothing is pending, and the card is an environment in your hand. */
function environmentCardError(state: MatchState, cardUid: number): EngineError | null {
  const over = busyError(state)
  if (over) return over
  const instance = state.players[state.activePlayer].hand.find((c) => c.uid === cardUid)
  if (!instance) return error('CARD_NOT_IN_HAND', `Card ${cardUid} is not in your hand.`)
  if (instance.card.type !== 'environment') return error('NOT_AN_ENVIRONMENT', `${instance.card.name} is not an environment.`)
  return null
}

function manaError(state: MatchState, name: string, cost: number, verb: string): EngineError | null {
  const mana = availableMana(state.players[state.activePlayer])
  return mana < cost ? error('NOT_ENOUGH_MANA', `${verb} ${name} costs ${cost} mana but you have ${mana}.`) : null
}

export function validatePlayEnvironment(state: MatchState, cardUid: number): EngineError | null {
  const err = environmentCardError(state, cardUid)
  if (err) return err
  const { card } = state.players[state.activePlayer].hand.find((c) => c.uid === cardUid)!
  return manaError(state, card.name, card.cost, 'Playing')
}

/** Shared by play and upgrade: take the card from the hand, pay, swap out the old environment, place the new one. */
function putEnvironmentInPlay(state: MatchState, cardUid: number, cost: number): ActionResult {
  const draft = startDraft(state)
  const owner = draft.activePlayer
  const player = draft.players[owner]
  const handIndex = player.hand.findIndex((c) => c.uid === cardUid)
  const [instance] = player.hand.splice(handIndex, 1)

  spendMana(player, cost)
  // The old one leaves first, so its bonuses are gone before the new aura is added.
  removeEnvironment(draft, owner)
  placeEnvironment(player, instance)
  return success(draft)
}

/**
 * Play an environment at full cost into your environment slot. If the slot
 * already holds one, the old environment goes to your graveyard.
 */
export function playEnvironment(state: MatchState, cardUid: number): ActionResult {
  const err = validatePlayEnvironment(state, cardUid)
  if (err) return fail(err)
  const { card } = state.players[state.activePlayer].hand.find((c) => c.uid === cardUid)!
  return putEnvironmentInPlay(state, cardUid, card.cost)
}

/** What upgrading costs: only the difference from the earlier form. Never below 0. */
export function upgradeCost(upgraded: Card, earlier: Card): number {
  return Math.max(0, upgraded.cost - earlier.cost)
}

export function validateUpgradeEnvironment(state: MatchState, cardUid: number): EngineError | null {
  const err = environmentCardError(state, cardUid)
  if (err) return err
  const player = state.players[state.activePlayer]
  const { card } = player.hand.find((c) => c.uid === cardUid)!
  if (!card.upgradesFrom) return error('NOT_AN_UPGRADE', `${card.name} does not upgrade from anything.`)
  const current = player.environment
  if (current?.card.id !== card.upgradesFrom) {
    return error('NO_EARLIER_ENVIRONMENT', `${card.name} can only upgrade the environment it upgrades from.`)
  }
  return manaError(state, card.name, upgradeCost(card, current.card), 'Upgrading into')
}

/**
 * Upgrade the environment in your slot: pay only the cost difference. The
 * earlier form goes to your graveyard and the upgraded card takes its place.
 */
export function upgradeEnvironment(state: MatchState, cardUid: number): ActionResult {
  const err = validateUpgradeEnvironment(state, cardUid)
  if (err) return fail(err)
  const player = state.players[state.activePlayer]
  const { card } = player.hand.find((c) => c.uid === cardUid)!
  return putEnvironmentInPlay(state, cardUid, upgradeCost(card, player.environment!.card))
}

// ---------- End turn ----------

export function endTurn(state: MatchState): ActionResult {
  const over = busyError(state)
  if (over) return fail(over)

  const draft = startDraft(state)
  passTurn(draft)
  // The new active player's creatures fire their startOfTurn effects, in board order.
  const active = draft.players[draft.activePlayer]
  fireTrigger(draft, 'startOfTurn', draft.activePlayer, active.creatures.map((c) => c.uid))
  // Then their environment, if they have one.
  fireEnvironmentStartOfTurn(draft, draft.activePlayer)
  return success(draft)
}

// ---------- Single entry point ----------

/** Apply any Action. Handy for the UI and the CPU, which work with Action objects. */
export function applyAction(state: MatchState, action: Action): ActionResult {
  switch (action.type) {
    case 'summon':
      return summonCreature(state, action.cardUid)
    case 'evolve':
      return evolveCreature(state, action.cardUid, action.targetUid)
    case 'fuse':
      return fuseCreatures(state, action.cardUid, action.materialUids)
    case 'attack':
      return attack(state, action.attackerUid, action.target)
    case 'castSpell':
      return castSpell(state, action.cardUid)
    case 'setTrap':
      return setTrap(state, action.cardUid)
    case 'respondToTrap':
      return respondToTrap(state, action.trapUid)
    case 'equip':
      return equip(state, action.cardUid, action.targetUid)
    case 'respondToRevive':
      return respondToRevive(state, action.cardUid)
    case 'playEnvironment':
      return playEnvironment(state, action.cardUid)
    case 'upgradeEnvironment':
      return upgradeEnvironment(state, action.cardUid)
    case 'endTurn':
      return endTurn(state)
  }
}
