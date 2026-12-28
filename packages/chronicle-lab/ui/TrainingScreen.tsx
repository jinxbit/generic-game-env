// The Computer player page (`#/training`): how the training of the 7 Ages
// computer player goes, while it goes. Written to be read on a phone: what is
// being played now, each round with its result and how sure it is, the AI's
// numbers and what training made of them, and any game of a round up close.
import { Fragment, useCallback, useEffect, useState, type ReactNode } from 'react'
import { triedAt } from '../src/training/rounds.ts'
import type { GameLine, RoundLine } from '../src/training/view.ts'
import type { Estimate } from '../src/training/stats.ts'
import type { Round } from '../src/training/types.ts'

const enc = encodeURIComponent
const clock = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
const day = (iso: string) => new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const signed = (x: number, digits = 1) => `${x < 0 ? '−' : '+'}${Math.abs(x).toFixed(digits)}`
const plain = (x: number) => String(Math.round(x * 1000) / 1000)
const labelOf = (round: Round, name: string) => round.info?.[name]?.label ?? name

async function get<T>(path: string): Promise<T> {
  const res = await fetch(path)
  const data = await res.json()
  if (!res.ok) throw new Error(data.error ?? res.statusText)
  return data as T
}

/** What a margin says, in words that don't claim more than the games do. */
export function verdictOf(e: Estimate): { mark: '▲ ' | '▼ ' | ''; tone: 'up' | 'down' | 'even'; text: string } {
  if (e.give === null) return { mark: '', tone: 'even', text: 'too few games to tell' }
  if (e.value - e.give > 0) return { mark: '▲ ', tone: 'up', text: 'better' }
  if (e.value + e.give < 0) return { mark: '▼ ', tone: 'down', text: 'worse' }
  return { mark: '', tone: 'even', text: 'no clear difference' }
}

export function TrainingScreen({ open }: { open?: string }) {
  const [data, setData] = useState<{ rounds: RoundLine[]; now: string } | null>(null)
  const [error, setError] = useState('')
  const load = useCallback(() => {
    get<{ rounds: RoundLine[]; now: string }>('/api/training').then((d) => { setData(d); setError('') }, (e: Error) => setError(e.message))
  }, [])
  useEffect(() => {
    load()
    const timer = setInterval(() => { if (!document.hidden) load() }, 15_000)
    return () => clearInterval(timer)
  }, [load])
  if (!data) return <main className="training">{error ? <p className="error">{error}</p> : <p className="muted">Loading…</p>}</main>
  const one = open ? data.rounds.find((r) => r.round.id === open) : undefined
  return (
    <main className="training">
      {error && <p className="error">Can’t reach the lab right now: {error}</p>}
      {one ? (
        <>
          <a href="#/training" className="button">‹ All rounds</a>
          <RoundCard line={one} now={data.now} open />
          <Games round={one.round} played={one.played} />
        </>
      ) : (
        <>
          <Now rounds={data.rounds} now={data.now} />
          <h2>Rounds</h2>
          {data.rounds.map((line) => <RoundCard key={line.round.id} line={line} now={data.now} />)}
          <Numbers rounds={data.rounds} />
        </>
      )}
    </main>
  )
}

const STALE = 25 * 60_000
const running = (line: RoundLine, now: string) => !line.round.verdict && line.played < line.round.games && line.last !== null && Date.parse(now) - Date.parse(line.last) < STALE

function Now({ rounds, now }: { rounds: RoundLine[]; now: string }) {
  const games = rounds.reduce((n, r) => n + r.played, 0)
  const line = rounds.find((r) => running(r, now))
  const kept = rounds.filter((r) => r.round.kind === 'test' && r.round.verdict?.kept).length
  return (
    <section className="panel">
      <h1>Training the computer player</h1>
      <div className="tiles">
        <Tile value={String(games)} label="games played" />
        <Tile value={String(rounds.length)} label={rounds.length === 1 ? 'round' : 'rounds'} />
        <Tile value={String(kept)} label={kept === 1 ? 'improvement kept' : 'improvements kept'} />
      </div>
      {line ? (
        <p>Now playing <a href={`#/training/${enc(line.round.id)}`}>{line.round.title}</a>.</p>
      ) : (
        <p className="muted">{rounds.length ? 'No games are being played right now.' : 'No round has been started yet.'}</p>
      )}
    </section>
  )
}

