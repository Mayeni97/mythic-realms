// npm run fuzz -- [--games N] [--seed N | --seed date]
//
// Plays N seeded fuzz matches (default 20,000). Match i uses seed startSeed + i,
// and the seed alone picks the players (random or CPU), the decks (random or
// from packs), the game mode, the second player bonus, and whether illegal moves are
// also sent (see src/sim/fuzzSetup.ts). Random vs random matches get 200 turns; any
// match with the CPU gets 100.
// Each failed match is shrunk to the smallest setup that still breaks the same rule.
// Writes reports/fuzz.md, and for each failure reports/failures/fuzz-seed-<seed>.json
// (and fuzz-seed-<seed>-shrunk.json when shrinking found a smaller match).
// Exits with code 1 if any match failed, so CI turns red.

import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { DEFAULT_FUZZ_GAMES, parseArgs } from '../src/sim/args'
import { FUZZ_PREFIX, ownFailureFiles } from '../src/sim/failureFiles'
import { addFuzzResult, createFuzzSummary, renderFuzzReport } from '../src/sim/fuzzReport'
import { setupFromSeed } from '../src/sim/fuzzSetup'
import { runFuzzMatch } from '../src/sim/runMatch'
import { shrinkFailure } from '../src/sim/shrink'

const REPORTS_DIR = 'reports'
const FAILURES_DIR = join(REPORTS_DIR, 'failures')
/** How often to print progress, in matches. */
const PROGRESS_EVERY = 5000

function main(): number {
  const now = new Date()
  // Any bad flag throws here, before old reports are touched.
  const { games, startSeed } = parseArgs(process.argv.slice(2), now, DEFAULT_FUZZ_GAMES)

  // Remove old fuzz failures only, so the simulator's own failure files are left alone.
  mkdirSync(FAILURES_DIR, { recursive: true })
  for (const file of ownFailureFiles(readdirSync(FAILURES_DIR), FUZZ_PREFIX)) rmSync(join(FAILURES_DIR, file))

  console.log(`Fuzzing ${games} matches from seed ${startSeed}...`)
  const summary = createFuzzSummary()
  for (let i = 0; i < games; i++) {
    const result = runFuzzMatch(setupFromSeed(startSeed + i))
    let shrunk = null
    if (result.failure) {
      shrunk = shrinkFailure(result)
      writeFileSync(join(FAILURES_DIR, `${FUZZ_PREFIX}seed-${result.seed}.json`), JSON.stringify(result, null, 2))
      if (shrunk) writeFileSync(join(FAILURES_DIR, `${FUZZ_PREFIX}seed-${result.seed}-shrunk.json`), JSON.stringify(shrunk, null, 2))
      const smaller = shrunk ? ` (shrunk to turn ${shrunk.failure?.turn}, deck of ${shrunk.setup.deckSize})` : ''
      console.log(`  Seed ${result.seed} failed on turn ${result.failure.turn}${smaller}: ${result.failure.problems[0]}`)
    }
    addFuzzResult(summary, result, shrunk)
    if ((i + 1) % PROGRESS_EVERY === 0) console.log(`  ${i + 1} / ${games} played, ${summary.failedGames} failed`)
  }

  const reportFile = join(REPORTS_DIR, 'fuzz.md')
  writeFileSync(reportFile, renderFuzzReport(summary, { startSeed, date: now.toISOString() }))
  console.log(`Wrote ${reportFile}. ${summary.failedGames} failed match(es) across ${summary.groups.size} rule(s).`)
  return summary.failedGames === 0 ? 0 : 1
}

try {
  process.exitCode = main()
} catch (err) {
  console.error((err as Error).message)
  process.exitCode = 2
}
