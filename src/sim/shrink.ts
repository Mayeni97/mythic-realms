// Shrink a failing fuzz match: replay the same seed with smaller, plainer setups
// and keep the one that breaks the same rule in the fewest turns. A smaller
// failing match is easier to read and to turn into a test. Pure logic, no files.

import type { FuzzSetup } from './fuzzSetup'
import { ILLEGAL_THREW, LEGAL_REJECTED, THREW, runFuzzMatch, type FuzzResult } from './runMatch'

/** Deck sizes the shrinker tries, largest first. Every one is at least the opening hand plus a few draws. */
export const SHRINK_DECK_SIZES = [30, 20, 15, 10] as const

/**
 * The rule a failure message broke, with the details that change from match
 * to match (numbers, card names, error text) taken out, so failures of the same
 * rule can be grouped. For example "Player 1's Ember Imp (uid 12) has 9 HP,
 * above its max of 8" becomes "Player N's creature has N HP, above its max of N".
 */
export function ruleOf(problem: string): string {
  // Thrown errors and refused actions are grouped by their kind and error code, not their text.
  if (problem.startsWith(ILLEGAL_THREW)) return ILLEGAL_THREW
  if (problem.startsWith(THREW)) return problem.startsWith(`${THREW} while building decks`) ? `${THREW} while building decks` : THREW
  if (problem.startsWith(LEGAL_REJECTED)) return `${LEGAL_REJECTED}: ${problem.slice(LEGAL_REJECTED.length + 2).split(' ')[0]}`
  if (problem.startsWith('The CPU picked an action the engine refused')) {
    return `${LEGAL_REJECTED} (CPU): ${problem.split(': ')[1]?.split(' ')[0] ?? ''}`
  }
  return problem
    .replace(/Player \d's .+? \(uid \d+\)/g, "Player N's creature")
    .replace(/slot holds .+?, which/g, 'slot holds a card, which')
    .replace(/\d+/g, 'N')
}

/** The rule a failed result broke first. */
export function firstRule(result: FuzzResult): string {
  return ruleOf(result.failure?.problems[0] ?? 'No winner')
}

/** The smaller setups to try for a failing one: smaller decks, then plainer settings. */
function candidates(setup: FuzzSetup): FuzzSetup[] {
  const smallerDecks = SHRINK_DECK_SIZES.filter((size) => size < setup.deckSize).map((deckSize) => ({ ...setup, deckSize }))
  const plainer: FuzzSetup[] = []
  for (const base of [setup, ...smallerDecks]) {
    if (base.gameMode !== 'standard') plainer.push({ ...base, gameMode: 'standard' })
    if (base.secondPlayerBonus !== 'none') plainer.push({ ...base, secondPlayerBonus: 'none' })
  }
  return [...smallerDecks, ...plainer]
}

/** How long a failing match ran before it broke: its turn, then its number of actions. */
function length(result: FuzzResult): [number, number] {
  return [result.failure?.turn ?? Infinity, result.log.length]
}

/** True if a is a better (smaller) failing match than b: fewer turns, then fewer actions, then a smaller deck. */
function smaller(a: FuzzResult, b: FuzzResult): boolean {
  const [turnA, stepsA] = length(a)
  const [turnB, stepsB] = length(b)
  if (turnA !== turnB) return turnA < turnB
  if (stepsA !== stepsB) return stepsA < stepsB
  return a.setup.deckSize < b.setup.deckSize
}

/**
 * Replay a failure's seed with every smaller setup and return the shortest
 * match that still breaks the same rule, or null if none is smaller than the
 * original. A replay that fails on the same turn with a smaller deck still counts.
 */
export function shrinkFailure(original: FuzzResult): FuzzResult | null {
  const rule = firstRule(original)
  let best: FuzzResult = original
  for (const setup of candidates(original.setup)) {
    const replay = runFuzzMatch(setup)
    if (replay.failure && firstRule(replay) === rule && smaller(replay, best)) best = replay
  }
  return best === original ? null : best
}
