// The religions' signs, drawn for this game rather than taken from a font, so
// they look the same on every device (Lior, 17 Dec 2026: emoji and symbol
// characters differ from one system to the next). Each sign is one flat shape
// on a 32-unit square in a single ink colour, legible at the size of a
// temple disc on the map.
//
// Confucianism and Pantheism have no one standard sign: the yin-yang and the
// sun stand in for them. Hinduism is a trident (trishula), which holds up at
// small sizes better than Om.

import type { ReactNode } from 'react'
import type { Religion } from '../types.ts'

const at = (r: number, deg: number) => [16 + r * Math.cos((deg * Math.PI) / 180), 16 + r * Math.sin((deg * Math.PI) / 180)]
const spokes = (n: number, r0: number, r1: number) =>
  Array.from({ length: n }, (_, i) => {
    const [x0, y0] = at(r0, (i * 360) / n - 90)
    const [x1, y1] = at(r1, (i * 360) / n - 90)
    return `M${x0.toFixed(2)} ${y0.toFixed(2)}L${x1.toFixed(2)} ${y1.toFixed(2)}`
  }).join('')
const star = (cx: number, cy: number, r: number) =>
  Array.from({ length: 10 }, (_, i) => {
    const rr = i % 2 ? r * 0.42 : r
    const a = ((i * 36 - 90) * Math.PI) / 180
    return `${i ? 'L' : 'M'}${(cx + rr * Math.cos(a)).toFixed(2)} ${(cy + rr * Math.sin(a)).toFixed(2)}`
  }).join('') + 'z'

const SIGN: Record<Religion, (ink: string, back: string) => ReactNode> = {
  buddhism: (ink) => (
    <g stroke={ink} fill="none">
      <circle cx={16} cy={16} r={11.5} strokeWidth={3} />
      <path d={spokes(8, 4, 11)} strokeWidth={2.4} />
      <circle cx={16} cy={16} r={3.2} fill={ink} stroke="none" />
    </g>
  ),
  christianity: (ink) => <path d="M13 2.5h6v8h8.5v6H19V29.5h-6V16.5H4.5v-6H13z" fill={ink} />,
  confucianism: (ink, back) => (
    <g>
      <circle cx={16} cy={16} r={13} fill={back} stroke={ink} strokeWidth={2.4} />
      <path d="M16 3A13 13 0 0 1 16 29A6.5 6.5 0 0 1 16 16A6.5 6.5 0 0 0 16 3z" fill={ink} />
      <circle cx={16} cy={9.5} r={2.2} fill={ink} />
      <circle cx={16} cy={22.5} r={2.2} fill={back} />
    </g>
  ),
  hinduism: (ink) => (
    <g stroke={ink} fill="none" strokeWidth={2.8} strokeLinecap="round" strokeLinejoin="round">
      <path d="M16 30V5M7 6c0 9 3 12 9 12s9-3 9-12" />
      <path d="M16 2.5l-3 4h6zM7 3l-2.5 4h5zM25 3l-2.5 4h5z" fill={ink} strokeWidth={1.2} />
    </g>
  ),
  islam: (ink) => (
    <g fill={ink}>
      <path d="M19 4.5A12 12 0 1 0 19 27.5A11.6 11.6 0 1 1 19 4.5z" />
      <path d={star(23, 16, 5.5)} />
    </g>
  ),
  judaism: (ink) => (
    <g stroke={ink} fill="none" strokeWidth={2.6} strokeLinejoin="round">
      <path d="M16 3L27.3 22.5H4.7z" />
      <path d="M16 29L4.7 9.5H27.3z" />
    </g>
  ),
  pantheism: (ink) => (
    <g>
      <circle cx={16} cy={16} r={6.5} fill={ink} />
      <path d={spokes(8, 9.5, 14.5)} stroke={ink} strokeWidth={2.8} strokeLinecap="round" />
    </g>
  ),
}

/** A religion's sign, `size` units across, centred on (cx, cy); `back` fills cut-outs (the yin-yang's light half). */
export function ReligionSign({ religion, cx, cy, size, ink = '#0b0f17', back = 'none' }: { religion: Religion; cx: number; cy: number; size: number; ink?: string; back?: string }) {
  const s = size / 32
  return <g transform={`translate(${cx - size / 2} ${cy - size / 2}) scale(${s})`}>{SIGN[religion](ink, back)}</g>
}
