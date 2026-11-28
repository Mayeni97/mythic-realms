I'm building a browser card game called Mythic Realms. The full spec is in docs/spec.md. Only do Milestone A right now. Do not write any game logic yet.

Milestone A tasks:
1. Create a Vite project using the React + TypeScript template in the current folder.
2. Add Vitest for testing, with one sample test that passes.
3. Create these folders: src/engine, src/ui, src/data, src/assets/art, art-pipeline, docs, tests. Add an empty src/data/cards.json containing [].
4. Write a README.md with: project name, one paragraph description (single player web card battler against a CPU, inspired by Magic, Yu-Gi-Oh and Pokemon), how to install and run, how to run tests, and the milestone list A to G from the spec.
5. Add a .gitignore for Node and macOS, and an MIT license.
6. Set up deployment to GitHub Pages with a GitHub Actions workflow.

Rules:
Explain each command before you run it, because I am relearning TypeScript.
Keep src/engine free of any React imports.
Do not delete or overwrite anything in docs.
When done, list every file you created and tell me the exact git commands to push to a new GitHub repo named mythic-realms.