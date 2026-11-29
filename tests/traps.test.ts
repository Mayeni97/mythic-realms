// Milestone E5: trap cards. Setting, the slot limit, arming on the next turn,
// both triggers, the paused choice, firing one trap or none, cancelAttack,
// triggeringCreature, hidden information for the CPU, the CPU's trap choices,
// and seeded CPU matches.

import { describe, expect, it } from 'vitest'
import {
  HIDDEN_TRAP,
  STARTER_CARDS,
  applyAction,
  chooseAction,
  createMatch,
  getCard,
  getLegalActions,
  playCpuAction,
  viewFor,
  type Action,
  type ActionResult,
  type Card,
  type MatchState,
  type PlayerIndex,
} from '../src/engine'
import { SPROUT, STONE_GOLEM, TIDE_GUARD, testCreature } from './fixtures/testCards'
import { LONG_TEST_MS, expectOk, giveToHand, newMatch, placeCreature } from './helpers'

const GALE_SNARE = getCard('wind-gale-snare') // attack: cancel it
const SPIKE_PIT = getCard('earth-spike-pit') // attack: 4 damage to the attacker
const UNDERTOW = getCard('water-undertow') // summon: 4 damage to that creature, draw 1
const MIRROR_WARD = getCard('light-mirror-ward') // attack: cancel it, 3 damage to the attacker
const EMBER_MINE = getCard('fire-ember-mine') // summon: 3 damage to all enemy creatures, then 2 to the enemy player
const FIREBALL = getCard('fire-fireball')

/** A creature whose own onSummon effect destroys it (it hits all friendly creatures, itself included). */
const SELF_DESTRUCT = testCreature({
  id: 'test-self-destruct', name: 'Test Self Destruct', cost: 1, element: 'Fire', hp: 1, attack: 1, defense: 0,
  effects: [{ trigger: 'onSummon', action: 'dealDamage', target: 'allFriendlyCreatures', amount: 1 }],
})

let nextUid = 5000

/** Player 0 to act, with an empty hand, plenty of mana and no reserve. */
function setup(seed = 42): MatchState {
  const state = newMatch(seed)
  state.players[0].hand = []
  state.players[0].mana = 10
  state.players[0].manaReserve = 0
  return state
}

/** Put a trap straight into a player's slots, set on an earlier turn so it is armed. */
function armTrap(state: MatchState, player: PlayerIndex, card: Card): number {
  const uid = nextUid++
  state.players[player].traps.push({ uid, card, setOnTurn: state.turn - 1 })
  return uid
}

function play(state: MatchState, action: Action): MatchState {
  return expectOk(applyAction(state, action))
}

function errorCode(result: ActionResult): string | null {
  return result.ok ? null : result.error.code
}

const attackPlayer = (attackerUid: number): Action => ({ type: 'attack', attackerUid, target: { kind: 'player' } })
const respond = (trapUid: number | null): Action => ({ type: 'respondToTrap', trapUid })

