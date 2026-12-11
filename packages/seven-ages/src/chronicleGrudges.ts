// Grudges (Lior, 11 Dec 2026): what one people holds against another, from
// every hurt the other did it. The engine finds the grievances; the telling
// keeps the grudge itself, a synthesis of what the annals told, as one line
// in the ledger's Grudges section (`grudge:<holder>:<culprit>`), which Tell
// writes and rewrites as new grievances are told. When two peoples meet
// again, Frame sees every grudge between them, both ways and from the whole
// game, and reads it as a belief of the people that holds it (a grievance,
// one-sided and possibly wrong), which can raise a desire (revenge, a land
// won back).
//
// A grievance is one of:
// - a battle the culprit fought against the holder and won, or that ruined
//   both; or being attacked by the culprit at all (the defender's grievance
//   even when it held);
// - a capital lost to the culprit;
// - the holder's fall in a period the culprit beat it in battle;
// - at a harvest, a glory icon where the holder scored below what it could,
//   behind the culprit, when the two knew of each other. For now, knowing of
//   each other is being in range (the feed's reach as that period began);
//   how fast word travels between lands may replace it later.
//
// Pure: reads the game state and the narrative feed, no I/O.

import { annalsLedger } from './chronicleAnnals.ts'
import { prizeWords } from './chronicleArcs.ts'
import type { NarrativeFeed } from './chronicleFeed.ts'
import { eventText } from './chronicleHappenings.ts'
import type { GameState } from './rules.ts'
import type { AnnalEntry, ChronicleEvent } from './types.ts'

/** The ledger section the grudges live in. */
export const GRUDGES = 'Grudges'

export interface Grievance {
  /** The event it comes from (a battle, a capital's fall, a fall, a harvest). */
  seq: number
  turn: number
  /** What happened, in the world's words. */
  what: string
  /** The annal that told it, when one did. */
  annal?: AnnalEntry
}

export interface Grudge {
  holder: string
  culprit: string
  /** `grudge:<holder>:<culprit>`, its ledger id. */
  id: string
  grievances: Grievance[]
  /** Its line in the ledger's Grudges (the synthesis the telling keeps), when one was written. */
  told?: string
}

const nameOf = (state: GameState, id: string) => state.game.empires[id]?.name ?? state.game.fallen.find((e) => e.id === id)?.name ?? id
const annalOf = (state: GameState, seq: number) => (state.game.annals ?? []).find((a) => a.events.includes(seq))

/** Who could reach whom as `turn` began (the feed's first record of the turn). Without a feed (the server, which can't afford to build one), no one: glory grievances are then left out. */
function inRange(feed: NarrativeFeed | undefined, turn: number, a: string, b: string): boolean {
  const reach = feed?.records.find((r) => r.turn === turn && r.reach)?.reach
  return !!reach && ((reach.inRange[a] ?? []).includes(b) || (reach.inRange[b] ?? []).includes(a))
}

interface HarvestLine { empireId: string; what: string; glory: number; value?: number; places?: number; rivals?: Record<string, number> }

/** Every grievance `holder` has against `culprit` in the events `among` (the whole chronicle unless given), oldest first. */
export function grievancesOf(state: GameState, feed: NarrativeFeed | undefined, holder: string, culprit: string, among?: ChronicleEvent[]): Grievance[] {
  const events = among ?? state.game.chronicle
  const out: Grievance[] = []
  const add = (e: ChronicleEvent, what: string) => {
    const annal = annalOf(state, e.seq)
    out.push({ seq: e.seq, turn: e.turn, what, ...(annal ? { annal } : {}) })
  }
  const beatenIn = new Set<number>()
  for (const e of events) {
    const es = e.empires ?? []
    if (e.kind === 'battle' && es.includes(holder) && es.includes(culprit)) {
      const winner = (e.data as { winner?: 'active' | 'defender' | null } | undefined)?.winner
      const attacked = es[1] === holder
      const lost = winner === null || (winner === 'active' ? es[0] === culprit : es[1] === culprit)
      if (lost) beatenIn.add(e.turn)
      if (lost || attacked) add(e, `${lost ? (winner === null ? 'ruined together with them' : 'beaten by them') : 'attacked by them'}: ${eventText(e, state)}`)
    } else if (e.kind === 'capitalFalls' && es[0] === holder && es[1] === culprit) add(e, eventText(e, state))
  }
  for (const e of events) if (e.kind === 'empireFalls' && (e.empires ?? [])[0] === holder && beatenIn.has(e.turn)) add(e, `fell in the period they beat it: ${eventText(e, state)}`)
  // Glory: the latest harvest only, per icon, where it scored below what it could, behind the culprit, the two in range.
  const harvests = events.filter((e) => e.kind === 'harvest').sort((a, b) => b.turn - a.turn)
  const seen = new Set<string>()
  for (const h of harvests) {
    for (const l of ((h.data?.lines ?? []) as HarvestLine[]).filter((x) => x.empireId === holder && x.places)) {
      if (seen.has(l.what)) continue
      seen.add(l.what)
      const theirs = l.rivals?.[culprit]
      if (theirs === undefined || theirs <= (l.value ?? 0) || l.glory >= l.places! || !inRange(feed, h.turn, holder, culprit)) continue
      add(h, `outdone by them in ${prizeWords(l.what)} at the harvest of period ${h.turn}, so it won less than it could`)
    }
  }
  return out.sort((a, b) => a.seq - b.seq)
}

