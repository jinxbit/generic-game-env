# Chronicle lab

Runs the 7 Ages chronicle pipeline on your own machine, from a game export
file, with no room, no Supabase and no game UI. Every stage's prompt, reply,
checks and metrics are kept as plain files you can read without the lab.

Design: [7 Ages chronicle pipeline and workbench](https://claude.ai/artifact/MPiK7xgj7xV7JBsaGRjtBt).
Built: the runner and the workbench page through the base annals, each
turn run by a recipe; the sources (stage 3) after each turn, as the game
writes them, each subject's pass run by a sources recipe; the formats
players read (stage 4: short stories, podcast episodes, encyclopedia
articles), from the base annals alone or with the sources when the run has
them; compare step by step and the blind judge.

```
game export ─▶ 0 game log ─▶ 1 engine story ─▶ 2 base annals ─▶ 3 invented annals (sources, optional) ─▶ 4 formats
```

Only stage 1 runs the game's rules (it replays the log). The lab uses the
same brief builders, parsers and checks the game ships (through
`@game-platform/seven-ages/lab`), so what it measures is what the game does.

## Setup

Node 22.6 or later (it runs the TypeScript directly). From the repo root:

```bash
npm install
```

Optional settings, in `.env.local` at the repo root (git-ignored):

| Setting | What for | Default |
| --- | --- | --- |
| `ANTHROPIC_API_KEY` | the `api` writer | none: use the `manual` writer |
| `CHRONICLE_RUNS_DIR` | where runs are kept | `chronicle-runs` beside the repo |
| `CHRONICLE_MODEL` | the model | `claude-opus-5-5`, as the game |
| `CHRONICLE_BATCH_POLL_MS` | how often the `batch` writer checks its batch | `30000` |

## Commands

```bash
npm run lab -- run <export.json> [--label <name>] [--slice <slice>]... [--recipe <name>] [--sources <name>] [--format <format>]... [--writer api|batch|manual|replay] [--from <run>] [--steps <n>] [--budget <usd>|none] [--model <model>] [--api <step>=...]... [--option <transform>.<option>[=on|off]]...
npm run lab -- resume <run> [--writer ...] [--from <run>] [--format <format>]... [--budget <usd>|none]
npm run lab -- rerun <run> [--writer manual|api|batch] [--recipe <name>] [--relations <name>|none] [--sources <name>|none] [--format <format>]... [--label <name>] [--budget <usd>|none] [--model <model>] [--api <step>=...]... [--option <transform>.<option>[=on|off]]...
npm run lab -- games
npm run lab -- reports [<folder>]
npm run lab -- push <run> <game id>
npm run lab -- recipes
npm run lab -- fork <run> [--label <name>] [--model <model>] [--api <step>=...]... [--option <transform>.<option>[=on|off]]...
npm run lab -- compare <run A> <run B>
npm run lab -- judge <run A> <run B> [--writer api|batch|manual] [--turn <n>]... [--model <model>]
npm run lab -- list
npm run lab -- budget [<usd>|off]
npm run lab -- check <run>
npm run lab -- listen <run> [<file>]
npm run lab -- mark <run> [--star] [--unstar] [--hide] [--unhide] [--note <text>]
npm run lab -- mark <run> --turn <n> --mark <1-5> [--note <text>]
npm run lab -- decide <option>=<value> adopted|rejected|clear [--note <text>]
```

`sample` in place of the export path uses the recorded Ancient Citadel game
(5 turns), so `npm run lab -- run sample --slice empire:e69` works as is.
On Windows, give a real path: `<export.json>` is a placeholder, and `<` in
cmd means "read a file".

A run is named by its id or any unique part of it (`kush` for
`2026-12-10-0915-kush`).

**The games on this machine.** `games` lists the 7 Ages games on this
machine's own Supabase (`supabase start`): id, turn, and where their annals
reach. `run local:<game id>` starts a run from one as it is now (its state
saved as an export under `<runs>/games/`), with no "Copy game export" by
hand. `push <run> <game id>` writes a run's kept annals into that game
through the game's own annals action (`CHRONICLE_ANNALS`), one per kept
pass in the order they were told, from where the game's annals stop, with
the same compare-and-swap write as a move; open the game to read them
there. It only ever talks to a Supabase on this machine
(`VITE_SUPABASE_URL`: 127.0.0.1, localhost, or one of the machine's own
network addresses, for a dev box whose `.env.local` names its LAN address), with the service-role key from `supabase status` (or
`LAB_SUPABASE_SERVICE_KEY`); it refuses a game with hidden information (its
log is the server's to write) and a game with an undone move waiting to be
redone (writing would discard it). `src/localGames.ts`.

**Reported moves.** `reports` writes every computer player's move a person
called bad ("Bad move" in the game's "What happened") on this machine's
Supabase to `<runs>/bad-moves/`, one JSON file each: the position it was made
in, the moves as logged, the comment, and what the computer player was
thinking. "Best move" goes to `<runs>/best-moves/` instead: the whole action, or
choice of actions, that was best in the position, as it was played or as a
person played it again on the side (`best`, `player`, and `instead` for what the
game had there). Positions of a game still being played stay out of this
repository, which is public. A file already there is left alone. `src/moveReports.ts`.

**Slices** narrow what the annals tell, cut once at stage 1 so every later
stage sees the same cut. Several narrow together.

| Slice | Tells |
| --- | --- |
| `empire:e69` | the events of one empire |
| `empire:e7,e14` | the events of any of these empires |
| `kind:battle` | one kind of event (the kinds are listed in `1-story/events.md`) |
| `turns:2-4` | a range of turns |
| `events:75,76,79` | chosen events |

A sliced turn's brief and checks cover its events only (annalsBrief and
parseAnnalsReply with `only`), arc entries included.

**Writers.** `api` calls Claude the way the game's `chronicle-ai` Edge
Function does (streamed, adaptive thinking, the stage's effort, refusal
fallback, one fix round) and records tokens, dollars and time. `manual`
writes the brief and stops: paste the reply (from Claude Code or claude.ai)
into the step's `reply.md` and `resume`. `replay` reuses the replies the
run named by `--from` kept (its fixed reply where it had a fix round).
`batch` sends the same request through the Message Batches API at half the
price and waits for it (polled every 30 s, `CHRONICLE_BATCH_POLL_MS`; most
batches end within minutes, all within 24 hours). Steps that depend on each
other (Frame before Tell) go in separate batches, so a whole run can take
hours. The batch's id is kept in `<runs>/.batches/` until its reply is in,
so a run stopped while it waits (Ctrl-C, the page's server restarted) finds
the same batch again on `resume` and never pays twice.

**Calls that don't depend on each other go together** (Lior, 12 Dec 2026).
The batch writer puts every request asked at the same moment into one batch
(one `custom_id` each), polls it once and hands each step its own result;
each request keeps its own note in `.batches/` and its own row in the batch
log, so Stop, resume and the Batches screen work per step. The api writer
makes at most 4 calls at once. What a run asks at once: every format, and
every judge verdict (each period, both orders); and, with the step option
**Frames of a period in parallel** (`frameBrief.periodStart`, off by
default), every Frame of a period before its first Tell. That option builds
each Frame from the period as it began, so a later action's Frame misses the
ledger lines the period's earlier Tells wrote about its peoples (the in-order
default gives them); compare it like any other option. Tell stays in order:
each one's brief carries the entries and ledger the period's earlier Tells
kept. Relations and sources stay in order too.

**Thinking.** The api and batch writers ask for Claude's thinking
summarized and keep it beside the reply (`thinking.md`, `thinking.fixed.md`;
a judge order's `thinking.md`), for debugging, e.g. to spot hindsight in
Frame. It is never fed into a later step (Lior, 11 Dec 2026): it is about
the task rather than in-world, and its format can change. A later step that
needs the reasoning gets an explicit output field instead. A reused or
replayed reply brings its run's reasoning along (`thinking.md`, marked
"reasoning copied from run X"), and the model advice keeps its own beside it
(`model-advice.thinking.md`) when asked through the API. The step page shows
the reasoning under the reply, the fix round's in a second panel, and the
judge's under each verdict. A reply with none says why (`reasoning.ts`):
pasted or replayed, reused, written before the lab kept reasoning (12 Dec
2026), or Claude answered without thinking: thinking is adaptive, and Claude
often skips it at a low effort or on a short brief.

**Rerun on new code.** `rerun <run>` (or "Rerun on the code as it is now"
on a run's page) starts a new run of the same game, slices and recipe and
builds everything again: game log, engine story, every brief. A step whose
prompt comes out exactly the same as in the old run gets the old reply back,
free (status `reused`). From the first step whose prompt changed, the writer
writes, because everything after a changed brief may change too: `manual`
(the default) stops there and says what the prompt would cost; resume with
`api` and Claude writes it and every later step that changed. Then compare
the two runs.

**Recipes.** A recipe is the chain of steps each annals turn runs: `llm`
steps (one call to Claude, with a prompt template) and `code` steps (a
transform the lab knows, called by name). `game` is what the game runs:
`brief` (annalsBrief) → `write` (llm, one fix round) → `keep` (keepAnnals).
`draft-then-revise` adds a second call that rereads the brief and the
draft; `draft-check-revise` runs the engine's checks on the draft
(`annalsChecks`, keeping nothing) and the revise call reads what they
found. `reasons-then-write` is why first: the engine's reasons brief
(`reasonsBrief`: each venture, earlier contests in the same place or
between the same peoples, what the annals and ledger already hold between
them, what each people strove for) → `reasons` (llm: every reason that
fits, with whose it was and how strongly the record bears it out, all
kept) → `withReasons` (the reasons go under their events in the annals
brief, and "no why beyond the record" becomes "the reasons come first") →
`write` → `keep`. `translate-scope-frame-tell` is Lior's workflow (10 Dec
2026). Its Translate is stage 1, the told events (`1-story/events.jsonl`);
the recipe then runs **one empire's action per pass** (`"each": "action"`: the
pass folder is `turn-05-e27`, and the judge and the comparison line it up
with a run by turn when it is that turn's only pass): `brief` →
`action` (the action's told events grouped by opponent or purpose) → `scope` (no AI: last period's events between the same peoples or
in the same lands, with the annals already written about them; each
the stakes: where each side holds land, its place in glory and in each
glory icon it scores, the gaps to the ones ahead and behind, and how the
period's harvest moved it; the rulers' notes, what each strives for; the
grudges between them, both ways and from the whole game: each grievance
the engine finds (a battle lost to or forced by the other, a capital lost,
a fall, a glory icon scored below its potential behind a people in range)
with the ledger's own line for it) →
`frame-brief` → `frame` (llm, belief, desire, intention: what each side believes,
only from the scope and its grudges, possibly wrongly (a grudge is a
grievance belief of its holder); what each desires; the
intention carried out, inferred from the deed (nothing carried over),
with the risk, the tension, the link to the past; a line on the season;
and the lens of a contest between peoples that have contested before,
which is not rolled: only a pair's first contest gets the rolled lens) → `withFrame` (the frame under each event,
"no why beyond the record" becomes "tell the frame") → `tell` (its
reply sent back to fix by `keepTold` when an entry gives a strength ratio,
turns on a stock sickness, leaves the dead nowhere, or has a person acting
long past the year they came to prominence, or leaves a grudge the action
feeds without its ledger line, written or rewritten, under Grudges) → `keep`. The
engine code is `chronicleFrame.ts` and `chronicleGrudges.ts` in the game package. Recipes are JSON files in `recipes/` here; your own go in
`<runs>/recipes/` (a file there wins over a built-in one of the same name),
and `recipes` lists them all. In a template, `{{brief}}` is the output of
the step named brief and `{{brief.system}}` its system prompt; a prompt or
system value ending in `.md` is read from a file beside the recipe. A
recipe is checked before a run starts (names, what each step reads, that
the transform exists, that it ends with a step that keeps the turn). The
transforms are in `src/transforms.ts`: `annalsBrief`, `annalsChecks`,
`keepAnnals`, `keepTold`, `reasonsBrief`, `withReasons`, `action`, `scope`,
`frameBrief`, `withFrame`. The workbench's **Recipes** page shows every recipe as its
chain of steps, with each step's templates and transform, and copies and
edits one into your own (checked before it is saved).

**Prompt caching.** A brief can mark where its fixed part ends with
`<!-- cache -->` (`CACHE_MARK`, at most two): the `api` writer sends the
parts as separate blocks, the system prompt and each part before a mark
marked for caching, so a later call with the same start reads it from the
cache (about a tenth of the price) instead of paying for it again. The
frame brief marks its instructions and its scope; the tell brief (from
`withFrame`) its instructions, with the title that names the period moved
after the mark; the judge the brief both orders share. The marks are never
sent. A step's metrics.json shows cache reads and writes, so you can see it
worked.

**Edit and re-run, at any arrow.** `fork` a run and edit what any step
hands on: an llm step's `reply.md` (or a `brief.override.md` beside its
`brief.md` to send a different prompt), a code step's output (an
`output.override.md` beside its `output.md`, handed to the next steps in
place of what the engine made; not the step that keeps the turn), or the
run's own `recipe.json` (other templates or settings for this run alone,
checked before it is saved). Then `resume` the fork. Steps whose prompt and
reply are unchanged are kept; the edited step and every step after it whose
prompt changed are written again. The page marks a step saved since it ran
"edited since it ran", and it and every step after it "stale: Run redoes
it".

