Read docs/spec.md, section 7 (evolution rules) and section 16. Only do Milestone E1: evolution.

Create a new branch from main named milestone-e1-evolution.

Rules to build in src/engine:
1. An evolved card (one with evolvesFrom) can be played from hand at its full cost, like any creature.
2. If its earlier form is on the player's board, the player can instead evolve it, paying only the cost difference (for example Young Fire Drake cost 2 into Fire Drake cost 4 costs 2 mana).
3. Evolving puts the evolved card in the same slot. The earlier form's card goes to the graveyard.
4. The evolved creature starts with full HP and full defense.
5. The evolved creature counts as new and cannot attack the turn it evolves, unless it has Charge.
6. Add evolve to getLegalActions, and teach the CPU to evolve when it can afford it, before summoning.

UI in src/ui:
1. When an evolved card in hand can evolve something on the board, show the discounted cost on it and highlight the creature it would evolve.
2. Clicking it evolves. If more than one creature could be evolved, click the card, then click the creature.
3. Add a CPU log line, for example "CPU evolved Young Fire Drake into Fire Drake".

Tests: full cost play still works, evolve costs only the difference, not enough mana is rejected, evolving needs the right earlier form, the slot and graveyard update correctly, stats reset to full, an evolved creature cannot attack the turn it evolves unless it has Charge, and the CPU evolves when it can.

Also commit the updated docs/spec.md.

When done, run all tests, the build and lint, then commit, push and open a pull request.