const Tile = ({ value, label }: { value: string; label: string }) => (
  <div className="tile"><strong>{value}</strong><span className="muted small">{label}</span></div>
)

function Progress({ line, now }: { line: RoundLine; now: string }) {
  const { round, played, perHour, last } = line
  const left = round.games - played
  const on = running(line, now)
  const hours = perHour ? left / perHour : 0
  if (round.verdict || left <= 0) return <p className="muted small">{played} games{last ? `, the last one at ${day(last)}` : ''}</p>
  return (
    <div>
      <div className="meter" role="progressbar" aria-valuemin={0} aria-valuemax={round.games} aria-valuenow={played}><span style={{ width: `${(100 * played) / round.games}%` }} /></div>
      <p className="muted small">
        {played} of {round.games} games
        {on && perHour > 0 && ` · ${perHour} an hour · about ${hours < 1 ? `${Math.max(1, Math.round(60 * hours))} minutes` : `${hours.toFixed(1)} hours`} to go`}
        {!on && (last ? ` · waiting since ${clock(last)}` : ' · not started yet')}
      </p>
    </div>
  )
}

function RoundCard({ line, now, open = false }: { line: RoundLine; now: string; open?: boolean }) {
  const { round, test } = line
  const v = round.verdict
  return (
    <section className="panel">
      <div className="round-head">
        <h2>{open ? round.title : <a href={`#/training/${enc(round.id)}`}>{round.title}</a>}</h2>
        <span className={`status ${v ? (v.kept ? 'done' : '') : running(line, now) ? 'new' : 'waiting'}`}>{v ? (v.kept ? '✓ kept' : round.kind === 'test' ? 'not kept' : 'finished') : running(line, now) ? 'playing' : line.played >= round.games ? 'all played' : 'waiting'}</span>
      </div>
      {round.note && <p>{round.note}</p>}
      {v && <p><strong>Result:</strong> {v.text}</p>}
      <Progress line={line} now={now} />
      {test && <TestView line={line} open={open} />}
      {line.effects && <Effects line={line} open={open} />}
      {round.candidate && <Changes round={round} />}
      {!open && line.played > 0 && <a href={`#/training/${enc(round.id)}`}>{line.effects ? 'All numbers and games' : 'Its games'} ›</a>}
    </section>
  )
}

function TestView({ line, open }: { line: RoundLine; open: boolean }) {
  const t = line.test!
  const v = verdictOf(t.margin)
  return (
    <>
      <div className="tiles">
        <div className="tile">
          <strong className={`tone-${v.tone}`}>{v.mark}{signed(t.margin.value)}</strong>
          <span className="muted small">glory a game for a changed player{t.margin.give !== null && `, give or take ${t.margin.give.toFixed(1)}`}</span>
        </div>
        <Tile value={`${t.candidateGlory.toFixed(0)} : ${t.todayGlory.toFixed(0)}`} label="average glory, changed AI against today’s" />
        <Tile value={`${t.wins}`} label={`games won, ${t.fairWins.toFixed(0)} expected from equals`} />
      </div>
      <p>
        So far: <strong>{v.text}</strong>.{' '}
        {t.sure !== null && v.tone === 'even' && `The chance that it is really better is about ${Math.round(100 * t.sure)}%.`}
      </p>
      {open && <p>Each empire earns {signed(t.perHarvest.margin.value, 2)} glory a Harvest{t.perHarvest.margin.give !== null && ` (give or take ${t.perHarvest.margin.give.toFixed(2)})`}: {t.perHarvest.candidate.toFixed(2)} against {t.perHarvest.today.toFixed(2)}.</p>}
      {line.settling && line.settling.length > 2 && <Settling points={line.settling} />}
    </>
  )
}

