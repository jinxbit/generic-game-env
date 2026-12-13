// Ambitions, attempts and results, and customs, in the annals (Lior, 9 Dec
// 2026: glory and ambitions "should be brought as annals, providing more
// information on the empires and its key people. They describe ambitions,
// attempt to fulfil them and the result"; "In the same way, the identity can
// be an annal").
//
// The engine finds them; the annals pass words them (dry, no game words):
// - **Ambition**: when a people rises, one entry for what it strives for (its
//   card's harvest glory categories, weightiest first), carried by its ruler or
//   a named key person.
// - **Custom**: when a people rises, one entry for its rolled identities
//   (chronicleIdentities.ts) as what others saw of its ways (off with the
//   table's "Empire identities" switch).
// - **Attempts**: ordinary entries that served an ambition name it in
//   `serves`; the brief lists each people's ambition and what moved at the
//   harvest, so the narrator ties the deeds that served it.
// - **Result**: at each harvest, one entry per people for what it reached,
//   held, missed or lost of what it prizes, and who rose past whom.
//
// An arc entry is anchored to its event (the rise, the harvest) but tells
// none: its id is `annal:<seq>:<kind>:<empire id>`, so the rise keeps its own
// entry and one harvest gives a result per people. The cues are derived from
// the record on every read (nothing stored but the entries), so a brief and
// the check of its reply agree.
//
// Pure — no React, no I/O.

import { faredByHarvest } from './chronicleFortunes.ts'
import { identitiesOn, identityLine, rolledIdentities } from './chronicleIdentities.ts'
import { cardById, hasCard } from './data/cards/index.ts'
import { GLORY_CORE } from './data/chronicleTerms.ts'
import type { GameState } from './rules.ts'
import type { AnnalEntry, ChronicleEvent, GloryCategory } from './types.ts'

export type ArcKind = 'ambition' | 'custom' | 'result'

/** One arc entry the annals must write in this stretch. */
export interface ArcCue {
  /** `annal:<seq>:<kind>:<empire id>`. */
  id: string
  kind: ArcKind
  /** `empire:<id>`. */
  people: string
  name: string
  event: number
  turn: number
  /** The engine's reading, de-gamed. */
  lines: string[]
}

interface HarvestLine { empireId: string; what: string; glory: number; value?: number; missed?: boolean; rank?: number; rivals?: Record<string, number> }

const REGION: Record<string, string> = { world: 'the wide world', asia: 'Asia', europe: 'Europe', africa: 'Africa', america: 'the Americas', oceania: 'Oceania' }
const regionWord = (r: string) => REGION[r] ?? r.replace(/\b\w/g, (c) => c.toUpperCase())

/** An areas glory category in plain words: "the lands of Asia", "the seas everywhere". */
export function areasWords(c: GloryCategory): string {
  const where = c.region ?? 'its region'
  if (where === 'world') return c.areaKind === 'sea' ? 'the seas everywhere' : c.areaKind === 'land' ? 'lands everywhere' : 'lands and seas everywhere'
  return c.areaKind === 'sea' ? `the seas of ${regionWord(where)}` : `the lands of ${regionWord(where)}`
}

/**
 * What a people strives for, from its card's harvest glory categories, in
 * plain words. Listed as equals: the card ranks none above the others, so no
 * "above all" (Lior, 11 Dec 2026: it read as wanted more than the rest).
 */
export function ambitionWords(cardId: number): string[] {
  if (!hasCard(cardId)) return []
  const one = (c: GloryCategory): string => {
    if (c.kind === 'areas') return areasWords(c)
    if (c.kind === 'nonEuropean') return 'lands far from the old centres'
    return (GLORY_CORE[c.kind] ?? c.kind).replace('{resource}', c.resource ?? 'a good of the earth').replace('{religion}', c.religion ?? 'its own')
  }
  const glory = [...cardById(cardId).empire.glory].sort((a, b) => (b.n ?? 1) - (a.n ?? 1))
  return [...new Set(glory.map(one))]
}

/** A harvest category as what a people prizes, in plain words. */
export function prizeWords(what: string): string {
  const area = /^(all|land|sea) areas in (\w+)$/.exec(what)
  if (area) {
    const where = regionWord(area[2])
    return area[1] === 'sea' ? `the seas of ${where}` : area[2] === 'world' ? (area[1] === 'land' ? 'lands everywhere' : 'lands and seas everywhere') : `the lands of ${where}`
  }
  const plain: Record<string, string> = {
    homeland: 'its homeland',
    artefacts: 'wonders and treasures',
    money: 'a full treasury',
    ships: 'ships at sea',
    cities: 'cities',
    cavalry: 'horsemen',
    'land units': 'hosts under arms',
    landUnits: 'hosts under arms',
    progress: 'learning and new ways',
    'non-european areas': 'lands far from the old centres',
  }
  return plain[what] ?? what.replace(/\bareas?\b/g, 'lands')
}

const peopleOf = (state: GameState, id: string) => state.game.empires[id] ?? state.game.fallen.find((e) => e.id === id)

