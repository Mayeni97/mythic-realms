// @vitest-environment jsdom
// The start screen, pack opening, deck builder and saved packs, driven through App.

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../../src/App'
import {
  PACK_COUNT,
  PACK_SIZE,
  buildCpuDeck,
  createPackSession,
  getCard,
  keepPack,
  keptPool,
  type PackSession,
} from '../../src/engine'
import { clearSavedPacks, loadSavedPacks, saveSavedPacks, unknownCardsMessage } from '../../src/ui/deckStorage'
import { VERSION, VERSION_LABEL } from '../../src/ui/release'
import { markGuideSeen } from '../../src/ui/guideStorage'
import { VictoryScreen } from '../../src/ui/VictoryScreen'

afterEach(cleanup)
beforeEach(() => {
  clearSavedPacks()
  markGuideSeen()
})

const SAVE_KEY = 'mythic-realms:packs'
const button = (name: string | RegExp) => screen.getByRole('button', { name })
const packCards = (container: HTMLElement) => container.querySelectorAll('.pack-card')

/** The saved packs and deck if they load, otherwise null. */
function loadedPacks() {
  const result = loadSavedPacks()
  return result.status === 'loaded' ? result.saved : null
}

/** A session with every pack kept. */
function finishedSession(seed = 11): PackSession {
  let s = createPackSession(seed, ['Fire', 'Water'])
  for (let i = 0; i < PACK_COUNT; i++) s = keepPack(s)
  return s
}

describe('start screen', () => {
  it('offers Open packs and Quick match', () => {
    render(<App />)
    expect(button('Open packs')).toBeDefined()
    fireEvent.click(button('Quick match'))
    expect(button('End turn')).toBeDefined()
  })

  it('shows the version and a Report a bug link with no seed', () => {
    render(<App />)
    expect(screen.getByLabelText('Game version').textContent).toBe(VERSION_LABEL)
    const link = screen.getByRole('link', { name: 'Report a bug' }) as HTMLAnchorElement
    expect(link.target).toBe('_blank')
    const body = new URL(link.href).searchParams.get('body')!
    expect(body).toContain(`## Seed\nnone`)
  })

  it('shows the version and a Report a bug link with the match seed on the battle screen', () => {
    render(<App />)
    fireEvent.click(button('Quick match'))
    const seed = screen.getByLabelText('Match seed').textContent!.replace('Seed ', '')
    expect(screen.getByLabelText('Game version').textContent).toBe(VERSION_LABEL)
    const body = new URL((screen.getByRole('link', { name: 'Report a bug' }) as HTMLAnchorElement).href).searchParams.get('body')!
    expect(body).toContain(`## Seed\n${seed}`)
  })
})

