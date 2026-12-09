// The game record beside the annals (Lior, 9 Dec 2026: "I also want the game
// logs (input for the annals) to be visible in annal explorer ... If they
// are annals, they should be hidden from the narration.").
//
// For the explorer only: the engine's own events of a subject, turn by turn,
// each marked with the annal entry that tells it (or as not yet told). They
// are never stored as annals and no brief reads this module, so the
// critique, the sources, the chapters, the wiki and the podcasts never see
// them, like the engine's account of an entry (chronicleSources.ts
// engineAccount).
//
// Pure — no React, no I/O.

import { recordPeople } from './chronicleRecords.ts'
import { subjectAnnals, subjectRef } from './chronicleSources.ts'
import type { GameState } from './rules.ts'
import type { ChronicleEvent } from './types.ts'

/** Engine bookkeeping that says nothing about a subject's story. */
const QUIET = new Set(['firstPlayer', 'colour', 'turn'])

export interface GameRecordLine {
  event: ChronicleEvent
  /** The annal entry telling it, or null when the annals have not (yet) told it. */
  toldBy: string | null
}

export interface GameRecordTurn {
  turn: number
  lines: GameRecordLine[]
}

/**
 * The game record of a subject: the events its entries tell, and every event
 * naming it (an empire in the event's empires, a place in its areas; a record
 * or keeper reads its people's), by turn, oldest first.
 */
export function subjectGameRecord(state: GameState, id: string): GameRecordTurn[] {
  const ref = subjectRef(id)
  const people = recordPeople(ref) ?? ref
  const entries = subjectAnnals(state, ref).filter((x) => x.about)
  const toldBy = new Map<number, string>()
  for (const a of state.game.annals ?? []) for (const seq of a.events) if (!toldBy.has(seq)) toldBy.set(seq, a.id)
  const ownEvents = new Set(entries.flatMap((x) => x.entry.events))
  const bare = people.replace(/^[a-z]+:/, '')
  const names = (e: ChronicleEvent) => (people.startsWith('empire:') && (e.empires ?? []).includes(bare)) || (people.startsWith('area:') && (e.areas ?? []).includes(bare))
  const out = new Map<number, GameRecordLine[]>()
  for (const e of state.game.chronicle) {
    if (QUIET.has(e.kind)) continue
    if (!ownEvents.has(e.seq) && !names(e)) continue
    out.set(e.turn, [...(out.get(e.turn) ?? []), { event: e, toldBy: toldBy.get(e.seq) ?? null }])
  }
  return [...out.entries()].sort((a, b) => a[0] - b[0]).map(([turn, lines]) => ({ turn, lines }))
}
