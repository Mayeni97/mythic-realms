// @vitest-environment jsdom
// Fusion on the battle screen: highlighting fusable cards and their materials,
// fusing with one click or by picking materials, the missing materials message,
// the "Fusion of" tag and the log lines for both players.

import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { applyAction, getCard, type Card, type MatchState } from '../../src/engine'
import { Battle } from '../../src/ui/Battle'
import { describeCpuMove } from '../../src/ui/cpuLog'
import { markGuideSeen } from '../../src/ui/guideStorage'
import { newBattle } from '../../src/ui/matchSetup'
import { expectOk, placeCreature } from '../helpers'

afterEach(cleanup)
beforeEach(markGuideSeen)

const STEAM_HYDRA = getCard('fire-steam-hydra') // Cinder Wolf + Young Sea Serpent
const CINDER_WOLF = getCard('fire-cinder-wolf')
const YOUNG_SERPENT = getCard('water-young-sea-serpent')

let nextUid = 9700

/** Your turn, with plenty of mana, an empty board and only these cards in your hand. */
function yourTurn(...hand: Card[]): MatchState {
  const state = newBattle()
  state.players[0].mana = 10
  state.players[0].creatures = []
  state.players[0].hand = hand.map((card) => ({ uid: nextUid++, card }))
  return state
}

const you = () => within(screen.getByRole('region', { name: 'Player' }))
const status = () => screen.getByRole('status').textContent
const log = () => screen.getByRole('log', { name: 'Battle log' }).textContent
const handCard = (name: string) => within(screen.getByLabelText('Hand')).getByLabelText(name)
const boardCards = (name: string) => you().queryAllByLabelText(name).filter((el) => el.closest('.creature-slot'))

