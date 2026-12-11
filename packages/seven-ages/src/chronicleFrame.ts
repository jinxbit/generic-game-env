// Translate, Scope, Frame, Tell: the annals told one empire's action at a
// time, each event knowing why it happened and what came before it (Lior's
// workflow "7 Ages chronicle: memory and motivation workflow", 10 Dec 2026;
// the names are Lior's). Lab-only for now: the chronicle lab's
// `translate-scope-frame-tell` recipe runs it, and the game moves to it only
// if a comparison says it reads better.
//
// 1. Translate (engine) is stage 1, which already runs before any of this:
//    the game log turned into the told events (the lab's 1-story/events.jsonl),
//    in the world's words, with no players, unit names or rules (Lior's
//    meaning of the word, 10 Dec 2026). From those events, per pass:
// 2. The action (engine): a turn's told events, split into empire actions
//    (`empireActions`: one empire's action, every move and result belonging
//    to it), and each action's moves into events grouped by opponent or
//    purpose, not by territory (`EventGroup`: two clashes with the Minoans
//    in one season are one war; unrelated moves south and west stay apart).
//    The words are the engine's de-gamed event text (eventText).
// 3. Scope (engine, no AI): for each event, last turn's events where this
//    empire and the empire it meets both appear, and last turn's events in
//    the territories touched, each with the annal already written about it
//    (that is where its names live); the stakes (each side's strength and
//    holdings by region as the turn began), the rulers' notes for the turn,
//    and what each side strives for. Only the previous turn and the empires
//    involved: widening memory needs a selection step, parked for later.
// 4. Frame (one call per action), on the belief-desire-intention model
//    (Bratman; Rao and Georgeff; Lior, 10 Dec 2026), run backwards as plan
//    recognition (the action is fixed; what was it meant to achieve?):
//    - beliefs: what each side holds true, from its own side and only from
//      the scope, tagged (grievance, debt, alliance, victory, defeat,
//      opportunity, threat), and possibly mistaken;
//    - desires: what each side wants, ranked, from the rulers' notes, its
//      strivings and the stakes; they can conflict;
//    - intention: inferred from the deed (the action already happened; no
//      intention is carried from one Frame to the next: Lior, 11 Dec 2026):
//      the main one, the secondary aims, the risk, the tension, the link to
//      the past. A rise in the glory a people scores is the plainest sign
//      (another land taken in the region it scores in is part of the story).
//    Plus one sentence on the whole season for the empire, and the lens of a
//    contest between peoples that have contested before (decidesLens): only
//    a pair's first contest gets the rolled lens; a later one's kind is
//    Frame's, from the scope, and replaces the rolled one on its sheet.
// 5. Tell (one call per action): the annals brief for the action's events,
//    with the frame under each event and the register's "no why beyond the
//    record" turned to "tell the frame".
//
// The frame brief keeps the fixed instructions first and marks where they
// end with CACHE_MARK, so the lab's writer caches them across calls (each
// layer hits only if every layer before it matches word for word).
//
// Pure, no I/O.

import { companyLine, veteransIn, type Company } from './chronicleUnits.ts'
import { annalsLedger, UNTOLD_KINDS } from './chronicleAnnals.ts'
import type { NarrativeFeed, TurnStart } from './chronicleFeed.ts'
import { eventText } from './chronicleHappenings.ts'
import { prizeWords } from './chronicleArcs.ts'
import { grudgesBetween, grudgesFed, grudgesText, grudgesToKeep, type Grudge } from './chronicleGrudges.ts'
import { faredByHarvest } from './chronicleFortunes.ts'
import { stroveFor } from './chronicleReasons.ts'
import type { GameState } from './rules.ts'
import { stancesOf, STANCE_WORDS } from './stances.ts'
import type { AnnalEntry, ChronicleEvent, Stance } from './types.ts'

/**
 * Where a prompt's fixed part ends: the lab's writer splits the prompt here
 * and marks each part before it for caching. Removed before sending.
 */
export const CACHE_MARK = '<!-- cache -->\n\n'

export const FRAME_SYSTEM = [
  'You frame one people\'s action in an actor-driven historical simulation before its annals are written: what each people involved believed and desired, and the intention the action carried out: worked back from the deed and what it gained in what the people prizes, ranked.',
  'The message is the frame brief: the instructions, then the scope the engine gathered for each event (the only past you may use), then the action itself.',
  'Follow the brief. Reply in the JSON shape it asks for, in one ```json block, with nothing before or after it.',
].join('\n')

/** Kinds that follow from a contest and belong to the action that caused it. */
const SEQUEL_KINDS = new Set(['disorder', 'areaAbandoned', 'empireFalls', 'areaLost', 'areaTaken'])

/** One event of an action: moves that serve the same opponent or purpose. */
export interface EventGroup {
  /** Its chronicle events, in order; the first names it. */
  events: number[]
  /** The people it was against, if any. */
  met?: string
  /** The territories it touched (from and to). */
  areas: string[]
}

/** One empire's action in a turn: every move and result belonging to it. */
export interface EmpireAction {
  turn: number
  /** The empire that acted (`e69`), or null for what belongs to no one (a land left empty alone). */
  actor: string | null
  events: number[]
  groups: EventGroup[]
}

const firstEmpire = (e: ChronicleEvent) => e.empires?.[0] ?? null

/**
 * The split into actions: a turn's told events into empire actions, each action's
 * events into groups by opponent or purpose. A march or sailing carries the
 * contests it led to in the place it went; a contest's sequels (disorder, a
 * land left empty, a people's fall) belong to the action whose contest came
 * last before them in the same place or among the same peoples.
 */
