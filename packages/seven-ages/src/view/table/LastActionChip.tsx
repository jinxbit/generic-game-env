/**
 * What each empire did with its marker last time it acted, for a line beside
 * it in the action selection (./Orders.tsx MarkersFlow; Lior, 17 Dec 2026).
 *
 * Read from the chronicle, which is public: an 'action' event is written for
 * every marker flipped on an empire (engine/turn.ts flip), and a Forum pass
 * is a 'power' event (`data.power` 'forum', `use` 'bank'). So nothing secret
 * is shown, and a face-down marker never is. The latest turn in which the
 * empire acted counts; several flips that turn (a Time Wrinkle, a +1 go) are
 * all listed, in order.
 */
import { ACTION_LABEL } from '../../engine/turn.ts'
import type { ActionKind, EmpireId, GameData } from '../../types.ts'

export interface LastAction {
  turn: number
  /** In the order taken; 'pass' for a Forum pass. */
  actions: (ActionKind | 'pass')[]
}

/** Each empire's actions in the latest turn it acted, by empire. */
export function lastActions(g: GameData): Map<EmpireId, LastAction> {
  const out = new Map<EmpireId, LastAction>()
  for (const ev of g.chronicle) {
    const id = ev.empires?.[0]
    if (!id) continue
    const what = ev.kind === 'action' ? (ev.data?.action as ActionKind | undefined) : ev.kind === 'power' && ev.data?.power === 'forum' && ev.data?.use === 'bank' ? 'pass' : undefined
    if (!what) continue
    const had = out.get(id)
    if (had && had.turn === ev.turn) had.actions.push(what)
    else out.set(id, { turn: ev.turn, actions: [what] })
  }
  return out
}

/** Short, as on the marker buttons beside it; the full name is in the title. */
const SHORT: Record<ActionKind, string> = { start: 'Start', production: 'Production', trade: 'Trade', manoeuvre: 'Manoeuvre', destiny: 'Destiny', civilise: 'Civilise', discard: 'Discard' }
const label = (a: ActionKind | 'pass', short = false) => (a === 'pass' ? 'Pass (Forum)' : short ? SHORT[a] : ACTION_LABEL[a])

/** "Last: Trade" (or "T3: Trade" when it last acted before the previous turn); nothing if it never acted. */
export function LastActionChip({ id, last, turn }: { id: EmpireId; last: Map<EmpireId, LastAction>; turn: number }) {
  const l = last.get(id)
  if (!l) return null
  const what = l.actions.map((a) => label(a)).join(', ')
  const when = l.turn === turn - 1 ? 'last turn' : l.turn === turn ? 'this turn' : `turn ${l.turn}`
  return (
    <span className="shrink-0 rounded bg-neutral-800/80 px-1 text-[11px] text-neutral-400" title={`Its last action (${when}): ${what}`} aria-label={`Last action, ${when}: ${what}`}>
      {l.turn === turn - 1 ? 'Last' : `T${l.turn}`}: <strong className="text-neutral-200">{l.actions.map((a) => label(a, true)).join(', ')}</strong>
    </span>
  )
}
