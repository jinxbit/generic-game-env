// The Empires dock: every player with their empires. Your own empires are
// cards — name in its counter colour, age and level, trade value (the card's own,
// then the modified one when anything changes it), the treasury (the
// biggest number) with its income under it (income, upkeep and what the next
// Production nets, the line-by-line breakdown in the empire tooltip; on a
// phone the net beside the treasury), whether it is Barbarian and what it can't build
// (../Limits.tsx), whether its units cost half and why (./HalfPrice.tsx), its ambitions (what it scores glory for, ../Ambitions.tsx;
// before them its place among the empires on the map by glory income, what a Harvest now would pay;
// hovering one shows how its category stands now, as a Harvest now would score it, ./AmbitionTip.tsx; a wonder's or Heimat's additions and its religion's extra glory are marked ✚), religion and government, and the action marker on it
// (its face, or "used as …"); the empire acting right now is lit; an empire in a
// Dark age carries a ☾ tag, its title saying what it does (no line on the card: the tag
// is enough; the tooltip spells it out, ../DarkAge.tsx). While you
// plan, your cards show the empire as the plan leaves it (treasury, level,
// areas, leaders), the figures it changes marked. Other
// players are folded to one line (glory, cards, empires) and open on a click.
// The current empire (on a phone too) — the one acting right now, else the one
// highlighted while you place markers, else your own first empire — is pinned as a full card at the top of the dock (its player
// block keeps a one-line pointer to it), and the dock scrolls back up whenever
// the current empire changes, so it is always in view without unfolding a
// player or scrolling. In hotseat that is the empire acting, whoever's seat.
// On a phone (`compact`) each card is one dense row of name, figures and
// treasury, its ambitions and marker under it, and the rest behind "More"
// (unfolded for your own empires in this dock; folded on the highlighted
// empire's card while actions are chosen, ./Orders.tsx, Lior, 25 Dec 2026).
// Every card shows its leaders against its Leader number, each leader on the
// map with its types, and the named leaders it could still raise (with their
// abilities); then its artefacts, those from the Progress track included
// (./ArtefactLine.tsx; Lior, 21 and 25 Dec 2026). Its name
// glides the map to the capital, "History" beside it follows the empire through
// the past (./historyLink.tsx; Lior, 28 Dec 2026), and its "Areas" list to any area it holds,
// each row with what the area pays at Production, its leaders' types and its
// artefacts by name (Lior, 21 Dec 2026; hovering a row lights the area and
// shows its hover card). Collapsed, the dock is a
// strip of colour chips (EmpireChips) — a click goes to that capital. A
// right-click on a card or chip centres the map on the empire's oldest area
// (oldestArea); hovering a name or chip shows the empire tooltip
// (./EmpireTip.tsx), and a player's name the player tooltip (./PlayerTip.tsx).
// Under the areas, folded: the income and spending expected at the next
// Production, line by line (IncomeSpending; Lior, 24 Dec 2026), each area with
// what makes up its income, the ones that pay nothing too (27 Dec 2026).
// At the foot of every card (on a phone, under "More"): the rest of its card
// as printed — number, value, ages, starting money, start areas, named
// leaders, its artefact and its event (./EmpireCardDetails.tsx), folded under
// its first line until clicked. The card's artefact sits only there, not
// above (Lior, 21 Dec 2026).

import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { ARTEFACT_BY_ID } from '../../data/artefacts.ts'
import { cardById } from '../../data/cards/index.ts'
import { ageOf } from '../../data/progress.ts'
import { leaderOutlook } from '../../engine/civilise.ts'
import { areasOf, governmentOf, religionsOf, startsOf } from '../../engine/query.ts'
import { tradeValue } from '../../engine/trade.ts'
import { candidates } from '../../engine/turn.ts'
import { ambitionExtras, ambitionStandings, gloryCategoriesOf, gloryCategorySources, gloryIncomePlaces, ordinal } from '../../engine/harvest.ts'
import { Ambitions, immediateAmbitions } from '../Ambitions.tsx'
import { LimitsLine, empireLimits } from '../Limits.tsx'
import { LeaderChip, LeaderTags, leaderTypesText } from '../LeaderTags.tsx'
import { areaHover } from './areaHover.ts'
import { HighlightAreas } from './AreaList.tsx'
import { empireHover } from './EmpireTip.tsx'
import { ambitionHover, extraHover } from './AmbitionTip.tsx'
import { PlayerHover } from './PlayerTip.tsx'
import type { Ctx } from '../../engine/context.ts'
import type { Empire, EmpireId, PlayerId } from '../../types.ts'
import { unitColour } from '../Board.tsx'
import { SpecialText, specialsRules } from '../SpecialText.tsx'
import { listDiff } from './planDiff.ts'
import { DarkAgeBadge, darkAgeOf } from '../DarkAge.tsx'
import { areaPays, productionOutlook } from '../../engine/production.ts'
import { ProductionLines, productionTitle } from './ProductionTip.tsx'
import { EmpireCardDetails } from './EmpireCardDetails.tsx'
import { ArtefactBadge } from '../ArtefactBadge.tsx'
import { stepEmpire } from '../landNow.ts'
import { ArtefactLine } from './ArtefactLine.tsx'
import { EliteComingLine, EliteFigure } from './EliteComing.tsx'
import { HalfPriceLine } from './HalfPrice.tsx'
import { HistoryButton } from './historyLink.tsx'
import type { Table } from './context.ts'
import { swatch } from '../counterStripes.tsx'

