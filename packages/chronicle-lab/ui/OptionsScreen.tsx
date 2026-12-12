// The Options page (#/options; Lior, 12 Dec 2026): "what was done and what
// can be done" for every option. Suggested next on top (the cheapest step
// that would tell something), then one card per option by stage, each value
// with its runs, inputs and judge record against runs that differ from it in
// that option alone, and your call on it; then the coverage, values by
// input. All of it comes from GET /api/options/overview (src/overview.ts).
import { useCallback, useEffect, useState } from 'react'
import type { CellState, InputColumn, OptionCard, Overview, Record5, Suggestion, TryChange, ValueRow } from '../src/overview.ts'
import type { OptionStage } from '../src/options.ts'
import { prefillLink } from './prefill.ts'

const enc = encodeURIComponent
const STAGES: { stage: OptionStage; title: string }[] = [
  { stage: 'annals', title: 'Annals' },
  { stage: 'relations', title: 'Relations' },
  { stage: 'sources', title: 'Sources' },
  { stage: 'formats', title: 'Formats' },
  { stage: 'claude', title: 'Claude' },
  { stage: 'hand', title: 'By hand' },
]

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(path, { method, headers: body === undefined ? {} : { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) })
  const data = (await res.json()) as T & { error?: string }
  if (!res.ok) throw new Error(data.error ?? res.statusText)
  return data
}

/** "won 3–1 · 2 noise", as the runs page's verdicts read. */
function RecordText({ r }: { r: Record5 }) {
  const lean = r.won > r.lost ? 'won' : r.lost > r.won ? 'lost' : 'even'
  const rest = [r.noise ? `${r.noise} noise` : '', r.split ? `${r.split} split` : '', r.pending ? `${r.pending} waiting` : ''].filter(Boolean).join(' · ')
  return (
    <span title={`${r.reports} judge report${r.reports === 1 ? '' : 's'} against runs that differ only in this option`}>
      <span className={`verdict ${lean}`}>
        {lean} {r.won}–{r.lost}
      </span>
      {rest && <span className="muted"> · {rest}</span>}
    </span>
  )
}

const actionHref = (s: Suggestion) => (s.action.kind === 'compare' ? `#/compare/${enc(s.action.a)}/${enc(s.action.b)}` : s.action.kind === 'run' ? `#/run/${enc(s.action.id)}` : prefillLink(s.action.prefill))
const actionText = (s: Suggestion) => (s.action.kind === 'compare' ? 'Compare and judge' : s.action.kind === 'run' ? 'Open the run' : 'New run, prefilled')

/** A value as the page shows it: an unknown guide (the run never finished a turn) says so. */
const shown = (key: string, value: string) => (key === 'guide' && value === '?' ? 'unknown (never ran a turn)' : value)

const CELL_TEXT: Record<CellState, string> = { won: 'won', lost: 'lost', noise: 'noise', run: 'run, not judged', mixed: 'mixed', 'not run': '' }

/**
 * "Try this on (input)": the input's baseline run (the fewest options off
 * their defaults) opened with this one change set in its "Same input, other recipe
 * or options" panel, ready to start (`#/run/<id>/try/<json>`).
 */
function TryOn({ card, value, inputs }: { card: OptionCard; value: string; inputs: InputColumn[] }) {
  const usable = inputs.filter((i) => i.baseline)
  if (!usable.length) return <span className="muted small" title="No input has a finished run">no finished run</span>
  const go = (key: string) => {
    const i = usable.find((x) => x.key === key)
    if (!i?.baseline) return
    // A switch whose step the baseline's recipe lacks comes with a recipe that has it.
    const transform = card.key.startsWith('opt:') ? card.key.slice(4).split('.')[0] : ''
    const recipe = transform && !i.baseline.transforms.includes(transform) ? card.tryRecipe : undefined
    const change: TryChange = { key: card.key, value, ...(recipe ? { recipe } : {}) }
    location.hash = `#/run/${enc(i.baseline.id)}/try/${enc(JSON.stringify(change))}`
  }
  return (
    <select className="small" style={{ maxWidth: '9em' }} value="" onChange={(e) => go(e.target.value)} title={`Start from an input's baseline run with ${card.label} ${value}`}>
      <option value="">Try this on…</option>
      {usable.map((i) => (
        <option key={i.key} value={i.key}>
          {i.label.length > 40 ? `${i.label.slice(0, 38)}…` : i.label} (from {i.baseline!.label}{i.baseline!.off ? `, ${i.baseline!.off} option${i.baseline!.off === 1 ? '' : 's'} off default` : ''})
        </option>
      ))}
    </select>
  )
}

