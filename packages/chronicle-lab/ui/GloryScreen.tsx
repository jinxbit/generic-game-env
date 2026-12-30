// What each action of a finished game did to the glory
// (`#/training/<round>/<game>/<empire>/<turn>`): one empire at a time, a block
// per turn with what it did, what was done to it, and its place and glory in
// every category before and after, each change with who caused it (Lior, 28 Dec
// 2026: "I don't have a view where I can see the actions that were taken and
// the impact on the glory categories"). Under a turn the same turn of other
// empires can be added (29 Dec: "so that I can review what they did in the same
// time"). The numbers are made in the page
// (../src/training/glory.ts), so it opens for every game whose moves were kept.
import { Fragment, useEffect, useMemo, useState, type ReactNode } from 'react'
import { MAP_SHAPES, ordinal, type AreaId, type EmpireId, type GameData } from '@game-platform/seven-ages/glory'
import { gloryStory, toldOf, totalOf, unitsText, type Asked, type GloryChange, type GloryStory, type Standing, type TurnOf } from '../src/training/glory.ts'
import type { WatchData } from '../src/training/view.ts'
import { gloryPage, slug, watchPage } from './links.ts'
import { replay } from './replay.ts'
import { WhyTurn } from './WhyTurn.tsx'

interface Loaded { story: GloryStory; data: WatchData; players: { id: string; name: string }[]; note: string }

const num = (n: number) => String(n).replace('-', '−')
const breath = () => new Promise<void>((go) => setTimeout(go))
const ACTION: Record<string, string> = { start: 'start', manoeuvre: 'Manoeuvre', production: 'Production', civilise: 'Civilise', trade: 'Trade', destiny: 'Destiny', discard: 'discard', vote: 'vote on a Heresy' }
const actionName = (a: string | null) => ACTION[a ?? ''] ?? (a ? a.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase()) : 'action')

export function GloryScreen({ round, game, empire, turn }: { round: string; game: number; empire?: string; turn: number | null }) {
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [done, setDone] = useState(0)
  const [error, setError] = useState('')
  useEffect(() => {
    let left = false
    const rest = async (at: number) => {
      setDone(at)
      await breath()
      if (left) throw new Error('left')
    }
    void (async () => {
      const res = await fetch(`/api/training/${encodeURIComponent(round)}/${game}`)
      const data = (await res.json()) as WatchData & { error?: string }
      if (!res.ok) throw new Error(data.error ?? res.statusText)
      const { states, stopped } = await replay(data, (at) => rest(at * 0.35))
      const story = await gloryStory(states, (at) => rest(0.35 + at * 0.65))
      if (left) return
      const note = stopped !== null ? `This game was played by other rules than the ones here: it is shown up to move ${stopped}.` : data.finished ? '' : 'This game is still being played: it is shown as far as it had gone when this page was opened.'
      setLoaded({ story, data, note, players: states[0].players.map((p, i) => ({ id: p.id, name: p.displayName + (data.candidate.includes(i) ? ' (changed AI)' : '') })) })
    })().catch((e: Error) => { if (!left) setError(e.message) })
    return () => { left = true }
  }, [round, game])
  if (error) return <main className="training"><p className="error">{error}</p></main>
  if (!loaded) return <main className="training"><p className="muted">Playing the game back… {Math.floor(done * 100)}%</p></main>
  return <Story {...loaded} round={round} game={game} empire={empire} turn={turn} />
}

/** An empire by a part of its name, as somebody would write the address: "kush" for the Kingdom of Kush, "shang" for the Shang (Yin). */
const called = <E extends { name: string }>(empires: E[], word: string | undefined): E | undefined => (word ? empires.find((e) => `-${slug(e.name)}-`.includes(`-${word}-`)) : undefined)