/** The empire the step is about (building, moving, trading…), if any. */
export const actingEmpire = (t: Table): EmpireId | null => stepEmpire(t.g)

/** The player to show as active: the one whose step it is, unless the game waits for others (a card window); of several, you first. */
export function activePlayer(t: Table): string | null {
  const waiting = t.state.pendingPlayerIds
  const s = t.g.step
  if ('player' in s && typeof s.player === 'string' && waiting.includes(s.player)) return s.player
  if (t.me && waiting.includes(t.me)) return t.me
  return waiting[0] ?? null
}

/**
 * While you place markers, or are asked whether to flip one: the empire whose
 * row is highlighted — the one you clicked, else the top one (markerRows, in
 * the order ./Orders.tsx lists them).
 */
export function markerEmpire(t: Table): EmpireId | null {
  const rows = markerRows(t)
  return rows.find((id) => id === t.markerFocus) ?? rows[0] ?? null
}

/**
 * The empire rows the viewer picks among right now, top first: placing
 * markers, every empire of theirs; asked whether to flip a marker for an
 * action, the empires whose marker could take it (./Orders.tsx FlipFlow).
 */
export function markerRows(t: Table): EmpireId[] {
  const s = t.g.step
  if (!t.me) return []
  if (s.kind === 'markers') return s.waiting.includes(t.me) ? Object.values(t.g.empires).filter((e) => e.owner === t.me).map((e) => e.id) : []
  if (s.kind === 'flip' && s.player === t.me) return candidates(t.ctx, t.me, s.action).flatMap((m) => (m.empireId && t.g.empires[m.empireId] ? [m.empireId] : []))
  return []
}

/** The empire the map turns to and the dock pins: the one acting, else the one highlighted while placing markers. */
export function focusEmpire(t: Table): EmpireId | null {
  const acting = actingEmpire(t)
  if (acting && t.g.empires[acting]) return acting
  return markerEmpire(t)
}

/** The empire the desktop dock pins at its top: the one acting or highlighted (focusEmpire), else the viewer's first empire. */
export function currentEmpire(t: Table): EmpireId | null {
  const focus = focusEmpire(t)
  if (focus) return focus
  if (!t.me) return null
  return Object.values(t.g.empires).find((e) => e.owner === t.me)?.id ?? null
}

const FACE_LETTER: Record<string, string> = { start: 'S', production: 'P', trade: 'T', manoeuvre: 'M', destiny: 'D', civilise: 'C', discard: 'X', wild: 'W' }

function markerText(t: Table, e: Empire): string {
  const m = t.g.markers.find((x) => x.empireId === e.id)
  if (!m) return 'no marker'
  if (m.flipped) return m.usedAs ? `used: ${m.usedAs}` : 'used'
  // Secret until flipped, also at a shared table, whose state isn't redacted.
  if (m.hidden || m.owner !== t.me) return 'marker placed'
  return `marker ${FACE_LETTER[m.face] ?? m.face} · ${m.face}`
}

/**
 * The area the empire has held longest, as far as the game records it: the
 * state keeps who holds an area, not since when, so this is its homeland if it
 * still holds it, else the first of its start areas it still holds, else the
 * first area it holds. A right-click on its card or chip centres the map here.
 */
export function oldestArea(t: Table, e: Empire): string | null {
  const held = new Set(areasOf(t.viewCtx, e.id))
  if (e.homeland && held.has(e.homeland)) return e.homeland
  return startsOf(e).find((a) => held.has(a)) ?? [...held][0] ?? null
}

/**
 * One area to aim at for an empire: its homeland, else its capital, else its
 * oldest area (the fallback of empireFocusAreas, for an empire holding nothing).
 */
export function turnFocusArea(t: Table, e: Empire): string | null {
  return e.homeland ?? e.capital ?? oldestArea(t, e)
}

/** What the map fits when it turns to an empire: every area it holds, else where turnFocusArea points. */
export function empireFocusAreas(t: Table, e: Empire): string[] {
  const held = areasOf(t.viewCtx, e.id)
  if (held.length) return held
  const one = turnFocusArea(t, e)
  return one ? [one] : []
}

/** Right-click: centre the map on the empire's oldest area (the browser's menu stays shut). */
function centreOnOldest(t: Table, e: Empire) {
  return (ev: MouseEvent) => {
    ev.preventDefault()
    const a = oldestArea(t, e)
    if (a) t.centre(a)
  }
}

/** Where "go to this empire" glides: its capital, else the first area it holds. */
export function homeArea(t: Table, e: Empire): string | null {
  return e.capital ?? areasOf(t.viewCtx, e.id)[0] ?? null
}

