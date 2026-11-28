// The middle bar between the two sides: turn number, whose turn it is, End turn.

import type { Ref } from 'react'

export interface TurnBarProps {
  turn: number
  activeLabel: string
  onEndTurn: () => void
  /** Lets Battle move keyboard focus to End turn, for example after Play again. */
  endTurnRef?: Ref<HTMLButtonElement>
}

export function TurnBar({ turn, activeLabel, onEndTurn, endTurnRef }: TurnBarProps) {
  return (
    <div className="turn-bar">
      <span>Turn {turn}</span>
      <span aria-label="Active player">{activeLabel}'s turn</span>
      <button type="button" onClick={onEndTurn} ref={endTurnRef}>
        End turn
      </button>
    </div>
  )
}
