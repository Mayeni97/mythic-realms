// npm run simulate -- [--games N] [--seed N | --seed date]
//
// Plays N seeded CPU vs CPU matches (default 1,000). Match i uses seed startSeed + i.
// Writes reports/balance.md, and one JSON file per failed match to reports/failures/.
// Exits with code 1 if any match broke an invariant, so CI turns red.
//
// --seed date starts from today's own block of 1,000 seeds (261129000 on 29 Nov 2026),
// so each nightly run plays new matches, and any of them can still be replayed.
// The flags are read by src/sim/args.ts.

import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseArgs } from '../src/sim/args'
import { SIMULATE_PREFIX, ownFailureFiles } from '../src/sim/failureFiles'
import { addResult, createSummary, renderReport } from '../src/sim/report'
import { runMatch } from '../src/sim/runMatch'

const REPORTS_DIR = 'reports'
const FAILURES_DIR = join(REPORTS_DIR, 'failures')

function main(): number {
  const now = new Date()
  // Any bad flag throws here, before old reports are touched.
  const { games, startSeed } = parseArgs(process.argv.slice(2), now)

  // Remove this simulator's old seed-*.json failures, so they are never mistaken for new ones.
  // npm run fuzz's files in the same folder are kept.
  mkdirSync(FAILURES_DIR, { recursive: true })
  for (const file of ownFailureFiles(readdirSync(FAILURES_DIR), SIMULATE_PREFIX)) rmSync(join(FAILURES_DIR, file))

  console.log(`Playing ${games} matches from seed ${startSeed}...`)
  const summary = createSummary()
  for (let i = 0; i < games; i++) {
    const result = runMatch(startSeed + i)
    addResult(summary, result)
    if (result.failure) {
      const file = join(FAILURES_DIR, `${SIMULATE_PREFIX}${result.seed}.json`)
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
