import { describe, expect, it } from 'vitest'
import { applyAction, createMatch, getLegalActions, randomDeck } from '../src/engine'
import { DEFAULT_FUZZ_GAMES, DEFAULT_GAMES, parseArgs } from '../src/sim/args'
import { addFuzzResult, createFuzzSummary, renderFuzzReport } from '../src/sim/fuzzReport'
import { GAME_MODES, SECOND_PLAYER_BONUSES, buildDecks, setupFromSeed } from '../src/sim/fuzzSetup'
import { MAX_TURNS, RANDOM_MAX_TURNS } from '../src/sim/invariants'
import { chooseIllegalAction } from '../src/sim/illegalMoves'
import { chooseRandomAction } from '../src/sim/randomPlayer'
import {
  ILLEGAL_ACCEPTED,
  LEGAL_REJECTED,
  THREW,
  checkIllegalAction,
  runFuzzMatch,
  turnLimitFor,
  type FuzzResult,
} from '../src/sim/runMatch'
import { ruleOf, shrinkFailure } from '../src/sim/shrink'
import { LONG_TEST_MS } from './helpers'

const NOW = new Date('2026-11-30T00:00:00Z')

describe('random player', () => {
  it('only picks legal moves, and the same random state picks the same move', () => {
    const a = randomDeck(1)
    const b = randomDeck(a.rngState)
    let state = createMatch(a.deck, b.deck, 1)
    let rng = 7
    for (let i = 0; i < 200 && state.phase !== 'gameOver'; i++) {
      const move = chooseRandomAction(state, rng)!
      expect(chooseRandomAction(state, rng)).toEqual(move)
      expect(getLegalActions(state)).toContainEqual(move.action)
      const result = applyAction(state, move.action)
      expect(result.ok).toBe(true)
      if (!result.ok) return
      state = result.state
      rng = move.rngState
    }
  })
})

describe('fuzz setup', () => {
  it('gives the same setup and decks for the same seed', () => {
    expect(setupFromSeed(42)).toEqual(setupFromSeed(42))
    expect(buildDecks(setupFromSeed(42))).toEqual(buildDecks(setupFromSeed(42)))
  })

  it('covers every pairing, deck kind, game mode and second player bonus over a few hundred seeds', () => {
    const setups = Array.from({ length: 400 }, (_, i) => setupFromSeed(i))
    expect(new Set(setups.map((s) => s.controllers.join(' vs ')))).toEqual(
      new Set(['random vs random', 'random vs cpu', 'cpu vs random', 'cpu vs cpu']),
    )
    expect(new Set(setups.flatMap((s) => s.deckKinds))).toEqual(new Set(['random', 'packs']))
    expect(new Set(setups.map((s) => s.gameMode))).toEqual(new Set(GAME_MODES))
    expect(new Set(setups.map((s) => s.secondPlayerBonus))).toEqual(new Set(SECOND_PLAYER_BONUSES))
  })

  it('builds decks of the asked size, for both deck kinds', () => {
    for (const deckKinds of [['random', 'packs'], ['packs', 'random']] as const) {
      const decks = buildDecks({ ...setupFromSeed(3), deckKinds: [...deckKinds], deckSize: 10 })
      expect(decks.map((d) => d.length)).toEqual([10, 10])
    }
  })
})

describe('runFuzzMatch', () => {
  it('plays the same match for the same setup', () => {
    expect(runFuzzMatch(setupFromSeed(5))).toEqual(runFuzzMatch(setupFromSeed(5)))
  })

  // About 1.5 seconds on its own, but around 4 when the full suite runs other
  // match-heavy files in parallel, so it gets the same long limit as those tests.
  it('plays clean matches for the first 50 seeds', () => {
    for (let seed = 0; seed < 50; seed++) {
      expect(runFuzzMatch(setupFromSeed(seed)).failure).toBeNull()
    }
  }, LONG_TEST_MS)

  it('reports a thrown error as a failure instead of crashing', () => {
    // No card pool can fill a 1,000 card random deck with 3 copies each, so deck building throws.
    const result = runFuzzMatch({ ...setupFromSeed(1), deckKinds: ['random', 'random'], deckSize: 1000 })
    expect(result.failure?.problems[0]).toMatch(new RegExp(`^${THREW}`))
    expect(result.winner).toBeNull()
  })

  // runFuzzMatch uses turnLimitFor as its default limit, so this checks the longer
  // random vs random limit directly, without relying on a seed that happens to run long.
  it('gives random vs random matches 200 turns, and any match with the CPU 100', () => {
    const setup = setupFromSeed(1)
    expect(turnLimitFor({ ...setup, controllers: ['random', 'random'] })).toBe(RANDOM_MAX_TURNS)
    expect(turnLimitFor({ ...setup, controllers: ['random', 'cpu'] })).toBe(MAX_TURNS)
    expect(turnLimitFor({ ...setup, controllers: ['cpu', 'random'] })).toBe(MAX_TURNS)
    expect(turnLimitFor({ ...setup, controllers: ['cpu', 'cpu'] })).toBe(MAX_TURNS)
  })

  it('reports a match past the turn limit as a failure', () => {
    const result = runFuzzMatch(setupFromSeed(1), { maxTurns: 1 })
    expect(result.failure?.problems[0]).toMatch(/did not end within 1 turns|past the 1 turn limit/)
  })
})

