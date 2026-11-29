// Keeps keyboard focus inside a popup (the modal dialog pattern): Tab on the
// last focusable element wraps to the first, and Shift+Tab on the first wraps
// to the last. Used by every popup: TrapChoice, HowToPlay and VictoryScreen.
// Attach it as the popup's onKeyDown handler.

import type { KeyboardEvent } from 'react'

const FOCUSABLE = 'button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'

export function keepFocusInside(event: KeyboardEvent<HTMLElement>): void {
  if (event.key !== 'Tab') return
  const focusable = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(FOCUSABLE))
  if (focusable.length === 0) return
  const first = focusable[0]
  const last = focusable[focusable.length - 1]
  const active = document.activeElement

  if (event.shiftKey && active === first) {
    event.preventDefault()
    last.focus()
  } else if (!event.shiftKey && active === last) {
    event.preventDefault()
    first.focus()
  }
}
