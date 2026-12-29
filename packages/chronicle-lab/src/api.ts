// The workbench page's server side: a small JSON API over the runs folder,
// served by the page's Vite dev server on localhost only (vite.config.ts).
// It does what the command line does (start, resume, fork, mark, compare, judge)
// and reads and saves a run's files, so everything the page shows is still
// a file you can open in an editor, and the page adds nothing a run needs.
//
// Only these files can be written through it: inside a step folder of a
// run, reply.md (a pasted or edited reply), brief.override.md (an edited
// prompt) and output.override.md (an edited code step output); a run's own
// recipe.json and recipe.sources.json (checked first; a run's formats keep their recipes in recipe.formats.json); and your own recipes, into <runs>/recipes, each
// checked first the way a run would check it. Every path is resolved inside the run's folder first.
// Runs that call a writer go to a job: the page polls the job for its log
// lines until it ends.
import type { IncomingMessage, ServerResponse } from 'node:http'
import { existsSync, readdirSync, rmSync, statSync } from 'node:fs'
import { join, resolve, sep } from 'node:path'
import { compareData } from './compare.ts'
import { loadEnv, model, runsDir } from './env.ts'
import { allOptionDefs, decide, optionsOverview } from './overview.ts'
import { briefOrigins } from './origins.ts'
import { judgePrompts, runJudge } from './judge.ts'
import { addFormats, createRun, rerunRun, SAMPLE_GAME, setRunBudget, writerFor, writerForRun, type NewRun } from './lab.ts'
import { parseBudget, readSettings, runSpent, setDefaultBudget } from './budget.ts'
import { checkRecipe, GAME_RECIPE, listRecipes, loadRecipe, recipeView, saveRecipe, type Recipe } from './recipe.ts'
import type { ApiSettings } from './commands.ts'
import { declaredOptions, TRANSFORMS } from './transforms.ts'
import { executeRun, subfolders, type ChainStep, type RunSummary, type StepRecord } from './run.ts'
import { findRun, forkRun, readJson, readMarks, readText, rebuildIndex, runConfig, setMarks, turnKey, writeJson, writeText, type Marks } from './store.ts'
import { stoppable, type WriterName } from './writers.ts'
import { importLocalGame, listLocalGames, pushRunToGame } from './localGames.ts'
import { ADVICE_FILE, ADVICE_SETTINGS, ADVICE_THINKING_FILE, adviceView, keepAdvice } from './modelAdvice.ts'
import { stepReasoning, type StepReasoning } from './reasoning.ts'
import { apiWriter, batchWriter, checkBatches } from './writers.ts'
import { batchLink, batchList, NTFY_TOPIC } from './batchLog.ts'
import { WORDING_FILE, wordingReport } from './wording.ts'
import { listenable } from './items.ts'
import { listenBook } from './listen.ts'
import { keepThoughts, readThoughts, type KeptThought } from './training/thoughts.ts'
import { trainingGame, trainingGames, trainingView } from './training/view.ts'

/** A run going (or the judge: `run` is `<a>--<b>`). */
/** A run or judge working in the page's server; `stopping`: asked to stop before its next step that calls Claude. */
export interface Job { id: string; run: string; lines: string[]; done: boolean; error?: string; status?: RunSummary['status']; stopping?: boolean }

export interface RunView {
  config: ReturnType<typeof runConfig>
  summary: RunSummary | null
  marks: Marks
  /** The passes (one per turn), each with its chain of steps and their files. */
  /** `changed`: saved since it ran (Run redoes it); `stale`: changed, or after a changed step. */
  steps: PassView[]
  /** The relations passes (`2-relations/turn-05`), one per turn, laid over the annals. */
  relations: PassView[]
  /** Stage 3: the sources passes (`3-sources/turn-05/empire-e69`), in the order they ran. */
  sources: PassView[]
  /** Stage 4: the formats (`4-formats/story/picked`), in the order the run asks for them. */
  formats: PassView[]
  files: string[]
  /** What the run has spent on Claude (budget.ts); its budget is in `config`. */
  spent: number
}

