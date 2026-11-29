// @vitest-environment jsdom
// Traps on the battle screen: setting and peeking, enemy traps stay hidden, the
// trap choice popup pauses the CPU, the CPU answers its own traps, and a fired
// trap is shown face up for a moment.

import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { applyAction, getCard, type Card, type MatchState, type PlayerIndex } from '../../src/engine'
import { Battle } from '../../src/ui/Battle'
import { markGuideSeen } from '../../src/ui/guideStorage'
import { newBattle } from '../../src/ui/matchSetup'
import { STONE_GOLEM } from '../fixtures/testCards'
import { expectOk, placeCreature } from '../helpers'

afterEach(cleanup)
beforeEach(markGuideSeen)

const GALE_SNARE = getCard('wind-gale-snare') // attack: cancel it
const MIRROR_WARD = getCard('light-mirror-ward')

let nextUid = 8000

/** Put a trap straight into a player's slots, set on an earlier turn so it is armed. */
function armTrap(state: MatchState, player: PlayerIndex, card: Card): number {
  const uid = nextUid++
  state.players[player].traps.push({ uid, card, setOnTurn: state.turn - 1 })
  return uid
}

/** The CPU's turn, with nothing to do but attack you with one Stone Golem. */
function cpuAboutToAttack(): MatchState {
  const state = expectOk(applyAction(newBattle(), { type: 'endTurn' }))
  const cpu = state.players[1]
  cpu.hand = []
  cpu.mana = 0
  cpu.manaReserve = 0
  placeCreature(state, 1, STONE_GOLEM) // 6 ATK, ready to attack
  return state
}

const dialog = () => screen.queryByRole('dialog', { name: 'Use a trap?' })
const log = () => screen.getByRole('log', { name: 'Battle log' }).textContent

describe('trap slots', () => {
  it('sets a trap from the hand face down, and lets you peek at it', () => {
    const state = newBattle()
    state.players[0].mana = 2
    state.players[0].hand = [{ uid: 9999, card: MIRROR_WARD }]
    render(<Battle initialState={state} />)
    const you = within(screen.getByRole('region', { name: 'Player' }))

    fireEvent.click(within(screen.getByLabelText('Hand')).getByLabelText(MIRROR_WARD.name))

    expect(you.getByLabelText('Your face down trap')).toBeTruthy()
    expect(you.queryByText(MIRROR_WARD.name)).toBeNull()
    fireEvent.click(you.getByRole('button', { name: 'Peek' }))
    expect(you.getByText(MIRROR_WARD.name)).toBeTruthy()
    fireEvent.click(you.getByRole('button', { name: 'Hide' }))
    expect(you.queryByText(MIRROR_WARD.name)).toBeNull()
  })

  it("shows the CPU's traps only as face down cards, with nothing about them on the page", () => {
    // A name no starter card uses, so it can only reach the page from the CPU's trap.
    const secret = { ...MIRROR_WARD, id: 'test-secret-trap', name: 'Secret Test Trap', effects: MIRROR_WARD.effects }
    const state = newBattle()
    armTrap(state, 1, secret)
    const { container } = render(<Battle initialState={state} />)
    const cpu = within(screen.getByRole('region', { name: 'CPU' }))

    expect(cpu.getByLabelText('Face down trap')).toBeTruthy()
    expect(cpu.queryByRole('button', { name: 'Peek' })).toBeNull()
    expect(container.innerHTML).not.toContain(secret.name)
    // Nor its effects: the CPU's half of the board says nothing about what the trap does.
    expect(screen.getByRole('region', { name: 'CPU' }).innerHTML).not.toContain('cancel the attack')
  })
})

