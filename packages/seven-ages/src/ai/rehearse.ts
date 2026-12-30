// Playing the turn out before placing markers: each of the computer player's
// best few plans is played to the start of the next turn, everybody at the
// table thinking as it does, and the plan that leaves it best off is taken.
// In self-play this brought 5.6 more glory a seat, give or take 3.5 (105 games
// of five players, 28 Dec 2026), for some ten seconds of thought a turn; Lior
// chose that ("Yes, build it into the game"). On 30 Dec 2026 Lior asked for it
// again for the player that goes by the glory ahead ("I think this can make a
// huge improvement"), with the action each other empire will get predicted too:
// it is, as everybody chooses their markers anew in every deal.
//
// It knows no more than a player does. The cards in other hands and in the
// deck are dealt anew each time, and markers others have already put down are
// taken up and chosen again. Every plan meets the same deals and the same
// draws, so what tells them apart is the plan.
//
// Plans differ in one empire's action or two, so a third to a half of what
// everybody thinks in one deal is the same for all of them (30 Dec 2026), and
// is thought once: Lior's idea ("just do one calculation ... and then reuse
// it"). Markers go down in secret, so the others' are the same whatever the
// plan (`guess`); later a player's move is told again where the game looks the
// same to them.

import { createRandom } from '@game-platform/sdk'
import { deck, ix, unitType } from '../engine/query.ts'
import type { Ctx } from '../engine/context.ts'
import { contextFor, gameDefinition, pendingOf, readingContext, type GameState } from '../rules.ts'
import type { ActionMarker, AreaId, EmpireId, GameAction, MarkerFace, PlayerId } from '../types.ts'
import { Evaluator } from './evaluate.ts'
import { glance } from './events.ts'
import { onceFor } from './memo.ts'
import { WEIGHTS } from './weights.ts'

/** Ways to place its markers, the best at first judgement first, each with the glory it is judged to bring. */
export interface MarkerPlan {
  total: number
  action: GameAction
}

/** The plans worth playing out: one that looks this much worse (glory) at first was never the better one in the end. */
const CLOSE = 2
const MOST = 4
/**
 * The same with `greedy`, whose first judgement is the glory of all the turns left: 2 of some 40 left but one plan in six choices of nine (30 Dec 2026). So more
 * are played out, and since a few deals tell only so much, half of what the first judgement said still counts.
 */
const CLOSE_GLORY = 5
const FIRST_COUNTS = 0.5
/**
 * For a march it counts as one deal more, whatever their number: it tells the danger by who stands next door, which is what the deals are played for. At half its
 * value it put the Akkadians' march to four areas 29 glory ahead, and the capital lost in 33 deals of 36 didn't make up for that.
 */
const FIRST_OF_MARCHES = 1
/** Dropped after a deal when it lies this far behind (glory). */
const BEHIND = 3
/** More moves than a turn ever took: one that doesn't end is judged where it stands. */
const MOST_MOVES = 3000

export const contenders = (plans: MarkerPlan[]): MarkerPlan[] => plans.filter((x) => x.total > plans[0].total - (WEIGHTS.greedy ? CLOSE_GLORY : CLOSE)).slice(0, MOST)

/** The position as this player could imagine it: what it can't see is dealt anew. */
export function imagined(state: GameState, me: PlayerId, seed: number): GameState {
  const g = structuredClone(state.game)
  const others = Object.keys(g.players).filter((p) => p !== me)
  // In order before the shuffle, so that who holds what makes no difference.
  const unseen = [...others.flatMap((p) => g.players[p].hand), ...deck(contextFor(state, null))].sort((a, b) => a - b)
  const pool = createRandom('seven-ages-deal', seed).shuffle(unseen)
  for (const p of others) g.players[p].hand = pool.splice(0, g.players[p].hand.length)
  if (g.step.kind === 'markers') {
    const placed = new Set(g.markers.filter((m) => m.owner !== me && !m.flipped).map((m) => m.owner))
    g.markers = g.markers.filter((m) => m.flipped || !placed.has(m.owner))
    g.step = { ...g.step, waiting: [...new Set([...g.step.waiting, ...placed])] }
  }
  return { ...state, game: g, pendingPlayerIds: pendingOf(g) }
}

