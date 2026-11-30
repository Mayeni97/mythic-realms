// Simulator: the match runner's turn limit. A match must end within the limit,
// including one that ends during the endTurn that moves past it. That last case
// uses hand-built decks, so it does not depend on the card pool.

import { describe, expect, it } from 'vitest'
import type { Card } from '../src/engine'
import { MAX_TURNS } from '../src/sim/invariants'
import { playMatch, runMatch, type MatchResult } from '../src/sim/runMatch'

/** A test-only environment whose only effect is 1 damage to the enemy player at the start of its owner's turn. */
const BURNING_FIELD: Card = {
  id: 'test-burning-field',
  set: 'test',
  name: 'Test Burning Field',
  type: 'environment',
  cost: 1,
  element: 'Fire',
  rarity: 'Common',
  family: 'Environment',
  keywords: [],
  effectText: '',
  effects: [{ trigger: 'startOfTurn', action: 'dealDamage', target: 'enemyPlayer', amount: 1 }],
  evolvesFrom: '',
  fusionOf: [],
  artPrompt: '',
  artStatus: 'placeholder',
  artFile: '',
}

/**
 * A match that always ends during an endTurn. Both decks are 40 Burning Fields,
 * so the only damage is start of turn damage, which fires during endTurn.
 * Players start at 3 HP, so the match is short. Both sides are the (seeded)
 * random player: the CPU only plays an environment once it has creatures of
 * that element on the board, so it would never play one here.
 */
function matchEndingOnEndTurn(maxTurns = MAX_TURNS): MatchResult {
  const deck = (): Card[] => Array<Card>(40).fill(BURNING_FIELD)
  return playMatch({ seed: 1, decks: [deck(), deck()], settings: { startingHp: 3 }, controllers: ['random', 'random'], maxTurns })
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

  it('fails a match that ends during the endTurn that moves past the limit', () => {
    const normal = matchEndingOnEndTurn()
    expect(normal.failure).toBeNull()
    expect(normal.winner).not.toBeNull()
    expect(normal.log.at(-1)?.action.type).toBe('endTurn')

    // With the limit one turn lower, that last endTurn moves past it and ends the match at once.
    const result = matchEndingOnEndTurn(normal.turns - 1)
    expect(result.failure).toEqual({
      problems: [`The match ended on turn ${normal.turns}, past the ${normal.turns - 1} turn limit`],
      turn: normal.turns,
    })
    expect(result.winner).toBeNull()
  })
})
