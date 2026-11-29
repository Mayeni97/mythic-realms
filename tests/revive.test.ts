// Milestone E6: revive. Top revive takes the most recent creature (within
// maxCost), choose revive pauses and waits for respondToRevive, a revived
// creature is new and fires no onSummon, revive is blocked with an empty
// graveyard or a full board, the CPU revives sensibly, and seeded matches finish.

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
  type ActionResult,
  type Card,
  type MatchState,
  type PlayerIndex,
} from '../src/engine'
import { SPROUT, STONE_GOLEM, TIDE_GUARD, testCreature } from './fixtures/testCards'
import { LONG_TEST_MS, expectOk, giveToHand, newMatch, placeCreature } from './helpers'

const GRAVE_CALL = getCard('shadow-grave-call') // 3: revive the top creature costing 4 or less
const RESURRECTION = getCard('light-resurrection') // 4: heal you 4, then revive a creature you choose
const EMBER_IMP = getCard('fire-ember-imp') // Charge; on summon: 1 damage to a random enemy creature
const MAGMA_TITAN = getCard('fire-magma-titan') // cost 6
const UNDERTOW = getCard('water-undertow') // trap: when the enemy summons

let nextUid = 7000

/** Player 0 to act, with an empty hand, plenty of mana and no reserve. */
function setup(seed = 42): MatchState {
  const state = newMatch(seed)
  state.players[0].hand = []
  state.players[0].mana = 10
  state.players[0].manaReserve = 0
  return state
}

/** Put cards straight into a player's graveyard, oldest first. Returns their uids. */
function bury(state: MatchState, player: PlayerIndex, ...cards: Card[]): number[] {
  return cards.map((card) => {
    const uid = nextUid++
    state.players[player].graveyard.push({ uid, card })
    return uid
  })
}

function play(state: MatchState, action: Action): MatchState {
  return expectOk(applyAction(state, action))
}

function errorCode(result: ActionResult): string | null {
  return result.ok ? null : result.error.code
}

const cast = (cardUid: number): Action => ({ type: 'castSpell', cardUid })
const pick = (cardUid: number): Action => ({ type: 'respondToRevive', cardUid })

describe('top revive', () => {
  it('brings back the most recent creature, skipping cards that are not creatures', () => {
    const state = setup()
    const [, guard] = bury(state, 0, SPROUT, TIDE_GUARD, getCard('wind-gale-boots'), getCard('fire-fireball'))

    const after = play(state, cast(giveToHand(state, 0, GRAVE_CALL)))

    expect(after.players[0].creatures.map((c) => c.uid)).toEqual([guard])
    expect(after.players[0].graveyard.map((c) => c.uid)).not.toContain(guard)
  })

  it('only brings back creatures within its maxCost', () => {
    const state = setup()
    const [sprout] = bury(state, 0, SPROUT, MAGMA_TITAN) // the Titan is more recent, but costs 6

    const after = play(state, cast(giveToHand(state, 0, GRAVE_CALL)))
    expect(after.players[0].creatures.map((c) => c.uid)).toEqual([sprout])
  })

  it('returns the creature as new: full HP and defense, no equipment, no attack this turn', () => {
    const state = setup()
    const [guard] = bury(state, 0, TIDE_GUARD) // cost 2, so Grave Call can reach it

    const after = play(state, cast(giveToHand(state, 0, GRAVE_CALL)))
    const creature = after.players[0].creatures[0]

    expect(creature).toMatchObject({ currentHp: TIDE_GUARD.hp, currentDefense: TIDE_GUARD.defense, equipment: [] })
    const attack = applyAction(after, { type: 'attack', attackerUid: guard, target: { kind: 'player' } })
    expect(errorCode(attack)).toBe('SUMMONING_SICKNESS')
  })

  it('lets a revived creature with Charge attack straight away', () => {
    const state = setup()
    const [imp] = bury(state, 0, EMBER_IMP)
    const after = play(state, cast(giveToHand(state, 0, GRAVE_CALL)))

    expect(getLegalActions(after)).toContainEqual({ type: 'attack', attackerUid: imp, target: { kind: 'player' } })
  })

  it("does not fire the creature's onSummon effects, nor enemy summon traps", () => {
    const state = setup()
    placeCreature(state, 1, STONE_GOLEM) // something Ember Imp's onSummon could hit
    state.players[1].traps.push({ uid: 7900, card: UNDERTOW, setOnTurn: 0 })
    bury(state, 0, EMBER_IMP)

    const after = play(state, cast(giveToHand(state, 0, GRAVE_CALL)))

    expect(after.players[1].creatures[0].currentHp).toBe(STONE_GOLEM.hp)
    expect(after.pendingTrap).toBeNull()
    expect(after.effectLog).toEqual([
      { kind: 'effect', source: GRAVE_CALL.name, owner: 0, action: 'revive', target: { kind: 'creature', owner: 0, name: EMBER_IMP.name }, amount: 1 },
    ])
  })

  it('also works as a creature effect, for example on death', () => {
    // A test creature that brings the top creature back when it dies.
    const phoenix = testCreature({
      id: 'test-phoenix', name: 'Test Phoenix', cost: 3, element: 'Fire', hp: 1, attack: 1, defense: 0,
      effects: [{ trigger: 'onDeath', action: 'revive', target: 'ownerPlayer', amount: 1, pick: 'top' }],
    })
    const state = setup()
    const attacker = placeCreature(state, 0, STONE_GOLEM)
    const victim = placeCreature(state, 1, phoenix)

    const after = play(state, { type: 'attack', attackerUid: attacker, target: { kind: 'creature', uid: victim } })
    // It just went to the graveyard, so it is the top creature, and comes straight back.
    expect(after.players[1].creatures.map((c) => c.uid)).toEqual([victim])
  })
})