describe('setting a trap', () => {
  it('pays the cost, leaves the hand and fills a trap slot face down', () => {
    const state = setup()
    const uid = giveToHand(state, 0, MIRROR_WARD)

    const after = play(state, { type: 'setTrap', cardUid: uid })
    const me = after.players[0]

    expect(me.mana).toBe(10 - MIRROR_WARD.cost)
    expect(me.hand).toEqual([])
    expect(me.traps).toEqual([{ uid, card: MIRROR_WARD, setOnTurn: state.turn }])
    expect(me.creatures).toEqual([])
  })

  it('cannot be set once all 3 trap slots are full', () => {
    let current = setup()
    for (let i = 0; i < 3; i++) {
      current = play(current, { type: 'setTrap', cardUid: giveToHand(current, 0, GALE_SNARE) })
    }
    expect(current.players[0].traps).toHaveLength(3)

    const fourth = giveToHand(current, 0, GALE_SNARE)
    expect(errorCode(applyAction(current, { type: 'setTrap', cardUid: fourth }))).toBe('TRAP_SLOTS_FULL')
    expect(getLegalActions(current)).not.toContainEqual({ type: 'setTrap', cardUid: fourth })
  })

  it('rejects setting a card that is not a trap', () => {
    const state = setup()
    const uid = giveToHand(state, 0, FIREBALL)
    expect(errorCode(applyAction(state, { type: 'setTrap', cardUid: uid }))).toBe('NOT_A_TRAP')
  })

  it("can't fire the turn it was set, only from the enemy's next turn", () => {
    const state = setup()
    const enemyAttacker = placeCreature(state, 1, SPROUT)
    const set = play(state, { type: 'setTrap', cardUid: giveToHand(state, 0, GALE_SNARE) })

    // Same turn: hand the move to player 1 without passing the turn. The trap is not armed yet.
    const sameTurn = structuredClone(set)
    sameTurn.activePlayer = 1
    expect(play(sameTurn, attackPlayer(enemyAttacker)).pendingTrap).toBeNull()

    // The enemy's next turn: now it is armed.
    const nextTurn = play(set, { type: 'endTurn' })
    expect(play(nextTurn, attackPlayer(enemyAttacker)).pendingTrap).not.toBeNull()
  })
})

describe('triggers', () => {
  it('onEnemyAttack fires when an enemy attacks you or one of your creatures, before damage', () => {
    const state = setup()
    const attacker = placeCreature(state, 0, SPROUT)
    const defender = placeCreature(state, 1, TIDE_GUARD)
    armTrap(state, 1, GALE_SNARE)

    const atPlayer = play(state, attackPlayer(attacker))
    expect(atPlayer.pendingTrap).toMatchObject({ defender: 1, trigger: 'onEnemyAttack', triggeringUid: attacker })
    expect(atPlayer.players[1].hp).toBe(state.players[1].hp) // no damage yet

    const atCreature = play(state, { type: 'attack', attackerUid: attacker, target: { kind: 'creature', uid: defender } })
    expect(atCreature.pendingTrap?.trigger).toBe('onEnemyAttack')
  })

  it('onEnemySummon fires when the enemy summons or evolves a creature', () => {
    const state = setup()
    armTrap(state, 1, UNDERTOW)

    const summonUid = giveToHand(state, 0, SPROUT)
    const summoned = play(state, { type: 'summon', cardUid: summonUid })
    expect(summoned.pendingTrap).toMatchObject({ defender: 1, trigger: 'onEnemySummon', triggeringUid: summonUid })

    const young = placeCreature(state, 0, getCard('fire-young-fire-drake'))
    const drake = giveToHand(state, 0, getCard('fire-fire-drake'))
    const evolved = play(state, { type: 'evolve', cardUid: drake, targetUid: young })
    expect(evolved.pendingTrap).toMatchObject({ trigger: 'onEnemySummon', triggeringUid: drake })
  })

  it('onEnemySummon still fires when the summoned creature destroyed itself', () => {
    const state = setup()
    const mine = armTrap(state, 1, EMBER_MINE)
    const uid = giveToHand(state, 0, SELF_DESTRUCT)

    const paused = play(state, { type: 'summon', cardUid: uid })
    expect(paused.players[0].creatures).toEqual([]) // gone already
    expect(paused.pendingTrap).toMatchObject({ trigger: 'onEnemySummon', triggeringUid: uid })

    // Its creature damage has nothing to hit, but the 2 damage to the enemy player still lands.
    const after = play(paused, respond(mine))
    expect(after.players[0].hp).toBe(state.players[0].hp - 2)
  })

  it('does not fire for the wrong trigger', () => {
    const state = setup()
    const attacker = placeCreature(state, 0, SPROUT)
    armTrap(state, 1, UNDERTOW) // summon trap: attacks don't set it off
    armTrap(state, 1, GALE_SNARE) // attack trap: summons and spells don't set it off

    expect(play(state, attackPlayer(attacker)).pendingTrap?.trapUids).toHaveLength(1)
    expect(play(state, { type: 'castSpell', cardUid: giveToHand(state, 0, FIREBALL) }).pendingTrap).toBeNull()
  })
})

