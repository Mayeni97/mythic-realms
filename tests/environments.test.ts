// Milestone F2: environments. Playing pays the cost and fills the one slot,
// replacing sends the old one to the graveyard, auras only boost the owner's
// matching creatures, bonuses are removed (and HP capped) when it leaves,
// upgrading pays only the difference, startOfTurn effects fire, and the CPU
// plays and upgrades environments.

import { describe, expect, it } from 'vitest'
import {
  applyAction,
  attackOf,
  chooseAction,
  getCard,
  getLegalActions,
  maxDefenseOf,
  maxHpOf,
  upgradeCost,
  type Action,
  type ActionResult,
  type MatchState,
} from '../src/engine'
import { SPROUT, TIDE_GUARD, testCreature } from './fixtures/testCards'
import { expectOk, giveToHand, newMatch, placeCreature } from './helpers'

const SERENE_LAKE = getCard('water-serene-lake') // 2: Water +1 HP; start of turn: restore 1 DEF to all your creatures
const FROZEN_LAKE = getCard('water-frozen-lake') // 4, upgrades Serene Lake: Water +1 ATK, +1 HP, +2 DEF
const VOLCANIC_RIDGE = getCard('fire-volcanic-ridge') // 3: Fire +2 ATK, +1 HP; start of turn: 1 damage to the enemy player
const FIREBALL = getCard('fire-fireball')

/** Player 0 to act, with an empty hand, plenty of mana and no reserve. */
function setup(seed = 42): MatchState {
  const state = newMatch(seed)
  for (const player of state.players) {
    player.hand = []
    player.mana = 10
    player.manaReserve = 0
  }
  return state
}

function play(state: MatchState, action: Action): MatchState {
  return expectOk(applyAction(state, action))
}

function errorCode(result: ActionResult): string | null {
  return result.ok ? null : result.error.code
}

/** Give player 0 this environment and play it at full cost. */
function played(state: MatchState, card = SERENE_LAKE): MatchState {
  return play(state, { type: 'playEnvironment', cardUid: giveToHand(state, 0, card) })
}

describe('playing an environment', () => {
  it('pays the cost, leaves the hand and fills the slot', () => {
    const state = setup()
    const uid = giveToHand(state, 0, SERENE_LAKE)

    const after = play(state, { type: 'playEnvironment', cardUid: uid })

    expect(after.players[0].mana).toBe(10 - SERENE_LAKE.cost)
    expect(after.players[0].hand).toHaveLength(0)
    expect(after.players[0].environment).toEqual({ uid, card: SERENE_LAKE })
    expect(after.players[1].environment).toBeNull()
    expect(state.players[0].environment).toBeNull() // the input state is not changed
  })

  it('refuses a card that is not an environment, or one you cannot pay for', () => {
    const state = setup()
    const fireball = giveToHand(state, 0, FIREBALL)
    expect(errorCode(applyAction(state, { type: 'playEnvironment', cardUid: fireball }))).toBe('NOT_AN_ENVIRONMENT')

    const lake = giveToHand(state, 0, SERENE_LAKE)
    state.players[0].mana = 1
    expect(errorCode(applyAction(state, { type: 'playEnvironment', cardUid: lake }))).toBe('NOT_ENOUGH_MANA')
    expect(getLegalActions(state)).not.toContainEqual({ type: 'playEnvironment', cardUid: lake })
  })

  it('sends the environment already in the slot to the graveyard', () => {
    const state = played(setup(), SERENE_LAKE)
    const lakeUid = state.players[0].environment!.uid

    const after = played(state, VOLCANIC_RIDGE)

    expect(after.players[0].environment!.card).toEqual(VOLCANIC_RIDGE)
    expect(after.players[0].graveyard).toEqual([{ uid: lakeUid, card: SERENE_LAKE }])
  })

  it('is listed as a legal move, even when replacing the one in the slot', () => {
    const state = played(setup(), SERENE_LAKE)
    const ridge = giveToHand(state, 0, VOLCANIC_RIDGE)
    expect(getLegalActions(state)).toContainEqual({ type: 'playEnvironment', cardUid: ridge })
  })
})