## The workbench page

```bash
npm run lab:ui
```

opens http://127.0.0.1:5190, a local page over the same runs folder (it
listens on this computer only). Everything it shows is a file in a run's
folder, and everything it does the commands above also do.

- **Runs**, by input (the default; "List" gives the flat list): runs grouped by
  what they read, the game and the chosen events (slices and "stop after"),
  newest input first. Inside each input the defaults are listed once (every
  option's baseline, `src/options.ts`: annals recipe, annals guide, relations,
  sources, formats, model, hand edits, and each step's effort, budget and
  model), and the runs are a sparse matrix under them: a column only for an
  option some run on that input changed, a cell only where that run differs.
  A transform's switch (`unfolding`, `noHindsight`, `onlyKnownThen`: see
  "Step options") is a column of its own, after the fixed options and before
  each step's settings, on when the run or its recipe turns it on; the
  defaults name it (`noHindsight: off`) once a run on that input has it, and a
  recipe without that transform never shows it.
  The writer and the code's commit are shown beside a run, never counted as a
  difference. "Run another option on this input" opens New run on that input.
  Old runs get their options from what their run.json already stores.
- **Runs** as a list: every run, newest first, with its slice, writer, entries, cost,
  time, errors and problems. Filter by any word (`star` for starred runs),
  star a run, add a note, start a new run, pick two runs and compare them.
  "hide" moves a run to the Hidden section under the list, collapsed until
  opened ("unhide" brings it back; `marks.json`'s `hidden`). New run takes an
  export path, `sample`, or a game on this machine ("Start from this game").
- **A run**: the pipeline's five stages side by side (game logs, engine
  story, base annals turn by turn, the sources after each turn, the
  formats; under the formats, "Add a format" adds one to the run and runs
  it). A turn shows its recipe's steps as a chain (brief → write →
  keep), each with its status and cost; pick one and its files open in tabs: its brief, folded by section with the
  tokens in each, the system prompt, the reply, the result, checks, metrics
  and the fix round. Paste or edit a reply, or edit the brief, and save it
  in a fork (the default, so the run stays as it was) or in this run; then
  Run, with any writer, and the edited step and the ones after it run again.
  A code step's output ("Edit the output") and the run's own recipe (under
  "The whole annals, ledger, summary and recipe") can be edited the same way.
  "Rerun on the code as it is now" starts the rerun described above. Beside
  each action is the command line that does the same, to copy.
  **Same input, other recipe or options** (Lior, 12 Dec 2026: a fork changes
  prompts, not recipes) is that rerun with other annals, relations, sources
  or formats recipes and the step switches, ticked as this run has them: a
  new run on this run's exact input, named by what changed ("… + Write while
  it happens", which you can rename), its unchanged steps reused by prompt.
  Its expected cost (at most what this run cost, half through Batches) shows
  before it starts; the runs list says whose rerun it is. On the Options
  page, each value's **Try this on…** opens an input's baseline run (the one
  with the fewest options off their defaults) with that one change set here;
  a switch whose step that run's recipe lacks brings a recipe that has it.
  A framed turn has one pass per empire action: each is listed by its
  empire ("Turn 5 · the Minoans"), in the order they were told.
  Markdown files (briefs, replies, results, the annals) show formatted, and
  as raw text only while edited (Cancel drops an edit unsaved); "Copy text" copies a file's raw text; "Narrow" sets a reading-width column
  (remembered in the browser). "Write this run's annals into a game on this
  machine" is `push`, above.
  "Listen (.epub)", beside "Copy text" on the texts a run wrote, saves one to
  hear in ElevenReader ("Listening to a run", below).
  "Where each line comes from" shows the brief line by line, each marked as
  the engine's, carried from an earlier reply (ledger lines and annal
  entries, linked to the step that wrote them), or written by hand.
  Words the engine rolled (a lens, the edge in arms, a span of years, a
  venture, an origin, customs, name sounds) are marked; hover one to see the
  options it was rolled from, their odds and the seed.
