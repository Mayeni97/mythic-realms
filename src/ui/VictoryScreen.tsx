// Shown over the board once a player's HP reaches 0.

export interface VictoryScreenProps {
  winnerLabel: string
  onPlayAgain: () => void
}

export function VictoryScreen({ winnerLabel, onPlayAgain }: VictoryScreenProps) {
  return (
    <div className="victory-overlay" role="dialog" aria-label="Victory">
      <div className="victory-box">
        <h2>{winnerLabel} wins!</h2>
        <button type="button" onClick={onPlayAgain}>
          Play again
        </button>
      </div>
    </div>
  )
}
