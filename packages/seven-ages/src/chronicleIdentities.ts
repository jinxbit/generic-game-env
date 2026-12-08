// Who each people is, for the chronicle: every CE empire has a shipped menu of
// identities (data/identities), and each empire that enters play rolls two of
// them. They never change for the rest of the game; what changes is the story
// around them (traditions, myths, grudges, debts, borrowed customs), which the
// chronicler keeps in the notebook's "Story items" (chronicleGuide.ts).
//
// The roll is the chronicle's, not the rules': a hash of the game id, the card
// and the empire id, so it is the same on every client, on the server and in
// every replay, and nothing is stored or drawn from the game's Random. That is
// why it needs no rulesVersion bump, and why an empire that was undone and
// started again rolls the same people.
//
// Later empires inherit by how they entered play, read from the narrative feed
// (chronicleFeed.ts): the areas an empire gained in the turn it rose, and who
// last held each of them (a fallen people's areas pass to the neutral kingdoms
// or lie empty, and still count as theirs).
//   - On a FALLEN empire's land: that people's first identity becomes its
//     driver (it is their heir), its own first identity the second, and the
//     fallen people's story items are its to carry on.
//   - Taken from a LIVING empire: its own two identities, plus one story item
//     from the people it took the land from, and that people's grudge.
//   - On empty land (the game's first empires too): its own two, a seed.
// Without a feed (a redacted viewer, or a caller that has none) empires keep
// their own roll and no origin.
//
// The whole system lives here and in data/identities, behind one switch the
// table flips in-game (the Chronicle tab's "Empire identities"; the action
// CHRONICLE_SETTINGS, `identitiesOn`), so stories can be compared. Off, the
// brief has no "Who the peoples are", articles and the connector show no
// identities, and nothing else changes. The chronicler's rules for using them
// (`IDENTITY_GUIDE`) travel inside that brief section, not in the shared guide.
// To change the system, edit this file or the menus. To remove it: delete
// this file, data/identities and their tests, the three call sites
// (chronicle.ts chronicleExport; chronicleAI.ts articleRequest and the `about`
// tool) and the switch (CHRONICLE_SETTINGS in types.ts and rules.ts, the
// toggle in ChroniclePanel.tsx).
//
// Pure — no React, no I/O; part of the rules graph through chronicle.ts.

import type { NarrativeFeed } from './chronicleFeed.ts'
import { identitiesOf, type EmpireIdentity } from './data/identities/index.ts'
import type { GameState } from './rules.ts'
import type { Empire } from './types.ts'

/** Whether this game's chronicle uses identities: on unless the table switched them off in-game (CHRONICLE_SETTINGS). */
export function identitiesOn(state: GameState): boolean {
  return !state.game.chronicleIdentitiesOff
}

/** How the chronicler uses identities and story items; sent with the brief's "Who the peoples are". */
export const IDENTITY_GUIDE = `Above is each empire's two identities: who that people is (a name for them, a rule of daily life, and a contradiction). They were rolled when the empire entered play and **never change**.

- **Identities are the world, events are the plot.** Use them to explain why a ruler chooses as they do and how their people take it; show them in what people do and say. Never recite the identity's name as a label, and never quote its lines; find this game's own words for them.
- **Identities give a battle its why.** The record says what happened; the two peoples' identities say why, and how each side saw it. Use them for every part of "Telling a battle": why the attacker came at all (a people that lives by raiding, one that must answer every insult, one pushed by hunger or faith); how each commander met fortune (a bad day borne with fatalism, blamed on the gods, or punished in a general); how much each risked (a people that throws everything in, or one that never spends its last men); how each side remembers it, and what it costs or earns them afterwards. The same battle told by two peoples is two different stories; the narrator's annals hold both.
- **The story changes, not the identity.** What changes is the people's **story items**: a tradition, a myth, a grudge, a rivalry, a debt, a borrowed custom. Mint one from an event that earns it (a famous victory becomes a tradition; a lost battle, a grudge or a vow; an insult, a grudge; a gift, a debt), and keep them in the notebook under a heading "### Story items" (add it if it isn't there), by empire, each with the turn and event it came from. At most five live items per people; retire or merge the rest.
- **Fortune sets the direction.** A people ahead in glory and progress grows traditions, pride and myths of its own greatness; a people falling behind grows grudges and debts, and borrows customs from those ahead.
- **Heirs and grudges.** An empire that rose on a fallen people's land is its heir: one of its identities is inherited from them, and it carries on their story items (changed, claimed, half-remembered). An empire that took its land from a living people carries one of their story items as its own (a custom, a god, a name), and those people now carry a grudge against it. An empire on empty land starts with no story items: a seed.`

