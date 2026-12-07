// The Harvest report: what each empire scored at a Harvest, and why. One
// row per glory category the empire competed in — its value against the best
// rival's, its place, and the glory it brought (+green, −red, a grey 0 for a
// category it missed) — and, per player, bought glory + harvest = total.
//
// It reads only the 'harvest' chronicle event (engine/harvest.ts writes the
// detail into its `data`), never live state, so it shows the same thing in
// history review and in a redacted view as it did at the time. Shown in the
// Orders panel right after a Harvest (`harvestJustHappened`) and from the H
// on the action track (TopBar), where earlier harvests can be paged through.

import { useState } from 'react'
import type { HarvestLine } from '../../engine/harvest.ts'
import { ordinal } from '../../engine/harvest.ts'
import type { ChronicleEvent, EmpireId, GameData, PlayerId } from '../../types.ts'
import type { Table } from './context.ts'
import { empireHover } from './EmpireTip.tsx'

interface HarvestData {
  age?: number
  lines?: HarvestLine[]
  perPlayer?: Record<PlayerId, number>
  owners?: Record<EmpireId, PlayerId>
  bought?: Record<PlayerId, number>
  applied?: Record<PlayerId, number>
}

/** Every Harvest so far, oldest first. */
export function harvestEvents(g: GameData): ChronicleEvent[] {
  return g.chronicle.filter((e) => e.kind === 'harvest')
}

/**
 * The Harvest the viewer has not moved on from yet: the turn's Harvest, until
 * their first decision of the next turn (placing their markers). Null when
 * there is none.
 */
export function harvestJustHappened(t: Table): ChronicleEvent | null {
  const g = t.g
  const ev = harvestEvents(g).at(-1)
  if (!ev) return null
  if (g.turn === ev.turn) return ev
  if (g.turn !== ev.turn + 1) return null
  const s = g.step
  if (s.kind === 'draft') return ev
  if (s.kind === 'markers') return !t.me || s.waiting.includes(t.me) ? ev : null
  return null
}

const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0')
const gloryClass = (l: { glory: number; missed?: boolean }) => (l.glory > 0 ? 'text-emerald-300' : l.glory < 0 ? 'text-rose-400' : 'text-neutral-500')

/** "3 vs 2": the empire's value against the best rival's; just the value when nobody else competed. */
function valueText(l: HarvestLine): string {
  if (l.what === 'homeland') return l.glory < 0 ? 'lost' : 'held'
  if (l.value === undefined) return ''
  const rivals = Object.values(l.rivals ?? {})
  return rivals.length ? `${l.value} vs ${Math.max(...rivals)}` : `${l.value}`
}

function placeText(l: HarvestLine): string {
  if (l.rank === undefined) return l.rivals && l.missed ? 'none' : ''
  return l.places ? `${ordinal(l.rank)} of ${l.places}` : ordinal(l.rank)
}

