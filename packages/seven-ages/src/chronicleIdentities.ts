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
// Every empire, the game's first and later ones alike, keeps its own two:
// there is no inheritance between peoples (kept simple on purpose).
//
// Each people's CORE is what it prizes, read from its card's harvest glory
// categories (`gloryCore`, words in data/chronicleTerms.ts GLORY_CORE); its
// identities grow from it. PROVISIONAL (Lior, 8 Dec 2026, option C of point 3
// in "what to build"): keep the rolled menus plus this core for now, and ask
// him again later whether identities should be written once per empire
// instead. The annals never read any of it; only the story pass does.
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

import { noteRoll } from './chronicleRolls.ts'
import { identitiesOf, type EmpireIdentity } from './data/identities/index.ts'
import type { GameState } from './rules.ts'
import { cardById, hasCard } from './data/cards/index.ts'
import { GLORY_CORE } from './data/chronicleTerms.ts'
import type { GloryCategory } from './types.ts'

/** Whether this game's chronicle uses identities: on unless the table switched them off in-game (CHRONICLE_SETTINGS). */
export function identitiesOn(state: GameState): boolean {
  return !state.game.chronicleIdentitiesOff
}

/** How the chronicler uses identities and story items; sent with the brief's "Who the peoples are". */
export const IDENTITY_GUIDE = `Above is each empire's two identities: who that people is (a name for them, a rule of daily life, and a contradiction). They were rolled when the empire entered play and **never change**.

- **Identities are the world, events are the plot.** Use them to explain why a ruler chooses as they do and how their people take it; show them in what people do and say. Never recite the identity's name as a label, and never quote its lines; find this game's own words for them.
- **Identities give a battle its why.** The record says what happened; the two peoples' identities say why, and how each side saw it. Use them for every part of "Telling a battle": why the attacker came at all (a people that lives by raiding, one that must answer every insult, one pushed by hunger or faith); how each commander met fortune (a bad day borne with fatalism, blamed on the gods, or punished in a general); how much each risked (a people that throws everything in, or one that never spends its last men); how each side remembers it, and what it costs or earns them afterwards. The same battle told by two peoples is two different stories; the narrator's annals hold both.
- **The story changes, not the identity.** What changes is the people's **story items**: a tradition, a myth, a grudge, a rivalry, a debt, a borrowed custom. Mint one from an event that earns it (a famous victory becomes a tradition; a lost battle, a grudge or a vow; an insult, a grudge; a gift, a debt), and keep them in the notebook under a heading "### Story items" (add it if it isn't there), by empire, each with the turn and event it came from. At most five live items per people; retire or merge the rest.
- **Fortune sets the direction.** A people ahead in glory and progress grows traditions, pride and myths of its own greatness; a people falling behind grows grudges and debts, and borrows customs from those ahead.`

/** How many identities each empire rolls (agreed: two). */
export const IDENTITIES_ROLLED = 2

export interface PeopleIdentity {
  empireId: string
  name: string
  cardId: number
  /** Its own two, as rolled. */
  identities: EmpireIdentity[]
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
  const options = menu.map((x) => ({ item: x.name, weight: 1 }))
  while (out.length < count && menu.length) out.push(menu.splice(Math.floor(next() * menu.length), 1)[0])
  for (const x of out) noteRoll({ what: 'custom', seed: `${gameId}|${cardId}|${empireId}`, chosen: x.name, options, note: `${count} drawn from the card's menu without repeats` })
  return out
}

/** Who every empire's people are: living ones first in play order, then the fallen. Empires without a menu (the sample deck) are left out. */
export function peopleIdentities(state: GameState): PeopleIdentity[] {
  if (!identitiesOn(state)) return []
  const order = [...Object.values(state.game.empires).sort((a, b) => a.startedTurn - b.startedTurn || a.id.localeCompare(b.id)), ...state.game.fallen]
  return order
    .map((e) => ({ empireId: e.id, name: e.name, cardId: e.cardId, identities: rolledIdentities(state.gameId, e.cardId, e.id) }))
    .filter((p) => p.identities.length > 0)
}

/** One identity as a brief line. */
export function identityLine(x: EmpireIdentity): string {
  return `**${x.name}**: ${x.life} _${x.contradiction}_`
}

/** One glory category as what a people prizes (data/chronicleTerms.ts GLORY_CORE). */
export function gloryWord(c: GloryCategory): string {
  const w = GLORY_CORE[c.kind] ?? c.kind
  const region = c.region === 'world' ? 'land and sea everywhere' : c.region ?? 'its region'
  return w.replace('{region}', `${region}${c.areaKind && c.areaKind !== 'all' ? ` (${c.areaKind})` : ''}`).replace('{resource}', c.resource ?? 'a resource').replace('{religion}', c.religion ?? 'its own')
}

/**
 * What a people prizes, from its card's harvest glory categories, weightiest
 * first: the core its two identities grow from (Lior, 8 Dec 2026, point 3 of
 * "what to build": PROVISIONAL, ask him again whether identities should be
 * written once per empire instead). Story pass only, never the annals.
 */
export function gloryCore(cardId: number): string[] {
  if (!hasCard(cardId)) return []
  const glory = [...cardById(cardId).empire.glory].sort((a, b) => (b.n ?? 1) - (a.n ?? 1))
  return [...new Set(glory.map(gloryWord))]
}

/** The brief's "Who the peoples are" section. */
export function identitySection(state: GameState): string[] {
  const peoples = peopleIdentities(state)
  if (!peoples.length) return []
  const out = ['## Who the peoples are', '', '_Each people’s core (what it prizes, from what brings it renown) and its two identities, rolled when it entered play; they never change. Its story items (traditions, myths, grudges, rivalries, debts, borrowed customs) are in the notebook and change with the game. How to use them follows the list._', '']
  for (const p of peoples) {
    const fallen = !state.game.empires[p.empireId]
    out.push(`### ${p.name} (\`empire:${p.empireId}\`)${fallen ? ', fallen' : ''}`)
    const core = gloryCore(p.cardId)
    if (core.length) out.push(`- **What it prizes** (its core): ${core.join('; ')}`)
    for (const x of p.identities) out.push(`- ${identityLine(x)}`)
    out.push('')
  }
  out.push('### Identities and story items', '', IDENTITY_GUIDE, '')
  return out
}
