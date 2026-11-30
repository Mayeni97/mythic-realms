// npm run simulate -- [--games N] [--seed N | --seed date]
//
// Plays N seeded CPU vs CPU matches (default 1,000). Match i uses seed startSeed + i.
// Writes reports/balance.md, and one JSON file per failed match to reports/failures/.
// Exits with code 1 if any match broke an invariant, so CI turns red.
//
// --seed date uses today's UTC date as the starting seed (20261129 on 29 Nov 2026),
// so the nightly run covers new matches each night and can still be replayed.

import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { addResult, createSummary, renderReport } from '../src/sim/report'
import { runMatch } from '../src/sim/runMatch'

const DEFAULT_GAMES = 1000
/** The fixed starting seed, used when --seed is left out (pull request runs). */
const DEFAULT_SEED = 1

const REPORTS_DIR = 'reports'
const FAILURES_DIR = join(REPORTS_DIR, 'failures')

/** Today's UTC date as a number, for example 20261129. */
function dateSeed(now: Date): number {
  return now.getUTCFullYear() * 10000 + (now.getUTCMonth() + 1) * 100 + now.getUTCDate()
}

function readFlag(args: string[], name: string): string | undefined {
  const i = args.indexOf(name)
  return i === -1 ? undefined : args[i + 1]
}

function wholeNumber(text: string, name: string): number {
  if (!/^\d+$/.test(text)) throw new Error(`${name} must be a whole number, got "${text}"`)
  return Number(text)
}

function main(): number {
  const args = process.argv.slice(2)
  const now = new Date()
  const gamesText = readFlag(args, '--games')
  const seedText = readFlag(args, '--seed')
  const games = gamesText === undefined ? DEFAULT_GAMES : wholeNumber(gamesText, '--games')
  const startSeed =
    seedText === undefined ? DEFAULT_SEED : seedText === 'date' ? dateSeed(now) : wholeNumber(seedText, '--seed')

  // Start from a clean failures folder, so old failures are never mistaken for new ones.
  rmSync(FAILURES_DIR, { recursive: true, force: true })
  mkdirSync(FAILURES_DIR, { recursive: true })

  console.log(`Playing ${games} matches from seed ${startSeed}...`)
  const summary = createSummary()
  for (let i = 0; i < games; i++) {
    const result = runMatch(startSeed + i)
    addResult(summary, result)
    if (result.failure) {
      const file = join(FAILURES_DIR, `seed-${result.seed}.json`)
      writeFileSync(file, JSON.stringify(result, null, 2))
      console.log(`  Seed ${result.seed} failed on turn ${result.failure.turn}: ${result.failure.problems.join('; ')}`)
    }
  }

  const reportFile = join(REPORTS_DIR, 'balance.md')
  writeFileSync(reportFile, renderReport(summary, { startSeed, date: now.toISOString() }))
  console.log(`Wrote ${reportFile}. ${summary.failures.length} invariant failure(s).`)
  return summary.failures.length === 0 ? 0 : 1
}

try {
  process.exitCode = main()
} catch (err) {
  console.error((err as Error).message)
  process.exitCode = 2
}
