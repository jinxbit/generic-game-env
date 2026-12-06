// Identical units (same type, counter set and values) shown once with a count.

import type { ShieldProps } from './UnitShield.tsx'

/** Groups equal entries (same unit, counter set and values) keeping first-seen order. */
export function groupUnits<T extends ShieldProps>(units: T[]): { unit: T; count: number }[] {
  const out: { key: string; unit: T; count: number }[] = []
  for (const u of units) {
    const key = [u.type, u.set, u.role, u.value, u.front, u.support, u.move].join('|')
    const hit = out.find((x) => x.key === key)
    if (hit) hit.count++
    else out.push({ key, unit: u, count: 1 })
  }
  return out
}
