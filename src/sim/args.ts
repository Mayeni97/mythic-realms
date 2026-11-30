// Read the simulator's command line flags: --games N and --seed N | --seed date.
// Kept apart from scripts/simulate.ts so it can be tested without touching the disk.

/** Matches played when --games is left out. */
export const DEFAULT_GAMES = 1000

/** The fixed starting seed, used when --seed is left out (pull request runs). */
export const DEFAULT_SEED = 1

/** Each UTC day owns this many seeds, so nightly runs of up to this many matches never repeat a match. */
export const SEEDS_PER_DAY = 1000

export interface SimulateOptions {
  games: number
  /** The seed of the first match. Match i uses startSeed + i. */
  startSeed: number
}

/**
 * The first seed of a UTC day's block: two digit year, month and day, times
 * SEEDS_PER_DAY. 29 Nov 2026 gives 261129000, so that night plays 261129000 to 261129999.
 * The largest, for 31 Dec 2099, still fits in the engine's 32-bit seeds.
 */
export function dateSeed(now: Date): number {
  const day = (now.getUTCFullYear() % 100) * 10000 + (now.getUTCMonth() + 1) * 100 + now.getUTCDate()
  return day * SEEDS_PER_DAY
}

/**
 * The text after a flag, or undefined when the flag is left out.
 * A flag with nothing after it, or followed by another flag, is an error.
 */
function readFlag(args: readonly string[], name: string): string | undefined {
  const i = args.indexOf(name)
  if (i === -1) return undefined
  const value = args[i + 1]
  if (value === undefined || value.startsWith('--')) throw new Error(`${name} needs a value`)
  return value
}

function wholeNumber(text: string, name: string): number {
  if (!/^\d+$/.test(text)) throw new Error(`${name} must be a whole number, got "${text}"`)
  return Number(text)
}

/** Turn the command line flags into options. Throws a plain message for any bad flag. */
export function parseArgs(args: readonly string[], now: Date): SimulateOptions {
  const gamesText = readFlag(args, '--games')
  const seedText = readFlag(args, '--seed')
  return {
    games: gamesText === undefined ? DEFAULT_GAMES : wholeNumber(gamesText, '--games'),
    startSeed:
      seedText === undefined ? DEFAULT_SEED : seedText === 'date' ? dateSeed(now) : wholeNumber(seedText, '--seed'),
  }
}
