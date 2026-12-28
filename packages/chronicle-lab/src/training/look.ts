// What an empire has of each thing the AI weighs, counted by the AI itself:
// an empire's worth in means is a sum of weight times amount, so asking for it
// with one weight at 1 and the others at 0 gives the amount.
import { contextFor, Evaluator, WEIGHTS, type GameState } from '@game-platform/seven-ages/training'
import type { TurnRow } from './types.ts'

/** The weights whose amounts can be read off a position. */
export const MEANS = ['land', 'income', 'unit', 'level', 'leader', 'elite', 'artefact', 'disorder', 'capital'] as const

interface Inside {
  means(ctx: unknown, e: unknown, census: unknown, add: (part: string, glory: number) => void): void
  census(ctx: unknown): unknown
}

export function lookAt(state: GameState, ids: string[]): TurnRow[] {
  const ctx = contextFor(state, null)
  const ev = new Evaluator(ctx, ids[0])
  const inside = ev as unknown as Inside
  const census = inside.census(ctx)
  const rates = ev.harvest(ctx)
  const early = ev.early()
  const worth = (e: unknown) => {
    let sum = 0
    inside.means(ctx, e, census, (_, glory) => { sum += glory })
    return sum
  }
  const kept = { ...WEIGHTS }
  const rows: TurnRow[] = []
  try {
    for (const e of Object.values(ctx.g.empires)) {
      for (const k of MEANS) WEIGHTS[k] = 0
      const none = worth(e)
      const has: Record<string, number> = { money: e.money }
      for (const k of MEANS) {
        WEIGHTS[k] = 1
        has[k] = early ? Math.round((100 * (worth(e) - none)) / early) / 100 : 0
        WEIGHTS[k] = 0
      }
      rows.push({ turn: ctx.g.turn, empire: e.id, seat: ids.indexOf(e.owner), rate: Math.round(100 * (rates.get(e.id) ?? 0)) / 100, has, later: [] })
    }
  } finally {
    Object.assign(WEIGHTS, kept)
  }
  return rows
}
