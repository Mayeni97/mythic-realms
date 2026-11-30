// Remembers the player's pack opening and deck in browser storage, so a
// refresh doesn't lose them (or open new packs). Only card ids are stored, and
// anything that doesn't load as a valid session is ignored. If storage is
// blocked (for example in some private windows), the game still works: the
// packs and deck just aren't remembered.

import { getCard, keptPool, sessionFromIds, type Card, type PackSession } from '../engine'

const SAVE_KEY = 'mythic-realms:packs'

export interface SavedPacks {
  session: PackSession
  /** The deck being built from the kept packs. Empty until the player adds cards. */
  deck: Card[]
}

export function saveSavedPacks({ session, deck }: SavedPacks): void {
  const data = {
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
 * The saved packs and deck, or null if nothing valid is saved. A saved deck
 * with a card that isn't in the kept packs (more copies than were kept, say)
 * is thrown away, keeping the packs.
 */
export function loadSavedPacks(): SavedPacks | null {
  let data: unknown
  try {
    const text = window.localStorage.getItem(SAVE_KEY)
    if (text === null) return null
    data = JSON.parse(text)
  } catch {
    return null
  }
  if (typeof data !== 'object' || data === null) return null
  const raw = data as Record<string, unknown>
  const session = sessionFromIds(raw.choice, raw.packs, raw.decisions)
  if (!session) return null
  return { session, deck: deckFromIds(raw.deck, keptPool(session)) }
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
