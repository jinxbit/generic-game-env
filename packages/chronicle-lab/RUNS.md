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
  recipes/                      your own recipes (optional): <name>.json, and .md templates beside them
  compares/                     side-by-side comparisons, from `npm run lab -- compare`
    <run A>--<run B>.md
    <run A>--<run B>/judge/     the blind judge, from `npm run lab -- judge`:
      judge.md, judge.json        the verdict per turn, the noise band, agreement with your marks, cost
      turn-04/a-first/            one call: A shown as X (b-first: B shown as X); a sources pass: sources/turn-05/<subject>/a-first/
        system.md, brief.md       what the judge was sent (blind: no run names)
        reply.md                  its reply (paste it here with --writer manual, then judge again)
        verdict.json              the reply read back into A and B: scores of 1 to 10, preference, why
        metrics.json, step.json   cost; the brief's hash (a verdict is kept while it is unchanged)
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
  marks.json        your star and note, and your mark (1 to 5) and note per turn: {"turns": {"turn-04": {"mark": 4, "note": "…"}}} (optional)
  summary.md        the run at a glance: metrics per step, totals, failed checks
  summary.json      the same as data
  annals.md         every annal entry the run kept, in order
  ledger.md         the ledger after the last step (names, calendar, threads...)
  recipe.json       the recipe each turn ran (its templates read in), so the run still shows it after the file changes
  0-game/           stage 0: game logs
  1-story/          stage 1: engine story
  2-annals/         stage 2: base annals, one folder per turn
  2-relations/      the relations laid over the annals, one folder per turn (with --relations)
  3-sources/        stage 3: sources, one folder per subject due after a turn (with --sources)
  4-formats/        stage 4: formats players read, one folder per format (with --format)
  listen/           ebooks for ElevenReader, when made with `lab -- listen` (the page saves them to your downloads instead)
  relations.md, sources.md, formats.md   every kept relation entry by pair, every kept source, and every kept format as a reader sees it
```

**run.json** is the run's recipe:

| Field | Meaning |
| --- | --- |
| `id`, `label`, `createdAt` | the run's name and when it started |
| `gameFile`, `gameHash` | the export it was cut from, and a hash of its text (runs on the same game share it) |
| `slices` | the slices asked for (`empire:e69`, `turns:4-5`, ...); empty = the whole game |
| `recipe` | the recipe each annals turn runs (absent = `game`, what the game runs) |
| `writer` | `api`, `manual` or `replay` (with `from`: the run whose replies it replays); `reuse` for a rerun: the run whose reply a step gets back when its prompt is unchanged |
| `model` | the model the api writer calls |
| `sources` | the sources recipe (stage 3; absent = no sources) |
| `formats` | the formats (stage 4): each `{ "recipe": "story", "about": "annal:75" }`; `about` absent = the engine picks |
| `maxSteps` | stop after this many annals turns (optional) |
| `parent` | for a fork: the run it was copied from |
| `commit` | the code it ran on (`+changes` when the working tree had uncommitted edits) |

**summary.json / summary.md** are rewritten at the end of every run or
resume. They hold the status (`done`, `waiting` or `failed`), the annals
guide version, the recipe, each turn's record (as in `pass.json`), totals, and the names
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

### 2-annals/turn-NN: one annals turn

One folder per turn the run wrote (`turn-04`, `turn-05`, ...). A sliced run
has folders only for the turns its slice touches. A turn runs the run's
recipe: a chain of steps, each with its own folder named by its place and
name (`1-brief`, `2-write`, `3-keep` for the `game` recipe).

```
turn-04/
  pass.json      the turn: status, the chain of steps with each one's status and cost, metrics summed, the kept result's checks
  1-brief/       code step: the engine's brief (annalsBrief)
  2-write/       llm step: one call to Claude
  3-keep/        code step: the reply checked and kept (keepAnnals)
