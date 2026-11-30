// Add up many match results and turn them into reports/balance.md.
// Results are added one at a time, so a long run never keeps every match log in memory.

import { getCard, type PlayerIndex } from '../engine'
import type { MatchCounts, MatchResult, Tally } from './runMatch'

export interface Summary {
  games: number
  failures: { seed: number; problems: string[] }[]
  /** Wins for the player who went first and the player who went second. */
  firstWins: number
  secondWins: number
  totalTurns: number
  longest: { turns: number; seed: number } | null
  /** Per card id: matches it was in a deck, and how many of those its player won. */
  cards: Record<string, { games: number; wins: number }>
  counts: MatchCounts
}

export function createSummary(): Summary {
  return {
    games: 0,
    failures: [],
    firstWins: 0,
    secondWins: 0,
    totalTurns: 0,
    longest: null,
    cards: {},
    counts: { effects: {}, traps: {}, evolutions: {}, revives: {}, environments: {} },
  }
}

function addTally(into: Tally, from: Tally): void {
  for (const [key, n] of Object.entries(from)) into[key] = (into[key] ?? 0) + n
}

/** Add one match to the summary. Failed matches count as failures only, not in win rates or lengths. */
export function addResult(summary: Summary, result: MatchResult): void {
  summary.games += 1
  if (result.failure || result.winner === null) {
    summary.failures.push({ seed: result.seed, problems: result.failure?.problems ?? ['No winner'] })
    return
  }

  if (result.winner === result.firstPlayer) summary.firstWins += 1
  else summary.secondWins += 1

  summary.totalTurns += result.turns
  if (!summary.longest || result.turns > summary.longest.turns) {
    summary.longest = { turns: result.turns, seed: result.seed }
  }

  result.decks.forEach((deck, player) => {
    const won = result.winner === (player as PlayerIndex)
    for (const id of new Set(deck)) {
      const card = (summary.cards[id] ??= { games: 0, wins: 0 })
      card.games += 1
      if (won) card.wins += 1
    }
  })

  for (const key of Object.keys(summary.counts) as (keyof MatchCounts)[]) {
    addTally(summary.counts[key], result.counts[key])
  }
}

function percent(part: number, whole: number): string {
  return whole === 0 ? '-' : `${((part / whole) * 100).toFixed(1)}%`
}

/** A two column table of a tally, most frequent first. */
function tallyTable(title: string, label: string, tally: Tally): string[] {
  const rows = Object.entries(tally).sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0]))
  const lines = [`## ${title}`, '']
  if (rows.length === 0) return [...lines, 'Never fired.', '']
  return [...lines, `| ${label} | Times |`, '| --- | ---: |', ...rows.map(([key, n]) => `| ${key} | ${n} |`), '']
}

export interface ReportInfo {
  /** The seed of the first match. Match i uses startSeed + i. */
  startSeed: number
  /** When the report was made, as an ISO date and time. */
  date: string
}

/** The whole balance report as markdown. */
export function renderReport(summary: Summary, info: ReportInfo): string {
  const finished = summary.games - summary.failures.length
  const lastSeed = info.startSeed + summary.games - 1

  const cardRows = Object.entries(summary.cards)
    .map(([id, c]) => ({ name: getCard(id).name, ...c }))
    .sort((x, y) => y.wins / y.games - x.wins / x.games || x.name.localeCompare(y.name))
    .map((c) => `| ${c.name} | ${c.games} | ${c.wins} | ${percent(c.wins, c.games)} |`)

  const failureLines =
    summary.failures.length === 0
      ? ['None.']
      : summary.failures.map((f) => `- Seed ${f.seed}: ${f.problems.join('; ')} (log in reports/failures/seed-${f.seed}.json)`)

  return [
    '# Balance report',
    '',
    `Made ${info.date}. ${summary.games} CPU vs CPU matches, seeds ${info.startSeed} to ${lastSeed}.`,
    `Replay one with \`npm run simulate -- --games 1 --seed <seed>\`.`,
    '',
    '## Summary',
    '',
    '| | |',
    '| --- | ---: |',
    `| Starting seed | ${info.startSeed} |`,
    `| Matches | ${summary.games} |`,
    `| Invariant failures | ${summary.failures.length} |`,
    `| First player win rate | ${percent(summary.firstWins, finished)} (${summary.firstWins}) |`,
    `| Second player win rate | ${percent(summary.secondWins, finished)} (${summary.secondWins}) |`,
    `| Average game length | ${finished === 0 ? '-' : (summary.totalTurns / finished).toFixed(1)} turns |`,
    `| Longest game | ${summary.longest ? `${summary.longest.turns} turns (seed ${summary.longest.seed})` : '-'} |`,
    '',
    '## Invariant failures',
    '',
    ...failureLines,
    '',
    '## Win rate per card',
    '',
    'How often a deck holding at least one copy of the card won.',
    '',
    '| Card | Matches in a deck | Wins | Win rate |',
    '| --- | ---: | ---: | ---: |',
    ...cardRows,
    '',
    ...tallyTable('Effects fired', 'Card: effect', summary.counts.effects),
    ...tallyTable('Traps fired', 'Trap', summary.counts.traps),
    ...tallyTable('Evolutions', 'Evolved into', summary.counts.evolutions),
    ...tallyTable('Revives', 'Revived by', summary.counts.revives),
    ...tallyTable('Environments played', 'Environment', summary.counts.environments),
  ].join('\n')
}
