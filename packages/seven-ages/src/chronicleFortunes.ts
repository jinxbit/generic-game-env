// How each people fares, read by the engine from the harvests (Lior's "7 Ages
// annals: what to build", point 3, with the identity core; PROVISIONAL like
// the core). For the story pass only: the annals never read it.
//
// - Story points: the categories of its own ambition (its harvest glory
//   categories) whose value rose since the last harvest. The narrator reads
//   backwards from them, as historians do: earlier building becomes the
//   preparations.
// - Fidelity and fortune: is it doing what its ambition wants (its renown
//   comes mostly from its own categories, and they grew, or held with its
//   renown from them), and is it actually gaining (its glory this turn at
//   least the table's median, and above its own last turn, or level and
//   above the median)? Four
//   stories: golden age, a proud people falling behind, a people becoming
//   something else, decline.
// - Relative change: its standing moved by two places or more while its own
//   glory stayed about the same: eclipsed, or raised by others' fall.
// - Shifts in where glory comes from: categories it newly gains from, and
//   ones it no longer does. All of them together are its arc.
//
// Every word is in data/chronicleTerms.ts. Pure, deterministic, narrative only.

import { FORTUNES, GLORY_SHIFTS, RELATIVE } from './data/chronicleTerms.ts'
import type { GameState } from './rules.ts'
import type { GloryEntry } from './types.ts'

interface Line { empireId: string; what: string; glory: number; value?: number; missed?: boolean }

/** One people at one harvest. */
export interface Fared {
  empire: string
  turn: number
  /** Glory from its own categories at the harvest. */
  core: number
  /** Glory from elsewhere that turn (immediate glory: trade, progress, deeds). */
  other: number
  /** Its value in each of its categories. */
  values: Record<string, number>
  /** Categories it gained glory from. */
  sources: string[]
}

/** Every harvest in the record, per people, oldest first. */
export function faredByHarvest(state: GameState): Map<number, Map<string, Fared>> {
  const out = new Map<number, Map<string, Fared>>()
  for (const e of state.game.chronicle) {
    if (e.kind !== 'harvest') continue
    const lines = (e.data?.lines ?? []) as Line[]
    const turnGlory = (e.data?.turnGlory ?? []) as GloryEntry[]
    const per = new Map<string, Fared>()
    const get = (id: string) => per.get(id) ?? per.set(id, { empire: id, turn: e.turn, core: 0, other: 0, values: {}, sources: [] }).get(id)!
    for (const id of e.empires ?? []) get(id)
    for (const l of lines) {
      const f = get(l.empireId)
      if (l.value !== undefined) f.values[l.what] = l.value
      if (!l.missed && l.glory > 0) {
        f.core += l.glory
        if (!f.sources.includes(l.what)) f.sources.push(l.what)
      } else if (l.glory < 0) f.core += l.glory
    }
    for (const t of turnGlory) if (t.empireId && t.n > 0) get(t.empireId).other += t.n
    out.set(e.turn, per)
  }
  return out
}

function rankOf(per: Map<string, Fared>, empire: string): number {
  const me = per.get(empire)!
  const total = me.core + me.other
  return [...per.values()].filter((f) => f.core + f.other > total).length + 1
}

/** The engine's reading of how each people fared in turns `from` to `to`, as brief lines. */
export function fortuneLines(state: GameState, from: number, to: number, name: (id: string) => string): string[] {
  const harvests = faredByHarvest(state)
  const turns = [...harvests.keys()].sort((a, b) => a - b)
  const out: string[] = []
  for (const turn of turns.filter((t) => t >= from && t <= to)) {
    const per = harvests.get(turn)!
    const prevTurn = turns.filter((t) => t < turn).at(-1)
    const prev = prevTurn === undefined ? undefined : harvests.get(prevTurn)
    const totals = [...per.values()].map((f) => f.core + f.other).sort((a, b) => a - b)
    const median = totals[Math.floor((totals.length - 1) / 2)] ?? 0
    const lines: string[] = []
    for (const f of [...per.values()].sort((a, b) => a.empire.localeCompare(b.empire))) {
      const p = prev?.get(f.empire)
      const bits: string[] = []
      const rose = p ? Object.keys(f.values).filter((k) => f.values[k] > (p.values[k] ?? 0)) : []
      const fell = p ? Object.keys(p.values).filter((k) => (f.values[k] ?? 0) < p.values[k]) : []
      if (rose.length) bits.push(`${GLORY_SHIFTS.storyPoint}: ${rose.join(', ')}`)
      if (fell.length) bits.push(`${GLORY_SHIFTS.lessOf}: ${fell.join(', ')}`)
      const total = f.core + f.other
      const faithful = f.core > 0 && f.core >= f.other && (p ? rose.length > fell.length || (rose.length === 0 && fell.length === 0 && f.core >= p.core) : true)
      const gaining = total > 0 && total >= median && (!p || total > p.core + p.other || (total === p.core + p.other && total > median))
      bits.push(faithful ? (gaining ? FORTUNES.goldenAge : FORTUNES.fallingBehind) : gaining ? FORTUNES.becoming : FORTUNES.decline)
      if (p && prev) {
        const steady = Math.abs(f.core + f.other - (p.core + p.other)) <= 1
        const move = rankOf(prev, f.empire) - rankOf(per, f.empire)
        if (steady && move <= -2) bits.push(RELATIVE.eclipsed)
        if (steady && move >= 2) bits.push(RELATIVE.raised)
        const gained = f.sources.filter((s) => !p.sources.includes(s))
        const lost = p.sources.filter((s) => !f.sources.includes(s))
        if (gained.length) bits.push(`${GLORY_SHIFTS.newSource}: ${gained.join(', ')}`)
        if (lost.length) bits.push(`${GLORY_SHIFTS.lostSource}: ${lost.join(', ')}`)
      }
      lines.push(`  - the ${name(f.empire)} (\`empire:${f.empire}\`): ${bits.join('; ')}`)
    }
    if (lines.length) out.push(`- At the end of turn ${turn}:`, ...lines)
  }
  return out
}
