// One player's half of the board. The top side is drawn mirrored, so both
// creature rows sit next to the middle bar.

import type { PlayerState } from '../engine'
import { Card, type CardHighlight } from './Card'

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
}

/** A face down pile (draw pile or graveyard) with a count. */
function Pile({ name, count }: { name: string; count: number }) {
  return (
    <div className="pile" aria-label={`${name}: ${count}`}>
      <div className="card-back" />
      <span className="pile-label">
        {name} {count}
      </span>
    </div>
  )
}

export function PlayerSide(props: PlayerSideProps) {
  const { player, label, position, isActive, maxCreatures, maxTraps } = props
  const creatureSlots = Array.from({ length: maxCreatures }, (_, i) => player.creatures[i])
  const trapSlots = Array.from({ length: maxTraps }, (_, i) => i)

  const infoClasses = ['player-info', isActive ? 'active' : '', props.playerTargetable ? 'highlight-target' : '']

  return (
    <section className={`player-side side-${position}`} aria-label={label}>
      <div className="side-row support-row">
        <div
          className={infoClasses.filter(Boolean).join(' ')}
          onClick={props.onPlayerClick}
          role={props.onPlayerClick ? 'button' : undefined}
          aria-label={`${label} stats`}
        >
          <strong>{label}</strong>
          <span>❤️ HP {player.hp}</span>
          <span>
            💎 Mana {player.mana} · Reserve {player.manaReserve}
          </span>
        </div>
        <div className="slot-group">
          {trapSlots.map((i) => (
            <div key={i} className="slot trap-slot">
              Trap
            </div>
          ))}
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
                  highlight={props.creatureHighlight(creature.uid)}
                  onClick={() => props.onCreatureClick(creature.uid)}
                />
              </div>
            ) : (
              <div key={`empty-${i}`} className="slot creature-slot" />
            ),
          )}
        </div>
        <Pile name="Graveyard" count={player.graveyard.length} />
      </div>
    </section>
  )
}
