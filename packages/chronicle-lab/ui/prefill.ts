// New run prefilled from a link (`#/prefill/<json>`): what a suggestion on
// the Options page opens, an input with the recipes, step options and model
// it asks for. Kept apart from the screens so both can import it.
import type { Prefill } from '../src/overview.ts'

export const prefillLink = (p: Prefill) => `#/prefill/${encodeURIComponent(JSON.stringify(p))}`

export function readPrefill(text: string): Prefill | undefined {
  try {
    return JSON.parse(text) as Prefill
  } catch {
    return undefined
  }
}
