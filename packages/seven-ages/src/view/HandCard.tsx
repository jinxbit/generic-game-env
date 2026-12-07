// Your hand, as cards you can read at a glance and open for the full text.
//
// Every card is three things (an empire, an artefact and an event), but the
// question a player asks of a hand most often is "which of these can I start,
// and when?" — so each card leads with its starting age(s) as a coloured
// badge, and says whether it could start right now (and in which age, after
// its set-up offset), using the same `startAge` the rules run. Clicking a
// card opens everything else printed on it (and, on the board, shows its
// start areas on the map); a card with no fixed start area says so.

import { useMemo, useState, type ReactNode } from 'react'
import { ARTEFACT_BY_ID } from '../data/artefacts.ts'
import { cardById } from '../data/cards/index.ts'
import { startAge } from '../engine/start.ts'
import { gameAge } from '../engine/query.ts'
import { contextFor, type GameState } from '../rules.ts'
import type { Card, EmpireSide, GloryCategory, MapData } from '../types.ts'
import { agesText } from './agesText.ts'
import { notesBesidesSpecial, SpecialText } from './SpecialText.tsx'

/** One colour per age, early (earthy) to late (cool), so ages read at a glance. */
const AGE_COLOURS: Record<number, string> = {
  1: 'bg-amber-700 text-amber-50',
  2: 'bg-orange-600 text-orange-50',
  3: 'bg-rose-700 text-rose-50',
  4: 'bg-fuchsia-700 text-fuchsia-50',
  5: 'bg-violet-700 text-violet-50',
  6: 'bg-sky-700 text-sky-50',
  7: 'bg-teal-700 text-teal-50',
}

export function AgeBadge({ ages, large }: { ages: number[]; large?: boolean }) {
  const first = Math.min(...ages)
  const colour = AGE_COLOURS[first] ?? 'bg-neutral-700 text-neutral-100'
  const text = agesText(ages)
  return (
    <span className={`inline-flex shrink-0 flex-col items-center justify-center rounded ${colour} ${large ? 'min-w-14 px-2 py-1' : 'min-w-11 px-1.5 py-0.5'}`} title={`Starts in age ${text}`}>
      <span className="text-[9px] uppercase leading-none tracking-wide opacity-80">{text === 'any' ? 'any' : ages.length > 1 ? 'ages' : 'age'}</span>
      <span className={`font-bold leading-tight ${large ? 'text-lg' : 'text-base'}`}>{text === 'any' ? '1–7' : text}</span>
    </span>
  )
}

const cap = (r: string) => r[0].toUpperCase() + r.slice(1)

function gloryText(x: GloryCategory): string {
  const n = x.n ? ` ×${x.n}` : ''
  switch (x.kind) {
    case 'homeland':
      return 'Homeland'
    case 'resource':
      return cap(x.resource ?? 'resource')
    case 'religion':
      return `${x.religion ? cap(x.religion) : 'Religion'}${n}`
    case 'areas':
      return `${x.region ? cap(x.region) : 'All'}: ${x.areaKind === 'sea' ? 'sea' : x.areaKind === 'all' ? 'all' : 'land'} areas${n}`
    case 'nonEuropean':
      return `Non-European ${x.areaKind === 'sea' ? 'sea' : x.areaKind === 'all' ? '' : 'land '}areas${n}`.replace('  ', ' ')
    case 'landUnits':
      return `Land units${n}`
    default:
      return `${x.kind[0].toUpperCase()}${x.kind.slice(1)}${n}`
  }
}

/** A card with no fixed start area (e.g. Pirate State) keeps its printed start rule in its special text. */
function printedStarts(e: EmpireSide): string | null {
  return /Starts: (.*?)\.(?:\s|$)/.exec(e.specialText ?? '')?.[1] ?? null
}

function areaName(map: MapData, id: string): string {
  const a = map.areas.find((x) => x.id === id)
  return a ? `${a.name} (${a.grid})` : id
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[5.5rem_1fr] gap-1">
      <span className="text-neutral-500">{label}</span>
      <span>{children}</span>
    </div>
  )
}

