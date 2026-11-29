# Mythic Realms Backlog

Ideas to look at once the rudimentary product works (after E1 and E2). Not scheduled.

## Gameplay
- [ ] Card effects system: triggers (on summon, on death, on attack, start of turn) and actions (deal damage, heal, draw, restore defense, revive, move a card). Effects count against the power budget. Needed before spells and traps.
- [ ] Three stage evolution lines, for example Elder Fire Drake.

## Screen and UI
- [ ] Choose which slot a creature goes in, instead of the first empty slot.
- [x] On screen how to play instructions for new players.
- [ ] A small avatar image for each player, next to their HP panel.
- [ ] Match history panel: a scrollable list of every move and effect from both players, grouped by turn, newest at the bottom. Keep the full history in the match state instead of clearing the log each action.
- [ ] Card design v2 (see "Card Design v2" in the mockups doc): top row with mana cost, name, then element icon on the right; big art box under it with the evolution tag at its bottom edge; type line and rarity gem under the art; text box with keywords and effects, then a divider and HP, ATK, DEF on one line at the bottom. Frame colour shows the card type (creature, spell, trap, equipment), not the element. No level stars.

## Testing
- [ ] Watch mode: CPU plays CPU on screen, for testing and balance checks.

- [ ] Balance simulation: npm run simulate plays 1,000 seeded CPU vs CPU matches and reports first and second player win rates, game length, win rate per card, how often each effect fires, and any match hitting a 100 turn limit. Run once the basic building blocks are done.

## Done
- [x] New random seed for every match, with the seed shown in a corner for replays.

## Visuals
- [ ] 2D polish first: card slide, flip, glow and hit animations (CSS or Framer Motion).
- [ ] Three.js showpiece moments later: 3D pack opening or evolution and fusion effects.