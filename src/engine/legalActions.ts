import { validateAttack, validateSummon } from './actions'
import { opponentOf } from './turn'
import type { Action, AttackTarget, MatchState } from './types'

function summonActions(state: MatchState): Action[] {
  return state.players[state.activePlayer].hand
    .filter((c) => validateSummon(state, c.uid) === null)
    .map((c) => ({ type: 'summon', cardUid: c.uid }))
}

function attackTargets(state: MatchState): AttackTarget[] {
  const enemies = state.players[opponentOf(state.activePlayer)].creatures
  return [{ kind: 'player' }, ...enemies.map((c): AttackTarget => ({ kind: 'creature', uid: c.uid }))]
}

function attackActions(state: MatchState): Action[] {
  const targets = attackTargets(state)
  return state.players[state.activePlayer].creatures.flatMap((attacker) =>
    targets
      .filter((target) => validateAttack(state, attacker.uid, target) === null)
      .map((target): Action => ({ type: 'attack', attackerUid: attacker.uid, target })),
  )
}

/** Every legal move for the active player. Empty once the match is over. */
export function getLegalActions(state: MatchState): Action[] {
  if (state.phase === 'gameOver') return []
  return [...summonActions(state), ...attackActions(state), { type: 'endTurn' }]
}