/** A pass as the page shows it: its record, files, and each step with its files and whether Run would redo it. */
/** `actor`: the empire whose action a pass of the framed recipe tells (from its action step), for the run screen's list. */
/** `reasoning` (an llm step's): the run its reasoning summary was copied from, or why it has none (reasoning.ts). */
export type PassView = Omit<StepRecord, 'chain'> & { files: string[]; stale?: boolean; actor?: string; chain: (ChainStep & { files: string[]; changed?: boolean; stale?: boolean; reasoning?: StepReasoning })[] }

// model-advice.md: Claude's view of which model fits the step (modelAdvice.ts), pasted when asked in a chat; no run reads it.
// (Its reasoning, model-advice.thinking.md, is kept only when it was asked through the API, and is not editable.)
const EDITABLE = new Set(['reply.md', 'brief.override.md', 'output.override.md', ADVICE_FILE])

/** A path inside the run's folder, or an error. */
export function inside(runs: string, id: string, path: string): string {
  const root = resolve(runs, id)
  const file = resolve(root, path)
  if (file !== root && !file.startsWith(root + sep)) throw new HttpError(400, 'That path is outside the run.')
  return file
}

class HttpError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

/** An answer that is a file to save, not JSON. */
export class Download {
  name: string
  type: string
  file: Buffer
  constructor(name: string, type: string, file: Buffer) {
    this.name = name
    this.type = type
    this.file = file
  }
}

function filesOf(dir: string): string[] {
  if (!existsSync(dir)) return []
  return readdirSync(dir).filter((f) => statSync(join(dir, f)).isFile()).sort()
}

