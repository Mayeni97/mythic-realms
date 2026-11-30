import { describe, expect, it } from 'vitest'
import cards from '../src/data/sets/core.json'

// Sample test for Milestone A: proves Vitest runs and can read the card data file.
describe('card data', () => {
  it('core.json loads as an array', () => {
    expect(Array.isArray(cards)).toBe(true)
  })
})