/** The margin as games came in, with its 95% range: a real gain settles above the line. */
function Settling({ points }: { points: NonNullable<RoundLine['settling']> }) {
  const [at, setAt] = useState<number | null>(null)
  const shown = points.filter((p) => p.give !== null)
  if (shown.length < 2) return null
  const [w, h, left, right, top, bottom] = [360, 170, 34, 10, 10, 24]
  const reach = Math.max(5, ...shown.slice(Math.min(3, shown.length - 1)).map((p) => Math.abs(p.value) + p.give!))
  const y = (v: number) => top + ((reach - Math.max(-reach, Math.min(reach, v))) / (2 * reach)) * (h - top - bottom)
  const [a, b] = [shown[0].games, shown.at(-1)!.games]
  const x = (n: number) => left + ((n - a) / Math.max(1, b - a)) * (w - left - right)
  const band = [...shown.map((p) => `${x(p.games)},${y(p.value + p.give!)}`), ...[...shown].reverse().map((p) => `${x(p.games)},${y(p.value - p.give!)}`)].join(' ')
  const p = at === null ? null : shown[at]
  const tick = Math.max(1, Math.round((0.7 * reach) / 5) * 5) || 5
  return (
    <figure>
      <figcaption>Glory gained by the change, as games came in <span className="muted small">(shaded: the 95% range)</span></figcaption>
      <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label="Margin by number of games"
        onPointerMove={(e) => {
          const box = e.currentTarget.getBoundingClientRect()
          const n = a + (((e.clientX - box.left) / box.width) * w - left) / (w - left - right) * (b - a)
          setAt(shown.reduce((k, q, i) => (Math.abs(q.games - n) < Math.abs(shown[k].games - n) ? i : k), 0))
        }}
        onPointerLeave={() => setAt(null)}>
        {[tick, 0, -tick].map((v) => <g key={v}><line x1={left} x2={w - right} y1={y(v)} y2={y(v)} className={v === 0 ? 'axis' : 'grid'} /><text x={left - 5} y={y(v) + 3.5} textAnchor="end">{v === 0 ? '0' : signed(v, 0)}</text></g>)}
        <polygon points={band} className="band" />
        <polyline points={shown.map((q) => `${x(q.games)},${y(q.value)}`).join(' ')} className="line" />
        <text x={left} y={h - 6}>{a} games</text>
        <text x={w - right} y={h - 6} textAnchor="end">{b}</text>
        {p && <><line x1={x(p.games)} x2={x(p.games)} y1={top} y2={h - bottom} className="grid" /><circle cx={x(p.games)} cy={y(p.value)} r={4} className="point" /></>}
      </svg>
      <p className="muted small">{p ? `After ${p.games} games: ${signed(p.value)}, give or take ${p.give!.toFixed(1)}` : 'Touch the chart to read a point.'}</p>
    </figure>
  )
}

/** learn: what more of each number did to glory, the most useful first. */
function Effects({ line, open }: { line: RoundLine; open: boolean }) {
  const { round } = line
  const [told, setTold] = useState<string | null>(null)
  const all = [...line.effects!].sort((a, b) => b.value - a.value)
  if (all.every((e) => e.give === null)) return <p className="muted">It takes about {Math.ceil(((round.shaken?.length ?? 0) + 5) / (round.players - 1))} games before the first results show.</p>
  const clear = all.filter((e) => verdictOf(e).tone !== 'even')
  const list = open ? all : [...all].sort((a, b) => Math.abs(b.value) / (b.give || 1) - Math.abs(a.value) / (a.give || 1)).slice(0, 6).sort((a, b) => b.value - a.value)
  const reach = Math.max(1, ...all.map((e) => Math.abs(e.value) + (e.give ?? 0)))
  const pos = (v: number) => 50 + (50 * v) / reach
  return (
    <figure>
      <figcaption>
        {open ? 'What counting each thing for more does to a player’s glory in a game' : 'The clearest signs so far: glory from counting it for more'}
        <span className="muted small"> (line: the 95% range; tap one for what it means)</span>
      </figcaption>
      <div className="effects">
        {list.map((e) => {
          const v = verdictOf(e)
          return (
            <button key={e.weight} type="button" className="effect" aria-expanded={told === e.weight} onClick={() => setTold(told === e.weight ? null : e.weight)}>
              <span>{labelOf(round, e.weight)}<span className="muted small"> now {plain(round.base[e.weight as keyof Round['base']])}</span></span>
              <span className="track">
                <i className="zero" />
                <i className="range" style={{ left: `${pos(e.value - (e.give ?? 0))}%`, width: `${(100 * (e.give ?? 0)) / reach}%` }} />
                <i className={`knob ${v.tone}`} style={{ left: `${pos(e.value)}%` }} />
              </span>
              <span className={`num tone-${v.tone}`}>{v.mark}{signed(e.value)}<span className="muted small"> glory</span></span>
              {told === e.weight && (
                <span className="means small">
                  {round.info?.[e.weight]?.means} Tried at {plain(triedAt(round, e.weight as keyof Round['base'])[0])} and at {plain(triedAt(round, e.weight as keyof Round['base'])[1])}: players with the higher one ended {signed(e.value)} glory{e.give !== null && `, give or take ${e.give.toFixed(1)}`}. {v.tone === 'even' ? 'That can still be luck.' : 'That stands clear of luck.'}
                </span>
              )}
            </button>
          )
        })}
      </div>
      <p className="muted small">
        {clear.length ? `${clear.length} of ${all.length} stand clear of luck (▲ more is better, ▼ less is better). With this many, about one can still do so by luck.` : `None of the ${all.length} stands clear of luck yet.`}
        {' '}“More” is {round.spread} times today’s number, against 1/{round.spread} of it{round.levels && ', or a rule switched on against off'}.
      </p>
    </figure>
  )
}