function Story({ story, data, players, note, round, game, empire, turn }: Loaded & { round: string; game: number; empire?: string; turn: number | null }) {
  const byGlory = useMemo(() => [...story.empires].sort((a, b) => b.total - a.total), [story])
  const one = story.empires.find((e) => slug(e.id) === empire) ?? story.empires.find((e) => slug(e.name) === empire) ?? called(byGlory, empire) ?? byGlory[0]
  // Two empires may share a name (one card started twice): their ids tell them apart.
  const key = (e: { id: string; name: string }) => (story.empires.filter((x) => x.name === e.name).length > 1 ? e.id : e.name)
  const seat = (player: string) => players.findIndex((p) => p.id === player)
  useEffect(() => {
    if (turn) document.getElementById(`turn-${turn}`)?.scrollIntoView()
    else scrollTo(0, 0)
    // The turns of a whole game don't fit beside each other: their rows begin at the turn read, or at the empire's first.
    for (const row of document.querySelectorAll<HTMLElement>('.glory-bar nav, .glory-rates')) {
      const at = row.querySelector<HTMLElement>('[aria-current]') ?? row.querySelector<HTMLElement>('a, .there')
      if (at) row.scrollLeft = at.offsetLeft - row.offsetLeft - (turn ? row.clientWidth / 2 : 0)
    }
  }, [one, turn])
  const [beside, setBeside] = useBeside(`${round}/${game}/${data.at}`)
  if (!one) return <main className="training"><p>No empire was started in this game yet.</p></main>
  const names = new Map(story.empires.map((e) => [e.id, e]))
  const page = (t?: number) => gloryPage(round, game, key(one), t)
  const last = Math.max(data.turns > 20 ? 0 : data.turns, story.turns.at(-1)?.turn ?? 0)
  const turnBefore = (t: TurnOf): TurnOf | undefined => story.turns[story.turns.indexOf(t) - 1]
  const isThere = (t: TurnOf, id: EmpireId) => Boolean(t.endGlory[id] || turnBefore(t)?.endGlory[id] || t.start.empires[id])
  const there = story.turns.filter((t) => isThere(t, one.id))
  const card = (t: TurnOf, e: typeof one, remove?: () => void) => <Turn key={`${e.id} ${t.turn}`} {...{ story, t, players, names, data, round, remove }} one={e} before={turnBefore(t)} watch={watchPage(round, game, story.empires.filter((x) => x.full === e.full).length > 1 ? e.id : e.full, t.turn)} />
  return (
    <main className="training glory">
      <p className="bar">
        <a className="button" href={`#/training/${encodeURIComponent(round)}`}>‹ The round</a>
        <a className="button" href={watchPage(round, game)}>Watch the game ›</a>
      </p>
      <h1>What each action did to the glory</h1>
      <p className="muted">Game {game + 1}, {story.turns.length} turns, {players.length} players. One block a turn.</p>
      {note && <p className="error">{note}</p>}
      <div className="glory-bar">
        <label>Empire{' '}
          <select value={one.id} onChange={(e) => { location.hash = gloryPage(round, game, key(names.get(e.target.value)!)).slice(1) }}>
            {players.map((p) => <optgroup key={p.id} label={p.name}>{byGlory.filter((e) => e.player === p.id).map((e) => <option key={e.id} value={e.id}>{e.name}, {num(e.total)} glory</option>)}</optgroup>)}
          </select>
        </label>
        <nav aria-label="Turns">
          {Array.from({ length: last }, (_, i) => i + 1).map((t) => there.some((x) => x.turn === t)
            ? <a key={t} href={page(t)} aria-label={`Turn ${t}`} aria-current={t === turn || undefined} onClick={() => document.getElementById(`turn-${t}`)?.scrollIntoView()}>{t}</a>
            : <span key={t}>{t}</span>)}
        </nav>
      </div>
      <p><strong>{one.name}</strong>, played by {players[seat(one.player)]?.name}, won {num(one.total)} glory at the Harvests. By turn, what its board was worth at the Harvest, before the best empire of that turn (grey):</p>
      <Rates story={story} id={one.id} last={last} />
      {there.map((t) => {
        const shown = (beside[t.turn] ?? []).filter((id) => id !== one.id && names.has(id))
        const others = byGlory.filter((e) => e.id !== one.id && !shown.includes(e.id) && isThere(t, e.id))
        return (
          <Fragment key={`${one.id} ${t.turn}`}>
            {card(t, one)}
            {shown.map((id) => card(t, names.get(id)!, () => setBeside(t.turn, (l) => l.filter((x) => x !== id))))}
            {others.length > 0 && (
              <select className="add-empire" aria-label={`Add another empire’s turn ${t.turn}`} value="" onChange={(e) => setBeside(t.turn, (l) => [...l, e.target.value])}>
                <option value="" disabled>+ Another empire in turn {t.turn}</option>
                {players.map((p) => ({ p, own: others.filter((e) => e.player === p.id) })).filter(({ own }) => own.length).map(({ p, own }) => (
                  <optgroup key={p.id} label={p.name}>{own.map((e) => <option key={e.id} value={e.id}>{e.name}: {headline(story, t, turnBefore(t), e.id)}{t.endGlory[e.id] && `, ${num(totalOf(t.endGlory[e.id]))} glory`}</option>)}</optgroup>
                ))}
              </select>
            )}
          </Fragment>
        )
      })}
      <p className="muted small">Places and glory are counted by the Harvest’s own rules, from the board after every move. <span className="tag">a guess</span> marks a change whose cause the game’s record doesn’t name: when it happened is certain, what did it is not.</p>
    </main>
  )
}