describe('fusing on the battle screen', () => {
  it('highlights a fusable card and its materials, and fuses with one click when only one pair works', () => {
    const state = yourTurn(STEAM_HYDRA)
    placeCreature(state, 0, CINDER_WOLF)
    placeCreature(state, 0, YOUNG_SERPENT)
    render(<Battle initialState={state} />)

    expect(handCard(STEAM_HYDRA.name).className).toContain('highlight-ready')
    expect(handCard(STEAM_HYDRA.name).className).not.toContain('dimmed')
    expect(boardCards(CINDER_WOLF.name)[0].className).toContain('highlight-fusion')
    expect(boardCards(YOUNG_SERPENT.name)[0].className).toContain('highlight-fusion')

    fireEvent.click(handCard(STEAM_HYDRA.name))

    expect(boardCards(STEAM_HYDRA.name)).toHaveLength(1)
    expect(boardCards(CINDER_WOLF.name)).toHaveLength(0)
    expect(boardCards(YOUNG_SERPENT.name)).toHaveLength(0)
    expect(log()).toContain('You fused Cinder Wolf and Young Sea Serpent into Steam Hydra')
  })

  it('asks you to pick the materials when more than one pair works', () => {
    const state = yourTurn(STEAM_HYDRA)
    placeCreature(state, 0, CINDER_WOLF)
    placeCreature(state, 0, CINDER_WOLF)
    placeCreature(state, 0, YOUNG_SERPENT)
    render(<Battle initialState={state} />)

    fireEvent.click(handCard(STEAM_HYDRA.name))
    expect(status()).toBe('Choose the two creatures to fuse.')

    // Materials can be picked in any order: the serpent first, then the second wolf.
    fireEvent.click(boardCards(YOUNG_SERPENT.name)[0])
    expect(status()).toBe('Choose one more creature to fuse.')
    expect(boardCards(YOUNG_SERPENT.name)[0].className).toContain('highlight-selected')
    fireEvent.click(boardCards(CINDER_WOLF.name)[1])

    expect(boardCards(STEAM_HYDRA.name)).toHaveLength(1)
    expect(boardCards(CINDER_WOLF.name)).toHaveLength(1)
    expect(log()).toContain('You fused Cinder Wolf and Young Sea Serpent into Steam Hydra')
  })

  it('cancels picking when the fusion card is clicked again', () => {
    const state = yourTurn(STEAM_HYDRA)
    placeCreature(state, 0, CINDER_WOLF)
    placeCreature(state, 0, CINDER_WOLF)
    placeCreature(state, 0, YOUNG_SERPENT)
    render(<Battle initialState={state} />)

    fireEvent.click(handCard(STEAM_HYDRA.name))
    fireEvent.click(handCard(STEAM_HYDRA.name))

    expect(screen.queryByRole('status')?.textContent ?? '').not.toContain('Choose')
    expect(handCard(STEAM_HYDRA.name).className).not.toContain('highlight-selected')
  })

  it('keeps a fusion card you cannot fuse dimmed, and says which materials are missing', () => {
    const state = yourTurn(STEAM_HYDRA)
    placeCreature(state, 0, CINDER_WOLF)
    render(<Battle initialState={state} />)

    expect(handCard(STEAM_HYDRA.name).className).toContain('dimmed')
    expect(boardCards(CINDER_WOLF.name)[0].className).not.toContain('highlight-fusion')

    fireEvent.click(handCard(STEAM_HYDRA.name))
    expect(status()).toBe(
      'Steam Hydra needs Cinder Wolf and Young Sea Serpent on your board. Missing: Young Sea Serpent.',
    )
  })

  it('shows the selected equipment targets in orange, ahead of the fusion glow', () => {
    const state = yourTurn(STEAM_HYDRA, getCard('fire-flame-blade'))
    placeCreature(state, 0, CINDER_WOLF)
    placeCreature(state, 0, YOUNG_SERPENT)
    render(<Battle initialState={state} />)
    expect(boardCards(CINDER_WOLF.name)[0].className).toContain('highlight-fusion')

    fireEvent.click(handCard('Flame Blade'))

    for (const name of [CINDER_WOLF.name, YOUNG_SERPENT.name]) {
      expect(boardCards(name)[0].className).toContain('highlight-equip')
      expect(boardCards(name)[0].className).not.toContain('highlight-fusion')
    }
  })

  it('shows the selected evolve card target in purple, ahead of the fusion glow', () => {
    const youngGriffin = getCard('wind-young-griffin') // a Sandstorm Bastion material that also evolves into Griffin
    const state = yourTurn(getCard('earth-sandstorm-bastion'), getCard('wind-griffin'))
    placeCreature(state, 0, getCard('earth-young-stone-golem'))
    placeCreature(state, 0, youngGriffin)
    render(<Battle initialState={state} />)
    expect(boardCards(youngGriffin.name)[0].className).toContain('highlight-fusion')

    fireEvent.click(handCard('Griffin'))

    expect(status()).toBe('Choose a creature to evolve, or play it at full cost.')
    expect(boardCards(youngGriffin.name)[0].className).toContain('highlight-evolve')
    expect(boardCards(youngGriffin.name)[0].className).not.toContain('highlight-fusion')
  })

  it('drops the fusion glow from creatures the selected evolve or equipment card cannot use', () => {
    // Evolve: Griffin can only evolve Young Griffin, so Young Stone Golem loses its teal glow.
    const youngGolem = getCard('earth-young-stone-golem')
    const evolveState = yourTurn(getCard('earth-sandstorm-bastion'), getCard('wind-griffin'))
    placeCreature(evolveState, 0, youngGolem)
    placeCreature(evolveState, 0, getCard('wind-young-griffin'))
    render(<Battle initialState={evolveState} />)
    expect(boardCards(youngGolem.name)[0].className).toContain('highlight-fusion')
    fireEvent.click(handCard('Griffin'))
    expect(boardCards(youngGolem.name)[0].className).not.toContain('highlight-fusion')
    cleanup()

    // Equipment: a wolf already holding 2 equipment can't take Flame Blade, so it loses its teal glow too.
    const equipState = yourTurn(STEAM_HYDRA, getCard('fire-flame-blade'))
    const wolf = placeCreature(equipState, 0, CINDER_WOLF)
    placeCreature(equipState, 0, YOUNG_SERPENT)
    equipState.players[0].creatures.find((c) => c.uid === wolf)!.equipment.push(
      { uid: nextUid++, card: getCard('water-tide-shell') },
      { uid: nextUid++, card: getCard('wind-gale-boots') },
    )
    render(<Battle initialState={equipState} />)
    expect(boardCards(CINDER_WOLF.name)[0].className).toContain('highlight-fusion')
    fireEvent.click(handCard('Flame Blade'))
    expect(boardCards(YOUNG_SERPENT.name)[0].className).toContain('highlight-equip')
    expect(boardCards(CINDER_WOLF.name)[0].className).not.toContain('highlight-fusion')
    expect(boardCards(CINDER_WOLF.name)[0].className).not.toContain('highlight-equip')
  })

  it('shows which two creatures a fusion card is made from', () => {
    render(<Battle initialState={yourTurn(STEAM_HYDRA)} />)
    expect(within(handCard(STEAM_HYDRA.name)).getByText('Fusion of Cinder Wolf + Young Sea Serpent')).toBeTruthy()
  })
})

describe('CPU fusion log', () => {
  it('describes the CPU fusing', () => {
    const state = expectOk(applyAction(newBattle(), { type: 'endTurn' }))
    const cpu = state.players[1]
    const wolf = placeCreature(state, 1, CINDER_WOLF)
    const serpent = placeCreature(state, 1, YOUNG_SERPENT)
    const hydra = nextUid++
    cpu.hand = [{ uid: hydra, card: STEAM_HYDRA }]
    expect(describeCpuMove(state, { type: 'fuse', cardUid: hydra, materialUids: [wolf, serpent] })).toBe(
      'CPU fused Cinder Wolf and Young Sea Serpent into Steam Hydra',
    )
  })

  it('logs the CPU fusing on its turn', async () => {
    const state = expectOk(applyAction(newBattle(), { type: 'endTurn' }))
    const cpu = state.players[1]
    cpu.mana = 10
    cpu.creatures = []
    cpu.hand = [{ uid: nextUid++, card: STEAM_HYDRA }]
    placeCreature(state, 1, CINDER_WOLF)
    placeCreature(state, 1, YOUNG_SERPENT)
    render(<Battle initialState={state} cpuDelayMs={20} />)

    await waitFor(() => expect(log()).toContain('CPU fused Cinder Wolf and Young Sea Serpent into Steam Hydra'))
  })
})
