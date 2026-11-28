// The battle screen. Holds the match state and turns clicks into engine actions.
// No game rules live here: legality comes from getLegalActions, and every move
// goes through applyAction. Engine errors are shown as a short message.

import { useEffect, useRef, useState } from 'react'
import {
  applyAction,
  getLegalActions,
  type Action,
  type AttackTarget,
  type MatchState,
  type PlayerIndex,
} from '../engine'
import type { CardHighlight } from './Card'
import { Hand } from './Hand'
import { newBattle } from './matchSetup'
import { PlayerSide } from './PlayerSide'
import { TurnBar } from './TurnBar'
import { VictoryScreen } from './VictoryScreen'
import './battle.css'

const PLAYER_LABELS: Record<PlayerIndex, string> = { 0: 'Player 1', 1: 'Player 2' }

function sameTarget(a: AttackTarget, b: AttackTarget): boolean {
  if (a.kind === 'player' || b.kind === 'player') return a.kind === b.kind
  return a.uid === b.uid
}

export interface BattleProps {
  /** Starting state, mainly for tests. Defaults to the seeded starter match. */
  initialState?: MatchState
}

export function Battle({ initialState }: BattleProps) {
  const [state, setState] = useState<MatchState>(() => initialState ?? newBattle())
  const [attackerUid, setAttackerUid] = useState<number | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const endTurnRef = useRef<HTMLButtonElement>(null)
  const wasOver = useRef(false)

  const gameOver = state.winner !== null

  // After Play again, the board is no longer inert: move focus back into it.
  useEffect(() => {
    if (wasOver.current && !gameOver) endTurnRef.current?.focus()
    wasOver.current = gameOver
  }, [gameOver])

  const legal = getLegalActions(state)
  const playableUids = new Set(legal.flatMap((a) => (a.type === 'summon' ? [a.cardUid] : [])))
  const readyAttackers = new Set(legal.flatMap((a) => (a.type === 'attack' ? [a.attackerUid] : [])))
  const legalTargets = legal.flatMap((a) =>
    a.type === 'attack' && a.attackerUid === attackerUid ? [a.target] : [],
  )
  const isLegalTarget = (target: AttackTarget) => legalTargets.some((t) => sameTarget(t, target))

  const active = state.activePlayer
  const enemy: PlayerIndex = active === 0 ? 1 : 0

  function run(action: Action) {
    const result = applyAction(state, action)
    setAttackerUid(null)
    if (result.ok) {
      setState(result.state)
      setMessage(null)
    } else {
      setMessage(result.error.message)
    }
  }

  function attackTarget(target: AttackTarget) {
    if (attackerUid !== null) run({ type: 'attack', attackerUid, target })
  }

  function handleCreatureClick(owner: PlayerIndex, uid: number) {
    if (owner === active) {
      // Select (or unselect) an attacker. The engine checks it when the attack is made.
      setAttackerUid(attackerUid === uid ? null : uid)
      setMessage(null)
    } else {
      attackTarget({ kind: 'creature', uid })
    }
  }

  function highlightFor(owner: PlayerIndex, uid: number): CardHighlight {
    if (owner === active) {
      if (uid === attackerUid) return 'selected'
      return readyAttackers.has(uid) ? 'ready' : 'none'
    }
    return isLegalTarget({ kind: 'creature', uid }) ? 'target' : 'none'
  }

  function renderSide(index: PlayerIndex, position: 'top' | 'bottom') {
    const isEnemy = index === enemy
    return (
      <PlayerSide
        player={state.players[index]}
        label={PLAYER_LABELS[index]}
        position={position}
        isActive={index === active}
        maxCreatures={state.settings.maxCreatures}
        maxTraps={state.settings.maxTraps}
        creatureHighlight={(uid) => highlightFor(index, uid)}
        onCreatureClick={(uid) => handleCreatureClick(index, uid)}
        playerTargetable={isEnemy && isLegalTarget({ kind: 'player' })}
        onPlayerClick={isEnemy && attackerUid !== null ? () => attackTarget({ kind: 'player' }) : undefined}
      />
    )
  }

  function playAgain() {
    setState(newBattle())
    setAttackerUid(null)
    setMessage(null)
  }

  return (
    <main className="battle">
      {/* While the victory popup is open, the board can't be clicked or reached with Tab. */}
      <div className="board" inert={gameOver}>
        {renderSide(1, 'top')}
        <TurnBar
          turn={state.turn}
          activeLabel={PLAYER_LABELS[active]}
          onEndTurn={() => run({ type: 'endTurn' })}
          endTurnRef={endTurnRef}
        />
        {renderSide(0, 'bottom')}

        <div className="message-bar" role="status">
          {message}
        </div>

        <Hand
          cards={state.players[active].hand}
          playableUids={playableUids}
          onPlay={(uid) => run({ type: 'summon', cardUid: uid })}
        />
      </div>

      {state.winner !== null && <VictoryScreen winnerLabel={PLAYER_LABELS[state.winner]} onPlayAgain={playAgain} />}
    </main>
  )
}
