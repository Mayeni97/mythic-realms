// @vitest-environment jsdom
// The How to Play guide: the button opens and closes it, Escape closes it,
// it opens by itself on the first visit only, and keyboard focus moves into it.
// It also checks the guide against the engine, so a rule change that leaves the
// guide's text behind fails here.

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  DEFAULT_SETTINGS,
  MAX_COPIES,
  MAX_DISCARDS,
  MAX_EQUIPMENT,
  PACK_COUNT,
  PACK_SIZE,
  applyAction,
  getCard,
  type MatchState,
} from '../../src/engine'
import { Battle } from '../../src/ui/Battle'
import { GUIDE_SECTIONS } from '../../src/ui/guideText'
import { HowToPlay } from '../../src/ui/HowToPlay'
import { clearGuideSeen, hasSeenGuide, markGuideSeen } from '../../src/ui/guideStorage'
import { newBattle } from '../../src/ui/matchSetup'
import { SPROUT } from '../fixtures/testCards'
import { expectOk, giveToHand, newMatch, placeCreature } from '../helpers'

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
    expect(guide()!.textContent).toContain('Enemies must attack your Guard creatures first, unless the attacker has Flying.')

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

  it('focuses Close without scrolling to it, so the long guide opens at the top', () => {
    const focus = vi.spyOn(HTMLElement.prototype, 'focus')
    render(<HowToPlay onClose={() => {}} />)
    const close = screen.getByRole('button', { name: 'Close' })

    expect(document.activeElement).toBe(close)
    const closeCalls = focus.mock.contexts.flatMap((element, i) => (element === close ? [focus.mock.calls[i]] : []))
    expect(closeCalls).toEqual([[{ preventScroll: true }]])
    focus.mockRestore()
  })

  it('puts focus on End turn when closed on your own turn', () => {
    render(<Battle />)
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))

    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'End turn' }))
  })
})

