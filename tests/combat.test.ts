import { describe, expect, it } from 'vitest'
import { attack, endTurn, getLegalActions, summonCreature, type MatchState } from '../src/engine'
import { EMBER_PUP, GALE_HAWK, SHADE_TITAN, SPROUT, STONE_GOLEM, TIDE_GUARD } from './fixtures/testCards'
import { expectOk, giveToHand, newMatch, placeCreature } from './helpers'

function creature(state: MatchState, player: 0 | 1, uid: number) {
  return state.players[player].creatures.find((c) => c.uid === uid)
}

describe('summoning sickness and Charge', () => {
  it('a creature cannot attack the turn it is summoned', () => {
    const state = newMatch()
    const uid = giveToHand(state, 0, SPROUT)
    const summoned = expectOk(summonCreature(state, uid))
    const result = attack(summoned, uid, { kind: 'player' })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.code).toBe('SUMMONING_SICKNESS')
  })

  it('a creature with Charge can attack the turn it is summoned', () => {
    const state = newMatch()
    const uid = giveToHand(state, 0, EMBER_PUP)
    const summoned = expectOk(summonCreature(state, uid))
    const after = expectOk(attack(summoned, uid, { kind: 'player' }))
    expect(after.players[1].hp).toBe(38)
  })

  it('a creature can attack on its owner next turn', () => {
    const state = newMatch()
    const uid = giveToHand(state, 0, SPROUT)
    let current = expectOk(summonCreature(state, uid))
    current = expectOk(endTurn(current)) // player 1
    current = expectOk(endTurn(current)) // back to player 0
    expect(attack(current, uid, { kind: 'player' }).ok).toBe(true)
  })

  it('a creature can attack only once per turn', () => {
    const state = newMatch()
    const uid = placeCreature(state, 0, SPROUT)
    const once = expectOk(attack(state, uid, { kind: 'player' }))
    const twice = attack(once, uid, { kind: 'player' })
    expect(twice.ok).toBe(false)
    if (!twice.ok) expect(twice.error.code).toBe('ALREADY_ATTACKED')
  })
})

describe('buffer damage', () => {
  it('damage reduces defense first, then HP', () => {
    const state = newMatch()
    const attacker = placeCreature(state, 0, GALE_HAWK) // 3 attack
    const target = placeCreature(state, 1, TIDE_GUARD) // 3 HP, 3 DEF
    const after = expectOk(attack(state, attacker, { kind: 'creature', uid: target }))
    expect(creature(after, 1, target)).toMatchObject({ currentDefense: 0, currentHp: 3 })
  })

  it('damage beyond the defense carries through to HP', () => {
    const state = newMatch()
    const attacker = placeCreature(state, 0, STONE_GOLEM) // 6 attack
    const target = placeCreature(state, 1, SHADE_TITAN) // 10 HP, 10 DEF
    state.players[1].creatures[0].currentDefense = 4
    const after = expectOk(attack(state, attacker, { kind: 'creature', uid: target }))
    expect(creature(after, 1, target)).toMatchObject({ currentDefense: 0, currentHp: 8 })
  })

  it('broken defense stays broken on later turns', () => {
    const state = newMatch()
    const attacker = placeCreature(state, 0, GALE_HAWK) // 3 attack
    const target = placeCreature(state, 1, TIDE_GUARD) // 3 HP, 3 DEF
    let current = expectOk(attack(state, attacker, { kind: 'creature', uid: target }))
    current = expectOk(endTurn(current))
    current = expectOk(endTurn(current))
    expect(creature(current, 1, target)?.currentDefense).toBe(0)

    current = expectOk(attack(current, attacker, { kind: 'creature', uid: target }))
    expect(creature(current, 1, target)).toBeUndefined() // 3 damage straight to 3 HP
  })

  it('subtract mode is not implemented yet', () => {
    const state = newMatch()
    state.settings.damageMode = 'subtract'
    const attacker = placeCreature(state, 0, SPROUT)
    const target = placeCreature(state, 1, SPROUT)
    expect(() => attack(state, attacker, { kind: 'creature', uid: target })).toThrow('not implemented')
  })
})

describe('creature death', () => {
  it('a creature at 0 HP moves to its owner graveyard', () => {
    const state = newMatch()
    const attacker = placeCreature(state, 0, STONE_GOLEM) // 6 attack
    const target = placeCreature(state, 1, SPROUT) // 2 HP, 1 DEF
    const after = expectOk(attack(state, attacker, { kind: 'creature', uid: target }))
    expect(after.players[1].creatures).toHaveLength(0)
    expect(after.players[1].graveyard).toEqual([{ uid: target, card: SPROUT }])
    expect(after.players[0].graveyard).toHaveLength(0)
  })
})

describe('victory', () => {
  it('a player at 0 HP loses and the match records the winner', () => {
    const state = newMatch()
    state.players[1].hp = 6
    const attacker = placeCreature(state, 0, STONE_GOLEM) // 6 attack
    const after = expectOk(attack(state, attacker, { kind: 'player' }))
    expect(after.players[1].hp).toBe(0)
    expect(after.winner).toBe(0)
    expect(after.phase).toBe('gameOver')
  })

  it('HP does not go below 0', () => {
    const state = newMatch()
    state.players[1].hp = 2
    const attacker = placeCreature(state, 0, SHADE_TITAN) // 12 attack
    expect(expectOk(attack(state, attacker, { kind: 'player' })).players[1].hp).toBe(0)
  })

  it('no actions are allowed once the match is over', () => {
    const state = newMatch()
    state.players[1].hp = 1
    const attacker = placeCreature(state, 0, SPROUT)
    const over = expectOk(attack(state, attacker, { kind: 'player' }))
    const result = endTurn(over)
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.code).toBe('GAME_OVER')
    expect(getLegalActions(over)).toEqual([])
  })
})
