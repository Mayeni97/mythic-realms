// Milestone E4: spell cards. Casting pays the cost and sends the spell to the
// graveyard, its effects resolve in order, a spell with nothing to hit can't be
// cast, the CPU casts spells, and seeded CPU matches still finish.

import { describe, expect, it } from 'vitest'
import {
  STARTER_CARDS,
  applyAction,
  chooseAction,
  createMatch,
  getCard,
  getLegalActions,
  playCpuAction,
  type Action,
  type Card,
  type MatchState,
} from '../src/engine'
import { SPROUT, STONE_GOLEM, testCreature } from './fixtures/testCards'
import { LONG_TEST_MS, expectOk, giveToHand, newMatch, placeCreature } from './helpers'

const FIREBALL = getCard('fire-fireball') // 2: 4 damage to a random enemy creature, then 2 to the enemy player
const ROCKSLIDE = getCard('earth-rockslide') // 3: 3 damage to all enemy creatures
const SOUL_DRAIN = getCard('shadow-soul-drain') // 4: 6 to a random enemy creature, 4 to the enemy player, heal you 4
const TAILWIND = getCard('wind-tailwind') // 1: draw 2 cards

/** Player 0 to act, with an empty hand, plenty of mana and no reserve. */
function setup(seed = 42): MatchState {
  const state = newMatch(seed)
  state.players[0].hand = []
  state.players[0].mana = 10
  state.players[0].manaReserve = 0
  return state
}

const cast = (cardUid: number): Action => ({ type: 'castSpell', cardUid })

function isLegal(state: MatchState, action: Action): boolean {
  return getLegalActions(state).some((a) => JSON.stringify(a) === JSON.stringify(action))
}

describe('casting a spell', () => {
  it('pays the cost, leaves the hand and goes to the graveyard without taking a board slot', () => {
    const state = setup()
    placeCreature(state, 1, SPROUT)
    const uid = giveToHand(state, 0, FIREBALL)

    const after = expectOk(applyAction(state, cast(uid)))
    const me = after.players[0]

    expect(me.mana).toBe(10 - FIREBALL.cost)
    expect(me.hand.find((c) => c.uid === uid)).toBeUndefined()
    expect(me.graveyard.at(-1)).toEqual({ uid, card: FIREBALL })
    expect(me.creatures).toEqual([])
  })

  it('can be cast with a full board, since spells never take a slot', () => {
    const state = setup()
    for (let i = 0; i < state.settings.maxCreatures; i++) placeCreature(state, 0, SPROUT)
    const uid = giveToHand(state, 0, TAILWIND)

    expect(isLegal(state, cast(uid))).toBe(true)
    expect(expectOk(applyAction(state, cast(uid))).players[0].creatures).toHaveLength(state.settings.maxCreatures)
  })

  it('resolves its effects in order, with effect damage skipping defense', () => {
    const state = setup()
    state.players[0].hp = 30
    const golem = placeCreature(state, 1, STONE_GOLEM) // 8 HP, 6 DEF
    const uid = giveToHand(state, 0, SOUL_DRAIN)

    const after = expectOk(applyAction(state, cast(uid)))

    expect(after.effectLog.map((e) => (e.kind === 'effect' ? `${e.action}:${e.target.kind}` : e.kind))).toEqual([
      'dealDamage:creature',
      'dealDamage:player',
      'heal:player',
    ])
    expect(after.players[1].creatures.find((c) => c.uid === golem)).toMatchObject({ currentHp: 2, currentDefense: 6 })
    expect(after.players[1].hp).toBe(state.players[1].hp - 4)
    expect(after.players[0].hp).toBe(34)
  })

  it("can destroy a creature and set off that creature's onDeath effect", () => {
    const state = setup()
    const bomb = testCreature({
      id: 'test-bomb', name: 'Test Bomb', cost: 1, element: 'Fire', hp: 1, attack: 1, defense: 0,
      effects: [{ trigger: 'onDeath', action: 'dealDamage', target: 'enemyPlayer', amount: 3 }],
    })
    placeCreature(state, 1, bomb)
    const uid = giveToHand(state, 0, ROCKSLIDE)

    const after = expectOk(applyAction(state, cast(uid)))

    expect(after.players[1].creatures).toEqual([])
    expect(after.players[0].hp).toBe(state.players[0].hp - 3) // the bomb's owner's enemy is player 0
  })
})

