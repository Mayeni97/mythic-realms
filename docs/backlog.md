# Mythic Realms Backlog

Ideas to look at once the basic building blocks are done (after Milestone F). Not scheduled.

## Gameplay
- [ ] Deck-out fatigue. The engine currently does nothing on an empty deck, so a match can stall. Add fatigue damage of 1, then 2, then 3, growing each draw. Update the How to play guide and its drift test in the same PR.
- [ ] Three stage evolution lines, for example Elder Fire Drake.
- [ ] Card generator (later): suggests new cards within the power budget, the simulator scores them, and I approve the good ones before they are added.
- Compact cards on the board: art plus HP, ATK and DEF only. Hovering or tapping a card fades in a large, see-through preview over the side of the board; it fades out when you move away.
- [ ] Better opening hands: (1) a mulligan at match start, where each player may shuffle their hand back once and draw a fresh 7, with the CPU deciding the same way; (2) the random deck builder guarantees at least 8 cards costing 1 or 2, so turn 1 is rarely dead. Rerun the simulator afterwards, since this may change the first player win rate.
- [ ] Fusion is rarely played: fusion cards reach about 10% of simulated decks and win 44–50% when they do. Measure how often both materials are on the board together, then consider making the CPU hold materials instead of evolving them, or letting the deck builder add a fusion card's materials with it. Recheck after F3 deck building.
- [ ] Grow the card pool: at least 20 cards per element (currently about 10), including a Rare for every element, so packs feel varied and single element decks become possible. Check every new card against the power budget and rerun the simulator.
- [ ] Neutral element: a seventh element whose cards fit any deck and appear in every pack. Include Neutral creatures, spells, traps, equipment and environments, slightly weaker than elemental cards of the same cost. Elemental environments don't boost Neutral creatures. Open question: a Neutral environment could boost all of its owner's creatures, with its aura points costing triple.
- [ ] Starter decks: a ready-made, balanced 40 card deck for each element pair, chosen from a menu next to "Open packs" and "Quick match". Each starter deck has a fair cost curve and a mix of every card type. Pack opening stays as the build-your-own option. Build after growing the card pool.

## Screen and UI
- [ ] Battle screen v2 (reference: an arena style layout, in our own style):
- Compact cards on the board: art plus HP, ATK and DEF only. Hovering or tapping a card shows a large, readable preview on the side of the screen.
- Player avatars centred at the top and bottom of the arena, with HP shown as a large number under each.
- A large End Turn button in the bottom right.
- A painted arena background by default. When a player has an environment, their half of the arena changes to match it (for example a volcano for a Fire environment); when both players have one, the arena splits between the two. Images come from the art pipeline.
- Keep the hand along the bottom, and make playable cards glow.
- [ ] Card design v2 (see "Card Design v2" in the mockups doc): top row with mana cost, name, then element icon on the right; big art box under it with the evolution tag at its bottom edge; type line and rarity gem under the art; text box with keywords and effects, then a divider and HP, ATK, DEF on one line at the bottom. Frame colour shows the card type (creature, spell, trap, equipment, environment), not the element. No level stars.
- [ ] Choose which slot a creature goes in, instead of the first empty slot.
- [ ] Match history panel: a scrollable list of every move and effect from both players, grouped by turn, newest at the bottom. Keep the full history in the match state instead of clearing the log each action.
- [ ] Your own set traps show face up on your side with a small "Set" tag, instead of face down with a Peek button. CPU traps stay as card backs.
- [x] Battle screen fit: in a window 800 pixels tall, the hand runs past the bottom of the window, and the Seed label in the bottom-right corner overlaps the rightmost hand card. Fix in battle screen v2.


## Visuals
- [ ] 2D polish first: card slide, flip, glow and hit animations (CSS or Framer Motion).
- [ ] Three.js showpiece moments later: 3D pack opening or evolution and fusion effects.

