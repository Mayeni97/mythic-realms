// The battle screen. Holds the match state and turns clicks into engine actions.
// No game rules live here: legality comes from getLegalActions, every player
// move goes through applyAction, and the CPU's moves come from playCpuAction.
// Engine errors are shown as a short message.
// Traps: when one of your traps matches a CPU action, the match pauses and the
// TrapChoice popup asks you; the CPU waits. When a CPU trap matches your action,
// the CPU answers it. A trap that fires is shown face up for a moment.
// Equipment: click it in your hand, then one of your creatures. Revive: a
// "choose" revive opens the graveyard viewer to pick from; a "top" revive shows
// the creature rising out of the graveyard. Your own graveyard can be looked
// through at any time by clicking it.
// Environments: clicking one in your hand plays it into your environment slot.
// If its earlier form is already there, it upgrades instead, paying only the
// difference. The log says "You played Serene Lake" or "You upgraded ...".
// Fusion: a fusion card you can fuse lights up, and the creatures it can use
// glow teal. Clicking it fuses at once when only one pair of materials works;
// otherwise click the card, then each of the two materials. A fusion card you
// can't fuse stays dimmed, and clicking it says which materials are missing.

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  applyAction,
  evolveCost,
  fusionPairs,
  getLegalActions,
  isFusion,
  playCpuAction,
  upgradeCost,
  type Action,
  type AttackTarget,
  type Card as CardData,
  type MatchState,
  type PlayerIndex,
} from '../engine'
import type { CardHighlight } from './Card'
import { describeCpuMove, describeEnvironmentMove, describeFusion } from './cpuLog'
import { describeEffectLog } from './effectText'
import { GraveyardViewer } from './GraveyardViewer'
import { hasSeenGuide, markGuideSeen } from './guideStorage'
import { Hand } from './Hand'
import { HowToPlay } from './HowToPlay'
import { newBattle, randomSeed, seedFromAddress } from './matchSetup'
import { ReleaseNote } from './ReleaseNote'
import { PlayerSide } from './PlayerSide'
import { TrapChoice } from './TrapChoice'
import { EndTurnButton, TurnBar } from './TurnBar'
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

/** How long a creature revived from the top of the graveyard is shown rising out of it. */
export const REVIVE_RISE_MS = 1200

/** A creature brought back by a "top" revive during the latest action, if any. */
function risenCreature(state: MatchState): { owner: PlayerIndex; card: CardData } | null {
  const entry = state.effectLog.find((e) => e.kind === 'effect' && e.action === 'revive')
  if (entry?.kind !== 'effect' || entry.target.kind !== 'creature') return null
  const { owner, name } = entry.target
  const creature = state.players[owner].creatures.findLast((c) => c.card.name === name)
  return creature ? { owner, card: creature.card } : null
}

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
function firstMatch(newMatch: (seed: number) => MatchState): MatchState {
  return newMatch(seedFromAddress(window.location.search) ?? randomSeed())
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
  /** How long a top revived creature is shown rising from the graveyard, in milliseconds. */
  reviveRiseMs?: number
  /** Starts a match from a seed, for the first match and Play again. Defaults to two random decks. */
  newMatch?: (seed: number) => MatchState
  /** Set for a match with a pack deck: the victory screen then offers New packs. */
  onNewPacks?: () => void
}

