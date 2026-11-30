// Card loader: reads every card set in src/data/sets/ and checks that every card is valid.
// If any card is broken, loading fails with a list of every problem found.

import { SET_FILES } from '../data/sets'
import type {
  ArtStatus,
  Card,
  CardEffect,
  CardType,
  EffectAction,
  EffectTarget,
  EffectTrigger,
  Element,
  Keyword,
  Rarity,
} from './types'

/**
 * Highest power (HP + attack + defense + effect cost) a creature may have at each mana cost (spec section 7).
 * Costs 1, 3, 6 and 8 come from the spec; 2, 4, 5 and 7 are estimates between them.
 */
export const POWER_BUDGETS: Readonly<Record<number, number>> = {
  1: 4,
  2: 7,
  3: 10,
  4: 14,
  5: 18,
  6: 22,
  7: 27,
  8: 32,
}

const CARD_TYPES: readonly CardType[] = ['creature', 'spell', 'trap', 'equipment', 'environment']
const ELEMENTS: readonly Element[] = ['Fire', 'Water', 'Earth', 'Wind', 'Light', 'Shadow']
const RARITIES: readonly Rarity[] = ['Common', 'Uncommon', 'Rare', 'Legendary', 'Mythic']
const ART_STATUSES: readonly ArtStatus[] = ['placeholder', 'approved']
/** Milestone C allows only these keywords. More are unlocked in later milestones. */
const ALLOWED_KEYWORDS: readonly Keyword[] = ['Charge', 'Flying', 'Guard']

const TRIGGERS: readonly EffectTrigger[] = ['onSummon', 'onDeath', 'startOfTurn', 'onCast', 'onEnemyAttack', 'onEnemySummon']
const TRAP_TRIGGERS: readonly EffectTrigger[] = ['onEnemyAttack', 'onEnemySummon']
const ACTIONS: readonly EffectAction[] = ['dealDamage', 'heal', 'drawCards', 'restoreDefense', 'cancelAttack', 'revive']
const REVIVE_PICKS = ['top', 'choose'] as const
/** Equipment effects act for the creature they are attached to, so only these triggers make sense. */
const EQUIPMENT_TRIGGERS: readonly EffectTrigger[] = ['startOfTurn', 'onDeath']
const BONUS_FIELDS = ['hpBonus', 'attackBonus', 'defenseBonus'] as const
/** Environments have no body and never touch the enemy's creatures, so they cannot aim at these. */
const ENVIRONMENT_BANNED_TARGETS: readonly EffectTarget[] = ['self', 'randomEnemyCreature', 'allEnemyCreatures']
const TARGETS: readonly EffectTarget[] = [
  'self',
  'enemyPlayer',
  'ownerPlayer',
  'randomEnemyCreature',
  'allEnemyCreatures',
  'allFriendlyCreatures',
  'triggeringCreature',
]
const PLAYER_TARGETS: readonly EffectTarget[] = ['enemyPlayer', 'ownerPlayer']
const ALL_CREATURE_TARGETS: readonly EffectTarget[] = ['allEnemyCreatures', 'allFriendlyCreatures']

/** Stopping an attack is worth this many budget points, whatever the amount. */
export const CANCEL_ATTACK_COST = 3
/** Reviving the most recent creature in the graveyard. */
export const REVIVE_TOP_COST = 3
/** Reviving a creature of the player's choice. */
export const REVIVE_CHOOSE_COST = 5

/**
 * Budget points one effect costs:
 *   - each point of damage, heal or restore costs 1, each card drawn costs 2,
 *     cancelling an attack costs CANCEL_ATTACK_COST, and a revive costs
 *     REVIVE_TOP_COST or REVIVE_CHOOSE_COST,
 *   - doubled if it hits all enemy or all friendly creatures,
 *   - doubled if it fires at the start of every turn.
 */
export function effectCost(effect: CardEffect): number {
  let cost = effect.amount
  if (effect.action === 'drawCards') cost = effect.amount * 2
  if (effect.action === 'cancelAttack') cost = CANCEL_ATTACK_COST
  if (effect.action === 'revive') cost = effect.pick === 'choose' ? REVIVE_CHOOSE_COST : REVIVE_TOP_COST
  if (ALL_CREATURE_TARGETS.includes(effect.target)) cost *= 2
  if (effect.trigger === 'startOfTurn') cost *= 2
  return cost
}

/**
 * Each point of an environment's aura costs this much, since it boosts every
 * matching creature its owner has, not just one.
 */
export const AURA_POINT_COST = 2

