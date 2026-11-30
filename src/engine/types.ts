// Core types for the Mythic Realms engine (spec section 16).
// This file contains only types: it produces no JavaScript at runtime.

// ---------- Card data (matches the format of the set files in src/data/sets/) ----------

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

// ---------- Card effects (Milestone E3) ----------

/** When an effect fires. */
export type EffectTrigger =
  /** The card enters the board, by summoning, evolving or fusing. */
  | 'onSummon'
  /** The card goes to the graveyard from 0 HP. */
  | 'onDeath'
  /** The start of its owner's turn, while it is on the board. */
  | 'startOfTurn'
  /** A spell is cast from the hand. Spells only, and the only trigger spells use. */
  | 'onCast'
  /** Traps only: an enemy creature declares an attack on you or one of your creatures, before damage. */
  | 'onEnemyAttack'
  /** Traps only: the enemy summons, evolves or fuses a creature. */
  | 'onEnemySummon'

/** The two triggers a trap can use. */
export type TrapTrigger = 'onEnemyAttack' | 'onEnemySummon'

/** What an effect does. */
export type EffectAction =
  | 'dealDamage'
  /** Heal, but never above max HP. */
  | 'heal'
  | 'drawCards'
  /** Restore defense, but never above max defense. */
  | 'restoreDefense'
  /** Traps only (onEnemyAttack): the attack is stopped and deals no damage. */
  | 'cancelAttack'
  /** Bring a creature back from the owner's graveyard into an empty board slot (see CardEffect.pick). */
  | 'revive'

/** How a revive picks its creature. */
export type RevivePick =
  /** The most recent creature card in the graveyard. */
  | 'top'
  /** The player picks any creature card in their graveyard (spells only; the match pauses). */
  | 'choose'

/** Who an effect hits. Picked automatically, no clicking. */
export type EffectTarget =
  | 'self'
  | 'enemyPlayer'
  | 'ownerPlayer'
  | 'randomEnemyCreature'
  | 'allEnemyCreatures'
  | 'allFriendlyCreatures'
  /** Traps only: the enemy creature that set the trap off. */
  | 'triggeringCreature'

/** One effect on a card, for example "onSummon: dealDamage 1 to randomEnemyCreature". */
export interface CardEffect {
  trigger: EffectTrigger
  action: EffectAction
  target: EffectTarget
  amount: number
  /** Revive only: how the creature is picked. */
  pick?: RevivePick
  /** Revive only: only creatures costing this much or less can come back. */
  maxCost?: number
}

export interface Card {
  id: string
  /** The card set it belongs to: the name of its file in src/data/sets/, for example "core". */
  set: string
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
  /** Hand written ability text (keywords). Effect lines are added from `effects` by the UI. */
  effectText: string
  /** The card's effects, in the order they fire. Empty for most cards. */
  effects: CardEffect[]
  /** Card id, or '' if it does not evolve from anything. */
  evolvesFrom: string
  /** Two card ids, or [] if it is not a fusion result. */
  fusionOf: string[]
  artPrompt: string
  artStatus: ArtStatus
  /** Path to the art, or ''. */
  artFile: string
  /**
   * Equipment: added to the equipped creature's stats.
   * Environment: the aura, added to every one of its owner's creatures of the same element.
   */
  hpBonus?: number
  attackBonus?: number
  defenseBonus?: number
  /** Environments only: the id of the earlier environment this one upgrades from. */
  upgradesFrom?: string
  /** Environments only: a board background image. Not used yet; the board uses element colours. */
  backgroundImage?: string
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
  /** Up to 2 equipment cards. Their bonuses add to this creature's stats (see stats.ts). */
  equipment: CardInstance[]
}

/** A trap set face down in a trap slot. */
export interface SetTrap extends CardInstance {
  /** The match turn it was set on. It can only fire on a later turn. */
  setOnTurn: number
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
  /** Face down traps, at most settings.maxTraps. Only their owner may look at them. */
  traps: SetTrap[]
  environment: CardInstance | null
  graveyard: CardInstance[]
}

