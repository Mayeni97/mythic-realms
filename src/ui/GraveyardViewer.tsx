// The graveyard viewer: a popup that fans out graveyard cards with a short animation.
//   - 'view': read only. Shows your whole graveyard; Close or Escape shuts it.
//   - 'choose': a "choose" revive is waiting. Shows only the creatures that may
//     come back; clicking one revives it. There is no closing without a pick,
//     since the revive spell has already been paid for.
// Like the other popups it is modal: focus moves in and stays inside, and
// Battle makes the board behind it inert.

import { useEffect, useRef, type CSSProperties } from 'react'
import type { CardInstance } from '../engine'
import { Card } from './Card'
import { keepFocusInside } from './focusTrap'

export type GraveyardViewerProps =
  | { mode: 'view'; cards: CardInstance[]; onClose: () => void }
  | { mode: 'choose'; cards: CardInstance[]; source: string; onPick: (cardUid: number) => void }

export function GraveyardViewer(props: GraveyardViewerProps) {
  const { mode, cards } = props
  const onClose = mode === 'view' ? props.onClose : null

  // Escape closes the read only view. A revive choice must be answered.
  useEffect(() => {
    if (!onClose) return
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose!()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  // When choosing, focus the first creature card, so the keyboard can pick straight away.
  const boxRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (mode === 'choose') boxRef.current?.querySelector<HTMLElement>('[role="button"]')?.focus()
  }, [mode])

  const title = mode === 'view' ? 'Your graveyard' : `${props.source}: choose a creature to revive`

  return (
    <div
      className="graveyard-overlay"
      onKeyDown={keepFocusInside}
      role="dialog"
      aria-modal="true"
      aria-labelledby="graveyard-title"
    >
      <div className="graveyard-box" ref={boxRef}>
        <h2 id="graveyard-title">{title}</h2>
        {cards.length === 0 ? (
          <p>Your graveyard is empty.</p>
        ) : (
          <div className="graveyard-fan">
            {cards.map((instance, i) => (
              // --i and --n place each card in the fan; the animation spreads them out.
              <div
                key={instance.uid}
                className="graveyard-fan-card"
                style={{ '--i': i, '--n': cards.length } as CSSProperties}
              >
                <Card
                  card={instance.card}
                  onClick={mode === 'choose' ? () => props.onPick(instance.uid) : undefined}
                />
              </div>
            ))}
          </div>
        )}
        {mode === 'view' && (
          <button type="button" onClick={props.onClose} autoFocus>
            Close
          </button>
        )}
      </div>
    </div>
  )
}
