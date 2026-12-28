// The quick ways into one empire's history (Lior, 28 Dec 2026: "a way to
// quickly jump into an empires history. Something that you can also link from
// here"): a button by the empire (its card, the details of an area it holds),
// and the address of the page. `?empire=Mitanni&turn=4` opens the game on the
// Empire history panel, following that empire on the map from that turn on
// (./EmpireHistory.tsx); without a turn, from its first moment. It works
// wherever the table is drawn: a room, the lab's watch page. While an empire
// is followed the address says so too, so it can be copied, and a reload
// comes back to the same turn.

import type { EmpireId, GameData } from '../../types.ts'
import type { Table } from './context.ts'
import { everyEmpire } from './empireHistory.ts'

/** Whose history to open, from its first moment in `turn` or later. */
export interface HistoryAsk {
  empire: EmpireId
  turn: number | null
  /** A new one each time, so asking for the same empire again counts. */
  n: number
}

const plain = (x: string) => x.trim().toLowerCase()

/** The empire and turn an address asks for: by name, or by id where two share a name; null where it names none of this game's. */
export function askedIn(search: string, g: GameData): HistoryAsk | null {
  const params = new URLSearchParams(search)
  const wanted = plain(params.get('empire') ?? '')
  if (!wanted) return null
  const all = everyEmpire(g).map((x) => x.empire)
  const e = all.find((x) => plain(x.id) === wanted) ?? all.find((x) => plain(x.name) === wanted)
  const turn = Number(params.get('turn'))
  return e ? { empire: e.id, turn: Number.isInteger(turn) && turn > 0 ? turn : null, n: 1 } : null
}

/** The address with the empire followed and its turn in it, or without either. */
export function addressOf(href: string, g: GameData, followed: { empire: EmpireId; turn: number } | null): string {
  const url = new URL(href)
  url.searchParams.delete('empire')
  url.searchParams.delete('turn')
  if (followed) {
    const all = everyEmpire(g).map((x) => x.empire)
    const name = all.find((x) => x.id === followed.empire)?.name
    url.searchParams.set('empire', name && all.filter((x) => x.name === name).length === 1 ? name : followed.empire)
    url.searchParams.set('turn', String(followed.turn))
  }
  return url.href
}

/** Opens the Empire history on an empire, followed on the map from its first moment. */
export function HistoryButton({ t, empire, className, children }: { t: Table; empire: EmpireId; className: string; children: string }) {
  return (
    <button type="button" data-key-role="info" className={className} onClick={() => t.showHistory(empire)} aria-label={`History of ${t.empireName(empire)}`} title={`Follow ${t.empireName(empire)} through the past, from the first moment`}>
      {children}
    </button>
  )
}
