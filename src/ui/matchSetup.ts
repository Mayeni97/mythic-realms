// Match setup for the battle screen: two starter decks and a fixed seed.
// This only picks which cards go in each deck; every rule lives in the engine.

import { DEFAULT_SETTINGS, STARTER_CARDS, createMatch, type Card, type MatchState } from '../engine'

/** Fixed seed so every page load deals the same match. */
export const MATCH_SEED = 2026

/**
 * Build a deck by walking through the starter cards in order, wrapping around
 * when the list runs out. `offset` picks the card to start from, so two decks
 * built with different offsets open with different cards.
 */
export function buildStarterDeck(offset: number, size = DEFAULT_SETTINGS.deckSize): Card[] {
  return Array.from({ length: size }, (_, i) => STARTER_CARDS[(offset + i) % STARTER_CARDS.length])
}

/** Start a new match between two starter decks. */
export function newBattle(seed = MATCH_SEED): MatchState {
  const half = Math.floor(STARTER_CARDS.length / 2)
  return createMatch(buildStarterDeck(0), buildStarterDeck(half), seed)
}
