// The How to Play guide's text, grouped into sections: Basics, Your turn, Card
// types, Keywords, Special moves, Packs and decks. Each entry says what a rule
// or feature does, how to use it on screen, and when it helps.
//
// Every number comes from the engine (settings, limits, pack layout and the
// cards themselves), so the guide can't quote an old value. The few rules with
// no exported number (mana per turn, the second player's bonus, the first
// player's skipped draw, an empty deck) are checked against real matches in
// tests/ui/HowToPlay.test.tsx. Shown by HowToPlay.tsx.

import {
  DEFAULT_SETTINGS,
  MAX_COPIES,
  MAX_DISCARDS,
  MAX_EQUIPMENT,
  PACK_COUNT,
  PACK_SIZE,
  PACK_SLOTS,
  STARTER_CARDS,
  getCard,
  type Card,
} from '../engine'

/** One rule or feature: what it does, how to use it on screen, and when it helps. */
export interface GuideEntry {
  name: string
  what: string
  how?: string
  useful?: string
}

export interface GuideSection {
  title: string
  entries: GuideEntry[]
}

const S = DEFAULT_SETTINGS

/** "1 creature" or "2 spells". */
function count(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? '' : 's'}`
}

/** "a, b and c". */
function listOf(items: readonly string[]): string {
  return items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`
}

/** What a pack holds, from the engine's slot layout: "8 creatures, 2 spells, ... and 1 rare". */
function packContents(): string {
  const normal = PACK_SLOTS.reduce((sum, slot) => sum + slot.count, 0)
  const slots = PACK_SLOTS.map((slot) => (slot.type === 'equipment' ? `${slot.count} equipment` : count(slot.count, slot.type)))
  return listOf([...slots, `${PACK_SIZE - normal} rare`])
}

/** The upgradeable environments, from the cards: "Serene Lake → Frozen Lake and ...". */
function environmentUpgrades(cards: readonly Card[]): string {
  return listOf(cards.filter((c) => c.upgradesFrom).map((c) => `${getCard(c.upgradesFrom!).name} → ${c.name}`))
}

/** The second player's head start, in words, from the setting. */
const SECOND_PLAYER_BONUS: Record<typeof S.secondPlayerBonus, string> = {
  none: 'The CPU, going second, gets no bonus.',
  extraCard: 'The CPU, going second, starts with 1 more card.',
  bonusMana: 'The CPU, going second, gets +1 mana on its first turn.',
  both: 'The CPU, going second, starts with 1 more card and gets +1 mana on its first turn.',
  bonusManaTwoTurns: 'The CPU, going second, gets +1 mana on each of its first 2 turns.',
}

// Example cards, read from the card list so their names, costs and limits stay current.
const YOUNG_DRAKE = getCard('fire-young-fire-drake')
const DRAKE = getCard('fire-fire-drake')
const HYDRA = getCard('fire-steam-hydra')
const [HYDRA_A, HYDRA_B] = HYDRA.fusionOf.map(getCard)
const GRAVE_CALL = getCard('shadow-grave-call')
const GRAVE_CALL_MAX = GRAVE_CALL.effects.find((e) => e.action === 'revive')?.maxCost
const RESURRECTION = getCard('light-resurrection')

