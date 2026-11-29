// @vitest-environment jsdom
// Equipment and revive on the battle screen: equipping by clicking, equipment
// tags and boosted stats, the read only graveyard, the choose revive viewer,
// the top revive rising out of the graveyard, and the log lines.

import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { applyAction, getCard, type Card, type MatchState, type PlayerIndex } from '../../src/engine'
import { Battle } from '../../src/ui/Battle'
import { Card as CardView } from '../../src/ui/Card'
import { markGuideSeen } from '../../src/ui/guideStorage'
import { newBattle } from '../../src/ui/matchSetup'
import { expectOk, placeCreature } from '../helpers'

afterEach(cleanup)
beforeEach(markGuideSeen)

const FLAME_BLADE = getCard('fire-flame-blade') // +4 ATK, +1 HP
const DRAKE = getCard('fire-young-fire-drake') // 3 HP, 3 ATK
const GRIFFIN = getCard('wind-griffin') // cost 4
const GRAVE_CALL = getCard('shadow-grave-call')
const RESURRECTION = getCard('light-resurrection')

let nextUid = 9500

function bury(state: MatchState, player: PlayerIndex, ...cards: Card[]): void {
  for (const card of cards) state.players[player].graveyard.push({ uid: nextUid++, card })
}

/** Your turn, with plenty of mana and only these cards in your hand. */
function yourTurn(...hand: Card[]): MatchState {
  const state = newBattle()
  state.players[0].mana = 10
  state.players[0].hand = hand.map((card) => ({ uid: nextUid++, card }))
  return state
}

const you = () => within(screen.getByRole('region', { name: 'Player' }))
const log = () => screen.getByRole('log', { name: 'Battle log' }).textContent
const handCard = (name: string) => within(screen.getByLabelText('Hand')).getByLabelText(name)
const boardCard = (name: string) => you().getAllByLabelText(name).find((el) => el.closest('.creature-slot'))!

describe('equipping', () => {
  it('attaches equipment by clicking it, then a glowing creature, and shows the tag and boosted attack', () => {
    const state = yourTurn(FLAME_BLADE)
    placeCreature(state, 0, DRAKE)
    render(<Battle initialState={state} />)

    fireEvent.click(handCard(FLAME_BLADE.name))
    expect(screen.getByRole('status').textContent).toBe('Choose a creature to equip.')
    expect(boardCard(DRAKE.name).className).toContain('highlight-equip')

    fireEvent.click(boardCard(DRAKE.name))

    const drake = boardCard(DRAKE.name)
    expect(within(drake).getByLabelText('Equipment').textContent).toBe(FLAME_BLADE.name)
    expect(within(drake).getByLabelText('ATK').textContent).toContain(String(DRAKE.attack! + 4))
    expect(within(drake).getByLabelText('HP').textContent).toContain(String(DRAKE.hp! + 1))
    expect(log()).toBe(`You equipped ${FLAME_BLADE.name} to ${DRAKE.name}`)
  })

  it('cancels equipping when the equipment is clicked again', () => {
    const state = yourTurn(FLAME_BLADE)
    placeCreature(state, 0, DRAKE)
    render(<Battle initialState={state} />)

    fireEvent.click(handCard(FLAME_BLADE.name))
    fireEvent.click(handCard(FLAME_BLADE.name))

    expect(boardCard(DRAKE.name).className).not.toContain('highlight-equip')
    expect(screen.getByRole('status').textContent).toBe('')
  })

  it('shows an equipment card with its bonuses and no stats bar', () => {
    const { container } = render(<CardView card={getCard('light-halo')} />)

    expect(container.querySelector('.card-stats')).toBeNull()
    expect(container.querySelector('.card-type')!.textContent).toBe('Equipment')
    expect(screen.getByText('+2 HP')).toBeTruthy()
    expect(screen.getByText('At the start of your turn: heal the equipped creature by 2.')).toBeTruthy()
  })
})

