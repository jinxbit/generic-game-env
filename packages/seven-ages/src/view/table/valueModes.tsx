// Five map modes that read the board for one question each (Lior, 29 Dec 2026):
//
//  - Income: land shaded by what it pays its holder at Production, the money
//    written on it (the figure of the area card and "Income and spending");
//  - Development: each empire's land shaded by its place on the Progress track,
//    its level at its capital with how many blue artefacts it has;
//  - Governments: land in its holder's government's colour, each empire a shade
//    of its own, the government's name across it, like the religion map;
//  - Strength: land shaded by what the units there come to, with what standing
//    there adds in defence (terrain, fort, city) beside it;
//  - Balance: each border where two rivals' units face each other coloured by
//    how uneven the two sides are, units and modifiers together, with an
//    arrowhead in the stronger side's colour into the weaker (../fronts.ts).
//    The figures are Strength's, on land dimly in its holder's colour.
//
// A shade runs from dark to bright between the least and the most on the map
// now, so differences show at any age of the game; the key says what the ends
// are. Land the question doesn't concern stays muted. Only land is shaded (a
// sea's outline takes in its islands); a sea keeps its figure. Income,
// Development and Strength write their figure in the units' place
// (../mapFigure.tsx), so units are not drawn there.
//
// Income, Development and Governments read the game as it is; Strength and Balance the
// viewer's plan too, as the units on the map do. Another player's stack is
// known by its top counter and height only, so its strength is a range
// (engine/conflict.ts areaStrength), shaded by its middle; a computer player's
// is shown in full (Lior, 29 Dec 2026: "allow to see full details in computer
// games"), and the area card says what each unit brings.

import { useState, type ReactNode } from 'react'
import { ARTEFACT_BY_ID } from '../../data/artefacts.ts'
import { areaStrength, borderBalance, type AreaStrength, type BorderSide } from '../../engine/conflict.ts'
import { incomeByArea } from '../../engine/production.ts'
import { ageOfEmpire, governmentOf, UNIT_TYPE } from '../../engine/query.ts'
import type { AreaId, Empire, EmpireId, GameData } from '../../types.ts'
import { ArtefactIcon, artefactTitle } from '../ArtefactBadge.tsx'
import { KINGDOM_FILL, unitColour } from '../Board.tsx'
import { stripesOf, swatch } from '../counterStripes.tsx'
import type { MapFront } from '../fronts.ts'
import type { MapFigure } from '../mapFigure.tsx'
import { mixColour } from '../mixColour.ts'
import { empireArtefacts } from './ArtefactLine.tsx'
import { battleMap } from './battleMap.tsx'
import type { MapMode, Table } from './context.ts'
import { empireHover } from './EmpireTip.tsx'

/** What a mode shows on the map (../Board.tsx MapProps), and the ends of its scale. */
export interface ValueMap {
  tint: Record<AreaId, string>
  names?: Record<AreaId, string>
  figures?: Record<AreaId, MapFigure>
  fronts?: MapFront[]
  scale?: { low: number; high: number }
  /** Some figures are ranges: units hidden. */
  ranged?: boolean
}

type ShadedMode = 'income' | 'development' | 'strength'

/** Each scale's dark and bright end. None is red, which reads as disorder, or the blue of the sea, or the green of muted forest and fertile land. */
const RAMP: Record<ShadedMode, [string, string]> = {
  income: ['#57430a', '#fef08a'],
  development: ['#3b1f6b', '#ddd6fe'],
  strength: ['#5a2408', '#fdba74'],
}

const shadeOf = (mode: ShadedMode, value: number, { low, high }: { low: number; high: number }) => mixColour(...RAMP[mode], high > low ? (value - low) / (high - low) : 1)

const GOVERNMENTS = ['autocracy', 'democracy', 'capitalism', 'socialism']
const GOVERNMENT_COLOUR: Record<string, string> = { autocracy: '#a855f7', democracy: '#3b82f6', capitalism: '#eab308', socialism: '#f97316' }

/** Steps from a colour for the empires sharing it, towards white (+) or black (−): slight, so it is still read as one colour. The religion map's too. */
const SHADE_STEPS = [0, -0.22, 0.28, -0.4, 0.45, -0.55]
/** A pale colour (Christianity's) only darkens: lightening it would change nothing. */
const SHADE_STEPS_PALE = [0, -0.15, -0.3, -0.42, -0.52, -0.6]