describe('How to Play guide matches the engine', () => {
  const S = DEFAULT_SETTINGS

  /** The guide's text, rendered on its own. */
  function guideText(): string {
    render(<HowToPlay onClose={() => {}} />)
    return guide()!.textContent!
  }

  /** End the active player's turn. */
  const endTurn = (state: MatchState) => expectOk(applyAction(state, { type: 'endTurn' }))

  it('has the six sections, in order', () => {
    render(<HowToPlay onClose={() => {}} />)
    const headings = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)
    expect(headings).toEqual(['Basics', 'Your turn', 'Card types', 'Keywords', 'Special moves', 'Packs and decks'])
  })

  it('quotes the starting HP, deck size, opening hand and board limits', () => {
    const text = guideText()
    const match = newMatch()
    expect(match.players[0].hp).toBe(S.startingHp)
    expect(text).toContain(`Bring the CPU's HP from ${S.startingHp} to 0`)
    expect(text).toContain(`You each have a ${S.deckSize} card deck.`)
    expect(match.players[0].hand).toHaveLength(S.openingHandSize)
    expect(text).toContain(`You start with ${S.openingHandSize} cards`)
    expect(text).toContain(`up to ${S.maxCreatures} creatures, ${S.maxTraps} face down traps and 1 environment`)
  })

  it('describes mana, the skipped first draw and the second player bonus as the engine plays them', () => {
    const text = guideText()
    expect(text).toContain('You get 1 mana on your first turn, 2 on your second, and so on.')
    expect(text).toContain(`up to ${S.reserveCap}. Cards use this turn's mana first, then the reserve.`)
    expect(text).toContain('skip your first draw; after that you draw 1 card at the start of each turn.')
    expect(text).toContain('The CPU, going second, gets +1 mana on each of its first 2 turns.')

    // Your first turn: 1 mana and no draw.
    let state = newMatch()
    expect(state.players[0].mana).toBe(1)
    expect(state.players[0].hand).toHaveLength(S.openingHandSize)
    // The CPU's first turn: 1 mana + 1 bonus.
    state = endTurn(state)
    expect(state.players[1].mana).toBe(2)
    // Your second turn: 2 mana, and this time you draw. The CPU's unspent 2 went to its reserve.
    state = endTurn(state)
    expect(state.players[0].mana).toBe(2)
    expect(state.players[0].hand).toHaveLength(S.openingHandSize + 1)
    expect(state.players[1].manaReserve).toBe(2)
    // The CPU's second turn: 2 + 1 bonus. Its third: 3, with no bonus left.
    state = endTurn(state)
    expect(state.players[1].mana).toBe(3)
    state = endTurn(endTurn(state))
    expect(state.players[1].mana).toBe(3)
  })

  it('describes an empty deck as the engine handles it: no draw, no damage', () => {
    expect(guideText()).toContain('When your deck runs out you just stop drawing. Nothing else happens: no damage')
    let state = newMatch()
    state.players[0].deck = []
    const hand = state.players[0].hand.length
    state = endTurn(endTurn(state))
    expect(state.players[0].hand).toHaveLength(hand)
    expect(state.players[0].hp).toBe(S.startingHp)
    expect(state.winner).toBeNull()
  })

  it('quotes the trap slot limit, which the engine enforces', () => {
    expect(guideText()).toContain(`set it face down in a free trap slot (up to ${S.maxTraps})`)
    const state = newMatch()
    state.players[0].mana = 99
    const trap = getCard('earth-spike-pit')
    let next = state
    for (let i = 0; i < S.maxTraps; i++) next = expectOk(applyAction(next, { type: 'setTrap', cardUid: giveToHand(next, 0, trap) }))
    expect(applyAction(next, { type: 'setTrap', cardUid: giveToHand(next, 0, trap) }).ok).toBe(false)
  })

  it('quotes the equipment limit per creature, which the engine enforces', () => {
    expect(guideText()).toContain(`Up to ${MAX_EQUIPMENT} per creature.`)
    const state = newMatch()
    state.players[0].mana = 99
    const target = placeCreature(state, 0, SPROUT)
    const blade = getCard('fire-flame-blade')
    let next = state
    for (let i = 0; i < MAX_EQUIPMENT; i++) {
      next = expectOk(applyAction(next, { type: 'equip', cardUid: giveToHand(next, 0, blade), targetUid: target }))
    }
    expect(applyAction(next, { type: 'equip', cardUid: giveToHand(next, 0, blade), targetUid: target }).ok).toBe(false)
  })

  it('quotes the pack and deck building numbers', () => {
    const text = guideText()
    expect(text).toContain(`Open ${PACK_COUNT} packs of ${PACK_SIZE} cards`)
    expect(text).toContain('Each pack has 8 creatures, 2 spells, 2 traps, 1 equipment, 1 environment and 1 rare.')
    expect(text).toContain(`You can discard up to ${MAX_DISCARDS}`)
    expect(text).toContain(`Build exactly ${S.deckSize} cards from the packs you kept, with at most ${MAX_COPIES} copies of any card.`)
  })

  it('quotes example cards as they are now', () => {
    const text = guideText()
    expect(text).toContain('2 mana for Fire Drake, not 4')
    expect(text).toContain('Cinder Wolf and Young Sea Serpent into Steam Hydra')
    expect(text).toContain('Grave Call brings back the most recent one costing 4 or less')
    expect(text).toContain('Serene Lake → Frozen Lake and Sunlit Sanctum → Radiant Cathedral')
  })

  it('covers evolving straight away, which the battle screen does when there is no choice to make', () => {
    // The guide: the steps for evolving mention the instant case, and the choices for the other cases.
    const how = GUIDE_SECTIONS.flatMap((s) => s.entries).find((e) => e.name === 'Evolving')!.how!
    expect(how).toMatch(/straight away|at once|immediately/i)
    expect(how).toMatch(/only one creature/i)
    expect(how).toMatch(/afford the full cost/i)
    expect(how).toContain('Play at full cost')

    // The battle screen: one Young Fire Drake on the board, and 2 mana is too little for Fire Drake's
    // full cost, so clicking Fire Drake evolves at once: no creature to pick, no full cost button.
    markGuideSeen()
    const state = newBattle()
    state.players[0].mana = 2
    state.players[0].manaReserve = 0
    placeCreature(state, 0, getCard('fire-young-fire-drake'))
    const drake = getCard('fire-fire-drake')
    expect(drake.cost).toBeGreaterThan(2)
    giveToHand(state, 0, drake)
    const { container } = render(<Battle initialState={state} />)

    const inHand = [...container.querySelectorAll('.hand .card')].find((c) => c.textContent!.includes(drake.name))!
    fireEvent.click(inHand)

    const playerSide = within(screen.getByRole('region', { name: 'Player' }))
    expect(playerSide.getByText(drake.name)).toBeDefined()
    expect(screen.queryByRole('button', { name: /Play at full cost/ })).toBeNull()
  })

  it('points to the Report a bug link', () => {
    expect(guideText()).toContain('Click "Report a bug" at the top right')
    render(<Battle />)
    expect(screen.getAllByRole('link', { name: 'Report a bug' }).length).toBeGreaterThan(0)
  })
})
