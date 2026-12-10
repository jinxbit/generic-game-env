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

interface Entry { id: string; turn: number; events: number[]; year?: string; place?: string; text: string }

function entriesOf(runs: string, id: string, steps: StepRecord[]): Entry[] {
  return steps.flatMap((s) => readJson<{ entries: Entry[] }>(join(runs, id, s.step, 'parsed.json'))?.entries ?? [])
}

const money = (n: number | null | undefined) => (n == null ? '–' : `$${n.toFixed(4)}`)

export function compareRuns(runs: string, a: string, b: string): { file: string; text: string } {
  const ca = runConfig(runs, a)
  const cb = runConfig(runs, b)
  const sa = readJson<RunSummary>(join(runs, a, 'summary.json'))
  const sb = readJson<RunSummary>(join(runs, b, 'summary.json'))
  if (!sa || !sb) throw new Error('Both runs need a summary: run or resume them first.')
  const out: string[] = [`# ${ca.label} (A) vs ${cb.label} (B)`, '']
  const row = (name: string, x: unknown, y: unknown) => out.push(`| ${name} | ${String(x)} | ${String(y)} |${x === y ? '' : ' ≠'}`)
  out.push('| | A | B |', '| --- | --- | --- |')
  row('Run', `\`${a}\``, `\`${b}\``)
  row('Game', ca.gameHash, cb.gameHash)
  row('Slice', sa.slice, sb.slice)
  row('Writer', ca.writer.name, cb.writer.name)
  row('Model', ca.model, cb.model)
  row('Code', ca.commit, cb.commit)
  row('Annals guide', sa.guide, sb.guide)
  row('Status', sa.status, sb.status)
  row('Steps', sa.totals.steps, sb.totals.steps)
  row('Entries', sa.totals.entries, sb.totals.entries)
  row('Cost', money(sa.totals.usd), money(sb.totals.usd))
  row('Seconds', sa.totals.seconds ?? '–', sb.totals.seconds ?? '–')
  row('Tokens in / out', `${sa.totals.input} / ${sa.totals.output}`, `${sb.totals.input} / ${sb.totals.output}`)
  row('Errors / problems', `${sa.totals.errors} / ${sa.totals.problems}`, `${sb.totals.errors} / ${sb.totals.problems}`)
  row('Entries with game words', sa.totals.gameWords, sb.totals.gameWords)
  out.push('')

  const steps = [...new Set([...sa.steps, ...sb.steps].map((s) => s.step))].sort()
  for (const step of steps) {
    const x = sa.steps.find((s) => s.step === step)
    const y = sb.steps.find((s) => s.step === step)
    out.push(`## ${step}`, '')
    out.push('| | A | B |', '| --- | --- | --- |')
    row('Status', x?.status ?? 'absent', y?.status ?? 'absent')
    row('Entries', x?.checks?.entries ?? '–', y?.checks?.entries ?? '–')
    row('Words per entry', x?.checks?.wordsPerEntry ?? '–', y?.checks?.wordsPerEntry ?? '–')
    row('Repeated 6-grams', x?.checks ? `${x.checks.repeated6gramPct}%` : '–', y?.checks ? `${y.checks.repeated6gramPct}%` : '–')
    row('Problems', x?.checks?.problems.length ?? '–', y?.checks?.problems.length ?? '–')
    row('Cost', money(x?.metrics?.usd), money(y?.metrics?.usd))
    row('Brief tokens', x?.briefTokens ?? '–', y?.briefTokens ?? '–')
    out.push('')
    const ba = readText(join(runs, a, step, 'brief.md'))
    const bb = readText(join(runs, b, step, 'brief.md'))
    if (ba !== null && bb !== null) {
      if (ba === bb) out.push('The briefs are the same.', '')
      else {
        const ta = sectionTexts(ba)
        const tb = sectionTexts(bb)
        const tokA = new Map(briefSections(ba).map((s) => [s.title, s.tokens]))
        const tokB = new Map(briefSections(bb).map((s) => [s.title, s.tokens]))
        out.push('| Brief section | A tokens | B tokens |', '| --- | --- | --- |')
        for (const t of [...new Set([...ta.keys(), ...tb.keys()])]) out.push(`| ${t}${ta.get(t) === tb.get(t) ? '' : ' ≠'} | ${tokA.get(t) ?? '–'} | ${tokB.get(t) ?? '–'} |`)
        out.push('')
        for (const t of [...new Set([...ta.keys(), ...tb.keys()])]) {
          if (ta.get(t) === tb.get(t)) continue
          out.push(`<details><summary>Brief section changed: ${t}</summary>`, '', '```diff', ...lineDiff(ta.get(t) ?? '', tb.get(t) ?? ''), '```', '', '</details>', '')
        }
      }
    }
  }

  out.push('## The annals, entry by entry', '')
  const ea = entriesOf(runs, a, sa.steps)
  const eb = entriesOf(runs, b, sb.steps)
  const ids = [...new Set([...ea, ...eb].sort((p, q) => p.events[0] - q.events[0]).map((e) => e.id))]
  for (const id of ids) {
    const x = ea.find((e) => e.id === id)
    const y = eb.find((e) => e.id === id)
    out.push(`### ${id}`, '')
    out.push(`**A**${x ? ` · ${[x.year, x.place].filter(Boolean).join(' · ')}` : ''}`, '', x ? x.text : '_Not in A._', '')
    out.push(`**B**${y ? ` · ${[y.year, y.place].filter(Boolean).join(' · ')}` : ''}`, '', y ? y.text : '_Not in B._', '')
  }
  const text = out.join('\n') + '\n'
  const file = join(runs, 'compares', `${a}--${b}.md`)
  writeText(file, text)
  return { file, text }
}
