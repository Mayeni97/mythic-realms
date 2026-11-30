// Display text for card effects. No rules here, only wording:
//   - describeEffect: the ability line on a card,
//     for example "When summoned: deal 1 damage to a random enemy creature."
//     Spell effects happen when cast, so they have no prefix: "Deal 4 damage to ..."
//   - describeEffectLog: one line of the battle log,
//     for example "Ember Imp dealt 1 damage to Tide Sprite", or for a trap
//     "CPU's trap Mirror Ward cancelled your attack", or "CPU revived Stone Golem"

import type { CardEffect, EffectLogEntry, EffectLogTarget, EffectTarget, EffectTrigger, PlayerIndex } from '../engine'

/** Prefix for each trigger. Spells (onCast) have none: casting is the trigger. */
const TRIGGER_TEXT: Record<EffectTrigger, string | null> = {
  onSummon: 'When summoned',
  onDeath: 'When destroyed',
  startOfTurn: 'At the start of your turn',
  onCast: null,
  onEnemyAttack: 'When an enemy attacks',
  onEnemySummon: 'When the enemy summons a creature',
}

const TARGET_TEXT: Record<Exclude<EffectTarget, 'triggeringCreature'>, string> = {
  self: 'itself',
  enemyPlayer: 'the enemy player',
  ownerPlayer: 'you',
  randomEnemyCreature: 'a random enemy creature',
  allEnemyCreatures: 'all enemy creatures',
  allFriendlyCreatures: 'all your creatures',
}

/**
 * The words for an effect's target. On equipment, "self" is the creature it is
 * attached to. A trap's triggering creature is the attacker, or the creature just summoned.
 */
function targetText(effect: CardEffect, onEquipment: boolean): string {
  if (effect.target === 'self' && onEquipment) return 'the equipped creature'
  if (effect.target !== 'triggeringCreature') return TARGET_TEXT[effect.target]
  return effect.trigger === 'onEnemyAttack' ? 'the attacker' : 'that creature'
}

/** Equipment effects fire for its creature, so their trigger reads differently. */
const EQUIPMENT_TRIGGER_TEXT: Partial<Record<EffectTrigger, string>> = {
  onDeath: 'When the equipped creature is destroyed',
}

/** "revive the top creature in your graveyard costing 4 or less" and similar. */
function reviveText(effect: CardEffect): string {
  const costing = effect.maxCost === undefined ? '' : ` costing ${effect.maxCost} or less`
  return effect.pick === 'choose'
    ? `revive a creature${costing} of your choice from your graveyard`
    : `revive the top creature${costing} in your graveyard`
}

function cards(amount: number): string {
  return amount === 1 ? '1 card' : `${amount} cards`
}

/** One short line for a card's ability text. Pass `onEquipment` for an equipment card's effects. */
export function describeEffect(effect: CardEffect, onEquipment = false): string {
  const { amount } = effect
  const target = targetText(effect, onEquipment)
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
    case 'cancelAttack':
      what = 'cancel the attack'
      break
    case 'revive':
      what = reviveText(effect)
      break
  }
  const prefix = (onEquipment ? EQUIPMENT_TRIGGER_TEXT[effect.trigger] : undefined) ?? TRIGGER_TEXT[effect.trigger]
  return prefix ? `${prefix}: ${what}.` : `${what[0].toUpperCase()}${what.slice(1)}.`
}

function targetName(target: EffectLogTarget, labels: Record<PlayerIndex, string>): string {
  return target.kind === 'player' ? labels[target.player] : target.name
}

/** "Your trap Mirror Ward" or "CPU's trap Mirror Ward", seen by `viewer`. */
function trapName(owner: PlayerIndex, name: string, labels: Record<PlayerIndex, string>, viewer: PlayerIndex): string {
  return owner === viewer ? `Your trap ${name}` : `${labels[owner]}'s trap ${name}`
}

/**
 * One line of the battle log. `labels` names the players, for example
 * { 0: 'Player', 1: 'CPU' }, and `viewer` is the player reading it ("you").
 */
export function describeEffectLog(
  entry: EffectLogEntry,
  labels: Record<PlayerIndex, string>,
  viewer: PlayerIndex = 0,
): string {
  if (entry.kind === 'chainStopped') return `Effect chain stopped after ${entry.limit} steps`
  if (entry.kind === 'trapFired') return `${trapName(entry.owner, entry.card.name, labels, viewer)} fired`

  const source = entry.fromTrap ? trapName(entry.owner, entry.source, labels, viewer) : entry.source
  const target = targetName(entry.target, labels)
  switch (entry.action) {
    case 'dealDamage':
      return `${source} dealt ${entry.amount} damage to ${target}`
    case 'heal':
      return `${source} healed ${target} by ${entry.amount}`
    case 'restoreDefense':
      return `${source} restored ${entry.amount} defense to ${target}`
    case 'drawCards':
      return `${source} drew ${cards(entry.amount)} for ${target}`
    case 'cancelAttack': {
      // The cancelled attack belongs to the owner of the attacking creature.
      const attacker = entry.target.kind === 'creature' ? entry.target.owner : entry.owner
      const whose = attacker === viewer ? 'your' : `${labels[attacker]}'s`
      return `${source} cancelled ${whose} attack`
    }
    case 'revive': {
      // "CPU revived Stone Golem" or "You revived Stone Golem".
      const who = entry.owner === viewer ? 'You' : labels[entry.owner]
      return `${who} revived ${target}`
    }
  }
}

/** "+4 ATK, +1 HP" for an equipment card, or '' when it gives no bonus. */
export function describeBonuses(card: { hpBonus?: number; attackBonus?: number; defenseBonus?: number }): string {
  const parts = [
    card.attackBonus ? `+${card.attackBonus} ATK` : '',
    card.hpBonus ? `+${card.hpBonus} HP` : '',
    card.defenseBonus ? `+${card.defenseBonus} DEF` : '',
  ]
  return parts.filter(Boolean).join(', ')
}

/**
 * The one short aura line for an environment card, for example
 * "Water creatures: +1 ATK, +1 HP", or '' when it gives no bonus.
 */
export function describeAura(card: {
  element: string
  hpBonus?: number
  attackBonus?: number
  defenseBonus?: number
}): string {
  const bonuses = describeBonuses(card)
  return bonuses ? `${card.element} creatures: ${bonuses}` : ''
}
