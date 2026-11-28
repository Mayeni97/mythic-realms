import { describe, expect, it } from 'vitest'
import { POWER_BUDGETS, STARTER_CARDS, createMatch, getCard, powerOf, validateCards, type Card } from '../src/engine'

/** Assumed deck rule for now (the spec has no copy limit yet): at most 3 copies of a card. */
const MAX_COPIES = 3

const REQUIRED_FIELDS = [
  'id', 'name', 'type', 'cost', 'element', 'rarity', 'family', 'hp', 'attack', 'defense',
  'keywords', 'effectText', 'effect', 'evolvesFrom', 'fusionOf', 'artPrompt', 'artStatus', 'artFile',
]

/** Build a deck by taking up to MAX_COPIES of each card in order until it is full. */
function buildDeck(cards: readonly Card[], size = 40): Card[] {
  const deck: Card[] = []
  for (const card of cards) {
    for (let copy = 0; copy < MAX_COPIES && deck.length < size; copy++) deck.push(card)
  }
  return deck
}

/** A valid card to start from when testing that broken cards are rejected. */
function goodCard(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return { ...structuredClone(STARTER_CARDS[0]), ...overrides }
}

describe('starter card set', () => {
  it('has 30 cards, all creatures', () => {
    expect(STARTER_CARDS).toHaveLength(30)
    expect(STARTER_CARDS.every((c) => c.type === 'creature')).toBe(true)
  })

  it('gives every card all required fields', () => {
    for (const card of STARTER_CARDS) {
      for (const field of REQUIRED_FIELDS) expect(card, `${card.id} is missing ${field}`).toHaveProperty(field)
    }
  })

  it('keeps every card within its power budget', () => {
    for (const card of STARTER_CARDS) {
      expect(powerOf(card), card.id).toBeLessThanOrEqual(POWER_BUDGETS[card.cost])
    }
  })

  it('has no duplicate ids', () => {
    const ids = STARTER_CARDS.map((c) => c.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('points every evolvesFrom at a real card', () => {
    const ids = new Set(STARTER_CARDS.map((c) => c.id))
    for (const card of STARTER_CARDS.filter((c) => c.evolvesFrom !== '')) {
      expect(ids.has(card.evolvesFrom), card.id).toBe(true)
    }
  })

  it('has five cards and one evolution line per element', () => {
    for (const element of ['Fire', 'Water', 'Earth', 'Wind', 'Light', 'Shadow']) {
      const cards = STARTER_CARDS.filter((c) => c.element === element)
      expect(cards, element).toHaveLength(5)
      const evolved = cards.filter((c) => c.evolvesFrom !== '')
      expect(evolved, element).toHaveLength(1)
      expect(getCard(evolved[0].evolvesFrom).element).toBe(element)
    }
  })

  it('uses costs 1 to 6, no Legendary or Mythic, and only Charge, Flying or Guard', () => {
    const costs = new Set(STARTER_CARDS.map((c) => c.cost))
    expect([...costs].sort()).toEqual([1, 2, 3, 4, 5, 6])
    expect(STARTER_CARDS.some((c) => c.rarity === 'Legendary' || c.rarity === 'Mythic')).toBe(false)
    expect(STARTER_CARDS.flatMap((c) => c.keywords).every((k) => ['Charge', 'Flying', 'Guard'].includes(k))).toBe(true)
  })

  it('starts every card with placeholder art and an art prompt', () => {
    for (const card of STARTER_CARDS) {
      expect(card.artStatus, card.id).toBe('placeholder')
      expect(card.artPrompt.length, card.id).toBeGreaterThan(0)
    }
  })

  it('can build a 40 card deck that starts a match', () => {
    const deck = buildDeck(STARTER_CARDS)
    expect(deck).toHaveLength(40)
    const state = createMatch(deck, buildDeck([...STARTER_CARDS].reverse()), 7)
    expect(state.players[0].hand).toHaveLength(7)
    expect(state.players[0].deck).toHaveLength(33)
  })
})

describe('validateCards', () => {
  it('accepts the starter set', () => {
    expect(() => validateCards(STARTER_CARDS)).not.toThrow()
  })

  it('rejects data that is not a list', () => {
    expect(() => validateCards({})).toThrow('must be a list')
  })

  it('rejects a missing required field', () => {
    const card = goodCard()
    delete card.rarity
    expect(() => validateCards([card])).toThrow('"rarity" must be one of')
  })

  it('rejects a card over its power budget', () => {
    expect(() => validateCards([goodCard({ cost: 1, hp: 3, attack: 2, defense: 0 })])).toThrow('over the budget')
  })

  it('rejects an evolvesFrom that points nowhere', () => {
    expect(() => validateCards([goodCard({ evolvesFrom: 'no-such-card' })])).toThrow('is not a real card')
  })

  it('rejects duplicate ids', () => {
    expect(() => validateCards([goodCard(), goodCard()])).toThrow('duplicate id')
  })

  it('rejects keywords not allowed yet', () => {
    expect(() => validateCards([goodCard({ keywords: ['Regenerate'] })])).toThrow('is not allowed')
  })

  it('rejects a bad stat on a card that is not a creature', () => {
    expect(() => validateCards([goodCard({ type: 'spell', hp: 'bad' })])).toThrow('"hp" must be a whole number')
  })

  it('accepts a card that is not a creature with its stats left out', () => {
    const card = goodCard({ type: 'spell' })
    delete card.hp
    delete card.attack
    delete card.defense
    expect(() => validateCards([card])).not.toThrow()
  })

  it('lists every problem at once', () => {
    expect(() => validateCards([goodCard({ element: 'Ice', rarity: 'Epic' })])).toThrow('2 problems')
  })
})
