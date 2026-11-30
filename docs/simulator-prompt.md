Create a new branch from main named simulator. Build a simulation script, run with npm run simulate.

1. It plays a number of seeded CPU vs CPU matches (default 1,000, set with --games) using random legal 40 card decks built from cards.json.
2. After every action, check these invariants: the match is never stuck (there is always a legal action unless the game is over, and every pending trap or revive choice has an option), HP and defense never exceed their maximums including equipment and environment bonuses, the mana reserve never exceeds 10, board, trap, equipment and environment limits are never exceeded, no action happens after the match is over, and every match ends within 100 turns.
3. If any invariant breaks, stop that match, save its seed and full action log to reports/failures/, and keep going with the next match.
4. At the end, write reports/balance.md with: first and second player win rates, average and longest game length, win rate for each card when it was in a deck, how often each effect, trap, evolution, revive and environment fired, and the number of invariant failures.
5. Add a GitHub Actions workflow that runs 200 matches on every pull request and 1,000 every night, and uploads the report.

Explain your plan first and wait for my approval. Add tests for the invariant checker itself. Commit, push and open a pull request.