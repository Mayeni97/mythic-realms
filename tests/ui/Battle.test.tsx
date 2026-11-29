// @vitest-environment jsdom
// Component tests for the battle screen: End turn, engine errors, keyboard play and the CPU turn.

import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { STARTER_CARDS, getCard } from '../../src/engine'
import { Battle } from '../../src/ui/Battle'
import { newBattle } from '../../src/ui/matchSetup'
import { placeCreature } from '../helpers'

afterEach(cleanup)

/** The two locked parts of the board (CPU side + turn bar, and the player's side + hand). */
function boardParts(container: HTMLElement): Element[] {
  return Array.from(container.querySelectorAll('.board'))
}

describe('Battle', () => {
  it('hands the turn to the CPU when End turn is clicked', () => {
    render(<Battle />)
    expect(screen.getByLabelText('Active player').textContent).toBe("Player's turn")

    fireEvent.click(screen.getByRole('button', { name: 'End turn' }))

    expect(screen.getByLabelText('Active player').textContent).toBe("CPU's turn")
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
    const playerSide = screen.getByRole('region', { name: 'Player' })
    const before = within(playerSide).queryAllByLabelText(imp.name).length

    const handCopies = within(screen.getByLabelText('Hand')).getAllByLabelText(imp.name)
    fireEvent.keyDown(handCopies[handCopies.length - 1], { key: 'Enter' })

    expect(within(playerSide).queryAllByLabelText(imp.name).length).toBe(before + 1)
  })

  it('attacks the enemy player with the keyboard once an attacker is selected', () => {
    const state = newBattle()
    const drake = getCard('fire-young-fire-drake')
    placeCreature(state, 0, drake)
    render(<Battle initialState={state} />)

    const enemyPanel = screen.getByLabelText('CPU stats')
    expect(enemyPanel.hasAttribute('tabindex')).toBe(false) // not a target yet

    const attacker = within(screen.getByRole('region', { name: 'Player' }))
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
    fireEvent.click(screen.getByLabelText('CPU stats'))

    const playAgain = screen.getByRole('button', { name: 'Play again' })
    expect(screen.getByRole('dialog', { name: 'Player wins!' }).getAttribute('aria-modal')).toBe('true')
    expect(document.activeElement).toBe(playAgain)
    expect(boardParts(container).every((part) => part.hasAttribute('inert'))).toBe(true)

    fireEvent.click(playAgain)

    expect(boardParts(container).some((part) => part.hasAttribute('inert'))).toBe(false)
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'End turn' }))
  })

  it('lets the CPU play its turn, logs its last move, then hands the turn back', async () => {
    render(<Battle cpuDelayMs={0} />)
    fireEvent.click(screen.getByRole('button', { name: 'End turn' }))

    await waitFor(() => expect(screen.getByLabelText('Active player').textContent).toBe("Player's turn"))
    expect(screen.getByText('Turn 3')).toBeTruthy()
    expect(screen.getByLabelText('CPU log').textContent).toBe('CPU ended its turn')
  })

  it('ignores clicks during the CPU turn', () => {
    const state = newBattle()
    state.players[0].hand.push({ uid: 9999, card: getCard('fire-ember-imp') })
    const { container } = render(<Battle initialState={state} cpuDelayMs={60_000} />)
    fireEvent.click(screen.getByRole('button', { name: 'End turn' }))

    expect(boardParts(container).every((part) => part.hasAttribute('inert'))).toBe(true)
    expect(container.querySelectorAll('.hand .highlight-ready').length).toBe(0)

    const handSize = container.querySelectorAll('.hand .card').length
    fireEvent.click(container.querySelector('.hand .card')!)
    fireEvent.click(screen.getByRole('button', { name: 'End turn' }))

    expect(screen.getByLabelText('Active player').textContent).toBe("CPU's turn")
    expect(screen.getByText('Turn 2')).toBeTruthy()
    expect(container.querySelectorAll('.hand .card').length).toBe(handSize)
  })

  it('keeps the CPU log readable by screen readers while the board is locked', async () => {
    const { container } = render(<Battle cpuDelayMs={0} />)
    fireEvent.click(screen.getByRole('button', { name: 'End turn' }))

    // Wait for the CPU's first move to be logged, while it is still the CPU's turn.
    const log = screen.getByRole('log', { name: 'CPU log' })
    await waitFor(() => expect(log.textContent).not.toBe(''))

    expect(log.closest('[inert]')).toBeNull()
    expect(boardParts(container)).toHaveLength(2)
  })
})