/** One plan to be played out in one deal of the hidden cards. */
export interface Rehearsal {
  kind: 'rehearsal'
  action: GameAction
  deal: number
  /** The markers the others put down in this deal, where they were worked out already. */
  others?: Placed
}

/** What another player would do with their markers in one deal. */
export interface Guess {
  kind: 'guess'
  who: PlayerId
  deal: number
}
type Placed = Record<PlayerId, GameAction>

/** Who else will choose markers with this player. */
export const alsoPlacing = (state: GameState, me: PlayerId): PlayerId[] => {
  const { step, markers } = state.game
  if (step.kind !== 'markers') return []
  const down = new Set(markers.filter((m) => !m.flipped).map((m) => m.owner))
  return state.turnOrder.filter((p) => p !== me && (step.waiting.includes(p) || down.has(p)))
}

/** The best of a few plans, once each has been played out. Asks for the plays of one deal at a time, each of which is worked out by itself (`rehearse`), and is given what they came to. First for the markers of the `others` in it. */
export function* rehearsals(plans: MarkerPlan[], others: PlayerId[] = [], deals = WEIGHTS.rehearse, marches = false): Generator<(Rehearsal | Guess)[], GameAction, unknown[]> {
  const close = marches ? plans : contenders(plans)
  const sums = close.map((x) => (WEIGHTS.greedy ? (marches ? FIRST_OF_MARCHES : deals * FIRST_COUNTS) * x.total : 0))
  for (let deal = 0; deal < deals; deal++) {
    const best = Math.max(...sums)
    // What a battle or two decide differs far more from deal to deal, and the first judgement of a march is what is being checked: all are played out in every deal.
    if (!marches) for (const i of sums.keys()) if (sums[i] < best - BEHIND) sums[i] = -Infinity
    if (sums.filter((x) => x > -Infinity).length < 2) break
    const live = [...sums.keys()].filter((i) => sums[i] > -Infinity)
    const placed = others.length ? ((yield others.map((who): Guess => ({ kind: 'guess', who, deal }))) as GameAction[]) : []
    const known = others.length ? { others: Object.fromEntries(others.map((who, i) => [who, placed[i]])) } : {}
    const worth = (yield live.map((i): Rehearsal => ({ kind: 'rehearsal', action: close[i].action, deal, ...known }))) as number[]
    live.forEach((i, k) => (sums[i] += worth[k]))
  }
  return close[sums.indexOf(Math.max(...sums))].action
}

type Choose = (state: GameState, player: PlayerId, seed: number) => GameAction
/**
 * The others choose their actions and moves without the glory ahead: that takes a fifth of the time (one turn of five players 1 s on turn 2 and 2 to 3 on turn 6,
 * against 3 and 15 to 25; 30 Dec 2026).
 */
function quicker<T>(work: () => T): T {
  const { greedy } = WEIGHTS
  WEIGHTS.greedy = 0
  try {
    return work()
  } finally {
    WEIGHTS.greedy = greedy
  }
}

/** The actions of a turn in their order (engine/turn.ts). */
const IN_ORDER: MarkerFace[] = ['start', 'production', 'trade', 'manoeuvre', 'destiny', 'civilise', 'discard']
/** What a marker that can't be what its owner was thought to choose may be instead, the most to be feared first. */
const INSTEAD: MarkerFace[] = ['manoeuvre', 'civilise', 'destiny', 'production', 'discard', 'trade', 'start', 'wild']
/**
 * In the middle of a turn: the markers of others still face down get the faces their owners would choose now, as this player can't see them. An action that
 * has had its turn, or that the owner has shown already, it can't be. They are chosen with all care: the quick way foresees 60 of 106 Manoeuvres, this
 * one 59 of 64 (30 Dec 2026).
 *
 * `bold`: an army near the player's land marches, whatever was guessed. People don't choose as the computer does, and of the empires with three units or more
 * beside an enemy half played a Manoeuvre. The Egyptians were always thought to civilise, and so the Akkadians never saw them come.
 */