describe('your trap choice', () => {
  it('pauses the CPU until you choose, then fires your trap and shows it', async () => {
    const state = cpuAboutToAttack()
    armTrap(state, 0, GALE_SNARE)
    const { container } = render(<Battle initialState={state} cpuDelayMs={0} trapRevealMs={60_000} />)

    await waitFor(() => expect(dialog()).not.toBeNull())
    expect(dialog()!.textContent).toContain(`CPU's ${STONE_GOLEM.name} attacks you.`)
    // Focus is in the popup, the board behind it is inert, and the CPU waits.
    expect(document.activeElement).toBe(screen.getByRole('button', { name: `Use ${GALE_SNARE.name}` }))
    for (const part of container.querySelectorAll('.board')) expect(part.hasAttribute('inert')).toBe(true)
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(dialog()).not.toBeNull()

    fireEvent.click(screen.getByRole('button', { name: `Use ${GALE_SNARE.name}` }))

    expect(dialog()).toBeNull()
    expect(log()).toContain(`Your trap ${GALE_SNARE.name} cancelled CPU's attack`)
    expect(screen.getByLabelText(`Revealed trap ${GALE_SNARE.name}`)).toBeTruthy()
    expect(within(screen.getByLabelText('Player stats')).getByText(`❤️ HP ${state.players[0].hp}`)).toBeTruthy()
    // With nothing else to do, the CPU ends its turn.
    await waitFor(() => expect(screen.getByLabelText('Active player').textContent).toBe("Player's turn"))
  })

  it("keeps your traps and takes the damage when you don't use one", async () => {
    const state = cpuAboutToAttack()
    armTrap(state, 0, GALE_SNARE)
    render(<Battle initialState={state} cpuDelayMs={0} />)

    await waitFor(() => expect(dialog()).not.toBeNull())
    fireEvent.click(screen.getByRole('button', { name: "Don't use a trap" }))

    expect(dialog()).toBeNull()
    const expectedHp = state.players[0].hp - STONE_GOLEM.attack!
    await waitFor(() => expect(screen.getByLabelText('Player stats').textContent).toContain(`HP ${expectedHp}`))
    expect(within(screen.getByRole('region', { name: 'Player' })).getByLabelText('Your face down trap')).toBeTruthy()
  })
})

describe('declining with Escape', () => {
  it('closes the popup, lets the attack land and keeps your trap set', async () => {
    const state = cpuAboutToAttack()
    armTrap(state, 0, GALE_SNARE)
    render(<Battle initialState={state} cpuDelayMs={0} />)

    await waitFor(() => expect(dialog()).not.toBeNull())
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' })

    expect(dialog()).toBeNull()
    const expectedHp = state.players[0].hp - STONE_GOLEM.attack!
    await waitFor(() => expect(screen.getByLabelText('Player stats').textContent).toContain(`HP ${expectedHp}`))
    expect(within(screen.getByRole('region', { name: 'Player' })).getByLabelText('Your face down trap')).toBeTruthy()
  })
})

describe("the CPU's trap choice", () => {
  it('lets the CPU answer its own trap during your turn, then shows the trap face up for a moment', async () => {
    const state = newBattle()
    placeCreature(state, 0, STONE_GOLEM)
    armTrap(state, 1, GALE_SNARE)
    render(<Battle initialState={state} cpuDelayMs={0} trapRevealMs={50} />)

    const attacker = within(screen.getByRole('region', { name: 'Player' }))
      .getAllByLabelText(STONE_GOLEM.name)
      .find((el) => el.closest('.creature-slot'))!
    fireEvent.click(attacker)
    fireEvent.click(screen.getByLabelText('CPU stats'))

    await waitFor(() => expect(log()).toContain(`CPU's trap ${GALE_SNARE.name} cancelled your attack`))
    expect(screen.getByLabelText('CPU stats').textContent).toContain(`HP ${state.players[1].hp}`)
    expect(screen.getByLabelText(`Revealed trap ${GALE_SNARE.name}`)).toBeTruthy()
    expect(screen.getByLabelText('Active player').textContent).toBe("Player's turn")

    await waitFor(() => expect(screen.queryByLabelText(`Revealed trap ${GALE_SNARE.name}`)).toBeNull())
  })
})
