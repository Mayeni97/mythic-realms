Only do Milestone E4: spell cards. Do not change docs/spec.md.

Create a new branch from main named milestone-e4-spells.

Engine, in src/engine:
1. Add a new trigger, onCast, for spell cards. A spell is played from hand by paying its cost, its effects resolve in order using the existing effects system, then it goes to its owner's graveyard. Spells never take a board slot.
2. Spells use the same actions and targets as creature effects. Effect damage bypasses defense, as it does now.
3. A spell's power budget is its effect cost only, since it has no HP, attack or defense. Use the same budget table, the same doubling rules, and give spells one extra point of budget because they leave no body on the board.
4. Add castSpell to getLegalActions. A spell with no valid target (for example damage to a random enemy creature when there are none) cannot be cast.
5. Teach the CPU to cast a spell when it would destroy an enemy creature or when it can't summon anything.

Cards, in src/data/cards.json:
6. Add 6 spells, one per element, costing 1 to 4. Show me a table of all 6 before editing the file and wait for my approval.

UI, in src/ui:
7. Spell cards use the same card layout, but with no stats bar and the type line saying Spell.
8. Clicking a spell you can afford casts it. Show its effects in the log.

Tests: casting pays the cost and sends the spell to the graveyard, effects resolve in order, a spell with no valid target can't be cast, the budget check works for spells, the CPU casts spells, and 50 seeded CPU vs CPU matches still finish with a winner.

When done, run all tests, the build and lint, then commit, push and open a pull request.