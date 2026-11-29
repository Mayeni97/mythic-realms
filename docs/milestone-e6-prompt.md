Only do Milestone E6: equipment and revive. Do not change docs/spec.md.

Create a new branch from main named milestone-e6-equipment-revive.

Equipment, in src/engine:
1. An equipment card is played from hand by paying its cost and attaching it to one of your own creatures. A creature can hold up to 2 equipment.
2. Equipment gives stat bonuses (hpBonus, attackBonus, defenseBonus) and can also carry effects using the existing effects system.
3. Equipment stays attached when its creature evolves. When the creature dies, its equipment goes to its owner's graveyard too.
4. Equipment budget is the budget table value for its cost, counting its bonuses plus its effect cost, with the same doubling rules.

Revive, in src/engine:
5. Add a new action, revive, used by spells and effects. It takes a creature from the owner's graveyard and puts it in an empty board slot with full HP and defense, and no equipment.
6. Each revive says how it picks: top (the most recent creature in the graveyard) or choose (the player picks any creature card in their graveyard).
7. A choose revive pauses the game the same way traps do, with a pending choice in the match state and a respondToRevive action. The CPU picks the most expensive creature, using the seeded tie-break.
8. A revived creature counts as new and cannot attack that turn unless it has Charge. Its onSummon effects do not fire.
9. A revive with no creature in the graveyard, or no empty slot, cannot be used.
10. Revive costs budget: 3 points for top, 5 for choose.
11. Teach the CPU to attach equipment to its highest attack creature, and to cast revive spells when its graveyard has a creature worth at least cost 3.

Cards, in src/data/cards.json:
12. Add 6 equipment cards, one per element, costing 1 to 4, and 2 revive spells: one cheap top revive and one more expensive choose revive. Show me a table of all 8 before editing the file and wait for my approval.

UI, in src/ui:
13. Clicking equipment you can afford, then one of your creatures, attaches it. Show attached equipment as small tags under the creature, and include the bonuses in its shown stats.
14. The graveyard stays face down on the board. When a choose revive is played, open a graveyard viewer that fans out the creature cards with a short animation. Click one to revive it. For a top revive, briefly show the card coming out of the graveyard.
15. Clicking your graveyard pile at any time opens a read-only view of it. The enemy graveyard shows only its count.
16. Log lines, for example "You equipped Flame Blade to Fire Drake" and "CPU revived Stone Golem".

Tests: attaching pays the cost, the 2 equipment limit, bonuses apply, equipment survives evolution, equipment goes to the graveyard with its creature, top revive takes the most recent creature, choose revive pauses and waits, the CPU's revive choice, a revived creature can't attack that turn and doesn't fire onSummon, revive is blocked with an empty graveyard or full board, the budget checks, and 50 seeded CPU vs CPU matches still finish with a winner.

When done, run all tests, the build and lint, then commit, push and open a pull request.