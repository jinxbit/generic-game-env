// The Progress track, as printed on the 7 Ages CE map: seven ages of seven
// levels, the Dark age spaces shaded, with each empire's progress marker on
// its level (Lior, 12 Dec 2026: "show the progress chart with the empires on
// it"). A marker past level 49 sits in the "50+" box at the end (05.014).
// Option 16's blue artefact markers and the World war marker sit on their
// levels too. While a plan changes an empire's level (a Civilise, a trade),
// its marker shows where the plan leaves it, and a faint copy where it stands
// now. Under the track, the empires in order of level, so a phone can read it
// without picking out the chips. Hovering a marker shows the empire card
// (./EmpireTip.tsx); a click glides the map to its capital. The current
// empire (EmpiresPanel.tsx focusEmpire: the one acting, or while you choose an
// action the one highlighted in Orders) gets a marker twice the size, ringed,
// first in its space, and stands out in the list too (Lior, 15 Dec 2026: "show
// the current empire bigger in the progress chart", "during choose action, the
// current empire should also have its progress marker doubled").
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
import { ageOf, BEYOND, isDark, LAST_LEVEL, LEVELS_PER_AGE, maxCityValue } from '../../data/progress.ts'
import { UNIT_TYPES } from '../../data/units.ts'
import type { Empire, UnitType } from '../../types.ts'
import { ArtefactIcon, artefactTitle } from '../ArtefactBadge.tsx'
import { unitColour } from '../Board.tsx'
import { UnitIcon } from '../unitIcons.tsx'
import type { Table } from './context.ts'
import { focusEmpire } from './EmpiresPanel.tsx'
import { empireHover } from './EmpireTip.tsx'
import { fillUnderText, stripesOf, swatch } from '../counterStripes.tsx'

/** Black or white, whichever reads on a counter colour. */
function inkOn(hex: string): string {
  if (stripesOf(hex)) return '#000'
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(hex)
  if (!m) return '#000'
  const [r, g, b] = [m[1], m[2], m[3]].map((x) => parseInt(x, 16))
  return 0.299 * r + 0.587 * g + 0.114 * b > 140 ? '#000' : '#fff'
}

/** Two letters for a marker: the empire's name, skipping "the". */
function initials(name: string): string {
  const words = name.replace(/\(.*?\)/g, '').replace(/^the\s+/i, '').split(/[^\p{L}]+/u).filter(Boolean)
  if (words.length > 1) return (words[0][0] + words[1][0]).toUpperCase()
  return (words[0] ?? '?').slice(0, 2)
}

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
        className={`flex items-center justify-center rounded-sm leading-none font-bold ${current ? 'relative z-10 h-8 min-w-8 px-1 text-[13px] shadow-[0_0_8px_2px_rgba(252,211,77,0.6)] ring-2 ring-amber-300' : 'h-4 min-w-4 px-0.5 text-[9px]'} ${ghost ? 'opacity-35 outline-1 outline-dashed outline-neutral-300' : current ? '' : mine ? 'ring-1 ring-white/70' : 'ring-1 ring-black/60'}`}
        style={{ background: fillUnderText(bg, current ? 5 : 3), color: inkOn(bg) }}
      >
        {initials(e.name)}
      </button>
    )
  }

  const cell = (level: number, label: string, dark: boolean) => {
    const here = at.get(level) ?? []
    const was = ghosts.get(level) ?? []
    const blues = blue.get(level) ?? []
    return (
      <div
        key={level}
        className={`relative flex min-h-7 flex-wrap content-start items-start gap-0.5 rounded-sm border p-0.5 pt-2.5 ${dark ? 'border-neutral-700 bg-neutral-800 [background-image:repeating-linear-gradient(135deg,transparent_0_4px,rgba(0,0,0,0.35)_4px_6px)]' : 'border-neutral-800 bg-neutral-900'}`}
        title={dark ? `Level ${label}: Dark age space` : `Level ${label}`}
      >
        <span className={`absolute top-0 left-0.5 text-[8px] leading-tight ${dark ? 'text-neutral-400' : 'text-neutral-500'}`}>{label}</span>
        {showUnits && <Gained level={level} />}
        {[...here].sort((a, b) => Number(b.id === acting) - Number(a.id === acting)).map((e) => chip(e, false))}
        {was.map((e) => chip(e, true))}
        {blues.map((id) => (
          <span key={id} className="flex text-[15px] leading-none" title={blueTitle(id)} role="img" aria-label={`${artefactName(id)} blue marker`} data-blue-marker={id}>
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
      <ul className="col-span-7 col-start-2 mb-1 flex flex-wrap gap-1 text-[12px] leading-tight" aria-label="Blue artefacts">
        {ids.map((id) => (
          <li key={id} className="flex items-center gap-1 rounded-sm bg-sky-950 px-1.5 py-0.5 ring-1 ring-sky-700" title={blueTitle(id)}>
            <ArtefactIcon id={id} />
            <span className="font-semibold text-sky-300 tabular-nums">{t.g.blueMarkers[id]}</span>
            <span className="text-sky-50">{artefactName(id)}</span>
          </li>
        ))}
      </ul>
    )
  }

  const ranked = [...empires].sort((a, b) => b.level - a.level || (a.passed49At ?? Infinity) - (b.passed49At ?? Infinity))
  return (
    <div className="flex flex-col gap-2 text-xs" aria-label="Progress track">
      <div className="grid grid-cols-[auto_repeat(7,minmax(0,1fr))] gap-0.5">
        {Array.from({ length: 7 }, (_, i) => i + 1).map((age) => {
          const levels = Array.from({ length: LEVELS_PER_AGE }, (_, j) => (age - 1) * LEVELS_PER_AGE + j + 1)
          return (
            <div key={age} className="contents">
              <div className="flex flex-col justify-center pr-1 text-right leading-tight" title={`Age ${age}: cities up to ${maxCityValue(age)}`}>
                <span className="text-[10px] font-semibold text-neutral-300">Age {age}</span>
                <span className="text-[8px] text-neutral-500">city {maxCityValue(age)}</span>
              </div>
              {levels.map((level) => cell(level, String(level), isDark(level)))}
              {blueNames(levels)}
            </div>
          )
        })}
        <div className="flex items-center justify-end pr-1 text-[10px] text-neutral-500">Beyond</div>
        <div className="col-span-7">{cell(BEYOND, `${LAST_LEVEL + 1}+`, false)}</div>
        {blueNames([BEYOND])}
      </div>
      <ol className="flex flex-wrap gap-x-3 gap-y-0.5 text-neutral-400">
        {ranked.map((e) => (
          <li key={e.id} className={`flex items-center gap-1 ${e.id === acting ? 'font-semibold text-amber-200' : ''}`}>
            <span className={`inline-block rounded-sm ${e.id === acting ? 'h-3.5 w-3.5 ring-2 ring-amber-300' : 'h-2.5 w-2.5 ring-1 ring-black/60'}`} style={{ background: swatch(unitColour(e.counterSet)) }} />
            <span className={e.id === acting ? 'text-amber-100' : 'text-neutral-200'}>{e.name}</span>
            <span>
              {now(e) !== e.level ? `${now(e)}→` : ''}
              {e.level > LAST_LEVEL ? `${LAST_LEVEL}+` : e.level} · A{ageOf(e.level)}
            </span>
          </li>
        ))}
        {ranked.length === 0 && <li className="text-neutral-500">No empires on the track yet.</li>}
      </ol>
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
