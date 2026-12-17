// The Harvest report: who stands where after a Harvest, and why.
//
// Two sizes. The preview (HarvestPreview) is what the Harvest panel shows
// (HarvestPanel: its own panel, layout id `harvest`, a tab under the Empires
// by default and "Harvest" on a phone; Lior, 17 Dec 2026: "move the harvest
// details into its own panel") and what the H on the action track (TopBar)
// opens: the players' standings in a line each, then every empire ranked by
// the glory it received at this Harvest, with what scored it. Right after a
// Harvest (`harvestJustHappened`) the Orders keep one line that points there,
// and the desktop brings the Harvest tab to the front once. Its Expand button
// opens the full report (HarvestOverlay) over the map — the whole screen on a
// phone — where earlier Harvests can be paged through. The full report is
// tabbed (HARVEST_TABS), so later views (trends over the turns…) plug in as
// more tabs:
//   - Standings: players ranked before and after, the glory moved earlier
//     this turn (marked ◆), bought glory and Harvest scoring;
//   - Empires: each empire's own rows — value against the best rival's, place,
//     glory (+green, −red, a grey 0 for a category it missed);
//   - Categories: every ranked category once, every empire that competed in
//     it by place, how its value was made, and which tie-breaker applied.
//
// It reads only the 'harvest' chronicle event (engine/harvest.ts writes the
// detail into its `data`), never live state, so it shows the same thing in
// history review and in a redacted view as it did at the time. Older events
// carry less (no standings before, no contests): the tabs say so.

import { useEffect, useState, type ReactNode } from 'react'
import type { HarvestCompetitor, HarvestContest, HarvestLine } from '../../engine/harvest.ts'
import { ordinal } from '../../engine/harvest.ts'
import type { ChronicleEvent, EmpireId, GameData, GloryEntry, PlayerId } from '../../types.ts'
import type { Table } from './context.ts'
import { empireHover } from './EmpireTip.tsx'

export interface HarvestData {
  age?: number
  lines?: HarvestLine[]
  perPlayer?: Record<PlayerId, number>
  owners?: Record<EmpireId, PlayerId>
  bought?: Record<PlayerId, number>
  applied?: Record<PlayerId, number>
  /** Glory just before the Harvest (after the turn's earlier gains). */
  before?: Record<PlayerId, number>
  /** The turn's glory gains and losses before the Harvest. */
  turnGlory?: GloryEntry[]
  contests?: HarvestContest[]
  firstPlayer?: PlayerId
}

/** Every Harvest so far, oldest first. */
export function harvestEvents(g: GameData): ChronicleEvent[] {
  return g.chronicle.filter((e) => e.kind === 'harvest')
}

/**
 * The Harvest the viewer has not moved on from yet: the turn's Harvest, until
 * their first decision of the next turn (placing their markers). Null when
 * there is none.
 */
export function harvestJustHappened(t: Table): ChronicleEvent | null {
  const g = t.g
  const ev = harvestEvents(g).at(-1)
  if (!ev) return null
  if (g.turn === ev.turn) return ev
  if (g.turn !== ev.turn + 1) return null
  const s = g.step
  if (s.kind === 'draft') return ev
  if (s.kind === 'markers') return !t.me || s.waiting.includes(t.me) ? ev : null
  return null
}

const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0')
const gloryClass = (l: { glory: number; missed?: boolean }) => (l.glory > 0 ? 'text-emerald-300' : l.glory < 0 ? 'text-rose-400' : 'text-neutral-500')
/** Glory moved earlier in the turn, before the Harvest: its own mark and colour everywhere. */
const TURN_MARK = '◆'
const turnClass = 'text-sky-300'

/** "3 vs 2": the empire's value against the best rival's; just the value when nobody else competed. */
function valueText(l: HarvestLine): string {
  if (l.what === 'homeland') return l.glory < 0 ? 'lost' : 'held'
  if (l.value === undefined) return ''
  const rivals = Object.values(l.rivals ?? {})
  return rivals.length ? `${l.value} vs ${Math.max(...rivals)}` : `${l.value}`
}

function placeText(l: HarvestLine): string {
  if (l.rank === undefined) return l.rivals && l.missed ? 'none' : ''
  return l.places ? `${ordinal(l.rank)} of ${l.places}` : ordinal(l.rank)
}

// ------------------------------------------------------------------ data

