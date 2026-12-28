// The chronicle lab's workbench page: the runs folder made browsable.
// Three screens, by the address's hash:
// - #/            every run (history), grouped by input with the options each changed (RunGroups.tsx)
//                  or as a list; filter, star, note, start a run, pick two to compare;
// - #/run/<id>    one run as the pipeline's five stages; each annals turn as its recipe's chain of
//                  steps, each step's files in tabs; edit, re-run, rerun on the code as it is now;
//                  #/run/<id>/<pass>/<step>[/advice] opens a step at its reply or model advice (the Batches screen's links);
// - #/compare/<a>/<b>  two runs side by side: the blind judge (run it, verdict per turn, your marks),
//                  each turn's recipe steps by name, brief sections, annal entries;
// - #/batches     every batch the lab sent (batchLog.ts): waiting, result in, how long, what it cost, a link to its result;
// - #/recipes     every recipe and transform; #/recipe/<name> one recipe's steps and templates,
//                  copy and edit into your own; #/new/<recipe> starts a run with it.
// Everything shown is a file in the run's folder (src/api.ts reads them); the
// page keeps no state of its own. Beside each action the page shows the
// command line that does the same (commands.ts).
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Job, RunView } from '../src/api.ts'
import type { BriefOrigins } from '../src/origins.ts'
import { apiSettingText, commandFor, EFFORTS, MODELS, stepChosen, type ApiSettings, type StepApi } from '../src/commands.ts'
import type { CompareData } from '../src/compare.ts'
import { itemKey, itemLabel, listenable, WHOLE_TEXTS } from '../src/items.ts'
import type { JudgeReport } from '../src/judge.ts'
import type { Recipe, RecipeListing, RecipeView, StepDef } from '../src/recipe.ts'
import { briefParts } from '../src/metrics.ts'
import type { IndexLine } from '../src/store.ts'
import type { Prefill, TryChange } from '../src/overview.ts'
import { TrainingScreen } from './TrainingScreen.tsx'
import { OptionsScreen } from './OptionsScreen.tsx'
import { readPrefill } from './prefill.ts'
import { RunGroups } from './RunGroups.tsx'
import { CopyText, FileText, Markdown, copyToClipboard } from './Markdown.tsx'
import type { WriterName } from '../src/writers.ts'
import type { BatchRow } from '../src/batchLog.ts'

/** Loaded when opened: it brings the game's rules with it, to play the game back. */
const GloryScreen = lazy(() => import('./GloryScreen.tsx').then((m) => ({ default: m.GloryScreen })))

interface Settings { runsDir: string; hasKey: boolean; model: string; sample: string; budget?: number }

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(path, { method, headers: body === undefined ? {} : { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) })
  const data = await res.json()
  if (!res.ok) throw new Error(data.error ?? res.statusText)
  return data as T
}

const enc = encodeURIComponent
const money = (n: number | null | undefined) => (n == null ? '–' : `$${n.toFixed(4)}`)
const when = (iso: string) => (iso ? new Date(iso).toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' }) : '')

function useHash(): string[] {
  const [hash, setHash] = useState(location.hash)
  useEffect(() => {
    const on = () => setHash(location.hash)
    addEventListener('hashchange', on)
    return () => removeEventListener('hashchange', on)
  }, [])
  return hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent)
}

export function App() {
  const route = useHash()
  const [settings, setSettings] = useState<Settings | null>(null)
  useEffect(() => {
    call<Settings>('GET', '/api/settings').then(setSettings, () => setSettings(null))
  }, [])
  return (
    <div className="lab">
      <header>
        <a href="#/">Chronicle lab</a>
        <a href="#/">Runs</a>
        <a href="#/recipes">Recipes</a>
        <a href="#/options">Options</a>
        <a href="#/batches">Batches</a>
        <a href="#/training">Computer player</a>
        {settings && (
          <span className="muted">
            Runs in {settings.runsDir} · {settings.model} · {settings.hasKey ? 'API key found' : 'no API key (manual and replay only)'}
          </span>
        )}
      </header>
      {route[0] === 'run' && route[1] ? (
        <RunScreen key={route.join('/')} id={route[1]} settings={settings} at={route.slice(2)} />
      ) : route[0] === 'compare' && route[1] && route[2] ? (
        <CompareScreen a={route[1]} b={route[2]} settings={settings} />
      ) : route[0] === 'batches' ? (
        <BatchesScreen />
      ) : route[0] === 'training' ? (
        route[2] ? <Suspense fallback={<main className="training"><p className="muted">Loading…</p></main>}><GloryScreen key={`${route[1]}/${route[2]}`} round={route[1]} game={Number(route[2])} empire={route[3]} turn={Number(route[4]) || null} /></Suspense> : <TrainingScreen open={route[1]} />
      ) : route[0] === 'recipes' ? (
        <RecipesScreen />
      ) : route[0] === 'options' ? (
        <OptionsScreen />
      ) : route[0] === 'recipe' && route[1] ? (
        <RecipeScreen key={route[1]} name={route[1]} />
      ) : (
        <RunsScreen key={route.join('/')} settings={settings} recipe={route[0] === 'new' ? (route[1] ?? 'game') : undefined} prefill={route[0] === 'prefill' && route[1] ? readPrefill(route[1]) : undefined} focus={route[0] === 'input' ? route[1] : undefined} />
      )}
    </div>
  )
}

const cleanApi = (api: ApiSettings): ApiSettings => {
  const steps = Object.fromEntries(Object.entries(api.steps ?? {}).filter(([, s]) => stepChosen(s)))
  return { ...(api.model ? { model: api.model } : {}), ...(Object.keys(steps).length ? { steps } : {}) }
}
const apiChosen = (api: ApiSettings) => Object.keys(cleanApi(api)).length > 0
const apiSummary = (api: ApiSettings) => [api.model, ...Object.entries(cleanApi(api).steps ?? {}).map(([k, s]) => apiSettingText(k, s))].filter(Boolean).join(', ')

type ApiStep = { key: string; recipe: string; step: string; stage: string; model?: string; effort?: string; maxTokens?: number }

/**
 * A run's API settings (Lior, 11 Dec 2026; the model per step, 12 Dec): the
 * run's model, and for each step that calls Claude in the run's recipes (and
 * the blind judge, this run as A) its own model, effort and reply budget.
 * Left alone, a step runs as its recipe or brief says, as in the game.
 */
