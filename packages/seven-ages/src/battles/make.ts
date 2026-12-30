// Random battles for practice (../view/battles/BattlesPage.tsx; Lior, 29 Dec
// 2026: "a ux where I can play random battles against the computer"): two real
// empires of about the same time meet on the world map, near where the
// defender starts, over an area with its own terrain, city, fort and river.
//
// A battle here is a small game of 7 Ages, set at the moment the attacker's
// Manoeuvre has ended and its conflict is to be resolved. Everything from there
// on is the game's own rules (engine/conflict.ts), so practice can't differ
// from a battle in a game. Nobody holds event cards.
//
// The same recipe always makes the same battle, so one can be fought again,
// from either side, and a page that was closed can pick it up.

import { applyAction, applyLoggedAction, createNewGame, registerGame, type LoggedAction, type Uint32Source } from '@game-platform/sdk'
import { chooseMove } from '../ai/player.ts'
import { winOdds } from '../ai/evaluate.ts'
import { CE_CARDS } from '../data/cards/ce/index.ts'
import { ageOf, firstLevelOf } from '../data/progress.ts'
import { COLOURS, counterSetId, SHADES, UNIT_TYPES } from '../data/units.ts'
import { previewConflict, type ConflictPreviewSide } from '../engine/conflict.ts'
import type { Ctx } from '../engine/context.ts'
import { isBarbarian, ix, mayBuildType, poolLeft } from '../engine/query.ts'
import { contextFor, gameDefinition, NEW_ROOM_OPTIONS, readingContext, withEnvelope, type GameState } from '../rules.ts'
import type { AreaId, Card, ChronicleEvent, Empire, GameAction, GameData, UnitType } from '../types.ts'

/** The two seats: the attacker always sits first. */
export const SEATS = { attack: 'attacker', defend: 'defender' } as const
export type Side = keyof typeof SEATS

export const ERAS = {
  any: { label: 'Any age', ages: [1, 2, 3, 4, 5, 6, 7] },
  ancient: { label: 'Ages 1-2', ages: [1, 2] },
  middle: { label: 'Ages 3-4', ages: [3, 4] },
  modern: { label: 'Ages 5-7', ages: [5, 6, 7] },
} as const
export type Era = keyof typeof ERAS

/** What makes a battle, and the side the person takes. */
export interface Recipe {
  seed: number
  era: Era
  side: Side
}

export interface Dice {
  /** From 0 up to, not including, 1. */
  roll: () => number
  /** From 0 up to, not including, n. */
  below: (n: number) => number
  pick: <T>(list: readonly T[]) => T
  chance: (p: number) => boolean
}

