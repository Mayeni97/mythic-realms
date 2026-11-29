Read docs/spec.md, especially section 8 (card layout) and section 16 (screen designs). Only do Milestone D1: the battle screen. No CPU opponent yet.

Create a new branch from main named milestone-d1-battle-screen.

Build in src/ui, React + TypeScript, using the existing engine for every rule. The UI must never contain game rules; it only calls engine functions and shows the state.

1. Card component, top to bottom: name on the left with the mana cost circle on the right; stats bar with HP, ATK, DEF in that order; art box with a placeholder element icon and a small evolution tag under it; bold keywords and a one line effect; type, family and rarity gem at the bottom. Border colour shows the element.
2. Board: opponent side on top, player side on the bottom, mirrored. Each side shows HP, mana and reserve, a face down draw pile with a count, 5 creature slots, 3 empty trap slots, an empty environment slot, and a face down graveyard spot with a count.
3. Middle bar: turn number, active player, and an End turn button.
4. Hand along the bottom. Clicking an affordable card summons it to the first empty slot. Cards you can't afford look dimmed.
5. Attacking: click one of your creatures that can attack, then click an enemy creature or the enemy player. Show damage by updating the numbers, and show a cracked DEF icon when defense hits 0.
6. Engine errors appear as a short message on screen, not a crash.
7. Start a match on page load with two decks built from cards.json and a fixed seed. For now, the player controls both sides by pressing End turn.
8. A victory screen when a player hits 0 HP, with a Play again button.

Keep it simple: plain CSS, no animations yet, desktop screen size only.

Tests: a few component tests that a card shows its name, cost and stats, and that clicking End turn changes the active player.

When done, run all tests and the build, then commit, push and open a pull request.