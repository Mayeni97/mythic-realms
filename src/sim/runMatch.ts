// Play one seeded match from start to finish, checking the invariants after
// every action. Stops at the first broken rule and reports it. runMatch plays
// the simulator's CPU vs CPU matches; runFuzzMatch plays the fuzz tester's.
// Pure logic: nothing here reads or writes files.

import {
  applyAction,
  chooseAction,
  createMatch,
  nextRandom,
  playCpuAction,
  randomDeck,
  type Action,
  type ActionResult,
  type Card,
  type EffectLogEntry,
  type MatchState,
  type PlayerIndex,
  type Settings,
} from '../engine'
import { buildDecks, type Controller, type FuzzSetup } from './fuzzSetup'
import { MAX_TURNS, RANDOM_MAX_TURNS, checkInvariants } from './invariants'
import { chooseIllegalAction } from './illegalMoves'
import { chooseRandomAction } from './randomPlayer'

/** One step of the match, as saved in a failure report. */
export interface LogEntry {
  turn: number
  /** Who acted: the active player, or the player answering a trap or revive choice. */
  player: PlayerIndex
  action: Action
  /** Everything the engine's effect log recorded during this action. */
  effects: EffectLogEntry[]
  /** True for an illegal move the fuzz tester sent on purpose. Only logged when the engine mishandled it. */
  illegal?: true
  /** True for the move that made the engine throw, so a crash report shows what was attempted. */
  threw?: true
}

/** How many times each named thing fired, for example { "Fireball: dealDamage": 3 }. */
export type Tally = Record<string, number>

export interface MatchCounts {
  /** Every effect, keyed "<card>: <action>". */
  effects: Tally
  /** Every trap that fired, by card name. */
  traps: Tally
  /** Every evolution, by the evolved card's name. */
  evolutions: Tally
  /** Every revive, by the name of the card doing the reviving. */
  revives: Tally
  /** Every environment played or upgraded into, by card name. */
  environments: Tally
}

export interface MatchFailure {
  /** The broken rules, in plain words. */
  problems: string[]
  turn: number
}

export interface MatchResult {
  seed: number
  /** Card ids of each player's deck. */
  decks: [string[], string[]]
  firstPlayer: PlayerIndex
  /** null when the match failed. */
  winner: PlayerIndex | null
  /** The turn the match ended on. */
  turns: number
  log: LogEntry[]
  counts: MatchCounts
  failure: MatchFailure | null
}

function emptyCounts(): MatchCounts {
  return { effects: {}, traps: {}, evolutions: {}, revives: {}, environments: {} }
}

function bump(tally: Tally, key: string): void {
  tally[key] = (tally[key] ?? 0) + 1
}

/** The player whose move it is: whoever owes a revive or trap answer, otherwise the active player. */
function actorOf(state: MatchState): PlayerIndex {
  return state.pendingRevive?.chooser ?? state.pendingTrap?.defender ?? state.activePlayer
}

function handCard(state: MatchState, player: PlayerIndex, uid: number): Card | undefined {
  return state.players[player].hand.find((c) => c.uid === uid)?.card
}

/** Add what happened in one action to the counts. */
function countAction(counts: MatchCounts, before: MatchState, player: PlayerIndex, action: Action, after: MatchState): void {
  if (action.type === 'evolve' || action.type === 'playEnvironment' || action.type === 'upgradeEnvironment') {
    const card = handCard(before, player, action.cardUid)
    if (card) bump(action.type === 'evolve' ? counts.evolutions : counts.environments, card.name)
  }
  for (const entry of after.effectLog) {
    if (entry.kind === 'trapFired') bump(counts.traps, entry.card.name)
    if (entry.kind !== 'effect') continue
    bump(counts.effects, `${entry.source}: ${entry.action}`)
    if (entry.action === 'revive') bump(counts.revives, entry.source)
  }
}

export interface RunOptions {
  /** A match must end within this many turns. Defaults to MAX_TURNS; tests lower it. */
  maxTurns?: number
  /** Settings to play with instead of the defaults, for example to compare second player bonuses. */
  settings?: Partial<Settings>
}

/** Build both decks from the seed and play the match out. The same seed always plays the same match. */
export function runMatch(seed: number, { maxTurns = MAX_TURNS, settings = {} }: RunOptions = {}): MatchResult {
  const a = randomDeck(seed >>> 0)
  const b = randomDeck(a.rngState)
  return playMatch({ seed, decks: [a.deck, b.deck], settings, controllers: ['cpu', 'cpu'], maxTurns })
}

