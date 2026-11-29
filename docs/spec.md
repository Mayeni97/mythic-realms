# Mythic Realms Game Design Specification v1.1

Complete design spec: the original v1.0 baseline (26 October 2026) merged with decisions made on 28 November 2026. Sections marked Decided replace the v1.0 text; Provisional items still need playtesting.

## 1. Vision and Scope

A single player first, visually rich web card battler, built for fun, combining tactical creature combat, resource decisions, elemental synergies, evolutions and fusions. Inspiration: Magic: The Gathering, Yu-Gi-Oh! and Pokémon.

The core loop: open structured packs, assemble a temporary deck, battle a CPU opponent, and later progress through Challenger League. Cards belong to a match or run, not a permanent collection.

Initial release uses a preset, balanced card library and randomized packs. AI created cards are a later expansion. AI art follows the approval pipeline in section 10.

## 2. Baseline Match Rules

Starting HP: 40 for the prototype (alternative HP modes planned). HP reaching zero is the primary win condition. Deck out as a secondary loss rule is proposed and must be confirmed.

Deck: 40 cards. Opening hand: 7. Draw: 1 per turn; quick mode may draw 2. The player who goes first skips the draw on their first turn (Decided).

Battlefield per player: up to 5 creatures, up to 2 equipment per creature, up to 3 face down traps, 1 environment slot.

Creatures cannot attack the turn they are summoned unless they have Charge. Players may play as many cards as mana and field limits allow.

Target match length: 10 to 15 minutes.

## 3. Mana and Sacrifice

Standard mode: gain 1 mana on turn 1, 2 on turn 2, 3 on turn 3, and so on. Quick mode starts at 2 mana and grows from there.

Mana pays for creatures, spells, equipment, enhancements, evolutions and environments.

Sacrifice returns mana: basic creature, equipment or spell +1; environment +2; upgraded creature or equipment may return +2 (subject to balancing).

Mana reserve: a 10 mana cap is provisionally accepted (originally unlimited). Still to define: whether the cap applies to carryover only or all unspent mana, and when mana enters the reserve.

No per turn card play cap beyond mana and board space.

## 4. Creatures and Combat

Creature fields: card ID, name, cost, attack, current and max health, defense (current and max), element, rarity, abilities, evolution and fusion requirements, art prompt, art status.

An attacker may target an enemy creature or the opposing player. The defender may react with traps, redirects and abilities. Guard changes which targets are legal.

Destroyed cards go to the graveyard. Some effects banish or revive. Revived creatures may enter Exhausted to prevent immediate attack loops.

Graveyard (Decided): each player has a visible draw pile and a graveyard spot on the board. The graveyard stays face down. A revive card opens it with an animation that fans out the cards inside. The revive card sets the rule: weaker cards revive only the top card, stronger or rarer cards let the player choose specific cards.

## 5. Defense System (Decided)

Default mode: defense as a buffer. Defense works like a shield that absorbs creature attack damage first; remaining damage goes to health.

The shield stays broken once depleted. It does not reset each turn.

Some cards can restore broken defense, such as equipment, Earth spells and Guard abilities. This makes defense a resource players manage, not just extra health.

Alternate mode (later): subtract defense from every hit. The damage rule is a game setting, not hard coded, so this mode can be added after the first playable version.

Proposed, to confirm: spell and trap damage bypasses defense.

## 6. Elements and Affinity

Elements: Fire, Water, Earth, Wind, Light and Shadow. Every element can damage, heal, defend, control, accelerate and sacrifice. Elements shape style and effectiveness, not exclusive roles.

Cross element effects may be reduced. Example: Water healing on a Fire creature with max HP 5 might restore only 1 HP. The exact affinity matrix and rounding rules need playtesting.

Mixed element decks are allowed. Fire and Water cards can combine into new fusion possibilities.

## 7. Card Types, Rarity and Progression

Types: creature, spell, trap, equipment, environment, and fusion or evolution results. Rarities: Common, Uncommon, Rare, Legendary, Mythic. Rarity does not exempt a card from balance limits.

Evolution: Young Fire Drake, then Fire Drake, then Elder Fire Drake; select lines may extend to Grandmaster Fire Drake. Upgrades usually cost mana. Evolution cost (Decided): an evolved card can be played straight from hand at its full cost. If its earlier form is already on the board, evolving it costs only the difference (for example Young Fire Drake, cost 2, evolves into Fire Drake, cost 4, for 2 mana). Three stage lines work the same way at each step, so evolving is always the efficient choice and no evolved card is stuck in hand. Equipment stays attached through evolution where compatible.

Fusion: Fire Drake + Water Drake = Storm Drake. Requires the matching fusion result card to be available; both materials go to the graveyard. Fusion results should have tradeoffs, not always strictly better stats.

Environment: one slot per player, upgraded with mana. Example: Serene Lake, then Frozen Lake, then Mountain Blizzard. Cross element environments may affect multiple types.

Keywords to prototype: Charge, Flying, Guard, Regenerate, Fusion, Evolve, Legendary, Exhausted. Timing and edge cases are defined in the engine.

