// A simple CPU opponent. It only ever picks from getLegalActions, in this order:
//   1. Evolve a creature on its board, into the most expensive evolved card it can afford.
//   2. Cast a spell that would destroy an enemy creature (the most expensive one).
//   3. Summon the most expensive creature it can afford.
//   4. If it can't summon anything, cast the most expensive spell it can.
//   5. Attack with the next creature that can: hit an enemy creature this one
//      blow would destroy, otherwise the enemy player. Guard and Flying are
//      respected for free, since getLegalActions only lists allowed targets.
//      If Guard blocks the player, it hits the weakest allowed creature.
//   6. If a trap slot is free, set the most expensive trap it can afford.
//   7. End the turn.
// When one of its own traps matches an enemy action, it fires the first trap
// that would cancel the attack or destroy the creature that set it off, and
// otherwise chooses none.
// The CPU only ever decides from viewFor(state, cpu), where the opponent's face
// down traps are hidden, so it never knows what the player has set.
// Once the match is over there is no legal move, so it returns null instead.
// Ties are broken with the match's seeded random generator, so the same seed
// always plays the same game.

import { applyAction } from './actions'
import { applyDamage } from './damage'
import { getLegalActions } from './legalActions'
import { nextInt } from './random'
import { opponentOf } from './turn'
import type { Action, ActionResult, AttackTarget, MatchState, PendingTrap } from './types'
import { viewFor } from './visibility'

/** The move the CPU picked, plus the random generator state to store afterwards. */
export interface CpuChoice {
  action: Action
  rngState: number
}

/** The move the CPU made and the engine's result of applying it. */
export interface CpuMove {
  action: Action
  result: ActionResult
}

type EvolveAction = Extract<Action, { type: 'evolve' }>
type SummonAction = Extract<Action, { type: 'summon' }>
type AttackAction = Extract<Action, { type: 'attack' }>
type SpellAction = Extract<Action, { type: 'castSpell' }>
type TrapAction = Extract<Action, { type: 'setTrap' }>
/** Actions that play a card from the hand. */
type HandCardAction = EvolveAction | SummonAction | SpellAction | TrapAction

/** Pick one item. Only a real tie (2 or more items) uses up a random number. */
function pickOne<T>(items: readonly T[], rngState: number): { item: T; rngState: number } {
  if (items.length === 1) return { item: items[0], rngState }
  const pick = nextInt(rngState, items.length)
  return { item: items[pick.value], rngState: pick.state }
}

/** Pick the most expensive of these hand card actions; ties broken with the seeded generator. */
function chooseMostExpensive(state: MatchState, actions: HandCardAction[], rngState: number): CpuChoice {
  const hand = state.players[state.activePlayer].hand
  const costOf = (a: HandCardAction) => hand.find((c) => c.uid === a.cardUid)?.card.cost ?? 0
  const highest = Math.max(...actions.map(costOf))
  const { item, rngState: next } = pickOne(actions.filter((a) => costOf(a) === highest), rngState)
  return { action: item, rngState: next }
}

/**
 * Would casting this spell destroy at least one enemy creature? Tries it on the
 * engine (which returns a copy), so it uses the real effect rules. For a random
 * target this is a best guess: the real cast may pick a different creature.
 */
function spellWouldDestroy(state: MatchState, action: SpellAction): boolean {
  const result = applyAction(state, action)
  if (!result.ok) return false
  const enemy = opponentOf(state.activePlayer)
  return result.state.players[enemy].graveyard.length > state.players[enemy].graveyard.length
}

/** Would this attack destroy the target creature? Uses the engine's own damage rule. */
function wouldDestroy(state: MatchState, attackerUid: number, target: AttackTarget): boolean {
  if (target.kind !== 'creature') return false
  const attacker = state.players[state.activePlayer].creatures.find((c) => c.uid === attackerUid)
  const defender = state.players[opponentOf(state.activePlayer)].creatures.find((c) => c.uid === target.uid)
  if (!attacker || !defender) return false
  const after = applyDamage(
    { hp: defender.currentHp, defense: defender.currentDefense },
    attacker.card.attack ?? 0,
    state.settings.damageMode,
  )
  return after.hp <= 0
}

