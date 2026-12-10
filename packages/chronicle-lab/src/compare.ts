// Two runs side by side (Lior, 9 Dec 2026: "the tests should allow for an
// easy side by side testing"): one Markdown file, `compares/<a>--<b>.md` in
// the runs folder, aligned by what the runs share rather than by line:
// - the runs' settings and totals in one table;
// - per step: the metrics, then the brief by section (tokens in each, and a
//   line diff of each section that changed);
// - the annals aligned by entry id, A's text then B's.
import { join } from 'node:path'
import { briefSections, sectionTexts } from './metrics.ts'
import { readJson, readText, runConfig, writeText } from './store.ts'
import type { RunSummary, StepRecord } from './run.ts'

/** A short line diff (longest common subsequence), `-` for A only, `+` for B only, with a line of context. */
export function lineDiff(a: string, b: string, max = 60): string[] {
  const x = a.split('\n')
  const y = b.split('\n')
  const n = x.length
  const m = y.length
  const lcs: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0))
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) lcs[i][j] = x[i] === y[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1])
  const ops: { op: ' ' | '-' | '+'; line: string }[] = []
  let i = 0
  let j = 0
  while (i < n || j < m) {
    if (i < n && j < m && x[i] === y[j]) {
      ops.push({ op: ' ', line: x[i++] })
      j++
    } else if (i < n && (j === m || lcs[i + 1][j] >= lcs[i][j + 1])) ops.push({ op: '-', line: x[i++] })
    else ops.push({ op: '+', line: y[j++] })
  }
  const changed = (k: number) => k >= 0 && k < ops.length && ops[k].op !== ' '
  const keep = ops.map((_, k) => changed(k) || changed(k - 1) || changed(k + 1))
  const out: string[] = []
  let gap = false
  ops.forEach((o, k) => {
    if (keep[k]) {
      out.push(`${o.op} ${o.line}`)
      gap = false
    } else if (!gap) {
      out.push('  …')
      gap = true
    }
  })
  return out.length > max ? [...out.slice(0, max), `  … ${out.length - max} more lines`] : out
}

export interface CompareEntry { id: string; turn: number; events: number[]; year?: string; place?: string; text: string }
export interface CompareRow { name: string; a: string; b: string; differs: boolean }
export interface CompareSection { title: string; a: number | null; b: number | null; differs: boolean; diff: string[] }
export interface CompareStep { step: string; rows: CompareRow[]; briefsSame: boolean | null; sections: CompareSection[] }
/** Everything a side-by-side needs, for the Markdown file and the workbench page alike. */
export interface CompareData {
  a: { id: string; label: string }
  b: { id: string; label: string }
  settings: CompareRow[]
  steps: CompareStep[]
  entries: { id: string; a: CompareEntry | null; b: CompareEntry | null; differs: boolean }[]
}

function entriesOf(runs: string, id: string, steps: StepRecord[]): CompareEntry[] {
  return steps.flatMap((s) => readJson<{ entries: CompareEntry[] }>(join(runs, id, s.step, 'parsed.json'))?.entries ?? [])
}

const money = (n: number | null | undefined) => (n == null ? '–' : `$${n.toFixed(4)}`)
const row = (name: string, x: unknown, y: unknown): CompareRow => ({ name, a: String(x), b: String(y), differs: String(x) !== String(y) })

