// Player actions: summonCreature, evolveCreature, attack, castSpell, endTurn.
// Each validates the move, then returns a NEW state (the input is never changed).
// Card effects fire from here: onSummon after summoning or evolving, onDeath
// when an attack destroys a creature, onCast when a spell is cast, and
// startOfTurn when the next turn begins.

import { applyDamage } from './damage'
import { castSpellEffects, damagePlayer, fireTrigger, resolveDeaths, spellHasTarget } from './effects'
import { availableMana, opponentOf, passTurn, spendMana } from './turn'
import type {
  Action,
  ActionResult,
  AttackTarget,
  Card,
  CreatureOnBoard,
  EngineError,
  ErrorCode,
  MatchState,
  PlayerState,
} from './types'

// ---------- Small helpers ----------

function error(code: ErrorCode, message: string): EngineError {
  return { code, message }
}

function fail(err: EngineError): ActionResult {
  return { ok: false, error: err }
}

function success(state: MatchState): ActionResult {
  return { ok: true, state }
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

// ---------- Summon ----------

export function validateSummon(state: MatchState, cardUid: number): EngineError | null {
  const over = gameOverError(state)
  if (over) return over

  const player = state.players[state.activePlayer]
  const instance = player.hand.find((c) => c.uid === cardUid)
  if (!instance) return error('CARD_NOT_IN_HAND', `Card ${cardUid} is not in your hand.`)

  const { card } = instance
  if (card.type !== 'creature') return error('NOT_A_CREATURE', `${card.name} is not a creature.`)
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
  player.creatures.push({
    ...instance,
    currentHp: instance.card.hp ?? 0,
    currentDefense: instance.card.defense ?? 0,
    summonedThisTurn: true,
    exhausted: false,
    hasAttackedThisTurn: false,
    equipment: [],
  })
  fireTrigger(draft, 'onSummon', draft.activePlayer, [instance.uid])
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
  const over = gameOverError(state)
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
 * and defense. It counts as new, so it can't attack this turn unless it has Charge.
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
  player.creatures[slot] = {
    ...instance,
    currentHp: instance.card.hp ?? 0,
    currentDefense: instance.card.defense ?? 0,
    summonedThisTurn: true,
    exhausted: false,
    hasAttackedThisTurn: false,
    // Spec section 7: equipment stays attached through evolution.
    equipment: earlier.equipment,
  }
  player.graveyard.push({ uid: earlier.uid, card: earlier.card })
  // Entering the board by evolving counts as being summoned.
  fireTrigger(draft, 'onSummon', draft.activePlayer, [instance.uid])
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
  const over = gameOverError(state)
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

export function attack(state: MatchState, attackerUid: number, target: AttackTarget): ActionResult {
  const err = validateAttack(state, attackerUid, target)
  if (err) return fail(err)

  const draft = startDraft(state)
  const defenderIndex = opponentOf(draft.activePlayer)
  const attacker = findCreature(draft.players[draft.activePlayer], attackerUid)!
  const amount = attacker.card.attack ?? 0
  attacker.hasAttackedThisTurn = true

  if (target.kind === 'player') {
    damagePlayer(draft, defenderIndex, amount)
  } else {
    const defender = draft.players[defenderIndex]
    damageCreature(draft, findCreature(defender, target.uid)!, amount)
    resolveDeaths(draft)
  }
  return success(draft)
}

// ---------- Cast a spell ----------

export function validateCastSpell(state: MatchState, cardUid: number): EngineError | null {
  const over = gameOverError(state)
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
  return success(draft)
}

// ---------- End turn ----------

export function endTurn(state: MatchState): ActionResult {
  const over = gameOverError(state)
  if (over) return fail(over)

  const draft = startDraft(state)
  passTurn(draft)
  // The new active player's creatures fire their startOfTurn effects, in board order.
  const active = draft.players[draft.activePlayer]
  fireTrigger(draft, 'startOfTurn', draft.activePlayer, active.creatures.map((c) => c.uid))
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
    case 'attack':
      return attack(state, action.attackerUid, action.target)
    case 'castSpell':
      return castSpell(state, action.cardUid)
    case 'endTurn':
      return endTurn(state)
  }
}
