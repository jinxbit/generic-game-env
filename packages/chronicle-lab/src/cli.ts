#!/usr/bin/env node
// The chronicle lab's command line: `npm run lab -- <command>` from the repo
// root. See packages/chronicle-lab/README.md.
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { compareRuns } from './compare.ts'
import { loadEnv, runsDir } from './env.ts'
import { judgeDir, judgeMarkdown, judgePlan, runJudge } from './judge.ts'
import { addFormats, createRun, rerunRun, setRunBudget, writerFor, writerForRun } from './lab.ts'
import { money, parseBudget, readSettings, runSpent, setDefaultBudget } from './budget.ts'
import { listRecipes } from './recipe.ts'
import { decide } from './overview.ts'
import { executeRun, summaryMarkdown } from './run.ts'
import { findRun, forkRun, readText, rebuildIndex, runConfig, setMarks, turnKey } from './store.ts'
import { parseApiSetting, type ApiSettings } from './commands.ts'
import { parseStepOption } from './transforms.ts'
import type { Writer, WriterName } from './writers.ts'
import { importLocalGame, listLocalGames, localSupabase, pushRunToGame } from './localGames.ts'
import { readMoveReports, writeMoveReports } from './moveReports.ts'
import { wordingReport } from './wording.ts'
import { listenable } from './items.ts'
import { listenBook } from './listen.ts'

