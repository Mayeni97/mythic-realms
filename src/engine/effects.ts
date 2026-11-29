// Card effects (Milestone E3): runs triggers, picks targets, applies actions,
// destroys creatures that reach 0 HP and logs every effect that fires.
//
// Effects resolve through a queue, in order. When an effect destroys a
// creature, that creature's onDeath effects join the end of the queue one step
// deeper. A chain that would go deeper than MAX_EFFECT_DEPTH stops safely: the
// creature still dies, but its onDeath effects are skipped and the log says so.
//
// Equipment effects fire with their creature: its startOfTurn and onDeath, with
// "self" meaning that creature. Revive brings a creature card back from the
// owner's graveyard: "top" happens at once, "choose" leaves a pendingRevive
// that is answered once the rest of the action has resolved.
//
// Environments (Milestone F2) fire their startOfTurn effects after their
// owner's creatures, as long as they are still in their owner's slot.
//
// These helpers change a *draft* state that the caller has already copied.

import { nextInt } from './random'
import { maxDefenseOf, maxHpOf } from './stats'
import { drawCard, opponentOf } from './turn'
import type {
  Card,
  CardInstance,
  CardEffect,
  CreatureOnBoard,
  EffectLogTarget,
  EffectTrigger,
  MatchState,
  PlayerIndex,
  PlayerState,
  SetTrap,
  TrapTrigger,
} from './types'

/** The deepest an effect chain may go. One step = one card's effects firing. */
export const MAX_EFFECT_DEPTH = 10

/** One card's effects waiting to fire. */
interface PendingTrigger {
  trigger: EffectTrigger
  card: Card
  owner: PlayerIndex
  /**
   * The creature on the board. For onDeath it is already in the graveyard; for
   * onCast, traps and environments it is the card itself.
   */
  uid: number
  depth: number
  /** Traps only: the enemy creature that set the trap off. */
  triggeringUid?: number
  /**
   * Equipment only: the equipment card firing for creature `uid`. A startOfTurn
   * effect is skipped if this equipment is no longer attached to that creature
   * (for example the creature died and was revived, without its equipment).
   */
  equipmentUid?: number
}

/** One thing an effect is applied to. */
type ResolvedTarget = { kind: 'player'; player: PlayerIndex } | { kind: 'creature'; owner: PlayerIndex; creature: CreatureOnBoard }

// ---------- Players and creatures ----------

function endIfDefeated(draft: MatchState, playerIndex: PlayerIndex): void {
  if (draft.players[playerIndex].hp <= 0 && draft.phase !== 'gameOver') {
    draft.winner = opponentOf(playerIndex)
    draft.phase = 'gameOver'
  }
}

/** Damage a player: players have no defense, so it goes straight to HP. Ends the match at 0 HP. */
export function damagePlayer(draft: MatchState, playerIndex: PlayerIndex, amount: number): number {
  const player = draft.players[playerIndex]
  const dealt = Math.min(amount, player.hp)
  player.hp -= dealt
  endIfDefeated(draft, playerIndex)
  return dealt
}

/** Move a creature (and its equipment) from the board to its owner's graveyard. */
function moveToGraveyard(owner: PlayerState, creature: CreatureOnBoard): void {
  owner.creatures = owner.creatures.filter((c) => c.uid !== creature.uid)
  owner.graveyard.push({ uid: creature.uid, card: creature.card }, ...creature.equipment)
}

function hasTrigger(card: Card, trigger: EffectTrigger): boolean {
  return card.effects.some((e) => e.trigger === trigger)
}

/**
 * The cards whose effects fire for a creature's trigger: the creature itself,
 * then each of its equipment in the order attached. Each uses the creature's uid,
 * so "self" means the creature.
 */