describe('Battle seed', () => {
  /** Make randomSeed() return `seed`, so tests know which seed a new match gets. */
  function fixRandomSeed(seed: number) {
    vi.spyOn(globalThis.crypto, 'getRandomValues').mockImplementation((array) => {
      ;(array as Uint32Array)[0] = seed
      return array
    })
  }

  afterEach(() => {
    vi.restoreAllMocks()
    window.history.replaceState(null, '', '/')
  })

  it('starts with a random seed and shows it in the corner', () => {
    fixRandomSeed(777)
    render(<Battle />)
    expect(screen.getByLabelText('Match seed').textContent).toBe('Seed 777')

    // The hand on screen is the one seed 777 deals.
    const expectedHand = newBattle(777).players[0].hand.map((c) => c.card.name)
    const shownHand = within(screen.getByLabelText('Hand')).getAllByRole('button').map((el) => el.getAttribute('aria-label'))
    expect(shownHand).toEqual(expectedHand)
  })

  it('uses the seed from the page address, ignoring the random one', () => {
    fixRandomSeed(777)
    window.history.replaceState(null, '', '/?seed=12345')
    render(<Battle />)
    expect(screen.getByLabelText('Match seed').textContent).toBe('Seed 12345')
  })

  it('falls back to a random seed when the address seed is not valid', () => {
    fixRandomSeed(777)
    window.history.replaceState(null, '', '/?seed=abc')
    render(<Battle />)
    expect(screen.getByLabelText('Match seed').textContent).toBe('Seed 777')
  })

  it('starts Play again with a new random seed and removes the seed from the address', () => {
    window.history.replaceState(null, '', '/?seed=12345&debug=1')
    const state = newBattle(12345)
    state.players[1].hp = 1
    placeCreature(state, 0, getCard('fire-young-fire-drake'))
    const { container } = render(<Battle initialState={state} />)
    expect(screen.getByLabelText('Match seed').textContent).toBe('Seed 12345')

    fireEvent.click(container.querySelector('.creature-slot .card')!)
    fireEvent.click(screen.getByLabelText('CPU stats'))
    fixRandomSeed(888)
    fireEvent.click(screen.getByRole('button', { name: 'Play again' }))

    expect(screen.getByLabelText('Match seed').textContent).toBe('Seed 888')
    expect(window.location.search).toBe('?debug=1')
  })

  it('still starts a new match on Play again when the address cannot be changed', () => {
    window.history.replaceState(null, '', '/?seed=12345')
    const state = newBattle(12345)
    state.players[1].hp = 1
    placeCreature(state, 0, getCard('fire-young-fire-drake'))
    const { container } = render(<Battle initialState={state} />)

    fireEvent.click(container.querySelector('.creature-slot .card')!)
    fireEvent.click(screen.getByLabelText('CPU stats'))
    fixRandomSeed(888)
    // Some embedded pages refuse address changes with an error like this one.
    vi.spyOn(window.history, 'replaceState').mockImplementation(() => {
      throw new DOMException('Address changes are not allowed', 'SecurityError')
    })
    fireEvent.click(screen.getByRole('button', { name: 'Play again' }))

    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByLabelText('Match seed').textContent).toBe('Seed 888')
    expect(window.location.search).toBe('?seed=12345')
  })
})
