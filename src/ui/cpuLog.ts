// Turns a CPU move into the one-line log shown on the battle screen,
// for example "CPU summoned Cinder Wolf". Display text only, no rules.

import type { Action, MatchState } from '../engine'

/**
 * Describe a CPU move. `before` is the state the move was made from, so a
 * creature destroyed by the attack can still be named.
 */
export function describeCpuMove(before: MatchState, action: Action): string {
  const cpu = before.players[before.activePlayer]
  const opponent = before.players[before.activePlayer === 0 ? 1 : 0]

  switch (action.type) {
    case 'summon': {
      const name = cpu.hand.find((c) => c.uid === action.cardUid)?.card.name ?? 'a creature'
      return `CPU summoned ${name}`
    }
    case 'evolve': {
      const into = cpu.hand.find((c) => c.uid === action.cardUid)?.card.name ?? 'a creature'
      const from = cpu.creatures.find((c) => c.uid === action.targetUid)?.card.name ?? 'a creature'
      return `CPU evolved ${from} into ${into}`
    }
    case 'attack': {
      const attacker = cpu.creatures.find((c) => c.uid === action.attackerUid)?.card.name ?? 'creature'
      const { target } = action
      if (target.kind === 'player') return `CPU's ${attacker} attacked you`
      const victim = opponent.creatures.find((c) => c.uid === target.uid)?.card.name ?? 'creature'
      return `CPU's ${attacker} attacked your ${victim}`
    }
    case 'castSpell': {
      const name = cpu.hand.find((c) => c.uid === action.cardUid)?.card.name ?? 'a spell'
      return `CPU cast ${name}`
    }
    case 'setTrap':
      // Never name it: the trap is face down.
      return 'CPU set a trap'
    case 'respondToTrap':
      // Battle shows the fired trap's own log lines instead.
      return action.trapUid === null ? 'CPU did not use a trap' : 'CPU used a trap'
    case 'equip': {
      const item = cpu.hand.find((c) => c.uid === action.cardUid)?.card.name ?? 'equipment'
      const target = cpu.creatures.find((c) => c.uid === action.targetUid)?.card.name ?? 'a creature'
      return `CPU equipped ${item} to ${target}`
    }
    case 'respondToRevive': {
      // Battle shows the revive's own log line ("CPU revived ...") instead.
      const name = cpu.graveyard.find((c) => c.uid === action.cardUid)?.card.name ?? 'a creature'
      return `CPU revived ${name}`
    }
    case 'endTurn':
      return 'CPU ended its turn'
  }
}
