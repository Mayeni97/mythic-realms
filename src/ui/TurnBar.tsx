// The turn controls. TurnBar is the middle of the arena: turn number and whose
// turn it is. EndTurnButton is the large End turn button in the bottom-right
// corner; Battle puts it after the hand, inside the locked board, so it can't be
// clicked during the CPU's turn.

import type { Ref } from 'react'

export interface TurnBarProps {
  turn: number
  activeLabel: string
}

export function TurnBar({ turn, activeLabel }: TurnBarProps) {
  return (
    <div className="turn-bar">
      <span>Turn {turn}</span>
      <span aria-label="Active player">{activeLabel}'s turn</span>
    </div>
  )
}

export interface EndTurnButtonProps {
  onEndTurn: () => void
  /** Lets Battle move keyboard focus to End turn, for example after Play again. */
  endTurnRef?: Ref<HTMLButtonElement>
}

export function EndTurnButton({ onEndTurn, endTurnRef }: EndTurnButtonProps) {
  return (
    <button type="button" className="end-turn-button" onClick={onEndTurn} ref={endTurnRef}>
      End turn
    </button>
  )
}
