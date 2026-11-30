// Plays fuzz matches inside vitest, so `npm run coverage` measures what the
// tests AND fuzzing reach together. Skipped in a normal `npm test`: it only
// runs when FUZZ_GAMES is set (npm run coverage sets it).

import { describe, expect, it } from 'vitest'
import { setupFromSeed } from '../src/sim/fuzzSetup'
import { runFuzzMatch } from '../src/sim/runMatch'

// Vitest copies environment variables into import.meta.env.
const games = Number(import.meta.env.FUZZ_GAMES ?? 0)

describe.runIf(games > 0)('fuzz matches for coverage', () => {
  it(`plays ${games} fuzz matches`, { timeout: 600_000 }, () => {
    let failed = 0
    for (let seed = 1; seed <= games; seed++) {
      if (runFuzzMatch(setupFromSeed(seed)).failure) failed += 1
    }
    // Failures are reported by npm run fuzz; here we only want the coverage, so just log them.
    if (failed > 0) console.warn(`${failed} of ${games} fuzz matches failed; run npm run fuzz for details`)
    expect(games).toBeGreaterThan(0)
  })
})
