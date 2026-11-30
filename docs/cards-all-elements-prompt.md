Add 60 new cards to the core set. Do not change any game rules or existing cards.

Start a new branch from main named grow-card-pool.

1. Add 10 new cards per element to src/data/sets/core.json, each with "set": "core": 5 creatures costing 1 to 6 (at least one Rare in every element, including Wind), 2 spells, 1 trap, 1 equipment and 1 environment.
2. Use only existing mechanics. Every card must pass the budget rules, and each element keeps its own style.
3. Work in three batches: Fire and Water, then Earth and Wind, then Light and Shadow. Before committing each batch, show me a table of the cards with cost, stats, effects and budget, and wait for my approval.
4. The card pool is changing, so run npm run snapshot and commit the new tests/fixtures/seedSnapshot.json in this PR. Say in the PR that the snapshot change is expected.
5. Add to docs/backlog.md under Deferred edge cases: the fuzz runner writes the original failure file only after shrinking.

When done, run all tests, the build and lint, then 1,000 simulator matches and 20,000 fuzz matches. Report the first player win rate, the longest game, and the top 5 and bottom 5 new cards by win rate. Explain your plan first and wait for my approval. Then commit, push and open a pull request.