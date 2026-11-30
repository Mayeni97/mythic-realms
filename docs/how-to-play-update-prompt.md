Update the in-game How to play guide so it matches the current game. Do not change any game rules or cards.

Start a new branch from main named how-to-play.

1. First compare the guide with the engine and list what is missing or wrong. Check at least: evolution, Guard and Flying, effects, spells, traps, equipment, revive, environments, fusion, deck-out fatigue, the going-second mana bonus, packs and deck building, and the Report a bug link.
2. Show me that list and wait for my approval before writing anything.
3. For each feature, explain three things in plain words for a new player:
   - What it does, in one or two sentences.
   - How to use it on screen, step by step. For example, how to give equipment to a creature, how to set a trap, how to play an environment, how to evolve, and how to fuse.
   - A short example of when it's useful.
   Take all numbers from the engine, not from memory.
4. Group the guide into sections: Basics, Your turn, Card types, Keywords, Special moves, Packs and decks. Keep each section short.
5. Add a test that fails if the guide's key numbers drift from the engine, for example starting HP, deck size, trap slots and equipment per creature.
6. Commit this prompt doc.

Run all tests, the build and lint. Then commit, push and open a pull request.