export function empireActions(events: ChronicleEvent[]): EmpireActions {
  const sorted = [...events].sort((a, b) => a.seq - b.seq)
  type Unit = { actor: string | null; events: ChronicleEvent[]; met?: string; areas: Set<string> }
  const units: Unit[] = []
  const used = new Set<number>()
  for (const e of sorted) {
    if (used.has(e.seq)) continue
    if (e.kind === 'movement' && e.empires?.length) {
      const moves = (e.data?.moves as { from: string; to: string }[] | undefined) ?? []
      const to = moves.length ? moves.map((m) => m.to) : (e.areas ?? []).slice(-1)
      const battles = sorted.filter((b) => b.kind === 'battle' && !used.has(b.seq) && b.seq > e.seq && b.turn === e.turn && (b.areas ?? []).some((a) => to.includes(a)) && (b.empires ?? []).includes(e.empires![0]))
      for (const b of [e, ...battles]) used.add(b.seq)
      const met = e.empires[1] ?? battles[0]?.empires?.find((x) => x !== e.empires![0])
      units.push({ actor: e.empires[0], events: [e, ...battles], met, areas: new Set([...(e.areas ?? []), ...battles.flatMap((b) => b.areas ?? [])]) })
      continue
    }
    if (SEQUEL_KINDS.has(e.kind)) {
      // The latest unit before it with a contest in the same place or among the same peoples.
      const mine = [...units].reverse().find((u) => u.events.some((x) => x.kind === 'battle' || x.kind === 'movement') && ((e.areas ?? []).some((a) => u.areas.has(a)) || (e.empires ?? []).some((x) => x === u.actor || x === u.met)))
      if (mine) {
        mine.events.push(e)
        for (const a of e.areas ?? []) mine.areas.add(a)
        used.add(e.seq)
        continue
      }
    }
    used.add(e.seq)
    units.push({ actor: firstEmpire(e), events: [e], met: e.kind === 'battle' ? e.empires?.[1] : undefined, areas: new Set(e.areas ?? []) })
  }
  // One action per empire per turn; within it, units against the same people are one event.
  const actions: EmpireAction[] = []
  for (const u of units) {
    const turn = u.events[0].turn
    let a = actions.find((x) => x.turn === turn && x.actor === u.actor)
    if (!a) actions.push((a = { turn, actor: u.actor, events: [], groups: [] }))
    const seqs = u.events.map((x) => x.seq)
    a.events.push(...seqs)
    const same = u.met ? a.groups.find((g) => g.met === u.met) : undefined
    if (same) {
      same.events.push(...seqs)
      same.areas = [...new Set([...same.areas, ...u.areas])]
    } else a.groups.push({ events: seqs, ...(u.met ? { met: u.met } : {}), areas: [...u.areas] })
  }
  for (const a of actions) {
    a.events.sort((x, y) => x - y)
    for (const g of a.groups) g.events.sort((x, y) => x - y)
  }
  return actions.sort((x, y) => x.events[0] - y.events[0])
}
type EmpireActions = EmpireAction[]

/** The action (of the turn's actions) whose events hold `only`'s first event, narrowed to `only`. */
export function actionFor(state: GameState, only: number[]): { action: EmpireAction; told: EventGroup[] } | null {
  const first = state.game.chronicle.find((e) => e.seq === only[0])
  if (!first) return null
  const turn = state.game.chronicle.filter((e) => e.turn === first.turn && e.text && !UNTOLD_KINDS.has(e.kind))
  const action = empireActions(turn).find((a) => a.events.includes(first.seq))
  if (!action) return null
  const told = action.groups.map((g) => ({ ...g, events: g.events.filter((s) => only.includes(s)) })).filter((g) => g.events.length)
  return { action, told }
}

const areaName = (state: GameState, id: string) => state.game.map.areas.find((a) => a.id === id)?.name ?? id
const empireName = (state: GameState, id: string) => state.game.empires[id]?.name ?? state.game.fallen.find((e) => e.id === id)?.name ?? id
const the = (state: GameState, id: string) => `the ${empireName(state, id)}`

/** The continent an area lies on, by name. */
function continentOf(state: GameState, area: string): string {
  const map = state.game.map
  const a = map.areas.find((x) => x.id === area)
  const r = map.regions.find((x) => a?.regions.includes(x.id))
  const c = r ? map.regions.find((x) => x.id === r.continent) : undefined
  return c?.name ?? r?.name ?? 'elsewhere'
}

/** Each people's strength and holdings by region as `turn` began, from the feed (the first record of a turn keeps it). */
function stakesAt(feed: NarrativeFeed, turn: number): TurnStart | null {
  return feed.records.find((r) => r.turn === turn && r.start)?.start ?? null
}

/** Who else is level: up to two by name, more as a count. */
const levelWith = (names: string[]) => (names.length <= 2 ? names.join(' and ') : `${names.length} others`)