function triggersFor(creature: CreatureOnBoard, trigger: EffectTrigger, owner: PlayerIndex, depth: number): PendingTrigger[] {
  const own: PendingTrigger[] = hasTrigger(creature.card, trigger)
    ? [{ trigger, card: creature.card, owner, uid: creature.uid, depth }]
    : []
  const fromEquipment = creature.equipment
    .filter((item) => hasTrigger(item.card, trigger))
    .map((item): PendingTrigger => ({ trigger, card: item.card, owner, uid: creature.uid, depth, equipmentUid: item.uid }))
  return [...own, ...fromEquipment]
}

/** Every creature at 0 HP goes to the graveyard (with its equipment), in board order. Returns their onDeath triggers. */
function collectDeaths(draft: MatchState, depth: number): PendingTrigger[] {
  const deaths: PendingTrigger[] = []
  for (const owner of [0, 1] as const) {
    const player = draft.players[owner]
    for (const creature of player.creatures.filter((c) => c.currentHp <= 0)) {
      moveToGraveyard(player, creature)
      deaths.push(...triggersFor(creature, 'onDeath', owner, depth))
    }
  }
  return deaths
}

// ---------- Revive ----------

/** The creature cards in a player's graveyard that a revive may bring back, oldest first. */
export function reviveOptions(player: PlayerState, maxCost: number | null): CardInstance[] {
  return player.graveyard.filter((c) => c.card.type === 'creature' && (maxCost === null || c.card.cost <= maxCost))
}

/** A revive can be used when there is a creature to bring back and an empty board slot. */
export function canRevive(state: MatchState, owner: PlayerIndex, maxCost: number | null): boolean {
  const player = state.players[owner]
  return player.creatures.length < state.settings.maxCreatures && reviveOptions(player, maxCost).length > 0
}

/**
 * Bring one creature card back from the graveyard: full HP and defense
 * (counting its owner's environment aura), no equipment, and it counts as new (no attacking this turn without Charge).
 * Its onSummon effects do not fire, and it does not set off enemy summon traps.
 */
export function reviveCreature(draft: MatchState, owner: PlayerIndex, graveyardUid: number): CreatureOnBoard | null {
  const player = draft.players[owner]
  const index = player.graveyard.findIndex((c) => c.uid === graveyardUid)
  if (index === -1 || player.creatures.length >= draft.settings.maxCreatures) return null
  const [instance] = player.graveyard.splice(index, 1)
  const creature: CreatureOnBoard = {
    ...instance,
    currentHp: 0,
    currentDefense: 0,
    summonedThisTurn: true,
    exhausted: false,
    hasAttackedThisTurn: false,
    equipment: [],
  }
  creature.currentHp = maxHpOf(creature, player.environment)
  creature.currentDefense = maxDefenseOf(creature, player.environment)
  player.creatures.push(creature)
  return creature
}

/** Log a revive the same way as any other effect, naming the creature that came back. */
function logRevive(draft: MatchState, source: string, owner: PlayerIndex, name: string): void {
  draft.effectLog.push({
    kind: 'effect',
    source,
    owner,
    action: 'revive',
    target: { kind: 'creature', owner, name },
    amount: 1,
  })
}

/** Run one revive effect: "top" brings the most recent creature back now; "choose" waits for a pick. */
function applyRevive(draft: MatchState, effect: CardEffect, pending: PendingTrigger): void {
  const maxCost = effect.maxCost ?? null
  if (!canRevive(draft, pending.owner, maxCost)) return
  if (effect.pick === 'choose') {
    // The options are worked out once the whole action has resolved (finishReviveChoice).
    draft.pendingRevive = { chooser: pending.owner, source: pending.card.name, optionUids: [], maxCost }
    return
  }
  const top = reviveOptions(draft.players[pending.owner], maxCost).at(-1)!
  const creature = reviveCreature(draft, pending.owner, top.uid)
  if (creature) logRevive(draft, pending.card.name, pending.owner, creature.card.name)
}

/**
 * Call once an action has fully resolved. If a "choose" revive is waiting, list
 * what may be picked now; if nothing can come back any more, drop the choice.
 */