describe('illegal moves', () => {
  /** Play a CPU vs CPU match, calling check on the state before every move. */
  function eachState(seed: number, check: (state: ReturnType<typeof createMatch>) => void): void {
    const a = randomDeck(seed)
    const b = randomDeck(a.rngState)
    let state = createMatch(a.deck, b.deck, seed)
    let rng = seed
    for (let i = 0; i < 300 && state.phase !== 'gameOver'; i++) {
      check(state)
      const move = chooseRandomAction(state, rng)!
      rng = move.rngState
      const result = applyAction(state, move.action)
      if (!result.ok) throw new Error('a legal move was rejected')
      state = result.state
    }
  }

  it('never picks an action getLegalActions lists, and the same random state picks the same one', () => {
    let rng = 11
    eachState(2, (state) => {
      const move = chooseIllegalAction(state, rng)
      expect(chooseIllegalAction(state, rng)).toEqual(move)
      if (move.action) expect(getLegalActions(state)).not.toContainEqual(move.action)
      rng = move.rngState
    })
  })

  it('is always refused with an error code, without throwing or changing the state', () => {
    let rng = 5
    eachState(3, (state) => {
      for (let i = 0; i < 5; i++) {
        const move = chooseIllegalAction(state, rng)
        rng = move.rngState
        if (move.action) expect(checkIllegalAction(state, move.action)).toBeNull()
      }
    })
  })

  it('reports an action the engine accepted as a failure', () => {
    // endTurn is always legal, so checking it as if it were illegal must fail.
    const a = randomDeck(1)
    const b = randomDeck(a.rngState)
    expect(checkIllegalAction(createMatch(a.deck, b.deck, 1), { type: 'endTurn' })).toBe(ILLEGAL_ACCEPTED)
  })

  it('sends illegal moves in about half of all matches, without changing how those matches play', () => {
    const setups = Array.from({ length: 200 }, (_, i) => setupFromSeed(i))
    const withIllegal = setups.filter((s) => s.illegalMoves).length
    expect(withIllegal).toBeGreaterThan(60)
    expect(withIllegal).toBeLessThan(140)
    const setup = setups.find((s) => s.illegalMoves)!
    const plain = runFuzzMatch({ ...setup, illegalMoves: false })
    const fuzzed = runFuzzMatch(setup)
    expect(fuzzed.failure).toBeNull()
    expect(fuzzed.log).toEqual(plain.log)
  })
})

describe('shrinking and grouping', () => {
  it('groups failures of the same rule whatever their numbers or card names', () => {
    expect(ruleOf("Player 1's Ember Imp (uid 12) has 9 HP, above its max of 8")).toBe(
      "Player N's creature has N HP, above its max of N",
    )
    expect(ruleOf(`${LEGAL_REJECTED}: NOT_ENOUGH_MANA (needs 3)`)).toBe(`${LEGAL_REJECTED}: NOT_ENOUGH_MANA`)
    expect(ruleOf(`${THREW}: boom`)).toBe(THREW)
  })

  it('shrinks a failure to a match no longer than the original that breaks the same rule', () => {
    // The turn limit makes any match fail, which gives the shrinker something to work on.
    const original = runFuzzMatch(setupFromSeed(8), { maxTurns: 1 })
    const shrunk = shrinkFailure(original)
    if (shrunk) {
      expect(ruleOf(shrunk.failure!.problems[0])).toBe(ruleOf(original.failure!.problems[0]))
      expect(shrunk.failure!.turn).toBeLessThanOrEqual(original.failure!.turn)
    }
  })

  it('groups failures by rule in the report, with the shortest seed', () => {
    const summary = createFuzzSummary()
    const fake = (seed: number, turn: number): FuzzResult => ({
      ...runFuzzMatch(setupFromSeed(seed)),
      failure: { problems: [`Player 0's Imp (uid ${seed}) has 9 HP, above its max of 8`], turn },
    })
    addFuzzResult(summary, fake(1, 9))
    addFuzzResult(summary, fake(2, 4))
    addFuzzResult(summary, runFuzzMatch(setupFromSeed(3)))
    expect(summary.games).toBe(3)
    expect(summary.failedGames).toBe(2)
    const group = [...summary.groups.values()][0]
    expect(group.count).toBe(2)
    expect(group.shortest.seed).toBe(2)
    expect(renderFuzzReport(summary, { startSeed: 1, date: 'today' })).toContain('Shortest: seed 2, turn 4')
  })
})

describe('fuzz flags', () => {
  it('defaults to 20,000 games for fuzz and keeps 1,000 for simulate', () => {
    expect(parseArgs([], NOW, DEFAULT_FUZZ_GAMES).games).toBe(20_000)
    expect(parseArgs([], NOW).games).toBe(DEFAULT_GAMES)
  })
})
