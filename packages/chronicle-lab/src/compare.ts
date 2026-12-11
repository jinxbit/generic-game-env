// Two runs side by side (Lior, 9 Dec 2026: "the tests should allow for an
// easy side by side testing"): one Markdown file, `compares/<a>--<b>.md` in
// the runs folder, aligned by what the runs share rather than by line:
// - the runs' settings and totals in one table;
// - the inputs (Lior, 10 Dec: "also allow to look at the difference in the
//   input"): export, slice, events told, writer, model, code, guide, and a
//   diff of the engine story;
// - per step: the metrics, where the brief came from (the engine's or edited
//   by hand), the system prompt if it differs, then the brief by section
//   (tokens in each, a line diff of each section that changed, and both
//   texts whole for the page's side by side);
// - per pass, its recipe steps lined up by name (Lior's recipes, 10 Dec:
//   "Compare lines up two runs by step name"): a step only one run has, and
//   each matching step's status, cost, time, input and output;
// - the blind judge's verdict, once it has been run (judge.ts);
// - the annals aligned by entry id, A's text then B's.
import { join } from 'node:path'
import { formatAccount, formatText } from './formats.ts'
import { judgePlan, readJudge, winnerText, type JudgeReport } from './judge.ts'
import { pairKey } from './items.ts'
import { passLayout } from './layout.ts'
import { briefSections, sectionTexts } from './metrics.ts'
import { readJson, readText, runConfig, writeText, type RunConfig } from './store.ts'
import { apiSettingText } from './commands.ts'
import type { ChainStep, RunSummary, StepRecord } from './run.ts'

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
/** A brief section in both runs: tokens, whether it differs, the diff, and each run's whole text (null where the run lacks it). */
export interface CompareSection { title: string; a: number | null; b: number | null; differs: boolean; diff: string[]; textA: string | null; textB: string | null }
/** A text both runs had as input (the system prompt, the engine story): the same, or a diff. */
export interface CompareText { same: boolean; diff: string[] }
/**
 * One recipe step of a pass, lined up by name across the two runs (the
 * recipes may differ: a step only one run has is `only` A or B): its status,
 * cost and time, and its input (an llm step's brief as sent) and output (an
 * llm step's kept reply, a code step's output as handed on) in both runs.
 */
export interface CompareChainStep {
  name: string
  kind: string
  only?: 'A' | 'B'
  rows: CompareRow[]
  input: CompareText | null
  output: CompareText | null
  inputA: string | null
  inputB: string | null
  outputA: string | null
  outputB: string | null
}
export interface CompareStep { step: string; rows: CompareRow[]; briefsSame: boolean | null; sections: CompareSection[]; system: CompareText | null; chain: CompareChainStep[] }
/** What went in before any step: the export, the slice, and the engine story the annals were told from. */
export interface CompareInputs { rows: CompareRow[]; onlyA: number[]; onlyB: number[]; story: CompareText | null }
/** Everything a side-by-side needs, for the Markdown file and the workbench page alike. */
export interface CompareData {
  a: { id: string; label: string }
  b: { id: string; label: string }
  settings: CompareRow[]
  inputs: CompareInputs
  steps: CompareStep[]
  entries: { id: string; a: CompareEntry | null; b: CompareEntry | null; differs: boolean }[]
  /** The formats (stage 4) as a reader sees them, lined up by kind and what they are about. */
  formats: { step: string; a: string | null; b: string | null }[]
  /** The blind judge's verdict on these two runs, once it has been run (judge.ts). */
  judge: JudgeReport | null
  /** What judging them would send, for the cost shown before running it. */
  judgePlan: ReturnType<typeof judgePlan>
}

function entriesOf(runs: string, id: string, steps: StepRecord[]): CompareEntry[] {
  return steps.flatMap((s) => readJson<{ entries: CompareEntry[] }>(join(runs, id, passLayout(join(runs, id), s.step).keep, 'parsed.json'))?.entries ?? [])
}

