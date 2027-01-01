// The Battles map mode (Lior, 1 Jan 2027: "Add battle history map mode"):
// where the game's battles were fought. Each area fought over has a figure,
// how many battles it saw, in the colour of who won the last one, and land is
// shaded by how long ago that was, from dark (the game's first battles) to
// bright (the latest). The key lists the battles, the latest first, and can
// keep the map to one empire's; an area's details list its own, each opening
// its result.
//
// Everything comes from the chronicle's 'battle' events, which every game
// keeps whole and every player may read, so it needs no walk through the past
// (./worldHistory.ts). While an empire is followed through its history the map
// shows only the battles fought by then (`Table.told`).

import type { AreaId, ChronicleEvent, EmpireId } from '../../types.ts'
import { useState } from 'react'
import { KINGDOM_FILL, unitColour } from '../Board.tsx'
import { swatch } from '../counterStripes.tsx'
import { mixColour } from '../mixColour.ts'
import type { Table } from './context.ts'
import { count, everyEmpire } from './empireHistory.ts'
import type { ValueMap } from './valueModes.tsx'

/** A side of a battle: an empire, perhaps fallen since, or a neutral kingdom. */
type Side = EmpireId | 'kingdom'

export interface PastBattle {
  seq: number
  turn: number
  area: AreaId
  attacker: Side
  defender: Side
  /** Null when both armies were destroyed; undefined when it wasn't recorded. */
  winner: Side | null | undefined
  /** Units lost, the attacker's first. */
  losses: [number, number] | null
}

/** From the earliest battle on the map to the latest. Not red (disorder), nor a colour of another mode's scale. */
export const BATTLE_RAMP: [string, string] = ['#4a0d3a', '#f9a8d4']
const NOBODY = '#6b7280'
/** How many of an area's battles its pop-up has room for; a panel lists them all. */
const IN_TIP = 4
/** How many the key lists at first, and with each "Show more". */
const IN_KEY = 20

/** The game's battles in the order fought, all or one empire's. */
export function pastBattles(chronicle: readonly ChronicleEvent[], of: EmpireId | null = null): PastBattle[] {
  return chronicle.flatMap((e): PastBattle[] => {
    const area = e.areas?.[0]
    if (e.kind !== 'battle' || !area || (of && !e.empires?.includes(of))) return []
    const d = (e.data ?? {}) as { winner?: 'active' | 'defender' | null; losses?: { active: number; defender: number } }
    // `empires` names the attacker first and leaves a kingdom out; a kingdom only ever defends.
    const [attacker, defender = 'kingdom'] = (e.empires ?? []) as Side[]
    if (!attacker) return []
    return [{ seq: e.seq, turn: e.turn, area, attacker, defender, winner: d.winner === 'active' ? attacker : d.winner === 'defender' ? defender : d.winner, losses: d.losses ? [d.losses.active, d.losses.defender] : null }]
  })
}

/** The chronicle as far as the moment the table shows. */
const chronicleOf = (t: Table) => t.told?.() ?? t.g.chronicle

const empireOf = (t: Table, id: Side) => (id === 'kingdom' ? undefined : (t.g.empires[id] ?? t.g.fallen.find((e) => e.id === id)))
const colourOf = (t: Table, who: Side | null | undefined) => {
  if (who === 'kingdom') return KINGDOM_FILL
  const e = who ? empireOf(t, who) : undefined
  return e ? unitColour(e.counterSet) : NOBODY
}

export function battleMap(t: Table, of: EmpireId | null): ValueMap {
  const battles = pastBattles(chronicleOf(t), of)
  const turns = battles.map((b) => b.turn)
  const scale = { low: turns[0] ?? 0, high: turns.at(-1) ?? 0 }
  const land = new Set(t.g.map.areas.filter((a) => a.kind === 'land').map((a) => a.id))
  const out: ValueMap = { tint: {}, figures: {}, scale }
  for (const b of battles) {
    // In the order fought, so the last one there has the say.
    if (land.has(b.area)) out.tint[b.area] = mixColour(...BATTLE_RAMP, scale.high > scale.low ? (b.turn - scale.low) / (scale.high - scale.low) : 1)
    out.figures![b.area] = { text: String(Number(out.figures![b.area]?.text ?? 0) + 1), colour: colourOf(t, b.winner) }
  }
  return out
}

const bare = (name: string) => name.replace(/^The /, '')

/** "Romans beat Celts", each with its colour, then the units lost. */
function Told({ t, b }: { t: Table; b: PastBattle }) {
  const side = (id: Side) => (
    <span className="whitespace-nowrap">
      <span className="mr-1 inline-block h-2.5 w-2.5 rounded-sm align-[-1px]" style={{ background: swatch(colourOf(t, id)) }} aria-hidden />
      <strong>{id === 'kingdom' ? 'Neutral kingdom' : bare(t.empireName(id))}</strong>
    </span>
  )
  const verb = b.winner === undefined ? 'attacked' : b.winner === null ? 'and' : b.winner === b.attacker ? 'beat' : 'lost to'
  return (
    <>
      {side(b.attacker)} {verb} {side(b.defender)}
      {b.winner === null && ': both armies destroyed'}
      {b.losses && <span className="text-neutral-400"> · lost {b.losses[0]} and {b.losses[1]}</span>}
    </>
  )
}

