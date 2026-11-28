// Props that make a non-button element act like a button: it can be reached
// with Tab and pressed with Enter or Space, as well as clicked.

import type { KeyboardEvent } from 'react'

export interface ClickableProps {
  role?: 'button'
  tabIndex?: number
  onClick?: () => void
  onKeyDown?: (event: KeyboardEvent) => void
}

/** Returns button-like props, or none at all when there is no handler. */
export function clickableProps(onClick: (() => void) | undefined): ClickableProps {
  if (!onClick) return {}
  return {
    role: 'button',
    tabIndex: 0,
    onClick,
    onKeyDown: (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault() // stop Space from scrolling the page
        onClick()
      }
    },
  }
}
