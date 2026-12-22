// Storylines: the long patterns the engine can find in a game by itself, that
// no single action shows (Lior, 22 Dec 2026: let Translate "create additional
// information by analyzing the game"). Story sifting, in the research's term:
// a land that passed through many hands, a ring of conquerors conquered, a
// faith's descent and who left it, a fear that came true years later, a
// people that never fought.
//
// Scope looks back one turn, and at grudges between the two peoples of an
// action. A storyline spans the whole game and any number of peoples, so it
// can be a unit of telling by itself: its beats are the scope, already
// chosen. It costs no AI call.
//
// Each storyline is found from events alone and says when it could first be
// known (`knownAt`): a live teller may use it from then on, a later historian
// at any point. `through` finds what was known after an event, so a live
// brief never leaks a later turn.
//
// Ranking: how long it spans, how many peoples it ties together, how sharp
// its reversal is, and how rare its kind is in this game (surprising matches
// make better stories: Kreminski et al., "Select the Unexpected", 2022).
//
// Lab only for now: nothing in the game or the lab's recipes calls it yet.
// Pure: reads events and stances, no I/O, no AI, no randomness.

import { ARTEFACT_BY_ID } from './data/artefacts.ts'
import type { GameState } from './rules.ts'
import type { AreaId, ChronicleEvent, EmpireId, StanceEntry } from './types.ts'

export type StorylineKind =
  | 'place' // one land, three holders or more
  | 'conquerorConquered' // A took B's capital or field, then C did it to A...
  | 'ring' // ...and the last was beaten by the first
  | 'faith' // a religion's peoples, in the order they took it
  | 'faithLeft' // a people that left one faith for another
  | 'faithWar' // two peoples of one faith at war, or one that left it struck by one that kept it
  | 'fearBorneOut' // it held them a threat; later they struck
  | 'fearUnmet' // it held them a threat for long; they never came
  | 'friendStruck' // it held them a friend; then one struck the other
  | 'struckBack' // it attacked them and failed; then they came for it
  | 'emptyCapital' // the capital fell while its army was elsewhere
  | 'remnant' // a people that lived on after its capital fell
  | 'pileOn' // attacked by two peoples or more in one turn
  | 'peaceful' // a people that never fought, over a long life
  | 'leaderLife' // a named leader's deeds and end
  | 'passedOver' // a people that kept refusing leaders
  | 'sameAge' // new faiths and named sages in the same two turns, among different peoples
  | 'briefLife' // rose and fell at once
  | 'world' // a group of peoples that shaped each other (chronicleWorlds.ts; never found here)

export interface StoryBeat {
  seq: number
  turn: number
  what: string
}

export interface Storyline {
  /** `story:<kind>:<key>`: stable while the game goes on, so a kept telling can be found again. */
  id: string
  kind: StorylineKind
  /** One plain line saying what the pattern is. */
  gist: string
  empires: EmpireId[]
  areas: AreaId[]
  beats: StoryBeat[]
  /** The event that completed the pattern: before it, no one could have told it. */
  knownAt: number
  score: number
}

export interface StorySource {
  chronicle: ChronicleEvent[]
  stances?: StanceEntry[]
  nameOf: (id: EmpireId) => string
  areaName: (id: AreaId) => string
}

/** Turns a fear or a peace has to last before it is worth telling. */
const LONG_FEAR = 5
const LONG_PEACE = 8
/** Leaders refused before it becomes a trait. */
const MANY_REFUSED = 3
/** How sharp each pattern's reversal is, 0-3. */
const REVERSAL: Record<StorylineKind, number> = {
  ring: 3, faithWar: 3, friendStruck: 3, conquerorConquered: 2, struckBack: 2, emptyCapital: 2, faithLeft: 2, fearBorneOut: 2, leaderLife: 2,
  place: 1, remnant: 1, pileOn: 1, sameAge: 1, faith: 1, briefLife: 1, fearUnmet: 0, peaceful: 0, passedOver: 0, world: 0,
}

interface Clash { seq: number; turn: number; winner: EmpireId; loser: EmpireId; attacker: EmpireId; area?: AreaId; capital: boolean }

/** Independent rulers (empire id `kingdom`) are no single people: no storyline follows them. */
const isPeople = (id: string | undefined | null): id is EmpireId => !!id && id !== 'kingdom'

const isReligion = (id: unknown): id is string => typeof id === 'string' && !!ARTEFACT_BY_ID[id]?.religion

