// Deck building from opened packs: validateDeck, deckWarnings and the CPU's deck.

import { describe, expect, it } from 'vitest'
import {
  CPU_MIN_CHEAP_CARDS,
  DEFAULT_SETTINGS,
  ELEMENT_CHOICES,
  MAX_COPIES,
  buildCpuDeck,
  cpuPackDeck,
  deckWarnings,
  getCard,
  openPacks,
  validateDeck,
  type Card,
} from '../src/engine'

const many = (id: string, n: number): Card[] => Array.from({ length: n }, () => getCard(id))

/** A pool of 5 mixed packs, and a valid 40 card deck taken from it in order. */
function samplePoolAndDeck(): { pool: Card[]; deck: Card[] } {
  const pool = openPacks(3, 'mixed').packs.flat()
  const deck: Card[] = []
  const copies = new Map<string, number>()
  for (const card of pool) {
    if (deck.length === DEFAULT_SETTINGS.deckSize) break
    const n = copies.get(card.id) ?? 0
    if (n >= MAX_COPIES) continue
    copies.set(card.id, n + 1)
    deck.push(card)
  }
  return { pool, deck }
}

describe('validateDeck', () => {
  it('accepts 40 cards from the pool with at most 3 copies each', () => {
    const { pool, deck } = samplePoolAndDeck()
    expect(deck).toHaveLength(40)
    expect(validateDeck(deck, pool)).toEqual([])
  })

  it('rejects a deck that is too small or too big', () => {
    const { pool, deck } = samplePoolAndDeck()
    expect(validateDeck(deck.slice(0, 39), pool)).toEqual(['The deck has 39 cards; it needs exactly 40'])
    expect(validateDeck([...deck, deck[0]], pool).some((p) => p.includes('41 cards'))).toBe(true)
  })

  it('rejects more than 3 copies of a card', () => {
    const pool = many('fire-cinder-wolf', 4)
    const problems = validateDeck(many('fire-cinder-wolf', 4), pool, 4)
    expect(problems).toHaveLength(1)
    expect(problems[0]).toMatch(/4 copies, but at most 3/)
  })

  it('rejects cards that are not in the pool, or more copies than the pool has', () => {
    const pool = many('fire-cinder-wolf', 2)
    expect(validateDeck(many('fire-cinder-wolf', 3), pool, 3)[0]).toMatch(/3 in the deck, but only 2 in your pool/)
    expect(validateDeck([getCard('water-young-sea-serpent')], pool, 1)[0]).toMatch(/only 0 in your pool/)
  })
})

describe('deckWarnings', () => {
  it('warns about a fusion card without its materials', () => {
    const warnings = deckWarnings([getCard('fire-steam-hydra')])
    expect(warnings).toHaveLength(1)
    expect(warnings[0]).toMatch(/needs .* and .* to fuse/)
    expect(deckWarnings([getCard('fire-steam-hydra'), getCard('fire-cinder-wolf'), getCard('water-young-sea-serpent')]))
      .toEqual([])
  })

  it('warns about an evolved creature or upgraded environment without its earlier form, once per card', () => {
    expect(deckWarnings(many('fire-fire-drake', 3))).toHaveLength(1)
    expect(deckWarnings([getCard('fire-fire-drake'), getCard('fire-young-fire-drake')])).toEqual([])
    expect(deckWarnings([getCard('water-frozen-lake')])[0]).toMatch(/upgrades from/)
  })
})

describe('CPU deck', () => {
  it('builds a valid deck for every element choice, with a spread of costs', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const { pool, deck, choice } = cpuPackDeck(seed)
      expect(ELEMENT_CHOICES).toContainEqual(choice)
      expect(validateDeck(deck, pool)).toEqual([])
      expect(deck.filter((c) => c.cost <= 2).length).toBeGreaterThanOrEqual(CPU_MIN_CHEAP_CARDS)
      expect(deck.filter((c) => c.cost >= 3 && c.cost <= 4).length).toBeGreaterThan(0)
      // Some pools' only big cards are fusion cards missing a material, which the CPU rightly leaves out.
      if (pool.some((c) => c.cost >= 5 && deckWarnings([...deck, c]).length === 0)) {
        expect(deck.filter((c) => c.cost >= 5).length).toBeGreaterThan(0)
      }
    }
  })

  it('builds a valid deck from every element pair, keeping every pack', () => {
    for (const choice of ELEMENT_CHOICES) {
      for (let seed = 1; seed <= 20; seed++) {
        const pool = openPacks(seed, choice).packs.flat()
        const deck = buildCpuDeck(pool)
        expect(validateDeck(deck, pool)).toEqual([])
        expect(deck.filter((c) => c.cost <= 2).length).toBeGreaterThanOrEqual(CPU_MIN_CHEAP_CARDS)
      }
    }
  })

  it('only takes fusion and evolved cards it can play, while it has other cards to choose from', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const { deck } = cpuPackDeck(seed)
      expect(deckWarnings(deck)).toEqual([])
    }
  })

  it('is the same for the same seed', () => {
    const ids = (cards: Card[]) => cards.map((c) => c.id)
    expect(ids(cpuPackDeck(77).deck)).toEqual(ids(cpuPackDeck(77).deck))
  })
})
