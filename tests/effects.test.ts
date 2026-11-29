// Milestone E3: card effects. Triggers fire at the right time, each action
// works, effect damage skips defense, onDeath chains resolve in order and stop
// at the step limit, random targets follow the seed, and CPU matches still finish.

import { describe, expect, it } from 'vitest'
import {
  STARTER_CARDS,
  applyAction,
  createMatch,
  playCpuAction,
  type Action,
  type Card,
  type CardEffect,
  type EffectLogEntry,
  type MatchState,
  type PlayerIndex,
} from '../src/engine'
import { MAX_EFFECT_DEPTH } from '../src/engine/effects'
import { SPROUT, STONE_GOLEM, testCreature } from './fixtures/testCards'
import { LONG_TEST_MS, expectOk, giveToHand, newMatch, placeCreature } from './helpers'

let nextId = 1

/** A test creature with these effects. Stats are small unless given. */
function effectCard(effects: CardEffect[], stats: Partial<{ hp: number; attack: number; defense: number; evolvesFrom: string }> = {}): Card {
  const id = nextId++
  return testCreature({
    id: `test-effect-${id}`,
    name: `Effect Card ${id}`,
    cost: 1,
    element: 'Fire',
    hp: 2,
    attack: 1,
    defense: 0,
    effects,
    ...stats,
  })
}

const effect = (
  trigger: CardEffect['trigger'],
  action: CardEffect['action'],
  target: CardEffect['target'],
  amount: number,
): CardEffect => ({ trigger, action, target, amount })

/** Player 0 to act, with an empty hand and plenty of mana. */
function setup(seed = 42): MatchState {
  const state = newMatch(seed)
  state.players[0].hand = []
  state.players[0].mana = 10
  return state
}

function play(state: MatchState, action: Action): MatchState {
  return expectOk(applyAction(state, action))
}

function summon(state: MatchState, card: Card): MatchState {
  return play(state, { type: 'summon', cardUid: giveToHand(state, 0, card) })
}

function creatureOf(state: MatchState, player: PlayerIndex, uid: number) {
  return state.players[player].creatures.find((c) => c.uid === uid)
}

function effectEntries(state: MatchState): Extract<EffectLogEntry, { kind: 'effect' }>[] {
  return state.effectLog.filter((e): e is Extract<EffectLogEntry, { kind: 'effect' }> => e.kind === 'effect')
}

describe('triggers', () => {
  it('fires onSummon when the card is summoned', () => {
    const state = setup()
    const after = summon(state, effectCard([effect('onSummon', 'dealDamage', 'enemyPlayer', 2)]))

    expect(after.players[1].hp).toBe(state.players[1].hp - 2)
    expect(effectEntries(after)).toHaveLength(1)
  })

  it('fires onSummon when a creature evolves into the card', () => {
    const state = setup()
    const earlier = effectCard([])
    const evolved = effectCard([effect('onSummon', 'dealDamage', 'enemyPlayer', 3)], { evolvesFrom: earlier.id })
    const targetUid = placeCreature(state, 0, earlier)
    const cardUid = giveToHand(state, 0, evolved)

    const after = play(state, { type: 'evolve', cardUid, targetUid })

    expect(after.players[1].hp).toBe(state.players[1].hp - 3)
  })

  it('fires onDeath only when the creature is destroyed', () => {
    const state = setup()
    const attacker = placeCreature(state, 0, SPROUT) // 1 ATK
    const victim = placeCreature(state, 1, effectCard([effect('onDeath', 'dealDamage', 'enemyPlayer', 3)], { hp: 2 }))

    // First hit leaves it at 1 HP: no onDeath yet.
    let after = play(state, { type: 'attack', attackerUid: attacker, target: { kind: 'creature', uid: victim } })
    expect(after.players[0].hp).toBe(state.players[0].hp)
    expect(after.effectLog).toEqual([])

    // Second hit destroys it: its owner's enemy (player 0) takes 3.
    after.players[0].creatures[0].hasAttackedThisTurn = false
    after = play(after, { type: 'attack', attackerUid: attacker, target: { kind: 'creature', uid: victim } })
    expect(creatureOf(after, 1, victim)).toBeUndefined()
    expect(after.players[1].graveyard.map((c) => c.uid)).toContain(victim)
    expect(after.players[0].hp).toBe(state.players[0].hp - 3)
  })

  it("fires startOfTurn at the start of its owner's turn only", () => {
    const state = setup()
    placeCreature(state, 1, effectCard([effect('startOfTurn', 'dealDamage', 'enemyPlayer', 1)]))
    const startHp = state.players[0].hp

    // Player 0 ends: player 1's turn starts, so its creature fires.
    const cpuTurn = play(state, { type: 'endTurn' })
    expect(cpuTurn.players[0].hp).toBe(startHp - 1)

    // Player 1 ends: player 0's turn starts, so nothing fires.
    const backToYou = play(cpuTurn, { type: 'endTurn' })
    expect(backToYou.players[0].hp).toBe(startHp - 1)
    expect(backToYou.effectLog).toEqual([])
  })

  it('does not fire startOfTurn for a creature in the hand', () => {
    const state = setup()
    state.players[1].hand.push({ uid: 9001, card: effectCard([effect('startOfTurn', 'dealDamage', 'enemyPlayer', 1)]) })

    const after = play(state, { type: 'endTurn' })
    expect(after.players[0].hp).toBe(state.players[0].hp)
  })
})