function ownerOf(t: Table, d: HarvestData, id: EmpireId): PlayerId | undefined {
  return d.owners?.[id] ?? t.g.empires[id]?.owner ?? t.g.fallen.find((e) => e.id === id)?.owner
}

function playersOf(t: Table, d: HarvestData): PlayerId[] {
  const perPlayer = d.perPlayer ?? {}
  return [...t.state.turnOrder.filter((p) => p in perPlayer), ...Object.keys(perPlayer).filter((p) => !t.state.turnOrder.includes(p))]
}

export interface Standing {
  player: PlayerId
  /** Glory at the start of the turn (before its earlier gains). */
  start: number
  /** Gained (or lost) earlier this turn, before the Harvest. */
  earlier: number
  bought: number
  /** Harvest scoring, without bought glory. */
  harvest: number
  /** Glory after the Harvest, as applied (0 floor, glory bank). */
  after: number
  rankBefore: number
  rankAfter: number
}

/** Competition ranking (1, 1, 3): ties share a place. */
function ranks(values: Record<PlayerId, number>): Record<PlayerId, number> {
  const all = Object.values(values)
  return Object.fromEntries(Object.entries(values).map(([p, v]) => [p, 1 + all.filter((x) => x > v).length]))
}

/** The players at the start of the turn and after this Harvest, best first; null for an event that predates `before`. */
export function standings(t: Table, d: HarvestData): Standing[] | null {
  const before = d.before
  if (!before) return null
  const players = playersOf(t, d)
  const earlier = (p: PlayerId) => (d.turnGlory ?? []).filter((x) => x.player === p).reduce((n, x) => n + x.n, 0)
  const start = Object.fromEntries(players.map((p) => [p, (before[p] ?? 0) - earlier(p)]))
  const after = Object.fromEntries(players.map((p) => [p, (before[p] ?? 0) + (d.applied?.[p] ?? d.perPlayer?.[p] ?? 0)]))
  const rb = ranks(start)
  const ra = ranks(after)
  const rows = players.map((p): Standing => {
    const bought = d.bought?.[p] ?? 0
    return { player: p, start: start[p], earlier: earlier(p), bought, harvest: (d.perPlayer?.[p] ?? 0) - bought, after: after[p], rankBefore: rb[p], rankAfter: ra[p] }
  })
  return rows.sort((a, b) => a.rankAfter - b.rankAfter || players.indexOf(a.player) - players.indexOf(b.player))
}

export interface EmpireHarvest {
  empireId: EmpireId
  owner: PlayerId | undefined
  /** Glory its card scored at this Harvest (bought glory is the player's, not an empire's). */
  glory: number
  /** Its place among the empires by that glory: ties share a place (1, 1, 3). */
  rank: number
  /** The lines that scored (non-zero), for the "why". */
  scored: HarvestLine[]
  /** Glory it moved earlier this turn, before the Harvest (◆). */
  earlier: number
}

/** Every empire scored at this Harvest, most glory first (ties in seat order, then by name). */
export function empiresByGlory(t: Table, d: HarvestData): EmpireHarvest[] {
  const lines = d.lines ?? []
  const ids = [...new Set(lines.map((l) => l.empireId))]
  const glory = Object.fromEntries(ids.map((id) => [id, lines.filter((l) => l.empireId === id).reduce((n, l) => n + l.glory, 0)]))
  const rank = ranks(glory)
  const seat = (p: PlayerId | undefined) => {
    const i = p ? t.state.turnOrder.indexOf(p) : -1
    return i < 0 ? Infinity : i
  }
  const rows = ids.map(
    (id): EmpireHarvest => ({
      empireId: id,
      owner: ownerOf(t, d, id),
      glory: glory[id],
      rank: rank[id],
      scored: lines.filter((l) => l.empireId === id && !l.missed && l.glory !== 0),
      earlier: (d.turnGlory ?? []).filter((x) => x.empireId === id).reduce((n, x) => n + x.n, 0),
    }),
  )
  return rows.sort((a, b) => a.rank - b.rank || seat(a.owner) - seat(b.owner) || t.empireName(a.empireId).localeCompare(t.empireName(b.empireId)))
}

/**
 * Each empire's glory and place at the latest Harvest (empiresByGlory), for a
 * line beside it elsewhere — the action selection's rows (./Orders.tsx
 * MarkersFlow; Lior, 17 Dec 2026). Empty before the first Harvest.
 */