function Changes({ round }: { round: Round }) {
  return (
    <details>
      <summary>What it changes ({Object.keys(round.candidate!).length} {Object.keys(round.candidate!).length === 1 ? 'number' : 'numbers'})</summary>
      <table className="wide">
        <thead><tr><th>Number</th><th className="num">Before</th><th className="num">Changed</th></tr></thead>
        <tbody>{Object.entries(round.candidate!).map(([k, v]) => <tr key={k}><td>{labelOf(round, k)}</td><td className="num">{plain(round.base[k as keyof Round['base']])}</td><td className="num"><strong>{plain(v as number)}</strong></td></tr>)}</tbody>
      </table>
    </details>
  )
}

/** The AI's numbers: what they were before any training, and what the kept rounds made of them. */
function Numbers({ rounds }: { rounds: RoundLine[] }) {
  const oldest = rounds.at(-1)?.round
  const newest = rounds.find((r) => !r.round.outside)?.round
  if (!oldest || !newest) return null
  const best: Record<string, number> = { ...newest.base }
  for (const { round } of [...rounds].reverse()) if (round.verdict?.kept) Object.assign(best, round.candidate)
  const groups = new Map<string, string[]>()
  for (const k of Object.keys(best)) {
    const group = newest.info?.[k]?.group ?? 'Other'
    groups.set(group, [...(groups.get(group) ?? []), k])
  }
  return (
    <section className="panel">
      <h2>The AI’s numbers</h2>
      <p className="muted small">What the computer player weighs things by, mostly in glory. Changed ones show what they were before the training. Tap a group.</p>
      {[...groups].map(([group, names]) => {
        const changed = names.filter((k) => oldest.base[k as keyof Round['base']] !== undefined && oldest.base[k as keyof Round['base']] !== best[k]).length
        return (
          <details key={group}>
            <summary>{group}{changed ? <span className="tag mark"> {changed} changed</span> : null}</summary>
            <table className="wide">
              <tbody>{names.map((k) => {
                const before = oldest.base[k as keyof Round['base']]
                return <tr key={k}><td>{labelOf(newest, k)}<div className="muted small">{newest.info?.[k]?.means}</div></td><td className="num">{before !== undefined && before !== best[k] && <s className="muted">{plain(before)}</s>} <strong>{plain(best[k])}</strong></td></tr>
              })}</tbody>
            </table>
          </details>
        )
      })}
    </section>
  )
}

const SEAT = ['s1', 's2', 's3', 's4', 's5', 's6', 's7']

