// Read the simulator's and fuzz tester's command line flags: --games N and --seed N | --seed date.
// Kept apart from scripts/simulate.ts so it can be tested without touching the disk.

/** Matches played when --games is left out. */
export const DEFAULT_GAMES = 1000

/** Matches npm run fuzz plays when --games is left out. */
export const DEFAULT_FUZZ_GAMES = 20_000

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

/** The most matches one run may play, so a typo can't start a run that never ends. */
export const MAX_GAMES = 1_000_000

/** The largest seed: the engine's random generator works with 32-bit whole numbers (as MAX_SEED in the UI). */
export const MAX_SEED = 0xffffffff

const FLAGS = ['--games', '--seed'] as const
type Flag = (typeof FLAGS)[number]
const USAGE = 'Use --games N and --seed N or --seed date.'

function isFlag(text: string): text is Flag {
  return (FLAGS as readonly string[]).includes(text)
}

/**
 * Read every word on the command line as a flag followed by its value.
 * An unknown flag, a stray word, a repeated flag, or a flag with nothing after
 * it (or followed by another flag) is an error.
 */
function readFlags(args: readonly string[]): Map<Flag, string> {
  const values = new Map<Flag, string>()
  for (let i = 0; i < args.length; i += 2) {
    const name = args[i]
    if (!isFlag(name)) throw new Error(`Unknown flag "${name}". ${USAGE}`)
    if (values.has(name)) throw new Error(`${name} is given more than once`)
    const value = args[i + 1]
    if (value === undefined || value.startsWith('--')) throw new Error(`${name} needs a value`)
    values.set(name, value)
  }
  return values
}

/** A whole number from min to max. Anything bigger is refused before JavaScript could lose precision. */
function wholeNumber(text: string, name: string, min: number, max: number): number {
  if (!/^\d+$/.test(text)) throw new Error(`${name} must be a whole number, got "${text}"`)
  const value = Number(text)
  if (value < min || value > max) throw new Error(`${name} must be from ${min} to ${max}, got ${text}`)
  return value
}

/**
 * Turn the command line flags into options. Throws a plain message for any bad flag.
 * defaultGames is used when --games is left out: DEFAULT_GAMES for simulate, DEFAULT_FUZZ_GAMES for fuzz.
 */
export function parseArgs(args: readonly string[], now: Date, defaultGames = DEFAULT_GAMES): SimulateOptions {
  const flags = readFlags(args)
  const gamesText = flags.get('--games')
  const seedText = flags.get('--seed')
  const games = gamesText === undefined ? defaultGames : wholeNumber(gamesText, '--games', 1, MAX_GAMES)
  const startSeed =
    seedText === undefined
      ? DEFAULT_SEED
      : seedText === 'date'
        ? dateSeed(now)
        : wholeNumber(seedText, '--seed', 0, MAX_SEED)

  // Match i uses startSeed + i, so the last seed must fit too, or it would wrap round to another match.
  const lastSeed = startSeed + games - 1
  if (lastSeed > MAX_SEED) {
    throw new Error(`The last match would use seed ${lastSeed}, above the largest seed ${MAX_SEED}. Use a lower --seed or fewer --games.`)
  }
  return { games, startSeed }
}
