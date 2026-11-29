import { isDamageModeSupported } from './damage'
import { shuffle } from './random'
import { resolveSettings } from './settings'
import { startTurn } from './turn'
import type { Card, CardInstance, MatchState, PlayerState, Settings } from './types'

/** Give each card copy a unique uid, starting at firstUid. */
function toInstances(deck: readonly Card[], firstUid: number): CardInstance[] {
  return deck.map((card, i) => ({ uid: firstUid + i, card }))
}

function assertDeckSize(deck: readonly Card[], settings: Settings, label: string): void {
  if (deck.length !== settings.deckSize) {
    throw new Error(`${label} must have ${settings.deckSize} cards, got ${deck.length}`)
  }
}

function assertDamageModeSupported(settings: Settings): void {
  if (!isDamageModeSupported(settings.damageMode)) {
    throw new Error(`damageMode '${settings.damageMode}' is not implemented yet`)
  }
}

function createPlayer(deck: CardInstance[], settings: Settings): PlayerState {
  return {
    hp: settings.startingHp,
    mana: 0,
    manaReserve: 0,
    turnsTaken: 0,
    deck: deck.slice(settings.openingHandSize),
    hand: deck.slice(0, settings.openingHandSize),
    creatures: [],
    traps: [],
    environment: null,
    graveyard: [],
  }
}

/**
 * Create a new match: shuffle both decks with the seed, deal opening hands,
 * and start turn 1 for player 0. The same inputs always give the same match.
 */
export function createMatch(
  deckA: readonly Card[],
  deckB: readonly Card[],
  seed: number,
  settingsOverrides: Partial<Settings> = {},
): MatchState {
  const settings = resolveSettings(settingsOverrides)
  assertDamageModeSupported(settings)
  assertDeckSize(deckA, settings, 'Deck A')
  assertDeckSize(deckB, settings, 'Deck B')

  const shuffledA = shuffle(toInstances(deckA, 1), seed >>> 0)
  const shuffledB = shuffle(toInstances(deckB, deckA.length + 1), shuffledA.state)

  const state: MatchState = {
    turn: 1,
    activePlayer: 0,
    firstPlayer: 0,
    phase: 'main',
    players: [createPlayer(shuffledA.result, settings), createPlayer(shuffledB.result, settings)],
    seed: seed >>> 0,
    rngState: shuffledB.state,
    winner: null,
    settings,
    effectLog: [],
    pendingTrap: null,
    pendingRevive: null,
  }
  startTurn(state)
  return state
}
