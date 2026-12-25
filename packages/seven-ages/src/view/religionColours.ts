// Each religion's colour on the map: its temples, holy sites and land.

import type { Religion } from '../types.ts'

export const RELIGION_COLOUR: Record<Religion, string> = {
  buddhism: '#f59e0b',
  christianity: '#e5e7eb',
  // Not red: that reads as disorder on the map (Lior, 20 Dec 2026).
  confucianism: '#c084fc',
  hinduism: '#f97316',
  islam: '#22c55e',
  judaism: '#3b82f6',
  pantheism: '#a3e635',
}
