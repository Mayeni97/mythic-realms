Only do Milestone F3: pack opening and deck building. Do not change docs/spec.md.

Create a new branch from main named milestone-f3-packs.

Engine, in src/engine:
1. A new pack module, all seeded so the same seed opens the same packs.
2. Before opening, the player chooses up to 2 elements, or "mixed" for all six. Packs only contain cards of the chosen elements.
3. Each player gets 5 packs of 15 cards. Each pack holds 8 creatures, 2 spells, 2 traps, 1 equipment, 1 environment and 1 rare slot (a Rare card of any type in the chosen elements, or a fusion card).
4. Packs are opened one at a time. After seeing a pack, the player can keep it or discard the whole pack. Discarded packs are gone for good. A player can discard at most 2 packs, so the pool never drops below 45 cards.
5. When all packs are opened or discarded, the player builds a deck of exactly 40 cards from their kept cards, with at most 3 copies of any card. Fusion and evolved cards are allowed without their materials or earlier forms, but the screen warns about it.
6. A validateDeck function checks the size, the copy limit, and that every card came from the player's pool.
7. The CPU goes through the same steps: it picks its elements, keeps every pack, and builds its deck by taking the best cards for their cost, with a fair spread of costs and at least 8 cards costing 1 or 2.

UI, in src/ui:
8. A new start screen with two buttons: "Open packs" and "Quick match" (the current random decks).
9. Open packs: choose elements, then open each pack with a short flip animation, showing all 15 cards, with Keep and Discard buttons and a count of discards left.
10. Deck builder: your pool on one side and your deck on the other. Click a card to move it. Show the deck count out of 40, a mana cost chart, and warnings for fusion cards missing materials. The Start match button only works with a valid 40 card deck.
11. Save the current pool and deck in browser storage, so a refresh doesn't lose them. Play again after a match offers the same deck or new packs.

Tests: the same seed opens the same packs, pack contents follow rule 3, element choice is respected, the discard limit holds, validateDeck rejects wrong sizes, too many copies and cards not in the pool, the CPU builds a valid deck, and the simulator still runs 1,000 matches with no invariant failures.

Explain your plan first and wait for my approval. When done, run all tests, the build and lint, then commit, push and open a pull request.