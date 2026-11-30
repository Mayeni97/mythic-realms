Fix one flaky test. Do not change any game rules or engine code.

Start a new branch from main named fix-flaky-fuzz-test.

The test tests/fuzz.test.ts "plays clean matches for the first 50 seeds" sometimes goes past its 5 second limit when the full suite runs, but passes in about 1.2 seconds on its own.

1. First find out why. Time it in the full suite several times and tell me what slows it down, for example other heavy tests running at the same time.
2. Then suggest the simplest fix that keeps the same checks. Options include giving this test a longer time limit, or splitting it into smaller tests. Do not just cut the number of seeds unless you explain what coverage is lost.
3. Explain your plan and wait for my approval before changing anything.
4. After the fix, run the full test suite 5 times in a row and confirm it passes every time.
5. Remove the flaky test entry from docs/backlog.md, and commit this prompt doc.

Then commit, push and open a pull request.