/** The turn limit for a fuzz match: RANDOM_MAX_TURNS for random vs random, MAX_TURNS whenever the CPU plays. */
export function turnLimitFor(setup: FuzzSetup): number {
  return setup.controllers.every((c) => c === 'random') ? RANDOM_MAX_TURNS : MAX_TURNS
}

/** A fuzz match's result: a normal match result plus the setup it was played with. */
export interface FuzzResult extends MatchResult {
  setup: FuzzSetup
}

/**
 * Play one fuzz match from its setup. Unlike runMatch, a side may be the random
 * player, and any thrown error (even while building decks) is caught and
 * reported as a failure instead of stopping the run. The turn limit is
 * turnLimitFor(setup) unless maxTurns is given (tests lower it).
 */
export function runFuzzMatch(setup: FuzzSetup, { maxTurns = turnLimitFor(setup) }: { maxTurns?: number } = {}): FuzzResult {
  let decks: [Card[], Card[]]
  try {
    decks = buildDecks(setup)
  } catch (err) {
    return {
      setup,
      seed: setup.seed,
      decks: [[], []],
      firstPlayer: 0,
      winner: null,
      turns: 0,
      log: [],
      counts: emptyCounts(),
      failure: { problems: [`${THREW} while building decks: ${errorText(err)}`], turn: 0 },
    }
  }
  const settings: Partial<Settings> = {
    gameMode: setup.gameMode,
    secondPlayerBonus: setup.secondPlayerBonus,
    deckSize: setup.deckSize,
  }
  const { controllers, illegalMoves } = setup
  return { setup, ...playMatch({ seed: setup.seed, decks, settings, controllers, maxTurns, illegalMoves }) }
}

/** The start of every "the engine threw" message, so failures can be grouped by it. */
export const THREW = 'The engine threw an error'

/** The start of every "a legal action was rejected" message, so failures can be grouped by it. */
export const LEGAL_REJECTED = 'An action listed by getLegalActions was rejected by applyAction'

/** The start of each illegal move failure message, so failures can be grouped by them. */
export const ILLEGAL_ACCEPTED = 'An action not listed by getLegalActions was accepted by applyAction'
export const ILLEGAL_NO_CODE = 'An action not listed by getLegalActions was rejected without an error code'
export const ILLEGAL_CHANGED_STATE = 'An action not listed by getLegalActions changed the match state'
export const ILLEGAL_THREW = 'An action not listed by getLegalActions made the engine throw'

/** In matches with illegal moves, the chance of sending one before each real move. */
export const ILLEGAL_MOVE_CHANCE = 1 / 3

/**
 * Send one illegal action to the engine and check it was refused cleanly: with
 * an error code, without throwing, and without changing the state it was given.
 * Returns the broken rule's message, or null if the engine handled it well.
 */
export function checkIllegalAction(state: MatchState, action: Action): string | null {
  const snapshot = JSON.stringify(state)
  let result: ActionResult
  try {
    result = applyAction(state, action)
  } catch (err) {
    return `${ILLEGAL_THREW}: ${errorText(err)}`
  }
  if (result.ok) return ILLEGAL_ACCEPTED
  if (!result.error?.code) return ILLEGAL_NO_CODE
  if (JSON.stringify(state) !== snapshot) return `${ILLEGAL_CHANGED_STATE} (rejected with ${result.error.code})`
  return null
}

function errorText(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}

export interface PlayOptions {
  seed: number
  decks: [Card[], Card[]]
  settings: Partial<Settings>
  controllers: [Controller, Controller]
  maxTurns: number
  /** Also send illegal actions between real moves. */
  illegalMoves?: boolean
}

/** One chosen move and what the engine said about it. */
interface Step {
  action: Action
  result: ActionResult
}

/**
 * Play a match out with the given decks and players, checking every invariant after each action.
 * runMatch and runFuzzMatch build decks from a seed and call this; tests call it with hand-built decks.
 */