export function runView(runs: string, id: string): RunView {
  const config = runConfig(runs, id)
  const summary = readJson<RunSummary>(join(runs, id, 'summary.json'))
  const marks = readMarks(runs, id)
  const dir = join(runs, id, '2-annals')
  const recorded = new Map((summary?.steps ?? []).map((s) => [s.step, s]))
  // What Run would redo: a step whose reply or override was saved after it last ran is `changed`;
  // it and every step after it (in its turn and the later ones) are `stale`. An edited run recipe
  // makes every step stale.
  const ranAt = (file: string) => Date.parse(readJson<{ at?: string }>(file)?.at ?? '') || 0
  const newer = (file: string, than: number) => existsSync(file) && statSync(file).mtimeMs > than + 500
  let stale = newer(join(runs, id, 'recipe.json'), Date.parse(summary?.steps.at(-1)?.at ?? '') || Infinity)
  const passView = (step: string, turn: number): PassView => {
    const pdir = join(runs, id, step)
    const record = readJson<StepRecord>(join(pdir, 'pass.json')) ?? recorded.get(step) ?? readJson<StepRecord>(join(pdir, 'step.json'))
    const base: StepRecord = record ?? { step, turn, through: 0, status: 'waiting', briefHash: '', briefTokens: 0, metrics: null, checks: null, at: '' }
    // A run made before recipes kept a pass in one folder: shown as one step.
    const raw = base.chain?.length ? base.chain : [{ name: 'turn', kind: 'llm' as const, folder: '', status: base.status }]
    const chain = raw.map((c) => {
      const sdir = join(pdir, c.folder)
      const at = ranAt(join(sdir, c.folder ? 'step.json' : 'pass.json'))
      const changed = c.status !== 'not run' && ['reply.md', 'brief.override.md', 'output.override.md'].some((f) => newer(join(sdir, f), at))
      if (changed) stale = true
      return { ...c, files: filesOf(sdir), ...(changed ? { changed: true } : {}), ...(stale ? { stale: true } : {}), ...(c.kind === 'llm' ? { reasoning: stepReasoning(sdir, config.writer.reuse) } : {}) }
    })
    const actionStep = chain.find((c) => c.files.includes('action.json') && c.files.includes('output.md'))
    const actor = actionStep ? /^# The action: (.+?), period \d+/m.exec(readText(join(pdir, actionStep.folder, 'output.md')) ?? '')?.[1] : undefined
    return { ...base, files: filesOf(pdir), chain, ...(actor ? { actor } : {}), ...(chain.some((c) => c.stale) ? { stale: true } : {}) }
  }
  // In the order they were told: by turn, then by how far each reaches (a framed turn has one pass per empire action, named by the empire, not in order).
  const through = (name: string) => readJson<{ through?: number }>(join(dir, name, 'pass.json'))?.through ?? Infinity
  const steps = subfolders(dir).sort((a, b) => Number(/turn-(\d+)/.exec(a)?.[1] ?? 0) - Number(/turn-(\d+)/.exec(b)?.[1] ?? 0) || through(a) - through(b) || a.localeCompare(b)).map((name) => passView(`2-annals/${name}`, Number(/turn-(\d+)/.exec(name)?.[1] ?? 0)))
  // The relations passes: stale when changed, after an edited relations recipe, or after a stale annals turn at or before theirs.
  const staleTurn = Math.min(...steps.filter((s) => s.stale).map((s) => s.turn))
  stale = newer(join(runs, id, 'recipe.relations.json'), Date.parse(summary?.relationPasses?.at(-1)?.at ?? '') || Infinity)
  const relations = subfolders(join(runs, id, '2-relations')).map((t) => {
    const turn = Number(t.replace(/\D/g, '')) || 0
    if (turn >= staleTurn) stale = true
    return passView(`2-relations/${t}`, turn)
  })
  // The sources passes: stale when changed, after a changed sources pass, after an edited sources recipe,
  // or after a stale annals turn at or before theirs (the annals never read the sources, so not the other way).
  stale = newer(join(runs, id, 'recipe.sources.json'), Date.parse(summary?.sourcePasses?.at(-1)?.at ?? '') || Infinity)
  const sdir = join(runs, id, '3-sources')
  const sources = subfolders(sdir).flatMap((t) => subfolders(join(sdir, t)).map((x) => ({ step: `3-sources/${t}/${x}`, turn: Number(t.replace(/\D/g, '')) || 0 })))
    .map((p) => ({ ...p, at: Date.parse(readJson<StepRecord>(join(runs, id, p.step, 'pass.json'))?.at ?? '') || 0 }))
    .sort((a, b) => a.at - b.at)
    .map((p) => {
      if (p.turn >= staleTurn) stale = true
      return passView(p.step, p.turn)
    })
  // The formats: read the annals and sources, so stale after any stale pass of either, or after their recipes were edited.
  stale = stale || steps.some((x) => x.stale) || newer(join(runs, id, 'recipe.formats.json'), Date.parse(summary?.formatPasses?.at(-1)?.at ?? '') || Infinity)
  const fdir = join(runs, id, '4-formats')
  const asked = (config.formats ?? []).map((f) => f.recipe)
  const formats = subfolders(fdir).flatMap((k) => subfolders(join(fdir, k)).map((x) => `4-formats/${k}/${x}`))
    .map((step) => ({ step, rec: readJson<StepRecord>(join(runs, id, step, 'pass.json')) }))
    .sort((a, b) => asked.indexOf(a.rec?.recipe ?? '') - asked.indexOf(b.rec?.recipe ?? '') || a.step.localeCompare(b.step))
    .map((p) => passView(p.step, p.rec?.turn ?? 0))
  const files = ['', '0-game', '1-story'].flatMap((d) => filesOf(join(runs, id, d)).map((f) => (d ? `${d}/${f}` : f)))
  // A witnesses run: each period's plan (plan.md to read, plan.json to edit) and each history's skeleton and material.
  const wdir = join(runs, id, '2-witnesses')
  for (const t of subfolders(wdir).filter((t) => t.startsWith('turn-'))) for (const f of ['plan.md', 'plan.json', 'names.md']) if (existsSync(join(wdir, t, f))) files.push(`2-witnesses/${t}/${f}`)
  for (const c of subfolders(join(wdir, 'compile'))) for (const f of ['skeleton.md', 'material.json', 'result.json']) if (existsSync(join(wdir, 'compile', c, f))) files.push(`2-witnesses/compile/${c}/${f}`)
  // The wording report is made when asked, from annals.md (wording.ts): every run has one, also an older one.
  if (files.includes('annals.md')) files.push(WORDING_FILE)
  return { config, summary, marks, steps, relations, sources, formats, files, spent: runSpent(join(runs, id)) }
}

/**
 * Saves an edited reply, prompt or code step output (an empty override is
 * removed: back to what the engine made), or the run's own recipe.json,
 * checked the way a run checks a recipe.
 */
