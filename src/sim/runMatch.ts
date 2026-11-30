// Play one seeded CPU vs CPU match from start to finish, checking the
// invariants after every action. Stops at the first broken rule and reports it.
// Pure logic: nothing here reads or writes files.

import {
  applyAction,
  createMatch,
  playCpuAction,
  type Action,
  type Card,
  type EffectLogEntry,
  type MatchState,
  type PlayerIndex,
  type Settings,
} from '../engine'
import { randomDeck } from './deck'
import { MAX_TURNS, checkInvariants } from './invariants'

/** One step of the match, as saved in a failure report. */
export interface LogEntry {
  turn: number
  /** Who acted: the active player, or the player answering a trap or revive choice. */
  player: PlayerIndex
  action: Action
  /** Everything the engine's effect log recorded during this action. */
  effects: EffectLogEntry[]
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
  let state = createMatch(a.deck, b.deck, seed, settings)

  const log: LogEntry[] = []
  const counts = emptyCounts()
  const result = (failure: MatchFailure | null): MatchResult => ({
    seed,
    decks: [a.deck.map((c) => c.id), b.deck.map((c) => c.id)],
    firstPlayer: state.firstPlayer,
    winner: failure ? null : state.winner,
    turns: state.turn,
    log,
    counts,
    failure,
  })
  const fail = (problems: string[]) => result({ problems, turn: state.turn })

  const opening = checkInvariants(null, state)
  if (opening.length > 0) return fail(opening)

  while (state.phase !== 'gameOver') {
    if (state.turn > maxTurns) return fail([`The match did not end within ${maxTurns} turns`])

    const before = state
    const player = actorOf(before)
    const move = playCpuAction(before)
    if (!move) return fail(['The CPU found no move, but the match is not over'])
    if (!move.result.ok) {
      log.push({ turn: before.turn, player, action: move.action, effects: [] })
      return fail([`The CPU picked an action the engine refused: ${move.result.error.code} (${move.result.error.message})`])
    }

    state = move.result.state
    log.push({ turn: before.turn, player, action: move.action, effects: state.effectLog })
    countAction(counts, before, player, move.action, state)

    const problems = checkInvariants(before, state)
    if (problems.length > 0) return fail(problems)
  }

  // The endTurn that moves past the limit can also end the match, for example
  // with an environment's start of turn damage, so check the turn once more.
  if (state.turn > maxTurns) return fail([`The match ended on turn ${state.turn}, past the ${maxTurns} turn limit`])

  // Once the match is over, the CPU must stop and the engine must refuse any action.
  if (playCpuAction(state) !== null) return fail(['The CPU still found a move after the match was over'])
  if (applyAction(state, { type: 'endTurn' }).ok) return fail(['The engine accepted an action after the match was over'])

  return result(null)
}
