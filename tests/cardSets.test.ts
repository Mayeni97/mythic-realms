// The seed snapshot (tests/fixtures/seedSnapshot.json) records what each seed
// made before cards were split into sets: packs, decks and whole matches.
// It is EXPECTED to change whenever the card pool changes (a card added,
// removed, reordered or rebalanced, or a new set). A PR that changes the card
// pool must run npm run snapshot and commit the new file in that same PR.
// The snapshot rules live in src/sim/seedSnapshot.ts, shared with that script.

import { describe, expect, it } from 'vitest'
import { SET_FILES } from '../src/data/sets'
import {
  ALL_SETS,
  CORE_SET,
  STARTER_CARDS,
  cardsInSets,
  cpuChooseElements,
  cpuPackDeck,
  createPackSession,
  getCard,
  randomDeck,
  setOrder,
  validateSets,
} from '../src/engine'
import { SNAPSHOT_SEEDS, snapshotFor } from '../src/sim/seedSnapshot'
import snapshot from './fixtures/seedSnapshot.json'

/** A copy of a core card moved into another set under a new id. */
function cardInSet(set: string, id: string) {
  return { ...structuredClone(getCard('fire-ember-imp')), id, set }
}

describe('seed snapshot', () => {
  it('covers seeds 1 to 200', () => {
    expect(snapshot.map((entry) => entry.seed)).toEqual(Array.from({ length: SNAPSHOT_SEEDS }, (_, i) => i + 1))
  })

  it('gives the same packs, decks and matches for every seed as before card sets', async () => {
    for (const entry of snapshot) expect(await snapshotFor(entry.seed)).toEqual(entry)
  }, 60_000)
})

describe('set files', () => {
  it('lists every JSON file in src/data/sets/ in the index, by file name', () => {
    const files = Object.keys(import.meta.glob('../src/data/sets/*.json')).map((path) =>
      path.slice(path.lastIndexOf('/') + 1, -'.json'.length),
    )
    expect(Object.keys(SET_FILES).sort()).toEqual(files.sort())
  })

  it('has only the core set for now, and every card is in it', () => {
    expect(ALL_SETS).toEqual([CORE_SET])
    expect(STARTER_CARDS.every((card) => card.set === CORE_SET)).toBe(true)
  })
})

describe('setOrder', () => {
  it('puts core first, then the other sets alphabetically', () => {
    expect(setOrder(['zeta', 'core', 'alpha'])).toEqual(['core', 'alpha', 'zeta'])
    expect(setOrder(['beta', 'alpha'])).toEqual(['alpha', 'beta'])
  })
})

describe('validateSets', () => {
  const core = () => structuredClone(SET_FILES.core) as unknown[]

  it('loads the real sets', () => {
    expect(validateSets(SET_FILES)).toEqual(STARTER_CARDS)
  })

  it('combines sets in set order, core first', () => {
    const cards = validateSets({ extra: [cardInSet('extra', 'extra-imp')], core: core() })
    expect(cards.slice(0, STARTER_CARDS.length)).toEqual(STARTER_CARDS)
    expect(cards.at(-1)?.id).toBe('extra-imp')
  })

  it('rejects a card whose set field does not match its file', () => {
    expect(() => validateSets({ core: core(), extra: [cardInSet('other', 'extra-imp')] })).toThrow(
      /Card extra-imp in set extra: "set" is "other", must be "extra"/,
    )
  })

  it('rejects a card with no set field', () => {
    const [first, ...rest] = core() as Record<string, unknown>[]
    const { set: _set, ...noSet } = first
    expect(() => validateSets({ core: [noSet, ...rest] })).toThrow(/"set" is "undefined", must be "core"/)
  })

  it('rejects a card id that is in two sets', () => {
    expect(() => validateSets({ core: core(), extra: [cardInSet('extra', 'fire-ember-imp')] })).toThrow(
      /Card fire-ember-imp: is in both set core and set extra/,
    )
  })

  it('rejects a set file that is not a list', () => {
    expect(() => validateSets({ core: core(), extra: {} })).toThrow(/Set extra: must be a list of cards/)
  })

  it('still runs every card check on the combined list', () => {
    const broken = { ...cardInSet('extra', 'extra-imp'), cost: -1 }
    expect(() => validateSets({ core: core(), extra: [broken] })).toThrow(/Card extra-imp: "cost" must be a whole number/)
  })
})

describe('choosing sets', () => {
  it('uses every card when no sets are given', () => {
    expect(cardsInSets()).toBe(STARTER_CARDS)
    expect(cardsInSets([CORE_SET])).toEqual(STARTER_CARDS)
  })

  it('rejects an unknown set or an empty list', () => {
    expect(() => cardsInSets(['nope'])).toThrow(/Unknown card set "nope"/)
    expect(() => cardsInSets([])).toThrow(/at least one card set/)
  })

  it('gives the same packs and decks for core as for every set', () => {
    for (const seed of [1, 2, 3]) {
      const choice = cpuChooseElements(seed).choice
      expect(createPackSession(seed, choice, [CORE_SET])).toEqual(createPackSession(seed, choice))
      expect(randomDeck(seed, undefined, undefined, [CORE_SET])).toEqual(randomDeck(seed))
      expect(cpuPackDeck(seed, [CORE_SET])).toEqual(cpuPackDeck(seed))
    }
  })

  it('passes the set choice through to packs and decks', () => {
    expect(() => createPackSession(1, 'mixed', ['nope'])).toThrow(/Unknown card set/)
    expect(() => randomDeck(1, undefined, undefined, ['nope'])).toThrow(/Unknown card set/)
    expect(() => cpuPackDeck(1, ['nope'])).toThrow(/Unknown card set/)
  })

  it('does not let randomDeck take a pool and sets together', () => {
    expect(() => randomDeck(1, STARTER_CARDS, undefined, [CORE_SET])).toThrow(/a pool or a list of sets, not both/)
  })
})
