Read docs/spec.md, especially sections 2 to 5 and section 16. Only do Milestone B: the game engine. Do not build any UI.

Before you start:
Create and switch to a new git branch named milestone-b-engine.

Build in src/engine, pure TypeScript, no React imports:
1. Types for Card, CreatureOnBoard, PlayerState, MatchState and Settings, matching the card data format and game state in section 16.
2. A seeded random number generator, and a shuffle that uses it. The same seed must always give the same order.
3. createMatch(deckA, deckB, seed, settings): shuffle both 40 card decks and deal 7 cards each.
4. Turn logic: start of turn gains mana equal to the turn number, unspent mana carries into a reserve capped at 10, draw 1 card, the first player skips the draw on their first turn.
5. Actions: summonCreature, attack, endTurn. Each must check it is legal and return a clear error if not (not enough mana, board full, creature summoned this turn without Charge).
6. Damage in buffer mode: damage reduces current defense first, the rest reduces HP, broken defense stays broken. Put the damage rule behind the damageMode setting so subtract per hit can be added later.
7. A creature at 0 HP moves to its owner's graveyard. A player at 0 HP loses and the match records the winner.
8. getLegalActions(state) that lists every legal move for the active player.

Also create 6 simple test creature cards in tests, only for the tests.

Tests in tests, using Vitest, covering: shuffle is the same for the same seed, opening hand of 7, mana gain and reserve cap, first player skips first draw, cannot summon without enough mana, board limit of 5, summoning sickness and Charge, buffer damage, defense stays broken, creature death to graveyard, victory at 0 HP.

Rules:
Explain your plan before you write code, and explain each file as you create it, because I am relearning TypeScript.
Keep functions small and readable.
Do not change anything in docs.
When done, run all tests and show me the results, then give me the git commands to commit, push the branch, and open a pull request.