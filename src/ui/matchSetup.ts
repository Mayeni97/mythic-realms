// Match setup for the battle screen: two starter decks and the match seed.
// This only picks which cards go in each deck and which seed to use; every
// rule lives in the engine.

import { createMatch, randomDeck, type MatchState } from '../engine'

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
 * Start a new match. Both decks are random legal decks built from the seed,
 * the same way the simulator builds them: the player's deck first, then the
 * CPU's deck from where the random generator left off. So every card type can
 * reach either player, and the same seed always gives the same two decks.
 */
export function newBattle(seed = MATCH_SEED): MatchState {
  const player = randomDeck(seed >>> 0)
  const cpu = randomDeck(player.rngState)
  return createMatch(player.deck, cpu.deck, seed)
}
