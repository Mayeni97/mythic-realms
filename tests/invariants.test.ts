// Simulator: the invariant checker. A clean match passes, and each broken rule,
// set up by hand, is reported on its own.

import { describe, expect, it } from 'vitest'
import { getCard, type MatchState } from '../src/engine'
import { checkInvariants } from '../src/sim/invariants'
import { SPROUT, TIDE_GUARD } from './fixtures/testCards'
import { newMatch, placeCreature } from './helpers'

const STONE_PLATE = getCard('earth-stone-plate') // +3 HP, +4 DEF
const SERENE_LAKE = getCard('water-serene-lake') // Water +1 HP
const GALE_SNARE = getCard('wind-gale-snare')

function creature(state: MatchState, uid: number) {
  return state.players[0].creatures.find((c) => c.uid === uid)!
}

describe('checkInvariants', () => {
  it('passes a fresh match', () => {
    expect(checkInvariants(null, newMatch())).toEqual([])
  })

  it('reports player HP above the starting HP', () => {
    const state = newMatch()
    state.players[1].hp = state.settings.startingHp + 1
    expect(checkInvariants(null, state)).toEqual(['Player 1 has 41 HP, above the starting 40'])
  })

  it('reports a mana reserve above the cap, but not one at the cap', () => {
    const state = newMatch()
    state.players[0].manaReserve = 10
    expect(checkInvariants(null, state)).toEqual([])
    state.players[0].manaReserve = 11
    expect(checkInvariants(null, state)).toEqual(['Player 0 has a mana reserve of 11, above the cap of 10'])
  })

  it('reports creature HP and defense above their max', () => {
    const state = newMatch()
    const uid = placeCreature(state, 0, SPROUT) // 2 HP, 1 DEF
    creature(state, uid).currentHp = 3
    creature(state, uid).currentDefense = 2
    expect(checkInvariants(null, state)).toEqual([
      `Player 0's Test Sprout (uid ${uid}) has 3 HP, above its max of 2`,
      `Player 0's Test Sprout (uid ${uid}) has 2 defense, above its max of 1`,
    ])
  })

  it('counts equipment bonuses in the max', () => {
    const state = newMatch()
    const uid = placeCreature(state, 0, SPROUT)
    const sprout = creature(state, uid)
    sprout.equipment.push({ uid: 9001, card: STONE_PLATE })
    sprout.currentHp = 5 // 2 + 3
    sprout.currentDefense = 5 // 1 + 4
    expect(checkInvariants(null, state)).toEqual([])
    sprout.currentHp = 6
    expect(checkInvariants(null, state)).toEqual([`Player 0's Test Sprout (uid ${uid}) has 6 HP, above its max of 5`])
  })

  it("counts the owner's environment aura in the max", () => {
    const state = newMatch()
    const uid = placeCreature(state, 0, TIDE_GUARD) // Water, 3 HP
    state.players[0].environment = { uid: 9002, card: SERENE_LAKE }
    creature(state, uid).currentHp = 4
    expect(checkInvariants(null, state)).toEqual([])

    // The aura belongs to player 0 only: the same creature on player 1's side is over its max.
    const enemy = placeCreature(state, 1, TIDE_GUARD)
    state.players[1].creatures[0].currentHp = 4
    expect(checkInvariants(null, state)).toEqual([`Player 1's Test Tide Guard (uid ${enemy}) has 4 HP, above its max of 3`])
  })

  it('reports too many creatures, traps and equipment', () => {
    const state = newMatch()
    for (let i = 0; i < 6; i++) placeCreature(state, 0, SPROUT)
    state.players[1].traps = [1, 2, 3, 4].map((n) => ({ uid: 9100 + n, card: GALE_SNARE, setOnTurn: 1 }))
    const sprout = state.players[0].creatures[0]
    sprout.equipment = [1, 2, 3].map((n) => ({ uid: 9200 + n, card: getCard('wind-gale-boots') }))
    expect(checkInvariants(null, state)).toEqual([
      'Player 0 has 6 creatures, above the limit of 5',
      `Player 0's Test Sprout (uid ${sprout.uid}) holds 3 equipment, above the limit of 2`,
      'Player 1 has 4 traps set, above the limit of 3',
    ])
  })

  it('reports a card in the environment slot that is not an environment', () => {
    const state = newMatch()
    state.players[0].environment = { uid: 9300, card: GALE_SNARE }
    expect(checkInvariants(null, state)).toEqual([
      "Player 0's environment slot holds Gale Snare, which is not an environment",
    ])
  })

  it('reports an action taken after the match was over', () => {
    const over = newMatch()
    over.phase = 'gameOver'
    over.winner = 0
    expect(checkInvariants(null, over)).toEqual([]) // a finished match is fine on its own
    expect(checkInvariants(over, over)).toEqual(['An action was taken after the match was over'])
  })

  it('reports a pending trap choice with no traps left to pick', () => {
    const state = newMatch()
    state.pendingTrap = { defender: 1, trigger: 'onEnemySummon', trapUids: [9400], triggeringUid: 1, attack: null }
    expect(checkInvariants(null, state)).toContain(
      'A trap choice is pending for Player 1, but none of its traps are still set',
    )
    state.players[1].traps = [{ uid: 9400, card: GALE_SNARE, setOnTurn: 1 }]
    expect(checkInvariants(null, state)).toEqual([])
  })

  it('reports a pending revive choice with no options in the graveyard', () => {
    const state = newMatch()
    state.pendingRevive = { chooser: 0, source: 'Resurrection', optionUids: [9500], maxCost: null }
    // getLegalActions still lists the stale option, so only the graveyard check catches this.
    expect(checkInvariants(null, state)).toEqual([
      'A revive choice is pending for Player 0, but none of its options are in the graveyard',
    ])
    state.players[0].graveyard = [{ uid: 9500, card: SPROUT }]
    expect(checkInvariants(null, state)).toEqual([])
  })
})
