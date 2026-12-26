// What a power used just before an action did (engine/powers.ts: Christianity's
// conversion or unrest, Buddhism, a Populist, the Oracle, Satellites). The
// action goes straight on once the power is used, so without this the player
// never learns whether a kingdom was won over or resisted (Lior, 26 Dec 2026:
// "Conversion event happened, but there is no way to see what happened").
//
// Shown in two places, both read from the chronicle, so an Undo takes them
// back and every player sees the same: on top of the Orders while that action
// goes on (PowerResults), and in the Events panel for good (PowerOutcome).

import { useState } from 'react'
import { UNIT_TYPE } from '../../engine/query.ts'
import type { AreaId, ChronicleEvent, GameData } from '../../types.ts'
import type { Table } from './context.ts'

/** The powers a player uses before an action, by the id the chronicle gives them, and whose they are. */
const POWER_NAME: Record<string, string> = {
  christianityConvert: 'Christianity: convert',
  christianityDisorder: 'Christianity: disorder',
  buddhismCalm: 'Buddhism: calm disorder',
  populistCalm: 'Populist: calm disorder',
  oracle: 'Oracle',
  satellites: 'Satellites',
}

export function isPowerUse(ev: ChronicleEvent): boolean {
  return ev.kind === 'power' && Object.hasOwn(POWER_NAME, String(ev.data?.power))
}

/** The powers used before the action under way, oldest first: those of its own marker, as an empire may take the same action twice in a turn. Entries from before the marker was written down go by the empire and the action. */
export function powersOfAction(g: GameData): ChronicleEvent[] {
  const s = g.step
  const marker = 'marker' in s && s.marker ? g.markers.find((m) => m.id === s.marker) : undefined
  if (!marker?.empireId) return []
  const out: ChronicleEvent[] = []
  for (let i = g.chronicle.length - 1; i >= 0 && g.chronicle[i].turn === g.turn; i--) {
    const e = g.chronicle[i]
    if (isPowerUse(e) && (e.data?.marker === undefined ? e.empires?.[0] === marker.empireId && e.when === marker.usedAs : e.data.marker === marker.id)) out.unshift(e)
  }
  return out
}

interface Outcome {
  /** The result in a few words; null when the chronicle's sentence says it all. */
  title: string | null
  tone: 'good' | 'none'
  lines: string[]
}

export function outcomeOf(t: Table, ev: ChronicleEvent): Outcome {
  const d = ev.data as { power: string; outcome?: string; pick?: number; kingdomUnits?: number; unitType?: string; from?: AreaId; disordered?: boolean }
  const area = ev.areas?.[0] ? t.areaName(ev.areas[0]) : ''
  const n = d.kingdomUnits ?? 0
  const units = `${n} neutral unit${n === 1 ? '' : 's'}`
  if (d.power === 'christianityConvert' && d.outcome === 'resisted') {
    return { title: `${area} resisted`, tone: 'none', lines: [`Card picked: ${d.pick}. Its ${units} needed ${n} or more.`, 'Nothing changed: the unit sent stays where it was.'] }
  }
  if (d.power === 'christianityConvert') {
    const unit = UNIT_TYPE[d.unitType ?? '']?.name ?? 'unit'
    return {
      title: `${area} converted`,
      tone: 'good',
      lines: [
        ...(n ? [`${d.pick === undefined ? '' : `Card picked: ${d.pick}, needed ${n} or more. `}Its ${units} ${n === 1 ? 'is' : 'are'} gone.`] : []),
        `The ${t.empireName(ev.empires![0])} hold it now, with their ${unit} from ${d.from ? t.areaName(d.from) : 'next door'}.`,
      ],
    }
  }
  if (d.power === 'christianityDisorder') return { title: d.disordered ? `${area} fell into disorder` : `${area} held: no disorder`, tone: d.disordered ? 'good' : 'none', lines: [ev.text] }
  return { title: null, tone: 'good', lines: [ev.text] }
}

const BUTTON = 'rounded border border-neutral-700 px-2 py-0.5 text-xs text-neutral-200 hover:bg-neutral-800 pointer-coarse:py-1.5'

/** One power's result, with a button that glides the map to its area. Its buttons are at the bottom left: on a phone the pencil floats over the top right corner. */
export function PowerOutcome({ t, ev, when, onClose }: { t: Table; ev: ChronicleEvent; when?: string; onClose?: () => void }) {
  const o = outcomeOf(t, ev)
  const area = ev.areas?.[0]
  return (
    <>
      <div className="flex items-baseline gap-2">
        <span className="min-w-0 flex-1 text-xs text-neutral-400">
          {POWER_NAME[String(ev.data?.power)]} · {ev.empires?.[0] ? t.empireName(ev.empires[0]) : ''}
        </span>
        {when && <span className="shrink-0 text-[10px] tracking-wide text-neutral-500 uppercase">{when}</span>}
      </div>
      {o.title && <div className={`text-sm font-semibold ${o.tone === 'good' ? 'text-emerald-300' : 'text-amber-300'}`}>{o.title}</div>}
      {o.lines.map((x) => (
        <p key={x} className="mt-0.5 text-xs text-neutral-200">
          {x}
        </p>
      ))}
      {(area || onClose) && (
        <div className="mt-1 flex flex-wrap gap-1.5">
          {onClose && (
            <button type="button" data-keys-skip className={BUTTON} onClick={onClose} aria-label="Close this result">
              Close
            </button>
          )}
          {area && (
            <button type="button" data-keys-skip className={BUTTON} onClick={() => t.goTo(area)}>
              Show {t.areaName(area)} on the map
            </button>
          )}
        </div>
      )}
    </>
  )
}

/** Results closed in this browser, kept outside the component: the Orders come and go with the phone's tabs. */
const closed = new Set<string>()

/** On top of the Orders: what the powers used before this action did, each until it is closed or the action ends. */
export function PowerResults({ t }: { t: Table }) {
  const [, redraw] = useState(0)
  const key = (e: ChronicleEvent) => `${t.state.gameId}:${e.seq}:${e.text}`
  const shown = powersOfAction(t.g).filter((e) => !closed.has(key(e)))
  if (!shown.length) return null
  return (
    <div role="status" aria-label="What the power did" className="mb-2 flex flex-col gap-1.5">
      {shown.map((e) => (
        <div key={e.seq} className="rounded border border-neutral-700 bg-neutral-900/70 px-2 py-1.5">
          <PowerOutcome
            t={t}
            ev={e}
            onClose={() => {
              closed.add(key(e))
              redraw((n) => n + 1)
            }}
          />
        </div>
      ))}
    </div>
  )
}
