// Remembers in browser storage whether the How to Play guide was already shown,
// so it only opens by itself on the first visit. If storage is blocked (for
// example in some private windows), the game still works: the guide just
// counts as not seen yet.

const GUIDE_SEEN_KEY = 'mythic-realms:how-to-play-seen'

export function hasSeenGuide(): boolean {
  try {
    return window.localStorage.getItem(GUIDE_SEEN_KEY) === 'yes'
  } catch {
    return false
  }
}

export function markGuideSeen(): void {
  try {
    window.localStorage.setItem(GUIDE_SEEN_KEY, 'yes')
  } catch {
    // Storage is blocked: nothing to remember it in.
  }
}

/** Forget that the guide was seen. Used by tests to act like a first visit. */
export function clearGuideSeen(): void {
  try {
    window.localStorage.removeItem(GUIDE_SEEN_KEY)
  } catch {
    // Storage is blocked: nothing to forget.
  }
}