describe('the trap choice', () => {
  it('pauses the match: only the defender may answer, and nothing else is legal', () => {
    const state = setup()
    const attacker = placeCreature(state, 0, SPROUT)
    const trap = armTrap(state, 1, GALE_SNARE)
    giveToHand(state, 0, SPROUT)

    const paused = play(state, attackPlayer(attacker))

    expect(getLegalActions(paused)).toEqual([respond(trap), respond(null)])
    expect(errorCode(applyAction(paused, { type: 'endTurn' }))).toBe('TRAP_CHOICE_PENDING')
    expect(errorCode(applyAction(paused, { type: 'summon', cardUid: paused.players[0].hand[0].uid }))).toBe(
      'TRAP_CHOICE_PENDING',
    )
    expect(errorCode(applyAction(paused, respond(999)))).toBe('TRAP_NOT_MATCHING')
    expect(errorCode(applyAction(state, respond(null)))).toBe('NO_TRAP_CHOICE')
  })

  it('choosing none keeps every trap face down and lets the attack finish', () => {
    const state = setup()
    const attacker = placeCreature(state, 0, SPROUT) // 1 ATK
    armTrap(state, 1, GALE_SNARE)
    armTrap(state, 1, MIRROR_WARD)

    const after = play(play(state, attackPlayer(attacker)), respond(null))

    expect(after.pendingTrap).toBeNull()
    expect(after.players[1].traps).toHaveLength(2)
    expect(after.players[1].hp).toBe(state.players[1].hp - 1)
  })

  it('fires only the chosen trap; the others stay set', () => {
    const state = setup()
    const attacker = placeCreature(state, 0, SPROUT)
    const snare = armTrap(state, 1, GALE_SNARE)
    const ward = armTrap(state, 1, MIRROR_WARD)

    const after = play(play(state, attackPlayer(attacker)), respond(ward))

    expect(after.players[1].traps.map((t) => t.uid)).toEqual([snare])
    expect(after.players[1].graveyard.at(-1)).toEqual({ uid: ward, card: MIRROR_WARD })
    expect(after.effectLog[0]).toEqual({ kind: 'trapFired', owner: 1, card: MIRROR_WARD })
  })

  it('cancelAttack stops all damage, and the attacker still counts as having attacked', () => {
    const state = setup()
    const attacker = placeCreature(state, 0, STONE_GOLEM) // 6 ATK
    const trap = armTrap(state, 1, GALE_SNARE)

    const after = play(play(state, attackPlayer(attacker)), respond(trap))

    expect(after.players[1].hp).toBe(state.players[1].hp)
    expect(after.players[0].creatures[0].hasAttackedThisTurn).toBe(true)
    expect(getLegalActions(after).some((a) => a.type === 'attack')).toBe(false)
    expect(after.effectLog.some((e) => e.kind === 'effect' && e.action === 'cancelAttack')).toBe(true)
  })

  it('stops the attack when the trap destroys the attacker first', () => {
    const state = setup()
    const attacker = placeCreature(state, 0, SPROUT) // 2 HP: Spike Pit's 4 damage destroys it
    const trap = armTrap(state, 1, SPIKE_PIT)

    const after = play(play(state, attackPlayer(attacker)), respond(trap))

    expect(after.players[0].creatures).toEqual([])
    expect(after.players[1].hp).toBe(state.players[1].hp)
  })
})

