// Milestone E6: equipment. Attaching pays the cost, the 2 equipment limit,
// bonuses apply everywhere, equipment survives evolution and goes to the
// graveyard with its creature, equipment effects fire, and the CPU equips well.

import { describe, expect, it } from 'vitest'
import {
  applyAction,
  attackOf,
  chooseAction,
  getCard,
  getLegalActions,
  maxDefenseOf,
  maxHpOf,
  type Action,
  type ActionResult,
  type MatchState,
} from '../src/engine'
import { SPROUT, STONE_GOLEM, testCreature } from './fixtures/testCards'
import { expectOk, giveToHand, newMatch, placeCreature } from './helpers'

const FLAME_BLADE = getCard('fire-flame-blade') // 2: +4 ATK, +1 HP
const STONE_PLATE = getCard('earth-stone-plate') // 3: +3 HP, +4 DEF
const GALE_BOOTS = getCard('wind-gale-boots') // 1: +2 ATK
const HALO = getCard('light-halo') // 3: +2 HP; start of turn: heal the creature by 2
const CURSED_FANG = getCard('shadow-cursed-fang') // 4: +5 ATK; when the creature dies: 3 damage to the enemy player

/** Player 0 to act, with an empty hand, plenty of mana and no reserve. */
function setup(seed = 42): MatchState {
  const state = newMatch(seed)
  state.players[0].hand = []
  state.players[0].mana = 10
  state.players[0].manaReserve = 0
  return state
}

function play(state: MatchState, action: Action): MatchState {
  return expectOk(applyAction(state, action))
}

function errorCode(result: ActionResult): string | null {
  return result.ok ? null : result.error.code
}

const equip = (cardUid: number, targetUid: number): Action => ({ type: 'equip', cardUid, targetUid })

/** Give player 0 this equipment and attach it to `targetUid`. */
function equipped(state: MatchState, card = FLAME_BLADE, targetUid = state.players[0].creatures[0].uid): MatchState {
  return play(state, equip(giveToHand(state, 0, card), targetUid))
}

describe('attaching equipment', () => {
  it('pays the cost, leaves the hand and attaches to the creature', () => {
    const state = setup()
    const sprout = placeCreature(state, 0, SPROUT)
    const blade = giveToHand(state, 0, FLAME_BLADE)

    const after = play(state, equip(blade, sprout))
    const creature = after.players[0].creatures[0]

    expect(after.players[0].mana).toBe(10 - FLAME_BLADE.cost)
    expect(after.players[0].hand).toEqual([])
    expect(creature.equipment).toEqual([{ uid: blade, card: FLAME_BLADE }])
  })

  it('holds at most 2 equipment per creature', () => {
    let state = setup()
    const sprout = placeCreature(state, 0, SPROUT)
    state = equipped(state, GALE_BOOTS, sprout)
    state = equipped(state, GALE_BOOTS, sprout)

    const third = giveToHand(state, 0, GALE_BOOTS)
    expect(errorCode(applyAction(state, equip(third, sprout)))).toBe('EQUIPMENT_FULL')
    expect(getLegalActions(state)).not.toContainEqual(equip(third, sprout))
  })

  it('rejects cards that are not equipment, enemy creatures, and equipment you cannot afford', () => {
    const state = setup()
    const mine = placeCreature(state, 0, SPROUT)
    const theirs = placeCreature(state, 1, SPROUT)

    expect(errorCode(applyAction(state, equip(giveToHand(state, 0, SPROUT), mine)))).toBe('NOT_EQUIPMENT')
    expect(errorCode(applyAction(state, equip(giveToHand(state, 0, FLAME_BLADE), theirs)))).toBe('TARGET_NOT_FOUND')
    state.players[0].mana = 1
    expect(errorCode(applyAction(state, equip(giveToHand(state, 0, FLAME_BLADE), mine)))).toBe('NOT_ENOUGH_MANA')
  })
})

describe('bonuses', () => {
  it('add to attack, HP and defense straight away', () => {
    const state = setup()
    placeCreature(state, 0, SPROUT) // 2 HP, 1 ATK, 1 DEF
    const after = equipped(equipped(state, FLAME_BLADE), STONE_PLATE)
    const creature = after.players[0].creatures[0]

    expect(attackOf(creature, null)).toBe(1 + 4)
    expect(maxHpOf(creature, null)).toBe(2 + 1 + 3)
    expect(maxDefenseOf(creature, null)).toBe(1 + 4)
    expect(creature).toMatchObject({ currentHp: 6, currentDefense: 5 })
  })

  it('make attacks hit harder', () => {
    const state = setup()
    const sprout = placeCreature(state, 0, SPROUT)
    const after = play(equipped(state), { type: 'attack', attackerUid: sprout, target: { kind: 'player' } })

    expect(after.players[1].hp).toBe(state.players[1].hp - (1 + 4))
  })

  it('raise the caps for healing and restoring defense', () => {
    const state = setup()
    placeCreature(state, 0, SPROUT)
    const after = equipped(state, STONE_PLATE)
    const creature = after.players[0].creatures[0]
    creature.currentHp = 1
    creature.currentDefense = 0

    const mend = getCard('water-tidal-mend') // heal all your creatures by 2, then restore 2 defense
    const healed = play(after, { type: 'castSpell', cardUid: giveToHand(after, 0, mend) }).players[0].creatures[0]
    expect(healed).toMatchObject({ currentHp: 3, currentDefense: 2 })
  })
})

