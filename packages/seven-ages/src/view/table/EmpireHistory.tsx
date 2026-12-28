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
// Different from the History map mode, which shows the whole world at one
// moment; this is one empire over all of them. "Follow on the map" (Lior, 28
// Dec 2026: "follow the history of a specific empire") joins the two: the
// History map plays or steps through this empire's moments alone, and the
// controls and what happened are here too, as on a phone this panel stands
// where the timeline would. Meanwhile a tap on an event or a turn goes there.

import { useEffect, useMemo, useState, type ReactNode } from 'react'
import type { ChronicleEvent, EmpireId } from '../../types.ts'
import { empireButton } from '../empireButton.ts'
import { areaHover } from './areaHover.ts'
import type { Table } from './context.ts'
import { averageGlory, battlesOf, count, everyEmpire, eventsOf, gloryOf, realmOf, signed, told, tradesOf, type HistoryTopic, type Outcome, type Other } from './empireHistory.ts'
import { actingEmpire } from './EmpiresPanel.tsx'
import { empireHover } from './EmpireTip.tsx'
import { MONEY_LABEL } from './moneyLedger.ts'
import { AVERAGE, ChartKey, EVEN, GAIN, LOSS, TurnChart } from './TurnChart.tsx'
import { FollowText, PlayButtons, type History } from './WorldHistory.tsx'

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
  empire: EmpireId | null
  topic: HistoryTopic
  /** The turn picked in the graph. */
  turn: number | null
}