export const GUIDE_SECTIONS: GuideSection[] = [
  {
    title: 'Basics',
    entries: [
      {
        name: 'Goal',
        what: `Bring the CPU's HP from ${S.startingHp} to 0 before it does the same to you. You each have a ${S.deckSize} card deck.`,
      },
      {
        name: 'Who goes first',
        what:
          `You always go first. You start with ${count(S.openingHandSize, 'card')} and skip your first draw; ` +
          `after that you draw 1 card at the start of each turn. ${SECOND_PLAYER_BONUS[S.secondPlayerBonus]}`,
      },
      {
        name: 'The board',
        what: `Each side holds up to ${count(S.maxCreatures, 'creature')}, ${count(S.maxTraps, 'face down trap')} and 1 environment.`,
      },
      {
        name: 'Empty deck',
        what: 'When your deck runs out you just stop drawing. Nothing else happens: no damage, and you keep playing.',
      },
      {
        name: 'Report a bug',
        what: "Opens a new GitHub issue with the game's version, this match's seed and your browser filled in.",
        how: 'Click "Report a bug" at the top right, then describe what happened.',
        useful: 'Whenever something looks wrong, so it can be replayed from the same seed.',
      },
    ],
  },
  {
    title: 'Your turn',
    entries: [
      {
        name: 'Mana',
        what:
          `You get 1 mana on your first turn, 2 on your second, and so on. Mana you don't spend goes into your reserve, ` +
          `up to ${S.reserveCap}. Cards use this turn's mana first, then the reserve.`,
        how: 'Your mana and reserve show under your HP, for example "Mana 3 · Reserve 2".',
        useful: 'Saving mana lets you play an expensive card earlier than usual.',
      },
      {
        name: 'Playing cards',
        what: "Each card type does something different (see Card types). Cards you can play now light up; dimmed ones can't be played yet.",
        how: 'Click a card in your hand. If it can\'t be played, the message bar says why.',
      },
      {
        name: 'Attacking',
        what: "Each creature can attack once per turn, but not on the turn it arrives unless it has Charge.",
        how: "Click one of your creatures, then an enemy creature, or the CPU's name and HP box to hit the CPU directly.",
        useful: 'Hit the CPU when its board is empty; clear its creatures when they threaten you.',
      },
      {
        name: 'Damage',
        what:
          "In an attack, defense soaks the damage first and HP takes the rest. Broken defense stays broken until something restores it. " +
          'Damage from spells, traps and effects skips defense and goes straight to HP.',
        useful: 'Use a spell on a creature with high defense.',
      },
      {
        name: 'Ending your turn',
        what: 'Click End turn. Unspent mana goes to your reserve, and the CPU plays.',
      },
    ],
  },
  {
    title: 'Card types',
    entries: [
      {
        name: 'Creatures',
        what: 'Fight for you and stay on the board until destroyed. Destroyed creatures go to your graveyard.',
        how: 'Click one in your hand to summon it into a free slot.',
        useful: 'Cheap creatures early, so your turns are never empty.',
      },
      {
        name: 'Spells',
        what: 'A one-time effect, such as damage, healing or drawing cards. Then the spell goes to your graveyard.',
        how: "Click it to cast it at once. A spell that hits an enemy creature can't be cast while the CPU has none.",
        useful: 'Finish off a damaged creature, or heal when your HP is low.',
      },
      {
        name: 'Traps',
        what:
          "A hidden surprise that fires on the CPU's turn when it attacks or summons a creature (evolving and fusing count too). " +
          'A trap that fires goes to your graveyard.',
        how:
          `Click it to set it face down in a free trap slot (up to ${S.maxTraps}). It is ready from the CPU's next turn. ` +
          "When the CPU sets one off, a popup lets you fire a matching trap or none; unused traps stay set. Click Peek to look at your own.",
        useful: "Stop the CPU's biggest attacker, or punish a big summon.",
      },
      {
        name: 'Equipment',
        what:
          'Gives one of your creatures extra HP, attack or defense, and sometimes an effect. The bonus works straight away, ' +
          'stays on when the creature evolves, and goes to the graveyard with the creature.',
        how: `Click it in your hand, then one of your creatures (they glow orange). Up to ${MAX_EQUIPMENT} per creature.`,
        useful: 'Give attack to a Charge creature, or defense to a Guard creature.',
      },
      {
        name: 'Environments',
        what:
          'Sit in your environment slot. The aura boosts your creatures of the same element as the environment, ' +
          'and some also do something at the start of each of your turns.',
        how:
          'Click it in your hand to play it. Playing another one replaces it, and the old one goes to your graveyard. ' +
          `If the new card is an upgrade of the one in your slot (${environmentUpgrades(STARTER_CARDS)}), you pay only the difference.`,
        useful: 'Play one when you have two or more creatures of its element.',
      },
    ],
  },
  {
    title: 'Keywords',
    entries: [
      {
        name: 'Charge',
        what: 'Can attack on the turn it arrives.',
        useful: 'Hit before the CPU has a turn to answer.',
      },
      {
        name: 'Guard',
        what: 'Enemies must attack your Guard creatures first, unless the attacker has Flying.',
        useful: 'Keep a Guard creature in front of your weaker ones.',
      },
      {
        name: 'Flying',
        what: 'Ignores Guard, unless the defender has both Guard and Flying.',
        useful: 'Reach the CPU past a wall of Guard creatures.',
      },
      {
        name: 'Effects',
        what:
          "Many cards do something extra when they arrive, when they die, at the start of each turn, or when cast. The card's text says which.",
        how: 'They happen by themselves. The battle log lists every effect.',
        useful: 'A creature that deals damage when it dies is a good blocker.',
      },
    ],
  },
  {
    title: 'Special moves',
    entries: [
      {
        name: 'Evolving',
        what:
          `Turns a creature into its stronger form, for example ${YOUNG_DRAKE.name} into ${DRAKE.name}. It starts at full HP and defense, ` +
          "keeps its equipment, and can't attack that turn unless it has Charge.",
        how:
          'Click the evolved card in your hand. If only one creature can evolve and the card can\'t be played at full cost (not enough mana, or your board is full), it evolves straight away. ' +
          'Otherwise, click the earlier form on your board (it glows purple), or click "Play at full cost" to summon it normally. ' +
          `You pay only the difference: ${DRAKE.cost - YOUNG_DRAKE.cost} mana for ${DRAKE.name}, not ${DRAKE.cost}.`,
        useful: 'Get a big creature out a turn or two early.',
      },
      {
        name: 'Fusion',
        what:
          `Turns two of your creatures into one fusion creature, for example ${HYDRA_A.name} and ${HYDRA_B.name} into ${HYDRA.name}. ` +
          "The two go to your graveyard without dying, so their on-death effects don't fire. It can't attack that turn unless it has Charge.",
        how:
          'Have both creatures on your board and the fusion card in hand: the card lights up and the creatures glow teal. ' +
          'Click the card (and then the two creatures, if more than one pair fits). You pay its full cost.',
        useful: 'Turn two small creatures into one big one.',
      },
      {
        name: 'Revive',
        what:
          `Some spells bring a creature back from your graveyard. ${GRAVE_CALL.name} brings back the most recent one costing ${GRAVE_CALL_MAX} or less; ` +
          `${RESURRECTION.name} lets you choose. A revived creature can't attack that turn unless it has Charge.`,
        how: `Cast the spell. For ${RESURRECTION.name}, your graveyard opens so you can pick. Click your graveyard any time to see what's in it.`,
        useful: 'Bring back your best creature after it was destroyed.',
      },
    ],
  },
  {
    title: 'Packs and decks',
    entries: [
      {
        name: 'Opening packs',
        what: `Open ${count(PACK_COUNT, 'pack')} of ${PACK_SIZE} cards from two elements, or from all six (Mixed). Each pack has ${packContents()}.`,
        how:
          `On the start screen click Open packs, pick your elements, then Keep or Discard each pack. You can discard up to ${MAX_DISCARDS}, ` +
          'unless that would leave too few cards for a deck.',
        useful: 'Discard a pack that doesn\'t fit your elements or plan.',
      },
      {
        name: 'Building a deck',
        what: `Build exactly ${S.deckSize} cards from the packs you kept, with at most ${MAX_COPIES} copies of any card.`,
        how:
          'Click cards in your pool to add them, and in your deck to take them out, then Start match. ' +
          'Warnings show an evolved card, upgrade or fusion card without the card it needs.',
        useful: 'Quick match skips all this and plays with a random deck.',
      },
    ],
  },
]
