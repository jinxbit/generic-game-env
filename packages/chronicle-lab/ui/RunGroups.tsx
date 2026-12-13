// The runs page by input (Lior, 12 Dec 2026): runs grouped by what they read
// (the game and the chosen events), and inside each input every run as a
// sparse matrix of the options it changed, under the defaults (src/options.ts).
// A column appears only for an option some run on this input changed; a cell
// is filled only where that run differs. How a run was written (writer, the
// code's commit) is shown beside it, never counted as a difference. A
// transform's switches (opt:, e.g. noHindsight) come after the fixed options
// and before the per-step settings, and are named in the defaults only once a
// run on this input has them (a recipe without Frame has no Frame switches).
import { useEffect, useMemo, useRef, useState } from 'react'
import { differences, inputText, OPT_PREFIX, stepOptionDef, STEP_PREFIX, type OptionDef, type RunInput } from '../src/options.ts'
import type { IndexLine, JudgeTally } from '../src/store.ts'

const enc = encodeURIComponent
const money = (usd: number | null) => (usd === null ? '–' : `$${usd.toFixed(2)}`)
const when = (iso: string) => new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })

export interface RunGroupsProps {
  runs: IndexLine[]
  picked: string[]
  pick: (id: string) => void
  star: (r: IndexLine) => void
  /** Opens the new-run form on this input. */
  onNew: (r: IndexLine) => void
  /** An input to open and scroll to (`#/input/<key>`, from the Options page's coverage). */
  focus?: string
}

/** The option definitions the server knows (their baselines), fetched once. */
function useOptionDefs(): OptionDef[] | null {
  const [defs, setDefs] = useState<OptionDef[] | null>(null)
  useEffect(() => {
    fetch('/api/options')
      .then((r) => r.json() as Promise<{ defs: OptionDef[] }>)
      .then((d) => setDefs(d.defs), () => setDefs([]))
  }, [])
  return defs
}

interface Group {
  input: RunInput
  runs: IndexLine[]
  latest: string
}

export function RunGroups({ runs, picked, pick, star, onNew, focus }: RunGroupsProps) {
  const defs = useOptionDefs()
  const groups = useMemo(() => {
    const by = new Map<string, Group>()
    for (const r of runs) {
      if (!r.input) continue
      const g = by.get(r.input.key) ?? { input: r.input, runs: [], latest: '' }
      g.runs.push(r)
      if (r.createdAt > g.latest) g.latest = r.createdAt
      by.set(r.input.key, g)
    }
    const all = [...by.values()].sort((a, b) => b.latest.localeCompare(a.latest))
    // Two exports with the same name but different contents are told apart by their hash.
    const names = new Map<string, Set<string>>()
    for (const g of all) names.set(g.input.game, (names.get(g.input.game) ?? new Set()).add(g.input.gameHash))
    return all.map((g) => ({ ...g, twin: (names.get(g.input.game)?.size ?? 0) > 1 }))
  }, [runs])
  if (!defs) return <p className="muted">Loading the options…</p>
  const untagged = runs.filter((r) => !r.input).length
  return (
    <div className="groups">
      {untagged > 0 && <p className="muted small">{untagged} run(s) have no input yet: reload after the lab restarts.</p>}
      {groups.map((g, i) => (
        <InputGroup key={g.input.key} group={g} twin={g.twin} defs={defs} open={i < 4 || g.input.key === focus} focused={g.input.key === focus} picked={picked} pick={pick} star={star} onNew={onNew} />
      ))}
    </div>
  )
}