const ROW = 'block w-full rounded px-1 py-0.5 text-left leading-snug hover:bg-neutral-800'

/** An area's battles on its card while the Battles map is on, the latest first. `inline`: in a panel, where each opens its result; a pop-up only tells the latest few. */
export function AreaBattles({ t, area, inline }: { t: Table; area: AreaId; inline: boolean }) {
  const all = pastBattles(chronicleOf(t)).filter((b) => b.area === area).reverse()
  const line = (b: PastBattle) => (
    <>
      <span className="text-pink-300">Turn {b.turn}</span> <Told t={t} b={b} />
    </>
  )
  return (
    <div className="my-1" data-testid="area-battles">
      <div className="text-neutral-400">{all.length ? `${count(all.length, 'battle')} fought here` : 'No battle fought here'}</div>
      <ul>
        {(inline ? all : all.slice(0, IN_TIP)).map((b) => (
          <li key={b.seq}>
            {inline ? (
              <button type="button" data-key-role="info" className={ROW} title="Open the battle’s result" onClick={() => t.setBattleResult(b.seq)}>
                {line(b)}
              </button>
            ) : (
              line(b)
            )}
          </li>
        ))}
      </ul>
      {!inline && all.length > IN_TIP && <div className="text-neutral-500">and {all.length - IN_TIP} earlier</div>}
    </div>
  )
}

/** The mode's key: the scale, whose battles are shown, and the battles; folded on a phone at first, with the scale still in sight, like the other modes'. */
export function BattleKey({ t, map, of, setOf, compact = false }: { t: Table; map: ValueMap; of: EmpireId | null; setOf: (id: EmpireId | null) => void; compact?: boolean }) {
  const [open, setOpen] = useState(!compact)
  const [most, setMost] = useState(IN_KEY)
  const chronicle = chronicleOf(t)
  const every = pastBattles(chronicle)
  const battles = (of ? pastBattles(chronicle, of) : every).reverse()
  const fought = new Set(every.flatMap((b) => [b.attacker, b.defender]))
  const { low, high } = map.scale!
  return (
    <div className={`pointer-events-auto max-w-xs rounded border border-neutral-700 bg-neutral-900/90 px-2 py-1.5 text-xs text-neutral-200 ${compact ? 'self-start' : ''}`} role="group" aria-label="Battles fought">
      <button type="button" className="flex w-full items-center justify-between gap-2 text-left text-neutral-300 hover:text-white" aria-expanded={open} onClick={() => setOpen(!open)} title={open ? 'Hide the key' : 'Show the key'}>
        <span className="font-semibold">
          Battles fought{of && ` by ${bare(t.empireName(of))}`}: {battles.length}
        </span>
        <span aria-hidden>{open ? '▴' : '▾'}</span>
      </button>
      {battles.length > 0 && (
        <div className="mt-1 flex items-center gap-1.5 whitespace-nowrap tabular-nums">
          {high > low && (
            <>
              turn {low}
              <span className="h-2.5 w-24 rounded-sm" style={{ background: `linear-gradient(to right, ${BATTLE_RAMP.join(', ')})` }} aria-hidden />
            </>
          )}
          turn {high}
        </div>
      )}
      {open && (
        <>
          <div className="mt-1 text-[11px] leading-snug text-neutral-400">How many battles each area saw, in the colour of who won the last one. The brighter the land, the later that was.</div>
          {fought.size > 0 && (
            <select
              aria-label="Whose battles"
              className="mt-1 w-full rounded border border-neutral-700 bg-neutral-900 px-1 py-1 text-neutral-200"
              value={of ?? ''}
              onChange={(e) => {
                setOf(e.target.value || null)
                setMost(IN_KEY)
              }}
            >
              <option value="">Every empire’s battles</option>
              {everyEmpire(t.g)
                .filter((x) => fought.has(x.empire.id) || x.empire.id === of)
                .map(({ empire, fallen }) => (
                  <option key={empire.id} value={empire.id}>
                    {bare(empire.name)}
                    {fallen ? ' (fallen)' : ''}
                  </option>
                ))}
            </select>
          )}
          <ul className="mt-1 max-h-[32vh] overflow-y-auto" aria-label="Battles, the latest first">
            {battles.slice(0, most).map((b) => (
              <li key={b.seq}>
                <button
                  type="button"
                  data-key-role="info"
                  className={ROW}
                  title="Show it on the map"
                  onClick={() => {
                    t.showAreas([b.area])
                    t.setLastArea(b.area)
                    // On a phone the list covers the place.
                    if (compact) setOpen(false)
                  }}
                >
                  <span className="text-pink-300">Turn {b.turn}</span> · {t.areaName(b.area)}
                  <br />
                  <Told t={t} b={b} />
                </button>
              </li>
            ))}
            {battles.length > most && (
              <li>
                <button type="button" data-key-role="info" className={`${ROW} text-neutral-400`} onClick={() => setMost(most + IN_KEY)}>
                  Show more ({battles.length - most} earlier)
                </button>
              </li>
            )}
          </ul>
          {!battles.length && <div className="mt-1 text-neutral-400">No battle yet.</div>}
        </>
      )}
    </div>
  )
}
