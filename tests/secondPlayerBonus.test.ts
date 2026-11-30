// The second player bonus offsets the advantage of going first.
// Each test picks its bonus explicitly, so they keep working if the default changes.

import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, createMatch, endTurn, type MatchState, type Settings } from '../src/engine'
import { expectOk, mixedDeck } from './helpers'

function matchWith(overrides: Partial<Settings>): MatchState {
  return createMatch(mixedDeck(), mixedDeck(), 42, overrides)
}

/** End the current turn n times. */
function passTurns(state: MatchState, n: number): MatchState {
  let current = state
  for (let i = 0; i < n; i++) current = expectOk(endTurn(current))
  return current
}

/** The mana player 1 has at the start of each of their first `turns` turns. */
function secondPlayerManaCurve(state: MatchState, turns: number): number[] {
  const curve: number[] = []
  let current = passTurns(state, 1)
  for (let i = 0; i < turns; i++) {
    curve.push(current.players[1].mana)
    current = passTurns(current, 2)
  }
  return curve
}

describe('second player bonus', () => {
  it('defaults to bonusManaTwoTurns', () => {
    expect(DEFAULT_SETTINGS.secondPlayerBonus).toBe('bonusManaTwoTurns')
  })

  describe('none', () => {
    it('gives both players 7 cards and the normal mana curve', () => {
      const state = matchWith({ secondPlayerBonus: 'none' })
      expect(state.players[0].hand).toHaveLength(7)
      expect(state.players[1].hand).toHaveLength(7)
      expect(secondPlayerManaCurve(state, 2)).toEqual([1, 2])
    })
  })

  describe('extraCard', () => {
    it('deals the second player 8 cards and leaves 32 in their deck', () => {
      const state = matchWith({ secondPlayerBonus: 'extraCard' })
      expect(state.players[1].hand).toHaveLength(8)
      expect(state.players[1].deck).toHaveLength(32)
    })

    it('still deals the first player 7 cards', () => {
      const state = matchWith({ secondPlayerBonus: 'extraCard' })
      expect(state.players[0].hand).toHaveLength(7)
      expect(state.players[0].deck).toHaveLength(33)
    })

    it('gives no extra mana', () => {
      expect(secondPlayerManaCurve(matchWith({ secondPlayerBonus: 'extraCard' }), 1)).toEqual([1])
    })
  })

  describe('bonusMana', () => {
    it('gives the second player 1 extra mana on their first turn only', () => {
      expect(secondPlayerManaCurve(matchWith({ secondPlayerBonus: 'bonusMana' }), 3)).toEqual([2, 2, 3])
    })

    it('gives the first player no bonus', () => {
      let state = matchWith({ secondPlayerBonus: 'bonusMana' })
      expect(state.players[0].mana).toBe(1)
      state = passTurns(state, 2)
      expect(state.players[0].mana).toBe(2)
    })

    it('gives no extra card', () => {
      expect(matchWith({ secondPlayerBonus: 'bonusMana' }).players[1].hand).toHaveLength(7)
    })

    it('banks the bonus mana into the reserve if unspent', () => {
      const state = passTurns(matchWith({ secondPlayerBonus: 'bonusMana' }), 2)
      expect(state.players[1].manaReserve).toBe(2)
    })

    it('stacks with quick mode', () => {
      const state = matchWith({ secondPlayerBonus: 'bonusMana', gameMode: 'quick' })
      expect(state.players[0].mana).toBe(2)
      expect(secondPlayerManaCurve(state, 2)).toEqual([3, 3])
    })
  })

  describe('both', () => {
    it('deals the second player 8 cards and the first player 7', () => {
      const state = matchWith({ secondPlayerBonus: 'both' })
      expect(state.players[0].hand).toHaveLength(7)
      expect(state.players[1].hand).toHaveLength(8)
      expect(state.players[1].deck).toHaveLength(32)
    })

    it('gives the second player 1 extra mana on their first turn only', () => {
      expect(secondPlayerManaCurve(matchWith({ secondPlayerBonus: 'both' }), 3)).toEqual([2, 2, 3])
    })
  })

  describe('bonusManaTwoTurns', () => {
    it('gives the second player 1 extra mana on each of their first two turns', () => {
      expect(secondPlayerManaCurve(matchWith({ secondPlayerBonus: 'bonusManaTwoTurns' }), 3)).toEqual([2, 3, 3])
    })

    it('gives the first player no bonus and the second player no extra card', () => {
      let state = matchWith({ secondPlayerBonus: 'bonusManaTwoTurns' })
      expect(state.players[1].hand).toHaveLength(7)
      expect(state.players[0].mana).toBe(1)
      state = passTurns(state, 2)
      expect(state.players[0].mana).toBe(2)
    })

    it('stacks with quick mode', () => {
      const state = matchWith({ secondPlayerBonus: 'bonusManaTwoTurns', gameMode: 'quick' })
      expect(secondPlayerManaCurve(state, 3)).toEqual([3, 4, 4])
    })
  })
})
