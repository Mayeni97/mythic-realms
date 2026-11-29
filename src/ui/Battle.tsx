// The battle screen. Holds the match state and turns clicks into engine actions.
// No game rules live here: legality comes from getLegalActions, every player
// move goes through applyAction, and the CPU's moves come from playCpuAction.
// Engine errors are shown as a short message.
// Traps: when one of your traps matches a CPU action, the match pauses and the
// TrapChoice popup asks you; the CPU waits. When a CPU trap matches your action,
// the CPU answers it. A trap that fires is shown face up for a moment.

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  applyAction,
  evolveCost,
  getLegalActions,
  playCpuAction,
  type Action,
  type AttackTarget,
  type Card as CardData,
  type MatchState,
  type PlayerIndex,
} from '../engine'
import type { CardHighlight } from './Card'
import { describeCpuMove } from './cpuLog'
import { describeEffectLog } from './effectText'
import { hasSeenGuide, markGuideSeen } from './guideStorage'
import { Hand } from './Hand'
import { HowToPlay } from './HowToPlay'
import { newBattle, randomSeed, seedFromAddress } from './matchSetup'
import { PlayerSide } from './PlayerSide'
import { TrapChoice } from './TrapChoice'
import { TurnBar } from './TurnBar'
import { VictoryScreen } from './VictoryScreen'
import './battle.css'

/** The person plays the bottom side; the CPU plays the top side. */
const HUMAN: PlayerIndex = 0
const CPU: PlayerIndex = 1
const PLAYER_LABELS: Record<PlayerIndex, string> = { 0: 'Player', 1: 'CPU' }

/** Pause between CPU moves, so the player can follow what it does. */
export const CPU_DELAY_MS = 800

/** How long a trap that just fired stays face up. */
export const TRAP_REVEAL_MS = 1500

/** A trap that fired during the latest action, if any, so it can be shown face up. */
function firedTrap(state: MatchState): { owner: PlayerIndex; card: CardData } | null {
  const entry = state.effectLog.find((e) => e.kind === 'trapFired')
  return entry?.kind === 'trapFired' ? { owner: entry.owner, card: entry.card } : null
}

/** What set off the trap choice, in words, for the popup. */
function trapPrompt(state: MatchState): string {
  const pending = state.pendingTrap
  if (!pending) return ''
  const enemy = state.players[CPU]
  const creature = enemy.creatures.find((c) => c.uid === pending.triggeringUid)?.card.name ?? 'A creature'
  if (!pending.attack) return `CPU summoned ${creature}.`
  const { target } = pending.attack
  if (target.kind === 'player') return `CPU's ${creature} attacks you.`
  const victim = state.players[HUMAN].creatures.find((c) => c.uid === target.uid)?.card.name ?? 'creature'
  return `CPU's ${creature} attacks your ${victim}.`
}

/** The effects that fired during the latest action, as log lines. */
function effectLines(state: MatchState): string[] {
  return state.effectLog.map((entry) => describeEffectLog(entry, PLAYER_LABELS))
}

function sameTarget(a: AttackTarget, b: AttackTarget): boolean {
  if (a.kind === 'player' || b.kind === 'player') return a.kind === b.kind
  return a.uid === b.uid
}

/** The first match uses ?seed=... from the page address if there is one, otherwise a random seed. */
function firstMatch(): MatchState {
  return newBattle(seedFromAddress(window.location.search) ?? randomSeed())
}

/**
 * Remove ?seed=... from the address, so reloading doesn't replay an old match.
 * Some embedded pages don't allow changing the address; that is not worth
 * blocking a new match over, so a failure is ignored.
 */
function clearSeedFromAddress() {
  try {
    const url = new URL(window.location.href)
    if (!url.searchParams.has('seed')) return
    url.searchParams.delete('seed')
    window.history.replaceState(window.history.state, '', url)
  } catch {
    // Keep the old address; the new match still starts.
  }
}

export interface BattleProps {
  /** Starting state, mainly for tests. Defaults to a match from the address seed or a random seed. */
  initialState?: MatchState
  /** Pause between CPU moves in milliseconds. Tests set this to 0. */
  cpuDelayMs?: number
  /** How long a fired trap stays face up, in milliseconds. */
  trapRevealMs?: number
}

