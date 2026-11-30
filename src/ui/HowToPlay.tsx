// The How to Play guide: a modal popup with the rules, grouped into short
// sections (the text is in guideText.ts). Close gets keyboard focus when it
// opens, without scrolling to it, so the guide opens at the top. Tab stays
// inside it, Escape or Close shuts it, and Battle makes the board behind it
// inert (like the victory screen).

import { useEffect, useRef } from 'react'
import { keepFocusInside } from './focusTrap'
import { GUIDE_SECTIONS } from './guideText'

export interface HowToPlayProps {
  onClose: () => void
}

export function HowToPlay({ onClose }: HowToPlayProps) {
  // Focus Close for keyboard players, but don't scroll to it: it is at the
  // bottom of a long guide, and players should start reading at Basics.
  const closeRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    closeRef.current?.focus({ preventScroll: true })
  }, [])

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
        {GUIDE_SECTIONS.map((section) => (
          <section key={section.title} className="guide-section" aria-label={section.title}>
            <h3>{section.title}</h3>
            <ul className="guide-rules">
              {section.entries.map((entry) => (
                <li key={entry.name}>
                  <strong>{entry.name}:</strong> {entry.what}
                  {entry.how && <span className="guide-how"> How: {entry.how}</span>}
                  {entry.useful && <span className="guide-useful"> When it helps: {entry.useful}</span>}
                </li>
              ))}
            </ul>
          </section>
        ))}
        <button type="button" onClick={onClose} ref={closeRef}>
          Close
        </button>
      </div>
    </div>
  )
}
