// The trap choice popup. When an enemy action matches some of your traps, the
// match pauses and this lists those traps face up, with a button for each and
// a "Don't use a trap" button. It is modal: the first button gets keyboard
// focus, Tab stays inside it, Escape means "Don't use a trap", Battle makes the
// board behind it inert, and the CPU waits for a choice.

import { useEffect } from 'react'
import type { CardInstance } from '../engine'
import { Card } from './Card'
import { keepFocusInside } from './focusTrap'

export interface TrapChoiceProps {
  /** What happened, for example "CPU's Cinder Wolf attacks your Tide Sprite". */
  prompt: string
  traps: CardInstance[]
  /** Fire this trap, or none (null). */
  onChoose: (trapUid: number | null) => void
}

export function TrapChoice({ prompt, traps, onChoose }: TrapChoiceProps) {
  // Escape declines, wherever focus is: the safe choice, since unused traps stay set.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onChoose(null)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [onChoose])

  return (
    <div
      className="trap-choice-overlay"
      onKeyDown={keepFocusInside}
      role="dialog"
      aria-modal="true"
      aria-labelledby="trap-choice-title"
    >
      <div className="trap-choice-box">
        <h2 id="trap-choice-title">Use a trap?</h2>
        <p>{prompt}</p>
        <div className="trap-choice-cards">
          {traps.map((trap, i) => (
            <div key={trap.uid} className="trap-choice-option">
              <Card card={trap.card} />
              <button type="button" onClick={() => onChoose(trap.uid)} autoFocus={i === 0}>
                Use {trap.card.name}
              </button>
            </div>
          ))}
        </div>
        <button type="button" className="trap-choice-none" onClick={() => onChoose(null)}>
          Don't use a trap
        </button>
      </div>
    </div>
  )
}
