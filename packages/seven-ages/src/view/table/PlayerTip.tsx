// The player tooltip: a player's public standing — glory (unless the glory
// bank hides it), cards in hand (how many, never which), first player, whether
// they are to act, and their empires (age, level, treasury). Shown at the
// cursor over a player's name in the top bar and the Empires dock, and at the
// bottom of the empire tooltip for its owner (./EmpireTip.tsx). Reads the
// table's redacted game, so nothing private to another player can show.

import { useState, type ReactNode } from 'react'
import { ageOf } from '../../data/progress.ts'
import type { PlayerId } from '../../types.ts'
import { unitColour } from '../Board.tsx'
import { Tooltip } from '../tooltip.tsx'
import type { Table } from './context.ts'
import { empireHover } from './EmpireTip.tsx'
import { swatch } from '../counterStripes.tsx'

/** The player's lines, for a card of its own or the foot of another. */
export function PlayerTipBody({ t, p }: { t: Table; p: PlayerId }) {
  const g = t.g
  const pd = g.players[p]
  const seat = t.players.find((x) => x.id === p)
  const empires = Object.values(g.empires).filter((e) => e.owner === p)
  const loose = g.markers.filter((m) => m.owner === p && !m.empireId && !m.flipped).length
  const glory = pd?.glory ?? 0
  return (
    <div className="flex flex-col gap-0.5">
      <div className="flex items-center gap-1.5">
        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: seat?.color ?? '#888' }} />
        <strong>{t.name(p)}</strong>
        {p === t.me && <span className="text-neutral-400">(you)</span>}
        {g.firstPlayer === p && <span title="First player">⚑</span>}
        {t.state.pendingPlayerIds.includes(p) && <span className="ml-auto rounded bg-amber-700 px-1 text-[10px] text-white">to act</span>}
      </div>
      <div className="text-neutral-300">
        <strong className="text-amber-200">{glory < 0 ? '?' : glory}</strong> glory · {pd?.hand.length ?? 0} card{pd?.hand.length === 1 ? '' : 's'} in hand
        {loose ? ` · ${loose} token${loose === 1 ? '' : 's'} in front` : ''}
      </div>
      {empires.length ? (
        <ul className="text-neutral-400">
          {empires.map((e) => (
            <li key={e.id} className="flex items-center gap-1" {...empireHover(t, e.id)}>
              <span className="h-2 w-2 shrink-0 rounded-sm" style={{ background: swatch(unitColour(e.counterSet)) }} />
              {e.name} · Age {ageOf(e.level)} · Level {e.level} · <span className="text-amber-300">${e.money}</span>
            </li>
          ))}
        </ul>
      ) : (
        <div className="text-neutral-500">No empire in play.</div>
      )}
    </div>
  )
}

export function PlayerTipCard({ t, p }: { t: Table; p: PlayerId }) {
  return (
    <div className="w-64 rounded-lg border border-neutral-700 bg-neutral-950/95 p-2 text-xs text-neutral-200 shadow-xl" role="tooltip" aria-label={`${t.name(p)} player`}>
      <PlayerTipBody t={t} p={p} />
    </div>
  )
}

/** Hovering the children shows the player's tooltip at the cursor. */
export function PlayerHover({ t, p, children, className }: { t: Table; p: PlayerId; children: ReactNode; className?: string }) {
  const [at, setAt] = useState<{ x: number; y: number; anchor: Element } | null>(null)
  return (
    <span className={className ?? 'inline-flex items-center gap-1'} onMouseMove={(e) => setAt({ x: e.clientX, y: e.clientY, anchor: e.currentTarget })} onMouseLeave={() => setAt(null)} onMouseDown={() => setAt(null)}>
      {children}
      {at && (
        <Tooltip x={at.x} y={at.y} anchor={at.anchor} onGone={() => setAt(null)}>
          <PlayerTipCard t={t} p={p} />
        </Tooltip>
      )}
    </span>
  )
}