function diceOf(seed: number): Dice {
  let x = seed >>> 0
  const roll = () => {
    x = (x + 0x6d2b79f5) >>> 0
    let t = Math.imul(x ^ (x >>> 15), x | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const below = (n: number) => Math.floor(roll() * n)
  return { roll, below, pick: (list) => list[below(list.length)], chance: (p) => roll() < p }
}

const other = (side: Side): Side => (side === 'attack' ? 'defend' : 'attack')
/** The seat the computer has. */
export const computerSeat = (r: Recipe) => SEATS[other(r.side)]

/** Battles that one side is sure to win teach nothing: the attacker's chance, both sending everybody in, lies between these. */
const EVEN = [0.25, 0.75] as const
const TRIES = 60

export function makeBattle(recipe: Recipe): GameState {
  registerGame(gameDefinition)
  const dice = diceOf(recipe.seed)
  const seats = ([SEATS.attack, SEATS.defend] as const).map((id) => ({ id, authUserId: null, displayName: id === SEATS[recipe.side] ? 'You' : 'Computer', color: id === SEATS.attack ? '#ef4444' : '#3b82f6' }))
  const fresh = createNewGame({ gameId: `battle-${recipe.seed}`, gameType: gameDefinition.id, playMode: 'hotseat', options: NEW_ROOM_OPTIONS, players: seats, setupRandom: () => dice.below(4294967296) }) as GameState
  let best: { state: GameState; off: number } | null = null
  for (let i = 0; i < TRIES; i++) {
    const state = attempt(fresh, recipe.era, dice)
    if (!state) continue
    const odds = oddsOf(state)
    if (odds >= EVEN[0] && odds <= EVEN[1]) return state
    if (!best || Math.abs(odds - 0.5) < best.off) best = { state, off: Math.abs(odds - 0.5) }
  }
  if (!best) throw new Error('No battle could be made up.')
  return best.state
}

const MARKER = 'manoeuvre'

/** One position; null where nobody could stand or build there. */
function attempt(fresh: GameState, era: Era, dice: Dice): GameState | null {
  const ctx = contextFor(fresh, null)
  const g = ctx.g
  const m = ix(ctx)
  const age = dice.pick(ERAS[era].ages)
  const near = (area: AreaId) => m.neighbours.get(area) ?? []
  const fits = (c: Card, ages: number[]) => c.empire.ages.some((a) => ages.includes(a)) && c.empire.starts.some((a) => m.area.has(a))
  const defending = dice.pick(CE_CARDS.filter((c) => fits(c, [age])))
  const start = dice.pick(defending.empire.starts.filter((a) => m.area.has(a)))
  const level = Math.min(48, 7 * (age - 1) + 1 + dice.below(7))
  // The attacker is a few levels off, but never out of the ages asked for.
  const [first, last] = [ERAS[era].ages[0], ERAS[era].ages[ERAS[era].ages.length - 1]]
  const levels = { attack: Math.max(firstLevelOf(first), Math.min(48, 7 * last, level + dice.below(9) - 4)), defend: level }
  const afloat = levels.attack >= 4 && level >= 4 && !defending.empire.noShips && dice.chance(0.12)
  const kind = (a: AreaId) => m.area.get(a)!.kind
  const field = dice.pick([...(kind(start) === 'land' && !afloat ? [start] : []), ...near(start)].filter((a) => (afloat ? kind(a) === 'sea' : kind(a) === 'land')).concat(afloat ? [] : start))
  if (!field || (kind(field) === 'land') === afloat) return null

  // The attacker: an empire of its age that starts not far from there.
  const steps = distances(field, near)
  const away = (c: Card) => Math.min(...c.empire.starts.map((a) => steps.get(a) ?? 99))
  const rivals = CE_CARDS.filter((c) => c !== defending && c.empire.name !== defending.empire.name && fits(c, [ageOf(levels.attack)]) && !(afloat && c.empire.noShips)).sort((a, b) => away(a) - away(b))
  const attacking = dice.pick(rivals.slice(0, 8))

  Object.assign(g, { units: {}, leaders: {}, empires: {}, turn: 3, firstPlayer: SEATS.attack, openPrompts: [], secrets: {} } satisfies Partial<GameData>)
  for (const p of Object.values(g.players)) Object.assign(p, { hand: [], glory: 20 })
  for (const a of Object.values(g.areas)) a.heldBy = null
  g.cadence = null

  const colours = [...COLOURS]
  const found = (side: Side, card: Card): Empire => {
    const [colour] = colours.splice(dice.below(colours.length), 1)
    g.players[SEATS[side]].colour = colour
    const at = levels[side]
    return (g.empires[side] = {
      id: side, cardId: card.id, owner: SEATS[side], counterSet: counterSetId(colour, dice.pick(SHADES)), name: card.empire.name, level: at, money: 15, capital: null, homeland: null,
      elites: dice.chance(0.25) ? 1 + dice.below(2) : 0, cardArtefacts: [], plusGo: 0, plusGoUsedTurn: 0, noCavalry: Boolean(card.empire.noCavalry), noShips: Boolean(card.empire.noShips), usedWildTurn: 0, tradedTurn: 0, startedTurn: 0,
      startAge: ageOf(at), lostAreaTurn: 0, defendedAgainst: [], renouncedReligions: [], passed49At: null,
    })
  }
  const [a, d] = [found('attack', attacking), found('defend', defending)]
  let n = 0
  const place = (e: Empire, type: UnitType, area: AreaId) => {
    const id = `u${++n}`
    g.units[id] = { id, empireId: e.id, type: type.id, set: type.cls === 'elephant' ? 'common' : e.counterSet, area, mp: 0 }
  }
  const settle = (e: Empire, area: AreaId) => {
    g.areas[area].heldBy = e.id
    place(e, UNIT_TYPES.find((t) => t.id === (kind(area) === 'land' ? 'spear' : 'galley'))!, area)
  }

  // Where each came from and may fall back to. An attacker from the sea holds that sea.
  const around = near(field)
  const shores = around.filter((x) => kind(x) === 'land')
  const landing = !afloat && levels.attack >= 4 && !attacking.empire.noShips && dice.chance(0.12) ? around.filter((x) => kind(x) === 'sea') : []
  const from = dice.pick(landing.length ? landing : shores)
  if (!from) return null
  settle(a, from)
  const rest = shores.filter((x) => x !== from)
  const home = rest.length && (afloat || dice.chance(0.7)) ? dice.pick(rest) : null
  if (home) settle(d, home)
  const capitalOf = (e: Empire, area: AreaId | null | undefined) => {
    // Barbarians have no cities (13.009).
    if (!area || kind(area) !== 'land' || isBarbarian(ctx, e)) return
    e.capital = e.homeland = area
    g.areas[area].capitalOf = e.id
    g.areas[area].city ||= 1
  }
  if (!afloat) {
    const st = g.areas[field]
    if (dice.chance(0.45) && !isBarbarian(ctx, d)) st.city = 1 + 2 * dice.below(Math.min(3, ageOf(level)))
    if (dice.chance(0.15)) st.fort = true
  }
  capitalOf(a, from)
  capitalOf(d, home && !(!afloat && dice.chance(0.2)) ? home : afloat ? null : field)

  // The armies: two or three kinds each, from what the empire could build now and its counters.
  for (const e of [a, d]) {
    const open = UNIT_TYPES.filter((t) => fights(ctx, e, t, afloat, dice))
    if (!open.length) return null
    const kinds = Array.from({ length: 2 + dice.below(2) }, () => dice.pick(open))
    for (let i = 2 + dice.below(4) + (dice.chance(0.25) ? dice.below(3) : 0); i > 0; i--) {
      const t = dice.pick(kinds)
      if (t.cls === 'elephant' || poolLeft(ctx, e, t.line) > 0) place(e, t, field)
    }
    if (!Object.values(g.units).some((u) => u.empireId === e.id && u.area === field)) return null
    if (dice.chance(0.2)) g.leaders[e.id] = { id: e.id, counter: `practice-${e.id}`, name: 'Tactician', types: ['tactician'], named: false, empireId: e.id, area: field }
  }
  g.areas[field].heldBy = d.id

  const border = g.map.borders.find((b) => (b.a === from && b.b === field) || (b.b === from && b.a === field))
  const crossed = !afloat && !landing.length && Boolean(border?.river || border?.arrow)
  g.markers = [{ id: MARKER, owner: SEATS.attack, face: 'manoeuvre', empireId: a.id, flipped: true, usedAs: 'manoeuvre' }]
  g.flipMemory = { action: 'manoeuvre', passed: [] }
  g.moveMemory = { pass: 1, strategistOnly: false, specialLeft: 0, invaded: landing.length ? [field] : [], crossed: crossed ? [field] : [], ...(crossed ? { crossedBy: { [field]: [border!.river ? 'river' : 'arrow'] } } : {}), startControl: [from] }
  g.step = { kind: 'conflicts', marker: MARKER, player: SEATS.attack, empireId: a.id, areas: [field], conflict: null, after: 'move' }
  return { ...withEnvelope(fresh, g), actionHistory: [] }
}

/** Whether an army might have such a unit: buildable, not long out of date, and able to fight there. */
function fights(ctx: Ctx, e: Empire, t: UnitType, afloat: boolean, dice: Dice): boolean {
  if (t.level > e.level || t.level < e.level - 24 || t.cls === 'nuke' || t.cls === 'starwars') return false
  if (t.cls === 'elephant') return !afloat && ageOf(e.level) < 5 && dice.chance(0.3)
  if (afloat ? t.cls !== 'ship' && t.cls !== 'aircraft' : t.cls === 'ship') return false
  return mayBuildType(ctx, e, t) === null
}

function distances(from: AreaId, near: (a: AreaId) => readonly AreaId[]): Map<AreaId, number> {
  const out = new Map([[from, 0]])
  for (const a of out.keys()) for (const b of near(a)) if (!out.has(b)) out.set(b, out.get(a)! + 1)
  return out
}

/** What is known of a side before the first cards: its units all in, in their best line, and everything that adds to them. */
export type Muster = ConflictPreviewSide

/** Both armies lie open in a battle, so each side is counted as its own player counts it. */
export function muster(state: GameState): { attack: Muster; defend: Muster; area: AreaId } {
  const ctx = readingContext(state)
  const step = state.game.step
  if (step.kind !== 'conflicts' || step.conflict) throw new Error('The battle has begun.')
  const [area] = step.areas
  return { attack: previewConflict(ctx, area, SEATS.attack)!.active, defend: previewConflict(ctx, area, SEATS.defend)!.defender, area }
}

function oddsOf(state: GameState): number {
  const { attack, defend } = muster(state)
  return winOdds(attack.detail.total - defend.detail.total)
}

// ------------------------------------------------------------- fighting it

/** The battle as the game tells it, once it is over. */
export const outcome = (s: GameState): ChronicleEvent | null => s.game.chronicle.find((e) => e.kind === 'battle') ?? null

/** Who holds the field: the attacker, the defender, or nobody. */
export function winner(s: GameState): Side | 'nobody' | null {
  const battle = outcome(s)
  if (!battle) return null
  const won = (battle.data as { winner?: 'active' | 'defender' | null }).winner
  return won === 'active' ? 'attack' : won === 'defender' ? 'defend' : 'nobody'
}

export function send(s: GameState, action: GameAction, random: Uint32Source): { ok: true; state: GameState } | { ok: false; error: string } {
  const r = applyAction(s, action, { random })
  return r.ok ? { ok: true, state: r.state as GameState } : r
}

/**
 * The move nobody has to think about: the attacker's conflict beginning (there
 * is only the one), and whatever the computer owes. It answers before the
 * person does in a round both choose for, so it can't have seen their choice.
 * Null when it is for the person to act, or the battle is over.
 */
export function owed(s: GameState, recipe: Recipe): GameAction | null {
  const step = s.game.step
  if (outcome(s) || step.kind !== 'conflicts') return null
  if (!step.conflict) return { type: 'RESOLVE_CONFLICT', playerId: SEATS.attack, area: step.areas[0] }
  const computer = computerSeat(recipe)
  return s.pendingPlayerIds.includes(computer) ? chooseMove(s, computer, recipe.seed) : null
}

/** A battle as far as it had been fought. Throws where the rules have changed since and it no longer plays out. */
export function resume(recipe: Recipe, moves: readonly LoggedAction[]): GameState {
  let s = makeBattle(recipe)
  for (const entry of moves) {
    const r = applyLoggedAction(s, entry)
    if (!r.ok) throw new Error(r.error)
    s = r.state as GameState
  }
  return s
}
