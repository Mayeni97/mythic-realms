// @vitest-environment jsdom
// The How to Play guide: the button opens and closes it, Escape closes it,
// it opens by itself on the first visit only, and keyboard focus moves into it.

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { applyAction } from '../../src/engine'
import { Battle } from '../../src/ui/Battle'
import { clearGuideSeen, hasSeenGuide, markGuideSeen } from '../../src/ui/guideStorage'
import { newBattle } from '../../src/ui/matchSetup'
import { expectOk } from '../helpers'

afterEach(cleanup)
beforeEach(clearGuideSeen) // every test starts as a first visit

const guide = () => screen.queryByRole('dialog', { name: 'How to play' })

describe('How to Play guide', () => {
  it('opens by itself on the first visit and remembers that', () => {
    expect(hasSeenGuide()).toBe(false)
    render(<Battle />)

    expect(guide()).not.toBeNull()
    expect(hasSeenGuide()).toBe(true)
  })

  it('does not open by itself on a later visit', () => {
    markGuideSeen()
    render(<Battle />)

    expect(guide()).toBeNull()
  })

  it('opens with the button and closes with the Close button', () => {
    markGuideSeen()
    render(<Battle />)

    fireEvent.click(screen.getByRole('button', { name: 'How to play' }))
    expect(guide()).not.toBeNull()
    expect(guide()!.textContent).toContain('You must attack Guard creatures first.')

    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(guide()).toBeNull()
  })

  it('closes with the Escape key', () => {
    render(<Battle />)
    expect(guide()).not.toBeNull()

    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' })
    expect(guide()).toBeNull()
  })

  it('moves focus into the popup and makes the board behind it inert', () => {
    const { container } = render(<Battle />)

    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Close' }))
    expect(guide()!.contains(document.activeElement)).toBe(true)
    for (const part of container.querySelectorAll('.board')) {
      expect(part.hasAttribute('inert')).toBe(true)
    }

    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    for (const part of container.querySelectorAll('.board')) {
      expect(part.hasAttribute('inert')).toBe(false)
    }
  })

  it("puts focus back on the How to play button when closed during the CPU's turn", () => {
    markGuideSeen()
    const cpuTurn = expectOk(applyAction(newBattle(), { type: 'endTurn' }))
    render(<Battle initialState={cpuTurn} cpuDelayMs={60_000} />) // the CPU waits, so the board stays locked
    const guideButton = screen.getByRole('button', { name: 'How to play' })

    fireEvent.click(guideButton)
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' })

    expect(guide()).toBeNull()
    expect(document.activeElement).toBe(guideButton)
  })

  it('puts focus on End turn when closed on your own turn', () => {
    render(<Battle />)
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))

    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'End turn' }))
  })
})
