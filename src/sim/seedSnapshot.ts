// The seed snapshot: what each seed makes (packs, decks and a whole match),
// stored in tests/fixtures/seedSnapshot.json. tests/cardSets.test.ts checks the
// game still makes exactly this, and scripts/snapshot.ts (npm run snapshot)
// rewrites the file. Both use this file, so they always follow the same rules.

import { cpuChooseElements, cpuPackDeck, createPackSession, randomDeck } from '../engine'
import { runMatch } from './runMatch'

/** The snapshot covers seeds 1 to this. */
export const SNAPSHOT_SEEDS = 200

/** Seeds whose card ids are stored plainly, so a failure is easy to read. Later seeds store only hashes. */
export const PLAIN_SEEDS = 5

export interface SeedSnapshot {
  seed: number
  packsHash: string
  randomDeckHash: string
  cpuDeckHash: string
  winner: number | null
  turns: number
  logHash: string
  /** Seeds 1 to PLAIN_SEEDS only. */
  packs?: string[][]
  randomDeck?: string[]
  cpuDeck?: string[]
}

const ids = (cards: readonly { id: string }[]) => cards.map((card) => card.id)

/** A short SHA-256 hash of a value. The set field is left out, since cards had none before sets. */
export async function snapshotHash(value: unknown): Promise<string> {
  const json = JSON.stringify(value, (key, v: unknown) => (key === 'set' ? undefined : v))
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(json))
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('').slice(0, 16)
}

/** Everything one seed makes. */
export async function snapshotFor(seed: number): Promise<SeedSnapshot> {
  const packs = createPackSession(seed, cpuChooseElements(seed).choice).packs.map(ids)
  const random = ids(randomDeck(seed).deck)
  const cpu = ids(cpuPackDeck(seed).deck)
  const match = runMatch(seed)
  return {
    seed,
    packsHash: await snapshotHash(packs),
    randomDeckHash: await snapshotHash(random),
    cpuDeckHash: await snapshotHash(cpu),
    winner: match.winner,
    turns: match.turns,
    logHash: await snapshotHash(match.log),
    ...(seed <= PLAIN_SEEDS ? { packs, randomDeck: random, cpuDeck: cpu } : {}),
  }
}

/** The whole snapshot, seeds 1 to SNAPSHOT_SEEDS. */
export async function makeSnapshot(): Promise<SeedSnapshot[]> {
  const entries: SeedSnapshot[] = []
  for (let seed = 1; seed <= SNAPSHOT_SEEDS; seed++) entries.push(await snapshotFor(seed))
  return entries
}

/** The snapshot as file text: one seed per line, so a diff shows which seeds changed. */
export function formatSnapshot(entries: readonly SeedSnapshot[]): string {
  return '[\n' + entries.map((entry) => '  ' + JSON.stringify(entry)).join(',\n') + '\n]\n'
}