function EmpireDetails({ card, map, specials }: { card: Card; map: MapData; specials: boolean }) {
  const e: EmpireSide = card.empire
  const ce = card.set === 'ce'
  const notes = ce ? notesBesidesSpecial(card) : ''
  const signed = (n: number) => (n > 0 ? `+${n}` : `${n}`)
  return (
    <div className="flex flex-col gap-0.5">
      {e.conditionalAges?.map((c, i) => (
        <Row key={i} label="Also ages">
          {agesText(c.ages)}
          {c.ifEmpireOnMap?.length ? ` if ${c.ifEmpireOnMap.join(', ')} on the map` : ''}
          {c.ifEmpireNotOnMap?.length ? ` if ${c.ifEmpireNotOnMap.join(', ')} not on the map` : ''}
        </Row>
      ))}
      <Row label="Set-up">{e.setup === 0 ? 'level with the most advanced empire' : `${signed(e.setup)} from the most advanced empire`}</Row>
      <Row label="Starts in">{e.starts.length ? e.starts.map((s) => areaName(map, s)).join(', ') : <span className="text-amber-300">{printedStarts(e) ?? 'no fixed area'}</span>}</Row>
      <Row label="Money">
        {e.money}
        {e.moneyPerAge ? ` + ${e.moneyPerAge} per starting age` : ''}
      </Row>
      <Row label="Trade">
        {e.trade}
        {e.tradeByAge && Object.keys(e.tradeByAge).length ? ` (${Object.entries(e.tradeByAge).map(([age, t]) => `${t} in age ${age}`).join(', ')})` : ''}
      </Row>
      <Row label="Leaders">
        {e.leaders}
        {e.namedLeaders?.length ? ` · ${e.namedLeaders.map((l) => `${l.name} (age ${l.age}, ${l.types.join('/')})`).join(', ')}` : ''}
      </Row>
      <Row label="Glory">{e.glory.length ? e.glory.map(gloryText).join(' · ') : '—'}</Row>
      {e.immediateGlory?.length ? <Row label="Immediate">{e.immediateGlory.map((x) => `${x.glory} per ${x.on}`).join(', ')}</Row> : null}
      {Boolean(e.barbarianAges?.length || e.barbarianThroughout || e.noCavalry || e.noShips || e.elites || e.freeForts || e.convert || e.specialManoeuvres) && (
        <Row label="Notes">
          {[
            e.barbarianAges?.length ? `Barbarian in age ${agesText(e.barbarianAges)} (no cities)` : '',
            e.barbarianThroughout ? 'Barbarian in every age (no cities)' : '',
            e.noCavalry ? 'no cavalry' : '',
            e.noShips ? 'no ships until it trades with an empire that has them' : '',
            e.elites ? `${e.elites} elite${e.elites > 1 ? 's' : ''}` : '',
            e.freeForts ? `${e.freeForts} free fort${e.freeForts > 1 ? 's' : ''}` : '',
            e.convert ? 'converts units in its start areas' : '',
            e.specialManoeuvres ? `${e.specialManoeuvres} free manoeuvre${e.specialManoeuvres > 1 ? 's' : ''} after set-up` : '',
          ]
            .filter(Boolean)
            .join(' · ')}
        </Row>
      )}
      {ce && notes && <Row label="Notes">{notes}</Row>}
      {e.specialText && (!ce || notes !== e.specialText.trim()) && (
        <Row label="Special">
          <SpecialText card={card} on={specials} />
        </Row>
      )}
    </div>
  )
}

type StartInfo = { age: number; level: number } | { problem: string }

