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

/** Cards dealt to a player's opening hand. With extraCard or both, the second player gets one more. */
function openingHandSizeFor(isSecondPlayer: boolean, settings: Settings): number {
  const bonus = settings.secondPlayerBonus
  const extra = isSecondPlayer && (bonus === 'extraCard' || bonus === 'both') ? 1 : 0
  return settings.openingHandSize + extra
}

function createPlayer(deck: CardInstance[], settings: Settings, isSecondPlayer: boolean): PlayerState {
  const handSize = openingHandSizeFor(isSecondPlayer, settings)
  return {
    hp: settings.startingHp,
    mana: 0,
    manaReserve: 0,
    turnsTaken: 0,
    deck: deck.slice(handSize),
    hand: deck.slice(0, handSize),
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

  // Player 0 always goes first, so player 1 is the second player.
  const state: MatchState = {
    turn: 1,
    activePlayer: 0,
    firstPlayer: 0,
    phase: 'main',
    players: [createPlayer(shuffledA.result, settings, false), createPlayer(shuffledB.result, settings, true)],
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
