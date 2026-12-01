// @vitest-environment jsdom
// Component tests for the battle screen: End turn, engine errors, keyboard play and the CPU turn.

import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { STARTER_CARDS, getCard, isFusion } from '../../src/engine'
import { Battle } from '../../src/ui/Battle'
import { markGuideSeen } from '../../src/ui/guideStorage'
import { newBattle } from '../../src/ui/matchSetup'
import { SPROUT, TEST_WALL, TIDE_GUARD } from '../fixtures/testCards'
import { placeCreature } from '../helpers'

afterEach(cleanup)
// These tests are about the board, so act like a returning visitor: no How to Play popup.
beforeEach(markGuideSeen)

/** The three locked parts of the board: the CPU's side, the middle bar's message and
 *  choice line, and the player's side with the hand and End turn. */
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
    // Fusion cards are left out: they report missing materials before mana.
    const state = newBattle()
    const expensive = STARTER_CARDS.filter((c) => !isFusion(c)).reduce((a, b) => (b.cost > a.cost ? b : a))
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
    expect(screen.getByLabelText('Battle log').textContent).toBe('CPU ended its turn')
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

  it('keeps the battle log readable by screen readers while the board is locked', async () => {
    const { container } = render(<Battle cpuDelayMs={0} />)
    fireEvent.click(screen.getByRole('button', { name: 'End turn' }))

    // Wait for the CPU's first move to be logged, while it is still the CPU's turn.
    const log = screen.getByRole('log', { name: 'Battle log' })
    await waitFor(() => expect(log.textContent).not.toBe(''))

    expect(log.closest('[inert]')).toBeNull()
    expect(boardParts(container)).toHaveLength(3)
  })

  it('keeps every control in the v2 layout', () => {
    const { container } = render(<Battle cpuDelayMs={0} />)

    // End turn sits next to the hand in the bottom-right corner, inside the locked board.
    const endTurn = screen.getByRole('button', { name: 'End turn' })
    expect(endTurn.closest('.end-turn-area')).toBeTruthy()
    expect(endTurn.closest('.board')).toBe(container.querySelector('.board-bottom'))
    expect(container.querySelector('.hand-row')!.contains(screen.getByLabelText('Hand'))).toBe(true)

    // The middle bar holds the turn, the battle log and the message line.
    const middle = container.querySelector('.middle-bar')!
    expect(within(middle as HTMLElement).getByLabelText('Active player')).toBeTruthy()
    expect(middle.contains(screen.getByRole('log', { name: 'Battle log' }))).toBe(true)
    expect(middle.contains(screen.getByRole('status'))).toBe(true)

    // The corner controls are all still there.
    expect(screen.getByLabelText('Match seed')).toBeTruthy()
    expect(screen.getByLabelText('Game version')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Report a bug' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Graveyard (0)' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'How to play' })).toBeTruthy()

    // Each avatar shows its HP.
    expect(screen.getByLabelText('Player stats').textContent).toContain('HP 40')
    expect(screen.getByLabelText('CPU stats').textContent).toContain('HP 40')
  })

  it('shows creatures on the board as compact cards', () => {
    const state = newBattle(1)
    placeCreature(state, 0, TEST_WALL)
    render(<Battle newMatch={() => state} cpuDelayMs={0} />)

    const onBoard = screen.getAllByLabelText(TEST_WALL.name).find((el) => el.closest('.creature-slot'))!
    expect(onBoard.className).toContain('compact')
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

describe('Battle evolve', () => {
  const young = getCard('fire-young-fire-drake') // cost 2
  const drake = getCard('fire-fire-drake') // cost 4

  /** The player's own creature cards on the board, left to right. */
  function boardCreatures(container: HTMLElement): HTMLElement[] {
    return Array.from(container.querySelectorAll<HTMLElement>('.side-bottom .creature-slot .card'))
  }

  /** A turn 1 match where the player has 2 mana and a Fire Drake in hand. */
  function setup(youngCount: number) {
    const state = newBattle()
    state.players[0].mana = 2
    state.players[0].manaReserve = 0
    for (let i = 0; i < youngCount; i++) placeCreature(state, 0, young)
    state.players[0].hand.push({ uid: 9999, card: drake })
    return state
  }

  function drakeInHand(): HTMLElement {
    return within(screen.getByLabelText('Hand')).getAllByLabelText(drake.name).at(-1)!
  }

  it('shows the discounted cost and highlights the creature it would evolve', () => {
    const { container } = render(<Battle initialState={setup(1)} />)

    expect(within(drakeInHand()).getByLabelText('Evolve cost 2, full cost 4').textContent).toBe('2')
    expect(boardCreatures(container)[0].className).toContain('highlight-evolve')
  })

  it('still shows the discounted cost when the evolve cannot be afforded yet, dimmed', () => {
    const state = setup(1)
    state.players[0].mana = 1 // evolving costs 2
    const { container } = render(<Battle initialState={state} />)

    expect(within(drakeInHand()).getByLabelText('Evolve cost 2, full cost 4').textContent).toBe('2')
    expect(drakeInHand().className).toContain('dimmed')
    expect(boardCreatures(container)[0].className).not.toContain('highlight-evolve')
  })

  it('evolves with one click when only one creature can be evolved', () => {
    const { container } = render(<Battle initialState={setup(1)} />)
    fireEvent.click(drakeInHand())

    expect(boardCreatures(container).map((el) => el.getAttribute('aria-label'))).toEqual([drake.name])
    expect(screen.getByLabelText('Graveyard: 1')).toBeTruthy()
    expect(screen.getByLabelText('Player stats').textContent).toContain('Mana 0')
  })

  it('asks which creature to evolve when more than one could be', () => {
    const { container } = render(<Battle initialState={setup(2)} />)
    fireEvent.click(drakeInHand())

    expect(screen.getByRole('status').textContent).toBe('Choose a creature to evolve.')
    expect(drakeInHand().className).toContain('highlight-selected')
    expect(boardCreatures(container).every((el) => el.className.includes('highlight-evolve'))).toBe(true)

    fireEvent.click(boardCreatures(container)[1])

    expect(boardCreatures(container).map((el) => el.getAttribute('aria-label'))).toEqual([young.name, drake.name])
  })

  it('lets the player choose between evolving and playing at full cost', () => {
    const state = setup(1)
    state.players[0].mana = 4 // enough for the full cost too
    const { container } = render(<Battle initialState={state} />)

    fireEvent.click(drakeInHand())
    expect(screen.getByRole('status').textContent).toBe('Choose a creature to evolve, or play it at full cost.')
    expect(boardCreatures(container)).toHaveLength(1) // nothing happened yet

    fireEvent.click(screen.getByRole('button', { name: 'Play at full cost (4)' }))

    expect(boardCreatures(container).map((el) => el.getAttribute('aria-label'))).toEqual([young.name, drake.name])
    expect(screen.getByLabelText('Player stats').textContent).toContain('Mana 0')
    expect(screen.queryByRole('button', { name: /Play at full cost/ })).toBeNull()
  })

  it('still evolves for the difference after choosing, when full cost is also possible', () => {
    const state = setup(1)
    state.players[0].mana = 4
    const { container } = render(<Battle initialState={state} />)

    fireEvent.click(drakeInHand())
    fireEvent.click(boardCreatures(container)[0])

    expect(boardCreatures(container).map((el) => el.getAttribute('aria-label'))).toEqual([drake.name])
    expect(screen.getByLabelText('Player stats').textContent).toContain('Mana 2')
  })

  it('evolves with one click when the board is full, so full cost is not possible', () => {
    const state = setup(1)
    state.players[0].mana = 4
    for (let i = 0; i < 4; i++) placeCreature(state, 0, getCard('fire-ember-imp'))
    const { container } = render(<Battle initialState={state} />)

    fireEvent.click(drakeInHand())

    expect(boardCreatures(container)[0].getAttribute('aria-label')).toBe(drake.name)
    expect(screen.queryByRole('button', { name: /Play at full cost/ })).toBeNull()
  })

  it('logs when the CPU evolves a creature', async () => {
    const state = newBattle()
    state.players[0].hand = []
    state.activePlayer = 1
    state.players[1].hand = [{ uid: 9999, card: drake }]
    state.players[1].mana = 2
    placeCreature(state, 1, young)

    // Fake timers let the test run exactly one CPU move, before the CPU goes on to attack or end its turn.
    vi.useFakeTimers()
    try {
      render(<Battle initialState={state} cpuDelayMs={100} />)
      await act(() => vi.advanceTimersByTimeAsync(100))
      expect(screen.getByLabelText('Battle log').textContent).toBe('CPU evolved Young Fire Drake into Fire Drake')
    } finally {
      vi.useRealTimers()
    }
  })

  it('only highlights allowed targets past Guard and explains a wrong click', () => {
    const state = newBattle()
    placeCreature(state, 0, SPROUT)
    placeCreature(state, 1, TEST_WALL)
    placeCreature(state, 1, TIDE_GUARD)
    render(<Battle initialState={state} />)
    const enemySide = within(screen.getByRole('region', { name: 'CPU' }))
    const enemyPanel = screen.getByLabelText('CPU stats')

    const attacker = within(screen.getByRole('region', { name: 'Player' }))
      .getAllByLabelText(SPROUT.name)
      .find((el) => el.closest('.creature-slot'))!
    fireEvent.click(attacker)

    expect(enemySide.getByLabelText(TEST_WALL.name).className).toContain('highlight-target')
    expect(enemySide.getByLabelText(TIDE_GUARD.name).className).not.toContain('highlight-target')
    expect(enemyPanel.className).not.toContain('highlight-target')

    fireEvent.click(enemySide.getByLabelText(TIDE_GUARD.name))
    expect(screen.getByRole('status').textContent).toBe('You must attack a Guard creature first.')
  })

  it("shows effect lines in the battle log for the player's own move", () => {
    const state = newBattle()
    const imp = getCard('fire-ember-imp') // costs 1; on summon, 1 damage to a random enemy creature
    const enemy = getCard('fire-young-fire-drake')
    placeCreature(state, 1, enemy)
    state.players[0].hand.push({ uid: 9999, card: imp })
    render(<Battle initialState={state} />)

    const copies = within(screen.getByLabelText('Hand')).getAllByLabelText(imp.name)
    fireEvent.click(copies[copies.length - 1])

    expect(screen.getByRole('log', { name: 'Battle log' }).textContent).toBe(`${imp.name} dealt 1 damage to ${enemy.name}`)
  })

  it("shows the CPU's start of turn effects in the battle log", () => {
    const state = newBattle()
    state.players[1].hp = 30
    placeCreature(state, 1, getCard('light-unicorn')) // start of its owner's turn: heal its owner 1
    render(<Battle initialState={state} cpuDelayMs={60_000} />)

    fireEvent.click(screen.getByRole('button', { name: 'End turn' }))

    expect(screen.getByRole('log', { name: 'Battle log' }).textContent).toBe('Unicorn healed CPU by 1')
  })

  it('casts a spell you can afford when clicked, and shows its effects in the battle log', () => {
    const state = newBattle()
    state.players[0].mana = 2
    const fireball = getCard('fire-fireball')
    const enemy = getCard('fire-young-fire-drake') // 3 HP: the 4 damage destroys it
    placeCreature(state, 1, enemy)
    state.players[0].hand.push({ uid: 9999, card: fireball })
    render(<Battle initialState={state} />)

    const hand = () => within(screen.getByLabelText('Hand')).queryAllByLabelText(fireball.name)
    const copiesBefore = hand().length
    const card = hand()[copiesBefore - 1] // the copy added above
    expect(card.className).not.toContain('dimmed')
    fireEvent.click(card)

    expect(hand()).toHaveLength(copiesBefore - 1)
    expect(screen.getByRole('log', { name: 'Battle log' }).textContent).toBe(
      `${fireball.name} dealt 3 damage to ${enemy.name}${fireball.name} dealt 2 damage to CPU`,
    )
  })

  it('dims a spell with nothing to target and explains why when clicked', () => {
    const state = newBattle()
    state.players[0].mana = 3
    const rockslide = getCard('earth-rockslide') // hits enemy creatures only; there are none
    state.players[0].hand.push({ uid: 9999, card: rockslide })
    render(<Battle initialState={state} />)

    const copies = within(screen.getByLabelText('Hand')).getAllByLabelText(rockslide.name)
    const card = copies[copies.length - 1] // the starting hand may hold one too
    expect(card.className).toContain('dimmed')
    fireEvent.click(card)

    expect(screen.getByRole('status').textContent).toBe('Rockslide has nothing to target right now.')
  })
})

describe('Report a bug link', () => {
  /** The seed from a link's filled in issue body. */
  const seedIn = (link: HTMLElement) =>
    new URL((link as HTMLAnchorElement).href).searchParams.get('body')!.match(/## Seed\n(.+)\n/)![1]

  it('stays clickable while the board is locked for the CPU turn', () => {
    const state = newBattle()
    const { container } = render(<Battle initialState={state} cpuDelayMs={60_000} />)
    fireEvent.click(screen.getByRole('button', { name: 'End turn' }))

    expect(boardParts(container).every((part) => part.hasAttribute('inert'))).toBe(true)
    const link = screen.getByRole('link', { name: 'Report a bug' })
    // inert on any ancestor would stop it being clicked or focused.
    expect(link.closest('[inert]')).toBeNull()
    expect(seedIn(link)).toBe(String(state.seed))
  })

  it('is on the victory screen too, with the match seed', () => {
    const state = newBattle()
    state.players[1].hp = 1
    placeCreature(state, 0, getCard('fire-young-fire-drake'))
    const { container } = render(<Battle initialState={state} />)

    fireEvent.click(container.querySelector('.creature-slot .card')!)
    fireEvent.click(screen.getByLabelText('CPU stats'))

    const dialog = screen.getByRole('dialog', { name: 'Player wins!' })
    const link = within(dialog).getByRole('link', { name: 'Report a bug' })
    expect(link.closest('[inert]')).toBeNull()
    expect(seedIn(link)).toBe(String(state.seed))
  })
})
