// The first screen: open packs and build a deck, or jump straight into a match
// with two random decks.

import './packs.css'

export interface StartScreenProps {
  /** True when packs from an earlier visit are saved, so Open packs carries on with them. */
  hasSavedPacks: boolean
  onOpenPacks: () => void
  onQuickMatch: () => void
}

export function StartScreen({ hasSavedPacks, onOpenPacks, onQuickMatch }: StartScreenProps) {
  return (
    <main className="screen start-screen">
      <h1>Mythic Realms</h1>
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
    </main>
  )
}
