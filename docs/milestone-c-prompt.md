Read docs/spec.md, especially sections 6, 7 and 16. Only do Milestone C: the starter card set. Do not build any UI.

Before you start:
Create and switch to a new git branch named milestone-c-cards.

Tasks:
1. Fill src/data/cards.json with 30 creature cards using the card data format in section 16.
2. Spread them across all six elements: Fire, Water, Earth, Wind, Light, Shadow, five cards each.
3. Costs from 1 to 6. Keep each card's HP + attack + defense within the power budgets in section 7 (4 at cost 1, 10 at cost 3, 22 at cost 6); estimate cost 2, 4 and 5 between those.
4. Rarities: mostly Common and Uncommon, a few Rare, no Legendary or Mythic yet.
5. Include one evolution line per element, for example Young Fire Drake then Fire Drake, using evolvesFrom.
6. Use only these keywords for now: Charge, Flying, Guard. Keep effectText to one short line.
7. Set artStatus to placeholder and write a short artPrompt for each card, with no references to other games or franchises.
8. Write a loader in src/engine that reads cards.json and checks every card is valid.

Tests: every card has all required fields, every card is within its power budget, every evolvesFrom points to a real card, there are no duplicate ids, and you can build a 40 card deck from the set.

Rules:
Explain your plan first, then show me a table of all 30 cards before writing the file.
Do not change anything in docs.
When done, run all tests, then commit, push the branch and open a pull request.