/** Leaders against the Leader number, and the named leaders still to raise. */
function LeaderLine({ t, e }: { t: Table; e: Empire }) {
  const o = leaderOutlook(t.viewCtx, e)
  const full = o.have >= o.number
  // The leaders on the map, each with its types (Lior, 21 Dec 2026).
  const onMap = Object.values(t.view.leaders).filter((l) => l.empireId === e.id)
  if (!o.named.length && !o.have && !o.number) return null
  return (
    <div className="mt-1 text-[11px] text-neutral-300">
      <span title={`Leader number ${o.number}: ${o.have} on the map`}>
        ♛ {o.have}/{o.number} leader{o.number === 1 ? '' : 's'}
        {!full && !o.named.length ? <span className="text-neutral-500"> · room for {o.number - o.have}</span> : null}
      </span>
      {onMap.length > 0 && (
        <span aria-label="Leaders on the map">
          {': '}
          {onMap.map((l) => (
            <span key={l.id} className="mr-1.5 inline-flex items-center gap-1 whitespace-nowrap" title={`${l.named ? l.name : 'Leader'} in ${t.areaName(l.area)}: ${leaderTypesText(l.types)}`}>
              <LeaderChip named={l.named} types={l.types} name={l.name} />
              {l.named && <span>{l.name}</span>}
              <LeaderTags types={l.types} full />
            </span>
          ))}
        </span>
      )}
      {o.named.length > 0 && (
        <span className={full ? 'opacity-50' : ''} title={full ? 'No room under the Leader number' : 'Named leaders this empire can still raise in Civilise'}>
          {' · '}
          <span className="rounded bg-amber-700/70 px-1 font-semibold text-amber-50">{o.named.length} to raise</span>{' '}
          {o.named.map((l) => (
            <span key={l.name} className="mr-1 whitespace-nowrap" title={leaderTypesText(l.types)}>
              <LeaderChip named types={l.types} name={l.name} /> {l.name} <LeaderTags types={l.types} full />
            </span>
          ))}
        </span>
      )}
    </div>
  )
}

/**
 * The trade value: the empire card's own number (by age where printed so, or
 * the inherited one), and when anything changes it, the modified value after
 * an arrow, green when higher and red when lower (Lior, 21 Dec 2026). Its
 * title lists what changes it.
 */
function TradeFigure({ t, e, prefix = '' }: { t: Table; e: Empire; prefix?: string }) {
  const { total, parts } = tradeValue(t.viewCtx, e)
  const printed = parts[0]?.amount ?? total
  const title = [`${parts[0]?.label ?? 'Empire card'}: ${printed}`, ...parts.slice(1).map((p) => `${p.label}: ${p.amount > 0 ? '+' : ''}${p.amount}`), ...(parts.length > 1 ? [`Trade value: ${total}`] : [])].join('\n')
  if (total === printed) {
    return (
      <span className="font-semibold text-sky-300 tabular-nums" title={title} data-trade-printed={printed} data-trade-value={total}>
        {prefix}
        {total}
      </span>
    )
  }
  return (
    <span className="tabular-nums" title={title} data-trade-printed={printed} data-trade-value={total}>
      <span className="text-sky-300/60">
        {prefix}
        {printed}
      </span>
      <span className="text-neutral-500">→</span>
      <strong className={total > printed ? 'text-emerald-300' : 'text-rose-300'}>{total}</strong>
    </span>
  )
}

/** The empire's areas, each a row that glides the map there (hover: lit, with its hover card). */
function AreaList({ t, e, unfolded = false }: { t: Table; e: Empire; unfolded?: boolean }) {
  const [open, setOpen] = useState(unfolded)
  const areas = areasOf(t.viewCtx, e.id)
  if (!areas.length) return null
  return (
    <div className="mt-1">
      <div className="flex items-center gap-2">
        <button type="button" className="text-[11px] text-neutral-400 hover:text-neutral-200" onClick={() => setOpen(!open)} aria-expanded={open}>
          {open ? '▾' : '▸'} Areas ({areas.length})
        </button>
        {open && <HighlightAreas t={t} areas={areas} of={`areas of the ${e.name}`} />}
      </div>
      {open && (
        <ul className="mt-0.5 flex flex-col text-[11px]">
          {areas.map((a) => {
            const st = t.view.areas[a]
            const units = Object.values(t.view.units).filter((u) => u.area === a && u.empireId === e.id).length
            const leaders = Object.values(t.view.leaders).filter((l) => l.area === a && l.empireId === e.id)
            // What it pays at Production, from the real state like the area's hover card (./HoverCard.tsx).
            const pays = areaPays(t.ctx, a)
            const arts = st?.artefacts ?? []
            return (
              <li key={a}>
                <button
                  type="button"
                  className="flex w-full flex-col rounded px-1 py-0.5 text-left hover:bg-neutral-800"
                  {...areaHover(t, a)}
                  onClick={() => t.goTo(a)}
                >
                  <span className="flex w-full items-center gap-1.5">
                    <span className="truncate text-neutral-200">{t.areaName(a)}</span>
                    <span className="ml-auto flex shrink-0 gap-1 text-neutral-400">
                      {st?.capitalOf === e.id && <span title="Capital">★</span>}
                      {st && st.city > 0 && <span title={`City ${st.city}`}>C{st.city}</span>}
                      {st?.fort && <span title="Fort">▣</span>}
                      {st?.disordered && <span className="text-rose-300" title="Disordered">⚠</span>}
                      {units > 0 && <span title={e.owner === t.me ? 'Your units' : 'Stack height'}>{units}▮</span>}
                      {pays && pays.empireId === e.id && <span className={`tabular-nums ${pays.value > 0 ? 'text-amber-300' : 'text-neutral-500'}`} title={`Income: what it pays at Production${pays.temple ? ', halved by its temple' : ''}`}>${pays.value}</span>}
                    </span>
                  </span>
                  {(leaders.length > 0 || arts.length > 0) && (
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 pl-2 text-neutral-400">
                      {leaders.map((l) => (
                        <span key={l.id} className="inline-flex items-center gap-1 whitespace-nowrap" title={`${l.named ? l.name : 'Leader'}: ${leaderTypesText(l.types)}`}>
                          <LeaderChip named={l.named} types={l.types} name={l.name} />
                          {l.named && <span className="text-neutral-300">{l.name}</span>}
                          <LeaderTags types={l.types} full />
                        </span>
                      ))}
                      {arts.map((x, i) => (
                        <span key={`${x.id}-${i}`} className="inline-flex items-center gap-1">
                          <ArtefactBadge id={x.id} />
                          {x.empireId !== e.id && <span className="text-neutral-500">({t.empireName(x.empireId)})</span>}
                        </span>
                      ))}
                    </span>
                  )}
                </button>
              </li>
            )
          })}
        </ul>
      )}

    </div>
  )
}

