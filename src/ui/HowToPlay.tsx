// The How to Play guide: a modal popup with the rules in short sentences.
// Close gets keyboard focus when it opens, Tab stays inside it, Escape or
// Close shuts it, and Battle makes the board behind it inert (like the victory screen).

import { useEffect } from 'react'
import { DEFAULT_SETTINGS } from '../engine'
import { keepFocusInside } from './focusTrap'

export interface HowToPlayProps {
  onClose: () => void
}

const RULES: { title: string; text: string }[] = [
  { title: 'Goal', text: `Bring the CPU's HP from ${DEFAULT_SETTINGS.startingHp} to 0.` },
  {
    title: 'Mana',
    text: `You gain more mana each turn. Unspent mana is saved, up to ${DEFAULT_SETTINGS.reserveCap}.`,
  },
  { title: 'Playing cards', text: 'Click a card in your hand to summon it. Dimmed cards cost too much.' },
  {
    title: 'Attacking',
    text: "Creatures can't attack the turn they're summoned unless they have Charge. Click your creature, then a target.",
  },
  { title: 'Damage', text: 'Defense soaks damage first, then HP takes the rest. Broken defense stays broken.' },
  {
    title: 'Evolving',
    text: "Play an evolved card on its earlier form to pay only the cost difference. It can't attack that turn.",
  },
  { title: 'Guard', text: 'You must attack Guard creatures first.' },
  { title: 'Flying', text: 'Flying ignores Guard, unless the creature has both Guard and Flying.' },
]

export function HowToPlay({ onClose }: HowToPlayProps) {
  // Escape closes the guide wherever focus is.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  return (
    <div className="guide-overlay" onKeyDown={keepFocusInside} role="dialog" aria-modal="true" aria-labelledby="guide-title">
      <div className="guide-box">
        <h2 id="guide-title">How to play</h2>
        <ul className="guide-rules">
          {RULES.map((rule) => (
            <li key={rule.title}>
              <strong>{rule.title}:</strong> {rule.text}
            </li>
          ))}
        </ul>
        <button type="button" onClick={onClose} autoFocus>
          Close
        </button>
      </div>
    </div>
  )
}
