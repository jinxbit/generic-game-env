// A card's starting ages, compactly: shared by the hand cards and the action
// forms' card dropdowns.

/** "1", "2–5", "1, 2, 6, 7", or "any" for all seven. */
export function agesText(ages: number[]): string {
  const sorted = [...new Set(ages)].sort((a, b) => a - b)
  if (sorted.length === 0) return '—'
  if (sorted.length === 7) return 'any'
  const runs: string[] = []
  let start = sorted[0]
  let prev = sorted[0]
  for (const a of [...sorted.slice(1), Infinity]) {
    if (a === prev + 1) {
      prev = a
      continue
    }
    runs.push(start === prev ? `${start}` : prev === start + 1 ? `${start}, ${prev}` : `${start}–${prev}`)
    start = prev = a
  }
  return runs.join(', ')
}
