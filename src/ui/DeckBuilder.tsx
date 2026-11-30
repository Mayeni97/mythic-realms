// Deck builder: the player's pool of kept cards on one side and their deck on
// the other. Clicking a pool card adds a copy to the deck; clicking a deck row
// takes one out. Start match only works once validateDeck finds no problems.

import { useState } from 'react'
import { DEFAULT_SETTINGS, MAX_COPIES, deckWarnings, validateDeck, type Card as CardData } from '../engine'
import { Card } from './Card'
import './packs.css'

/** Costs shown as their own bar in the mana chart. Higher costs share the last bar. */
const CHART_COSTS = [1, 2, 3, 4, 5, 6]
const CHART_TOP = 7

export interface DeckBuilderProps {
  pool: readonly CardData[]
  deck: readonly CardData[]
  onDeckChange: (deck: CardData[]) => void
  onStart: () => void
  onNewPacks: () => void
}

/** One entry per card id with how many copies there are, cheapest first, then by name. */
function grouped(cards: readonly CardData[]): { card: CardData; count: number }[] {
  const groups = new Map<string, { card: CardData; count: number }>()
  for (const card of cards) {
    const group = groups.get(card.id)
    if (group) group.count++
    else groups.set(card.id, { card, count: 1 })
  }
  return [...groups.values()].sort((a, b) => a.card.cost - b.card.cost || a.card.name.localeCompare(b.card.name))
}

export function DeckBuilder({ pool, deck, onDeckChange, onStart, onNewPacks }: DeckBuilderProps) {
  const [confirmNewPacks, setConfirmNewPacks] = useState(false)
  const size = DEFAULT_SETTINGS.deckSize
  const inDeck = new Map<string, number>()
  for (const card of deck) inDeck.set(card.id, (inDeck.get(card.id) ?? 0) + 1)
  const problems = validateDeck(deck, pool)
  const warnings = deckWarnings(deck)

  /** Why a copy of this pool card can't be added right now, or null if it can. */
  function addBlocker(card: CardData, owned: number): string | null {
    const used = inDeck.get(card.id) ?? 0
    if (used >= owned) return 'All your copies are in the deck'
    if (used >= MAX_COPIES) return `At most ${MAX_COPIES} copies`
    if (deck.length >= size) return 'Your deck is full'
    return null
  }

  function add(card: CardData) {
    onDeckChange([...deck, card])
  }

  function remove(id: string) {
    const index = deck.findIndex((card) => card.id === id)
    if (index !== -1) onDeckChange([...deck.slice(0, index), ...deck.slice(index + 1)])
  }

  return (
    <main className="screen builder-screen">
      <section className="builder-pool" aria-label="Your pool">
        <h2>Your pool ({pool.length} cards)</h2>
        <div className="pool-cards">
          {grouped(pool).map(({ card, count }) => {
            const blocker = addBlocker(card, count)
            const left = count - (inDeck.get(card.id) ?? 0)
            return (
              <div key={card.id} className="pool-card" title={blocker ?? `Add ${card.name} to your deck`}>
                <Card card={card} dimmed={blocker !== null} onClick={blocker === null ? () => add(card) : undefined} />
                <span className="copies-badge">×{left} left</span>
              </div>
            )
          })}
        </div>
      </section>

      <section className="builder-deck" aria-label="Your deck">
        <h2 className={deck.length === size ? 'deck-count full' : 'deck-count'}>
          Deck: {deck.length} / {size}
        </h2>
        <ManaChart deck={deck} />
        {deck.length === 0 ? (
          <p className="hint">Click cards in your pool to add them.</p>
        ) : (
          <ul className="deck-list">
            {grouped(deck).map(({ card, count }) => (
              <li key={card.id}>
                <button type="button" className="deck-row" onClick={() => remove(card.id)}
                  aria-label={`Take ${card.name} out, ${count} in deck`}
                >
                  <span className="deck-row-cost">{card.cost}</span>
                  <span className="deck-row-name">{card.name}</span>
                  <span className="deck-row-count">×{count}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {warnings.length > 0 && (
          <ul className="deck-warnings" aria-label="Warnings">
            {warnings.map((warning) => (
              <li key={warning}>⚠ {warning}</li>
            ))}
          </ul>
        )}
        <div className="builder-actions">
          <button type="button" className="big-button" onClick={onStart} disabled={problems.length > 0}>
            Start match
          </button>
          {confirmNewPacks ? (
            <>
              <button type="button" className="big-button danger" onClick={onNewPacks}>
                Throw away this pool
              </button>
              <button type="button" className="big-button secondary" onClick={() => setConfirmNewPacks(false)}>
                Cancel
              </button>
            </>
          ) : (
            <button type="button" className="big-button secondary" onClick={() => setConfirmNewPacks(true)}>
              Open new packs
            </button>
          )}
        </div>
      </section>
    </main>
  )
}

/** A bar for each mana cost, showing how many deck cards cost that much. */
function ManaChart({ deck }: { deck: readonly CardData[] }) {
  const counts = [...CHART_COSTS, CHART_TOP].map((cost) => ({
    label: cost === CHART_TOP ? `${CHART_TOP}+` : String(cost),
    count: deck.filter((card) => (cost === CHART_TOP ? card.cost >= CHART_TOP : card.cost === cost)).length,
  }))
  const tallest = Math.max(1, ...counts.map((c) => c.count))
  return (
    <figure className="mana-chart" aria-label="Mana costs">
      {counts.map(({ label, count }) => (
        <div key={label} className="mana-bar" aria-label={`Cost ${label}: ${count} cards`}>
          <span className="mana-bar-count">{count}</span>
          <div className="mana-bar-fill" style={{ height: `${(count / tallest) * 100}%` }} />
          <span className="mana-bar-label">{label}</span>
        </div>
      ))}
    </figure>
  )
}