export function Battle({ initialState, cpuDelayMs = CPU_DELAY_MS, trapRevealMs = TRAP_REVEAL_MS }: BattleProps) {
  const [state, setState] = useState<MatchState>(() => initialState ?? firstMatch())
  const [attackerUid, setAttackerUid] = useState<number | null>(null)
  /** An evolve card that could evolve more than one creature, waiting for the player to pick one. */
  const [evolveCardUid, setEvolveCardUid] = useState<number | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  /** The battle log: the latest CPU move and the effects that fired, for either player. */
  const [battleLog, setBattleLog] = useState<string[]>([])
  /** The How to Play guide opens by itself on the first visit only. */
  const [guideOpen, setGuideOpen] = useState(() => !hasSeenGuide())
  const closeGuide = useCallback(() => setGuideOpen(false), [])
  /** A trap that just fired, shown face up in its owner's trap row for a moment. */
  const [revealed, setRevealed] = useState<{ owner: PlayerIndex; card: CardData } | null>(null)
  const endTurnRef = useRef<HTMLButtonElement>(null)
  const guideButtonRef = useRef<HTMLButtonElement>(null)
  const popupWasOpen = useRef(false)
  const wasLocked = useRef(false)

  const gameOver = state.winner !== null
  const cpuTurn = state.activePlayer === CPU && !gameOver
  const pending = state.pendingTrap
  /** One of your traps matches a CPU action: the popup asks you, and the CPU waits. */
  const youChooseTrap = pending?.defender === HUMAN
  /** One of the CPU's traps matches your action: the CPU answers it. */
  const cpuChoosesTrap = pending?.defender === CPU
  /** The CPU moves on its own turn (unless it is waiting for you) and answers its own trap choices. */
  const cpuShouldAct = !gameOver && !guideOpen && (cpuChoosesTrap || (cpuTurn && !youChooseTrap))
  /** The board is locked during the CPU's turn, during any trap choice, and under every popup. */
  const locked = gameOver || cpuTurn || guideOpen || pending !== null
  const popupOpen = guideOpen || youChooseTrap

  // Once the guide has been shown, don't open it by itself again.
  useEffect(() => {
    if (guideOpen) markGuideSeen()
  }, [guideOpen])

  // Closing a popup while the board stays locked (the CPU's turn): the effect
  // below can't move focus to End turn, so put it back on the How to play button.
  useEffect(() => {
    if (popupWasOpen.current && !popupOpen && locked) guideButtonRef.current?.focus()
    popupWasOpen.current = popupOpen
  }, [popupOpen, locked])

  // A fired trap stays face up for a moment, then goes back to the graveyard view.
  useEffect(() => {
    if (!revealed) return
    const timer = setTimeout(() => setRevealed(null), trapRevealMs)
    return () => clearTimeout(timer)
  }, [revealed, trapRevealMs])

  /** After any move: show the trap that fired, if one did. */
  function showFiredTrap(next: MatchState) {
    const fired = firedTrap(next)
    if (fired) setRevealed(fired)
  }

  // When the board unlocks (your turn again, or Play again), move focus back to End turn.
  useEffect(() => {
    if (wasLocked.current && !locked) endTurnRef.current?.focus()
    wasLocked.current = locked
  }, [locked])

  // CPU: make one move after a short pause. The new state re-runs this effect,
  // so the CPU keeps going until it ends its turn. It waits while the How to
  // Play guide is open or while you choose a trap, so nothing happens behind a popup.
  useEffect(() => {
    if (!cpuShouldAct) return
    const timer = setTimeout(() => {
      const move = playCpuAction(state)
      if (!move) return // match over: nothing to play
      const { action, result } = move
      if (result.ok) {
        setState(result.state)
        showFiredTrap(result.state)
        if (action.type === 'respondToTrap') {
          // Answering its own trap: show what fired (if anything) without naming an unused trap.
          const lines = effectLines(result.state)
          if (lines.length > 0) setBattleLog(lines)
        } else {
          setBattleLog([describeCpuMove(state, action), ...effectLines(result.state)])
        }
        return
      }
      // Should never happen, but never leave the game stuck on the CPU's turn.
      setMessage(`CPU error: ${result.error.message}`)
      const fallback = applyAction(state, { type: 'endTurn' })
      if (fallback.ok) setState(fallback.state)
    }, cpuDelayMs)
    return () => clearTimeout(timer)
  }, [state, cpuShouldAct, cpuDelayMs])

  // Only the player's own options are highlighted; nothing is during the CPU's turn or a trap choice.
  const legal = cpuTurn || pending ? [] : getLegalActions(state)
  const playableUids = new Set(legal.flatMap((a) => (a.type === 'summon' ? [a.cardUid] : [])))
  const readyAttackers = new Set(legal.flatMap((a) => (a.type === 'attack' ? [a.attackerUid] : [])))
  const legalTargets = legal.flatMap((a) =>
    a.type === 'attack' && a.attackerUid === attackerUid ? [a.target] : [],
  )
  const isLegalTarget = (target: AttackTarget) => legalTargets.some((t) => sameTarget(t, target))

  // Evolve: which creatures each hand card can evolve, and what that costs.
  const evolveTargets = new Map<number, number[]>()
  for (const a of legal) {
    if (a.type === 'evolve') evolveTargets.set(a.cardUid, [...(evolveTargets.get(a.cardUid) ?? []), a.targetUid])
  }
  /** Cards that can be summoned at full cost right now, before evolve cards are added below. */
  const summonableUids = new Set(playableUids)
  for (const uid of evolveTargets.keys()) playableUids.add(uid)
  // Spells that can be cast right now (affordable, with something to target) and traps that can be set light up too.
  for (const a of legal) if (a.type === 'castSpell' || a.type === 'setTrap') playableUids.add(a.cardUid)
  const evolveCosts = new Map<number, number>()
  const human = state.players[HUMAN]
  for (const [cardUid, [targetUid]] of evolveTargets) {
    const card = human.hand.find((c) => c.uid === cardUid)!.card
    const earlier = human.creatures.find((c) => c.uid === targetUid)!.card
    evolveCosts.set(cardUid, evolveCost(card, earlier))
  }
  /** Creatures to glow purple: the selected card's options, or every creature some hand card can evolve. */
  const evolvableUids = new Set(
    evolveCardUid !== null ? (evolveTargets.get(evolveCardUid) ?? []) : [...evolveTargets.values()].flat(),
  )

  function run(action: Action) {
    if (locked) return // the CPU is playing, or the match is over
    const result = applyAction(state, action)
    setAttackerUid(null)
    setEvolveCardUid(null)
    if (result.ok) {
      setState(result.state)
      setMessage(null)
      showFiredTrap(result.state)
      // Show the effects your move caused. A move without effects leaves the log as it was.
      if (result.state.effectLog.length > 0) setBattleLog(effectLines(result.state))
    } else {
      setMessage(result.error.message)
    }
  }

  /** You answered the trap popup: fire that trap, or none. */
  function respondToTrap(trapUid: number | null) {
    if (!youChooseTrap) return
    const result = applyAction(state, { type: 'respondToTrap', trapUid })
    if (!result.ok) {
      setMessage(result.error.message)
      return
    }
    setState(result.state)
    showFiredTrap(result.state)
    const lines = effectLines(result.state)
    if (lines.length > 0) setBattleLog(lines)
  }

  function attackTarget(target: AttackTarget) {
    if (attackerUid !== null) run({ type: 'attack', attackerUid, target })
  }

  /**
   * A hand card was clicked.
   * - It's a spell: cast it.
   * - It's a trap: set it face down.
   * - It can't evolve anything: summon it (the engine explains why if that isn't allowed).
   * - It can evolve exactly one creature and can't be summoned at full cost: evolve it.
   * - Otherwise the player has a choice: select the card and wait. Clicking a purple
   *   creature evolves it, the "Play at full cost" button summons it, and clicking
   *   the card again cancels.
   */
  function handleHandClick(cardUid: number) {
    if (locked) return
    // A spell is cast straight away; the engine explains if it can't be (cost or no target).
    const type = human.hand.find((c) => c.uid === cardUid)?.card.type
    if (type === 'spell') {
      run({ type: 'castSpell', cardUid })
      return
    }
    if (type === 'trap') {
      run({ type: 'setTrap', cardUid })
      return
    }
    const targets = evolveTargets.get(cardUid) ?? []
    if (targets.length === 0) {
      run({ type: 'summon', cardUid })
    } else if (targets.length === 1 && !summonableUids.has(cardUid)) {
      run({ type: 'evolve', cardUid, targetUid: targets[0] })
    } else {
      const selecting = evolveCardUid !== cardUid
      setEvolveCardUid(selecting ? cardUid : null)
      setAttackerUid(null)
      const prompt = summonableUids.has(cardUid)
        ? 'Choose a creature to evolve, or play it at full cost.'
        : 'Choose a creature to evolve.'
      setMessage(selecting ? prompt : null)
    }
  }

  /** The selected evolve card, if it may also be summoned at full cost (shows the button). */
  const fullCostCard =
    evolveCardUid !== null && summonableUids.has(evolveCardUid)
      ? human.hand.find((c) => c.uid === evolveCardUid)
      : undefined

  function handleCreatureClick(owner: PlayerIndex, uid: number) {
    if (locked) return
    if (owner === HUMAN && evolveCardUid !== null) {
      // An evolve card is waiting: clicking one of its creatures evolves it; anything else cancels.
      if (evolvableUids.has(uid)) {
        run({ type: 'evolve', cardUid: evolveCardUid, targetUid: uid })
        return
      }
      setEvolveCardUid(null)
    }
    if (owner === HUMAN) {
      // Select (or unselect) an attacker. The engine checks it when the attack is made.
      setAttackerUid(attackerUid === uid ? null : uid)
      setMessage(null)
    } else {
      attackTarget({ kind: 'creature', uid })
    }
  }

  function highlightFor(owner: PlayerIndex, uid: number): CardHighlight {
    if (owner === HUMAN) {
      if (uid === attackerUid) return 'selected'
      if (evolvableUids.has(uid)) return 'evolve'
      return readyAttackers.has(uid) ? 'ready' : 'none'
    }
    return isLegalTarget({ kind: 'creature', uid }) ? 'target' : 'none'
  }

  function renderSide(index: PlayerIndex, position: 'top' | 'bottom') {
    const isEnemy = index === CPU
    return (
      <PlayerSide
        player={state.players[index]}
        label={PLAYER_LABELS[index]}
        position={position}
        isActive={index === state.activePlayer}
        maxCreatures={state.settings.maxCreatures}
        maxTraps={state.settings.maxTraps}
        creatureHighlight={(uid) => highlightFor(index, uid)}
        onCreatureClick={(uid) => handleCreatureClick(index, uid)}
        playerTargetable={isEnemy && isLegalTarget({ kind: 'player' })}
        onPlayerClick={isEnemy && attackerUid !== null ? () => attackTarget({ kind: 'player' }) : undefined}
        ownSide={index === HUMAN}
        revealedTrap={revealed?.owner === index ? revealed.card : null}
      />
    )
  }

  function playAgain() {
    // Start the new match first, so Play again works even if the address can't be changed.
    setState(newBattle(randomSeed()))
    setAttackerUid(null)
    setEvolveCardUid(null)
    setMessage(null)
    setBattleLog([])
    setRevealed(null)
    clearSeedFromAddress()
  }

  return (
    <main className="battle">
      {/* Both board parts are locked during the CPU's turn, during a trap choice
          and under every popup: no clicks, no Tab. The battle log sits between them, outside the
          lock, so screen readers can still announce each move and effect. */}
      <div className="board" inert={locked}>
        {renderSide(CPU, 'top')}
        <TurnBar
          turn={state.turn}
          activeLabel={PLAYER_LABELS[state.activePlayer]}
          onEndTurn={() => run({ type: 'endTurn' })}
          endTurnRef={endTurnRef}
        />
      </div>

      <div className="battle-log" role="log" aria-label="Battle log">
        {battleLog.map((line, i) => (
          <div key={i}>{line}</div>
        ))}
      </div>

      <div className="board" inert={locked}>
        {renderSide(HUMAN, 'bottom')}

        <div className="message-bar" role="status">
          {message}
        </div>

        {fullCostCard && (
          <div className="choice-bar">
            <button type="button" onClick={() => run({ type: 'summon', cardUid: fullCostCard.uid })}>
              Play at full cost ({fullCostCard.card.cost})
            </button>
          </div>
        )}

        <Hand
          cards={state.players[HUMAN].hand}
          playableUids={playableUids}
          evolveCosts={evolveCosts}
          selectedUid={evolveCardUid}
          onPlay={handleHandClick}
        />
      </div>

      {/* Shown so a match can be replayed by opening the page with ?seed=<this number>. */}
      <div className="seed-label" aria-label="Match seed">
        Seed {state.seed}
      </div>

      {/* Works on either player's turn, but not under a popup. */}
      <button
        type="button"
        className="guide-button"
        ref={guideButtonRef}
        inert={popupOpen || gameOver}
        onClick={() => setGuideOpen(true)}
      >
        How to play
      </button>

      {guideOpen && <HowToPlay onClose={closeGuide} />}

      {youChooseTrap && !guideOpen && (
        <TrapChoice
          prompt={trapPrompt(state)}
          traps={human.traps.filter((t) => pending.trapUids.includes(t.uid))}
          onChoose={respondToTrap}
        />
      )}

      {state.winner !== null && <VictoryScreen winnerLabel={PLAYER_LABELS[state.winner]} onPlayAgain={playAgain} />}
    </main>
  )
}
