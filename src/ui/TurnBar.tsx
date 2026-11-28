// The middle bar between the two sides: turn number, whose turn it is, End turn.

export interface TurnBarProps {
  turn: number
  activeLabel: string
  onEndTurn: () => void
}

export function TurnBar({ turn, activeLabel, onEndTurn }: TurnBarProps) {
  return (
    <div className="turn-bar">
      <span>Turn {turn}</span>
      <span aria-label="Active player">{activeLabel}'s turn</span>
      <button type="button" onClick={onEndTurn}>
        End turn
      </button>
    </div>
  )
}
