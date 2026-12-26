// A plan not yet sent, kept in this browser (localStorage) so a reload or a
// closed tab doesn't lose it (Lior, 13 Dec 2026). The table's planners — a
// Manoeuvre (./useMovePlan.ts), a Civilise (./table/useCivilisePlan.ts), a
// build or upkeep (./table/useBuildPlan.ts) — save their parts on every change
// and open with them again.
//
// One entry per room, player, empire and kind of plan, stamped with the game
// as it was when the plan was made: the length of the action log and the
// time of its last entry. Once the game moves on (any action, an Undo
// included), the stamp no longer matches and the plan is stale: it is
// dropped, not offered (a Manoeuvre's outlives a card played meanwhile:
// planStamps). A plan that matches is still tried by the rules
// before it is used (each planner does that), so nothing illegal comes back.

import type { GameState } from '../rules.ts'

const PREFIX = 'seven-ages:plan:'
/** Plans of other rooms are swept away after this long. */
const MAX_AGE = 14 * 24 * 3600 * 1000

interface Saved<T> {
  stamp: string
  savedAt: number
  parts: T
}

/** The game as it stands, for telling a saved plan made on it from a stale one. */
export function planStamp(state: GameState, at = state.actionHistory.length): string {
  return `${at}@${state.actionHistory[at - 1]?.timestamp ?? ''}`
}

/** What may happen in the middle of planning without ending it: a card played on its own (and the others' answers to it), a reserve placed, a note. */
const KEEPS_PLAN = new Set<string>(['PLAY_EVENT', 'REACT', 'PLACE_RESERVE', 'ANSWER_ARTEFACT', 'SET_CANAL', 'ASK_REACTION', 'NOTE', 'STANCE'])

/** The stamps a plan may still have been made on: the game now, and before each such action just taken. */
export function planStamps(state: GameState): string[] {
  let at = state.actionHistory.length
  const out = [planStamp(state)]
  while (at > 0 && KEEPS_PLAN.has(state.actionHistory[at - 1].action.type)) out.push(planStamp(state, --at))
  return out
}

export function planKey(state: GameState, player: string, empire: string | null, kind: string): string {
  return `${PREFIX}${state.gameId}:${player}:${empire ?? '-'}:${kind}`
}

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

/** The plan saved under `key` on one of the `stamps`, or null (a stale one is removed). */
export function loadPlan<T>(key: string, stamps: string[]): T | null {
  const ls = storage()
  if (!ls) return null
  try {
    const raw = ls.getItem(key)
    if (!raw) return null
    const saved = JSON.parse(raw) as Saved<T>
    if (stamps.includes(saved.stamp)) return saved.parts
    ls.removeItem(key)
  } catch {
    ls.removeItem(key)
  }
  return null
}

export function savePlan<T>(key: string, stamp: string, parts: T): void {
  const ls = storage()
  if (!ls) return
  try {
    ls.setItem(key, JSON.stringify({ stamp, savedAt: Date.now(), parts } satisfies Saved<T>))
    sweep(ls, key, stamp)
  } catch {
    // Storage full or blocked: the plan just isn't kept.
  }
}

/** Drop this room's plans made on an earlier game (only the step being planned now can have one), and old plans of other rooms. */
function sweep(ls: Storage, key: string, stamp: string) {
  const room = key.slice(0, key.indexOf(':', PREFIX.length) + 1)
  const now = Date.now()
  for (let i = ls.length - 1; i >= 0; i--) {
    const k = ls.key(i)
    if (!k || k === key || !k.startsWith(PREFIX)) continue
    try {
      const s = JSON.parse(ls.getItem(k) ?? '') as Saved<unknown>
      const [n] = stamp.split('@')
      const [m] = s.stamp.split('@')
      if (k.startsWith(room) ? Number(m) < Number(n) - 1 : now - s.savedAt > MAX_AGE) ls.removeItem(k)
    } catch {
      ls.removeItem(k)
    }
  }
}
