import { describe, expect, it } from 'vitest'
import { createMatch } from '../src/engine'
import { mixedDeck, newMatch } from './helpers'

describe('createMatch', () => {
  it('deals an opening hand of 7 to each player', () => {
    const state = newMatch()
    expect(state.players[0].hand).toHaveLength(7)
    expect(state.players[1].hand).toHaveLength(7)
  })

  it('leaves the rest of each 40 card deck as the draw pile', () => {
    const state = newMatch()
    expect(state.players[0].deck).toHaveLength(33)
    expect(state.players[1].deck).toHaveLength(33)
  })

  it('gives every card copy a unique uid', () => {
    const state = newMatch()
    const uids = state.players.flatMap((p) => [...p.deck, ...p.hand]).map((c) => c.uid)
    expect(new Set(uids).size).toBe(80)
  })

  it('starts on turn 1 with player 0 active and 40 HP each', () => {
    const state = newMatch()
    expect(state.turn).toBe(1)
    expect(state.activePlayer).toBe(0)
    expect(state.players.map((p) => p.hp)).toEqual([40, 40])
    expect(state.winner).toBeNull()
  })

  it('rejects a damage mode the engine cannot apply yet', () => {
    expect(() => createMatch(mixedDeck(), mixedDeck(), 1, { damageMode: 'subtract' })).toThrow(
      "damageMode 'subtract' is not implemented yet",
    )
  })

  it('rejects a deck that is not 40 cards', () => {
    expect(() => createMatch(mixedDeck(39), mixedDeck(), 1)).toThrow('Deck A must have 40 cards')
  })
})