describe('choose revive', () => {
  it('resolves the other effects first, then pauses for a pick from the graveyard', () => {
    const state = setup()
    state.players[0].hp = 30
    const [sprout, golem] = bury(state, 0, SPROUT, STONE_GOLEM, getCard('fire-fireball'))

    const paused = play(state, cast(giveToHand(state, 0, RESURRECTION)))

    expect(paused.players[0].hp).toBe(34) // the heal already happened
    expect(paused.pendingRevive).toEqual({ chooser: 0, source: RESURRECTION.name, optionUids: [sprout, golem], maxCost: null })
    expect(getLegalActions(paused)).toEqual([pick(sprout), pick(golem)])
    expect(errorCode(applyAction(paused, { type: 'endTurn' }))).toBe('REVIVE_CHOICE_PENDING')
    expect(paused.players[0].creatures).toEqual([])
  })

  it('brings back the picked creature, and only an offered one', () => {
    const state = setup()
    const [sprout, golem] = bury(state, 0, SPROUT, STONE_GOLEM)
    const paused = play(state, cast(giveToHand(state, 0, RESURRECTION)))

    expect(errorCode(applyAction(paused, pick(424242)))).toBe('NOT_A_REVIVE_OPTION')
    const after = play(paused, pick(sprout))
    expect(after.pendingRevive).toBeNull()
    expect(after.players[0].creatures.map((c) => c.uid)).toEqual([sprout])
    expect(after.players[0].graveyard.map((c) => c.uid)).toContain(golem)
    expect(errorCode(applyAction(after, pick(golem)))).toBe('NO_REVIVE_CHOICE')
  })

  it('answers a mixed up choice with the pending error for the choice that is waiting', () => {
    // A revive choice waits: answering a trap is refused with REVIVE_CHOICE_PENDING.
    const state = setup()
    bury(state, 0, SPROUT)
    const reviving = play(state, cast(giveToHand(state, 0, RESURRECTION)))
    expect(errorCode(applyAction(reviving, { type: 'respondToTrap', trapUid: null }))).toBe('REVIVE_CHOICE_PENDING')

    // A trap choice waits: answering a revive is refused with TRAP_CHOICE_PENDING.
    const trapped = setup()
    const attacker = placeCreature(trapped, 0, SPROUT)
    trapped.players[1].traps.push({ uid: 7950, card: getCard('wind-gale-snare'), setOnTurn: 0 })
    const paused = play(trapped, { type: 'attack', attackerUid: attacker, target: { kind: 'player' } })
    expect(paused.pendingTrap).not.toBeNull()
    expect(errorCode(applyAction(paused, pick(1)))).toBe('TRAP_CHOICE_PENDING')
  })

  it('lets the CPU bring back its most expensive creature', () => {
    const state = setup()
    const [, titan] = bury(state, 0, SPROUT, MAGMA_TITAN, STONE_GOLEM)
    const paused = play(state, cast(giveToHand(state, 0, RESURRECTION)))

    expect(chooseAction(paused)?.action).toEqual(pick(titan))
  })
})

