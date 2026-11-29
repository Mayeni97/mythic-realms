// Display text for card effects. No rules here, only wording:
//   - describeEffect: the ability line on a card,
//     for example "When summoned: deal 1 damage to a random enemy creature."
//     Spell effects happen when cast, so they have no prefix: "Deal 4 damage to ..."
//   - describeEffectLog: one line of the battle log,
//     for example "Ember Imp dealt 1 damage to Tide Sprite"

import type { CardEffect, EffectLogEntry, EffectLogTarget, EffectTarget, EffectTrigger, PlayerIndex } from '../engine'

/** Prefix for each trigger. Spells (onCast) have none: casting is the trigger. */
const TRIGGER_TEXT: Record<EffectTrigger, string | null> = {
  onSummon: 'When summoned',
  onDeath: 'When destroyed',
  startOfTurn: 'At the start of your turn',
  onCast: null,
}

const TARGET_TEXT: Record<EffectTarget, string> = {
  self: 'itself',
  enemyPlayer: 'the enemy player',
  ownerPlayer: 'you',
  randomEnemyCreature: 'a random enemy creature',
  allEnemyCreatures: 'all enemy creatures',
  allFriendlyCreatures: 'all your creatures',
}

function cards(amount: number): string {
  return amount === 1 ? '1 card' : `${amount} cards`
}

/** One short line for a card's ability text. */
export function describeEffect(effect: CardEffect): string {
  const { amount } = effect
  const target = TARGET_TEXT[effect.target]
  let what: string
  switch (effect.action) {
    case 'dealDamage':
      what = `deal ${amount} damage to ${target}`
      break
    case 'heal':
      what = `heal ${target} by ${amount}`
      break
    case 'restoreDefense':
      what = `restore ${amount} defense to ${target}`
      break
    case 'drawCards':
      what = effect.target === 'enemyPlayer' ? `the enemy player draws ${cards(amount)}` : `draw ${cards(amount)}`
      break
  }
  const prefix = TRIGGER_TEXT[effect.trigger]
  return prefix ? `${prefix}: ${what}.` : `${what[0].toUpperCase()}${what.slice(1)}.`
}

function targetName(target: EffectLogTarget, labels: Record<PlayerIndex, string>): string {
  return target.kind === 'player' ? labels[target.player] : target.name
}

/** One line of the battle log. `labels` names the players, for example { 0: 'Player', 1: 'CPU' }. */
export function describeEffectLog(entry: EffectLogEntry, labels: Record<PlayerIndex, string>): string {
  if (entry.kind === 'chainStopped') return `Effect chain stopped after ${entry.limit} steps`
  const target = targetName(entry.target, labels)
  switch (entry.action) {
    case 'dealDamage':
      return `${entry.source} dealt ${entry.amount} damage to ${target}`
    case 'heal':
      return `${entry.source} healed ${target} by ${entry.amount}`
    case 'restoreDefense':
      return `${entry.source} restored ${entry.amount} defense to ${target}`
    case 'drawCards':
      return `${entry.source} drew ${cards(entry.amount)} for ${target}`
  }
}