function InputGroup({ group, twin, defs, open, focused, picked, pick, star, onNew }: { group: Group; twin: boolean; defs: OptionDef[]; open: boolean; focused: boolean } & Omit<RunGroupsProps, 'runs' | 'focus'>) {
  // Opened from the Options page's coverage: scrolled to once.
  const box = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    if (focused) box.current?.scrollIntoView({ block: 'start' })
  }, [focused])
  const rows = group.runs.map((r) => ({ run: r, diff: differences(r.options, defs) }))
  const known = new Map(defs.map((d) => [d.key, d]))
  const changed = new Set(rows.flatMap((r) => Object.keys(r.diff)))
  const fixed = defs.filter((d) => !d.key.startsWith(OPT_PREFIX) && changed.has(d.key))
  const switches = defs.filter((d) => d.key.startsWith(OPT_PREFIX) && changed.has(d.key))
  const steps = [...changed].filter((k) => k.startsWith(STEP_PREFIX)).sort().map((k) => known.get(k) ?? stepOptionDef(k))
  const cols = [...fixed, ...switches, ...steps]
  // A switch is a default worth naming only where some run here has it.
  const has = new Set(group.runs.flatMap((r) => Object.keys(r.options)))
  const shown = defs.filter((d) => !d.key.startsWith(OPT_PREFIX) || has.has(d.key))
  const sorted = [...rows].sort((a, b) => b.run.createdAt.localeCompare(a.run.createdAt))
  // The judge's verdicts between runs of this input, those against a run with the default options first.
  const here = new Map(group.runs.map((r) => [r.id, r]))
  const baselines = new Set(rows.filter((r) => Object.keys(r.diff).length === 0).map((r) => r.run.id))
  const judgedHere = (r: IndexLine) => (r.judged ?? []).filter((t) => here.has(t.other)).sort((a, b) => Number(baselines.has(b.other)) - Number(baselines.has(a.other)))
  return (
    <details className="panel group" open={open} ref={box}>
      <summary>
        {group.input.game}
        {twin && <span className="muted small"> ({group.input.gameHash.slice(0, 7)})</span>}
        <span className="muted"> · {inputText(group.input)} · {group.runs.length} run{group.runs.length === 1 ? '' : 's'}</span>
      </summary>
      <div className="defaults small">
        <span className="muted">Defaults:</span>
        {shown.map((d) => (
          <span key={d.key} className={`default${changed.has(d.key) ? ' changed' : ''}`} title={d.question}>
            {d.label}: {d.baseline}
          </span>
        ))}
        {steps.length > 0 && <span className="default changed" title="Each llm step's effort, reply budget and model">each step: as its recipe says</span>}
      </div>
      <div className="scroll">
        <table className="runs sparse">
          <thead>
            <tr>
              <th />
              <th>★</th>
              <th>Run</th>
              <th>Status</th>
              {cols.map((c) => (
                <th key={c.key} title={c.question}>
                  {c.label}
                </th>
              ))}
              <th>Cost</th>
              <th title="The blind judge against other runs on this input (items won–lost; noise = inside the noise band)">Judge</th>
              <th title="The mean of your turn marks">Mark</th>
              <th>Entries</th>
              <th>Errors / problems</th>
              <th title="How it was written: never counted as a difference">Written by</th>
            </tr>
          </thead>
          <tbody>
            {sorted.map(({ run: r, diff }) => (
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
                    {when(r.createdAt)}
                    {r.parent && <> · fork of {r.parent}</>}
                    {r.rerunOf && <> · rerun of {r.rerunOf}</>}
                    {r.note && <> · {r.note}</>}
                  </div>
                </td>
                <td>
                  <span className={`status ${r.status}`}>{r.status}</span>
                </td>
                {cols.map((c) => (diff[c.key] !== undefined ? <td key={c.key} className="differs-cell">{diff[c.key]}</td> : <td key={c.key} className="blank">·</td>))}
                <td>
                  {money(r.usd)}
                  {r.budget != null && <div className="muted small" title={r.budgetFrom === 'default' ? 'The lab default budget, copied at creation' : 'This run’s own budget'}>of {money(r.budget)}</div>}
                </td>
                <td className="small">
                  {judgedHere(r).map((t) => (
                    <Verdict key={t.compare} t={t} other={here.get(t.other)!} baseline={baselines.has(t.other)} />
                  ))}
                </td>
                <td>{r.meanMark ?? ''}</td>
                <td>{r.entries}</td>
                <td>
                  {r.errors} / {r.problems}
                </td>
                <td className="muted small">
                  {r.writer} · {r.commit}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {cols.length === 0 && group.runs.length > 1 && <p className="muted small">Every run here has the default options: they differ only in code or by chance.</p>}
      <div className="bar">
        <button onClick={() => onNew(group.runs[0])}>Run another option on this input</button>
      </div>
    </details>
  )
}

/** One judge report seen from a run: "won 2–1 vs baseline · 1 noise", linked to the comparison. */
function Verdict({ t, other, baseline }: { t: JudgeTally; other: IndexLine; baseline: boolean }) {
  const lean = t.won > t.lost ? 'won' : t.lost > t.won ? 'lost' : 'even'
  const rest = [t.noise ? `${t.noise} noise` : '', t.split ? `${t.split} split` : '', t.pending ? `${t.pending} waiting` : ''].filter(Boolean).join(' · ')
  return (
    <div>
      <a href={`#/compare/${t.compare.split('/').map(enc).join('/')}`} className={`verdict ${lean}`} title={`Items this run won and lost against ${other.label}`}>
        {lean} {t.won}–{t.lost}
      </a>{' '}
      <span className="muted">
        vs {baseline ? 'defaults' : other.label}
        {rest && ` · ${rest}`}
      </span>
    </div>
  )
}
