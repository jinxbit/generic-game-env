// What the battle cases are written with, besides ../kit.ts: committing units
// by type, retreating, and reading what a round counted.
//
// The usual battlefield is flat and dry, so a case adds only what it is about:
// Red marches from Cis-Alpine into Rome (fertile, no river between them), which
// Blue holds; Blue's capital is far off in Honshu. Every card in the deck has
// the same value (`CARD`), so the sums can be followed.

import type { GameState } from '../../src/rules.ts'
import type { Conflict, ConflictBreakdown } from '../../src/types.ts'
import { by, check, endMovement, flip, march, Name, placeName, play, rounds, unitsIn, world, type Check, type EmpireSpec, type Move, type ScriptStep, type Seat, type WorldSpec } from '../kit.ts'

/** The value of every card in the deck of these cases. */
export const CARD = 4

export type Army = [type: string, count: number][]
export type Side = 'active' | 'defender'

/** The conflict being fought. */
export function conflictOf(s: GameState): Conflict | null {
  return s.game.step.kind === 'conflicts' ? s.game.step.conflict : null
}


interface More { red?: Partial<EmpireSpec>; blue?: Partial<EmpireSpec>; world?: Partial<WorldSpec> }

/** Red's army in one area (a spear stays behind) and Blue's in the next, each empire's other land far away. */
export function between(from: string, to: string, red: Army, blue: Army, more: More = {}): GameState {
  const spears = red.find(([type]) => type === 'spear')?.[1] ?? 0
  return world({
    red: { areas: [from], ...more.red, units: { [from]: [['spear', 1 + spears], ...red.filter(([type]) => type !== 'spear')], ...more.red?.units } },
    blue: { areas: ['honshu', to], ...more.blue, units: { [to]: blue, ...more.blue?.units } },
    green: { areas: ['java'] },
    markers: [['red', 'manoeuvre']],
    deck: [CARD],
    ...more.world,
  })
}

/** The usual battlefield: Red's army in Cis-Alpine and Blue's in Rome. */
export const field = (red: Army, blue: Army, more: More = {}): GameState => between('cisalpine', 'rome', red, blue, more)

/** Move by unit types: `[['sword', 2]]`. */
export const send = (seat: Seat, from: string, path: string[], army: Army, leaders = false): Move =>
  by(seat, (s) => ({
    type: 'MOVE',
    unitIds: army.flatMap(([type, n]) => Object.values(s.game.units).filter((u) => u.empireId === seat && u.area === from && u.type === type).slice(0, n).map((u) => u.id)),
    leaderIds: leaders ? Object.values(s.game.leaders).filter((l) => l.empireId === seat && l.area === from).map((l) => l.id) : [],
    path,
  }))

interface Attack { leaders?: boolean; say?: string }

/** Red manoeuvres, sends this army into an area and ends its movement: the battle is on. */
export const invade = (from: string, path: string[], army: Army, o: Attack = {}, ...checks: Check[]): ScriptStep[] => [
  play('Red manoeuvres.', flip('red', 'manoeuvre')),
  play(o.say ?? `${words(army).replace(/^./, (c) => c.toUpperCase())} go from ${placeName(from)} to ${path.map(placeName).join(', then ')}.`.replace(/^(An? [^,]*?) go /, '$1 goes '), send('red', from, path, army, o.leaders)),
  play('Its movement is over: the battle begins.', endMovement('red'), ...checks),
]

/** The same on the usual battlefield, from Cis-Alpine into Rome. */
export const attack = (army: Army, o: Attack = {}, ...checks: Check[]): ScriptStep[] => invade('cisalpine', ['rome'], army, { say: 'Red’s army marches from Cis-Alpine into Rome.', ...o }, ...checks)

/** The side a seat has in the battle. */
export function sideOf(s: GameState, seat: Seat | 'kingdom'): Side {
  return conflictOf(s)?.active.empireId === seat ? 'active' : 'defender'
}

interface Order {
  /** Which of them fight in front; without it the rules pick the best line. */
  front?: Army
  tactician?: boolean
  destroyNuke?: boolean
}