- **Recipes**: every recipe (built in, or yours) and every transform. A
  recipe opens as its chain of steps, each with what it reads, its prompt
  and system templates, its settings and its transform's description.
  "Copy and edit" (or "Edit" on one of yours) saves it into the runs
  folder's `recipes/`, checked the way a run checks it; "Start a run with
  it" opens New run with it picked.
- **Compare**: the two runs' settings and totals (their formats too, side by side as a reader sees them); the blind judge (below);
  their inputs (export, slices, events told, writer, model, code, guide, and
  a diff of the engine story); per turn, its metrics, its recipe steps lined
  up by name (a step only one run has, and each matching step's status,
  cost, time, input and output, as a diff), whether its brief was the
  engine's or edited by hand, the system prompt if it differs, and the brief
  sent, section by section, as a diff or both texts side by side; and the
  annals side by side by entry id (only those that differ, or all).
- **Your marks**: on a run's turn, and beside each turn of the judge's
  table, a mark from 1 to 5 and a note. They are the ground truth the judge
  is held to.

The page's server loads the lab's and the stages' code afresh when it
changes, so an edit to `chronicleAnnals.ts` is used by the next Run without
restarting the page.

## Listening to a run

"Listen" at the top of a run's page, and beside "Copy text" on each text (`lab -- listen <run> [<file>]`, which writes
it into `<run>/listen/`) makes an ebook of one of the run's texts, to open in
[ElevenReader](https://elevenreader.io): the whole annals, storylines, histories,
witnesses, relations, sources or formats, or one step's `result.md`. It
leaves out what is not the story (ids, event numbers, checks, a story's
liberties and references) and gives annals a chapter per period
(`src/listen.ts`). Open the file with the ElevenReader app, or upload it on
the site; it is then in your library on every device.

On an iPhone, "Listen: share" opens the share menu with the book in it. A
browser only allows that on an https page, so over plain http there is only
the download: open it in Files and tap Share there. To serve the lab over
https to your own devices, put Tailscale on this machine and the phone and run
`tailscale serve --bg 5190`; it prints the https address to open.

ElevenReader has no public way for another program to add to your library
(checked 22 Dec 2026), so this last step is yours. The lab sends nothing
anywhere and needs no key.

## A run on disk

```
<runs>/2026-12-10-0915-kush/
  run.json            what was asked: game, slice, recipe, writer, model, parent, code commit
  summary.md/.json    metrics per step and totals, checks failed, names reused from earlier runs
  annals.md           the annals the run wrote, whole
  (wording.md)        not on disk: made when asked (the run page, `lab -- check`) from annals.md, by code: phrases of
                      four words or more in three entries or more, entries that open alike, the pipeline's own words
                      ("tracked people"). Each annals step's checks also warn of phrases it reuses from two or more
                      earlier entries; a warning only, never a fix round.
  ledger.md           its ledger
  0-game/             game.json (a copy of the export), slice.json
  1-story/            events.jsonl, events.md (every told event, ● in the slice)
  recipe.json         the recipe the run ran, its templates read in
  2-annals/turn-04/   pass.json (the turn: status, chain of steps, metrics, checks), then a folder per step:
    1-brief/          (code) output.md, system.md, rolls.json, step.json
    2-write/          (llm)  system.md, brief.md, reply.md, metrics.json, step.json (+ brief.override.md, fix.md, reply.fixed.md)
    3-keep/           (code) parsed.json, result.md, checks.json, step.json
<runs>/index.jsonl    one line per run (the history)
<runs>/compares/      side-by-side comparisons, and the judge's verdicts (<A>--<B>/judge/)
```

Every file in a run, and what each field and status means, is explained in
[RUNS.md](RUNS.md). The lab copies it into the runs folder as `README.md`.
A run made before recipes kept a turn's files in one folder; the page and
compare still read it, and resuming it moves its files into the `game`
recipe's step folders, its replies kept.

## The relations, laid over the annals

`--relations relations` (or the Relations picker on the new-run form) adds a
pass after each turn's annals, before its sources (Lior, 12 Dec 2026): the
annals tell only what the simulation shows (the marches, the battles, the
harvests), and the relations tell what lay between two peoples, in peace
and in war. One pass a turn, in `2-relations/turn-NN/`, with one entry per
pair of peoples that has met in the record (a march on the other, a battle,
a trade, a betrayal), every turn from their first meeting while both stand.
The engine decides (packages/seven-ages/src/chronicleRelations.ts, its words
in data/chronicleRelations.ts); Claude tells:

- **The bond**: one means to an end per pair (a treaty, a royal marriage, a
  debt, a shared shrine, a division of a region...), rolled from what the two
  peoples prize (their cards' glory categories) and the era (ages 1-2, 3-4,
  5-6, 7). It holds until a war ends it; the aftermath brings a new one.
- **The phase**, read from the record: war breaks out (the crisis) the first
  turn they clash after peace; war while the clashes go on; the aftermath the
  turn after; peace otherwise.
- **The roll** of the turn: the bond's step in peace (sought, sworn, bearing
  fruit for one side, tested, strained, renewed, quiet; sought when they
  first meet), the crisis's cause (from the bond's own crises or a general
  one; a betrayal in the record forces it), the aftermath's shape.

