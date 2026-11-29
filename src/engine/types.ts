// Core types for the Mythic Realms engine (spec section 16).
// This file contains only types: it produces no JavaScript at runtime.

// ---------- Card data (matches the cards.json format) ----------

export type CardType = 'creature' | 'spell' | 'trap' | 'equipment' | 'environment'
export type Element = 'Fire' | 'Water' | 'Earth' | 'Wind' | 'Light' | 'Shadow'
export type Rarity = 'Common' | 'Uncommon' | 'Rare' | 'Legendary' | 'Mythic'
export type Keyword =
  | 'Charge'
  | 'Flying'
  | 'Guard'
  | 'Regenerate'
  | 'Fusion'
  | 'Evolve'
  | 'Legendary'
  | 'Exhausted'
export type ArtStatus = 'placeholder' | 'approved'

/** Structured effect data the engine will run. Shape is defined in a later milestone. */
export type CardEffect = Record<string, unknown>

export interface Card {
  id: string
  name: string
  type: CardType
  cost: number
  element: Element
  rarity: Rarity
  family: string
  /** Creatures only. */
  hp?: number
  attack?: number
  defense?: number
  keywords: Keyword[]
  effectText: string
  effect: CardEffect | null
  /** Card id, or '' if it does not evolve from anything. */
  evolvesFrom: string
  /** Two card ids, or [] if it is not a fusion result. */
  fusionOf: string[]
  artPrompt: string
  artStatus: ArtStatus
  /** Path to the art, or ''. */
  artFile: string
}

// ---------- Cards during a match ----------

/**
 * One physical copy of a card in a match. A deck can hold several copies of
 * the same Card, so each copy gets its own unique id (uid).
 */
export interface CardInstance {
  uid: number
  card: Card
}

export interface CreatureOnBoard extends CardInstance {
  currentHp: number
  currentDefense: number
  /** True on the turn it was summoned: it cannot attack unless it has Charge. */
  summonedThisTurn: boolean
  /** Exhausted creatures cannot attack (used later by revive effects). */
  exhausted: boolean
  /** Provisional rule: each creature attacks at most once per turn. */
  hasAttackedThisTurn: boolean
  /** Up to 2 equipment cards (equipment rules arrive in Milestone E). */
  equipment: CardInstance[]
}

// ---------- Players and match ----------

/** Players are referred to by index: 0 or 1. */
export type PlayerIndex = 0 | 1

export interface PlayerState {
  hp: number
  /** Mana available this turn. */
  mana: number
  /** Unspent mana carried over from earlier turns, capped by settings.reserveCap. */
  manaReserve: number
  /** How many turns this player has started. Drives mana gain. */
  turnsTaken: number
  /** Draw pile. The top of the deck is index 0. */
  deck: CardInstance[]
  hand: CardInstance[]
  /** Creatures on the battlefield, at most settings.maxCreatures. */
  creatures: CreatureOnBoard[]
  /** Face down traps, at most settings.maxTraps (Milestone E). */
  traps: CardInstance[]
  environment: CardInstance | null
  graveyard: CardInstance[]
}

export type Phase = 'main' | 'gameOver'

export type DamageMode = 'buffer' | 'subtract'
export type GameMode = 'standard' | 'quick'

export interface Settings {
  damageMode: DamageMode
  gameMode: GameMode
  startingHp: number
  deckSize: number
  openingHandSize: number
  maxCreatures: number
  maxTraps: number
  reserveCap: number
}

export interface MatchState {
  /** Counts every player turn: 1, 2, 3, ... */
  turn: number
  activePlayer: PlayerIndex
  firstPlayer: PlayerIndex
  phase: Phase
  players: [PlayerState, PlayerState]
  /** The seed the match started from. Starting a new match with it replays the same deal. */
  seed: number
  /** Current state of the seeded random number generator. */
  rngState: number
  winner: PlayerIndex | null
  settings: Settings
}

// ---------- Actions and results ----------

export type AttackTarget =
  | { kind: 'player' }
  | { kind: 'creature'; uid: number }

export type Action =
  | { type: 'summon'; cardUid: number }
  /** Turn the creature `targetUid` on your board into the evolved card `cardUid` from your hand. */
  | { type: 'evolve'; cardUid: number; targetUid: number }
  | { type: 'attack'; attackerUid: number; target: AttackTarget }
  | { type: 'endTurn' }

export type ErrorCode =
  | 'GAME_OVER'
  | 'CARD_NOT_IN_HAND'
  | 'NOT_A_CREATURE'
  | 'NOT_ENOUGH_MANA'
  | 'BOARD_FULL'
  | 'NOT_AN_EVOLUTION'
  | 'WRONG_EARLIER_FORM'
  | 'ATTACKER_NOT_FOUND'
  | 'SUMMONING_SICKNESS'
  | 'EXHAUSTED'
  | 'ALREADY_ATTACKED'
  | 'TARGET_NOT_FOUND'
  /** Guard (or Flying Guard) is up, and this target is not one of those creatures. */
  | 'MUST_TARGET_GUARD'

export interface EngineError {
  code: ErrorCode
  message: string
}

/** Every action returns either the new state or a clear error. */
export type ActionResult =
  | { ok: true; state: MatchState }
  | { ok: false; error: EngineError }