/** A pass's chain of steps, `brief → write → keep` (an old run's: the game's). */
const chainOf = (s: StepRecord | undefined) => (!s ? '–' : s.chain ? s.chain.map((c) => c.name).join(' → ') : 'brief → write → keep')

/** A step's input and output as files: an llm step's brief as sent and kept reply; a code step's output as handed on (a keeping step's: its result). */
function stepTexts(dir: string, c: ChainStep): { input: string | null; output: string | null } {
  if (c.kind === 'llm') return { input: readText(join(dir, 'brief.override.md')) ?? readText(join(dir, 'brief.md')), output: readText(join(dir, 'reply.fixed.md')) ?? readText(join(dir, 'reply.md')) }
  return { input: null, output: readText(join(dir, 'output.override.md')) ?? readText(join(dir, 'output.md')) ?? readText(join(dir, 'result.md')) }
}

/** The pass's steps lined up by name: A's order, with B's own steps where B has them. */
function chainCompare(runs: string, a: string, b: string, x: StepRecord | undefined, y: StepRecord | undefined): CompareChainStep[] {
  const ca = x?.chain ?? []
  const cb = y?.chain ?? []
  // A's steps in order, each of B's own steps put before the next step the two share (brief, write, draft, check, revise, keep).
  const names = ca.map((c) => c.name)
  cb.forEach((c, i) => {
    if (names.includes(c.name)) return
    const next = cb.slice(i + 1).find((n) => names.includes(n.name))
    names.splice(next ? names.indexOf(next.name) : names.length, 0, c.name)
  })
  const secs = (c?: ChainStep) => (c?.metrics?.ms != null ? (c.metrics.ms / 1000).toFixed(1) : '–')
  return names.map((name) => {
    const sa = ca.find((c) => c.name === name)
    const sb = cb.find((c) => c.name === name)
    const ta = sa && x ? stepTexts(join(runs, a, x.step, sa.folder), sa) : { input: null, output: null }
    const tb = sb && y ? stepTexts(join(runs, b, y.step, sb.folder), sb) : { input: null, output: null }
    const both = (p: string | null, q: string | null) => (p === null || q === null ? null : { same: p === q, diff: p === q ? [] : lineDiff(p, q, 200) })
    return {
      name,
      kind: (sa ?? sb)!.kind === 'code' ? ((sa ?? sb)!.use ?? 'code') : 'llm',
      ...(!sb ? { only: 'A' as const } : !sa ? { only: 'B' as const } : {}),
      rows: [row('Status', sa?.status ?? 'absent', sb?.status ?? 'absent'), row('Cost', money(sa?.metrics?.usd), money(sb?.metrics?.usd)), row('Seconds', secs(sa), secs(sb))],
      input: both(ta.input, tb.input),
      output: both(ta.output, tb.output),
      inputA: ta.input,
      inputB: tb.input,
      outputA: ta.output,
      outputB: tb.output,
    }
  })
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
    row('Recipe', ca.recipe ?? 'game', cb.recipe ?? 'game'),
    row('Sources recipe', ca.sources ?? 'none', cb.sources ?? 'none'),
    row('Formats', ca.formats?.map(formatText).join(', ') || 'none', cb.formats?.map(formatText).join(', ') || 'none'),
    row('Writer', ca.writer.name, cb.writer.name),
    row('Model', ca.model, cb.model),
    row('API settings', apiText(ca.api), apiText(cb.api)),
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
    row('Sources kept', sa.totals.sources ?? '–', sb.totals.sources ?? '–'),
    row('Formats kept', sa.totals.formats ?? '–', sb.totals.formats ?? '–'),
  ]
  const text = (x: string | null, y: string | null, max = 400): CompareText | null => (x === null || y === null ? null : { same: x === y, diff: x === y ? [] : lineDiff(x, y, max) })
  const slice = (run: string) => readJson<{ slices: string[]; events: number[] | null }>(join(runs, run, '0-game', 'slice.json'))
  const story = (run: string) => (readText(join(runs, run, '1-story', 'events.jsonl')) ?? '').split('\n').filter(Boolean).map((l) => JSON.parse(l) as { seq: number })
  const kept = (run: string) => {
    const s = slice(run)
    return s?.events ?? story(run).map((e) => e.seq)
  }
  const ka = kept(a)
  const kb = kept(b)
  const events = (k: number[]) => (k.length > 12 ? `${k.length} events` : k.map((n) => `#${n}`).join(', ') || 'none')
  const inputs: CompareInputs = {
    rows: [
      row('Export file', ca.gameFile, cb.gameFile),
      row('Game (hash of the export)', ca.gameHash, cb.gameHash),
      row('Slices', ca.slices.join(' ') || 'whole game', cb.slices.join(' ') || 'whole game'),
      row('Events told', events(ka), events(kb)),
      row('Writer', `${ca.writer.name}${ca.writer.from ? ` from ${ca.writer.from}` : ''}`, `${cb.writer.name}${cb.writer.from ? ` from ${cb.writer.from}` : ''}`),
      row('Model', ca.model, cb.model),
      row('Code', ca.commit, cb.commit),
      row('Annals guide', sa.guide, sb.guide),
      row('Turns asked', ca.maxSteps ?? 'all', cb.maxSteps ?? 'all'),
    ],
    onlyA: ka.filter((n) => !kb.includes(n)),
    onlyB: kb.filter((n) => !ka.includes(n)),
    story: text(readText(join(runs, a, '1-story', 'events.md')), readText(join(runs, b, '1-story', 'events.md'))),
  }
  // The annals turns, then the sources passes (stage 3), then the formats (stage 4, by kind and what they are
  // about, so two recipes of a story line up), each lined up by its folder; a run by empire action
  // (`turn-04-e69`) lines up with a run by turn where it has the turn's only pass (pairKey).
  const passesA = [...sa.steps, ...(sa.sourcePasses ?? []), ...(sa.formatPasses ?? [])]
  const passesB = [...sb.steps, ...(sb.sourcePasses ?? []), ...(sb.formatPasses ?? [])]
  const keyA = pairKey(passesA.map((s) => s.step))
  const keyB = pairKey(passesB.map((s) => s.step))
  const names = [...new Set([...passesA.map((s) => keyA(s.step)), ...passesB.map((s) => keyB(s.step))])].sort()
  const steps = names.map((step): CompareStep => {
    const x = passesA.find((s) => keyA(s.step) === step)
    const y = passesB.find((s) => keyB(s.step) === step)
    const rows = [
      row('Steps', chainOf(x), chainOf(y)),
      row('Status', x?.status ?? 'absent', y?.status ?? 'absent'),
      ...(step.startsWith('3-sources/')
        ? [row('Critique points', x?.sources?.points ?? '–', y?.sources?.points ?? '–'), row('Sources kept / rejected', x?.sources ? `${x.sources.sources} / ${x.sources.rejected}` : '–', y?.sources ? `${y.sources.sources} / ${y.sources.rejected}` : '–'), row('Points unanswered', x?.sources?.unanswered.length ?? '–', y?.sources?.unanswered.length ?? '–'), row('Words per source', x?.sources?.wordsPerSource ?? '–', y?.sources?.wordsPerSource ?? '–')]
        : []),
      ...(step.startsWith('4-formats/')
        ? [row('Recipe', x?.recipe ?? '–', y?.recipe ?? '–'), row('About', x?.format?.about ?? '–', y?.format?.about ?? '–'), row('Title', x?.format?.title || '–', y?.format?.title || '–'), row('Words', x?.format?.words ?? '–', y?.format?.words ?? '–'), row('Entries / sources given', x?.format ? `${x.format.material.entries} / ${x.format.material.sources}` : '–', y?.format ? `${y.format.material.entries} / ${y.format.material.sources}` : '–'), row('Referenced', x?.format?.references ?? '–', y?.format?.references ?? '–'), row('Format problems', x?.format ? x.format.problems.length + x.format.errors.length + x.format.gameWords.length : '–', y?.format ? y.format.problems.length + y.format.errors.length + y.format.gameWords.length : '–')]
        : []),
      row('Entries', x?.checks?.entries ?? '–', y?.checks?.entries ?? '–'),
      row('Words per entry', x?.checks?.wordsPerEntry ?? '–', y?.checks?.wordsPerEntry ?? '–'),
      row('Repeated 6-grams', x?.checks ? `${x.checks.repeated6gramPct}%` : '–', y?.checks ? `${y.checks.repeated6gramPct}%` : '–'),
      row('Problems', x?.checks?.problems.length ?? '–', y?.checks?.problems.length ?? '–'),
      row('Cost', money(x?.metrics?.usd), money(y?.metrics?.usd)),
      row('Seconds', x?.metrics?.ms != null ? (x.metrics.ms / 1000).toFixed(1) : '–', y?.metrics?.ms != null ? (y.metrics.ms / 1000).toFixed(1) : '–'),
      row('Brief tokens', x?.briefTokens ?? '–', y?.briefTokens ?? '–'),
    ]
    // The brief that was sent to the first llm step: an edited one (brief.override.md) when there is one.
    const at = (run: string, f: string) => join(runs, run, passLayout(join(runs, run), (run === a ? x : y)?.step ?? step).write, f)
    const edited = (run: string) => readText(at(run, 'brief.override.md'))
    const sent = (run: string) => edited(run) ?? readText(at(run, 'brief.md'))
    const source = (run: string) => (edited(run) !== null ? 'edited by hand' : readText(at(run, 'brief.md')) !== null ? "the engine's" : '–')
    rows.unshift(row('Brief sent', source(a), source(b)))
    const system = text(readText(at(a, 'system.md')), readText(at(b, 'system.md')))
    const ba = sent(a)
    const bb = sent(b)
    const chain = chainCompare(runs, a, b, x, y)
    if (ba === null || bb === null) return { step, rows, briefsSame: null, sections: [], system, chain }
    const ta = sectionTexts(ba)
    const tb = sectionTexts(bb)
    const tokA = new Map(briefSections(ba).map((s) => [s.title, s.tokens]))
    const tokB = new Map(briefSections(bb).map((s) => [s.title, s.tokens]))
    const sections = [...new Set([...ta.keys(), ...tb.keys()])].map((title) => {
      const differs = ta.get(title) !== tb.get(title)
      return { title, a: tokA.get(title) ?? null, b: tokB.get(title) ?? null, differs, diff: differs ? lineDiff(ta.get(title) ?? '', tb.get(title) ?? '', 200) : [], textA: ta.get(title) ?? null, textB: tb.get(title) ?? null }
    })
    return { step, rows, briefsSame: ba === bb, sections, system, chain }
  })
  const ea = entriesOf(runs, a, sa.steps)
  const eb = entriesOf(runs, b, sb.steps)
  const ids = [...new Set([...ea, ...eb].sort((p, q) => p.events[0] - q.events[0]).map((e) => e.id))]
  const entries = ids.map((id) => {
    const x = ea.find((e) => e.id === id) ?? null
    const y = eb.find((e) => e.id === id) ?? null
    return { id, a: x, b: y, differs: x?.text !== y?.text }
  })
  // The formats as a reader sees them, side by side.
  const formatOf = (run: string, rec: StepRecord | undefined) => {
    if (!rec?.format || rec.format.errors.length || !rec.chain?.length) return null
    const t = readText(join(runs, run, rec.step, rec.chain.at(-1)!.folder, 'result.md'))
    return t === null ? null : formatAccount(t)
  }
  const formats = names.filter((n) => n.startsWith('4-formats/')).map((step) => ({ step, a: formatOf(a, (sa.formatPasses ?? []).find((s) => s.step === step)), b: formatOf(b, (sb.formatPasses ?? []).find((s) => s.step === step)) }))
  return { a: { id: a, label: ca.label }, b: { id: b, label: cb.label }, settings, inputs, steps, entries, formats, judge: readJudge(runs, a, b), judgePlan: judgePlan(runs, a, b) }
}