export function OptionsScreen() {
  const [data, setData] = useState<Overview | null>(null)
  const [error, setError] = useState<string | null>(null)
  const load = useCallback(() => {
    call<Overview>('GET', '/api/options/overview').then(setData, (e: Error) => setError(e.message))
  }, [])
  useEffect(load, [load])
  const decide = (key: string, v: ValueRow, decision: 'adopted' | 'rejected' | 'clear') => {
    const note = decision === 'clear' ? undefined : prompt(`A note on ${key}=${v.value}, ${decision} (optional)`, v.decision?.note ?? '')
    if (note === null) return
    call('POST', '/api/options/decide', { value: `${key}=${v.value}`, decision, ...(note ? { note } : {}) }).then(load, (e: Error) => setError(e.message))
  }
  if (!data) return <main>{error ? <p className="error">{error}</p> : <p className="muted">Loading the options…</p>}</main>
  return (
    <main className="options-page">
      <h1>Options</h1>
      <p className="muted small">
        Every way two runs can differ, what was run and judged, and what to try next. A judge record counts only comparisons on the same input between runs that differ in that option and nothing else. Your call on a value
        is kept in options.json (also: <code>npm run lab -- decide &lt;option&gt;=&lt;value&gt; adopted|rejected|clear</code>); it changes no baseline, which is the code&apos;s.
      </p>
      {error && <p className="error">{error}</p>}
      <div className="panel">
        <strong>Suggested next</strong>
        {data.suggestions.length ? (
          <table className="grid suggestions">
            <tbody>
              {data.suggestions.map((s, i) => (
                <tr key={i}>
                  <td>{s.text}</td>
                  <td className="muted small">{s.reason}</td>
                  <td>
                    <a className="button" href={actionHref(s)}>
                      {actionText(s)}
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="muted small">Nothing to suggest: every run that differs from a defaults run in one option is judged against it.</p>
        )}
      </div>
      <div className="option-sections">
      {STAGES.map(({ stage, title }) => {
        const cards = data.options.filter((o) => o.stage === stage)
        if (!cards.length) return null
        return (
          <section key={stage} className={`option-stage${cards.length > 1 ? ' wide' : ''}`}>
            <h2>{title}</h2>
            <div className="option-cards">
              {cards.map((o) => (
                <div key={o.key} className={`panel option-card${o.values.some((v) => v.value.length > 22) ? ' wide' : ''}`}>
                  <div>
                    <strong title={`Option key: ${o.key}`}>{o.label}</strong>
                  </div>
                  <div className="muted small">{o.question}</div>
                  <div className="small">
                    baseline: <b>{shown(o.key, o.baseline)}</b>
                  </div>
                  <table className="grid small">
                    <tbody>
                      {o.values.map((v) => (
                        <tr key={v.value} className={v.runs ? '' : 'muted'}>
                          <td title={v.description}>
                            {v.baseline ? <b>{shown(o.key, v.value)}</b> : shown(o.key, v.value)}
                            {v.decision && (
                              <>
                                {' '}
                                <span className={`status ${v.decision.decision}`} title={[v.decision.note, new Date(v.decision.at).toLocaleString()].filter(Boolean).join(' · ')}>
                                  {v.decision.decision}
                                </span>
                              </>
                            )}
                          </td>
                          <td className="nowrap">{v.runs ? `${v.runs} run${v.runs === 1 ? '' : 's'} · ${v.inputs} input${v.inputs === 1 ? '' : 's'}` : 'not run yet'}</td>
                          <td className="nowrap">{v.record ? <RecordText r={v.record} /> : v.judgedOnlyMixed ? <span className="muted">judged only with other changes</span> : ''}</td>
                          <td className="nowrap">{o.tryable && !v.baseline && <TryOn card={o} value={v.value} inputs={data.inputs} />}</td>
                          <td className="decide">
                            <button className="link small" onClick={() => decide(o.key, v, 'adopted')} title="Mark this value adopted">
                              adopt
                            </button>{' '}
                            <button className="link small" onClick={() => decide(o.key, v, 'rejected')} title="Mark this value rejected">
                              reject
                            </button>
                            {v.decision && (
                              <>
                                {' '}
                                <button className="link small" onClick={() => decide(o.key, v, 'clear')}>
                                  clear
                                </button>
                              </>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ))}
            </div>
          </section>
        )
      })}
      </div>
      <section>
        <h2>Coverage</h2>
        <p className="muted small">Each value off its baseline that was run, and each declared switch, by input (the {data.inputs.length} with the most runs). mixed: run on that input only together with other changes.</p>
        <div className="scroll">
          <table className="grid coverage small">
            <thead>
              <tr>
                <th>Option = value</th>
                {data.inputs.map((i) => (
                  <th key={i.key} title={`${i.label} · ${i.runs} runs`}>
                    <a href={`#/input/${enc(i.key)}`}>{i.label.length > 48 ? `${i.label.slice(0, 46)}…` : i.label}</a>
                    <div className="muted small">{i.runs} runs</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.coverage.map((row) => (
                <tr key={`${row.option}=${row.value}`}>
                  <td title={`${row.option}=${row.value}`}>{row.option.startsWith('opt:') ? `${row.label}: ${row.value}` : `${row.label}: ${shown(row.option, row.value)}`}</td>
                  {row.cells.map((c, k) => (
                    <td key={k}>
                      <a href={c.link} title={c.record ? `${c.record.won}–${c.record.lost}, ${c.record.noise} noise` : c.state}>
                        <span className={`dot ${c.state.replace(' ', '-')}`} /> {CELL_TEXT[c.state]}
                      </a>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="muted small">
          <span className="dot won" /> won · <span className="dot lost" /> lost · <span className="dot noise" /> within noise · <span className="dot run" /> run, not judged · <span className="dot mixed" /> mixed ·{' '}
          <span className="dot not-run" /> not run
        </p>
      </section>
    </main>
  )
}
