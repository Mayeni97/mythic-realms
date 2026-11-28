// The active player's hand along the bottom of the screen.
// Cards the engine says can't be played right now are dimmed. Clicking one still
// asks the engine, so its reason (for example "not enough mana") is shown.

import type { CardInstance } from '../engine'
import { Card } from './Card'

export interface HandProps {
  cards: CardInstance[]
  /** Uids of cards the engine lists as legal to summon. */
  playableUids: ReadonlySet<number>
  onPlay: (uid: number) => void
}

export function Hand({ cards, playableUids, onPlay }: HandProps) {
  return (
    <section className="hand" aria-label="Hand">
      {cards.map((instance) => {
        const playable = playableUids.has(instance.uid)
        return (
          <Card
            key={instance.uid}
            card={instance.card}
            dimmed={!playable}
            highlight={playable ? 'ready' : 'none'}
            onClick={() => onPlay(instance.uid)}
          />
        )
      })}
    </section>
  )
}
