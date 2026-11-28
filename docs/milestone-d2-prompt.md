Read docs/spec.md, sections 11 and 16. Only do Milestone D2: a CPU opponent.

Create a new branch from main named milestone-d2-cpu.

1. In src/engine, add a cpu module with a function chooseAction(state) that picks one move from getLegalActions(state). Keep it simple: summon the most expensive creature it can afford, attack with every creature that can, target the enemy player unless an enemy creature can be destroyed in one hit, then end turn.
2. Make it use the seeded random generator for any tie-breaks, so the same seed always plays the same game.
3. In the UI, the player controls the bottom side only. When it's the CPU's turn, it plays automatically with a short pause between moves so I can see what it does, then ends its turn.
4. Show a one-line log of the CPU's last move, for example "CPU summoned Cinder Wolf".
5. The player can't click anything during the CPU's turn.

Tests: the CPU only ever picks legal moves, it always ends its turn, it never gets stuck in a loop, and 50 seeded CPU vs CPU matches all finish with a winner.

When done, run all tests, the build and lint, then commit, push and open a pull request.