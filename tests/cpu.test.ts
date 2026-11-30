// CPU opponent: legal moves only, always ends its turn, never loops,
// deterministic, and seeded CPU vs CPU matches all finish.

import { describe, expect, it } from 'vitest'
import {
  chooseAction,
  getCard,
  getLegalActions,
  playCpuAction,
  type Action,
  type CpuChoice,
  type CpuMove,
  type MatchState,
} from '../src/engine'
import { nextInt } from '../src/engine/random'
import { newBattle } from '../src/ui/matchSetup'
import { STONE_GOLEM, testCreature } from './fixtures/testCards'
import { LONG_TEST_MS, giveToHand, newMatch, placeCreature } from './helpers'

/** Far more moves than any turn can need: 5 summons + 5 attacks + end turn. */
const MAX_MOVES_PER_TURN = 50
const MAX_TURNS = 300

/** chooseAction for a match that is still running: fails the test if it returns null. */
function choose(state: MatchState): CpuChoice {
  const choice = chooseAction(state)
  if (!choice) throw new Error('CPU found no move in an unfinished match')
  return choice
}

/** playCpuAction for a match that is still running: fails the test if it returns null. */
function play(state: MatchState): CpuMove {
  const move = playCpuAction(state)
  if (!move) throw new Error('CPU found no move in an unfinished match')
  return move
}

function isLegal(state: MatchState, action: Action): boolean {
  return getLegalActions(state).some((a) => JSON.stringify(a) === JSON.stringify(action))
}

/** Let the CPU play the active player's whole turn. Returns the state and every move made. */
function playCpuTurn(start: MatchState): { state: MatchState; moves: Action[] } {
  let state = start
  const moves: Action[] = []
  const player = state.activePlayer
  while (state.activePlayer === player && state.phase !== 'gameOver') {
    if (moves.length >= MAX_MOVES_PER_TURN) throw new Error('CPU is stuck in a loop')
    expect(isLegal(state, choose(state).action)).toBe(true)
    const { action, result } = play(state)
    if (!result.ok) throw new Error(`CPU made an illegal move: ${result.error.message}`)
    moves.push(action)
    state = result.state
  }
  return { state, moves }
}

/** CPU vs CPU until someone wins. Returns the final state and the full move list. */
function playCpuMatch(seed: number): { state: MatchState; moves: Action[] } {
  let state = newBattle(seed)
  const moves: Action[] = []
  while (state.phase !== 'gameOver') {
    if (state.turn > MAX_TURNS) throw new Error(`Seed ${seed} did not finish in ${MAX_TURNS} turns`)
    const turn = playCpuTurn(state)
    state = turn.state
    moves.push(...turn.moves)
  }
  return { state, moves }
}

