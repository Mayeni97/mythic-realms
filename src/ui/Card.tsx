// One card, laid out as in spec section 8. Used in the hand and in creature slots.
// It only displays data: whether a card can be clicked is decided by the caller.
// Environment cards show their aura as one short line; a creature boosted by an
// environment shows a small marker naming it.
// Compact cards (creatures on the board) show only the name, art and markers,
// and HP, ATK and DEF along the bottom. Their full text is in the hover tooltip.

import { STARTER_CARDS, type Card as CardData, type Element } from '../engine'
import { clickableProps } from './clickable'
import { describeAura, describeBonuses, describeEffect } from './effectText'

/** Placeholder art icon for each element, until approved art exists. */
const ELEMENT_ICONS: Record<Element, string> = {
  Fire: '🔥',
  Water: '💧',
  Earth: '⛰️',
  Wind: '🌪️',
  Light: '☀️',
  Shadow: '🌑',
}

/**
 * How the card is highlighted. 'ready' = can act, 'selected' = chosen attacker or
 * evolve card, 'target' = can be attacked, 'evolve' = a creature that can be evolved,
 * 'equip' = a creature the selected equipment can go on, 'fusion' = a creature that
 * can be used as a fusion material.
 */
export type CardHighlight = 'none' | 'ready' | 'selected' | 'target' | 'evolve' | 'equip' | 'fusion'

export interface CardProps {
  card: CardData
  /** Current HP on the board. Leave out to show the card's printed HP. */
  hp?: number
  /** Current defense on the board. Leave out to show the card's printed defense. */
  defense?: number
  /** Attack on the board, including equipment bonuses. Leave out to show the printed attack. */
  attack?: number
  /** Names of the equipment attached to this creature, shown as small tags. */
  equipment?: string[]
  dimmed?: boolean
  highlight?: CardHighlight
  /** Discounted cost to evolve a creature on the board. Shown instead of the full cost when set. */
  evolveCost?: number
  /** Discounted cost to upgrade the environment in your slot. Shown instead of the full cost when set. */
  upgradeCost?: number
  /** Name of the environment boosting this creature, shown as a small marker. */
  boostedBy?: string
  /** Small board size: name, art and stats only, with the full text in the tooltip. */
  compact?: boolean
  onClick?: () => void
}

function nameOf(cardId: string): string {
  return STARTER_CARDS.find((c) => c.id === cardId)?.name ?? cardId
}