function HandCardView({ card, map, start, defaultOpen, focused, onFocus, specials }: { card: Card; map: MapData; start: StartInfo | null; defaultOpen?: boolean; focused?: boolean; onFocus?: (id: number | null) => void; specials: boolean }) {
  const [open, setOpen] = useState(!!defaultOpen)
  const noFixedStart = card.empire.starts.length === 0
  const e = card.empire
  const a = ARTEFACT_BY_ID[card.artefact]
  const canStart = start && 'age' in start
  return (
    <div className={`rounded border ${focused ? 'border-amber-400 ring-1 ring-amber-400' : canStart ? 'border-emerald-700' : 'border-neutral-700'} bg-neutral-900`}>
      <button type="button" className="flex w-full items-center gap-2 p-1.5 text-left" onClick={() => {
          setOpen(!open)
          onFocus?.(focused ? null : card.id)
        }}
        aria-expanded={open}
      >
        <AgeBadge ages={e.ages} large={defaultOpen} />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-1">
            <strong className="truncate text-sm text-neutral-100">{e.name}</strong>
            <span className="text-[10px] text-neutral-500">#{card.id}</span>
            {noFixedStart && (
              <span className="rounded bg-amber-900/60 px-1 text-[10px] text-amber-200" title={printedStarts(card.empire) ?? 'No fixed start area'}>
                {e.startRule ? '⚓ you pick its start' : '⚓ no fixed start area'}
              </span>
            )}
          </span>
          <span className="block truncate text-[11px] text-neutral-400">
            <span className="text-emerald-300">{a?.name ?? card.artefact}</span> · <span className="text-sky-300">{card.event.name}</span>
          </span>
          {start && (
            <span className={`block text-[11px] ${canStart ? 'text-emerald-400' : 'text-neutral-500'}`} title={'problem' in start ? start.problem : undefined}>
              {'age' in start ? `Can start now · enters in age ${start.age}` : 'Can’t start now'}
            </span>
          )}
        </span>
        <span className="flex shrink-0 flex-col items-end">
          <span className="rounded bg-neutral-800 px-1.5 text-xs font-semibold text-amber-200" title="Card value (bids, 00.008)">
            {card.value}
          </span>
          <span className="text-[10px] text-neutral-500">{open ? '▲' : '▼'}</span>
        </span>
      </button>
      {open && (
        <div className="flex flex-col gap-1.5 border-t border-neutral-800 p-2 text-[11px] text-neutral-200">
          <section>
            <div className="mb-0.5 font-semibold text-amber-200">Empire</div>
            <EmpireDetails card={card} map={map} specials={specials} />
            {start && 'problem' in start && <div className="mt-0.5 text-neutral-500">{start.problem}</div>}
          </section>
          <section>
            <div className="font-semibold text-emerald-300">Artefact: {a?.name ?? card.artefact}</div>
            <div className="text-neutral-300">
              {a?.colour}
              {a?.ages ? ` · ages ${agesText(a.ages)}` : ' · any age'}
              {a?.placement === 'map' ? ' · placed on the map' : ' · placed on the empire card'}
              {a?.condition ? ` · ${a.condition}` : ''}
            </div>
          </section>
          <section>
            <div className="font-semibold text-sky-300">
              Event: {card.event.name}
              <span className="ml-1 font-normal text-neutral-500">({card.event.timing.map((t) => (t === 'any' ? 'any time' : t)).join(', ')})</span>
            </div>
            <div className="whitespace-pre-line text-neutral-300">{card.event.text}</div>
          </section>
        </div>
      )}
    </div>
  )
}

/**
 * The viewer's hand, sorted by earliest starting age. `expanded` opens every
 * card (the Cards tab); the board sidebar keeps them collapsed.
 */
export function HandList({ state, hand, expanded, focused, onFocus }: { state: GameState; hand: number[]; expanded?: boolean; focused?: number | null; onFocus?: (id: number | null) => void }) {
  const g = state.game
  const ctx = useMemo(() => contextFor(state, null), [state])
  const age = gameAge(ctx)
  const cards = hand
    .filter(Boolean)
    .map((id) => cardById(id))
    .sort((x, y) => Math.min(...x.empire.ages) - Math.min(...y.empire.ages) || Math.max(...x.empire.ages) - Math.max(...y.empire.ages) || x.id - y.id)
  const hidden = hand.length - cards.length
  return (
    <div className="flex flex-col gap-1">
      <div className="text-[11px] text-neutral-400">
        Game age <strong className="text-neutral-200">{age}</strong> · {cards.length} card{cards.length === 1 ? '' : 's'}
        {hidden > 0 ? ` (+${hidden} hidden)` : ''} · click a card for details
      </div>
      <div className={expanded ? 'grid gap-2 md:grid-cols-2' : 'flex flex-col gap-1'}>
        {cards.map((c, i) => {
          let start: StartInfo | null = null
          try {
            start = startAge(ctx, c)
          } catch {
            start = null
          }
          return <HandCardView key={`${c.id}-${i}`} card={c} map={g.map} start={start} defaultOpen={expanded} focused={focused === c.id} onFocus={onFocus} specials={Boolean(g.specials)} />
        })}
      </div>
    </div>
  )
}
