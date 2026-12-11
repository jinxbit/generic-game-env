// The command line for what the workbench page does, shown beside each of
// its actions, so the page also teaches the CLI. No Node imports: the page
// imports this module too.

/** An llm step's API settings in a run: its effort and reply budget. */
export interface StepApi {
  effort?: 'low' | 'medium' | 'high'
  maxTokens?: number
}

/**
 * How a run calls the API (Lior, 11 Dec 2026: configure the API per run):
 * the model, and per llm step (`<recipe>/<step>`, e.g. `game/write`, or
 * `judge` for the blind judge with this run as A) its effort and reply
 * budget. What is left out is as the step's brief or recipe says.
 */
export interface ApiSettings {
  model?: string
  steps?: Record<string, StepApi>
}

/** `--api game/write=medium:48000` (or `=high`, `=:64000`) into its step and settings. */
export function parseApiSetting(text: string): [string, StepApi] {
  const m = text.trim().match(/^([\w./-]+)=(low|medium|high)?(?::(\d+))?$/)
  if (!m || (!m[2] && !m[3])) throw new Error(`"${text}" is not an API setting: <recipe>/<step>=<low|medium|high>[:<max tokens>], e.g. game/write=medium:48000.`)
  return [m[1], { ...(m[2] ? { effort: m[2] as StepApi['effort'] } : {}), ...(m[3] ? { maxTokens: Number(m[3]) } : {}) }]
}

/** A step's settings as the command line gives them. */
export const apiSettingText = (key: string, s: StepApi) => `${key}=${s.effort ?? ''}${s.maxTokens ? `:${s.maxTokens}` : ''}`

const apiOpts = (api: ApiSettings | undefined, opt: (name: string, v: string | undefined) => string[]) => [...opt('model', api?.model), ...Object.entries(api?.steps ?? {}).flatMap(([k, s]) => opt('api', apiSettingText(k, s)))]

export type LabAction =
  | { kind: 'run'; file: string; label?: string; slices?: string[]; writer?: string; from?: string; steps?: number; recipe?: string; sources?: string; formats?: string[]; api?: ApiSettings }
  | { kind: 'resume' | 'fork' | 'rerun'; run: string; writer?: string; from?: string; recipe?: string; label?: string; formats?: string[]; api?: ApiSettings }
  | { kind: 'compare'; a: string; b: string }
  | { kind: 'judge'; a: string; b: string; writer?: string; turns?: string[] }
  | { kind: 'mark'; run: string; turn?: string; mark?: number; note?: string }

/** The command line that does what the page just did (shown beside each action). */
export function commandFor(action: LabAction): string {
  const q = (v: string) => (/^[\w.:/,-]+$/.test(v) ? v : `"${v.replace(/"/g, '\\"')}"`)
  const opt = (name: string, v: string | number | undefined) => (v === undefined || v === '' ? [] : [`--${name}`, q(String(v))])
  const base = ['npm', 'run', 'lab', '--']
  if (action.kind === 'compare') return [...base, 'compare', q(action.a), q(action.b)].join(' ')
  if (action.kind === 'judge') return [...base, 'judge', q(action.a), q(action.b), ...opt('writer', action.writer), ...(action.turns ?? []).flatMap((t) => opt('turn', t))].join(' ')
  if (action.kind === 'mark') return [...base, 'mark', q(action.run), ...opt('turn', action.turn), ...opt('mark', action.mark), ...opt('note', action.note)].join(' ')
  if (action.kind === 'run') return [...base, 'run', q(action.file), ...opt('label', action.label), ...(action.slices ?? []).flatMap((s) => opt('slice', s)), ...opt('recipe', action.recipe), ...opt('sources', action.sources), ...(action.formats ?? []).flatMap((f) => opt('format', f)), ...opt('writer', action.writer), ...opt('from', action.from), ...opt('steps', action.steps), ...apiOpts(action.api, opt)].join(' ')
  return [...base, action.kind, q(action.run), ...opt('label', action.label), ...opt('recipe', action.recipe), ...(action.formats ?? []).flatMap((f) => opt('format', f)), ...opt('writer', action.writer), ...opt('from', action.from), ...apiOpts(action.api, opt)].join(' ')
}