function ApiSettingsForm({ value, onChange, recipe, relations = '', sources, formats }: { value: ApiSettings; onChange: (a: ApiSettings) => void; recipe: string; relations?: string; sources: string; formats: string[] }) {
  const [steps, setSteps] = useState<{ model: string; steps: ApiStep[] } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const query = `recipe=${enc(recipe)}&relations=${enc(relations)}&sources=${enc(sources)}&formats=${enc(formats.join(','))}`
  useEffect(() => {
    call<{ model: string; steps: ApiStep[] }>('GET', `/api/api-steps?${query}`).then(setSteps, (e: Error) => setError(e.message))
  }, [query])
  const setStep = (key: string, s: StepApi) => onChange({ ...value, steps: { ...(value.steps ?? {}), [key]: s } })
  if (!steps) return error ? <ErrorLine error={error} /> : <p className="muted small">Loading…</p>
  return (
    <div className="panel form">
      <div className="bar">
        <span>Model</span>
        <button className={!value.model ? 'picked' : ''} onClick={() => onChange({ ...value, model: undefined })}>
          default ({steps.model})
        </button>
        {MODELS.filter((m) => m !== steps.model).map((m) => (
          <button key={m} className={value.model === m ? 'picked' : ''} onClick={() => onChange({ ...value, model: m })}>
            {m}
          </button>
        ))}
      </div>
      <table className="grid">
        <thead>
          <tr>
            <th>Step</th>
            <th>Model</th>
            <th>Effort</th>
            <th>Max tokens</th>
          </tr>
        </thead>
        <tbody>
          {steps.steps.map((s) => {
            const mine = value.steps?.[s.key] ?? {}
            return (
              <tr key={s.key}>
                <td>
                  {s.stage === 'judge' ? 'blind judge (this run as A)' : `${s.stage}: ${s.recipe} / ${s.step}`}
                </td>
                <td>
                  <select value={mine.model ?? ''} onChange={(e) => setStep(s.key, { ...mine, model: e.target.value || undefined })}>
                    <option value="">{s.model ? `the recipe's (${s.model})` : `the run's (${value.model ?? steps.model})`}</option>
                    {MODELS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </td>
                <td>
                  <button className={!mine.effort ? 'picked' : ''} onClick={() => setStep(s.key, { ...mine, effort: undefined })}>
                    default ({s.effort ?? "the brief's"})
                  </button>
                  {EFFORTS.map((e) => (
                    <button key={e} className={mine.effort === e ? 'picked' : ''} onClick={() => setStep(s.key, { ...mine, effort: e })}>
                      {e}
                    </button>
                  ))}
                </td>
                <td>
                  <input size={7} value={mine.maxTokens ?? ''} placeholder={s.maxTokens ? String(s.maxTokens) : "the brief's"} onChange={(e) => setStep(s.key, { ...mine, maxTokens: Number(e.target.value.replace(/\D/g, '')) || undefined })} />
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <span className="muted small">In the game, Tell (the annals) runs at low effort, Frame and the rest at medium; nothing at high. A higher effort thinks longer and costs more. A cheaper model per step (Sonnet, Haiku) is the other lever; the batch writer halves every price.</span>
    </div>
  )
}

/**
 * Stop (Lior, 12 Dec 2026): the step under way (a Claude call, a batch being
 * waited on) finishes and is kept; the next step that calls Claude waits
 * instead, as with the manual writer, and Resume goes on from there.
 */
function StopButton({ job, onStopped }: { job: Job; onStopped: (j: Job) => void }) {
  if (job.done) return null
  return (
    <button disabled={job.stopping} title="The step under way finishes and is kept; the run then waits before its next Claude call. Resume goes on from there." onClick={() => call<Job>('POST', `/api/jobs/${job.id}/stop`).then(onStopped)}>
      {job.stopping ? 'Stopping after this step…' : 'Stop after this step'}
    </button>
  )
}

/** The command line that does what the button next to it does. */
function Cli({ command }: { command: string }) {
  return (
    <div className="cli muted small">
      <span>Command line:</span> <code>{command}</code>{' '}
      <CopyText text={command} label="copy" />
    </div>
  )
}

function useRecipes(): RecipeListing[] {
  const [recipes, setRecipes] = useState<RecipeListing[]>([])
  useEffect(() => {
    call<RecipeListing[]>('GET', '/api/recipes').then(setRecipes, () => setRecipes([]))
  }, [])
  return recipes
}

/**
 * The formats (stage 4) a run asks for: a box per formats recipe, each with
 * what it is about (empty: the engine picks). Hands on `--format` values:
 * `story`, `podcast=the fall of Kush`.
 */
function FormatsPick({ value, onChange, recipes }: { value: string[]; onChange: (f: string[]) => void; recipes: RecipeListing[] }) {
  const formats = recipes.filter((r) => r.stage === 'formats')
  const asked = new Map(value.map((v) => [v.split('=')[0], v.includes('=') ? v.slice(v.indexOf('=') + 1) : '']))
  const set = (name: string, on: boolean, about = asked.get(name) ?? '') => {
    const next = new Map(asked)
    if (on) next.set(name, about)
    else next.delete(name)
    onChange([...next.entries()].map(([n, a]) => (a.trim() ? `${n}=${a}` : n)))
  }
  if (!formats.length) return <span className="muted small">No formats recipes.</span>
  return (
    <span className="formats">
      {formats.map((r) => (
        <span key={r.name} className="format-pick">
          <label title={`${r.steps.join(' → ')}: ${r.description}`}>
            <input type="checkbox" checked={asked.has(r.name)} onChange={(e) => set(r.name, e.target.checked)} /> {r.name}
            {r.builtIn ? '' : ' (yours)'}
          </label>
          {asked.has(r.name) && <input value={asked.get(r.name)} onChange={(e) => set(r.name, true, e.target.value)} placeholder="about: empty = the engine picks" size={28} />}
        </span>
      ))}
    </span>
  )
}

function RecipePick({ value, onChange, recipes, stage = 'annals', none }: { value: string; onChange: (r: string) => void; recipes: RecipeListing[]; stage?: 'annals' | 'relations' | 'sources'; none?: string }) {
  const picked = recipes.find((r) => r.name === value)
  return (
    <>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {none !== undefined && <option value="">{none}</option>}
        {recipes.filter((r) => r.stage === stage || r.stage === null || (stage === 'annals' && r.stage === 'witnesses')).map((r) => (
          <option key={r.name} value={r.name} disabled={!r.steps.length}>
            {r.name}
            {r.builtIn ? '' : ' (yours)'}
          </option>
        ))}
      </select>
      {picked && (
        <span className="muted small">
          {picked.steps.join(' → ')}: {picked.description}
        </span>
      )}
    </>
  )
}

function ErrorLine({ error }: { error: string | null }) {
  return error ? <p className="error">{error}</p> : null
}

// ---------------------------------------------------------------- runs

/**
 * The lab's default budget (budget.ts): what each new run is given unless it
 * sets its own. It is copied into the run when the run is made, so changing
 * it here changes no run that exists; it is not a total over runs.
 */
function DefaultBudget({ settings }: { settings: Settings | null }) {
  const [value, setValue] = useState<string | null>(null)
  const [saved, setSaved] = useState<number | undefined | null>(null)
  const [error, setError] = useState<string | null>(null)
  const current = saved !== null ? saved : settings?.budget
  const text = value ?? (current != null ? String(current) : '')
  const save = () => {
    setError(null)
    const budget = text.trim() === '' || text.trim() === 'off' ? null : text.trim()
    call<Settings>('PUT', '/api/settings', { budget }).then(
      (s) => {
        setSaved(s.budget)
        setValue(null)
      },
      (e: Error) => setError(e.message),
    )
  }
  if (!settings) return null
  return (
    <div className="bar settings-line">
      <span title="Copied into each new run when it is made, unless the run sets its own (or none). It is a limit per run, not a total.">
        Default budget per run $<input value={text} onChange={(e) => setValue(e.target.value)} size={6} className="narrow" placeholder="none" />
      </span>
      <button onClick={save} disabled={value === null}>
        Save
      </button>
      <span className="muted small">{current != null ? `New runs stop before a step once they have spent $${current.toFixed(2)}.` : 'No default: new runs have no budget unless they set one.'} Empty = none. CLI: npm run lab -- budget {current != null ? current : 'off'}</span>
      <ErrorLine error={error} />
    </div>
  )
}

function RunsScreen({ settings, recipe, prefill, focus }: { settings: Settings | null; recipe?: string; prefill?: Prefill; focus?: string }) {
  const [runs, setRuns] = useState<IndexLine[]>([])
  // Until the list comes, "no runs yet" would be wrong.
  const [loaded, setLoaded] = useState(false)
  const [filter, setFilter] = useState('')
  const [picked, setPicked] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)
  const [showNew, setShowNew] = useState(recipe !== undefined || prefill !== undefined)
  // By input (Lior, 12 Dec 2026): runs grouped by the game and events they read, each as the options it changed.
  const [byInput, setByInput] = useState(() => {
    try {
      return localStorage.getItem('lab.runsView') !== 'list'
    } catch {
      return true
    }
  })
  const [newOn, setNewOn] = useState<Prefill | null>(prefill ?? null)
  const showByInput = (on: boolean) => {
    setByInput(on)
    try {
      localStorage.setItem('lab.runsView', on ? 'input' : 'list')
    } catch {
      // the view is only a convenience
    }
  }
  const newOnInput = (r: IndexLine) => {
    setNewOn({ file: r.gameFile === settings?.sample ? 'sample' : r.gameFile, slices: r.slices, ...(r.input.maxSteps !== undefined ? { steps: r.input.maxSteps } : {}) })
    setShowNew(true)
    window.scrollTo(0, 0)
  }
  const load = useCallback(() => {
    call<IndexLine[]>('GET', '/api/runs').then((r) => {
      setRuns(r)
      setLoaded(true)
    }, (e: Error) => setError(e.message))
  }, [])
  useEffect(load, [load])
  const shown = useMemo(() => {
    const words = filter.toLowerCase().split(/\s+/).filter(Boolean)
    return [...runs].reverse().filter((r) => words.every((w) => (w === 'star' ? r.starred : JSON.stringify(r).toLowerCase().includes(w))))
  }, [runs, filter])
  const star = (r: IndexLine) => call('POST', `/api/runs/${enc(r.id)}/marks`, { starred: !r.starred }).then(load, (e: Error) => setError(e.message))
  const note = (r: IndexLine) => {
    const text = prompt('Note for this run (empty removes it)', r.note ?? '')
    if (text !== null) call('POST', `/api/runs/${enc(r.id)}/marks`, { note: text }).then(load, (e: Error) => setError(e.message))
  }
  const pick = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id].slice(-2)))
  const hide = (r: IndexLine) => call('POST', `/api/runs/${enc(r.id)}/marks`, { hidden: !r.hidden }).then(load, (e: Error) => setError(e.message))
  const hidden = shown.filter((r) => r.hidden)
  const table = (rows: IndexLine[]) => (
      <table className="runs">
        <thead>
          <tr>
            <th />
            <th>★</th>
            <th>Run</th>
            <th>When</th>
            <th>Status</th>
            <th>Slice</th>
            <th>Writer</th>
            <th>Steps</th>
            <th>Entries</th>
            <th>Cost</th>
            <th>Seconds</th>
            <th>Errors / problems</th>
            <th>Game words</th>
            <th>Note</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className={picked.includes(r.id) ? 'picked' : ''}>
              <td>
                <input type="checkbox" checked={picked.includes(r.id)} onChange={() => pick(r.id)} title="Pick for a comparison" />
              </td>
              <td>
                <button className="link" onClick={() => star(r)} title="Star">
                  {r.starred ? '★' : '☆'}
                </button>
              </td>
              <td>
                <a href={`#/run/${enc(r.id)}`}>{r.label}</a>
                <div className="muted small">
                  {r.id}
                  {r.parent && <> · fork of {r.parent}</>}
                </div>
              </td>
              <td>{when(r.createdAt)}</td>
              <td>
                <span className={`status ${r.status}`}>{r.status}</span>
              </td>
              <td>{r.slices.join(' ') || 'whole game'}</td>
              <td>{r.writer}</td>
              <td>{r.steps}</td>
              <td>{r.entries}</td>
              <td>
                {money(r.usd)}
                {r.budget != null && <div className="muted small" title={r.budgetFrom === 'default' ? 'The lab default budget, copied at creation' : 'This run’s own budget'}>spent {money(r.spent)} of ${r.budget.toFixed(2)}</div>}
              </td>
              <td>{r.seconds ?? '–'}</td>
              <td>
                {r.errors} / {r.problems}
              </td>
              <td>{r.gameWords}</td>
              <td>
                <button className="link" onClick={() => note(r)}>
                  {r.note || 'add'}
                </button>
              </td>
              <td>
                <button className="link" onClick={() => hide(r)} title={r.hidden ? 'Back to the runs list' : 'Move to the Hidden section below (kept, just out of the way)'}>
                  {r.hidden ? 'unhide' : 'hide'}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
  )
  return (
    <main>
      <div className="bar">
        <input placeholder="Filter: words in any column, or 'star'" value={filter} onChange={(e) => setFilter(e.target.value)} />
        <button disabled={picked.length !== 2} onClick={() => (location.hash = `#/compare/${enc(picked[0])}/${enc(picked[1])}`)}>
          Compare the two picked
        </button>
        <button onClick={() => (showNew ? (setShowNew(false), setNewOn(null)) : setShowNew(true))}>{showNew ? 'Close' : 'New run'}</button>
        <span className="toggle">
          <button className={byInput ? 'on' : ''} onClick={() => showByInput(true)} title="Runs grouped by the game and events they read; each run as the options it changed">
            By input
          </button>
          <button className={byInput ? '' : 'on'} onClick={() => showByInput(false)} title="Every run, newest first">
            List
          </button>
        </span>
      </div>
      <ErrorLine error={error} />
      <DefaultBudget settings={settings} />
      {showNew && <NewRunForm key={newOn ? JSON.stringify(newOn) : 'new'} settings={settings} runs={runs} recipe={recipe} input={newOn ?? undefined} />}
      {byInput ? <RunGroups runs={shown.filter((r) => !r.hidden)} picked={picked} pick={pick} star={star} onNew={newOnInput} focus={focus} /> : table(shown.filter((r) => !r.hidden))}
      {hidden.length > 0 && (
        <details className="hidden-runs">
          <summary>Hidden ({hidden.length})</summary>
          {table(hidden)}
        </details>
      )}
      {!loaded && !error && <p className="muted">Loading the runs…</p>}
      {loaded && !runs.length && <p className="muted">No runs yet. Start one with New run (the export "sample" is a recorded 5-turn game).</p>}
    </main>
  )
}

/** A transform's switch a run of the chosen recipes can turn (GET /api/step-options). */
interface StepOptionRow { key: string; transform: string; name: string; label: string; question: string; inRecipe: boolean }

/**
 * New run's step options: one checkbox per switch a transform of the chosen
 * recipes declares (transforms.ts), ticked as the recipe has it until you
 * change it. Only what you changed is sent, so a run says what it switched
 * and the rest follows the recipe; a switch the recipes no longer use is
 * dropped from what you changed.
 */
function StepOptionsForm({ value, onChange, recipe, relations, sources, onRows }: { value: Record<string, boolean>; onChange: (v: Record<string, boolean>) => void; recipe: string; relations: string; sources: string; onRows?: (rows: StepOptionRow[]) => void }) {
  const [rows, setRows] = useState<StepOptionRow[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const query = `recipe=${enc(recipe)}&relations=${enc(relations)}&sources=${enc(sources)}`
  useEffect(() => {
    call<StepOptionRow[]>('GET', `/api/step-options?${query}`).then((r) => {
      setRows(r)
      onRows?.(r)
    }, (e: Error) => setError(e.message))
  }, [query, onRows])
  useEffect(() => {
    if (!rows) return
    const kept = Object.fromEntries(Object.entries(value).filter(([k]) => rows.some((r) => r.key === k)))
    if (Object.keys(kept).length !== Object.keys(value).length) onChange(kept)
  }, [rows, value, onChange])
  if (!rows) return error ? <ErrorLine error={error} /> : <span className="muted small">Loading…</span>
  if (!rows.length) return <span className="muted small">None: no step of these recipes takes a switch.</span>
  const set = (r: StepOptionRow, on: boolean) => {
    const { [r.key]: _was, ...rest } = value
    void _was
    onChange(on === r.inRecipe ? rest : { ...rest, [r.key]: on })
  }
  return (
    <div className="step-option-list">
      {rows.map((r) => (
        <label key={r.key} title={`${r.question} (${r.key})`} className={value[r.key] !== undefined ? 'differs-cell' : ''}>
          <input type="checkbox" checked={value[r.key] ?? r.inRecipe} onChange={(e) => set(r, e.target.checked)} /> {r.label}
          {r.inRecipe && <span className="muted small"> (on in this recipe)</span>}
          {value[r.key] !== undefined && <span className="small"> (changed)</span>}
        </label>
      ))}
    </div>
  )
}

const stepOptionsSummary = (o: Record<string, boolean>) => Object.entries(o).map(([k, on]) => `${k} ${on ? 'on' : 'off'}`).join(', ')

/**
 * New run. `input` prefills it: an input from the runs page ("Run another
 * option on this input"), or a suggestion from the Options page, which also
 * sets the recipes, step options and model it asks for.
 */
function NewRunForm({ settings, runs, recipe: prefillRecipe, input }: { settings: Settings | null; runs: IndexLine[]; recipe?: string; input?: Prefill }) {
  const initialRecipe = input?.recipe ?? input?.relations ?? input?.sources ?? prefillRecipe
  const [file, setFile] = useState(input?.file ?? 'sample')
  const [label, setLabel] = useState(input?.label ?? '')
  const [slices, setSlices] = useState(input?.slices.join(' ') ?? '')
  const [writer, setWriter] = useState<WriterName>(settings?.hasKey ? 'api' : 'manual')
  const [from, setFrom] = useState('')
  const [steps, setSteps] = useState(input?.steps !== undefined ? String(input.steps) : '')
  // A run started from a sources recipe's page runs the game's annals with it.
  const startsSources = initialRecipe?.startsWith('sources-') ?? false
  const [recipe, setRecipe] = useState(input?.recipe ?? (initialRecipe && !startsSources && !initialRecipe.startsWith('relations') ? initialRecipe : 'game'))
  const [sources, setSources] = useState(input?.sources ?? (startsSources ? initialRecipe! : ''))
  const [relations, setRelations] = useState(input?.relations ?? (initialRecipe && initialRecipe.startsWith('relations') ? initialRecipe : ''))
  const recipes = useRecipes()
  // A run started from a formats recipe's page runs the game's annals and that format.
  const startsFormat = !!initialRecipe && recipes.find((r) => r.name === initialRecipe)?.stage === 'formats'
  const [formats, setFormats] = useState<string[]>([])
  useEffect(() => {
    if (startsFormat) {
      setRecipe('game')
      setFormats([initialRecipe!])
    }
  }, [startsFormat, initialRecipe])
  const [error, setError] = useState<string | null>(null)
  const [api, setApi] = useState<ApiSettings>(input?.model ? { model: input.model } : {})
  const [stepOptions, setStepOptions] = useState<Record<string, boolean>>(input?.stepOptions ?? {})
  // Empty: the lab default (copied into the run now); "none": no budget at all.
  const [budget, setBudget] = useState('')
  // A witnesses recipe runs alone (lab.ts WITNESSES_ALONE): no relations, sources or formats asked or shown.
  const alone = recipes.find((r) => r.name === recipe)?.stage === 'witnesses'
  const asked = { file, label: label || undefined, slices: slices.split(/\s+/).filter(Boolean), writer, from: writer === 'replay' ? from || undefined : undefined, ...(steps ? { steps: Number(steps) } : {}), ...(recipe !== 'game' ? { recipe } : {}), ...(relations && !alone ? { relations } : {}), ...(sources && !alone ? { sources } : {}), ...(formats.length && !alone ? { formats } : {}), ...(apiChosen(api) ? { api: cleanApi(api) } : {}), ...(Object.keys(stepOptions).length ? { stepOptions } : {}), ...(budget.trim() ? { budget: budget.trim() } : {}) }
  const submit = () => {
    setError(null)
    call<{ config: { id: string }; job: Job }>('POST', '/api/runs', asked).then(
      (r) => (location.hash = `#/run/${enc(r.config.id)}`),
      (e: Error) => setError(e.message),
    )
  }
  return (
    <div className="panel form">
      <label>
        Game export <input value={file} onChange={(e) => setFile(e.target.value)} />
        <span className="muted small">A path to a "Copy game export" file, sample, or local:&lt;game id&gt; (a game on this machine, below)</span>
      </label>
      <LocalGames
        onPick={(id) => setFile(`local:${id}`)}
        picked={file.startsWith('local:') ? { game: file.slice(6), empires: slicedEmpires(slices) } : undefined}
        onEmpire={(id, empire) => {
          // Toggles the empire in the one empire slice (empire:e7,e14: any of them); another game's pick starts over.
          const was = file === `local:${id}` ? slicedEmpires(slices) : []
          const empires = was.includes(empire) ? was.filter((e) => e !== empire) : [...was, empire]
          setFile(`local:${id}`)
          setSlices((s) => [...s.split(/\s+/).filter((t) => t && !t.startsWith('empire:')), ...(empires.length ? [`empire:${empires.join(',')}`] : [])].join(' '))
        }}
      />
      <label>
        Label <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="what this run tries" />
      </label>
      <label>
        Slices <input value={slices} onChange={(e) => setSlices(e.target.value)} placeholder="empire:e69,e7 turns:4-5 kind:battle events:59,60" />
        <span className="muted small">Space-separated; all must match. Empty = the whole game.</span>
      </label>
      <label>
        Recipe <RecipePick value={recipe} onChange={setRecipe} recipes={recipes} />
      </label>
      {alone ? (
        <p className="muted small">The witnesses recipe runs on its own: no relations, sources or formats. Its histories read the engine&apos;s relations themselves, and its accounts are the sources.</p>
      ) : (
        <>
          <label>
            Relations <RecipePick value={relations} onChange={setRelations} recipes={recipes} stage="relations" none="none" />
            <span className="muted small">After each turn&apos;s annals: one entry per pair of peoples that has met, laid over the annals and never read by them (the bond between them in peace, the crisis that breaks it, the war, the aftermath).</span>
          </label>
          <label>
            Sources <RecipePick value={sources} onChange={setSources} recipes={recipes} stage="sources" none="none (annals only)" />
            <span className="muted small">Stage 3: after each turn&apos;s annals, every people due a pass (one turn late) gets sources, as in the game. An empire slice narrows them to that people.</span>
          </label>
          <label>
            Formats <FormatsPick value={formats} onChange={setFormats} recipes={recipes} />
            <span className="muted small">Stage 4: what players read, made after all the annals, from the base annals (and the sources, when the run has them). About: an entry (annal:75) or words for a story, a request for a podcast, a subject (empire:e69 or a name) for an article.</span>
          </label>
        </>
      )}
      {/* Open, right under the recipes it lists the steps of (Lior, 12 Dec 2026: "I want to be able to configure each step differently"). */}
      <details open>
        <summary>
          <strong>Model per step</strong>
          {apiChosen(api) ? `: ${apiSummary(api)}` : ': each step as its recipe or brief says, on the run’s model'}
        </summary>
        <ApiSettingsForm value={api} onChange={setApi} recipe={recipe} relations={alone ? '' : relations} sources={alone ? '' : sources} formats={alone ? [] : formats.map((f) => f.split('=')[0])} />
      </details>
      <fieldset className="step-options">
        <legend>Step options</legend>
        <StepOptionsForm value={stepOptions} onChange={setStepOptions} recipe={recipe} relations={alone ? '' : relations} sources={alone ? '' : sources} />
        <span className="muted small">A transform&apos;s switch, for this run whatever its recipe says (hover one for what it does). Each one you change is an option of its own on the runs page, and compares against the recipe&apos;s.</span>
      </fieldset>
      <label>
        Writer{' '}
        <WriterPick value={writer} onChange={setWriter} hasKey={settings?.hasKey ?? false} />
      </label>
      {writer === 'replay' && (
        <label>
          Replay replies from{' '}
          <select value={from} onChange={(e) => setFrom(e.target.value)}>
            <option value="">choose a run</option>
            {runs.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label} ({r.id})
              </option>
            ))}
          </select>
        </label>
      )}
      <label>
        <span>
          Stop after <input value={steps} onChange={(e) => setSteps(e.target.value.replace(/\D/g, ''))} size={3} className="narrow" /> annals turns
        </span>
        <span className="muted small">Empty = all; 0 = the engine story only.</span>
      </label>
      <label>
        <span>
          Budget $<input value={budget} onChange={(e) => setBudget(e.target.value)} size={6} className="narrow" placeholder={settings?.budget != null ? String(settings.budget) : 'none'} />
        </span>
        <span className="muted small">
          The most this run spends on Claude: it stops cleanly before the next step once it has spent this (a step already sent may finish and go over). Empty = the lab default ({settings?.budget != null ? `$${settings.budget.toFixed(2)}` : 'none set'}); none = no budget.
        </span>
      </label>
      <button onClick={submit}>Start the run</button>
      <Cli command={commandFor({ kind: 'run', ...asked })} />
      <ErrorLine error={error} />
    </div>
  )
}