/** Spells and traps leave no body on the board, so they get this much extra budget. */
export const SPELL_BUDGET_BONUS = 1

/** A fusion card uses up two creatures to be played, so it gets this much extra budget. */
export const FUSION_BUDGET_BONUS = 3

/** A fusion card is a creature with two material card ids in fusionOf. */
export function isFusion(card: { fusionOf?: readonly unknown[] }): boolean {
  return (card.fusionOf?.length ?? 0) === 2
}

/**
 * The highest power a card may have, or undefined if no budget is defined for its cost.
 * Creatures and equipment use the table; spells and traps get SPELL_BUDGET_BONUS on top,
 * and fusion cards get FUSION_BUDGET_BONUS on top (so a cost 7 fusion gets 27 + 3 = 30).
 */
export function budgetFor(card: Pick<Card, 'type' | 'cost'> & { fusionOf?: readonly unknown[] }): number | undefined {
  const budget = POWER_BUDGETS[card.cost]
  if (budget === undefined) return undefined
  if (card.type === 'spell' || card.type === 'trap') return budget + SPELL_BUDGET_BONUS
  if (card.type === 'creature' && isFusion(card)) return budget + FUSION_BUDGET_BONUS
  return budget
}

/**
 * Total power of a card: HP + attack + defense + equipment bonuses + the cost of
 * its effects. Spells and traps have no stats, so their power is their effect cost.
 * An environment's aura points count AURA_POINT_COST each.
 */