export function playMatch({ seed, decks, settings, controllers, maxTurns, illegalMoves = false }: PlayOptions): MatchResult {
  const log: LogEntry[] = []
  const counts = emptyCounts()
  let state: MatchState | null = null
  const result = (failure: MatchFailure | null): MatchResult => ({
    seed,
    decks: [decks[0].map((c) => c.id), decks[1].map((c) => c.id)],
    firstPlayer: state?.firstPlayer ?? 0,
    winner: failure || !state ? null : state.winner,
    turns: state?.turn ?? 0,
    log,
    counts,
    failure,
  })
  const fail = (problems: string[]) => result({ problems, turn: state?.turn ?? 0 })

  // The random player keeps its own random numbers, mixed from the seed so they
  // do not repeat the engine's.
  let randomRng = (seed ^ 0x85ebca6b) >>> 0
  // Illegal moves get their own random numbers too, so sending them never changes how the match plays.
  let illegalRng = (seed ^ 0xc2b2ae35) >>> 0

  /** Maybe send one illegal action before the next real move. Returns a failure message, or null. */
  const tryIllegal = (current: MatchState, player: PlayerIndex): string | null => {
    const roll = nextRandom(illegalRng)
    illegalRng = roll.state
    if (roll.value >= ILLEGAL_MOVE_CHANCE) return null
    const move = chooseIllegalAction(current, illegalRng)
    illegalRng = move.rngState
    if (!move.action) return null
    const problem = checkIllegalAction(current, move.action)
    if (problem) log.push({ turn: current.turn, player, action: move.action, effects: [], illegal: true })
    return problem
  }

  /** Log the move that made the engine throw, so the saved crash log ends with it. */
  const logThrown = (current: MatchState, player: PlayerIndex, action: Action): void => {
    log.push({ turn: current.turn, player, action, effects: [], threw: true })
  }

  /** The CPU's move for this state, or null if choosing it throws too. Used only after a crash. */
  const cpuChoiceAfterCrash = (current: MatchState): Action | null => {
    try {
      return chooseAction(current)?.action ?? null
    } catch {
      return null
    }
  }

  /**
   * Choose and apply the next move for whoever must act. If the engine throws,
   * the attempted move is logged and the error is passed on for the caller to report.
   */
  const nextStep = (current: MatchState, player: PlayerIndex): Step | string => {
    if (controllers[player] === 'cpu') {
      let move
      try {
        move = playCpuAction(current)
      } catch (err) {
        // playCpuAction chooses and applies in one call, so ask again which move it chose.
        // Choosing is pure, so this gives the same move, unless choosing is what threw.
        const action = cpuChoiceAfterCrash(current)
        if (action) logThrown(current, player, action)
        throw err
      }
      return move ?? 'The CPU found no move, but the match is not over'
    }
    const move = chooseRandomAction(current, randomRng)
    if (!move) return 'The random player found no legal move, but the match is not over'
    randomRng = move.rngState
    try {
      return { action: move.action, result: applyAction(current, move.action) }
    } catch (err) {
      logThrown(current, player, move.action)
      throw err
    }
  }

  try {
    state = createMatch(decks[0], decks[1], seed, settings)
    const opening = checkInvariants(null, state)
    if (opening.length > 0) return fail(opening)

    while (state.phase !== 'gameOver') {
      if (state.turn > maxTurns) return fail([`The match did not end within ${maxTurns} turns`])

      const before: MatchState = state
      const player = actorOf(before)
      if (illegalMoves) {
        const problem = tryIllegal(before, player)
        if (problem) return fail([problem])
      }
      const step = nextStep(before, player)
      if (typeof step === 'string') return fail([step])
      if (!step.result.ok) {
        log.push({ turn: before.turn, player, action: step.action, effects: [] })
        const { code, message } = step.result.error
        // The random player only picks from getLegalActions, so its refused move breaks the new rule.
        if (controllers[player] === 'random') return fail([`${LEGAL_REJECTED}: ${code} (${message})`])
        return fail([`The CPU picked an action the engine refused: ${code} (${message})`])
      }

      state = step.result.state
      log.push({ turn: before.turn, player, action: step.action, effects: state.effectLog })
      countAction(counts, before, player, step.action, state)

      const problems = checkInvariants(before, state)
      if (problems.length > 0) return fail(problems)
    }

    // The endTurn that moves past the limit can also end the match, for example
    // with an environment's start of turn damage, so check the turn once more.
    if (state.turn > maxTurns) return fail([`The match ended on turn ${state.turn}, past the ${maxTurns} turn limit`])

    // Once the match is over, the CPU must stop and the engine must refuse any action.
    if (playCpuAction(state) !== null) return fail(['The CPU still found a move after the match was over'])
    if (applyAction(state, { type: 'endTurn' }).ok) return fail(['The engine accepted an action after the match was over'])
  } catch (err) {
    return fail([`${THREW}: ${errorText(err)}`])
  }

  return result(null)
}
