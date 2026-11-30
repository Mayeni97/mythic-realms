Create a new branch from main named fuzz-testing. Extend the simulator into a fuzz tester. Do not change any game rules.

1. Add a random player that picks any legal action at random using the seed, including odd ones like declining every trap choice. Run matches as random vs random, random vs CPU, and CPU vs CPU.
2. Vary everything per match: random decks and pack-built decks, standard and quick mode, and every second player bonus option.
3. Add a new invariant: an action listed by getLegalActions must never be rejected by applyAction. Any thrown error or rejected legal action counts as a failure.
4. Add npm run fuzz, with --games (default 20,000) and --seed. Save every failure's seed, settings, decks and full action log to reports/failures/, the same way as now.
5. For each failure, try to shrink it: replay the same seed with fewer turns or a smaller deck to find the shortest game that still breaks, and save that too.
6. Run vitest with coverage and list any engine files or functions that the tests and fuzzing never reached.
7. Add a weekly GitHub Actions run of 100,000 fuzz matches.

Explain your plan first and wait for my approval. Then run 20,000 matches and show me the results: failures grouped by invariant, the shortest failing seed for each, and the coverage gaps. Do not fix anything yet; wait for me to decide.