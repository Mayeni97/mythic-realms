// The battle screen's starting decks: both players get random legal decks
// built the same way as the simulator's, so every card type can reach either player.

import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, MAX_COPIES, randomDeck, type CardType, type MatchState, type PlayerIndex } from '../src/engine'
import { newBattle } from '../src/ui/matchSetup'

const CARD_TYPES: readonly CardType[] = ['creature', 'spell', 'trap', 'equipment', 'environment']

/** Every card a player starts with: the opening hand plus the rest of the deck. */
function startingCards(state: MatchState, player: PlayerIndex) {
  const { hand, deck } = state.players[player]
  return [...hand, ...deck].map((c) => c.card)
}

/** Card ids sorted, so two decks can be compared whatever order they were shuffled into. */
const sortedIds = (cards: readonly { id: string }[]) => cards.map((c) => c.id).sort()

describe('starting decks', () => {
  it('builds the same two decks as the simulator for the same seed', () => {
    for (const seed of [1, 2026, 123456]) {
      const player = randomDeck(seed)
      const cpu = randomDeck(player.rngState)
      const state = newBattle(seed)
      expect(sortedIds(startingCards(state, 0))).toEqual(sortedIds(player.deck))
      expect(sortedIds(startingCards(state, 1))).toEqual(sortedIds(cpu.deck))
    }
  })

  it('gives each player a full deck with at most MAX_COPIES of any card', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const state = newBattle(seed)
      for (const player of [0, 1] as const) {
        const cards = startingCards(state, player)
        expect(cards).toHaveLength(DEFAULT_SETTINGS.deckSize)
        const copies = new Map<string, number>()
        for (const card of cards) copies.set(card.id, (copies.get(card.id) ?? 0) + 1)
        expect(Math.max(...copies.values())).toBeLessThanOrEqual(MAX_COPIES)
      }
    }
  })

  it('lets every card type reach both players across seeds', () => {
    const seen: [Set<CardType>, Set<CardType>] = [new Set(), new Set()]
    for (let seed = 1; seed <= 200; seed++) {
      const state = newBattle(seed)
      for (const player of [0, 1] as const) {
        for (const card of startingCards(state, player)) seen[player].add(card.type)
      }
    }
    for (const player of [0, 1] as const) expect([...seen[player]].sort()).toEqual([...CARD_TYPES].sort())
  })

  it('puts equipment in the player deck for most seeds', () => {
    let withEquipment = 0
    for (let seed = 1; seed <= 200; seed++) {
      if (startingCards(newBattle(seed), 0).some((card) => card.type === 'equipment')) withEquipment++
    }
    expect(withEquipment).toBeGreaterThan(180)
  })
})