The brief also gives what the annals tell of the two together that turn, the
opening of what they tell of each otherwise, and the pair's story and facts
so far. The keep step checks one entry per pair, every pair, and flags game
words and entries past their length. The entries are kept apart from the
annals (`game.relations`), so a run's annals are the same with or without
them; `relations.md` collects them by pair. The game does not write them
yet: they are for reading in the lab first.

Two step options tie the relations to the annals and to themselves, both
off by default (13 Dec 2026: in the live-relations run the annals had a lord
vow to finish the people his son was being betrothed into, and a later entry
forgot how the war began). `frameBrief.standingBonds` gives each action's
Frame the facts the relations fixed between its people and others in earlier
periods, so its motives rest on them and Tell keeps to them; with it on, the
annals do read the relations, through Frame. `relationsBrief.continuity`
gives each pair "the thread to pick up", its last entry's key fact, and asks
the entry to say what became of it.

`relationsBrief.leadUp` ("Lead-up to the crisis", 13 Dec 2026: the wars came
out of nowhere, with the same rumour as the spark twice) gives each war a
history before it. A pair is told from the first period in which both peoples
stand and their lands come near (a land area of each the same or adjacent on
the map, from where the record shows each people rose, marched or built), so
a pair whose first meeting is a clash has peace entries first. Peace climbs a
ladder in order (the bond sought, sworn, bearing fruit, then friction, then an
incident), may hold or step back, and climbs faster under pressure (both
pushing into one region, prizing the same, or one growing fast). A crisis's
cue names the last friction or incident (else the last peace) it grows from,
and no cause is rolled twice in a run while others remain; eight more causes
join the roll. keepRelations reads the reply against the same pairs. Off,
every brief is as before.

