// The exam of the 7 Ages computer player: saved positions, each with the move
// an expert would make, that every version of it can be given again (Lior, 30
// Dec 2026: "an expert can say what should be the move, and then a new AI could
// play it, and an older AI can play it … persisted and be tested over and over
// again").
//
// A question is a position in a finished test game (its log and an index in it,
// or a seat's choice of actions on a turn) and a check on what the WHOLE action
// comes to, not on one exact move: there is often more than one good one.
// Older versions are the present code with the parts they lacked turned off
// (versions.ts), so they drift as the code they share changes. That is why
// every version's answers are kept (answers/<version>.json): what it did then
// stays readable whatever becomes of the code.
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { applyLoggedAction, registerGame, type LoggedAction } from '@game-platform/sdk'
import * as rules from '@game-platform/seven-ages/rules'
import { NEW_ROOM_OPTIONS, type GameState } from '@game-platform/seven-ages/rules'
import { newGame, play } from '@game-platform/seven-ages/testing'
import { ARTEFACT_BY_ID } from '../../../seven-ages/src/data/artefacts.ts'
import { tuned } from '@game-platform/seven-ages/why'
import { chooseWithCare, type Weights } from '@game-platform/seven-ages/training'

export interface Question {
  id: number
  kind: string
  /** The game's file, beside the questions. */
  game: string
  seat: Seat
  /** The start of its name; null for a choice that is no empire's. */
  empire: string | null
  /** Where in the log it is, or, for a choice of actions, on which turn. */
  index?: number
  turn?: number
  /** The actions that are right for the empire. */
  plan?: string[]
  /** What the position has to look like after the action (A) and before it (B); see Look. */
  check?: string
  /** Only the one move counts, not the whole action. */
  one?: boolean
  /** Whether the computer player once got it wrong (false: a bold move that was right, and has to stay). */
  known: boolean
  note: string
  /** The expert's words: what to do, what happened in the game itself, and what that cost. */
  expert?: string
  happened?: string
  cost?: string
}

const SEATS = { Alice: 'p1', Bob: 'p2', Carol: 'p3', Dave: 'p4', Erin: 'p5' } as const
export type Seat = keyof typeof SEATS

// The games were played by the rules of their day: every version of them there is.
for (const [name, x] of Object.entries(rules)) if (/^gameDefinition(V\d+)?$/.test(name)) registerGame(x as Parameters<typeof registerGame>[0])

/** Who holds an area and what stands there. */
export interface Spot {
  holder: string | null
  units: Record<string, number>
  temple?: string
  disorder?: true
}

export interface Answer {
  id: number
  ok: boolean
  /** What it did, in the game's own words. */
  did: string[]
  /** What the empire's action was chosen to be, for a choice of actions. */
  chose?: string
  error?: string
}

/** What an answer is judged and drawn by; not kept in the answers. */
export interface Worked extends Answer {
  before?: GameState
  after?: GameState
  moves: GameState['actionHistory'][number]['action'][]
}

interface Game { log: LoggedAction[]; states: GameState[] }
const games = new Map<string, Game>()

function gameOf(file: string): Game {
  const known = games.get(file)
  if (known) return known
  const raw = readFileSync(file)
  const g = JSON.parse((raw[0] === 0x1f ? gunzipSync(raw) : raw).toString()) as { seed: number; rulesVersion: number; log: string }
  const log = JSON.parse(gunzipSync(Buffer.from(g.log, 'base64')).toString()) as LoggedAction[]
  // The long games had no last turn, and the computer player knows whether there is one.
  const endAfterTurn = /full|late/.test(file) ? 0 : 14
  const game: Game = { log, states: [newGame({ players: 5, seed: g.seed, rulesVersion: g.rulesVersion, playMode: 'hotseat', options: { ...NEW_ROOM_OPTIONS, totalHistory: true, maxEmpires: 3, endAfterTurn } })] }
  games.set(file, game)
  return game
}

/** The game as it stood before its `n`th move. */
function stateAt(file: string, n: number): GameState {
  const { log, states } = gameOf(file)
  while (states.length <= n) {
    const r = applyLoggedAction(states.at(-1)!, log[states.length - 1])
    if (!r.ok) throw new Error(r.error)
    states.push(r.state as GameState)
  }
  return states[n]
}

/** What a check can ask of an empire in a position. */
function look(s: GameState, id: string) {
  const g = s.game
  const own = Object.values(g.units).filter((u) => u.empireId === id)
  const kind = (a: string) => g.map.areas.find((x) => x.id === a)?.kind
  return {
    n: (a: string) => own.filter((u) => u.area === a).length,
    all: own.length,
    types: (t: string) => own.filter((u) => u.type === t).length,
    land: new Set(own.filter((u) => kind(u.area) === 'land').map((u) => u.area)).size,
    seas: new Set(own.filter((u) => kind(u.area) !== 'land').map((u) => u.area)).size,
    faith: (r: string) => Boolean(g.empires[id]?.cardArtefacts.includes(r)),
    temples: (r?: string) => Object.values(g.areas).filter((a) => a.heldBy === id && a.temple && (!r || a.temple.religion === ARTEFACT_BY_ID[r]?.religion)).length,
    temple: (a: string) => g.areas[a]?.temple?.religion ?? null,
    disorder: (a: string) => Boolean(g.areas[a]?.disordered),
    holds: (a: string) => g.areas[a]?.heldBy === id,
  }
}

