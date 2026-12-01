Battle screen v2, part 1: layout. Do not change any game rules, cards or engine code.

Start a new branch from main named battle-screen-v2-layout.

1. Fit the whole battle screen in a 1280 by 800 window with no scrolling. The hand must not run past the bottom, and nothing may cover a card you can click.
2. Avatars centred, with HP under them.
3. A big End Turn button at the bottom right.
4. Board creatures as compact cards, with more spacing between slots.
5. Keep the arena split by each side's environment colour.
6. Keep every existing button, label and link working, including Seed, Graveyard, How to play, and the version and Report a bug note.
7. Add to docs/backlog.md under Gameplay, at the top: Deck-out fatigue. The engine currently does nothing on an empty deck, so a match can stall. Add fatigue damage of 1, then 2, then 3, growing each draw. Update the How to play guide and its drift test in the same PR.
8. Commit this prompt doc.

Explain your plan first, including what the screen will look like, and wait for my approval. Check it in Chrome at 1280 by 800 and at a larger size, and describe what you see. Run all tests, the build and lint. Then commit, push and open a pull request.