/** Commit units by type, the first uncommitted ones there are. For a kingdom, or for an empire someone else commands, `commander` is the seat whose player does it. */
export const commit = (seat: Seat | 'kingdom', army: Army, o: Order & { commander?: Seat } = {}): Move =>
  by(o.commander ?? (seat as Seat), (s) => {
    const c = conflictOf(s)
    if (!c) throw new Error('No battle is being fought.')
    const side = c[sideOf(s, seat)]
    const free = Object.values(s.game.units).filter((u) => u.empireId === seat && u.area === c.area && !side.setAside.includes(u.id))
    const pick = (from: typeof free, what: Army) =>
      what.flatMap(([type, n]) => {
        const units = from.filter((u) => u.type === type)
        if (units.length < n) throw new Error(`${seat} has only ${units.length} ${type} to commit.`)
        return units.slice(0, n)
      })
    const units = pick(free, army)
    return { type: 'COMMIT', prompt: c.prompt, unitIds: units.map((u) => u.id), tactician: Boolean(o.tactician), ...(o.front ? { front: pick(units, o.front).map((u) => u.id) } : {}), ...(o.destroyNuke ? { destroyNuke: true } : {}) }
  })

/** Commit a unit that was already committed and set aside. */
export const commitAgain = (seat: Seat): Move =>
  by(seat, (s) => {
    const c = conflictOf(s)!
    return { type: 'COMMIT', prompt: c.prompt, unitIds: c[sideOf(s, seat)].setAside.slice(0, 1), tactician: false }
  })

/** Retreat; `to`: the area for each unit type, where the owner wants to choose. */
export const retreat = (seat: Seat, to: Record<string, string> = {}): Move =>
  by(seat, (s) => ({ type: 'RETREAT', retreat: true, to: Object.fromEntries(Object.values(s.game.units).filter((u) => u.empireId === seat && u.area === conflictOf(s)?.area && to[u.type]).map((u) => [u.id, to[u.type]])) }))
export const stay = (seat: Seat): Move => by(seat, { type: 'RETREAT', retreat: false })
export const pickAgain = (seat: Seat, redraw = true): Move => by(seat, { type: 'REDRAW', redraw })
export const fightIn = (seat: Seat, area: string): Move => by(seat, { type: 'RESOLVE_CONFLICT', area })

/** A round, both sides' commits as two steps; the checks come after the second, when it is fought. */
export const round = (red: Army, blue: Army, o: { red?: Order; blue?: Order; say?: [string, string] }, ...checks: Check[]): ScriptStep[] => [
  play(o.say?.[0] ?? `Red commits ${words(red)}${o.red?.tactician ? ' and its Tactician' : ''}.`, commit('red', red, o.red)),
  play(o.say?.[1] ?? `Blue commits ${words(blue)}${o.blue?.tactician ? ' and its Tactician' : ''}. The round is fought.`, commit('blue', blue, o.blue), ...checks),
]

