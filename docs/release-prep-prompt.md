Prepare the game for playtesters. Do not change any game rules or cards.

Start a new branch from main named release-prep.

1. Version number: read the version from package.json and show it small in a corner of the start screen and the battle screen, for example "v0.1.0". Set package.json to 0.1.0.
2. Report a bug link: add a small "Report a bug" link on the battle screen and the start screen. It opens a new GitHub issue on github.com/Mayeni97/mythic-realms with the version, the current match seed (if there is one) and the browser filled in automatically.
3. Issue template: add .github/ISSUE_TEMPLATE/bug_report.md with fields for what happened, what you expected, steps to repeat it, version and seed.
4. Saves: store the version with saved packs and decks. If a saved session holds an unknown card id, keep the save untouched and show the player a short message that it can't be loaded, instead of silently dropping it. Update the matching entry in docs/backlog.md under Deferred edge cases, and say in the PR that it's fixed.
5. Add tests for the bug link contents and the save message.
6. Commit this prompt doc.

Run all tests, the build and lint. Explain your plan first and wait for my approval. Then commit, push and open a pull request.