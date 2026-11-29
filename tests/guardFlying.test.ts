// Milestone E2: the Guard and Flying keywords.
// Guard: attackers must hit a Guard creature while one is on the board.
// Flying: a Flying attacker ignores Guard, unless the defender has a Guard + Flying creature.

import { describe, expect, it } from 'vitest'
import {
  applyAction,
  chooseAction,
  createMatch,
  getLegalActions,
  playCpuAction,
  type AttackTarget,
  type Card,
  type EngineError,
  type MatchState,
} from '../src/engine'
import { EMBER_PUP, GALE_HAWK, SKY_WARDEN, SPROUT, TEST_WALL, TIDE_GUARD } from './fixtures/testCards'
import { LONG_TEST_MS, expectOk, newMatch, placeCreature } from './helpers'

const PLAYER: AttackTarget = { kind: 'player' }
const creature = (uid: number): AttackTarget => ({ kind: 'creature', uid })

/** A match where player 0 has no cards in hand, so only attacks and End turn are legal. */
function emptyHandMatch(): MatchState {
  const state = newMatch()
  state.players[0].hand = []
  return state
}

/** The engine's error for this attack, or null if the attack is allowed. */
function attackError(state: MatchState, attackerUid: number, target: AttackTarget): EngineError | null {
  const result = applyAction(state, { type: 'attack', attackerUid, target })
  return result.ok ? null : result.error
}

/** Every target the engine lists for one attacker. */
function targetsFor(state: MatchState, attackerUid: number): AttackTarget[] {
  return getLegalActions(state).flatMap((a) => (a.type === 'attack' && a.attackerUid === attackerUid ? [a.target] : []))
}

describe('Guard', () => {
  it('forces attackers to target a Guard creature', () => {
    const state = emptyHandMatch()
    const attacker = placeCreature(state, 0, SPROUT)
    const wall = placeCreature(state, 1, TEST_WALL)
    placeCreature(state, 1, TIDE_GUARD) // no Guard keyword, despite the name

    expect(targetsFor(state, attacker)).toEqual([creature(wall)])
  })

  it('lets any Guard creature be picked when there are several', () => {
    const state = emptyHandMatch()
    const attacker = placeCreature(state, 0, SPROUT)
    const wall = placeCreature(state, 1, TEST_WALL)
    const warden = placeCreature(state, 1, SKY_WARDEN) // Guard + Flying still counts as Guard

    expect(targetsFor(state, attacker)).toEqual([creature(wall), creature(warden)])
  })

  it('stops the player from being attacked while Guard is up', () => {
    const state = emptyHandMatch()
    const attacker = placeCreature(state, 0, SPROUT)
    placeCreature(state, 1, TEST_WALL)

    expect(targetsFor(state, attacker)).not.toContainEqual(PLAYER)
    expect(attackError(state, attacker, PLAYER)?.code).toBe('MUST_TARGET_GUARD')
  })

  it('frees every target once the Guard creature is gone', () => {
    const state = emptyHandMatch()
    const attacker = placeCreature(state, 0, SPROUT)
    const other = placeCreature(state, 1, TIDE_GUARD)

    expect(targetsFor(state, attacker)).toEqual([PLAYER, creature(other)])
  })
})

describe('Flying', () => {
  it('ignores normal Guard and can target anything', () => {
    const state = emptyHandMatch()
    const hawk = placeCreature(state, 0, GALE_HAWK)
    const wall = placeCreature(state, 1, TEST_WALL)
    const other = placeCreature(state, 1, TIDE_GUARD)

    expect(targetsFor(state, hawk)).toEqual([PLAYER, creature(wall), creature(other)])
  })

  it('must target a creature with both Guard and Flying when there is one', () => {
    const state = emptyHandMatch()
    const hawk = placeCreature(state, 0, GALE_HAWK)
    placeCreature(state, 1, TEST_WALL)
    const warden = placeCreature(state, 1, SKY_WARDEN)

    expect(targetsFor(state, hawk)).toEqual([creature(warden)])
  })
})

describe('Illegal targets', () => {
  it('rejects attacking the player past a Guard creature, with a clear message', () => {
    const state = emptyHandMatch()
    const attacker = placeCreature(state, 0, SPROUT)
    placeCreature(state, 1, TEST_WALL)

    const result = applyAction(state, { type: 'attack', attackerUid: attacker, target: PLAYER })

    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.error.code).toBe('MUST_TARGET_GUARD')
    expect(result.error.message).toBe('You must attack a Guard creature first.')
  })

  it('rejects attacking a non-Guard creature while Guard is up', () => {
    const state = emptyHandMatch()
    const attacker = placeCreature(state, 0, SPROUT)
    placeCreature(state, 1, TEST_WALL)
    const other = placeCreature(state, 1, TIDE_GUARD)

    expect(attackError(state, attacker, creature(other))?.code).toBe('MUST_TARGET_GUARD')
  })

  it('tells a Flying attacker it must hit the Flying Guard creature', () => {
    const state = emptyHandMatch()
    const hawk = placeCreature(state, 0, GALE_HAWK)
    const wall = placeCreature(state, 1, TEST_WALL)
    placeCreature(state, 1, SKY_WARDEN)

    expect(attackError(state, hawk, creature(wall))).toEqual({
      code: 'MUST_TARGET_GUARD',
      message: 'You must attack a Flying Guard creature first.',
    })
  })

  it('still reports a missing target before the Guard rule', () => {
    const state = emptyHandMatch()
    const attacker = placeCreature(state, 0, SPROUT)
    placeCreature(state, 1, TEST_WALL)

    expect(attackError(state, attacker, creature(424242))?.code).toBe('TARGET_NOT_FOUND')
  })
})

describe('CPU and Guard', () => {
  it('attacks the Guard creature even when it could destroy another creature', () => {
    const state = emptyHandMatch()
    const attacker = placeCreature(state, 0, SPROUT) // 1 ATK
    const wall = placeCreature(state, 1, TEST_WALL)
    placeCreature(state, 1, EMBER_PUP) // 1 HP, 0 DEF: one hit would destroy it

    expect(chooseAction(state)?.action).toEqual({ type: 'attack', attackerUid: attacker, target: creature(wall) })
  })

  it('picks the weakest Guard creature when the player is blocked', () => {
    const state = emptyHandMatch()
    const attacker = placeCreature(state, 0, SPROUT)
    placeCreature(state, 1, TEST_WALL)
    const hurt = placeCreature(state, 1, TEST_WALL)
    state.players[1].creatures.find((c) => c.uid === hurt)!.currentHp = 3

    expect(chooseAction(state)?.action).toEqual({ type: 'attack', attackerUid: attacker, target: creature(hurt) })
  })

  it('sends a Flying attacker past normal Guard to the player', () => {
    const state = emptyHandMatch()
    const hawk = placeCreature(state, 0, GALE_HAWK)
    placeCreature(state, 1, TEST_WALL)

    expect(chooseAction(state)?.action).toEqual({ type: 'attack', attackerUid: hawk, target: PLAYER })
  })
})

/** A deck full of Guard and Flying cards, so every match exercises the new rules. */
function guardFlyingDeck(): Card[] {
  const cycle = [SPROUT, EMBER_PUP, TEST_WALL, GALE_HAWK, SKY_WARDEN]
  return Array.from({ length: 40 }, (_, i) => cycle[i % cycle.length])
}

describe('CPU vs CPU with Guard and Flying', () => {
  it('finishes 50 seeded matches, each with a winner, using only legal moves', () => {
    for (let seed = 1; seed <= 50; seed++) {
      let state = createMatch(guardFlyingDeck(), guardFlyingDeck(), seed)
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
