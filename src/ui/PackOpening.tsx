// Pack opening screen. First the player picks two elements (or mixed), then
// opens their packs one at a time: the 15 cards flip over, and the player keeps
// or discards the whole pack. Every rule (what is in a pack, when a discard is
// allowed) lives in the engine; this screen only shows it.

import { useState } from 'react'
import {
  ALL_ELEMENTS,
  PACK_COUNT,
  currentPackIndex,
  discardBlocker,
  discardsLeft,
  type Element,
  type ElementChoice,
  type PackSession,
} from '../engine'
import { Card } from './Card'
import './packs.css'

/** Milliseconds between one card flipping and the next, so the pack opens left to right. */
const FLIP_STAGGER_MS = 60

export interface PackOpeningProps {
  /** The packs being opened, or null while the player is still choosing elements. */
  session: PackSession | null
  onChoose: (choice: ElementChoice) => void
  onKeep: () => void
  onDiscard: () => void
}

export function PackOpening({ session, onChoose, onKeep, onDiscard }: PackOpeningProps) {
  if (session === null) return <ElementPicker onChoose={onChoose} />
  const index = currentPackIndex(session)
  if (index === null) return null
  const blocker = discardBlocker(session)
  const left = discardsLeft(session)

  return (
    <main className="screen pack-screen">
      <h2>
        Pack {index + 1} of {PACK_COUNT}
      </h2>
      {/* A new key for each pack replays the flip and moves focus back to Keep. */}
      <div className="pack-cards" key={index} aria-label={`Pack ${index + 1} cards`}>
        {session.packs[index].map((card, i) => (
          <div key={i} className="pack-card" style={{ animationDelay: `${i * FLIP_STAGGER_MS}ms` }}>
            <Card card={card} />
          </div>
        ))}
      </div>
      <div className="pack-actions" key={`actions-${index}`}>
        <button type="button" className="big-button" onClick={onKeep} autoFocus>
          Keep pack
        </button>
        <button type="button" className="big-button secondary" onClick={onDiscard} disabled={blocker !== null}>
          Discard pack
        </button>
        <span className="discards-left">
          {left} {left === 1 ? 'discard' : 'discards'} left
        </span>
      </div>
      {blocker !== null && left > 0 && <p className="hint">{blocker}.</p>}
      <p className="hint">A discarded pack is gone for good.</p>
    </main>
  )
}

function ElementPicker({ onChoose }: { onChoose: (choice: ElementChoice) => void }) {
  const [picked, setPicked] = useState<Element[]>([])

  function toggle(element: Element) {
    setPicked((current) => {
      if (current.includes(element)) return current.filter((e) => e !== element)
      // Picking a third element swaps out the oldest pick.
      return [...current, element].slice(-2)
    })
  }

  return (
    <main className="screen pack-screen">
      <h2>Choose your elements</h2>
      <p className="hint">Pick two elements. Your packs will only hold cards of those elements.</p>
      <div className="element-buttons">
        {ALL_ELEMENTS.map((element) => (
          <button
            key={element}
            type="button"
            className={`element-button element-${element.toLowerCase()}`}
            aria-pressed={picked.includes(element)}
            onClick={() => toggle(element)}
          >
            {element}
          </button>
        ))}
      </div>
      <div className="pack-actions">
        <button
          type="button"
          className="big-button"
          disabled={picked.length !== 2}
          onClick={() => onChoose([picked[0], picked[1]])}
        >
          Open packs
        </button>
        <button type="button" className="big-button secondary" onClick={() => onChoose('mixed')}>
          Mixed (all six)
        </button>
      </div>
    </main>
  )
}
