// The Progress track, as printed on the 7 Ages CE map: seven ages of seven
// levels, the Dark age spaces shaded, with each empire's progress marker on
// its level (Lior, 12 Dec 2026: "show the progress chart with the empires on
// it"). A marker past level 49 sits in the "50+" box at the end (05.014).
// Option 16's blue artefact markers and the World war marker sit on their
// levels too. While a plan changes an empire's level (a Civilise, a trade),
// its marker shows where the plan leaves it, and a faint copy where it stands
// now. Hovering a marker shows the empire card
// (./EmpireTip.tsx); a click glides the map to its capital. The current
// empire (EmpiresPanel.tsx focusEmpire: the one acting, or while you choose an
// action the one highlighted in Orders) gets a marker twice the size, ringed,
// first in its space (Lior, 15 Dec 2026: "show
// the current empire bigger in the progress chart", "during choose action, the
// current empire should also have its progress marker doubled").
//
// A marker carries the empire's name, not initials: Magyars, Manchu and Mapuche
// were all "Ma", and only a list under the track told them apart. The list is
// gone, as the track now says all it did (Lior, 26 Dec 2026: "I find this
// screen not as clear as it can be. I don't know if the list of empires in the
// bottom is needed"). For the names to fit on a phone, the spaces of an age
// aren't all as wide: one with empires takes what their names need from the
// empty ones, and an age whose names don't fit on one line even so (a dock is
// some 230px wide) goes on in a second (`rowText`, `spaceWidth`).
//
// The numbers (levels per age, the dark spaces) come from data/progress.ts,
// like everything else that reads the track.
//
// Each space can also show the unit types an empire gains on reaching it
// (UNIT_TYPES' `level`, data/units.ts), drawn with the map's unit icons
// (../unitIcons.tsx) — Lior, 15 Dec 2026: "show units gained on the progress
// map. make optional". A checkbox under the track turns them off, remembered
// in this browser.
//
// A blue artefact's marker (08.023: every empire at its level or beyond has
// the artefact's benefits) shows as the artefact's diamond in its space, and
// its whole name with the level in a line right under that age's row (Lior, 21
// Dec 2026: "where there are blue artefacts, show which artefact it is"). The
// name doesn't go in the space itself: on a phone a space is some 32px wide,
// where only its first letter fits (Lior, 26 Dec 2026: "Make the blue
// artefacts more readable").

import { useState } from 'react'
import { ARTEFACT_BY_ID } from '../../data/artefacts.ts'
import { BEYOND, isDark, LAST_LEVEL, LEVELS_PER_AGE, maxCityValue } from '../../data/progress.ts'
import { UNIT_TYPES } from '../../data/units.ts'
import type { Empire, UnitType } from '../../types.ts'
import { ArtefactIcon, artefactTitle } from '../ArtefactBadge.tsx'
import { unitColour } from '../Board.tsx'
import { UnitIcon } from '../unitIcons.tsx'
import type { Table } from './context.ts'
import { focusEmpire } from './EmpiresPanel.tsx'
import { empireHover } from './EmpireTip.tsx'
import { fillUnderText, stripesOf } from '../counterStripes.tsx'

/** Black or white, whichever reads on a counter colour. */
function inkOn(hex: string): string {
  if (stripesOf(hex)) return '#000'
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(hex)
  if (!m) return '#000'
  const [r, g, b] = [m[1], m[2], m[3]].map((x) => parseInt(x, 16))
  return 0.299 * r + 0.587 * g + 0.114 * b > 140 ? '#000' : '#fff'
}

/** An empire's name on its marker: without "the", what is in brackets, and a second people ("Castile & Leon" is "Castile"). */
export function markerName(name: string): string {
  return name.replace(/\(.*?\)/g, '').replace(/^the\s+/i, '').split(/[,/&]/)[0].trim() || name
}

