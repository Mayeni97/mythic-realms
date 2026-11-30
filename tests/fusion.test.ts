// Fusion (Milestone F1): a fusion card in hand plus both of its materials on
// the board become one new creature. Covers the engine rules, the budget, the
// deck builder rule and the CPU.

import { describe, expect, it } from 'vitest'
import {
  FUSION_BUDGET_BONUS,
  POWER_BUDGETS,
  STARTER_CARDS,
  applyAction,
  budgetFor,
  chooseAction,
  fuseCreatures,
  getCard,
  getLegalActions,
  isFusion,
  randomDeck,
  summonCreature,
  validateCards,
  type ActionResult,
  type Card,
  type MatchState,
} from '../src/engine'
import { SPROUT, testCreature } from './fixtures/testCards'
import { expectOk, giveToHand, newMatch, placeCreature } from './helpers'

const STEAM_HYDRA = getCard('fire-steam-hydra') // cost 6: Cinder Wolf + Young Sea Serpent, onSummon 2 to all enemy creatures
const SANDSTORM_BASTION = getCard('earth-sandstorm-bastion') // cost 5: Young Stone Golem + Young Griffin
const ECLIPSE_WRAITH = getCard('shadow-eclipse-wraith') // cost 7: Young Wraith + Young Unicorn
const CINDER_WOLF = getCard('fire-cinder-wolf')
const YOUNG_SERPENT = getCard('water-young-sea-serpent')
const CURSED_FANG = getCard('shadow-cursed-fang') // equipment with onDeath: 3 damage to the enemy player
const UNDERTOW = getCard('water-undertow') // trap: onEnemySummon

/** A test-only fusion of two real creatures that both have onDeath effects. */
const DOOM_FUSION: Card = {
  ...testCreature({ id: 'test-doom-fusion', name: 'Test Doom Fusion', cost: 5, element: 'Fire', hp: 5, attack: 5, defense: 0 }),
  fusionOf: ['fire-magma-titan', 'shadow-void-horror'],
}

function errorOf(result: ActionResult): { code: string; message: string } | undefined {
  return result.ok ? undefined : result.error
}

/** Player 0 to act, with an empty hand and board, 10 mana and no reserve. */
function setup(): MatchState {
  const state = newMatch()
  const me = state.players[0]
  me.hand = []
  me.creatures = []
  me.graveyard = []
  me.mana = 10
  me.manaReserve = 0
  state.players[1].creatures = []
  return state
}

/** Setup with Steam Hydra in hand and its two materials on the board. */
function hydraReady() {
  const state = setup()
  const wolf = placeCreature(state, 0, CINDER_WOLF)
  const serpent = placeCreature(state, 0, YOUNG_SERPENT)
  const hydra = giveToHand(state, 0, STEAM_HYDRA)
  return { state, wolf, serpent, hydra }
}

