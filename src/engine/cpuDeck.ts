// The CPU's pack opening and deck building. It goes through the same steps as
// a player: it picks its elements from the seed, opens its packs, keeps every
// one, and builds a 40 card deck from what it got.

import { budgetFor, cardsInSets, powerOf } from './cards'
import { MAX_COPIES, deckWarnings } from './deck'
import { ALL_ELEMENTS, openPacks, type ElementChoice } from './pack'
import { nextInt } from './random'
import { DEFAULT_SETTINGS } from './settings'
import type { Card, Rarity } from './types'

/** Every choice the CPU can make: each pair of two different elements, plus "mixed". */
export const ELEMENT_CHOICES: readonly ElementChoice[] = [
  ...ALL_ELEMENTS.flatMap((a, i) => ALL_ELEMENTS.slice(i + 1).map((b) => [a, b] as const)),
  'mixed',
]

/** The CPU picks one of ELEMENT_CHOICES at random. Returns it and the next random state. */
export function cpuChooseElements(rngState: number): { choice: ElementChoice; rngState: number } {
  const r = nextInt(rngState, ELEMENT_CHOICES.length)
  return { choice: ELEMENT_CHOICES[r.value], rngState: r.state }
}

/** The fewest cards costing 1 or 2 a CPU deck must have, so it can play something early. */
export const CPU_MIN_CHEAP_CARDS = 8

/**
 * How many cards the CPU aims for at each range of costs, filled in this order.
 * Whatever is left of the deck is then filled with the best remaining cards.
 */
export const CPU_COST_TARGETS: readonly { min: number; max: number; target: number }[] = [
  { min: 0, max: 2, target: 12 },
  { min: 3, max: 4, target: 16 },
  { min: 5, max: Infinity, target: 8 },
]

const RARITY_ORDER: readonly Rarity[] = ['Common', 'Uncommon', 'Rare', 'Legendary', 'Mythic']

/** How good a card is for its cost: its power as a share of its power budget. */
export function cardValue(card: Card): number {
  const budget = budgetFor(card)
  return budget ? powerOf(card) / budget : 0
}

/** Best cards first: highest value, then rarer, then cheaper, then by id so the order never changes. */
function compareCards(a: Card, b: Card): number {
  return (
    cardValue(b) - cardValue(a) ||
    RARITY_ORDER.indexOf(b.rarity) - RARITY_ORDER.indexOf(a.rarity) ||
    a.cost - b.cost ||
    a.id.localeCompare(b.id)
  )
}

/**
 * Build the CPU's deck from its pool. It takes the best cards for their cost
 * while filling each range in CPU_COST_TARGETS, then fills the rest with the
 * best cards left. A fusion, evolved or upgraded card only goes in once the
 * cards it needs are in the deck, since the CPU could never play it otherwise,
 * unless nothing else is left to fill the deck.
 * Throws if the pool can't fill a deck of `size`.
 */
export function buildCpuDeck(pool: readonly Card[], size = DEFAULT_SETTINGS.deckSize): Card[] {
  const owned = new Map<string, number>()
  for (const card of pool) owned.set(card.id, (owned.get(card.id) ?? 0) + 1)
  const ranked = [...new Map(pool.map((card) => [card.id, card])).values()].sort(compareCards)

  const deck: Card[] = []
  const inDeck = new Map<string, number>()
  const room = (card: Card) => Math.min(owned.get(card.id) ?? 0, MAX_COPIES) - (inDeck.get(card.id) ?? 0)
  const playable = (card: Card) => deckWarnings([...deck, card]).length <= deckWarnings(deck).length

  /** Add the best cards that pass `fits` until `done` says stop. Repeats, since adding a card can make another playable. */
  function fill(fits: (card: Card) => boolean, done: () => boolean, needPlayable: boolean) {
    let added = true
    while (added && !done()) {
      added = false
      for (const card of ranked) {
        while (!done() && fits(card) && room(card) > 0 && (!needPlayable || playable(card))) {
          deck.push(card)
          inDeck.set(card.id, (inDeck.get(card.id) ?? 0) + 1)
          added = true
        }
        if (done()) return
      }
    }
  }

  for (const { min, max, target } of CPU_COST_TARGETS) {
    const inRange = (card: Card) => card.cost >= min && card.cost <= max
    fill(inRange, () => deck.filter(inRange).length >= target || deck.length >= size, true)
  }
  fill(() => true, () => deck.length >= size, true)
  fill(() => true, () => deck.length >= size, false)

  if (deck.length < size) throw new Error(`A pool of ${pool.length} cards can't fill a ${size} card deck`)
  return deck
}

/**
 * The CPU's whole pack step from a seed: choose elements, open the packs,
 * keep them all, and build a deck. Packs use cards from the given sets (every
 * set when none are given). Returns the next random state too.
 */
export function cpuPackDeck(
  rngState: number,
  sets?: readonly string[],
): { choice: ElementChoice; pool: Card[]; deck: Card[]; rngState: number } {
  const chosen = cpuChooseElements(rngState)
  const opened = openPacks(chosen.rngState, chosen.choice, cardsInSets(sets))
  const pool = opened.packs.flat()
  return { choice: chosen.choice, pool, deck: buildCpuDeck(pool), rngState: opened.rngState }
}
