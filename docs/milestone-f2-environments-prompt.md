Only do Milestone F2: environment cards. Do not change docs/spec.md.

Create a new branch from main named milestone-f2-environments.

Engine, in src/engine:
1. An environment is played from hand by paying its cost and placing it in its owner's single environment slot. If the slot already holds an environment, the old one goes to its owner's graveyard.
2. An environment has an element and an aura: stat bonuses (hpBonus, attackBonus, defenseBonus) given to every one of its owner's creatures that match its element, while it stays in play. It can also carry startOfTurn effects using the existing effects system. It never affects the opponent's creatures.
3. Auras use the stats module, so boosted stats show everywhere. When an environment leaves play, its HP and defense bonuses are removed and current HP and defense are capped at the new maximum. A creature brought to 0 HP this way is destroyed.
4. Upgrades: an environment can have upgradesFrom. If its earlier form is in your slot, you can upgrade by paying only the cost difference; the earlier form goes to the graveyard. It can also be played at full cost like any environment.
5. Environment budget: the budget table value for its cost. Aura bonus points cost double, because they affect several creatures, and startOfTurn effects use the existing doubling rules.
6. Teach the CPU to play an environment when its slot is empty and it has at least 2 creatures of that element on the board, and to upgrade when it can afford it.

Cards, in src/data/cards.json:
7. Add 6 environments, one per element, costing 2 to 4, plus 2 upgrades for two of them (for example Serene Lake upgrading to Frozen Lake). Show me a table of all 8 before editing the file and wait for my approval.

UI, in src/ui:
8. Show each player's environment card in their slot, with its aura shown as one short line.
9. Split board background: each half of the board takes a background colour from its owner's environment element, using a plain neutral arena when there is none. Add an optional background image field on environment cards, but use colours for now.
10. Boosted creatures show their boosted stats and a small marker showing the environment is helping them.
11. Log lines, for example "You played Serene Lake" and "CPU upgraded Serene Lake to Frozen Lake".

Tests: playing pays the cost and fills the slot, replacing sends the old one to the graveyard, auras only boost matching creatures of the owner, bonuses are removed when it leaves and HP is capped, upgrading pays only the difference, the budget check doubles aura points, the CPU plays and upgrades environments, and 50 seeded CPU vs CPU matches still finish with a winner.

When done, run all tests, the build and lint, then commit, push and open a pull request.