/**
 * The empire's income at the next Production: on a desktop card "income +$N"
 * and any upkeep (units, tithes) as "−$M" — the dock is narrow; on a phone
 * row only what it nets (income less upkeep), coloured. The title has the
 * whole line (./ProductionTip.tsx productionTitle); hovering it (a long press on a phone) opens the empire
 * tooltip, which lists the income line by line. Read from the plan's preview,
 * like the treasury beside it.
 */
function Income({ t, e, compact = false }: { t: Table; e: Empire; compact?: boolean }) {
  const o = productionOutlook(t.viewCtx, e)
  const net = o.remaining - o.money
  const tone = o.remaining < 0 ? 'text-rose-400' : net >= 0 ? 'text-emerald-300' : 'text-rose-300'
  const text = net < 0 ? `−$${-net}` : `+$${net}`
  const title = productionTitle(t.viewCtx, e)
  if (compact)
    return (
      <span {...empireHover(t, e.id)} className={`shrink-0 cursor-help text-[10px] tabular-nums ${tone}`} title={title} aria-label={`Next Production: ${title}`}>
        {text}
      </span>
    )
  return (
    <div {...empireHover(t, e.id)} className="mt-0.5 cursor-help text-[10px] whitespace-nowrap text-neutral-500 tabular-nums" title={title}>
      income <span className="text-emerald-300">+${o.income.total}</span>
      {o.upkeep > 0 && <span className="text-rose-300"> −${o.upkeep}</span>}
    </div>
  )
}

/**
 * What the empire would earn and spend at its next Production, line by line
 * (Lior, 24 Dec 2026: "just the expected current income with breakdown"): the
 * same lines as its tooltip (./ProductionTip.tsx), folded until clicked, and
 * like the income above them read from the plan's preview.
 */
function IncomeSpending({ t, e, unfolded = false }: { t: Table; e: Empire; unfolded?: boolean }) {
  const [open, setOpen] = useState(unfolded)
  return (
    <div className="mt-1 text-[11px]">
      <button type="button" className="text-neutral-400 hover:text-neutral-200" onClick={() => setOpen(!open)} aria-expanded={open}>
        {open ? '▾' : '▸'} Income and spending
      </button>
      {open && (
        <div className="mt-0.5 pl-1 tabular-nums" role="group" aria-label={`Income and spending of ${e.name}`}>
          <ProductionLines t={t} ctx={t.viewCtx} e={e} detail />
        </div>
      )}
    </div>
  )
}

/**
 * An empire's ambitions as a Harvest now would score them, kept per game state and empire: scoring them walks the whole
 * map for every category, and the empire cards re-render on every click and tab change while the game stands still.
 */
const ambitionCache = new WeakMap<Ctx, WeakMap<Empire, { cats: ReturnType<typeof gloryCategoriesOf>; standings: ReturnType<typeof ambitionStandings>; sources: ReturnType<typeof gloryCategorySources>; extras: ReturnType<typeof ambitionExtras> }>>()
function ambitionsOf(ctx: Ctx, e: Empire) {
  let byEmpire = ambitionCache.get(ctx)
  if (!byEmpire) ambitionCache.set(ctx, (byEmpire = new WeakMap()))
  let got = byEmpire.get(e)
  if (!got) byEmpire.set(e, (got = { cats: gloryCategoriesOf(ctx, e), standings: ambitionStandings(ctx, e), sources: gloryCategorySources(ctx, e), extras: ambitionExtras(ctx, e) }))
  return got
}

const placesCache = new WeakMap<Ctx, ReturnType<typeof gloryIncomePlaces>>()

