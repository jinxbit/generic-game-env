// Why a build can't be planned right now: the reasons the rules give
// (../buildOptions.ts `unavailable`, from engine/production.ts `buildCheck` /
// `fortCheck`), in a near-cursor tooltip (../tooltip.tsx). Used on the disabled
// buttons of the build panel and on the greyed-out items of the map's ring.
// WhyNotButton is the same for a choice whose reason must also open with a
// tap: an empire an artefact can't go on (./CivilisePlanner.tsx).

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Tooltip } from '../tooltip.tsx'

export function WhyNotCard({ name, cost, cant = 'can’t be built now', reasons }: { name: string; cost: number | null; cant?: string; reasons: string[] }) {
  return (
    <div className="max-w-xs rounded-lg border border-neutral-700 bg-neutral-950/95 p-2 text-xs text-neutral-200 shadow-xl" role="tooltip" aria-label={`Why not ${name}`}>
      <div className="mb-1 font-semibold">
        {name}
        {cost !== null && <span className="ml-1 text-amber-300">${cost}</span>}
        <span className="ml-1 font-normal text-neutral-400">— {cant}</span>
      </div>
      <ul className="flex flex-col gap-0.5">
        {reasons.map((r) => (
          <li key={r} className="text-rose-200">
            • {r}
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Wraps a disabled button (which gets no pointer events of its own) so hovering it says why. */
export function WhyNot({ name, cost, reasons, children }: { name: string; cost: number | null; reasons: string[]; children: ReactNode }) {
  const [at, setAt] = useState<{ x: number; y: number; anchor: Element } | null>(null)
  return (
    <span className="inline-block cursor-not-allowed" onMouseMove={(e) => setAt({ x: e.clientX, y: e.clientY, anchor: e.currentTarget })} onMouseLeave={() => setAt(null)}>
      {children}
      {at && (
        <Tooltip x={at.x} y={at.y} anchor={at.anchor} onGone={() => setAt(null)}>
          <WhyNotCard name={name} cost={cost} reasons={reasons} />
        </Tooltip>
      )}
    </span>
  )
}

/**
 * A button that can't be pressed but says why: on hover, a long press, and a tap or Enter
 * (Lior plays on a phone, 24 Dec 2026). `aria-disabled` rather than `disabled`, since a
 * disabled button gets no tap at all. A press anywhere closes the pop-up. Opened by a tap it
 * ignores mouseleave: a phone may send one right after the tap's click. `children`: what it
 * shows, when that is more than its name.
 */
export function WhyNotButton({ name, cant, reasons, className, style, children }: { name: string; cant: string; reasons: string[]; className: string; style?: CSSProperties; children?: ReactNode }) {
  const [at, setAt] = useState<{ x: number; y: number; anchor: Element } | null>(null)
  const touched = useRef(false)
  const tapped = useRef(false)
  const open = at !== null
  useEffect(() => {
    if (!open) return
    const close = () => setAt(null)
    document.addEventListener('pointerdown', close, true)
    return () => document.removeEventListener('pointerdown', close, true)
  }, [open])
  return (
    <button
      type="button"
      aria-disabled="true"
      className={className}
      style={style}
      onMouseMove={(e) => setAt({ x: e.clientX, y: e.clientY, anchor: e.currentTarget })}
      onPointerDown={(e) => {
        touched.current = e.pointerType === 'touch'
        tapped.current = false
      }}
      onMouseLeave={() => {
        if (!tapped.current) setAt(null)
      }}
      onBlur={() => setAt(null)}
      onClick={(e) => {
        tapped.current = touched.current
        // Pressed with a key: no pointer to open at, so under the button.
        const box = e.currentTarget.getBoundingClientRect()
        setAt(e.detail === 0 ? { x: box.left, y: box.bottom, anchor: e.currentTarget } : { x: e.clientX, y: e.clientY, anchor: e.currentTarget })
      }}
    >
      {children ?? name}
      {at && (
        <Tooltip x={at.x} y={at.y} anchor={at.anchor} onGone={() => setAt(null)}>
          <WhyNotCard name={name} cost={null} cant={cant} reasons={reasons} />
        </Tooltip>
      )}
    </button>
  )
}
