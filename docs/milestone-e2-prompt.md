Only do Milestone E2: the Guard and Flying keywords. The rules are listed here; do not change docs/spec.md.

Create a new branch from main named milestone-e2-guard-flying.

Rules to build in src/engine:
1. Guard: while the defending player has at least one Guard creature on the board, attackers must target a Guard creature. They cannot attack the player or non-Guard creatures.
2. Flying: a Flying attacker ignores Guard and can target anything, unless the defender has a creature with both Guard and Flying. In that case, the Flying attacker must target one of those.
3. Update getLegalActions so it only lists targets these rules allow, and return a clear error for an illegal target.
4. Update the CPU so it follows the same rules and still picks sensible targets.

UI in src/ui:
1. Show Guard creatures with a clear shield style border, and Flying creatures with a small wing icon.
2. When you select an attacker, only highlight the targets it is allowed to hit.
3. If you click a target that is not allowed, show the reason, for example "You must attack a Guard creature first."

Tests: Guard forces targets, the player cannot be attacked while Guard is up, Flying ignores normal Guard, a Guard and Flying creature stops Flying attackers, illegal targets are rejected with the right error, the CPU respects Guard, and 50 seeded CPU vs CPU matches still all finish with a winner. For the Guard and Flying test, create a test-only card in the tests folder; do not change cards.json.

When done, run all tests, the build and lint, then commit, push and open a pull request.