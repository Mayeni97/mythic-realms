// Simulator: reading the command line flags, and the nightly seed blocks.

import { describe, expect, it } from 'vitest'
import { DEFAULT_GAMES, DEFAULT_SEED, MAX_GAMES, MAX_SEED, SEEDS_PER_DAY, dateSeed, parseArgs } from '../src/sim/args'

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

  it('refuses a misspelled flag or a stray word instead of using the defaults', () => {
    expect(() => parseArgs(['--gmaes', '1'], NOW)).toThrow('Unknown flag "--gmaes"')
    expect(() => parseArgs(['--games', '5', 'extra'], NOW)).toThrow('Unknown flag "extra"')
  })

  it('refuses a flag given twice', () => {
    expect(() => parseArgs(['--games', '5', '--games', '6'], NOW)).toThrow('--games is given more than once')
  })

  it('refuses zero games, and more than MAX_GAMES', () => {
    expect(() => parseArgs(['--games', '0'], NOW)).toThrow(`--games must be from 1 to ${MAX_GAMES}, got 0`)
    expect(() => parseArgs(['--games', String(MAX_GAMES + 1)], NOW)).toThrow('--games must be from 1')
    // So many digits that JavaScript turns it into Infinity: refused, not a run that never ends.
    expect(() => parseArgs(['--games', '9'.repeat(400)], NOW)).toThrow('--games must be from 1')
  })

  it('refuses a seed above the largest seed, but accepts the largest itself', () => {
    expect(parseArgs(['--games', '1', '--seed', String(MAX_SEED)], NOW).startSeed).toBe(MAX_SEED)
    expect(() => parseArgs(['--seed', String(MAX_SEED + 1)], NOW)).toThrow(`--seed must be from 0 to ${MAX_SEED}`)
    expect(() => parseArgs(['--seed', '9007199254740992'], NOW)).toThrow('--seed must be from 0')
  })

  it('refuses a run whose last seed would go past the largest seed', () => {
    expect(() => parseArgs(['--games', '2', '--seed', String(MAX_SEED)], NOW)).toThrow(
      `The last match would use seed ${MAX_SEED + 1}`,
    )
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