function WriterPick({ value, onChange, hasKey }: { value: WriterName; onChange: (w: WriterName) => void; hasKey: boolean }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value as WriterName)}>
      <option value="api" disabled={!hasKey}>
        api: Claude through the API{hasKey ? '' : ' (needs ANTHROPIC_API_KEY in .env.local)'}
      </option>
      <option value="batch" disabled={!hasKey}>
        batch: the same through the Batches API, half price, each step waits for its batch{hasKey ? '' : ' (needs ANTHROPIC_API_KEY)'}
      </option>
      <option value="manual">manual: stop at each brief, paste the reply</option>
      <option value="replay">replay: reuse another run's replies</option>
    </select>
  )
}

// ---------------------------------------------------------------- one run

type Pick = { stage: 0 | 1 } | { stage: 2 | 3 | 4; step: string } | { stage: 'run' }
// A relations pass is picked as stage 2: it belongs to its turn's annals.

/**
 * `at`: a step to open, from the link `#/run/<id>/<pass>/<step folder>` (the
 * Batches screen links a batch's result so), its reply shown, or with a last
 * `advice` its brief and model advice.
 */
/** A run's recipes as "Same input, other recipe or options" picks them (formats as `recipe=about`). */
interface Recipes { recipe: string; relations: string; sources: string; formats: string[] }
const recipesOf = (c: RunView['config']): Recipes => ({ recipe: c.recipe ?? 'game', relations: c.relations ?? '', sources: c.sources ?? '', formats: (c.formats ?? []).map((f) => (f.about ? `${f.recipe}=${f.about}` : f.recipe)) })

function readTry(text: string): TryChange | undefined {
  try {
    const t = JSON.parse(text) as TryChange
    return typeof t.key === 'string' && typeof t.value === 'string' ? t : undefined
  } catch {
    return undefined
  }
}

/**
 * What a rerun is expected to cost, before it starts: at most what this run
 * cost (every step written again), half that through Batches, less every
 * step whose prompt is unchanged. A stage this run didn't have adds its own.
 */
function expectedCost(usd: number | null, writer: string, changed: boolean): string {
  const reuse = 'Steps whose prompt comes out the same are reused free; a change early in a pass (a recipe, a switch in Frame) changes nearly every step after it.'
  if (usd === null || usd === 0) return `Expected cost: not known from this run (${writer === 'manual' || writer === 'replay' ? 'its replies were pasted or replayed' : 'it has no cost yet'}). ${reuse} "Nobody yet" stops at the first new step and shows its cost before anything is paid.`
  return `Expected cost: up to about $${usd.toFixed(2)} through the API, $${(usd / 2).toFixed(2)} through Batches (what this run cost${changed ? ', plus any stage it didn\'t have' : ''}). ${reuse}`
}