export function finishReviveChoice(draft: MatchState): void {
  const pending = draft.pendingRevive
  if (!pending) return
  if (draft.phase === 'gameOver' || !canRevive(draft, pending.chooser, pending.maxCost)) {
    draft.pendingRevive = null
    return
  }
  pending.optionUids = reviveOptions(draft.players[pending.chooser], pending.maxCost).map((c) => c.uid)
}

/** Answer a "choose" revive with one of its options. */
export function answerReviveChoice(draft: MatchState, graveyardUid: number): void {
  const pending = draft.pendingRevive!
  draft.pendingRevive = null
  const creature = reviveCreature(draft, pending.chooser, graveyardUid)
  if (creature) logRevive(draft, pending.source, pending.chooser, creature.card.name)
}

// ---------- Targets ----------

function findOnBoard(draft: MatchState, owner: PlayerIndex, uid: number): CreatureOnBoard | undefined {
  return draft.players[owner].creatures.find((c) => c.uid === uid)
}

function creatureTargets(owner: PlayerIndex, creatures: CreatureOnBoard[]): ResolvedTarget[] {
  return creatures.map((creature) => ({ kind: 'creature', owner, creature }))
}

/** Pick the effect's targets automatically. Random picks use the match's seeded generator. */
function resolveTargets(draft: MatchState, effect: CardEffect, pending: PendingTrigger): ResolvedTarget[] {
  const enemy = opponentOf(pending.owner)
  switch (effect.target) {
    case 'self': {
      const self = findOnBoard(draft, pending.owner, pending.uid)
      return self ? creatureTargets(pending.owner, [self]) : [] // gone (for example onDeath): nothing to hit
    }
    case 'enemyPlayer':
      return [{ kind: 'player', player: enemy }]
    case 'ownerPlayer':
      return [{ kind: 'player', player: pending.owner }]
    case 'randomEnemyCreature': {
      const enemies = draft.players[enemy].creatures
      if (enemies.length === 0) return []
      const pick = nextInt(draft.rngState, enemies.length)
      draft.rngState = pick.state
      return creatureTargets(enemy, [enemies[pick.value]])
    }
    case 'allEnemyCreatures':
      return creatureTargets(enemy, [...draft.players[enemy].creatures])
    case 'allFriendlyCreatures':
      return creatureTargets(pending.owner, [...draft.players[pending.owner].creatures])
    case 'triggeringCreature': {
      // The enemy creature that set off the trap, if it is still on the board.
      const trigger = pending.triggeringUid === undefined ? undefined : findOnBoard(draft, enemy, pending.triggeringUid)
      return trigger ? creatureTargets(enemy, [trigger]) : []
    }
  }
}

// ---------- Actions ----------

/** Apply one action to one target. Returns how much actually happened. */
function applyToTarget(draft: MatchState, effect: CardEffect, target: ResolvedTarget): number {
  const { amount } = effect
  if (target.kind === 'player') {
    const player = draft.players[target.player]
    switch (effect.action) {
      case 'dealDamage':
        return damagePlayer(draft, target.player, amount)
      case 'heal': {
        const healed = Math.min(amount, draft.settings.startingHp - player.hp)
        player.hp += Math.max(0, healed)
        return Math.max(0, healed)
      }
      case 'drawCards': {
        const before = player.hand.length
        for (let i = 0; i < amount; i++) drawCard(player)
        return player.hand.length - before
      }
      case 'restoreDefense':
      case 'cancelAttack':
        return 0 // only creatures have defense or attack (the card validator rejects this)
      case 'revive':
        return 0 // handled by applyRevive before targets are applied
    }
  }

  const { creature } = target
  switch (effect.action) {
    case 'dealDamage': {
      // Effect damage skips defense and hits HP directly.
      const dealt = Math.min(amount, creature.currentHp)
      creature.currentHp -= dealt
      return dealt
    }
    case 'heal': {
      // Never above max HP, which includes equipment bonuses and the owner's environment aura.
      const maxHp = maxHpOf(creature, draft.players[target.owner].environment)
      const healed = Math.max(0, Math.min(amount, maxHp - creature.currentHp))
      creature.currentHp += healed
      return healed
    }
    case 'restoreDefense': {
      const maxDefense = maxDefenseOf(creature, draft.players[target.owner].environment)
      const restored = Math.max(0, Math.min(amount, maxDefense - creature.currentDefense))
      creature.currentDefense += restored
      return restored
    }
    case 'drawCards':
      return 0 // creatures have no hand (the card validator rejects this)
    case 'cancelAttack':
      // Nothing changes here: the logged entry tells actions.ts to stop the attack.
      return 1
    case 'revive':
      return 0 // revive targets the owner player (the card validator rejects this)
  }
}