function Games({ round, played }: { round: Round; played: number }) {
  const [games, setGames] = useState<GameLine[] | null>(null)
  const [open, setOpen] = useState<number | null>(null)
  const [most, setMost] = useState(15)
  useEffect(() => {
    get<GameLine[]>(`/api/training/${enc(round.id)}`).then(setGames, () => setGames(null))
  }, [round.id, played])
  if (!games?.length) return null
  return (
    <section className="panel">
      <h2>Its games</h2>
      <p className="muted small">Final glory of each player, the newest game first. {round.kind === 'test' && !round.outside && 'Marked: played by the changed AI. '}Tap one to see how it went.</p>
      {games.slice(0, most).map((g) => (
        <div key={g.n}>
          <button className="game" aria-expanded={open === g.n} onClick={() => setOpen(open === g.n ? null : g.n)}>
            <span className="muted small">#{g.n + 1}</span>
            {g.glory.map((n, i) => <span key={i} className={g.candidate.includes(i) ? 'changed-seat' : ''}>{n === Math.max(...g.glory) ? <strong>{n}</strong> : n}</span>)}
            <span className="muted small">{clock(g.at)}</span>
          </button>
          {open === g.n && <Game game={g} round={round} />}
        </div>
      ))}
      {games.length > most && <button onClick={() => setMost(most + 30)}>Show more</button>}
    </section>
  )
}

/** The page that shows a game on its board, or one empire's history in it (packages/seven-ages/src/view/table/historyLink.tsx). */
const watchPage = (round: string, game: number, empire?: string) => `/watch.html?round=${enc(round)}&game=${game}${empire ? `&empire=${enc(empire)}` : ''}`

function Game({ game, round }: { game: GameLine; round: Round }) {
  const [w, h, left, right, top, bottom] = [360, 160, 30, round.names ? 84 : 62, 8, 22]
  const most = Math.max(10, ...game.curve.flat())
  const turns = game.curve.length - 1
  const x = (t: number) => left + (t / Math.max(1, turns)) * (w - left - right)
  const y = (v: number) => top + (1 - v / most) * (h - top - bottom)
  // End labels kept a line apart.
  const ends = game.glory.map((v, i) => ({ i, y: y(v) })).sort((a, b) => a.y - b.y)
  ends.forEach((e, k) => { if (k) e.y = Math.max(e.y, ends[k - 1].y + 13) })
  const spill = Math.max(0, (ends.at(-1)?.y ?? 0) - (h - bottom))
  const name = (i: number) => round.names?.[i] ?? `Player ${i + 1}${game.candidate.includes(i) ? '*' : ''}`
  const seats: ReactNode[] = game.glory.map((v, i) => {
    const own = game.empires.filter((e) => e.seat === i)
    return (
      <tr key={i}>
        <td><i className={`key ${SEAT[i]}`} /> {name(i)}</td>
        <td className="num">{v}</td>
        <td className="small">{own.sort((a, b) => b.glory - a.glory).map((e, k) => <Fragment key={k}>{k > 0 && ', '}{game.watchable ? <a href={watchPage(round.id, game.n, e.name)} title="Its history, on the board">{e.name}</a> : e.name} {e.glory}{e.alive ? '' : ' †'}</Fragment>)}</td>
      </tr>
    )
  })
  return (
    <figure>
      <figcaption>Glory by turn{round.kind === 'test' && !round.outside && <span className="muted small"> (* the changed AI)</span>}</figcaption>
      <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label="Glory by turn">
        {[0, Math.round(most / 2), most].map((v) => <g key={v}><line x1={left} x2={w - right} y1={y(v)} y2={y(v)} className={v ? 'grid' : 'axis'} /><text x={left - 5} y={y(v) + 3.5} textAnchor="end">{v}</text></g>)}
        {game.glory.map((_, i) => <polyline key={i} className={`curve ${SEAT[i]}`} points={game.curve.map((row, t) => `${x(t)},${y(row[i])}`).join(' ')} />)}
        {ends.map((e) => <text key={e.i} x={w - right + 5} y={e.y + 3.5 - spill}>{name(e.i)}</text>)}
        <text x={left} y={h - 5}>start</text>
        <text x={w - right} y={h - 5} textAnchor="end">end of turn {turns}</text>
      </svg>
      {game.watchable && <p><a className="button" href={watchPage(round.id, game.n)}>Watch it on the board ›</a></p>}
      <table className="wide"><thead><tr><th>Player</th><th className="num">Glory</th><th>Its empires and their glory († gone){game.watchable && '; tap one for its history'}</th></tr></thead><tbody>{seats}</tbody></table>
    </figure>
  )
}
