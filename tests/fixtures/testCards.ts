// Simple creatures used ONLY by the tests. Real cards go in the set files in src/data/sets/.

import type { Card, CardEffect, Element, Keyword } from '../../src/engine'

interface CreatureStats {
  id: string
  name: string
  cost: number
  element: Element
  hp: number
  attack: number
  defense: number
  keywords?: Keyword[]
  effects?: CardEffect[]
  evolvesFrom?: string
}

/** Build a test creature. Leave out keywords and effects for a plain creature. */
export function testCreature(stats: CreatureStats): Card {
  return {
    set: 'test',
    type: 'creature',
    rarity: 'Common',
    family: 'Test',
    keywords: [],
    effectText: '',
    effects: [],
    evolvesFrom: '',
    fusionOf: [],
    artPrompt: '',
    artStatus: 'placeholder',
    artFile: '',
    ...stats,
  }
}

export const SPROUT = testCreature({ id: 'test-sprout', name: 'Test Sprout', cost: 1, element: 'Earth', hp: 2, attack: 1, defense: 1 })
export const EMBER_PUP = testCreature({ id: 'test-ember-pup', name: 'Test Ember Pup', cost: 1, element: 'Fire', hp: 1, attack: 2, defense: 0, keywords: ['Charge'] })
export const TIDE_GUARD = testCreature({ id: 'test-tide-guard', name: 'Test Tide Guard', cost: 2, element: 'Water', hp: 3, attack: 1, defense: 3 })
export const GALE_HAWK = testCreature({ id: 'test-gale-hawk', name: 'Test Gale Hawk', cost: 3, element: 'Wind', hp: 3, attack: 3, defense: 1, keywords: ['Flying'] })
export const STONE_GOLEM = testCreature({ id: 'test-stone-golem', name: 'Test Stone Golem', cost: 6, element: 'Earth', hp: 8, attack: 6, defense: 6 })
export const SHADE_TITAN = testCreature({ id: 'test-shade-titan', name: 'Test Shade Titan', cost: 8, element: 'Shadow', hp: 10, attack: 12, defense: 10 })

// Guard and Flying cards for the Milestone E2 tests. Not in TEST_CARDS, so the mixed
// test decks (and every older test) stay the same. Tough enough to survive one hit.
export const TEST_WALL = testCreature({ id: 'test-wall', name: 'Test Wall', cost: 2, element: 'Earth', hp: 6, attack: 1, defense: 2, keywords: ['Guard'] })
export const SKY_WARDEN = testCreature({ id: 'test-sky-warden', name: 'Test Sky Warden', cost: 3, element: 'Wind', hp: 6, attack: 1, defense: 2, keywords: ['Guard', 'Flying'] })

export const TEST_CARDS: Card[] = [SPROUT, EMBER_PUP, TIDE_GUARD, GALE_HAWK, STONE_GOLEM, SHADE_TITAN]