/** Each empire's shade of its group's colour (its religion, its government), a different one for each empire sharing it (Lior, 21 Dec 2026: "differentiate different empires by slight variation of colors"); none for an empire without a group. */
export function groupShades(g: GameData, groupOf: (e: Empire) => string | null | undefined, colours: Record<string, string>): Map<EmpireId, string> {
  const seen = new Map<string, number>()
  const out = new Map<EmpireId, string>()
  for (const e of Object.values(g.empires)) {
    const group = groupOf(e)
    if (!group) continue
    const i = seen.get(group) ?? 0
    seen.set(group, i + 1)
    const base = colours[group]
    const steps = isPale(base) ? SHADE_STEPS_PALE : SHADE_STEPS
    const step = steps[i % steps.length]
    out.set(e.id, step === 0 ? base : mixColour(base, step < 0 ? '#0b1220' : '#ffffff', Math.abs(step)))
  }
  return out
}

function isPale(hex: string): boolean {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 200
}

/** Each land area an empire holds, with the empire. */
function heldLand(g: GameData): { area: AreaId; e: Empire }[] {
  return g.map.areas.flatMap((a) => {
    const h = g.areas[a.id]?.heldBy
    const e = a.kind === 'land' && h && h !== 'kingdom' ? g.empires[h] : undefined
    return e ? [{ area: a.id, e }] : []
  })
}

const colourOf = (g: GameData, who: EmpireId | 'kingdom') => (who === 'kingdom' ? KINGDOM_FILL : unitColour(g.empires[who].counterSet))

/** Money with a half as ½: an area's share before its empire's one rounding (04.008). */
const money = (v: number) => `$${Math.floor(v) || v % 1 === 0 ? Math.floor(v) : ''}${v % 1 ? '½' : ''}`

function incomeMap(t: Table): ValueMap {
  const { g } = t
  const land = new Set(g.map.areas.filter((a) => a.kind === 'land').map((a) => a.id))
  const lines = Object.values(g.empires).flatMap((e) => incomeByArea(t.ctx, e).map((x) => ({ ...x, e })))
  const scale = { low: 0, high: Math.max(0, ...lines.filter((x) => land.has(x.area)).map((x) => x.value)) }
  const out: ValueMap = { tint: {}, figures: {}, scale }
  for (const { area, value, e } of lines) {
    if (land.has(area)) out.tint[area] = shadeOf('income', value, scale)
    // Water that pays nothing would only fill the seas with zeros.
    if (land.has(area) || value) out.figures![area] = { text: money(value), colour: colourOf(g, e.id) }
  }
  return out
}

/** The blue artefacts an empire has, from its own markers or the Progress track. */
const blueOf = (t: Table, e: Empire): string[] => [...new Set(empireArtefacts(t.ctx, e).map((x) => x.id))].filter((id) => ARTEFACT_BY_ID[id]?.colour === 'blue')

function developmentMap(t: Table): ValueMap {
  const { g } = t
  const held = heldLand(g)
  const levels = held.map((x) => x.e.level)
  const scale = { low: Math.min(...levels), high: Math.max(...levels) }
  const out: ValueMap = { tint: {}, names: {}, figures: {}, scale }
  for (const { area, e } of held) {
    out.tint[area] = shadeOf('development', e.level, scale)
    out.names![area] = e.name
  }
  for (const e of new Set(held.map((x) => x.e))) {
    const own = held.filter((x) => x.e === e).map((x) => x.area)
    const blue = blueOf(t, e).length
    out.figures![own.find((a) => a === e.capital) ?? own[0]] = { text: String(e.level), colour: colourOf(g, e.id), ...(blue ? { extra: { sign: 'blue' as const, text: String(blue) } } : {}) }
  }
  return out
}

const governmentShades = (g: GameData) => groupShades(g, governmentOf, GOVERNMENT_COLOUR)

function governmentMap(t: Table): ValueMap {
  const shades = governmentShades(t.g)
  const out: ValueMap = { tint: {}, names: {} }
  for (const { area, e } of heldLand(t.g)) {
    const shade = shades.get(e.id)
    if (!shade) continue
    out.tint[area] = shade
    out.names![area] = ARTEFACT_BY_ID[governmentOf(e)!].name
  }
  return out
}

const middle = (u: { low: number; high: number }) => (u.low + u.high) / 2
const rangeText = (low: number, high: number) => (low === high ? String(low) : `${low}–${high}`)
const defenceOf = (s: AreaStrength) => s.defence.reduce((sum, m) => sum + m.value, 0)