function RunScreen({ id, settings, at = [] }: { id: string; settings: Settings | null; at?: string[] }) {
  const [view, setView] = useState<RunView | null>(null)
  const [error, setError] = useState<string | null>(null)
  // `#/run/<id>/try/<json>`: one option's value to try on this run, from the Options page.
  const tried = at[0] === 'try' && at[1] ? readTry(at[1]) : undefined
  const deep = at[0] === 'try' ? [] : at
  const advice = deep.at(-1) === 'advice'
  const target = (advice ? deep.slice(0, -1) : deep).join('/')
  const [pick, setPick] = useState<Pick>(target ? { stage: target.startsWith('4-') ? 4 : target.startsWith('3-') ? 3 : 2, step: target } : { stage: 'run' })
  const [addFormat, setAddFormat] = useState<string[]>([])
  const recipes = useRecipes()
  const [job, setJob] = useState<Job | null>(null)
  const [writer, setWriter] = useState<WriterName>('manual')
  const [from, setFrom] = useState('')
  const [rerunWriter, setRerunWriter] = useState<'manual' | 'api' | 'batch'>('manual')
  // Other API settings for a fork or rerun of this run (null: the same as this run's).
  const [otherApi, setOtherApi] = useState<ApiSettings | null>(null)
  // Other step options for Fork and Rerun (null: the run's own), as New run shows them; what is sent is only what differs from the run.
  const [otherOptions, setOtherOptions] = useState<Record<string, boolean> | null>(null)
  const [optionRows, setOptionRows] = useState<StepOptionRow[]>([])
  // Other recipes for "Same input, other recipe or options" (null: the run's own), and the new run's name (empty: named by what changed).
  const [otherRecipes, setOtherRecipes] = useState<Recipes | null>(null)
  const [newLabel, setNewLabel] = useState('')
  // A budget for Run (it becomes this run's own: a higher one goes on after a budget stop) and for a rerun (empty: the lab default).
  const [runBudget, setRunBudget] = useState('')
  const [rerunBudget, setRerunBudget] = useState('')
  const triedOnce = useRef(false)
  const load = useCallback(() => {
    call<RunView>('GET', `/api/runs/${enc(id)}`).then(
      (v) => {
        setView(v)
        setWriter((w) => (w === 'manual' ? v.config.writer.name : w))
        setFrom((f) => f || v.config.writer.from || v.config.parent?.id || '')
      },
      (e: Error) => setError(e.message),
    )
  }, [id])
  useEffect(load, [load])
  // A run still going when the page is opened again: its log so far, then on as it grows.
  useEffect(() => {
    call<Job | null>('GET', `/api/jobs?run=${enc(id)}`).then((j) => j && setJob(j), () => {})
  }, [id])
  useEffect(() => {
    if (!job || job.done) return
    const t = setTimeout(() => {
      call<Job>('GET', `/api/jobs/${job.id}`).then((j) => {
        setJob(j)
        load()
      })
    }, 1000)
    return () => clearTimeout(t)
  }, [job, load])
  // A change to try (from the Options page), set once the run is known.
  useEffect(() => {
    if (!tried || !view || triedOnce.current) return
    triedOnce.current = true
    const c = view.config
    const base = recipesOf(c)
    const { key, value } = tried
    if (key === 'recipe') setOtherRecipes({ ...base, recipe: value })
    else if (key === 'relations' || key === 'sources') setOtherRecipes({ ...base, [key]: value === 'off' ? '' : value })
    else if (key === 'model') setOtherApi({ ...(c.api ?? {}), model: value })
    else if (key.startsWith('opt:')) {
      if (tried.recipe && tried.recipe !== base.recipe) setOtherRecipes({ ...base, recipe: tried.recipe })
      setOtherOptions({ ...(c.stepOptions ?? {}), [key.slice(4)]: value === 'on' })
    }
  }, [tried, view])
  if (!view) return <main>{error ? <ErrorLine error={error} /> : <p className="muted">Loading…</p>}</main>
  const { config, summary, marks } = view
  const budgetAsked = runBudget.trim() ? { budget: runBudget.trim() } : {}
  const rerunBudgetAsked = rerunBudget.trim() ? { budget: rerunBudget.trim() } : {}
  const resume = () => {
    setError(null)
    call<Job>('POST', `/api/runs/${enc(id)}/resume`, { writer, from: writer === 'replay' ? from : undefined, ...budgetAsked }).then((j) => {
      setJob(j)
      setRunBudget('')
    }, (e: Error) => setError(e.message))
  }
  // The step options that differ from the run's own (a rerun or fork lays them over the run's).
  const changedOptions = otherOptions ? Object.fromEntries(optionRows.flatMap((r) => {
    const was = config.stepOptions?.[r.key] ?? r.inRecipe
    const now = otherOptions[r.key] ?? r.inRecipe
    return was === now ? [] : [[r.key, now]]
  })) : {}
  const optionsAsked = Object.keys(changedOptions).length ? { stepOptions: changedOptions } : {}
  // Same input, other recipes: only what differs from the run's is sent (an empty relations or sources drops that stage).
  const ownRecipes = recipesOf(config)
  const chosen = otherRecipes ?? ownRecipes
  const recipesAsked = {
    ...(chosen.recipe !== ownRecipes.recipe ? { recipe: chosen.recipe } : {}),
    ...(chosen.relations !== ownRecipes.relations ? { relations: chosen.relations } : {}),
    ...(chosen.sources !== ownRecipes.sources ? { sources: chosen.sources } : {}),
    ...(chosen.formats.join('|') !== ownRecipes.formats.join('|') ? { formats: chosen.formats } : {}),
  }
  // The new run named by what changed: "<this run> + Write while it happens".
  const changes = [
    ...('recipe' in recipesAsked ? [`→ ${chosen.recipe}`] : []),
    ...('relations' in recipesAsked ? [chosen.relations ? `→ relations ${chosen.relations}` : '− relations'] : []),
    ...('sources' in recipesAsked ? [chosen.sources ? `→ sources ${chosen.sources}` : '− sources'] : []),
    ...('formats' in recipesAsked ? [chosen.formats.length ? `→ formats ${chosen.formats.map((f) => f.split('=')[0]).join(', ')}` : '− formats'] : []),
    ...Object.entries(changedOptions).map(([k, on]) => `${on ? '+' : '−'} ${optionRows.find((r) => r.key === k)?.label ?? k}`),
    ...(otherApi && apiChosen(otherApi) ? [`→ ${apiSummary(otherApi)}`] : []),
  ]
  const autoLabel = changes.length ? `${config.label} ${changes.join(' ')}` : `${config.label} (rerun)`
  const rerun = () => {
    setError(null)
    call<{ config: { id: string } }>('POST', `/api/runs/${enc(id)}/rerun`, { writer: rerunWriter, label: newLabel.trim() || autoLabel, ...recipesAsked, ...(otherApi ? { api: cleanApi(otherApi) } : {}), ...optionsAsked, ...rerunBudgetAsked }).then((r) => (location.hash = `#/run/${enc(r.config.id)}`), (e: Error) => setError(e.message))
  }
  const fork = () => {
    const label = prompt('Label for the fork', `${config.label} (fork)`)
    if (label !== null) call<{ id: string }>('POST', `/api/runs/${enc(id)}/fork`, { label, ...(otherApi ? { api: cleanApi(otherApi) } : {}), ...optionsAsked }).then((r) => (location.hash = `#/run/${enc(r.id)}`), (e: Error) => setError(e.message))
  }
  const star = () => call('POST', `/api/runs/${enc(id)}/marks`, { starred: !marks.starred }).then(load)
  const note = () => {
    const text = prompt('Note for this run (empty removes it)', marks.note ?? '')
    if (text !== null) call('POST', `/api/runs/${enc(id)}/marks`, { note: text }).then(load)
  }
  const running = job !== null && !job.done
  // A linked step (`at`) names the pass and the step's folder in it: the pass is the one it starts with.
  const picked = 'step' in pick ? pick.step : null
  const isPick = (s: { step: string }) => s.step === picked || (picked === target && target.startsWith(`${s.step}/`))
  const step = pick.stage === 2 ? (view.steps.find(isPick) ?? view.relations.find(isPick)) : pick.stage === 3 ? view.sources.find(isPick) : pick.stage === 4 ? view.formats.find(isPick) : undefined
  const linked = step && target && picked === target ? { folder: target.slice(step.step.length + 1), advice } : undefined
  const addFormats = () => {
    if (!addFormat.length) return
    setError(null)
    call<Job>('POST', `/api/runs/${enc(id)}/resume`, { writer, from: writer === 'replay' ? from : undefined, formats: addFormat, ...budgetAsked }).then((j) => {
      setJob(j)
      setAddFormat([])
      setRunBudget('')
    }, (e: Error) => setError(e.message))
  }
  return (
    <main>
      <div className="bar">
        <h1>
          <button className="link" onClick={star}>
            {marks.starred ? '★' : '☆'}
          </button>{' '}
          {config.label}
        </h1>
        <span className="muted">
          {config.id}
          {config.parent && (
            <>
              {' '}
              · fork of <a href={`#/run/${enc(config.parent.id)}`}>{config.parent.id}</a>
            </>
          )}
        </span>
      </div>
      {/* Lior, 22 Dec 2026, on his phone: "Where is the download button?" The run's texts to hear, without scrolling to each one's tab. */}
      {view.files.some((f) => WHOLE_TEXTS.has(f)) && (
        <div className="bar">
          {view.files.filter((f) => WHOLE_TEXTS.has(f)).map((f) => (
            <span key={f}>
              <Listen id={id} path={f} what={f.replace('.md', '')} />
            </span>
          ))}
        </div>
      )}
      <div className="bar">
        <span className={`status ${summary?.status ?? 'not run'}`}>{summary?.status ?? 'not run'}</span>
        <span>{config.slices.join(' ') || 'whole game'}</span>
        <span>
          recipe <a href={`#/recipe/${enc(config.recipe ?? 'game')}`}>{config.recipe ?? 'game'}</a>
          {config.sources && (
            <>
              {' '}
              · sources <a href={`#/recipe/${enc(config.sources)}`}>{config.sources}</a>
            </>
          )}
          {config.relations && (
            <>
              {' '}
              · relations <a href={`#/recipe/${enc(config.relations)}`}>{config.relations}</a>
            </>
          )}
        </span>
        {config.writer.reuse && (
          <span>
            rerun of <a href={`#/run/${enc(config.writer.reuse)}`}>{config.writer.reuse}</a> ·{' '}
            <a href={`#/compare/${enc(config.writer.reuse)}/${enc(id)}`}>compare</a>
          </span>
        )}
        <span>{config.model}</span>
        <span title="This run's own API settings; every other step runs as its brief says">API: {config.api?.steps ? apiSummary(config.api) : 'as each brief says'}</span>
        {config.stepOptions && Object.keys(config.stepOptions).length > 0 && <span title="This run's own switches for its transforms, over its recipe's">step options: {stepOptionsSummary(config.stepOptions)}</span>}
        <span>code {config.commit}</span>
        <span title={config.budget != null ? (config.budgetFrom === 'default' ? 'The lab default budget, copied into this run when it was made' : 'This run’s own budget') : 'No budget: the run never stops for cost'}>
          spent {money(view.spent)}
          {config.budget != null ? ` of $${config.budget.toFixed(2)} (${config.budgetFrom === 'default' ? 'lab default' : 'this run’s'})` : ' · no budget'}
        </span>
        {summary && (
          <>
            <span>{summary.totals.entries} entries</span>
            {summary.totals.sources !== undefined && <span>{summary.totals.sources} sources</span>}
            <span>{money(summary.totals.usd)}</span>
            <span>{summary.totals.seconds ?? '–'} s</span>
            <span>
              {summary.totals.input} in / {summary.totals.output} out tokens
            </span>
            <span>
              {summary.totals.errors} errors / {summary.totals.problems} problems
            </span>
          </>
        )}
        <button className="link" onClick={note}>
          {marks.note ? `Note: ${marks.note}` : 'Add a note'}
        </button>
      </div>
      <div className="bar">
        <span>Run the steps that changed, and every step after them, with</span>
        <WriterPick value={writer} onChange={setWriter} hasKey={settings?.hasKey ?? false} />
        {writer === 'replay' && <input value={from} onChange={(e) => setFrom(e.target.value)} placeholder="run to replay" />}
        <span title="A new budget for this run from now on (none: no budget). Give a higher one to go on after a budget stop.">
          budget $<input value={runBudget} onChange={(e) => setRunBudget(e.target.value)} size={6} className="narrow" placeholder={config.budget != null ? String(config.budget) : 'none'} />
        </span>
        <button disabled={running} onClick={resume}>
          {running ? 'Running…' : 'Run'}
        </button>
        {job && <StopButton job={job} onStopped={setJob} />}
        <button onClick={fork}>Fork</button>
      </div>
      <Cli command={commandFor({ kind: 'resume', run: id, writer, from: writer === 'replay' ? from : undefined, ...budgetAsked })} />
      <details>
        <summary>Write this run's annals into a game on this machine</summary>
        <LocalGames push={id} />
      </details>
      <details className="panel" open={changes.length > 0 || tried !== undefined}>
        <summary>Same input, other recipe or options{changes.length ? `: ${changes.join(' ')}` : ' (now: the same as this run)'}</summary>
        {tried && (
          <p className="small">
            From the Options page: {tried.key.replace(/^opt:/, '')} {tried.value}
            {tried.recipe && tried.recipe !== ownRecipes.recipe ? ` (on ${tried.recipe}, a recipe that has its step)` : ''}, set below. Check it and start.
          </p>
        )}
        <p className="muted small">A new run on this run&apos;s exact input (its game, events and steps), with the recipes and switches below. Every step whose prompt comes out the same as here gets this run&apos;s reply back, free; from the first step that changed, it is written by the writer you pick.</p>
        <div className="form">
          <label>
            Annals <RecipePick value={chosen.recipe} onChange={(r) => setOtherRecipes({ ...chosen, recipe: r })} recipes={recipes} />
          </label>
          {recipes.find((r) => r.name === chosen.recipe)?.stage === 'witnesses' ? (
            <p className="muted small">The witnesses recipe runs on its own: this run&apos;s relations, sources and formats are not carried over.</p>
          ) : (
            <>
              <label>
                Relations <RecipePick value={chosen.relations} onChange={(r) => setOtherRecipes({ ...chosen, relations: r })} recipes={recipes} stage="relations" none="none" />
              </label>
              <label>
                Sources <RecipePick value={chosen.sources} onChange={(r) => setOtherRecipes({ ...chosen, sources: r })} recipes={recipes} stage="sources" none="none" />
              </label>
              <div>
                Formats <FormatsPick value={chosen.formats} onChange={(f) => setOtherRecipes({ ...chosen, formats: f })} recipes={recipes} />
              </div>
            </>
          )}
        </div>
        <p className="muted small">Step options, ticked as this run has them (the ones the recipes above have). Fork uses these too.</p>
        <StepOptionsForm value={otherOptions ?? config.stepOptions ?? {}} onChange={setOtherOptions} recipe={chosen.recipe} relations={chosen.relations} sources={chosen.sources} onRows={setOptionRows} />
        {(otherRecipes || otherOptions) && (
          <button className="link small" onClick={() => { setOtherRecipes(null); setOtherOptions(null) }}>
            back to this run&apos;s recipes and step options
          </button>
        )}
      </details>
      <details>
        <summary>Fork or rerun with another model per step (effort, max tokens){otherApi ? `: ${apiChosen(otherApi) ? apiSummary(otherApi) : 'each step as its brief says'}` : ' (now: the same as this run)'}</summary>
        <p className="muted small">Set here, Fork and Rerun above use these instead of this run&apos;s. A step whose settings change is written again (its reply is not reused).</p>
        <ApiSettingsForm value={otherApi ?? config.api ?? {}} onChange={setOtherApi} recipe={config.recipe ?? 'game'} relations={config.relations ?? ''} sources={config.sources ?? ''} formats={(config.formats ?? []).map((f) => f.recipe)} />
        {otherApi && (
          <button className="link small" onClick={() => setOtherApi(null)}>
            back to this run&apos;s settings
          </button>
        )}
      </details>
      <div className="bar">
        <input value={newLabel} onChange={(e) => setNewLabel(e.target.value)} placeholder={autoLabel} size={Math.min(70, Math.max(30, autoLabel.length))} title="The new run's name; empty: named by what changed" />
        <button onClick={rerun}>{changes.length ? 'Start on the same input' : 'Rerun on the code as it is now'}</button>
        <span className="muted small">written by</span>
        <select value={rerunWriter} onChange={(e) => setRerunWriter(e.target.value as 'manual' | 'api' | 'batch')}>
          <option value="manual">nobody yet: stop at the first new step and show what it would cost</option>
          <option value="api" disabled={!settings?.hasKey}>
            Claude through the API{settings?.hasKey ? '' : ' (needs ANTHROPIC_API_KEY)'}
          </option>
          <option value="batch" disabled={!settings?.hasKey}>
            Claude through the Batches API, half price, slower
          </option>
        </select>
        <span title="The new run's budget (empty: the lab default; none: no budget)">
          budget $<input value={rerunBudget} onChange={(e) => setRerunBudget(e.target.value)} size={6} className="narrow" placeholder={settings?.budget != null ? `${settings.budget} (default)` : 'none'} />
        </span>
      </div>
      <p className="muted small">
        {expectedCost(summary?.totals.usd ?? null, config.writer.name, changes.length > 0)}
      </p>
      <Cli command={commandFor({ kind: 'rerun', run: id, label: newLabel.trim() || autoLabel, writer: rerunWriter === 'manual' ? undefined : rerunWriter, ...recipesAsked, ...(otherApi ? { api: cleanApi(otherApi) } : {}), ...optionsAsked, ...rerunBudgetAsked })} />
      <ErrorLine error={error} />
      {job && (
        <details className="panel" open={running}>
          <summary>
            {running ? (job.stopping ? 'Stopping' : 'Running') : job.error ? `Failed: ${job.error}` : `Finished: ${job.status}`} ({job.lines.length} lines)
          </summary>
          <pre className="log">{job.lines.join('\n')}</pre>
        </details>
      )}
      <div className="stages">
        <Stage n={0} title="Game logs" note="The export, and the slice cut from it" active={pick.stage === 0} onClick={() => setPick({ stage: 0 })} />
        <Stage n={1} title="Translate" note="The told events: what the engine says happened" active={pick.stage === 1} onClick={() => setPick({ stage: 1 })} />
        <div className="stage">
          <div className="stage-title">2 · Base annals</div>
          {view.steps.map((s) => (
            <button key={s.step} className={`step ${pick.stage === 2 && pick.step === s.step ? 'active' : ''}`} onClick={() => setPick({ stage: 2, step: s.step })}>
              <span>Turn {s.turn}{s.actor ? ` · ${s.actor}` : ''}</span>
              <span className={`status ${s.status}`}>{s.status}</span>
              {s.stale && <span className="tag stale">stale</span>}
              {marks.turns?.[itemKey(s.step)] && <span className="tag mark">your mark {marks.turns[itemKey(s.step)].mark}</span>}
              <span className="muted small">
                {s.checks ? `${s.checks.entries} entries · ${s.checks.errors.length + s.checks.problems.length} issues` : (s.why ?? '')} · {s.briefTokens} brief tokens{s.metrics?.usd != null ? ` · ${money(s.metrics.usd)}` : ''}
              </span>
            </button>
          ))}
          {!view.steps.length && <p className="muted small">No steps yet: run it.</p>}
          <button className={`step ${pick.stage === 'run' ? 'active' : ''}`} onClick={() => setPick({ stage: 'run' })}>
            The whole annals, ledger, summary and recipe
          </button>
        </div>
        <div className={`stage ${view.relations.length || config.relations ? '' : 'disabled'}`}>
          <div className="stage-title">2b · Relations</div>
          {view.relations.map((s) => (
            <button key={s.step} className={`step ${pick.stage === 2 && pick.step === s.step ? 'active' : ''}`} onClick={() => setPick({ stage: 2, step: s.step })}>
              <span>After turn {s.turn}</span>
              <span className={`status ${s.status}`}>{s.status}</span>
              {s.stale && <span className="tag stale">stale</span>}
              <span className="muted small">
                {s.relations ? `${s.relations.entries} entries · ${Object.entries(s.relations.phases).map(([k, n]) => `${n} ${k}`).join(', ')} · ${s.relations.problems.length + s.relations.errors.length} issues` : (s.why ?? '')}
                {s.metrics?.usd != null ? ` · ${money(s.metrics.usd)}` : ''}
              </span>
            </button>
          ))}
          {!view.relations.length && <p className="muted small">{config.relations ? 'No relations yet: they come once two peoples have met.' : 'No relations in this run: start one with a relations recipe.'}</p>}
        </div>
        <div className={`stage ${view.sources.length || config.sources ? '' : 'disabled'}`}>
          <div className="stage-title">3 · Invented annals</div>
          {view.sources.map((s) => (
            <button key={s.step} className={`step ${pick.stage === 3 && pick.step === s.step ? 'active' : ''}`} onClick={() => setPick({ stage: 3, step: s.step })}>
              <span>
                After turn {s.turn}: {s.subject ?? s.step.split('/').pop()}
              </span>
              <span className={`status ${s.status}`}>{s.status}</span>
              {s.stale && <span className="tag stale">stale</span>}
              {marks.turns?.[itemKey(s.step)] && <span className="tag mark">your mark {marks.turns[itemKey(s.step)].mark}</span>}
              <span className="muted small">
                {s.sources ? `${s.sources.points} critique points · ${s.sources.sources} kept · ${s.sources.rejected} rejected` : (s.why ?? '')}
                {s.metrics?.usd != null ? ` · ${money(s.metrics.usd)}` : ''}
              </span>
            </button>
          ))}
          {!view.sources.length && <p className="muted small">{config.sources ? 'No sources yet: they come one turn late, after the second turn of annals.' : 'No sources in this run: start one with a sources recipe.'}</p>}
        </div>
        <div className={`stage ${view.formats.length || config.formats?.length ? '' : 'disabled'}`}>
          <div className="stage-title">4 · Formats</div>
          {view.formats.map((s) => (
            <button key={s.step} className={`step ${pick.stage === 4 && pick.step === s.step ? 'active' : ''}`} onClick={() => setPick({ stage: 4, step: s.step })}>
              <span>
                {itemLabel({ turn: s.turn, stage: 'formats', pass: s.step, ...(s.format?.about ? { subject: s.format.about } : {}) })}
                {s.recipe && s.recipe !== s.step.split('/')[1] && <span className="muted small"> ({s.recipe})</span>}
              </span>
              <span className={`status ${s.status}`}>{s.status}</span>
              {s.stale && <span className="tag stale">stale</span>}
              {marks.turns?.[itemKey(s.step)] && <span className="tag mark">your mark {marks.turns[itemKey(s.step)].mark}</span>}
              <span className="muted small">
                {s.format && !s.format.errors.length ? `“${s.format.title}” · ${s.format.words} words · from ${s.format.material.entries} entries, ${s.format.material.sources} sources` : (s.why ?? s.format?.errors.join(' ') ?? '')}
                {s.metrics?.usd != null ? ` · ${money(s.metrics.usd)}` : ''}
              </span>
            </button>
          ))}
          {!view.formats.length && <p className="muted small">{config.formats?.length ? 'No formats yet: they come after all the annals.' : 'No formats in this run yet: add one below.'}</p>}
          <div className="add-format">
            <span className="muted small">Add a format (the annals stay as they are):</span>
            <FormatsPick value={addFormat} onChange={setAddFormat} recipes={recipes} />
            <button disabled={running || !addFormat.length} onClick={addFormats}>
              Add and run
            </button>
            {addFormat.length > 0 && <Cli command={commandFor({ kind: 'resume', run: id, formats: addFormat, writer, from: writer === 'replay' ? from : undefined, ...budgetAsked })} />}
          </div>
        </div>
      </div>
      {pick.stage === 0 && <Files id={id} paths={view.files.filter((f) => f.startsWith('0-game/') && f !== '0-game/game.json').concat('run.json')} />}
      {pick.stage === 1 && <Files id={id} paths={view.files.filter((f) => f.startsWith('1-story/'))} />}
      {pick.stage === 'run' && <Files id={id} paths={['summary.md', 'histories.md', 'witnesses.md', 'names.md', 'annals.md', 'wording.md', 'ledger.md', 'relations.md', 'sources.md', 'formats.md'].filter((f) => view.files.includes(f))} />}
      {pick.stage === 'run' && view.files.some((f) => f.startsWith('2-witnesses/')) && <Files id={id} paths={view.files.filter((f) => f.startsWith('2-witnesses/'))} />}
      {pick.stage === 'run' && <RunRecipe key={view.summary?.steps.at(-1)?.at ?? ''} id={id} onSaved={(child) => (child ? (location.hash = `#/run/${enc(child)}`) : load())} />}
      {pick.stage === 'run' && config.relations && <RunRecipe key={`r${view.summary?.relationPasses?.at(-1)?.at ?? ''}`} id={id} path="recipe.relations.json" onSaved={(child) => (child ? (location.hash = `#/run/${enc(child)}`) : load())} />}
      {pick.stage === 'run' && config.sources && <RunRecipe key={`s${view.summary?.sourcePasses?.at(-1)?.at ?? ''}`} id={id} path="recipe.sources.json" onSaved={(child) => (child ? (location.hash = `#/run/${enc(child)}`) : load())} />}
      {step && <StepPanel key={`${step.step}-${step.at}`} id={id} step={step} open={linked} mark={marks.turns?.[itemKey(step.step)]} onMarked={load} onOpenStep={(s) => setPick({ stage: s.startsWith('4-') ? 4 : s.startsWith('3-') ? 3 : 2, step: s })} onSaved={(child) => (child ? (location.hash = `#/run/${enc(child)}`) : load())} />}
    </main>
  )
}

function Stage({ n, title, note, active, disabled, onClick }: { n: number; title: string; note: string; active?: boolean; disabled?: boolean; onClick?: () => void }) {
  return (
    <div className={`stage ${disabled ? 'disabled' : ''}`}>
      <div className="stage-title">
        {n} · {title}
      </div>
      <button className={`step ${active ? 'active' : ''}`} disabled={disabled} onClick={onClick}>
        <span className="muted small">{note}</span>
      </button>
    </div>
  )
}

function useFile(id: string, path: string | null): [string | null, () => void] {
  const [text, setText] = useState<string | null>(null)
  const load = useCallback(() => {
    if (!path) return
    call<{ text: string | null }>('GET', `/api/runs/${enc(id)}/file?path=${enc(path)}`).then((r) => setText(r.text), () => setText(null))
  }, [id, path])
  useEffect(load, [load])
  return [text, load]
}

/**
 * A text of the run as an ebook to hear in ElevenReader (src/listen.ts).
 * ElevenReader takes no texts from another program, so the lab hands you the
 * file: through the device's share menu where the browser can share an .epub
 * (Lior, 22 Dec 2026: "Is there a way to open the iPhone share menu?"), which
 * it only can on an https page, else as a download, saying where it goes.
 * `what`: the text's name, for the buttons at the top of a run.
 */
