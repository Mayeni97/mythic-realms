// Random legal decks, used by both the battle screen and the simulator so both
// players always get decks built the same fair way. A legal deck has exactly
// settings.deckSize cards (40) from the card sets, with at most MAX_COPIES of any card.
// A fusion card only goes in a deck that already holds both of its materials.
// The same seed always builds the same deck.
// It also checks decks the player builds from their opened packs (validateDeck)
// and lists cards in them that may be hard to play (deckWarnings).

import { STARTER_CARDS, cardsInSets, isFusion } from './cards'
import { nextRandom } from './random'
import { DEFAULT_SETTINGS } from './settings'
import type { Card } from './types'

/** The most copies of one card a simulator deck may hold. */
export const MAX_COPIES = 3

/**
 * Build a random deck by picking cards one at a time, skipping any card that
 * already has MAX_COPIES in the deck, and any fusion card whose two materials
 * are not both in the deck yet. Returns the deck and the next random state.
 * The cards come from `cards` if given, otherwise from the given sets (every set when none are given).
 */
export function randomDeck(
  rngState: number,
  cards?: readonly Card[],
  size = DEFAULT_SETTINGS.deckSize,
  sets?: readonly string[],
): { deck: Card[]; rngState: number } {
  if (cards !== undefined && sets !== undefined) throw new Error('Give randomDeck a pool or a list of sets, not both')
  const pool = cards ?? cardsInSets(sets)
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

/** How many copies of each card id the cards hold. */
function countCopies(cards: readonly Card[]): Map<string, number> {
  const copies = new Map<string, number>()
  for (const card of cards) copies.set(card.id, (copies.get(card.id) ?? 0) + 1)
  return copies
}

/**
 * Check a deck built from a pool of opened cards. Returns every problem found
 * (an empty list means the deck is valid): the deck must have exactly `size`
 * cards, at most MAX_COPIES of any card, and no more copies of a card than the pool has.
 */
export function validateDeck(
  deck: readonly Card[],
  pool: readonly Card[],
  size = DEFAULT_SETTINGS.deckSize,
): string[] {
  const problems: string[] = []
  if (deck.length !== size) problems.push(`The deck has ${deck.length} cards; it needs exactly ${size}`)
  const inPool = countCopies(pool)
  for (const [id, count] of countCopies(deck)) {
    const name = deck.find((card) => card.id === id)?.name ?? id
    if (count > MAX_COPIES) problems.push(`${name}: ${count} copies, but at most ${MAX_COPIES} are allowed`)
    const owned = inPool.get(id) ?? 0
    if (count > owned) problems.push(`${name}: ${count} in the deck, but only ${owned} in your pool`)
  }
  return problems
}

/**
 * Warnings for cards that are allowed but may be hard to play: a fusion card
 * without both materials in the deck, an evolved creature without its earlier
 * form, or an upgraded environment without the environment it upgrades from.
 * One warning per card, however many copies.
 */
export function deckWarnings(deck: readonly Card[]): string[] {
  const ids = new Set(deck.map((card) => card.id))
  const nameOf = (id: string) => STARTER_CARDS.find((card) => card.id === id)?.name ?? id
  const warnings: string[] = []
  const seen = new Set<string>()
  for (const card of deck) {
    if (seen.has(card.id)) continue
    seen.add(card.id)
    if (isFusion(card)) {
      const missing = card.fusionOf.filter((id) => !ids.has(id))
      if (missing.length > 0) warnings.push(`${card.name} needs ${missing.map(nameOf).join(' and ')} to fuse`)
    }
    if (card.evolvesFrom !== '' && !ids.has(card.evolvesFrom)) {
      warnings.push(`${card.name} evolves from ${nameOf(card.evolvesFrom)}, which isn't in your deck`)
    }
    if (card.upgradesFrom && !ids.has(card.upgradesFrom)) {
      warnings.push(`${card.name} upgrades from ${nameOf(card.upgradesFrom)}, which isn't in your deck`)
    }
  }
  return warnings
}