describe('actions', () => {
  it('dealDamage to a creature skips defense and hits HP directly', () => {
    const state = setup()
    const golem = placeCreature(state, 1, STONE_GOLEM) // 8 HP, 6 DEF

    const after = summon(state, effectCard([effect('onSummon', 'dealDamage', 'allEnemyCreatures', 2)]))

    expect(creatureOf(after, 1, golem)).toMatchObject({ currentHp: 6, currentDefense: 6 })
  })

  it('dealDamage can end the match', () => {
    const state = setup()
    state.players[1].hp = 3

    const after = summon(state, effectCard([effect('onSummon', 'dealDamage', 'enemyPlayer', 5)]))

    expect(after.players[1].hp).toBe(0)
    expect(after.phase).toBe('gameOver')
    expect(after.winner).toBe(0)
  })

  it('heal restores HP but never above max HP', () => {
    const state = setup()
    const hurt = placeCreature(state, 0, STONE_GOLEM) // max 8 HP
    creatureOf(state, 0, hurt)!.currentHp = 5
    state.players[0].hp = 38 // starting HP is 40

    const after = summon(
      state,
      effectCard([effect('onSummon', 'heal', 'allFriendlyCreatures', 5), effect('onSummon', 'heal', 'ownerPlayer', 5)]),
    )

    expect(creatureOf(after, 0, hurt)!.currentHp).toBe(8)
    expect(after.players[0].hp).toBe(40)
    // The log records what actually happened: 3 HP for the golem, 0 for the full HP new card, 2 for you.
    expect(effectEntries(after).map((e) => e.amount)).toEqual([3, 0, 2])
  })

  it('drawCards moves cards from the deck to the hand', () => {
    const state = setup()
    const deckBefore = state.players[0].deck.length

    const after = summon(state, effectCard([effect('onSummon', 'drawCards', 'ownerPlayer', 2)]))

    expect(after.players[0].hand).toHaveLength(2) // the summoned card left; two were drawn
    expect(after.players[0].deck).toHaveLength(deckBefore - 2)
  })

  it('restoreDefense restores defense but never above max defense', () => {
    const state = setup()
    const golem = placeCreature(state, 0, STONE_GOLEM) // max 6 DEF
    creatureOf(state, 0, golem)!.currentDefense = 1

    const after = summon(state, effectCard([effect('onSummon', 'restoreDefense', 'allFriendlyCreatures', 10)]))

    expect(creatureOf(after, 0, golem)!.currentDefense).toBe(6)
  })

  it('logs each effect with its source, target and amount', () => {
    const state = setup()
    placeCreature(state, 1, SPROUT)
    const card = effectCard([effect('onSummon', 'dealDamage', 'randomEnemyCreature', 1)])

    const after = summon(state, card)

    expect(after.effectLog).toEqual([
      {
        kind: 'effect',
        source: card.name,
        owner: 0,
        action: 'dealDamage',
        target: { kind: 'creature', owner: 1, name: SPROUT.name },
        amount: 1,
      },
    ])
  })
})