export function lastHarvestGlory(t: Table): { turn: number; of: number; byEmpire: Map<EmpireId, EmpireHarvest> } | null {
  const ev = harvestEvents(t.g).at(-1)
  if (!ev) return null
  const rows = empiresByGlory(t, (ev.data ?? {}) as HarvestData)
  return { turn: ev.turn, of: rows.length, byEmpire: new Map(rows.map((r) => [r.empireId, r])) }
}

/** "+3 · 2nd of 9": an empire's glory and place at the latest Harvest, with the why in its title; nothing if it wasn't scored. */
export function HarvestGloryChip({ id, last }: { id: EmpireId; last: ReturnType<typeof lastHarvestGlory> }) {
  const r = last?.byEmpire.get(id)
  if (!last || !r) return null
  const why = r.scored.map((l) => `${l.what}${l.rank ? ` ${ordinal(l.rank)}` : ''} ${signed(l.glory)}`).join(' · ') || 'nothing scored'
  return (
    <span className="shrink-0 rounded bg-neutral-800/80 px-1 text-[11px] text-neutral-400 tabular-nums" title={`Last Harvest (turn ${last.turn}): ${signed(r.glory)} glory, ${ordinal(r.rank)} of ${last.of} empires — ${why}`} aria-label={`Last Harvest: ${signed(r.glory)} glory, ${ordinal(r.rank)} of ${last.of}`}>
      <strong className={gloryClass({ glory: r.glory })}>{signed(r.glory)}</strong> · {ordinal(r.rank)}/{last.of}
    </span>
  )
}

/** Why `a` was placed above `b` on equal values (11.005), or null if they don't tie. */
export function tieBreak(a: HarvestCompetitor, b: HarvestCompetitor): 'philosophers' | 'seat' | null {
  if (a.value !== b.value || a.value <= 0 || a.rank === undefined || b.rank === undefined) return null
  return a.philosophers !== b.philosophers ? 'philosophers' : 'seat'
}

// ------------------------------------------------------------------ bits

function Dot({ t, p }: { t: Table; p: PlayerId | undefined }) {
  const seat = t.players.find((x) => x.id === p)
  return <span className="inline-block h-2.5 w-2.5 shrink-0 self-center rounded-full" style={{ background: seat?.color ?? '#888' }} />
}

function EmpireName({ t, id, className = '' }: { t: Table; id: EmpireId; className?: string }) {
  return (
    <button type="button" {...empireHover(t, id)} className={`min-w-0 truncate text-left ${className}`} onClick={() => t.g.empires[id]?.homeland && t.goTo(t.g.empires[id].homeland!)}>
      {t.empireName(id)}
    </button>
  )
}

function Move({ s }: { s: Standing }) {
  const d = s.rankBefore - s.rankAfter
  if (d > 0)
    return (
      <span className="text-emerald-300" title={`Up from ${ordinal(s.rankBefore)}`}>
        ▲{d}
      </span>
    )
  if (d < 0)
    return (
      <span className="text-rose-400" title={`Down from ${ordinal(s.rankBefore)}`}>
        ▼{-d}
      </span>
    )
  return (
    <span className="text-neutral-500" title="Same place">
      =
    </span>
  )
}

/** Where an entry happened: "Civilise", "Conflicts"… */
const whenText = (w: string) => w.charAt(0).toUpperCase() + w.slice(1)

// ------------------------------------------------------------------ tabs