describe('the graveyard', () => {
  it('opens your graveyard read only when clicked, and closes with Escape', () => {
    const state = yourTurn()
    bury(state, 0, DRAKE, FLAME_BLADE)
    render(<Battle initialState={state} />)

    fireEvent.click(you().getByLabelText('Graveyard: 2'))

    const viewer = screen.getByRole('dialog', { name: 'Your graveyard' })
    expect(within(viewer).getByLabelText(DRAKE.name)).toBeTruthy()
    expect(within(viewer).getByLabelText(FLAME_BLADE.name)).toBeTruthy()
    expect(within(viewer).getByLabelText(DRAKE.name).getAttribute('role')).toBeNull() // read only: not clickable
    expect(document.activeElement).toBe(within(viewer).getByRole('button', { name: 'Close' }))

    fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
    expect(screen.queryByRole('dialog', { name: 'Your graveyard' })).toBeNull()
  })

  it("can be opened during the CPU's turn from the corner button, and the CPU waits while it is open", async () => {
    const state = expectOk(applyAction(newBattle(), { type: 'endTurn' }))
    state.players[1].hand = [] // with nothing to play, the CPU will just end its turn
    bury(state, 0, DRAKE)
    render(<Battle initialState={state} cpuDelayMs={20} />)

    fireEvent.click(screen.getByRole('button', { name: 'Graveyard (1)' }))
    expect(screen.getByRole('dialog', { name: 'Your graveyard' })).toBeTruthy()

    // Well past the CPU's 20 ms pause, it still hasn't moved.
    await new Promise((resolve) => setTimeout(resolve, 100))
    expect(screen.getByLabelText('Active player').textContent).toBe("CPU's turn")
    expect(log()).toBe('')

    fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
    await waitFor(() => expect(screen.getByLabelText('Active player').textContent).toBe("Player's turn"))
  })

  it("shows only the count of the enemy's graveyard", () => {
    const state = yourTurn()
    bury(state, 1, DRAKE, GRIFFIN)
    render(<Battle initialState={state} />)
    const cpu = within(screen.getByRole('region', { name: 'CPU' }))

    const pile = cpu.getByLabelText('Graveyard: 2')
    expect(pile.getAttribute('role')).toBeNull()
    fireEvent.click(pile)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByRole('region', { name: 'CPU' }).innerHTML).not.toContain(GRIFFIN.name)
  })
})

describe('revive', () => {
  it('opens the graveyard viewer for a choose revive, and revives the creature you click', () => {
    const state = yourTurn(RESURRECTION)
    bury(state, 0, DRAKE, GRIFFIN, FLAME_BLADE)
    render(<Battle initialState={state} />)

    fireEvent.click(handCard(RESURRECTION.name))

    const viewer = screen.getByRole('dialog', { name: `${RESURRECTION.name}: choose a creature to revive` })
    expect(within(viewer).queryByLabelText(FLAME_BLADE.name)).toBeNull() // only creatures are offered
    expect(document.activeElement).toBe(within(viewer).getByRole('button', { name: DRAKE.name }))
    fireEvent.click(within(viewer).getByRole('button', { name: GRIFFIN.name }))

    expect(screen.queryByRole('dialog')).toBeNull()
    expect(boardCard(GRIFFIN.name)).toBeTruthy()
    expect(log()).toBe(`You revived ${GRIFFIN.name}`)
  })

  it('shows a top revived creature rising out of the graveyard for a moment', async () => {
    const state = yourTurn(GRAVE_CALL)
    bury(state, 0, GRIFFIN)
    render(<Battle initialState={state} reviveRiseMs={50} />)

    fireEvent.click(handCard(GRAVE_CALL.name))

    expect(you().getByLabelText(`Revived ${GRIFFIN.name}`)).toBeTruthy()
    expect(boardCard(GRIFFIN.name)).toBeTruthy()
    expect(log()).toBe(`You revived ${GRIFFIN.name}`)
    await waitFor(() => expect(you().queryByLabelText(`Revived ${GRIFFIN.name}`)).toBeNull())
  })

  it('logs the CPU reviving and equipping on its turn', async () => {
    const state = expectOk(applyAction(newBattle(), { type: 'endTurn' }))
    const cpu = state.players[1]
    cpu.mana = 10
    cpu.hand = [
      { uid: nextUid++, card: GRAVE_CALL },
      { uid: nextUid++, card: FLAME_BLADE },
    ]
    bury(state, 1, GRIFFIN)
    render(<Battle initialState={state} cpuDelayMs={0} />)

    await waitFor(() => expect(log()).toBe(`CPU cast ${GRAVE_CALL.name}CPU revived ${GRIFFIN.name}`))
    await waitFor(() => expect(log()).toBe(`CPU equipped ${FLAME_BLADE.name} to ${GRIFFIN.name}`))
  })
})
