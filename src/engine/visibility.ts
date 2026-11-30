// What one player is allowed to know. Face down traps belong to their owner:
// viewFor gives a copy of the match where the opponent's trap cards are
// replaced with a blank "hidden trap". The CPU only ever decides from this copy,
// so it cannot read the player's traps, even by accident.

import type { Card, MatchState, PlayerIndex } from './types'
import { opponentOf } from './turn'

/** Stands in for a face down trap the viewer is not allowed to see. It has no effects. */
export const HIDDEN_TRAP: Card = {
  id: 'hidden-trap',
  // Not a real card, so it is in no set file.
  set: 'hidden',
  name: 'Face down trap',
  type: 'trap',
  cost: 0,
  element: 'Shadow',
  rarity: 'Common',
  family: 'Hidden',
  keywords: [],
  effectText: '',
  effects: [],
  evolvesFrom: '',
  fusionOf: [],
  artPrompt: 'hidden',
  artStatus: 'placeholder',
  artFile: '',
}

/**
 * The match as `viewer` may see it: the opponent's traps are face down.
 * Only the opponent's trap list is replaced; everything else is shared with
 * `state`, so the view must be treated as read only (the engine's actions copy
 * a state before changing it, so passing the view to them is safe).
 */
export function viewFor(state: MatchState, viewer: PlayerIndex): MatchState {
  const opponentIndex = opponentOf(viewer)
  const opponent = state.players[opponentIndex]
  if (opponent.traps.length === 0) return state // nothing to hide
  const hidden = { ...opponent, traps: opponent.traps.map((trap) => ({ ...trap, card: HIDDEN_TRAP })) }
  const players: MatchState['players'] = opponentIndex === 0 ? [hidden, state.players[1]] : [state.players[0], hidden]
  return { ...state, players }
}