/** The empires added beside the one read, by turn. Kept while the tab is open: a phone loads a page left for a while anew. */
function useBeside(key: string): [Record<number, EmpireId[]>, (turn: number, change: (l: EmpireId[]) => EmpireId[]) => void] {
  const place = `glory beside ${key}`
  const [beside, set] = useState<Record<number, EmpireId[]>>(() => JSON.parse(sessionStorage.getItem(place) ?? '{}') as Record<number, EmpireId[]>)
  return [beside, (turn, change) => {
    const next = { ...beside, [turn]: change(beside[turn] ?? []) }
    sessionStorage.setItem(place, JSON.stringify(next))
    set(next)
  }]
}

const actionsOf = (story: GloryStory, t: TurnOf, id: EmpireId) => story.told.filter((x) => x.turn === t.turn && x.kind === 'action' && x.empires[0] === id).map((x) => x.text.replace(/^.*? turns? to /, '').replace(/\.$/, ''))

/** An empire's turn in a few words: its actions, or why there was none. */
function headline(story: GloryStory, t: TurnOf, before: TurnOf | undefined, id: EmpireId): string {
  const idle = t.idle[id]
  return actionsOf(story, t, id).join(', then ') || (idle ? (idle.action ? `${actionName(idle.action)}, ${STOPPED[idle.fate]}` : 'no action') : !before?.endGlory[id] && toldOf(story, t, id).own.length ? 'it starts' : 'no action')
}

const bestOf = (t: TurnOf): [EmpireId, number] | undefined => Object.entries(t.endGlory).map(([id, s]): [string, number] => [id, totalOf(s)]).sort((a, b) => b[1] - a[1])[0]

function Rates({ story, id, last }: { story: GloryStory; id: EmpireId; last: number }) {
  const rows = Array.from({ length: last }, (_, i) => story.turns.find((t) => t.turn === i + 1))
  const top = Math.max(1, ...rows.map((t) => (t?.endGlory[id] && bestOf(t)?.[1]) || 0))
  return (
    <div className="glory-rates">
      {rows.map((t, i) => {
        const [own, best] = [t?.endGlory[id] && totalOf(t.endGlory[id]), t && bestOf(t)?.[1]]
        return (
          <div key={i} className={own === undefined ? undefined : 'there'}>
            <div className="column">
              {own !== undefined && best !== undefined && <>
                <i style={{ height: `${(80 * Math.max(0, best)) / top}%` }} />
                <i className="own" style={{ height: `${(80 * Math.max(0, own)) / top}%` }} />
                <span style={{ bottom: `${(80 * Math.max(0, best)) / top}%` }}>{num(best)}</span>
              </>}
            </div>
            <strong>{own === undefined ? '' : num(own)}</strong>
            <span className="muted">{i + 1}</span>
          </div>
        )
      })}
    </div>
  )
}