/** The arc entries due for these events (a stretch: the told events and the untold ones beside them). */
export function arcCues(state: GameState, events: ChronicleEvent[]): ArcCue[] {
  const out: ArcCue[] = []
  const harvests = faredByHarvest(state)
  const harvestTurns = [...harvests.keys()].sort((a, b) => a - b)
  const nameOf = (id: string) => peopleOf(state, id)?.name ?? id
  for (const e of events) {
    if (e.kind === 'empireRises') {
      const id = e.empires?.[0]
      const p = id ? peopleOf(state, id) : undefined
      if (!id || !p) continue
      const prizes = ambitionWords(p.cardId)
      if (prizes.length) out.push({ id: `annal:${e.seq}:ambition:${id}`, kind: 'ambition', people: `empire:${id}`, name: p.name, event: e.seq, turn: e.turn, lines: prizes })
      const ids = identitiesOn(state) ? rolledIdentities(state.gameId, p.cardId, p.id) : []
      if (ids.length) out.push({ id: `annal:${e.seq}:custom:${id}`, kind: 'custom', people: `empire:${id}`, name: p.name, event: e.seq, turn: e.turn, lines: ids.map(identityLine) })
    } else if (e.kind === 'harvest') {
      const lines = (e.data?.lines ?? []) as HarvestLine[]
      const per = harvests.get(e.turn)
      const prevTurn = harvestTurns.filter((t) => t < e.turn).at(-1)
      const prev = prevTurn === undefined ? undefined : harvests.get(prevTurn)
      for (const id of e.empires ?? []) {
        const mine = lines.filter((l) => l.empireId === id)
        if (!mine.length) continue
        const bits: string[] = []
        for (const l of mine) {
          const prize = prizeWords(l.what)
          const leader = l.rivals ? Object.entries(l.rivals).sort((a, b) => b[1] - a[1])[0] : undefined
          if (l.what === 'homeland') bits.push(l.glory > 0 ? 'held its homeland' : 'did not hold its homeland')
          else if (!l.missed && l.glory > 0) bits.push(`${l.rank === 1 ? 'first among the peoples in' : 'among the foremost in'} ${prize}`)
          else bits.push(`fell short in ${prize}${leader && leader[1] > (l.value ?? 0) ? ` (the ${nameOf(leader[0])} had more)` : ''}`)
        }
        const f = per?.get(id)
        const p = prev?.get(id)
        if (f && p) {
          const rose = Object.keys(f.values).filter((k) => f.values[k] > (p.values[k] ?? 0)).map(prizeWords)
          const fell = Object.keys(p.values).filter((k) => (f.values[k] ?? 0) < p.values[k]).map(prizeWords)
          if (rose.length) bits.push(`more than before of ${rose.join(', ')}`)
          if (fell.length) bits.push(`less than before of ${fell.join(', ')}`)
          const now = f.core + f.other
          const was = p.core + p.other
          const above = [...per!.values()].filter((x) => x.empire !== id && x.core + x.other > now).length
          const abovePrev = [...prev!.values()].filter((x) => x.empire !== id && x.core + x.other > was).length
          if (above > abovePrev) bits.push(`others rose past it (${above} peoples now stood higher)`)
          else if (above < abovePrev) bits.push('it rose past others')
        }
        out.push({ id: `annal:${e.seq}:result:${id}`, kind: 'result', people: `empire:${id}`, name: nameOf(id), event: e.seq, turn: e.turn, lines: bits })
      }
    }
  }
  return out
}

/** The ambition entries written so far (and in a reply), by people. */
export function ambitionsByPeople(entries: AnnalEntry[]): Map<string, string> {
  const out = new Map<string, string>()
  for (const a of entries) {
    const m = /^annal:\d+:ambition:(.+)$/.exec(a.id)
    if (m) out.set(`empire:${m[1]}`, a.id)
  }
  return out
}

/** Is this an arc entry (ambition, custom, result)? Its kind, or null. */
export function arcKind(id: string): ArcKind | null {
  return (/^annal:\d+:(ambition|custom|result):/.exec(id)?.[1] as ArcKind | undefined) ?? null
}

export const ARCS_GUIDE = `## Ambitions, customs and results

The engine also hands you **arc entries** to write (the list "Ambitions, customs and results" in each stretch). They are entries like the others (year, place, dry text, entities, knownTo, followsFrom) but tell no event: give their \`arc\` id instead of \`events\`.

- **ambition**: when a people rises, what it strove for, in its own terms, carried by its ruler or a key person the annals name (a person in \`entities\`). Its aims are equals: rank none above the others unless the annals give a reason. Dry: "From the first, the kings of X sought...", in the world's words.
- **custom**: when a people rises, its ways as others saw them: the cue's names for the people and the rule of its daily life, as observed custom ("the people of X measured everything and wrote it down"), with the contradiction as what strangers found strange. Plain, no explanation of why.
- **result**: at each reckoning, what each people reached, held, missed or lost of what it strove for, and who rose past whom: every clause from the cue, nothing else. It \`followsFrom\` its ambition and the entries that served it.
- **Attempts.** An ordinary entry whose deed served a people's ambition (a march toward the lands it wanted, a treasure gained, a city built) names that ambition's id in \`serves\`. Only where the deed plainly served it; a ruler's note may say so in words.`
