// One player's half of the board. The top side is drawn mirrored, so both
// creature rows sit next to the middle bar.
// Trap slots: the owner's traps are face down with a Peek button; the enemy's
// traps are only card backs, and nothing about the card is put on the page.
// Graveyard: always face down. Your own pile can be clicked to look through it;
// the enemy's shows only its count. A creature revived from the top rises out of it.

import { useState, type ReactNode } from 'react'
import { attackOf, type Card as CardData, type PlayerState, type SetTrap } from '../engine'
import { Card, type CardHighlight } from './Card'
import { clickableProps } from './clickable'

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

  return (
    <section className={`player-side side-${position}`} aria-label={label}>
      <div className="side-row support-row">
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
        <div className="slot environment-slot">Environment</div>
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
                  attack={attackOf(creature)}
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