describe('an attacker that is destroyed and revived', () => {
  it('deals no damage when the trap destroys it and it revives itself on death', () => {
    // A hand-built creature that comes straight back when destroyed (top revive on
    // death). The revived creature is a new body, so the paused attack must not resume.
    const undying = testCreature({
      id: 'test-undying', name: 'Test Undying', cost: 3, element: 'Shadow', hp: 2, attack: 5, defense: 0,
      effects: [{ trigger: 'onDeath', action: 'revive', target: 'ownerPlayer', amount: 1, pick: 'top' }],
    })
    const state = setup()
    const attacker = placeCreature(state, 0, undying)
    const trap = armTrap(state, 1, SPIKE_PIT) // 4 damage destroys its 2 HP

    const after = play(play(state, attackPlayer(attacker)), respond(trap))

    const back = after.players[0].creatures.find((c) => c.uid === attacker)
    expect(back).toMatchObject({ summonedThisTurn: true, hasAttackedThisTurn: false }) // revived, fresh
    expect(after.players[1].hp).toBe(state.players[1].hp) // the original attack dealt nothing
  })

  it('makes the CPU fire a trap that would stop the attack this way', () => {
    // The CPU (player 1) holds Spike Pit. It destroys the attacker, which revives
    // itself, but that still stops the attack, so the CPU should fire it.
    const undying = testCreature({
      id: 'test-undying', name: 'Test Undying', cost: 3, element: 'Shadow', hp: 2, attack: 5, defense: 0,
      effects: [{ trigger: 'onDeath', action: 'revive', target: 'ownerPlayer', amount: 1, pick: 'top' }],
    })
    const state = setup()
    const attacker = placeCreature(state, 0, undying)
    const trap = armTrap(state, 1, SPIKE_PIT)

    expect(chooseAction(play(state, attackPlayer(attacker)))?.action).toEqual(respond(trap))
  })
})

describe('triggeringCreature', () => {
  it('hits the attacker, not the other creatures', () => {
    const state = setup()
    const bystander = placeCreature(state, 0, STONE_GOLEM)
    const attacker = placeCreature(state, 0, STONE_GOLEM)
    const trap = armTrap(state, 1, SPIKE_PIT)

    const after = play(play(state, attackPlayer(attacker)), respond(trap))
    const hp = (uid: number) => after.players[0].creatures.find((c) => c.uid === uid)!.currentHp

    expect(hp(attacker)).toBe(STONE_GOLEM.hp! - 4) // effect damage skips defense
    expect(hp(bystander)).toBe(STONE_GOLEM.hp!)
  })

  it('hits the creature that was just summoned', () => {
    const state = setup()
    const bystander = placeCreature(state, 0, STONE_GOLEM)
    const trap = armTrap(state, 1, UNDERTOW)
    const summoned = giveToHand(state, 0, STONE_GOLEM)

    const after = play(play(state, { type: 'summon', cardUid: summoned }), respond(trap))
    const hp = (uid: number) => after.players[0].creatures.find((c) => c.uid === uid)!.currentHp

    expect(hp(summoned)).toBe(STONE_GOLEM.hp! - 4)
    expect(hp(bystander)).toBe(STONE_GOLEM.hp!)
    expect(after.players[1].hand).toHaveLength(state.players[1].hand.length + 1) // Undertow also draws 1
  })
})

describe('hidden information', () => {
  it('hides the opponent traps in the view, but not your own', () => {
    const state = setup()
    armTrap(state, 0, GALE_SNARE)
    armTrap(state, 1, MIRROR_WARD)

    const cpuView = viewFor(state, 1)
    expect(cpuView.players[0].traps.map((t) => t.card)).toEqual([HIDDEN_TRAP])
    expect(cpuView.players[1].traps.map((t) => t.card)).toEqual([MIRROR_WARD])
    expect(state.players[0].traps[0].card).toBe(GALE_SNARE) // the real match is unchanged
  })

  it("makes the same CPU choice whatever traps you have set, since it can't see them", () => {
    const base = setup()
    base.activePlayer = 1
    base.players[1].hand = []
    base.players[1].mana = 10
    placeCreature(base, 1, STONE_GOLEM)
    placeCreature(base, 0, SPROUT)
    giveToHand(base, 1, FIREBALL)

    const noTraps = chooseAction(base)
    for (const trap of [GALE_SNARE, SPIKE_PIT, MIRROR_WARD]) {
      const withTrap = structuredClone(base)
      armTrap(withTrap, 0, trap)
      expect(chooseAction(withTrap)).toEqual(noTraps)
    }
  })
})