/** How wide a name's longest word is in bold, in em (a name goes on to a second line between words). A guess on the wide side, so a word never sticks out. */
function wordWidth(name: string): number {
  const em = (c: string) => (/[iljtfrI.'’-]/.test(c) ? 0.42 : /[mwMW]/.test(c) ? 0.95 : /\p{Lu}/u.test(c) ? 0.76 : 0.63)
  return Math.max(...name.split(/\s+/).map((word) => [...word].reduce((sum, c) => sum + em(c), 0)))
}

/** The current empire's name is this much bigger than the others'. */
const CURRENT_SCALE = 1.2
/** An empty space: its number and the unit gained there. */
const EMPTY_PX = 27
/** What a space takes round a name: its own border and padding, and the marker's. */
const AROUND_PX = 12
const GAP_PX = 2

/** One age's text size, from the widest name in each of its spaces (em, 0 where there is none): the largest from 10 to 12px at which its spaces fit on one line of the track (100cqw); at 10px they may wrap. */
function rowText(widths: number[]): string {
  const named = widths.filter((w) => w > 0)
  const fixed = (widths.length - named.length) * EMPTY_PX + named.length * AROUND_PX + (widths.length - 1) * GAP_PX
  const total = named.reduce((a, b) => a + b, 0)
  return total > 0 ? `clamp(10px, calc((100cqw - ${fixed}px) / ${(total + 0.05).toFixed(2)}), 12px)` : '12px'
}

/** A space's width: at least its widest name, and twice an empty one's share of what its line has left over. */
const spaceWidth = (w: number) => (w > 0 ? { flex: `2 0 calc(${w.toFixed(2)}em + ${AROUND_PX}px)` } : { flex: `1 0 ${EMPTY_PX}px` })

/** Unit types by the level that gives them (level 1's are the starting ones). */
const GAINED = new Map<number, UnitType[]>()
for (const u of UNIT_TYPES) GAINED.set(u.level, [...(GAINED.get(u.level) ?? []), u])

const UNITS_KEY = 'seven-ages:progressUnits'

function savedShowUnits(): boolean {
  try {
    return localStorage.getItem(UNITS_KEY) !== '0'
  } catch {
    return true
  }
}

/** The units a level gives, as small icons in the cell's top-right corner. */
function Gained({ level }: { level: number }) {
  const types = GAINED.get(level)
  if (!types) return null
  return (
    <span className="absolute top-0 right-0 flex gap-px" data-units-gained={level}>
      {types.map((u) => (
        <svg key={u.id} width={11} height={11} role="img" aria-label={`${u.name} from level ${level}`}>
          <title>{`${u.name}: gained at level ${level}`}</title>
          <UnitIcon type={u.id} x={0} y={0} size={11} fill="#334155" ink="#e2e8f0" />
        </svg>
      ))}
    </span>
  )
}

/** The cell a level is drawn in: 1-49 as printed, anything beyond in the 50+ box. */
const cellOf = (level: number) => Math.min(Math.max(level, 1), BEYOND)

export function ProgressTrack({ t }: { t: Table }) {
  // The empire acting, or while choosing an action (placing markers, asked
  // whether to flip one) the one highlighted in Orders.
  const acting = focusEmpire(t)
  const [showUnits, setShowUnitsState] = useState(savedShowUnits)
  const setShowUnits = (on: boolean) => {
    setShowUnitsState(on)
    try {
      localStorage.setItem(UNITS_KEY, on ? '1' : '0')
    } catch {
      // private mode: the choice just isn't remembered
    }
  }
  const empires = t.state.turnOrder.flatMap((p) => Object.values(t.view.empires).filter((e) => e.owner === p))
  const now = (e: Empire) => t.g.empires[e.id]?.level ?? e.level
  const at = new Map<number, Empire[]>()
  const ghosts = new Map<number, Empire[]>()
  for (const e of empires) {
    at.set(cellOf(e.level), [...(at.get(cellOf(e.level)) ?? []), e])
    if (now(e) !== e.level) ghosts.set(cellOf(now(e)), [...(ghosts.get(cellOf(now(e))) ?? []), e])
  }
  const blue = new Map<number, string[]>()
  for (const [id, level] of Object.entries(t.g.blueMarkers)) blue.set(cellOf(level), [...(blue.get(cellOf(level)) ?? []), id])
  const artefactName = (id: string) => ARTEFACT_BY_ID[id]?.name ?? id
  const blueTitle = (id: string) => `${artefactTitle(id)}\nBlue marker at level ${t.g.blueMarkers[id]}: every empire at this level or beyond has its benefits`
  const worldWar = t.g.worldWar === null ? null : cellOf(t.g.worldWar)

  const chip = (e: Empire, ghost: boolean) => {
    const bg = unitColour(e.counterSet)
    const mine = Boolean(t.me) && e.owner === t.me
    const current = !ghost && e.id === acting
    const home = e.capital
    return (
      <button
        key={`${e.id}${ghost ? ':was' : ''}`}
        type="button"
        {...(ghost ? {} : empireHover(t, e.id))}
        onClick={() => home && t.goTo(home)}
        aria-label={`${e.name} (${t.name(e.owner)})${current ? ', current empire' : ''}, ${ghost ? 'now at' : 'level'} ${ghost ? now(e) : e.level}${!ghost && now(e) !== e.level ? `, planned from ${now(e)}` : ''}`}
        title={ghost ? `${e.name} now, before the plan` : undefined}
        data-current={current ? 'true' : undefined}
        className={`flex w-full items-center justify-center rounded-sm px-0.5 py-0.5 text-center leading-none font-bold ${current ? 'relative z-10 min-h-8 shadow-[0_0_8px_2px_rgba(252,211,77,0.6)] ring-2 ring-amber-300' : 'min-h-4.5'} ${ghost ? 'opacity-35 outline-1 outline-dashed outline-neutral-300' : current ? '' : mine ? 'ring-1 ring-white/70' : 'ring-1 ring-black/60'}`}
        style={{ background: fillUnderText(bg, current ? 5 : 3), color: inkOn(bg), fontSize: current ? `${CURRENT_SCALE}em` : '1em' }}
      >
        {markerName(e.name)}
      </button>
    )
  }

  /** The widest name standing (or, before a plan, having stood) on a level, in em; 0 for none. */
  const widest = (level: number) =>
    Math.max(0, ...(at.get(level) ?? []).map((e) => wordWidth(markerName(e.name)) * (e.id === acting ? CURRENT_SCALE : 1)), ...(ghosts.get(level) ?? []).map((e) => wordWidth(markerName(e.name))))

  const cell = (level: number, label: string, dark: boolean) => {
    const here = at.get(level) ?? []
    const was = ghosts.get(level) ?? []
    const blues = blue.get(level) ?? []
    return (
      <div
        key={level}
        style={spaceWidth(widest(level))}
        className={`relative flex min-h-7 flex-wrap content-start items-start gap-0.5 rounded-sm border p-0.5 pt-3 ${dark ? 'border-neutral-700 bg-neutral-800 [background-image:repeating-linear-gradient(135deg,transparent_0_4px,rgba(0,0,0,0.35)_4px_6px)]' : 'border-neutral-800 bg-neutral-900'}`}
        title={dark ? `Level ${label}: Dark age space` : `Level ${label}`}
      >
        <span className={`absolute top-0 left-0.5 text-[9px] leading-tight ${dark ? 'text-neutral-300' : 'text-neutral-400'}`}>{label}</span>
        {showUnits && <Gained level={level} />}
        {[...here].sort((a, b) => Number(b.id === acting) - Number(a.id === acting) || (a.passed49At ?? Infinity) - (b.passed49At ?? Infinity) || 0).map((e) => chip(e, false))}
        {was.map((e) => chip(e, true))}
        {blues.map((id) => (
          <span key={id} className="flex text-[13px] leading-none" title={blueTitle(id)} role="img" aria-label={`${artefactName(id)} blue marker`} data-blue-marker={id}>
            <ArtefactIcon id={id} />
          </span>
        ))}
        {worldWar === level && <span className="h-2.5 w-2.5 rounded-full bg-black ring-1 ring-neutral-400" title="World war marker" aria-label="World war marker" />}
      </div>
    )
  }

  /** The blue artefacts on these levels by name, in a line under their row; nothing when there are none. */
  const blueNames = (levels: number[]) => {
    const ids = levels.flatMap((level) => blue.get(level) ?? []).sort((a, b) => t.g.blueMarkers[a] - t.g.blueMarkers[b])
    if (ids.length === 0) return null
    return (
      <ul className="mb-1 flex flex-wrap gap-x-3 gap-y-0.5 px-0.5 text-[12px] leading-tight" aria-label="Blue artefacts">
        {ids.map((id) => (
          <li key={id} className="flex items-center gap-1" title={blueTitle(id)}>
            <ArtefactIcon id={id} />
            <span className="font-semibold text-sky-300 tabular-nums">{t.g.blueMarkers[id]}</span>
            <span className="text-sky-100">{artefactName(id)}</span>
          </li>
        ))}
      </ul>
    )
  }

  const heading = 'flex w-10 shrink-0 flex-col items-end pt-1.5 text-right leading-tight'
  return (
    <div className="flex flex-col gap-2 text-xs" aria-label="Progress track">
      <div className="flex flex-col gap-0.5">
        {Array.from({ length: 7 }, (_, i) => i + 1).map((age) => {
          const levels = Array.from({ length: LEVELS_PER_AGE }, (_, j) => (age - 1) * LEVELS_PER_AGE + j + 1)
          return (
            <div key={age} className="flex gap-1">
              <div className={heading} title={`Age ${age}: cities up to ${maxCityValue(age)}`}>
                <span className="text-[11px] font-semibold text-neutral-200">Age {age}</span>
                <span className="text-[9px] text-neutral-400">city {maxCityValue(age)}</span>
              </div>
              <div className="@container flex min-w-0 flex-1 flex-col gap-0.5">
                <div className="flex flex-wrap gap-0.5" style={{ fontSize: rowText(levels.map(widest)) }}>
                  {levels.map((level) => cell(level, String(level), isDark(level)))}
                </div>
                {blueNames(levels)}
              </div>
            </div>
          )
        })}
        <div className="flex gap-1">
          <div className={`${heading} text-[10px] text-neutral-400`}>Beyond</div>
          <div className="@container flex min-w-0 flex-1 flex-col gap-0.5">
            <div className="flex" style={{ fontSize: rowText([widest(BEYOND)]) }}>
              {cell(BEYOND, `${LAST_LEVEL + 1}+`, false)}
            </div>
            {blueNames([BEYOND])}
          </div>
        </div>
      </div>
      {empires.length === 0 && <p className="text-neutral-500">No empires on the track yet.</p>}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-neutral-500">
        <p>Shaded: Dark ages</p>
        <label className="flex cursor-pointer items-center gap-1 text-neutral-400">
          <input type="checkbox" checked={showUnits} onChange={(e) => setShowUnits(e.target.checked)} className="accent-amber-400" />
          Units gained
        </label>
      </div>
    </div>
  )
}