function Listen({ id, path, what }: { id: string; path: string; what?: string }) {
  const [saved, setSaved] = useState(false)
  const [ready, setReady] = useState<File | null>(null)
  const [error, setError] = useState<string | null>(null)
  if (!listenable(path)) return null
  const href = `/api/runs/${enc(id)}/listen?path=${enc(path)}`
  const share = async (file: File) => {
    try {
      await navigator.share({ files: [file] })
      setReady(null)
    } catch (e) {
      // Closed without sharing: nothing to say. Refused because making the book outlasted the tap: a second tap shares it.
      if (e instanceof DOMException && e.name === 'AbortError') return
      if (e instanceof DOMException && e.name === 'NotAllowedError' && !ready) setReady(file)
      else setError(`Sharing failed: ${e instanceof Error ? e.message : String(e)}`)
    }
  }
  const make = async () => {
    setError(null)
    try {
      const res = await fetch(href)
      if (!res.ok) throw new Error((await res.json()).error ?? res.statusText)
      const name = /filename="([^"]+)"/.exec(res.headers.get('content-disposition') ?? '')?.[1] ?? 'chronicle.epub'
      await share(new File([await res.blob()], name, { type: EPUB }))
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }
  const title = `This text as an .epub to open in ElevenReader, without ids, event numbers and checks. Command line: ${commandFor({ kind: 'listen', run: id, path })}`
  return (
    <>
      {canShareEpub() && (
        <>
          <button className={what ? '' : 'link small'} onClick={() => void (ready ? share(ready) : make())} title={title}>
            {ready ? 'Ready: tap to share' : what ? `Listen to the ${what}: share` : 'Listen: share'}
          </button>{' '}
        </>
      )}
      <a className={what ? 'button' : 'small'} href={href} download onClick={() => setSaved(true)} title={title}>
        {canShareEpub() ? 'Save (.epub)' : what ? `Listen to the ${what} (.epub)` : 'Listen (.epub)'}
      </a>{' '}
      {error && <span className="error small">{error} </span>}
      {saved && (
        <span className="muted small">
          Open the file with the ElevenReader app (on a phone: the file&apos;s Share button), or upload it at <a href="https://elevenreader.io" target="_blank" rel="noreferrer">elevenreader.io</a>.{' '}
        </span>
      )}
    </>
  )
}

const EPUB = 'application/epub+zip'

/** Whether this browser can hand an .epub to the device's share menu: Safari can, Chrome refuses the type, and none can over plain http. */
function canShareEpub(): boolean {
  try {
    return Boolean(navigator.canShare?.({ files: [new File([''], 'a.epub', { type: EPUB })] }))
  } catch {
    return false
  }
}

function Files({ id, paths }: { id: string; paths: string[] }) {
  const [tab, setTab] = useState(paths[0] ?? null)
  const [text] = useFile(id, tab)
  if (!paths.length) return <p className="muted">Nothing here yet: run it.</p>
  return (
    <div className="panel">
      <Tabs tabs={paths} active={tab} onPick={setTab} />
      <FileText path={tab} text={text ?? ''} extra={tab && text ? <Listen id={id} path={tab} /> : undefined} />
    </div>
  )
}

function Tabs({ tabs, active, onPick, label }: { tabs: string[]; active: string | null; onPick: (t: string) => void; label?: (t: string) => ReactNode }) {
  return (
    <div className="tabs">
      {tabs.map((t) => (
        <button key={t} className={t === active ? 'active' : ''} onClick={() => onPick(t)}>
          {label ? label(t) : t}
        </button>
      ))}
    </div>
  )
}

const STEP_TABS = ['brief.md', 'system.md', 'reply.md', 'thinking.md', 'output.md', 'result.md', 'setup.md', 'material.md', 'checks.json', 'metrics.json', 'fix.md', 'reply.fixed.md', 'thinking.fixed.md', 'parsed.json', 'rolls.json', 'step.json']

/** One annals turn: its recipe's chain of steps, then the picked step's files. */
/** `open`: the step a link opened (its folder in the pass), its reply shown, or its brief and model advice (`advice`). */
function StepPanel({ id, step, open, mark, onMarked, onSaved, onOpenStep }: { id: string; step: RunView['steps'][number]; open?: { folder: string; advice: boolean }; mark?: TurnMarkValue; onMarked: () => void; onSaved: (child?: string) => void; onOpenStep: (step: string) => void }) {
  const firstLlm = step.chain.find((c) => c.kind === 'llm')
  const stopped = step.chain.find((c) => c.status === 'waiting' || c.status === 'failed')
  const opened = open ? step.chain.find((c) => c.folder === open.folder) : undefined
  const [pick, setPick] = useState((opened ?? stopped ?? firstLlm ?? step.chain[0]).folder)
  const current = step.chain.find((c) => c.folder === pick) ?? step.chain[0]
  return (
    <div className="panel">
      <div className="bar">
        <strong>{step.format !== undefined || step.step.startsWith('4-') ? `${itemLabel({ turn: step.turn, stage: 'formats', pass: step.step, ...(step.format?.about ? { subject: step.format.about } : {}) })}${step.recipe ? ` (recipe ${step.recipe})` : ''}` : step.subject ? `After turn ${step.turn}: sources for ${step.subject}` : step.step.startsWith('2-relations/') ? `After turn ${step.turn}: relations` : `Turn ${step.turn}${step.actor ? ` · ${step.actor}` : ''}`}</strong>
        <span className={`status ${step.status}`}>{step.status}</span>
        {step.why && <span className="muted">{step.why}</span>}
        {(step.checks || step.sources || step.relations || (step.format && !step.format.errors.length)) && <TurnMark run={id} turn={itemKey(step.step)} value={mark} onSaved={onMarked} />}
      </div>
      {step.chain.length > 1 && (
        <div className="chain">
          {step.chain.map((c, k) => (
            <span key={c.folder} className="chain-step">
              {k > 0 && <span className="arrow">→</span>}
              <button className={`step ${c.folder === pick ? 'active' : ''}`} onClick={() => setPick(c.folder)}>
                <span>
                  {c.name} <span className="muted small">{c.kind === 'code' ? c.use : 'llm'}</span>
                </span>
                <span className={`status ${c.status}`}>{c.status}</span>
                {c.changed ? <span className="tag">edited since it ran</span> : c.stale && <span className="tag stale">stale: Run redoes it</span>}
                {c.kind === 'llm' && c.metrics?.model && <span className="muted small" title={`What this step ran with: ${c.metrics.model}, effort ${c.metrics.effort}`}>{c.metrics.model.replace(/^claude-/, '')} · {c.metrics.effort}</span>}
                {c.metrics?.usd != null && <span className="muted small">{money(c.metrics.usd)}</span>}
              </button>
            </span>
          ))}
        </div>
      )}
      <StepFiles key={`${current.folder}-${step.at}`} id={id} pass={step.step} step={current} show={opened && current === opened ? (open?.advice ? 'advice' : 'reply') : undefined} onSaved={onSaved} onOpenStep={onOpenStep} />
    </div>
  )
}

/** `show`: what a link opened the step for: its reply, or its brief with the model advice. */
function StepFiles({ id, pass, step, show, onSaved, onOpenStep }: { id: string; pass: string; step: RunView['steps'][number]['chain'][number]; show?: 'reply' | 'advice'; onSaved: (child?: string) => void; onOpenStep: (step: string) => void }) {
  const llm = step.kind === 'llm'
  const tabs = STEP_TABS.filter((t) => step.files.includes(t) || (llm && t === 'reply.md'))
  const [tab, setTab] = useState(llm ? (show === 'reply' || (!show && step.status === 'waiting') ? 'reply.md' : 'brief.md') : step.files.includes('result.md') ? 'result.md' : (tabs[0] ?? 'step.json'))
  const dir = step.folder ? `${pass}/${step.folder}` : pass
  const path = (f: string) => `${dir}/${f}`
  const [text, reload] = useFile(id, path(tab))
  const [override] = useFile(id, llm ? path('brief.override.md') : null)
  // Claude's reasoning summary (thinking.md: kept for reading only, never fed to a later step), shown under the reply too (Lior, 12 Dec 2026),
  // with the fix round's (thinking.fixed.md) when the step had one; without either, the line says why this step has none (reasoning.ts).
  const [reasoning] = useFile(id, llm && tab === 'reply.md' && step.files.includes('thinking.md') ? path('thinking.md') : null)
  const [fixReasoning] = useFile(id, llm && tab === 'reply.md' && step.files.includes('thinking.fixed.md') ? path('thinking.fixed.md') : null)
  const transforms = useTransforms()
  // A code step's output can be edited (output.override.md), except the step that keeps the turn: its output is the result.
  const editable = !llm && step.files.includes('output.md') && !transforms.find((t) => t.name === step.use)?.keeps
  const [outputOverride, reloadOverride] = useFile(id, editable ? path('output.override.md') : null)
  const [editingOutput, setEditingOutput] = useState(false)
  const [editingReply, setEditingReply] = useState(false)
  return (
    <>
      {step.why && step.why !== '' && <p className="muted small">{step.why}</p>}
      {step.files.includes('brief.override.md') && <span className="tag">brief edited</span>}
      {step.files.includes('output.override.md') && <span className="tag">output edited</span>}
      <Tabs tabs={tabs} active={tab} onPick={setTab} label={(t) => (t === 'thinking.md' ? 'reasoning' : t === 'thinking.fixed.md' ? 'reasoning (fix round)' : t.replace(/\.(md|json)$/, ''))} />
      {tab === 'brief.md' && text !== null && <Brief id={id} pass={pass} dir={dir} brief={text} override={override} advise={show === 'advice'} onSaved={onSaved} onOpenStep={onOpenStep} />}
      {tab === 'reply.md' && text && !editingReply && (
        <>
          <div className="bar">
            <span className="muted">The reply as Claude wrote it (or as pasted).</span>
            <button onClick={() => setEditingReply(true)}>Edit the reply</button>
          </div>
          {reasoning && (
            <details className="panel">
              <summary>Claude&apos;s reasoning (summary)</summary>
              <Markdown text={reasoning} />
            </details>
          )}
          {fixReasoning && (
            <details className="panel">
              <summary>Claude&apos;s reasoning in the fix round</summary>
              <Markdown text={fixReasoning} />
            </details>
          )}
          {!step.files.includes('thinking.md') && step.files.includes('thinking.fixed.md') && <p className="muted small">The first reply came without reasoning (Claude chose not to think); only the fix round&apos;s was kept.</p>}
          {(reasoning || fixReasoning) && step.reasoning?.from && <p className="muted small">Reasoning copied from run {step.reasoning.from}.</p>}
          {!reasoning && !fixReasoning && !step.files.includes('thinking.md') && !step.files.includes('thinking.fixed.md') && <p className="muted small">No reasoning summary for this reply. {step.reasoning?.note ?? 'It was pasted, replayed or reused, written before the lab kept them, or Claude answered without thinking.'}</p>}
          <Markdown text={text} />
        </>
      )}
      {tab === 'reply.md' && (!text || editingReply) && <Editor key={text ?? ''} id={id} path={path('reply.md')} initial={text ?? ''} what="reply" onSaved={(child) => (setEditingReply(false), child ? onSaved(child) : (reload(), onSaved()))} onCancel={text ? () => setEditingReply(false) : undefined} />}
      {tab === 'output.md' && editable && editingOutput && (
        <>
          <p className="muted small">The edited output is saved as output.override.md and handed to the next steps in place of what the engine made. Save it empty to go back to the engine&apos;s.</p>
          <Editor id={id} path={path('output.override.md')} initial={outputOverride ?? text ?? ''} what="output" onSaved={(child) => (setEditingOutput(false), child ? onSaved(child) : (reloadOverride(), onSaved()))} onCancel={() => setEditingOutput(false)} />
        </>
      )}
      {tab === 'output.md' && editable && !editingOutput && (
        <>
          <div className="bar">
            <span className="muted">{outputOverride !== null ? 'This is the edited output, handed on in place of the engine’s.' : 'What this step hands to the next ones.'}</span>
            <button onClick={() => setEditingOutput(true)}>Edit the output</button>
          </div>
          <Markdown text={outputOverride ?? text ?? ''} />
        </>
      )}
      {(tab === 'thinking.md' || tab === 'thinking.fixed.md') && <p className="muted small">Claude&apos;s reasoning summary for this reply, kept for reading only: no later step ever reads it.</p>}
      {tab !== 'brief.md' && tab !== 'reply.md' && !(tab === 'output.md' && editable) && <FileText path={tab} text={text ?? ''} extra={text ? <Listen id={id} path={path(tab)} /> : undefined} />}
    </>
  )
}

/** The run's own recipe (recipe.json): read, or edited for this run (a fork by default), checked before it is saved. */
function RunRecipe({ id, onSaved, path = 'recipe.json' }: { id: string; onSaved: (child?: string) => void; path?: string }) {
  const [text] = useFile(id, path)
  const [editing, setEditing] = useState(false)
  if (text === null) return <p className="muted">This run has no recipe yet: run it (it takes the one it was started with).</p>
  return (
    <div className="panel">
      <div className="bar">
        <strong>This run&apos;s {path === 'recipe.json' ? 'annals' : path === 'recipe.relations.json' ? 'relations' : 'sources'} recipe</strong>
        <span className="muted small">A copy taken when the run first ran. Edit it here to try other templates or settings on this run alone (the recipe file stays as it is); then Run, and the steps whose prompts change run again.</span>
        {!editing && <button onClick={() => setEditing(true)}>Edit this run&apos;s recipe</button>}
      </div>
      {editing ? <Editor id={id} path={path} initial={text} what="recipe" onSaved={(child) => (setEditing(false), onSaved(child))} onCancel={() => setEditing(false)} /> : <FileText path="recipe.json" text={text} />}
    </div>
  )
}

/** `advise`: the model advice open from the start (a link to it). */
function Brief({ id, pass, dir, brief, override, advise = false, onSaved, onOpenStep }: { id: string; pass: string; dir: string; brief: string; override: string | null; advise?: boolean; onSaved: (child?: string) => void; onOpenStep: (step: string) => void }) {
  const [editing, setEditing] = useState(false)
  const [tracing, setTracing] = useState(false)
  const [advising, setAdvising] = useState(advise)
  const shown = override ?? brief
  const parts = briefParts(shown)
  if (editing)
    return (
      <>
        <p className="muted small">The edited brief is saved as brief.override.md and sent in place of the engine's brief. Save it empty to go back to the engine's brief.</p>
        <Editor id={id} path={`${dir}/brief.override.md`} initial={shown} what="brief" onSaved={(child) => (setEditing(false), onSaved(child))} onCancel={() => setEditing(false)} />
      </>
    )
  return (
    <>
      <div className="bar">
        <span className="muted">
          {parts.reduce((n, p) => n + p.tokens, 0)} tokens in {parts.length} sections{override !== null && ' · this is the edited brief'}
        </span>
        <button onClick={() => setTracing((t) => !t)}>{tracing ? 'By section' : 'Where each line and word comes from'}</button>
        <CopyText text={shown} label="Copy the whole brief" />
        <button onClick={() => setEditing(true)}>Edit the brief</button>
        <button onClick={() => setAdvising((a) => !a)}>{advising ? 'Hide the model advice' : 'Which model fits this brief?'}</button>
      </div>
      {advising && <ModelAdvice id={id} pass={pass} folder={dir === pass ? '' : dir.slice(pass.length + 1)} />}
      {tracing ? <Origins id={id} step={pass} onOpenStep={onOpenStep} /> : parts.map((p, i) => (
        <details key={i} className="section">
          <summary>
            <span>{p.title}</span>
            <span className="muted small">{p.tokens} tokens</span>
          </summary>
          <Markdown text={p.text} />
        </details>
      ))}
    </>
  )
}

interface AdviceView { key: string; system: string; prompt: string; tokens: number; advice: string | null; thinking: string | null; parsed: { model?: string; effort?: string; maxTokens?: number; why?: string } | null; setting: string | null; job: Job | null }