export function compareData(runs: string, a: string, b: string): CompareData {
  const ca = runConfig(runs, a)
  const cb = runConfig(runs, b)
  const sa = readJson<RunSummary>(join(runs, a, 'summary.json'))
  const sb = readJson<RunSummary>(join(runs, b, 'summary.json'))
  if (!sa || !sb) throw new Error('Both runs need a summary: run or resume them first.')
  const settings = [
    row('Run', a, b),
    row('Game', ca.gameHash, cb.gameHash),
    row('Slice', sa.slice, sb.slice),
    row('Writer', ca.writer.name, cb.writer.name),
    row('Model', ca.model, cb.model),
    row('Code', ca.commit, cb.commit),
    row('Annals guide', sa.guide, sb.guide),
    row('Status', sa.status, sb.status),
    row('Steps', sa.totals.steps, sb.totals.steps),
    row('Entries', sa.totals.entries, sb.totals.entries),
    row('Cost', money(sa.totals.usd), money(sb.totals.usd)),
    row('Seconds', sa.totals.seconds ?? '–', sb.totals.seconds ?? '–'),
    row('Tokens in / out', `${sa.totals.input} / ${sa.totals.output}`, `${sb.totals.input} / ${sb.totals.output}`),
    row('Errors / problems', `${sa.totals.errors} / ${sa.totals.problems}`, `${sb.totals.errors} / ${sb.totals.problems}`),
    row('Entries with game words', sa.totals.gameWords, sb.totals.gameWords),
  ]
  const names = [...new Set([...sa.steps, ...sb.steps].map((s) => s.step))].sort()
  const steps = names.map((step): CompareStep => {
    const x = sa.steps.find((s) => s.step === step)
    const y = sb.steps.find((s) => s.step === step)
    const rows = [
      row('Status', x?.status ?? 'absent', y?.status ?? 'absent'),
      row('Entries', x?.checks?.entries ?? '–', y?.checks?.entries ?? '–'),
      row('Words per entry', x?.checks?.wordsPerEntry ?? '–', y?.checks?.wordsPerEntry ?? '–'),
      row('Repeated 6-grams', x?.checks ? `${x.checks.repeated6gramPct}%` : '–', y?.checks ? `${y.checks.repeated6gramPct}%` : '–'),
      row('Problems', x?.checks?.problems.length ?? '–', y?.checks?.problems.length ?? '–'),
      row('Cost', money(x?.metrics?.usd), money(y?.metrics?.usd)),
      row('Brief tokens', x?.briefTokens ?? '–', y?.briefTokens ?? '–'),
    ]
    // The brief that was sent: an edited one (brief.override.md) when there is one.
    const sent = (run: string) => readText(join(runs, run, step, 'brief.override.md')) ?? readText(join(runs, run, step, 'brief.md'))
    const ba = sent(a)
    const bb = sent(b)
    if (ba === null || bb === null) return { step, rows, briefsSame: null, sections: [] }
    if (ba === bb) return { step, rows, briefsSame: true, sections: [] }
    const ta = sectionTexts(ba)
    const tb = sectionTexts(bb)
    const tokA = new Map(briefSections(ba).map((s) => [s.title, s.tokens]))
    const tokB = new Map(briefSections(bb).map((s) => [s.title, s.tokens]))
    const sections = [...new Set([...ta.keys(), ...tb.keys()])].map((title) => {
      const differs = ta.get(title) !== tb.get(title)
      return { title, a: tokA.get(title) ?? null, b: tokB.get(title) ?? null, differs, diff: differs ? lineDiff(ta.get(title) ?? '', tb.get(title) ?? '') : [] }
    })
    return { step, rows, briefsSame: false, sections }
  })
  const ea = entriesOf(runs, a, sa.steps)
  const eb = entriesOf(runs, b, sb.steps)
  const ids = [...new Set([...ea, ...eb].sort((p, q) => p.events[0] - q.events[0]).map((e) => e.id))]
  const entries = ids.map((id) => {
    const x = ea.find((e) => e.id === id) ?? null
    const y = eb.find((e) => e.id === id) ?? null
    return { id, a: x, b: y, differs: x?.text !== y?.text }
  })
  return { a: { id: a, label: ca.label }, b: { id: b, label: cb.label }, settings, steps, entries }
}

export function compareMarkdown(d: CompareData): string {
  const out: string[] = [`# ${d.a.label} (A) vs ${d.b.label} (B)`, '']
  const table = (rows: CompareRow[]) => {
    out.push('| | A | B |', '| --- | --- | --- |')
    for (const r of rows) out.push(`| ${r.name} | ${r.name === 'Run' ? `\`${r.a}\`` : r.a} | ${r.name === 'Run' ? `\`${r.b}\`` : r.b} |${r.differs ? ' ≠' : ''}`)
    out.push('')
  }
  table(d.settings)
  for (const s of d.steps) {
    out.push(`## ${s.step}`, '')
    table(s.rows)
    if (s.briefsSame) out.push('The briefs are the same.', '')
    else if (s.briefsSame === false) {
      out.push('| Brief section | A tokens | B tokens |', '| --- | --- | --- |')
      for (const c of s.sections) out.push(`| ${c.title}${c.differs ? ' ≠' : ''} | ${c.a ?? '–'} | ${c.b ?? '–'} |`)
      out.push('')
      for (const c of s.sections.filter((c) => c.differs)) out.push(`<details><summary>Brief section changed: ${c.title}</summary>`, '', '```diff', ...c.diff, '```', '', '</details>', '')
    }
  }
  out.push('## The annals, entry by entry', '')
  const head = (e: CompareEntry | null) => (e ? ` · ${[e.year, e.place].filter(Boolean).join(' · ')}` : '')
  for (const e of d.entries) {
    out.push(`### ${e.id}`, '')
    out.push(`**A**${head(e.a)}`, '', e.a ? e.a.text : '_Not in A._', '')
    out.push(`**B**${head(e.b)}`, '', e.b ? e.b.text : '_Not in B._', '')
  }
  return out.join('\n') + '\n'
}

export function compareRuns(runs: string, a: string, b: string): { file: string; text: string } {
  const text = compareMarkdown(compareData(runs, a, b))
  const file = join(runs, 'compares', `${a}--${b}.md`)
  writeText(file, text)
  return { file, text }
}
