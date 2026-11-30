import { describe, expect, it } from 'vitest'
import {
  AURA_POINT_COST,
  CANCEL_ATTACK_COST,
  POWER_BUDGETS,
  REVIVE_CHOOSE_COST,
  REVIVE_TOP_COST,
  SPELL_BUDGET_BONUS,
  STARTER_CARDS,
  budgetFor,
  createMatch,
  effectCost,
  getCard,
  isFusion,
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
/** The fusion creatures (Milestone F1), kept apart so the checks on the base set stay as they were. */
const FUSIONS = CREATURES.filter(isFusion)
const BASE_CREATURES = CREATURES.filter((c) => !isFusion(c))
const SPELLS = STARTER_CARDS.filter((c) => c.type === 'spell')
const TRAPS = STARTER_CARDS.filter((c) => c.type === 'trap')
const EQUIPMENT = STARTER_CARDS.filter((c) => c.type === 'equipment')
const ENVIRONMENTS = STARTER_CARDS.filter((c) => c.type === 'environment')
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

/** A valid cost 2 trap to start from. */
function goodTrap(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  const trap = structuredClone(TRAPS.find((c) => c.cost === 2)!) as unknown as Record<string, unknown>
  return { ...trap, ...overrides }
}

describe('starter card set', () => {
  it('has 121 cards: 63 creatures (3 of them fusions), 20 spells, 12 traps, 12 equipment and 14 environments', () => {
    expect(STARTER_CARDS).toHaveLength(121)
    expect(CREATURES).toHaveLength(63)
    expect(BASE_CREATURES).toHaveLength(60)
    expect(FUSIONS).toHaveLength(3)
    expect(SPELLS).toHaveLength(20)
    expect(TRAPS).toHaveLength(12)
    expect(EQUIPMENT).toHaveLength(12)
    expect(ENVIRONMENTS).toHaveLength(14)
  })

  it('has one base environment per element costing 2 to 4, plus 2 upgrades of the same element', () => {
    const base = ENVIRONMENTS.filter((c) => !c.upgradesFrom)
    const upgrades = ENVIRONMENTS.filter((c) => c.upgradesFrom)
    expect(new Set(base.map((c) => c.element)).size).toBe(6)
    for (const card of base) {
      expect(card.cost, card.id).toBeGreaterThanOrEqual(2)
      expect(card.cost, card.id).toBeLessThanOrEqual(4)
    }
    expect(upgrades).toHaveLength(2)
    for (const card of upgrades) {
      const earlier = getCard(card.upgradesFrom!)
      expect(earlier.element, card.id).toBe(card.element)
      expect(card.cost, card.id).toBeGreaterThan(earlier.cost)
    }
    expect(getCard('water-frozen-lake').upgradesFrom).toBe('water-serene-lake')
  })

  it('has one equipment card per element, costing 1 to 4', () => {
    expect(new Set(EQUIPMENT.map((c) => c.element)).size).toBe(6)
    for (const card of EQUIPMENT) {
      expect(card.cost, card.id).toBeGreaterThanOrEqual(1)
      expect(card.cost, card.id).toBeLessThanOrEqual(4)
    }
  })

  it('has a cheap top revive and a more expensive choose revive', () => {
    const revives = SPELLS.filter((c) => c.effects.some((e) => e.action === 'revive'))
    const pickOf = (card: Card) => card.effects.find((e) => e.action === 'revive')!.pick
    const top = revives.find((c) => pickOf(c) === 'top')!
    const choose = revives.find((c) => pickOf(c) === 'choose')!
    expect(revives).toHaveLength(2)
    expect(top.cost).toBeLessThan(choose.cost)
    expect(top.effects[0].maxCost).toBe(4) // Grave Call only brings back creatures costing 4 or less
  })

  it('has one trap per element, costing 1 to 4, each with one trap trigger', () => {
    expect(new Set(TRAPS.map((c) => c.element)).size).toBe(6)
    for (const trap of TRAPS) {
      expect(trap.cost, trap.id).toBeGreaterThanOrEqual(1)
      expect(trap.cost, trap.id).toBeLessThanOrEqual(4)
      const triggers = new Set(trap.effects.map((e) => e.trigger))
      expect(triggers.size, trap.id).toBe(1)
      expect(['onEnemyAttack', 'onEnemySummon']).toContain([...triggers][0])
    }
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

  it('gives 31 base creatures effects, covering every element', () => {
    const withEffects = BASE_CREATURES.filter((c) => c.effects.length > 0)
    expect(withEffects).toHaveLength(31)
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

  it('has at least ten base creatures and one evolution line per element', () => {
    for (const element of ELEMENTS) {
      const cards = BASE_CREATURES.filter((c) => c.element === element)
      expect(cards.length, element).toBeGreaterThanOrEqual(10)
      const evolved = cards.filter((c) => c.evolvesFrom !== '')
      expect(evolved, element).toHaveLength(1)
      expect(getCard(evolved[0].evolvesFrom).element).toBe(element)
    }
  })

  it('uses base creature costs 1 to 6, no Legendary or Mythic, and only Charge, Flying or Guard', () => {
    const costs = new Set(BASE_CREATURES.map((c) => c.cost))
    expect([...costs].sort()).toEqual([1, 2, 3, 4, 5, 6])
    expect(STARTER_CARDS.some((c) => c.rarity === 'Legendary' || c.rarity === 'Mythic')).toBe(false)
    expect(STARTER_CARDS.flatMap((c) => c.keywords).every((k) => ['Charge', 'Flying', 'Guard'].includes(k))).toBe(true)
  })

  it('has 3 fusion cards costing 5 to 7, each fusing two base creatures of different elements', () => {
    expect(FUSIONS.map((c) => c.cost).sort()).toEqual([5, 6, 7])
    for (const card of FUSIONS) {
      const [first, second] = card.fusionOf.map(getCard)
      expect(isFusion(first) || isFusion(second), card.id).toBe(false)
      expect(first.type === 'creature' && second.type === 'creature', card.id).toBe(true)
      expect(first.element, card.id).not.toBe(second.element)
      // A fusion takes the element of its first material.
      expect(card.element, card.id).toBe(first.element)
      expect(card.evolvesFrom, card.id).toBe('')
    }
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

  it('gives traps the spell budget, with cancelAttack costing 3', () => {
    expect(budgetFor({ type: 'trap', cost: 2 })).toBe(POWER_BUDGETS[2] + SPELL_BUDGET_BONUS)
    expect(effectCost({ trigger: 'onEnemyAttack', action: 'cancelAttack', target: 'triggeringCreature', amount: 1 })).toBe(
      CANCEL_ATTACK_COST,
    )
    // Gale Snare at cost 1 would be fine (3 of 5); cancel + 3 damage at cost 1 is 6, over 5.
    const cancel = { trigger: 'onEnemyAttack', action: 'cancelAttack', target: 'triggeringCreature', amount: 1 }
    const hit = { trigger: 'onEnemyAttack', action: 'dealDamage', target: 'triggeringCreature', amount: 3 }
    expect(() => validateCards([goodTrap({ cost: 1, effects: [cancel] })])).not.toThrow()
    expect(() => validateCards([goodTrap({ cost: 1, effects: [cancel, hit] })])).toThrow('power 6 is over the budget of 5')
  })

  it('rejects traps and trap effects that break the trap rules', () => {
    const cancel = { trigger: 'onEnemyAttack', action: 'cancelAttack', target: 'triggeringCreature', amount: 1 }
    const hit = { trigger: 'onEnemySummon', action: 'dealDamage', target: 'triggeringCreature', amount: 1 }
    const check = (card: Record<string, unknown>) => () => validateCards([card])
    expect(check(goodTrap({ hp: 1 }))).toThrow('traps have no "hp"')
    expect(check(goodTrap({ effects: [] }))).toThrow('traps need at least one effect')
    expect(check(goodTrap({ effects: [{ ...hit, trigger: 'onSummon' }] }))).toThrow('trap effects must use')
    expect(check(goodTrap({ effects: [cancel, hit] }))).toThrow("all of a trap's effects must use the same trigger")
    expect(check(goodTrap({ effects: [{ ...hit, target: 'self', action: 'heal' }] }))).toThrow('traps cannot target "self"')
    expect(check(goodTrap({ effects: [{ ...cancel, trigger: 'onEnemySummon' }] }))).toThrow('"cancelAttack" needs the "onEnemyAttack" trigger')
    expect(check(goodTrap({ effects: [{ ...cancel, target: 'enemyPlayer' }] }))).toThrow('"cancelAttack" must target "triggeringCreature"')
    expect(check(goodTrap({ effects: [{ ...cancel, amount: 2 }] }))).toThrow('"cancelAttack" must have an amount of 1')
    // Creatures and spells may not use the trap only parts.
    expect(check(goodCard({ effects: [{ ...hit, trigger: 'onSummon' }] }))).toThrow('only traps can target "triggeringCreature"')
    expect(check(goodSpell({ effects: [{ ...hit, trigger: 'onEnemySummon', target: 'enemyPlayer' }] }))).toThrow(
      'only traps can use the "onEnemyAttack" and "onEnemySummon" triggers',
    )
  })

  it('rejects trap only parts on every card type that is not a trap', () => {
    const galeSnare = TRAPS.find((c) => c.id === 'wind-gale-snare')!
    expect(() => validateCards([structuredClone(galeSnare)])).not.toThrow() // still fine as a trap
    for (const type of ['equipment', 'environment']) {
      const asOther = { ...structuredClone(galeSnare), type }
      expect(() => validateCards([asOther]), type).toThrow('only traps can use the "onEnemyAttack" and "onEnemySummon" triggers')
      expect(() => validateCards([asOther]), type).toThrow('only traps can target "triggeringCreature"')
      expect(() => validateCards([asOther]), type).toThrow('only traps can use "cancelAttack"')
    }
  })

  it('gives equipment the plain table budget, counting bonuses and effects', () => {
    expect(budgetFor({ type: 'equipment', cost: 2 })).toBe(POWER_BUDGETS[2])
    // Halo: +2 HP, and a start of turn heal 2 (doubled to 4) = 6.
    expect(powerOf(getCard('light-halo'))).toBe(6)
    const blade = EQUIPMENT.find((c) => c.cost === 2)!
    const over = { ...structuredClone(blade), attackBonus: 5, hpBonus: 3 } // 8 at cost 2, budget 7
    expect(() => validateCards([over])).toThrow('power 8 is over the budget of 7 for cost 2')
  })

  it('rejects equipment that breaks the equipment rules', () => {
    const blade = () => structuredClone(EQUIPMENT.find((c) => c.cost === 2)!) as unknown as Record<string, unknown>
    const check = (overrides: Record<string, unknown>) => () => validateCards([{ ...blade(), ...overrides }])
    expect(check({ attack: 2 })).toThrow('equipment has no "attack"; use "attackBonus"')
    expect(check({ attackBonus: -1 })).toThrow('"attackBonus" must be a whole number')
    expect(check({ attackBonus: undefined, hpBonus: undefined })).toThrow('equipment needs at least one bonus or effect')
    const onSummon = [{ trigger: 'onSummon', action: 'heal', target: 'self', amount: 1 }]
    expect(check({ effects: onSummon })).toThrow('equipment effects must use the "startOfTurn" or "onDeath" trigger')
    expect(() => validateCards([goodCard({ attackBonus: 1 })])).toThrow('only equipment and environments can have "attackBonus"')
  })

  it('costs 3 for a top revive and 5 for a choose revive, with the usual doubling', () => {
    const revive = (pick: 'top' | 'choose', trigger: CardEffect['trigger'] = 'onCast'): CardEffect => ({
      trigger, action: 'revive', target: 'ownerPlayer', amount: 1, pick,
    })
    expect(effectCost(revive('top'))).toBe(REVIVE_TOP_COST)
    expect(effectCost(revive('choose'))).toBe(REVIVE_CHOOSE_COST)
    expect(effectCost(revive('top', 'startOfTurn'))).toBe(REVIVE_TOP_COST * 2)
    // A cost 1 spell (budget 5) can hold a choose revive (5) but nothing more.
    expect(() => validateCards([goodSpell({ effects: [revive('choose')] })])).not.toThrow()
    const extra = { trigger: 'onCast', action: 'dealDamage', target: 'enemyPlayer', amount: 1 }
    expect(() => validateCards([goodSpell({ effects: [revive('choose'), extra] })])).toThrow('power 6 is over the budget of 5')
  })

  it('rejects revive effects that break the revive rules', () => {
    const ok = { trigger: 'onCast', action: 'revive', target: 'ownerPlayer', amount: 1, pick: 'top' }
    const spell = (effects: unknown[]) => () => validateCards([goodSpell({ effects })])
    expect(spell([{ ...ok, pick: 'random' }])).toThrow('"revive" needs "pick" set to "top" or "choose"')
    expect(spell([{ ...ok, target: 'enemyPlayer' }])).toThrow('"revive" must target "ownerPlayer"')
    expect(spell([{ ...ok, amount: 2 }])).toThrow('"revive" must have an amount of 1')
    expect(spell([{ ...ok, maxCost: 0 }])).toThrow('"maxCost" must be a whole number of 1 or more')
    expect(spell([{ ...ok, action: 'heal', pick: undefined, maxCost: 3 }])).toThrow('only "revive" can use "pick" and "maxCost"')
    expect(spell([{ ...ok, pick: 'choose' }, { ...ok, pick: 'choose' }])).toThrow('a card can have at most one "choose" revive')
    // A creature may top revive (for example on death), but never choose.
    const onDeath = { ...ok, trigger: 'onDeath' }
    expect(() => validateCards([goodCard({ cost: 3, effects: [onDeath] })])).not.toThrow()
    expect(() => validateCards([goodCard({ cost: 6, effects: [{ ...onDeath, pick: 'choose' }] })])).toThrow(
      'only spells can use a "choose" revive',
    )
  })

  it("doubles aura points in an environment's budget, but not equipment bonuses", () => {
    expect(AURA_POINT_COST).toBe(2)
    expect(budgetFor({ type: 'environment', cost: 2 })).toBe(POWER_BUDGETS[2])
    // Serene Lake: +1 HP (doubled to 2), and a start of turn restore 1 to all your creatures (doubled twice to 4) = 6.
    expect(powerOf(getCard('water-serene-lake'))).toBe(6)
    // +3 ATK +1 HP is 4 points: 4 power on equipment, but 8 on an environment, over the budget of 7 for cost 2.
    const lake = () => structuredClone(getCard('water-serene-lake')) as unknown as Record<string, unknown>
    const aura = { attackBonus: 3, hpBonus: 1, effects: [] }
    expect(() => validateCards([{ ...lake(), ...aura }])).toThrow('power 8 is over the budget of 7 for cost 2')
    const blade = structuredClone(EQUIPMENT.find((c) => c.cost === 2)!)
    expect(powerOf({ ...blade, ...aura, defenseBonus: undefined })).toBe(4)
  })

  it('rejects environments that break the environment rules', () => {
    const lake = () => structuredClone(getCard('water-serene-lake')) as unknown as Record<string, unknown>
    const check = (overrides: Record<string, unknown>) => () => validateCards([{ ...lake(), ...overrides }])
    const effect = (overrides: Record<string, unknown>) => [
      { trigger: 'startOfTurn', action: 'heal', target: 'ownerPlayer', amount: 1, ...overrides },
    ]
    expect(() => validateCards([lake()])).not.toThrow()
    expect(check({ hp: 2 })).toThrow('environments have no "hp"; use "hpBonus" for the aura')
    expect(check({ hpBonus: -1 })).toThrow('"hpBonus" must be a whole number')
    expect(check({ hpBonus: undefined, effects: [] })).toThrow('environments need at least one aura bonus or effect')
    expect(check({ effects: effect({ trigger: 'onSummon' }) })).toThrow('environment effects must use the "startOfTurn" trigger')
    expect(check({ effects: effect({ target: 'self' }) })).toThrow('environment effects cannot target "self" or enemy creatures')
    expect(check({ effects: effect({ action: 'dealDamage', target: 'allEnemyCreatures' }) })).toThrow(
      'environment effects cannot target "self" or enemy creatures',
    )
    expect(check({ effects: effect({ action: 'revive', pick: 'top' }) })).toThrow('environments cannot revive')
    // The enemy player and your own creatures are fine.
    expect(check({ effects: effect({ action: 'dealDamage', target: 'enemyPlayer' }) })).not.toThrow()
    expect(check({ backgroundImage: 'lake.png' })).not.toThrow()
    expect(check({ backgroundImage: 3 })).toThrow('"backgroundImage" must be a string')
    expect(() => validateCards([goodCard({ backgroundImage: 'x.png' })])).toThrow('only environments can have "backgroundImage"')
    expect(() => validateCards([goodCard({ upgradesFrom: 'water-serene-lake' })])).toThrow('only environments can have "upgradesFrom"')
  })

  it('checks that an upgrade points to a real environment of the same element', () => {
    const lake = structuredClone(getCard('water-serene-lake'))
    const frozen = structuredClone(getCard('water-frozen-lake'))
    expect(() => validateCards([lake, frozen])).not.toThrow()
    expect(() => validateCards([frozen])).toThrow('upgradesFrom "water-serene-lake" is not a real card')
    expect(() => validateCards([lake, { ...frozen, upgradesFrom: frozen.id }])).toThrow('cannot upgrade from itself')
    const creature = structuredClone(STARTER_CARDS[0])
    expect(() => validateCards([creature, { ...frozen, upgradesFrom: creature.id }])).toThrow('is not an environment')
    expect(() => validateCards([lake, { ...frozen, element: 'Fire' }])).toThrow('must have the same element')
  })

  it('lists every problem at once', () => {
    expect(() => validateCards([goodCard({ element: 'Ice', rarity: 'Epic' })])).toThrow('2 problems')
  })
})
