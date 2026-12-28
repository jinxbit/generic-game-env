// The Empire history panel (Lior, 25 Dec 2026: "It shows the empire history:
// Battles, trades, etc. There are graphs that allow consuming different kinds
// of information"): pick an empire, living or fallen, and a topic. Each topic
// has its graph by turn (./TurnChart.tsx), and under it what the chronicle
// tells of the empire on that topic, the latest first. Picking a turn in the
// graph keeps the list, and the breakdown between them, to that turn.
//
// Battles, trades and glory are read from the chronicle at once. Money and
// the realm (land, cities, units, level) aren't kept by the game: they come
// from the walk through the past the History map makes (./WorldHistory.tsx
// `watch`), which runs while this panel is open and takes a moment in a long
// game. While the platform's history review shows an earlier move, all of it
// stops at that move.
//
// "Add empire" puts others beside it (Lior, 28 Dec 2026: "look at several empires
// histories together"): the overview has a column for each, the graphs stand
// under one another on the same turns and to the same scale, and what happened
// is told in one list, marked with whose it is.
//
// Different from the History map mode, which shows the whole world at one
// moment; this is one empire over all of them. "Follow on the map" (Lior, 28
// Dec 2026: "follow the history of a specific empire") joins the two: the
// History map plays or steps through their moments alone, and the
// controls and what happened are here too, as on a phone this panel stands
// where the timeline would. Meanwhile a tap on an event or a turn goes there, and
// a battle is written out with its armies, cards and rounds (./EmpireBattle.tsx), a
// Harvest by category (./EmpireHarvest.tsx).

