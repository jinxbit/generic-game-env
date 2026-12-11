// The command line for what the workbench page does, shown beside each of
// its actions, so the page also teaches the CLI. No Node imports: the page
// imports this module too.

export type LabAction =
  | { kind: 'run'; file: string; label?: string; slices?: string[]; writer?: string; from?: string; steps?: number; recipe?: string; sources?: string; formats?: string[] }
  | { kind: 'resume' | 'fork' | 'rerun'; run: string; writer?: string; from?: string; recipe?: string; label?: string; formats?: string[] }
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
  if (action.kind === 'run') return [...base, 'run', q(action.file), ...opt('label', action.label), ...(action.slices ?? []).flatMap((s) => opt('slice', s)), ...opt('recipe', action.recipe), ...opt('sources', action.sources), ...(action.formats ?? []).flatMap((f) => opt('format', f)), ...opt('writer', action.writer), ...opt('from', action.from), ...opt('steps', action.steps)].join(' ')
  return [...base, action.kind, q(action.run), ...opt('label', action.label), ...opt('recipe', action.recipe), ...(action.formats ?? []).flatMap((f) => opt('format', f)), ...opt('writer', action.writer), ...opt('from', action.from)].join(' ')
}
