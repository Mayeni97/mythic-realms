// One player's half of the board. The top side is drawn mirrored, so both
// creature rows sit next to the middle bar.
// Trap slots: the owner's traps are face down with a Peek button; the enemy's
// traps are only card backs, and nothing about the card is put on the page.
// Graveyard: always face down. Your own pile can be clicked to look through it;
// the enemy's shows only its count. A creature revived from the top rises out of it.
// Environment: the slot shows the card and its aura line. The half's background
// takes its colour from the environment's element (a neutral arena when empty),
// and creatures it boosts show their boosted stats and a small marker.

import { useState, type ReactNode } from 'react'
import { attackOf, isBoosted, type Card as CardData, type PlayerState, type SetTrap } from '../engine'
import { Card, type CardHighlight } from './Card'
import { clickableProps } from './clickable'
import { describeAura, describeEffect } from './effectText'

export interface PlayerSideProps {
  player: PlayerState
  label: string
  /** 'top' is mirrored: stats row on the outside, creatures toward the middle. */
  position: 'top' | 'bottom'
  isActive: boolean
  maxCreatures: number
  maxTraps: number
  /** How each creature on this side should be highlighted. */
  creatureHighlight: (uid: number) => CardHighlight
  onCreatureClick: (uid: number) => void
  /** True when the selected attacker may hit this player directly (highlight only). */
  playerTargetable: boolean
  /** Set when this player can be clicked as an attack target. */
  onPlayerClick?: () => void
  /** True for the person's own side: their traps can be peeked at. */
  ownSide: boolean
  /** A trap of this player's that just fired, shown face up for a moment. */
  revealedTrap?: CardData | null
  /** Set on your own side: open the read only graveyard view. */
  onGraveyardClick?: () => void
  /** A creature just revived from the top of this graveyard, shown rising out of it. */
  risingCard?: CardData | null
  /**
   * Shown just under the name, HP and mana box (the battle screen puts the
   * version and Report a bug link here). Kept outside the box, since the
   * box itself can be clicked to attack this player.
   */
  infoFooter?: ReactNode
}

/** One of your own face down traps, with a small button to look at it. */
function OwnTrap({ trap }: { trap: SetTrap }) {
  const [peeking, setPeeking] = useState(false)
  return (
    <div className="slot trap-slot filled">
      <div className="card-back" aria-label="Your face down trap" />
      {peeking && (
        <div className="trap-popout">
          <Card card={trap.card} />
        </div>
      )}
      <button type="button" className="peek-button" aria-pressed={peeking} onClick={() => setPeeking(!peeking)}>
        {peeking ? 'Hide' : 'Peek'}
      </button>
    </div>
  )
}

/**
 * The environment in play, as a compact card that fits its slot: name, cost and
 * the aura in one short line. Its start of turn effects are in the tooltip.
 */
function EnvironmentCard({ card, label }: { card: CardData; label: string }) {
  const effects = card.effects.map((effect) => describeEffect(effect)).join(' ')
  return (
    <div
      className={`slot environment-slot filled element-${card.element.toLowerCase()}`}
      aria-label={`${label} environment: ${card.name}`}
      title={[card.name, describeAura(card), effects].filter(Boolean).join('\n')}
    >
      <span className="environment-name">
        {card.name} <span className="environment-cost">{card.cost}</span>
      </span>
      <span className="aura-line">{describeAura(card)}</span>
    </div>
  )
}

/** A face down pile (draw pile or graveyard) with a count. */
function Pile({ name, count, onClick, children }: { name: string; count: number; onClick?: () => void; children?: ReactNode }) {
  return (
    <div
      className={`pile${onClick ? ' clickable' : ''}`}
      {...clickableProps(onClick)}
      aria-label={`${name}: ${count}`}
      title={onClick ? `Look through your ${name.toLowerCase()}` : undefined}
    >
      <div className="card-back" />
      <span className="pile-label">
        {name} {count}
      </span>
      {children}
    </div>
  )
}

export function PlayerSide(props: PlayerSideProps) {
  const { player, label, position, isActive, maxCreatures, maxTraps } = props
  const creatureSlots = Array.from({ length: maxCreatures }, (_, i) => player.creatures[i])
  const trapSlots = Array.from({ length: maxTraps }, (_, i) => player.traps[i])

  const infoClasses = ['player-info', isActive ? 'active' : '', props.playerTargetable ? 'highlight-target' : '']

  const { environment } = player
  // Colours for now; environment.card.backgroundImage is for later art.
  const arena = environment ? `env-${environment.card.element.toLowerCase()}` : 'env-none'

  return (
    <section className={`player-side side-${position} ${arena}`} aria-label={label}>
      <div className="side-row support-row">
        <div className="player-info-column">
          <div
            className={infoClasses.filter(Boolean).join(' ')}
            {...clickableProps(props.onPlayerClick)}
            aria-label={`${label} stats`}
          >
            <strong>{label}</strong>
            <span>❤️ HP {player.hp}</span>
            <span>
              💎 Mana {player.mana} · Reserve {player.manaReserve}
            </span>
          </div>
          {props.infoFooter}
        </div>
        <div className="slot-group">
          {trapSlots.map((trap, i) => {
            if (trap && props.ownSide) return <OwnTrap key={trap.uid} trap={trap} />
            if (trap) {
              // The enemy's trap: only its back. Its name and effects never reach the page.
              return (
                <div key={trap.uid} className="slot trap-slot filled">
                  <div className="card-back" aria-label="Face down trap" />
                </div>
              )
            }
            // A trap that just fired is flipped face up in the first free slot for a moment.
            if (props.revealedTrap && i === player.traps.length) {
              return (
                <div key="revealed" className="slot trap-slot filled" aria-label={`Revealed trap ${props.revealedTrap.name}`}>
                  <div className="trap-popout revealed">
                    <Card card={props.revealedTrap} />
                  </div>
                </div>
              )
            }
            return (
              <div key={`empty-${i}`} className="slot trap-slot">
                Trap
              </div>
            )
          })}
        </div>
        {environment ? (
          <EnvironmentCard card={environment.card} label={label} />
        ) : (
          <div className="slot environment-slot">Environment</div>
        )}
      </div>

      <div className="side-row creature-row">
        <Pile name="Deck" count={player.deck.length} />
        <div className="slot-group">
          {creatureSlots.map((creature, i) =>
            creature ? (
              <div key={creature.uid} className="slot creature-slot filled">
                <Card
                  card={creature.card}
                  hp={creature.currentHp}
                  defense={creature.currentDefense}
                  attack={attackOf(creature, environment)}
                  boostedBy={isBoosted(creature, environment) ? environment!.card.name : undefined}
                  equipment={creature.equipment.map((e) => e.card.name)}
                  highlight={props.creatureHighlight(creature.uid)}
                  onClick={() => props.onCreatureClick(creature.uid)}
                />
              </div>
            ) : (
              <div key={`empty-${i}`} className="slot creature-slot" />
            ),
          )}
        </div>
        <Pile name="Graveyard" count={player.graveyard.length} onClick={props.onGraveyardClick}>
          {props.risingCard && (
            <div className="revive-rise" aria-label={`Revived ${props.risingCard.name}`}>
              <Card card={props.risingCard} />
            </div>
          )}
        </Pile>
      </div>
    </section>
  )
}