import { Fragment, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { ChronicleEvent, Empire, EmpireId } from '../../types.ts'
import { unitColour } from '../Board.tsx'
import { swatch } from '../counterStripes.tsx'
import { empireButton } from '../empireButton.ts'
import { areaHover } from './areaHover.ts'
import type { Table } from './context.ts'
import { averageGlory, battlesOf, count, everyEmpire, eventsOf, gloryOf, realmOf, signed, linesOf, tradesOf, type HistoryTopic, type Outcome, type Other } from './empireHistory.ts'
import { actingEmpire } from './EmpiresPanel.tsx'
import { empireHover } from './EmpireTip.tsx'
import { MONEY_LABEL } from './moneyLedger.ts'
import { AVERAGE, ChartKey, EVEN, GAIN, LOSS, TurnChart, type Piece } from './TurnChart.tsx'
import { FollowText, PlayButtons, Whose, type History } from './WorldHistory.tsx'
import type { WorldMoment } from './worldHistory.ts'

const TOPICS: { id: HistoryTopic; label: string }[] = [
  { id: 'all', label: 'Overview' },
  { id: 'battles', label: 'Battles' },
  { id: 'trades', label: 'Trades' },
  { id: 'glory', label: 'Glory' },
  { id: 'money', label: 'Money' },
  { id: 'realm', label: 'Realm' },
]
const NOTHING: Record<HistoryTopic, string> = { all: 'Nothing told yet.', battles: 'No battles.', trades: 'No trades.', glory: 'No glory won or lost.', money: 'No money in or out.', realm: 'Nothing changed.' }

const sum = <T,>(rows: T[], of: (x: T) => number) => rows.reduce((n, x) => n + of(x), 0)
const tally = (rows: { outcome: Outcome }[], outcome: Outcome) => rows.filter((x) => x.outcome === outcome).length

/** What the panel shows: kept by the table, so it survives looking at another tab. */
export interface HistoryPick {
  /** None: the one acting, or the viewer's first. */
  empires: EmpireId[]
  topic: HistoryTopic
  /** The turn picked in the graph. */
  turn: number | null
}

/** `whose`: the empires it is told of, where several are looked at. `seek`: while they are followed, a tap takes the map to that moment. `now`: the moment it shows. */
function Entry({ t, e, text, whose, seek, now }: { t: Table; e: ChronicleEvent; text: string; whose: ReactNode; seek: (() => void) | null; now: boolean }) {
  const areas = e.areas ?? []
  return (
    <li aria-current={now || undefined} className={`flex items-start gap-1.5 py-0.5 ${now ? '-ml-1.5 border-l-2 border-amber-500 pl-1 text-amber-100' : ''}`}>
      {seek || areas.length ? (
        <button type="button" data-key-role="info" className="min-w-0 flex-1 text-left hover:text-white hover:underline" title={seek ? 'Show the map as it was then' : 'Show it on the map'} onClick={seek ?? (() => t.showAreas(areas))} {...(areas.length === 1 ? areaHover(t, areas[0]) : {})}>
          {whose}
          {text}
        </button>
      ) : (
        <span className="min-w-0 flex-1">
          {whose}
          {text}
        </span>
      )}
      {e.kind === 'battle' && (
        <button type="button" data-key-role="info" className="shrink-0 rounded border border-neutral-700 px-1.5 text-neutral-300 hover:bg-neutral-800" onClick={() => t.setBattleResult(e.seq)} title="Every round of this battle">
          Rounds
        </button>
      )}
      {e.kind === 'harvest' && (
        <button type="button" data-key-role="info" className="shrink-0 rounded border border-neutral-700 px-1.5 text-neutral-300 hover:bg-neutral-800" onClick={() => t.setHarvestView(e.seq)} title="The whole Harvest report">
          Report
        </button>
      )}
    </li>
  )
}

/** Battles or trades by who they were with, the most first. */
function ByOther({ t, rows, caption, last }: { t: Table; rows: { other: Other; outcome: Outcome; n: number }[]; caption: string; last: { head: string; title: string } }) {
  const others = [...new Set(rows.map((r) => r.other))].map((other) => ({ other, rows: rows.filter((r) => r.other === other) })).sort((a, b) => b.rows.length - a.rows.length)
  if (!others.length) return null
  const name = (o: Other) => (o === 'kingdom' ? 'Neutral kingdoms' : o === 'deck' ? 'Distant lands' : t.empireName(o))
  return (
    <table className="w-full border-collapse tabular-nums" aria-label={caption}>
      <thead>
        <tr className="text-[10px] tracking-wide text-neutral-500 uppercase">
          <th className="text-left font-normal">{caption}</th>
          <th className="pl-2 text-right font-normal">Won</th>
          <th className="pl-2 text-right font-normal">Even</th>
          <th className="pl-2 text-right font-normal">Lost</th>
          <th className="pl-2 text-right font-normal" title={last.title}>
            {last.head}
          </th>
        </tr>
      </thead>
      <tbody>
        {others.map((o) => (
          <tr key={o.other} className="border-t border-neutral-800">
            <td className="max-w-0 truncate py-0.5" {...(o.other === 'kingdom' || o.other === 'deck' ? {} : empireHover(t, o.other))}>
              {name(o.other)}
            </td>
            {(['won', 'even', 'lost'] as const).map((x) => (
              <td key={x} className={`w-9 pl-2 text-right ${tally(o.rows, x) ? '' : 'text-neutral-600'}`}>
                {tally(o.rows, x)}
              </td>
            ))}
            <td className="w-12 pl-2 text-right">{signed(sum(o.rows, (r) => r.n))}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/** The parts of a sum, the largest first. */
function Breakdown({ label, parts, unit = '' }: { label: string; parts: { why: string; n: number }[]; unit?: string }) {
  const by = new Map<string, number>()
  // A reason that both gave and took keeps a line for each.
  for (const p of parts) by.set(`${p.n > 0 ? '+' : '-'}${p.why}`, (by.get(`${p.n > 0 ? '+' : '-'}${p.why}`) ?? 0) + p.n)
  if (!by.size) return null
  return (
    <dl aria-label={label} className="grid grid-cols-[1fr_auto] gap-x-3 tabular-nums">
      {[...by]
        .sort((a, b) => b[1] - a[1])
        .map(([key, n]) => (
          <div key={key} className="contents">
            <dt className="text-neutral-400 first-letter:uppercase">{key.slice(1)}</dt>
            <dd className="text-right">
              {n > 0 ? '+' : '−'}
              {unit}
              {Math.abs(n)}
            </dd>
          </div>
        ))}
    </dl>
  )
}

function Tile({ label, value, note, onClick }: { label: string; value: string; note: string; onClick: () => void }) {
  return (
    <button type="button" data-key-role="info" onClick={onClick} className="flex flex-col rounded border border-neutral-800 bg-neutral-900/60 px-2 py-1 text-left hover:border-neutral-600">
      <span className="text-neutral-400">{label}</span>
      <strong className="text-base leading-tight text-neutral-100">{value}</strong>
      <span className="text-[11px] text-neutral-500">{note}</span>
    </button>
  )
}

/** One empire's figures, as the graphs draw them. */
function dataOf(t: Table, moments: WorldMoment[], { empire, fallen }: { empire: Empire; fallen: boolean }) {
  const { chronicle, turn: now } = t.g
  const { id } = empire
  const fell = fallen ? (chronicle.findLast((e) => e.kind === 'empireFalls' && e.empires?.[0] === id)?.turn ?? null) : null
  const from = empire.startedTurn
  const to = Math.max(from, fell ?? now)
  const upTo = chronicle.at(-1)?.seq ?? 0
  const past = moments.filter((m) => m.seq <= upTo)
  return { id, empire, fallen, fell, from, to, battles: battlesOf(chronicle, id), trades: tradesOf(chronicle, id), glory: gloryOf(chronicle, id), average: averageGlory(chronicle, id, from, fell), realm: realmOf(past, id), ledger: past.at(-1)?.ledger[id] ?? [] }
}
type Data = ReturnType<typeof dataOf>
/** The turns since it was started, the first and the one under way (or its last) included. */
const turnsIn = (d: Data) => d.to - d.from + 1

export function EmpireHistoryPanel({ t, history, pick, setPick }: { t: Table; history: History; pick: HistoryPick; setPick: (p: HistoryPick) => void }) {
  const g = t.g
  const empires = everyEmpire(g)
  /** The list of empires open: to look at another one, or to add one beside those shown. */
  const [choosing, setChoosing] = useState<'other' | 'add' | null>(null)
  const { watch } = history
  useEffect(() => watch(), [watch])
  const known = (id: EmpireId | null) => empires.find((x) => x.empire.id === id)
  const picked = (history.following?.ids ?? pick.empires).flatMap((id) => known(id) ?? [])
  const chosen = picked.length ? picked : [known(actingEmpire(t)) ?? empires.find((x) => x.empire.owner === t.me) ?? empires[0]].filter((x) => x !== undefined)
  const ids = chosen.map((x) => x.empire.id)
  const secret = g.gloryBank !== null && !g.ended
  const data = useMemo(() => chosen.map((x) => dataOf(t, history.moments, x)), [g, history.moments, ids.join('|')]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!data.length) return <p className="text-xs text-neutral-500">No empires yet: their histories will be here.</p>

  const several = data.length > 1
  const names = data.map((d) => d.empire.name).join(', ')
  const topic = secret && pick.topic === 'glory' ? 'all' : pick.topic
  // Several stand on the same turns, so their graphs line up.
  const from = Math.min(...data.map((d) => d.from))
  const to = Math.max(...data.map((d) => d.to))
  const turns = Array.from({ length: to - from + 1 }, (_, i) => from + i)
  const turn = pick.turn !== null && turns.includes(pick.turn) ? pick.turn : null
  const { following } = history
  const setTurn = (x: number | null) => {
    setPick({ empires: ids, topic, turn: x })
    if (following && x !== null) history.follow(ids, x)
  }
  const show = (x: HistoryTopic) => setPick({ empires: ids, topic: x, turn })
  /** Other empires: they are followed from the same time on. */
  const setIds = (next: EmpireId[]) => {
    setPick({ empires: next, topic, turn: null })
    if (following) history.follow(next, history.moments[history.at]?.turn ?? null)
  }
  const inTurn = <T extends { turn: number }>(rows: T[], x: number | null) => (x === null ? rows : rows.filter((r) => r.turn === x))
  const at = (x: number | null) => (x === null ? 'All turns' : `Turn ${x}`)

  const gloryParts = (d: Data, x: number | null) => inTurn(d.glory, x).flatMap((r) => r.parts)
  const moneyParts = (d: Data, x: number | null) => inTurn(d.ledger, x).flatMap((r) => r.lines).map((l) => ({ why: MONEY_LABEL[l.kind], n: l.amount }))
  const inAndOut = (parts: { n: number }[]) => [
    { n: sum(parts, (p) => Math.max(0, p.n)), colour: GAIN },
    { n: sum(parts, (p) => Math.min(0, p.n)), colour: LOSS },
  ]
  const outcomes = (rows: { outcome: Outcome }[]) => [
    { n: tally(rows, 'won'), colour: GAIN },
    { n: tally(rows, 'even'), colour: EVEN },
    { n: -tally(rows, 'lost'), colour: LOSS },
  ]
  const results = (rows: { outcome: Outcome }[]) => `${tally(rows, 'won')} won, ${tally(rows, 'even')} even, ${tally(rows, 'lost')} lost`
  const averageText = (d: Data) => (d.average === null ? '–' : signed(Number(d.average.toFixed(1))))
  const heading = (d: Data) => several && <Whose ids={[d.id]} nameOf={t.empireName} setOf={() => d.empire.counterSet} />

  /** A graph, one for each empire under the other and all to the same scale, so they compare. */
  const chart = (title: string, pieces: (d: Data, x: number) => Piece[], read: (d: Data, x: number | null) => string, more: { height?: string; axis?: boolean; average?: boolean } = {}) => {
    const side = (sign: 1 | -1) => Math.max(0, ...data.flatMap((d) => [...turns.map((x) => sum(pieces(d, x), (p) => Math.max(0, p.n * sign))), more.average ? (d.average ?? 0) * sign : 0]))
    const scale = several ? { high: side(1), low: side(-1) } : undefined
    return data.map((d) => <TurnChart key={`${title}|${d.id}`} turns={turns} picked={turn} onPick={setTurn} title={several ? `${title}, ${d.empire.name}` : title} label={several ? <>{heading(d)}{title}</> : undefined} scale={scale} height={more.height} axis={more.axis} average={more.average ? d.average : null} pieces={(x) => pieces(d, x)} read={(x) => read(d, x)} />)
  }
  const forEach = (body: (d: Data) => ReactNode) =>
    data.map((d) => (
      <div key={d.id}>
        {several && <h4>{heading(d)}</h4>}
        {body(d)}
      </div>
    ))

  /** `body` once the past has been read; until then, how far it is. */
  const once = (body: () => ReactNode) =>
    history.failed ? (
      <p className="text-neutral-500">
        The past could not be read.{' '}
        <button type="button" className="underline hover:text-neutral-300" onClick={history.retry}>
          Try again
        </button>
      </p>
    ) : history.moments.length ? (
      body()
    ) : (
      <p className="text-neutral-500">Reading the past… {Math.round(history.progress * 100)}%</p>
    )

  const tiles = (d: Data) => {
    const { battles, trades, glory, empire, fallen, average } = d
    const realmNow = d.realm.at(-1)
    return (
      <div className="grid grid-cols-2 gap-1.5">
        <Tile label="Turns" value={String(turnsIn(d))} note={d.fell === null ? `since turn ${d.from}` : `turn ${d.from} to ${d.fell}, when it fell`} onClick={() => show('realm')} />
        <Tile label="Battles" value={String(battles.length)} note={results(battles)} onClick={() => show('battles')} />
        <Tile label="Trades" value={String(trades.length)} note={`${signed(sum(trades, (x) => x.levels))} progress`} onClick={() => show('trades')} />
        {!secret && <Tile label="Glory" value={signed(sum(gloryParts(d, null), (p) => p.n))} note={glory.length ? `best turn: ${signed(Math.max(...glory.map((r) => sum(r.parts, (p) => p.n))))}` : 'none yet'} onClick={() => show('glory')} />}
        {!secret && <Tile label="Glory per turn" value={averageText(d)} note={average === null ? 'after its first Harvest' : fallen ? 'average while it stood' : 'average, finished turns'} onClick={() => show('glory')} />}
        <Tile label="Money" value={`$${empire.money}`} note={fallen ? 'when it fell' : 'in the treasury'} onClick={() => show('money')} />
        <Tile label="Realm" value={realmNow ? count(realmNow.land, 'area') : '…'} note={realmNow ? `at its largest: ${Math.max(0, ...d.realm.map((r) => r.land))}` : 'land, cities, units, level'} onClick={() => show('realm')} />
      </div>
    )
  }
  const graphs: Record<HistoryTopic, () => ReactNode> = {
    all: () => (several ? <SideBySide t={t} data={data} secret={secret} show={show} average={averageText} /> : tiles(data[0])),
    battles: () => (
      <>
        {chart('Battles by turn', (d, x) => outcomes(inTurn(d.battles, x)), (d, x) => `${at(x)}: ${results(inTurn(d.battles, x))}`)}
        <ChartKey items={[{ colour: GAIN, label: 'Won' }, { colour: EVEN, label: 'Both destroyed' }, { colour: LOSS, label: 'Lost' }]} />
        {chart(
          'Units destroyed and lost',
          (d, x) => [{ n: sum(inTurn(d.battles, x), (b) => b.destroyed), colour: GAIN }, { n: -sum(inTurn(d.battles, x), (b) => b.lost), colour: LOSS }],
          (d, x) => `${at(x)}: ${sum(inTurn(d.battles, x), (b) => b.destroyed)} destroyed, ${sum(inTurn(d.battles, x), (b) => b.lost)} lost`,
          { height: 'h-16' },
        )}
        {forEach((d) => <ByOther t={t} caption="Against" rows={inTurn(d.battles, turn).map((b) => ({ ...b, n: b.destroyed - b.lost }))} last={{ head: 'Units', title: 'Enemy units destroyed less its own lost' }} />)}
      </>
    ),
    trades: () => (
      <>
        {chart('Trades by turn', (d, x) => outcomes(inTurn(d.trades, x)), (d, x) => `${at(x)}: ${results(inTurn(d.trades, x))}`)}
        <ChartKey items={[{ colour: GAIN, label: 'Gained the most' }, { colour: EVEN, label: 'Even' }, { colour: LOSS, label: 'Gained less' }]} />
        {chart('Progress from trade', (d, x) => [{ n: sum(inTurn(d.trades, x), (r) => r.levels), colour: GAIN }], (d, x) => `${at(x)}: ${count(sum(inTurn(d.trades, x), (r) => r.levels), 'level')}`, { height: 'h-16' })}
        {forEach((d) => <ByOther t={t} caption="With" rows={inTurn(d.trades, turn).map((r) => ({ ...r, n: r.levels }))} last={{ head: 'Levels', title: 'Levels gained on the Progress track' }} />)}
      </>
    ),
    glory: () => (
      <>
        {chart('Glory by turn', (d, x) => inAndOut(gloryParts(d, x)), (d, x) => `${at(x)}: ${signed(sum(gloryParts(d, x), (p) => p.n))} glory`, { average: true })}
        {data.some((d) => d.average !== null) && <ChartKey items={[{ colour: AVERAGE, label: several ? `Average a turn: ${data.map((d) => `${d.empire.name} ${averageText(d)}`).join(', ')}` : `Average ${averageText(data[0])} a turn`, dashed: true }]} />}
        {forEach((d) => <Breakdown label={`Glory, ${at(turn).toLowerCase()}`} parts={gloryParts(d, turn)} />)}
      </>
    ),
    money: () =>
      once(() => {
        // A turn without money in or out leaves the treasury as the last one did; before it rose and after it fell there is none.
        const left = (d: Data, x: number) => (x > d.to ? 0 : (d.ledger.findLast((r) => r.turn <= x)?.left ?? 0))
        return (
          <>
            {chart('Money by turn', (d, x) => inAndOut(moneyParts(d, x)), (d, x) => `${at(x)}: $${sum(moneyParts(d, x), (p) => Math.max(0, p.n))} in, $${-sum(moneyParts(d, x), (p) => Math.min(0, p.n))} out`)}
            <ChartKey items={[{ colour: GAIN, label: 'In' }, { colour: LOSS, label: 'Out' }]} />
            {chart('Treasury', (d, x) => [{ n: left(d, x), colour: GAIN }], (d, x) => `${at(x ?? to)}: $${left(d, x ?? to)}`, { height: 'h-16' })}
            {forEach((d) => <Breakdown label={`Money, ${at(turn).toLowerCase()}`} parts={moneyParts(d, turn)} unit="$" />)}
          </>
        )
      }),
    realm: () =>
      once(() => {
        const row = (d: Data, x: number) => (x > d.to ? undefined : d.realm.findLast((r) => r.turn <= x))
        return (
          <>
            {(
              [
                ['land', 'Land areas'],
                ['cities', 'Cities'],
                ['units', 'Units'],
                ['level', 'Progress level'],
              ] as const
            ).map(([key, title], i) => (
              <Fragment key={key}>{chart(title, (d, x) => [{ n: row(d, x)?.[key] ?? 0, colour: GAIN }], (d, x) => `${at(x ?? to)}: ${row(d, x ?? to)?.[key] ?? 0}`, { height: 'h-12', axis: i === 3 })}</Fragment>
            ))}
          </>
        )
      }),
  }

  const lines = linesOf(data.map((d) => ({ id: d.id, events: inTurn(eventsOf(g.chronicle, d.id, topic, secret), turn) })), t.empireName, topic === 'all')
  const tellTurns = [...new Set(lines.map((x) => x.e!.turn))].sort((a, b) => b - a)
  const shownNow = new Set(following?.stop?.parts.flatMap((p) => p.events))
  const first = data[0]
  const small = 'shrink-0 rounded border border-neutral-700 px-2 py-0.5 text-neutral-300 hover:bg-neutral-800'
  return (
    <div className="flex flex-col gap-2 text-xs text-neutral-200">
      <header className="flex flex-wrap items-center gap-x-2 gap-y-1 pr-9">
        {several ? (
          data.map((d) => {
            const look = empireButton(d.empire.counterSet)
            return (
              <button key={d.id} type="button" data-key-role="info" onClick={() => setIds(ids.filter((x) => x !== d.id))} className={`${look.className} shrink-0 px-2 py-0.5 text-sm`} style={look.style} aria-label={`Leave out ${d.empire.name}`} title={`Leave out ${d.empire.name} of ${t.name(d.empire.owner)}`}>
                {d.empire.name}
                {d.fallen && ' (fallen)'} ✕
              </button>
            )
          })
        ) : (
          <>
            <button type="button" data-key-role="info" aria-expanded={choosing === 'other'} onClick={() => setChoosing(choosing === 'other' ? null : 'other')} className={`${empireButton(first.empire.counterSet).className} shrink-0 px-2 py-0.5 text-sm`} style={empireButton(first.empire.counterSet).style} title="Pick another empire, fallen ones included">
              {first.empire.name} {choosing === 'other' ? '▴' : '▾'}
            </button>
            <span className="min-w-0 text-neutral-400">
              {t.name(first.empire.owner)} · turn {first.from} to {first.fell ?? 'now'}
              {first.fallen && ' (fallen)'}
            </span>
          </>
        )}
        {empires.length > data.length && (
          <button type="button" data-key-role="info" aria-expanded={choosing === 'add'} onClick={() => setChoosing(choosing === 'add' ? null : 'add')} className={small} title="Look at another empire's history beside this one">
            + Add empire {choosing === 'add' ? '▴' : '▾'}
          </button>
        )}
      </header>
      {choosing && (
        <div className="flex flex-wrap gap-1.5 rounded border border-neutral-800 p-1.5" role="group" aria-label={choosing === 'add' ? 'Add an empire' : 'Empire'}>
          {empires.filter((x) => choosing === 'other' || !ids.includes(x.empire.id)).map(({ empire: e, fallen }) => {
            const on = ids.includes(e.id)
            const look = empireButton(e.counterSet, on)
            return (
              <button
                key={e.id}
                type="button"
                data-key-role="info"
                aria-pressed={on}
                onClick={() => {
                  setIds(choosing === 'add' ? [...ids, e.id] : [e.id])
                  setChoosing(null)
                }}
                className={`${look.className} px-1.5 py-0.5 ${fallen ? 'italic' : ''}`}
                style={look.style}
                title={`${e.name} of ${t.name(e.owner)}${fallen ? ' (fallen)' : ''}`}
                {...(fallen ? {} : empireHover(t, e.id))}
              >
                {e.name}
                {fallen && ' (fallen)'}
              </button>
            )
          })}
        </div>
      )}
      {following ? (
        // No box of its own (`contents`), so the buttons stay in reach however far the panel is scrolled (Lior, 28 Dec 2026).
        <section aria-label={`Following ${names}`} className="contents">
          <div className="sticky -top-2 z-10 flex w-fit items-center gap-1 rounded border border-amber-700/70 bg-neutral-900 p-1.5">
            <PlayButtons h={history} />
            <button type="button" data-key-role="info" className={`${small} ml-1 py-1`} onClick={() => history.follow([])} title="Back to the map as it is now">
              Stop
            </button>
            {/* Short, so the box stays clear of a phone's notes button, over the panel's top right corner. */}
            {following.stop && (
              <strong className="px-1 text-amber-200" title={`Turn ${following.stop.turn}`}>
                T{following.stop.turn}
              </strong>
            )}
          </div>
          {once(() => (
            <FollowText h={history} t={t} />
          ))}
        </section>
      ) : (
        history.available && (
          <button
            type="button"
            data-key-role="info"
            className="self-start rounded border border-amber-600 bg-amber-950/50 px-2 py-1 font-semibold text-amber-200 hover:bg-amber-900/60"
            onClick={() => {
              setPick({ empires: ids, topic, turn })
              history.follow(ids, turn)
            }}
            title={`Take the map back in time and go through ${several ? 'these empires’' : 'this empire’s'} moments, one after the other`}
          >
            Follow on the map{turn !== null ? ` from turn ${turn}` : ''}
          </button>
        )
      )}
      <div className="flex flex-wrap gap-1" role="group" aria-label="Topic">
        {TOPICS.filter((x) => !(secret && x.id === 'glory')).map((x) => (
          <button key={x.id} type="button" data-key-role="info" aria-pressed={topic === x.id} onClick={() => show(x.id)} className={`rounded border px-2 py-0.5 ${topic === x.id ? 'border-amber-600 bg-amber-950/50 text-amber-200' : 'border-neutral-700 text-neutral-400 hover:bg-neutral-800'}`}>
            {x.label}
          </button>
        ))}
      </div>
      {graphs[topic]()}
      <section aria-label="What happened" className="border-t border-neutral-800 pt-1.5">
        <div className="flex items-baseline gap-2">
          <h4 className="font-semibold text-neutral-300">What happened{turn !== null ? ` in turn ${turn}` : ''}</h4>
          {turn !== null && (
            <button type="button" data-key-role="info" className="ml-auto text-neutral-400 underline hover:text-neutral-200" onClick={() => setTurn(null)}>
              All turns
            </button>
          )}
        </div>
        {!tellTurns.length && <p className="text-neutral-500">{NOTHING[topic]}</p>}
        {tellTurns.map((x) => (
          <div key={x} className="mt-1">
            {turn === null && <h5 className="text-[10px] tracking-wide text-neutral-500 uppercase">Turn {x}</h5>}
            <ul>
              {lines
                .filter((l) => l.e!.turn === x)
                .reverse()
                .map((l) => (
                  <Entry
                    key={`${l.e!.seq}|${l.ids[0]}`}
                    t={t}
                    e={l.e!}
                    text={l.text}
                    whose={several ? <Whose ids={l.ids} nameOf={t.empireName} setOf={(id) => known(id)?.empire.counterSet} /> : null}
                    seek={following && history.moments.length ? () => history.seek(l.e!.seq) : null}
                    now={shownNow.has(l.e!)}
                  />
                ))}
            </ul>
          </div>
        ))}
      </section>
    </div>
  )
}

/** The overview of several empires: a column each, a row for each topic. */
function SideBySide({ t, data, secret, show, average }: { t: Table; data: Data[]; secret: boolean; show: (x: HistoryTopic) => void; average: (d: Data) => string }) {
  const outcome = (rows: { outcome: Outcome }[]) => `${tally(rows, 'won')}–${tally(rows, 'even')}–${tally(rows, 'lost')}`
  const rows: { topic: HistoryTopic; label: string; title?: string; of: (d: Data) => string }[] = [
    { topic: 'all', label: 'Turns', title: 'How many it has stood, the one under way too, and which', of: (d) => `${turnsIn(d)} (${d.from}–${d.fell ?? 'now'})` },
    { topic: 'battles', label: 'Battles', title: 'Won, both destroyed, lost', of: (d) => outcome(d.battles) },
    { topic: 'trades', label: 'Trades', title: 'Gained the most, even, gained less', of: (d) => outcome(d.trades) },
    { topic: 'trades', label: 'Trade levels', of: (d) => signed(sum(d.trades, (x) => x.levels)) },
    ...(secret
      ? []
      : [
          { topic: 'glory' as const, label: 'Glory', of: (d: Data) => signed(sum(d.glory, (r) => sum(r.parts, (p) => p.n))) },
          { topic: 'glory' as const, label: 'Per turn', title: 'Average of the finished turns it stood in', of: average },
        ]),
    { topic: 'money', label: 'Money', title: 'In the treasury, or when it fell', of: (d) => `$${d.empire.money}` },
    { topic: 'realm', label: 'Areas', title: 'Now, and at its largest', of: (d) => (d.realm.length ? `${d.fallen ? 0 : d.realm.at(-1)!.land} (${Math.max(...d.realm.map((r) => r.land))})` : '…') },
  ]
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse tabular-nums" aria-label="Side by side">
        <thead>
          <tr>
            <td />
            {data.map((d) => (
              <th key={d.id} scope="col" className="pb-1 pl-2 text-right font-semibold" {...(d.fallen ? {} : empireHover(t, d.id))}>
                <span className="mr-1 inline-block h-2.5 w-2.5 rounded-sm ring-1 ring-black/40" style={{ background: swatch(unitColour(d.empire.counterSet)) }} />
                {d.empire.name}
                {d.fallen && ' †'}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label} className="border-t border-neutral-800">
              <th scope="row" className="py-0.5 text-left font-normal text-neutral-400" title={r.title}>
                {r.topic === 'all' ? (
                  r.label
                ) : (
                  <button type="button" data-key-role="info" className="hover:text-neutral-200 hover:underline" onClick={() => show(r.topic)}>
                    {r.label}
                  </button>
                )}
              </th>
              {data.map((d) => (
                <td key={d.id} className="pl-2 text-right">
                  {r.of(d)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
