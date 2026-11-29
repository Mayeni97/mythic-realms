// Match setup for the battle screen: two starter decks and the match seed.
// This only picks which cards go in each deck and which seed to use; every
// rule lives in the engine.

import { DEFAULT_SETTINGS, STARTER_CARDS, createMatch, type Card, type MatchState } from '../engine'

/** Fixed seed used when none is given, so tests always get the same match. */
export const MATCH_SEED = 2026

/** Largest seed: the random generator works with 32-bit whole numbers. */
export const MAX_SEED = 0xffffffff

/** Pick a new random seed for a match, using the browser's random generator. */
export function randomSeed(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0]
}

/**
 * Read a seed from the query part of a page address, for example "?seed=12345".
 * Returns null when there is no seed, or when it isn't a whole number from 0 to MAX_SEED.
 */
export function seedFromAddress(search: string): number | null {
  const text = new URLSearchParams(search).get('seed')?.trim()
  if (!text || !/^\d+$/.test(text)) return null
  const seed = Number(text)
  return seed <= MAX_SEED ? seed : null
}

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
