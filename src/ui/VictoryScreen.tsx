// Shown over the board once a player's HP reaches 0. It is a modal popup:
// Play again gets keyboard focus, and Battle makes the board behind it inert.

export interface VictoryScreenProps {
  winnerLabel: string
  onPlayAgain: () => void
}

export function VictoryScreen({ winnerLabel, onPlayAgain }: VictoryScreenProps) {
  return (
    <div className="victory-overlay" role="dialog" aria-modal="true" aria-labelledby="victory-title">
      <div className="victory-box">
        <h2 id="victory-title">{winnerLabel} wins!</h2>
        <button type="button" onClick={onPlayAgain} autoFocus>
          Play again
        </button>
      </div>
    </div>
  )
}
