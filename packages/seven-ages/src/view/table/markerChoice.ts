// Choosing the markers of a turn, and where the Wild card goes (Lior, 30 Dec
// 2026): an action whose own marker is already on another row is placed with
// the Wild card by itself, so W seldom needs pressing. Pressing W keeps the
// action the row already has, and pressing it again hands the Wild card to the
// row that holds the same action's own marker. No row keeps the Wild card
// once the marker it stood in for is free again.
//
// Pure: ./Orders.tsx MarkersFlow shows what a press would do before it's made.

import type { ActionKind, MarkerFace } from '../../types.ts'

/** One marker being chosen: `key` is an empire id, or loose-<i> for one in front of the player. `plan`: what a Wild card really is; without one it is asked at every action. */
export interface MarkerRow {
  key: string
  face: MarkerFace | null
  plan?: ActionKind
}

/** How many markers of `face` are still unplaced. */
export const leftOf = (rows: readonly MarkerRow[], pool: readonly MarkerFace[], face: MarkerFace): number => pool.filter((f) => f === face).length - rows.filter((r) => r.face === face).length

/** The action a row stands for, whichever marker shows it. */
export const actionOf = (r: MarkerRow | undefined): ActionKind | null => (!r || r.face === null ? null : r.face === 'wild' ? (r.plan ?? null) : r.face)

const put = (rows: readonly MarkerRow[], key: string, face: MarkerFace | null, plan?: ActionKind | null): MarkerRow[] => rows.map((r) => (r.key !== key ? r : face === 'wild' && plan ? { key, face, plan } : { key, face }))

/** Rows whose Wild card stood in for a marker that `after` has set free again get that marker. */
function settle(before: readonly MarkerRow[], after: MarkerRow[], pool: readonly MarkerFace[], pressed?: string): MarkerRow[] {
  let next = after
  for (const r of after) {
    if (r.key === pressed || r.face !== 'wild' || !r.plan) continue
    if (leftOf(before, pool, r.plan) <= 0 && leftOf(next, pool, r.plan) > 0) next = put(next, r.key, r.plan)
  }
  return next
}

/** The marker taken off a row (the row stays, empty). */
export const clearRow = (rows: readonly MarkerRow[], key: string, pool: readonly MarkerFace[]): MarkerRow[] => settle(rows, put(rows, key, null), pool)

/** A marker in front of the player removed; the ones after it move up. */
export function removeLoose(rows: readonly MarkerRow[], index: number, pool: readonly MarkerFace[]): MarkerRow[] {
  const kept = clearRow(rows, `loose-${index}`, pool).filter((r) => r.key !== `loose-${index}`)
  let i = 0
  return kept.map((r) => (r.key.startsWith('loose-') ? { ...r, key: `loose-${i++}` } : r))
}

/** With no Wild card spare: the rows with one taken back from a row whose action's own marker is free, or null. */
function freeWild(rows: readonly MarkerRow[], pool: readonly MarkerFace[]): MarkerRow[] | null {
  const r = rows.find((x) => x.face === 'wild' && x.plan && leftOf(rows, pool, x.plan) > 0)
  return r ? put(rows, r.key, r.plan!) : null
}

/** The rows after `face` is pressed on row `key`, or null when it can't be placed there. */
export function pressFace(rows: readonly MarkerRow[], key: string, face: MarkerFace, pool: readonly MarkerFace[]): MarkerRow[] | null {
  const at = rows.findIndex((r) => r.key === key)
  if (at < 0) return null
  const row = rows[at]
  const has = actionOf(row)
  const without = put(rows, key, null)
  /** The next row after this one holding `a`'s own marker. */
  const twin = (a: ActionKind) => [...rows.slice(at + 1), ...rows.slice(0, at)].find((r) => r.face === a)

  if (face === 'wild') {
    if (row.face === 'wild') {
      if (!has) return clearRow(rows, key, pool)
      if (leftOf(rows, pool, has) > 0) return put(rows, key, has)
      const other = twin(has)
      return other ? put(put(rows, other.key, 'wild', has), key, has) : null
    }
    if (leftOf(rows, pool, 'wild') > 0) return settle(rows, put(rows, key, 'wild', has), pool, key)
    // The Wild card stands for this same action on another row: the two change places.
    const same = has && rows.find((r) => r.face === 'wild' && r.plan === has)
    if (same) return put(put(rows, same.key, has), key, 'wild', has)
    const freed = freeWild(without, pool)
    return freed && put(freed, key, 'wild', has)
  }

  // The action the row already has: off again.
  if (has === face) return clearRow(rows, key, pool)
  // A Wild card not yet set to an action: this is what it really is.
  if (row.face === 'wild' && !has) return put(rows, key, 'wild', face)
  if (leftOf(without, pool, face) > 0) return settle(rows, put(rows, key, face), pool, key)
  const spare = leftOf(without, pool, 'wild') > 0 ? without : freeWild(without, pool)
  return spare && settle(rows, put(spare, key, 'wild', face), pool, key)
}
