// Random legal decks, used by both the battle screen and the simulator so both
// players always get decks built the same fair way. A legal deck has exactly
// settings.deckSize cards (40) from cards.json, with at most MAX_COPIES of any card.
// A fusion card only goes in a deck that already holds both of its materials.
// The same seed always builds the same deck.

import { STARTER_CARDS, isFusion } from './cards'
import { nextRandom } from './random'
import { DEFAULT_SETTINGS } from './settings'
import type { Card } from './types'

/** The most copies of one card a simulator deck may hold. */
export const MAX_COPIES = 3

/**
 * Build a random deck by picking cards one at a time, skipping any card that
 * already has MAX_COPIES in the deck, and any fusion card whose two materials
 * are not both in the deck yet. Returns the deck and the next random state.
 */
export function randomDeck(
  rngState: number,
  pool: readonly Card[] = STARTER_CARDS,
  size = DEFAULT_SETTINGS.deckSize,
): { deck: Card[]; rngState: number } {
  // Fusion cards may be skipped every time, so the other cards alone must be able to fill the deck.
  const plain = pool.filter((card) => !isFusion(card)).length
  if (plain * MAX_COPIES < size) {
    throw new Error(
      `A pool of ${plain} non-fusion cards can't fill a ${size} card deck with ${MAX_COPIES} copies each`,
    )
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
    if (isFusion(card) && !card.fusionOf.every((id) => copies.has(id))) continue
    copies.set(card.id, count + 1)
    deck.push(card)
  }
  return { deck, rngState: rng }
}
