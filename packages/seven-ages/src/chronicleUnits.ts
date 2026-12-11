// Unit histories: the soldiers who keep turning up (Lior, 11 Dec 2026: "can
// specific units be traced, and their histories given as well?").
//
// A unit keeps its id from its building to its end, and the chronicle events
// name the ids they moved: `built` (data.units[].ids), `movement`
// (data.moves[].unitIds), `battle` (data.units.active/defender: lived, fell)
// and `rearmed` (data.unitIds). Read in order, they are each unit's life.
//
// Units raised together that went everywhere together are one company, named
// by its first unit's id (`unit:u12`). Only a company that has done something
// worth telling is offered to the annals: it lived through a battle, or fought
// in two. Every spearman does not get a history.
//
// The story names no unit types (the engine story never does): a company is
// where it was raised and what it went through. Pure, no I/O.

import type { GameState } from './rules.ts'
import type { ChronicleEvent } from './types.ts'

export interface UnitStep {
  seq: number
  turn: number
  kind: 'built' | 'movement' | 'battle' | 'rearmed'
  /** Where it happened (for a march, where it ended). */
  area: string | null
  /** In the story's words: "raised in Egypt", "fought at Nubia and lived". */
  what: string
  /** In a battle: whether it lived. */
  lived?: boolean
}

export interface Company {
  /** `unit:` and its first unit's id. */
  id: string
  /** Every unit in it (unit ids). */
  members: string[]
  empire: string | null
  steps: UnitStep[]
  battles: number
  /** The event it fell in (all its units), if it did. */
  fell: number | null
  /** Worth a history: lived through a battle, or fought in two. */
  notable: boolean
}

type Lives = Map<string, { empire: string | null; steps: UnitStep[] }>

/** Each unit's life from the chronicle, up to and including event `through` (all of it when omitted). */
function unitLives(state: GameState, through = Infinity): Lives {
  const place = (a: string | null | undefined) => (a ? state.game.map.areas.find((x) => x.id === a)?.name ?? a : '')
  const lives: Lives = new Map()
  const add = (id: string, empire: string | null, step: UnitStep) => {
    const life = lives.get(id) ?? { empire, steps: [] }
    if (!life.empire) life.empire = empire
    life.steps.push(step)
    lives.set(id, life)
  }
  for (const e of state.game.chronicle) {
    if (e.seq > through) break
    const base = { seq: e.seq, turn: e.turn }
    const empire = e.empires?.[0] ?? null
    if (e.kind === 'built') {
      for (const u of (e.data?.units as { area: string; ids?: string[] }[] | undefined) ?? []) for (const id of u.ids ?? []) add(id, empire, { ...base, kind: 'built', area: u.area, what: `raised in ${place(u.area)}` })
    } else if (e.kind === 'movement') {
      for (const m of (e.data?.moves as { from: string; to: string; by: string; unitIds?: string[] }[] | undefined) ?? []) {
        const how = m.by === 'sea' ? 'crossed by sea' : m.by === 'air' ? 'flew' : 'marched'
        for (const id of m.unitIds ?? []) add(id, empire, { ...base, kind: 'movement', area: m.to, what: `${how} from ${place(m.from)} to ${place(m.to)}` })
      }
    } else if (e.kind === 'battle') {
      const units = e.data?.units as Record<'active' | 'defender', { lived: string[]; fell: string[] }> | undefined
      if (!units) continue
      const area = e.areas?.[0] ?? null
      const sides: ['active' | 'defender', string | null][] = [['active', e.empires?.[0] ?? null], ['defender', e.empires?.[1] ?? null]]
      for (const [side, who] of sides) {
        for (const id of units[side]?.lived ?? []) add(id, who, { ...base, kind: 'battle', area, what: `fought at ${place(area)} and lived`, lived: true })
        for (const id of units[side]?.fell ?? []) add(id, who, { ...base, kind: 'battle', area, what: `fell at ${place(area)}`, lived: false })
      }
    } else if (e.kind === 'rearmed') {
      for (const id of (e.data?.unitIds as string[] | undefined) ?? []) add(id, empire, { ...base, kind: 'rearmed', area: e.areas?.[0] ?? null, what: 'rearmed' })
    }
  }
  return lives
}

const num = (id: string) => Number(id.replace(/^\D+/, '')) || 0

/** The companies of the game, up to and including event `through`: units with the same life, grouped. */
export function companies(state: GameState, through = Infinity): Company[] {
  const groups = new Map<string, { members: string[]; empire: string | null; steps: UnitStep[] }>()
  for (const [id, life] of unitLives(state, through)) {
    // The same events, and the same fate in each (a unit that fell parts from one that lived).
    const key = `${life.empire}|${life.steps.map((s) => `${s.seq}${s.lived === false ? 'x' : ''}`).join(',')}`
    const g = groups.get(key) ?? { members: [], empire: life.empire, steps: life.steps }
    g.members.push(id)
    groups.set(key, g)
  }
  return [...groups.values()]
    .map((g) => {
      const members = g.members.sort((a, b) => num(a) - num(b))
      const battles = g.steps.filter((s) => s.kind === 'battle')
      const fell = battles.find((s) => s.lived === false)?.seq ?? null
      return { id: `unit:${members[0]}`, members, empire: g.empire, steps: g.steps, battles: battles.length, fell, notable: battles.some((s) => s.lived) || battles.length >= 2 }
    })
    .sort((a, b) => num(a.members[0]) - num(b.members[0]))
}

/** The unit ids an event names: built, moved, fought or rearmed. */
export function unitsOfEvent(e: ChronicleEvent): string[] {
  const d = e.data ?? {}
  if (e.kind === 'built') return ((d.units as { ids?: string[] }[] | undefined) ?? []).flatMap((u) => u.ids ?? [])
  if (e.kind === 'movement') return ((d.moves as { unitIds?: string[] }[] | undefined) ?? []).flatMap((m) => m.unitIds ?? [])
  if (e.kind === 'battle') {
    const u = d.units as Record<string, { lived: string[]; fell: string[] }> | undefined
    return u ? Object.values(u).flatMap((s) => [...s.lived, ...s.fell]) : []
  }
  if (e.kind === 'rearmed') return (d.unitIds as string[] | undefined) ?? []
  return []
}

/**
 * The veterans in these events: companies with a history worth telling from
 * before the first of them (their units take part in the events).
 */
export function veteransIn(state: GameState, events: number[]): Company[] {
  if (!events.length) return []
  const first = Math.min(...events)
  const ids = new Set(state.game.chronicle.filter((e) => events.includes(e.seq)).flatMap(unitsOfEvent))
  if (!ids.size) return []
  return companies(state, first - 1).filter((c) => c.notable && c.fell === null && c.members.some((m) => ids.has(m)))
}

/** A company's history in one line: "raised in Egypt (period 3); fought at Egypt and lived (period 4)". */
export function companyLine(c: Company): string {
  return c.steps.map((s) => `${s.what} (period ${s.turn}, #${s.seq})`).join('; ')
}