interface TurnProps {
  data: WatchData
  round: string
  story: GloryStory
  t: TurnOf
  before?: TurnOf
  one: GloryStory['empires'][number]
  players: Loaded['players']
  names: Map<EmpireId, GloryStory['empires'][number]>
  watch: string
  /** Of an empire added beside the one read: takes it away again. */
  remove?: () => void
}

const NONE: Asked[] = []
const STOPPED = { heresy: 'lost to a Heresy', passed: 'but it passed', fell: 'but it fell first', none: '' }
const signed = (n: number) => (n > 0 ? `+${n}` : num(n))

function Turn(props: TurnProps) {
  const { story, t, before, one, names, watch, data, round, players, remove } = props
  const [open, setOpen] = useState(false)
  const [openAfter, setOpenAfter] = useState(false)
  const [asked, setAsked] = useState(false)
  const id = one.id
  const now = t.endGlory[id]
  const was = before?.endGlory[id]
  const [a, b] = [was && totalOf(was), now && totalOf(now)]
  const best = bestOf(t)
  const actions = actionsOf(story, t, id)
  const { own, others } = toldOf(story, t, id)
  const idle = t.idle[id]
  const levels = t.levels.filter((x) => x.id === id)
  const chose = t.chose[one.player]
  const known = new Set([...Object.keys(was ?? {}), ...Object.keys(now ?? {})])
  const paid = t.harvest?.paid[id]
  const lost = !now && t.harvest !== undefined
  const cards = paid !== undefined && b !== undefined && paid !== b
  return (
    <section className={remove ? 'panel beside' : 'panel'} id={remove ? undefined : `turn-${t.turn}`} aria-label={`${one.name}, turn ${t.turn}`}>
      <div className="round-head">
        <h2>{remove ? one.name : `Turn ${t.turn}`}: {headline(story, t, before, id)}</h2>
        <a href={watch} className="small">On the board ›</a>
      </div>
      {remove && <p className="round-head"><span className="muted">Turn {t.turn}, played by {players.find((p) => p.id === one.player)?.name}</span><button type="button" onClick={remove} aria-label={`Take the ${one.name} away from turn ${t.turn}`}>Remove</button></p>}
      {b === undefined ? <p className="tone-down"><strong>{lost ? 'The empire is gone.' : 'It is off the map.'}</strong></p> : (
        <p>Its board {t.harvest ? 'was' : 'would be'} worth <strong className={a !== undefined && a !== b ? (b > a ? 'tone-up' : 'tone-down') : ''}>{num(b)} glory</strong> at {t.harvest ? 'this turn’s Harvest' : 'a Harvest now'}{a !== undefined && (a === b ? ', the same as at the last one' : `, ${b > a ? 'up' : 'down'} from ${num(a)} at the last one`)}. <span className="muted">{best && (best[0] === id ? 'The best of all empires.' : `Best: ${names.get(best[0])?.name} with ${num(best[1])}.`)}</span></p>
      )}
      {idle && <p>{idle.action && `It had chosen ${actionName(idle.action)}. `}{idle.why}</p>}
      {chose && (now || actions.length > 0 || idle) && (
        <details onToggle={(e) => e.currentTarget === e.target && setAsked(e.currentTarget.open)}>
          <summary>Why the AI chose this</summary>
          {asked && <WhyTurn round={round} chose={chose} moves={t.moves[id] ?? NONE} data={data} empire={id} name={one.full} />}
        </details>
      )}
      <Lines title={`What the ${one.name} did`} lines={own.filter((x) => !(idle?.fate === 'heresy' && x.kind.startsWith('heresy'))).map((x) => x.text)} none={actions.some((x) => /Destiny/i.test(x)) ? 'Drew cards, nothing on the board.' : 'Nothing on the board.'} />
      {others.length > 0 && <Lines title="What others and cards did" lines={others.map((x, i) => (x.actor && x.actor !== id && x.actor !== others[i - 1]?.actor && !x.text.includes(names.get(x.actor)?.name ?? '') ? `In the action of the ${names.get(x.actor)?.name}: ${x.text}` : x.text))} />}
      {now && <><h3>What it has</h3><p><Stock t={t} before={before} id={id} />{levels.some((x) => x.why !== 'free progress') && ` Levels: ${levels.map((x) => `${signed(x.by)} ${x.why}`).join(', ')}.`}</p></>}
      {now && (
        <>
          <h3>Glory by category</h3>
          <ul className="glory-cats">{[...known].filter((k) => was?.[k]?.glory || now[k]?.glory || now[k]?.cat).map((k) => (
            <Category key={k} id={id} was={was?.[k]} now={now[k]} first={!was} names={names} changes={story.changes.filter((c) => c.turn === t.turn && c.empire === id && c.what === k)} />
          ))}</ul>
        </>
      )}
      {paid !== undefined && now && <p><strong>Paid at this Harvest: {num(paid)}</strong>{cards && <span className="muted small"> (cards played on the Harvest made it differ from {num(b!)}: {t.harvest!.lines.filter((l) => l.empireId === id && l.glory).map((l) => `${now[l.what]?.label ?? l.what} ${num(l.glory)}`).join(', ') || 'nothing was paid'})</span>}</p>}
      {t.start.empires[id] && (
        <details onToggle={(e) => setOpen(e.currentTarget.open)}>
          <summary>The situation as this turn began</summary>
          {open && <Situation {...props} />}
        </details>
      )}
      <details onToggle={(e) => setOpenAfter(e.currentTarget.open)}>
        <summary>The situation {t.harvest ? 'after this turn' : 'now'}</summary>
        {openAfter && <Situation {...props} after />}
      </details>
    </section>
  )
}