describe('equipment and its creature', () => {
  it('stays attached when the creature evolves, which starts at full boosted HP', () => {
    const state = setup()
    const young = placeCreature(state, 0, getCard('fire-young-fire-drake'))
    const withPlate = equipped(state, STONE_PLATE, young)
    const drake = getCard('fire-fire-drake')

    const after = play(withPlate, { type: 'evolve', cardUid: giveToHand(withPlate, 0, drake), targetUid: young })
    const evolved = after.players[0].creatures[0]

    expect(evolved.card).toEqual(drake)
    expect(evolved.equipment.map((e) => e.card)).toEqual([STONE_PLATE])
    expect(evolved).toMatchObject({ currentHp: drake.hp! + 3, currentDefense: drake.defense! + 4 })
  })

  it('goes to the graveyard with its creature', () => {
    const state = setup()
    const attacker = placeCreature(state, 0, STONE_GOLEM) // 6 ATK
    const victim = placeCreature(state, 1, SPROUT)
    const blade = 9100
    state.players[1].creatures[0].equipment.push({ uid: blade, card: GALE_BOOTS })

    const after = play(state, { type: 'attack', attackerUid: attacker, target: { kind: 'creature', uid: victim } })

    expect(after.players[1].creatures).toEqual([])
    expect(after.players[1].graveyard.map((c) => c.uid)).toEqual([victim, blade])
  })

  it('fires its start of turn effect for the equipped creature', () => {
    const state = setup()
    placeCreature(state, 0, STONE_GOLEM)
    const withHalo = equipped(state, HALO)
    withHalo.players[0].creatures[0].currentHp = 3

    // Player 0's next turn starts after both players end a turn.
    const next = play(play(withHalo, { type: 'endTurn' }), { type: 'endTurn' })
    expect(next.players[0].creatures[0].currentHp).toBe(3 + 2)
  })

  it('skips its start of turn effect if its creature died and came back without it', () => {
    // Board order [shaker, raiser, wearer]. At the start of the turn the shaker hits
    // every friendly creature for 1, destroying the wearer (Halo goes to the graveyard).
    // The raiser then revives the top creature: the wearer, without Halo. Halo's
    // queued heal must not fire for that new body.
    const tough = { cost: 1, element: 'Earth' as const, hp: 50, attack: 0, defense: 0 }
    const shaker = testCreature({
      ...tough, id: 'test-shaker', name: 'Test Shaker',
      effects: [{ trigger: 'startOfTurn', action: 'dealDamage', target: 'allFriendlyCreatures', amount: 1 }],
    })
    const raiser = testCreature({
      ...tough, id: 'test-raiser', name: 'Test Raiser',
      effects: [{ trigger: 'startOfTurn', action: 'revive', target: 'ownerPlayer', amount: 1, pick: 'top' }],
    })
    const state = play(setup(), { type: 'endTurn' }) // player 1's turn; player 0's starts next
    state.players[0].graveyard = []
    placeCreature(state, 0, shaker)
    placeCreature(state, 0, raiser)
    const wearer = placeCreature(state, 0, SPROUT)
    const sprout = state.players[0].creatures[2]
    sprout.equipment.push({ uid: 9300, card: HALO })
    sprout.currentHp = 1

    const after = play(state, { type: 'endTurn' })

    expect(after.players[0].creatures.find((c) => c.uid === wearer)?.equipment).toEqual([]) // back, without Halo
    expect(after.effectLog.some((e) => e.kind === 'effect' && e.source === HALO.name)).toBe(false)
  })

  it('fires its on death effect when the equipped creature is destroyed', () => {
    const state = setup()
    const attacker = placeCreature(state, 0, STONE_GOLEM)
    const victim = placeCreature(state, 1, SPROUT)
    state.players[1].creatures[0].equipment.push({ uid: 9200, card: CURSED_FANG })

    const after = play(state, { type: 'attack', attackerUid: attacker, target: { kind: 'creature', uid: victim } })

    // Cursed Fang belongs to player 1, so its 3 damage hits player 0.
    expect(after.players[0].hp).toBe(state.players[0].hp - 3)
  })
})

describe('CPU and equipment', () => {
  it('attaches its most expensive equipment to its highest attack creature', () => {
    const state = setup()
    placeCreature(state, 0, SPROUT) // 1 ATK
    const golem = placeCreature(state, 0, STONE_GOLEM) // 6 ATK
    state.players[0].creatures.forEach((c) => (c.hasAttackedThisTurn = true)) // nothing to attack with
    giveToHand(state, 0, GALE_BOOTS)
    const fang = giveToHand(state, 0, CURSED_FANG)

    expect(chooseAction(state)?.action).toEqual(equip(fang, golem))
  })

  it('equips before attacking, so the bonus helps that turn', () => {
    const state = setup()
    const sprout = placeCreature(state, 0, SPROUT)
    const blade = giveToHand(state, 0, FLAME_BLADE)

    expect(chooseAction(state)?.action).toEqual(equip(blade, sprout))
  })
})