/** The ledger's Grudges lines, by id. */
export function toldGrudges(state: GameState): Map<string, string> {
  const lines = annalsLedger(state).split('\n')
  const at = lines.findIndex((l) => /^#{2,3}\s/.test(l) && l.replace(/^#+\s*/, '').trim().toLowerCase() === GRUDGES.toLowerCase())
  const out = new Map<string, string>()
  if (at < 0) return out
  for (const l of lines.slice(at + 1)) {
    if (/^#{2,3}\s/.test(l)) break
    const m = /^\s*-\s*`(grudge:[^`\s]+)`\s*(.*)$/.exec(l)
    if (m) out.set(m[1], m[2].trim())
  }
  return out
}

/** The grudges, both ways, between the peoples given, from events before `turn`: only those with a grievance. */
export function grudgesBetween(state: GameState, feed: NarrativeFeed, peoples: string[], turn: number): Grudge[] {
  const told = toldGrudges(state)
  const before = state.game.chronicle.filter((e) => e.turn < turn)
  const out: Grudge[] = []
  for (const holder of peoples) {
    for (const culprit of peoples) {
      if (holder === culprit) continue
      const grievances = grievancesOf(state, feed, holder, culprit, before)
      if (!grievances.length) continue
      const id = `grudge:${holder}:${culprit}`
      out.push({ holder, culprit, id, grievances, ...(told.has(id) ? { told: told.get(id)! } : {}) })
    }
  }
  return out
}

/** The scope's grudges section (Frame reads each as a belief of its holder). Empty when there are none. */
export function grudgesText(state: GameState, grudges: Grudge[]): string[] {
  if (!grudges.length) return []
  const out = ['# Grudges between these peoples (what one holds against the other, from the whole past: a belief of the people that holds it, one-sided, possibly wrong)', '']
  for (const g of grudges) {
    out.push(`## The ${nameOf(state, g.holder)} (\`empire:${g.holder}\`) against the ${nameOf(state, g.culprit)} (\`${g.id}\`)`, '')
    out.push(`- as the annals keep it: ${g.told ?? 'not yet told as a grudge'}`)
    for (const x of g.grievances) out.push(`- #${x.seq} (period ${x.turn}): ${x.what}${x.annal ? ` (told in \`${x.annal.id}\`)` : ''}`)
    out.push('')
  }
  return out
}

/**
 * The grudges an action's told events feed (a grievance among them), for
 * Tell to write or rewrite in the ledger: each with its new grievances and
 * the line the ledger holds now. Empty when the action hurt no one.
 */
export function grudgesFed(state: GameState, feed: NarrativeFeed | undefined, events: number[]): Grudge[] {
  const among = state.game.chronicle.filter((e) => events.includes(e.seq))
  const peoples = [...new Set(among.flatMap((e) => e.empires ?? []))]
  const told = toldGrudges(state)
  const out: Grudge[] = []
  for (const holder of peoples) {
    for (const culprit of peoples) {
      if (holder === culprit) continue
      const grievances = grievancesOf(state, feed, holder, culprit, among)
      if (!grievances.length) continue
      const id = `grudge:${holder}:${culprit}`
      out.push({ holder, culprit, id, grievances, ...(told.has(id) ? { told: told.get(id)! } : {}) })
    }
  }
  return out
}

/** The telling's instruction for the grudges an action feeds: write or rewrite each one's ledger line. */
export function grudgesToKeep(state: GameState, grudges: Grudge[]): string {
  if (!grudges.length) return ''
  const out = ['# Grudges to keep', '', `What you tell here gives one people a grievance against another. In your \`ledger\` changes, under \`${GRUDGES}\`, write each grudge below as one line that starts with its id: what this people holds against the other and since when, in the annals' own names, from everything the annals have told between them (one sentence, from the holder's side). Where the ledger already holds the grudge, rewrite its line to take in what you tell now.`, '']
  for (const g of grudges) {
    out.push(`- \`${g.id}\`: the ${nameOf(state, g.holder)} against the ${nameOf(state, g.culprit)}; now: ${g.told ?? 'not yet told'}`)
    for (const x of g.grievances) out.push(`  - #${x.seq}: ${x.what}`)
  }
  return out.join('\n') + '\n'
}

/** What a telling left undone with the grudges its action feeds: a grudge with no line in the kept ledger, or with its old line unchanged. */
export function grudgeProblems(state: GameState, fed: Grudge[], ledger: string | null): string[] {
  const now = toldGrudges({ ...state, game: { ...state.game, annalsLedger: ledger ?? annalsLedger(state) } } as GameState)
  const out: string[] = []
  for (const g of fed) {
    const line = now.get(g.id)
    if (!line) out.push(`The ledger has no line for \`${g.id}\` (the ${nameOf(state, g.holder)} against the ${nameOf(state, g.culprit)}): add it under ${GRUDGES}, what this people holds against the other and since when, from its side.`)
    else if (g.told && line === g.told) out.push(`The ledger's line for \`${g.id}\` is unchanged: rewrite it to take in what you told now.`)
  }
  return out
}