### Looking back: the second implementation

`--relations relations-hindsight` (the same picker) is the other way to write
the same story, to compare with the live one in Compare (Lior's
implementation notes, 11 Dec 2026, section 3). Nothing is written while two
peoples are at peace. The engine (packages/seven-ages/src/chronicleThreads.ts,
its words in data/chronicleThreads.ts) rolls one beat per quiet period, in
code and for free: a seed planted (a marriage proposed, tribute asked, a
border marked...), a seed's next step (the marriage made, an heir born), a
seed that goes nowhere (the proposal forgotten, the heir who never matters),
or nothing. Seeds are picked by what the two peoples prize and by tags read
from their identities (faith, sea, horse, trade, war), and a step can be told
another way for a people whose identity asks for it (a daughter given to the
shrine instead of wed).

A pair's thread is written once, looking back, in the pass of the period that
ends it:

- **its war breaks out**: the seed that grew furthest is the cause (a
  betrayal in the record forces it; with no seed left, a general cause is
  rolled). The cause is known from the record before that period's annals,
  so the annals brief gets a last section, "Why the wars of this stretch
  began", asking for one plain line naming it (the recipe's `annalsCause`).
  This is the one place the two implementations change the annals.
- **its rivalry ends without one**: one people is gone, or the run's last
  period (the record's, or the slice's) is reached. It is told as a story of
  peace.

Pairs are the live recipe's (two peoples that have met in the record), so the
two differ only in how the story is written. The first thread reaches back to
the first period both peoples stood, so a war at first meeting still has a
peace behind it. After a war the aftermath (rolled as in the live pass) is
the first beat of the next thread. Passes run only in periods where a thread
ends; `cues.json` holds each thread's beats, seeds and cause. Not read yet:
whether a pair still shares a border (the record keeps no borders by period).

A contest has no rolled lens any more (it did until 12 Dec 2026, when a
battle could be told as a trade, a marriage or a faith): the annals tell it
as the armed clash the record shows, and why the peoples came to blows is
the relations' to tell.

## Witnesses and compilers (recipe `witnesses`)

The chronicle told by people who lived it, then gathered into histories by
people who came after (Lior, 13 Dec 2026: "a witness writes like Thucydides;
a compiler is like Tacitus"). It takes the annals' place: give it as the run's
recipe (`npm run lab -- run <game> --recipe witnesses --writer batch`), and
the run writes no annals. It runs alone: no relations, sources or formats
(its histories read the engine's relations themselves, and its accounts are
the sources), so the New run page hides them and the lab refuses them. The engine side, and why, is
`packages/seven-ages/src/chronicleWitnesses.ts`; the menus it rolls from
(event sizes, kinds of account, roles, biases, what becomes of records,
compilers' roles and views) are `packages/seven-ages/src/data/chronicleWitnesses.ts`;
the runner is `src/witnesses.ts`.

After Translate, period by period, each phase's calls at once (one batch
with the batch writer):

| Step | Model | What |
| --- | --- | --- |
| plan | engine | About ten accounts from the period's actions by size (a capital taken, a battle, a rise or fall, a founding, a betrayal, a crossing): each a kind of account (a general's report, a soldier's letter, a victory stele, a lament; a ruler's memoir, a court diary, a decree; a dedication, a builder's record; a merchant's letter, a traveller's tale; an envoy's report, an oath tablet, a rumour), a side (winner, loser, bystander, own), a role and one or two biases. The period's biggest decision is told by its ruler more often than not. A memoir or diary goes on while its author lives; an author dies with their people, or by roll. Each record is kept at its people's seat; when that is taken later it may be lost, or known only as once told. The histories due after the period: a people's fall, an age's end, the game's end. |
| culture | Haiku | A culture sheet per people and age (rule and titles, pride, wants, gods and oaths, naming, how they count years), reused across periods. |
| setting | Haiku | Each account's author: name, role, home, biases, where they stood, what they saw and missed, mood, one detail. A series keeps its author's earlier setting. |
| frame | Sonnet | The annals' Frame, with no hindsight, only for the actions of planned accounts that need it: a ruler-author gets it as their own reasons, an author of either side near the decision as reasons heard or guessed; others none. |
| witness | Sonnet | One account per plan entry, about 250 to 400 words of free text, from the entry's events only (Translate's words), with the setting, the culture sheet, the name sheet (peoples, rulers the record names, places, battle sites, period years, and the names histories have fixed) and, for a series, the author's earlier accounts. |
| compile-setting | Haiku | The compiler: a role, a moral view and a distance in years rolled by the engine, worded. |
| compile | Opus | A history from the accounts that survived when it was written (lost ones are missing; once-told ones are named, no more), the engine's skeleton (who rose, held, fell and when; each war's sides, years and winner, from `warOutcome`) and the relations cues of the peoples involved, as material. |
| names | Haiku | The names the history fixes (people, places, named events) join the name sheet of later periods' witnesses; where the history strays from the skeleton (a wrong winner, a year out of range) is a warning, never a failure. |