function strengthMap(t: Table): ValueMap {
  const g = t.view
  const all = g.map.areas.flatMap((a) => {
    const s = areaStrength(t.viewCtx, a.id, t.me, t.computers)
    return s ? [{ area: a, s }] : []
  })
  const scale = { low: 0, high: Math.max(0, ...all.map(({ s }) => (s.units ? middle(s.units) : 0))) }
  const out: ValueMap = { tint: {}, figures: {}, scale, ranged: all.some(({ s }) => s.hidden > 0) }
  for (const { area, s } of all) {
    if (area.kind === 'land' && s.units) out.tint[area.id] = shadeOf('strength', middle(s.units), scale)
    const plus = defenceOf(s)
    out.figures![area.id] = { text: s.units ? rangeText(s.units.low, s.units.high) : '?', colour: colourOf(g, s.who), ...(plus ? { extra: { sign: 'shield' as const, text: `${plus > 0 ? '+' : ''}${plus}` } } : {}) }
  }
  return out
}

/** From even to the most uneven on the map. */
const LEAD_COLOURS = ['#4ade80', '#facc15', '#dc2626']
const leadColour = (share: number) => (share <= 0.5 ? mixColour(LEAD_COLOURS[0], LEAD_COLOURS[1], share * 2) : mixColour(LEAD_COLOURS[1], LEAD_COLOURS[2], share * 2 - 1))

/** How far the first side is ahead of the second; by the middle of a range. Null when either can't be told. */
const leadOf = ([a, b]: [BorderSide, BorderSide]) => (a.total && b.total ? middle(a.total) - middle(b.total) : null)

function balanceMap(t: Table): ValueMap {
  const g = t.view
  const kind = new Map(g.map.areas.map((a) => [a.id, a.kind]))
  const strengths = new Map(g.map.areas.map((a) => [a.id, areaStrength(t.viewCtx, a.id, t.me, t.computers)]))
  // Land against land, ships against ships: units don't fight across a coast without landing.
  const all = g.map.borders.flatMap((x) => {
    const sides = (kind.get(x.a) === 'land') === (kind.get(x.b) === 'land') ? borderBalance(t.viewCtx, [x.a, x.b], t.me, t.computers, (id) => strengths.get(id) ?? null) : null
    const lead = sides && leadOf(sides)
    return sides && lead !== null ? [{ sides, lead }] : []
  })
  const scale = { low: 0, high: Math.max(0, ...all.map((x) => Math.abs(x.lead))) }
  const out: ValueMap = { ...strengthMap(t), tint: {}, scale }
  for (const { area, e } of heldLand(g)) out.tint[area] = mixColour(stripesOf(unitColour(e.counterSet))?.under ?? unitColour(e.counterSet), '#1f2937', 0.6)
  // The most uneven last, over the others where they meet.
  out.fronts = all
    .sort((x, y) => Math.abs(x.lead) - Math.abs(y.lead))
    .map(({ sides: [a, b], lead }) => {
      const [strong, weak] = lead > 0 ? [a, b] : [b, a]
      return { a: a.area, b: b.area, colour: leadColour(scale.high ? Math.abs(lead) / scale.high : 0), ...(lead ? { into: { area: weak.area, colour: colourOf(g, strong.who) } } : {}) }
    })
  return out
}

/** The maps of the five modes and of Battles (./battleMap.tsx; `battlesOf`: one empire's alone); null in any other mode. */
export function valueMap(t: Table, battlesOf: EmpireId | null = null): ValueMap | null {
  switch (t.mode) {
    case 'income':
      return incomeMap(t)
    case 'development':
      return developmentMap(t)
    case 'governments':
      return governmentMap(t)
    case 'strength':
      return strengthMap(t)
    case 'balance':
      return balanceMap(t)
    case 'battles':
      return battleMap(t, battlesOf)
    default:
      return null
  }
}

/** The modes that write a figure where the units stand. */
export const isFigureMode = (mode: MapMode): boolean => mode === 'income' || mode === 'development' || mode === 'strength' || mode === 'balance' || mode === 'battles'

/** "Front: Spear 2 ×2 · Support: Archer 1 · Elite markers +1", alike units together. */
function LineUp({ s }: { s: AreaStrength }) {
  if (!s.line.length) return null
  const part = (role: 'front' | 'support') => {
    const groups = new Map<string, number>()
    for (const u of s.line) if (u.role === role) groups.set(`${UNIT_TYPE[u.type]?.name ?? u.type} ${u.value}`, (groups.get(`${UNIT_TYPE[u.type]?.name ?? u.type} ${u.value}`) ?? 0) + 1)
    return groups.size ? `${role === 'front' ? 'Front' : 'Support'}: ${[...groups].map(([name, n]) => (n > 1 ? `${name} ×${n}` : name)).join(', ')}` : null
  }
  return <div className="text-neutral-400">{[part('front'), part('support'), s.elites ? `Elite markers +${s.elites}` : null].filter(Boolean).join(' · ')}</div>
}

