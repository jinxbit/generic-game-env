// The command line for what the workbench page does, shown beside each of
// its actions, so the page also teaches the CLI. No Node imports: the page
// imports this module too.

/** The effort levels the API takes (output_config.effort). */
export const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'] as const
export type Effort = (typeof EFFORTS)[number]

/** The models offered by the page (any model id can be given on the command line). */
export const MODELS = ['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5', 'claude-fable-5-2']

/** An llm step's API settings in a run: its model, effort and reply budget (Lior, 12 Dec 2026: a model per step). */
export interface StepApi {
  model?: string
  effort?: Effort
  maxTokens?: number
}

/**
 * How a run calls the API (Lior, 11 Dec 2026: configure the API per run;
 * 12 Dec: and the model per step): the run's model, and per llm step
 * (`<recipe>/<step>`, e.g. `game/write`, or `judge` for the blind judge with
 * this run as A) its own model, effort and reply budget. What is left out is
 * as the step's recipe or brief says, then the run's model.
 */
export interface ApiSettings {
  model?: string
  steps?: Record<string, StepApi>
}

/** `--api game/write=medium:48000@claude-sonnet-5-5` (or `=high`, `=:64000`, `=@claude-haiku-5-5`) into its step and settings. */
export function parseApiSetting(text: string): [string, StepApi] {
  const m = text.trim().match(/^([\w./-]+)=(low|medium|high|xhigh|max)?(?::(\d+))?(?:@([\w.-]+))?$/)
  if (!m || (!m[2] && !m[3] && !m[4])) throw new Error(`"${text}" is not an API setting: <recipe>/<step>=[<effort>][:<max tokens>][@<model>], e.g. game/write=medium:48000 or frame/frame=@claude-sonnet-5-5.`)
  return [m[1], { ...(m[4] ? { model: m[4] } : {}), ...(m[2] ? { effort: m[2] as Effort } : {}), ...(m[3] ? { maxTokens: Number(m[3]) } : {}) }]
}

/** A step's settings as the command line gives them. */
export const apiSettingText = (key: string, s: StepApi) => `${key}=${s.effort ?? ''}${s.maxTokens ? `:${s.maxTokens}` : ''}${s.model ? `@${s.model}` : ''}`

/** A step's settings that say something (an empty one is dropped). */
export const stepChosen = (s: StepApi) => Boolean(s.effort || s.maxTokens || s.model)

const apiOpts = (api: ApiSettings | undefined, opt: (name: string, v: string | undefined) => string[]) => [...opt('model', api?.model), ...Object.entries(api?.steps ?? {}).flatMap(([k, s]) => opt('api', apiSettingText(k, s)))]

/** A step option as the command line gives it: `frameBrief.noHindsight` for on, `frameBrief.noHindsight=off`. */
export const stepOptionText = (key: string, on: boolean) => (on ? key : `${key}=off`)

const stepOpts = (options: Record<string, boolean> | undefined, opt: (name: string, v: string | undefined) => string[]) => Object.entries(options ?? {}).flatMap(([k, on]) => opt('option', stepOptionText(k, on)))

export type LabAction =
  | { kind: 'run'; file: string; label?: string; slices?: string[]; writer?: string; from?: string; steps?: number; recipe?: string; sources?: string; formats?: string[]; api?: ApiSettings; stepOptions?: Record<string, boolean>; budget?: number | string | null }
  | { kind: 'resume' | 'fork' | 'rerun'; run: string; writer?: string; from?: string; recipe?: string; relations?: string; sources?: string; label?: string; formats?: string[]; api?: ApiSettings; stepOptions?: Record<string, boolean>; budget?: number | string | null }
  | { kind: 'compare'; a: string; b: string }
  | { kind: 'judge'; a: string; b: string; writer?: string; turns?: string[] }
  | { kind: 'listen'; run: string; path: string }
  | { kind: 'mark'; run: string; turn?: string; mark?: number; note?: string }

/** The command line that does what the page just did (shown beside each action). */
export function commandFor(action: LabAction): string {
  const q = (v: string) => (/^[\w.:/,-]+$/.test(v) ? v : `"${v.replace(/"/g, '\\"')}"`)
  const opt = (name: string, v: string | number | undefined) => (v === undefined || v === '' ? [] : [`--${name}`, q(String(v))])
  const base = ['npm', 'run', 'lab', '--']
  // A run's budget in dollars (budget.ts); null is none at all, whatever the lab default.
  const budget = (v: number | string | null | undefined) => opt('budget', v === null ? 'none' : typeof v === 'string' ? v.trim() : v)
  if (action.kind === 'compare') return [...base, 'compare', q(action.a), q(action.b)].join(' ')
  if (action.kind === 'judge') return [...base, 'judge', q(action.a), q(action.b), ...opt('writer', action.writer), ...(action.turns ?? []).flatMap((t) => opt('turn', t))].join(' ')
  if (action.kind === 'listen') return [...base, 'listen', q(action.run), q(action.path)].join(' ')
  if (action.kind === 'mark') return [...base, 'mark', q(action.run), ...opt('turn', action.turn), ...opt('mark', action.mark), ...opt('note', action.note)].join(' ')
  if (action.kind === 'run') return [...base, 'run', q(action.file), ...opt('label', action.label), ...(action.slices ?? []).flatMap((s) => opt('slice', s)), ...opt('recipe', action.recipe), ...opt('sources', action.sources), ...(action.formats ?? []).flatMap((f) => opt('format', f)), ...opt('writer', action.writer), ...opt('from', action.from), ...opt('steps', action.steps), ...budget(action.budget), ...apiOpts(action.api, opt), ...stepOpts(action.stepOptions, opt)].join(' ')
  // An empty relations or sources recipe on a rerun drops that stage: `none` on the command line.
  const stage = (name: string, v: string | undefined) => (v === '' ? [`--${name}`, 'none'] : opt(name, v))
  return [...base, action.kind, q(action.run), ...opt('label', action.label), ...opt('recipe', action.recipe), ...stage('relations', action.relations), ...stage('sources', action.sources), ...(action.formats ?? []).flatMap((f) => opt('format', f)), ...opt('writer', action.writer), ...opt('from', action.from), ...budget(action.budget), ...apiOpts(action.api, opt), ...(action.kind === 'resume' ? [] : stepOpts(action.stepOptions, opt))].join(' ')
}
