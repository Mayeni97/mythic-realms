// Pack opening. Before opening, a player picks exactly two elements, or "mixed"
// for all six. All of their packs are made from the seed at the start, so the
// same seed and choice always give the same packs. Packs are then opened one at
// a time, and each one is either kept or discarded for good. Whatever is kept
// becomes the player's pool, which they build their deck from.

import { STARTER_CARDS, cardsInSets, getCard, isFusion } from './cards'
import { MAX_COPIES } from './deck'
import { nextInt } from './random'
import { DEFAULT_SETTINGS } from './settings'
import type { Card, CardType, Element } from './types'

/** How many packs each player opens. */
export const PACK_COUNT = 5
/** How many packs a player may discard. Keeping 3 packs of 15 means the pool never drops below 45 cards. */
export const MAX_DISCARDS = 2

export const ALL_ELEMENTS: readonly Element[] = ['Fire', 'Water', 'Earth', 'Wind', 'Light', 'Shadow']

/**
 * Which elements a player's packs come from: two different elements, or "mixed" for all six.
 * One element is not allowed, since about 10 different cards at 3 copies each can't fill a 40 card deck.
 */
export type ElementChoice = 'mixed' | readonly [Element, Element]

/** The normal slots in every pack, in the order they are filled. These only hold Common and Uncommon cards. */
export const PACK_SLOTS: readonly { type: CardType; count: number }[] = [
  { type: 'creature', count: 8 },
  { type: 'spell', count: 2 },
  { type: 'trap', count: 2 },
  { type: 'equipment', count: 1 },
  { type: 'environment', count: 1 },
]
/** Every pack also has one rare slot, filled after the normal slots. */
export const PACK_SIZE = PACK_SLOTS.reduce((sum, slot) => sum + slot.count, 0) + 1

/** True if the choice is "mixed" or two different, real elements. */
export function isElementChoice(choice: unknown): choice is ElementChoice {
  if (choice === 'mixed') return true
  if (!Array.isArray(choice) || choice.length !== 2) return false
  const [a, b] = choice as unknown[]
  return ALL_ELEMENTS.includes(a as Element) && ALL_ELEMENTS.includes(b as Element) && a !== b
}

/** The elements a choice stands for. */
export function elementsOf(choice: ElementChoice): readonly Element[] {
  return choice === 'mixed' ? ALL_ELEMENTS : choice
}

/**
 * True if a card belongs to any of the elements. A fusion card also belongs to
 * the elements of its two materials, so every element has at least one card
 * for the rare slot (Wind has no Rare card of its own).
 */
export function fitsElements(card: Card, elements: readonly Element[], cards: readonly Card[] = STARTER_CARDS): boolean {
  if (elements.includes(card.element)) return true
  if (!isFusion(card)) return false
  return card.fusionOf.some((id) => {
    const material = cards.find((c) => c.id === id)
    return material !== undefined && elements.includes(material.element)
  })
}

/**
 * Make all of a player's packs from the seed. Each normal slot picks a random
 * Common or Uncommon card of its type in the chosen elements, and the rare slot
 * picks a random Rare card (fusion cards included) that fits the elements.
 * The same card can appear more than once. Returns the packs and the next random state.
 */
export function openPacks(
  rngState: number,
  choice: ElementChoice,
  cards: readonly Card[] = STARTER_CARDS,
): { packs: Card[][]; rngState: number } {
  if (!isElementChoice(choice)) throw new Error('Choose two different elements, or "mixed"')
  const elements = elementsOf(choice)
  const matching = cards.filter((card) => fitsElements(card, elements, cards))
  const slotPools = PACK_SLOTS.map((slot) => ({
    ...slot,
    pool: matching.filter((card) => card.type === slot.type && card.rarity !== 'Rare'),
  }))
  const rarePool = matching.filter((card) => card.rarity === 'Rare')
  for (const { type, pool } of slotPools) {
    if (pool.length === 0) throw new Error(`No ${type} cards fit ${elements.join(', ')}`)
  }
  if (rarePool.length === 0) throw new Error(`No Rare cards fit ${elements.join(', ')}`)

  let rng = rngState
  function pick(pool: readonly Card[]): Card {
    const r = nextInt(rng, pool.length)
    rng = r.state
    return pool[r.value]
  }

  const packs: Card[][] = []
  for (let i = 0; i < PACK_COUNT; i++) {
    const pack: Card[] = []
    for (const { count, pool } of slotPools) {
      for (let n = 0; n < count; n++) pack.push(pick(pool))
    }
    pack.push(pick(rarePool))
    packs.push(pack)
  }
  return { packs, rngState: rng }
}