const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`

interface StakeLine { empireId: string; what: string; glory: number; value?: number; rank?: number; places?: number; rivals?: Record<string, number>; missed?: boolean }

/** A turn's harvest lines (the engine's glory scoring, chronicle data), or null when that turn had no harvest. */
function harvestOf(state: GameState, turn: number): StakeLine[] | null {
  const e = state.game.chronicle.find((x) => x.kind === 'harvest' && x.turn === turn)
  return e ? ((e.data?.lines ?? []) as StakeLine[]) : null
}

/**
 * The stakes, as the period began (Lior, 11 Dec 2026): not the strengths'
 * figures, which matter only at nothing, but where each people stands. Its
 * place among the peoples in glory at the last harvest, with whom it trails
 * and leads; for each glory icon it scores, its place, how far it is from the
 * one ahead and the one behind, and how many places score (what it could still
 * win); and how this period's harvest moved it, the plainest sign of what an
 * action was for (another land taken in the region it scores in).
 */
export function stakesText(state: GameState, feed: NarrativeFeed, turn: number, peoples: string[]): string[] {
  const out: string[] = ['# The stakes (the engine\'s reading: what each people prizes and where it stands; never the figures in the prose)', '']
  const fared = faredByHarvest(state)
  const lastTurn = [...fared.keys()].filter((t) => t < turn).sort((a, b) => a - b).at(-1)
  const last = lastTurn === undefined ? undefined : fared.get(lastTurn)
  const before = lastTurn === undefined ? null : harvestOf(state, lastTurn)
  const after = harvestOf(state, turn)
  const start = stakesAt(feed, turn)
  const name = (id: string) => `the ${empireName(state, id)}`
  for (const p of peoples) {
    out.push(`## ${name(p)}`, '')
    // Holdings: where, not how many; nothing at all is what matters.
    const s = start?.[p]
    if (!s) out.push('- not yet risen as the period began')
    else {
      const by = new Map<string, string[]>()
      for (const a of s.held) by.set(continentOf(state, a), [...(by.get(continentOf(state, a)) ?? []), areaName(state, a)])
      const home = state.game.empires[p]?.homeland ?? state.game.fallen.find((e) => e.id === p)?.homeland
      out.push(`- holds: ${[...by].map(([c, as]) => `in ${c}, ${as.join(', ')}`).join('; ') || 'no lands at all'}${home ? `; its homeland ${areaName(state, home)} ${s.held.includes(home) ? 'held' : 'not held'}` : ''}${s.units ? '' : '; no troops at all'}`)
    }
    // Its place among the peoples in glory at the last harvest.
    const me = last?.get(p)
    if (!last || !me) out.push('- glory: not yet counted at a harvest')
    else {
      const total = (id: string) => (last.get(id)!.core + last.get(id)!.other)
      const others = [...last.keys()].filter((id) => id !== p)
      const ahead = others.filter((id) => total(id) > total(p)).sort((a, b) => total(a) - total(b))[0]
      const behind = others.filter((id) => total(id) < total(p)).sort((a, b) => total(b) - total(a))[0]
      const level = others.filter((id) => total(id) === total(p))
      const place = others.filter((id) => total(id) > total(p)).length + 1
      out.push(`- glory at the last harvest: ${level.length ? 'joint ' : ''}${ordinal(place)} of ${last.size} peoples${level.length ? ` (with ${levelWith(level.map(name))})` : ''}${ahead ? `; ${total(ahead) - total(p)} behind ${name(ahead)}` : '; first of all'}${behind ? `; ${total(p) - total(behind)} ahead of ${name(behind)}` : ''}`)
    }
    // Each glory icon it scores: its place, the gaps, what it could win; and how the period's harvest moved it.
    const mine = (lines: StakeLine[] | null) => (lines ?? []).filter((l) => l.empireId === p)
    const now = new Map(mine(after).map((l) => [l.what, l]))
    const was = mine(before)
    // The homeland is in what it holds.
    const whats = [...new Set([...was.map((l) => l.what), ...now.keys()])].filter((w) => w !== 'homeland')
    for (const what of whats) {
      const l = was.find((x) => x.what === what)
      const n = now.get(what)
      const prize = prizeWords(what)
      const standing = (x: StakeLine | undefined): string => {
        if (!x) return 'not yet counted'
        if (!x.value) return 'none at all'
        if (!x.places) return 'some'
        const rivals = Object.entries(x.rivals ?? {})
        const ahead = rivals.filter(([, v]) => v > x.value!).sort((a, b) => a[1] - b[1])[0]
        const behind = rivals.filter(([, v]) => v < x.value! && v > 0).sort((a, b) => b[1] - a[1])[0]
        const level = rivals.filter(([, v]) => v === x.value).map(([id]) => name(id))
        return `${x.rank ? ordinal(x.rank) : 'unplaced'}${level.length ? ` (level with ${levelWith(level)})` : ''}${ahead ? `, ${ahead[1] - x.value} behind ${name(ahead[0])}` : ''}${behind ? `, ${x.value - behind[1]} ahead of ${name(behind[0])}` : ''}; ${x.glory > 0 ? 'scoring' : 'not scoring'}`
      }
      const could = l?.places ? ` (the first ${l.places === 1 ? 'place scores' : `${l.places} places score`})` : ''
      const moved = n && l && n.value !== undefined && l.value !== undefined && n.value !== l.value ? `; by this period's harvest: ${n.value > l.value ? 'more' : 'less'}, now ${standing(n)}` : n && !l ? `; by this period's harvest: ${standing(n)}` : ''
      out.push(`- ${prize}${could}: ${standing(l)}${moved}`)
    }
    out.push('')
  }
  return out
}

export interface Scope {
  /** The event it is for (its first event). */
  event: number
  /** The peoples involved: the actor first, then whom it met. */
  peoples: string[]
  /** Last turn's events between the same peoples or in the same territories. */
  past: { seq: number; turn: number; text: string; why: ('peoples' | 'territory')[]; annal?: AnnalEntry }[]
  /**
   * What these peoples built, in any earlier season (this one too, before the
   * event), in the lands the event touched: the fort an army held behind, the
   * soldiers raised where they fought (Lior, 11 Dec 2026). Builds are here only, never in `past`.
   */
  built?: { seq: number; turn: number; text: string; fortStands: boolean; annal?: AnnalEntry }[]
  /** Companies in this event with a history worth telling (chronicleUnits.ts): the same soldiers as before (Lior, 11 Dec 2026). */
  veterans?: Company[]
}