/** Every fight between two peoples that one side won, a capital's fall folded into the battle that took it. */
function clashesOf(events: ChronicleEvent[]): Clash[] {
  const out: Clash[] = []
  for (const e of events) {
    const [a, b] = e.empires ?? []
    if (!isPeople(a) || !isPeople(b)) continue
    if (e.kind === 'battle') {
      const winner = (e.data as { winner?: 'active' | 'defender' | null } | undefined)?.winner
      if (winner) out.push({ seq: e.seq, turn: e.turn, attacker: a, winner: winner === 'active' ? a : b, loser: winner === 'active' ? b : a, area: e.areas?.[0], capital: false })
    } else if (e.kind === 'capitalFalls') {
      const battle = out.findLast((c) => c.turn === e.turn && c.winner === b && c.loser === a && c.area === e.areas?.[0])
      if (battle) Object.assign(battle, { capital: true, seq: e.seq })
      else out.push({ seq: e.seq, turn: e.turn, attacker: b, winner: b, loser: a, area: e.areas?.[0], capital: true })
    }
  }
  return out
}

/** A people's name after "the": the card's own article and its bracketed second name dropped (`The Shogunate`, `Zhou (Chou)`). */
export const plainName = (name: string) => name.replace(/^The /, '').replace(/ \([^)]*\)$/, '')