/** "Strength 8, +5 defending: terrain (mountain) 2, city 3", on the area card while the Strength map is on, and under it what each unit brings where all are known. */
export function StrengthLine({ t, area }: { t: Table; area: AreaId }) {
  const s = areaStrength(t.viewCtx, area, t.me, t.computers)
  if (!s?.units) return null
  const plus = defenceOf(s)
  return (
    <div data-testid="area-strength">
      Strength <strong className="text-orange-300">{rangeText(s.units.low, s.units.high)}</strong>
      {plus !== 0 && (
        <>
          , defending <strong className="text-orange-300">{rangeText(s.units.low + plus, s.units.high + plus)}</strong>
          <span className="text-neutral-400"> ({s.defence.filter((m) => m.value).map((m) => `${m.label} ${m.value > 0 ? '+' : ''}${m.value}`).join(', ')})</span>
        </>
      )}
      <LineUp s={s} />
    </div>
  )
}

/** On the area card while the Balance map is on: each border of the area with a rival's units behind it, the two sums and who is ahead. */
export function BalanceLines({ t, area }: { t: Table; area: AreaId }) {
  const g = t.view
  const land = (id: AreaId) => g.map.areas.find((a) => a.id === id)?.kind === 'land'
  const others = [...new Set(g.map.borders.flatMap((x) => (x.a === area ? [x.b] : x.b === area ? [x.a] : [])))].filter((id) => land(id) === land(area))
  const rows = others.flatMap((id) => borderBalance(t.viewCtx, [area, id], t.me, t.computers) ?? []).reduce<[BorderSide, BorderSide][]>((out, s, i, all) => (i % 2 ? [...out, [all[i - 1], s]] : out), [])
  if (!rows.length) return null
  const name = (s: BorderSide) => (s.who === 'kingdom' ? 'Neutral' : g.empires[s.who].name)
  const sum = (s: BorderSide) => (s.total ? rangeText(s.total.low, s.total.high) : '?')
  const parts = (s: BorderSide) => [`units ${s.units ? rangeText(s.units.low, s.units.high) : '?'}`, ...s.defence.filter((m) => m.value).map((m) => `${m.label} ${m.value}`), ...(s.ahead ? [`${s.ahead} age${s.ahead > 1 ? 's' : ''} ahead`] : [])].join(', ')
  return (
    <div data-testid="area-balance">
      <div className="text-neutral-400">
        {name(rows[0][0])} here: {parts({ ...rows[0][0], ahead: 0 })}
      </div>
      {rows.map((r) => {
        const lead = leadOf(r)
        return (
          <div key={r[1].area}>
            <strong className="text-orange-300">{sum(r[0])}</strong> against <strong className="text-orange-300">{sum(r[1])}</strong> · {t.areaName(r[1].area)}, {name(r[1])} <span className="text-neutral-400">({parts(r[1])}{r[0].ahead ? `; here ${r[0].ahead} age${r[0].ahead > 1 ? 's' : ''} ahead` : ''})</span>
            {lead === 0 && ' · even'}
          </div>
        )
      })}
    </div>
  )
}

const TITLE: Partial<Record<MapMode, string>> = { income: 'Area income', development: 'Development', governments: 'Governments', strength: 'Unit strength', balance: 'Balance at the borders' }

