// @vitest-environment jsdom
// Component tests for the battle screen: End turn and engine error messages.

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { STARTER_CARDS } from '../../src/engine'
import { Battle } from '../../src/ui/Battle'
import { newBattle } from '../../src/ui/matchSetup'

afterEach(cleanup)

describe('Battle', () => {
  it('switches the active player when End turn is clicked', () => {
    render(<Battle />)
    expect(screen.getByLabelText('Active player').textContent).toBe("Player 1's turn")

    fireEvent.click(screen.getByRole('button', { name: 'End turn' }))

    expect(screen.getByLabelText('Active player').textContent).toBe("Player 2's turn")
    expect(screen.getByText('Turn 2')).toBeTruthy()
  })

  it('shows the engine error instead of crashing when a card is too expensive', () => {
    // Turn 1 gives 1 mana, so the most expensive starter card can't be afforded.
    const state = newBattle()
    const expensive = STARTER_CARDS.reduce((a, b) => (b.cost > a.cost ? b : a))
    state.players[0].hand.push({ uid: 9999, card: expensive })
    render(<Battle initialState={state} />)

    const copies = within(screen.getByLabelText('Hand')).getAllByLabelText(expensive.name)
    const card = copies[copies.length - 1]
    expect(card.className).toContain('dimmed')

    fireEvent.click(card)

    expect(screen.getByRole('status').textContent).toMatch(/costs \d+ mana/)
  })
})