describe('spells that cannot be cast', () => {
  it('rejects a spell with no valid target, and leaves it out of the legal actions', () => {
    const state = setup() // no enemy creatures
    const uid = giveToHand(state, 0, ROCKSLIDE)

    const result = applyAction(state, cast(uid))
    expect(result.ok || result.error.code).toBe('NO_VALID_TARGET')
    expect(isLegal(state, cast(uid))).toBe(false)

    placeCreature(state, 1, SPROUT)
    expect(isLegal(state, cast(uid))).toBe(true)
  })

  it('allows a spell when at least one of its effects has a target', () => {
    // Fireball: no enemy creature for the first effect, but the enemy player is always there.
    const state = setup()
    const uid = giveToHand(state, 0, FIREBALL)

    const after = expectOk(applyAction(state, cast(uid)))
    expect(after.players[1].hp).toBe(state.players[1].hp - 2)
  })

  it('rejects a spell you cannot afford', () => {
    const state = setup()
    state.players[0].mana = 1
    placeCreature(state, 1, SPROUT)
    const uid = giveToHand(state, 0, FIREBALL)

    const result = applyAction(state, cast(uid))
    expect(result.ok || result.error.code).toBe('NOT_ENOUGH_MANA')
  })

  it('rejects casting a creature, and summoning a spell', () => {
    const state = setup()
    const creature = giveToHand(state, 0, SPROUT)
    const spell = giveToHand(state, 0, TAILWIND)

    const castCreature = applyAction(state, cast(creature))
    expect(castCreature.ok || castCreature.error.code).toBe('NOT_A_SPELL')
    const summonSpell = applyAction(state, { type: 'summon', cardUid: spell })
    expect(summonSpell.ok || summonSpell.error.code).toBe('NOT_A_CREATURE')
  })
})

describe('CPU and spells', () => {
  it('casts a spell that would destroy an enemy creature, before summoning', () => {
    const state = setup()
    placeCreature(state, 1, SPROUT) // 2 HP: Fireball's 4 damage destroys it
    const fireball = giveToHand(state, 0, FIREBALL)
    giveToHand(state, 0, getCard('fire-ember-imp'))

    expect(chooseAction(state)?.action).toEqual(cast(fireball))
  })

  it('summons instead of casting when the spell would destroy nothing', () => {
    const state = setup()
    placeCreature(state, 1, STONE_GOLEM) // 8 HP: Fireball does not destroy it
    giveToHand(state, 0, FIREBALL)
    const imp = giveToHand(state, 0, getCard('fire-ember-imp'))

    expect(chooseAction(state)?.action).toEqual({ type: 'summon', cardUid: imp })
  })

  it("casts a spell when it can't summon anything", () => {
    const state = setup()
    const tailwind = giveToHand(state, 0, TAILWIND)

    expect(chooseAction(state)?.action).toEqual(cast(tailwind))
  })
})

describe('CPU vs CPU with spells', () => {
  it('finishes 50 seeded matches with a spell-heavy deck, each with a winner', () => {
    const spells = STARTER_CARDS.filter((c) => c.type === 'spell')
    const creatures = STARTER_CARDS.filter((c) => c.type === 'creature' && c.cost <= 3)
    // Every spell, mixed with cheap creatures so both sides have bodies to attack with.
    const pool: Card[] = [...spells, ...creatures]
    const deck = Array.from({ length: 40 }, (_, i) => pool[i % pool.length])

    let spellsCast = 0
    for (let seed = 1; seed <= 50; seed++) {
      let state = createMatch(deck, deck, seed)
      for (let moves = 0; state.phase !== 'gameOver'; moves++) {
        if (moves > 5000) throw new Error(`Seed ${seed} did not finish`)
        const move = playCpuAction(state)
        if (!move) throw new Error(`Seed ${seed}: CPU found no move in an unfinished match`)
        if (move.action.type === 'castSpell') spellsCast++
        state = expectOk(move.result)
      }
      expect(state.winner, `seed ${seed}`).not.toBeNull()
    }
    expect(spellsCast).toBeGreaterThan(0)
  }, LONG_TEST_MS)
})