/** "3rd of 9 in glory": the empire's place by its glory income, what a Harvest now would pay it (gloryIncomePlaces, like its chips); its title ranks them all. */
function GloryRank({ t, id }: { t: Table; id: EmpireId }) {
  let places = placesCache.get(t.viewCtx)
  if (!places) placesCache.set(t.viewCtx, (places = gloryIncomePlaces(t.viewCtx)))
  const p = places.get(id)
  if (!p) return null
  const all = [...places].sort((a, b) => a[1].rank - b[1].rank).map(([x, q]) => `${ordinal(q.rank)} ${t.empireName(x)} ${q.income < 0 ? '−' : '+'}${Math.abs(q.income)}`)
  return (
    <span className="cursor-help font-semibold text-amber-200 tabular-nums" data-glory-rank title={`If Harvest came now:\n${all.join('\n')}`}>
      {ordinal(p.rank)} of {p.of} in glory
    </span>
  )
}

/**
 * The foot of an empire's card in the full-screen preview: its marker, and a
 * press anywhere along it unfolds the empire's details (Lior, 26 Dec 2026). The
 * whole width, and tall for a finger: a miss would close the preview.
 */
function DetailsRow({ e, marker, open, toggle, className }: { e: Empire; marker: string; open: boolean; toggle: () => void; className: string }) {
  return (
    <button type="button" className={`flex w-full items-center gap-2 rounded bg-neutral-800/70 px-1.5 py-1 text-left text-neutral-400 hover:bg-neutral-800 pointer-coarse:py-2 ${className}`} onClick={toggle} aria-expanded={open} aria-label={`Details of ${e.name}`}>
      <span className="shrink-0 font-semibold text-neutral-200">{open ? '▾ Details' : '▸ Details'}</span>
      <span className="ml-auto truncate">{marker}</span>
    </button>
  )
}

