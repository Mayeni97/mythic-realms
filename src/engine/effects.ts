// Card effects (Milestone E3): runs triggers, picks targets, applies actions,
// destroys creatures that reach 0 HP and logs every effect that fires.
//
// Effects resolve through a queue, in order. When an effect destroys a
// creature, that creature's onDeath effects join the end of the queue one step
// deeper. A chain that would go deeper than MAX_EFFECT_DEPTH stops safely: the
// creature still dies, but its onDeath effects are skipped and the log says so.
//
// These helpers change a *draft* state that the caller has already copied.

import { nextInt } from './random'
import { drawCard, opponentOf } from './turn'
import type {
  Card,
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
  /** The creature on the board. For onDeath it is already in the graveyard; for onCast and traps it is the card. */
  uid: number
  depth: number
  /** Traps only: the enemy creature that set the trap off. */
  triggeringUid?: number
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

/** Every creature at 0 HP goes to the graveyard, in board order. Returns their onDeath triggers. */
function collectDeaths(draft: MatchState, depth: number): PendingTrigger[] {
  const deaths: PendingTrigger[] = []
  for (const owner of [0, 1] as const) {
    const player = draft.players[owner]
    for (const creature of player.creatures.filter((c) => c.currentHp <= 0)) {
      moveToGraveyard(player, creature)
      if (hasTrigger(creature.card, 'onDeath')) {
        deaths.push({ trigger: 'onDeath', card: creature.card, owner, uid: creature.uid, depth })
      }
    }
  }
  return deaths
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
      const healed = Math.max(0, Math.min(amount, (creature.card.hp ?? 0) - creature.currentHp))
      creature.currentHp += healed
      return healed
    }
    case 'restoreDefense': {
      const restored = Math.max(0, Math.min(amount, (creature.card.defense ?? 0) - creature.currentDefense))
      creature.currentDefense += restored
      return restored
    }
    case 'drawCards':
      return 0 // creatures have no hand (the card validator rejects this)
    case 'cancelAttack':
      // Nothing changes here: the logged entry tells actions.ts to stop the attack.
      return 1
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
    // onSummon and startOfTurn need the creature to still be on the board.
    const needsBody = pending.trigger === 'onSummon' || pending.trigger === 'startOfTurn'
    if (needsBody && !findOnBoard(draft, pending.owner, pending.uid)) continue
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
    return creature && hasTrigger(creature.card, trigger) ? [{ trigger, card: creature.card, owner, uid, depth: 1 }] : []
  })
  resolve(draft, start)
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

/** A spell can be cast when at least one of its effects has something to hit. */
export function spellHasTarget(state: MatchState, card: Card, owner: PlayerIndex): boolean {
  return card.effects.some((effect) => effect.trigger === 'onCast' && effectHasTarget(state, effect, owner))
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
