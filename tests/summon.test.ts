import { describe, expect, it } from 'vitest'
import { summonCreature } from '../src/engine'
import { EMBER_PUP, SPROUT, STONE_GOLEM, TIDE_GUARD } from './fixtures/testCards'
import { expectOk, giveToHand, newMatch, placeCreature } from './helpers'

describe('summonCreature', () => {
  it('moves the creature from hand to board and spends its cost', () => {
    const state = newMatch()
    const uid = giveToHand(state, 0, SPROUT)
    const after = expectOk(summonCreature(state, uid))

    const player = after.players[0]
    expect(player.hand.some((c) => c.uid === uid)).toBe(false)
    expect(player.creatures[0]).toMatchObject({ uid, currentHp: 2, currentDefense: 1, summonedThisTurn: true })
    expect(player.mana).toBe(0)
  })

  it('cannot summon without enough mana', () => {
    const state = newMatch() // 1 mana on turn 1
    const uid = giveToHand(state, 0, STONE_GOLEM) // costs 6
    const result = summonCreature(state, uid)
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.code).toBe('NOT_ENOUGH_MANA')
  })

  it('pays from this turn mana first, then from the reserve', () => {
    const state = newMatch()
    state.players[0].mana = 1
    state.players[0].manaReserve = 3
    const uid = giveToHand(state, 0, TIDE_GUARD) // costs 2
    const player = expectOk(summonCreature(state, uid)).players[0]
    expect(player.mana).toBe(0)
    expect(player.manaReserve).toBe(2)
  })

  it('cannot summon a sixth creature (board limit of 5)', () => {
    const state = newMatch()
    for (let i = 0; i < 5; i++) placeCreature(state, 0, SPROUT)
    const uid = giveToHand(state, 0, EMBER_PUP)
    const result = summonCreature(state, uid)
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.code).toBe('BOARD_FULL')
  })

  it('cannot summon a card that is not in hand', () => {
    const result = summonCreature(newMatch(), 99999)
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.code).toBe('CARD_NOT_IN_HAND')
  })

  it('does not change the original state', () => {
    const state = newMatch()
    const uid = giveToHand(state, 0, SPROUT)
    const snapshot = structuredClone(state)
    summonCreature(state, uid)
    expect(state).toEqual(snapshot)
  })
})
