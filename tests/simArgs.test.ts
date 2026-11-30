// Simulator: reading the command line flags, and the nightly seed blocks.

import { describe, expect, it } from 'vitest'
import { DEFAULT_GAMES, DEFAULT_SEED, SEEDS_PER_DAY, dateSeed, parseArgs } from '../src/sim/args'

const NOW = new Date('2026-11-29T03:00:00Z')

describe('parseArgs', () => {
  it('uses the defaults when the flags are left out', () => {
    expect(parseArgs([], NOW)).toEqual({ games: DEFAULT_GAMES, startSeed: DEFAULT_SEED })
  })

  it('reads --games and a numeric --seed', () => {
    expect(parseArgs(['--games', '200', '--seed', '42'], NOW)).toEqual({ games: 200, startSeed: 42 })
  })

  it("reads --seed date as the day's first seed", () => {
    expect(parseArgs(['--seed', 'date'], NOW).startSeed).toBe(261129000)
  })

  it('refuses a flag with nothing after it', () => {
    expect(() => parseArgs(['--games'], NOW)).toThrow('--games needs a value')
    expect(() => parseArgs(['--games', '5', '--seed'], NOW)).toThrow('--seed needs a value')
  })

  it('refuses a flag followed by another flag', () => {
    expect(() => parseArgs(['--games', '--seed', '5'], NOW)).toThrow('--games needs a value')
  })

  it('refuses a value that is not a whole number', () => {
    expect(() => parseArgs(['--games', 'x'], NOW)).toThrow('--games must be a whole number, got "x"')
  })
})

describe('dateSeed', () => {
  /** The seeds a full nightly run on this day plays. */
  function block(iso: string): [number, number] {
    const first = dateSeed(new Date(iso))
    return [first, first + SEEDS_PER_DAY - 1]
  }

  it('gives consecutive days blocks that never overlap', () => {
    const pairs = [
      ['2026-11-29', '2026-11-30'], // a normal day
      ['2026-11-30', '2026-12-01'], // a month change
      ['2026-12-31', '2027-01-01'], // a year change
    ]
    for (const [today, tomorrow] of pairs) {
      const [, lastToday] = block(`${today}T03:00:00Z`)
      const [firstTomorrow] = block(`${tomorrow}T03:00:00Z`)
      expect(firstTomorrow).toBeGreaterThan(lastToday)
    }
  })

  it('uses the UTC date, whatever the time of day', () => {
    expect(dateSeed(new Date('2026-11-29T00:00:00Z'))).toBe(dateSeed(new Date('2026-11-29T23:59:59Z')))
  })

  it('stays within the 32-bit seed range up to 2099', () => {
    const [, last] = block('2099-12-31T03:00:00Z')
    expect(last).toBeLessThanOrEqual(0xffffffff)
  })
})