/** A run's own API settings in one line (commands.ts); none: every step as its brief says. */
const apiText = (api: RunConfig['api']) => Object.entries(api?.steps ?? {}).map(([k, v]) => apiSettingText(k, v)).join(', ') || 'as each brief says'

export function compareMarkdown(d: CompareData): string {
  const out: string[] = [`# ${d.a.label} (A) vs ${d.b.label} (B)`, '']
  const table = (rows: CompareRow[]) => {
    out.push('| | A | B |', '| --- | --- | --- |')
    for (const r of rows) out.push(`| ${r.name} | ${r.name === 'Run' ? `\`${r.a}\`` : r.a} | ${r.name === 'Run' ? `\`${r.b}\`` : r.b} |${r.differs ? ' ≠' : ''}`)
    out.push('')
  }
  table(d.settings)
  out.push('## Inputs', '')
  table(d.inputs.rows)
  if (d.inputs.onlyA.length || d.inputs.onlyB.length) out.push(`Events told only in A: ${d.inputs.onlyA.map((n) => `#${n}`).join(', ') || 'none'}. Only in B: ${d.inputs.onlyB.map((n) => `#${n}`).join(', ') || 'none'}.`, '')
  if (d.inputs.story) out.push(d.inputs.story.same ? 'The engine story is the same.' : ['<details><summary>The engine story differs</summary>', '', '```diff', ...d.inputs.story.diff, '```', '', '</details>'].join('\n'), '')
  if (d.judge) {
    const j = d.judge
    out.push('## The judge', '', `Blind, both orders: A better in ${j.totals.a} turns, B better in ${j.totals.b}; noise ${j.totals.noise}, split ${j.totals.split}, the same text ${j.totals.same}, not judged ${j.totals.pending}. Noise band ±${j.noise.band} of 50.${j.agreement.turns ? ` It agreed with your marks on ${j.agreement.agreed} of ${j.agreement.turns} turns.` : ''} In full: \`judge/judge.md\` beside this file.`, '')
    out.push('| Turn | A /50 | B /50 | B − A | Verdict |', '| --- | --- | --- | --- | --- |')
    for (const t of j.turns) out.push(`| ${t.turn} | ${t.totalA ?? '–'} | ${t.totalB ?? '–'} | ${t.gap === undefined ? '–' : (t.gap > 0 ? '+' : '') + t.gap} | ${winnerText(t)} |`)
    out.push('')
  }
  for (const s of d.steps) {
    out.push(`## ${s.step}`, '')
    table(s.rows)
    for (const c of s.chain) {
      out.push(`### Step ${c.name} (${c.kind})${c.only ? `: only in ${c.only}` : ''}`, '')
      table(c.rows)
      for (const [what, t] of [['input', c.input], ['output', c.output]] as const) {
        if (!t) continue
        out.push(t.same ? `The ${what} is the same.` : ['<details><summary>The ' + what + ' differs</summary>', '', '```diff', ...t.diff, '```', '', '</details>'].join('\n'), '')
      }
    }
    if (s.system && !s.system.same) out.push('<details><summary>The system prompt differs</summary>', '', '```diff', ...s.system.diff, '```', '', '</details>', '')
    if (s.briefsSame) out.push('The briefs are the same.', '')
    else if (s.briefsSame === false) {
      out.push('| Brief section | A tokens | B tokens |', '| --- | --- | --- |')
      for (const c of s.sections) out.push(`| ${c.title}${c.differs ? ' ≠' : ''} | ${c.a ?? '–'} | ${c.b ?? '–'} |`)
      out.push('')
      for (const c of s.sections.filter((c) => c.differs)) out.push(`<details><summary>Brief section changed: ${c.title}</summary>`, '', '```diff', ...c.diff, '```', '', '</details>', '')
    }
  }
  if (d.formats.length) {
    out.push('## The formats, side by side', '')
    for (const f of d.formats) out.push(`### ${f.step}`, '', '**A**', '', f.a ?? '_Not in A._', '', '**B**', '', f.b ?? '_Not in B._', '')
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