/** Scope: last turn's events this event touches, by peoples or by territory, with the annals already written about them. */
export function scopeOf(state: GameState, actor: string | null, g: EventGroup, turn: number): Scope {
  const peoples = [actor, g.met].filter(Boolean) as string[]
  const near = new Set(g.areas)
  const past: Scope['past'] = []
  for (const e of state.game.chronicle) {
    if (e.turn !== turn - 1 || !e.text || UNTOLD_KINDS.has(e.kind) || e.kind === 'built') continue
    const es = e.empires ?? []
    const why: ('peoples' | 'territory')[] = []
    if (actor && g.met && es.includes(actor) && es.includes(g.met)) why.push('peoples')
    if ((e.areas ?? []).some((a) => near.has(a))) why.push('territory')
    if (!why.length) continue
    const annal = (state.game.annals ?? []).find((a) => a.events.includes(e.seq))
    past.push({ seq: e.seq, turn: e.turn, text: eventText(e, state), why, ...(annal ? { annal } : {}) })
  }
  const inPast = new Set(past.map((p) => p.seq))
  const built: NonNullable<Scope['built']> = []
  for (const e of state.game.chronicle) {
    if (e.kind !== 'built' || e.seq >= g.events[0] || inPast.has(e.seq)) continue
    if (!(e.empires ?? []).some((x) => peoples.includes(x)) || !(e.areas ?? []).some((a) => near.has(a))) continue
    const forts = ((e.data?.forts as string[] | undefined) ?? []).filter((a) => near.has(a))
    const annal = (state.game.annals ?? []).find((a) => a.events.includes(e.seq))
    built.push({ seq: e.seq, turn: e.turn, text: eventText(e, state), fortStands: forts.some((a) => state.game.areas[a]?.fort), ...(annal ? { annal } : {}) })
  }
  const veterans = veteransIn(state, g.events)
  return { event: g.events[0], peoples, past, ...(built.length ? { built: built.slice(-4) } : {}), ...(veterans.length ? { veterans } : {}) }
}

const KINDS = ['grievance', 'debt', 'alliance', 'victory', 'defeat', 'opportunity', 'threat', 'shared interest'] as const
const TASK = `## Your task

You frame **one people's action** before its annals are written, so that each told event knows why it happened and what came before it. You read it as a historian reads a ruler's deed: the action is fixed, and you work back to the intention behind it (plan recognition). The model is belief, desire, intention: what each people believed, what it wanted, and what it had committed to.

### Beliefs: what each people involved thinks is true right now

- Write from **each people's own side**. The same event is believed differently: a siege faced down by one is a humiliation to the other.
- A short list per people, each belief tagged with a kind: grievance, debt, alliance, victory, defeat, opportunity, threat, shared interest.
- **A grudge is a belief.** Where the scope lists a grudge one people holds against the other, that people holds it: give it as a grievance belief, in the grudge's own terms where the annals keep it, resting on its grievances' numbers. It is one-sided and can be wrong, and it can raise a desire (revenge, a land won back, a rival humbled).
- **A ruler's stance is a belief.** Where the scope lists a ruler's stance toward the other people (a threat, an existential threat, shared interests, or shared interests with a threat), that people holds it: give it as one of its beliefs, tagged threat (say whether existential) or shared interest, with \`from: ["stance"]\`, in the ruler's own words where they gave them. Like any belief, it can be mistaken.
- **Beliefs come only from the events in the event's scope, its grudges and the rulers' stances.** Invent no event. Each belief names the events it rests on (\`from\`, their numbers, or \`"stance"\`). Where the annals already told one of them, believe it as the annals tell it: their names, places and people. With nothing in scope and no stance, a people believes nothing of the other yet: give it no beliefs.
- **A belief can be wrong or partial**: a people can think a rival weak when it is not, or take a withdrawal for a rout. Where the record (the stakes, what followed) shows it was wrong, say how in \`mistaken\`; otherwise leave it empty.
- Choose the beliefs that help explain **this** action, not everything a people might think.

### Desires: what each people would like to bring about

From, in priority order: the rulers' notes (their real intent, stated as theirs), what each people strives for, and where it stands in it (the stakes: whom it trails and by how much, against what it could still win; what it holds and where). A short ranked list per people. Desires can conflict: say so.

### Intention: what the people that acted meant to achieve

The action is done: work back from it to the intention that best explains it.

- **What it gained in what the people prizes is the plainest sign.** The stakes show what each people strives for, where it stands among the peoples in each, and how the period moved it: another land taken in the region it strives for, a rival overtaken in what it prizes, a gap closed. Where the action moved it in something it prizes, that is likely its purpose; where it gained nothing it prizes, look for another (a threat removed, a debt called in, a rival held back).
- Rank by what this action actually shows, not by the order of the inputs: one main intention, and the secondary aims. Marching on the richest land implies wealth; striking a rival's only foothold implies clearing a region; leaving the homeland bare shows what mattered more.
- Say what the people **risked or neglected** by it (the homeland left exposed, a frontier unwatched), the **tension** where desires pull against each other, and the **link to the past** where a belief explains why now.

### The contest's lens, when it is yours

Two peoples' first contest has its kind (its lens) given. A later contest between them is **yours to decide**, where the event says so: from the scope (how they met before, what the annals told of it) and the frame you are writing, decide what kind of happening it was: war, trade or debt, faith or prophecy, a marriage, succession, migration, revolt, diplomacy, betrayal, or a lens of this world's own (the ledger's Lenses). It may continue their last (a debt pressed again) or change with the intention (a trade quarrel that became a war, a war ended by a marriage); a change needs its reason in the frame. Give it in the event's \`lens\` with one line on why.

Where an event names its contest's **lens** (war, trade or debt, faith, a marriage, succession, diplomacy…), it binds: the intention, the risk and the beliefs are in its terms (a trade contest is pressed with goods, credit and prices, not spears), and nothing in the frame turns it into a war it was not.

In the world's own words throughout: no counters, unit names, numbers, scores, rules or players. The standings below are the engine's reading, for you; say what they meant (first among the peoples of the sea, a land short of the Hellenes), never the figures.

### The season

One sentence on what the whole season looked like for the people that acted, from all of its events together (pushing out in every direction reads as a burst of expansion; one strike with everything reads as a gamble).`

const SHAPE = `\`\`\`json
{
  "season": "one sentence on the whole season for the people that acted",
  "events": [
    {
      "event": 59,
      "lens": { "lens": "only where the event's lens is yours to decide: its kind", "why": "one line: why this kind, from the scope and the frame" },
      "beliefs": {
        "empire:e69": [{ "kind": "opportunity", "belief": "what they held true, from their side", "from": [52], "mistaken": "how the record shows it wrong, or empty" }],
        "empire:e27": []
      },
      "desires": {
        "empire:e69": ["first desire", "second, and how it pulls against the first"],
        "empire:e27": ["..."]
      },
      "intention": {
        "main": "the intention this action carried out",
        "secondary": ["a secondary aim"],
        "risk": "what they risked or neglected",
        "tension": "where desires pulled against each other, or empty",
        "link": "which belief explains why now, or empty"
      }
    }
  ]
}
\`\`\`

- \`event\`: the event's number, as its heading gives it. One entry per event.
- \`beliefs\` and \`desires\`: one list per people of the event (its \`empire:\` id). \`kind\`: ${KINDS.join(', ')}. \`from\`: scope event numbers, or \`"stance"\` for a ruler's stance.
- \`lens\`: only for an event whose lens is yours to decide; leave it out otherwise.`