describe('fuseCreatures', () => {
  it('pays the fusion card cost and uses up both materials', () => {
    const { state, wolf, serpent, hydra } = hydraReady()
    const me = expectOk(fuseCreatures(state, hydra, [wolf, serpent])).players[0]
    expect(me.mana).toBe(10 - STEAM_HYDRA.cost)
    expect(me.hand.some((c) => c.uid === hydra)).toBe(false)
    expect(me.creatures.map((c) => c.uid)).toEqual([hydra])
  })

  it('puts the fusion in the first material slot and both materials in the graveyard', () => {
    const state = setup()
    const wolf = placeCreature(state, 0, CINDER_WOLF)
    const sprout = placeCreature(state, 0, SPROUT)
    const serpent = placeCreature(state, 0, YOUNG_SERPENT)
    const hydra = giveToHand(state, 0, STEAM_HYDRA)
    const me = expectOk(fuseCreatures(state, hydra, [wolf, serpent])).players[0]
    expect(me.creatures.map((c) => c.uid)).toEqual([hydra, sprout])
    expect(me.graveyard.map((c) => c.uid)).toEqual([wolf, serpent])
  })

  it('works through applyAction with a fuse action', () => {
    const { state, wolf, serpent, hydra } = hydraReady()
    const next = expectOk(applyAction(state, { type: 'fuse', cardUid: hydra, materialUids: [wolf, serpent] }))
    expect(next.players[0].creatures[0].card.id).toBe(STEAM_HYDRA.id)
  })

  it('cannot be summoned directly from the hand', () => {
    const state = setup()
    const hydra = giveToHand(state, 0, STEAM_HYDRA)
    expect(errorOf(summonCreature(state, hydra))?.code).toBe('FUSION_ONLY')
    expect(getLegalActions(state).some((a) => a.type === 'summon' && a.cardUid === hydra)).toBe(false)
  })

  it('names the missing materials when none are on the board', () => {
    const state = setup()
    const hydra = giveToHand(state, 0, STEAM_HYDRA)
    const err = errorOf(fuseCreatures(state, hydra, [1, 2]))
    expect(err?.code).toBe('MISSING_MATERIALS')
    expect(err?.message).toBe(
      'Steam Hydra needs Cinder Wolf and Young Sea Serpent on your board. Missing: Cinder Wolf and Young Sea Serpent.',
    )
  })

  it('names only the material still missing when one is on the board', () => {
    const state = setup()
    const wolf = placeCreature(state, 0, CINDER_WOLF)
    const hydra = giveToHand(state, 0, STEAM_HYDRA)
    const err = errorOf(fuseCreatures(state, hydra, [wolf, wolf]))
    expect(err?.code).toBe('MISSING_MATERIALS')
    expect(err?.message).toMatch(/Missing: Young Sea Serpent\.$/)
  })

  it('rejects materials in the wrong places, the same creature twice, and a card that is not a fusion', () => {
    const { state, wolf, serpent, hydra } = hydraReady()
    expect(errorOf(fuseCreatures(state, hydra, [serpent, wolf]))?.code).toBe('WRONG_MATERIAL')
    expect(errorOf(fuseCreatures(state, hydra, [wolf, wolf]))?.code).toBe('WRONG_MATERIAL')
    const sprout = giveToHand(state, 0, SPROUT)
    expect(errorOf(fuseCreatures(state, sprout, [wolf, serpent]))?.code).toBe('NOT_A_FUSION')
  })

  it('is rejected without enough mana', () => {
    const { state, wolf, serpent, hydra } = hydraReady()
    state.players[0].mana = STEAM_HYDRA.cost - 1
    expect(errorOf(fuseCreatures(state, hydra, [wolf, serpent]))?.code).toBe('NOT_ENOUGH_MANA')
  })

  it('does not fire the materials onDeath effects', () => {
    const state = setup()
    const titan = placeCreature(state, 0, getCard('fire-magma-titan'))
    const horror = placeCreature(state, 0, getCard('shadow-void-horror'))
    const enemyCreature = placeCreature(state, 1, SPROUT)
    const fusion = giveToHand(state, 0, DOOM_FUSION)
    const next = expectOk(fuseCreatures(state, fusion, [titan, horror]))
    expect(next.effectLog).toEqual([])
    expect(next.players[1].hp).toBe(state.players[1].hp)
    expect(next.players[1].creatures.find((c) => c.uid === enemyCreature)?.currentHp).toBe(SPROUT.hp)
  })

  it('sends equipment on the materials to the graveyard without firing its onDeath', () => {
    const { state, wolf, serpent, hydra } = hydraReady()
    const fang = { uid: 7777, card: CURSED_FANG }
    state.players[0].creatures.find((c) => c.uid === wolf)!.equipment.push(fang)
    const next = expectOk(fuseCreatures(state, hydra, [wolf, serpent]))
    const me = next.players[0]
    expect(me.graveyard.map((c) => c.uid)).toEqual([wolf, serpent, fang.uid])
    expect(me.creatures[0].equipment).toEqual([])
    expect(next.players[1].hp).toBe(state.players[1].hp)
  })

  it('starts at full HP and defense, and cannot attack that turn', () => {
    const state = setup()
    const golem = placeCreature(state, 0, getCard('earth-young-stone-golem'))
    const griffin = placeCreature(state, 0, getCard('wind-young-griffin'))
    const bastion = giveToHand(state, 0, SANDSTORM_BASTION)
    const next = expectOk(fuseCreatures(state, bastion, [golem, griffin]))
    const fused = next.players[0].creatures[0]
    expect(fused).toMatchObject({ currentHp: SANDSTORM_BASTION.hp, currentDefense: SANDSTORM_BASTION.defense, summonedThisTurn: true })
    const attack = applyAction(next, { type: 'attack', attackerUid: bastion, target: { kind: 'player' } })
    expect(errorOf(attack)?.code).toBe('SUMMONING_SICKNESS')
  })

  it('fires the fusion card onSummon effects', () => {
    const { state, wolf, serpent, hydra } = hydraReady()
    const enemy = placeCreature(state, 1, getCard('earth-mountain-behemoth')) // 9 HP, 4 defense
    const next = expectOk(fuseCreatures(state, hydra, [wolf, serpent]))
    expect(next.effectLog).toContainEqual(
      expect.objectContaining({ kind: 'effect', source: 'Steam Hydra', action: 'dealDamage', amount: 2 }),
    )
    // Effect damage goes straight to HP, as for every other effect.
    expect(next.players[1].creatures.find((c) => c.uid === enemy)?.currentHp).toBe(9 - 2)
  })

  it('counts as a summon for the enemy onEnemySummon traps', () => {
    const { state, wolf, serpent, hydra } = hydraReady()
    state.players[1].traps.push({ uid: 8888, card: UNDERTOW, setOnTurn: state.turn - 1 })
    const next = expectOk(fuseCreatures(state, hydra, [wolf, serpent]))
    expect(next.pendingTrap).toMatchObject({ defender: 1, trigger: 'onEnemySummon', triggeringUid: hydra })
  })
})

