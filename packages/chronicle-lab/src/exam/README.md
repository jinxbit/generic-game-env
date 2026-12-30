# The exam of the 7 Ages computer player

74 saved positions from finished test games, each with what an expert would do there. Every version of the computer player can be given the same positions again, so two versions can be compared move by move.

```bash
npm run exam -- 2026-12-30                        # a version sits it; its answers are kept in answers/
npm run exam -- 2026-12-30 --ids 1,19 --no-keep   # some questions only
npm run exam -- compare 2026-12-29 2026-12-30     # where two versions differ, beside the expert
```

It takes one to three minutes on four cores (`--jobs`, 3 by default).

- `positions/questions.json`: the questions. `expert` is the move, `happened` and `cost` what came of the move in the game. A question is judged by what the **whole action** comes to (`check`: `A` after, `B` before, as in `look` in exam.ts) or by the action chosen for an empire (`plan`), because there is often more than one good move.
- `positions/games/`: the games they come from. Never change one: the questions point into them by index. They stay on the rules version they were played by.
- `versions.ts`: the versions, by the switches of `ai/weights.ts` they had. **When a new version goes live, add it here and let it sit the exam in the same pull request.** An older version is today's code with its switches off, so it drifts as shared code changes; its first answers in `answers/` stay what it did then, so don't sit an old version again over them without a reason.

## Reading a score

- A right answer means the expert's advice was followed, not that it was shown to win more glory. Whole games against each other (`npm run train -- test`) say that.
- The computer player was improved with these positions in view (`known`). A second half is kept back from whoever builds it, on the branch `claude/project-thread-uyk4a0` in `ai-exam-held/`; run it with `--questions`, and tell only its score and the kinds of mistake.
- The kind `right as played` holds bold moves that were right: a version that only grows careful loses points there.
- It uses one set of dice, the same for every version.

## Adding a position

Put the game's file into `positions/games/` (`{ seed, rulesVersion, log }`, gzipped, five players, `totalHistory`, three empires), and an entry into `questions.json` with the expert's move in `expert`. Nothing from a game somebody is still playing: this repository is public.
