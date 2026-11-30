import type { Settings } from './types'

export const DEFAULT_SETTINGS: Settings = {
  damageMode: 'buffer',
  gameMode: 'standard',
  startingHp: 40,
  deckSize: 40,
  openingHandSize: 7,
  maxCreatures: 5,
  maxTraps: 3,
  reserveCap: 10,
  secondPlayerBonus: 'bonusManaTwoTurns',
}

/** Fill in any settings the caller left out with the defaults. */
export function resolveSettings(overrides: Partial<Settings> = {}): Settings {
  return { ...DEFAULT_SETTINGS, ...overrides }
}
