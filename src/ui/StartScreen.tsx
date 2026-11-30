// The first screen: open packs and build a deck, or jump straight into a match
// with two random decks.

import './packs.css'
import { ReleaseNote } from './ReleaseNote'

export interface StartScreenProps {
  /** True when packs from an earlier visit are saved, so Open packs carries on with them. */
  hasSavedPacks: boolean
  /** Why the saved packs can't be loaded, or null if there is nothing to explain. */
  saveMessage?: string | null
  onOpenPacks: () => void
  onQuickMatch: () => void
}

export function StartScreen({ hasSavedPacks, saveMessage = null, onOpenPacks, onQuickMatch }: StartScreenProps) {
  return (
    <main className="screen start-screen">
      <h1>Mythic Realms</h1>
      {saveMessage && (
        <p className="save-message" role="status">
          {saveMessage}
        </p>
      )}
      <div className="start-buttons">
        <button type="button" className="big-button" onClick={onOpenPacks} autoFocus>
          Open packs
        </button>
        <p className="hint">
          {hasSavedPacks ? 'Carry on with your saved packs and deck.' : 'Pick your elements, open 5 packs and build a 40 card deck.'}
        </p>
        <button type="button" className="big-button" onClick={onQuickMatch}>
          Quick match
        </button>
        <p className="hint">Play right away with a random deck.</p>
      </div>
      <ReleaseNote seed={null} placement="bottom-right" />
    </main>
  )
}