/** An empire card: `e` as the plan being made leaves it, `was` as it is (what changed is marked). `folded`: a compact card starts with "More" closed, your own empire's too. `still`: in the full-screen preview, where one press on its Details row shows all that is folded. */
export function EmpireCard({ t, e, was, acting, compact = false, folded = false, still = false }: { t: Table; e: Empire; was: Empire; acting: boolean; compact?: boolean; folded?: boolean; still?: boolean }) {
  // Your own empires open with their details (Lior, 13 Dec 2026), unless `folded`; the others folded.
  const [more, setMore] = useState(() => !folded && Boolean(t.me) && e.owner === t.me)
  // Religions and government, as the plan leaves them: kept, taken up, discarded.
  const onCard = (x: Empire) => [...religionsOf(x), ...(governmentOf(x) ? [governmentOf(x)!] : [])] as string[]
  const card = listDiff(onCard(was), onCard(e))
  const cardName = (x: string) => ARTEFACT_BY_ID[x]?.name ?? x[0].toUpperCase() + x.slice(1)
  const home = homeArea(t, e)
  const dark = darkAgeOf(t.viewCtx, e)
  if (compact) {
    // A phone: name, figures and treasury on one row, the ambitions under it, the rest folded behind "More".
    const ageText = ageOf(was.level) !== ageOf(e.level) ? `${ageOf(was.level)}→${ageOf(e.level)}` : ageOf(e.level)
    const levelText = was.level !== e.level ? `${was.level}→${e.level}` : e.level
    return (
      <div className={`rounded border px-1.5 py-1 ${acting ? 'border-amber-400 bg-amber-950/40' : 'border-neutral-800 bg-neutral-900'}`}>
        <div className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 shrink-0 rounded-sm ring-1 ring-black/40" style={{ background: swatch(unitColour(e.counterSet)) }} />
          <button type="button" {...empireHover(t, e.id)} className="min-w-0 truncate text-left text-xs font-bold text-neutral-100" disabled={!home} onClick={() => home && t.goTo(home)} title={home ? `Go to ${t.areaName(home)}` : undefined}>
            {e.name}
          </button>
          <DarkAgeBadge dark={dark} className="text-[9px]" />
          {acting && <span className="shrink-0 rounded bg-amber-600 px-1 text-[9px] font-semibold text-white">acting</span>}
          <span className="ml-auto shrink-0 text-[10px] text-neutral-400 tabular-nums">
            A{ageText} · L{levelText} · <TradeFigure t={t} e={e} prefix="T" />
            <EliteFigure g={t.g} e={e} short />
          </span>
          <span className="shrink-0 text-sm font-bold text-amber-300 tabular-nums">
            {was.money !== e.money && <span className="mr-0.5 text-[10px] font-normal text-neutral-500 line-through">${was.money}</span>}${e.money}
          </span>
          <Income t={t} e={e} compact />
        </div>
        <div className="mt-0.5 text-[10px] leading-tight">
          <Ambitions lead={<GloryRank t={t} id={e.id} />} {...ambitionsOf(t.viewCtx, e)} immediate={immediateAmbitions(cardById(e.cardId))} map={t.view.map} ownReligion={religionsOf(e)[0]} hover={(c) => ambitionHover(t, e.id, c)} extraHover={(w) => extraHover(t, e.id, w)} />
        </div>
        <HalfPriceLine t={t} e={e} className="mt-0.5 text-[10px] leading-tight" />
        <EliteComingLine g={t.g} e={e} className="mt-0.5 text-[10px] leading-tight" />
        {still ? (
          <DetailsRow e={e} marker={markerText(t, e)} open={more} toggle={() => setMore(!more)} className="mt-0.5 text-[10px]" />
        ) : (
          <div className="mt-0.5 flex items-center gap-2 text-[10px] text-neutral-500">
            <span>{markerText(t, e)}</span>
            <HistoryButton t={t} empire={e.id} className="ml-auto text-neutral-400">
              History
            </HistoryButton>
            <button type="button" className="text-neutral-400" onClick={() => setMore(!more)} aria-expanded={more}>
              {more ? '▾ Less' : '▸ More'}
            </button>
          </div>
        )}
        {more && (
          <div className="text-[10px]">
            <LimitsLine limits={empireLimits(t.viewCtx, e)} className="mt-0.5" />
            {card.kept.length + card.added.length + card.gone.length > 0 && <div className="mt-0.5 text-neutral-300">{[...card.kept, ...card.added].map(cardName).join(' · ')}{card.gone.length ? <span className="text-neutral-500 line-through"> · {card.gone.map(cardName).join(' · ')}</span> : null}</div>}
            {cardById(e.cardId).empire.specialText && (
              <div className="mt-0.5 leading-snug">
                <SpecialText card={cardById(e.cardId)} on={Boolean(t.g.specials)} rules={specialsRules(t.g)} compact />
              </div>
            )}
            <LeaderLine t={t} e={e} />
            <ArtefactLine t={t} e={e} className="mt-1 text-[11px]" />
            <AreaList t={t} e={e} unfolded={still} />
            <IncomeSpending t={t} e={e} unfolded={still} />
            <EmpireCardDetails t={t} cardId={e.cardId} artefact collapsible unfolded={still} className="mt-1 border-t border-neutral-800 pt-1" />
          </div>
        )}
      </div>
    )
  }
  return (
    <div onContextMenu={centreOnOldest(t, e)} className={`rounded border p-2 ${acting ? 'border-amber-400 bg-amber-950/40 ring-1 ring-amber-400/50' : 'border-neutral-800 bg-neutral-900'}`}>
      <div className="flex items-center gap-2">
        <span className="h-3 w-3 shrink-0 rounded-sm ring-1 ring-black/40" style={{ background: swatch(unitColour(e.counterSet)) }} />
        <button type="button" {...empireHover(t, e.id)} className="min-w-0 truncate text-left text-sm font-bold text-neutral-100 hover:text-amber-200 disabled:hover:text-neutral-100" disabled={!home} onClick={() => home && t.goTo(home)}>
          {e.name}
        </button>
        {home && !still && (
          <button type="button" className="shrink-0 text-xs text-neutral-500 hover:text-amber-200" onClick={() => t.goTo(home)} aria-label={`Go to ${e.name}’s capital`} title={`Go to ${t.areaName(home)}`}>
            ⌖
          </button>
        )}
        {!still && (
          <HistoryButton t={t} empire={e.id} className="shrink-0 text-xs text-neutral-500 underline hover:text-amber-200">
            History
          </HistoryButton>
        )}
        <DarkAgeBadge dark={dark} className="ml-auto" />
        {acting && <span className={`${dark.dark ? '' : 'ml-auto '}rounded bg-amber-600 px-1 text-[10px] font-semibold text-white`}>acting</span>}
      </div>
      <div className="mt-1 flex items-end justify-between gap-2">
        <div className="text-xs text-neutral-400">
          Age <strong className="text-neutral-200">{ageOf(was.level) !== ageOf(e.level) ? `${ageOf(was.level)} → ${ageOf(e.level)}` : ageOf(e.level)}</strong> · Level <strong className="text-neutral-200">{was.level !== e.level ? `${was.level} → ${e.level}` : e.level}</strong>
          <EliteFigure g={t.g} e={e} />
          {' · '}
          {/* The trade value a Trade starts from (engine/trade.ts tradeValue), apart from the card's own; its breakdown is in the empire tooltip. */}
          <span {...empireHover(t, e.id)} className="cursor-help">
            Trade <TradeFigure t={t} e={e} />
          </span>
        </div>
        <div className="text-right leading-none">
          <span className="text-[10px] text-neutral-500 uppercase">Treasury{was.money !== e.money ? ' · planned' : ''}</span>
          <div className="text-xl font-bold text-amber-300">
            {was.money !== e.money && <span className="mr-1 text-sm font-normal text-neutral-500 line-through">${was.money}</span>}${e.money}
          </div>
          <Income t={t} e={e} />
        </div>
      </div>
      <LimitsLine limits={empireLimits(t.viewCtx, e)} className="mt-1 text-[11px]" />
      <HalfPriceLine t={t} e={e} className="mt-1 text-[11px]" />
      <EliteComingLine g={t.g} e={e} className="mt-1 text-[11px]" />
      <div className="mt-1 text-[11px]">
        <Ambitions lead={<GloryRank t={t} id={e.id} />} {...ambitionsOf(t.viewCtx, e)} immediate={immediateAmbitions(cardById(e.cardId))} map={t.view.map} ownReligion={religionsOf(e)[0]} hover={(c) => ambitionHover(t, e.id, c)} extraHover={(w) => extraHover(t, e.id, w)} />
      </div>
      {(card.kept.length + card.added.length + card.gone.length > 0) && (
        <div className="mt-1 text-xs text-neutral-300">
          {card.kept.map(cardName).join(' · ')}
          {card.added.map((x) => (
            <span key={x} className="text-sky-200">
              {' · '}
              {cardName(x)}
              <span className="ml-0.5 rounded bg-sky-900/70 px-1 text-[10px] text-sky-200">planned</span>
            </span>
          ))}
          {card.gone.map((x) => (
            <span key={x}>
              {' · '}
              <span className="text-neutral-500 line-through">{cardName(x)}</span>
              <span className="ml-0.5 rounded bg-sky-900/70 px-1 text-[10px] text-sky-200">discarded (planned)</span>
            </span>
          ))}
        </div>
      )}
      {cardById(e.cardId).empire.specialText && (
        <div className="mt-1 text-[11px] leading-snug">
          <SpecialText card={cardById(e.cardId)} on={Boolean(t.g.specials)} rules={specialsRules(t.g)} compact />
        </div>
      )}
      <LeaderLine t={t} e={e} />
      <ArtefactLine t={t} e={e} className="mt-1 text-[11px]" />
      {still ? (
        <DetailsRow e={e} marker={markerText(t, e)} open={more} toggle={() => setMore(!more)} className="mt-1 text-[11px]" />
      ) : (
        <div className="mt-1 text-[11px] text-neutral-500">{markerText(t, e)}</div>
      )}
      {(!still || more) && (
        <>
          <AreaList t={t} e={e} unfolded={still} />
          <IncomeSpending t={t} e={e} unfolded={still} />
          <EmpireCardDetails t={t} cardId={e.cardId} artefact collapsible unfolded={still} className="mt-1 border-t border-neutral-800 pt-1 text-[11px]" />
        </>
      )}
    </div>
  )
}