/** Told twice, as when no leader is found at every draw, a line stands once with how often. */
const Lines = ({ title, lines, none }: { title: string; lines: string[]; none?: string }) => (
  <>
    <h3>{title}</h3>
    {lines.length ? <ul>{[...new Set(lines)].map((x) => {
      const n = lines.filter((y) => y === x).length
      return <li key={x}>{x}{n > 1 && ` (${n} times)`}</li>
    })}</ul> : <p>{none}</p>}
  </>
)

function stockOf(g: GameData | undefined, id: EmpireId) {
  if (!g?.empires[id]) return null
  const held = Object.values(g.areas).filter((a) => a.heldBy === id)
  return { area: held.length, unit: Object.values(g.units).filter((u) => u.empireId === id).length, city: held.filter((a) => a.city).length, temple: held.filter((a) => a.temple).length, level: g.empires[id].level, money: g.empires[id].money }
}

function Stock({ t, before, id }: { t: TurnOf; before?: TurnOf; id: EmpireId }) {
  const [a, b] = [stockOf(before?.end, id), stockOf(t.end, id)!]
  const show = (k: keyof typeof b, word: (n: number) => string, sign = '') => (!a || a[k] === b[k] ? word(b[k]).replace('#', sign + b[k]) : <><strong className={b[k] > a[k] ? 'tone-up' : 'tone-down'}>{sign}{a[k]} to {sign}{b[k]}</strong>{word(b[k]).replace('#', '')}</>)
  const count = (one: string, many: string) => (n: number) => `# ${n === 1 ? one : many}`
  return <>{show('area', count('area', 'areas'))}, {show('unit', count('unit', 'units'))}, {show('city', count('city', 'cities'))}, {show('temple', count('temple', 'temples'))}, progress level {show('level', () => '#')}, money {show('money', () => '#', '$')}.</>
}

