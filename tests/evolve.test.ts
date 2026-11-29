// Evolution (spec section 7): full cost from hand, or pay only the difference
// to evolve an earlier form on the board.

import { describe, expect, it } from 'vitest'
import { applyAction, attack, evolveCreature, getCard, summonCreature, type Card } from '../src/engine'
import { SPROUT } from './fixtures/testCards'
import { expectOk, giveToHand, newMatch, placeCreature } from './helpers'

const YOUNG_DRAKE = getCard('fire-young-fire-drake') // cost 2
const FIRE_DRAKE = getCard('fire-fire-drake') // cost 4, evolves from Young Fire Drake
const YOUNG_GRIFFIN = getCard('wind-young-griffin') // a different earlier form

function errorCode(result: ReturnType<typeof evolveCreature>): string | undefined {
  return result.ok ? undefined : result.error.code
}

describe('evolved cards from hand', () => {
  it('can still be summoned at full cost, like any creature', () => {
    const state = newMatch()
    state.players[0].mana = 4
    const uid = giveToHand(state, 0, FIRE_DRAKE)
    const player = expectOk(summonCreature(state, uid)).players[0]
    expect(player.creatures.at(-1)?.uid).toBe(uid)
    expect(player.mana).toBe(0)
  })
})

describe('evolveCreature', () => {
  it('costs only the difference between the two forms', () => {
    const state = newMatch()
    state.players[0].mana = 3
    const young = placeCreature(state, 0, YOUNG_DRAKE)
    const drake = giveToHand(state, 0, FIRE_DRAKE)
    const player = expectOk(evolveCreature(state, drake, young)).players[0]
    expect(player.mana).toBe(1) // 3 - (4 - 2)
  })

  it('is rejected without enough mana for the difference', () => {
    const state = newMatch()
    state.players[0].mana = 1
    state.players[0].manaReserve = 0
    const young = placeCreature(state, 0, YOUNG_DRAKE)
    const drake = giveToHand(state, 0, FIRE_DRAKE)
    expect(errorCode(evolveCreature(state, drake, young))).toBe('NOT_ENOUGH_MANA')
  })

  it('needs the right earlier form', () => {
    const state = newMatch()
    state.players[0].mana = 10
    const griffin = placeCreature(state, 0, YOUNG_GRIFFIN)
    const drake = giveToHand(state, 0, FIRE_DRAKE)
    expect(errorCode(evolveCreature(state, drake, griffin))).toBe('WRONG_EARLIER_FORM')
  })

  it('rejects a card that does not evolve from anything', () => {
    const state = newMatch()
    state.players[0].mana = 10
    const young = placeCreature(state, 0, YOUNG_DRAKE)
    const sprout = giveToHand(state, 0, SPROUT)
    expect(errorCode(evolveCreature(state, sprout, young))).toBe('NOT_AN_EVOLUTION')
  })

  it('cannot evolve an enemy creature', () => {
    const state = newMatch()
    state.players[0].mana = 10
    const enemyYoung = placeCreature(state, 1, YOUNG_DRAKE)
    const drake = giveToHand(state, 0, FIRE_DRAKE)
    expect(errorCode(evolveCreature(state, drake, enemyYoung))).toBe('TARGET_NOT_FOUND')
  })

  it('puts the evolved card in the same slot and the earlier form in the graveyard', () => {
    const state = newMatch()
    state.players[0].mana = 10
    const left = placeCreature(state, 0, SPROUT)
    const young = placeCreature(state, 0, YOUNG_DRAKE)
    const right = placeCreature(state, 0, SPROUT)
    const drake = giveToHand(state, 0, FIRE_DRAKE)

    const player = expectOk(evolveCreature(state, drake, young)).players[0]
    expect(player.creatures.map((c) => c.uid)).toEqual([left, drake, right])
    expect(player.creatures[1].card.id).toBe(FIRE_DRAKE.id)
    expect(player.hand.some((c) => c.uid === drake)).toBe(false)
    expect(player.graveyard.at(-1)).toEqual({ uid: young, card: YOUNG_DRAKE })
  })

  it('starts the evolved creature at full HP and full defense', () => {
    const state = newMatch()
    state.players[0].mana = 10
    const young = placeCreature(state, 0, YOUNG_DRAKE)
    state.players[0].creatures[0].currentHp = 1
    state.players[0].creatures[0].currentDefense = 0
    const drake = giveToHand(state, 0, FIRE_DRAKE)

    const evolved = expectOk(evolveCreature(state, drake, young)).players[0].creatures[0]
    expect(evolved.currentHp).toBe(FIRE_DRAKE.hp)
    expect(evolved.currentDefense).toBe(FIRE_DRAKE.defense)
  })

  it('cannot attack the turn it evolves', () => {
    const state = newMatch()
    state.players[0].mana = 10
    const young = placeCreature(state, 0, YOUNG_DRAKE) // ready to attack before evolving
    const drake = giveToHand(state, 0, FIRE_DRAKE)
    const after = expectOk(evolveCreature(state, drake, young))

    const result = attack(after, drake, { kind: 'player' })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.code).toBe('SUMMONING_SICKNESS')
  })

  it('can attack the turn it evolves if it has Charge', () => {
    const chargeDrake: Card = { ...FIRE_DRAKE, id: 'test-charge-drake', keywords: ['Charge'] }
    const state = newMatch()
    state.players[0].mana = 10
    const young = placeCreature(state, 0, YOUNG_DRAKE)
    const drake = giveToHand(state, 0, chargeDrake)
    const after = expectOk(evolveCreature(state, drake, young))

    expect(attack(after, drake, { kind: 'player' }).ok).toBe(true)
  })

  it('works through applyAction and does not change the original state', () => {
    const state = newMatch()
    state.players[0].mana = 10
    const young = placeCreature(state, 0, YOUNG_DRAKE)
    const drake = giveToHand(state, 0, FIRE_DRAKE)
    const snapshot = structuredClone(state)

    expect(applyAction(state, { type: 'evolve', cardUid: drake, targetUid: young }).ok).toBe(true)
    expect(state).toEqual(snapshot)
  })
})