describe('pack opening', () => {
  it('needs two elements, then opens 15 card packs with Keep, Discard and the discards left', () => {
    const { container } = render(<App />)
    fireEvent.click(button('Open packs'))

    const open = button('Open packs') as HTMLButtonElement
    expect(open.disabled).toBe(true)
    fireEvent.click(button('Fire'))
    expect(open.disabled).toBe(true)
    fireEvent.click(button('Water'))
    expect(button('Fire').getAttribute('aria-pressed')).toBe('true')
    expect(open.disabled).toBe(false)
    fireEvent.click(open)

    expect(screen.getByRole('heading', { name: 'Pack 1 of 5' })).toBeDefined()
    expect(packCards(container)).toHaveLength(PACK_SIZE)
    expect(screen.getByText('2 discards left')).toBeDefined()

    fireEvent.click(button('Discard pack'))
    expect(screen.getByRole('heading', { name: 'Pack 2 of 5' })).toBeDefined()
    expect(screen.getByText('1 discard left')).toBeDefined()
    expect(loadedPacks()?.session.decisions).toEqual(['discarded'])
  })

  it('picks a third element in place of the oldest one', () => {
    render(<App />)
    fireEvent.click(button('Open packs'))
    for (const element of ['Fire', 'Water', 'Earth']) fireEvent.click(button(element))
    expect(button('Fire').getAttribute('aria-pressed')).toBe('false')
    expect(button('Water').getAttribute('aria-pressed')).toBe('true')
    expect(button('Earth').getAttribute('aria-pressed')).toBe('true')
  })

  it('turns Discard off once no discards are left', () => {
    render(<App />)
    fireEvent.click(button('Open packs'))
    fireEvent.click(button('Mixed (all six)'))
    fireEvent.click(button('Discard pack'))
    fireEvent.click(button('Discard pack'))
    expect((button('Discard pack') as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByText('0 discards left')).toBeDefined()
  })

  it('goes to the deck builder after the last pack', () => {
    render(<App />)
    fireEvent.click(button('Open packs'))
    fireEvent.click(button('Mixed (all six)'))
    for (let i = 0; i < PACK_COUNT; i++) fireEvent.click(button('Keep pack'))
    expect(screen.getByRole('heading', { name: `Your pool (${PACK_COUNT * PACK_SIZE} cards)` })).toBeDefined()
    expect(screen.getByRole('heading', { name: 'Deck: 0 / 40' })).toBeDefined()
  })

  it('carries on with the same pack after a refresh, instead of opening new ones', () => {
    const session = keepPack(createPackSession(4, ['Earth', 'Wind']))
    saveSavedPacks({ session, deck: [] })
    const { container } = render(<App />)
    expect(screen.getByText('Carry on with your saved packs and deck.')).toBeDefined()
    fireEvent.click(button('Open packs'))

    expect(screen.getByRole('heading', { name: 'Pack 2 of 5' })).toBeDefined()
    const shown = [...packCards(container)].map((el) => el.querySelector('.card')?.getAttribute('aria-label'))
    expect(shown).toEqual(session.packs[1].map((c) => c.name))
  })
})

describe('deck builder', () => {
  function renderBuilder(session: PackSession, deck = buildCpuDeck(keptPool(session))) {
    saveSavedPacks({ session, deck })
    render(<App />)
    fireEvent.click(button('Open packs'))
  }

  it('only starts a match with a valid 40 card deck', () => {
    renderBuilder(finishedSession())
    const start = button('Start match') as HTMLButtonElement
    expect(start.disabled).toBe(false)

    const deckList = within(screen.getByRole('region', { name: 'Your deck' }))
    fireEvent.click(deckList.getAllByRole('button', { name: /^Take .* out, \d in deck$/ })[0])
    expect(screen.getByRole('heading', { name: 'Deck: 39 / 40' })).toBeDefined()
    expect(start.disabled).toBe(true)
  })

  it('adds a pool card to the deck on click, and saves the deck', () => {
    renderBuilder(finishedSession(), [])
    const pool = within(screen.getByRole('region', { name: 'Your pool' }))
    fireEvent.click(pool.getAllByRole('button')[0])
    expect(screen.getByRole('heading', { name: 'Deck: 1 / 40' })).toBeDefined()
    expect(loadedPacks()?.deck).toHaveLength(1)
  })

  it('shows a mana cost chart for the deck', () => {
    const session = finishedSession()
    const deck = buildCpuDeck(keptPool(session))
    renderBuilder(session, deck)
    const cheap = deck.filter((c) => c.cost === 1).length
    expect(screen.getByLabelText(`Cost 1: ${cheap} cards`)).toBeDefined()
  })

  it('warns about a fusion card without its materials', () => {
    // Find a session whose pool has Steam Hydra, then put it in the deck alone.
    let session = finishedSession(1)
    for (let seed = 1; !keptPool(session).some((c) => c.id === 'fire-steam-hydra'); seed++) session = finishedSession(seed)
    renderBuilder(session, [getCard('fire-steam-hydra')])
    expect(within(screen.getByRole('list', { name: 'Warnings' })).getByText(/Steam Hydra needs/)).toBeDefined()
  })

  it('throws the pool away only after confirming Open new packs', () => {
    renderBuilder(finishedSession())
    fireEvent.click(button('Open new packs'))
    expect(loadedPacks()).not.toBeNull()
    fireEvent.click(button('Throw away this pool'))
    expect(loadedPacks()).toBeNull()
    expect(screen.getByRole('heading', { name: 'Choose your elements' })).toBeDefined()
  })

  it('starts a match with the deck', () => {
    renderBuilder(finishedSession())
    fireEvent.click(button('Start match'))
    expect(button('End turn')).toBeDefined()
  })
})

describe('saved packs', () => {
  it('opens the app with an empty deck when a saved deck entry is not a card id', () => {
    const session = finishedSession()
    saveSavedPacks({ session, deck: keptPool(session).slice(0, 3) })
    const data = JSON.parse(window.localStorage.getItem(SAVE_KEY)!)
    // An object whose toString is null can't be turned into text with String().
    data.deck[1] = { toString: null }
    window.localStorage.setItem(SAVE_KEY, JSON.stringify(data))

    expect(loadedPacks()?.deck).toEqual([])
    render(<App />)
    fireEvent.click(button('Open packs'))
    expect(screen.getByRole('heading', { name: 'Deck: 0 / 40' })).toBeDefined()
  })

  it('saves the game version with the packs', () => {
    saveSavedPacks({ session: finishedSession(), deck: [] })
    expect(JSON.parse(window.localStorage.getItem(SAVE_KEY)!).version).toBe(VERSION)
  })

  /** Save a finished session, then swap one pack card for an id this version doesn't know. Returns the stored text. */
  function saveWithUnknownCard(version: string | undefined): string {
    saveSavedPacks({ session: finishedSession(), deck: [] })
    const data = JSON.parse(window.localStorage.getItem(SAVE_KEY)!)
    data.version = version
    data.packs[4][0] = 'fire-card-from-the-future'
    const text = JSON.stringify(data)
    window.localStorage.setItem(SAVE_KEY, text)
    return text
  }

  it('keeps a save with an unknown card untouched and says why it cannot be loaded', () => {
    const text = saveWithUnknownCard('0.2.0')
    expect(loadSavedPacks()).toEqual({ status: 'unknownCards', savedVersion: '0.2.0' })

    render(<App />)
    expect(screen.getByRole('status').textContent).toBe(
      `Your saved packs were made with version v0.2.0 and can't be loaded in ${VERSION_LABEL}. ` +
        "They're kept in case you switch back. Opening new packs will replace them.",
    )
    expect(screen.queryByText('Carry on with your saved packs and deck.')).toBeNull()
    expect(window.localStorage.getItem(SAVE_KEY)).toBe(text)

    // Opening new packs is the way forward, and replaces the old save.
    fireEvent.click(button('Open packs'))
    expect(window.localStorage.getItem(SAVE_KEY)).toBe(text)
    fireEvent.click(button('Fire'))
    fireEvent.click(button('Water'))
    fireEvent.click(button('Open packs'))
    expect(loadedPacks()?.session.choice).toEqual(['Fire', 'Water'])
  })

  it('loads the packs with an empty deck when only the saved deck has an unknown card', () => {
    const session = finishedSession()
    saveSavedPacks({ session, deck: keptPool(session).slice(0, 3) })
    const data = JSON.parse(window.localStorage.getItem(SAVE_KEY)!)
    data.deck[1] = 'fire-card-from-the-future'
    window.localStorage.setItem(SAVE_KEY, JSON.stringify(data))

    const result = loadSavedPacks()
    expect(result.status).toBe('loaded')
    expect(loadedPacks()?.session.packs.map((pack) => pack.map((card) => card.id))).toEqual(data.packs)
    expect(loadedPacks()?.deck).toEqual([])
  })

  it('says "an older version" for a save made before versions were stored', () => {
    saveWithUnknownCard(undefined)
    expect(loadSavedPacks()).toEqual({ status: 'unknownCards', savedVersion: null })
    expect(unknownCardsMessage(null)).toMatch(/^Your saved packs were made with an older version and/)
  })
})

describe('victory screen after a pack match', () => {
  it('offers Same deck and New packs', () => {
    const onPlayAgain = vi.fn()
    const onNewPacks = vi.fn()
    render(<VictoryScreen winnerLabel="You" onPlayAgain={onPlayAgain} onNewPacks={onNewPacks} />)
    fireEvent.click(button('Same deck'))
    fireEvent.click(button('New packs'))
    expect(onPlayAgain).toHaveBeenCalledOnce()
    expect(onNewPacks).toHaveBeenCalledOnce()
  })

  it('still offers only Play again after a quick match', () => {
    render(<VictoryScreen winnerLabel="You" onPlayAgain={() => {}} />)
    expect(button('Play again')).toBeDefined()
    expect(screen.queryByRole('button', { name: 'New packs' })).toBeNull()
  })
})