describe('auras', () => {
  it("boost only the owner's creatures of the matching element", () => {
    const state = setup()
    const ownWater = placeCreature(state, 0, TIDE_GUARD) // Water: 3 HP, 1 ATK, 3 DEF
    const ownEarth = placeCreature(state, 0, SPROUT) // Earth: 2 HP, 1 ATK, 1 DEF
    const enemyWater = placeCreature(state, 1, TIDE_GUARD)

    const after = played(state, FROZEN_LAKE) // full cost, nothing to upgrade
    const [water, earth] = after.players[0].creatures
    const enemy = after.players[1].creatures[0]
    const env = after.players[0].environment

    expect(water.uid).toBe(ownWater)
    expect(attackOf(water, env)).toBe(1 + 1)
    expect(maxHpOf(water, env)).toBe(3 + 1)
    expect(maxDefenseOf(water, env)).toBe(3 + 2)
    expect(water).toMatchObject({ currentHp: 4, currentDefense: 5 }) // gained straight away

    expect(earth.uid).toBe(ownEarth)
    expect(attackOf(earth, env)).toBe(1)
    expect(earth).toMatchObject({ currentHp: 2, currentDefense: 1 })

    // The enemy's Water creature gets nothing, even measured against your environment's owner.
    expect(enemy.uid).toBe(enemyWater)
    expect(enemy).toMatchObject({ currentHp: 3, currentDefense: 3 })
    expect(attackOf(enemy, after.players[1].environment)).toBe(1)
  })

  it('apply to creatures summoned while the environment is in play', () => {
    const state = played(setup(), FROZEN_LAKE)
    const after = play(state, { type: 'summon', cardUid: giveToHand(state, 0, TIDE_GUARD) })
    expect(after.players[0].creatures[0]).toMatchObject({ currentHp: 4, currentDefense: 5 })
  })

  it('add to attack damage', () => {
    const state = setup()
    const attacker = placeCreature(state, 0, TIDE_GUARD)
    const boosted = played(state, FROZEN_LAKE)

    const after = play(boosted, { type: 'attack', attackerUid: attacker, target: { kind: 'player' } })

    expect(after.players[1].hp).toBe(40 - 2)
  })

  it('raise the heal cap', () => {
    const state = setup()
    placeCreature(state, 0, TIDE_GUARD)
    const boosted = played(state, SERENE_LAKE) // +1 HP: max 4
    boosted.players[0].creatures[0].currentHp = 1
    boosted.players[0].creatures[0].currentDefense = 0
    // Serene Lake restores 1 defense at the start of your turn; the cap is 3 (no defense bonus).
    const next = play(play(boosted, { type: 'endTurn' }), { type: 'endTurn' })
    expect(next.players[0].creatures[0].currentDefense).toBe(1)
  })
})

describe('when an environment leaves play', () => {
  it('removes its bonuses and caps HP and defense at the new maximum', () => {
    const state = setup()
    placeCreature(state, 0, TIDE_GUARD) // full: 4 HP, 5 DEF under Frozen Lake
    placeCreature(state, 0, TIDE_GUARD) // will be damaged to 2 HP, 1 DEF
    const boosted = played(state, FROZEN_LAKE)
    boosted.players[0].creatures[1].currentHp = 2
    boosted.players[0].creatures[1].currentDefense = 1

    const after = played(boosted, VOLCANIC_RIDGE) // Fire: no bonus for Water creatures
    const [full, damaged] = after.players[0].creatures

    expect(full).toMatchObject({ currentHp: 3, currentDefense: 3 }) // capped at the printed card
    expect(attackOf(full, after.players[0].environment)).toBe(1)
    expect(damaged).toMatchObject({ currentHp: 2, currentDefense: 1 }) // already below the cap: unchanged
  })

  it('destroys a creature that the cap brings to 0 HP', () => {
    // A 0 HP card only stays alive thanks to the aura's HP bonus.
    const wisp = testCreature({ id: 'test-wisp', name: 'Test Wisp', cost: 1, element: 'Water', hp: 0, attack: 1, defense: 0 })
    const state = setup()
    const wispUid = placeCreature(state, 0, wisp)
    const boosted = played(state, SERENE_LAKE)
    expect(boosted.players[0].creatures[0]).toMatchObject({ uid: wispUid, currentHp: 1 })

    const after = played(boosted, VOLCANIC_RIDGE)

    expect(after.players[0].creatures).toHaveLength(0)
    expect(after.players[0].graveyard.map((c) => c.uid)).toContain(wispUid)
  })
})

