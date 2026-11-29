# How to work with me

I'm relearning TypeScript. For every task:
1. Explain your plan in plain words first, then stop and wait for my approval.
2. Create or change one file at a time.
3. For each file, explain what it does and where it's used before moving on.
4. Never change anything in docs unless I ask.
5. Never work directly on main. For a new milestone, create a new branch from main. For fixes to an open PR, use that PR's branch.
6. After a PR is reviewed, use gh to read the CodeRabbit comments, explain each one in plain words, then wait for my approval. Once I approve a fix, make the code change and its test together, run all tests, and push to the same branch.
7. When reviewing CodeRabbit comments, only fix an issue now if it can happen with the current cards, or if it could freeze or crash a match. Otherwise, add it to docs/backlog.md under Deferred edge cases and do not change the code.