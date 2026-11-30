// Simulator: the match runner's turn limit. A match must end within the limit,
// including one that ends during the endTurn that moves past it.

import { describe, expect, it } from 'vitest'
import { runMatch, type MatchResult } from '../src/sim/runMatch'
import { LONG_TEST_MS } from './helpers'

/** The first seed whose match ends during an endTurn (start of turn damage, for example). */
function matchEndingOnEndTurn(): MatchResult {
  for (let seed = 1; seed <= 300; seed++) {
    const result = runMatch(seed)
    if (result.log.at(-1)?.action.type === 'endTurn') return result
  }
  throw new Error('No match in seeds 1 to 300 ended during an endTurn')
}

describe('runMatch turn limit', () => {
  it('passes a match that ends within the limit', () => {
    const result = runMatch(1)
    expect(result.failure).toBeNull()
    expect(result.winner).not.toBeNull()
  })

  it('fails a match still going past the limit', () => {
    const result = runMatch(1, { maxTurns: 3 })
    expect(result.failure).toEqual({ problems: ['The match did not end within 3 turns'], turn: 4 })
    expect(result.winner).toBeNull()
  })

  it(
    'fails a match that ends during the endTurn that moves past the limit',
    () => {
      const normal = matchEndingOnEndTurn()
      expect(normal.failure).toBeNull()

      // With the limit one turn lower, that last endTurn moves past it and ends the match at once.
      const result = runMatch(normal.seed, { maxTurns: normal.turns - 1 })
      expect(result.failure).toEqual({
        problems: [`The match ended on turn ${normal.turns}, past the ${normal.turns - 1} turn limit`],
        turn: normal.turns,
      })
      expect(result.winner).toBeNull()
    },
    LONG_TEST_MS,
  )
})