export interface FrameBriefOptions {
  only: number[]
  feed: NarrativeFeed
  /** Each contest's lens, by event, as the annals brief rolled it (`lensesOf`): what kind of happening it was binds the frame too. */
  lenses?: Record<number, string>
}

/**
 * Whether Frame decides this event's lens (Lior, 10 Dec 2026): a contest
 * between two peoples that have contested before. Only their first contest
 * gets the rolled lens; every later one's kind is decided from the story (the
 * scope, their beliefs, desires and intentions), and it may differ from the
 * last.
 */
export function decidesLens(state: GameState, actor: string | null, g: EventGroup, turn: number): boolean {
  if (!actor || !g.met) return false
  const both = (e: ChronicleEvent) => e.kind === 'battle' && (e.empires ?? []).includes(actor) && (e.empires ?? []).includes(g.met!)
  return state.game.chronicle.some((e) => g.events.includes(e.seq) && both(e)) && state.game.chronicle.some((e) => e.turn < turn && both(e))
}

/** The contests' lenses an annals brief rolled, by event: its sheets' `(event #N), lens: …` lines. */
export function lensesOf(annalsBrief: string): Record<number, string> {
  return Object.fromEntries([...annalsBrief.matchAll(/\(event #(\d+)\), lens: ([^\n]+)$/gm)].map((m) => [Number(m[1]), m[2].trim()]))
}

export interface FrameBrief {
  prompt: string
  action: EmpireAction
  /** The events to frame (the action's groups narrowed to what this pass tells), with their scopes. */
  told: EventGroup[]
  scopes: Scope[]
  /** The grudges between the action's peoples, both ways, from the whole past. */
  grudges: Grudge[]
}

/**
 * The action and its scope as text: the action's events grouped, each with its
 * scope; and the action's stakes, notes and strivings. Read by the frame brief, and
 * written out by the lab's action and scope steps.
 */
export function actionText(state: GameState, action: EmpireAction, told: EventGroup[], lenses: Record<number, string> = {}): string {
  const decide = (g: EventGroup) => decidesLens(state, action.actor, g, action.turn)
  const ev = (s: number) => state.game.chronicle.find((e) => e.seq === s)!
  const out = [`# The action: ${action.actor ? the(state, action.actor) : 'no people'}, period ${action.turn}`, '']
  for (const g of told) {
    out.push(`## Event #${g.events[0]}${g.met ? `: against ${the(state, g.met)}` : ''}${g.areas.length ? ` (${g.areas.map((a) => areaName(state, a)).join(', ')})` : ''}`, '')
    for (const s of g.events) out.push(`- #${s}: ${eventText(ev(s), state)}`)
    const lens = [...new Set(g.events.map((s) => lenses[s]).filter(Boolean))]
    if (decide(g)) out.push("- the contest's lens: **yours to decide** (they have contested before, so it is not rolled: decide what kind of happening this was from the scope and what each side believed, desired and intended; it may differ from their last)")
    else if (lens.length) out.push(`- the contest's lens: **${lens.join('; ')}** (binding: what kind of happening it was, so what the people believed, wanted and intended is in its terms; fighting only where it calls for it)`)
    out.push('')
  }
  // The action's other events (not this pass's): what else the people did that season.
  const rest = action.groups.filter((g) => !told.some((t) => g.events.some((s) => t.events.includes(s)))).flatMap((g) => g.events)
  if (rest.length) {
    out.push('## Also in the same season (not told here; for the season line)', '')
    for (const s of rest) out.push(`- #${s}: ${eventText(ev(s), state)}`)
    out.push('')
  }
  return out.join('\n')
}

export function scopeText(state: GameState, feed: NarrativeFeed, action: EmpireAction, scopes: Scope[]): string {
  const out: string[] = ['# The scope (the engine\'s: the only past you may use)', '']
  for (const s of scopes) {
    out.push(`## For event #${s.event}: last period, ${s.peoples.map((p) => `${the(state, p)} (\`empire:${p}\`)`).join(' and ')}`, '')
    if (!s.past.length) out.push('- nothing last period between these peoples or in these lands')
    for (const p of s.past) {
      out.push(`- #${p.seq} (period ${p.turn}, ${p.why.map((w) => (w === 'peoples' ? 'the same peoples' : 'the same lands')).join(' and ')}): ${p.text}`)
      if (p.annal) out.push(`  - as the annals told it (\`${p.annal.id}\`, ${p.annal.year}, ${p.annal.place}): ${p.annal.text}`)
    }
    if (s.veterans?.length) {
      out.push('', '### Veterans here (the same soldiers as before: `unit:` ids, what they went through)')
      for (const v of s.veterans) out.push(`- \`${v.id}\` (${v.empire ? the(state, v.empire) : 'a people'}, ${v.members.length === 1 ? 'one body of troops' : `${v.members.length} bodies of troops`}): ${companyLine(v)}`)
    }
    if (s.built?.length) {
      out.push('', `### Built earlier in these lands (what stood there when this happened)`)
      for (const b of s.built) {
        out.push(`- #${b.seq} (period ${b.turn}): ${b.text}${b.fortStands ? ' The fort still stands.' : ''}`)
        if (b.annal) out.push(`  - as the annals told it (\`${b.annal.id}\`): ${b.annal.text}`)
      }
    }
    out.push('')
  }
  const peoples = [...new Set(scopes.flatMap((s) => s.peoples))]
  if (!peoples.length && action.actor) peoples.push(action.actor)
  out.push(...stakesText(state, feed, action.turn, peoples))
  // A note written for one of these peoples; a note for no people (from before notes named one) only when it names a land the action touched (Lior, 10 Dec 2026).
  const lands = [...new Set(action.groups.flatMap((g) => g.areas))].map((a) => areaName(state, a).toLowerCase())
  const notes = state.game.journal.filter((n) => n.turn === action.turn && (n.empireId ? peoples.includes(n.empireId) : lands.some((l) => n.text.toLowerCase().includes(l))))
  out.push('# The rulers\' notes this period', '')
  out.push(...(notes.length ? notes.map((n) => `- ${n.empireId ? `${the(state, n.empireId)}'s ruler` : 'a ruler'}: ${n.text}`) : ['- none']), '')
  out.push(...grudgesText(state, grudgesBetween(state, feed, peoples, action.turn)))
  out.push(...stancesText(state, action, peoples))
  out.push('# What each people strives for (the engine\'s reading; equals, none ranked above the others)', '')
  for (const p of peoples) {
    const s = stroveFor(state, p)
    out.push(`- ${the(state, p)}: ${s.ambitions.length ? s.ambitions.join('; ') : 'nothing recorded'}`)
  }
  out.push('')
  const ledger = annalsLedger(state).split('\n').filter((l) => /^\s*-\s/.test(l) && peoples.some((p) => l.includes(`empire:${p}`) || l.includes(empireName(state, p))))
  if (ledger.length) out.push('# The ledger on these peoples', '', ...ledger.slice(-10), '')
  return out.join('\n')
}

/**
 * Each people's stance toward the other peoples of the action, as it stood
 * when the action began (stances.ts: set by its player, story only). Empty
 * when none was set.
 */
export function stancesFor(state: GameState, action: EmpireAction, peoples: string[]): { people: string; toward: string; stance: Stance; belief?: string }[] {
  const out: { people: string; toward: string; stance: Stance; belief?: string }[] = []
  for (const p of peoples) {
    const held = stancesOf(state.game, p, action.events[0])
    for (const q of peoples) {
      const s = q !== p ? held.get(q) : undefined
      if (s && (s.stance !== 'none' || s.belief)) out.push({ people: p, toward: q, stance: s.stance, ...(s.belief ? { belief: s.belief } : {}) })
    }
  }
  return out
}

/** The scope's stances section (Frame reads them as beliefs). */
function stancesText(state: GameState, action: EmpireAction, peoples: string[]): string[] {
  const list = stancesFor(state, action, peoples)
  if (!list.length) return []
  const out = ['# The rulers\' stances (what each ruler holds the other people to be: a belief of that people, possibly wrong)', '']
  for (const s of list) out.push(`- ${the(state, s.people)} (\`empire:${s.people}\`) hold ${the(state, s.toward)} ${STANCE_WORDS[s.stance]}${s.belief ? `; in the ruler's words: "${s.belief}"` : ''}`)
  out.push('')
  return out
}

/** The frame brief for one pass (one action's events in `only`), or null when it has nothing to frame. */
export function frameBrief(state: GameState, o: FrameBriefOptions): FrameBrief | null {
  const found = actionFor(state, o.only)
  if (!found || !found.told.length) return null
  const { action, told } = found
  const scopes = told.map((g) => scopeOf(state, action.actor, g, action.turn))
  const out = ['# Frame brief', '', TASK, '', '## How to reply', '', 'Reply with one JSON object in exactly this shape, in a ```json block, and nothing else:', '', SHAPE, '', CACHE_MARK.trimEnd(), '']
  out.push(scopeText(state, o.feed, action, scopes), CACHE_MARK.trimEnd(), '', actionText(state, action, told, o.lenses))
  const peoples = [...new Set(scopes.flatMap((s) => s.peoples))]
  return { prompt: out.join('\n'), action, told, scopes, grudges: grudgesBetween(state, o.feed, peoples, action.turn) }
}

/** `from`: the events it rests on, and 'stance' where it is its ruler's stance (stances.ts). */
export interface Belief { kind: (typeof KINDS)[number]; belief: string; from: (number | 'stance')[]; mistaken: string }
export interface Intention { main: string; secondary: string[]; risk: string; tension: string; link: string }
export interface Frame {
  event: number
  /** The contest's lens, where Frame decides it (a later contest between the same peoples). */
  lens?: { lens: string; why: string }
  beliefs: Record<string, Belief[]>
  desires: Record<string, string[]>
  intention: Intention
}
export interface ParsedFrame {
  season: string
  frames: Frame[]
  /** The lenses Frame decided, by each event of the contest's group (its sheet names one of them). */
  lenses: Record<number, { lens: string; why: string }>
  /** The grudges the action's told events feed, for Tell to write or rewrite in the ledger. */
  fed: Grudge[]
  errors: string[]
}

/** A frame reply, checked: every event framed, beliefs only from the scope, desires for the people that acted, a main intention and its risk. */
export function parseFrameReply(reply: string, state: GameState, o: FrameBriefOptions): ParsedFrame {
  const brief = frameBrief(state, o)
  const empty = { season: '', frames: [], lenses: {}, fed: [] }
  const m = /```json\s*([\s\S]*?)```/.exec(reply)
  let data: { season?: unknown; events?: unknown }
  try {
    data = JSON.parse((m ? m[1] : reply).trim())
  } catch {
    return { ...empty, errors: ['The reply is not one JSON object in a ```json block.'] }
  }
  if (!brief) return { ...empty, errors: [] }
  const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '')
  const errors: string[] = []
  const frames: Frame[] = []
  const lenses: ParsedFrame['lenses'] = {}
  const actor = brief.action.actor ? `empire:${brief.action.actor}` : null
  const peoplesOf = (s: Scope) => s.peoples.map((p) => `empire:${p}`)
  const stances = stancesFor(state, brief.action, [...new Set(brief.scopes.flatMap((s) => s.peoples))])
  const byPeople = (raw: unknown, s: Scope, at: string, what: string): [string, unknown][] => {
    const given = (raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}) as Record<string, unknown>
    return Object.entries(given).filter(([people]) => {
      if (peoplesOf(s).includes(people)) return true
      errors.push(`${at}: ${what} for "${people}", which is not ${peoplesOf(s).join(' or ')}.`)
      return false
    })
  }
  for (const [i, raw] of (Array.isArray(data.events) ? data.events : []).entries()) {
    const r = raw as Record<string, unknown>
    const at = `Event ${i + 1}`
    const event = Number(r.event)
    const scope = brief.scopes.find((s) => s.event === event)
    if (!scope) {
      errors.push(`${at}: ${r.event} is not one of the events to frame (${brief.scopes.map((s) => `#${s.event}`).join(', ')}).`)
      continue
    }
    const beliefs: Record<string, Belief[]> = {}
    // What a belief may rest on: last period's events in scope, and the grievances of the grudges between the event's peoples.
    const known = [...new Set([...scope.past.map((p) => p.seq), ...(scope.built ?? []).map((b) => b.seq), ...(scope.veterans ?? []).flatMap((v) => v.steps.map((x) => x.seq)), ...brief.grudges.filter((g) => scope.peoples.includes(g.holder) && scope.peoples.includes(g.culprit)).flatMap((g) => g.grievances.map((x) => x.seq))])]
    for (const [people, list] of byPeople(r.beliefs, scope, at, 'beliefs')) {
      beliefs[people] = []
      for (const x of Array.isArray(list) ? (list as Record<string, unknown>[]) : []) {
        const kind = str(x.kind) as Belief['kind']
        const raw = Array.isArray(x.from) ? x.from : []
        const onStance = raw.some((f) => f === 'stance')
        const from: Belief['from'] = [...raw.filter((f) => f !== 'stance').map(Number).filter(Number.isInteger), ...(onStance ? (['stance'] as const) : [])]
        const hasStance = stances.some((st) => `empire:${st.people}` === people && scope.peoples.includes(st.toward))
        const grounds = [...known.map((k) => `#${k}`), ...(hasStance ? ['"stance"'] : [])]
        if (!KINDS.includes(kind)) errors.push(`${at}, ${people}: kind "${x.kind}" is not one of ${KINDS.join(', ')}.`)
        else if (!str(x.belief)) errors.push(`${at}, ${people}: a ${kind} with no belief.`)
        else if (!from.length || from.some((f) => (f === 'stance' ? !hasStance : !known.includes(f)))) errors.push(`${at}, ${people}: a belief must rest on the scope's events${hasStance ? ", its grudges' grievances or its ruler's stance" : " or its grudges' grievances"} (${grounds.join(', ') || 'none: then give no beliefs'}); it names ${from.map((f) => (f === 'stance' ? '"stance"' : `#${f}`)).join(', ') || 'none'}.`)
        else beliefs[people].push({ kind, belief: str(x.belief), from, mistaken: str(x.mistaken) })
      }
    }
    const desires: Record<string, string[]> = {}
    for (const [people, list] of byPeople(r.desires, scope, at, 'desires')) desires[people] = (Array.isArray(list) ? list : []).map(str).filter(Boolean)
    if (actor && !desires[actor]?.length) errors.push(`${at}: no desires for ${actor}, the people that acted.`)
    const t = (r.intention && typeof r.intention === 'object' ? r.intention : {}) as Record<string, unknown>
    const intention: Intention = { main: str(t.main), secondary: (Array.isArray(t.secondary) ? t.secondary : []).map(str).filter(Boolean), risk: str(t.risk), tension: str(t.tension), link: str(t.link) }
    if (!intention.main) errors.push(`${at}: no main intention.`)
    if (!intention.risk) errors.push(`${at}: no risk.`)
    const group = brief.told.find((g) => g.events[0] === event)
    const l = (r.lens && typeof r.lens === 'object' ? r.lens : {}) as Record<string, unknown>
    const lens = group && decidesLens(state, brief.action.actor, group, brief.action.turn) ? { lens: str(l.lens).toLowerCase(), why: str(l.why) } : undefined
    if (lens && (!lens.lens || !lens.why)) errors.push(`${at}: the contest's lens is yours to decide: give "lens" with its kind and why.`)
    if (lens?.lens && lens.why) for (const s of group!.events) lenses[s] = lens
    frames.push({ event, beliefs, desires, intention, ...(lens ? { lens } : {}) })
  }
  for (const s of brief.scopes) if (!frames.some((f) => f.event === s.event)) errors.push(`Event #${s.event} has no frame.`)
  const season = str(data.season)
  if (!season) errors.push('No season sentence.')
  return { season, frames, lenses, fed: grudgesFed(state, o.feed, brief.told.flatMap((g) => g.events)), errors }
}

/** A fix request for a frame reply that can't be used, or null. */
export function frameFixRequest(parsed: ParsedFrame): string | null {
  return parsed.errors.length ? `Your reply can't be used yet:\n${parsed.errors.map((e) => `- ${e}`).join('\n')}\nReply again with the whole JSON object, fixed.` : null
}

const WHY_RULE = '- **No why beyond the record.**'
const FRAME_RULE = "- **Tell the frame.** Under each event is its frame: what each people believed (some beliefs were wrong), what it desired, and the intention the action carried out. Follow the ranking: the main intention leads, the secondary aims follow, and no goal gets equal weight. Where the past explains the event, mention it in the telling as people at the time would (a grievance spoken of, a defeat remembered). A mistaken belief is told as what they thought and acted on; let what happened show it wrong, never a line saying so (no \"they were wrong\", no \"they were mistaken\"). Show the risk taken as what was left exposed, and the tension as who pressed which way. A ruler's own note is quoted as theirs; rumour is for what the frame leaves open, such as blame and what was said afterwards.\n- **Results as they looked on the ground.** Losses are transfers, not disappearances: deserters went somewhere, herds ended up in someone's pasture, the dead were buried by someone. Keep strengths, scores and their ratios out of the prose."

/**
 * The annals brief with the frame in it: the fixed instructions first and
 * marked for caching (the title, which names the period, moves after the
 * mark), the register's rule on motives turned to "tell the frame", and each
 * event's frame under its first event line.
 */
export function withFrame(prompt: string, state: GameState, parsed: ParsedFrame): string {
  const lines = prompt.split('\n')
  const out: string[] = []
  const name = (id: string) => empireName(state, id.replace(/^empire:/, ''))
  for (const line of lines) {
    if (line.startsWith(WHY_RULE)) {
      out.push(FRAME_RULE)
      continue
    }
    // A later contest's lens, as Frame decided it, in place of the rolled one.
    const sheet = /^(\s*- Contest at .*\(event #(\d+)\), lens: ).+$/.exec(line)
    const decided = sheet ? parsed.lenses[Number(sheet[2])] : undefined
    out.push(decided ? `${sheet![1]}${decided.lens} (not rolled: they have contested before, and the frame decided it: ${decided.why})` : line)
    const m = /^- #(\d+) /.exec(line)
    const f = m ? parsed.frames.find((x) => x.event === Number(m[1])) : undefined
    if (!f) continue
    const t = f.intention
    out.push(`  - intention (the frame): ${t.main}${t.secondary.length ? `; also: ${t.secondary.join('; ')}` : ''}; risk: ${t.risk}${t.tension ? `; tension: ${t.tension}` : ''}${t.link ? `; the past: ${t.link}` : ''}`)
    for (const [people, ds] of Object.entries(f.desires)) if (ds.length) out.push(`  - desired by the ${name(people)}: ${ds.join('; ')}`)
    for (const [people, bs] of Object.entries(f.beliefs)) if (bs.length) out.push(`  - believed by the ${name(people)}: ${bs.map((x) => `${x.kind}: ${x.belief}${x.mistaken ? ` (mistaken: ${x.mistaken})` : ''}`).join('; ')}`)
    if (parsed.season && f === parsed.frames[0]) out.push(`  - the season: ${parsed.season}`)
  }
  // The grudges this action feeds, for the telling to keep in the ledger.
  const keep = grudgesToKeep(state, parsed.fed)
  if (keep) out.push('', keep)
  // The fixed part first: the title (it names the period) moves after the instructions, then the cache mark.
  const title = out[0]?.startsWith('# ') ? out.shift()! : ''
  const text = out.join('\n')
  const at = text.search(/\n# (?!#)/)
  if (at < 0) return [title, text].filter(Boolean).join('\n')
  return `${text.slice(0, at).replace(/^\n+/, '')}\n\n${CACHE_MARK}${title ? `${title}\n` : ''}${text.slice(at + 1)}`
}

const yearBC = (y: string) => {
  const m = /(\d{3,5})\s*BC/i.exec(y)
  return m ? Number(m[1]) : null
}

/** How long after coming to prominence a person can still act without a check: past this, an heir should have taken over. */
const ACTIVE_YEARS = 60

/**
 * What a framed telling must not do, checked before it is kept (Lior, 10 Dec
 * 2026: the slips that lost a blind comparison, though the brief forbade
 * them): the strength figures or their ratios in the prose; a person still
 * acting long past the year they came to prominence; the dead left nowhere;
 * a sickness striking a leader at the turning point.
 */
export function toldProblems(entries: Pick<AnnalEntry, 'id' | 'year' | 'text'>[], ledger: string): string[] {
  const out: string[] = []
  const people = [...ledger.matchAll(/^\s*-\s*`char:[^`]+`\s+([^,;(]+?)[,;(][^\n]*?prominent c\. (\d{3,5}) BC/gim)].map((m) => ({ name: m[1].trim(), year: Number(m[2]) }))
  for (const e of entries) {
    const at = `\`${e.id}\``
    const text = e.text
    const ratio = /\b(?:twice|thrice|three times|four times|double|half)\b[^.;]{0,40}?\b(?:strength|strong|numbers|many|field|fielded|muster|mustered|raise|raised|gather|gathered|bring|brought|army|host|force)\b|\bstrength\b[^.;]{0,25}\b(?:\d|one|two|three|four)\b[^.;]{0,15}\b(?:to|against)\b/i.exec(text)
    if (ratio) out.push(`${at} gives a strength ratio ("${ratio[0]}"): the strengths are the engine's reading. Show what the numbers meant (a small kingdom against a sea power), never the ratio.`)
    const sick = /\b(?:fever|fell (?:ill|sick)|sickened|sickness|was taken ill|plague)\b/i.exec(text)
    if (sick) out.push(`${at} turns on a sickness ("${sick[0]}"), a stock device. Find a cause from this people's own material and what the record shows.`)
    const dead = /\bunburied\b|\b(?:no one|none|nobody) (?:left )?to bury\b|\bleft (?:to|for) the (?:vultures|jackals|crows|birds|dogs)\b|\bwhere they fell\b/i.exec(text)
    if (dead) out.push(`${at} leaves the dead nowhere ("${dead[0]}"): losses are transfers. Say who buried them, or where they went.`)
    const year = yearBC(e.year)
    if (year === null) continue
    for (const p of people) {
      const gap = p.year - year
      if (gap > ACTIVE_YEARS && new RegExp(`\\b${p.name.split(/\s+/)[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(text)) out.push(`${at} (${e.year}) names ${p.name}, who came to prominence c. ${p.year} BC, ${gap} years before. If they still act here, an heir or successor takes over (name them in the ledger's Threads); if they are only remembered, say so plainly.`)
    }
  }
  return out
}

/** A fix request for a telling with problems, or null. */
export function toldFixRequest(problems: string[]): string | null {
  return problems.length ? ['Your annals can be kept, but fix these first:', ...problems.map((p) => `- ${p}`), '', 'Send the whole reply again, fixed, as one JSON object in the same shape, with nothing before or after it.'].join('\n') : null
}