export function HarvestReport({ t, event }: { t: Table; event: ChronicleEvent }) {
  const d = (event.data ?? {}) as HarvestData
  const lines = d.lines ?? []
  const perPlayer = d.perPlayer ?? {}
  const empireIds = [...new Set(lines.map((l) => l.empireId))]
  const ownerOf = (id: EmpireId): PlayerId | undefined => d.owners?.[id] ?? t.g.empires[id]?.owner ?? t.g.fallen.find((e) => e.id === id)?.owner
  const players = [...t.state.turnOrder.filter((p) => p in perPlayer), ...Object.keys(perPlayer).filter((p) => !t.state.turnOrder.includes(p))]
  return (
    <section className="flex flex-col gap-2 text-xs text-neutral-200" aria-label={`Harvest of turn ${event.turn}`}>
      <h3 className="text-sm font-semibold text-neutral-50">
        Harvest · turn {event.turn}
        {d.age ? ` · age ${d.age}` : ''}
      </h3>
      {!lines.length && <p className="text-neutral-400">{event.text}</p>}
      {players.map((p) => {
        const seat = t.players.find((x) => x.id === p)
        const mine = empireIds.filter((id) => ownerOf(id) === p)
        const bought = d.bought?.[p] ?? 0
        const total = perPlayer[p] ?? 0
        const harvest = total - bought
        const applied = d.applied?.[p]
        return (
          <div key={p} className="rounded border border-neutral-800 bg-neutral-900/60 p-1.5" style={{ borderLeftColor: seat?.color ?? '#888', borderLeftWidth: 3 }}>
            <div className="mb-1 flex flex-wrap items-baseline gap-x-2" aria-label={`${t.name(p)} harvest total`}>
              <span className="h-2.5 w-2.5 shrink-0 self-center rounded-full" style={{ background: seat?.color ?? '#888' }} />
              <strong className="text-neutral-50">{t.name(p)}</strong>
              <span className="ml-auto text-neutral-300">
                {bought ? `bought ${bought} + harvest ${signed(harvest)} = ` : 'harvest '}
                <strong className={total < 0 ? 'text-rose-400' : 'text-amber-200'}>{signed(total)}</strong>
              </span>
              {applied !== undefined && applied !== total && <span className="w-full text-[11px] text-amber-300">Gained {signed(applied)}: glory can't fall below 0, and the glory bank can run out.</span>}
            </div>
            {mine.map((id) => {
              const own = lines.filter((l) => l.empireId === id)
              const sum = own.reduce((n, l) => n + l.glory, 0)
              return (
                <div key={id} className="mb-1 last:mb-0">
                  <div className="flex items-baseline gap-2">
                    <button type="button" {...empireHover(t, id)} className="min-w-0 truncate text-left font-semibold text-neutral-100" onClick={() => t.g.empires[id]?.homeland && t.goTo(t.g.empires[id].homeland!)}>
                      {t.empireName(id)}
                    </button>
                    <span className={`ml-auto font-bold ${gloryClass({ glory: sum })}`}>{signed(sum)}</span>
                  </div>
                  <table className="w-full">
                    <tbody>
                      {own.map((l, i) => (
                        <tr key={i} className={l.missed ? 'text-neutral-500' : ''}>
                          <td className="py-px pr-2">{l.what}</td>
                          <td className="py-px pr-2 text-right tabular-nums">{valueText(l)}</td>
                          <td className="py-px pr-2 text-right">{placeText(l)}</td>
                          <td className={`w-8 py-px text-right font-semibold tabular-nums ${gloryClass(l)}`}>{signed(l.glory)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            })}
          </div>
        )
      })}
    </section>
  )
}

/** The H on the action track opens this: the latest Harvest, with earlier ones a click away. */
export function HarvestPopover({ t, onClose }: { t: Table; onClose: () => void }) {
  const events = harvestEvents(t.g)
  const [at, setAt] = useState(events.length - 1)
  const i = Math.min(Math.max(at, 0), events.length - 1)
  const btn = 'rounded border border-neutral-700 px-2 py-0.5 text-xs text-neutral-200 hover:bg-neutral-800 disabled:opacity-40'
  return (
    <div role="dialog" aria-label="Harvest report" className="absolute top-12 right-2 left-2 z-50 max-h-[75vh] overflow-y-auto rounded-lg border border-neutral-700 bg-neutral-950/95 p-2 shadow-xl sm:left-auto sm:w-96">
      <div className="mb-2 flex items-center gap-1">
        {events.length > 1 && (
          <>
            <button type="button" className={btn} disabled={i <= 0} onClick={() => setAt(i - 1)} aria-label="Earlier harvest">
              ◀
            </button>
            <button type="button" className={btn} disabled={i >= events.length - 1} onClick={() => setAt(i + 1)} aria-label="Later harvest">
              ▶
            </button>
          </>
        )}
        <button type="button" className={`${btn} ml-auto`} onClick={onClose} aria-label="Close harvest report">
          ✕
        </button>
      </div>
      {events.length ? <HarvestReport t={t} event={events[i]} /> : <p className="text-xs text-neutral-400">No Harvest yet: glory is scored at the end of each turn.</p>}
    </div>
  )
}
