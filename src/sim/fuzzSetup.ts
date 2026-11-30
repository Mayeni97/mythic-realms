// Turn one fuzz seed into everything a match needs: who plays each side, how
// each deck is built, which settings are used, and whether illegal moves are
// sent. It only picks between options the game already has; it never changes
// a rule. Pure logic, no files.

import {
  DEFAULT_SETTINGS,
  buildCpuDeck,
  cpuChooseElements,
  nextRandom,
  openPacks,
  randomDeck,
  type Card,
  type GameMode,
  type SecondPlayerBonus,
} from '../engine'

/** Who chooses a side's moves: the CPU's strategy, or the random player. */
export type Controller = 'cpu' | 'random'

/** How a deck is built: picked at random from every card, or by opening packs like a player. */
export type DeckKind = 'random' | 'packs'

export const GAME_MODES: readonly GameMode[] = ['standard', 'quick']
export const SECOND_PLAYER_BONUSES: readonly SecondPlayerBonus[] = ['none', 'extraCard', 'bonusMana', 'both', 'bonusManaTwoTurns']
const CONTROLLER_PAIRS: readonly [Controller, Controller][] = [
  ['random', 'random'],
  ['random', 'cpu'],
  ['cpu', 'random'],
  ['cpu', 'cpu'],
]
const DECK_KINDS: readonly DeckKind[] = ['random', 'packs']

/** Everything that was chosen for one fuzz match. Saved in failure reports, so it must stay plain JSON. */
export interface FuzzSetup {
  seed: number
  controllers: [Controller, Controller]
  deckKinds: [DeckKind, DeckKind]
  gameMode: GameMode
  secondPlayerBonus: SecondPlayerBonus
  /** Cards in each deck. 40 normally; the shrinker tries smaller decks. */
  deckSize: number
  /** True if this match also sends actions getLegalActions does not list, to check the engine refuses them cleanly. */
  illegalMoves: boolean
}

/** Pick one item at random. Returns it and the next random state. */
function pick<T>(items: readonly T[], rngState: number): { value: T; rngState: number } {
  const r = nextRandom(rngState)
  return { value: items[Math.floor(r.value * items.length)], rngState: r.state }
}

/** Choose every option for a match from its seed. The same seed always gives the same setup. */
export function setupFromSeed(seed: number): FuzzSetup {
  const controllers = pick(CONTROLLER_PAIRS, seed >>> 0)
  const deckA = pick(DECK_KINDS, controllers.rngState)
  const deckB = pick(DECK_KINDS, deckA.rngState)
  const mode = pick(GAME_MODES, deckB.rngState)
  const bonus = pick(SECOND_PLAYER_BONUSES, mode.rngState)
  // Picked last, so adding it did not change any earlier choice for a seed.
  const illegal = pick([true, false], bonus.rngState)
  return {
    seed,
    controllers: [...controllers.value],
    deckKinds: [deckA.value, deckB.value],
    gameMode: mode.value,
    secondPlayerBonus: bonus.value,
    deckSize: DEFAULT_SETTINGS.deckSize,
    illegalMoves: illegal.value,
  }
}

/** Build one deck of the given kind and size. Returns it and the next random state. */
function buildDeck(kind: DeckKind, size: number, rngState: number): { deck: Card[]; rngState: number } {
  if (kind === 'random') return randomDeck(rngState, undefined, size)
  // The CPU's pack step: choose elements, open the packs, keep them all, build the deck.
  const chosen = cpuChooseElements(rngState)
  const opened = openPacks(chosen.rngState, chosen.choice)
  return { deck: buildCpuDeck(opened.packs.flat(), size), rngState: opened.rngState }
}

/** Build both decks for a setup. Decks use their own random numbers, started from the seed. */
export function buildDecks(setup: FuzzSetup): [Card[], Card[]] {
  // Mix the seed so deck building does not reuse the numbers that chose the setup.
  const start = (setup.seed ^ 0x9e3779b9) >>> 0
  const a = buildDeck(setup.deckKinds[0], setup.deckSize, start)
  const b = buildDeck(setup.deckKinds[1], setup.deckSize, a.rngState)
  return [a.deck, b.deck]
}