/**
 * How many of these cards can go in a deck at once: every copy, but at most
 * MAX_COPIES of any one card.
 */
export function usableCount(cards: readonly Card[]): number {
  const copies = new Map<string, number>()
  for (const card of cards) copies.set(card.id, (copies.get(card.id) ?? 0) + 1)
  let total = 0
  for (const count of copies.values()) total += Math.min(count, MAX_COPIES)
  return total
}

// ---------- Opening packs one at a time ----------

export type PackDecision = 'kept' | 'discarded'

/** A player's pack opening so far. Packs are opened in order, one decision per opened pack. */
export interface PackSession {
  choice: ElementChoice
  packs: Card[][]
  decisions: PackDecision[]
}

/**
 * Start opening packs: all packs are made now, from the seed, using cards from
 * the given sets (every set when none are given).
 */
export function createPackSession(seed: number, choice: ElementChoice, sets?: readonly string[]): PackSession {
  return { choice, packs: openPacks(seed >>> 0, choice, cardsInSets(sets)).packs, decisions: [] }
}

/**
 * Rebuild a session from card ids, for example after loading it from browser
 * storage. Returns null if anything in it is not a valid session.
 */
export function sessionFromIds(choice: unknown, packIds: unknown, decisions: unknown): PackSession | null {
  if (!isElementChoice(choice)) return null
  if (!Array.isArray(packIds) || packIds.length !== PACK_COUNT) return null
  if (!Array.isArray(decisions) || decisions.length > PACK_COUNT) return null
  if (!decisions.every((d) => d === 'kept' || d === 'discarded')) return null
  if (decisions.filter((d) => d === 'discarded').length > MAX_DISCARDS) return null
  try {
    const packs = packIds.map((ids: unknown) => {
      if (!Array.isArray(ids) || ids.length !== PACK_SIZE) throw new Error('bad pack')
      return ids.map((id: unknown) => getCard(String(id)))
    })
    return { choice, packs, decisions: decisions as PackDecision[] }
  } catch {
    return null
  }
}

/** The index of the pack being looked at now, or null once every pack is decided. */
export function currentPackIndex(session: PackSession): number | null {
  return session.decisions.length < session.packs.length ? session.decisions.length : null
}

export function isOpeningDone(session: PackSession): boolean {
  return currentPackIndex(session) === null
}

export function discardsLeft(session: PackSession): number {
  return MAX_DISCARDS - session.decisions.filter((d) => d === 'discarded').length
}

/** Every card in the packs kept so far. */
export function keptPool(session: PackSession): Card[] {
  return session.packs.filter((_, i) => session.decisions[i] === 'kept').flat()
}

/**
 * Why the current pack can't be discarded, or null if it can. A pack can't be
 * discarded once MAX_DISCARDS are used, or if, even keeping every pack still to
 * come, too few cards would be left to build a full deck.
 */
export function discardBlocker(session: PackSession, deckSize = DEFAULT_SETTINGS.deckSize): string | null {
  const index = currentPackIndex(session)
  if (index === null) return 'Every pack is already opened'
  if (discardsLeft(session) <= 0) return 'No discards left'
  const rest = [...keptPool(session), ...session.packs.slice(index + 1).flat()]
  if (usableCount(rest) < deckSize) return `You need this pack to have enough cards for a ${deckSize} card deck`
  return null
}

function decide(session: PackSession, decision: PackDecision): PackSession {
  return { ...session, decisions: [...session.decisions, decision] }
}

/** Keep the current pack: its cards join the pool. */
export function keepPack(session: PackSession): PackSession {
  if (isOpeningDone(session)) throw new Error('Every pack is already opened')
  return decide(session, 'kept')
}

/** Discard the current pack for good. Throws if discardBlocker gives a reason not to. */
export function discardPack(session: PackSession): PackSession {
  const blocker = discardBlocker(session)
  if (blocker !== null) throw new Error(blocker)
  return decide(session, 'discarded')
}