function logTarget(target: ResolvedTarget): EffectLogTarget {
  return target.kind === 'player'
    ? { kind: 'player', player: target.player }
    : { kind: 'creature', owner: target.owner, name: target.creature.card.name }
}

// ---------- The queue ----------

/** Fire one card's effects for its trigger. Returns the onDeath triggers this caused. */
function fire(draft: MatchState, pending: PendingTrigger): PendingTrigger[] {
  const caused: PendingTrigger[] = []
  for (const effect of pending.card.effects.filter((e) => e.trigger === pending.trigger)) {
    if (effect.action === 'revive') {
      applyRevive(draft, effect, pending)
      continue
    }
    for (const target of resolveTargets(draft, effect, pending)) {
      const amount = applyToTarget(draft, effect, target)
      draft.effectLog.push({
        kind: 'effect',
        source: pending.card.name,
        owner: pending.owner,
        action: effect.action,
        target: logTarget(target),
        amount,
        ...(pending.card.type === 'trap' ? { fromTrap: true as const } : {}),
      })
      if (draft.phase === 'gameOver') return []
    }
    caused.push(...collectDeaths(draft, pending.depth + 1))
  }
  return caused
}

/** Run triggers and everything they cause, in order, until the queue is empty or the match ends. */
function resolve(draft: MatchState, start: PendingTrigger[]): void {
  const queue = [...start]
  let stopped = false
  while (queue.length > 0 && draft.phase !== 'gameOver') {
    const pending = queue.shift()!
    if (pending.depth > MAX_EFFECT_DEPTH) {
      if (!stopped) draft.effectLog.push({ kind: 'chainStopped', limit: MAX_EFFECT_DEPTH })
      stopped = true
      continue
    }
    // An environment's effect needs that environment to still be in its owner's slot.
    if (pending.card.type === 'environment') {
      if (draft.players[pending.owner].environment?.uid !== pending.uid) continue
      queue.push(...fire(draft, pending))
      continue
    }
    // onSummon and startOfTurn need the creature to still be on the board, and an
    // equipment effect needs that equipment to still be attached to it.
    const needsBody = pending.trigger === 'onSummon' || pending.trigger === 'startOfTurn'
    if (needsBody) {
      const body = findOnBoard(draft, pending.owner, pending.uid)
      if (!body) continue
      if (pending.equipmentUid !== undefined && !body.equipment.some((e) => e.uid === pending.equipmentUid)) continue
    }
    queue.push(...fire(draft, pending))
  }
}

// ---------- Entry points for actions.ts ----------

/**
 * Fire a trigger for these creatures of one player, in the order given.
 * Used for onSummon (one creature) and startOfTurn (the whole board).
 */
export function fireTrigger(
  draft: MatchState,
  trigger: 'onSummon' | 'startOfTurn',
  owner: PlayerIndex,
  uids: number[],
): void {
  const start = uids.flatMap((uid): PendingTrigger[] => {
    const creature = findOnBoard(draft, owner, uid)
    if (!creature) return []
    // At the start of a turn, the creature's equipment fires with it; onSummon is the creature's own.
    return trigger === 'startOfTurn'
      ? triggersFor(creature, trigger, owner, 1)
      : triggersFor({ ...creature, equipment: [] }, trigger, owner, 1)
  })
  resolve(draft, start)
}