export type Phase = 'main' | 'gameOver'

export type DamageMode = 'buffer' | 'subtract'
export type GameMode = 'standard' | 'quick'
/**
 * Help for the player who goes second, to offset going first.
 * extraCard: they open with one more card. bonusMana: +1 mana on their first turn only.
 * both: extraCard and bonusMana together. bonusManaTwoTurns: +1 mana on each of their first two turns.
 */
export type SecondPlayerBonus = 'none' | 'extraCard' | 'bonusMana' | 'both' | 'bonusManaTwoTurns'

export interface Settings {
  damageMode: DamageMode
  gameMode: GameMode
  startingHp: number
  deckSize: number
  openingHandSize: number
  maxCreatures: number
  maxTraps: number
  reserveCap: number
  secondPlayerBonus: SecondPlayerBonus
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
  /** Every effect that fired during the latest action, in order. Cleared at the start of each action. */
  effectLog: EffectLogEntry[]
  /**
   * An enemy action matched some of the defender's traps. The match waits here
   * until the defender sends respondToTrap; nothing else is legal meanwhile.
   */
  pendingTrap: PendingTrap | null
  /**
   * A "choose" revive is waiting for its caster to pick a creature from their
   * graveyard. Only respondToRevive is legal meanwhile.
   */
  pendingRevive: PendingRevive | null
}

/** A paused revive choice. */
export interface PendingRevive {
  /** The player who picks: the owner of the graveyard. */
  chooser: PlayerIndex
  /** Name of the card doing the reviving, for the log. */
  source: string
  /** The graveyard creature cards that may be picked, oldest first. */
  optionUids: number[]
  /** Only creatures costing this much or less may come back, or null for any. */
  maxCost: number | null
}

/** A paused trap choice. */
export interface PendingTrap {
  /** The player who chooses: the owner of the matching traps. */
  defender: PlayerIndex
  trigger: TrapTrigger
  /** The defender's traps that match, in slot order. */
  trapUids: number[]
  /** The enemy creature that set the traps off. */
  triggeringUid: number
  /** onEnemyAttack only: the attack waiting to finish once the choice is made. */
  attack: { attackerUid: number; target: AttackTarget } | null
}

/** Who an effect was applied to, for the log. Creature names are kept, since the creature may be gone. */
export type EffectLogTarget =
  | { kind: 'player'; player: PlayerIndex }
  | { kind: 'creature'; owner: PlayerIndex; name: string }

/** One line of the effect log, for example "Ember Imp dealt 1 damage to Tide Sprite". */
export type EffectLogEntry =
  | {
      kind: 'effect'
      /** Name of the card the effect belongs to. */
      source: string
      owner: PlayerIndex
      action: EffectAction
      target: EffectLogTarget
      /** How much actually happened: damage dealt, HP healed, cards drawn, defense restored. */
      amount: number
      /** Set when the source is a trap. */
      fromTrap?: true
    }
  /** A trap was flipped face up and fired. Its effects follow in the log. */
  | { kind: 'trapFired'; owner: PlayerIndex; card: Card }
  /** The chain went deeper than the step limit and the rest was skipped. */
  | { kind: 'chainStopped'; limit: number }

// ---------- Actions and results ----------

export type AttackTarget =
  | { kind: 'player' }
  | { kind: 'creature'; uid: number }

