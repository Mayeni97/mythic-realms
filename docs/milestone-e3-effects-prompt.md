Only do Milestone E3: a basic card effects system. Do not change docs/spec.md.

Create a new branch from main named milestone-e3-effects.

Engine, in src/engine:
1. Replace the card's effect field (currently null) with a list of effects. Each effect has a trigger, an action, a target and an amount.
2. Triggers, only these three for now: onSummon (when the card enters the board, including by evolving), onDeath (when it goes to the graveyard from 0 HP), startOfTurn (at the start of its owner's turn while it is on the board).
3. Actions, only these four: dealDamage, heal (up to max HP), drawCards, restoreDefense (up to max defense).
4. Targets are chosen automatically, no clicking yet: self, enemyPlayer, ownerPlayer, randomEnemyCreature, allEnemyCreatures, allFriendlyCreatures. Random picks must use the seeded random generator.
5. Effect damage to a creature bypasses defense and hits HP directly, and it can cause onDeath to trigger. If one effect causes another, resolve them in order, and stop safely if it ever goes deeper than 10 steps.
6. Effects must count against the power budget: each point of damage, heal or restore costs 1 budget point, and each card drawn costs 2. Update the card validator to check this.
7. Add a log entry for each effect that fires, for example "Ember Imp dealt 1 damage to Tide Sprite".

Cards, in src/data/cards.json:
8. Give effects to 8 existing cards, spread across the elements, and lower their stats to stay within budget. Show me a table of the 8 changes before editing the file and wait for my approval.

UI, in src/ui:
9. Show each effect as one short line in the card's ability text, for example "When summoned: deal 1 damage to a random enemy creature."
10. Show effect log lines for both players, not just the CPU.

Tests: each trigger fires at the right time, each action works, effect damage bypasses defense, onDeath chains resolve and the 10 step limit holds, random targets repeat with the same seed, the budget check catches an over-budget effect card, and 50 seeded CPU vs CPU matches still finish with a winner.

When done, run all tests, the build and lint, then commit, push and open a pull request.