export function saveFile(runs: string, id: string, path: string, text: string): void {
  const file = inside(runs, id, path)
  if (path === 'recipe.json' || path === 'recipe.sources.json' || path === 'recipe.relations.json') {
    let recipe: Recipe
    try {
      recipe = JSON.parse(text) as Recipe
      checkRecipe(recipe)
      const stage = path === 'recipe.json' ? 'annals' : path === 'recipe.relations.json' ? 'relations' : 'sources'
      if (recipe.stage !== stage) throw new Error(`${path} holds a ${stage} recipe.`)
    } catch (e) {
      throw new HttpError(400, e instanceof Error ? e.message : String(e))
    }
    writeJson(file, recipe)
    return
  }
  const name = path.split('/').pop() ?? ''
  // A witnesses period's plan: yours to edit (witnesses.ts resolvePlan keeps it), if it still reads as JSON.
  if (/^2-witnesses\/turn-\d+\/plan\.json$/.test(path)) {
    try {
      JSON.parse(text)
    } catch (e) {
      throw new HttpError(400, `plan.json must stay JSON: ${e instanceof Error ? e.message : String(e)}`)
    }
    writeText(file, text)
    return
  }
  if (!EDITABLE.has(name) || !/^(2-annals|2-relations|2-witnesses|3-sources|4-formats)\//.test(path)) throw new HttpError(400, "Only a step's reply.md, brief.override.md, output.override.md or model-advice.md, or the run's recipe.json or recipe.sources.json, can be edited here.")
  if (name.endsWith('.override.md') && !text.trim()) rmSync(file, { force: true })
  else writeText(file, text)
  // A pasted advice has no reasoning: the one kept for an earlier answer goes.
  if (name === ADVICE_FILE) rmSync(join(file, '..', ADVICE_THINKING_FILE), { force: true })
}

/**
 * The API. The page's server loads this module afresh whenever the lab's or
 * the stages' code changes (so a run always uses the code on disk) and
 * passes the same `jobs` map each time, so running jobs survive a reload.
 */
export function createApi(options: { runs?: string; jobs?: Map<string, Job> } = {}) {
  loadEnv()
  const runs = options.runs ?? runsDir()
  const jobs = options.jobs ?? new Map<string, Job>()

  function start(run: string, writer?: WriterName, from?: string): Job {
    const running = [...jobs.values()].find((j) => j.run === run && !j.done)
    if (running) return running
    const job: Job = { id: String(jobs.size + 1), run, lines: [], done: false }
    jobs.set(job.id, job)
    void (async () => {
      try {
        const summary = await executeRun(runs, run, stoppable(writerForRun(runs, runConfig(runs, run), writer, from), () => !!job.stopping), (line) => job.lines.push(line))
        job.status = summary.status
      } catch (e) {
        job.error = e instanceof Error ? e.message : String(e)
      } finally {
        rebuildIndex(runs)
        job.done = true
      }
    })()
    return job
  }

  function judge(a: string, b: string, writer: 'api' | 'batch' | 'manual', only?: string[]): Job {
    const key = `${a}--${b}`
    const running = [...jobs.values()].find((j) => j.run === key && !j.done)
    if (running) return running
    const job: Job = { id: String(jobs.size + 1), run: key, lines: [], done: false }
    jobs.set(job.id, job)
    void (async () => {
      try {
        const report = await runJudge(runs, a, b, stoppable(writerFor(writer, undefined, runs, undefined, { run: a, label: `judge ${a} vs ${b}` }), () => !!job.stopping), { ...(only?.length ? { only } : {}) }, (line) => job.lines.push(line))
        job.status = report.turns.some((t) => t.orders.some((o) => o.status === 'waiting')) ? 'waiting' : report.turns.some((t) => t.orders.some((o) => o.status === 'failed')) ? 'failed' : 'done'
      } catch (e) {
        job.error = e instanceof Error ? e.message : String(e)
      } finally {
        job.done = true
      }
    })()
    return job
  }

  async function route(method: string, url: URL, body: () => Promise<unknown>): Promise<unknown> {
    const parts = url.pathname.replace(/^\/api\/?/, '').split('/').filter(Boolean).map(decodeURIComponent)
    const [head, id, sub] = parts
    if (head === 'recipes' && !id) return listRecipes(runs)
    if (head === 'recipes' && method === 'GET') return recipeView(runs, id)
    if (head === 'recipes' && method === 'PUT') {
      const { recipe } = (await body()) as { recipe: Omit<Recipe, 'name'> }
      try {
        return { recipe: saveRecipe(runs, id, recipe) }
      } catch (e) {
        throw new HttpError(400, e instanceof Error ? e.message : String(e))
      }
    }
    // The games on this machine's own Supabase (localGames.ts): list, start a run from one, write a run's annals into one.
    // What the AI weighed at each move of a game: read, and one that the page had to work out handed in.
    if (head === 'training' && parts[3] === 'thoughts') {
      if (method === 'GET') return readThoughts(id, Number(sub), url.searchParams.get('at') ?? '')
      const { at, index, thought } = ((await body()) ?? {}) as { at: string; index: number; thought: KeptThought }
      keepThoughts(id, Number(sub), at, { [index]: thought })
      return { ok: true }
    }
    if (head === 'training' && method === 'GET') return !id ? trainingView() : sub === undefined ? trainingGames(id) : trainingGame(id, Number(sub))
    if (head === 'local-games' && method === 'GET') return listLocalGames()
    if (head === 'local-games' && id && sub === 'push' && method === 'POST') {
      const { run } = ((await body()) ?? {}) as { run?: string }
      if (!run) throw new HttpError(400, 'Which run?')
      return pushRunToGame(join(runs, findRun(runs, run)), id)
    }
    if (head === 'transforms') return Object.values(TRANSFORMS).map((t) => ({ name: t.name, description: t.description, stage: t.stage, keeps: Boolean(t.keeps), checks: Boolean(t.check) }))
    // The lab's default budget per new run (budget.ts): PUT { budget: <usd> | null }.
    if (head === 'settings' && method === 'PUT') {
      const { budget } = ((await body()) ?? {}) as { budget?: number | string | null }
      try {
        setDefaultBudget(runs, parseBudget(budget) ?? null)
      } catch (e) {
        throw new HttpError(400, e instanceof Error ? e.message : String(e))
      }
    }
    if (head === 'settings') return { runsDir: runs, hasKey: Boolean(process.env.ANTHROPIC_API_KEY), model: model(), sample: SAMPLE_GAME, ...(readSettings(runs).budget !== undefined ? { budget: readSettings(runs).budget } : {}) }
    // A page opened again (or reloaded) while its run or judge is still going finds that job here, its log so far included, and polls it on (Lior, 11 Dec 2026: the log vanished on leaving the page).
    // The llm steps a run of these recipes calls Claude in, each with the effort and budget it has when the run leaves it alone (its recipe's, else "as the brief says"), for the API settings on the page.
    if (head === 'api-steps' && method === 'GET') {
      const names = [url.searchParams.get('recipe') || GAME_RECIPE, url.searchParams.get('relations'), url.searchParams.get('sources'), ...(url.searchParams.get('formats') ?? '').split(',')].filter((n): n is string => Boolean(n))
      const out: { key: string; recipe: string; step: string; stage: string; model?: string; effort?: string; maxTokens?: number }[] = []
      for (const name of [...new Set(names)]) {
        const recipe = loadRecipe(runs, name)
        for (const s of recipe.steps) if (s.kind === 'llm') out.push({ key: `${recipe.name}/${s.name}`, recipe: recipe.name, step: s.name, stage: recipe.stage ?? 'annals', ...(s.model ? { model: s.model } : {}), ...(s.effort ? { effort: s.effort } : {}), ...(s.maxTokens ? { maxTokens: s.maxTokens } : {}) })
      }
      out.push({ key: 'judge', recipe: 'judge', step: 'judge', stage: 'judge', effort: 'medium', maxTokens: 8000 })
      return { model: model(), steps: out }
    }
    // Every batch the lab sent (batchLog.ts); POST check: ask the API about the ones no run is polling.
    // Each batch with a link to where its answer landed, or why there is none yet (batchLog.ts).
    const batchRows = () => batchList(join(runs, '.batches')).map((r) => ({ ...r, ...batchLink(r, runs) }))
    if (head === 'batches' && !id && method === 'GET') return { rows: batchRows(), topic: NTFY_TOPIC }
    if (head === 'batches' && id === 'check' && method === 'POST') {
      try {
        const r = await checkBatches(join(runs, '.batches'))
        return { ...r, rows: batchRows(), topic: NTFY_TOPIC }
      } catch (e) {
        throw new HttpError(400, e instanceof Error ? e.message : String(e))
      }
    }
    if (head === 'jobs' && !id && method === 'GET') {
      const run = url.searchParams.get('run')
      const a = url.searchParams.get('a')
      const b = url.searchParams.get('b')
      const key = run ? findRun(runs, run) : a && b ? `${findRun(runs, a)}--${findRun(runs, b)}` : null
      if (!key) throw new HttpError(400, 'Which run, or which two runs?')
      const mine = [...jobs.values()].filter((j) => j.run === key)
      return mine.find((j) => !j.done) ?? null
    }
    if (head === 'jobs' && id) {
      const job = jobs.get(id)
      if (!job) throw new HttpError(404, 'No such job.')
      // Stop: the step under way finishes, the next one that calls Claude waits (stoppable).
      if (sub === 'stop' && method === 'POST') {
        if (!job.done && !job.stopping) {
          job.stopping = true
          job.lines.push('Stopping: the step under way finishes, then the run waits. Resume to go on.')
        }
      }
      return job
    }
    if (head === 'judge' && method === 'POST') {
      const { a, b, writer, turns } = (await body()) as { a: string; b: string; writer?: 'api' | 'batch' | 'manual'; turns?: string[] }
      return judge(findRun(runs, a), findRun(runs, b), writer === 'api' || writer === 'batch' ? writer : 'manual', turns?.map(turnKey))
    }
    if (head === 'judge-prompt' && method === 'GET') {
      // What the judge is sent for one pass, each order, for the page's "Copy judge prompt".
      const a = url.searchParams.get('a')
      const b = url.searchParams.get('b')
      const pass = url.searchParams.get('pass') ?? ''
      if (!a || !b || !pass) throw new HttpError(400, 'The judge prompt needs two runs and a pass.')
      const ra = findRun(runs, a)
      inside(runs, ra, pass)
      const { briefsDiffer, prompts } = judgePrompts(runs, ra, findRun(runs, b), pass)
      return { briefsDiffer, prompts }
    }
    // The fixed options, then each transform's declared switch as an option of its own (opt:<transform>.<name>, off by default).
    // The Options page (overview.ts): every option's values, runs, isolated judge record, your decisions, coverage and what to do next.
    if (head === 'options' && id === 'overview' && method === 'GET') return optionsOverview(runs)
    if (head === 'options' && id === 'decide' && method === 'POST') {
      const { value, decision, note } = ((await body()) ?? {}) as { value?: string; decision?: 'adopted' | 'rejected' | 'clear'; note?: string }
      try {
        return decide(runs, value ?? '', decision ?? 'clear', note)
      } catch (e) {
        throw new HttpError(400, e instanceof Error ? e.message : String(e))
      }
    }
    if (head === 'options' && !id && method === 'GET') return { defs: allOptionDefs() }
    // The switches a run of these recipes can turn (New run's step options): each declared option whose transform a code step of them uses, and whether a step of them already turns it on.
    if (head === 'step-options' && method === 'GET') {
      const names = [url.searchParams.get('recipe') || GAME_RECIPE, url.searchParams.get('relations'), url.searchParams.get('sources')].filter((n): n is string => Boolean(n))
      const steps = [...new Set(names)].flatMap((n) => loadRecipe(runs, n).steps).filter((s) => s.kind === 'code')
      return declaredOptions().flatMap((d) => {
        const using = steps.filter((s) => s.use === d.transform)
        return using.length ? [{ key: d.key, transform: d.transform, name: d.name, label: d.label, question: d.question, inRecipe: using.some((s) => Boolean(s.options?.[d.name])) }] : []
      })
    }
    if (head === 'compare') {
      const a = url.searchParams.get('a')
      const b = url.searchParams.get('b')
      if (!a || !b) throw new HttpError(400, 'Compare needs two runs.')
      return compareData(runs, findRun(runs, a), findRun(runs, b))
    }
    if (head !== 'runs') throw new HttpError(404, 'Unknown address.')
    if (!id) {
      if (method === 'GET') return rebuildIndex(runs)
      if (method === 'POST') {
        const r = (await body()) as NewRun & { budget?: number | string | null }
        try {
          r.budget = parseBudget(r.budget)
        } catch (e) {
          throw new HttpError(400, e instanceof Error ? e.message : String(e))
        }
        // local:<game id>: the local game's state as it is now (localGames.ts).
        if (r.file?.startsWith('local:')) r.file = (await importLocalGame(runs, r.file.slice(6))).file
        const config = createRun(runs, r)
        rebuildIndex(runs)
        return { config, job: start(config.id) }
      }
    }
    const run = findRun(runs, id)
    if (!sub && method === 'GET') return runView(runs, run)
    if (sub === 'file') {
      const path = url.searchParams.get('path') ?? ''
      if (method === 'GET') return { path, text: path === WORDING_FILE ? wordingReport(runs, run) : readText(inside(runs, run, path)) }
      if (method === 'PUT') {
        const { text } = (await body()) as { text: string }
        saveFile(runs, run, path, text)
        return { ok: true }
      }
    }
    // One of the run's texts as an ebook for ElevenReader (listen.ts); nothing is written or sent anywhere.
    if (sub === 'listen' && method === 'GET') {
      const path = url.searchParams.get('path') ?? ''
      const file = inside(runs, run, path)
      if (!listenable(path)) throw new HttpError(400, 'Only the texts a run wrote can be listened to: its whole files, and a step\'s result.md.')
      const text = readText(file)
      const book = text === null ? null : listenBook(runConfig(runs, run), path, text)
      if (!book) throw new HttpError(404, 'Nothing to listen to in that file yet.')
      return new Download(book.name, 'application/epub+zip', book.file)
    }
    if (sub === 'origins' && method === 'GET') {
      const step = url.searchParams.get('step') ?? ''
      inside(runs, run, step)
      return briefOrigins(runs, run, step, runView(runs, run).steps.map((s) => s.step))
    }
    // Which model fits one llm step's brief (modelAdvice.ts): the prompt to copy (GET), or asked through the
    // Batches API (the default, half price) or directly (POST), as a job the page polls; the answer is kept as model-advice.md.
    if (sub === 'model-advice') {
      const params = method === 'GET' ? { pass: url.searchParams.get('pass') ?? '', folder: url.searchParams.get('folder') ?? '' } : (((await body()) ?? {}) as { pass?: string; folder?: string; writer?: string })
      const pass = params.pass ?? ''
      const folder = params.folder ?? ''
      if (!/^(2-annals|2-relations|3-sources|4-formats)\//.test(pass)) throw new HttpError(400, 'Which step?')
      const sdir = inside(runs, run, folder ? `${pass}/${folder}` : pass)
      const key = `${run}#advice:${pass}/${folder}`
      const asking = () => [...jobs.values()].find((j) => j.run === key && !j.done && !j.stopping) ?? null
      let view: ReturnType<typeof adviceView>
      try {
        view = adviceView(runs, run, pass, folder)
      } catch (e) {
        throw new HttpError(400, e instanceof Error ? e.message : String(e))
      }
      if (method === 'GET') return { ...view, job: asking() }
      if (method === 'POST') {
        const writerName = (params as { writer?: string }).writer === 'api' ? 'api' : 'batch'
        // Asked directly while a batch is waited on (Lior, 12 Dec 2026: change from batch to direct): the batch's wait stops, and the direct answer drops the batch.
        const running = asking()
        if (running && writerName === 'batch') return { ...view, job: running }
        if (running) {
          running.stopping = true
          running.lines.push('Asked directly instead: this batch is dropped.')
        }
        const writer = writerName === 'api' ? apiWriter(undefined, { batches: join(runs, '.batches') }) : batchWriter(join(runs, '.batches'), { run, label: `${runConfig(runs, run).label} · model advice` })
        const job: Job = { id: String(jobs.size + 1), run: key, lines: [`Asking ${ADVICE_SETTINGS.model} ${writerName === 'api' ? 'directly' : 'through the Batches API'}.`], done: false }
        jobs.set(job.id, job)
        void (async () => {
          try {
            const answer = await writer.write({ system: view.system, prompt: view.prompt, ...ADVICE_SETTINGS }, `${pass}/${folder}`, (line) => job.lines.push(line), () => !!job.stopping)
            // Stopped, or asked directly instead: whatever this ask got is dropped.
            if (job.stopping) {
              job.status = 'waiting'
              job.lines.push(answer.kind === 'reply' ? 'Its answer came, and is dropped.' : 'Stopped.')
              return
            }
            if (answer.kind !== 'reply') throw new Error(answer.why)
            keepAdvice(sdir, answer.reply, answer.thinking)
            job.lines.push(`Answered${answer.metrics.usd != null ? ` for $${answer.metrics.usd.toFixed(4)}` : ''}.`)
            job.status = 'done'
          } catch (e) {
            job.error = e instanceof Error ? e.message : String(e)
          } finally {
            job.done = true
          }
        })()
        return { ...view, job }
      }
    }
    if (sub === 'fork' && method === 'POST') {
      const { label, api, stepOptions } = ((await body()) ?? {}) as { label?: string; api?: ApiSettings; stepOptions?: Record<string, boolean> }
      const child = forkRun(runs, run, label?.trim() || `${runConfig(runs, run).label} (fork)`, api, stepOptions)
      rebuildIndex(runs)
      return { id: child }
    }
    if (sub === 'rerun' && method === 'POST') {
      const { recipe, relations, sources, formats, label, writer, api, stepOptions, budget } = ((await body()) ?? {}) as { recipe?: string; relations?: string; sources?: string; formats?: string[]; label?: string; writer?: 'api' | 'batch' | 'manual'; api?: ApiSettings; stepOptions?: Record<string, boolean>; budget?: number | string | null }
      let asked: number | null | undefined
      try {
        asked = parseBudget(budget)
      } catch (e) {
        throw new HttpError(400, e instanceof Error ? e.message : String(e))
      }
      const config = rerunRun(runs, run, { recipe, relations, sources, ...(formats ? { formats } : {}), label, writer, ...(api ? { api } : {}), ...(stepOptions ? { stepOptions } : {}), ...(asked !== undefined ? { budget: asked } : {}) })
      rebuildIndex(runs)
      return { config, job: start(config.id) }
    }
    if (sub === 'marks' && method === 'POST') {
      try {
        return setMarks(runs, run, (await body()) as Parameters<typeof setMarks>[2])
      } catch (e) {
        throw new HttpError(400, e instanceof Error ? e.message : String(e))
      }
    }
    if (sub === 'resume' && method === 'POST') {
      const { writer, from, formats, budget } = ((await body()) ?? {}) as { writer?: WriterName; from?: string; formats?: string[]; budget?: number | string | null }
      // A budget given here is the run's own from now on (a higher one goes on after a stop).
      try {
        const asked = parseBudget(budget)
        if (asked !== undefined) setRunBudget(runs, run, asked)
      } catch (e) {
        throw new HttpError(400, e instanceof Error ? e.message : String(e))
      }
      // Formats added to a run run after its annals, which stay as they are.
      if (formats?.length) {
        try {
          addFormats(runs, run, formats)
        } catch (e) {
          throw new HttpError(400, e instanceof Error ? e.message : String(e))
        }
      }
      return start(run, writer, from)
    }
    throw new HttpError(404, 'Unknown address.')
  }

  /** Connect-style middleware: answers /api/*, passes everything else on. */
  async function handle(req: IncomingMessage, res: ServerResponse, next?: () => void): Promise<void> {
    const url = new URL(req.url ?? '/', 'http://localhost')
    if (!url.pathname.startsWith('/api/')) {
      next?.()
      return
    }
    const body = async () => {
      const chunks: Buffer[] = []
      for await (const c of req) chunks.push(c as Buffer)
      const text = Buffer.concat(chunks).toString('utf8')
      return text ? JSON.parse(text) : null
    }
    try {
      const result = await route(req.method ?? 'GET', url, body)
      if (result instanceof Download) {
        res.setHeader('content-type', result.type)
        res.setHeader('content-disposition', `attachment; filename="${result.name}"`)
        res.end(result.file)
        return
      }
      res.setHeader('content-type', 'application/json')
      res.end(JSON.stringify(result))
    } catch (e) {
      res.statusCode = e instanceof HttpError ? e.status : 500
      res.setHeader('content-type', 'application/json')
      res.end(JSON.stringify({ error: e instanceof Error ? e.message : String(e) }))
    }
  }

  return { runs, jobs, route, handle }
}

