// A unit drawn as its counter: a heraldic shield in the counter set's colour
// (shaded, with a dark rim and an inner edge), the unit class's emblem large in a
// roundel, the unit's name, and two value plates — front (left) and support
// (right). In a conflict the value that counted is lit and the other dimmed.
// When moving, a badge at the top left gives its movement points left.
// Identical units are shown once with a count: "3 ×" (UnitStack).

import { useId } from 'react'
import { UNIT_TYPES } from '../data/units.ts'
import { unitColour } from './Board.tsx'
import { stripesOf, StripePaint } from './counterStripes.tsx'
import { UnitGlyph } from './unitIcons.tsx'

const TYPE = Object.fromEntries(UNIT_TYPES.map((t) => [t.id, t]))

function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.replace('#', ''), 16)
  return Number.isNaN(n) ? [107, 114, 128] : [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/** Mix a colour towards white (amount > 0) or black (amount < 0). */
function shade(hex: string, amount: number): string {
  const target = amount > 0 ? 255 : 0
  const k = Math.abs(amount)
  return `rgb(${rgb(hex)
    .map((c) => Math.round(c + (target - c) * k))
    .join(',')})`
}

/** Black or white text, whichever reads on the counter colour. */
function ink(hex: string): string {
  if (stripesOf(hex)) return '#111827'
  const [r, g, b] = rgb(hex)
  return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? '#111827' : '#ffffff'
}

const SHIELD = 'M4 3 H44 V30 C44 45 33 53 24 57 C15 53 4 45 4 30 Z'
const INNER = 'M7.5 6.5 H40.5 V30 C40.5 42.5 31.5 49.5 24 53 C16.5 49.5 7.5 42.5 7.5 30 Z'

export interface ShieldProps {
  type: string
  set?: string
  front?: number
  support?: number
  role?: 'front' | 'support'
  value?: number
  /** Small corner tag, e.g. "2/3" in the commit picker. */
  tag?: string
  /** Much smaller, for uncommitted troops. */
  small?: boolean
  /** Movement points (left), shown as a badge at the top left: "➜ 2". */
  move?: number
  /** Drawn inside another SVG (the map) at this box, instead of as an inline image. */
  box?: { x: number; y: number; width: number }
}

export function UnitShield({ type, set, front, support, role, value, tag, small, move, box }: ShieldProps) {
  const id = useId().replace(/:/g, '')
  const t = TYPE[type]
  const base = set ? unitColour(set) : '#6b7280'
  const fg = ink(base)
  // The counted value defaults to the counter's own value for that row: the
  // commit board passes only the row, the combat log the value that counted.
  const f = role === 'front' ? (value ?? front) : front
  const s = role === 'support' ? (value ?? support) : support
  const halved = role === 'front' && value !== undefined && front !== undefined && value !== front
  const plate = (x: number, n: number | undefined, lit: boolean, label: string) => (
    <g opacity={role && !lit ? 0.75 : 1}>
      <title>{label}</title>
      <rect x={x} y={39.5} width={13} height={10} rx={2.5} fill={lit ? '#111827' : fg === '#ffffff' ? 'rgba(0,0,0,0.35)' : 'rgba(255,255,255,0.55)'} stroke={lit ? '#fbbf24' : 'none'} strokeWidth={1.2} />
      <text x={x + 6.5} y={47.3} textAnchor="middle" fontSize={8} fontWeight={800} fill={lit ? '#fbbf24' : fg}>
        {n === undefined ? '·' : n}
      </text>
    </g>
  )
  return (
    <svg viewBox="0 0 48 60" {...(box ? { x: box.x, y: box.y, width: box.width, height: (box.width * 60) / 48, overflow: 'visible' } : { className: small ? 'h-[34px] w-[27px] shrink-0 opacity-80' : 'h-[72px] w-[58px] shrink-0 drop-shadow' })} role="img" aria-label={`${t?.name ?? type}, front ${f ?? '?'}, support ${s ?? '?'}`}>
      <title>{`${t?.name ?? type} — front ${f ?? '?'}, support ${s ?? '?'}${role ? `; counted ${role === 'front' ? 'in the front line' : 'as support'}: ${role === 'front' ? f : s}` : ''}${halved ? ' (front halved)' : ''}`}</title>
      <defs>
        <linearGradient id={`g${id}`} x1="0" y1="0" x2="0.35" y2="1">
          <stop offset="0" stopColor={shade(base, 0.35)} />
          <stop offset="0.55" stopColor={base} />
          <stop offset="1" stopColor={shade(base, -0.3)} />
        </linearGradient>
        <StripePaint id={`s${id}`} colour={base} step={16} />
      </defs>
      <path d={SHIELD} fill={`url(#g${id})`} stroke="#0b0f17" strokeWidth={2.5} strokeLinejoin="round" />
      {stripesOf(base) && <path d={SHIELD} fill={`url(#s${id})`} stroke="#0b0f17" strokeWidth={2.5} strokeLinejoin="round" />}
      <path d={INNER} fill="none" stroke={fg} strokeOpacity={0.35} strokeWidth={0.9} />
      <circle cx={24} cy={18} r={12} fill={fg === '#ffffff' ? 'rgba(0,0,0,0.32)' : 'rgba(255,255,255,0.6)'} stroke={fg} strokeOpacity={0.55} strokeWidth={1} />
      {t ? (
        <UnitGlyph type={type} x={14.5} y={8.5} size={19} fill={base} ink={fg} />
      ) : (
        <text x={24} y={23.4} textAnchor="middle" fontSize={15} fill={fg}>
          ?
        </text>
      )}
      <text x={24} y={36.4} textAnchor="middle" fontSize={5.5} fontWeight={700} letterSpacing={0.2} fill={fg}>
        {(t?.name ?? type).length > 11 ? `${(t?.name ?? type).slice(0, 10)}…` : (t?.name ?? type)}
      </text>
      {plate(9, f, role === 'front', 'Front value')}
      {plate(26, s, role === 'support', 'Support value')}
      {move !== undefined && (
        <g>
          <title>{`Movement: ${Number.isFinite(move) ? move : 'unlimited'}`}</title>
          <rect x={0} y={0} width={19} height={10} rx={5} fill="#0c4a6e" stroke="#7dd3fc" strokeWidth={1} />
          <text x={9.5} y={7.4} textAnchor="middle" fontSize={7} fontWeight={800} fill="#e0f2fe">
            {`➜${Number.isFinite(move) ? move : '∞'}`}
          </text>
        </g>
      )}
      {tag && (
        <g>
          <rect x={30} y={0} width={18} height={10} rx={5} fill="#111827" stroke="#fbbf24" strokeWidth={1} />
          <text x={39} y={7.4} textAnchor="middle" fontSize={7} fontWeight={800} fill="#fbbf24">
            {tag}
          </text>
        </g>
      )}
    </svg>
  )
}

/** Identical units shown once: "3 ×" and the shield. */
export function UnitStack({ count, ...shield }: ShieldProps & { count: number }) {
  return (
    <span className="inline-flex items-center gap-0.5">
      {count > 1 && <span className={`font-bold text-neutral-200 ${shield.small ? 'text-[10px]' : 'text-sm'}`}>{count}×</span>}
      <UnitShield {...shield} />
    </span>
  )
}
