// The active player's hand along the bottom of the screen.
// Cards the engine says can't be played right now are dimmed. Clicking one still
// asks the engine, so its reason (for example "not enough mana") is shown.
// An evolved card that can evolve a creature on the board shows its discounted cost,
// and so does an environment that can upgrade the one in your slot.
// The hand is always one row. The card count goes to the CSS as --count: once
// the cards no longer fit side by side they overlap, and the card under the
// mouse or keyboard focus lifts to the front (see battle.css).

import type { CSSProperties } from 'react'
import type { CardInstance } from '../engine'
import { Card } from './Card'

export interface HandProps {
  cards: CardInstance[]
  /** Uids of cards the engine lists as legal to summon or evolve. */
  playableUids: ReadonlySet<number>
  /** Discounted evolve cost for each card uid that can evolve a creature on the board. */
  evolveCosts: ReadonlyMap<number, number>
  /** Discounted upgrade cost for each environment card uid that can upgrade the one in your slot. */
  upgradeCosts?: ReadonlyMap<number, number>
  /** The evolve card waiting for the player to pick which creature to evolve, if any. */
  selectedUid: number | null
  onPlay: (uid: number) => void
}

export function Hand({ cards, playableUids, evolveCosts, upgradeCosts, selectedUid, onPlay }: HandProps) {
  return (
    <section className="hand" aria-label="Hand" style={{ '--count': cards.length } as CSSProperties}>
      {cards.map((instance) => {
        const playable = playableUids.has(instance.uid)
        const highlight = instance.uid === selectedUid ? 'selected' : playable ? 'ready' : 'none'
        return (
          <Card
            key={instance.uid}
            card={instance.card}
            dimmed={!playable}
            highlight={highlight}
            evolveCost={evolveCosts.get(instance.uid)}
            upgradeCost={upgradeCosts?.get(instance.uid)}
            onClick={() => onPlay(instance.uid)}
          />
        )
      })}
    </section>
  )
}
