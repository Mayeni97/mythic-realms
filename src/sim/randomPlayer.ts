// The fuzz tester's random player: it picks any legal move at random, with no
// strategy at all. It finds odd paths the CPU never takes, such as declining
// every trap choice or ending the turn with mana left. Pure logic, no files.

import { getLegalActions, nextRandom, type Action, type MatchState } from '../engine'

export interface RandomMove {
  action: Action
  /** The random player's next random state. Pass it back in for the next move. */
  rngState: number
}

/**
 * Pick one of the legal moves at random. The random player keeps its own random
 * state, apart from the match's, so it never changes how the engine rolls.
 * The same state and rngState always pick the same move. Returns null once
 * there are no legal moves (the match is over, or the engine is stuck).
 */
export function chooseRandomAction(state: MatchState, rngState: number): RandomMove | null {
  const legal = getLegalActions(state)
  if (legal.length === 0) return null
  const r = nextRandom(rngState)
  return { action: legal[Math.floor(r.value * legal.length)], rngState: r.state }
}