```

**A code step** writes what its transform gives, and `step.json` (its name,
transform, `done` or `failed`, why). It runs again on every resume (it is
the engine's, and free).

| File | Step | What it is |
| --- | --- | --- |
| `output.md` | annalsBrief, annalsChecks | what the step hands to the next ones: the brief the engine built for this turn; what the checks found in a draft |
| `output.override.md` | you | an edited output, handed on in place of `output.md` (any code step but the one that keeps the turn); the step's status is then `edited` |
| `system.md` | annalsBrief | the system prompt that goes with it |
| `rolls.json` | annalsBrief | every seeded roll that put words in the brief: what was rolled (lens, edge, outside, form, venture, origin, closing, span, custom, names), the words chosen, the options and weights, the seed |
| `parsed.json` | keepAnnals | the entries and ledger changes read from the reply |
| `result.md` | keepAnnals | the entries as text, with the new names and any problems |
| `checks.json` | keepAnnals | the deterministic checks (below) |

**An llm step** writes:

| File | Written by | What it is |
| --- | --- | --- |
| `system.md` | the lab | the system prompt sent (the recipe's template filled in, or the system prompt of the step it reads) |
| `brief.md` | the lab | the prompt the recipe built (the recipe's template filled in, or the output of the step it reads) |
| `brief.override.md` | you | an edited prompt; when it exists it is sent in place of `brief.md` |
| `reply.md` | the writer, or you | the reply: from the API, pasted by hand, replayed or reused from another run |
| `fix.md` | the lab | the fix request, when the reply failed the check the recipe names (`fixWith`; api writer) |
| `reply.fixed.md` | the writer | the reply to the fix request; this is the reply the next step reads |
| `metrics.json` | the lab | tokens, dollars and time for this step (below) |
| `step.json` | the lab | the step's record: status, `inputHash` (the prompt sent), `replyHash` (the reply kept), metrics, why |

The files you edit are an llm step's `reply.md` and `brief.override.md`, a
code step's `output.override.md`, and the run's `recipe.json` (this run's
templates and settings; checked before the page saves it). Everything else
is written again when the step runs. The page marks a step whose file was
saved after it last ran, and every step after it, as stale: the next Run
redoes them.

**step.json** of an llm step decides what a resume does:

| `status` | Meaning |
| --- | --- |
| `new` | the writer wrote a fresh reply this time |
| `cached` | same prompt, same reply: kept as it was |
| `edited` | same prompt, but `reply.md` was changed by hand |
| `pasted` | a manual reply was pasted in, then resumed |
| `reused` | a rerun: the old run's step had the same prompt, so its reply came back |
| `waiting` | the prompt is written and the step waits for `reply.md` (manual writer, or nothing to replay); `why` says what sending it would cost |
| `failed` | the turn could not be kept; `why` says what failed |

`pass.json` shows the most telling of its llm steps' statuses, and `failed`
when a code step failed. Steps after the one a turn stopped at have no
folder.

When an earlier step or turn changes, the prompt of every later step
changes too (the ledger and the annals so far are part of the brief). Those
steps' old replies go stale, and the writer is asked again.

A run made before recipes kept all of a turn's files in its folder, with a
`step.json` for the turn. The page and compare still read it; resuming it
moves the files into the `game` recipe's step folders, its replies kept.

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

### 2-relations/turn-NN: one relations pass

With `--relations <recipe>`, after each turn's annals (all its passes, for a
run by empire action) and before its sources, one folder for the turn, once
two peoples have met: `pass.json` and a folder per step (`1-brief`,
`2-write`, `3-keep` for `relations`). The brief step writes `cues.json`
(each pair's phase, bond and roll) beside the brief and its `rolls.json`. The
keeping step (keepRelations) writes `parsed.json` (the entries),
`result.md` and `checks.json` (entries, phases, words per entry, problems).
The run's `recipe.relations.json` is the relations recipe it ran (editable
like `recipe.json`); `relations.md` collects every entry by pair.
With the looking-back recipe (`relations-hindsight`) a folder exists only for
a period in which a thread ends (a war breaks out, or a rivalry ends at peace),
its steps are `threadsBrief` and `keepThreads`, `cues.json` holds each
thread's beats and seeds, and the annals brief of a period with a new war ends
with the war's cause.

### 3-sources/turn-NN/<subject>: one sources pass

With `--sources <recipe>`, after each annals turn, one folder per subject
whose sources were due (`empire-e69`, ...), run by the sources recipe the
same way a turn is: `pass.json` and a folder per step (`1-critique-brief`,
`2-critique`, `3-sources-brief`, `4-write`, `5-keep` for `sources-game`).
The keeping step (keepSources) writes `parsed.json` (the critique's points
and the sources kept), `result.md` and `checks.json` (points, sources kept
and rejected, points left unanswered, words per source). The run's
`recipe.sources.json` is the sources recipe it ran (editable like
`recipe.json`); `sources.md` collects every pass's kept sources. Your
mark for a pass is kept in `marks.json` under `sources/turn-05/<subject>`.

### 4-formats/<kind>/<what>: one format

With `--format <recipe>[=<about>]` (or added later with `resume <run>
--format ...`), after every annals turn (and its sources) is kept, one
folder per format: `4-formats/story/picked` when the engine picked what it
is about, `4-formats/podcast/the-fall-of-kush` when it was given. Each is
made from the annals and sources as the earlier stages left them; formats
never feed the annals, the sources or each other, and a run without stage 3
makes them from the base annals alone. A folder per step, as everywhere:

| File | In | What |
| --- | --- | --- |
| `output.md`, `system.md` | `1-brief` | the game's own brief for the format, and its system prompt |
| `setup.md`, `setup.json` | `1-brief` (story) | the entry, the style and narrator rolled (as the game's first roll; the recipe's `roll` and `style` options change them), and how the entry was picked |
| `material.md` | `1-brief` | the entries and sources the game picked within its budget (✓), and what it left out |
| `brief.md`, `reply.md`, ... | `2-write` | the llm step, as in an annals turn |
| `result.md` | the last step | the story, episode or article as a reader sees it, after a comment line with its checks |
| `parsed.json` | the last step | the game's own move (CHRONICLE_STORY, CHRONICLE_PODCAST, CHRONICLE_ARTICLE) |
| `checks.json` | the last step | kind, what it is about, title, words, the material's entries and sources, how many it referenced, liberties (story), lines (podcast), game words, problems, errors |

The run's `recipe.formats.json` holds the formats recipes it ran, by name.
Your mark for a format is kept in `marks.json` under `formats/story/picked`.

## Common tasks

| To... | Do |
| --- | --- |
| try a different reply | fork the run, edit the step's `reply.md`, resume the fork |
| try a different brief | fork, add `brief.override.md` beside the llm step's `brief.md`, resume |
| see what new code does to the briefs | `npm run lab -- rerun <run>` (or "Rerun on the code as it is now"): unchanged steps reuse the old replies, it stops at the first changed one; resume with `--writer api` to have Claude write from there, then `compare` |
| try another chain of steps | `run ... --recipe draft-then-revise`, or copy a recipe into `recipes/` here and change it |
| make a story, an episode or an article from a run | `npm run lab -- resume <run> --format story --format podcast --format article` (its annals are reused, free); `=<about>` picks what each is about |
| re-test a parser or check on the same replies | `run ... --writer replay --from <old run>` (at no cost), then `compare` |
| find a run again | `npm run lab -- list`, or filter on the workbench page; star it or add a note |
| clean up | delete run folders you no longer want; the index rebuilds itself |
