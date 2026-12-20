// Why a build can't be planned right now: the reasons the rules give
// (../buildOptions.ts `unavailable`, from engine/production.ts `buildCheck` /
// `fortCheck`), in a near-cursor tooltip (../tooltip.tsx). Used on the disabled
// buttons of the build panel and on the greyed-out items of the map's ring.

import { useState, type ReactNode } from 'react'
import { Tooltip } from '../tooltip.tsx'

export function WhyNotCard({ name, cost, reasons }: { name: string; cost: number | null; reasons: string[] }) {
  return (
    <div className="max-w-xs rounded-lg border border-neutral-700 bg-neutral-950/95 p-2 text-xs text-neutral-200 shadow-xl" role="tooltip" aria-label={`Why not ${name}`}>
      <div className="mb-1 font-semibold">
        {name}
        {cost !== null && <span className="ml-1 text-amber-300">${cost}</span>}
        <span className="ml-1 font-normal text-neutral-400">— can’t be built now</span>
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
