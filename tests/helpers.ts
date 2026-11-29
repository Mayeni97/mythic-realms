// Test helpers. Tests may edit a state directly to set up a situation;
// the engine itself never mutates the states it is given.

import { createMatch, type ActionResult, type Card, type MatchState, type PlayerIndex } from '../src/engine'
import { TEST_CARDS } from './fixtures/testCards'

/** A 40 card deck that cycles through the six test creatures. */
export function mixedDeck(size = 40): Card[] {
  return Array.from({ length: size }, (_, i) => TEST_CARDS[i % TEST_CARDS.length])
}

export function newMatch(seed = 42): MatchState {
  return createMatch(mixedDeck(), mixedDeck(), seed)
}

let nextTestUid = 1000

/** Put a copy of a card into a player's hand and return its uid. */
export function giveToHand(state: MatchState, player: PlayerIndex, card: Card): number {
  const uid = nextTestUid++
  state.players[player].hand.push({ uid, card })
  return uid
}

/** Put a creature straight onto the board, ready to attack, and return its uid. */
export function placeCreature(state: MatchState, player: PlayerIndex, card: Card): number {
  const uid = nextTestUid++
  state.players[player].creatures.push({
    uid,
    card,
    currentHp: card.hp ?? 0,
    currentDefense: card.defense ?? 0,
    summonedThisTurn: false,
    exhausted: false,
    hasAttackedThisTurn: false,
    equipment: [],
  })
  return uid
}

/** Unwrap a successful ActionResult, or fail the test with the engine's error. */
export function expectOk(result: ActionResult): MatchState {
  if (!result.ok) throw new Error(`Expected success, got ${result.error.code}: ${result.error.message}`)
  return result.state
}

/**
 * Time limit for the long seeded CPU vs CPU tests (50 whole matches). The default
 * of 5 seconds is too close when the whole suite runs in parallel on a busy machine.
 */
export const LONG_TEST_MS = 30_000
