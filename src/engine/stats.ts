// A creature's real stats: its printed card plus the bonuses of its equipment.
// Everything that uses attack, max HP or max defense goes through here: attack
// damage, heal and restore caps, the CPU's damage checks, and the UI.

import type { CardInstance, CreatureOnBoard } from './types'

/** Spec section 7: a creature holds up to 2 equipment cards. */
export const MAX_EQUIPMENT = 2

type Bonus = 'hpBonus' | 'attackBonus' | 'defenseBonus'

function bonus(equipment: CardInstance[], field: Bonus): number {
  return equipment.reduce((sum, item) => sum + (item.card[field] ?? 0), 0)
}

/** Printed attack plus every attack bonus. */
export function attackOf(creature: CreatureOnBoard): number {
  return (creature.card.attack ?? 0) + bonus(creature.equipment, 'attackBonus')
}

/** Printed HP plus every HP bonus: the most HP the creature can be healed to. */
export function maxHpOf(creature: CreatureOnBoard): number {
  return (creature.card.hp ?? 0) + bonus(creature.equipment, 'hpBonus')
}

/** Printed defense plus every defense bonus: the most defense that can be restored. */
export function maxDefenseOf(creature: CreatureOnBoard): number {
  return (creature.card.defense ?? 0) + bonus(creature.equipment, 'defenseBonus')
}