/** `seek`: while the empire is followed, a tap takes the map to that moment. `now`: the moment it shows. */
function Entry({ t, e, id, short, seek, now }: { t: Table; e: ChronicleEvent; id: EmpireId; short: boolean; seek: (() => void) | null; now: boolean }) {
  const areas = e.areas ?? []
  const text = told(e, id, t.empireName, short)
  return (
    <li aria-current={now || undefined} className={`flex items-start gap-1.5 py-0.5 ${now ? '-ml-1.5 border-l-2 border-amber-500 pl-1 text-amber-100' : ''}`}>
      {seek || areas.length ? (
        <button type="button" data-key-role="info" className="min-w-0 flex-1 text-left hover:text-white hover:underline" title={seek ? 'Show the map as it was then' : 'Show it on the map'} onClick={seek ?? (() => t.showAreas(areas))} {...(areas.length === 1 ? areaHover(t, areas[0]) : {})}>
          {text}
        </button>
      ) : (
        <span className="min-w-0 flex-1">{text}</span>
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

export function EmpireHistoryPanel({ t, history, pick, setPick }: { t: Table; history: History; pick: HistoryPick; setPick: (p: HistoryPick) => void }) {
  const g = t.g
  const empires = everyEmpire(g)
  const [choosing, setChoosing] = useState(false)
  const { watch } = history
  useEffect(() => watch(), [watch])
  const known = (id: EmpireId | null) => empires.find((x) => x.empire.id === id)
  const chosen = known(history.following?.id ?? null) ?? known(pick.empire) ?? known(actingEmpire(t)) ?? empires.find((x) => x.empire.owner === t.me) ?? empires[0]
  const id = chosen?.empire.id ?? ''
  const secret = g.gloryBank !== null && !g.ended
  const upTo = g.chronicle.at(-1)?.seq ?? 0
  const { battles, trades, glory } = useMemo(() => ({ battles: battlesOf(g.chronicle, id), trades: tradesOf(g.chronicle, id), glory: gloryOf(g.chronicle, id) }), [g.chronicle, id])
  const { realm, ledger } = useMemo(() => {
    const moments = history.moments.filter((m) => m.seq <= upTo)
    return { realm: realmOf(moments, id), ledger: moments.at(-1)?.ledger[id] ?? [] }
  }, [history.moments, upTo, id])
  if (!chosen) return <p className="text-xs text-neutral-500">No empires yet: their histories will be here.</p>

  const { empire, fallen } = chosen
  const look = empireButton(empire.counterSet)
  const topic = secret && pick.topic === 'glory' ? 'all' : pick.topic
  const fell = fallen ? (g.chronicle.findLast((e) => e.kind === 'empireFalls' && e.empires?.[0] === id)?.turn ?? null) : null
  const from = empire.startedTurn
  const to = Math.max(from, fell ?? g.turn)
  const turns = Array.from({ length: to - from + 1 }, (_, i) => from + i)
  const turn = pick.turn !== null && turns.includes(pick.turn) ? pick.turn : null
  const following = history.following?.id === id ? history.following : null
  const setTurn = (x: number | null) => {
    setPick({ empire: id, topic, turn: x })
    if (following && x !== null) history.follow(id, x)
  }
  const show = (x: HistoryTopic) => setPick({ empire: id, topic: x, turn })
  const inTurn = <T extends { turn: number }>(rows: T[], x: number | null) => (x === null ? rows : rows.filter((r) => r.turn === x))
  const at = (x: number | null) => (x === null ? 'All turns' : `Turn ${x}`)
  const chart = { turns, picked: turn, onPick: setTurn }

  const gloryParts = (x: number | null) => inTurn(glory, x).flatMap((r) => r.parts)
  const moneyParts = (x: number | null) => inTurn(ledger, x).flatMap((r) => r.lines)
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
  const gloryTotal = sum(gloryParts(null), (p) => p.n)
  const average = averageGlory(g.chronicle, id, from, fell)
  const averageText = average === null ? '–' : signed(Number(average.toFixed(1)))
  const realmNow = realm.at(-1)
  const landMost = Math.max(0, ...realm.map((r) => r.land))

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

  const graphs: Record<HistoryTopic, () => ReactNode> = {
    all: () => (
      <div className="grid grid-cols-2 gap-1.5">
        <Tile label="Battles" value={String(battles.length)} note={results(battles)} onClick={() => show('battles')} />
        <Tile label="Trades" value={String(trades.length)} note={`${signed(sum(trades, (x) => x.levels))} progress`} onClick={() => show('trades')} />
        {!secret && <Tile label="Glory" value={signed(gloryTotal)} note={glory.length ? `best turn: ${signed(Math.max(...glory.map((r) => r.turn).map((x) => sum(gloryParts(x), (p) => p.n))))}` : 'none yet'} onClick={() => show('glory')} />}
        {!secret && <Tile label="Glory per turn" value={averageText} note={average === null ? 'after its first Harvest' : fallen ? 'average while it stood' : 'average, finished turns'} onClick={() => show('glory')} />}
        <Tile label="Money" value={`$${empire.money}`} note={fallen ? 'when it fell' : 'in the treasury'} onClick={() => show('money')} />
        <Tile label="Realm" value={realmNow ? count(realmNow.land, 'area') : '…'} note={realmNow ? `at its largest: ${landMost}` : 'land, cities, units, level'} onClick={() => show('realm')} />
      </div>
    ),
    battles: () => (
      <>
        <TurnChart {...chart} title="Battles by turn" pieces={(x) => outcomes(inTurn(battles, x))} read={(x) => `${at(x)}: ${results(inTurn(battles, x))}`} />
        <ChartKey items={[{ colour: GAIN, label: 'Won' }, { colour: EVEN, label: 'Both destroyed' }, { colour: LOSS, label: 'Lost' }]} />
        <TurnChart
          {...chart}
          title="Units destroyed and lost"
          height="h-16"
          pieces={(x) => [{ n: sum(inTurn(battles, x), (b) => b.destroyed), colour: GAIN }, { n: -sum(inTurn(battles, x), (b) => b.lost), colour: LOSS }]}
          read={(x) => `${at(x)}: ${sum(inTurn(battles, x), (b) => b.destroyed)} destroyed, ${sum(inTurn(battles, x), (b) => b.lost)} lost`}
        />
        <ByOther t={t} caption="Against" rows={inTurn(battles, turn).map((b) => ({ ...b, n: b.destroyed - b.lost }))} last={{ head: 'Units', title: 'Enemy units destroyed less its own lost' }} />
      </>
    ),
    trades: () => (
      <>
        <TurnChart {...chart} title="Trades by turn" pieces={(x) => outcomes(inTurn(trades, x))} read={(x) => `${at(x)}: ${results(inTurn(trades, x))}`} />
        <ChartKey items={[{ colour: GAIN, label: 'Gained the most' }, { colour: EVEN, label: 'Even' }, { colour: LOSS, label: 'Gained less' }]} />
        <TurnChart {...chart} title="Progress from trade" height="h-16" pieces={(x) => [{ n: sum(inTurn(trades, x), (r) => r.levels), colour: GAIN }]} read={(x) => `${at(x)}: ${count(sum(inTurn(trades, x), (r) => r.levels), 'level')}`} />
        <ByOther t={t} caption="With" rows={inTurn(trades, turn).map((r) => ({ ...r, n: r.levels }))} last={{ head: 'Levels', title: 'Levels gained on the Progress track' }} />
      </>
    ),
    glory: () => (
      <>
        <TurnChart {...chart} title="Glory by turn" pieces={(x) => inAndOut(gloryParts(x))} read={(x) => `${at(x)}: ${signed(sum(gloryParts(x), (p) => p.n))} glory`} average={average} />
        {average !== null && <ChartKey items={[{ colour: AVERAGE, label: `Average ${averageText} a turn`, dashed: true }]} />}
        <Breakdown label={`Glory, ${at(turn).toLowerCase()}`} parts={gloryParts(turn)} />
      </>
    ),
    money: () =>
      once(() => {
        const parts = (x: number | null) => moneyParts(x).map((l) => ({ why: MONEY_LABEL[l.kind], n: l.amount }))
        const flow = (x: number | null) => `${at(x)}: $${sum(parts(x), (p) => Math.max(0, p.n))} in, $${-sum(parts(x), (p) => Math.min(0, p.n))} out`
        // A turn without money in or out leaves the treasury as the last one did.
        const left = (x: number) => ledger.findLast((r) => r.turn <= x)?.left ?? 0
        return (
          <>
            <TurnChart {...chart} title="Money by turn" pieces={(x) => inAndOut(parts(x))} read={flow} />
            <ChartKey items={[{ colour: GAIN, label: 'In' }, { colour: LOSS, label: 'Out' }]} />
            <TurnChart {...chart} title="Treasury" height="h-16" pieces={(x) => [{ n: left(x), colour: GAIN }]} read={(x) => `${at(x ?? to)}: $${left(x ?? to)}`} />
            <Breakdown label={`Money, ${at(turn).toLowerCase()}`} parts={parts(turn)} unit="$" />
          </>
        )
      }),
    realm: () =>
      once(() => {
        const row = (x: number) => realm.findLast((r) => r.turn <= x)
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
              <TurnChart key={key} {...chart} title={title} height="h-12" axis={i === 3} pieces={(x) => [{ n: row(x)?.[key] ?? 0, colour: GAIN }]} read={(x) => `${at(x ?? to)}: ${row(x ?? to)?.[key] ?? 0}`} />
            ))}
          </>
        )
      }),
  }

  const events = inTurn(eventsOf(g.chronicle, id, topic, secret), turn)
  const tellTurns = [...new Set(events.map((e) => e.turn))].sort((a, b) => b - a)
  return (
    <div className="flex flex-col gap-2 text-xs text-neutral-200">
      <header className="flex items-center gap-2">
        <button type="button" data-key-role="info" aria-expanded={choosing} onClick={() => setChoosing(!choosing)} className={`${look.className} shrink-0 px-2 py-0.5 text-sm`} style={look.style} title="Pick another empire, fallen ones included">
          {empire.name} {choosing ? '▴' : '▾'}
        </button>
        <span className="min-w-0 text-neutral-400">
          {t.name(empire.owner)} · turn {from} to {fell ?? 'now'}
          {fallen && ' (fallen)'}
        </span>
      </header>
      {choosing && (
        <div className="flex flex-wrap gap-1.5 rounded border border-neutral-800 p-1.5" role="group" aria-label="Empire">
          {empires.map(({ empire: e, fallen }) => {
            const look = empireButton(e.counterSet, e.id === id)
            return (
              <button
                key={e.id}
                type="button"
                data-key-role="info"
                aria-pressed={e.id === id}
                onClick={() => {
                  setPick({ empire: e.id, topic, turn: null })
                  // The next one is followed from the same time on.
                  if (following) history.follow(e.id, history.moments[history.at]?.turn ?? null)
                  setChoosing(false)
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
        <section aria-label={`Following ${empire.name}`} className="flex flex-col gap-1 rounded border border-amber-700/70 bg-neutral-900 p-1.5">
          <div className="flex items-center gap-1">
            <PlayButtons h={history} />
            <button type="button" data-key-role="info" className="ml-auto shrink-0 rounded border border-neutral-700 px-2 py-1 text-neutral-300 hover:bg-neutral-800" onClick={() => history.follow(null)} title="Back to the map as it is now">
              Stop
            </button>
          </div>
          {once(() => (
            <FollowText h={history} name={t.empireName} />
          ))}
        </section>
      ) : (
        history.available && (
          <button
            type="button"
            data-key-role="info"
            className="self-start rounded border border-amber-600 bg-amber-950/50 px-2 py-1 font-semibold text-amber-200 hover:bg-amber-900/60"
            onClick={() => {
              setPick({ empire: id, topic, turn })
              history.follow(id, turn)
            }}
            title="Take the map back in time and go through this empire's moments, one after the other"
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
              {events
                .filter((e) => e.turn === x)
                .reverse()
                .map((e) => (
                  <Entry key={e.seq} t={t} e={e} id={id} short={topic === 'all'} seek={following && history.moments.length ? () => history.seek(e.seq) : null} now={Boolean(following?.stop?.events.includes(e))} />
                ))}
            </ul>
          </div>
        ))}
      </section>
    </div>
  )
}
