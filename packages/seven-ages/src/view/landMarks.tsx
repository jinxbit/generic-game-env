// What the map itself prints on an area: grain, oil and holy sites (Lior,
// 25 Dec 2026: "make it more clear on the map where there is grain, oil or
// religious sites"). Drawn for this game, no emoji, and told apart by shape as
// much as by colour:
//
//  - grain: a golden tile with a dark ear of wheat;
//  - oil: a black tile, light round its edge, with a white drop;
//  - either one in outline, grey and struck through, while the empire holding
//    the area gets nothing from it (./landNow.ts; Lior, 26 Dec 2026);
//  - a holy site: an eight-pointed star in the religion's colour, its sign on
//    a pale middle, so it isn't taken for a temple, a plain disc in that colour.
//
// They stand in the area's row of markers (SiteRow, ./MapPieces.tsx); the
// same icons sit beside the words in the area's details.

import type { ReactNode } from 'react'
import { siteReligions } from '../engine/map.ts'
import type { AreaState, GameData, MapArea, Religion } from '../types.ts'
import { resourceAsleep } from './landNow.ts'
import { RELIGION_COLOUR } from './religionColours.ts'
import { ReligionSign } from './religionSigns.tsx'

export type LandMark = 'grain' | 'oil' | Religion

/** The marks of an area: its grain and oil, and the religions it is a holy site of (a Great Temple's too: option 16, 11.014). */
export function landMarks(a: MapArea, st: AreaState | undefined, show: { resources: boolean; holySites: boolean }): LandMark[] {
  const out: LandMark[] = []
  if (show.resources) for (const r of ['grain', 'oil'] as const) if (a.resources?.includes(r)) out.push(r)
  if (show.holySites) {
    out.push(...siteReligions(a))
    const great = st?.artefacts.some((mk) => mk.id === 'greatTemple') ? st.greatTemple : null
    if (great && !out.includes(great)) out.push(great)
  }
  return out
}

const STAR = Array.from({ length: 16 }, (_, i) => {
  const r = i % 2 ? 12.6 : 16
  const a = (i * Math.PI) / 8 - Math.PI / 2
  return `${i ? 'L' : 'M'}${(16 + r * Math.cos(a)).toFixed(2)} ${(16 + r * Math.sin(a)).toFixed(2)}`
}).join('') + 'z'

/** The pale middle of a holy site's star. */
const SITE_FACE = '#fffbeb'

/** The ear of wheat and the drop, in the colour round them. */
const EAR = (
  <>
    <path d="M14.8 15h2.4v13.5h-2.4z" />
    <path d="M16 3.5c3 3 3 6 0 9c-3-3-3-6 0-9z" />
    {[10, 15.5, 21].map((y) => (
      <path key={y} d={`M16.6 ${y + 5}c0-4 2.6-6 7-6.2c0 4-2.6 6.4-7 6.2zM15.4 ${y + 5}c0-4-2.6-6-7-6.2c0 4 2.6 6.4 7 6.2z`} />
    ))}
  </>
)
const DROP = 'M16 5c4.5 6 7.5 9.5 7.5 14a7.5 7.5 0 0 1-15 0c0-4.5 3-8 7.5-14z'

const DRAW: Record<'grain' | 'oil', ReactNode> = {
  grain: (
    <g>
      <rect x={1.2} y={1.2} width={29.6} height={29.6} rx={6} fill="#facc15" stroke="#0b0f17" strokeWidth={2.4} />
      <g fill="#422006">{EAR}</g>
    </g>
  ),
  oil: (
    <g>
      <rect x={1.2} y={1.2} width={29.6} height={29.6} rx={6} fill="#0b0f17" stroke="#f8fafc" strokeWidth={2.4} />
      <path d={DROP} fill="#f8fafc" />
    </g>
  ),
}

/** Grain or oil not in use yet: the same symbol in grey on a dark tile, a stroke through it. */
const ASLEEP_FACE = '#334155'
const ASLEEP_INK = '#f1f5f9'
const DRAW_ASLEEP: Record<'grain' | 'oil', ReactNode> = {
  grain: <g fill={ASLEEP_INK}>{EAR}</g>,
  oil: <path d={DROP} fill={ASLEEP_INK} />,
}

/** One mark, `size` across, centred on (cx, cy); `asleep`: grain or oil its holder can't use yet. */
export function LandMarkSign({ mark, cx, cy, size, asleep = false }: { mark: LandMark; cx: number; cy: number; size: number; asleep?: boolean }) {
  return (
    <g data-mark={mark} data-asleep={asleep || undefined} transform={`translate(${cx - size / 2} ${cy - size / 2}) scale(${size / 32})`}>
      {mark === 'grain' || mark === 'oil' ? (
        asleep ? (
          <g>
            <rect x={1.2} y={1.2} width={29.6} height={29.6} rx={6} fill={ASLEEP_FACE} stroke="#0b0f17" strokeWidth={2.4} />
            {DRAW_ASLEEP[mark]}
            <path d="M5 27L27 5" stroke={ASLEEP_FACE} strokeWidth={5} />
            <path d="M5 27L27 5" stroke="#f87171" strokeWidth={2.4} strokeLinecap="round" />
          </g>
        ) : (
          DRAW[mark]
        )
      ) : (
        <>
          <path d={STAR} fill={RELIGION_COLOUR[mark]} stroke="#0b0f17" strokeWidth={1.8} strokeLinejoin="round" />
          <circle cx={16} cy={16} r={10} fill={SITE_FACE} />
          <ReligionSign religion={mark} cx={16} cy={16} size={16.5} back={SITE_FACE} />
        </>
      )}
    </g>
  )
}

/** Whether a mark is grain or oil the area's holder can't use yet (./landNow.ts). */
export const markAsleep = (g: GameData | undefined, a: MapArea, mark: LandMark): boolean => (mark === 'grain' || mark === 'oil') && resourceAsleep(g, a, mark) !== null

/** A mark as an icon in a line of text. */
export function LandMarkIcon({ mark, asleep }: { mark: LandMark; asleep?: boolean }) {
  return (
    <svg viewBox="-1 -1 34 34" className="mr-1 inline-block h-4 w-4 align-[-3px]" aria-hidden>
      <LandMarkSign mark={mark} cx={16} cy={16} size={32} asleep={asleep} />
    </svg>
  )
}