On disk, in `2-witnesses/`: `turn-03/plan.json` (yours to edit) and
`plan.md` (to read), `turn-03/names.md` (the period's name sheet),
`turn-03/w03-02/1-setting/` and `2-witness/`, `turn-03/frames/e36-30/`,
`cultures/e20-age-1/`, and `compile/fall-e20/` (`1-setting/`, `2-compile/`,
`3-names/`, `skeleton.md`, `material.json`, `result.json`). At the top of the
run: `witnesses.md` (every plan and account), `histories.md` (with the
check's warnings) and `names.md`. Each llm call is an llm step as anywhere
in the lab: reused while its prompt is the same, its `reply.md` editable.

**Editing the plan.** Change an entry in `plan.json` (its kind, side, role,
biases, author, fate, or its events) and resume: the run keeps your plan (it
differs from `plan.engine.json`, what the engine made last) and only what
reads the changed entries is written again: its setting and account, a later
account of the same series, and the histories that read it. Delete your
`plan.json` to go back to the engine's.

**Options.** The recipe's plan step takes `accounts` (10). On the Options
page and the command line: `witnessPlan.fewer` (6 a period),
`witnessPlan.more` (14) and `witnessPlan.twoSides` (a big event, a capital
taken or a battle, gets a second account from the opposite side). Models
are the recipe's per step; change one for a run as for any step
(`--api witnesses/compile=@claude-sonnet-5-5`).

## Stage 3: the sources

`--sources <recipe>` (or the Sources picker on the new-run form) adds
stage 3: after each annals turn the run writes sources for every subject
due, one turn late, as the game does (`nextPass`, layer 1), narrowed to an
empire slice's peoples. Each subject's pass runs the sources recipe in
`3-sources/turn-NN/<subject>/`. Built in:

- `sources-game`: the game's two calls (critique, then sources).
- `sources-one-call`: critique and sources in one call (`expandBrief`).
- `sources-best-of-3`: the critique, three drafts, a call that picks the
  best (`"best": N`), kept.

The annals never read the sources, so a run's annals are the same with or
without stage 3. `sources.md` collects what was kept.

## Stage 4: the formats

`--format <recipe>[=<about>]` (repeat it; or the Formats boxes on the
new-run form) adds stage 4: once every annals turn (and its sources) is
kept, each format is made from the annals as the run left them, by the
game's own brief, checks and move, in `4-formats/<kind>/<what>/`. **It does
not need stage 3:** without sources the briefs carry the base annals alone;
with them, the surviving sources come in as they do in the game. Formats
never feed the annals, the sources or each other. Built in:

- `story`: a short story of one entry told by someone who was there, in a
  style modelled on a known author of historical fiction (the game's
  `chronicleStories.ts`). The style and narrator are rolled as the game's
  first roll (`"options": { "roll": 0 }` on its brief step; `"style"` picks
  one outright). About: an entry (`story=annal:75`) or words that find one
  (`story=the crossing at Abrimu`).
- `story-draft-then-revise`: the same story, then a second call that rereads
  the brief and the draft as an editor and writes it again.
- `podcast`: a two-host episode on what the request names
  (`podcast="the Minoans in Egypt"`), from the subjects' meta-annals and one
  step out, cut to the game's budget (`chroniclePodcast.ts`).
- `article`: an encyclopedia article on a subject (`article=empire:e69`, or
  its name), in the register of a Wikipedia history article
  (`articleRequest`).

Left out, `about` is picked by the engine: the slice's empire, else the
empire with the most entries; for a story, the entry about it with the most
sources, links, people and events. The brief step writes what it picked and
why (`setup.md`, `material.md`: every entry and source offered, ✓ for those
within the budget).

A finished run takes formats too: `resume <run> --format story` (or "Add a
format" under stage 4 on the run's page) adds them to its `run.json`; its
annals steps are unchanged, so they cost nothing, and only the new format is
written. The brief transforms are `storyBrief`, `podcastBrief` and
`articleBrief`; `keepFormat` keeps any of them, its check is the game's own
(no game words, no numbers or years the annals don't have, nobody from
outside the material, references only to the material), and an llm step
with `"fixWith": "keepFormat"` gets one fix round. `formats.md` collects
every kept format as a reader sees it, and Compare shows each format of the
two runs side by side, lined up by kind and what it is about (so `story`
and `story-draft-then-revise` line up).

## The judge

Which of two runs told a turn's annals better, judged blind
(`src/judge.ts`): the judge sees the turn's two kept accounts as X and Y,
each with the brief its run was sent (an edited brief counts: when the two
runs' briefs differ, as after an edit or from a later turn whose ledger
carries each run's own earlier annals, the judge sees both and holds each
account to its own), and never which run, recipe or model wrote them.
"Copy judge prompt" beside each turn copies exactly what it is sent (system
prompt, then brief) in either order. A sources pass is judged on the sources
rubric (canon kept, critique answered, voices, tension, opens; of 50), and a
format on the formats rubric (faithful to the annals, the form done well,
voice, use of its material, for the reader; of 50), each piece with the
brief its run sent. It scores each on the annals rubric (grounded in the
record, annals register, causes through material detail, fresh, readable by
someone who knows nothing of the game: 1 to 10 each, of 50) and says which
it prefers.

- **Both orders.** Each turn is judged twice, A shown first, then B. A
  winner is named only when both orders prefer the same run and the score
  gap is wider than the noise band. Otherwise the turn is *noise* (the
  orders lean the same way, by less) or *split* (they disagree).
- **The noise band** is measured in every comparison: each account is
  scored twice, so the difference between its two totals is the judge's own
  noise. Until four accounts have been measured the band is at least the ±2
  of 50 measured on 9 Dec 2026.
- **Your marks** (1 to 5 per turn of a run) are the ground truth: the report
  says on how many of the turns you marked differently the judge agreed.
- **Cost.** One call per turn and order, only for turns whose text differs.
  The page shows the calls and prompt tokens before it runs; a verdict is
  kept while its brief is unchanged, so judging again costs only what
  changed. With `--writer manual` (the default) each brief is written and
  waits for a pasted `reply.md`; judging again reads it.
- **On disk:** `<runs>/compares/<A>--<B>/judge/`: `judge.md` and
  `judge.json`, and per turn and order (`turn-04/a-first/`) `system.md`,
  `brief.md`, `reply.md`, `verdict.json`, `metrics.json`, `step.json`.

## API settings per run

A run can choose how it calls the API (run.json's `api`): the model for every step, and for each step that calls Claude (`<recipe>/<step>`, e.g. `game/write` for Tell, `translate-scope-frame-tell/frame`, `story/write`, or `judge` for the blind judge with the run as A) its own model, effort (low, medium, high, xhigh, max) and reply budget. A step left alone runs as its recipe, else its brief, says, as in the game: Tell and arcs at low, Frame, sources and formats at medium; its model is the recipe step's `model`, else the run's, else `CHRONICLE_MODEL`.

On the page: New run's **Model per step** (open, under the recipes), and on a run's page **Fork or rerun with another model per step**; the run's bar and Compare's settings show them, and each llm step in a turn's chain shows the model and effort it ran with. On the command line: `--model <model>` and `--api game/write=high:48000` (repeatable) on run, rerun and fork; a step's model goes after `@`: `--api game/write=@claude-haiku-5-5`, `--api translate-scope-frame-tell/frame=medium@claude-sonnet-5-5`. To compare models on one step, fork a run once per model and judge the forks against it: each fork writes only the steps whose settings changed, and the judge's report shows cost next to score. A step whose settings differ from its own is keyed with them, so a fork or rerun at other settings writes those steps again instead of reusing a reply written at the old ones; a run without settings keys its steps as before.

## A budget per run

A run can have a budget: the most it spends on Claude, in dollars (run.json's `budget`, `budget.ts`). Before each new ask the run adds up what it has spent (the `usd` of its llm steps; replies reused from another run are free and count nothing). Once that reaches the budget it asks nothing more: the step waits with "Stopped: budget $X reached, spent $Y", the run's status is waiting, and ntfy says so once. A step already asked (its fix rounds included) or a batch already sent finishes, so a run can end a little over its budget; asks made together (a batch, Frames in parallel) are checked together, before any is sent. Resuming with a higher budget goes on from there.

The lab has a default budget per run, kept in `<runs>/settings.json`: `npm run lab -- budget 3` sets it, `budget off` clears it, `budget` alone shows it; on the page, the **Default budget per run** line on the runs page. It is copied into each new run when the run is made (run, rerun), so changing it changes no run that exists, and it is a limit per run, never a total over runs. A run that sets its own (`--budget 1.5`, or `--budget none` for no budget) keeps that; run.json's `budgetFrom` says which (`default` or `run`), and the run's page shows "spent $Y of $X (lab default)" or "(this run's)". `resume --budget` (the budget box beside Run on the run's page) gives the run a budget of its own from then on. The runs list shows what each run spent of its budget.

## The Options page

`#/options` (Options in the top bar) answers "what was done and what can be done" for every option, from the runs index, the recipes, the transforms' switches and the judge reports (`src/overview.ts`, `GET /api/options/overview`):

- **Suggested next** (at most 8, the cheapest first), each with its reason and a button: (a) a run one option away from a defaults run on its input, never judged against a run that isolates that option: judge it; (b) a judged pair that differs in two or more options: run each choosable one alone (New run prefilled); (c) a value judged only within the noise band: run it on the most-used input it hasn't run on; (d) a declared switch, then a recipe, never run: try it on the most-used input; (e) your marks and the judge disagree on a pair: mark one more turn. New run takes a prefill from a link (`#/prefill/<json>`: the input, recipes, step options, model).
- **One card per option**, by stage: its question, baseline, and every value (every recipe of its stage, the models, on/off for a switch), each with its runs and inputs and its judge record: summed over the judge reports between two runs on the same input that differ in this option and nothing else ("won 3–1 · 2 noise"). A value judged only against runs that also changed something else says "judged only with other changes". A switch a run lacks (its recipes don't use that transform) counts as off.
- **Your call** on a value, adopted or rejected with a note, kept in `<runs>/options.json` (`"<option>=<value>": { decision, note, at }`; also `npm run lab -- decide`). It is a chip on the value and changes no baseline: that stays a change to the code.
- **Coverage**: each value off its baseline that was run, and each declared switch, against the 8 inputs with the most runs: won, lost, within noise, run but not judged, mixed (run there only together with other changes), not run; each cell links to the comparison or to the input's group on the runs page (`#/input/<key>`).

## Step options

A code step's transform can declare switches (`options` in `src/transforms.ts`), each off unless turned on: `annalsBrief.unfolding` (write while it happens: no hindsight, what is under way has no known outcome), `annalsBrief.variety` (fresh words each time: the register asks for them, the brief ends with the phrases the annals so far have worn out, and the engine's "tracked" wording, which leaked into the annals as "no tracked people", is reworded; 13 Dec 2026), `frameBrief.noHindsight` (a belief is judged mistaken only from what was known when the action was taken), `frameBrief.onlyKnownThen` (Frame gets nothing from after the action), `frameBrief.standingBonds` (Frame gets what the relations fixed between the acting people and others in earlier periods, its "standing bonds", so the annals stop contradicting the relations: the one place the annals read them; a period's relations are written after its annals, so only earlier periods' are there; 13 Dec 2026) `relationsBrief.continuity` (each relations entry opens from its pair's last key fact, given as "the thread to pick up", and says what became of it), `witnessPlan.fewer`, `witnessPlan.more` and `witnessPlan.twoSides` (the witnesses' plan: six or fourteen accounts a period, and a second account from the other side of a big event) and `relationsBrief.leadUp` (the lead-up to the crisis: pairs from when their lands come near, a ladder of peace to friction and an incident, each crisis grown from it with a cause not used before in the run). A recipe step can turn one on (its `options`, as the -unfolding and -known-then recipes do), and a run can switch any of them, on or off, whatever its recipe says (run.json's `stepOptions`, `<transform>.<option>`): so one recipe compares with a switch on and off, and every chronicle change is an option of its own.

On the command line: `--option frameBrief.noHindsight` (on) or `--option frameBrief.noHindsight=off`, repeatable, on run, rerun and fork; a rerun or fork lays its own over the run's. An unknown transform or option is refused, with the ones there are. On the page: New run's **Step options** (and a run page's "Fork or rerun with other step options", ticked as the run has them), a checkbox for each switch of a transform the chosen recipes use, ticked as the recipe has it; only those you change are sent. The run's bar shows its step options, and a code step's `step.json` the options it ran with. Code steps run on every resume, so a switched brief comes out different, and the llm step reading it has another prompt: it is written again, with every step after it, and steps before it are reused.

## Training the computer player

The lab also trains the computer player of 7 Ages (`packages/seven-ages/src/ai`): it plays against itself with other
numbers than the ones it goes by (`ai/weights.ts`), and what earns more glory is kept. No Claude, no network. Lior,
27 Dec 2026: "a UX that allows to explore the progress as you go".

```bash
npm run train -- learn r1 --title "Which numbers matter" --shake horizon,unit,land --games 200
npm run train -- test r1-test --title "Round 1 against today's" --change unit=0.36,horizon=5
npm run train -- play --at-once 3     # plays what is missing; stop and start it whenever
npm run train -- show
npm run train -- decide r1-test --kept yes --text "…"
```

- A **learning round** shakes the chosen numbers up in every seat of every game, each by `--spread` up or down, and
  weighs them all against the glory each seat earned beside the others at its table. It also reads, from every
  empire at the start of every turn, what it had and what it was paid at the Harvests after: each empire counts as a
  game of its own. Both only propose.
  `--levels name=low:high,…` tries a number at two values of its own instead, such as a new rule off (0) and on (1):
  several rules are then judged by the same games. `show` also says what each did to battles and land.
  `--options maxEmpires=3,fromAge=2` plays with those room options; `fromAge` begins the games in a later age, for
  what the first one never shows, such as governments (`src/training/begin.ts`).
  In training nobody plays the turn out before placing markers, which takes ten times as long as the rest: a round
  that wants it names `rehearse`, in `--against` for every seat.
- A **test round** decides: the candidate against today's AI, on deals neither has played, each deal played six
  times so that both sit in every seat equally often. Deals are what the uncertainty is counted by. A change is kept
  when its 95% range stays above nothing.
- Games last `--turns` turns (12 unless said otherwise) and the AI knows it: like Lior's "3 ages can be treated as a full game".
  `--cut 8 --carry 3` stops them after turn 8 and counts three times the last Harvest on top, which orders the seats
  nearly as the whole game does for a fraction of the time. With the room option `endAfterTurn: 0` a game that is cut has no
  last turn to reckon with, as a full game. `--against name=number,…` starts from other numbers than today's.
- A round is a folder in `$AI_TRAINING_DIR` (`<runs>/.ai-training` unless set): `round.json`, and `games*.jsonl`, one
  line per game as it ends. A game is a function of its round and number, so nothing is lost when the program stops,
  and two machines can play one round (`--machine <name> --from <n> --to <n>`), their files put side by side.
- The page is **Computer player** (`#/training`), made for the phone too: what is being played, each round with its result and how sure it
  is, the AI's numbers and what training made of them, any game up close: the glory of its players turn by turn, and that of each of their empires on a graph of its own, with a table of each one's total glory and glory per turn. **What each action did to the glory**
  (`#/training/r1/5/mitanni/4`, `ui/GloryScreen.tsx`) opens for every game whose moves were kept: one empire at a time, a block per turn
  with what it did, what was done to it, and its place and glory in every category before and after, each change with who caused it. The page
  replays the game and asks the Harvest's own scoring after each move (`src/training/glory.ts`), so the numbers and the moment are certain; a cause the
  game's record doesn't name is marked "a guess". A turn in which an empire's chosen action came to nothing says what stopped it (a Heresy, its fall, a card).
  "Why the AI chose this" (`ui/WhyTurn.tsx`) says what it valued each action at, the runner-up,
  its goal if it tells one, and how it carried the action out; it reads what the AI noted as it played, saved with the game (`src/training/thoughts.ts`, `thoughts/<game>.json.gz` in the
  round's folder). For a game from before 29 December 2026, or a move without a note, the AI is asked again in the position it was in, with the seat's own numbers, and the answer
  is saved, so each move is worked out once (`npm run train -- reasons <round>` does a whole round ahead); it says so where the AI in this checkout would choose otherwise than the one that played, and such an answer is asked anew once the AI's code has changed. The board's Why reads the same. The land around the empire is drawn as the turn began and after it, both maps cut alike, what was won and lost outlined. Under a turn, "+ Another empire" puts the same turn of any other empire there, with its reasons, until it is removed. **Watch it on the board** (`/watch.html?round=r1&game=5`; with `&empire=Mitanni&turn=4` it opens on that empire's history from that turn) shows a game on the
  real 7 Ages board, replayed from the moves it kept, and one goes through it with the game's own What happened, Log and
  History map. Both only read the folder.

### Playing a seat against it

`src/training/seat.ts` lets somebody who isn't the computer player, such as
Claude, sit at a table of trained ones, a command at a time (its top lists
them). It prints only what that seat may see, tries moves on a copy with other
random numbers, and wants a reason for every move. The game is kept in the
folder it is given; beside it stands a round of its own (`claude-vs-ai`) for
`AI_TRAINING_DIR`, written again after every move. The Watch page shows such a
game with the names of its players, gives the seat's own reasons under "Why",
and takes in new moves by itself while the game is on.

## Metrics (always recorded)

- **Cost and time:** tokens in (with cache reads and writes) and out as the
  API reports them, dollars from the price table in `src/metrics.ts`, wall
  time, time to the first word, fix rounds. A pasted reply's tokens are
  counted from its text and marked `~`.
- **Checks, per step:** the parser's errors and problems, entries with game
  words, events told of the events in the step, words per entry, repeated
  6-word runs, duplicate lines, new names in the ledger (and, in the summary,
  names minted in earlier runs of the same game).
- **Brief:** tokens per section, so a long brief shows where its weight is.