describe('onDeath chains', () => {
  it('resolves effects caused by other effects, in order', () => {
    const state = setup()
    // Player 0's creature: when it dies, hit player 1 for 2.
    const avenger = effectCard([effect('onDeath', 'dealDamage', 'enemyPlayer', 2)], { hp: 1 })
    // Player 1's creature: when it dies, hit all of player 0's creatures for 1.
    const bomb = effectCard([effect('onDeath', 'dealDamage', 'allEnemyCreatures', 1)], { hp: 1 })
    const attacker = placeCreature(state, 0, avenger)
    const victim = placeCreature(state, 1, bomb)

    const after = play(state, { type: 'attack', attackerUid: attacker, target: { kind: 'creature', uid: victim } })

    // The bomb dies, kills the avenger, and the avenger's onDeath then hits player 1.
    expect(after.players[0].creatures).toEqual([])
    expect(after.players[1].hp).toBe(state.players[1].hp - 2)
    expect(effectEntries(after).map((e) => e.source)).toEqual([bomb.name, avenger.name])
  })

  it(`stops safely once a chain goes deeper than ${MAX_EFFECT_DEPTH} steps`, () => {
    const state = setup()
    // Each one, on death, destroys a random enemy creature. Six per side (more than
    // a real board allows) make a chain of 12 deaths, deeper than the limit.
    const domino = effectCard([effect('onDeath', 'dealDamage', 'randomEnemyCreature', 1)], { hp: 1 })
    const mine = Array.from({ length: 6 }, () => placeCreature(state, 0, domino))
    const theirs = Array.from({ length: 6 }, () => placeCreature(state, 1, domino))

    const after = play(state, { type: 'attack', attackerUid: mine[0], target: { kind: 'creature', uid: theirs[0] } })

    // The attack's kill fires at step 1; steps 1 to 10 each destroy one more creature.
    // The 11th death would fire at step 11, so it is skipped and the chain stops.
    expect(effectEntries(after)).toHaveLength(MAX_EFFECT_DEPTH)
    expect(after.effectLog.at(-1)).toEqual({ kind: 'chainStopped', limit: MAX_EFFECT_DEPTH })
    const survivors = after.players[0].creatures.length + after.players[1].creatures.length
    expect(survivors).toBe(12 - (MAX_EFFECT_DEPTH + 1))
  })
})

describe('random targets', () => {
  const sniper = effectCard([effect('onSummon', 'dealDamage', 'randomEnemyCreature', 1)])

  /** Summon the sniper against three enemy creatures and return which one was hit. */
  function hitTarget(seed: number): number {
    const state = setup(seed)
    const enemies = [placeCreature(state, 1, STONE_GOLEM), placeCreature(state, 1, STONE_GOLEM), placeCreature(state, 1, STONE_GOLEM)]
    const after = summon(state, sniper)
    return enemies.findIndex((uid) => creatureOf(after, 1, uid)!.currentHp < STONE_GOLEM.hp!)
  }

  it('hits the same creature every time for the same seed', () => {
    for (const seed of [1, 7, 99]) expect(hitTarget(seed)).toBe(hitTarget(seed))
  })

  it('uses the seeded generator, so different seeds can pick differently', () => {
    const picks = new Set(Array.from({ length: 20 }, (_, i) => hitTarget(i + 1)))
    expect(picks.size).toBeGreaterThan(1)
  })
})

describe('CPU vs CPU with effects', () => {
  it('finishes 50 seeded matches with an effects-heavy deck, each with a winner', () => {
    const effectCards = STARTER_CARDS.filter((c) => c.effects.length > 0)
    const cheap = STARTER_CARDS.filter((c) => c.cost <= 2 && c.effects.length === 0)
    // Every effect card, mixed with cheap creatures so both sides can play early.
    const pool = [...effectCards, ...cheap]
    const deck = Array.from({ length: 40 }, (_, i) => pool[i % pool.length])

    for (let seed = 1; seed <= 50; seed++) {
      let state = createMatch(deck, deck, seed)
      for (let moves = 0; state.phase !== 'gameOver'; moves++) {
        if (moves > 5000) throw new Error(`Seed ${seed} did not finish`)
        const move = playCpuAction(state)
        if (!move) throw new Error(`Seed ${seed}: CPU found no move in an unfinished match`)
        state = expectOk(move.result)
      }
      expect(state.winner, `seed ${seed}`).not.toBeNull()
    }
  }, LONG_TEST_MS)
})
