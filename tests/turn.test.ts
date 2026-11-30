import { describe, expect, it } from 'vitest'
import { createMatch, endTurn, type MatchState } from '../src/engine'
import { expectOk, mixedDeck, newMatch } from './helpers'

/** End the current turn n times. */
function passTurns(state: MatchState, n: number): MatchState {
  let current = state
  for (let i = 0; i < n; i++) current = expectOk(endTurn(current))
  return current
}

describe('mana', () => {
  it('gains mana equal to the player own turn number', () => {
    let state = newMatch()
    expect(state.players[0].mana).toBe(1) // player 0, turn 1
    state = passTurns(state, 1)
    expect(state.players[1].mana).toBe(2) // player 1, their first turn, +1 from the default bonusManaTwoTurns
    state = passTurns(state, 1)
    expect(state.players[0].mana).toBe(2) // player 0, their second turn
  })

  it('starts at 2 mana in quick mode', () => {
    const state = createMatch(mixedDeck(), mixedDeck(), 1, { gameMode: 'quick' })
    expect(state.players[0].mana).toBe(2)
  })

  it('carries unspent mana into the reserve', () => {
    const state = passTurns(newMatch(), 1)
    expect(state.players[0].manaReserve).toBe(1)
    expect(state.players[0].mana).toBe(0)
  })

  it('caps the reserve at 10', () => {
    const state = newMatch()
    state.players[0].manaReserve = 9
    state.players[0].mana = 5
    expect(passTurns(state, 1).players[0].manaReserve).toBe(10)
  })
})

describe('drawing', () => {
  it('first player skips the draw on their first turn', () => {
    const state = newMatch()
    expect(state.players[0].hand).toHaveLength(7)
  })

  it('second player draws on their first turn', () => {
    const state = passTurns(newMatch(), 1)
    expect(state.players[1].hand).toHaveLength(8)
    expect(state.players[1].deck).toHaveLength(32)
  })

  it('first player draws from their second turn on', () => {
    const state = passTurns(newMatch(), 2)
    expect(state.players[0].hand).toHaveLength(8)
  })

  it('draws the top card of the deck', () => {
    const before = passTurns(newMatch(), 1)
    const topCard = before.players[0].deck[0]
    const after = passTurns(before, 1)
    expect(after.players[0].hand.at(-1)).toEqual(topCard)
  })
})

describe('endTurn', () => {
  it('switches the active player and advances the turn', () => {
    const state = passTurns(newMatch(), 1)
    expect(state.activePlayer).toBe(1)
    expect(state.turn).toBe(2)
  })
})