export type Action =
  | { type: 'summon'; cardUid: number }
  /** Turn the creature `targetUid` on your board into the evolved card `cardUid` from your hand. */
  | { type: 'evolve'; cardUid: number; targetUid: number }
  /**
   * Fuse two of your creatures into the fusion card `cardUid` from your hand.
   * `materialUids` are in the card's fusionOf order; the fusion takes the first one's slot.
   */
  | { type: 'fuse'; cardUid: number; materialUids: [number, number] }
  | { type: 'attack'; attackerUid: number; target: AttackTarget }
  /** Cast the spell `cardUid` from your hand. Its effects pick their own targets. */
  | { type: 'castSpell'; cardUid: number }
  /** Set the trap `cardUid` from your hand face down in a free trap slot. */
  | { type: 'setTrap'; cardUid: number }
  /** The defender answers a pending trap choice: fire trap `trapUid`, or none (null). */
  | { type: 'respondToTrap'; trapUid: number | null }
  /** Attach the equipment `cardUid` from your hand to your creature `targetUid`. */
  | { type: 'equip'; cardUid: number; targetUid: number }
  /** The caster answers a pending revive choice with a creature card from their graveyard. */
  | { type: 'respondToRevive'; cardUid: number }
  /** Play the environment `cardUid` from your hand at full cost. Any environment already there goes to the graveyard. */
  | { type: 'playEnvironment'; cardUid: number }
  /** Upgrade the environment in your slot into `cardUid` from your hand, paying only the cost difference. */
  | { type: 'upgradeEnvironment'; cardUid: number }
  | { type: 'endTurn' }

export type ErrorCode =
  | 'GAME_OVER'
  | 'CARD_NOT_IN_HAND'
  | 'NOT_A_CREATURE'
  | 'NOT_ENOUGH_MANA'
  | 'BOARD_FULL'
  | 'NOT_AN_EVOLUTION'
  | 'WRONG_EARLIER_FORM'
  /** A fusion card can only be played by fusing, not summoned. */
  | 'FUSION_ONLY'
  /** fuse was sent with a card that is not a fusion card. */
  | 'NOT_A_FUSION'
  /** One or both of the fusion card's materials are not on your board. */
  | 'MISSING_MATERIALS'
  /** fuse named a creature that is not the material the fusion card needs in that place. */
  | 'WRONG_MATERIAL'
  | 'ATTACKER_NOT_FOUND'
  | 'SUMMONING_SICKNESS'
  | 'EXHAUSTED'
  | 'ALREADY_ATTACKED'
  | 'TARGET_NOT_FOUND'
  /** Guard (or Flying Guard) is up, and this target is not one of those creatures. */
  | 'MUST_TARGET_GUARD'
  | 'NOT_A_SPELL'
  /** None of the spell's effects has anything to hit, for example no enemy creatures. */
  | 'NO_VALID_TARGET'
  | 'NOT_A_TRAP'
  | 'TRAP_SLOTS_FULL'
  /** A trap choice is waiting; only respondToTrap is allowed. */
  | 'TRAP_CHOICE_PENDING'
  /** respondToTrap was sent, but there is no choice to answer. */
  | 'NO_TRAP_CHOICE'
  /** respondToTrap named a trap that is not one of the matching traps. */
  | 'TRAP_NOT_MATCHING'
  | 'NOT_EQUIPMENT'
  /** The creature already holds the most equipment it can (2). */
  | 'EQUIPMENT_FULL'
  /** A revive choice is waiting; only respondToRevive is allowed. */
  | 'REVIVE_CHOICE_PENDING'
  /** respondToRevive was sent, but there is no revive choice to answer. */
  | 'NO_REVIVE_CHOICE'
  /** respondToRevive named a card that is not one of the options. */
  | 'NOT_A_REVIVE_OPTION'
  | 'NOT_AN_ENVIRONMENT'
  /** upgradeEnvironment was sent with a card that does not upgrade from anything. */
  | 'NOT_AN_UPGRADE'
  /** upgradeEnvironment was sent, but the card's earlier form is not in your environment slot. */
  | 'NO_EARLIER_ENVIRONMENT'

export interface EngineError {
  code: ErrorCode
  message: string
}

/** Every action returns either the new state or a clear error. */
export type ActionResult =
  | { ok: true; state: MatchState }
  | { ok: false; error: EngineError }