function PlayerBlock({ t, p, acting, pinned = null, compact = false, still = false }: { t: Table; p: PlayerId; acting: EmpireId | null; pinned?: EmpireId | null; compact?: boolean; /** Open and only looked at (EmpiresPreview). */ still?: boolean }) {
  const own = p === t.me
  const [open, setOpen] = useState(own || still)
  const pd = t.g.players[p]
  const empires = Object.values(t.g.empires).filter((e) => e.owner === p)
  const seat = t.players.find((x) => x.id === p)
  const loose = t.g.markers.filter((m) => m.owner === p && !m.empireId)
  const isActing = empires.some((e) => e.id === acting)
  return (
    <section className={`rounded border ${t.state.pendingPlayerIds.includes(p) ? 'border-amber-500/70' : 'border-neutral-800'}`}>
      <button type="button" className={`flex w-full items-center gap-2 text-left ${compact ? 'px-1.5 py-1' : 'px-2 py-1.5'}`} onClick={() => setOpen(!open)} aria-expanded={still ? undefined : open}>
        <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: seat?.color ?? '#888' }} />
        <PlayerHover t={t} p={p} className="min-w-0 truncate">
          <strong className={`truncate ${compact ? 'text-xs' : 'text-sm'}`}>{t.name(p)}{own ? ' (you)' : ''}</strong>
        </PlayerHover>
        {t.g.firstPlayer === p && <span title="First player">⚑</span>}
        <span className={`ml-auto shrink-0 text-neutral-400 ${compact ? 'text-[10px]' : 'text-xs'}`}>
          {pd?.glory < 0 ? '?' : pd?.glory} glory · {pd?.hand.length ?? 0} cards · {empires.length} emp.
        </span>
        {!still && <span className="text-xs text-neutral-500">{open ? '▾' : '▸'}</span>}
      </button>
      {!open && isActing && <div className="px-2 pb-1 text-[11px] text-amber-300">acting: {t.empireName(acting!)}</div>}
      {open && (
        <div className={`flex flex-col ${compact ? 'gap-1 px-1 pb-1' : 'gap-1.5 px-2 pb-2'}`}>
          {empires.map((e) =>
            e.id === pinned ? (
              <p key={e.id} className="flex items-center gap-1.5 px-1 text-[11px] text-neutral-500">
                <span className="h-2.5 w-2.5 shrink-0 rounded-sm ring-1 ring-black/40" style={{ background: swatch(unitColour(e.counterSet)) }} />
                {e.name} · pinned at the top
              </p>
            ) : (
              <EmpireCard key={e.id} t={t} e={t.view.empires[e.id] ?? e} was={e} acting={e.id === acting} compact={compact} folded={still} still={still} />
            ),
          )}
          {empires.length === 0 && <p className="text-xs text-neutral-500">No empire in play.</p>}
          {loose.length > 0 && <p className="text-[11px] text-neutral-500">In front: {loose.map((m) => (m.flipped ? `${m.usedAs ?? m.face} (used)` : m.hidden || m.owner !== t.me ? 'hidden' : m.face)).join(', ')}</p>}
        </div>
      )}
    </section>
  )
}

