import { describe, expect, it } from 'vitest'
import {
  POWER_BUDGETS,
  SPELL_BUDGET_BONUS,
  STARTER_CARDS,
  budgetFor,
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
  'id', 'name', 'type', 'cost', 'element', 'rarity', 'family',
  'keywords', 'effectText', 'effects', 'evolvesFrom', 'fusionOf', 'artPrompt', 'artStatus', 'artFile',
]
/** Creatures also need stats. Spells have none. */
const CREATURE_FIELDS = ['hp', 'attack', 'defense']

const CREATURES = STARTER_CARDS.filter((c) => c.type === 'creature')
const SPELLS = STARTER_CARDS.filter((c) => c.type === 'spell')
const ELEMENTS = ['Fire', 'Water', 'Earth', 'Wind', 'Light', 'Shadow']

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

/** A valid cost 1 spell to start from. */
function goodSpell(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  const spell = structuredClone(SPELLS.find((c) => c.cost === 1)!) as unknown as Record<string, unknown>
  return { ...spell, ...overrides }
}

describe('starter card set', () => {
  it('has 36 cards: 30 creatures and 6 spells', () => {
    expect(STARTER_CARDS).toHaveLength(36)
    expect(CREATURES).toHaveLength(30)
    expect(SPELLS).toHaveLength(6)
  })

  it('gives every card all required fields, and creatures their stats', () => {
    for (const card of STARTER_CARDS) {
      for (const field of REQUIRED_FIELDS) expect(card, `${card.id} is missing ${field}`).toHaveProperty(field)
    }
    for (const card of CREATURES) {
      for (const field of CREATURE_FIELDS) expect(card, `${card.id} is missing ${field}`).toHaveProperty(field)
    }
  })

  it('keeps every card within its power budget', () => {
    for (const card of STARTER_CARDS) {
      expect(powerOf(card), card.id).toBeLessThanOrEqual(budgetFor(card)!)
    }
  })

  it('has one spell per element, costing 1 to 4, with only onCast effects', () => {
    expect(new Set(SPELLS.map((c) => c.element)).size).toBe(6)
    for (const spell of SPELLS) {
      expect(spell.cost, spell.id).toBeGreaterThanOrEqual(1)
      expect(spell.cost, spell.id).toBeLessThanOrEqual(4)
      expect(spell.effects.length, spell.id).toBeGreaterThan(0)
      expect(spell.effects.every((e) => e.trigger === 'onCast'), spell.id).toBe(true)
    }
  })

  it('gives 8 creatures effects, covering every element', () => {
    const withEffects = CREATURES.filter((c) => c.effects.length > 0)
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

  it('has five creatures and one evolution line per element', () => {
    for (const element of ELEMENTS) {
      const cards = CREATURES.filter((c) => c.element === element)
      expect(cards, element).toHaveLength(5)
      const evolved = cards.filter((c) => c.evolvesFrom !== '')
      expect(evolved, element).toHaveLength(1)
      expect(getCard(evolved[0].evolvesFrom).element).toBe(element)
    }
  })

  it('uses creature costs 1 to 6, no Legendary or Mythic, and only Charge, Flying or Guard', () => {
    const costs = new Set(CREATURES.map((c) => c.cost))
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

  it('accepts a spell up to its budget plus one, and rejects it above that', () => {
    // A cost 1 spell: table budget 4, plus 1 for leaving no body = 5.
    expect(budgetFor({ type: 'spell', cost: 1 })).toBe(POWER_BUDGETS[1] + SPELL_BUDGET_BONUS)
    const dealing = (amount: number) => goodSpell({ effects: [{ trigger: 'onCast', action: 'dealDamage', target: 'enemyPlayer', amount }] })
    expect(() => validateCards([dealing(5)])).not.toThrow()
    expect(() => validateCards([dealing(6)])).toThrow('power 6 is over the budget of 5 for cost 1')
  })

  it('uses the same doubling rules for spells', () => {
    // 3 damage to all enemy creatures costs 6, over the cost 1 spell budget of 5.
    const effects = [{ trigger: 'onCast', action: 'dealDamage', target: 'allEnemyCreatures', amount: 3 }]
    expect(() => validateCards([goodSpell({ effects })])).toThrow('power 6 is over the budget of 5')
  })

  it('rejects spells that break the spell rules', () => {
    const cast = { trigger: 'onCast', action: 'dealDamage', target: 'enemyPlayer', amount: 1 }
    expect(() => validateCards([goodSpell({ hp: 2 })])).toThrow('spells have no "hp"')
    expect(() => validateCards([goodSpell({ effects: [] })])).toThrow('spells need at least one effect')
    expect(() => validateCards([goodSpell({ effects: [{ ...cast, trigger: 'onSummon' }] })])).toThrow(
      'spell effects must use the "onCast" trigger',
    )
    expect(() => validateCards([goodSpell({ effects: [{ ...cast, target: 'self', action: 'heal' }] })])).toThrow(
      'spells cannot target "self"',
    )
    expect(() => validateCards([goodCard({ effects: [cast] })])).toThrow('only spells can use the "onCast" trigger')
  })

  it('reports an effect that is not an object instead of crashing', () => {
    for (const card of [goodSpell({ effects: [null] }), goodCard({ effects: [null] })]) {
      expect(() => validateCards([card])).toThrow('Invalid card data (1 problems):\n- Card ' + String(card.id) + ': effect #1: must be an object')
    }
  })

  it('rejects a bad stat on a card that is not a creature', () => {
    expect(() => validateCards([goodCard({ type: 'trap', hp: 'bad' })])).toThrow('"hp" must be a whole number')
  })

  it('accepts a card that is not a creature with its stats left out', () => {
    const card = goodCard({ type: 'trap' })
    delete card.hp
    delete card.attack
    delete card.defense
    expect(() => validateCards([card])).not.toThrow()
  })

  it('lists every problem at once', () => {
    expect(() => validateCards([goodCard({ element: 'Ice', rarity: 'Epic' })])).toThrow('2 problems')
  })
})