function facesGuessed(s: GameState, me: PlayerId, seed: number, choose: Choose, bold: boolean): GameState {
  const { step, markers } = s.game
  const down = markers.filter((m) => m.owner !== me && !m.flipped)
  if (step.kind === 'markers' || !down.length) return s
  const under = 'marker' in step ? markers.find((m) => m.id === step.marker) : undefined
  const now = IN_ORDER.indexOf((under?.usedAs ?? under?.face) as MarkerFace)
  const faces = new Map<string, MarkerFace>()
  for (const who of [...new Set(down.map((m) => m.owner))]) {
    // Taken up before anybody looks at them, so that what they really are makes no difference.
    const bare: GameState = { ...s, pendingPlayerIds: [who], game: { ...s.game, step: { kind: 'markers', prompt: 0, waiting: [who] }, markers: markers.filter((m) => m.flipped && m.owner !== who) } }
    const wish = choose(bare, who, seed)
    const placed = wish.type === 'PLACE_MARKERS' ? [...wish.placements] : []
    const shown = new Set<MarkerFace>(markers.filter((m) => m.owner === who && m.flipped).map((m) => m.face))
    const may = (face: MarkerFace | undefined): face is MarkerFace => Boolean(face) && !shown.has(face!) && (face === 'wild' || IN_ORDER.indexOf(face!) >= now)
    const army = bold && may('manoeuvre') ? nearestArmy(s, me, down.filter((x) => x.owner === who).map((x) => x.empireId)) : null
    if (army) shown.add('manoeuvre')
    for (const m of down.filter((x) => x.owner === who)) {
      if (army && m.empireId === army) {
        faces.set(m.id, 'manoeuvre')
        continue
      }
      const i = placed.findIndex((x) => x.empireId === m.empireId)
      const wished = i < 0 ? undefined : placed.splice(i, 1)[0].face
      const face = may(wished) ? wished : (INSTEAD.find(may) ?? 'discard')
      shown.add(face)
      faces.set(m.id, face)
    }
  }
  return { ...s, game: { ...s.game, markers: markers.map((m) => {
    const face = faces.get(m.id)
    if (!face) return m
    const { plan: _, ...rest } = m
    return { ...rest, face }
  }) } }
}

/** The empire among these with the most units in one area within two areas of the player's land, if there are three or more. In a march that is what the marching empire held before it, so that the answer stays the same once units have moved. */
function nearestArmy(s: GameState, me: PlayerId, empires: (EmpireId | null)[]): EmpireId | null {
  const ctx = readingContext(s)
  const m = ix(ctx)
  const units = Object.values(ctx.g.units).filter((u) => unitType(u.type).cls !== 'ship')
  const near = new Set<AreaId>(ctx.g.step.kind === 'move' ? ctx.g.step.startControl : units.filter((u) => ctx.g.empires[u.empireId]?.owner === me).map((u) => u.area))
  for (let i = 0; i < 2; i++) for (const a of [...near]) for (const b of m.neighbours.get(a) ?? []) if (m.area.get(b)!.kind === 'land') near.add(b)
  let [most, army]: [number, EmpireId | null] = [2, null]
  const stacks = new Map<string, number>()
  for (const u of units) if (near.has(u.area) && empires.includes(u.empireId)) {
    const n = (stacks.get(`${u.empireId}|${u.area}`) ?? 0) + 1
    stacks.set(`${u.empireId}|${u.area}`, n)
    if (n > most) [most, army] = [n, u.empireId]
  }
  return army
}
/**
 * Whether an army of somebody else may still march on the player's land in this turn. Where none can, the rest of the turn says little about a march that the
 * first judgement doesn't, and half a minute of thought is saved.
 */
export const armyInWait = (s: GameState, me: PlayerId): boolean =>
  nearestArmy(s, me, s.game.markers.filter((m) => m.owner !== me && !m.flipped).map((m) => m.empireId)) !== null
/** In one deal of three. */
const BOLD = 3

/** The deal played out last: every plan starts from the very same one, so that what was worked out for it is found again (./memo.ts). */
let dealt: { state: GameState; me: PlayerId; seed: number; from: GameState } | null = null
function dealtOnce(state: GameState, me: PlayerId, seed: number, choose: Choose, deal: number): GameState {
  if (dealt?.state !== state || dealt.me !== me || dealt.seed !== seed) dealt = { state, me, seed, from: glance(true, () => facesGuessed(imagined(state, me, seed), me, seed, choose, deal % BOLD === 1)) }
  return dealt.from
}
const seedOf = (state: GameState, deal: number, seed: number) => seed * 7919 + state.actionHistory.length * 31 + deal