## Testing
- [x] Simulator: npm run simulate plays 1,000 seeded CPU vs CPU matches, checks invariants after every action (never stuck, stats within limits, every match ends within 100 turns), saves the seed of any failure, and writes reports/balance.md with win rates, game length, win rate per card and how often effects and traps fire. Run after F2.
- [ ] CI checks: GitHub Actions runs tests, lint and build on every pull request, with branch protection on main. The simulator runs 200 matches per pull request and 1,000 every night.
- [ ] Watch mode: CPU plays CPU on screen, for testing and balance checks.

## Deferred edge cases
Issues that can't happen with the current cards (rule 7 in CLAUDE.md). Recheck when new cards are added.
- [ ] Environment replacement after game over: if removing the old aura destroys a creature whose onDeath effect ends the match, the new environment is still placed. Decide whether the swap should stop at game over (and what happens to the card and mana), and test it. Only possible with a 0 HP creature.
- [ ] Stale revive options: getLegalActions lists pendingRevive.optionUids as they are, without checking that those cards are still in the graveyard. Today the options are worked out after the whole action has resolved (finishReviveChoice), and nothing else can happen until the choice is answered, so they can't go stale. If a later card or rule can change the graveyard while a revive choice waits, filter the options in reviveResponses and drop the choice when none are left. The simulator's invariant checker already reports this case.
- [ ] Simulator report files aren't tied to one run: npm run simulate clears reports/failures/ first and writes reports/balance.md last, so a run stopped halfway leaves new failure files next to the previous report, and two runs in the same folder at once can delete each other's files. CI is safe (one run per job, and a failed run still shows red). If it ever matters, write each run to its own folder, or write a "finished" marker last.
- [ ] Fuzz report files aren't tied to one run: npm run fuzz deletes its own old fuzz-*.json files before it starts and writes reports/fuzz.md last, so a run stopped halfway, or two runs at once, can leave old and new fuzz files mixed beside the wrong report. (The simulator and the fuzz tester no longer delete each other's files.) CI is safe (each workflow runs in its own fresh checkout). If it ever matters, give each run its own folder, or write a "finished" marker last.
- [ ] Fuzz failures are saved only after shrinking: scripts/fuzz.ts shrinks a failed match before writing its fuzz-seed-<seed>.json, so if the run is stopped during shrinking (Ctrl-C, a CI timeout) or shrinking throws, that failure's setup and action log never reach disk. Unlikely today: runFuzzMatch catches its own errors, and the weekly 100,000 match run takes about 33 minutes against a 2 hour limit. If it ever matters, write the original failure file first, then shrink.
- [ ] Simulator deck size override: runMatch accepts settings but builds both decks at the default 40 cards, so passing a different deckSize makes createMatch throw before the match starts, which stops the whole run instead of reporting one failed match. Nothing passes deckSize today. If a caller ever does, build the decks with the resolved deckSize.
- [ ] Saved packs aren't checked for sense: sessionFromIds only checks that every card id is real, not that each pack fits the chosen elements, follows the slot layout, or can still make a 40 card deck. Packs edited by hand in browser storage (say, 5 packs of 15 Cinder Wolves) load, and the deck builder can never reach 40. Open new packs still gets the player out. If saves ever come from somewhere less trusted, check each pack against the elements, slots and usableCount before accepting it.
- [ ] Two tabs overwrite each other's saved packs: each tab loads the saved packs once and then writes its own copy over whatever is stored, so an older tab can overwrite newer progress or bring back packs already thrown away. A failed storage write is also hidden, so the screen can show progress that won't survive a refresh. The same goes for an unreadable save: opening new packs clears the start screen's "can't be loaded" message even if writing the new packs fails, so after a refresh the new packs are gone and the message is back. If it ever matters, listen for the storage event to reload in other tabs, and tell the player when saving fails.
- [x] Saved packs lost if cards are removed (fixed in release prep): saves now store the game version, and a save holding a card id this version doesn't know is left untouched in storage while the start screen says it can't be loaded and which version made it. Opening new packs still replaces it. Later option: drop only the unknown cards and refill those slots, so the rest of the save can be used.

## Done
- [x] New random seed for every match, with the seed shown in a corner for replays.
- [x] On screen how to play instructions for new players.
- [x] Card effects system (E3): triggers and actions, counted against the power budget.