describe('CPU choices', () => {
  it('summons the most expensive creature it can afford', () => {
    const state = newMatch()
    state.players[0].hand = []
    state.players[0].mana = 3
    giveToHand(state, 0, getCard('fire-ember-imp')) // cost 1
    const drakeUid = giveToHand(state, 0, getCard('fire-young-fire-drake')) // cost 2

    expect(choose(state).action).toEqual({ type: 'summon', cardUid: drakeUid })
  })

  it('evolves a creature when it can afford it, before summoning', () => {
    const state = newMatch()
    state.players[0].hand = []
    state.players[0].mana = 3
    const young = placeCreature(state, 0, getCard('fire-young-fire-drake'))
    giveToHand(state, 0, getCard('fire-young-fire-drake')) // cost 2: could be summoned instead
    const drake = giveToHand(state, 0, getCard('fire-fire-drake')) // evolve costs 2

    expect(choose(state).action).toEqual({ type: 'evolve', cardUid: drake, targetUid: young })
    const { result } = play(state)
    expect(result.ok && result.state.players[0].creatures[0].card.id).toBe('fire-fire-drake')
  })

  it('summons instead when it cannot afford to evolve', () => {
    const state = newMatch()
    state.players[0].hand = []
    state.players[0].mana = 1
    state.players[0].manaReserve = 0
    placeCreature(state, 0, getCard('fire-young-fire-drake'))
    giveToHand(state, 0, getCard('fire-fire-drake')) // evolve costs 2: too much
    const imp = giveToHand(state, 0, getCard('fire-ember-imp')) // cost 1

    expect(choose(state).action).toEqual({ type: 'summon', cardUid: imp })
  })

  it('attacks the enemy player when no enemy creature dies in one hit', () => {
    const state = newMatch()
    state.players[0].hand = []
    const attacker = placeCreature(state, 0, getCard('fire-ember-imp')) // 1 ATK
    placeCreature(state, 1, getCard('fire-young-fire-drake')) // 3 HP, 1 DEF

    expect(choose(state).action).toEqual({
      type: 'attack',
      attackerUid: attacker,
      target: { kind: 'player' },
    })
  })

  it('attacks an enemy creature it can destroy in one hit', () => {
    const state = newMatch()
    state.players[0].hand = []
    const attacker = placeCreature(state, 0, getCard('fire-young-fire-drake')) // 3 ATK
    const victim = placeCreature(state, 1, getCard('fire-ember-imp')) // 2 HP, 0 DEF

    expect(choose(state).action).toEqual({
      type: 'attack',
      attackerUid: attacker,
      target: { kind: 'creature', uid: victim },
    })
  })

  it('ends its turn when nothing else is legal', () => {
    const state = newMatch()
    state.players[0].hand = []
    expect(choose(state).action).toEqual({ type: 'endTurn' })
  })

  it('picks no move at all once the match is over', () => {
    const state = newMatch()
    state.phase = 'gameOver'
    state.winner = 1

    expect(getLegalActions(state)).toEqual([])
    expect(chooseAction(state)).toBeNull()
    expect(playCpuAction(state)).toBeNull()
  })

  it('uses the seeded generator to break ties, without changing the input state', () => {
    const state = newMatch()
    state.players[0].hand = []
    state.players[0].mana = 1
    giveToHand(state, 0, getCard('fire-ember-imp'))
    giveToHand(state, 0, getCard('fire-ember-imp'))
    const before = state.rngState

    const choice = choose(state)
    expect(choice.rngState).not.toBe(before)
    expect(state.rngState).toBe(before)

    const { result } = play(state)
    expect(result.ok && result.state.rngState).toBe(choice.rngState)
  })

  it('hands the random state from its tie-break to the effects of its move', () => {
    // Two equal summons, each hitting a random enemy creature: the tie-break uses
    // one random number, then the effect uses the next one.
    const sniper = testCreature({
      id: 'test-sniper', name: 'Test Sniper', cost: 1, element: 'Fire', hp: 1, attack: 1, defense: 0,
      effects: [{ trigger: 'onSummon', action: 'dealDamage', target: 'randomEnemyCreature', amount: 1 }],
    })
    const state = newMatch()
    state.players[0].hand = []
    state.players[0].mana = 1
    const snipers = [giveToHand(state, 0, sniper), giveToHand(state, 0, sniper)]
    const enemies = [0, 1, 2].map(() => placeCreature(state, 1, STONE_GOLEM))
    const before = structuredClone(state)

    // Work out both random numbers by hand, the same way the engine does.
    const tieBreak = nextInt(state.rngState, snipers.length)
    const effectPick = nextInt(tieBreak.state, enemies.length)

    const { action, result } = play(state)
    if (!result.ok) throw new Error(result.error.message)

    expect(action).toEqual({ type: 'summon', cardUid: snipers[tieBreak.value] })
    const hit = result.state.players[1].creatures.filter((c) => c.currentHp < STONE_GOLEM.hp!).map((c) => c.uid)
    expect(hit).toEqual([enemies[effectPick.value]])
    expect(result.state.rngState).toBe(effectPick.state)
    expect(state).toEqual(before) // the input state is not changed
  })
})

describe('CPU turns and matches', () => {
  it('only picks legal moves and always ends its turn', () => {
    let state = newBattle()
    for (let turn = 0; turn < 20 && state.phase !== 'gameOver'; turn++) {
      const before = state.activePlayer
      const result = playCpuTurn(state)
      state = result.state
      if (state.phase !== 'gameOver') {
        expect(result.moves[result.moves.length - 1]).toEqual({ type: 'endTurn' })
        expect(state.activePlayer).not.toBe(before)
      }
    }
  })

  it('plays the same game every time for the same seed', () => {
    expect(playCpuMatch(7).moves).toEqual(playCpuMatch(7).moves)
  })

  it('finishes 50 seeded CPU vs CPU matches, each with a winner, playing environments', () => {
    let environmentsPlayed = 0
    for (let seed = 1; seed <= 50; seed++) {
      const { state, moves } = playCpuMatch(seed)
      expect(state.phase).toBe('gameOver')
      expect(state.winner === 0 || state.winner === 1).toBe(true)
      environmentsPlayed += moves.filter((m) => m.type === 'playEnvironment').length
    }
    // The starter decks hold environments, so the CPU should use them in some of these matches.
    // Upgrades are rarer (only two upgrade pairs in the pool), so they are checked directly in
    // tests/environments.test.ts ("upgrades whenever it can afford to") instead of counted here.
    expect(environmentsPlayed).toBeGreaterThan(0)
  }, LONG_TEST_MS)
})
