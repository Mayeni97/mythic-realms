// Build random actions that getLegalActions does NOT list, for the fuzz
// tester's illegal move checks: the engine must reject each one with an error
// code, without throwing and without changing the match state. Pure logic, no files.

import { getLegalActions, nextRandom, type Action, type AttackTarget, type MatchState } from '../engine'

/** Every action type, so illegal moves try them all, even ones that make no sense right now. */
export const ACTION_TYPES: readonly Action['type'][] = [
  'summon',
  'evolve',
  'fuse',
  'attack',
  'castSpell',
  'setTrap',
  'respondToTrap',
  'equip',
  'respondToRevive',
  'playEnvironment',
  'upgradeEnvironment',
  'endTurn',
]

/** How many random actions to try before giving up on finding one that is not legal. */
const MAX_TRIES = 20

/** A tiny random source that remembers its own state, so building an action stays readable. */
class Dice {
  state: number
  constructor(state: number) {
    this.state = state
  }
  /** A whole number from 0 up to (but not including) max. */
  int(max: number): number {
    const r = nextRandom(this.state)
    this.state = r.state
    return Math.floor(r.value * max)
  }
}

/**
 * A card uid that may or may not exist. Uids run from 1 to the number of cards
 * in both decks; this mostly picks real ones, and sometimes 0, -1 or one past the end.
 */
function uid(dice: Dice, totalCards: number): number {
  const roll = dice.int(10)
  if (roll === 0) return 0
  if (roll === 1) return -1
  if (roll === 2) return totalCards + 1 + dice.int(5)
  return 1 + dice.int(totalCards)
}

function target(dice: Dice, totalCards: number): AttackTarget {
  return dice.int(3) === 0 ? { kind: 'player' } : { kind: 'creature', uid: uid(dice, totalCards) }
}

/** One random action of any type, with random uids. It may happen to be legal. */
function randomAction(dice: Dice, totalCards: number): Action {
  const u = () => uid(dice, totalCards)
  // The keys are in the same order getLegalActions uses, so a legal action is recognised.
  switch (ACTION_TYPES[dice.int(ACTION_TYPES.length)]) {
    case 'summon':
      return { type: 'summon', cardUid: u() }
    case 'evolve':
      return { type: 'evolve', cardUid: u(), targetUid: u() }
    case 'fuse':
      return { type: 'fuse', cardUid: u(), materialUids: [u(), u()] }
    case 'attack':
      return { type: 'attack', attackerUid: u(), target: target(dice, totalCards) }
    case 'castSpell':
      return { type: 'castSpell', cardUid: u() }
    case 'setTrap':
      return { type: 'setTrap', cardUid: u() }
    case 'respondToTrap':
      return { type: 'respondToTrap', trapUid: dice.int(4) === 0 ? null : u() }
    case 'equip':
      return { type: 'equip', cardUid: u(), targetUid: u() }
    case 'respondToRevive':
      return { type: 'respondToRevive', cardUid: u() }
    case 'playEnvironment':
      return { type: 'playEnvironment', cardUid: u() }
    case 'upgradeEnvironment':
      return { type: 'upgradeEnvironment', cardUid: u() }
    case 'endTurn':
    default:
      return { type: 'endTurn' }
  }
}

export interface IllegalMove {
  /** null if MAX_TRIES random actions were all legal (rare; the caller just skips this turn's try). */
  action: Action | null
  /** The next random state. Pass it back in for the next illegal move. */
  rngState: number
}

/**
 * A random action that getLegalActions does not list for this state.
 * Uses its own random state, so the match itself plays out the same either way.
 */
export function chooseIllegalAction(state: MatchState, rngState: number): IllegalMove {
  const dice = new Dice(rngState)
  const totalCards = state.settings.deckSize * 2
  const legal = new Set(getLegalActions(state).map((a) => JSON.stringify(a)))
  for (let i = 0; i < MAX_TRIES; i++) {
    const action = randomAction(dice, totalCards)
    if (!legal.has(JSON.stringify(action))) return { action, rngState: dice.state }
  }
  return { action: null, rngState: dice.state }
}