describe('a choose revive outside a spell', () => {
  it('still offers real options, so a match built with unvalidated cards never gets stuck', () => {
    // The validator only allows "choose" on spells, but createMatch accepts any card
    // objects. A hand-built creature that choose-revives on its own death must still
    // leave a choice that can be answered.
    const martyr = testCreature({
      id: 'test-martyr', name: 'Test Martyr', cost: 2, element: 'Light', hp: 1, attack: 1, defense: 0,
      effects: [{ trigger: 'onDeath', action: 'revive', target: 'ownerPlayer', amount: 1, pick: 'choose' }],
    })
    const state = setup()
    const attacker = placeCreature(state, 0, STONE_GOLEM)
    const victim = placeCreature(state, 1, martyr)
    const [buried] = bury(state, 1, SPROUT)

    const after = play(state, { type: 'attack', attackerUid: attacker, target: { kind: 'creature', uid: victim } })

    expect(after.pendingRevive).toMatchObject({ chooser: 1, optionUids: [buried, victim] })
    expect(getLegalActions(after)).toEqual([pick(buried), pick(victim)])
    const answer = chooseAction(after)?.action
    expect(answer?.type).toBe('respondToRevive')
    expect(play(after, answer!).pendingRevive).toBeNull()
  })

  it('answers the revive first when a trap choice is waiting too, so neither gets stuck', () => {
    // A hand-built creature that choose-revives when summoned, against an armed summon
    // trap: both choices wait at once after the summon.
    const caller = testCreature({
      id: 'test-caller', name: 'Test Caller', cost: 1, element: 'Light', hp: 9, attack: 1, defense: 0,
      effects: [{ trigger: 'onSummon', action: 'revive', target: 'ownerPlayer', amount: 1, pick: 'choose' }],
    })
    const state = setup()
    const [buried] = bury(state, 0, SPROUT)
    const trap = 7960
    state.players[1].traps.push({ uid: trap, card: UNDERTOW, setOnTurn: 0 })

    const both = play(state, { type: 'summon', cardUid: giveToHand(state, 0, caller) })
    expect(both.pendingRevive?.chooser).toBe(0)
    expect(both.pendingTrap?.defender).toBe(1)

    // The revive goes first: it is the only legal answer, and the trap answer is refused.
    expect(getLegalActions(both)).toEqual([pick(buried)])
    expect(errorCode(applyAction(both, { type: 'respondToTrap', trapUid: trap }))).toBe('REVIVE_CHOICE_PENDING')
    expect(chooseAction(both)?.action).toEqual(pick(buried))

    // Then the trap choice can be answered, and the match carries on.
    const revived = play(both, pick(buried))
    expect(revived.pendingRevive).toBeNull()
    expect(getLegalActions(revived)).toEqual([
      { type: 'respondToTrap', trapUid: trap },
      { type: 'respondToTrap', trapUid: null },
    ])
    const done = play(revived, { type: 'respondToTrap', trapUid: null })
    expect(done.pendingTrap).toBeNull()
    expect(getLegalActions(done)).toContainEqual({ type: 'endTurn' })
  })
})

describe('revive that cannot be used', () => {
  it('cannot be cast with no creature in the graveyard', () => {
    const state = setup()
    bury(state, 0, getCard('fire-fireball'), getCard('wind-gale-boots')) // no creatures
    for (const spell of [GRAVE_CALL, RESURRECTION]) {
      const uid = giveToHand(state, 0, spell)
      expect(errorCode(applyAction(state, cast(uid))), spell.name).toBe('NO_VALID_TARGET')
      expect(getLegalActions(state)).not.toContainEqual(cast(uid))
    }
  })

  it('cannot be cast with a full board', () => {
    const state = setup()
    for (let i = 0; i < state.settings.maxCreatures; i++) placeCreature(state, 0, SPROUT)
    bury(state, 0, STONE_GOLEM)
    expect(errorCode(applyAction(state, cast(giveToHand(state, 0, GRAVE_CALL))))).toBe('NO_VALID_TARGET')
  })

  it('cannot be cast when every creature costs more than its maxCost', () => {
    const state = setup()
    bury(state, 0, MAGMA_TITAN)
    expect(errorCode(applyAction(state, cast(giveToHand(state, 0, GRAVE_CALL))))).toBe('NO_VALID_TARGET')
  })
})

describe('CPU and revive spells', () => {
  it('casts a revive spell when it would bring back a creature costing 3 or more', () => {
    const state = setup()
    bury(state, 0, STONE_GOLEM) // cost 6, but Grave Call can't reach it...
    bury(state, 0, getCard('wind-griffin')) // ...so the top creature it would take is this cost 4 one
    const call = giveToHand(state, 0, GRAVE_CALL)
    giveToHand(state, 0, SPROUT) // could summon instead

    expect(chooseAction(state)?.action).toEqual(cast(call))
  })

  it("doesn't waste a revive spell on a cheap creature", () => {
    const state = setup()
    bury(state, 0, SPROUT) // cost 1
    giveToHand(state, 0, GRAVE_CALL)

    expect(chooseAction(state)?.action).toEqual({ type: 'endTurn' })
  })
})

describe('CPU vs CPU with equipment and revive', () => {
  it('finishes 50 seeded matches with an equipment and revive heavy deck, each with a winner', () => {
    const special = STARTER_CARDS.filter((c) => c.type === 'equipment' || c.effects.some((e) => e.action === 'revive'))
    const creatures = STARTER_CARDS.filter((c) => c.type === 'creature' && c.cost <= 4)
    const pool: Card[] = [...special, ...creatures]
    const deck = Array.from({ length: 40 }, (_, i) => pool[i % pool.length])

    let equipped = 0
    let revived = 0
    for (let seed = 1; seed <= 50; seed++) {
      let state = createMatch(deck, deck, seed)
      for (let moves = 0; state.phase !== 'gameOver'; moves++) {
        if (moves > 5000) throw new Error(`Seed ${seed} did not finish`)
        const move = playCpuAction(state)
        if (!move) throw new Error(`Seed ${seed}: CPU found no move in an unfinished match`)
        state = expectOk(move.result)
        if (move.action.type === 'equip') equipped++
        revived += state.effectLog.filter((e) => e.kind === 'effect' && e.action === 'revive').length
      }
      expect(state.winner, `seed ${seed}`).not.toBeNull()
    }
    expect(equipped).toBeGreaterThan(0)
    expect(revived).toBeGreaterThan(0)
  }, LONG_TEST_MS)
})
