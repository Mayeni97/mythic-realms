Only do Milestone E5: trap cards. Do not change docs/spec.md.

Create a new branch from main named milestone-e5-traps.

Engine, in src/engine:
1. A trap is played from hand by paying its cost and placing it face down in one of the player's 3 trap slots. It can't be set if all 3 slots are full.
2. Add two new triggers for traps only: onEnemyAttack (when an enemy creature declares an attack on you or one of your creatures, before damage) and onEnemySummon (when the enemy summons or evolves a creature).
3. When a trap fires, its effects resolve using the existing effects system, then it goes to its owner's graveyard. Each trap fires once.
4. Add a new target, triggeringCreature, meaning the enemy creature that set the trap off.
5. Add one new action for traps, cancelAttack: the attack is stopped and deals no damage. The attacking creature still counts as having attacked.
6. A trap set this turn can't fire until the enemy's next turn. Whenever at least one of a player's traps matches an enemy action, the game pauses and that player chooses one matching trap to fire, or none. Only one trap fires per enemy action, and unused traps stay face down. The engine must store this pending choice in the match state and wait for a respondToTrap action before continuing. While a choice is pending, the only legal actions are respondToTrap choices for the defending player.
7. The CPU makes this choice for its own traps: fire a trap if it would cancel or destroy the attacker, otherwise choose none.
8. Trap budget works like spells: the budget table value for its cost plus 1, with the same doubling rules. cancelAttack costs 3 points.
9. The opponent must never see a face down trap's details. getLegalActions and the CPU may only use the CPU's own traps.
10. Teach the CPU to set a trap when it has a free slot and nothing better to do.

Cards, in src/data/cards.json:
11. Add 6 traps, one per element, costing 1 to 4. Show me a table of all 6 before editing the file and wait for my approval.

UI, in src/ui:
12. Your own set traps show face down with a small way to peek at them. Enemy traps show only as face down cards.
13. When you have a choice, show a popup listing your matching traps face up, with a button for each and a "Don't use a trap" button. While it's open, nothing else can be clicked. The CPU's turn waits until you choose.
14. When a trap fires, flip it face up briefly and show it in the log, for example "CPU's trap Mirror Ward cancelled your attack".

Tests: setting pays the cost and fills a slot, the 3 slot limit, a trap can't fire the turn it was set, each trigger fires at the right time, the game pauses for a trap choice, choosing none keeps the traps, only one trap fires per action, cancelAttack stops damage, triggeringCreature hits the right creature, the CPU never sees your traps, the CPU's trap choice follows rule 7, the CPU sets traps, and 50 seeded CPU vs CPU matches still finish with a winner.

When done, run all tests, the build and lint, then commit, push and open a pull request.