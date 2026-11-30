// Shown over the board once a player's HP reaches 0. It is a modal popup:
// Play again gets keyboard focus, Tab stays inside it, and Battle makes the
// board behind it inert. After a match with a pack deck, Play again is called
// Same deck, and a New packs button goes back to pack opening.

import { keepFocusInside } from './focusTrap'

export interface VictoryScreenProps {
  winnerLabel: string
  onPlayAgain: () => void
  /** Set for a match with a pack deck: offers New packs next to Same deck. */
  onNewPacks?: () => void
}

export function VictoryScreen({ winnerLabel, onPlayAgain, onNewPacks }: VictoryScreenProps) {
  return (
    <div className="victory-overlay" onKeyDown={keepFocusInside} role="dialog" aria-modal="true" aria-labelledby="victory-title">
      <div className="victory-box">
        <h2 id="victory-title">{winnerLabel} wins!</h2>
        <button type="button" onClick={onPlayAgain} autoFocus>
          {onNewPacks ? 'Same deck' : 'Play again'}
        </button>
        {onNewPacks && (
          <button type="button" onClick={onNewPacks}>
            New packs
          </button>
        )}
      </div>
    </div>
  )
}
