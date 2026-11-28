import { describe, expect, it } from 'vitest'
import cards from '../src/data/cards.json'

// Sample test for Milestone A: proves Vitest runs and can read the card data file.
describe('card data', () => {
  it('cards.json loads as an array', () => {
    expect(Array.isArray(cards)).toBe(true)
  })
})
