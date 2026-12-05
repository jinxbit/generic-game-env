# 7 Ages — test plan and focus groups

Two layers:

1. **Automated tests** in `src/__tests__/`. They run with `npm run test`, and
   with `npm run test:seven-ages` for this package alone.
2. **Focus groups.** These are real players at a table, each group on one
   part of the rules. Every group has a **scenario** (`src/scenarios.ts`) that
   skips straight to the part being tested. Every group also has an automated
   twin that checks the scenario starts as it should and plays on cleanly.

## Automated tests

| File | What it checks |
| --- | --- |
| `fuzz.test.ts` (FG-0) | Bots play whole games with 2 and 4 players, under the core rules and under option sets that between them switch on every optional rule except Not the full deck (2). Every game must end without an illegal state, and its replay must match. |
| `focusGroups.test.ts` (FG-1 to FG-6) | Each scenario starts with its empires, options and chronicle entry. It then plays 400 bot moves and replays deterministically. |
| `ceCards.test.ts` | The CE deck is read correctly: all 165 cards, their ages, money, trade, leaders, start areas, glory icons and no-cavalry/no-ships markers. Every named leader gets the abilities on its counter. |
| `chronicle.test.ts` | The chronicle export carries the standing instructions and the game's notebook; empires' chosen actions are recorded; a pasted reply is split into title, chapter and notebook; the notebook can be edited. |
| `ceMap.test.ts` | The CE map is valid and connected, has its arrows, canals and regions, and every CE card's start areas exist on it. FG-0 on the real map: a 4-player bot game with the CE deck runs and replays. |

Run one group: `npx vitest run packages/seven-ages -t "FG-5"`.

The platform's `edgeFunctionImports.test.ts` checks that the 7 Ages rules
entry is mapped for the Edge Functions. A real game can be pinned as a regression fixture by dropping its export
into `src/test/fixtures/productionGames/`.

## Focus groups

**How to run a session**
- **Create the room.** Create a 7 Ages room and choose the group's scenario
  under *Scenario* in the game options (each one is labelled with its FG
  number). Options the scenario needs are switched on for you.
- **Players.** Seat at least the number of players the group lists. Hotseat
  works for a single-table run.
- **Record what happens.** Have players write their thinking in the
  **Journal** (private notes are revealed at game end). Anything that felt
  wrong goes in the table chat, prefixed `BUG:` or `RULE?:`.
- **Afterwards.** Copy the game export (GamePage, "Copy game export") and the
  chronicle export. Any confirmed rules bug becomes a fixture or a test in
  `src/__tests__/`.

| Group | Scenario id | Players | Focus | Look for |
| --- | --- | --- | --- | --- |
| FG-0 | (none, bots) | 2, 4 | Whole game | Crashes, stuck turns, replay mismatches |
| FG-1 | `opening` | 2-4 | Turn structure, Start empire | Marker placement and initiative order. Start empire placement. Barbarians. Whether the action order is clear in the UI. |
| FG-2 | `production-trade` | 2-4 | Production, maintenance, Trade | Income from terrain and cities, maintenance, building costs, trading cards for progress, Dark ages |
| FG-3 | `conflict` | 2-4 | Manoeuvre and conflict (Pursuit on) | Movement and crossing rivers and straits. Conflict rounds, retreats and forts. Tacticians and Strategists. Pursuit losses. |
| FG-4 | `artefacts` | 2-4 | Civilise and Option 16 | Artefact prerequisites, blue markers, governments, Renaissance and Paved roads effects |
| FG-5 | `deus-vult` | 2-4 | Option 12 Deus Vult! (with 16) | Temples, religious value, temple glory, discarding a faith, holy war, heresy, the Defender of the faith vote |
| FG-6 | `endgame` | 2-4 | Harvest and game end (Hocking on) | Harvest scoring, buying glory, hocking, passing level 49, the final ranking |

To try another option set, re-run the same scenario with that option set
(for example Quick conflict in FG-3, Neutral kingdoms in FG-2). The scenario
fixes only the options it needs.

## Chronicle check (any group)

The chronicle doesn't affect the rules, but it is part of the experience.
Once per session:
1. Copy the chronicle export from the **Chronicle** tab.
2. Have Claude write the chapter.
3. Post it back.
4. Check that the new chapter builds on the earlier ones and uses the events,
   journal notes, chat and undos since the last chapter.

## Adding a focus group

1. Add a scenario to `SCENARIOS` in `src/scenarios.ts`. Its `focus` starts
   with the new group's id.
2. The automated twin in `focusGroups.test.ts` picks it up with no
   registration needed.
3. Add a row to the table above.