/** Every storyline in the events up to `through` (all of them unless given), best first. */
export function findStorylines(source: StorySource, through = Infinity): Storyline[] {
  const events = source.chronicle.filter((e) => e.seq <= through)
  const stances = (source.stances ?? []).filter((s) => s.at <= through)
  const nameOf = (id: EmpireId) => plainName(source.nameOf(id))
  const the = (id: EmpireId) => `the ${nameOf(id)}`
  const The = (id: EmpireId) => `The ${nameOf(id)}`
  const land = source.areaName
  const lastTurn = events.at(-1)?.turn ?? 0
  const found: Omit<Storyline, 'score'>[] = []
  const add = (kind: StorylineKind, key: string, gist: string, beats: StoryBeat[], empires: EmpireId[], areas: (AreaId | undefined)[] = [], knownAt = Math.max(...beats.map((b) => b.seq))) =>
    found.push({ id: `story:${kind}:${key}`, kind, gist, beats: [...beats].sort((a, b) => a.seq - b.seq), empires: [...new Set(empires)], areas: [...new Set(areas.filter((a): a is AreaId => !!a))], knownAt })

  const rises = new Map<EmpireId, ChronicleEvent>()
  const falls = new Map<EmpireId, ChronicleEvent>()
  for (const e of events) {
    const id = e.empires?.[0]
    if (id && e.kind === 'empireRises') rises.set(id, e)
    if (id && e.kind === 'empireFalls') falls.set(id, e)
  }
  const clashes = clashesOf(events)
  const clashWords = (c: Clash) =>
    c.capital ? `${the(c.winner)} take ${land(c.area!)}, the capital of ${the(c.loser)}`
    : c.attacker === c.winner ? `${the(c.winner)} attack ${the(c.loser)}${c.area ? ` in ${land(c.area)}` : ''} and win`
    : `${the(c.winner)} hold${c.area ? ` ${land(c.area)}` : ''} against ${the(c.loser)}`
  const clashBeat = (c: Clash): StoryBeat => ({ seq: c.seq, turn: c.turn, what: clashWords(c) })

  // --- Lands: who held each, in order.
  const holders = new Map<AreaId, { by: EmpireId | null; beat: StoryBeat }[]>()
  const pass = (area: AreaId | undefined, by: EmpireId | null, e: ChronicleEvent, what: string) => {
    if (!area) return
    const line = holders.get(area) ?? []
    if (line.at(-1)?.by === by && line.length) return
    holders.set(area, [...line, { by, beat: { seq: e.seq, turn: e.turn, what } }])
  }
  for (const e of events) {
    const [a, b] = e.empires ?? []
    if (e.kind === 'empireRises' && a) for (const x of e.areas ?? []) pass(x, a, e, `${the(a)} come to power in ${land(x)}`)
    else if (e.kind === 'power' && a && b && (e.data as { power?: string } | undefined)?.power === 'convertStart') for (const x of e.areas ?? []) pass(x, a, e, `${land(x)} goes over from ${the(b)} to ${the(a)}`)
    else if (e.kind === 'kingdomRises') for (const x of e.areas ?? []) pass(x, null, e, `${land(x)} breaks away${a ? ` from ${the(a)}` : ''} under its own rulers`)
    else if (e.kind === 'battle' && a && (e.data as { winner?: string } | undefined)?.winner === 'active') for (const x of e.areas ?? []) pass(x, isPeople(a) ? a : null, e, `${isPeople(a) ? the(a) : 'independent rulers'} take ${land(x)}${isPeople(b) ? ` from ${the(b)}` : ''} in battle`)
    else if (e.kind === 'movement' && a) {
      const moves = (e.data as { moves?: { to: AreaId }[] } | undefined)?.moves ?? []
      for (const m of moves) if (!holders.has(m.to)) pass(m.to, a, e, `${the(a)} settle ${land(m.to)}`)
    }
  }
  for (const [area, line] of holders) {
    const peoples = [...new Set(line.map((h) => h.by).filter((x): x is EmpireId => !!x))]
    // Counted by name: a people that fell and came back is one people to a reader.
    const names = new Set(peoples.map(nameOf)).size
    if (names < 3) continue
    add('place', area, `${land(area)} passed through the hands of ${names} peoples`, line.map((h) => h.beat), peoples, [area], line.find((_, i) => new Set(line.slice(0, i + 1).flatMap((h) => (h.by ? [nameOf(h.by)] : []))).size === 3)!.beat.seq)
  }

  // --- Conquerors conquered: each link's loser won the link before it, later in time. A ring closes when the last winner is the first loser.
  const steps = clashes.filter((c) => c.attacker === c.winner)
  const chains: Clash[][] = []
  const grow = (chain: Clash[]) => {
    const tail = chain.at(-1)!
    const seen = new Set(chain.map((c) => c.loser))
    const next = steps.filter((c) => c.loser === tail.winner && c.seq > tail.seq && !(seen.has(c.winner) && c.winner !== chain[0].loser))
    // Only the first time each new people does it: later blows by the same hand are the same link.
    const firsts = next.filter((c, i) => next.findIndex((x) => x.winner === c.winner) === i)
    if (!firsts.length) chains.push(chain)
    for (const c of firsts) {
      if (c.winner === chain[0].loser) chains.push([...chain, c])
      else grow([...chain, c])
    }
  }
  for (const c of steps) grow([c])
  const isRing = (chain: Clash[]) => chain.length >= 3 && chain.at(-1)!.winner === chain[0].loser
  const inside = (small: Clash[], big: Clash[]) => small !== big && small.length < big.length && small.every((c) => big.some((d) => d.winner === c.winner && d.loser === c.loser))
  const kept = new Set<string>()
  for (const chain of chains.filter((c) => c.length >= 3).sort((a, b) => b.length - a.length)) {
    const ring = isRing(chain)
    if (chains.some((big) => inside(chain, big) && (isRing(big) || !ring))) continue
    const key = [chain[0].loser, ...chain.map((c) => c.winner)].join('>')
    if (kept.has(key)) continue
    kept.add(key)
    const peoples = [chain[0].loser, ...chain.map((c) => c.winner)]
    add(ring ? 'ring' : 'conquerorConquered', key,
      ring ? `Each conqueror was conquered in turn, until ${the(chain[0].loser)}, the first to be beaten, struck down the last` : `Each conqueror was conquered in turn: ${peoples.map(nameOf).join(', then ')}`,
      chain.map(clashBeat), peoples, chain.map((c) => c.area))
  }

  // --- Faiths.
  const faithOf = new Map<EmpireId, string>()
  const followers = new Map<string, { id: EmpireId; beat: StoryBeat }[]>()
  const left: { id: EmpireId; from: string; to: string; beat: StoryBeat }[] = []
  const born = new Map<number, { id: EmpireId; beat: StoryBeat }[]>()
  for (const e of events) {
    const id = e.empires?.[0]
    const artefact = (e.data as { artefact?: string } | undefined)?.artefact
    if (!id || (e.kind !== 'artefact' && e.kind !== 'adopt') || !isReligion(artefact)) continue
    const faith = ARTEFACT_BY_ID[artefact].name
    const earlier = followers.get(faith) ?? []
    const beat = { seq: e.seq, turn: e.turn, what: earlier.length ? `${the(id)} take up ${faith}` : `${faith} is born among ${the(id)}` }
    const before = faithOf.get(id)
    if (before && before !== faith) left.push({ id, from: before, to: faith, beat: { ...beat, what: `${the(id)} leave ${before} for ${faith}` } })
    faithOf.set(id, faith)
    followers.set(faith, [...earlier, { id, beat }])
    if (!earlier.length) born.set(e.turn, [...(born.get(e.turn) ?? []), { id, beat }])
  }
  for (const [faith, line] of followers) {
    const peoples = [...new Set(line.map((f) => f.id))]
    const gone = left.filter((l) => l.from === faith)
    if (peoples.length >= 2) add('faith', faith, `${faith} passed from people to people: ${peoples.map(nameOf).join(', ')}`, [...line.map((f) => f.beat), ...gone.map((l) => l.beat)], peoples, [], line.find((f) => f.id !== line[0].id)!.beat.seq)
  }
  for (const l of left) {
    const first = followers.get(l.from)!
    add('faithLeft', `${l.id}:${l.to}`, `${The(l.id)} left ${l.from} for ${l.to}`, [first.find((f) => f.id === l.id)!.beat, l.beat], [l.id])
    const blow = steps.find((c) => c.seq > l.beat.seq && c.loser === l.id && followers.get(l.from)!.some((f) => f.id === c.winner && f.beat.seq < c.seq))
    if (blow) add('faithWar', `${blow.winner}:${l.id}`, `${The(l.id)} left ${l.from}, and ${the(blow.winner)}, ${first[0].id === blow.winner ? 'among whom it was born' : 'who kept it'}, marched on them`, [first.find((f) => f.id === blow.winner)!.beat, first.find((f) => f.id === l.id)!.beat, l.beat, clashBeat(blow)], [blow.winner, l.id], [blow.area])
  }
  const faithAt = (id: EmpireId, seq: number) => {
    const taken = [...followers].flatMap(([faith, line]) => line.filter((f) => f.id === id && f.beat.seq < seq).map((f) => ({ faith, beat: f.beat })))
    return taken.sort((a, b) => a.beat.seq - b.beat.seq).at(-1)
  }
  for (const c of steps) {
    const [ours, theirs] = [faithAt(c.winner, c.seq), faithAt(c.loser, c.seq)]
    if (!ours || ours.faith !== theirs?.faith || found.some((s) => s.id === `story:faithWar:${c.winner}:${c.loser}`)) continue
    add('faithWar', `${c.winner}:${c.loser}`, `${The(c.winner)} and ${the(c.loser)} shared ${ours.faith}, and fought`, [ours.beat, theirs.beat, clashBeat(c)], [c.winner, c.loser], [c.area])
  }
  // Faiths born and named sages arising within two turns of each other: the pattern Jaspers called an axial age.
  for (const e of events) {
    const d = e.data as { leader?: string; named?: boolean; types?: string[] } | undefined
    const id = e.empires?.[0]
    if (e.kind === 'leaderRises' && id && d?.named && d.leader && d.types?.some((t) => t === 'philosopher' || t === 'religious')) born.set(e.turn, [...(born.get(e.turn) ?? []), { id, beat: { seq: e.seq, turn: e.turn, what: `${d.leader} teaches among ${the(id)}` } }])
  }
  let told = -Infinity
  for (const turn of [...born.keys()].sort((a, b) => a - b)) {
    const line = [...born.get(turn)!, ...(born.get(turn + 1) ?? [])]
    const peoples = [...new Set(line.map((b) => b.id))]
    if (turn <= told + 1 || peoples.length < 3) continue
    told = turn
    add('sameAge', String(turn), `Within one age, ${peoples.map(the).join(', ')} each found a new teaching`, line.map((b) => b.beat), peoples)
  }

  // --- What the rulers believed (their stances), against what came of it.
  const beliefs = new Map<string, StanceEntry[]>()
  for (const s of stances) beliefs.set(`${s.holder}:${s.target}`, [...(beliefs.get(`${s.holder}:${s.target}`) ?? []), s])
  for (const [key, line] of beliefs) {
    const [holder, target] = key.split(':')
    const fear = line.find((s) => /threat|existential/.test(s.stance))
    const struck = steps.find((c) => c.winner === target && c.loser === holder && fear && c.seq > fear.at)
    // A fear counts as foresight only when they had not yet fought.
    const foughtBefore = clashes.some((c) => fear && c.seq <= fear.at && [c.winner, c.loser].includes(holder) && [c.winner, c.loser].includes(target))
    const strikes = steps.find((c) => ((c.winner === target && c.loser === holder) || (c.winner === holder && c.loser === target)) && line.findLast((s) => s.at < c.seq)?.stance === 'shared')
    const fearBeat = fear && { seq: fear.at, turn: fear.turn, what: `${the(holder)} hold ${the(target)} ${fear.stance.includes('existential') ? 'a mortal danger' : 'a danger'}` }
    if (strikes) {
      const s = line.findLast((x) => x.at < strikes.seq)!
      add('friendStruck', key, `${The(holder)} counted ${the(target)} friends, until ${strikes.winner === holder ? 'they struck them' : 'they were struck by them'}`, [{ seq: s.at, turn: s.turn, what: `${the(holder)} count ${the(target)} friends` }, clashBeat(strikes)], [holder, target], [strikes.area])
    }
    if (struck && fear && !foughtBefore && struck.turn - fear.turn >= 1) add('fearBorneOut', key, `${The(holder)} feared ${the(target)} ${struck.turn - fear.turn} ${struck.turn - fear.turn === 1 ? 'turn' : 'turns'} before they came`, [fearBeat!, clashBeat(struck)], [holder, target], [struck.area])
    const end = Math.min(lastTurn, falls.get(holder)?.turn ?? Infinity, falls.get(target)?.turn ?? Infinity)
    const met = clashes.some((c) => [c.winner, c.loser].includes(holder) && [c.winner, c.loser].includes(target))
    const calmed = fear && line.some((s) => s.seq > fear.seq && !/threat|existential/.test(s.stance))
    if (fear && !met && !calmed && end - fear.turn >= LONG_FEAR) add('fearUnmet', key, `${The(holder)} feared ${the(target)} for ${end - fear.turn} turns, and they never came`, [fearBeat!], [holder, target], [], events.find((e) => e.turn >= fear.turn + LONG_FEAR)?.seq)
  }

  // --- Attacks that failed, and the answer: the battle lost by the side that came, then the other side at its door within two turns.
  const fights = events.filter((e) => e.kind === 'battle' && isPeople(e.empires?.[0]) && isPeople(e.empires?.[1]))
  for (const c of clashes.filter((x) => x.attacker === x.loser)) {
    const answer = fights.find((e) => e.seq > c.seq && e.turn - c.turn <= 2 && e.empires![0] === c.winner && e.empires![1] === c.loser)
    if (!answer) continue
    const fall = falls.get(c.loser)
    const ended = fall && fall.turn - answer.turn <= 1 && fall.seq > answer.seq
    add('struckBack', `${c.loser}:${c.winner}`, `${The(c.loser)} marched on ${the(c.winner)} and failed; then ${the(c.winner)} came for them${ended ? ', and it was their end' : ''}`,
      [{ ...clashBeat(c), what: `${the(c.loser)} attack ${the(c.winner)}${c.area ? ` in ${land(c.area)}` : ''} and fail` }, { seq: answer.seq, turn: answer.turn, what: `${the(c.winner)} attack them${answer.areas?.[0] ? ` in ${land(answer.areas[0])}` : ''}` }, ...(ended ? [{ seq: fall.seq, turn: fall.turn, what: `${the(c.loser)} pass from history` }] : [])],
      [c.loser, c.winner], [c.area, answer.areas?.[0]])
  }

  // --- Capitals, and what came after.
  for (const c of clashes.filter((x) => x.capital)) {
    // The loser's own marches out of the capital, this turn or the one before.
    const away = events.filter((e) => e.kind === 'movement' && e.empires?.[0] === c.loser && e.seq < c.seq && c.turn - e.turn <= 1 && ((e.data as { moves?: { from: AreaId }[] } | undefined)?.moves ?? []).some((m) => m.from === c.area))
    if (away.length) {
      const to = [...new Set(away.flatMap((e) => ((e.data as { moves: { from: AreaId; to: AreaId }[] }).moves).filter((m) => m.from === c.area).map((m) => m.to)))]
      add('emptyCapital', `${c.loser}:${c.seq}`, `${land(c.area!)} fell to ${the(c.winner)} while the army of ${the(c.loser)} was away in ${to.map(land).join(' and ')}`, [...away.map((e) => ({ seq: e.seq, turn: e.turn, what: `${the(c.loser)} send troops from ${land(c.area!)} to ${to.map(land).join(' and ')}` })), clashBeat(c)], [c.loser, c.winner], [c.area, ...to])
    }
    const fall = falls.get(c.loser)
    const after = (fall?.turn ?? lastTurn) - c.turn
    if (after >= 2) {
      const marches = events.filter((e) => e.kind === 'movement' && e.empires?.[0] === c.loser && e.seq > c.seq).map((e) => ({ seq: e.seq, turn: e.turn, what: `${the(c.loser)} move on to ${[...new Set(((e.data as { moves?: { to: AreaId }[] } | undefined)?.moves ?? []).map((m) => land(m.to)))].join(', ')}` }))
      add('remnant', `${c.loser}:${c.seq}`, `${The(c.loser)} lived on for ${after} turns after losing ${land(c.area!)}`, [clashBeat(c), ...marches, ...(fall ? [{ seq: fall.seq, turn: fall.turn, what: `${the(c.loser)} pass from history` }] : [])], [c.loser, c.winner], [c.area])
    }
  }

  // --- Peoples.
  for (const [id, rise] of rises) {
    const end = falls.get(id)?.turn ?? lastTurn
    const fought = events.some((e) => e.kind === 'battle' && e.empires?.includes(id))
    if (!fought && end - rise.turn >= LONG_PEACE) add('peaceful', id, `${The(id)} lived ${end - rise.turn} turns without a battle`, [{ seq: rise.seq, turn: rise.turn, what: `${the(id)} come to power` }], [id], rise.areas, events.find((e) => e.turn >= rise.turn + LONG_PEACE)?.seq)
    const fall = falls.get(id)
    if (fall && fall.turn === rise.turn) add('briefLife', id, `${The(id)} came and went within one generation`, [{ seq: rise.seq, turn: rise.turn, what: `${the(id)} come to power` }, { seq: fall.seq, turn: fall.turn, what: `${the(id)} are gone` }], [id], rise.areas)
    const refused = events.filter((e) => e.kind === 'leaderDeclined' && e.empires?.[0] === id)
    if (refused.length >= MANY_REFUSED) add('passedOver', id, `${The(id)} refused leader after leader`, refused.map((e) => ({ seq: e.seq, turn: e.turn, what: (e.data as { leader?: string } | undefined)?.leader ? `${the(id)} pass over a ${(e.data as { leader: string }).leader}` : `${the(id)} find no leader` })), [id], [], refused[MANY_REFUSED - 1].seq)
    for (let turn = rise.turn; turn <= end; turn++) {
      const blows = steps.filter((c) => c.loser === id && c.turn === turn)
      if (new Set(blows.map((c) => c.winner)).size >= 2) add('pileOn', `${id}:${turn}`, `${The(id)} were struck from ${new Set(blows.map((c) => c.winner)).size} sides at once`, blows.map(clashBeat), [id, ...blows.map((c) => c.winner)], blows.map((c) => c.area))
    }
  }

  // --- Named leaders with a deed between their rise and their end.
  for (const rise of events.filter((e) => e.kind === 'leaderRises')) {
    const id = rise.empires?.[0]
    const leader = (rise.data as { leader?: string } | undefined)?.leader
    const lost = events.find((e) => e.kind === 'leaderLost' && e.seq > rise.seq && e.empires?.[0] === id && (e.data as { leader?: string; named?: boolean } | undefined)?.leader === leader)
    if (!id || !leader || !(lost?.data as { named?: boolean } | undefined)?.named) continue
    const deeds = clashes.filter((c) => c.seq > rise.seq && c.seq < lost!.seq && [c.winner, c.loser].includes(id))
    if (deeds.length) add('leaderLife', leader, `${leader} of ${the(id)}, from rise to end`, [{ seq: rise.seq, turn: rise.turn, what: `${leader} leads ${the(id)}` }, ...deeds.map(clashBeat), { seq: lost!.seq, turn: lost!.turn, what: `${leader} is gone` }], [id, ...deeds.flatMap((c) => [c.winner, c.loser])], deeds.map((c) => c.area))
  }

  const ofKind = (k: StorylineKind) => found.filter((s) => s.kind === k).length
  return found
    .map((s) => {
      const span = s.beats.at(-1)!.turn - s.beats[0].turn
      const score = Math.min(span, 12) / 3 + Math.min(s.empires.length - 1, 4) + REVERSAL[s.kind] + 2 / ofKind(s.kind)
      return { ...s, score: Math.round(score * 10) / 10 }
    })
    .sort((a, b) => b.score - a.score || a.knownAt - b.knownAt || (a.id < b.id ? -1 : 1))
}

/** The storylines of a game as it stands, or as it stood after the event `through`. */
export function storylinesOf(state: GameState, through?: number): Storyline[] {
  const g = state.game
  return findStorylines({
    chronicle: g.chronicle,
    stances: g.stances,
    nameOf: (id) => g.empires[id]?.name ?? g.fallen.find((e) => e.id === id)?.name ?? id,
    areaName: (id) => g.map.areas.find((a) => a.id === id)?.name ?? id,
  }, through)
}