const placeOf = (s: Standing | undefined) => (!s ? 'not there' : s.rows ? (s.place ? ordinal(s.place) : 'none') : s.cat?.kind === 'homeland' ? (s.glory > 0 ? 'held' : 'lost') : '')

function Category({ id, was, now, first, names, changes }: { id: EmpireId; was?: Standing; now?: Standing; first: boolean; names: TurnProps['names']; changes: GloryChange[] }) {
  const s = (now ?? was)!
  const [a, b] = [was?.glory ?? 0, now?.glory ?? 0]
  const [pa, pb] = [placeOf(was), placeOf(now)]
  const moved = !first && (a !== b || pa !== pb)
  return (
    <li className={changes.length ? (b < a ? 'down' : b > a ? 'up' : 'both') : ''}>
      <div>
        <span><strong>{s.label}</strong> {s.most > 0 && <span className="muted small">up to {s.most}</span>}</span>
        <span className="num">{moved && <span className="muted small">{[pa, num(a)].filter(Boolean).join(' · ')} → </span>}<strong className={moved && a !== b ? (b > a ? 'tone-up' : 'tone-down') : ''}>{[pb, num(b)].filter(Boolean).join(' · ')}</strong></span>
      </div>
      {changes.map((c, i) => <Change key={i} c={c} id={id} names={names} />)}
      {now?.rows && <p className="muted small">{rivals(now, id, names)}</p>}
    </li>
  )
}

/** One change: from what to what, who did it, and how. */
function Change({ c, id, names }: { c: GloryChange; id: EmpireId; names: TurnProps['names'] }) {
  const name = (x: EmpireId) => names.get(x)?.name ?? 'a fallen empire'
  const { cause } = c
  const who = cause.atStart ? 'As the turn began' : cause.card ? `By a card, ${cause.card.name} of ${cause.card.player}` : !cause.actor ? 'Between two actions' : cause.actor === id ? `By its own ${actionName(cause.action)}` : `By the ${name(cause.actor)}, ${actionName(cause.action)}`
  const how: ReactNode[] = c.shifts.slice(0, 3).map((x) => `${x.id === id ? 'its own' : name(x.id)} ${x.from} to ${x.to}${x.how ? ` (${x.how})` : ''}`)
  if (c.shifts.length > 3) how.push(`${c.shifts.length - 3} more`)
  if (cause.why) how.push(cause.why)
  else if (c.pays && !how.length) how.push(`the category pays up to ${c.pays[1]} now, ${c.pays[0]} before`)
  if (cause.text && !cause.why && !c.shifts.some((x) => x.how)) how.push(cause.text.replace(/\.$/, ''))
  return (
    <p className="change small"><strong className={c.to > c.from ? 'tone-up' : 'tone-down'}>{num(c.from)} to {num(c.to)}</strong> {who}{how.length > 0 && `: ${how.join('; ')}`}. {!cause.sure && <span className="tag">a guess</span>}</p>
  )
}

function rivals(s: Standing, id: EmpireId, names: TurnProps['names']): string {
  const rows = s.rows!
  const say = (r: { id: EmpireId; value: number }) => `${names.get(r.id)?.name ?? 'a fallen empire'} ${r.value}`
  if (!rows.length) return 'Nobody has any.'
  const i = rows.findIndex((r) => r.id === id)
  if (i < 0) return `Has none. ${rows.slice(0, 2).map(say).join(', ')}.`
  const out = [`Has ${s.value}`]
  if (i > 0) out.push(`1st ${say(rows[0])}`)
  if (i > 1) out.push(`just ahead ${say(rows[i - 1])}`)
  out.push(rows[i + 1] ? `${rows[i + 1].value === s.value ? 'level with' : 'next'} ${say(rows[i + 1])}` : 'nobody behind')
  return `${out.join(', ')}.`
}