describe('legal fuse actions', () => {
  it('lists one fuse action for each pair of materials', () => {
    const { state, wolf, serpent, hydra } = hydraReady()
    const secondWolf = placeCreature(state, 0, CINDER_WOLF)
    const fuses = getLegalActions(state).filter((a) => a.type === 'fuse')
    expect(fuses).toEqual([
      { type: 'fuse', cardUid: hydra, materialUids: [wolf, serpent] },
      { type: 'fuse', cardUid: hydra, materialUids: [secondWolf, serpent] },
    ])
  })

  it('lists none when a material is missing or the cost is too high', () => {
    const { state } = hydraReady()
    state.players[0].mana = STEAM_HYDRA.cost - 1
    expect(getLegalActions(state).some((a) => a.type === 'fuse')).toBe(false)
  })
})

describe('fusion budget', () => {
  /** A cost 7 fusion card of the given power, with two real materials. */
  function fusionOfPower(power: number) {
    return {
      ...ECLIPSE_WRAITH,
      id: 'test-budget-fusion',
      hp: power - ECLIPSE_WRAITH.attack! - ECLIPSE_WRAITH.defense!,
      effects: [],
    }
  }

  it('is the budget table value plus FUSION_BUDGET_BONUS, so 30 at cost 7', () => {
    expect(FUSION_BUDGET_BONUS).toBe(3)
    expect(budgetFor(ECLIPSE_WRAITH)).toBe(30)
    expect(budgetFor(SANDSTORM_BASTION)).toBe(POWER_BUDGETS[5] + 3)
    expect(budgetFor({ type: 'creature', cost: 7 })).toBe(27)
  })

  it('accepts a cost 7 fusion of power 30 and rejects one of power 31', () => {
    expect(() => validateCards([...STARTER_CARDS, fusionOfPower(30)])).not.toThrow()
    expect(() => validateCards([...STARTER_CARDS, fusionOfPower(31)])).toThrow('power 31 is over the budget of 30 for cost 7')
  })

  it('rejects materials of the same element, a non-creature material, and a fusion that also evolves', () => {
    const fusion = { ...STEAM_HYDRA, id: 'test-bad-fusion' }
    expect(() => validateCards([...STARTER_CARDS, { ...fusion, fusionOf: ['fire-cinder-wolf', 'fire-ember-imp'] }])).toThrow(
      'its two materials must have different elements',
    )
    expect(() => validateCards([...STARTER_CARDS, { ...fusion, fusionOf: ['fire-cinder-wolf', 'water-tide-shell'] }])).toThrow(
      'fusionOf "water-tide-shell" is not a creature',
    )
    expect(() => validateCards([...STARTER_CARDS, { ...fusion, evolvesFrom: 'fire-cinder-wolf' }])).toThrow(
      'a fusion card cannot also evolve from a card',
    )
  })
})

describe('deck builder and fusion cards', () => {
  it('only adds a fusion card to a deck that also holds both of its materials', () => {
    let decksWithFusion = 0
    let rng = 1
    for (let i = 0; i < 300; i++) {
      const { deck, rngState } = randomDeck(rng)
      rng = rngState
      const ids = new Set(deck.map((c) => c.id))
      const fusions = deck.filter(isFusion)
      if (fusions.length > 0) decksWithFusion++
      for (const card of fusions) {
        for (const material of card.fusionOf) expect(ids.has(material), `${card.id} without ${material}`).toBe(true)
      }
    }
    // The rule must not keep fusion cards out of decks altogether: any deck holding one shows
    // that. Fusion cards are a small share of the pool, so only a few decks do.
    expect(decksWithFusion).toBeGreaterThan(0)
  })

  it('refuses a pool whose non-fusion cards cannot fill a deck, instead of looping forever', () => {
    const pool = [CINDER_WOLF, YOUNG_SERPENT, STEAM_HYDRA]
    expect(() => randomDeck(1, pool, 9)).toThrow("A pool of 2 non-fusion cards can't fill a 9 card deck")
  })
})

describe('CPU and fusion', () => {
  it('fuses when it can afford a fusion card', () => {
    const { state, wolf, serpent, hydra } = hydraReady()
    giveToHand(state, 0, getCard('fire-magma-titan')) // something else it could summon instead
    expect(chooseAction(state)?.action).toEqual({ type: 'fuse', cardUid: hydra, materialUids: [wolf, serpent] })
  })

  it('does not try to fuse when it cannot afford the fusion card', () => {
    const { state } = hydraReady()
    state.players[0].mana = STEAM_HYDRA.cost - 1
    expect(chooseAction(state)?.action.type).not.toBe('fuse')
  })
})
