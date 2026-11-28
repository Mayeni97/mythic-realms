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

/**
 * One entry per damage mode. null means the mode is planned but not built yet:
 * subtract mode (defense reduces every hit) arrives after the first playable version.
 */
const DAMAGE_RULES: Record<DamageMode, DamageRule | null> = {
  buffer: bufferRule,
  subtract: null,
}

export function isDamageModeSupported(mode: DamageMode): boolean {
  return DAMAGE_RULES[mode] !== null
}

export function applyDamage(target: Durability, amount: number, mode: DamageMode): Durability {
  const rule = DAMAGE_RULES[mode]
  // createMatch rejects unsupported modes, so this only fires if a state was edited by hand.
  if (!rule) throw new Error(`damageMode '${mode}' is not implemented yet`)
  return rule(target, amount)
}
