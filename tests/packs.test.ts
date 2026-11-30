// Pack opening: seeded packs, what each pack holds, the element choice and the discard limit.

import { describe, expect, it } from 'vitest'
import {
  ALL_ELEMENTS,
  DEFAULT_SETTINGS,
  MAX_DISCARDS,
  PACK_COUNT,
  PACK_SIZE,
  createPackSession,
  discardBlocker,
  discardPack,
  discardsLeft,
  fitsElements,
  isElementChoice,
  isOpeningDone,
  keepPack,
  keptPool,
  openPacks,
  sessionFromIds,
  usableCount,
  type Card,
  type ElementChoice,
  type PackSession,
} from '../src/engine'

const ids = (cards: readonly Card[]) => cards.map((c) => c.id)
const CHOICES: readonly ElementChoice[] = [['Fire', 'Water'], ['Wind', 'Light'], ['Earth', 'Shadow'], 'mixed']

describe('openPacks', () => {
  it('opens the same packs for the same seed and choice', () => {
    const a = openPacks(42, ['Fire', 'Water'])
    const b = openPacks(42, ['Fire', 'Water'])
    expect(a.packs.map(ids)).toEqual(b.packs.map(ids))
    expect(a.rngState).toBe(b.rngState)
    expect(openPacks(43, ['Fire', 'Water']).packs.map(ids)).not.toEqual(a.packs.map(ids))
  })

  it('makes 5 packs of 15: 8 creatures, 2 spells, 2 traps, 1 equipment, 1 environment and 1 rare', () => {
    for (const choice of CHOICES) {
      for (let seed = 1; seed <= 30; seed++) {
        const { packs } = openPacks(seed, choice)
        expect(packs).toHaveLength(PACK_COUNT)
        for (const pack of packs) {
          expect(pack).toHaveLength(PACK_SIZE)
          const normal = pack.slice(0, 14)
          const count = (type: string) => normal.filter((c) => c.type === type).length
          expect([count('creature'), count('spell'), count('trap'), count('equipment'), count('environment')])
            .toEqual([8, 2, 2, 1, 1])
          expect(normal.every((c) => c.rarity !== 'Rare')).toBe(true)
          expect(pack[14].rarity).toBe('Rare')
        }
      }
    }
  })

  it('only holds cards of the chosen elements', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const { packs } = openPacks(seed, ['Wind', 'Light'])
      for (const card of packs.flat()) {
        expect(fitsElements(card, ['Wind', 'Light'])).toBe(true)
        // Only a fusion card may show another element, through one of its materials.
        if (card.fusionOf.length === 0) expect(['Wind', 'Light']).toContain(card.element)
      }
    }
  })

  it('fills the rare slot for every element pair, using fusion cards when an element has no Rare card', () => {
    for (const a of ALL_ELEMENTS) {
      for (const b of ALL_ELEMENTS) {
        if (a === b) continue
        expect(() => openPacks(1, [a, b])).not.toThrow()
      }
    }
    const windRares = openPacks(7, ['Wind', 'Fire']).packs.map((p) => p[14])
    expect(windRares.every((c) => c.rarity === 'Rare')).toBe(true)
  })

  it('uses all six elements for "mixed"', () => {
    const elements = new Set<string>()
    for (let seed = 1; seed <= 10; seed++) for (const card of openPacks(seed, 'mixed').packs.flat()) elements.add(card.element)
    expect([...elements].sort()).toEqual([...ALL_ELEMENTS].sort())
  })

  it('refuses one element, the same element twice, or an unknown element', () => {
    expect(isElementChoice(['Fire'])).toBe(false)
    expect(isElementChoice(['Fire', 'Fire'])).toBe(false)
    expect(isElementChoice(['Fire', 'Ice'])).toBe(false)
    expect(() => openPacks(1, ['Fire', 'Fire'])).toThrow()
  })
})

describe('pack session', () => {
  /** Decide every pack in order, discarding whenever allowed if `discard` is true. */
  function finish(session: PackSession, discard: boolean): PackSession {
    let s = session
    while (!isOpeningDone(s)) s = discard && discardBlocker(s) === null ? discardPack(s) : keepPack(s)
    return s
  }

  it('keeps every card of the kept packs in the pool', () => {
    const session = finish(createPackSession(5, ['Fire', 'Water']), false)
    expect(keptPool(session)).toHaveLength(PACK_COUNT * PACK_SIZE)
  })

  it('allows at most 2 discards, so the pool never drops below 45 cards', () => {
    for (const choice of CHOICES) {
      for (let seed = 1; seed <= 100; seed++) {
        const session = finish(createPackSession(seed, choice), true)
        expect(session.decisions.filter((d) => d === 'discarded').length).toBeLessThanOrEqual(MAX_DISCARDS)
        expect(keptPool(session).length).toBeGreaterThanOrEqual((PACK_COUNT - MAX_DISCARDS) * PACK_SIZE)
        // Discards are blocked whenever they would leave too few cards for a full deck.
        expect(usableCount(keptPool(session))).toBeGreaterThanOrEqual(DEFAULT_SETTINGS.deckSize)
      }
    }
  })

  it('refuses a third discard', () => {
    // Mixed packs have so many different cards that the first two discards are allowed.
    let s = createPackSession(1, 'mixed')
    s = discardPack(discardPack(s))
    expect(discardsLeft(s)).toBe(0)
    expect(discardBlocker(s)).toBe('No discards left')
    expect(() => discardPack(s)).toThrow('No discards left')
  })

  it('refuses a discard that would leave too few cards for a 40 card deck', () => {
    // Built by hand rather than found by seed: with the full card pool, real packs
    // almost always hold enough cards. Each pack here is 15 copies of one card, and
    // only 3 copies of a card count toward a deck, so all 5 packs give at most 15.
    const real = createPackSession(1, ['Fire', 'Water'])
    const s: PackSession = { ...real, packs: real.packs.map((pack) => Array<Card>(PACK_SIZE).fill(pack[0])) }
    expect(usableCount(s.packs.flat())).toBeLessThan(DEFAULT_SETTINGS.deckSize)
    expect(discardsLeft(s)).toBeGreaterThan(0)
    expect(discardBlocker(s)).toMatch(/enough cards/)
    expect(() => discardPack(s)).toThrow()
  })

  it('rebuilds a saved session from card ids, and rejects broken ones', () => {
    const s = keepPack(createPackSession(9, ['Earth', 'Shadow']))
    const rebuilt = sessionFromIds(s.choice, s.packs.map(ids), s.decisions)
    expect(rebuilt?.packs.map(ids)).toEqual(s.packs.map(ids))
    expect(rebuilt?.decisions).toEqual(['kept'])
    expect(sessionFromIds('nope', s.packs.map(ids), [])).toBeNull()
    expect(sessionFromIds(s.choice, [['not-a-card']], [])).toBeNull()
    expect(sessionFromIds(s.choice, s.packs.map(ids), ['discarded', 'discarded', 'discarded'])).toBeNull()
  })
})