/** `compact`: the phone's panel sheet — each empire a dense card, its details folded behind "More". */
export function EmpiresPanel({ t, compact = false }: { t: Table; compact?: boolean }) {
  const acting = actingEmpire(t)
  const order = [...t.state.turnOrder].sort((a, b) => (a === t.me ? -1 : b === t.me ? 1 : 0))
  // The current empire pinned on top (on a phone too: Lior, 13 Dec 2026); back to the top when it changes.
  const pinned = currentEmpire(t)
  const top = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (pinned) top.current?.scrollIntoView?.({ block: 'nearest' })
  }, [pinned])
  const pinnedEmpire = pinned ? t.g.empires[pinned] : null
  return (
    <div ref={top} className={`flex flex-col text-sm ${compact ? 'gap-1' : 'gap-2'}`}>
      {pinnedEmpire && (
        <section aria-label={`Current empire: ${pinnedEmpire.name}`} className="flex flex-col gap-1">
          {/* `pr-9`, `h-7`: room for the phone panel's pencil (./AheadNote.tsx EmpireNotes), here and over the first player below. */}
          <div className={`flex items-center gap-1.5 px-0.5 text-[10px] tracking-wide text-amber-200/80 uppercase ${compact ? 'h-7 pr-9' : ''}`}>
            <span>{pinned === acting ? 'Acting now' : pinned === markerEmpire(t) ? (t.g.step.kind === 'flip' ? 'Act now?' : 'Choosing its action') : 'Your empire'}</span>
            <span className="ml-auto truncate normal-case text-neutral-400">{t.name(pinnedEmpire.owner)}{pinnedEmpire.owner === t.me ? ' (you)' : ''}</span>
          </div>
          <EmpireCard t={t} e={t.view.empires[pinnedEmpire.id] ?? pinnedEmpire} was={pinnedEmpire} acting={pinned === acting} compact={compact} />
        </section>
      )}
      {order.map((p, i) => (
        <div key={p} className={compact && !pinnedEmpire && i === 0 ? 'pr-9' : 'contents'}>
          <PlayerBlock t={t} p={p} acting={acting} pinned={pinned} compact={compact} />
        </div>
      ))}
      {t.g.fallen.length > 0 && <p className="text-xs text-neutral-500">Fallen: {t.g.fallen.map((e) => e.name).join(', ')}</p>}
    </div>
  )
}

/**
 * Everyone's empires at once, for the panel's preview (./PanelPreview.tsx): each player
 * opened, side by side where there is room. The player whose turn it is comes
 * first (Lior, 26 Dec 2026), then you, then the rest in turn order. Each empire
 * starts folded, with a row that unfolds its details (DetailsRow).
 */
export function EmpiresPreview({ t, compact }: { t: Table; compact: boolean }) {
  const acting = actingEmpire(t)
  const active = activePlayer(t)
  const rank = (p: PlayerId) => (p === active ? 0 : p === t.me ? 1 : 2)
  const order = [...t.state.turnOrder].sort((a, b) => rank(a) - rank(b))
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(20rem,1fr))] items-start gap-2 text-sm">
      {order.map((p) => (
        <PlayerBlock key={p} t={t} p={p} acting={acting} compact={compact} still />
      ))}
    </div>
  )
}

/** The collapsed Empires dock: one chip per empire in its colour, the acting one ringed. */
export function EmpireChips({ t, onOpen }: { t: Table; onOpen: () => void }) {
  const acting = actingEmpire(t)
  return (
    <div className="flex h-full w-full flex-col items-center gap-1.5 py-2">
      {t.state.turnOrder.flatMap((p) =>
        Object.values(t.g.empires)
          .filter((e) => e.owner === p)
          .map((e) => {
            const home = homeArea(t, e)
            const o = leaderOutlook(t.viewCtx, t.view.empires[e.id] ?? e)
            const raise = o.have < o.number ? o.named : []
            return (
              <button
                key={e.id}
                type="button"
                {...empireHover(t, e.id)}
                onContextMenu={centreOnOldest(t, e)}
                onClick={() => home && t.goTo(home)}
                aria-label={`${e.name} (${t.name(p)})${home ? ` — go to ${t.areaName(home)}` : ''}${raise.length ? ` · to raise: ${raise.map((l) => l.name).join(', ')}` : ''}`}
                className={`relative h-4 w-4 rounded-sm ${e.id === acting ? 'ring-2 ring-amber-300' : 'ring-1 ring-black/50'}`}
                style={{ background: swatch(unitColour(e.counterSet)) }}
              >
                {raise.length > 0 && <span className="absolute -top-1 -right-1 h-2 w-2 rounded-full bg-amber-300 ring-1 ring-black/60" />}
              </button>
            )
          }),
      )}
      <button type="button" onClick={onOpen} className="mt-auto text-xs text-neutral-500 hover:text-neutral-200 [writing-mode:vertical-rl]" title="Show the empires">
        Empires ▸
      </button>
    </div>
  )
}
