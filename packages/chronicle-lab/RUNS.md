# The chronicle runs folder

Everything the chronicle lab writes lives in one folder, `chronicle-runs`
beside the repo by default (`C:\dev\chronicle-runs` when the repo is
`C:\dev\generic-game-env`), or wherever `CHRONICLE_RUNS_DIR` points. This
file is copied into that folder as `README.md` each time the lab updates the
index, so the explanation sits next to the runs it explains.

Every file is plain text: Markdown to read, JSON for the numbers. The
workbench page (`npm run lab:ui`) and the command line (`npm run lab -- …`)
only read and write these files. Nothing else stores a run. A run folder
can be copied, zipped, deleted or opened in any editor.

## The top level

```
chronicle-runs/
  README.md                     this file (rewritten by the lab, don't edit it)
  index.jsonl                   the history: one line per run
  compares/                     side-by-side comparisons, from `npm run lab -- compare`
    <run A>--<run B>.md
  2026-12-10-0915-kush/         one folder per run (below)
  2026-12-10-0930-kush-fork/
  ...
```

**Run ids** are `YYYY-MM-DD-HHMM-<label>`: the time the run was created
(local clock) and its label made into a slug. Any unique part of an id names
the run in commands (`kush` for `2026-12-10-0915-kush`). A fork gets its own
id and records its parent.

**index.jsonl** is rebuilt from the run folders by `list`, `mark`, `fork`,
every finished run and the workbench page, so it never disagrees with them.
Deleting it loses nothing. Each line holds the run's id, label, created time,
status, slices, writer, model, code commit, annals guide version, parent,
totals (steps, entries, dollars, seconds, errors, problems, entries with
game words) and its star and note.

## One run

```
2026-12-10-0915-kush/
  run.json          what was asked (written once, when the run is created)
  marks.json        your star and note (optional)
  summary.md        the run at a glance: metrics per step, totals, failed checks
  summary.json      the same as data
  annals.md         every annal entry the run kept, in order
  ledger.md         the ledger after the last step (names, calendar, threads...)
  0-game/           stage 0: game logs
  1-story/          stage 1: engine story
  2-annals/         stage 2: base annals, one folder per turn
  (3-sources/, 4-formats/ when those stages are built)
```

**run.json** is the run's recipe:

| Field | Meaning |
| --- | --- |
| `id`, `label`, `createdAt` | the run's name and when it started |
| `gameFile`, `gameHash` | the export it was cut from, and a hash of its text (runs on the same game share it) |
| `slices` | the slices asked for (`empire:e69`, `turns:4-5`, ...); empty = the whole game |
| `writer` | `api`, `manual` or `replay` (with `from`: the run whose replies it reuses) |
| `model` | the model the api writer calls |
| `maxSteps` | stop after this many annals turns (optional) |
| `parent` | for a fork: the run it was copied from |
| `commit` | the code it ran on (`+changes` when the working tree had uncommitted edits) |

**summary.json / summary.md** are rewritten at the end of every run or
resume. They hold the status (`done`, `waiting` or `failed`), the annals
guide version, each step's record (as in `step.json`), totals, and the names
this run's ledger reuses from earlier runs on the same game.

### 0-game: the game logs

| File | What it is |
| --- | --- |
| `game.json` | a copy of the game export, so the run doesn't depend on the original file |
| `slice.json` | the slices and the event numbers they kept (`null` events = the whole game) |
| `record.md` | the game log: every told event in the game record's own words, unit names and all (never sent to the annals) |

### 1-story: the engine story

| File | What it is |
| --- | --- |
| `events.md` | every event the chronicle tells, turn by turn, as the engine passes it on to the annals: de-gamed, so no players, unit names, rule numbers or ages (the same line the annals brief gives); ● marks events in the slice, ○ those outside it |
| `events.jsonl` | the same, one JSON line per event: seq, turn, kind, `text` (the engine's line), `record` (the game log's line), empires, areas, entities, inSlice |

### 2-annals/turn-NN: one annals step

One folder per turn the run wrote (`turn-04`, `turn-05`, ...). A sliced run
has folders only for the turns its slice touches.

| File | Written by | What it is |
| --- | --- | --- |
| `system.md` | the lab | the system prompt sent with the brief |
| `brief.md` | the lab | the brief the engine built for this turn |
| `brief.override.md` | you | an edited brief; when it exists it is sent in place of `brief.md` |
| `reply.md` | the writer, or you | the reply: from the API, pasted by hand, or replayed from another run |
| `fix.md` | the lab | the fix request, when the first reply failed its checks (api writer) |
| `reply.fixed.md` | the writer | the reply to the fix request |
| `rolls.json` | the lab | every seeded roll that put words in the brief: what was rolled (lens, edge, outside, form, venture, origin, closing, span, custom, names), the words chosen, the options and weights, the seed |
| `parsed.json` | the lab | the entries and ledger changes read from the reply |
| `result.md` | the lab | the entries as text, with the new names and any problems |
| `checks.json` | the lab | the deterministic checks (below) |
| `metrics.json` | the lab | tokens, dollars and time for this step (below) |
| `step.json` | the lab | the step's record: status, hashes, brief tokens, metrics, checks, when |

The two files you edit are `reply.md` and `brief.override.md`. Everything
else is written again when the step runs.

**step.json** decides what a resume does. It keeps the hash of the brief
that was sent (`briefHash`) and of the reply that was kept (`replyHash`):

| `status` | Meaning |
| --- | --- |
| `new` | the writer wrote a fresh reply this time |
| `cached` | same brief, same reply: kept as it was |
| `edited` | same brief, but `reply.md` was changed by hand |
| `pasted` | a manual reply was pasted in, then resumed |
| `waiting` | the brief is written and the step waits for `reply.md` (manual writer, or nothing to replay) |
| `failed` | the reply could not be kept, even after the fix round; `why` says what failed |

When an earlier step changes, the brief of every later step changes too
(the ledger and the annals so far are part of it). Those steps' old replies
go stale, and the writer is asked again.

**checks.json**: `errors` (the reply can't be kept) and `problems` (kept, but
worth a look); `entries`, `words`, `wordsPerEntry`; `eventsInStep`,
`eventsTold`, `missingEvents`; `gameWords` (entries that use game terms);
`repeated6gramPct` and `duplicateLines` (repetition); `newNames` (names the
ledger gained); `lensMismatches` (contests whose ledger line names another
lens than the engine's sheet).

**metrics.json**: `model`, `effort`, tokens (`input`, `output`, `cacheRead`,
`cacheWrite`), `usd`, `ms` (whole call) and `firstTokenMs`, `fixRounds`, and
`estimated`. `estimated` is true when the tokens are counted from the text
(manual and replay replies), not reported by the API; dollars and time are
then empty.

## Common tasks

| To... | Do |
| --- | --- |
| try a different reply | fork the run, edit the step's `reply.md`, resume the fork |
| try a different brief | fork, add `brief.override.md` beside `brief.md`, resume |
| see what a change to the code did | `run` again (or `resume --writer replay --from <old run>`, at no cost), then `compare` |
| find a run again | `npm run lab -- list`, or filter on the workbench page; star it or add a note |
| clean up | delete run folders you no longer want; the index rebuilds itself |
