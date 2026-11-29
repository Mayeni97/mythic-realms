// @vitest-environment jsdom
// Environments on the battle screen: playing one by clicking it, the slot with
// its aura line, the split board background, boosted creatures with their
// marker, the automatic upgrade with its discounted cost, and the log lines.

import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { applyAction, getCard, type Card, type MatchState } from '../../src/engine'
import { Battle } from '../../src/ui/Battle'
import { Card as CardView } from '../../src/ui/Card'
import { describeCpuMove } from '../../src/ui/cpuLog'
import { describeAura } from '../../src/ui/effectText'
import { markGuideSeen } from '../../src/ui/guideStorage'
import { newBattle } from '../../src/ui/matchSetup'
import { expectOk, placeCreature } from '../helpers'

afterEach(cleanup)
beforeEach(markGuideSeen)

const SERENE_LAKE = getCard('water-serene-lake') // 2: Water +1 HP
const FROZEN_LAKE = getCard('water-frozen-lake') // 4, upgrades Serene Lake
const TIDE_SPRITE = getCard('water-tide-sprite') // Water: 3 HP
const PEBBLE_GOLEM = getCard('earth-pebble-golem') // Earth

let nextUid = 9800

/** Your turn, with plenty of mana and only these cards in your hand. */
function yourTurn(...hand: Card[]): MatchState {
  const state = newBattle()
  state.players[0].mana = 10
  state.players[0].hand = hand.map((card) => ({ uid: nextUid++, card }))
  return state
}

const side = (label: 'Player' | 'CPU') => screen.getByRole('region', { name: label })
const you = () => within(side('Player'))
const log = () => screen.getByRole('log', { name: 'Battle log' }).textContent
const handCard = (name: string) => within(screen.getByLabelText('Hand')).getByLabelText(name)
const boardCard = (name: string) => you().getAllByLabelText(name).find((el) => el.closest('.creature-slot'))!

describe('playing an environment', () => {
  it('fills your slot with the card and its aura line, colours your half and logs it', () => {
    render(<Battle initialState={yourTurn(SERENE_LAKE)} />)
    expect(side('Player').className).toContain('env-none')

    fireEvent.click(handCard(SERENE_LAKE.name))

    const slot = you().getByLabelText(`Player environment: ${SERENE_LAKE.name}`)
    expect(slot.textContent).toContain(SERENE_LAKE.name)
    expect(within(slot).getByText('Water creatures: +1 HP')).toBeTruthy()
    expect(side('Player').className).toContain('env-water')
    expect(side('CPU').className).toContain('env-none') // the CPU's half stays a plain arena
    expect(log()).toBe(`You played ${SERENE_LAKE.name}`)
  })

  it('shows boosted stats and a marker on matching creatures only', () => {
    const state = yourTurn(SERENE_LAKE)
    placeCreature(state, 0, TIDE_SPRITE)
    placeCreature(state, 0, PEBBLE_GOLEM)
    render(<Battle initialState={state} />)

    fireEvent.click(handCard(SERENE_LAKE.name))

    const sprite = boardCard(TIDE_SPRITE.name)
    expect(within(sprite).getByLabelText('HP').textContent).toContain(String(TIDE_SPRITE.hp! + 1))
    expect(within(sprite).getByLabelText(`Boosted by ${SERENE_LAKE.name}`)).toBeTruthy()
    const golem = boardCard(PEBBLE_GOLEM.name)
    expect(within(golem).queryByLabelText(`Boosted by ${SERENE_LAKE.name}`)).toBeNull()
    expect(within(golem).getByLabelText('HP').textContent).toContain(String(PEBBLE_GOLEM.hp))
  })
})

describe('upgrading an environment', () => {
  it('shows the discounted cost and upgrades automatically when clicked', () => {
    const state = yourTurn(FROZEN_LAKE)
    state.players[0].environment = { uid: nextUid++, card: SERENE_LAKE }
    render(<Battle initialState={state} />)

    expect(within(handCard(FROZEN_LAKE.name)).getByLabelText('Upgrade cost 2, full cost 4')).toBeTruthy()
    fireEvent.click(handCard(FROZEN_LAKE.name))

    expect(you().getByLabelText(`Player environment: ${FROZEN_LAKE.name}`)).toBeTruthy()
    expect(log()).toBe(`You upgraded ${SERENE_LAKE.name} to ${FROZEN_LAKE.name}`)
  })

  it('still shows the discounted cost when the upgrade cannot be afforded yet, dimmed', () => {
    const state = yourTurn(FROZEN_LAKE)
    state.players[0].mana = 1 // upgrading costs 2
    state.players[0].manaReserve = 0
    state.players[0].environment = { uid: nextUid++, card: SERENE_LAKE }
    render(<Battle initialState={state} />)

    const frozen = handCard(FROZEN_LAKE.name)
    expect(within(frozen).getByLabelText('Upgrade cost 2, full cost 4').textContent).toBe('2')
    expect(frozen.className).toContain('dimmed')
  })

  it('shows the earlier form on an upgrade card', () => {
    render(<CardView card={FROZEN_LAKE} />)
    expect(screen.getByText(`Upgrades from ${SERENE_LAKE.name}`)).toBeTruthy()
    expect(screen.getByText(describeAura(FROZEN_LAKE))).toBeTruthy()
  })
})

describe('CPU environment log lines', () => {
  it('describes the CPU playing and upgrading an environment', () => {
    const state = expectOk(applyAction(newBattle(), { type: 'endTurn' }))
    const lake = { uid: nextUid++, card: SERENE_LAKE }
    const frozen = { uid: nextUid++, card: FROZEN_LAKE }
    state.players[1].hand = [lake, frozen]
    expect(describeCpuMove(state, { type: 'playEnvironment', cardUid: lake.uid })).toBe(`CPU played ${SERENE_LAKE.name}`)

    state.players[1].environment = lake
    state.players[1].hand = [frozen]
    expect(describeCpuMove(state, { type: 'upgradeEnvironment', cardUid: frozen.uid })).toBe(
      `CPU upgraded ${SERENE_LAKE.name} to ${FROZEN_LAKE.name}`,
    )
  })

  it('logs the CPU upgrading on its turn and shows its environment', async () => {
    const state = expectOk(applyAction(newBattle(), { type: 'endTurn' }))
    const cpu = state.players[1]
    cpu.mana = 10
    cpu.environment = { uid: nextUid++, card: SERENE_LAKE }
    cpu.hand = [{ uid: nextUid++, card: FROZEN_LAKE }]
    render(<Battle initialState={state} cpuDelayMs={50} />)

    await waitFor(() => expect(log()).toBe(`CPU upgraded ${SERENE_LAKE.name} to ${FROZEN_LAKE.name}`))
    expect(within(side('CPU')).getByLabelText(`CPU environment: ${FROZEN_LAKE.name}`)).toBeTruthy()
    expect(side('CPU').className).toContain('env-water')
  })
})