function chooseAttack(state: MatchState, attacks: AttackAction[], rngState: number): CpuChoice {
  // getLegalActions lists attackers in board order, so this is the leftmost ready creature.
  const attackerUid = attacks[0].attackerUid
  const options = attacks.filter((a) => a.attackerUid === attackerUid)

  const kills = options.filter((a) => wouldDestroy(state, attackerUid, a.target))
  if (kills.length > 0) {
    const { item, rngState: next } = pickOne(kills, rngState)
    return { action: item, rngState: next }
  }

  const atPlayer = options.find((a) => a.target.kind === 'player')
  if (atPlayer) return { action: atPlayer, rngState }

  // Guard blocks the player: hit the allowed creature with the least HP left,
  // so it is closest to being destroyed next time.
  const enemies = state.players[opponentOf(state.activePlayer)].creatures
  const hpOf = ({ target }: AttackAction) =>
    target.kind === 'creature' ? (enemies.find((c) => c.uid === target.uid)?.currentHp ?? 0) : 0
  const lowest = Math.min(...options.map(hpOf))
  const { item, rngState: next } = pickOne(options.filter((a) => hpOf(a) === lowest), rngState)
  return { action: item, rngState: next }
}

/**
 * Choose the CPU's next move for the active player. Does not change the state.
 * Returns null when there is no legal move at all, which means the match is over.
 */
export function chooseAction(state: MatchState): CpuChoice | null {
  if (state.phase === 'gameOver') return null
  // A trap choice is answered by the defender; everything else by the active player.
  const pending = state.pendingTrap
  if (pending) return { action: chooseTrapResponse(viewFor(state, pending.defender), pending), rngState: state.rngState }
  return chooseTurnAction(viewFor(state, state.activePlayer))
}

/**
 * Fire the first matching trap that would cancel the attack or destroy the
 * creature that set it off. Each trap is tried on the engine (which returns a
 * copy). Otherwise choose none.
 */
function chooseTrapResponse(view: MatchState, pending: PendingTrap): Action {
  const enemy = opponentOf(pending.defender)
  const onBoard = (state: MatchState) => state.players[enemy].creatures.some((c) => c.uid === pending.triggeringUid)
  // Only a creature that is there now can be destroyed by the trap.
  const aliveBefore = onBoard(view)
  for (const trapUid of pending.trapUids) {
    const result = applyAction(view, { type: 'respondToTrap', trapUid })
    if (!result.ok) continue
    const cancelled = result.state.effectLog.some((e) => e.kind === 'effect' && e.action === 'cancelAttack')
    const destroyed = aliveBefore && !onBoard(result.state)
    if (cancelled || destroyed) return { type: 'respondToTrap', trapUid }
  }
  return { type: 'respondToTrap', trapUid: null }
}

/** The active player's move, decided from its own view of the match. */
function chooseTurnAction(state: MatchState): CpuChoice | null {
  const legal = getLegalActions(state)
  if (legal.length === 0) return null

  const evolves = legal.filter((a): a is EvolveAction => a.type === 'evolve')
  if (evolves.length > 0) return chooseMostExpensive(state, evolves, state.rngState)

  const spells = legal.filter((a): a is SpellAction => a.type === 'castSpell')
  const killingSpells = spells.filter((a) => spellWouldDestroy(state, a))
  if (killingSpells.length > 0) return chooseMostExpensive(state, killingSpells, state.rngState)

  const summons = legal.filter((a): a is SummonAction => a.type === 'summon')
  if (summons.length > 0) return chooseMostExpensive(state, summons, state.rngState)

  // Nothing to summon: use a spell instead.
  if (spells.length > 0) return chooseMostExpensive(state, spells, state.rngState)

  const attacks = legal.filter((a): a is AttackAction => a.type === 'attack')
  if (attacks.length > 0) return chooseAttack(state, attacks, state.rngState)

  // Nothing better to do: set a trap (legal only while a slot is free).
  const traps = legal.filter((a): a is TrapAction => a.type === 'setTrap')
  if (traps.length > 0) return chooseMostExpensive(state, traps, state.rngState)

  return { action: { type: 'endTurn' }, rngState: state.rngState }
}

/**
 * Choose a move, apply it, and store the advanced random state in the new state.
 * This is the one call the UI makes for each CPU step. Returns null once the
 * match is over, since there is nothing left to play.
 */
export function playCpuAction(state: MatchState): CpuMove | null {
  const choice = chooseAction(state)
  if (!choice) return null
  const { action, rngState } = choice
  // Store the tie-break random state first, so random effect targets during the
  // move carry on from it instead of reusing the same numbers. The input state is not changed.
  const result = applyAction({ ...state, rngState }, action)
  return { action, result }
}