Starter power budgets (hypotheses, not validated): ATK + HP + DEF of 4 at cost 1, 10 at cost 3, 22 at cost 6, 32 at cost 8.

## 8. Card Layout (Decided)

1. Top bar: card name on the left, mana cost in a circle on the right.
2. Element: shown by border color (for example red for Fire, blue for Water).
3. Stats bar: health, attack and defense icons, in that order, directly under the top bar. The defense icon visibly cracks when broken.
4. Art box: placeholder icon until approved art exists.
5. Evolution tag: a small tag inside the art box, under the element icon, for example "Evolves from Young Fire Drake".
6. Abilities: below the art box, keywords in bold, then a short effect. Keep to one or two lines.
7. Type line at the bottom: card type, family and rarity, with a rarity gem.

## 9. Pack Opening and Deck Construction

Each player starts with five 15 card packs. Packs hold a playable mix of creatures, spells, equipment, traps and rarity slots. Players choose elements and may mix elemental packs.

A player may discard an entire pack permanently, or discard selected cards and replace them with cards from newly opened packs. Discarded cards and packs cannot be recovered.

Open rule: five packs total 75 cards, but pack consumption, replacement rights and 40 card deck assembly need specifying. Feasible prototype: open up to five packs, keep retained cards, then choose exactly 40; replacement draws consume unopened packs. Confirm whether discards are replaced one for one and what happens if fewer than 40 remain.

AI does not generate cards live during battles. Fixed cards are randomized into balanced packs.

## 10. Art Pipeline (Decided)

1. Each card in the data file has an art prompt and an art status (starts as placeholder).
2. A separate Python script, run outside the game, sends each prompt to an image generator and saves two or three options per card.
3. A review page shows the options next to the card. Approve or regenerate.
4. Approved art replaces the placeholder and the status becomes approved.

Prompt rules: one shared style prompt for every card so the set looks consistent. No references to other games or franchises.

Budget: no money spent. Running Stable Diffusion locally (ComfyUI or Automatic1111) is the only truly free option; hosted services still charge per image.

Open decision: which machine runs image generation (current computer or future home server, depending on graphics card).

## 11. Modes and CPU

Basic Mode: temporary randomized packs, deck construction and one CPU battle, with standard and quick variants.

Challenger League (later): progressive CPU opponents. Winners keep their run deck or replace 1 or 2 cards from rewards; larger refresh rules to be designed.

Chaos or AI Mode (future): AI proposes cards under a validated schema, stat budgets and effect rules. Cards are tested and approved before use.

## 12. Technology and Architecture (Decided)

Game: React with TypeScript, running fully in the browser. The game engine is also TypeScript, in its own folder, separate from the UI.

The engine validates actions, resolves damage and triggers, records game state and exposes legal moves. The UI renders cards, animations and decisions.

Data: card definitions in JSON. Saves and run progress in browser storage. No server or database for now.

Art script: Python, run separately.

This replaces the v1.0 plan of Java, Spring Boot and PostgreSQL: one language and far less setup suits a solo hobby project. A backend can be added later if needed. TypeScript needs relearning; get help setting up the project structure first.

Keep rules data driven, deterministic and unit testable. Use seeded randomness for reproducible simulations.

## 13. First Playable Version

Build only this first: fixed card data, shuffled 40 card decks, draw, gain and spend mana, summon, attack, defense buffer and damage, creature death, victory.

Start with around 30 cards. Then add equipment, traps, evolution, fusion, environments, pack opening and AI art one at a time.

## 14. GitHub and Roadmap

Repository: mythic-realms. Include README.md (vision, setup, features, status, roadmap), .gitignore and a license.

Folders: see the folder structure in section 16.

1. Milestone 1: initialize repository and document baseline rules.
2. Milestone 2: core TypeScript engine and unit tests.
3. Milestone 3: first 30 cards, growing to 50 to 60 balanced preset cards.
4. Milestone 4: visual battle screen with placeholder art.
5. Milestone 5: pack builder.
6. Milestone 6: CPU opponent and Challenger League.
7. Milestone 7: art pipeline and AI assisted content.

## 15. Validation and Open Decisions

No automated test matches have been run yet. Earlier mock match results were theoretical, not data.

Before claiming balance: build a legal move CPU and seeded simulations; record win rates, game length, first player advantage, mana saved, dead draws, stalls and card usage.

Still to resolve:

1. Machine for local image generation.
2. Whether spell and trap damage bypasses defense.
3. Mana reserve cap details.
4. Trap timing and response priority.
5. Environment replacement and upgrade rules.
6. Fusion result availability (in deck or a separate extra zone).
7. Attack limits and counterattacks.
8. Exact pack replacement flow.
9. Deck out loss versus HP only victory.
10. Compensation for going second.

Remove untested blanket element penalties and arbitrary battle fatigue damage unless measured games show a need.

## 16. Build Brief for the Coding Agent

Hand this section plus sections 1 to 15 to the coding agent. Build one milestone at a time; do not start the next until the current one runs and its tests pass.

### Environment