export function powerOf(card: Card): number {
  const stats = (card.hp ?? 0) + (card.attack ?? 0) + (card.defense ?? 0)
  const bonusPoints = (card.hpBonus ?? 0) + (card.attackBonus ?? 0) + (card.defenseBonus ?? 0)
  const bonuses = card.type === 'environment' ? bonusPoints * AURA_POINT_COST : bonusPoints
  return stats + bonuses + card.effects.reduce((sum, effect) => sum + effectCost(effect), 0)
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

/** Check one effect. Returns a list of problems (empty means the effect is fine). */
function checkEffect(value: unknown): string[] {
  if (typeof value !== 'object' || value === null) return ['must be an object']
  const effect = value as RawCard
  const problems: string[] = []
  if (!isOneOf(effect.trigger, TRIGGERS)) problems.push(`"trigger" must be one of ${TRIGGERS.join(', ')}`)
  if (!isOneOf(effect.action, ACTIONS)) problems.push(`"action" must be one of ${ACTIONS.join(', ')}`)
  if (!isOneOf(effect.target, TARGETS)) problems.push(`"target" must be one of ${TARGETS.join(', ')}`)
  if (!isWholeNumber(effect.amount) || effect.amount === 0) problems.push('"amount" must be a whole number of 1 or more')

  // Combinations that make no sense: only players draw cards, and only creatures have defense.
  if (effect.action === 'drawCards' && !isOneOf(effect.target, PLAYER_TARGETS)) {
    problems.push('"drawCards" must target enemyPlayer or ownerPlayer')
  }
  if (effect.action === 'restoreDefense' && isOneOf(effect.target, PLAYER_TARGETS)) {
    problems.push('"restoreDefense" must target creatures, since players have no defense')
  }
  if (effect.action === 'cancelAttack') {
    if (effect.trigger !== 'onEnemyAttack') problems.push('"cancelAttack" needs the "onEnemyAttack" trigger')
    if (effect.target !== 'triggeringCreature') problems.push('"cancelAttack" must target "triggeringCreature"')
    if (effect.amount !== 1) problems.push('"cancelAttack" must have an amount of 1')
  }
  if (effect.action === 'revive') {
    if (!isOneOf(effect.pick, REVIVE_PICKS)) problems.push('"revive" needs "pick" set to "top" or "choose"')
    if (effect.target !== 'ownerPlayer') problems.push('"revive" must target "ownerPlayer" (it uses their graveyard)')
    if (effect.amount !== 1) problems.push('"revive" must have an amount of 1')
    if (effect.maxCost !== undefined && (!isWholeNumber(effect.maxCost) || effect.maxCost === 0)) {
      problems.push('"maxCost" must be a whole number of 1 or more')
    }
  } else if (effect.pick !== undefined || effect.maxCost !== undefined) {
    problems.push('only "revive" can use "pick" and "maxCost"')
  }
  return problems
}

/** Problems for a creature or spell that uses something only traps may use. */
function trapOnlyProblems(effects: RawCard[]): string[] {
  const problems: string[] = []
  if (effects.some((e) => isOneOf(e.trigger, TRAP_TRIGGERS))) {
    problems.push('only traps can use the "onEnemyAttack" and "onEnemySummon" triggers')
  }
  if (effects.some((e) => e.target === 'triggeringCreature')) problems.push('only traps can target "triggeringCreature"')
  if (effects.some((e) => e.action === 'cancelAttack')) problems.push('only traps can use "cancelAttack"')
  return problems
}

/** Check one card on its own. Returns a list of problems (empty means the card is fine). */
function checkCard(raw: RawCard): string[] {
  const problems: string[] = []

  for (const field of ['id', 'set', 'name', 'family', 'effectText', 'evolvesFrom', 'artPrompt', 'artFile']) {
    if (!isString(raw[field])) problems.push(`"${field}" must be a string`)
  }
  for (const field of ['id', 'set', 'name', 'family', 'artPrompt']) {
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

  if (!Array.isArray(raw.effects)) {
    problems.push('"effects" must be a list')
  } else {
    raw.effects.forEach((effect: unknown, index) => {
      for (const problem of checkEffect(effect)) problems.push(`effect #${index + 1}: ${problem}`)
    })
  }

  if (!Array.isArray(raw.fusionOf) || !raw.fusionOf.every(isString)) {
    problems.push('"fusionOf" must be a list of card ids')
  } else if (raw.fusionOf.length !== 0 && raw.fusionOf.length !== 2) {
    problems.push('"fusionOf" must hold exactly two card ids, or be empty')
  } else if (raw.fusionOf.length === 2) {
    if (raw.type !== 'creature') problems.push('only creatures can be fusion cards')
    if (isString(raw.evolvesFrom) && raw.evolvesFrom !== '') problems.push('a fusion card cannot also evolve from a card')
  }

  const allEffects: unknown[] = Array.isArray(raw.effects) ? raw.effects : []
  // Only real objects can be asked for their trigger or target. Anything else
  // was already reported by checkEffect as "must be an object".
  const effects = allEffects.filter((e): e is RawCard => typeof e === 'object' && e !== null)
  // Effect costs count toward power, so the budget can only be checked once the effects are valid.
  const effectsOk = Array.isArray(raw.effects) && raw.effects.every((e) => checkEffect(e).length === 0)
  let statsOk = true

  if (raw.type === 'creature') {
    // Creatures need stats. onCast belongs to spells only.
    statsOk = ['hp', 'attack', 'defense'].every((field) => isWholeNumber(raw[field]))
    if (!statsOk) problems.push('creatures need whole number "hp", "attack" and "defense"')
    if (effects.some((e) => e.trigger === 'onCast')) problems.push('only spells can use the "onCast" trigger')
  } else if (raw.type === 'spell') {
    // Spells have no body: no stats, at least one effect, all onCast, and nothing aimed at "self".
    for (const field of ['hp', 'attack', 'defense']) {
      if (raw[field] !== undefined) problems.push(`spells have no "${field}"`)
    }
    if (allEffects.length === 0) problems.push('spells need at least one effect')
    if (effects.some((e) => e.trigger !== 'onCast')) problems.push('spell effects must use the "onCast" trigger')
    if (effects.some((e) => e.target === 'self')) problems.push('spells cannot target "self", since they leave no body')
  } else if (raw.type === 'equipment') {
    // Equipment boosts a creature: bonuses and/or effects, but no stats of its own.
    for (const field of ['hp', 'attack', 'defense']) {
      if (raw[field] !== undefined) problems.push(`equipment has no "${field}"; use "${field}Bonus"`)
    }
    for (const field of BONUS_FIELDS) {
      if (raw[field] !== undefined && !isWholeNumber(raw[field])) {
        problems.push(`"${field}" must be a whole number of 0 or more, or left out`)
      }
    }
    const hasBonus = BONUS_FIELDS.some((field) => isWholeNumber(raw[field]) && raw[field] > 0)
    if (!hasBonus && allEffects.length === 0) problems.push('equipment needs at least one bonus or effect')
    if (effects.some((e) => !isOneOf(e.trigger, EQUIPMENT_TRIGGERS))) {
      problems.push('equipment effects must use the "startOfTurn" or "onDeath" trigger')
    }
  } else if (raw.type === 'trap') {
    // Traps have no body either, and all their effects share one trap trigger: they fire once.
    for (const field of ['hp', 'attack', 'defense']) {
      if (raw[field] !== undefined) problems.push(`traps have no "${field}"`)
    }
    if (allEffects.length === 0) problems.push('traps need at least one effect')
    if (effects.some((e) => !isOneOf(e.trigger, TRAP_TRIGGERS))) {
      problems.push('trap effects must use the "onEnemyAttack" or "onEnemySummon" trigger')
    } else if (new Set(effects.map((e) => e.trigger)).size > 1) {
      problems.push('all of a trap\'s effects must use the same trigger')
    }
    if (effects.some((e) => e.target === 'self')) problems.push('traps cannot target "self", since they leave no body')
  } else if (raw.type === 'environment') {
    // Environments sit in their own slot: an aura and/or startOfTurn effects, but no stats of their own.
    for (const field of ['hp', 'attack', 'defense']) {
      if (raw[field] !== undefined) problems.push(`environments have no "${field}"; use "${field}Bonus" for the aura`)
    }
    for (const field of BONUS_FIELDS) {
      if (raw[field] !== undefined && !isWholeNumber(raw[field])) {
        problems.push(`"${field}" must be a whole number of 0 or more, or left out`)
      }
    }
    const hasBonus = BONUS_FIELDS.some((field) => isWholeNumber(raw[field]) && raw[field] > 0)
    if (!hasBonus && allEffects.length === 0) problems.push('environments need at least one aura bonus or effect')
    if (effects.some((e) => e.trigger !== 'startOfTurn')) problems.push('environment effects must use the "startOfTurn" trigger')
    if (effects.some((e) => isOneOf(e.target, ENVIRONMENT_BANNED_TARGETS))) {
      problems.push('environment effects cannot target "self" or enemy creatures')
    }
    if (effects.some((e) => e.action === 'revive')) problems.push('environments cannot revive')
  } else {
    // Other card types may leave stats out, but any stat that is present must be valid.
    for (const field of ['hp', 'attack', 'defense']) {
      if (raw[field] !== undefined && !isWholeNumber(raw[field])) {
        problems.push(`"${field}" must be a whole number of 0 or more, or left out`)
      }
    }
  }

  // Trap triggers, triggeringCreature and cancelAttack belong to traps alone, whatever the other type.
  if (raw.type !== 'trap') problems.push(...trapOnlyProblems(effects))

  // Stat bonuses belong to equipment and environments alone.
  if (raw.type !== 'equipment' && raw.type !== 'environment') {
    for (const field of BONUS_FIELDS) {
      if (raw[field] !== undefined) problems.push(`only equipment and environments can have "${field}"`)
    }
  }

  // Upgrades and background images belong to environments alone.
  for (const field of ['upgradesFrom', 'backgroundImage']) {
    if (raw[field] === undefined) continue
    if (raw.type !== 'environment') problems.push(`only environments can have "${field}"`)
    else if (!isString(raw[field])) problems.push(`"${field}" must be a string`)
  }

  // A "choose" revive pauses the match for a pick, so only a spell may have one, and only one.
  const chooseRevives = effects.filter((e) => e.action === 'revive' && e.pick === 'choose').length
  if (chooseRevives > 0 && raw.type !== 'spell') problems.push('only spells can use a "choose" revive')
  if (chooseRevives > 1) problems.push('a card can have at most one "choose" revive')

  // Every card type must fit the power budget for its cost (spells and traps get a bonus point).
  const budgeted = isOneOf(raw.type, CARD_TYPES)
  if (budgeted && statsOk && effectsOk && isWholeNumber(raw.cost)) {
    const card = raw as unknown as Card
    const budget = budgetFor(card)
    const power = powerOf(card)
    if (budget === undefined) {
      problems.push(`no power budget is defined for cost ${raw.cost}`)
    } else if (power > budget) {
      problems.push(`power ${power} is over the budget of ${budget} for cost ${raw.cost}`)
    }
  }

  return problems
}

/**
 * Problems with a fusion card's two materials: each must be a creature that is
 * not a fusion card itself, and the two must have different elements.
 * Materials that don't exist are reported separately.
 */
function fusionMaterialProblems(raw: RawCard, data: RawCard[]): string[] {
  if (!Array.isArray(raw.fusionOf) || raw.fusionOf.length !== 2) return []
  const label = `Card ${String(raw.id)}`
  const problems: string[] = []
  const materials = raw.fusionOf.map((id) => data.find((c) => typeof c === 'object' && c !== null && c.id === id))
  for (const [index, material] of materials.entries()) {
    if (!material) continue
    const id = String(raw.fusionOf[index])
    if (material.id === raw.id) problems.push(`${label}: cannot fuse from itself`)
    else if (material.type !== 'creature') problems.push(`${label}: fusionOf "${id}" is not a creature`)
    else if (Array.isArray(material.fusionOf) && material.fusionOf.length !== 0) {
      problems.push(`${label}: fusionOf "${id}" is a fusion card itself`)
    }
  }
  const [first, second] = materials
  if (first && second && first.element === second.element) {
    problems.push(`${label}: its two materials must have different elements`)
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
    const upgrade = raw.upgradesFrom
    if (raw.type === 'environment' && isString(upgrade) && upgrade !== '') {
      const earlier = (data as RawCard[]).find((c) => typeof c === 'object' && c !== null && c.id === upgrade)
      if (upgrade === raw.id) problems.push(`Card ${String(raw.id)}: cannot upgrade from itself`)
      else if (!earlier) problems.push(`Card ${String(raw.id)}: upgradesFrom "${upgrade}" is not a real card`)
      else if (earlier.type !== 'environment') problems.push(`Card ${String(raw.id)}: upgradesFrom "${upgrade}" is not an environment`)
      else if (earlier.element !== raw.element) {
        problems.push(`Card ${String(raw.id)}: upgradesFrom "${upgrade}" must have the same element`)
      }
    }
    if (Array.isArray(raw.fusionOf)) {
      for (const material of raw.fusionOf) {
        if (isString(material) && !seenIds.has(material)) {
          problems.push(`Card ${String(raw.id)}: fusionOf "${material}" is not a real card`)
        }
      }
      problems.push(...fusionMaterialProblems(raw, data as RawCard[]))
    }
  }

  if (problems.length > 0) {
    throw new Error(`Invalid card data (${problems.length} problems):\n- ${problems.join('\n- ')}`)
  }
  return data as Card[]
}

/** The set every game has. It always loads first, so its cards keep their place in the card list. */
export const CORE_SET = 'core'

/** Set names in load order: core first, then the rest alphabetically. */
export function setOrder(names: readonly string[]): string[] {
  const rest = names.filter((name) => name !== CORE_SET).sort()
  return names.includes(CORE_SET) ? [CORE_SET, ...rest] : rest
}

/**
 * Check every set file, then combine them into one card list in set order.
 * Each card's set field must match the set it is in, and no card id may be in
 * two sets. The combined list then gets every check from validateCards.
 * Throws listing every problem found.
 */
export function validateSets(files: Readonly<Record<string, unknown>>): Card[] {
  const problems: string[] = []
  const setOfId = new Map<string, string>()
  const combined: unknown[] = []

  for (const name of setOrder(Object.keys(files))) {
    const data = files[name]
    if (!Array.isArray(data)) {
      problems.push(`Set ${name}: must be a list of cards`)
      continue
    }
    data.forEach((raw: unknown, index) => {
      combined.push(raw)
      // validateCards reports cards that are not objects.
      if (typeof raw !== 'object' || raw === null) return
      const card = raw as RawCard
      const label = isString(card.id) && card.id !== '' ? card.id : `#${index}`
      if (card.set !== name) problems.push(`Card ${label} in set ${name}: "set" is "${String(card.set)}", must be "${name}"`)
      if (!isString(card.id)) return
      const earlier = setOfId.get(card.id)
      // A repeat inside one set is reported by validateCards as a duplicate id.
      if (earlier !== undefined && earlier !== name) problems.push(`Card ${card.id}: is in both set ${earlier} and set ${name}`)
      else setOfId.set(card.id, name)
    })
  }

  if (problems.length > 0) {
    throw new Error(`Invalid card sets (${problems.length} problems):\n- ${problems.join('\n- ')}`)
  }
  return validateCards(combined)
}

/** Every card from every set in src/data/sets/, checked when this file is first imported. */
export const STARTER_CARDS: readonly Card[] = validateSets(SET_FILES)

/** The name of every set, in load order. */
export const ALL_SETS: readonly string[] = setOrder(Object.keys(SET_FILES))

/**
 * The cards in the given sets, in the same order as STARTER_CARDS. With no
 * sets given, every card. Throws if a set name does not exist or the list is empty.
 */
export function cardsInSets(sets?: readonly string[]): readonly Card[] {
  if (sets === undefined) return STARTER_CARDS
  if (sets.length === 0) throw new Error('Choose at least one card set')
  for (const set of sets) {
    if (!ALL_SETS.includes(set)) throw new Error(`Unknown card set "${set}" (sets: ${ALL_SETS.join(', ')})`)
  }
  return STARTER_CARDS.filter((card) => sets.includes(card.set))
}

/** Look up a starter card by id. Throws if the id does not exist. */
export function getCard(id: string): Card {
  const card = STARTER_CARDS.find((c) => c.id === id)
  if (!card) throw new Error(`Unknown card id "${id}".`)
  return card
}