/** The mode's key, under the mode bar. Open at first on a desktop, folded on a phone, like the religion map's; folded, the scale stays in sight. */
export function ValueKey({ t, map, compact = false }: { t: Table; map: ValueMap; compact?: boolean }) {
  const [open, setOpen] = useState(!compact)
  const title = TITLE[t.mode] ?? ''
  const unit = (v: number) => (t.mode === 'income' ? money(v) : t.mode === 'development' ? `level ${v}` : String(v))
  const ramp = t.mode === 'governments' ? null : t.mode === 'balance' ? LEAD_COLOURS : RAMP[t.mode as ShadedMode]
  const some = t.mode === 'balance' ? Boolean(map.fronts?.length) : Object.keys(map.tint).length > 0
  return (
    <div className={`pointer-events-auto max-w-xs rounded border border-neutral-700 bg-neutral-900/90 px-2 py-1.5 text-xs text-neutral-200 ${compact ? 'self-start' : ''}`} role="group" aria-label={title}>
      <button type="button" className="flex w-full items-center justify-between gap-2 text-left text-neutral-300 hover:text-white" aria-expanded={open} onClick={() => setOpen(!open)} title={open ? 'Hide the key' : 'Show the key'}>
        <span className="font-semibold">{title}</span>
        <span aria-hidden>{open ? '▴' : '▾'}</span>
      </button>
      {ramp && some && map.scale && (
        <div className="mt-1 flex items-center gap-1.5 whitespace-nowrap tabular-nums">
          {map.scale.high > map.scale.low && (
            <>
              {t.mode === 'balance' ? 'even' : unit(map.scale.low)}
              <span className="h-2.5 w-24 rounded-sm" style={{ background: `linear-gradient(to right, ${ramp.join(', ')})` }} aria-hidden />
            </>
          )}
          {t.mode === 'balance' ? (map.scale.high ? `${unit(map.scale.high)} ahead` : 'All even') : unit(map.scale.high)}
        </div>
      )}
      {open && (
        <div className="mt-1 max-h-[40vh] overflow-y-auto">
          {t.mode === 'income' && <Note>What each area pays at Production, on its holder’s colour, before anything halves the empire’s whole income.</Note>}
          {t.mode === 'strength' && (
            <Note>
              On the holder’s colour, what its units come to: the front of half of them, the support of the rest. Beside the shield, what defending there adds: terrain, fort, city. {map.ranged && 'A range: units hidden under another player’s top counter, shaded by its middle. '}
              {t.computers.length > 0 && 'Computer players’ stacks are counted in full. '}Not counted: cards and what hangs on the attacker.
            </Note>
          )}
          {t.mode === 'balance' && (
            <Note>
              {some
                ? 'Borders where two rivals’ units face each other. Each side counts its units, its terrain, fort and city, and the ages it is ahead; the arrowhead, in the stronger side’s colour, points into the weaker. '
                : 'No rivals’ units face each other across a border now. '}
              {map.ranged && 'Units hidden under another player’s top counter count by the middle of their range. '}A river or crossing helps whichever side is attacked, so it is left out, and so are cards. Empires under a Peace treaty are not rivals.
            </Note>
          )}
          {t.mode === 'development' && <DevelopmentRows t={t} />}
          {t.mode === 'governments' && <GovernmentRows t={t} />}
        </div>
      )}
    </div>
  )
}

const Note = ({ children }: { children: ReactNode }) => <div className="text-[11px] leading-snug text-neutral-400">{children}</div>

/** Every empire on the board, the most advanced first: its level and age, and its blue artefacts by name. */
function DevelopmentRows({ t }: { t: Table }) {
  const empires = [...new Set(heldLand(t.g).map((x) => x.e))].sort((a, b) => b.level - a.level)
  if (!empires.length) return <Note>No empire on the board yet.</Note>
  return (
    <>
      {empires.map((e) => (
        <div key={e.id} className="py-0.5">
          <span {...empireHover(t, e.id)}>
            <span className="mr-1 inline-block h-2.5 w-2.5 rounded-sm align-[-1px]" style={{ background: swatch(unitColour(e.counterSet)) }} aria-hidden />
            <span className="font-semibold">{e.name}</span>
          </span>{' '}
          <span className="text-neutral-400">
            level {e.level}, age {ageOfEmpire(e)}
          </span>
          {blueOf(t, e).map((id) => (
            <span key={id} className="ml-1.5 inline-block whitespace-nowrap text-sky-200" title={artefactTitle(id)}>
              <ArtefactIcon id={id} /> {ARTEFACT_BY_ID[id].name}
            </span>
          ))}
        </div>
      ))}
    </>
  )
}

/** Each government with the empires under it in their own shades, then the empires with none. */
function GovernmentRows({ t }: { t: Table }) {
  const shades = governmentShades(t.g)
  const empires = Object.values(t.g.empires)
  const names = (of: Empire[]) =>
    of.map((e, i) => (
      <span key={e.id} className="whitespace-nowrap" {...empireHover(t, e.id)}>
        {i > 0 && ', '}
        {shades.has(e.id) && <span className="mr-0.5 inline-block h-2.5 w-2.5 rounded-sm align-[-1px]" style={{ background: shades.get(e.id) }} aria-hidden />}
        {e.name}
      </span>
    ))
  const none = empires.filter((e) => !governmentOf(e))
  return (
    <>
      {GOVERNMENTS.map((id) => ({ id, of: empires.filter((e) => governmentOf(e) === id) }))
        .filter((x) => x.of.length)
        .map(({ id, of }) => (
          <div key={id} className="py-0.5">
            <span className="font-semibold" title={artefactTitle(id)}>{ARTEFACT_BY_ID[id].name}</span> <span className="text-neutral-400">· {names(of)}</span>
          </div>
        ))}
      <div className="py-0.5 text-neutral-400">{none.length ? <>No government · {names(none)}</> : empires.length ? null : 'No empire on the board yet.'}</div>
    </>
  )
}
