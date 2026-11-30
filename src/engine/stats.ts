// A creature's real stats: its printed card, plus the bonuses of its equipment,
// plus the aura of its owner's environment when the elements match.
// Everything that uses attack, max HP or max defense goes through here: attack
// damage, heal and restore caps, the CPU's damage checks, and the UI.
//
// Every function takes the owner's environment (or null), so a caller cannot
// forget the aura. An environment never boosts the opponent's creatures, so
// always pass the environment of the player who owns the creature.

import type { CardInstance, CreatureOnBoard } from './types'

/** Spec section 7: a creature holds up to 2 equipment cards. */
export const MAX_EQUIPMENT = 2

type Bonus = 'hpBonus' | 'attackBonus' | 'defenseBonus'

function bonus(equipment: CardInstance[], field: Bonus): number {
  return equipment.reduce((sum, item) => sum + (item.card[field] ?? 0), 0)
}

/** Does this environment's aura apply to this creature? Only when their elements match. */
export function isBoosted(creature: CreatureOnBoard, environment: CardInstance | null): boolean {
  return environment !== null && environment.card.element === creature.card.element
}

/** The environment's bonus for this creature: its aura if the elements match, otherwise 0. */
export function auraBonus(creature: CreatureOnBoard, environment: CardInstance | null, field: Bonus): number {
  return isBoosted(creature, environment) ? (environment!.card[field] ?? 0) : 0
}

/** Printed attack plus every attack bonus. */
export function attackOf(creature: CreatureOnBoard, environment: CardInstance | null): number {
  return (
    (creature.card.attack ?? 0) + bonus(creature.equipment, 'attackBonus') + auraBonus(creature, environment, 'attackBonus')
  )
}

/** Printed HP plus every HP bonus: the most HP the creature can be healed to. */
export function maxHpOf(creature: CreatureOnBoard, environment: CardInstance | null): number {
  return (creature.card.hp ?? 0) + bonus(creature.equipment, 'hpBonus') + auraBonus(creature, environment, 'hpBonus')
}

/** Printed defense plus every defense bonus: the most defense that can be restored. */
export function maxDefenseOf(creature: CreatureOnBoard, environment: CardInstance | null): number {
  return (
    (creature.card.defense ?? 0) +
    bonus(creature.equipment, 'defenseBonus') +
    auraBonus(creature, environment, 'defenseBonus')
  )
}