- Machine: macOS, VS Code.
- Install Node.js (LTS) and Git.
- Create the app with Vite: React + TypeScript template.
- Testing: Vitest for the engine.
- Styling: plain CSS or Tailwind CSS.
- No backend, no database. Saves use browser localStorage.

### Folder Structure

- src/engine/ : pure TypeScript game rules. No React imports. Fully unit tested.
- src/ui/ : React components (Card, Board, Hand, TurnBar, GraveyardViewer).
- src/data/cards.json : all card definitions.
- src/assets/art/ : approved card art; placeholder icons per element.
- art-pipeline/ : Python image generation script (later milestone).
- docs/ : this spec.
- tests/ : engine unit tests and seeded match simulations.

### Card Data Format

Each card in cards.json has these fields:

- id (string), name (string), type (creature, spell, trap, equipment, environment)
- cost (number), element (Fire, Water, Earth, Wind, Light, Shadow)
- rarity (Common, Uncommon, Rare, Legendary, Mythic), family (for example Drake)
- hp, attack, defense (numbers, creatures only)
- keywords (list, for example Flying, Charge, Guard)
- effectText (short string shown on the card) and effect (structured data the engine runs)
- evolvesFrom (card id or empty), fusionOf (list of two card ids or empty)
- artPrompt (string), artStatus (placeholder or approved), artFile (path or empty)

### Game State the Engine Tracks

- Per player: HP, mana, mana reserve, deck (draw pile), hand, 5 creature slots, up to 2 equipment per creature, 3 face down trap slots, 1 environment slot, graveyard.
- Per creature on board: current HP, current defense, summoned this turn flag, exhausted flag.
- Match: turn number, active player, phase, seeded random number generator, winner.
- Settings: damage mode (buffer by default, subtract per hit as alternate), standard or quick mode.

### Core Rules to Implement First

1. Shuffle each 40 card deck with the seeded random generator. Deal 7 cards each.
2. Start of turn: gain mana equal to the turn number (quick mode starts at 2). Unspent mana carries to a reserve capped at 10.
3. Draw 1 card. The player who goes first skips this on their first turn.
4. Main phase: play any cards the player can afford and has board space for.
5. Attack: a creature can attack unless it was summoned this turn (Charge overrides). Target an enemy creature or the enemy player.
6. Damage, buffer mode: damage reduces current defense first; the rest reduces HP. Broken defense stays broken unless a card restores it.
7. A creature at 0 HP goes to its owner's graveyard. A player at 0 HP loses.
8. End turn: switch active player.

### Screen Designs

Match the drawings in the Mythic Realms Demo Mockups doc.

Card, top to bottom: name on the left and mana cost circle on the right; stats bar with HP, ATK, DEF in that order (DEF icon cracks when broken); art box with placeholder element icon and a small evolution tag under the icon; keywords in bold and a one line effect; type, family and rarity gem at the bottom. Border color shows the element.

Battle screen: CPU side on top, player side on the bottom, mirrored. Each side shows HP, mana and reserve, a face down draw pile, 5 creature slots, 3 trap slots, an environment slot and a face down graveyard spot. A middle bar shows turn number, phase and an End turn button. The player's hand runs along the bottom; tapping a card plays it.

Graveyard viewer: when a revive card is played, animate the graveyard cards fanning out. The revive card decides whether the player takes the top card or chooses specific cards.

### Git Workflow

- Public GitHub repo: mythic-realms (free GitHub Pages and free CodeRabbit reviews).
- One branch per milestone, for example milestone-b-engine. Never push straight to main after Milestone A.
- Open a pull request for each branch. CodeRabbit reviews it automatically; fix its comments, then merge.
- Never commit API keys or passwords. Keep them in a .env file listed in .gitignore.

### Build Order

1. Milestone A: project setup, folder structure, README, push to GitHub.
2. Milestone B: engine for the core rules above, with unit tests. No UI.
3. Milestone C: 30 starter cards in cards.json within the power budgets in section 7.
4. Milestone D: battle screen and card components with placeholder art, playable against a CPU that makes random legal moves.
5. Milestone E: traps, equipment, evolution, graveyard viewer and revive.
6. Milestone F: fusion, environments, pack opening and deck building.
7. Milestone G: smarter CPU, Challenger League, art pipeline.

### Definition of Done for the First Playable Version

- A full match runs from shuffle to victory in the browser.
- The engine has passing tests for mana, drawing, summoning sickness, buffer damage, creature death and victory.
- The same seed always produces the same match.
- The game deploys to GitHub Pages and runs from its link.

## 17. Ideas Backlog

Ideas to build after the core game works (after Milestone D2). Not yet scheduled.

- [ ] Choose which slot a creature goes in, instead of the first empty slot.
- [ ] On screen how to play instructions for new players.
- [ ] New random seed for every match and on Play again, with the seed shown small in a corner so a match can be replayed to find bugs.
  - [ ] A small avatar image for each player, placed next to their HP panel. Avatars can come from the same art pipeline as the cards.
    - [ ] Watch mode: CPU plays CPU on screen, with pauses between moves, for testing and balance checks.

Note: the evolution cost rule (pay the difference when evolving, full cost otherwise) is decided and lives in section 7.