const HELP = `The chronicle lab: runs the 7 Ages chronicle pipeline from a game export, on your own machine.

  npm run lab -- run <export.json | sample> [--label <name>] [--slice <slice>]... [--recipe <name>] [--relations <name>] [--sources <name>] [--format <format>]... [--writer api|batch|manual|replay] [--from <run>] [--steps <n>] [--model <model>] [--api <step>=[<effort>][:<max tokens>][@<model>]]... [--option <transform>.<option>[=on|off]]... [--budget <usd>|none]
      Start a run: the engine story, then the annals turn by turn. "sample" = the recorded Ancient Citadel game.
      --recipe the chain of steps each turn runs (default: game, what the game runs); see "recipes"
      --relations a relations recipe (relations is the built-in one): after each turn's annals, one entry per
               pair of peoples that has met, laid over the annals and never read by them: the rolled bond
               between them (a means to an end, from what they prize and the era) in peace, the crisis
               that breaks it, the war, the aftermath. No relations without it.
      --sources a sources recipe (sources-game is what the game runs): after each turn's annals, every subject
               due a pass (one turn late) gets sources, as in the game. No sources without it.
      --format a format players read, made after all the annals (stage 4), from the base annals and the
               sources when the run has them: story | podcast | article (or a formats recipe of yours),
               optionally =<what it is about>: story=annal:75, podcast="the fall of Kush",
               article=empire:e69. Left out, the engine picks: the slice's empire, else the one with the
               most entries; for a story, the entry about it with the most sources and links. Repeat it.
      --slice  empire:<id>[,<id>] | kind:<event kind> | turns:<a>-<b> | events:<n>,<n>   (several narrow together)
      --writer api (Claude through the API; needs ANTHROPIC_API_KEY), batch (the same through the Message
               Batches API: half the price, each step waits for its batch, minutes usually, up to 24 hours;
               a run stopped while waiting finds its batch again on resume), manual (default: write the
               brief, wait for a pasted reply.md), replay (reuse the replies of the run named by --from)
      --steps  stop after this many turns (0 = the engine story only)
      --model  the model for every step (default: the game's, claude-opus-5-5); also on rerun and fork
      --api    one llm step's effort (low | medium | high | xhigh | max), reply budget and model:
               game/write=medium:48000, translate-scope-frame-tell/frame=high@claude-sonnet-5-5,
               judge=:12000 (the blind judge, this run as A), game/write=@claude-haiku-5-5.
               Left out, a step runs as its recipe or brief says, on the run's model. Also on rerun and
               fork; a step whose settings changed is written again. See them all on a run's page.
      --option a transform's switch, on (or =off) for this run whatever its recipe says:
               annalsBrief.unfolding (write while it happens), annalsBrief.variety (fresh words each time: no
               phrase the annals have worn out, listed in the brief; no "tracked people"), frameBrief.noHindsight (a belief is
               mistaken only from what was known then), frameBrief.onlyKnownThen (Frame gets nothing
               from after the action). Off unless the recipe turns it on. Repeat it. Also on rerun and
               fork, laid over the run's own; the step it switches and every step after it are written again.
               The runs page shows each as a column of its own (noHindsight: on) where a run changed it.
      --budget the most the run may spend on Claude, in dollars (--budget 5), or none; the lab's default
               (npm run lab -- budget) when left out. Before each new ask the run adds up what it has spent;
               at the budget it asks nothing more and waits ("Stopped: budget reached"); a step or batch
               already sent may finish and go over. Also on resume (a higher budget goes on) and rerun.
  npm run lab -- resume <run> [--writer ...] [--from <run>] [--format <format>]... [--budget <usd>|none]
      Continue a run: after pasting a reply, editing a reply.md, or adding a brief.override.md.
      --format adds a format to the run (its annals stay as they are; formats never change them).
  npm run lab -- rerun <run> [--writer manual|api|batch] [--recipe <name>] [--relations <name>] [--sources <name>] [--format <format>]... [--label <name>] [--model <model>] [--api ...]... [--option <transform>.<option>[=on|off]]... [--budget <usd>|none]
      Run the same game and slices again on the code as it is now (game log, engine story, every brief).
      A step whose brief comes out the same gets that run's reply back, free. From the first brief that
      changed, the writer writes: manual (default) stops there and says what it would cost; resume with
      --writer api (or batch) to have Claude write it and everything after it. Then compare the two runs.
      Another recipe on the same input: --recipe, --relations, --sources (none drops that stage), --option.
  npm run lab -- budget [<usd>|off]
      The default budget of new runs (kept in <runs>/settings.json): each new run gets it as its own
      unless it sets --budget; it is never a total shared by runs. Without a value: what it is now.
  npm run lab -- games
      The 7 Ages games on this machine's own Supabase (supabase start; refuses any other): id, turn, where
      their annals reach. A run can start from one: npm run lab -- run local:<game id> (its state as it is now).
  npm run lab -- reports [<folder>]
      The computer player's moves reported with "Bad move" in this machine's own games, a file each in
      <runs>/bad-moves/ (or <folder>): the position, the moves, the comment. A file already there is kept.
  npm run lab -- push <run> <game id>
      Write a run's kept annals into that local game, through the game's own annals action, from where the
      game's annals stop (a game with hidden information is refused). Open the game to read them there.
  npm run lab -- recipes
      The recipes you can run: the built-in ones, and your own in <runs>/recipes/.
  npm run lab -- fork <run> [--label <name>] [--model <model>] [--api <step>=[<effort>][:<max tokens>][@<model>]]... [--option <transform>.<option>[=on|off]]...
      Copy a run to edit it; resume the copy to re-run what follows your edit.
  npm run lab -- compare <run A> <run B>
      Write the two runs side by side to <runs>/compares/.
  npm run lab -- judge <run A> <run B> [--writer api|batch|manual] [--turn <n>]... [--model <model>]
      The blind judge: each turn's annals of A and B scored on the annals rubric (of 50), each sources pass
      on the sources rubric and each format on the formats rubric, twice with the order swapped. A winner only when both orders agree by more than the noise band. Writes
      <runs>/compares/<A>--<B>/judge/ (judge.md). manual (default) writes each brief and waits for a
      pasted reply.md; judge again to read it. A verdict is kept while its brief is unchanged.
  npm run lab -- list
      Every run, newest last.
  npm run lab -- check <run>
      The run's wording, checked by code from its annals (no AI, nothing written): phrases of four words or
      more that three entries or more share, entries that open alike, and the pipeline's own words
      ("tracked people"). Also on the run's page, as wording.md.
  npm run lab -- listen <run> [<file>]
      Write one of the run's texts (annals.md when left out; histories.md, formats.md, a step's result.md) as an
      .epub into <run>/listen/, to open in ElevenReader: ids, event numbers and checks left out, a chapter per period.
  npm run lab -- mark <run> [--star] [--unstar] [--hide] [--unhide] [--note <text>]
      (--hide moves the run to the runs page's collapsed Hidden section; it is kept)
  npm run lab -- mark <run> --turn <n> --mark <1-5> [--note <text>]
      (--turn also takes a pass's name: sources/turn-05/empire-e69, formats/story/picked)
      Your mark for one turn of a run (0 removes it): the judge's report says how often it agreed with you.
  npm run lab -- decide <option>=<value> adopted|rejected|clear [--note <text>]
      Your call on an option's value (opt:frameBrief.noHindsight=on, recipe=translate-scope-frame-tell),
      kept in <runs>/options.json and shown on the Options page. It changes no baseline: that is the code's.

Runs are kept in ${'${CHRONICLE_RUNS_DIR}'} (default: chronicle-runs beside the repo). A run name can be any unique part of its id.`

