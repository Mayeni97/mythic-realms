Only build an on-screen How to Play guide. Do not change any game rules or docs/spec.md.

Create a new branch from main named how-to-play.

1. Add a "How to play" button in a corner of the battle screen. Clicking it opens a popup. Pressing Escape or a Close button closes it.
2. The popup explains, in short plain sentences:
   - Goal: bring the CPU's HP from 40 to 0.
   - Mana: you gain more mana each turn, and unspent mana is saved up to 10.
   - Playing cards: click a card in your hand to summon it. Dimmed cards cost too much.
   - Attacking: creatures can't attack the turn they're summoned unless they have Charge. Click your creature, then a target.
   - Damage: defense soaks damage first, then HP takes the rest. Broken defense stays broken.
   - Evolving: play an evolved card on its earlier form to pay only the cost difference. It can't attack that turn.
   - Guard: you must attack Guard creatures first.
   - Flying: Flying ignores Guard, unless the creature has both Guard and Flying.
3. Show the popup automatically the first time someone opens the game, and remember that in browser storage so it doesn't keep popping up.
4. Keyboard friendly: focus goes to the popup when it opens and the board behind it is inert, like the victory screen.

Tests: the button opens and closes the popup, Escape closes it, it shows on the first visit only, and focus moves into it.

Also tick the how-to-play item in docs/backlog.md.

When done, run all tests, the build and lint, then commit, push and open a pull request.