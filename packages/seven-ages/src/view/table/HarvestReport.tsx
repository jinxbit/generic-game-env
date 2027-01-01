// The Harvest report: who stands where after a Harvest, and why.
//
// The Harvest panel (HarvestPanel: its own panel, layout id `harvest`, a tab
// under the Empires by default and "Harvest" on a phone — laid over the map
// there while actions are chosen, ./MapTable.tsx HarvestOnMap; Lior, 17 Dec 2026:
// "move the harvest details into its own panel") shows the full report, with
// ◀ ▶ for earlier Harvests. Since 20 Dec 2026 the Orders keep no line or
// "Report" button for it (Lior: "make it into its own panel"); right after a
// Harvest (`harvestJustHappened`) the panel's tab gets a badge and the desktop
// brings it to the front once. The H on the action track (TopBar) opens the
// short form (HarvestPreview: the players' standings in a line each, then
// every empire ranked by the glory it received, then the glory bought), whose Expand button opens the
// full report over the map (HarvestOverlay). The full report is tabbed
// (HARVEST_TABS), so later views (trends over the turns…) plug in as more tabs:
//   - Standings: players ranked before and after, the glory moved earlier
//     this turn (marked ◆), bought glory and Harvest scoring;
//   - Empires: per player, each empire's total and under it its rows — place,
//     its value, the best rival's, glory (+green, −red), with dots for what it
//     could pay (temples and religious sites too, Lior, 31 Dec 2026); what scored first,
//     then dimmed what it missed; and last the glory the player bought, by the
//     empire that paid. "By glory" puts every player's empires in one ranking
//     instead (Lior, 24 Dec 2026: "allow ordering by glory rank"), each with
//     its place and its player, the glory it paid for counted in its total
//     (rankedWithBought); the choice is remembered in this browser;
//   - Categories: every ranked category once, every empire that competed in
//     it by place, how its value was made, and which tie-breaker applied.
//
// It reads only the 'harvest' chronicle event (engine/harvest.ts writes the
// detail into its `data`), never live state (but for a Great Temple's hollow
// dot, harvestMost), so it shows the same thing in
// history review and in a redacted view as it did at the time. Older events
// carry less (no standings before, no contests): the tabs say so.

import { useEffect, useState, type ReactNode } from 'react'
import { templeGlory } from '../../data/artefacts.ts'
import type { HarvestCompetitor, HarvestContest, HarvestLine } from '../../engine/harvest.ts'
import { ordinal } from '../../engine/harvest.ts'
import { siteReligions } from '../../engine/map.ts'
import { greatTempleOf } from '../../engine/query.ts'
import type { ChronicleEvent, EmpireId, GameData, GloryEntry, PlayerId } from '../../types.ts'
import { DotRow } from '../Ambitions.tsx'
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