/** Fire the startOfTurn effects of this player's environment, if they have one. */
export function fireEnvironmentStartOfTurn(draft: MatchState, owner: PlayerIndex): void {
  const environment = draft.players[owner].environment
  if (!environment || !hasTrigger(environment.card, 'startOfTurn')) return
  resolve(draft, [{ trigger: 'startOfTurn', card: environment.card, owner, uid: environment.uid, depth: 1 }])
}

/** After an attack: move creatures at 0 HP to the graveyard and run their onDeath effects. */
export function resolveDeaths(draft: MatchState): void {
  resolve(draft, collectDeaths(draft, 1))
}

/** Cast a spell: run its onCast effects, and everything they cause, in order. */
export function castSpellEffects(draft: MatchState, owner: PlayerIndex, spell: { uid: number; card: Card }): void {
  resolve(draft, [{ trigger: 'onCast', card: spell.card, owner, uid: spell.uid, depth: 1 }])
}

/** Does this effect have anything to hit right now? Players are always there; creatures may not be. */
function effectHasTarget(state: MatchState, effect: CardEffect, owner: PlayerIndex): boolean {
  // A revive needs a creature in the graveyard and an empty board slot.
  if (effect.action === 'revive') return canRevive(state, owner, effect.maxCost ?? null)
  switch (effect.target) {
    case 'enemyPlayer':
    case 'ownerPlayer':
      return true
    case 'randomEnemyCreature':
    case 'allEnemyCreatures':
      return state.players[opponentOf(owner)].creatures.length > 0
    case 'allFriendlyCreatures':
      return state.players[owner].creatures.length > 0
    case 'self':
    case 'triggeringCreature':
      return false // spells have no body and are never set off (the card validator rejects these)
  }
}

/**
 * A spell can be cast when at least one of its effects has something to hit.
 * A revive is stricter: a spell that revives can only be cast when the revive
 * can actually happen (a creature to bring back and an empty board slot).
 */
export function spellHasTarget(state: MatchState, card: Card, owner: PlayerIndex): boolean {
  const effects = card.effects.filter((effect) => effect.trigger === 'onCast')
  const revives = effects.filter((effect) => effect.action === 'revive')
  if (revives.some((effect) => !effectHasTarget(state, effect, owner))) return false
  return effects.some((effect) => effectHasTarget(state, effect, owner))
}

// ---------- Traps ----------

/**
 * The player's traps that would fire for this trigger right now, in slot order.
 * A trap set this turn is not armed yet: it can only fire on a later turn.
 */
export function armedTraps(state: MatchState, owner: PlayerIndex, trigger: TrapTrigger): SetTrap[] {
  return state.players[owner].traps.filter(
    (trap) => trap.setOnTurn < state.turn && trap.card.effects.some((e) => e.trigger === trigger),
  )
}

/**
 * Fire a trap: take it out of its slot, log it, resolve its effects (and
 * anything they cause), then put it in its owner's graveyard.
 * Returns whether one of its effects cancelled the attack.
 */
export function fireTrap(
  draft: MatchState,
  owner: PlayerIndex,
  trapUid: number,
  trigger: TrapTrigger,
  triggeringUid: number,
): { cancelled: boolean } {
  const player = draft.players[owner]
  const trap = player.traps.find((t) => t.uid === trapUid)
  if (!trap) return { cancelled: false }
  player.traps = player.traps.filter((t) => t.uid !== trapUid)

  draft.effectLog.push({ kind: 'trapFired', owner, card: trap.card })
  const logStart = draft.effectLog.length
  resolve(draft, [{ trigger, card: trap.card, owner, uid: trap.uid, depth: 1, triggeringUid }])
  player.graveyard.push({ uid: trap.uid, card: trap.card })

  const cancelled = draft.effectLog
    .slice(logStart)
    .some((e) => e.kind === 'effect' && e.action === 'cancelAttack' && e.source === trap.card.name && e.owner === owner)
  return { cancelled }
}
