// "Remove disorder before you end?" (Lior, 25 Dec 2026: "when moves are
// submitted but it is possible to remove disorder, ask again about it
// specifically"). Once a Manoeuvre's moves are sent, and the rules would still
// let the empire calm an area, the Orders ask about that alone
// (./Orders.tsx DisorderQuestion) and the button that ends the movement waits
// for the answer; on a phone the Orders come up for it (./MapTable.tsx
// MobileTable). "Move more units" puts the question off until more moves are
// sent or the movement is ended, so ending can't pass it by, even when nothing
// moved. A destination opened on the map puts it aside while it is open.

import { useMemo, useState } from 'react'
import type { GameState } from '../../rules.ts'
import type { AreaId, PlayerId } from '../../types.ts'
import { problem } from '../probe.ts'
import { sentMoves } from '../sentMoves.ts'
import type { MovePlan } from '../useMovePlan.ts'

export interface DisorderAsk {
  /** The question is on show. */
  open: boolean
  /** The areas the rules would let the empire calm now. */
  areas: AreaId[]
  /** Goes up each time End is pressed with the question unanswered, so the phone brings the Orders up again. */
  asked: number
  /** Ask now: End was pressed. */
  ask: () => void
  /** Not yet: more units to move first. */
  later: () => void
}

/** The areas whose disorder the manoeuvring empire may remove now. */
export function calmable(state: GameState, me: PlayerId | null): AreaId[] {
  const s = state.game.step
  if (!me || state.status !== 'active' || s.kind !== 'move' || s.player !== me) return []
  return s.startControl.filter((area) => state.game.areas[area]?.disordered && problem(state, { type: 'REMOVE_DISORDER', playerId: me, area }) === null)
}

export function useDisorderAsk(state: GameState, me: PlayerId | null, moving: MovePlan | null): DisorderAsk {
  const areas = useMemo(() => calmable(state, me), [state, me])
  const sent = useMemo(() => sentMoves(state, me).moves.length > 0, [state, me])
  const s = state.game.step
  // Another submission (counted over the whole log, so an Undo doesn't bring an old answer back) or another pass of movement asks afresh.
  const key = useMemo(() => `${s.kind === 'move' ? `${s.marker}|${s.pass}` : ''}|${state.actionHistory.filter((x) => x.action.type === 'MOVES' || x.action.type === 'MOVE').length}`, [state, s])
  const [answer, setAnswer] = useState<{ key: string; asking: boolean; n: number }>({ key: '', asking: false, n: 0 })
  const free = moving?.source === 'manoeuvre' && !moving.target && !moving.plan.length && !moving.events.length
  return {
    open: Boolean(free && areas.length && (answer.key === key ? answer.asking : sent)),
    areas,
    asked: answer.n,
    ask: () => {
      moving?.setTarget(null)
      setAnswer((x) => ({ key, asking: true, n: x.n + 1 }))
    },
    later: () => setAnswer((x) => ({ key, asking: false, n: x.n })),
  }
}
