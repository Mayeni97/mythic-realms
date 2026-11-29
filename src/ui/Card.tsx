// One card, laid out as in spec section 8. Used in the hand and in creature slots.
// It only displays data: whether a card can be clicked is decided by the caller.

import { STARTER_CARDS, type Card as CardData, type Element } from '../engine'
import { clickableProps } from './clickable'
import { describeEffect } from './effectText'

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
 * evolve card, 'target' = can be attacked, 'evolve' = a creature that can be evolved.
 */
export type CardHighlight = 'none' | 'ready' | 'selected' | 'target' | 'evolve'

export interface CardProps {
  card: CardData
  /** Current HP on the board. Leave out to show the card's printed HP. */
  hp?: number
  /** Current defense on the board. Leave out to show the card's printed defense. */
  defense?: number
  dimmed?: boolean
  highlight?: CardHighlight
  /** Discounted cost to evolve a creature on the board. Shown instead of the full cost when set. */
  evolveCost?: number
  onClick?: () => void
}

function nameOf(cardId: string): string {
  return STARTER_CARDS.find((c) => c.id === cardId)?.name ?? cardId
}

export function Card({ card, hp, defense, dimmed = false, highlight = 'none', evolveCost, onClick }: CardProps) {
  // Only creatures have a body with stats; spells and traps show none.
  const isCreature = card.type === 'creature'
  // "creature · Drake", or just "Spell" / "Trap" for cards without a body.
  const typeLine = isCreature ? `${card.type} · ${card.family}` : `${card.type[0].toUpperCase()}${card.type.slice(1)}`
  const currentHp = hp ?? card.hp ?? 0
  const currentDefense = defense ?? card.defense ?? 0
  // Only a shield that existed and has been used up counts as broken.
  const defenseBroken = (card.defense ?? 0) > 0 && currentDefense <= 0

  /** The full ability text, for the hover tooltip when the card is too small to show it all. */
  const abilityText = [
    card.keywords.length > 0 ? `${card.keywords.join(', ')}.` : '',
    card.effectText,
    ...card.effects.map(describeEffect),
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
  ]

  return (
    <article
      className={classes.filter(Boolean).join(' ')}
      aria-label={card.name}
      {...clickableProps(onClick)}
    >
      <header className="card-top">
        <span className="card-name">{card.name}</span>
        {evolveCost === undefined ? (
          <span className="card-cost" aria-label="Mana cost">
            {card.cost}
          </span>
        ) : (
          <span
            className="card-cost discounted"
            aria-label={`Evolve cost ${evolveCost}, full cost ${card.cost}`}
            title={`Evolve for ${evolveCost} (full cost ${card.cost})`}
          >
            {evolveCost}
          </span>
        )}
      </header>

      {/* Spells and traps have no HP, attack or defense, so they show no stats bar. */}
      {isCreature && (
        <div className="card-stats">
          <span className="stat stat-hp" aria-label="HP">
            ❤️ {currentHp}
          </span>
          <span className="stat stat-atk" aria-label="ATK">
            ⚔️ {card.attack ?? 0}
          </span>
          <span
            className={`stat stat-def${defenseBroken ? ' cracked' : ''}`}
            aria-label={defenseBroken ? 'DEF broken' : 'DEF'}
          >
            <span className="def-icon">🛡️</span> {currentDefense}
          </span>
        </div>
      )}

      <div className="card-art">
        <span className="art-icon" aria-hidden="true">
          {ELEMENT_ICONS[card.element]}
        </span>
        {card.keywords.includes('Flying') && (
          <span className="flying-icon" role="img" aria-label="Flying" title="Flying">
            🪽
          </span>
        )}
        {card.evolvesFrom && <span className="evolution-tag">Evolves from {nameOf(card.evolvesFrom)}</span>}
      </div>

      <p className="card-text" title={abilityText || undefined}>
        {card.keywords.length > 0 && <strong>{card.keywords.join(', ')}. </strong>}
        {card.effectText}
        {card.effects.map((effect, i) => (
          <span key={i} className="effect-line">
            {describeEffect(effect)}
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
