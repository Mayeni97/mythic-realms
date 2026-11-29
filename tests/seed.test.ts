// Tests for picking a match seed: random seeds and ?seed=... in the page address.

import { describe, expect, it } from 'vitest'
import { MAX_SEED, newBattle, randomSeed, seedFromAddress } from '../src/ui/matchSetup'

describe('randomSeed', () => {
  it('gives whole numbers the random generator can use', () => {
    for (let i = 0; i < 100; i++) {
      const seed = randomSeed()
      expect(Number.isInteger(seed)).toBe(true)
      expect(seed).toBeGreaterThanOrEqual(0)
      expect(seed).toBeLessThanOrEqual(MAX_SEED)
    }
  })

  it('gives different seeds on different calls', () => {
    const seeds = new Set(Array.from({ length: 20 }, () => randomSeed()))
    expect(seeds.size).toBeGreaterThan(1)
  })
})

describe('seedFromAddress', () => {
  it('reads the seed from the address', () => {
    expect(seedFromAddress('?seed=12345')).toBe(12345)
    expect(seedFromAddress('?debug=1&seed=7')).toBe(7)
    expect(seedFromAddress('?seed=0')).toBe(0)
    expect(seedFromAddress(`?seed=${MAX_SEED}`)).toBe(MAX_SEED)
  })

  it('returns null when there is no seed', () => {
    expect(seedFromAddress('')).toBeNull()
    expect(seedFromAddress('?debug=1')).toBeNull()
    expect(seedFromAddress('?seed=')).toBeNull()
  })

  it('returns null for seeds that are not whole numbers in range', () => {
    for (const bad of ['abc', '-5', '1.5', '12abc', '1e3', String(MAX_SEED + 1)]) {
      expect(seedFromAddress(`?seed=${bad}`)).toBeNull()
    }
  })
})

describe('match seed', () => {
  it('remembers the seed it started from', () => {
    expect(newBattle(12345).seed).toBe(12345)
  })

  it('replays the same match from the same seed', () => {
    expect(newBattle(12345)).toEqual(newBattle(12345))
  })
})