describe('upgrading an environment', () => {
  it('pays only the cost difference and sends the earlier form to the graveyard', () => {
    const state = played(setup(), SERENE_LAKE) // 10 - 2 = 8 mana left
    const lakeUid = state.players[0].environment!.uid
    const frozen = giveToHand(state, 0, FROZEN_LAKE)

    const after = play(state, { type: 'upgradeEnvironment', cardUid: frozen })

    expect(upgradeCost(FROZEN_LAKE, SERENE_LAKE)).toBe(2)
    expect(after.players[0].mana).toBe(8 - 2)
    expect(after.players[0].environment).toEqual({ uid: frozen, card: FROZEN_LAKE })
    expect(after.players[0].graveyard).toEqual([{ uid: lakeUid, card: SERENE_LAKE }])
  })

  it("swaps the earlier form's bonuses for the upgrade's", () => {
    const state = setup()
    placeCreature(state, 0, TIDE_GUARD)
    const lake = played(state, SERENE_LAKE) // 4 HP, 3 DEF
    const after = play(lake, { type: 'upgradeEnvironment', cardUid: giveToHand(lake, 0, FROZEN_LAKE) })
    expect(after.players[0].creatures[0]).toMatchObject({ currentHp: 4, currentDefense: 5 })
  })

  it('only works on its earlier form, and only for upgrade cards', () => {
    const state = setup()
    const frozen = giveToHand(state, 0, FROZEN_LAKE)
    expect(errorCode(applyAction(state, { type: 'upgradeEnvironment', cardUid: frozen }))).toBe('NO_EARLIER_ENVIRONMENT')

    const ridge = played(state, VOLCANIC_RIDGE)
    expect(errorCode(applyAction(ridge, { type: 'upgradeEnvironment', cardUid: frozen }))).toBe('NO_EARLIER_ENVIRONMENT')
    const lake = giveToHand(ridge, 0, SERENE_LAKE)
    expect(errorCode(applyAction(ridge, { type: 'upgradeEnvironment', cardUid: lake }))).toBe('NOT_AN_UPGRADE')
  })

  it('needs mana for the difference', () => {
    const state = played(setup(), SERENE_LAKE)
    state.players[0].mana = 1
    const frozen = giveToHand(state, 0, FROZEN_LAKE)
    expect(errorCode(applyAction(state, { type: 'upgradeEnvironment', cardUid: frozen }))).toBe('NOT_ENOUGH_MANA')
    state.players[0].mana = 2
    expect(getLegalActions(state)).toContainEqual({ type: 'upgradeEnvironment', cardUid: frozen })
  })

  it('can also be played at full cost into an empty slot', () => {
    const state = setup()
    const after = played(state, FROZEN_LAKE)
    expect(after.players[0].mana).toBe(10 - FROZEN_LAKE.cost)
    expect(after.players[0].environment!.card).toEqual(FROZEN_LAKE)
  })
})

describe('environment start of turn effects', () => {
  it("fire at the start of their owner's turn only", () => {
    const state = played(setup(), VOLCANIC_RIDGE)
    const cpuTurn = play(state, { type: 'endTurn' })
    expect(cpuTurn.players[1].hp).toBe(40) // the CPU's turn: nothing yet

    const yourTurn = play(cpuTurn, { type: 'endTurn' })
    expect(yourTurn.players[1].hp).toBe(40 - 1)
    expect(yourTurn.effectLog).toContainEqual(
      expect.objectContaining({ kind: 'effect', source: 'Volcanic Ridge', owner: 0, action: 'dealDamage', amount: 1 }),
    )
  })

  it('stop once the environment has left play', () => {
    const state = played(setup(), VOLCANIC_RIDGE)
    const cpuTurn = play(state, { type: 'endTurn' })
    cpuTurn.players[0].environment = null
    const yourTurn = play(cpuTurn, { type: 'endTurn' })
    expect(yourTurn.players[1].hp).toBe(40)
  })
})

describe('CPU and environments', () => {
  it('plays an environment into an empty slot once 2 creatures share its element', () => {
    const state = setup()
    placeCreature(state, 0, TIDE_GUARD)
    placeCreature(state, 0, TIDE_GUARD)
    const lake = giveToHand(state, 0, SERENE_LAKE)
    expect(chooseAction(state)?.action).toEqual({ type: 'playEnvironment', cardUid: lake })
  })

  it('does not play it with only 1 matching creature', () => {
    const state = setup()
    placeCreature(state, 0, TIDE_GUARD)
    placeCreature(state, 0, SPROUT)
    giveToHand(state, 0, SERENE_LAKE)
    expect(chooseAction(state)?.action.type).not.toBe('playEnvironment')
  })

  it('never replaces an environment it already has', () => {
    const state = played(setup(), VOLCANIC_RIDGE)
    placeCreature(state, 0, TIDE_GUARD)
    placeCreature(state, 0, TIDE_GUARD)
    giveToHand(state, 0, SERENE_LAKE)
    expect(chooseAction(state)?.action.type).not.toBe('playEnvironment')
  })

  it('upgrades whenever it can afford to', () => {
    const state = played(setup(), SERENE_LAKE) // no creatures needed for an upgrade
    const frozen = giveToHand(state, 0, FROZEN_LAKE)
    expect(chooseAction(state)?.action).toEqual({ type: 'upgradeEnvironment', cardUid: frozen })

    state.players[0].mana = 1
    expect(chooseAction(state)?.action.type).not.toBe('upgradeEnvironment')
  })
})
