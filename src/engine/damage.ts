import type { DamageMode } from './types'

/** The parts of a creature that damage can change. */
export interface Durability {
  hp: number
  defense: number
}

/** A damage rule takes current hp/defense and an amount, and returns the new values. */
type DamageRule = (target: Durability, amount: number) => Durability

/**
 * Buffer mode (default, spec section 5): defense is a shield that absorbs
 * damage first; whatever is left reduces HP. Defense never refills here, so
 * once it reaches 0 it stays broken until a card restores it.
 */
const bufferRule: DamageRule = (target, amount) => {
  const absorbed = Math.min(target.defense, amount)
  const remaining = amount - absorbed
  return {
    defense: target.defense - absorbed,
    hp: Math.max(0, target.hp - remaining),
  }
}

/** Subtract mode (alternate, later): defense reduces every hit. Not built yet. */
const subtractRule: DamageRule = () => {
  throw new Error("damageMode 'subtract' is not implemented yet")
}

const DAMAGE_RULES: Record<DamageMode, DamageRule> = {
  buffer: bufferRule,
  subtract: subtractRule,
}

export function applyDamage(target: Durability, amount: number, mode: DamageMode): Durability {
  return DAMAGE_RULES[mode](target, amount)
}
