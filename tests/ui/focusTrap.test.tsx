// @vitest-environment jsdom
// Every popup keeps keyboard focus inside it: Tab on the last button wraps to
// the first, and Shift+Tab on the first wraps to the last.

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { getCard } from '../../src/engine'
import { HowToPlay } from '../../src/ui/HowToPlay'
import { TrapChoice } from '../../src/ui/TrapChoice'
import { VictoryScreen } from '../../src/ui/VictoryScreen'

afterEach(cleanup)

const tab = (shiftKey = false) => fireEvent.keyDown(document.activeElement!, { key: 'Tab', shiftKey })

describe('focus stays inside popups', () => {
  it('wraps Tab and Shift+Tab around the trap choice buttons', () => {
    const traps = [
      { uid: 1, card: getCard('wind-gale-snare') },
      { uid: 2, card: getCard('light-mirror-ward') },
    ]
    render(<TrapChoice prompt="CPU's Cinder Wolf attacks you." traps={traps} onChoose={() => {}} />)
    const first = screen.getByRole('button', { name: 'Use Gale Snare' })
    const middle = screen.getByRole('button', { name: 'Use Mirror Ward' })
    const last = screen.getByRole('button', { name: "Don't use a trap" })
    expect(document.activeElement).toBe(first)

    // Shift+Tab on the first wraps to the last, and Tab on the last wraps to the first.
    tab(true)
    expect(document.activeElement).toBe(last)
    tab()
    expect(document.activeElement).toBe(first)

    // In the middle, Tab is left to the browser as usual (the event is not cancelled).
    middle.focus()
    expect(fireEvent.keyDown(middle, { key: 'Tab' })).toBe(true)
  })

  it('keeps Tab on the only button of the How to Play guide', () => {
    render(<HowToPlay onClose={() => {}} />)
    const close = screen.getByRole('button', { name: 'Close' })
    expect(document.activeElement).toBe(close)

    // Both directions are cancelled, so focus can't leave the popup.
    expect(tab()).toBe(false)
    expect(tab(true)).toBe(false)
    expect(document.activeElement).toBe(close)
  })

  it('keeps Tab on the only button of the victory screen', () => {
    render(<VictoryScreen winnerLabel="Player" onPlayAgain={() => {}} />)
    const playAgain = screen.getByRole('button', { name: 'Play again' })
    expect(document.activeElement).toBe(playAgain)

    expect(tab()).toBe(false) // cancelled: focus does not leave the popup
    expect(document.activeElement).toBe(playAgain)
  })

  it('declines the trap choice with the Escape key', () => {
    const onChoose = vi.fn()
    render(<TrapChoice prompt="CPU's Cinder Wolf attacks you." traps={[{ uid: 1, card: getCard('wind-gale-snare') }]} onChoose={onChoose} />)

    fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
    expect(onChoose).toHaveBeenCalledWith(null)
  })
})
