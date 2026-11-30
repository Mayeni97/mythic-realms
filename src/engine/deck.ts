// Random legal decks, used by both the battle screen and the simulator so both
// players always get decks built the same fair way. A legal deck has exactly
// settings.deckSize cards (40) from cards.json, with at most MAX_COPIES of any card.
// The same seed always builds the same deck.

import { STARTER_CARDS } from './cards'
import { nextRandom } from './random'
import { DEFAULT_SETTINGS } from './settings'
import type { Card } from './types'

/** The most copies of one card a simulator deck may hold. */
export const MAX_COPIES = 3

/**
 * Build a random deck by picking cards one at a time, skipping any card that
 * already has MAX_COPIES in the deck. Returns the deck and the next random state.
 */
export function randomDeck(
  rngState: number,
  pool: readonly Card[] = STARTER_CARDS,
  size = DEFAULT_SETTINGS.deckSize,
): { deck: Card[]; rngState: number } {
  if (pool.length * MAX_COPIES < size) {
    throw new Error(`A pool of ${pool.length} cards can't fill a ${size} card deck with ${MAX_COPIES} copies each`)
  }
  const copies = new Map<string, number>()
  const deck: Card[] = []
  let rng = rngState
  while (deck.length < size) {
    const r = nextRandom(rng)
    rng = r.state
    const card = pool[Math.floor(r.value * pool.length)]
    const count = copies.get(card.id) ?? 0
    if (count >= MAX_COPIES) continue
    copies.set(card.id, count + 1)
    deck.push(card)
  }
  return { deck, rngState: rng }
}
