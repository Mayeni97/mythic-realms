import { describe, expect, it } from 'vitest'
import { applyAction, getCard, getLegalActions } from '../src/engine'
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

  it('lists an evolve for each matching earlier form the player can afford', () => {
    const state = newMatch()
    state.players[0].hand = []
    state.players[0].mana = 2 // Young Fire Drake (2) into Fire Drake (4) costs 2
    const young1 = placeCreature(state, 0, getCard('fire-young-fire-drake'))
    const young2 = placeCreature(state, 0, getCard('fire-young-fire-drake'))
    placeCreature(state, 0, SPROUT) // not an earlier form of Fire Drake
    const drake = giveToHand(state, 0, getCard('fire-fire-drake'))

    const evolves = getLegalActions(state).filter((a) => a.type === 'evolve')
    expect(evolves).toEqual([
      { type: 'evolve', cardUid: drake, targetUid: young1 },
      { type: 'evolve', cardUid: drake, targetUid: young2 },
    ])
    state.players[0].mana = 1
    state.players[0].manaReserve = 0
    expect(getLegalActions(state).some((a) => a.type === 'evolve')).toBe(false)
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