/**
 * Claude's view of which model, effort and reply budget fit this step's brief
 * (modelAdvice.ts): copy the prompt to ask it in a chat and paste the answer,
 * or ask through the API: by default as a batch (half price, can take
 * minutes), or directly from the button's side menu. The answer is kept
 * beside the step as model-advice.md; no run reads it.
 */
function ModelAdvice({ id, pass, folder }: { id: string; pass: string; folder: string }) {
  const [view, setView] = useState<AdviceView | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [how, setHow] = useState<'batch' | 'api'>('batch')
  const [pasting, setPasting] = useState<string | null>(null)
  const [job, setJob] = useState<Job | null>(null)
  const query = `pass=${enc(pass)}&folder=${enc(folder)}`
  const load = () =>
    call<AdviceView>('GET', `/api/runs/${enc(id)}/model-advice?${query}`).then(
      (v) => (setView(v), setJob((j) => v.job ?? (j?.done ? j : null))),
      (e: Error) => setError(e.message),
    )
  useEffect(() => {
    void load()
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- `load` reads only these three
  }, [id, pass, folder])
  // While Claude is asked, the job is polled; when it ends, the advice is read again.
  useEffect(() => {
    if (!job || job.done) return
    const t = setInterval(() => {
      call<Job>('GET', `/api/jobs/${enc(job.id)}`).then(
        (j) => {
          setJob(j)
          if (j.done) void load()
        },
        (e: Error) => setError(e.message),
      )
    }, 2000)
    return () => clearInterval(t)
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- a poll per job, not one per answer about it
  }, [job?.id, job?.done])
  const ask = async (writer: 'batch' | 'api' = how) => {
    setError(null)
    try {
      const v = await call<AdviceView>('POST', `/api/runs/${enc(id)}/model-advice`, { pass, folder, writer })
      setView(v)
      setJob(v.job)
    } catch (e) {
      setError((e as Error).message)
    }
  }
  const savePasted = async () => {
    setError(null)
    try {
      await call('PUT', `/api/runs/${enc(id)}/file?path=${enc(`${folder ? `${pass}/${folder}` : pass}/model-advice.md`)}`, { text: pasting ?? '' })
      setPasting(null)
      await load()
    } catch (e) {
      setError((e as Error).message)
    }
  }
  if (!view) return <div className="panel">{error ? <ErrorLine error={error} /> : <span className="muted">Building the prompt…</span>}</div>
  const asking = Boolean(job && !job.done)
  const batchWaited = asking && Boolean(job?.lines[0]?.includes('Batches API'))
  return (
    <div className="panel">
      <div className="bar">
        <strong>Which model fits {view.key}?</strong>
        <span className="muted small">About {view.tokens} tokens: the brief, its system prompt, what it last ran with and cost, and its reply.</span>
        <CopyText text={`${view.system}\n\n---\n\n${view.prompt}`} label="Copy the prompt" />
        <span className="split">
          <button onClick={() => ask()} disabled={asking}>
            {asking ? 'Asking Claude…' : `${view.advice ? 'Ask again' : 'Ask Claude'} ${how === 'batch' ? 'as a batch' : 'directly'}`}
          </button>
          <select value={how} onChange={(e) => setHow(e.target.value as 'batch' | 'api')} disabled={asking} title="How to send it: a batch is half price and can take minutes; directly answers in a minute or so">
            <option value="batch">batch</option>
            <option value="api">direct</option>
          </select>
        </span>
        {job && asking && <StopButton job={job} onStopped={setJob} />}
        {batchWaited && (
          <button onClick={() => ask('api')} title="Ask now, directly; the batch being waited on is dropped, its answer too if it comes">
            Ask directly instead
          </button>
        )}
        <button onClick={() => setPasting(pasting === null ? '' : null)}>{pasting === null ? 'Paste an answer' : 'Cancel pasting'}</button>
      </div>
      {job && (asking || job.error || job.status === 'waiting') && <p className="muted small">{job.lines.at(-1)}</p>}
      <ErrorLine error={error ?? job?.error ?? null} />
      {pasting !== null && (
        <div className="editor">
          <textarea value={pasting} onChange={(e) => setPasting(e.target.value)} rows={12} spellCheck={false} placeholder="The answer from a chat, ending with its json block" />
          <div className="bar">
            <button onClick={savePasted} disabled={!pasting.trim()}>Keep this answer</button>
          </div>
        </div>
      )}
      {view.setting && (
        <p>
          Suggested: <code>{view.setting}</code> <CopyText text={`--api ${view.setting}`} label="copy as --api" />
          <span className="muted small"> Set it under Model per step when you start a run, or under "another model per step" to fork or rerun one.</span>
        </p>
      )}
      {view.thinking && (
        <details className="panel">
          <summary>Claude&apos;s reasoning (summary)</summary>
          <Markdown text={view.thinking} />
        </details>
      )}
      {view.advice ? <Markdown text={view.advice} /> : <p className="muted small">No advice for this step yet.</p>}
      <details className="section">
        <summary>
          <span>The prompt</span>
        </summary>
        <FileText path="system.txt" text={view.system} />
        <FileText path="prompt.txt" text={view.prompt} />
      </details>
    </div>
  )
}