function StandingsTab({ t, d }: { t: Table; d: HarvestData }) {
  const rows = standings(t, d)
  if (!rows) return <p className="text-neutral-400">Standings before this Harvest weren't recorded (an older game). The Empires tab has each player's harvest.</p>
  const entries = d.turnGlory ?? []
  return (
    <div className="flex max-w-3xl flex-col gap-2">
      <table className="w-full" aria-label="Standings">
        <thead className="text-[10px] text-neutral-500 uppercase">
          <tr>
            <th className="pr-1 text-left font-normal">Place</th>
            <th className="text-left font-normal">Player</th>
            <th className="px-1 text-right font-normal">Start → after</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((s) => (
            <tr key={s.player} className="border-t border-neutral-800 align-top" aria-label={`${t.name(s.player)} standing`}>
              <td className="py-1 pr-1 whitespace-nowrap tabular-nums">
                {ordinal(s.rankAfter)} <Move s={s} />
              </td>
              <td className="py-1">
                <div className="flex items-center gap-1.5">
                  <Dot t={t} p={s.player} />
                  <strong className="truncate text-neutral-50">{t.name(s.player)}</strong>
                </div>
                <div className="mt-0.5 flex flex-wrap gap-x-2 text-[11px] text-neutral-400">
                  {s.earlier !== 0 && (
                    <span className={turnClass} title="Gained earlier this turn, before the Harvest">
                      {TURN_MARK} this turn {signed(s.earlier)}
                    </span>
                  )}
                  {s.bought !== 0 && <span>bought {signed(s.bought)}</span>}
                  <span>
                    harvest <span className={gloryClass({ glory: s.harvest })}>{signed(s.harvest)}</span>
                  </span>
                  {d.applied?.[s.player] !== undefined && d.applied[s.player] !== d.perPlayer?.[s.player] && <span className="text-amber-300">gained {signed(d.applied[s.player])} (0 floor / glory bank)</span>}
                </div>
              </td>
              <td className="py-1 pl-1 text-right whitespace-nowrap tabular-nums">
                <span className="text-neutral-400">{s.start}</span> → <strong className="text-amber-200">{s.after}</strong>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {entries.length > 0 && (
        <div>
          <h4 className={`mb-0.5 font-semibold ${turnClass}`}>{TURN_MARK} This turn, before Harvest</h4>
          <ul className="flex flex-col gap-0.5" aria-label="Glory earlier this turn">
            {entries.map((x, i) => (
              <li key={i} className="flex items-baseline gap-1.5">
                <Dot t={t} p={x.player} />
                <span className="min-w-0 flex-1">
                  <span className="text-neutral-300">{t.name(x.player)}</span>
                  {x.empireId && (
                    <>
                      {' · '}
                      <EmpireName t={t} id={x.empireId} className="inline text-neutral-200" />
                    </>
                  )}
                  <span className="text-neutral-400"> — {x.why}</span>
                  <span className="text-neutral-600"> · {whenText(x.when)}</span>
                </span>
                <span className={`font-semibold tabular-nums ${gloryClass({ glory: x.n })}`}>{signed(x.n)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

function EmpiresTab({ t, d }: { t: Table; d: HarvestData }) {
  const lines = d.lines ?? []
  const perPlayer = d.perPlayer ?? {}
  const empireIds = [...new Set(lines.map((l) => l.empireId))]
  // A card per player, side by side when there's room (each ~19-28rem): one wide table is hard to read.
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,19rem),28rem))] items-start gap-2">
      {playersOf(t, d).map((p) => {
        const seat = t.players.find((x) => x.id === p)
        const mine = empireIds.filter((id) => ownerOf(t, d, id) === p)
        const bought = d.bought?.[p] ?? 0
        const total = perPlayer[p] ?? 0
        const harvest = total - bought
        const applied = d.applied?.[p]
        return (
          <div key={p} className="rounded border border-neutral-800 bg-neutral-900/60 p-1.5" style={{ borderLeftColor: seat?.color ?? '#888', borderLeftWidth: 3 }}>
            <div className="mb-1 flex flex-wrap items-baseline gap-x-2" aria-label={`${t.name(p)} harvest total`}>
              <Dot t={t} p={p} />
              <strong className="text-neutral-50">{t.name(p)}</strong>
              <span className="ml-auto text-neutral-300">
                {bought ? `bought ${bought} + harvest ${signed(harvest)} = ` : 'harvest '}
                <strong className={total < 0 ? 'text-rose-400' : 'text-amber-200'}>{signed(total)}</strong>
              </span>
              {applied !== undefined && applied !== total && <span className="w-full text-[11px] text-amber-300">Gained {signed(applied)}: glory can't fall below 0, and the glory bank can run out.</span>}
            </div>
            {mine.map((id) => {
              const own = lines.filter((l) => l.empireId === id)
              const sum = own.reduce((n, l) => n + l.glory, 0)
              return (
                <div key={id} className="mb-1 last:mb-0">
                  <div className="flex items-baseline gap-2">
                    <EmpireName t={t} id={id} className="font-semibold text-neutral-100" />
                    <span className={`ml-auto font-bold ${gloryClass({ glory: sum })}`}>{signed(sum)}</span>
                  </div>
                  <table className="w-full">
                    <tbody>
                      {own.map((l, i) => (
                        <tr key={i} className={l.missed ? 'text-neutral-500' : ''}>
                          <td className="py-px pr-2">{l.what}</td>
                          <td className="py-px pr-2 text-right tabular-nums">{valueText(l)}</td>
                          <td className="py-px pr-2 text-right">{placeText(l)}</td>
                          <td className={`w-8 py-px text-right font-semibold tabular-nums ${gloryClass(l)}`}>{signed(l.glory)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            })}
          </div>
        )
      })}
    </div>
  )
}

function CategoriesTab({ t, d }: { t: Table; d: HarvestData }) {
  const contests = d.contests
  if (!contests) return <p className="text-neutral-400">This Harvest predates the category breakdown. The Empires tab has each empire's values.</p>
  if (!contests.length) return <p className="text-neutral-400">No ranked categories were contested.</p>
  const lines = d.lines ?? []
  const first = d.firstPlayer ? t.name(d.firstPlayer) : 'the First player'
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,19rem),28rem))] items-start gap-2">
      {contests.map((c) => {
        const scorers = lines.filter((l) => l.contest === c.what)
        // Empires at 0 compete but place nowhere: one line for them all.
        const placed = c.competitors.filter((x) => x.rank !== undefined)
        const zero = c.competitors.filter((x) => x.rank === undefined)
        return (
          <section key={c.what} className="rounded border border-neutral-800 bg-neutral-900/60 p-1.5" aria-label={`Category ${c.what}`}>
            <h4 className="mb-1 font-semibold text-neutral-50">{c.what}</h4>
            <ol className="flex flex-col gap-1">
              {placed.map((x, i) => {
                const line = scorers.find((l) => l.empireId === x.empireId)
                const next = placed[i + 1]
                const tie = next ? tieBreak(x, next) : null
                return (
                  <li
                    key={x.empireId}
                    aria-label={`${t.empireName(x.empireId)} in ${c.what}`}
                    data-eligible={line ? 'true' : undefined}
                    className={line ? 'rounded border-l-2 border-amber-400 bg-amber-950/40 py-0.5 pr-1 pl-1' : 'py-0.5 pr-1 pl-1.5 opacity-70'}
                  >
                    <div className="flex items-baseline gap-1.5">
                      <span className="w-7 shrink-0 text-neutral-400">{x.rank ? ordinal(x.rank) : '—'}</span>
                      <Dot t={t} p={ownerOf(t, d, x.empireId)} />
                      <EmpireName t={t} id={x.empireId} className={line ? 'font-semibold text-amber-100' : 'text-neutral-300'} />
                      {line && (
                        <span className="shrink-0 text-amber-300" title="Its card scores this category">
                          ★
                        </span>
                      )}
                      <span className="ml-auto shrink-0 font-semibold text-neutral-100 tabular-nums">{x.value}</span>
                      <span
                        className={`w-14 shrink-0 text-right tabular-nums ${line ? gloryClass(line) : 'text-neutral-600'}`}
                        title={line ? `Its card scores ${line.places ?? 1} place${line.places === 1 ? '' : 's'} here` : 'Not on its card: it competes, but scores nothing here'}
                      >
                        {line ? `${line.places ? `${line.places}p ` : ''}${signed(line.glory)}` : 'n/a'}
                      </span>
                    </div>
                    {x.parts && <div className="pl-9 text-[11px] text-neutral-400">{x.parts.map((p) => `${p.what} ${p.n < 0 ? signed(p.n) : p.n}`).join(' · ')}</div>}
                    {tie && next && (
                      <div className="pl-9 text-[11px] text-amber-300">
                        Tie on {x.value} with {t.empireName(next.empireId)}: {tie === 'philosophers' ? `more Philosophers (${x.philosophers} vs ${next.philosophers})` : `same Philosophers (${x.philosophers}), so seat order from ${first}`} (11.005)
                      </div>
                    )}
                  </li>
                )
              })}
            </ol>
            {zero.length > 0 && (
              <p className="mt-1 flex flex-wrap items-baseline gap-x-1.5 text-[11px] text-neutral-500" aria-label={`At 0 in ${c.what}`}>
                <span>{placed.length ? 'Also at 0:' : 'All at 0:'}</span>
                {zero.map((x) => {
                  const eligible = scorers.some((l) => l.empireId === x.empireId)
                  return (
                    <span key={x.empireId} className="inline-flex items-baseline gap-1" data-eligible={eligible ? 'true' : undefined}>
                      <Dot t={t} p={ownerOf(t, d, x.empireId)} />
                      <EmpireName t={t} id={x.empireId} className={eligible ? 'font-semibold text-amber-100' : 'text-neutral-400'} />
                      {eligible && <span className="text-amber-300">★</span>}
                    </span>
                  )
                })}
              </p>
            )}
          </section>
        )
      })}
      <p className="col-span-full text-[11px] text-neutral-500">
        <span className="font-semibold text-amber-200">★ highlighted</span>: its card scores the category, so it could earn glory here. 2p +1: its card scores 2 places and it took 1 glory. Dimmed, n/a: it competes, so it can push others down, but its card doesn't score it.
      </p>
    </div>
  )
}

/** The full report's tabs, in order: a later view (trends over the turns…) is one more entry. */
export const HARVEST_TABS: { id: string; label: string; render: (t: Table, d: HarvestData) => ReactNode }[] = [
  { id: 'standings', label: 'Standings', render: (t, d) => <StandingsTab t={t} d={d} /> },
  { id: 'empires', label: 'Empires', render: (t, d) => <EmpiresTab t={t} d={d} /> },
  { id: 'categories', label: 'Categories', render: (t, d) => <CategoriesTab t={t} d={d} /> },
]

function heading(event: ChronicleEvent, d: HarvestData): string {
  return `Harvest · turn ${event.turn}${d.age ? ` · age ${d.age}` : ''}`
}

/** The full, tabbed report of one Harvest. */
export function HarvestReport({ t, event, initialTab = 'standings' }: { t: Table; event: ChronicleEvent; initialTab?: string }) {
  const d = (event.data ?? {}) as HarvestData
  const [tab, setTab] = useState(initialTab)
  const current = HARVEST_TABS.find((x) => x.id === tab) ?? HARVEST_TABS[0]
  return (
    <section className="flex flex-col gap-2 text-xs text-neutral-200" aria-label={`Harvest of turn ${event.turn}`}>
      <h3 className="text-sm font-semibold text-neutral-50">{heading(event, d)}</h3>
      {!d.lines?.length ? (
        <p className="text-neutral-400">{event.text}</p>
      ) : (
        <>
          <div role="tablist" aria-label="Harvest views" className="flex gap-0.5 rounded border border-neutral-800 bg-neutral-900 p-0.5">
            {HARVEST_TABS.map((x) => (
              <button
                key={x.id}
                type="button"
                role="tab"
                aria-selected={x.id === current.id}
                onClick={() => setTab(x.id)}
                className={`flex-1 rounded px-2 py-1 ${x.id === current.id ? 'bg-amber-900/60 text-amber-100' : 'text-neutral-400 hover:bg-neutral-800 hover:text-neutral-100'}`}
              >
                {x.label}
              </button>
            ))}
          </div>
          <div role="tabpanel" aria-label={current.label}>
            {current.render(t, d)}
          </div>
        </>
      )}
    </section>
  )
}

/** The short form: the players' standings in a line each and every empire ranked by the glory it received, with Expand for the full report. */
export function HarvestPreview({ t, event, onExpand, nav }: { t: Table; event: ChronicleEvent; onExpand: () => void; nav?: ReactNode }) {
  const d = (event.data ?? {}) as HarvestData
  const rows = standings(t, d)
  const empires = empiresByGlory(t, d)
  return (
    <section className="flex flex-col gap-1.5 text-xs text-neutral-200" aria-label={`Harvest of turn ${event.turn} preview`} data-key-role="info">
      <div className="flex items-center gap-1">
        {nav}
        <h3 className="ml-1 truncate text-sm font-semibold text-neutral-50">{heading(event, d)}</h3>
        <button type="button" className="ml-auto shrink-0 rounded border border-amber-700 bg-amber-900/40 px-2 py-0.5 text-amber-100 hover:bg-amber-900/70" onClick={onExpand} aria-label="Expand the Harvest report">
          Expand ⤢
        </button>
      </div>
      {rows ? (
        <ol className="flex flex-col gap-0.5" aria-label="Standings">
          {rows.map((s) => (
            <li key={s.player} className="flex items-baseline gap-1.5">
              <span className="w-6 shrink-0 text-neutral-400">{ordinal(s.rankAfter)}</span>
              <span className="w-6 shrink-0">
                <Move s={s} />
              </span>
              <Dot t={t} p={s.player} />
              <span className="min-w-0 flex-1 truncate">{t.name(s.player)}</span>
              {s.earlier !== 0 && (
                <span className={`shrink-0 ${turnClass}`} title="Earlier this turn, before the Harvest">
                  {TURN_MARK}
                  {signed(s.earlier)}
                </span>
              )}
              <span className="shrink-0 text-neutral-400 tabular-nums">
                {s.start} → <strong className="text-amber-200">{s.after}</strong>
              </span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-neutral-400">{event.text}</p>
      )}
      {empires.length > 0 && (
        <div>
          <h4 className="mt-1 mb-0.5 text-[10px] text-neutral-500 uppercase">Empires by glory received</h4>
          <ol className="flex flex-col gap-0.5" aria-label="Empires by glory">
            {empires.map((e) => {
              const mine = Boolean(t.me) && e.owner === t.me
              return (
                <li key={e.empireId} className={`rounded px-1 py-px ${mine ? 'bg-neutral-800/70' : ''}`} aria-label={`${t.empireName(e.empireId)} harvest glory`}>
                  <div className="flex items-baseline gap-1.5">
                    <span className="w-6 shrink-0 text-neutral-400">{ordinal(e.rank)}</span>
                    <Dot t={t} p={e.owner} />
                    <EmpireName t={t} id={e.empireId} className={`flex-1 ${mine ? 'font-semibold text-neutral-50' : 'text-neutral-200'}`} />
                    {e.earlier !== 0 && (
                      <span className={`shrink-0 ${turnClass}`} title="Glory it moved earlier this turn, before the Harvest (not counted here)">
                        {TURN_MARK}
                        {signed(e.earlier)}
                      </span>
                    )}
                    <strong className={`w-8 shrink-0 text-right tabular-nums ${gloryClass({ glory: e.glory })}`}>{signed(e.glory)}</strong>
                  </div>
                  <div className="truncate pl-8 text-[11px] text-neutral-500" title={e.scored.map((l) => `${l.what}${l.rank ? ` ${ordinal(l.rank)}` : ''} ${signed(l.glory)}`).join(' · ')}>
                    {e.scored.map((l) => `${l.what}${l.rank ? ` ${ordinal(l.rank)}` : ''} ${signed(l.glory)}`).join(' · ') || 'nothing scored'}
                  </div>
                </li>
              )
            })}
          </ol>
        </div>
      )}
    </section>
  )
}

/** The Harvest panel: the latest Harvest's preview, ◀ ▶ for earlier ones (back to the latest when a new one comes), Expand for the full report. */
export function HarvestPanel({ t }: { t: Table }) {
  const events = harvestEvents(t.g)
  const last = events.at(-1)?.seq ?? null
  const [pick, setPick] = useState<{ last: number | null; at: number } | null>(null)
  if (!events.length) return <p className="text-xs text-neutral-400">No Harvest yet: glory is scored at the end of each turn.</p>
  const at = pick && pick.last === last ? pick.at : events.length - 1
  const i = Math.min(Math.max(at, 0), events.length - 1)
  const btn = 'rounded border border-neutral-700 px-2 py-0.5 text-xs text-neutral-200 hover:bg-neutral-800 disabled:opacity-40'
  const nav =
    events.length > 1 ? (
      <>
        <button type="button" className={btn} disabled={i <= 0} onClick={() => setPick({ last, at: i - 1 })} aria-label="Earlier harvest">
          ◀
        </button>
        <button type="button" className={btn} disabled={i >= events.length - 1} onClick={() => setPick({ last, at: i + 1 })} aria-label="Later harvest">
          ▶
        </button>
      </>
    ) : null
  return <HarvestPreview t={t} event={events[i]} nav={nav} onExpand={() => t.setHarvestView(events[i].seq)} />
}

/** The one line the Orders keep right after a Harvest: the details are in the Harvest panel, and the button opens the full report. */
export function HarvestNotice({ t, event }: { t: Table; event: ChronicleEvent }) {
  const d = (event.data ?? {}) as HarvestData
  const mine = t.me ? standings(t, d)?.find((s) => s.player === t.me) : undefined
  return (
    <div className="flex items-center gap-2 rounded border border-amber-800/60 bg-amber-950/30 px-2 py-1 text-xs text-amber-100" aria-label="Harvest scored">
      <span className="min-w-0 flex-1">
        Harvest of turn {event.turn} scored
        {mine && (
          <>
            : you are {ordinal(mine.rankAfter)} with <strong className="text-amber-200">{mine.after}</strong> glory
          </>
        )}
        . <span className="text-neutral-400">Details in the Harvest panel.</span>
      </span>
      <button type="button" className="shrink-0 rounded border border-amber-700 bg-amber-900/40 px-2 py-0.5 hover:bg-amber-900/70" onClick={() => t.setHarvestView(event.seq)} aria-label="Open the Harvest report">
        Report ⤢
      </button>
    </div>
  )
}

/** The full report over the map (the whole screen on a phone), opened by Expand; ◀ ▶ page through the Harvests, ✕ or Esc closes. */
export function HarvestOverlay({ t }: { t: Table }) {
  const seq = t.harvestView
  const show = t.setHarvestView
  useEffect(() => {
    if (seq === null) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') show(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [seq, show])
  if (seq === null) return null
  const events = harvestEvents(t.g)
  const i = events.findIndex((e) => e.seq === seq)
  if (i < 0) return null
  const btn = 'rounded border border-neutral-700 px-2 py-0.5 text-xs text-neutral-200 hover:bg-neutral-800 disabled:opacity-40'
  return (
    <div role="dialog" aria-label="Harvest report" data-keys-pause className="fixed inset-0 z-50 flex flex-col bg-neutral-950 min-[900px]:absolute">
      <div className="flex shrink-0 items-center gap-1 border-b border-neutral-800 px-2 py-1.5">
        <button type="button" className={btn} disabled={i <= 0} onClick={() => show(events[i - 1].seq)} aria-label="Earlier harvest">
          ◀
        </button>
        <button type="button" className={btn} disabled={i >= events.length - 1} onClick={() => show(events[i + 1].seq)} aria-label="Later harvest">
          ▶
        </button>
        <span className="ml-1 text-xs text-neutral-500">
          {i + 1} of {events.length}
        </span>
        <button type="button" className={`${btn} ml-auto`} onClick={() => show(null)} aria-label="Close harvest report">
          ✕
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-2">
        <div className="mx-auto max-w-6xl">
          <HarvestReport key={seq} t={t} event={events[i]} />
        </div>
      </div>
    </div>
  )
}

/** The H on the action track opens this: the latest Harvest's preview, with earlier ones a click away and Expand for the full report. */
export function HarvestPopover({ t, onClose }: { t: Table; onClose: () => void }) {
  const events = harvestEvents(t.g)
  const [at, setAt] = useState(events.length - 1)
  const i = Math.min(Math.max(at, 0), events.length - 1)
  const btn = 'rounded border border-neutral-700 px-2 py-0.5 text-xs text-neutral-200 hover:bg-neutral-800 disabled:opacity-40'
  return (
    <div role="dialog" aria-label="Harvest preview" className="absolute top-12 right-2 left-2 z-50 max-h-[75vh] overflow-y-auto rounded-lg border border-neutral-700 bg-neutral-950/95 p-2 shadow-xl sm:left-auto sm:w-96">
      <div className="mb-2 flex items-center gap-1">
        {events.length > 1 && (
          <>
            <button type="button" className={btn} disabled={i <= 0} onClick={() => setAt(i - 1)} aria-label="Earlier harvest">
              ◀
            </button>
            <button type="button" className={btn} disabled={i >= events.length - 1} onClick={() => setAt(i + 1)} aria-label="Later harvest">
              ▶
            </button>
          </>
        )}
        <button type="button" className={`${btn} ml-auto`} onClick={onClose} aria-label="Close harvest report">
          ✕
        </button>
      </div>
      {events.length ? (
        <HarvestPreview
          t={t}
          event={events[i]}
          onExpand={() => {
            t.setHarvestView(events[i].seq)
            onClose()
          }}
        />
      ) : (
        <p className="text-xs text-neutral-400">No Harvest yet: glory is scored at the end of each turn.</p>
      )}
    </div>
  )
}