/** Who has units in an area or holds it, kingdoms left out. */
const holderOf = (g: GameData, a: AreaId): EmpireId | null => {
  const h = g.areas[a]?.heldBy ?? Object.values(g.units).find((u) => u.area === a)?.empireId ?? null
  return h && h !== 'kingdom' ? h : null
}
const ownAreas = (g: GameData, id: EmpireId): AreaId[] => g.map.areas.map((a) => a.id).filter((a) => g.areas[a]?.heldBy === id || Object.values(g.units).some((u) => u.area === a && u.empireId === id))
const nextTo = (g: GameData, own: AreaId[]): AreaId[] => {
  const land = new Set(g.map.areas.filter((a) => a.kind === 'land').map((a) => a.id))
  return [...new Set(g.map.borders.flatMap((b) => (own.includes(b.a) ? [b.b] : own.includes(b.b) ? [b.a] : [])))].filter((a) => !own.includes(a) && land.has(a))
}

/** The land around an empire as its turn began, or `after` it: just before the Harvest, all that the others did in between included. */
function Situation({ t, before, one, players, names, after }: TurnProps & { after?: boolean }) {
  const g = after ? t.end : t.start
  const id = one.id
  const e = g.empires[id]
  const holder = (a: AreaId) => holderOf(g, a)
  const area = new Map(g.map.areas.map((a) => [a.id, a]))
  const [atStart, atEnd] = [ownAreas(t.start, id), ownAreas(t.end, id)]
  const own = after ? atEnd : atStart
  // One that starts this turn has won all it has: nothing to mark.
  const won = after && atStart.length ? atEnd.filter((a) => !atStart.includes(a)) : []
  const lost = after ? atStart.filter((a) => !atEnd.includes(a)) : []
  const next = nextTo(g, own)
  // Both maps show the same piece of the world, to be compared.
  const near = [...new Set([...atStart, ...nextTo(t.start, atStart), ...atEnd, ...nextTo(t.end, atEnd)])]
  const by = new Map<EmpireId, AreaId[]>()
  for (const a of next) { const h = holder(a); if (h) by.set(h, [...(by.get(h) ?? []), a]) }
  const kingdoms = next.filter((a) => g.areas[a]?.heldBy === 'kingdom')
  const free = next.filter((a) => !holder(a) && !kingdoms.includes(a))
  const rate = (x: EmpireId) => totalOf(after ? t.endGlory[x] : (before?.endGlory[x] ?? t.startGlory[x]))
  const at = (a: AreaId, x: EmpireId) => `${area.get(a)?.name}${a === e?.capital && x === id ? ', the capital' : ''} (${unitsText(g, a, x) || 'no units'})`
  const hand = t.hands[one.player] ?? []
  const player = players.find((p) => p.id === one.player)?.name
  const takenBy = (a: AreaId) => { const h = holder(a); return h ? ` (now the ${names.get(h)?.name})` : g.areas[a]?.heldBy === 'kingdom' ? ' (now a neutral kingdom)' : ' (now free)' }
  return (
    <>
      <GloryMap {...{ g, id, near, won, lost, holder, players, names }} />
      {won.length > 0 && <p><strong className="tone-up">Won:</strong> {won.map((a) => area.get(a)?.name).join(', ')}.</p>}
      {lost.length > 0 && <p><strong className="tone-down">Lost:</strong> {lost.map((a) => `${area.get(a)?.name}${takenBy(a)}`).join(', ')}.</p>}
      {e && <>
        <h3>Own areas</h3>
        <p>{own.map((a) => at(a, id)).join('; ') || 'None'}. Money ${e.money}, progress level {e.level}.</p>
        <h3>Neighbours by land</h3>
        {by.size ? <ul>{[...by].sort((a, b) => rate(b[0]) - rate(a[0])).map(([x, l]) => <li key={x}><strong>{names.get(x)?.name}</strong> ({players.find((p) => p.id === names.get(x)?.player)?.name}{names.get(x)?.player === one.player && ', the same player'}, {num(rate(x))} at {after ? 'this' : 'the last'} Harvest): {l.map((a) => at(a, x)).join('; ')}</li>)}</ul> : <p>None.</p>}
        {kingdoms.length > 0 && <><h3>Neutral kingdoms next door</h3><p>{kingdoms.map((a) => area.get(a)?.name).join(', ')}.</p></>}
        <h3>Free areas next door</h3>
        <p>{free.map((a) => area.get(a)?.name).join(', ') || 'None'}.</p>
      </>}
      {!after && <>
        <h3>Empires {player} could start from hand</h3>
        {hand.length ? <ul>{hand.map((h, i) => <li key={i}><strong>{h.name}</strong>{h.glory.length > 0 && `: ${h.glory.join(', ')}`}</li>)}</ul> : <p>None.</p>}
      </>}
    </>
  )
}

