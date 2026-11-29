import { describe, expect, it } from 'vitest'
import {
  POWER_BUDGETS,
  STARTER_CARDS,
  createMatch,
  effectCost,
  getCard,
  powerOf,
  validateCards,
  type Card,
  type CardEffect,
} from '../src/engine'

/** Assumed deck rule for now (the spec has no copy limit yet): at most 3 copies of a card. */
const MAX_COPIES = 3

const REQUIRED_FIELDS = [
  'id', 'name', 'type', 'cost', 'element', 'rarity', 'family', 'hp', 'attack', 'defense',
  'keywords', 'effectText', 'effects', 'evolvesFrom', 'fusionOf', 'artPrompt', 'artStatus', 'artFile',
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

  it('gives 8 cards effects, covering every element', () => {
    const withEffects = STARTER_CARDS.filter((c) => c.effects.length > 0)
    expect(withEffects).toHaveLength(8)
    expect(new Set(withEffects.map((c) => c.element)).size).toBe(6)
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

describe('effect cost', () => {
  const cost = (effect: Partial<CardEffect>) =>
    effectCost({ trigger: 'onSummon', action: 'dealDamage', target: 'enemyPlayer', amount: 1, ...effect })

  it('costs 1 per point of damage, heal or restore, and 2 per card drawn', () => {
    expect(cost({ action: 'dealDamage', amount: 3 })).toBe(3)
    expect(cost({ action: 'heal', target: 'self', amount: 2 })).toBe(2)
    expect(cost({ action: 'restoreDefense', target: 'self', amount: 2 })).toBe(2)
    expect(cost({ action: 'drawCards', target: 'ownerPlayer', amount: 2 })).toBe(4)
  })

  it('doubles for all creature targets and for startOfTurn, and both together', () => {
    expect(cost({ target: 'allEnemyCreatures', amount: 2 })).toBe(4)
    expect(cost({ target: 'allFriendlyCreatures', action: 'heal', amount: 2 })).toBe(4)
    expect(cost({ trigger: 'startOfTurn', amount: 2 })).toBe(4)
    expect(cost({ trigger: 'startOfTurn', target: 'allEnemyCreatures', amount: 1 })).toBe(4)
  })

  it('counts toward power', () => {
    expect(powerOf(getCard('fire-magma-titan'))).toBe(8 + 7 + 3 + 4)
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

  it('rejects a card whose effect pushes it over budget', () => {
    // Ember Imp: 2 + 1 + 0 stats = 3, budget 4. A 2 damage effect costs 2, making 5.
    const effects: CardEffect[] = [{ trigger: 'onSummon', action: 'dealDamage', target: 'enemyPlayer', amount: 2 }]
    expect(() => validateCards([goodCard({ hp: 2, attack: 1, defense: 0, effects })])).toThrow(
      'power 5 is over the budget of 4',
    )
  })

  it('rejects broken effects and effect combinations that make no sense', () => {
    const bad = (effect: Record<string, unknown>) => () => validateCards([goodCard({ effects: [effect] })])
    const base = { trigger: 'onSummon', action: 'dealDamage', target: 'enemyPlayer', amount: 1 }
    expect(bad({ ...base, trigger: 'onAttack' })).toThrow('"trigger" must be one of')
    expect(bad({ ...base, action: 'freeze' })).toThrow('"action" must be one of')
    expect(bad({ ...base, target: 'everyone' })).toThrow('"target" must be one of')
    expect(bad({ ...base, amount: 0 })).toThrow('"amount" must be a whole number of 1 or more')
    expect(bad({ ...base, action: 'drawCards', target: 'self' })).toThrow('"drawCards" must target')
    expect(bad({ ...base, action: 'restoreDefense', target: 'ownerPlayer' })).toThrow('"restoreDefense" must target creatures')
    expect(() => validateCards([goodCard({ effects: null })])).toThrow('"effects" must be a list')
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
