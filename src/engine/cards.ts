// Card loader: reads src/data/cards.json and checks that every card is valid.
// If any card is broken, loading fails with a list of every problem found.

import rawCards from '../data/cards.json'
import type { ArtStatus, Card, CardType, Element, Keyword, Rarity } from './types'

/**
 * Highest HP + attack + defense a creature may have at each mana cost (spec section 7).
 * Costs 1, 3, 6 and 8 come from the spec; 2, 4 and 5 are estimates between them.
 */
export const POWER_BUDGETS: Readonly<Record<number, number>> = {
  1: 4,
  2: 7,
  3: 10,
  4: 14,
  5: 18,
  6: 22,
  8: 32,
}

const CARD_TYPES: readonly CardType[] = ['creature', 'spell', 'trap', 'equipment', 'environment']
const ELEMENTS: readonly Element[] = ['Fire', 'Water', 'Earth', 'Wind', 'Light', 'Shadow']
const RARITIES: readonly Rarity[] = ['Common', 'Uncommon', 'Rare', 'Legendary', 'Mythic']
const ART_STATUSES: readonly ArtStatus[] = ['placeholder', 'approved']
/** Milestone C allows only these keywords. More are unlocked in later milestones. */
const ALLOWED_KEYWORDS: readonly Keyword[] = ['Charge', 'Flying', 'Guard']

/** Total stat points of a creature: HP + attack + defense. */
export function powerOf(card: Card): number {
  return (card.hp ?? 0) + (card.attack ?? 0) + (card.defense ?? 0)
}

// ---------- Small checking helpers ----------

type RawCard = Record<string, unknown>

function isString(value: unknown): value is string {
  return typeof value === 'string'
}

function isWholeNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0
}

function isOneOf<T extends string>(value: unknown, allowed: readonly T[]): value is T {
  return isString(value) && (allowed as readonly string[]).includes(value)
}

/** Check one card on its own. Returns a list of problems (empty means the card is fine). */
function checkCard(raw: RawCard): string[] {
  const problems: string[] = []

  for (const field of ['id', 'name', 'family', 'effectText', 'evolvesFrom', 'artPrompt', 'artFile']) {
    if (!isString(raw[field])) problems.push(`"${field}" must be a string`)
  }
  for (const field of ['id', 'name', 'family', 'artPrompt']) {
    if (raw[field] === '') problems.push(`"${field}" must not be empty`)
  }

  if (!isOneOf(raw.type, CARD_TYPES)) problems.push(`"type" must be one of ${CARD_TYPES.join(', ')}`)
  if (!isOneOf(raw.element, ELEMENTS)) problems.push(`"element" must be one of ${ELEMENTS.join(', ')}`)
  if (!isOneOf(raw.rarity, RARITIES)) problems.push(`"rarity" must be one of ${RARITIES.join(', ')}`)
  if (!isOneOf(raw.artStatus, ART_STATUSES)) problems.push(`"artStatus" must be one of ${ART_STATUSES.join(', ')}`)
  if (!isWholeNumber(raw.cost)) problems.push('"cost" must be a whole number of 0 or more')

  if (!Array.isArray(raw.keywords)) {
    problems.push('"keywords" must be a list')
  } else {
    for (const keyword of raw.keywords) {
      if (!isOneOf(keyword, ALLOWED_KEYWORDS)) {
        problems.push(`keyword "${String(keyword)}" is not allowed (use ${ALLOWED_KEYWORDS.join(', ')})`)
      }
    }
  }

  if (!('effect' in raw) || (raw.effect !== null && typeof raw.effect !== 'object')) {
    problems.push('"effect" must be an object or null')
  }

  if (!Array.isArray(raw.fusionOf) || !raw.fusionOf.every(isString)) {
    problems.push('"fusionOf" must be a list of card ids')
  } else if (raw.fusionOf.length !== 0 && raw.fusionOf.length !== 2) {
    problems.push('"fusionOf" must hold exactly two card ids, or be empty')
  }

  // Creatures need stats, and those stats must fit the power budget for their cost.
  if (raw.type === 'creature') {
    const statsOk = ['hp', 'attack', 'defense'].every((field) => isWholeNumber(raw[field]))
    if (!statsOk) {
      problems.push('creatures need whole number "hp", "attack" and "defense"')
    } else if (isWholeNumber(raw.cost)) {
      const budget = POWER_BUDGETS[raw.cost]
      const power = powerOf(raw as unknown as Card)
      if (budget === undefined) {
        problems.push(`no power budget is defined for cost ${raw.cost}`)
      } else if (power > budget) {
        problems.push(`power ${power} is over the budget of ${budget} for cost ${raw.cost}`)
      }
    }
  } else {
    // Other card types may leave stats out, but any stat that is present must be valid.
    for (const field of ['hp', 'attack', 'defense']) {
      if (raw[field] !== undefined && !isWholeNumber(raw[field])) {
        problems.push(`"${field}" must be a whole number of 0 or more, or left out`)
      }
    }
  }

  return problems
}

/**
 * Check a whole card list: each card on its own, then the links between cards
 * (no duplicate ids, every evolvesFrom and fusionOf points to a real card).
 * Returns the cards with their proper type, or throws listing every problem.
 */
export function validateCards(data: unknown): Card[] {
  if (!Array.isArray(data)) throw new Error('Card data must be a list of cards.')

  const problems: string[] = []
  const seenIds = new Set<string>()

  data.forEach((raw: unknown, index) => {
    if (typeof raw !== 'object' || raw === null) {
      problems.push(`Card #${index}: must be an object`)
      return
    }
    const card = raw as RawCard
    const label = isString(card.id) && card.id !== '' ? card.id : `#${index}`

    for (const problem of checkCard(card)) problems.push(`Card ${label}: ${problem}`)

    if (isString(card.id)) {
      if (seenIds.has(card.id)) problems.push(`Card ${label}: duplicate id`)
      seenIds.add(card.id)
    }
  })

  // Links can only be checked once every id is known.
  for (const raw of data as RawCard[]) {
    if (typeof raw !== 'object' || raw === null) continue
    const from = raw.evolvesFrom
    if (isString(from) && from !== '') {
      if (from === raw.id) problems.push(`Card ${String(raw.id)}: cannot evolve from itself`)
      else if (!seenIds.has(from)) problems.push(`Card ${String(raw.id)}: evolvesFrom "${from}" is not a real card`)
    }
    if (Array.isArray(raw.fusionOf)) {
      for (const material of raw.fusionOf) {
        if (isString(material) && !seenIds.has(material)) {
          problems.push(`Card ${String(raw.id)}: fusionOf "${material}" is not a real card`)
        }
      }
    }
  }

  if (problems.length > 0) {
    throw new Error(`Invalid card data (${problems.length} problems):\n- ${problems.join('\n- ')}`)
  }
  return data as Card[]
}

/** Every card in src/data/cards.json, checked when this file is first imported. */
export const STARTER_CARDS: readonly Card[] = validateCards(rawCards)

/** Look up a starter card by id. Throws if the id does not exist. */
export function getCard(id: string): Card {
  const card = STARTER_CARDS.find((c) => c.id === id)
  if (!card) throw new Error(`Unknown card id "${id}".`)
  return card
}
