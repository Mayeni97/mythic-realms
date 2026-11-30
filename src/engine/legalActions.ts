import {
  fusionPairs,
  validateAttack,
  validateCastSpell,
  validateEquip,
  validateEvolve,
  validateFuse,
  validatePlayEnvironment,
  validateSetTrap,
  validateSummon,
  validateUpgradeEnvironment,
} from './actions'
import { opponentOf } from './turn'
import type { Action, AttackTarget, MatchState } from './types'

function summonActions(state: MatchState): Action[] {
  return state.players[state.activePlayer].hand
    .filter((c) => validateSummon(state, c.uid) === null)
    .map((c) => ({ type: 'summon', cardUid: c.uid }))
}

/** One evolve action for each evolved card in hand and each matching earlier form on the board. */
function evolveActions(state: MatchState): Action[] {
  const player = state.players[state.activePlayer]
  return player.hand.flatMap((instance) =>
    player.creatures
      .filter((target) => validateEvolve(state, instance.uid, target.uid) === null)
      .map((target): Action => ({ type: 'evolve', cardUid: instance.uid, targetUid: target.uid })),
  )
}

/** One fuse action for each fusion card in hand and each pair of its materials on the board, if it can be paid for. */
function fuseActions(state: MatchState): Action[] {
  const player = state.players[state.activePlayer]
  return player.hand.flatMap((instance) =>
    fusionPairs(player, instance.card)
      .filter((pair) => validateFuse(state, instance.uid, pair) === null)
      .map((materialUids): Action => ({ type: 'fuse', cardUid: instance.uid, materialUids })),
  )
}

/** One castSpell action for each spell in hand that can be paid for and has something to target. */
function spellActions(state: MatchState): Action[] {
  return state.players[state.activePlayer].hand
    .filter((c) => c.card.type === 'spell' && validateCastSpell(state, c.uid) === null)
    .map((c) => ({ type: 'castSpell', cardUid: c.uid }))
}

/** One setTrap action for each trap in hand that can be paid for, while a trap slot is free. */
function trapActions(state: MatchState): Action[] {
  return state.players[state.activePlayer].hand
    .filter((c) => c.card.type === 'trap' && validateSetTrap(state, c.uid) === null)
    .map((c) => ({ type: 'setTrap', cardUid: c.uid }))
}

/** While a trap choice is pending: fire one of the matching traps, or none. */
function trapResponses(state: MatchState): Action[] {
  const uids = state.pendingTrap?.trapUids ?? []
  return [...uids.map((trapUid): Action => ({ type: 'respondToTrap', trapUid })), { type: 'respondToTrap', trapUid: null }]
}

/** One equip action for each equipment card in hand and each of your creatures it can go on. */
function equipActions(state: MatchState): Action[] {
  const player = state.players[state.activePlayer]
  return player.hand
    .filter((c) => c.card.type === 'equipment')
    .flatMap((instance) =>
      player.creatures
        .filter((target) => validateEquip(state, instance.uid, target.uid) === null)
        .map((target): Action => ({ type: 'equip', cardUid: instance.uid, targetUid: target.uid })),
    )
}

/** One playEnvironment action for each environment in hand that can be paid for at full cost. */
function environmentActions(state: MatchState): Action[] {
  return state.players[state.activePlayer].hand
    .filter((c) => c.card.type === 'environment' && validatePlayEnvironment(state, c.uid) === null)
    .map((c) => ({ type: 'playEnvironment', cardUid: c.uid }))
}

/** One upgradeEnvironment action for each upgrade in hand whose earlier form is in the slot, if it can be paid for. */
function upgradeActions(state: MatchState): Action[] {
  return state.players[state.activePlayer].hand
    .filter((c) => c.card.type === 'environment' && validateUpgradeEnvironment(state, c.uid) === null)
    .map((c) => ({ type: 'upgradeEnvironment', cardUid: c.uid }))
}

/** While a revive choice is pending: one respondToRevive for each creature card that may come back. */
function reviveResponses(state: MatchState): Action[] {
  return (state.pendingRevive?.optionUids ?? []).map((cardUid): Action => ({ type: 'respondToRevive', cardUid }))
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

/**
 * Every legal move. Empty once the match is over. Normally these are the
 * active player's moves; while a trap choice is pending, they are only the
 * defender's respondToTrap choices (see state.pendingTrap.defender), and while
 * a revive choice is pending, only the caster's respondToRevive choices.
 */
export function getLegalActions(state: MatchState): Action[] {
  if (state.phase === 'gameOver') return []
  // If both choices are waiting, the revive is answered first, then the trap.
  if (state.pendingRevive) return reviveResponses(state)
  if (state.pendingTrap) return trapResponses(state)
  return [
    ...fuseActions(state),
    ...evolveActions(state),
    ...summonActions(state),
    ...spellActions(state),
    ...trapActions(state),
    ...equipActions(state),
    ...upgradeActions(state),
    ...environmentActions(state),
    ...attackActions(state),
    { type: 'endTurn' },
  ]
}
