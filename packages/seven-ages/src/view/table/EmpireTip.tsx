// The empire tooltip: every button or row naming an empire (a trade partner,
// a power's target, the Empires dock's chips and names, a Heresy share…)
// spreads `empireHover(t, id)` on itself, and MapTable shows this card at the
// cursor (../tooltip.tsx: next to the pointer, Shift keeps it shut) — the
// same way ./areaHover.ts does for areas.
//
// The card: who owns the empire, level, age and treasury (and a Dark age, ../DarkAge.tsx), its areas, cities
// and leaders, religion and government, whether it is Barbarian and what it
// can't build (../Limits.tsx), whether its units cost half (./HalfPrice.tsx), its elite markers and one on its way (./EliteComing.tsx), its artefacts, those from the Progress
// track included (./ArtefactLine.tsx), its ambitions (what it scores glory
// for at Harvest, ../Ambitions.tsx), its action token, and its trade value
// with where it comes from (engine/trade.ts tradeValue — the very sum a
// Trade's reveal adds the played cards to, so the two can't disagree). With
// `vs` (a trade partner button) it also compares the two sides' values before
// the cards. Its income, line by line as a Production now would pay it
// (each area, halvings, tithes, upkeep, what is left: ./ProductionTip.tsx
// ProductionLines). At the foot: its owner, as the player tooltip shows them
// (./PlayerTip.tsx). Last, the rest of its card as printed: ages, money,
// start areas, named leaders, special, artefact and event
// (./EmpireCardDetails.tsx).
//
// Only what the viewer may see: the table's game is the redacted one, and
// another player's token is shown face down until it is flipped, even where
// the face is known (hotseat).

import { cardById, hasCard } from '../../data/cards/index.ts'
import { Fragment, type MouseEvent } from 'react'
import { ARTEFACT_BY_ID } from '../../data/artefacts.ts'
import { ageOf } from '../../data/progress.ts'
import { leaderOutlook } from '../../engine/civilise.ts'
import { tradeValue } from '../../engine/trade.ts'
import { ambitionExtras, ambitionStandings, gloryCategoriesOf, gloryCategorySources } from '../../engine/harvest.ts'
import { Ambitions, immediateAmbitions } from '../Ambitions.tsx'
import { LimitsLine, empireLimits } from '../Limits.tsx'
import { areasOf, governmentOf, religionsOf } from '../../engine/query.ts'
import type { ActionMarker, EmpireId, PlayerId } from '../../types.ts'
import { unitColour } from '../Board.tsx'
import { tradePerks } from '../tradePerks.ts'
import { DarkAgeBadge, darkAgeOf } from '../DarkAge.tsx'
import { ArtefactLine } from './ArtefactLine.tsx'
import { ambitionHover, extraHover } from './AmbitionTip.tsx'
import { artefactTitle } from '../ArtefactBadge.tsx'
import type { Table } from './context.ts'
import { EliteComingLine, EliteFigure } from './EliteComing.tsx'
import { HalfPriceLine } from './HalfPrice.tsx'
import { EmpireCardDetails } from './EmpireCardDetails.tsx'
import { PlayerTipBody } from './PlayerTip.tsx'
import { ProductionLines } from './ProductionTip.tsx'
import { swatch } from '../counterStripes.tsx'

export interface EmpirePeek {
  empire: EmpireId
  /** A trade partner button: the empire trading with it, for the comparison. */
  vs?: EmpireId
  x: number
  y: number
  /** The hovered element: the popup closes if it goes away (../tooltip.tsx). */
  anchor?: Element
}

export function empireHover(t: Table, empire: EmpireId | null | undefined, vs?: EmpireId) {
  if (!empire || !t.g.empires[empire]) return {}
  return {
    onMouseMove: (e: MouseEvent) => t.setEmpirePeek({ empire, vs, x: e.clientX, y: e.clientY, anchor: e.currentTarget }),
    onMouseLeave: () => t.setEmpirePeek(null),
    onMouseDown: (e: MouseEvent) => {
      if (e.button === 0) t.setEmpirePeek(null)
    },
  }
}

const ACTION_NAME: Record<string, string> = { start: 'Start', production: 'Production', trade: 'Trade', manoeuvre: 'Manoeuvre', destiny: 'Destiny', civilise: 'Civilise', discard: 'Discard', wild: 'Wild', pass: 'Pass', vote: 'Vote' }
const actionName = (x: string) => ACTION_NAME[x] ?? x

/** The empire's action token as the viewer may know it. */
export function tokenText(m: ActionMarker | undefined, me: PlayerId | null): string {
  if (!m) return 'No action token'
  if (m.flipped) return m.usedAs && m.usedAs !== m.face ? `Action token revealed: ${actionName(m.face)}, used as ${actionName(m.usedAs)}` : `Action token revealed: ${actionName(m.usedAs ?? m.face)}`
  if (m.hidden || m.owner !== me) return 'Action token placed, face down'
  return `Action token placed: ${actionName(m.face)} (only you can see it)`
}

const signed = (n: number) => (n < 0 ? `−${-n}` : `+${n}`)

