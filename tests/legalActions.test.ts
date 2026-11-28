import { describe, expect, it } from 'vitest'
import { applyAction, getLegalActions } from '../src/engine'
import { SPROUT, STONE_GOLEM } from './fixtures/testCards'
import { giveToHand, newMatch, placeCreature } from './helpers'

describe('getLegalActions', () => {
  it('lists only creatures the player can afford', () => {
    const state = newMatch()
    state.players[0].hand = []
    const cheap = giveToHand(state, 0, SPROUT) // cost 1
    giveToHand(state, 0, STONE_GOLEM) // cost 6, too expensive
    const summons = getLegalActions(state).filter((a) => a.type === 'summon')
    expect(summons).toEqual([{ type: 'summon', cardUid: cheap }])
  })

  it('lists attacks on the player and every enemy creature for ready creatures', () => {
    const state = newMatch()
    state.players[0].hand = []
    const attacker = placeCreature(state, 0, SPROUT)
    const enemy = placeCreature(state, 1, SPROUT)
    expect(getLegalActions(state)).toEqual([
      { type: 'attack', attackerUid: attacker, target: { kind: 'player' } },
      { type: 'attack', attackerUid: attacker, target: { kind: 'creature', uid: enemy } },
      { type: 'endTurn' },
    ])
  })

  it('always includes endTurn while the match is running', () => {
    expect(getLegalActions(newMatch())).toContainEqual({ type: 'endTurn' })
  })

  it('every listed action succeeds when applied', () => {
    const state = newMatch()
    placeCreature(state, 0, SPROUT)
    placeCreature(state, 1, SPROUT)
    for (const action of getLegalActions(state)) {
      expect(applyAction(state, action).ok).toBe(true)
    }
  })
})
