// Remembers the player's pack opening and deck in browser storage, so a
// refresh doesn't lose them (or open new packs). Only card ids are stored, with
// the game version that saved them. Saved packs holding a card id this version
// doesn't know (one from a newer or older version) are left untouched and
// reported, so the start screen can say why it can't be loaded. Anything else
// that doesn't load as a valid session is ignored. If storage is blocked (for
// example in some private windows), the game still works: the packs and deck
// just aren't remembered.

import { STARTER_CARDS, getCard, keptPool, sessionFromIds, type Card, type PackSession } from '../engine'
import { VERSION, VERSION_LABEL } from './release'

const SAVE_KEY = 'mythic-realms:packs'

export interface SavedPacks {
  session: PackSession
  /** The deck being built from the kept packs. Empty until the player adds cards. */
  deck: Card[]
}

/** What loading found: nothing usable, the saved packs and deck, or a save with cards this version doesn't know. */
export type LoadResult =
  | { status: 'none' }
  | { status: 'loaded'; saved: SavedPacks }
  /** The save is kept as it is. savedVersion is null for saves made before versions were stored. */
  | { status: 'unknownCards'; savedVersion: string | null }

export function saveSavedPacks({ session, deck }: SavedPacks): void {
  const data = {
    version: VERSION,
    choice: session.choice,
    packs: session.packs.map((pack) => pack.map((card) => card.id)),
    decisions: session.decisions,
    deck: deck.map((card) => card.id),
  }
  try {
    window.localStorage.setItem(SAVE_KEY, JSON.stringify(data))
  } catch {
    // Storage is blocked: nothing to save in.
  }
}

/**
 * Load the saved packs and deck. Nothing is ever deleted here:
 *   - packs with a card id this version doesn't know give 'unknownCards',
 *   - any other save that isn't a valid session gives 'none',
 *   - otherwise 'loaded'. A saved deck with a card that isn't in the kept packs
 *     (an unknown card, or more copies than were kept) is thrown away, keeping the packs.
 */
export function loadSavedPacks(): LoadResult {
  let data: unknown
  try {
    const text = window.localStorage.getItem(SAVE_KEY)
    if (text === null) return { status: 'none' }
    data = JSON.parse(text)
  } catch {
    return { status: 'none' }
  }
  if (typeof data !== 'object' || data === null) return { status: 'none' }
  const raw = data as Record<string, unknown>
  if (hasUnknownCard(raw)) {
    return { status: 'unknownCards', savedVersion: typeof raw.version === 'string' ? raw.version : null }
  }
  const session = sessionFromIds(raw.choice, raw.packs, raw.decisions)
  if (!session) return { status: 'none' }
  return { status: 'loaded', saved: { session, deck: deckFromIds(raw.deck, keptPool(session)) } }
}

/** What the start screen says when the saved packs hold cards this version doesn't know. */
export function unknownCardsMessage(savedVersion: string | null): string {
  const madeWith = savedVersion === null ? 'an older version' : `version v${savedVersion}`
  return (
    `Your saved packs were made with ${madeWith} and can't be loaded in ${VERSION_LABEL}. ` +
    "They're kept in case you switch back. Opening new packs will replace them."
  )
}

const KNOWN_IDS = new Set(STARTER_CARDS.map((card) => card.id))

/**
 * True if any card id string in the saved packs isn't a card in this version.
 * Only the packs are checked: a deck card that isn't in the kept packs (unknown
 * or not) just leaves the deck empty, keeping the packs (see deckFromIds).
 */
function hasUnknownCard(raw: Record<string, unknown>): boolean {
  const packs = Array.isArray(raw.packs) ? raw.packs.filter(Array.isArray).flat() : []
  return packs.some((id) => typeof id === 'string' && !KNOWN_IDS.has(id))
}

/** Rebuild a saved deck, or an empty one if any entry isn't a card id string, or isn't in the pool. */
function deckFromIds(ids: unknown, pool: readonly Card[]): Card[] {
  if (!Array.isArray(ids)) return []
  const left = new Map<string, number>()
  for (const card of pool) left.set(card.id, (left.get(card.id) ?? 0) + 1)
  const deck: Card[] = []
  for (const id of ids) {
    // Anything that isn't a card id string (an object, say) means the save is broken.
    if (typeof id !== 'string') return []
    const count = left.get(id) ?? 0
    if (count === 0) return []
    left.set(id, count - 1)
    deck.push(getCard(id))
  }
  return deck
}

/** Forget the saved packs and deck, for example before opening new packs. */
export function clearSavedPacks(): void {
  try {
    window.localStorage.removeItem(SAVE_KEY)
  } catch {
    // Storage is blocked: nothing to forget.
  }
}
