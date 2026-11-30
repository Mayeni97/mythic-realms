# Mythic Realms

Mythic Realms is a single player web card battler where you face off against a CPU opponent, inspired by Magic: The Gathering, Yu-Gi-Oh! and Pokémon. You open randomized packs, build a temporary 40 card deck, and battle with creatures, spells, traps, equipment and environments across six elements (Fire, Water, Earth, Wind, Light and Shadow), using evolutions, fusions and a defense-as-shield combat system. It runs entirely in the browser, built with React and TypeScript, and the game rules live in a separate, fully unit tested engine.

The full design spec is in [docs/spec.md](docs/spec.md).

## Install and run

Requires [Node.js](https://nodejs.org/) (LTS) and Git.

```bash
npm install      # install dependencies
npm run dev      # start the dev server, then open the printed local URL
```

Other commands:

```bash
npm run build    # type-check and build the production site into dist/
npm run preview  # serve the production build locally
npm run lint     # lint the code
```

## Run tests

```bash
npm test             # run all tests once
npm run test:watch   # re-run tests on every file change
```

Tests live in `tests/` (and may sit next to engine code as `src/**/*.test.ts`).

## Project structure

| Folder | Contents |
| --- | --- |
| `src/engine/` | Pure TypeScript game rules. No React imports. |
| `src/ui/` | React components |
| `src/data/sets/` | Card definitions, one JSON file per card set (`core.json` today) |
| `src/assets/art/` | Approved card art and placeholder icons |
| `art-pipeline/` | Python image generation script (later milestone) |
| `docs/` | Design spec |
| `tests/` | Engine unit tests and seeded match simulations |

## Adding a card set

1. Create `src/data/sets/<name>.json` holding a list of cards in the same format as `core.json`. Set every card's `"set"` field to `<name>`.
2. In `src/data/sets/index.ts`, import the file and add it to `SET_FILES` under the same name. A test fails if a set file is missing from the index.
3. Card ids must be unique across all sets. The loader checks this, along with every card's set field, when the game starts.
4. Sets load with `core` first, then the rest alphabetically. Packs, random decks and CPU decks use every set unless they are given a list of sets.
5. A new set changes the card pool, so run `npm run snapshot` to regenerate `tests/fixtures/seedSnapshot.json`, and commit it in the same PR. Do the same whenever the card pool changes.

## Deployment

Every push to `main` builds the site and deploys it to GitHub Pages using `.github/workflows/deploy.yml`.

## Milestones

- [x] **A:** Project setup, folder structure, README, push to GitHub.
- [ ] **B:** Engine for the core rules, with unit tests. No UI.
- [ ] **C:** 30 starter cards in `cards.json` within the power budgets.
- [ ] **D:** Battle screen and card components with placeholder art, playable against a CPU that makes random legal moves.
- [ ] **E:** Traps, equipment, evolution, graveyard viewer and revive.
- [ ] **F:** Fusion, environments, pack opening and deck building.
- [ ] **G:** Smarter CPU, Challenger League, art pipeline.

## License

[MIT](LICENSE)
