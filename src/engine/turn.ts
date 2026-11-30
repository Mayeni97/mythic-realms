// Turn bookkeeping: mana, reserve, drawing, and switching players.
// These helpers modify a *draft* state that the caller has already copied.

import type { MatchState, PlayerIndex, PlayerState, SecondPlayerBonus, Settings } from './types'

export function opponentOf(player: PlayerIndex): PlayerIndex {
  return player === 0 ? 1 : 0
}

/**
 * Mana gained at the start of a player's turn. Standard mode: 1 on their
 * first turn, 2 on their second, and so on. Quick mode starts at 2.
 */
export function manaGainForTurn(turnsTaken: number, settings: Settings): number {
  const bonus = settings.gameMode === 'quick' ? 1 : 0
  return turnsTaken + bonus
}

/** Unspent mana moves into the reserve, which is capped (default 10). */
export function bankUnspentMana(player: PlayerState, settings: Settings): void {
  player.manaReserve = Math.min(settings.reserveCap, player.manaReserve + player.mana)
  player.mana = 0
}

/** Total mana a player can spend right now: this turn's mana plus the reserve. */
export function availableMana(player: PlayerState): number {
  return player.mana + player.manaReserve
}

/** Pay a cost from this turn's mana first, then from the reserve. */
export function spendMana(player: PlayerState, cost: number): void {
  const fromMana = Math.min(player.mana, cost)
  player.mana -= fromMana
  player.manaReserve -= cost - fromMana
}

/** Move the top card of the deck into the hand. An empty deck draws nothing (deck out is undecided). */
export function drawCard(player: PlayerState): void {
  const top = player.deck.shift()
  if (top) player.hand.push(top)
}

function shouldSkipDraw(draft: MatchState, player: PlayerState): boolean {
  return draft.activePlayer === draft.firstPlayer && player.turnsTaken === 1
}

/** How many of the second player's first turns get +1 mana, for each bonus. */
const BONUS_MANA_TURNS: Record<SecondPlayerBonus, number> = {
  none: 0,
  extraCard: 0,
  bonusMana: 1,
  both: 1,
  bonusManaTwoTurns: 2,
}

/** Extra mana the second player gets at the start of this turn. Stacks with quick mode. */
function secondPlayerManaBonus(draft: MatchState, player: PlayerState): number {
  const isSecondPlayer = draft.activePlayer !== draft.firstPlayer
  return isSecondPlayer && player.turnsTaken <= BONUS_MANA_TURNS[draft.settings.secondPlayerBonus] ? 1 : 0
}

function readyCreatures(player: PlayerState): void {
  for (const creature of player.creatures) {
    creature.summonedThisTurn = false
    creature.exhausted = false
    creature.hasAttackedThisTurn = false
  }
}

/** Start the active player's turn: ready creatures, gain mana, draw. */
export function startTurn(draft: MatchState): void {
  const player = draft.players[draft.activePlayer]
  player.turnsTaken += 1
  player.mana = manaGainForTurn(player.turnsTaken, draft.settings) + secondPlayerManaBonus(draft, player)
  readyCreatures(player)
  if (!shouldSkipDraw(draft, player)) drawCard(player)
}

/** End the active player's turn and start the opponent's. */
export function passTurn(draft: MatchState): void {
  bankUnspentMana(draft.players[draft.activePlayer], draft.settings)
  draft.activePlayer = opponentOf(draft.activePlayer)
  draft.turn += 1
  startTurn(draft)
}