/** The land around the empire: its own areas dark, the others in their player's colour, with the units in each; what it won and lost outlined. `near`: the piece of the world to show. */
function GloryMap({ g, id, near, won, lost, holder, players, names }: { g: GameData; id: EmpireId; near: AreaId[]; won: AreaId[]; lost: AreaId[]; holder: (a: AreaId) => EmpireId | null; players: Loaded['players']; names: TurnProps['names'] }) {
  const shapes = MAP_SHAPES[g.map.id]
  const points = near.flatMap((a) => (shapes?.[a]?.match(/[\d.]+/g) ?? []).map(Number))
  if (!points.length) return null
  const [xs, ys] = [points.filter((_, i) => i % 2 === 0), points.filter((_, i) => i % 2 === 1)]
  const [x0, x1, y0, y1] = [Math.min(...xs) - 6, Math.max(...xs) + 6, Math.min(...ys) - 6, Math.max(...ys) + 6]
  const w = Math.max(x1 - x0, (y1 - y0) * 0.8, 60)
  const h = Math.max(y1 - y0, w * 0.55)
  const font = w / 32
  const wide = w > 330
  return (
    <figure>
      <svg className="glory-map" viewBox={`${(x0 + x1 - w) / 2} ${(y0 + y1 - h) / 2} ${w} ${h}`} role="img" aria-label={`Map around the ${names.get(id)?.name}; the lists below have the same`}>
        {g.map.areas.map((a) => {
          const x = holder(a.id)
          const water = a.kind !== 'land'
          return shapes[a.id] && <path key={a.id} d={shapes[a.id]} strokeWidth={w / 300} className={x === id ? 'mine' : x ? `held s${players.findIndex((p) => p.id === names.get(x)?.player) + 1}` : water ? 'water' : 'free'} />
        })}
        {[...won, ...lost].map((a) => shapes[a] && <path key={`mark ${a}`} d={shapes[a]} strokeWidth={w / 110} strokeDasharray={won.includes(a) ? undefined : `${w / 45} ${w / 70}`} className={won.includes(a) ? 'won' : 'lost'} />)}
        {g.map.areas.filter((a) => near.includes(a.id)).map((a) => {
          const x = holder(a.id)
          const n = x ? Object.values(g.units).filter((u) => u.area === a.id && u.empireId === x).length : 0
          if (wide && !x) return null
          return (
            <text key={a.id} x={a.x} y={a.y} style={{ fontSize: font }} strokeWidth={font / 4}>
              {!wide && a.name}
              {x && <tspan x={a.x} dy={wide ? 0 : font}>{x === id ? '' : `${names.get(x)?.name.replace('Kingdom of ', '').slice(0, 9)} `}{n}</tspan>}
            </text>
          )
        })}
      </svg>
      <p className="muted small">Dark: its own. Colours: the player. The number is the units there.{won.length > 0 && ' Outlined in green: won this turn.'}{lost.length > 0 && ' Dashed in red: lost this turn.'}</p>
    </figure>
  )
}