export function EmpireTipCard({ t, peek }: { t: Table; peek: EmpirePeek }) {
  const g = t.view
  const ctx = t.viewCtx
  const e = g.empires[peek.empire]
  if (!e) return null
  const areas = areasOf(ctx, e.id)
  const cities = areas.filter((a) => g.areas[a]?.city > 0).length
  const leaders = leaderOutlook(ctx, e)
  const cards = [...religionsOf(e), ...(governmentOf(e) ? [governmentOf(e)!] : [])]
  const trade = tradeValue(ctx, e)
  const other = peek.vs ? g.empires[peek.vs] : null
  const otherTrade = other ? tradeValue(ctx, other) : null
  // What it brings beyond that value, as the partner of `vs` (../tradePerks.ts).
  const perks = other ? tradePerks(ctx, e, other) : []
  const dark = darkAgeOf(ctx, e)
  return (
    <div className="flex w-72 flex-col gap-1.5 rounded-lg border border-neutral-700 bg-neutral-950/95 p-2 text-xs text-neutral-200 shadow-xl" role="tooltip" aria-label={`${e.name} empire`}>
      <div className="flex items-center gap-1.5">
        <span className="h-3 w-3 shrink-0 rounded-sm ring-1 ring-black/40" style={{ background: swatch(unitColour(e.counterSet)) }} />
        <strong className="text-sm">{e.name}</strong>
        <span className="ml-auto text-neutral-400">{t.name(e.owner)}</span>
      </div>
      <div className="text-neutral-300">
        Age <strong>{ageOf(e.level)}</strong> · Level <strong>{e.level}</strong> · <strong className="text-amber-300">${e.money}</strong>
        <EliteFigure g={t.g} e={e} />
        <DarkAgeBadge dark={dark} className="ml-1.5" />
      </div>
      {dark.dark && <div className={dark.lifted ? 'text-violet-300/70' : 'text-violet-200'}>{dark.text}</div>}
      <div className="text-neutral-400">
        {areas.length} area{areas.length === 1 ? '' : 's'} · {cities} cit{cities === 1 ? 'y' : 'ies'} · {leaders.have}/{leaders.number} leaders
        {cards.map((x) => <Fragment key={x}> · <span title={artefactTitle(x)}>{ARTEFACT_BY_ID[x]?.name ?? x}</span></Fragment>)}
      </div>
      <LimitsLine limits={empireLimits(ctx, e)} />
      <HalfPriceLine t={t} e={e} />
      <EliteComingLine g={t.g} e={e} />
      <ArtefactLine t={t} e={e} />
      {e.cardId && hasCard(e.cardId) && (
        <div className="border-t border-neutral-800 pt-1">
          <div className="mb-0.5 font-semibold text-amber-200">Ambitions · glory at Harvest</div>
          <Ambitions cats={gloryCategoriesOf(ctx, e)} immediate={immediateAmbitions(cardById(e.cardId))} map={g.map} ownReligion={religionsOf(e)[0]} standings={ambitionStandings(ctx, e)} sources={gloryCategorySources(ctx, e)} extras={ambitionExtras(ctx, e)} hover={(c) => ambitionHover(t, e.id, c)} extraHover={(w) => extraHover(t, e.id, w)} rows />
        </div>
      )}
      <div className="text-neutral-300">{tokenText(g.markers.find((m) => m.empireId === e.id), t.me)}</div>
      {/* Income and where it comes from, as a Production now would pay it (./ProductionTip.tsx, the same lines as the Production card). */}
      <div className="border-t border-neutral-800 pt-1">
        <div className="mb-0.5 font-semibold text-emerald-300">Income · next Production</div>
        <ProductionLines t={t} ctx={ctx} e={e} />
      </div>
      <div className="border-t border-neutral-800 pt-1">
        <div className="flex justify-between font-semibold">
          <span>Trade value</span>
          <span className="text-sky-300">{trade.total}</span>
        </div>
        <ul className="mt-0.5 flex flex-col gap-0.5 text-neutral-400">
          {trade.parts.map((p, i) => (
            <li key={i} className="flex justify-between">
              <span>{p.label}</span>
              <span className={p.amount < 0 ? 'text-rose-300' : ''}>{i === 0 ? p.amount : signed(p.amount)}</span>
            </li>
          ))}
        </ul>
      </div>
      {/* The owner: the player tooltip's lines (./PlayerTip.tsx). */}
      <div className="border-t border-neutral-800 pt-1">
        <PlayerTipBody t={t} p={e.owner} />
      </div>
      {other && otherTrade && (
        <div className="border-t border-neutral-800 pt-1">
          <div className="font-semibold">Before the cards</div>
          <div>
            {other.name} <strong className="text-sky-300">{otherTrade.total}</strong> vs {e.name} <strong className="text-sky-300">{trade.total}</strong>
            <span className={otherTrade.total >= trade.total ? ' text-emerald-300' : ' text-rose-300'}> ({signed(otherTrade.total - trade.total)} for {other.name})</span>
          </div>
          {perks.length > 0 && (
            <>
              <div className="mt-1 font-semibold">{e.name} in this trade</div>
              <ul className="flex flex-col gap-0.5">
                {perks.map((x) => (
                  <li key={`${x.name}|${x.short}`}>
                    <strong className="text-amber-200">{x.name}:</strong> {x.text}
                  </li>
                ))}
              </ul>
            </>
          )}
          <div className="mt-1 font-semibold">Progress level</div>
          <div>
            {other.name} {other.level} vs {e.name} {e.level}:{' '}
            {e.level > other.level
              ? `${e.name} are ${e.level - other.level} ahead — if ${other.name} win, they may advance one level more.`
              : e.level < other.level
                ? `${e.name} are ${other.level - e.level} behind — if they win, they may advance one level more.`
                : 'the same level.'}
          </div>
        </div>
      )}
      {/* The rest of its card, last: printed ages, money, start areas, named leaders, special, artefact and event (./EmpireCardDetails.tsx). */}
      <EmpireCardDetails t={t} cardId={e.cardId} special artefact className="border-t border-neutral-800 pt-1" />
    </div>
  )
}