/** A harvest line's or contest's `what` as a player reads it: "landUnits" is "Land units", "all areas in europe" is "Areas in Europe". */
export function harvestLabel(t: Table, what: string): string {
  const text = what
    .replace(/^landUnits$/, 'land units')
    .replace(/^all areas in /, 'areas in ')
    .replace(/ in (\w+)$/, (_, id: string) => ` in ${id === 'world' ? 'the world' : (t.g.map.regions.find((r) => r.id === id)?.name ?? id)}`)
    .replace(/^(temples|religious sites) of (\w+)$/, (_, kind: string, r: string) => `${kind} of ${r.charAt(0).toUpperCase()}${r.slice(1)}`)
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** "Artefacts 2nd +1 · Homeland +1": the lines that scored, in one line. */
const whyText = (t: Table, lines: HarvestLine[]) => lines.map((l) => `${harvestLabel(t, l.what)}${l.rank ? ` ${ordinal(l.rank)}` : ''} ${signed(l.glory)}`).join(' · ')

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

export interface Purchase {
  player: PlayerId
  /** The empire that paid; null for one only the Harvest's own totals tell of. */
  empireId: EmpireId | null
  glory: number
  cost: number | null
}

/**
 * The glory bought at this Harvest, by the empire that paid. The Harvest event
 * only has each player's total (`bought`); who paid comes from the turn's
 * 'gloryBought' events, and what those don't cover is listed without an empire.
 */
export function purchases(t: Table, event: ChronicleEvent): Purchase[] {
  const d = (event.data ?? {}) as HarvestData
  const paid = t.g.chronicle.filter((e) => e.kind === 'gloryBought' && e.turn === event.turn && e.seq < event.seq)
  return playersOf(t, d).flatMap((player) => {
    const total = d.bought?.[player] ?? 0
    if (!total) return []
    const rows = paid
      .filter((e) => e.players?.[0] === player)
      .map((e): Purchase => ({ player, empireId: e.empires?.[0] ?? null, glory: Number(e.data?.glory ?? 0), cost: typeof e.data?.cost === 'number' ? e.data.cost : null }))
    const rest = total - rows.reduce((n, r) => n + r.glory, 0)
    return rest ? [...rows, { player, empireId: null, glory: rest, cost: null }] : rows
  })
}

/**
 * empiresByGlory with the glory each empire paid for added to its own and the
 * places worked out again, as the History glory graph counts it (Lior, 24 Dec
 * 2026: "Attribute bought glory to the empire that contributed the money").
 * `unattributed`: purchases no empire is recorded for (an older game).
 */
export function rankedWithBought(t: Table, event: ChronicleEvent): { rows: (EmpireHarvest & { bought: Purchase[] })[]; unattributed: Purchase[] } {
  const d = (event.data ?? {}) as HarvestData
  const buys = purchases(t, event)
  const base = empiresByGlory(t, d)
  // An empire that paid but isn't in the Harvest's lines still gets its place.
  const extra = [...new Set(buys.flatMap((x) => (x.empireId && !base.some((e) => e.empireId === x.empireId) ? [x.empireId] : [])))]
  const all = [...base, ...extra.map((id): EmpireHarvest => ({ empireId: id, owner: ownerOf(t, d, id), glory: 0, rank: 0, scored: [], earlier: 0 }))]
  const rows = all.map((e) => {
    const bought = buys.filter((x) => x.empireId === e.empireId)
    return { ...e, bought, glory: e.glory + bought.reduce((n, x) => n + x.glory, 0) }
  })
  const rank = ranks(Object.fromEntries(rows.map((e) => [e.empireId, e.glory])))
  return { rows: rows.map((e) => ({ ...e, rank: rank[e.empireId] })).sort((a, b) => a.rank - b.rank), unattributed: buys.filter((x) => !x.empireId) }
}

/** Each player's glory gained over the last turn (its earlier gains and its Harvest: after − start), for the top bar during marker placement (Lior, 20 Dec 2026); null before any Harvest or for an event that predates `before`. */
export function lastTurnGain(t: Table): { turn: number; byPlayer: Map<PlayerId, number> } | null {
  const ev = harvestEvents(t.g).at(-1)
  if (!ev) return null
  const rows = standings(t, (ev.data ?? {}) as HarvestData)
  if (!rows) return null
  return { turn: ev.turn, byPlayer: new Map(rows.map((r) => [r.player, r.after - r.start])) }
}

/**
 * Each empire's glory and place at the latest Harvest (empiresByGlory), for a
 * line beside it elsewhere — the action selection's rows (./Orders.tsx
 * MarkersFlow; Lior, 17 Dec 2026). Null before the first Harvest.
 */
export function lastHarvestGlory(t: Table): { turn: number; of: number; byEmpire: Map<EmpireId, EmpireHarvest> } | null {
  const ev = harvestEvents(t.g).at(-1)
  if (!ev) return null
  const rows = empiresByGlory(t, (ev.data ?? {}) as HarvestData)
  return { turn: ev.turn, of: rows.length, byEmpire: new Map(rows.map((r) => [r.empireId, r])) }
}

/** "Last Harvest: +3 glory, 2nd of 9 · Cities 1st +2 · …": an empire's glory, place and why at the latest Harvest, shown under the highlighted row of the marker panel only (Lior, 20 Dec 2026); nothing if it wasn't scored. */
export function HarvestGloryLine({ t, id, last }: { t: Table; id: EmpireId; last: ReturnType<typeof lastHarvestGlory> }) {
  const r = last?.byEmpire.get(id)
  if (!last || !r) return null
  const why = whyText(t, r.scored) || 'nothing scored'
  return (
    <p className="text-[11px] text-neutral-400" aria-label={`Last Harvest: ${signed(r.glory)} glory, ${ordinal(r.rank)} of ${last.of}`}>
      Last Harvest (turn {last.turn}): <strong className={gloryClass({ glory: r.glory })}>{signed(r.glory)}</strong> glory, {ordinal(r.rank)} of {last.of} · <span className="text-neutral-500">{why}</span>
    </p>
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

/** Who paid for bought glory, and how much: "Romans paid $100". */
function PaidBy({ t, x }: { t: Table; x: Purchase }) {
  if (!x.empireId) return <span className="text-neutral-400">From the treasury</span>
  return (
    <span className="flex min-w-0 items-baseline gap-1">
      <EmpireName t={t} id={x.empireId} />
      {x.cost !== null && <span className="shrink-0 text-neutral-400">paid ${x.cost}</span>}
    </span>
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

/**
 * The most a line could have paid at its Harvest, and why, for its dots: the
 * places of a ranked category; for temples what 1st place among the religion's
 * empires pays (11.016b); for religious sites every one on the map, as in the
 * glory pop-ups (engine/harvest.ts ambitionExtras). The event doesn't keep the
 * number of sites: the printed ones come from the map, a Great Temple's is
 * added at the latest Harvest only, as it may be newer than an earlier one.
 * Null for a line without dots.
 */
export function harvestMost(t: Table, d: HarvestData, l: HarvestLine): { most: number; why: string } | null {
  if (l.places) return { most: l.places, why: `${l.places === 1 ? 'Only 1st place scores' : `The first ${l.places} places score`} here` }
  if (/^temples of /.test(l.what)) {
    const faithful = Object.keys(l.rivals ?? {}).length + 1
    const most = templeGlory(faithful, 0)
    return { most, why: `1st place pays ${most} with ${faithful} empire${faithful === 1 ? '' : 's'} of this religion` }
  }
  const religion = /^religious sites of (\w+)$/.exec(l.what)?.[1]
  if (!religion) return null
  const latest = harvestEvents(t.g).at(-1)?.data === d
  const sites = t.g.map.areas.filter((a) => siteReligions(a).some((r) => r === religion) || (latest && greatTempleOf(t.ctx, a.id) === religion)).length
  const scored = (d.lines ?? []).filter((x) => x.what === l.what).reduce((n, x) => n + x.glory, 0)
  const most = Math.max(sites, scored)
  return { most, why: `${most} religious site${most === 1 ? '' : 's'} on the map, 1 glory each` }
}

/** What a line could pay as dots, the same as on the empire's card (../Ambitions.tsx): filled for the glory it took. */
function Places({ t, d, l }: { t: Table; d: HarvestData; l: HarvestLine }) {
  const m = harvestMost(t, d, l)
  if (!m) return null
  return (
    <span className="ml-0.5" title={m.why}>
      <DotRow glory={l.glory} most={m.most} status="scoring" />
    </span>
  )
}

/** One category of an empire: its place, its value, the best rival's, and the glory (a dash for none). */
function LineRow({ t, d, l }: { t: Table; d: HarvestData; l: HarvestLine }) {
  const rivals = Object.values(l.rivals ?? {})
  const homeland = l.what === 'homeland'
  return (
    <tr className={l.glory === 0 ? 'text-neutral-400' : 'text-neutral-100'} data-missed={l.glory === 0 || undefined}>
      <th scope="row" className="py-0.5 pr-1 pl-2 text-left font-normal">
        {harvestLabel(t, l.what)}
        <Places t={t} d={d} l={l} />
      </th>
      {homeland ? (
        <td colSpan={3} className="px-1 py-0.5 text-right">
          {l.glory < 0 ? 'lost' : 'held'}
        </td>
      ) : (
        <>
          <td className="px-1 py-0.5 text-right">{l.rank ? ordinal(l.rank) : ''}</td>
          <td className="px-1 py-0.5 text-right">{l.value ?? ''}</td>
          <td className="px-1 py-0.5 text-right text-neutral-500">{rivals.length ? Math.max(...rivals) : ''}</td>
        </>
      )}
      <td className={`py-0.5 pr-1.5 pl-1 text-right font-semibold ${gloryClass(l)}`}>{l.glory === 0 ? '–' : signed(l.glory)}</td>
    </tr>
  )
}

/** The columns of a table of empires' harvest rows (EmpireRows, LineRow). */
function HarvestColumns() {
  return (
    <>
      <colgroup>
        <col />
        <col className="w-10" />
        <col className="w-9" />
        <col className="w-12" />
        <col className="w-11" />
      </colgroup>
      <thead className="text-[10px] text-neutral-500">
        <tr>
          <td />
          <th scope="col" className="px-1 pb-0.5 text-right font-normal">
            Place
          </th>
          <th scope="col" className="px-1 pb-0.5 text-right font-normal">
            Has
          </th>
          <th scope="col" className="px-1 pb-0.5 text-right font-normal whitespace-nowrap" title="The best other empire's value">
            Best rival
          </th>
          <th scope="col" className="pr-1.5 pb-0.5 pl-1 text-right font-normal">
            Glory
          </th>
        </tr>
      </thead>
    </>
  )
}

/** An empire's band with its total, under it what it scored, then dimmed what it missed. `ranked` adds its place among all empires and its player; `bought`, the glory it paid for (counted in `e.glory`). */
function EmpireRows({ t, d, e, ranked = false, bought = [] }: { t: Table; d: HarvestData; e: EmpireHarvest; ranked?: boolean; bought?: Purchase[] }) {
  const own = (d.lines ?? []).filter((l) => l.empireId === e.empireId)
  return (
    <tbody aria-label={`${t.empireName(e.empireId)} harvest`} style={ranked ? { borderLeft: `3px solid ${t.players.find((x) => x.id === e.owner)?.color ?? '#888'}` } : undefined}>
      <tr className="bg-neutral-800/80">
        <th scope="rowgroup" colSpan={4} className="px-2 py-1 text-left">
          {ranked ? (
            <span className="flex items-baseline gap-1.5">
              <span className="w-6 shrink-0 font-normal text-neutral-400">{ordinal(e.rank)}</span>
              <EmpireName t={t} id={e.empireId} className="font-semibold text-neutral-50" />
              {e.owner && (
                <span className="ml-auto flex max-w-[45%] min-w-0 shrink-0 items-baseline gap-1 font-normal text-neutral-300">
                  <Dot t={t} p={e.owner} />
                  <span className="truncate">{t.name(e.owner)}</span>
                </span>
              )}
            </span>
          ) : (
            <EmpireName t={t} id={e.empireId} className="max-w-full font-semibold text-neutral-50" />
          )}
        </th>
        <td className={`py-1 pr-1.5 pl-1 text-right text-sm font-bold ${gloryClass({ glory: e.glory })}`}>{signed(e.glory)}</td>
      </tr>
      {bought.map((x, i) => (
        <tr key={`bought-${i}`} className="text-neutral-100">
          <th scope="row" colSpan={4} className="py-0.5 pr-1 pl-2 text-left font-normal">
            Bought glory{x.cost !== null && <span className="text-neutral-400"> · paid ${x.cost}</span>}
          </th>
          <td className={`py-0.5 pr-1.5 pl-1 text-right font-semibold ${gloryClass(x)}`}>{signed(x.glory)}</td>
        </tr>
      ))}
      {[...own.filter((l) => l.glory !== 0), ...own.filter((l) => l.glory === 0)].map((l, i) => (
        <LineRow key={i} t={t} d={d} l={l} />
      ))}
    </tbody>
  )
}

type EmpireOrder = 'player' | 'glory'

const ORDER_KEY = 'seven-ages:harvestOrder'

function savedOrder(): EmpireOrder {
  try {
    return localStorage.getItem(ORDER_KEY) === 'glory' ? 'glory' : 'player'
  } catch {
    return 'player'
  }
}

/** The empires of this Harvest, grouped by player or in one ranking by glory. */
function EmpiresTab({ t, d, event }: { t: Table; d: HarvestData; event: ChronicleEvent }) {
  const [order, setOrderState] = useState<EmpireOrder>(savedOrder)
  const setOrder = (o: EmpireOrder) => {
    setOrderState(o)
    try {
      localStorage.setItem(ORDER_KEY, o)
    } catch {
      // private mode: the order just isn't remembered
    }
  }
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-1" role="group" aria-label="Order">
        {(
          [
            ['player', 'By player'],
            ['glory', 'By glory'],
          ] as const
        ).map(([o, label]) => (
          <button key={o} type="button" data-key-role="info" aria-pressed={order === o} onClick={() => setOrder(o)} className={`rounded border px-2 py-0.5 ${order === o ? 'border-amber-600 bg-amber-950/50 text-amber-200' : 'border-neutral-700 text-neutral-400 hover:bg-neutral-800'}`}>
            {label}
          </button>
        ))}
      </div>
      {order === 'glory' ? <EmpiresRanked t={t} d={d} event={event} /> : <EmpiresByPlayer t={t} d={d} event={event} />}
    </div>
  )
}

/** Every player's empires in one table, the most glory first. Glory bought counts for the empire that paid; what no empire is recorded for is listed at the foot. */
function EmpiresRanked({ t, d, event }: { t: Table; d: HarvestData; event: ChronicleEvent }) {
  const { rows, unattributed } = rankedWithBought(t, event)
  return (
    <table className="w-full max-w-md table-fixed border-collapse bg-neutral-900/60 tabular-nums" aria-label="Empires by glory">
      <HarvestColumns />
      {rows.map((e) => (
        <EmpireRows key={e.empireId} t={t} d={d} e={e} ranked bought={e.bought} />
      ))}
      {unattributed.length > 0 && (
        <tbody aria-label="Bought glory">
          <tr className="bg-neutral-800/80">
            <th scope="rowgroup" colSpan={5} className="px-2 py-1 text-left font-semibold text-neutral-50">
              Bought glory <span className="font-normal text-neutral-400">(not ranked)</span>
            </th>
          </tr>
          {unattributed.map((x, i) => (
            <tr key={i} className="text-neutral-100">
              <th scope="row" colSpan={4} className="py-0.5 pr-1 pl-2 text-left font-normal">
                <span className="flex items-baseline gap-1.5">
                  <Dot t={t} p={x.player} />
                  <span className="shrink-0">{t.name(x.player)}</span>
                  <PaidBy t={t} x={x} />
                </span>
              </th>
              <td className={`py-0.5 pr-1.5 pl-1 text-right font-semibold ${gloryClass(x)}`}>{signed(x.glory)}</td>
            </tr>
          ))}
        </tbody>
      )}
    </table>
  )
}

/**
 * A card per player, the most glory first, side by side when there's room. In it one
 * table, so the figures line up from empire to empire: a band per empire with its
 * total (most first), under it what it scored, then dimmed what it missed (Lior,
 * 23 Dec 2026: "make it easier to read and parse").
 */
function EmpiresByPlayer({ t, d, event }: { t: Table; d: HarvestData; event: ChronicleEvent }) {
  const perPlayer = d.perPlayer ?? {}
  const empires = empiresByGlory(t, d)
  const buys = purchases(t, event)
  const players = playersOf(t, d).sort((a, b) => (perPlayer[b] ?? 0) - (perPlayer[a] ?? 0))
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,19rem),28rem))] items-start gap-3">
      {players.map((p) => {
        const seat = t.players.find((x) => x.id === p)
        const mine = empires.filter((e) => e.owner === p)
        const bought = d.bought?.[p] ?? 0
        const paid = buys.filter((x) => x.player === p)
        const total = perPlayer[p] ?? 0
        const harvest = total - bought
        const applied = d.applied?.[p]
        return (
          <section key={p} className="overflow-hidden rounded border border-neutral-800 bg-neutral-900/60" style={{ borderLeftColor: seat?.color ?? '#888', borderLeftWidth: 3 }} aria-label={`${t.name(p)}’s empires`}>
            <div className="flex flex-wrap items-baseline gap-x-2 px-2 py-1.5" aria-label={`${t.name(p)} harvest total`}>
              <strong className="text-sm text-neutral-50">{t.name(p)}</strong>
              <span className="ml-auto text-neutral-400">
                {bought ? `bought ${bought} + harvest ${signed(harvest)} = ` : ''}
                <strong className={`text-sm ${total < 0 ? 'text-rose-400' : 'text-amber-200'}`}>{signed(total)}</strong> glory
              </span>
              {applied !== undefined && applied !== total && <span className="w-full text-[11px] text-amber-300">Gained {signed(applied)} (0 glory or an empty bank is the limit).</span>}
            </div>
            {(mine.length > 0 || bought > 0) && (
              <table className="w-full table-fixed border-collapse tabular-nums">
                <HarvestColumns />
                {mine.map((e) => (
                  <EmpireRows key={e.empireId} t={t} d={d} e={e} />
                ))}
                {bought > 0 && (
                  <tbody aria-label={`${t.name(p)} bought glory`}>
                    <tr className="bg-neutral-800/80">
                      <th scope="rowgroup" colSpan={4} className="px-2 py-1 text-left font-semibold text-neutral-50">
                        Bought glory
                      </th>
                      <td className={`py-1 pr-1.5 pl-1 text-right text-sm font-bold ${gloryClass({ glory: bought })}`}>{signed(bought)}</td>
                    </tr>
                    {paid.map((x, i) => (
                      <tr key={i} className="text-neutral-100">
                        <th scope="row" colSpan={4} className="py-0.5 pr-1 pl-2 text-left font-normal">
                          <PaidBy t={t} x={x} />
                        </th>
                        <td className={`py-0.5 pr-1.5 pl-1 text-right font-semibold ${gloryClass(x)}`}>{signed(x.glory)}</td>
                      </tr>
                    ))}
                  </tbody>
                )}
              </table>
            )}
          </section>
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
          <section key={c.what} className="rounded border border-neutral-800 bg-neutral-900/60 p-1.5" aria-label={`Category ${harvestLabel(t, c.what)}`}>
            <h4 className="mb-1 font-semibold text-neutral-50">{harvestLabel(t, c.what)}</h4>
            <ol className="flex flex-col gap-1">
              {placed.map((x, i) => {
                const line = scorers.find((l) => l.empireId === x.empireId)
                const next = placed[i + 1]
                const tie = next ? tieBreak(x, next) : null
                return (
                  <li
                    key={x.empireId}
                    aria-label={`${t.empireName(x.empireId)} in ${harvestLabel(t, c.what)}`}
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
              <p className="mt-1 flex flex-wrap items-baseline gap-x-1.5 text-[11px] text-neutral-500" aria-label={`At 0 in ${harvestLabel(t, c.what)}`}>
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
    </div>
  )
}

/** The full report's tabs, in order: a later view (trends over the turns…) is one more entry. */
export const HARVEST_TABS: { id: string; label: string; render: (t: Table, d: HarvestData, event: ChronicleEvent) => ReactNode }[] = [
  { id: 'standings', label: 'Standings', render: (t, d) => <StandingsTab t={t} d={d} /> },
  { id: 'empires', label: 'Empires', render: (t, d, event) => <EmpiresTab t={t} d={d} event={event} /> },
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
            {current.render(t, d, event)}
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
  const buys = purchases(t, event)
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
              {s.bought !== 0 && <span className="shrink-0 text-neutral-300">bought {signed(s.bought)}</span>}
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
                  <div className="truncate pl-8 text-[11px] text-neutral-500" title={whyText(t, e.scored)}>
                    {whyText(t, e.scored) || 'nothing scored'}
                  </div>
                </li>
              )
            })}
          </ol>
        </div>
      )}
      {buys.length > 0 && (
        <div>
          <h4 className="mt-1 mb-0.5 text-[10px] text-neutral-500 uppercase">Bought glory</h4>
          <ul className="flex flex-col gap-0.5" aria-label="Bought glory">
            {buys.map((x, i) => (
              <li key={i} className={`flex items-baseline gap-1.5 rounded px-1 py-px ${x.player === t.me ? 'bg-neutral-800/70' : ''}`}>
                <Dot t={t} p={x.player} />
                <span className="shrink-0 text-neutral-200">{t.name(x.player)}</span>
                <span className="min-w-0 flex-1 text-neutral-400">
                  <PaidBy t={t} x={x} />
                </span>
                <strong className={`w-8 shrink-0 text-right tabular-nums ${gloryClass(x)}`}>{signed(x.glory)}</strong>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}

/** The Harvest panel: the latest Harvest's full report, ◀ ▶ for earlier ones (back to the latest when a new one comes). It replaced the Orders' "Report" button (Lior, 20 Dec 2026). */
export function HarvestPanel({ t }: { t: Table }) {
  const events = harvestEvents(t.g)
  const last = events.at(-1)?.seq ?? null
  const [pick, setPick] = useState<{ last: number | null; at: number } | null>(null)
  if (!events.length) return <p className="text-xs text-neutral-400">No Harvest yet: glory is scored at the end of each turn.</p>
  const at = pick && pick.last === last ? pick.at : events.length - 1
  const i = Math.min(Math.max(at, 0), events.length - 1)
  const btn = 'rounded border border-neutral-700 px-2 py-0.5 text-xs text-neutral-200 hover:bg-neutral-800 disabled:opacity-40'
  return (
    <div className="flex flex-col gap-1.5" data-key-role="info">
      {events.length > 1 && (
        <div className="flex items-center gap-1">
          <button type="button" className={btn} disabled={i <= 0} onClick={() => setPick({ last, at: i - 1 })} aria-label="Earlier harvest">
            ◀
          </button>
          <button type="button" className={btn} disabled={i >= events.length - 1} onClick={() => setPick({ last, at: i + 1 })} aria-label="Later harvest">
            ▶
          </button>
          <span className="ml-1 text-xs text-neutral-500">
            {i + 1} of {events.length}
          </span>
        </div>
      )}
      <HarvestReport key={events[i].seq} t={t} event={events[i]} />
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