export function Battle({
  initialState,
  cpuDelayMs = CPU_DELAY_MS,
  trapRevealMs = TRAP_REVEAL_MS,
  reviveRiseMs = REVIVE_RISE_MS,
  newMatch = newBattle,
  onNewPacks,
}: BattleProps) {
  const [state, setState] = useState<MatchState>(() => initialState ?? firstMatch(newMatch))
  const [attackerUid, setAttackerUid] = useState<number | null>(null)
  /** An evolve card that could evolve more than one creature, waiting for the player to pick one. */
  const [evolveCardUid, setEvolveCardUid] = useState<number | null>(null)
  /** An equipment card waiting for the player to pick which creature gets it. */
  const [equipCardUid, setEquipCardUid] = useState<number | null>(null)
  /** A fusion card with more than one usable pair, and the materials picked for it so far. */
  const [fuse, setFuse] = useState<{ cardUid: number; picked: number[] } | null>(null)
  /** The read only view of your graveyard. */
  const [graveyardOpen, setGraveyardOpen] = useState(false)
  const closeGraveyard = useCallback(() => setGraveyardOpen(false), [])
  /** A creature just revived from the top of a graveyard, shown rising out of it. */
  const [rising, setRising] = useState<{ owner: PlayerIndex; card: CardData } | null>(null)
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
  const pendingRevive = state.pendingRevive
  // If a revive and a trap choice both wait, the revive is answered first.
  /** One of your traps matches a CPU action: the popup asks you, and the CPU waits. */
  const youChooseTrap = pending?.defender === HUMAN && pendingRevive === null
  /** One of the CPU's traps matches your action: the CPU answers it. */
  const cpuChoosesTrap = pending?.defender === CPU && pendingRevive === null
  /** Your "choose" revive is waiting: the graveyard viewer asks which creature comes back. */
  const youChooseRevive = pendingRevive?.chooser === HUMAN
  const cpuChoosesRevive = pendingRevive?.chooser === CPU
  /** You are answering something: the CPU waits for you. */
  const youChoose = youChooseTrap || youChooseRevive
  /** The CPU moves on its own turn (unless it is waiting for you) and answers its own trap and revive choices. */
  const cpuShouldAct =
    !gameOver && !guideOpen && !graveyardOpen && (cpuChoosesTrap || cpuChoosesRevive || (cpuTurn && !youChoose))
  /** The board is locked during the CPU's turn, during any choice, and under every popup. */
  const locked = gameOver || cpuTurn || guideOpen || graveyardOpen || pending !== null || pendingRevive !== null
  const popupOpen = guideOpen || graveyardOpen || youChoose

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

  // A top revived creature rises out of the graveyard for a moment.
  useEffect(() => {
    if (!rising) return
    const timer = setTimeout(() => setRising(null), reviveRiseMs)
    return () => clearTimeout(timer)
  }, [rising, reviveRiseMs])

  /**
   * After any move: show the trap that fired, if one did, and a creature that a
   * "top" revive brought back. A chosen revive was already seen in the viewer.
   */
  function showFiredTrap(next: MatchState, action?: Action) {
    const fired = firedTrap(next)
    if (fired) setRevealed(fired)
    const risen = action?.type === 'respondToRevive' ? null : risenCreature(next)
    if (risen) setRising(risen)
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
        showFiredTrap(result.state, action)
        if (action.type === 'respondToTrap' || action.type === 'respondToRevive') {
          // Answering its own trap or revive: show what happened (if anything) without naming an unused trap.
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

  // Only the player's own options are highlighted; nothing is during the CPU's turn or any choice.
  const legal = cpuTurn || pending || pendingRevive ? [] : getLegalActions(state)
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
  // Environments that can be played or upgraded right now light up too.
  for (const a of legal) if (a.type === 'playEnvironment' || a.type === 'upgradeEnvironment') playableUids.add(a.cardUid)
  // Equipment: which creatures each equipment card in hand can go on.
  const equipTargets = new Map<number, number[]>()
  for (const a of legal) {
    if (a.type === 'equip') equipTargets.set(a.cardUid, [...(equipTargets.get(a.cardUid) ?? []), a.targetUid])
  }
  for (const uid of equipTargets.keys()) playableUids.add(uid)
  /** Creatures to glow orange: where the selected equipment can go. */
  const equippableUids = new Set(equipCardUid !== null ? (equipTargets.get(equipCardUid) ?? []) : [])
  const human = state.players[HUMAN]
  // Discounted costs come from the hand and board, not from the legal moves, so a
  // card you can't afford yet still shows what it will cost. Whether it lights up
  // is still decided by the legal moves above.
  /** Evolve: the cost of each evolved card in hand whose earlier form is on your board. */
  const evolveCosts = new Map<number, number>()
  for (const { uid, card } of human.hand) {
    if (card.type !== 'creature' || card.evolvesFrom === '') continue
    const earlier = human.creatures.find((c) => c.card.id === card.evolvesFrom)
    if (earlier) evolveCosts.set(uid, evolveCost(card, earlier.card))
  }
  /** Upgrade: the cost of each environment in hand that upgrades the one in your slot. */
  const upgradeCosts = new Map<number, number>()
  const slot = human.environment
  for (const { uid, card } of human.hand) {
    if (card.type === 'environment' && slot && card.upgradesFrom === slot.card.id) {
      upgradeCosts.set(uid, upgradeCost(card, slot.card))
    }
  }
  // Fusion: the usable pairs of materials for each fusion card in hand.
  const fusePairs = new Map<number, [number, number][]>()
  for (const a of legal) {
    if (a.type === 'fuse') fusePairs.set(a.cardUid, [...(fusePairs.get(a.cardUid) ?? []), a.materialUids])
  }
  for (const uid of fusePairs.keys()) playableUids.add(uid)
  /** The selected fusion card's pairs that still fit the materials picked so far. */
  const fittingPairs = fuse
    ? (fusePairs.get(fuse.cardUid) ?? []).filter((pair) => fuse.picked.every((uid) => pair.includes(uid)))
    : []
  /** Creatures to glow teal: what the selected fusion card can still use, or every material some fusion card can use. */
  const fusionUids = new Set(
    (fuse ? fittingPairs : [...fusePairs.values()].flat()).flat().filter((uid) => !fuse?.picked.includes(uid)),
  )

  /** Creatures to glow purple: the selected card's options, or every creature some hand card can evolve. */
  const evolvableUids = new Set(
    evolveCardUid !== null ? (evolveTargets.get(evolveCardUid) ?? []) : [...evolveTargets.values()].flat(),
  )

  function run(action: Action) {
    if (locked) return // the CPU is playing, or the match is over
    const result = applyAction(state, action)
    setAttackerUid(null)
    setEvolveCardUid(null)
    setEquipCardUid(null)
    setFuse(null)
    if (result.ok) {
      setState(result.state)
      setMessage(null)
      showFiredTrap(result.state, action)
      // Show the effects your move caused. A move without effects leaves the log as it was.
      const lines = [...describeOwnMove(action), ...effectLines(result.state)]
      if (lines.length > 0) setBattleLog(lines)
    } else {
      setMessage(result.error.message)
    }
  }

  /** The log line for your own move, if it gets one: equipping and environments. From the state before the move. */
  function describeOwnMove(action: Action): string[] {
    if (action.type === 'equip') return [describeEquip(action)]
    if (action.type === 'fuse') return [describeFusion(state, action, 'You')]
    if (action.type === 'playEnvironment' || action.type === 'upgradeEnvironment') {
      return [describeEnvironmentMove(state, action.type, action.cardUid, 'You')]
    }
    return []
  }

  /** "You equipped Flame Blade to Fire Drake", from the state before the move. */
  function describeEquip(action: Extract<Action, { type: 'equip' }>): string {
    const item = human.hand.find((c) => c.uid === action.cardUid)?.card.name ?? 'equipment'
    const target = human.creatures.find((c) => c.uid === action.targetUid)?.card.name ?? 'a creature'
    return `You equipped ${item} to ${target}`
  }

  /** You picked a creature in the graveyard viewer for your "choose" revive. */
  function respondToRevive(cardUid: number) {
    if (!youChooseRevive) return
    const result = applyAction(state, { type: 'respondToRevive', cardUid })
    if (!result.ok) {
      setMessage(result.error.message)
      return
    }
    setState(result.state)
    setBattleLog(effectLines(result.state))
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
   * - It's an environment: upgrade the one in your slot if it is its earlier form,
   *   otherwise play it at full cost (replacing any environment already there).
   * - It's equipment: select it, then click one of your orange creatures to attach it.
   * - It's a fusion card: fuse at once if only one pair of materials works, otherwise
   *   select it and click the two teal materials. If none works, the engine says why.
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
    if (type === 'environment') {
      // Upgrading is always the cheaper way to play it, so it is picked automatically.
      const card = human.hand.find((c) => c.uid === cardUid)!.card
      const upgrades = card.upgradesFrom !== undefined && card.upgradesFrom === human.environment?.card.id
      run({ type: upgrades ? 'upgradeEnvironment' : 'playEnvironment', cardUid })
      return
    }
    if (type === 'equipment') {
      const targets = equipTargets.get(cardUid) ?? []
      if (targets.length === 0) {
        // Let the engine explain (no creature, too expensive, or every creature is full).
        const first = human.creatures[0]
        if (first) run({ type: 'equip', cardUid, targetUid: first.uid })
        else setMessage('You have no creature to equip.')
        return
      }
      const selecting = equipCardUid !== cardUid
      setEquipCardUid(selecting ? cardUid : null)
      setEvolveCardUid(null)
      setFuse(null)
      setAttackerUid(null)
      setMessage(selecting ? 'Choose a creature to equip.' : null)
      return
    }
    const card = human.hand.find((c) => c.uid === cardUid)?.card
    if (card && isFusion(card)) {
      handleFusionClick(cardUid, card)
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
      setEquipCardUid(null)
      setFuse(null)
      setAttackerUid(null)
      const prompt = summonableUids.has(cardUid)
        ? 'Choose a creature to evolve, or play it at full cost.'
        : 'Choose a creature to evolve.'
      setMessage(selecting ? prompt : null)
    }
  }

  /** A fusion card in your hand was clicked. */
  function handleFusionClick(cardUid: number, card: CardData) {
    const pairs = fusePairs.get(cardUid) ?? []
    if (pairs.length === 0) {
      // Not fusable right now: let the engine explain (missing materials, mana, ...).
      // With no materials on the board there is no pair to send, so it reports what is missing.
      const pair = fusionPairs(human, card)[0] ?? [-1, -1]
      run({ type: 'fuse', cardUid, materialUids: pair })
      return
    }
    if (pairs.length === 1) {
      run({ type: 'fuse', cardUid, materialUids: pairs[0] })
      return
    }
    const selecting = fuse?.cardUid !== cardUid
    setFuse(selecting ? { cardUid, picked: [] } : null)
    setEvolveCardUid(null)
    setEquipCardUid(null)
    setAttackerUid(null)
    setMessage(selecting ? 'Choose the two creatures to fuse.' : null)
  }

  /** The selected evolve card, if it may also be summoned at full cost (shows the button). */
  const fullCostCard =
    evolveCardUid !== null && summonableUids.has(evolveCardUid)
      ? human.hand.find((c) => c.uid === evolveCardUid)
      : undefined

  function handleCreatureClick(owner: PlayerIndex, uid: number) {
    if (locked) return
    if (owner === HUMAN && equipCardUid !== null) {
      // Equipment is waiting: clicking one of the orange creatures attaches it; anything else cancels.
      if (equippableUids.has(uid)) {
        run({ type: 'equip', cardUid: equipCardUid, targetUid: uid })
        return
      }
      setEquipCardUid(null)
      setMessage(null)
    }
    if (owner === HUMAN && fuse !== null) {
      // A fusion card is waiting: clicking a teal creature picks it; the second pick fuses. Anything else cancels.
      if (fusionUids.has(uid)) {
        const picked = [...fuse.picked, uid]
        const pair = fittingPairs.find((p) => picked.every((u) => p.includes(u)))
        if (picked.length === 2 && pair) {
          run({ type: 'fuse', cardUid: fuse.cardUid, materialUids: pair })
        } else {
          setFuse({ cardUid: fuse.cardUid, picked })
          setMessage('Choose one more creature to fuse.')
        }
        return
      }
      setFuse(null)
      setMessage(null)
    }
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
      if (uid === attackerUid || fuse?.picked.includes(uid)) return 'selected'
      // A selected equipment or evolve card shows only its own targets: no fusion glow
      // while it is selected, since clicking a material would just cancel the selection.
      if (equippableUids.has(uid)) return 'equip'
      if (evolveCardUid !== null && evolvableUids.has(uid)) return 'evolve'
      if (fusionUids.has(uid) && equipCardUid === null && evolveCardUid === null) return 'fusion'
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
        onGraveyardClick={isEnemy ? undefined : () => setGraveyardOpen(true)}
        risingCard={rising?.owner === index ? rising.card : null}
      />
    )
  }

  function playAgain() {
    // Start the new match first, so Play again works even if the address can't be changed.
    setState(newMatch(randomSeed()))
    setAttackerUid(null)
    setEvolveCardUid(null)
    setMessage(null)
    setBattleLog([])
    setRevealed(null)
    setRising(null)
    setEquipCardUid(null)
    setGraveyardOpen(false)
    clearSeedFromAddress()
  }

  return (
    <main className="battle">
      {/* Layout, top to bottom: CPU avatar and half, the middle bar, your half and
          avatar, then your hand with End turn in the bottom-right corner.
          The board parts are locked during the CPU's turn, during a trap choice
          and under every popup: no clicks, no Tab. The battle log sits outside the
          lock, so screen readers can still announce each move and effect. */}
      <div className="board board-top" inert={locked}>
        {renderSide(CPU, 'top')}
      </div>

      {/* Fixed height, so messages and the full cost button never move the board. */}
      <div className="middle-bar">
        <TurnBar turn={state.turn} activeLabel={PLAYER_LABELS[state.activePlayer]} />

        <div className="battle-log" role="log" aria-label="Battle log">
          {battleLog.map((line, i) => (
            <div key={i}>{line}</div>
          ))}
        </div>

        <div className="board middle-controls" inert={locked}>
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
        </div>
      </div>

      <div className="board board-bottom" inert={locked}>
        {renderSide(HUMAN, 'bottom')}

        <div className="hand-row">
          <Hand
            cards={state.players[HUMAN].hand}
            playableUids={playableUids}
            evolveCosts={evolveCosts}
            upgradeCosts={upgradeCosts}
            selectedUid={evolveCardUid ?? equipCardUid ?? fuse?.cardUid ?? null}
            onPlay={handleHandClick}
          />
          <div className="end-turn-area">
            <EndTurnButton onEndTurn={() => run({ type: 'endTurn' })} endTurnRef={endTurnRef} />
          </div>
        </div>
      </div>

      {/* Shown so a match can be replayed by opening the page with ?seed=<this number>. */}
      <div className="seed-label" aria-label="Match seed">
        Seed {state.seed}
      </div>

      <div className="top-right">
        {/* Never locked, so a bug can be reported on either player's turn, or if the CPU's turn stalls.
            Popups and the victory screen cover it; the victory screen has its own link. */}
        <ReleaseNote seed={state.seed} placement="inline" />
        {/* Outside the locked board, so they work on either player's turn, but not under a popup.
            Your graveyard can be looked through at any time; the CPU waits while it is open. */}
        <div className="corner-buttons" inert={popupOpen || gameOver}>
          <button type="button" className="graveyard-button" onClick={() => setGraveyardOpen(true)}>
            Graveyard ({human.graveyard.length})
          </button>
          <button type="button" className="guide-button" ref={guideButtonRef} onClick={() => setGuideOpen(true)}>
            How to play
          </button>
        </div>
      </div>

      {guideOpen && <HowToPlay onClose={closeGuide} />}

      {graveyardOpen && <GraveyardViewer mode="view" cards={human.graveyard} onClose={closeGraveyard} />}

      {youChooseRevive && !guideOpen && (
        <GraveyardViewer
          mode="choose"
          source={pendingRevive.source}
          cards={human.graveyard.filter((c) => pendingRevive.optionUids.includes(c.uid))}
          onPick={respondToRevive}
        />
      )}

      {youChooseTrap && !guideOpen && (
        <TrapChoice
          prompt={trapPrompt(state)}
          traps={human.traps.filter((t) => pending.trapUids.includes(t.uid))}
          onChoose={respondToTrap}
        />
      )}

      {state.winner !== null && <VictoryScreen winnerLabel={PLAYER_LABELS[state.winner]} onPlayAgain={playAgain} onNewPacks={onNewPacks} seed={state.seed} />}
    </main>
  )
}