/** The brief line by line, each marked: the engine's, carried from an earlier reply (linked), or written by hand. */
function Origins({ id, step, onOpenStep }: { id: string; step: string; onOpenStep: (step: string) => void }) {
  const [data, setData] = useState<BriefOrigins | null>(null)
  const [onlyCarried, setOnlyCarried] = useState(false)
  useEffect(() => {
    call<BriefOrigins>('GET', `/api/runs/${enc(id)}/origins?step=${enc(step)}`).then(setData, () => setData(null))
  }, [id, step])
  if (!data) return <p className="muted">Loading…</p>
  const carried = Object.entries(data.carried)
  const hand = data.lines.filter((l) => l.from.kind === 'hand').length
  return (
    <>
      <p className="small">
        <span className="origin engine">engine</span> built by the engine from the game · <span className="origin ledger">ledger</span> and <span className="origin entry">annal</span> carried from an earlier reply
        {hand > 0 && (
          <>
            {' '}
            · <span className="origin hand">by hand</span> {hand} lines of the edited brief
          </>
        )}
 · <span className="rolled-legend">rolled</span> words the engine rolled (hover for what they were rolled from). Carried here: {carried.length ? carried.map(([s, n]) => `${n} lines from turn ${Number(/turn-(\d+)/.exec(s)?.[1] ?? 0)}`).join(', ') : 'nothing'}.{' '}
        <label>
          <input type="checkbox" checked={onlyCarried} onChange={(e) => setOnlyCarried(e.target.checked)} /> only lines not from the engine
        </label>
      </p>
      <div className="trace">
        {data.lines.map((l, i) =>
          onlyCarried && l.from.kind === 'engine' ? null : (
            <div key={i} className={`trace-line ${l.from.kind}`}>
              <span className="trace-from">
                {l.from.kind === 'ledger' || l.from.kind === 'entry' ? (
                  <button className="link" onClick={() => onOpenStep((l.from as { step: string }).step)} title="Open the step whose reply wrote this line">
                    turn {l.from.turn} {l.from.kind === 'entry' ? 'annal' : 'ledger'}
                  </button>
                ) : l.from.kind === 'hand' ? (
                  'by hand'
                ) : (
                  ''
                )}
              </span>
              <span className="trace-text">{l.text ? <Marked text={l.text} marks={l.rolls} rolls={data.rolls} /> : ' '}</span>
            </div>
          ),
        )}
      </div>
      <details className="section">
        <summary>All {data.rolls.length} rolls made for this brief</summary>
        <table className="compare">
          <thead>
            <tr>
              <th>What</th>
              <th>Chosen</th>
              <th>From</th>
              <th>In this brief</th>
            </tr>
          </thead>
          <tbody>
            {data.rolls.map((r, i) => (
              <tr key={i}>
                <td>{r.what}</td>
                <td>{r.chosen}</td>
                <td className="small">{r.note ?? r.options.map((o) => o.item).join(' · ')}</td>
                <td>{r.shown ? 'yes' : 'no'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </>
  )
}

/** A line with its rolled words marked; hovering one shows what it was rolled from. */
function Marked({ text, marks, rolls }: { text: string; marks: BriefOrigins['lines'][number]['rolls']; rolls: BriefOrigins['rolls'] }) {
  if (!marks.length) return <>{text}</>
  const out: ReactNode[] = []
  let at = 0
  marks.forEach((m, i) => {
    if (m.start > at) out.push(text.slice(at, m.start))
    const r = rolls[m.roll]
    const total = r.options.reduce((t, o) => t + Math.max(0, o.weight), 0)
    out.push(
      <span key={i} className="rolled" tabIndex={0}>
        {text.slice(m.start, m.end)}
        <span className="roll-pop">
          <strong>{r.what}</strong> rolled from {r.options.length ? `${r.options.length} options` : 'a range'}
          {r.note && <div className="muted">{r.note}</div>}
          {r.options.length > 0 && (
            <ul>
              {r.options.map((o, k) => (
                <li key={k} className={o.item === r.chosen ? 'chosen' : ''}>
                  {o.item} <span className="muted">{total ? `${Math.round((Math.max(0, o.weight) / total) * 100)}%` : ''}</span>
                </li>
              ))}
            </ul>
          )}
          <div className="muted small">seed {r.seed}</div>
        </span>
      </span>,
    )
    at = m.end
  })
  if (at < text.length) out.push(text.slice(at))
  return <>{out}</>
}

/** `onCancel`: a Cancel button that drops the edit (nothing is saved) and goes back to the formatted view. */
function Editor({ id, path, initial, what, onSaved, onCancel }: { id: string; path: string; initial: string; what: string; onSaved: (child?: string) => void; onCancel?: () => void }) {
  const [text, setText] = useState(initial)
  const [inFork, setInFork] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const save = async () => {
    setError(null)
    try {
      let target = id
      if (inFork) target = (await call<{ id: string }>('POST', `/api/runs/${enc(id)}/fork`, { label: `${id.slice(16)}: ${what} edited` })).id
      await call('PUT', `/api/runs/${enc(target)}/file?path=${enc(path)}`, { text })
      onSaved(inFork ? target : undefined)
    } catch (e) {
      setError((e as Error).message)
    }
  }
  return (
    <div className="editor">
      <textarea value={text} onChange={(e) => setText(e.target.value)} rows={24} spellCheck={false} />
      <div className="bar">
        <label>
          <input type="checkbox" checked={inFork} onChange={(e) => setInFork(e.target.checked)} /> Save in a fork (keeps this run as it is)
        </label>
        <button onClick={save} disabled={text === initial && what === 'reply'}>
          Save the {what}
        </button>
        {onCancel && <button onClick={onCancel}>Cancel</button>}
        <span className="muted small">Then Run: this step and the ones after it run again.</span>
      </div>
      <ErrorLine error={error} />
    </div>
  )
}

// ---------------------------------------------------------------- batches

const duration = (ms: number) => (ms < 60_000 ? `${Math.round(ms / 1000)} s` : ms < 3_600_000 ? `${Math.round(ms / 6000) / 10} min` : `${Math.round(ms / 360_000) / 10} h`)
const BATCH_STATE: Record<string, string> = { waiting: 'waiting', succeeded: 'result in', errored: 'errored', expired: 'expired', canceled: 'canceled', dropped: 'dropped (answered directly)', missing: 'ended, no result', unknown: 'not waited on, no result logged' }

/** A batch with where its answer landed (batchLog.ts's batchLink): a link, or why there is none yet. */
type LinkedBatch = BatchRow & { href?: string; why?: string }

/**
 * Every batch the lab sent, newest first (Lior, 12 Dec 2026): what for, its
 * state, when it was sent, how long it took or has waited so far, what it
 * cost, and a link to its result (the step, its model advice, or the judge). Refreshes on its own while one waits; "Check now" asks the API about
 * the ones no run is polling (a stopped run, a restarted lab).
 */
function BatchesScreen() {
  const [data, setData] = useState<{ rows: LinkedBatch[]; topic: string } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [checking, setChecking] = useState(false)
  const [checked, setChecked] = useState<string | null>(null)
  const [now, setNow] = useState(Date.now())
  const load = useCallback(() => call<{ rows: LinkedBatch[]; topic: string }>('GET', '/api/batches').then(setData, (e: Error) => setError(e.message)), [])
  useEffect(() => {
    void load()
  }, [load])
  const waiting = data?.rows.some((r) => r.status === 'waiting') ?? false
  useEffect(() => {
    if (!waiting) return
    const t = setInterval(() => (setNow(Date.now()), void load()), 15_000)
    return () => clearInterval(t)
  }, [waiting, load])
  const check = async () => {
    setError(null)
    setChecking(true)
    try {
      const r = await call<{ rows: LinkedBatch[]; topic: string; checked: number; ended: number; failed?: { id: string; error: string }[] }>('POST', '/api/batches/check')
      setData(r)
      setNow(Date.now())
      setChecked(`Asked about ${r.checked} waiting batch${r.checked === 1 ? '' : 'es'}: ${r.ended} had ended.${r.failed?.length ? ` Couldn’t ask about ${r.failed.map((f) => `${f.id} (${f.error})`).join(', ')}.` : ''}`)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setChecking(false)
    }
  }
  if (!data) return <main>{error ? <ErrorLine error={error} /> : <p className="muted">Loading…</p>}</main>
  const total = data.rows.reduce((n, r) => n + (r.usd ?? 0), 0)
  return (
    <main>
      <div className="bar">
        <h1>Batches</h1>
        <span className="muted">
          {data.rows.length} sent · {data.rows.filter((r) => r.status === 'waiting').length} waiting · {money(total)} in all
        </span>
        <button onClick={check} disabled={checking || !waiting} title="Ask the API about the batches still waiting: a stopped run or a restarted lab no longer polls them. An ended one is logged; its reply is kept when its run is resumed.">
          {checking ? 'Checking…' : 'Check now'}
        </button>
        {checked && <span className="muted small">{checked}</span>}
      </div>
      <p className="muted small">
        A notice goes to ntfy when a batch&apos;s result comes in: subscribe to <a href={`https://ntfy.sh/${data.topic}`}>ntfy.sh/{data.topic}</a> in the ntfy app.
      </p>
      <ErrorLine error={error} />
      {data.rows.length === 0 ? (
        <p className="muted">No batches yet.</p>
      ) : (
        <table className="runs">
          <thead>
            <tr>
              <th>Sent</th>
              <th>For</th>
              <th>Step</th>
              <th>Model</th>
              <th>State</th>
              <th>Took</th>
              <th>Tokens</th>
              <th>Cost</th>
              <th>Result</th>
            </tr>
          </thead>
          <tbody>
            {data.rows.map((r) => (
              <tr key={r.id} title={r.id}>
                <td>{r.sentAt ? when(r.sentAt) : '–'}</td>
                <td>{r.run ? <a href={`#/run/${enc(r.run)}`}>{r.label ?? r.run}</a> : (r.label ?? <span className="muted">(sent before the log)</span>)}</td>
                <td className="small">{r.step ?? '–'}</td>
                <td className="small">
                  {r.model ?? '–'}
                  {r.effort ? ` · ${r.effort}` : ''}
                </td>
                <td>
                  <span className={`status ${r.status === 'succeeded' ? 'done' : r.status === 'waiting' ? 'waiting' : r.status === 'dropped' ? '' : 'failed'}`}>{BATCH_STATE[r.status] ?? r.status}</span>
                  {r.resumed ? <span className="muted small"> · waited on again {r.resumed}×</span> : null}
                  {r.error && <div className="muted small">{r.error}</div>}
                </td>
                <td>{r.ms != null ? duration(r.ms) : r.status === 'waiting' && r.sentAt ? `${duration(now - Date.parse(r.sentAt))} so far` : '–'}</td>
                <td className="small">{r.input != null ? `${r.input} in · ${r.output} out` : '–'}</td>
                <td>{r.usd != null ? money(r.usd) : '–'}</td>
                <td className="small">{r.href ? <a href={r.href}>{r.href.startsWith('#/compare/') ? 'open the verdict' : r.href.endsWith('/advice') ? 'open the advice' : 'open the reply'}</a> : <span className="muted">{r.why ?? '–'}</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </main>
  )
}

// ---------------------------------------------------------------- marks and the judge

type TurnMarkValue = { mark: number; note?: string }

/** Your mark (1 to 5) and note for one turn of a run: the ground truth the judge is held to. */
function TurnMark({ run, turn, value, onSaved, label = 'Your mark' }: { run: string; turn: string; value?: TurnMarkValue; onSaved: () => void; label?: string }) {
  const [error, setError] = useState<string | null>(null)
  const save = (change: { mark?: number; note?: string }) => call('POST', `/api/runs/${enc(run)}/marks`, { turn, ...change }).then(onSaved, (e: Error) => setError(e.message))
  const note = () => {
    const text = prompt(`Note on ${turn}`, value?.note ?? '')
    if (text !== null) void save({ note: text })
  }
  return (
    <span className="turn-mark" title={commandFor({ kind: 'mark', run, turn, mark: value?.mark ?? 4 })}>
      <span className="muted small">{label}</span>
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} className={`mark-n ${value?.mark === n ? 'active' : ''}`} onClick={() => void save({ mark: value?.mark === n ? 0 : n })}>
          {n}
        </button>
      ))}
      {value && (
        <button className="link small" onClick={note}>
          {value.note ? `“${value.note}”` : 'add a note'}
        </button>
      )}
      {error && <span className="error small">{error}</span>}
    </span>
  )
}

const verdictText = (t: JudgeReport['turns'][number]) =>
  t.winner === 'A' || t.winner === 'B' ? `${t.winner} better` : t.winner === 'noise' ? (t.leans ? `noise (leans ${t.leans})` : 'noise') : t.winner === 'split' ? 'split' : t.winner === 'same' ? 'same text' : t.orders.some((o) => o.status === 'failed') ? 'failed' : t.orders.some((o) => o.status === 'waiting') ? 'waiting for a reply' : 'not judged'

/** The blind judge on the compare page: run it (with its cost first), then the verdict per turn, beside your marks. */
function JudgePanel({ data, settings, onChanged }: { data: CompareData; settings: Settings | null; onChanged: () => void }) {
  const [writer, setWriter] = useState<'manual' | 'api' | 'batch'>(settings?.hasKey ? 'api' : 'manual')
  const [job, setJob] = useState<Job | null>(null)
  const [error, setError] = useState<string | null>(null)
  // A judge still going when the compare page is opened again.
  useEffect(() => {
    call<Job | null>('GET', `/api/jobs?a=${enc(data.a.id)}&b=${enc(data.b.id)}`).then((j) => j && setJob(j), () => {})
  }, [data.a.id, data.b.id])
  useEffect(() => {
    if (!job || job.done) return
    const t = setTimeout(() => {
      call<Job>('GET', `/api/jobs/${job.id}`).then((j) => {
        setJob(j)
        if (j.done) onChanged()
      })
    }, 1000)
    return () => clearTimeout(t)
  }, [job, onChanged])
  const j = data.judge
  const plan = data.judgePlan
  const running = job !== null && !job.done
  const start = () => {
    setError(null)
    call<Job>('POST', '/api/judge', { a: data.a.id, b: data.b.id, writer }).then(setJob, (e: Error) => setError(e.message))
  }
  // About $5 per million prompt tokens and $25 per million out (Opus 5.5), ~1,500 tokens out per verdict.
  const estimate = (plan.todoTokens * 5 + plan.todo * 1500 * 25) / 1e6
  return (
    <details className="panel" open>
      <summary>
        The judge{' '}
        {j ? (
          <>
            · A better in {j.totals.a} turns, B better in {j.totals.b} · noise {j.totals.noise} · split {j.totals.split}
          </>
        ) : (
          '· not run yet'
        )}
      </summary>
      <p className="muted small">
        Blind: it sees each turn's two accounts as X and Y, each with the brief its run was sent (an edited brief counts: when the two differ the judge sees both and holds each account to its own), never which run wrote them. Each turn is judged twice, the order swapped, on the annals rubric (grounded, register, causes, fresh, readable: 1 to 10 each, of 50). A winner only when both orders agree by more than the noise band.
      </p>
      <div className="bar">
        <span>
          {plan.turns} turns differ · {plan.calls} calls · {plan.todo ? `${plan.todo} not judged yet, about ${plan.todoTokens.toLocaleString()} prompt tokens (~$${estimate.toFixed(2)})` : 'all judged'}
        </span>
        <select value={writer} onChange={(e) => setWriter(e.target.value as 'manual' | 'api' | 'batch')}>
          <option value="api" disabled={!settings?.hasKey}>
            Claude through the API{settings?.hasKey ? '' : ' (needs ANTHROPIC_API_KEY)'}
          </option>
          <option value="batch" disabled={!settings?.hasKey}>
            Claude through the Batches API, half price, slower
          </option>
          <option value="manual">by hand: write the briefs, I paste the replies</option>
        </select>
        <button disabled={running || plan.calls === 0} onClick={start}>
          {running ? 'Judging…' : j ? 'Judge again (changed turns only)' : 'Run the judge'}
        </button>
        {job && <StopButton job={job} onStopped={setJob} />}
      </div>
      <Cli command={commandFor({ kind: 'judge', a: data.a.id, b: data.b.id, writer: writer === 'manual' ? undefined : writer })} />
      <ErrorLine error={error ?? job?.error ?? null} />
      {job && <pre className="log">{job.lines.join('\n') || (running ? 'Starting…' : 'Nothing new to judge.')}</pre>}
      {j && (
        <>
          <p>
            Noise band ±{j.noise.band} of 50 ({j.noise.measured === null ? 'nothing measured yet' : `measured ±${j.noise.measured} from ${j.noise.samples} accounts scored twice`}
            {j.noise.prior ? '; at least the ±2 measured on 9 Dec until 4 are measured' : ''}). {j.agreement.turns ? `It agreed with your marks on ${j.agreement.agreed} of ${j.agreement.turns} turns you marked differently.` : 'Mark turns in both runs to see if it agrees with you.'} Cost {money(j.totals.usd)}{j.totals.estimated ? ' (some replies pasted)' : ''}.
          </p>
          <table className="compare">
            <thead>
              <tr>
                <th>Pass</th>
                <th>A /50</th>
                <th>B /50</th>
                <th>B − A</th>
                <th>Verdict</th>
                <th>Why (A shown first · B shown first)</th>
                <th>Your marks</th>
              </tr>
            </thead>
            <tbody>
              {j.turns.map((t) => {
                return (
                  <tr key={t.pass} className={t.winner === 'A' || t.winner === 'B' ? 'differs' : ''}>
                    <td>{itemLabel(t)}</td>
                    <td>{t.totalA ?? '–'}</td>
                    <td>{t.totalB ?? '–'}</td>
                    <td>{t.gap === undefined ? '–' : `${t.gap > 0 ? '+' : ''}${t.gap}`}</td>
                    <td>
                      <strong>{verdictText(t)}</strong>
                      {t.briefsDiffer && <div className="muted small">briefs differ: each judged against its own</div>}
                      <JudgePromptCopy a={data.a.id} b={data.b.id} pass={t.pass} />
                    </td>
                    <td className="small">
                      {t.orders.map((o) => (
                        <div key={o.order}>
                          {o.status === 'judged' ? `prefers ${o.prefers}${o.margin ? ` (${o.margin})` : ''}: ${o.reason ?? ''}` : (o.why ?? o.status)}
                          {o.status === 'judged' && [...(o.a?.canonBreaches ?? []).map((x) => `A breach: ${x}`), ...(o.b?.canonBreaches ?? []).map((x) => `B breach: ${x}`)].map((x) => (
                            <div key={x} className="error">
                              {x}
                            </div>
                          ))}
                          {o.thinking && (
                            <details>
                              <summary className="muted">the judge&apos;s reasoning ({o.order === 'a-first' ? 'A shown first' : 'B shown first'})</summary>
                              <Markdown text={o.thinking} />
                            </details>
                          )}
                        </div>
                      ))}
                    </td>
                    <td>
                      <TurnMark run={data.a.id} turn={itemKey(t.pass)} label="A" value={t.marks?.a !== undefined ? { mark: t.marks.a } : undefined} onSaved={onChanged} />
                      <TurnMark run={data.b.id} turn={itemKey(t.pass)} label="B" value={t.marks?.b !== undefined ? { mark: t.marks.b } : undefined} onSaved={onChanged} />
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          <table className="compare">
            <thead>
              <tr>
                <th>Criterion (mean, 1 to 10)</th>
                <th>A</th>
                <th>B</th>
              </tr>
            </thead>
            <tbody>
              {j.criteria.map((c) => (
                <tr key={`${c.stage}-${c.key}`}>
                  <td>
                    {c.stage === 'sources' ? 'Sources: ' : ''}
                    {c.label}
                  </td>
                  <td>{c.a}</td>
                  <td>{c.b}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </details>
  )
}

/** A pass's recipe steps lined up by name: added or removed, then each matching step's cost, time, input and output. */
function ChainCompare({ chain }: { chain: CompareData['steps'][number]['chain'] }) {
  if (!chain.length) return null
  return (
    <>
      <h3>Step by step</h3>
      <div className="chain">
        {chain.map((c, k) => (
          <span key={c.name} className="chain-step">
            {k > 0 && <span className="arrow">→</span>}
            <span className={`step ${c.only ? 'only' : ''}`}>
              {c.name} <span className="muted small">{c.kind}</span>
              {c.only && <span className="tag">only in {c.only}</span>}
              {!c.only && (c.output?.same === false || c.input?.same === false) && <span className="tag stale">differs</span>}
            </span>
          </span>
        ))}
      </div>
      {chain.map((c) => (
        <details key={c.name} className="section">
          <summary>
            <span className={c.only || c.output?.same === false || c.input?.same === false ? 'changed' : ''}>
              {c.name}
              {c.only ? ` · only in ${c.only}` : c.output?.same === false ? ' · output differs' : c.output?.same ? ' · same output' : ''}
            </span>
            <span className="muted small">{c.rows.map((r) => `${r.name} ${r.a} / ${r.b}`).join(' · ')}</span>
          </summary>
          {(
            [
              ['Input', c.input, c.inputA, c.inputB],
              ['Output', c.output, c.outputA, c.outputB],
            ] as const
          ).map(([what, t, x, y]) =>
            x === null && y === null ? null : (
              <div key={what}>
                <h4>{what}</h4>
                {t?.same ? <pre className="text">{x}</pre> : t ? <DiffLines diff={t.diff} /> : (
                  <div className="side">
                    <pre className="text">{x ?? 'Not in A.'}</pre>
                    <pre className="text">{y ?? 'Not in B.'}</pre>
                  </div>
                )}
              </div>
            ),
          )}
        </details>
      ))}
    </>
  )
}

// ---------------------------------------------------------------- compare

function CompareScreen({ a, b, settings }: { a: string; b: string; settings: Settings | null }) {
  const [data, setData] = useState<CompareData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [onlyDiff, setOnlyDiff] = useState(true)
  const load = useCallback(() => {
    call<CompareData>('GET', `/api/compare?a=${enc(a)}&b=${enc(b)}`).then(setData, (e: Error) => setError(e.message))
  }, [a, b])
  useEffect(load, [load])
  if (!data) return <main>{error ? <ErrorLine error={error} /> : <p className="muted">Loading…</p>}</main>
  const rows = (r: CompareData['settings']) => (
    <table className="compare">
      <thead>
        <tr>
          <th />
          <th>A</th>
          <th>B</th>
        </tr>
      </thead>
      <tbody>
        {r.map((x) => (
          <tr key={x.name} className={x.differs ? 'differs' : ''}>
            <td>{x.name}</td>
            <td>{x.a}</td>
            <td>{x.b}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
  const entries = onlyDiff ? data.entries.filter((e) => e.differs) : data.entries
  return (
    <main>
      <div className="bar">
        <h1>
          <a href={`#/run/${enc(data.a.id)}`}>{data.a.label}</a> (A) vs <a href={`#/run/${enc(data.b.id)}`}>{data.b.label}</a> (B)
        </h1>
        <a href={`#/compare/${enc(b)}/${enc(a)}`}>swap</a>
      </div>
      {rows(data.settings)}
      <Cli command={commandFor({ kind: 'compare', a: data.a.id, b: data.b.id })} />
      <JudgePanel data={data} settings={settings} onChanged={load} />
      <details className="panel" open={data.inputs.rows.some((r) => r.differs && r.name !== 'Code') || data.inputs.story?.same === false}>
        <summary>Inputs {data.inputs.rows.some((r) => r.differs) || data.inputs.story?.same === false ? '· they differ' : '· the same'}</summary>
        {rows(data.inputs.rows)}
        {(data.inputs.onlyA.length > 0 || data.inputs.onlyB.length > 0) && (
          <p>
            Events told only in A: {data.inputs.onlyA.map((n) => `#${n}`).join(', ') || 'none'}. Only in B: {data.inputs.onlyB.map((n) => `#${n}`).join(', ') || 'none'}.
          </p>
        )}
        {data.inputs.story && (data.inputs.story.same ? <p className="muted">The engine story is the same in both runs.</p> : <TextDiff title="The engine story differs" diff={data.inputs.story.diff} open />)}
      </details>
      {data.steps.map((s) => (
        <details key={s.step} className="panel" open={s.briefsSame === false}>
          <summary>
            {s.step} {s.briefsSame === true ? '· same brief' : s.briefsSame === false ? `· brief differs in ${s.sections.filter((x) => x.differs).length} sections` : ''}
            {s.system && !s.system.same ? ' · system prompt differs' : ''}
          </summary>
          {rows(s.rows)}
          <ChainCompare chain={s.chain} />
          {s.system && !s.system.same && <TextDiff title="The system prompt differs" diff={s.system.diff} />}
          {s.sections.length > 0 && <h3>The brief sent, section by section</h3>}
          {s.sections.map((x) => (
            <SectionCompare key={x.title} section={x} />
          ))}
        </details>
      ))}
      <div className="bar">
        <h2>The annals, entry by entry</h2>
        <label>
          <input type="checkbox" checked={onlyDiff} onChange={(e) => setOnlyDiff(e.target.checked)} /> Only entries that differ ({data.entries.filter((e) => e.differs).length} of {data.entries.length})
        </label>
      </div>
      <div className="entries">
        {entries.map((e) => (
          <div key={e.id} className="entry-row">
            <div className="entry-id">{e.id}</div>
            {[e.a, e.b].map((x, i) => (
              <div key={i} className="entry">
                {x ? (
                  <>
                    <div className="muted small">{[x.year, x.place].filter(Boolean).join(' · ')}</div>
                    {x.text}
                  </>
                ) : (
                  <span className="muted">Not in {i ? 'B' : 'A'}.</span>
                )}
              </div>
            ))}
          </div>
        ))}
      </div>
    </main>
  )
}

function TextDiff({ title, diff, open }: { title: string; diff: string[]; open?: boolean }) {
  return (
    <details className="section" open={open}>
      <summary>{title}</summary>
      <DiffLines diff={diff} />
    </details>
  )
}

function DiffLines({ diff }: { diff: string[] }) {
  return (
    <pre className="text diff">
      {diff.map((l, i) => (
        <div key={i} className={l[0] === '+' ? 'add' : l[0] === '-' ? 'del' : ''}>
          {l}
        </div>
      ))}
    </pre>
  )
}

/** One brief section in both runs: the diff, or both texts side by side. */
function SectionCompare({ section: x }: { section: CompareData['steps'][number]['sections'][number] }) {
  const [view, setView] = useState<'diff' | 'side'>(x.differs ? 'diff' : 'side')
  return (
    <details className="section">
      <summary>
        <span className={x.differs ? 'changed' : ''}>
          {x.title}
          {x.differs ? ' ≠' : ''}
        </span>
        <span className="muted small">
          {x.a ?? '–'} / {x.b ?? '–'} tokens
        </span>
      </summary>
      {x.differs && (
        <div className="tabs">
          <button className={view === 'diff' ? 'active' : ''} onClick={() => setView('diff')}>
            diff
          </button>
          <button className={view === 'side' ? 'active' : ''} onClick={() => setView('side')}>
            side by side
          </button>
        </div>
      )}
      {view === 'diff' && x.differs ? (
        <DiffLines diff={x.diff} />
      ) : x.differs ? (
        <div className="side">
          <pre className="text">{x.textA ?? 'Not in A.'}</pre>
          <pre className="text">{x.textB ?? 'Not in B.'}</pre>
        </div>
      ) : (
        <pre className="text">{x.textA}</pre>
      )}
    </details>
  )
}

// ---------------------------------------------------------------- recipes

interface TransformInfo { name: string; description: string; keeps: boolean; checks: boolean }

function useTransforms(): TransformInfo[] {
  const [list, setList] = useState<TransformInfo[]>([])
  useEffect(() => {
    call<TransformInfo[]>('GET', '/api/transforms').then(setList, () => setList([]))
  }, [])
  return list
}

function RecipesScreen() {
  const recipes = useRecipes()
  const transforms = useTransforms()
  return (
    <main>
      <h1>Recipes</h1>
      <p className="muted">
        A recipe is the chain of steps each pass of a stage runs (an annals turn; for the sources, one people&apos;s meta-annal after a turn; for a format, one story, episode or article after all the annals): llm steps (one call to Claude, with a prompt template) and code steps (a transform below, called by name). Built-in recipes come with the lab; yours are in the runs folder&apos;s <code>recipes/</code>, and one of yours with a built-in&apos;s name is the one that runs. Open one to see its steps and templates, or to copy and edit it.
      </p>
      <table className="runs">
        <thead>
          <tr>
            <th>Recipe</th>
            <th>Stage</th>
            <th />
            <th>Steps</th>
            <th>What it does</th>
          </tr>
        </thead>
        <tbody>
          {recipes.map((r) => (
            <tr key={r.name}>
              <td>
                <a href={`#/recipe/${enc(r.name)}`}>{r.name}</a>
              </td>
              <td className="small">{r.stage === 'formats' ? '4 · formats' : r.stage === 'sources' ? '3 · sources' : r.stage === 'relations' ? '2b · relations' : r.stage === 'annals' ? '2 · annals' : r.stage === 'witnesses' ? '2 · witnesses' : '–'}</td>
              <td>{r.builtIn ? <span className="muted small">built in</span> : <span className="tag">yours</span>}</td>
              <td className="small">{r.steps.join(' → ') || '–'}</td>
              <td className="small">{r.description}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <h2>Transforms</h2>
      <p className="muted small">What a code step can call. A new one is a change to the lab&apos;s code (src/transforms.ts), so every run stays replayable.</p>
      <table className="runs">
        <tbody>
          {transforms.map((t) => (
            <tr key={t.name}>
              <td>
                <code>{t.name}</code>
              </td>
              <td className="small">
                {t.description}
                {t.keeps && <span className="tag">ends a recipe</span>}
                {t.checks && <span className="tag">can be an llm step&apos;s fixWith</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </main>
  )
}

/** The recipe without its name: what its file holds. */
const stored = (r: Recipe) => {
  const { name: _name, ...rest } = r
  return rest
}

function RecipeScreen({ name }: { name: string }) {
  const [view, setView] = useState<RecipeView | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)
  const [newName, setNewName] = useState('')
  const [text, setText] = useState('')
  const transforms = useTransforms()
  useEffect(() => {
    call<RecipeView>('GET', `/api/recipes/${enc(name)}`).then(setView, (e: Error) => setError(e.message))
  }, [name])
  if (!view) return <main>{error ? <ErrorLine error={error} /> : <p className="muted">Loading…</p>}</main>
  const { recipe } = view
  const edit = () => {
    setNewName(view.builtIn ? `${name}-mine` : name)
    setText(JSON.stringify(stored(recipe), null, 2))
    setEditing(true)
  }
  const save = () => {
    setError(null)
    let parsed: Omit<Recipe, 'name'>
    try {
      parsed = JSON.parse(text)
    } catch (e) {
      setError(`Not JSON: ${(e as Error).message}`)
      return
    }
    call<{ recipe: Recipe }>('PUT', `/api/recipes/${enc(newName)}`, { recipe: parsed }).then(
      (r) => {
        setEditing(false)
        if (r.recipe.name === name) call<RecipeView>('GET', `/api/recipes/${enc(name)}`).then(setView)
        else location.hash = `#/recipe/${enc(r.recipe.name)}`
      },
      (e: Error) => setError(e.message),
    )
  }
  const about = (t: string) => transforms.find((x) => x.name === t)?.description
  return (
    <main>
      <div className="bar">
        <h1>{recipe.name}</h1>
        {view.builtIn ? <span className="muted">built in</span> : <span className="tag">yours</span>}
        {view.overridesBuiltIn && <span className="muted small">(runs in place of the built-in recipe of this name)</span>}
        <span className="muted small">{view.file}</span>
      </div>
      <p>{recipe.description}</p>
      <div className="bar">
        <a href={`#/new/${enc(recipe.name)}`}>Start a run with it</a>
        {!editing && <button onClick={edit}>{view.builtIn ? 'Copy and edit' : 'Edit'}</button>}
      </div>
      <Cli command={`npm run lab -- run sample --recipe ${recipe.name}`} />
      <ErrorLine error={error} />
      {editing && (
        <div className="panel editor">
          <p className="muted small">
            Saved as one of your recipes, in the runs folder&apos;s <code>recipes/{newName || '…'}.json</code>, with its templates written in. It is checked first the way a run checks it (names, what each step reads, that each transform exists, that it ends with a step that keeps the turn): a recipe that can&apos;t run is not saved. In templates, <code>{'{{brief}}'}</code> is the output of the step named brief and <code>{'{{brief.system}}'}</code> its system prompt.
          </p>
          <label>
            Name <input value={newName} onChange={(e) => setNewName(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-'))} />
          </label>
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={30} spellCheck={false} />
          <div className="bar">
            <button onClick={save} disabled={!newName}>
              Save the recipe
            </button>
            <button onClick={() => setEditing(false)}>Cancel</button>
          </div>
        </div>
      )}
      <p className="muted small">
        One turn: {recipe.each === 'turn' ? 'each annals turn runs these steps in order' : recipe.each}; carried from turn to turn: {recipe.carry.join(', ') || 'nothing'}.
      </p>
      <div className="chain">
        {recipe.steps.map((s, k) => (
          <span key={s.name} className="chain-step">
            {k > 0 && <span className="arrow">→</span>}
            <a className="step" href={`#/recipe/${enc(name)}`} onClick={(e) => (e.preventDefault(), document.getElementById(`step-${s.name}`)?.scrollIntoView({ behavior: 'smooth' }))}>
              <span>
                {k + 1}. {s.name}
              </span>
              <span className="muted small">{s.kind === 'code' ? s.use : 'llm'}</span>
            </a>
          </span>
        ))}
      </div>
      {recipe.steps.map((s, k) => (
        <RecipeStep key={s.name} step={s} index={k} reads={s.reads ?? (k > 0 ? [recipe.steps[k - 1].name] : [])} about={s.use ? about(s.use) : undefined} />
      ))}
    </main>
  )
}

function RecipeStep({ step: s, index, reads, about }: { step: StepDef; index: number; reads: string[]; about?: string }) {
  const settings = [s.model && `model ${s.model}`, s.effort && `effort ${s.effort}`, s.maxTokens && `max ${s.maxTokens} tokens`, s.fixWith && `fixed against ${s.fixWith}`, s.options && `options ${JSON.stringify(s.options)}`].filter(Boolean)
  return (
    <div className="panel" id={`step-${s.name}`}>
      <div className="bar">
        <strong>
          {index + 1}. {s.name}
        </strong>
        <span className="tag">{s.kind === 'code' ? `code: ${s.use}` : 'llm'}</span>
        {reads.length > 0 && <span className="muted small">reads {reads.join(', ')}</span>}
        {settings.length > 0 && <span className="muted small">{settings.join(' · ')}</span>}
      </div>
      {s.note && <p>{s.note}</p>}
      {about && <p className="muted small">{about}</p>}
      {s.kind === 'llm' && (
        <>
          <details className="section" open={s.prompt !== undefined}>
            <summary>
              <span>Prompt</span>
              <span className="muted small">{s.prompt === undefined ? `the output of ${reads[0] ?? 'the step before'}, as it is` : 'template'}</span>
            </summary>
            {s.prompt !== undefined && <pre className="text">{s.prompt}</pre>}
          </details>
          <details className="section">
            <summary>
              <span>System prompt</span>
              <span className="muted small">{s.system === undefined ? `the system prompt of ${reads[0] ?? 'the step before'}` : 'template'}</span>
            </summary>
            {s.system !== undefined && <pre className="text">{s.system}</pre>}
          </details>
          <p className="muted small">Effort and reply length: {s.effort || s.maxTokens ? 'as set above' : `from ${reads[0] ?? 'the step before'} (the engine's brief says what the game uses), else medium and 32k`}.</p>
        </>
      )}
    </div>
  )
}

/** Copies what the judge is sent for one pass (its system prompt, then the brief), in either order, to paste into a chat. */
function JudgePromptCopy({ a, b, pass }: { a: string; b: string; pass: string }) {
  const [copied, setCopied] = useState<string | null>(null)
  const copy = async (order: 'a-first' | 'b-first') => {
    try {
      const r = await call<{ prompts: { order: string; system: string; prompt: string }[] }>('GET', `/api/judge-prompt?a=${encodeURIComponent(a)}&b=${encodeURIComponent(b)}&pass=${encodeURIComponent(pass)}`)
      const p = r.prompts.find((x) => x.order === order)
      if (!p) return setCopied('nothing to judge')
      await copyToClipboard(`${p.system.trim()}\n\n${p.prompt}`)
      setCopied(order)
    } catch (e) {
      setCopied(e instanceof Error ? e.message : String(e))
    }
  }
  return (
    <div className="small">
      Copy judge prompt:{' '}
      <button className="link" onClick={() => void copy('a-first')}>
        A first
      </button>{' '}
      ·{' '}
      <button className="link" onClick={() => void copy('b-first')}>
        B first
      </button>
      {copied && <span className="muted"> {copied === 'a-first' || copied === 'b-first' ? 'copied' : copied}</span>}
    </div>
  )
}

/** The empires in a slices line's empire slices (`empire:e7,e14`). */
function slicedEmpires(slices: string): string[] {
  return slices.split(/\s+/).filter((t) => t.startsWith('empire:')).flatMap((t) => t.slice(7).split(',')).filter(Boolean)
}

interface LocalGame { id: string; name: string; code: string | null; status: string; playMode: string; turn: number | null; annalsThrough: number; annals: number; lastEvent: number; hiddenInformation: boolean; empires?: { id: string; name: string; player: string; fallen: boolean }[] }

/**
 * The 7 Ages games on this machine's own Supabase (localGames.ts). `onPick`:
 * a button per game that starts a run from it; `push`: a button per game that
 * writes this run's kept annals into it. Each game lists its empires with
 * their codes (the `empire:e69` of a slice); with `onEmpire`, a code starts
 * from that game and picks that empire into the slice, or drops it again
 * (several: `empire:e7,e14`); `picked` marks the ones picked.
 */
function LocalGames({ onPick, onEmpire, picked, push }: { onPick?: (id: string) => void; onEmpire?: (id: string, empire: string) => void; picked?: { game: string; empires: string[] }; push?: string }) {
  const [games, setGames] = useState<LocalGame[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const load = () => call<LocalGame[]>('GET', '/api/local-games').then(setGames, (e: Error) => setError(e.message))
  useEffect(() => {
    void load()
  }, [])
  const write = (id: string) => {
    setError(null)
    setDone(null)
    call<{ written: string[]; skipped: string[]; annalsThrough: number }>('POST', `/api/local-games/${enc(id)}/push`, { run: push }).then(
      (r) => {
        setDone(r.written.length ? `Wrote ${r.written.length} pass${r.written.length === 1 ? '' : 'es'} (${r.written.join(', ')}); the game's annals reach #${r.annalsThrough}.${r.skipped.length ? ` Skipped: ${r.skipped.join('; ')}.` : ''}` : `Nothing to write. ${r.skipped.join('; ')}`)
        void load()
      },
      (e: Error) => setError(e.message),
    )
  }
  return (
    <div className="panel">
      <h3>Games on this machine</h3>
      <ErrorLine error={error} />
      {done && <p className="small">{done}</p>}
      {games && !games.length && <p className="muted small">No 7 Ages games on the local Supabase.</p>}
      {games?.map((g) => (
        <div key={g.id} className="bar">
          <span>
            <b>{g.name || g.code || g.id.slice(0, 8)}</b> <span className="muted small">{g.status}, {g.playMode}, turn {g.turn ?? '-'}; annals through #{g.annalsThrough} of #{g.lastEvent} ({g.annals} entries){g.hiddenInformation ? '; hidden information' : ''}</span>
          </span>
          {onPick && <button onClick={() => onPick(g.id)}>Start from this game</button>}
          {push && (
            <button disabled={g.hiddenInformation} title={g.hiddenInformation ? 'Its log is written only by the server.' : "Writes this run's kept annals into the game, through its own annals action, from where its annals stop."} onClick={() => write(g.id)}>
              Write this run's annals into it
            </button>
          )}
          {!!g.empires?.length && (
            <span className="small" style={{ flexBasis: '100%' }}>
              {g.empires.map((e) => (
                <span key={e.id} className={e.fallen ? 'muted' : undefined} style={{ marginRight: 12, whiteSpace: 'nowrap' }} title={`${e.name}, ${e.player}${e.fallen ? ' (fallen)' : ''}`}>
                  {onEmpire ? (
                    (() => {
                      const on = picked?.game === g.id && picked.empires.includes(e.id)
                      return (
                        <button className={on ? 'small picked' : 'small'} aria-pressed={on} title={on ? `Drop ${e.id} from the empire slice` : `Start from this game and add ${e.id} to the empire slice (several: the events of any of them)`} onClick={() => onEmpire(g.id, e.id)}>
                          <code>{e.id}</code>
                        </button>
                      )
                    })()
                  ) : (
                    <code>{e.id}</code>
                  )}{' '}
                  {e.name} <span className="muted">({e.player}{e.fallen ? ', fallen' : ''})</span>
                </span>
              ))}
            </span>
          )}
        </div>
      ))}
    </div>
  )
}
