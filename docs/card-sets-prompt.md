Only reorganise the cards into card sets. Do not change any game rules or any card's stats or effects.

Create a new branch from main named card-sets.

1. Move every card from src/data/cards.json into src/data/sets/core.json, keeping the same order.
2. Add a set field to every card, with the value core.
3. Change the card loader so it reads every file in src/data/sets/ and combines them. The validator checks that every card's set field matches its file and that no card id appears in two sets.
4. Packs, the random deck builder and the CPU deck builder take an optional list of sets to use, defaulting to all sets. For now only core exists.
5. The same seed must still give exactly the same packs, decks and matches as before. Prove it with a test that compares results before and after for a range of seeds.
6. Update any tests or imports that pointed at cards.json, and delete cards.json.
7. Add a short README section explaining how to add a new set file.
8. Commit docs/card-sets-prompt.md and any changes in docs/backlog.md too.

When done, run all tests, the build and lint, then 1,000 simulator matches and 2,000 fuzz matches, and confirm the results match the last runs. Explain your plan first and wait for my approval. Then commit, push and open a pull request.