export function Card({
  card,
  hp,
  defense,
  attack,
  equipment = [],
  dimmed = false,
  highlight = 'none',
  evolveCost,
  upgradeCost,
  boostedBy,
  compact = false,
  onClick,
}: CardProps) {
  // Only creatures have a body with stats; spells and traps show none.
  const isCreature = card.type === 'creature'
  // "creature · Drake", or just "Spell" / "Trap" for cards without a body.
  const typeLine = isCreature ? `${card.type} · ${card.family}` : `${card.type[0].toUpperCase()}${card.type.slice(1)}`
  const currentHp = hp ?? card.hp ?? 0
  const currentDefense = defense ?? card.defense ?? 0
  const currentAttack = attack ?? card.attack ?? 0
  // Equipment effects act for the creature they are attached to, so they read differently.
  const onEquipment = card.type === 'equipment'
  // Equipment lists its bonuses; an environment says which creatures its aura boosts.
  const bonuses = onEquipment ? describeBonuses(card) : card.type === 'environment' ? describeAura(card) : ''
  const effectLines = card.effects.map((effect) => describeEffect(effect, onEquipment))
  // Only a shield that existed and has been used up counts as broken.
  const defenseBroken = (card.defense ?? 0) > 0 && currentDefense <= 0

  /** The full ability text, for the hover tooltip when the card is too small to show it all. */
  const abilityText = [
    card.keywords.length > 0 ? `${card.keywords.join(', ')}.` : '',
    bonuses,
    card.effectText,
    ...effectLines,
  ]
    .filter(Boolean)
    .join(' ')

  const classes = [
    'card',
    `element-${card.element.toLowerCase()}`,
    dimmed ? 'dimmed' : '',
    highlight !== 'none' ? `highlight-${highlight}` : '',
    // Guard gets a shield style border (see battle.css).
    card.keywords.includes('Guard') ? 'keyword-guard' : '',
    onClick ? 'clickable' : '',
    compact ? 'compact' : '',
  ]

  // Spells and traps have no HP, attack or defense, so they show no stats bar.
  const stats = isCreature && (
    <div className="card-stats">
      <span className="stat stat-hp" aria-label="HP">
        ❤️ {currentHp}
      </span>
      <span className={`stat stat-atk${currentAttack > (card.attack ?? 0) ? ' boosted' : ''}`} aria-label="ATK">
        ⚔️ {currentAttack}
      </span>
      <span
        className={`stat stat-def${defenseBroken ? ' cracked' : ''}`}
        aria-label={defenseBroken ? 'DEF broken' : 'DEF'}
      >
        <span className="def-icon">🛡️</span> {currentDefense}
      </span>
    </div>
  )

  const art = (
    <div className="card-art">
      <span className="art-icon" aria-hidden="true">
        {ELEMENT_ICONS[card.element]}
      </span>
      {card.keywords.includes('Flying') && (
        <span className="flying-icon" role="img" aria-label="Flying" title="Flying">
          🪽
        </span>
      )}
      {!compact && card.evolvesFrom && <span className="evolution-tag">Evolves from {nameOf(card.evolvesFrom)}</span>}
      {!compact && card.upgradesFrom && <span className="evolution-tag">Upgrades from {nameOf(card.upgradesFrom)}</span>}
      {!compact && card.fusionOf.length === 2 && (
        <span className="evolution-tag">Fusion of {card.fusionOf.map(nameOf).join(' + ')}</span>
      )}
      {boostedBy && (
        <span className="boost-marker" role="img" aria-label={`Boosted by ${boostedBy}`} title={`Boosted by ${boostedBy}`}>
          ✨
        </span>
      )}
      {equipment.length > 0 && (
        <span className="equipment-tags" aria-label="Equipment">
          {equipment.map((name, i) => (
            <span key={i} className="equipment-tag">
              {name}
            </span>
          ))}
        </span>
      )}
    </div>
  )

  if (compact) {
    // The board version: name on top, art in the middle, stats along the bottom.
    // Hovering shows the name, type line and full ability text.
    const tooltip = [card.name, typeLine, abilityText].filter(Boolean).join('\n')
    return (
      <article
        className={classes.filter(Boolean).join(' ')}
        aria-label={card.name}
        title={tooltip}
        {...clickableProps(onClick)}
      >
        <header className="card-top">
          <span className="card-name">{card.name}</span>
        </header>
        {art}
        {stats}
      </article>
    )
  }

  return (
    <article
      className={classes.filter(Boolean).join(' ')}
      aria-label={card.name}
      {...clickableProps(onClick)}
    >
      <header className="card-top">
        <span className="card-name">{card.name}</span>
        {evolveCost !== undefined ? (
          <span
            className="card-cost discounted"
            aria-label={`Evolve cost ${evolveCost}, full cost ${card.cost}`}
            title={`Evolve for ${evolveCost} (full cost ${card.cost})`}
          >
            {evolveCost}
          </span>
        ) : upgradeCost !== undefined ? (
          <span
            className="card-cost discounted"
            aria-label={`Upgrade cost ${upgradeCost}, full cost ${card.cost}`}
            title={`Upgrade for ${upgradeCost} (full cost ${card.cost})`}
          >
            {upgradeCost}
          </span>
        ) : (
          <span className="card-cost" aria-label="Mana cost">
            {card.cost}
          </span>
        )}
      </header>

      {stats}

      {art}

      <p className="card-text" title={abilityText || undefined}>
        {card.keywords.length > 0 && <strong>{card.keywords.join(', ')}. </strong>}
        {bonuses && <strong className="effect-line">{bonuses}</strong>}
        {card.effectText}
        {effectLines.map((line, i) => (
          <span key={i} className="effect-line">
            {line}
          </span>
        ))}
      </p>

      <footer className="card-type">
        <span>{typeLine}</span>
        <span className={`rarity-gem rarity-${card.rarity.toLowerCase()}`} title={card.rarity} />
      </footer>
    </article>
  )
}