/** How many identities each empire rolls (agreed: two). */
export const IDENTITIES_ROLLED = 2

export type Origin =
  | { kind: 'empty' }
  | { kind: 'fallen'; from: string; areas: string[] }
  | { kind: 'taken'; from: string; areas: string[] }

export interface PeopleIdentity {
  empireId: string
  name: string
  /** The two that drive its stories, the inherited one first when it has one. */
  identities: (EmpireIdentity & { inheritedFrom?: string })[]
  origin: Origin | null
}

/** FNV-1a: a string to 32 bits. */
function hash(text: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

/** mulberry32: a small seeded generator, numbers in [0, 1). */
function generator(seed: number): () => number {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** The identities an empire rolls from its card's menu: the same for the same game, card and empire. */
export function rolledIdentities(gameId: string, cardId: number, empireId: string, count = IDENTITIES_ROLLED): EmpireIdentity[] {
  const menu = [...identitiesOf(cardId)]
  const next = generator(hash(`${gameId}|${cardId}|${empireId}`))
  const out: EmpireIdentity[] = []
  while (out.length < count && menu.length) out.push(menu.splice(Math.floor(next() * menu.length), 1)[0])
  return out
}

/** Every empire the game has had, living or fallen, by id. */
function everyEmpire(state: GameState): Map<string, Empire> {
  const all = new Map<string, Empire>()
  for (const e of state.game.fallen) all.set(e.id, e)
  for (const e of Object.values(state.game.empires)) all.set(e.id, e)
  return all
}

/**
 * How each empire entered play, from the feed: the areas it gained in the turn
 * it rose (its start builds and first conquests; START_EMPIRE itself gains
 * none), and who last held each (an area left empty by a fall still counts for
 * the people who held it). The predecessor holding the most of them decides;
 * a fallen one wins over a living one. Moves taken back don't count.
 */
export function originsOf(feed: NarrativeFeed): Map<string, Origin> {
  const lastHolder = new Map<string, string>()
  const fell = new Set<string>()
  const entering = new Map<string, { turn: number; gained: Map<string, string[]>; fallen: Set<string> }>()
  for (const r of feed.records) {
    if (r.takenBack) continue
    const d = r.diff
    for (const e of d.empires?.rose ?? []) entering.set(e, { turn: r.turn, gained: new Map(), fallen: new Set() })
    for (const c of d.control ?? []) {
      const e = c.to ? entering.get(c.to) : undefined
      if (!e || e.turn !== r.turn) continue
      // An empty area, or one the neutral kingdoms hold, belongs in the story to whoever last held it.
      const before = c.from === null || c.from === 'kingdom' ? lastHolder.get(c.area) : c.from
      if (!before || before === c.to) continue
      e.gained.set(before, [...(e.gained.get(before) ?? []), c.area])
      if (fell.has(before)) e.fallen.add(before)
    }
    for (const e of d.empires?.fell ?? []) fell.add(e)
    for (const c of d.control ?? []) if (c.to && c.to !== 'kingdom') lastHolder.set(c.area, c.to)
  }
  const out = new Map<string, Origin>()
  for (const [id, e] of entering) {
    const rank = (ids: string[]) => ids.sort((a, b) => e.gained.get(b)!.length - e.gained.get(a)!.length || a.localeCompare(b))[0]
    const fallen = rank([...e.gained.keys()].filter((x) => e.fallen.has(x)))
    const living = rank([...e.gained.keys()].filter((x) => !e.fallen.has(x)))
    out.set(id, fallen ? { kind: 'fallen', from: fallen, areas: e.gained.get(fallen)! } : living ? { kind: 'taken', from: living, areas: e.gained.get(living)! } : { kind: 'empty' })
  }
  return out
}

/** Who every empire's people are: living ones first in play order, then the fallen. Empires without a menu (the sample deck) are left out. */
export function peopleIdentities(state: GameState, feed?: NarrativeFeed | null): PeopleIdentity[] {
  if (!identitiesOn(state)) return []
  const all = everyEmpire(state)
  const origins = feed && !(feed.problem && !feed.records.length) ? originsOf(feed) : new Map<string, Origin>()
  const done = new Map<string, PeopleIdentity>()
  const of = (id: string, seen: Set<string>): PeopleIdentity | null => {
    if (done.has(id)) return done.get(id)!
    const e = all.get(id)
    if (!e) return null
    const own = rolledIdentities(state.gameId, e.cardId, e.id)
    if (!own.length) return null
    const origin = origins.get(id) ?? (feed ? { kind: 'empty' as const } : null)
    let identities: PeopleIdentity['identities'] = own
    if (origin?.kind === 'fallen' && !seen.has(origin.from)) {
      const heir = of(origin.from, new Set([...seen, id]))?.identities[0]
      if (heir) identities = [{ ...heir, inheritedFrom: origin.from }, ...own.filter((x) => x.id !== heir.id)].slice(0, IDENTITIES_ROLLED)
    }
    const people = { empireId: id, name: e.name, identities, origin }
    done.set(id, people)
    return people
  }
  const order = [...Object.values(state.game.empires).sort((a, b) => a.startedTurn - b.startedTurn || a.id.localeCompare(b.id)), ...state.game.fallen]
  return order.map((e) => of(e.id, new Set())).filter((x): x is PeopleIdentity => x !== null)
}

/** One identity as a brief line. */
export function identityLine(x: EmpireIdentity & { inheritedFrom?: string }, nameOf: (empireId: string) => string): string {
  return `**${x.name}**${x.inheritedFrom ? ` (inherited from the ${nameOf(x.inheritedFrom)})` : ''}: ${x.life} _${x.contradiction}_`
}

/** How an empire entered play, as a brief line, or null. */
export function originLine(o: Origin | null, nameOf: (empireId: string) => string): string | null {
  if (!o) return null
  if (o.kind === 'fallen') return `Rose on the land of the fallen ${nameOf(o.from)} (\`empire:${o.from}\`): their heir, carrying on their story items.`
  if (o.kind === 'taken') return `Took its land from the living ${nameOf(o.from)} (\`empire:${o.from}\`): it carries one of their story items, and they carry a grudge against it.`
  return 'Rose on land no people held: a seed, with no story items yet.'
}

/** The brief's "Who the peoples are" section. */
export function identitySection(state: GameState, feed?: NarrativeFeed | null): string[] {
  const peoples = peopleIdentities(state, feed)
  if (!peoples.length) return []
  const all = everyEmpire(state)
  const nameOf = (id: string) => all.get(id)?.name ?? feed?.empireNames[id] ?? id
  const out = ['## Who the peoples are', '', '_Each people’s two identities, rolled when it entered play; they never change. Its story items (traditions, myths, grudges, rivalries, debts, borrowed customs) are in the notebook and change with the game. How to use them follows the list._', '']
  for (const p of peoples) {
    const fallen = !state.game.empires[p.empireId]
    out.push(`### ${p.name} (\`empire:${p.empireId}\`)${fallen ? ', fallen' : ''}`)
    for (const x of p.identities) out.push(`- ${identityLine(x, nameOf)}`)
    const o = originLine(p.origin, nameOf)
    if (o) out.push(`- ${o}`)
    out.push('')
  }
  out.push('### Identities and story items', '', IDENTITY_GUIDE, '')
  return out
}
