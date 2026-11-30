Only do Milestone F1: fusion. Do not change docs/spec.md.

Create a new branch from main named milestone-f1-fusion.

Engine, in src/engine:
1. A fusion card is a creature with fusionOf set to two creature card ids, for example Fire Drake and Sea Serpent.
2. To fuse, the fusion card must be in your hand and both of its materials must be on your board. Pay the fusion card's cost. Both materials go to your graveyard and the fusion creature takes the slot of the first material.
3. Fusion cards can only be played by fusing. They cannot be summoned directly from hand.
4. The materials are not destroyed, so their onDeath effects do not fire. Any equipment on them goes to the graveyard.
5. The fusion creature starts with full HP and defense, counts as new and cannot attack that turn unless it has Charge. Its onSummon effects fire, and it counts as a summon for onEnemySummon traps.
6. Fusion budget: the budget table value for its cost plus 3, because it uses up two creatures.
7. Add fuse to getLegalActions, and teach the CPU to fuse when it can afford it.
8. The random deck builder only adds a fusion card to a deck that also contains both of its materials.

Cards, in src/data/cards.json:
9. Add 3 fusion cards, each combining two creatures from different elements that already exist (for example a Fire and Water pair, an Earth and Wind pair, a Light and Shadow pair), costing 5 to 7. Each should have a clear tradeoff, not just bigger stats. Show me a table of all 3 before editing the file and wait for my approval.

UI, in src/ui:
10. When a fusion card in hand can be fused, highlight it and its two materials on your board. Clicking it fuses. If more than one pair of materials could be used, click the card, then click each material.
11. Fusion cards you can't fuse yet stay dimmed, and clicking one says which materials you need.
12. Log lines, for example "You fused Fire Drake and Sea Serpent into Storm Drake" and the same for the CPU.

Tests: fusing pays the cost and uses both materials, a fusion card can't be summoned directly, missing materials are rejected with a clear error, the slot and graveyard update correctly, materials' onDeath does not fire, equipment on materials goes to the graveyard, the fusion creature can't attack that turn, onSummon and summon traps fire, the budget check works, the deck builder rule holds, the CPU fuses when it should, and the simulator still runs 1,000 matches with no invariant failures.

When done, run all tests, the build and lint, then commit, push and open a pull request.