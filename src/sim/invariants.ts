// Rules that must hold after every action of every match. The simulator calls
// checkInvariants after each step; any message it returns means the engine (or
// the CPU) broke a rule, and the match is saved as a failure.

import { MAX_EQUIPMENT, getLegalActions, maxDefenseOf, maxHpOf, type MatchState, type PlayerIndex } from '../engine'

/** Every match must end within this many turns. Checked by runMatch, not here. */
export const MAX_TURNS = 100

/**
 * The turn limit for fuzz matches between two random players. They play far
 * slower than the CPU (they rarely aim at the opponent), so they get longer.
 * Any match with a CPU in it keeps MAX_TURNS.
 */
export const RANDOM_MAX_TURNS = 200

/** The rules about one player's side of the board. */
function checkPlayer(state: MatchState, index: PlayerIndex): string[] {
  const problems: string[] = []
  const player = state.players[index]
  const { settings } = state
  const who = `Player ${index}`

  if (player.hp > settings.startingHp) {
    problems.push(`${who} has ${player.hp} HP, above the starting ${settings.startingHp}`)
  }
  if (player.manaReserve > settings.reserveCap) {
    problems.push(`${who} has a mana reserve of ${player.manaReserve}, above the cap of ${settings.reserveCap}`)
  }
  if (player.creatures.length > settings.maxCreatures) {
    problems.push(`${who} has ${player.creatures.length} creatures, above the limit of ${settings.maxCreatures}`)
  }
  if (player.traps.length > settings.maxTraps) {
    problems.push(`${who} has ${player.traps.length} traps set, above the limit of ${settings.maxTraps}`)
  }
  if (player.environment !== null && player.environment.card.type !== 'environment') {
    problems.push(`${who}'s environment slot holds ${player.environment.card.name}, which is not an environment`)
  }

  for (const creature of player.creatures) {
    const name = `${who}'s ${creature.card.name} (uid ${creature.uid})`
    const maxHp = maxHpOf(creature, player.environment)
    const maxDefense = maxDefenseOf(creature, player.environment)
    if (creature.currentHp > maxHp) {
      problems.push(`${name} has ${creature.currentHp} HP, above its max of ${maxHp}`)
    }
    if (creature.currentDefense > maxDefense) {
      problems.push(`${name} has ${creature.currentDefense} defense, above its max of ${maxDefense}`)
    }
    if (creature.equipment.length > MAX_EQUIPMENT) {
      problems.push(`${name} holds ${creature.equipment.length} equipment, above the limit of ${MAX_EQUIPMENT}`)
    }
  }
  return problems
}

/** The match must always have a way forward until it is over. */
function checkNotStuck(state: MatchState): string[] {
  if (state.phase === 'gameOver') return []
  const problems: string[] = []

  const trap = state.pendingTrap
  if (trap) {
    const setUids = new Set(state.players[trap.defender].traps.map((t) => t.uid))
    if (!trap.trapUids.some((uid) => setUids.has(uid))) {
      problems.push(`A trap choice is pending for Player ${trap.defender}, but none of its traps are still set`)
    }
  }

  const revive = state.pendingRevive
  if (revive) {
    const graveUids = new Set(state.players[revive.chooser].graveyard.map((c) => c.uid))
    if (!revive.optionUids.some((uid) => graveUids.has(uid))) {
      problems.push(`A revive choice is pending for Player ${revive.chooser}, but none of its options are in the graveyard`)
    }
  }

  if (getLegalActions(state).length === 0) {
    problems.push('The match is not over, but there is no legal action')
  }
  return problems
}

/**
 * Check every rule on the state after an action. Pass the state from before the
 * action too, so an action taken after the match ended is caught; pass null for
 * the opening state. Returns one plain message per broken rule, or [] if all is well.
 */
export function checkInvariants(before: MatchState | null, after: MatchState): string[] {
  const problems: string[] = []
  if (before?.phase === 'gameOver') {
    problems.push('An action was taken after the match was over')
  }
  problems.push(...checkPlayer(after, 0), ...checkPlayer(after, 1), ...checkNotStuck(after))
  return problems
}