const NAMES: Record<string, string> = { ltHorse: 'Light horse', hsArcher: 'Horse archer', horseArtillery: 'Horse artillery', shipOfTheLine: 'Ship-of-the-line', starwars: 'Star Wars', motorised: 'Motorised infantry' }
const NUMBERS = ['no', 'a', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight']
export function words(army: Army): string {
  const parts = army.map(([type, n]) => {
    const name = NAMES[type] ?? Name(type)
    const plural = ['starwars', 'motorised', 'ltHorse', 'horseArtillery', 'artillery'].includes(type) ? name : name === 'Ship-of-the-line' ? 'Ships-of-the-line' : name.endsWith('y') ? `${name.slice(0, -1)}ies`.replace('Galleies', 'Galleys') : `${name}s`
    return n === 1 ? `${/^[AEIOU]/.test(name) ? 'an' : 'a'} ${name}` : `${NUMBERS[n]} ${plural}`
  })
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts[0]
}

// ------------------------------------------------------------ the checks

const last = (s: GameState) => rounds(s).at(-1)
const detail = (s: GameState, side: Side) => last(s)?.[side].detail

/** Both sides' totals in the round just fought. The attacker first. */
export const totals = (active: number, defender: number, why = '') => check(`The attacker totals ${active}, the defender ${defender}${why && `: ${why}`}`, (s) => [last(s)?.active.total, last(s)?.defender.total], [active, defender])
/** What a side's units add up to in the round just fought: fronts in the front line, supports behind. */
export const unitsWorth = (side: Side, n: number, why: string) => check(`The ${side === 'active' ? 'attacker' : 'defender'}’s units count ${n}: ${why}`, (s) => detail(s, side)?.unitTotal, n)
/** One line of a side's sum in the round just fought, by its label; 0 when it isn't there. */
export const adds = (side: Side, label: string, n: number, text?: string) =>
  check(text ?? `The ${side === 'active' ? 'attacker' : 'defender'} ${n ? `adds ${n}` : 'adds nothing'} for ${label}`, (s) => detail(s, side)?.modifiers.filter((m) => m.label.startsWith(label)).reduce((t, m) => t + m.value, 0), n)
/** Everything a side added to its card and units, summed. */
export const addsAll = (side: Side, n: number, text: string) => check(text, (s) => detail(s, side)?.modifiers.reduce((t, m) => t + m.value, 0), n)
/** The values its units fought with, `front+support`, the front line first. */
export const valued = (side: Side, want: string[], text = `The ${side === 'active' ? 'attacker' : 'defender'}’s units count ${want.join(', ')} (front+support)`) =>
  check(text, (s) => detail(s, side)?.units.map((u: ConflictBreakdown['units'][number]) => `${u.front}+${u.support}`), want)
/** Who fought in the front line. */
export const inFront = (side: Side, want: string[], text: string) => check(text, (s) => detail(s, side)?.units.filter((u) => u.role === 'front').map((u) => u.type).sort(), [...want].sort())

export const roundsFought = (n: number) => check(`${n} round${n === 1 ? ' has' : 's have'} been fought`, (s) => rounds(s).length, n)
const allOf = (s: GameState, seat: string) => Object.values(s.game.units).filter((u) => u.empireId === seat).length
/** How many units an empire loses in the step, anywhere. */
export const loses = (seat: Seat | 'kingdom', n: number) => check(n ? `${seat === 'kingdom' ? 'The kingdom' : Name(seat)} loses ${n} unit${n === 1 ? '' : 's'}` : `${seat === 'kingdom' ? 'The kingdom' : Name(seat)} loses nothing`, (now, before) => allOf(before, seat) - allOf(now, seat), n)
/** Which types an empire has in an area. */
export const has = (seat: Seat | 'kingdom', area: string, want: string[]) => check(`${seat === 'kingdom' ? 'The kingdom' : Name(seat)} has ${want.length ? want.map((t) => NAMES[t] ?? Name(t)).join(', ') : 'nobody'} in ${placeName(area)}`, (s) => Object.values(s.game.units).filter((u) => u.empireId === seat && u.area === area).map((u) => u.type).sort(), [...want].sort())
/** Conflict disorder markers of each side in the battle going on. */
export const markers = (active: number, defender: number) => check(`Conflict disorder markers: the attacker ${active}, the defender ${defender}`, (s) => [conflictOf(s)?.active.conflictDisorder, conflictOf(s)?.defender.conflictDisorder], [active, defender])
export const leadersIn = (seat: Seat, area: string, n: number) => check(`${Name(seat)} has ${n === 0 ? 'no leader' : n === 1 ? 'a leader' : `${n} leaders`} in ${placeName(area)}`, (s) => Object.values(s.game.leaders).filter((l) => l.empireId === seat && l.area === area).length, n)
/** What the battle waits for: a retreat to be decided, a second card, units to be committed; null when none is going on. */
export const battleAsks = (what: 'retreat' | 'redraw' | 'commit' | null, text: string) => check(text, (s) => conflictOf(s)?.sub ?? null, what)
export const over = check('The battle is over', (s) => conflictOf(s), null)
export const heldBy = (area: string, seat: Seat | 'kingdom' | null) => check(seat ? `${seat === 'kingdom' ? 'The kingdom' : Name(seat)} holds ${placeName(area)}` : `Nobody holds ${placeName(area)}`, (s) => s.game.areas[area].heldBy, seat)
export const inDisorder = (area: string, yes = true) => check(`${placeName(area)} is ${yes ? '' : 'not '}in disorder`, (s) => s.game.areas[area].disordered, yes)
export const hasMoney = (seat: Seat, n: number) => check(`${Name(seat)} has ${n} money`, (s) => s.game.empires[seat]?.money, n)
export const fortIn = (area: string, yes = true) => check(`${placeName(area)} has ${yes ? 'a' : 'no'} fort`, (s) => s.game.areas[area].fort, yes)
export { march, unitsIn }
