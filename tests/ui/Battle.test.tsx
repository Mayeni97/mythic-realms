// @vitest-environment jsdom
// Component tests for the battle screen: End turn and engine error messages.

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { STARTER_CARDS, getCard } from '../../src/engine'
import { Battle } from '../../src/ui/Battle'
import { newBattle } from '../../src/ui/matchSetup'
import { placeCreature } from '../helpers'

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

  it('summons a card from the hand with the Enter key', () => {
    const state = newBattle()
    const imp = getCard('fire-ember-imp') // costs 1, affordable on turn 1
    state.players[0].hand.push({ uid: 9999, card: imp })
    render(<Battle initialState={state} />)
    const playerOneSide = screen.getByRole('region', { name: 'Player 1' })
    const before = within(playerOneSide).queryAllByLabelText(imp.name).length

    const handCopies = within(screen.getByLabelText('Hand')).getAllByLabelText(imp.name)
    fireEvent.keyDown(handCopies[handCopies.length - 1], { key: 'Enter' })

    expect(within(playerOneSide).queryAllByLabelText(imp.name).length).toBe(before + 1)
  })

  it('attacks the enemy player with the keyboard once an attacker is selected', () => {
    const state = newBattle()
    const drake = getCard('fire-young-fire-drake')
    placeCreature(state, 0, drake)
    render(<Battle initialState={state} />)

    const enemyPanel = screen.getByLabelText('Player 2 stats')
    expect(enemyPanel.hasAttribute('tabindex')).toBe(false) // not a target yet

    const attacker = within(screen.getByRole('region', { name: 'Player 1' }))
      .getAllByRole('button', { name: drake.name })
      .find((el) => el.closest('.creature-slot'))!
    fireEvent.keyDown(attacker, { key: 'Enter' })
    expect(enemyPanel.tabIndex).toBe(0)
    fireEvent.keyDown(enemyPanel, { key: ' ' })

    const expectedHp = state.settings.startingHp - (drake.attack ?? 0)
    expect(enemyPanel.textContent).toContain(`HP ${expectedHp}`)
  })

  it('focuses Play again on victory, makes the board inert, then refocuses End turn', () => {
    const state = newBattle()
    state.players[1].hp = 1
    placeCreature(state, 0, getCard('fire-young-fire-drake'))
    const { container } = render(<Battle initialState={state} />)

    fireEvent.click(container.querySelector('.creature-slot .card')!)
    fireEvent.click(screen.getByLabelText('Player 2 stats'))

    const playAgain = screen.getByRole('button', { name: 'Play again' })
    expect(screen.getByRole('dialog', { name: 'Player 1 wins!' }).getAttribute('aria-modal')).toBe('true')
    expect(document.activeElement).toBe(playAgain)
    expect(container.querySelector('.board')!.hasAttribute('inert')).toBe(true)

    fireEvent.click(playAgain)

    expect(container.querySelector('.board')!.hasAttribute('inert')).toBe(false)
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'End turn' }))
  })
})