describe('CPU and traps', () => {
  /** Player 0 attacks the CPU (player 1), who holds `trap`; returns the CPU's answer. */
  function cpuAnswer(attackerCard: Card, trap: Card): { answer: Action | undefined; trapUid: number } {
    const state = setup()
    const attacker = placeCreature(state, 0, attackerCard)
    const trapUid = armTrap(state, 1, trap)
    const paused = play(state, attackPlayer(attacker))
    return { answer: chooseAction(paused)?.action, trapUid }
  }

  it('fires a trap that would cancel the attack', () => {
    const { answer, trapUid } = cpuAnswer(STONE_GOLEM, GALE_SNARE)
    expect(answer).toEqual(respond(trapUid))
  })

  it('fires a trap that would destroy the attacker', () => {
    const { answer, trapUid } = cpuAnswer(SPROUT, SPIKE_PIT) // 2 HP vs 4 damage
    expect(answer).toEqual(respond(trapUid))
  })

  it('chooses none when the trap would neither cancel nor destroy', () => {
    const { answer } = cpuAnswer(STONE_GOLEM, SPIKE_PIT) // 8 HP vs 4 damage
    expect(answer).toEqual(respond(null))
  })

  it('does not fire a trap at a summoned creature that was already gone', () => {
    // Undertow's damage can't destroy a creature that destroyed itself, so it would be wasted.
    const state = setup()
    armTrap(state, 1, UNDERTOW)
    const paused = play(state, { type: 'summon', cardUid: giveToHand(state, 0, SELF_DESTRUCT) })

    expect(chooseAction(paused)?.action).toEqual(respond(null))
  })

  it('answers the trap choice through playCpuAction during your turn', () => {
    const state = setup()
    const attacker = placeCreature(state, 0, STONE_GOLEM)
    armTrap(state, 1, GALE_SNARE)
    const paused = play(state, attackPlayer(attacker))

    const move = playCpuAction(paused)!
    const after = expectOk(move.result)
    expect(after.pendingTrap).toBeNull()
    expect(after.players[1].hp).toBe(state.players[1].hp) // cancelled
    expect(after.activePlayer).toBe(0) // still your turn
  })

  it('sets a trap when it has a free slot and nothing better to do', () => {
    const state = setup()
    const trap = giveToHand(state, 0, MIRROR_WARD)
    expect(chooseAction(state)?.action).toEqual({ type: 'setTrap', cardUid: trap })
  })

  it('attacks before setting a trap, and ends the turn once the slots are full', () => {
    const state = setup()
    const attacker = placeCreature(state, 0, SPROUT)
    giveToHand(state, 0, MIRROR_WARD)
    expect(chooseAction(state)?.action).toEqual(attackPlayer(attacker))

    const full = setup()
    for (let i = 0; i < 3; i++) armTrap(full, 0, GALE_SNARE)
    giveToHand(full, 0, MIRROR_WARD)
    expect(chooseAction(full)?.action).toEqual({ type: 'endTurn' })
  })
})

describe('CPU vs CPU with traps', () => {
  it('finishes 50 seeded matches with a trap-heavy deck, each with a winner', () => {
    const traps = STARTER_CARDS.filter((c) => c.type === 'trap')
    const creatures = STARTER_CARDS.filter((c) => c.type === 'creature' && c.cost <= 3)
    // Every trap, mixed with cheap creatures so both sides have bodies to attack and summon.
    const pool: Card[] = [...traps, ...creatures]
    const deck = Array.from({ length: 40 }, (_, i) => pool[i % pool.length])

    let trapsFired = 0
    for (let seed = 1; seed <= 50; seed++) {
      let state = createMatch(deck, deck, seed)
      for (let moves = 0; state.phase !== 'gameOver'; moves++) {
        if (moves > 5000) throw new Error(`Seed ${seed} did not finish`)
        const move = playCpuAction(state)
        if (!move) throw new Error(`Seed ${seed}: CPU found no move in an unfinished match`)
        state = expectOk(move.result)
        trapsFired += state.effectLog.filter((e) => e.kind === 'trapFired').length
      }
      expect(state.winner, `seed ${seed}`).not.toBeNull()
    }
    expect(trapsFired).toBeGreaterThan(0)
  }, LONG_TEST_MS)
})