/** The markers `who` would put down in one deal: chosen before anybody else's are on the table, as at a table they can't be seen. */
export function guess(state: GameState, me: PlayerId, { who, deal }: Guess, choose: Choose, seed = 0): GameAction {
  const own = seedOf(state, deal, seed)
  return glance(true, () => thought(dealtOnce(state, me, own, choose, deal), who, me, own, choose))
}

/** The steps in which a player's own markers still face down are as good as forgotten: the action under way is all there is to think about. */
const ABSORBED = new Set(['move', 'build', 'maintain', 'civilise', 'setup', 'conflicts', 'destiny', 'destinyDiscard'])

/**
 * The game as `who` thinks about it: where the others' markers lie, but not their faces, which it can't see. A Trade is the exception, as the rules tell who
 * may still be traded with. So a player does the same after two plans that look the same to them, and has to think only once.
 */
function asSeenBy(s: GameState, who: PlayerId): GameState {
  const { step, markers } = s.game
  const blind = ABSORBED.has(step.kind)
  const seen = markers.map((m): ActionMarker => {
    if (m.flipped || m.face === 'trade' || (m.owner === who && !blind) || ('marker' in step && step.marker === m.id)) return m
    const { plan: _, ...rest } = m
    return { ...rest, face: 'discard' }
  })
  return { ...s, game: { ...s.game, markers: seen } }
}

/** What a player does in the turn played out, told again where the game looks the same to them. */
function thought(played: GameState, who: PlayerId, me: PlayerId, seed: number, choose: Choose): GameAction {
  const s = asSeenBy(played, who)
  return onceFor(readingContext(s), ['thought', who, who === me, s.pendingPlayerIds, seed], () => (who === me ? choose(s, who, seed) : quicker(() => choose(s, who, seed))))
}

/** What one play of a plan comes to. `choose` is how everybody plays meanwhile. */
export function rehearse(state: GameState, me: PlayerId, { action, deal, others }: Rehearsal, choose: Choose, worth?: (ctx: Ctx, me: PlayerId, from: Ctx) => number, seed = 0): number {
  const own = seedOf(state, deal, seed)
  return playedOut(dealtOnce(state, me, own, choose, deal), me, action, own, choose, worth, (who) => others?.[who] ?? guess(state, me, { kind: 'guess', who, deal }, choose, seed))
}

/** What the position is worth to the player at the start of the next turn (or as many turns ahead as `ahead` says), or the end of the game; -Infinity if the plan can't be carried out. */
function playedOut(from: GameState, me: PlayerId, plan: GameAction, seed: number, choose: Choose, worth: ((ctx: Ctx, me: PlayerId, from: Ctx) => number) | undefined, markersOf: (who: PlayerId) => GameAction): number {
  // One stream for the whole turn: its own, never the game's.
  const random = createRandom('seven-ages-rehearsal', seed)
  const step = (s: GameState, action: GameAction): GameState | null => {
    const r = gameDefinition.applyAction(s, action, random)
    return r.ok ? (r.state as GameState) : null
  }
  let s = step(from, plan)
  if (!s) return -Infinity
  // A march is judged as it is: left to itself the player went on marching until three different plans had become one.
  if (plan.type === 'MOVES' && s.game.step.kind === 'move' && pendingOf(s.game)[0] === me) s = step(s, { type: 'END_MOVEMENT', playerId: me }) ?? s
  glance(true, () => {
    for (let i = 0; i < MOST_MOVES * WEIGHTS.ahead && s!.status === 'active' && !(s!.game.turn >= from.game.turn + WEIGHTS.ahead && s!.game.step.kind === 'markers'); i++) {
      const who = pendingOf(s!.game)[0]
      const first = who !== me && s!.game.turn === from.game.turn && s!.game.step.kind === 'markers'
      const next = who && ((first && step(s!, markersOf(who))) || step(s!, thought(s!, who, me, seed + i, choose)) || (who === me ? step(s!, choose(s!, who, seed + i)) : quicker(() => step(s!, choose(s!, who, seed + i)))))
      if (!next) break
      s = next
    }
  })
  const ctx = contextFor(s, null)
  if (WEIGHTS.greedy && worth) return worth(ctx, me, contextFor(from, null))
  return new Evaluator(ctx, me).value(ctx)
}
