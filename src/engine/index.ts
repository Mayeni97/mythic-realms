// Public API of the Mythic Realms engine. Import from 'src/engine', not from inner files.

export type * from './types'
export { DEFAULT_SETTINGS } from './settings'
export { nextRandom, shuffle } from './random'
export { createMatch } from './match'
export { MAX_COPIES, deckWarnings, randomDeck, validateDeck } from './deck'
export {
  ALL_ELEMENTS,
  MAX_DISCARDS,
  PACK_COUNT,
  PACK_SIZE,
  PACK_SLOTS,
  createPackSession,
  currentPackIndex,
  discardBlocker,
  discardPack,
  discardsLeft,
  elementsOf,
  fitsElements,
  isElementChoice,
  isOpeningDone,
  keepPack,
  keptPool,
  openPacks,
  sessionFromIds,
  usableCount,
  type ElementChoice,
  type PackDecision,
  type PackSession,
} from './pack'
export {
  CPU_COST_TARGETS,
  CPU_MIN_CHEAP_CARDS,
  ELEMENT_CHOICES,
  buildCpuDeck,
  cardValue,
  cpuChooseElements,
  cpuPackDeck,
} from './cpuDeck'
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
  ALL_SETS,
  AURA_POINT_COST,
  CORE_SET,
  CANCEL_ATTACK_COST,
  FUSION_BUDGET_BONUS,
  REVIVE_CHOOSE_COST,
  REVIVE_TOP_COST,
  SPELL_BUDGET_BONUS,
  STARTER_CARDS,
  budgetFor,
  cardsInSets,
  effectCost,
  getCard,
  isFusion,
  powerOf,
  setOrder,
  validateCards,
  validateSets,
} from './cards'
export { MAX_EQUIPMENT, attackOf, auraBonus, isBoosted, maxDefenseOf, maxHpOf } from './stats'
