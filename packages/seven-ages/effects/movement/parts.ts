// What the movement cases are written with, besides ../kit.ts: Red's
// Manoeuvre on an otherwise quiet map (Blue in Honshu, Green in Java), and
// stacks moved by unit type (`send`, from the battle cases).

import { send, type Army } from '../combat/parts.ts'
import { check, endMovement, flip, Name, placeName, play, refuse, world, type Check, type EmpireSpec, type ScriptStep, type Seat, type WorldSpec } from '../kit.ts'

export { fortIn, has, heldBy, inDisorder, leadersIn, loses, send } from '../combat/parts.ts'

/** Red manoeuvres in this position. */
export const quiet = (red: EmpireSpec, more: Partial<WorldSpec> = {}) =>
  world({ red, blue: { areas: ['honshu'] }, green: { areas: ['java'] }, markers: [['red', 'manoeuvre']], ...more })

export const red = play('Red manoeuvres.', flip('red', 'manoeuvre'))
/** A stack goes along a path; its leaders come along when `leaders`. */
export const go = (say: string, from: string, path: string[], army: Army, ...checks: Check[]): ScriptStep => play(say, send('red', from, path, army), ...checks)
export const lead = (say: string, from: string, path: string[], army: Army, ...checks: Check[]): ScriptStep => play(say, send('red', from, path, army, true), ...checks)
export const cant = (say: string, from: string, path: string[], army: Army, because: RegExp): ScriptStep => refuse(say, send('red', from, path, army), because)
export const cantLead = (say: string, from: string, path: string[], army: Army, because: RegExp): ScriptStep => refuse(say, send('red', from, path, army, true), because)
/** Red's movement is over, and with it the action when there is nobody to fight. */
export const done = (say: string, ...checks: Check[]): ScriptStep => play(say, endMovement('red'), ...checks)

const typed = (type: string) => (s: { game: { units: Record<string, { type: string; empireId: string; area: string }> } }) => Object.values(s.game.units).filter((u) => u.empireId === 'red' && u.type === type)
/** The movement points Red's units of a type have used so far. */
export const spent = (type: string, n: number, name = Name(type)) => check(`The ${name} has used ${n} movement point${n === 1 ? '' : 's'}`, (s) => Math.max(...typed(type)(s as never).map((u) => (u as unknown as { mp: number }).mp)), n)
/** How many units of a type an empire has in an area. */
export const count = (seat: Seat, type: string, area: string, n: number, name = Name(type)) => check(`${Name(seat)} has ${n || 'no'} ${name}${n === 1 ? '' : 's'} in ${placeName(area)}`, (s) => Object.values(s.game.units).filter((u) => u.empireId === seat && u.type === type && u.area === area).length, n)

export const NO_POINTS = /hasn't the movement points/
