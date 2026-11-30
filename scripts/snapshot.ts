// npm run snapshot
//
// Rewrites tests/fixtures/seedSnapshot.json: what seeds 1 to 200 make (packs,
// decks and whole matches), which tests/cardSets.test.ts checks against.
// Run it when the card pool changes (a card added, removed, reordered or
// rebalanced, or a new set), and commit the new file in the same PR.
// The rules live in src/sim/seedSnapshot.ts, shared with the test.

import { writeFileSync } from 'node:fs'
import { formatSnapshot, makeSnapshot } from '../src/sim/seedSnapshot'

const FILE = 'tests/fixtures/seedSnapshot.json'

const entries = await makeSnapshot()
writeFileSync(FILE, formatSnapshot(entries))
console.log(`Wrote ${FILE}: ${entries.length} seeds.`)