/** The position a question asks about. */
export function positionOf(q: Question, dir: string): { state: GameState; index: number; empireId: string | null } {
  const file = join(dir, q.game)
  const me = SEATS[q.seat]
  let n = q.index ?? 0
  if (q.plan && q.index === undefined) {
    const { log } = gameOf(file)
    n = log.findIndex(({ action: a }, i) => a.type === 'PLACE_MARKERS' && a.playerId === me && stateAt(file, i).game.turn === q.turn)
    if (n < 0) throw new Error('There is no such choice in the game.')
  } else if (!q.plan && !q.one) {
    // From anywhere inside the action back to where it begins.
    const mine = (i: number) => {
      const g = stateAt(file, i).game
      const e = 'empireId' in g.step && g.step.empireId ? g.empires[g.step.empireId] : undefined
      return Boolean(e && e.owner === me && (!q.empire || e.name.startsWith(q.empire)) && g.step.kind !== 'markers')
    }
    for (let b = 0; b < 6 && !mine(n); b++) n--
    while (n > 0 && mine(n - 1) && stateAt(file, n - 1).game.turn === stateAt(file, n).game.turn) n--
    while (stateAt(file, n).game.step.kind === 'flip' || !stateAt(file, n).pendingPlayerIds.includes(me)) n++
  }
  const state = stateAt(file, n)
  const empireId = q.empire ? (Object.values(state.game.empires).find((e) => e.name.startsWith(q.empire!) && e.owner === me)?.id ?? null) : null
  if (q.empire && !empireId) throw new Error(`${q.empire} isn’t there.`)
  return { state, index: n, empireId }
}

const stepOf = (s: GameState) => `${s.game.step.kind}:${'empireId' in s.game.step ? s.game.step.empireId : ''}`

/** One question answered by the computer player with these numbers. */
export function answer(q: Question, dir: string, numbers: Partial<Weights>): Worked {
  const moves: Worked['moves'] = []
  try {
    const { state: s, empireId } = positionOf(q, dir)
    const me = SEATS[q.seat]
    // One set of dice, the same for every version.
    const think = (t: GameState) => tuned({ rehearse: 0, ...numbers }, () => chooseWithCare(t, me, 1))
    const move = think(s)
    moves.push(move)
    if (q.plan) {
      if (move.type !== 'PLACE_MARKERS') throw new Error(`It chose ${move.type}, not its actions.`)
      const faces = move.placements.filter((p) => (empireId ? p.empireId === empireId : !p.empireId)).map((p) => p.plan ?? p.face)
      return { id: q.id, ok: faces.some((f) => q.plan!.includes(f)), chose: faces.join(', '), did: [], moves, before: s, after: play(s, move, 1) }
    }
    let t = play(s, move, 1)
    for (let i = 0; i < 25 && !q.one && stepOf(t) === stepOf(s) && t.pendingPlayerIds.includes(me); i++) {
      const next = think(t)
      moves.push(next)
      t = play(t, next, i + 2)
    }
    const [A, B] = empireId ? [look(t, empireId), look(s, empireId)] : [null, null]
    // The checks are the exam's own, written beside the questions.
    const ok = Boolean(new Function('A', 'B', 'move', 's', 't', `return ${q.check}`)(A, B, move, s, t))
    return { id: q.id, ok, did: t.game.chronicle.slice(s.game.chronicle.length).map((e) => e.text), moves, before: s, after: t }
  } catch (error) {
    return { id: q.id, ok: false, did: [], moves, error: error instanceof Error ? error.message : String(error) }
  }
}

/** What stands on the board, area by area. */
export function board(s: GameState): Record<string, Spot> {
  const out: Record<string, Spot> = {}
  const at = (a: string) => (out[a] ??= { holder: s.game.areas[a]?.heldBy ?? null, units: {} })
  for (const u of Object.values(s.game.units)) at(u.area).units[`${u.empireId}/${u.type}`] = (at(u.area).units[`${u.empireId}/${u.type}`] ?? 0) + 1
  for (const [a, x] of Object.entries(s.game.areas)) {
    if (!x) continue
    if (x.temple) at(a).temple = x.temple.religion
    if (x.disordered) at(a).disorder = true
    if (x.heldBy) at(a)
  }
  return out
}

export const seatId = (q: Question): string => SEATS[q.seat]
export const readQuestions = (file: string): { dir: string; questions: Question[] } => ({ dir: dirname(file), questions: JSON.parse(readFileSync(file, 'utf8')) as Question[] })
