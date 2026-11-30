// Public API of the Mythic Realms engine. Import from 'src/engine', not from inner files.

export type * from './types'
export { DEFAULT_SETTINGS } from './settings'
export { nextRandom, shuffle } from './random'
export { createMatch } from './match'
export { MAX_COPIES, randomDeck } from './deck'
export {
  applyAction,
  attack,
  castSpell,
  endTurn,
  equip,
  evolveCost,
  evolveCreature,
  fuseCreatures,
  fusionPairs,
  missingMaterials,
  playEnvironment,
  respondToRevive,
  respondToTrap,
  setTrap,
  summonCreature,
  upgradeCost,
  upgradeEnvironment,
} from './actions'
export { HIDDEN_TRAP, viewFor } from './visibility'
export { getLegalActions } from './legalActions'
export { ENVIRONMENT_MIN_MATCHES, chooseAction, playCpuAction, type CpuChoice, type CpuMove } from './cpu'
export {
  POWER_BUDGETS,
  AURA_POINT_COST,
  CANCEL_ATTACK_COST,
  FUSION_BUDGET_BONUS,
  REVIVE_CHOOSE_COST,
  REVIVE_TOP_COST,
  SPELL_BUDGET_BONUS,
  STARTER_CARDS,
  budgetFor,
  effectCost,
  getCard,
  isFusion,
  powerOf,
  validateCards,
} from './cards'
export { MAX_EQUIPMENT, attackOf, auraBonus, isBoosted, maxDefenseOf, maxHpOf } from './stats'
