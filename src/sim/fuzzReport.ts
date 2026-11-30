// Add up fuzz match results and turn them into reports/fuzz.md: how many
// matches of each kind were played, and every failure grouped by the rule it
// broke, with the shortest failing seed for each rule. Pure logic, no files.

import type { FuzzSetup } from './fuzzSetup'
import type { FuzzResult } from './runMatch'
import { firstRule } from './shrink'

/** The smallest known failing match for one rule. */
export interface ShortestFailure {
  seed: number
  turn: number
  steps: number
  setup: FuzzSetup
  /** True if this came from the shrinker rather than the original match. */
  shrunk: boolean
  /** The first problem message, with its details, as an example. */
  example: string
}

export interface RuleGroup {
  rule: string
  count: number
  /** Up to MAX_SEEDS_LISTED failing seeds, in the order they were played. */
  seeds: number[]
  shortest: ShortestFailure
}

export interface FuzzSummary {
  games: number
  /** Matches per pairing, for example { "random vs cpu": 5012 }. */
  pairings: Record<string, number>
  /** Matches per deck kind pair, game mode and second player bonus. */
  deckKinds: Record<string, number>
  gameModes: Record<string, number>
  bonuses: Record<string, number>
  /** Matches that did and did not also send illegal moves. */
  illegalMoves: Record<string, number>
  failedGames: number
  groups: Map<string, RuleGroup>
}

export const MAX_SEEDS_LISTED = 10

export function createFuzzSummary(): FuzzSummary {
  return { games: 0, pairings: {}, deckKinds: {}, gameModes: {}, bonuses: {}, illegalMoves: {}, failedGames: 0, groups: new Map() }
}

function bump(tally: Record<string, number>, key: string): void {
  tally[key] = (tally[key] ?? 0) + 1
}

function shortestOf(result: FuzzResult, shrunk: boolean): ShortestFailure {
  return {
    seed: result.seed,
    turn: result.failure?.turn ?? 0,
    steps: result.log.length,
    setup: result.setup,
    shrunk,
    example: result.failure?.problems[0] ?? 'No winner',
  }
}

function isShorter(a: ShortestFailure, b: ShortestFailure): boolean {
  if (a.turn !== b.turn) return a.turn < b.turn
  if (a.steps !== b.steps) return a.steps < b.steps
  return a.setup.deckSize < b.setup.deckSize
}

/** Add one match, and its shrunk replay if there is one, to the summary. */
export function addFuzzResult(summary: FuzzSummary, result: FuzzResult, shrunk: FuzzResult | null = null): void {
  const { setup } = result
  summary.games += 1
  bump(summary.pairings, `${setup.controllers[0]} vs ${setup.controllers[1]}`)
  bump(summary.deckKinds, `${setup.deckKinds[0]} + ${setup.deckKinds[1]}`)
  bump(summary.gameModes, setup.gameMode)
  bump(summary.bonuses, setup.secondPlayerBonus)
  bump(summary.illegalMoves, setup.illegalMoves ? 'sent' : 'not sent')
  if (!result.failure) return

  summary.failedGames += 1
  const rule = firstRule(result)
  const candidate = shrunk ? shortestOf(shrunk, true) : shortestOf(result, false)
  const group = summary.groups.get(rule)
  if (!group) {
    summary.groups.set(rule, { rule, count: 1, seeds: [result.seed], shortest: candidate })
    return
  }
  group.count += 1
  if (group.seeds.length < MAX_SEEDS_LISTED) group.seeds.push(result.seed)
  if (isShorter(candidate, group.shortest)) group.shortest = candidate
}

function tallyTable(title: string, tally: Record<string, number>): string[] {
  const rows = Object.entries(tally).sort((a, b) => b[1] - a[1])
  return [`### ${title}`, '', '| Option | Matches |', '| --- | ---: |', ...rows.map(([k, n]) => `| ${k} | ${n} |`), '']
}

function describeSetup(setup: FuzzSetup): string {
  return [
    `${setup.controllers[0]} vs ${setup.controllers[1]}`,
    `${setup.deckKinds[0]} + ${setup.deckKinds[1]} decks of ${setup.deckSize}`,
    setup.gameMode,
    `bonus ${setup.secondPlayerBonus}`,
    setup.illegalMoves ? 'with illegal moves' : 'no illegal moves',
  ].join(', ')
}

/** Write the whole summary as Markdown. */
export function renderFuzzReport(summary: FuzzSummary, { startSeed, date }: { startSeed: number; date: string }): string {
  const lines = [
    '# Fuzz report',
    '',
    `${summary.games} matches from seed ${startSeed} (to ${startSeed + summary.games - 1}), run ${date}.`,
    `Replay one with: \`npm run fuzz -- --games 1 --seed <seed>\`.`,
    '',
    `**${summary.failedGames} failed match(es) across ${summary.groups.size} rule(s).**`,
    '',
    '## Failures by rule',
    '',
  ]
  if (summary.groups.size === 0) lines.push('None.', '')
  const groups = [...summary.groups.values()].sort((a, b) => b.count - a.count)
  for (const group of groups) {
    const s = group.shortest
    lines.push(
      `### ${group.rule}`,
      '',
      `- Matches: ${group.count}`,
      `- Seeds: ${group.seeds.join(', ')}${group.count > group.seeds.length ? ', ...' : ''}`,
      `- Shortest: seed ${s.seed}, turn ${s.turn}, ${s.steps} action(s)${s.shrunk ? ' (shrunk)' : ''}: ${describeSetup(s.setup)}`,
      `- Example: ${s.example}`,
      '',
    )
  }
  lines.push(
    '## What was played',
    '',
    ...tallyTable('Players', summary.pairings),
    ...tallyTable('Decks', summary.deckKinds),
    ...tallyTable('Game mode', summary.gameModes),
    ...tallyTable('Second player bonus', summary.bonuses),
    ...tallyTable('Illegal moves', summary.illegalMoves),
  )
  return lines.join('\n')
}