function parse(argv: string[]): { args: string[]; opts: Map<string, string[]> } {
  const args: string[] = []
  const opts = new Map<string, string[]>()
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (!a.startsWith('--')) {
      args.push(a)
      continue
    }
    const key = a.slice(2)
    const value = argv[i + 1] !== undefined && !argv[i + 1].startsWith('--') ? argv[++i] : 'true'
    opts.set(key, [...(opts.get(key) ?? []), value])
  }
  return { args, opts }
}

async function main(): Promise<void> {
  loadEnv()
  const { args, opts } = parse(process.argv.slice(2))
  const one = (k: string) => opts.get(k)?.at(-1)
  const runs = runsDir()
  const [command, ...rest] = args
  if (!command || command === 'help' || opts.has('help')) {
    console.log(HELP)
    return
  }
  if (command === 'games') {
    const games = await listLocalGames()
    if (!games.length) console.log('No 7 Ages games on the local Supabase.')
    for (const g of games) console.log(`${g.id}  ${g.name || g.code || ''}  ${g.status}, ${g.playMode}, turn ${g.turn ?? '-'}; annals through #${g.annalsThrough} of #${g.lastEvent} (${g.annals} entries)${g.hiddenInformation ? '; hidden information' : ''}`)
    return
  }
  if (command === 'reports') {
    const local = localSupabase()
    if (!local.ok) throw new Error(local.error)
    const written = writeMoveReports(await readMoveReports(local.client), rest[0] ?? join(runs, 'bad-moves'))
    if (!written.length) console.log('No moves have been reported on the local Supabase.')
    for (const { file, report, isNew } of written) {
      const playerId = report.player ?? report.moves[0].action.playerId
      const who = report.position.players.find((p) => p.id === playerId)?.displayName ?? playerId
      console.log(`${isNew ? 'new ' : '    '}${file}\n      ${report.best ? `best move (${report.best}), ` : ''}turn ${report.position.turn}, ${who}, ${report.moves.map((m) => m.action.type).join(' + ')}: ${report.comment || '(no comment)'}`)
    }
    return
  }
  if (command === 'push') {
    if (!rest[0] || !rest[1]) throw new Error('push needs a run and a local game id (npm run lab -- games).')
    const r = await pushRunToGame(join(runs, findRun(runs, rest[0])), rest[1])
    console.log(r.written.length ? `Wrote ${r.written.join(', ')}; the game's annals now reach #${r.annalsThrough}.` : 'Nothing to write.')
    for (const s of r.skipped) console.log(`Skipped ${s}.`)
    return
  }
  // --model and --api <recipe>/<step>=[<effort>][:<max tokens>][@<model>]: the run's own API settings (run, rerun, fork).
  const apiAsked = (): ApiSettings | undefined => (opts.has('api') || (one('model') && command !== 'judge') ? { ...(one('model') ? { model: one('model') } : {}), steps: Object.fromEntries((opts.get('api') ?? []).map(parseApiSetting)) } : undefined)
  // --option <transform>.<option>[=on|off]: the run's own switches for its transforms (run, rerun, fork); an unknown one is refused.
  const optionsAsked = (): Record<string, boolean> | undefined => (opts.has('option') ? Object.fromEntries(opts.get('option')!.map(parseStepOption)) : undefined)
  // --budget <usd>|none (run, rerun, resume): the run's own; left out, a new run gets the lab's default.
  const budgetAsked = parseBudget(one('budget'))
  if (command === 'budget') {
    if (rest[0] !== undefined) setDefaultBudget(runs, parseBudget(rest[0]) ?? null)
    const b = readSettings(runs).budget
    console.log(b !== undefined ? `New runs get a budget of ${money(b)} each (--budget on a run sets its own).` : 'New runs get no budget (npm run lab -- budget <usd> sets one).')
    return
  }
  if (command === 'run') {
    if (!rest[0]) throw new Error('run needs a game export file (from "Copy game export"), "sample", or local:<game id>.')
    const steps = one('steps')
    const file = rest[0].startsWith('local:') ? (await importLocalGame(runs, rest[0].slice(6))).file : rest[0]
    const config = createRun(runs, { file, label: one('label'), slices: opts.get('slice') ?? [], writer: (one('writer') ?? 'manual') as WriterName, from: one('from'), recipe: one('recipe'), relations: one('relations'), sources: one('sources'), formats: opts.get('format') ?? [], ...(steps !== undefined ? { steps: Number(steps) } : {}), ...(apiAsked() ? { api: apiAsked() } : {}), ...(optionsAsked() ? { stepOptions: optionsAsked() } : {}), ...(budgetAsked !== undefined ? { budget: budgetAsked } : {}) })
    console.log(`Run ${config.id} in ${runs}${config.budget !== undefined ? `, budget ${money(config.budget)}` : ''}`)
    await report(runs, config.id, writerForRun(runs, config))
    return
  }
  if (command === 'resume') {
    const id = findRun(runs, rest[0] ?? '')
    if (opts.has('format')) addFormats(runs, id, opts.get('format')!)
    const c = budgetAsked !== undefined ? setRunBudget(runs, id, budgetAsked) : runConfig(runs, id)
    if (c.budget !== undefined) console.log(`Budget ${money(c.budget)}${c.budgetFrom === 'default' ? ' (the lab default when it was made)' : ''}; spent so far ${money(runSpent(join(runs, id)))}.`)
    const name = (one('writer') ?? c.writer.name) as WriterName
    await report(runs, id, writerForRun(runs, c, name, one('from')))
    return
  }
  if (command === 'rerun') {
    const id = findRun(runs, rest[0] ?? '')
    const config = rerunRun(runs, id, { recipe: one('recipe'), relations: one('relations') === 'none' ? '' : one('relations'), sources: one('sources') === 'none' ? '' : one('sources'), ...(opts.has('format') ? { formats: opts.get('format') } : {}), label: one('label'), writer: one('writer') === 'api' || one('writer') === 'batch' ? one('writer') as 'api' | 'batch' : 'manual', ...(apiAsked() ? { api: apiAsked() } : {}), ...(optionsAsked() ? { stepOptions: optionsAsked() } : {}), ...(budgetAsked !== undefined ? { budget: budgetAsked } : {}) })
    console.log(`Run ${config.id} in ${runs}: ${id} again on the code as it is now, reusing its replies where a brief is unchanged.`)
    await report(runs, config.id, writerForRun(runs, config))
    console.log(`Compare: npm run lab -- compare ${id} ${config.id}`)
    return
  }
  if (command === 'recipes') {
    for (const r of listRecipes(runs)) console.log(`${r.name} (${r.stage ?? '?'}${r.builtIn ? '' : ', yours'}): ${r.description}\n    ${r.steps.join(' → ')}`)
    return
  }
  if (command === 'fork') {
    const id = findRun(runs, rest[0] ?? '')
    const child = forkRun(runs, id, one('label') ?? `${runConfig(runs, id).label} (fork)`, apiAsked(), optionsAsked())
    rebuildIndex(runs)
    console.log(`Forked ${id} as ${child}.\nEdit any reply.md (or add a brief.override.md) under ${join(runs, child)}, then: npm run lab -- resume ${child}`)
    return
  }
  if (command === 'compare') {
    const [a, b] = rest.map((r) => findRun(runs, r))
    if (!a || !b) throw new Error('compare needs two runs.')
    console.log(`Written ${compareRuns(runs, a, b).file}`)
    return
  }
  if (command === 'check') {
    if (!rest[0]) throw new Error('Which run? npm run lab -- check <run>')
    const id = findRun(runs, rest[0])
    console.log(wordingReport(runs, id) ?? `${id} has no annals yet.`)
    return
  }
  if (command === 'listen') {
    if (!rest[0]) throw new Error('Which run? npm run lab -- listen <run> [<file>]')
    const id = findRun(runs, rest[0])
    const path = rest[1] ?? 'annals.md'
    if (!listenable(path)) throw new Error(`${path} is not a text to listen to: give annals.md, storylines.md, histories.md, witnesses.md, relations.md, sources.md, formats.md or a step's result.md.`)
    const text = readText(join(runs, id, path))
    const book = text === null ? null : listenBook(runConfig(runs, id), path, text)
    if (!book) throw new Error(`${id} has nothing to listen to in ${path} yet.`)
    const file = join(runs, id, 'listen', book.name)
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, book.file)
    console.log(`Written ${file}\nOpen it in ElevenReader (the app, or https://elevenreader.io: upload a file).`)
    return
  }
  if (command === 'list') {
    const lines = rebuildIndex(runs)
    if (!lines.length) console.log(`No runs yet in ${runs}.`)
    for (const l of lines) console.log(`${l.starred ? '★' : ' '}${l.hidden ? ' (hidden)' : ''} ${l.id}  ${l.status}  ${l.slices.join(' ') || 'whole game'}  ${l.writer}  ${l.entries} entries  ${l.usd == null ? '' : `$${l.usd.toFixed(4)}`}  ${l.problems} problems${l.note ? `  — ${l.note}` : ''}`)
    return
  }
  if (command === 'judge') {
    const [a, b] = rest.map((r) => findRun(runs, r))
    if (!a || !b) throw new Error('judge needs two runs.')
    const name = one('writer') === 'api' || one('writer') === 'batch' ? (one('writer') as 'api' | 'batch') : 'manual'
    const plan = judgePlan(runs, a, b, opts.get('turn')?.map(turnKey))
    console.log(`${plan.turns} turns to judge, ${plan.calls} calls (both orders), about ${plan.tokens} prompt tokens; ${plan.todo} calls not judged yet (${plan.todoTokens} tokens).`)
    const report = await runJudge(runs, a, b, writerFor(name, undefined, runs), { only: opts.get('turn')?.map(turnKey), ...(one('model') ? { model: one('model') } : {}) })
    console.log('')
    console.log(judgeMarkdown(report).split('\n## Turn')[0])
    console.log(`In full: ${join(judgeDir(runs, a, b), 'judge.md')}`)
    return
  }
  if (command === 'mark') {
    const id = findRun(runs, rest[0] ?? '')
    if (opts.has('turn')) {
      const mark = one('mark')
      setMarks(runs, id, { turn: one('turn')!, ...(mark !== undefined ? { mark: Number(mark) } : {}), ...(one('note') !== undefined ? { note: one('note') } : {}) })
    } else setMarks(runs, id, { ...(opts.has('star') ? { starred: true } : opts.has('unstar') ? { starred: false } : {}), ...(opts.has('hide') ? { hidden: true } : opts.has('unhide') ? { hidden: false } : {}), ...(one('note') !== undefined ? { note: one('note') } : {}) })
    console.log(`Marked ${id}.`)
    return
  }
  if (command === 'decide') {
    if (!rest[0] || !rest[1]) throw new Error('decide needs <option>=<value> and adopted, rejected or clear.')
    decide(runs, rest[0], rest[1] as 'adopted' | 'rejected' | 'clear', one('note'))
    console.log(rest[1] === 'clear' ? `Cleared your call on ${rest[0]}.` : `${rest[0]}: ${rest[1]}.`)
    return
  }
  throw new Error(`Unknown command "${command}". Try: npm run lab -- help`)
}

async function report(runs: string, id: string, writer: Writer): Promise<void> {
  const summary = await executeRun(runs, id, writer)
  rebuildIndex(runs)
  console.log('')
  console.log(summaryMarkdown(runConfig(runs, id).label, summary))
  console.log(`Summary: ${join(runs, id, 'summary.md')}`)
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error))
  process.exit(1)
})
