// The effect tests' kit: everything a test case is written with, whatever
// part of the rules it is about (./README.md explains the whole idea).
//
// A case is a small game: a position (`world`) and a script of real moves
// (`play`, `refuse`, `until`, `look`), each with the checks that must hold
// after it. `runCase` plays the script through the rules, the same way for the
// automatic tests (./effects.test.ts) and for the play-test page
// (../ux/playtest.tsx), which shows it on the real table step by step.
//
// Every move is a GameAction a player could send. Never call the engine's own
// functions from a case: a case shows what happens in a game, not what a
// function returns.

import { ARTEFACT_BY_ID } from '../src/data/artefacts.ts'
import { CE_CARDS } from '../src/data/cards/ce/index.ts'
import { CE_MAP } from '../src/data/maps/ce.ts'
import { ageOf, firstLevelOf, isDark } from '../src/data/progress.ts'
import { CANAL_BANKS } from '../src/data/rivers.ts'
import { UNIT_TYPE } from '../src/engine/query.ts'
import { ACTIONS } from '../src/engine/turn.ts'
import type { GameState } from '../src/rules.ts'
import { arrange, newGame, play as apply, simplestMove } from '../src/testing.ts'
import type { ActionKind, ConflictRound, Empire, GameAction, GameData, GameOptions, LeaderType, MarkerFace } from '../src/types.ts'

// ------------------------------------------------------------ the position

export type Seat = 'red' | 'blue' | 'green' | 'orange'

const SEATS: Seat[] = ['red', 'blue', 'green', 'orange']
/**
 * The empire card each seat plays unless a case picks one (`card`): cards with
 * a Trade number of 0 and no special that works during a game, so a case shows
 * the rule it is about and nothing else. By number: Argentina, Indonesia,
 * Ukrainians, Chile.
 */
const PLAIN_CARDS: Record<Seat, number> = { red: 136, blue: 141, green: 91, orange: 142 }

/** Names and counters of the empires beyond the four seats (WorldSpec.others). */
const EXTRA_COLOURS = { brown: 'brown-dark', grey: 'grey-dark', purple: 'purple-dark', pink: 'red-light', yellow: 'orange-light', sky: 'blue-light', lime: 'green-light' }

/** One empire of a position. Its first area is its capital. */
export interface EmpireSpec {
  areas: string[]
  /** 1-7, at the first level of that age that isn't a Dark age unless `level` says otherwise. Default 3. */
  age?: number
  level?: number
  money?: number
  /** Artefacts, religions and governments on its card, the dominant religion first. */
  has?: string[]
  /** Artefacts on the map, by area. */
  onMap?: Record<string, string[]>
  /** City values by area; the capital has a city of 1 unless this names it. */
  cities?: Record<string, number>
  /** Units by area, instead of the one unit every area has: a type, or a type and a number. Areas at sea may be named here too. */
  units?: Record<string, [type: string, count: number][]>
  /** Leaders by area. */
  leaders?: Record<string, LeaderType[]>
  forts?: string[]
  disordered?: string[]
  temples?: Record<string, string>
  elites?: number
  /** `false`: it has no capital, as a Barbarian empire; its first area is its homeland. */
  capital?: false
  /** Its homeland, for a case that turns on it (otherwise none is set). */
  homeland?: string
  /** The age it started in, when not the one it is in. */
  startAge?: number
  /** The empire card, by its printed number (default: a plain one). */
  card?: number
  /** Another seat's player owns this empire too. */
  owner?: Seat
}

export interface WorldSpec {
  /** Red and Blue always play, Red without an empire where the case starts one; Green (p3) sits far off in Honshu unless a case places it. Orange makes a fourth player. */
  red?: EmpireSpec
  blue: EmpireSpec
  green?: EmpireSpec
  orange?: EmpireSpec
  /** Still more empires, by the colour they are called (EXTRA_COLOURS); each names its `card` and `owner`. */
  others?: Partial<Record<keyof typeof EXTRA_COLOURS, EmpireSpec & Required<Pick<EmpireSpec, 'card' | 'owner'>>>>
  /**
   * The action markers on the table, face down, in any order: the turn is
   * played from the first action any of them has, and ends after the last.
   */
  markers: [Seat, MarkerFace][]
  /** Cards in hand: an artefact's id, an event's name or a printed number. */
  hands?: Partial<Record<Seat, (string | number)[]>>
  /** Leave only cards of these values in the deck, so a card picked is known. */
  deck?: number[]
  /** Glory of each player (default 20). */
  glory?: Partial<Record<Seat, number>>
  options?: Partial<GameOptions>
  /** Anything the fields above can't say. */
  edit?: (g: GameData) => void
}

/** The first level of an age that isn't a Dark age. */
function levelIn(age: number): number {
  let level = firstLevelOf(age)
  while (isDark(level)) level++
  return level
}

const playerOf = (seat: Seat) => `p${SEATS.indexOf(seat) + 1}`

/**
 * The empire a seat stands for: the one the case placed or, when it placed
 * none (`WorldSpec.red` left out), the one that seat's player has started
 * since. So every move and check below also works for an empire started
 * during the case.
 */
export function empireOf(g: GameData, seat: Seat): Empire {
  const e = g.empires[seat] ?? Object.values(g.empires).findLast((x) => x.owner === playerOf(seat))
  if (!e) throw new Error(`${seat} has no empire.`)
  return e
}
export const idOf = (g: GameData, seat: Seat): string => (g.empires[seat] || !Object.values(g.empires).some((x) => x.owner === playerOf(seat)) ? seat : empireOf(g, seat).id)

export const ownerOf = (g: GameData, seat: Seat) => g.empires[seat]?.owner ?? playerOf(seat)

/** The id of the card with this artefact, event or printed number. */
export function cardId(what: string | number): number {
  const card = typeof what === 'number' ? CE_CARDS.find((c) => c.id === 1000 + what) : CE_CARDS.find((c) => c.artefact === what || c.event.name === what)
  if (!card) throw new Error(`No card has ${what}.`)
  return card.id
}

function found(g: GameData, seat: Seat | keyof typeof EXTRA_COLOURS, spec: EmpireSpec): void {
  const level = spec.level ?? levelIn(spec.age ?? 3)
  const [capital] = spec.areas
  const e: Empire = {
    id: seat, cardId: 1000 + (spec.card ?? PLAIN_CARDS[seat as Seat]), owner: `p${SEATS.indexOf(spec.owner ?? (seat as Seat)) + 1}`, counterSet: EXTRA_COLOURS[seat as keyof typeof EXTRA_COLOURS] ?? `${seat}-dark`,
    name: seat[0].toUpperCase() + seat.slice(1), level, money: spec.money ?? 20,
    capital: spec.capital === false ? null : capital, homeland: spec.homeland ?? null, elites: spec.elites ?? 0, cardArtefacts: [...(spec.has ?? [])], plusGo: 0, plusGoUsedTurn: 0,
    noCavalry: false, noShips: false, usedWildTurn: 0, tradedTurn: 0, startedTurn: 0, startAge: spec.startAge ?? ageOf(level), lostAreaTurn: 0,
    defendedAgainst: [], renouncedReligions: [], passed49At: null,
  }
  // What an artefact on the card also keeps on the empire (engine/civilise.ts placeArtefact).
  const faith = e.cardArtefacts.find((x) => RELIGIONS.includes(x))
  if (spec.has?.includes('defenderOfFaith')) e.defenderOfFaith = faith as Empire['defenderOfFaith']
  if (spec.has?.includes('heresy')) e.heresy = true
  if (spec.has?.includes('religiousStrife')) e.religiousStrife = true
  if (spec.has?.includes('worldWar')) g.worldWar = level
  if (spec.has?.includes('unitedNations')) g.unitedNations = seat
  g.empires[seat] = e
  const soldier = UNIT_TYPE.rifle.level <= level ? 'rifle' : 'spear'
  for (const area of new Set([...spec.areas, ...Object.keys(spec.units ?? {})])) {
    g.areas[area].heldBy = seat
    for (const [type, count] of spec.units?.[area] ?? [[soldier, 1]]) {
      for (let i = 1; i <= count; i++) {
        const id = `${seat}-${area}-${type}-${i}`
        g.units[id] = { id, empireId: seat, type, set: e.counterSet, area, mp: 0 }
      }
    }
  }
  if (spec.capital !== false) g.areas[capital].capitalOf = seat
  for (const [area, city] of Object.entries({ ...(spec.capital === false ? {} : { [capital]: 1 }), ...spec.cities })) g.areas[area].city = city
  for (const area of spec.forts ?? []) g.areas[area].fort = true
  for (const area of spec.disordered ?? []) g.areas[area].disordered = true
  for (const [area, religion] of Object.entries(spec.temples ?? {})) g.areas[area].temple = { religion: religion as never, empireId: seat }
  for (const [area, types] of Object.entries(spec.leaders ?? {})) {
    types.forEach((type, i) => {
      const id = `${seat}-${area}-${type}-${i}`
      g.leaders[id] = { id, counter: id, name: type[0].toUpperCase() + type.slice(1), types: [type], named: false, empireId: seat, area }
    })
  }
  for (const [area, ids] of Object.entries(spec.onMap ?? {})) {
    for (const id of ids) {
      g.areas[area].artefacts.push({ id, empireId: seat })
      if (id === 'greatTemple') g.areas[area].greatTemple = faith as never
      if (id === 'environmentalSustainability') g.climateClock ??= 5
      if (id === 'greatCanal') g.canals.push({ canal: Object.keys(CANAL_BANKS).find((c) => CANAL_BANKS[c].includes(area))!, area, empireId: seat })
    }
  }
}

const RELIGIONS = ['buddhism', 'christianity', 'confucianism', 'hinduism', 'islam', 'judaism', 'pantheism']

/**
 * A position on the CE map with the artefact effects in force, at the start of
 * the first action of `markers`. Red (p1) is First player. Like a real room it
 * is a hotseat game on the newest rules, without the options a case doesn't
 * ask for.
 */
export function world(spec: WorldSpec): GameState {
  const seats: Seat[] = spec.orange ? SEATS : SEATS.slice(0, 3)
  const fresh = newGame({ players: seats.length, playMode: 'hotseat', options: { map: 'ce', cardSets: ['ce'], artefactEffects: true, firstPlayerStarts: true, deusVult: false, quickConflict: false, pursuit: false, marines: false, hocking: false, neutralKingdoms: false, ...spec.options } })
  const state = arrange(fresh, (g) => {
    for (const [i, seat] of seats.entries()) Object.assign(g.players[`p${i + 1}`], { hand: (spec.hands?.[seat] ?? []).map(cardId), glory: spec.glory?.[seat] ?? 20 })
    for (const seat of seats) {
      const e = spec[seat] ?? (seat === 'green' ? { areas: ['honshu'], age: (spec.red ?? spec.blue).age, level: (spec.red ?? spec.blue).level } : undefined)
      if (e) found(g, seat, e)
    }
    for (const [colour, e] of Object.entries(spec.others ?? {})) found(g, colour as keyof typeof EXTRA_COLOURS, e)
    g.turn = 3
    g.firstPlayer = 'p1'
    g.openPrompts = []
    g.secrets = {}
    g.markers = spec.markers.map(([seat, face], i) => ({ id: `m${i + 1}`, owner: ownerOf(g, seat), face, empireId: face === 'start' ? null : seat, flipped: false, usedAs: null }))
    if (spec.deck) {
      const kept = new Set([...Object.values(g.players).flatMap((p) => p.hand), ...Object.values(g.empires).map((e) => e.cardId)])
      const value = (id: number) => CE_CARDS.find((c) => c.id === id)?.value ?? -1
      g.removed = g.cardIds.filter((id) => !kept.has(id) && !spec.deck!.includes(value(id)))
    }
    const faces = g.markers.map((m) => m.face)
    const action = ACTIONS.find((a) => faces.includes(a)) ?? 'start'
    const first = g.markers.filter((m) => m.face === action).map((m) => m.owner).sort()[0] ?? 'p1'
    g.step = { kind: 'flip', action, player: first, passed: [] }
    g.flipMemory = { action, passed: [] }
    spec.edit?.(g)
  })
  return { ...state, actionHistory: [] }
}

// ------------------------------------------------------------ the script

/** A move, without its player where a helper fills it in. */
type Body<A = GameAction> = A extends GameAction ? Omit<A, 'playerId'> : never
export type Move = (s: GameState) => GameAction

/** Something that must be true. `now` is the game after the step, `before` as the step began, `start` as the case began. */
export interface Check {
  text: string
  got: (now: GameState, before: GameState, start: GameState) => unknown
  want: unknown
}

export interface ScriptStep {
  /** What happens, in the words of someone at the table. */
  say: string
  move?: Move
  /** The rules must refuse `move`, with a message like this. The game stays as it was. */
  refused?: RegExp
  /** Play on, with the plainest legal moves, until this holds. */
  until?: (s: GameState) => boolean
  /** Fixes the step's luck; without it, the same as when the move is made by hand on the play-test page. */
  seed?: number
  checks: Check[]
}

export interface EffectCase {
  /** The first effect it covers and a letter: `AUT-1a`. */
  id: string
  title: string
  /** The effects it covers, ids of the area's list. */
  covers: string[]
  start: () => GameState
  script: ScriptStep[]
}

const player = (s: GameState, seat: Seat) => ownerOf(s.game, seat)

/** A move of this seat's player. */
export function by(seat: Seat, body: Body | ((s: GameState) => Body)): Move {
  return (s) => ({ playerId: player(s, seat), ...(typeof body === 'function' ? body(s) : body) }) as GameAction
}

/** The seat's player makes a move, and the checks hold after it. */
export function play(say: string, move: Move, ...checks: Check[]): ScriptStep {
  return { say, move, checks }
}

/** The move isn't allowed: the rules refuse it with a message like `because`. */
export function refuse(say: string, move: Move, because: RegExp): ScriptStep {
  return { say, move, refused: because, checks: [] }
}

/** No move: only look at the table. */
export function look(say: string, ...checks: Check[]): ScriptStep {
  return { say, checks }
}

/** The game goes on, everyone making the plainest legal move, until `done` holds: a battle fought out, a turn brought to its end. */
export function until(say: string, done: (s: GameState) => boolean, ...checks: Check[]): ScriptStep {
  return { say, until: done, checks }
}

/** The same step with its luck fixed: which card is picked, who wins a tie in the dice. */
export function lucky(seed: number, step: ScriptStep): ScriptStep {
  return { ...step, seed }
}

// Moves every area of the rules needs.

/** Turn the seat's marker of this action face up and act. */
export const flip = (seat: Seat, action: ActionKind, forumPass?: boolean): Move =>
  by(seat, (s) => {
    const m = s.game.markers.find((x) => (x.empireId === seat || (x.empireId === null && x.owner === ownerOf(s.game, seat))) && !x.flipped && (x.face === action || x.face === 'wild'))
    if (!m) throw new Error(`${seat} has no ${action} marker face down.`)
    return { type: 'FLIP', markerId: m.id, ...(m.face === 'wild' ? { as: action } : {}), ...(forumPass ? { forumPass } : {}) } as Body
  })
/** Before its action, the seat's empire leaves the power it could use then (the Oracle's, the Satellites'…). */
export const noPower = (seat: Seat): Move => by(seat, { type: 'PRE_ACTION', power: 'none' })
export const endAction = (seat: Seat): Move => by(seat, { type: 'END_ACTION' })
export const playArtefact = (seat: Seat, artefact: string | number, on: Seat = seat, area?: string, second?: [Seat, string]): Move =>
  by(seat, { type: 'PLAY_ARTEFACT', cardId: cardId(artefact), empireId: on, ...(area ? { area } : {}), ...(second ? { secondEmpireId: second[0], secondArea: second[1] } : {}) })
/** Move units from one area along a path: all of them, or `count` of a type. */
export const march = (seat: Seat, from: string, path: string[], pick: { count?: number; type?: string; leaders?: boolean } = {}): Move =>
  by(seat, (s) => {
    const id = idOf(s.game, seat)
    const units = Object.values(s.game.units).filter((u) => u.empireId === id && u.area === from && (!pick.type || u.type === pick.type))
    return { type: 'MOVE', unitIds: units.slice(0, pick.count ?? units.length).map((u) => u.id), leaderIds: pick.leaders ? Object.values(s.game.leaders).filter((l) => l.empireId === id && l.area === from).map((l) => l.id) : [], path }
  })
export const endMovement = (seat: Seat): Move => by(seat, { type: 'END_MOVEMENT' })
/** Answer what an artefact asks (GameData.choices). */
export const answer = (seat: Seat, pick: string): Move => by(seat, { type: 'ANSWER_ARTEFACT', pick })

export const build = (seat: Seat, unitType: string, area: string, count = 1) => by(seat, { type: 'BUILD', unitType, area, count })
export const tradeWith = (seat: Seat, partner: Seat | 'deck') => by(seat, { type: 'TRADE_WITH', partner })
/** Put up a card for a trade: an artefact's id, an event's name, 'deck' or 'none'. */
export const putUp = (seat: Seat, card: number | 'deck' | 'none') =>
  by(seat, (s) => {
    const step = s.game.step
    return { type: 'TRADE_CARD', prompt: step.kind === 'trade' ? step.trade.prompt : -1, cardId: card } as Body
  })
export const settle = (seat: Seat) => by(seat, { type: 'TRADE_SETTLE', gift: 0 })

/** The turn has ended, after its Harvest: everyone places markers again, or the game is over. */
export const nextTurn = (s: GameState) => s.game.step.kind === 'markers' || s.game.step.kind === 'gameOver'
/** The first round of a battle has been fought. */
export const firstRound = (s: GameState) => rounds(s).length > 0
/** Every battle of this Manoeuvre is over, or an artefact asks something. */
export const battleOver = (s: GameState) => s.game.step.kind !== 'conflicts' || Boolean(s.game.choices?.length)

// ------------------------------------------------------------ the checks

export const Name = (seat: string) => seat[0].toUpperCase() + seat.slice(1)
/** An area as the map names it. */
export const placeName = (id: string) => CE_MAP.areas.find((a) => a.id === id)?.name ?? id
const artefactName = (id: string) => ARTEFACT_BY_ID[id]?.name ?? id

/** Any check at all; the ones below cover most needs. */
export function check(text: string, got: Check['got'], want: unknown = true): Check {
  return { text, got, want }
}

const signed = (n: number) => (n === 0 ? 'no' : `${Math.abs(n)}`)
function change(what: string, seat: Seat, n: number, read: (g: GameData) => number): Check {
  return check(n === 0 ? `${Name(seat)}’s ${what} doesn’t change` : `${Name(seat)} ${n > 0 ? 'gains' : 'loses'} ${signed(n)} ${what}`, (now, before) => read(now.game) - read(before.game), n)
}
/** The empire's treasury changes by this much in the step. */
export const gainsMoney = (seat: Seat, n: number) => change('money', seat, n, (g) => empireOf(g, seat).money)
/** Its player's glory changes by this much in the step. */
export const gainsGlory = (seat: Seat, n: number) => change('glory', seat, n, (g) => g.players[ownerOf(g, seat)].glory)
/** The empire moves this far along the Progress track in the step. */
export const gainsLevels = (seat: Seat, n: number) => change('levels', seat, n, (g) => empireOf(g, seat).level)
export const hasElites = (seat: Seat, n: number) => check(`${Name(seat)} has ${n} elite marker${n === 1 ? '' : 's'}`, (s) => empireOf(s.game, seat).elites, n)
export const has = (seat: Seat, artefact: string, yes = true) =>
  check(`${Name(seat)} ${yes ? 'has' : 'doesn’t have'} ${artefactName(artefact)}`, (s) => empireOf(s.game, seat).cardArtefacts.includes(artefact) || Object.values(s.game.areas).some((a) => a.artefacts.some((m) => m.id === artefact && m.empireId === idOf(s.game, seat))), yes)
export const hasNot = (seat: Seat, artefact: string) => has(seat, artefact, false)
export const disordered = (...areas: string[]) => check(areas.length ? `In disorder: ${areas.map(placeName).join(', ')}, and nowhere else` : 'No area is in disorder', (s) => Object.keys(s.game.areas).filter((a) => s.game.areas[a].disordered).sort(), [...areas].sort())
export const holds = (seat: Seat, area: string, yes = true) => check(`${Name(seat)} ${yes ? 'holds' : 'doesn’t hold'} ${placeName(area)}`, (s) => s.game.areas[area].heldBy === idOf(s.game, seat), yes)
export const unitsIn = (seat: Seat, area: string, n: number) => check(`${Name(seat)} has ${n} unit${n === 1 ? '' : 's'} in ${placeName(area)}`, (s) => Object.values(s.game.units).filter((u) => u.empireId === idOf(s.game, seat) && u.area === area).length, n)
export const cityIs = (area: string, n: number) => check(`${placeName(area)} has ${n ? `a city of ${n}` : 'no city'}`, (s) => s.game.areas[area].city, n)
/** The game waits for this seat's player, and for nobody else. */
export const waitsFor = (...seats: Seat[]) => check(`It is ${seats.map((x) => `${Name(x)}’s`).join(' and ')} turn to answer`, (s) => [...s.pendingPlayerIds].sort(), seats.map((x) => `p${SEATS.indexOf(x) + 1}`).sort())
/** Which question an artefact asks now, if any (GameData.choices). */
export const asks = (kind: string | null) => check(kind ? 'An artefact asks a question' : 'Nothing is asked', (s) => s.game.choices?.[0]?.kind ?? null, kind)

/** The rounds of the battle being fought, or of the last one fought. */
export function rounds(s: GameState): ConflictRound[] {
  const step = s.game.step
  if (step.kind === 'conflicts' && step.conflict?.log.length) return step.conflict.log
  const battle = s.game.chronicle.findLast((x) => x.kind === 'battle')
  return (battle?.data?.rounds as ConflictRound[] | undefined) ?? []
}

/** What one side counted under a label in the battle's first round; 0 when it isn't there. */
export const modifier = (text: string, side: 'active' | 'defender', label: string, want: number) =>
  check(text, (s) => rounds(s)[0]?.[side].detail?.modifiers.find((m) => m.label === label)?.value ?? 0, want)

/** The front and support of a side's units in the battle's first round, front line first. */
export const fought = (text: string, side: 'active' | 'defender', want: { front: number; support: number }[]) =>
  check(text, (s) => rounds(s)[0]?.[side].detail?.units.map((u) => ({ front: u.front, support: u.support })), want)

/** The trade has been played out. */
export const traded = (s: GameState) => s.game.chronicle.some((x) => x.kind === 'trade')
/** What one side's cards came to in the last trade, with its Trade number. */
export const tradeValue = (seat: Seat, n: number) => check(`${Name(seat)}’s trade comes to ${n}`, (s) => (s.game.chronicle.findLast((x) => x.kind === 'trade')?.data?.values as Record<string, number> | undefined)?.[seat], n)

/** Glory an empire took at the last Harvest for something, by the words the Harvest report uses; 0 when nothing. */
export const harvested = (seat: string, what: string, want: number) =>
  check(`At Harvest ${Name(seat)} takes ${want || 'no'} glory for ${what}`, (s) => {
    const lines = (s.game.chronicle.findLast((x) => x.kind === 'harvest')?.data?.lines ?? []) as { empireId: string; what: string; glory: number }[]
    return lines.filter((l) => l.empireId === idOf(s.game, seat as Seat) && l.what === what).reduce((n, l) => n + l.glory, 0)
  }, want)

// ------------------------------------------------------------ running it

export interface CheckResult {
  text: string
  ok: boolean
  /** What it was instead, when it isn't as it should be. */
  got?: string
}

/** The table at one moment of a case. */
export interface Frame {
  state: GameState
  /** Index of the script step; -1 is the position the case starts from. */
  step: number
  /** What happened, for the page: the step's words, or the plain move of an `until`. */
  say: string
  /** The rules' own message, when they refused the move as they should. */
  refusal?: string
  results: CheckResult[]
}

export interface CaseRun {
  frames: Frame[]
  /** Every step was played and every check holds. */
  ok: boolean
  /** What went wrong, one line each. */
  problems: string[]
}

const MAX_PLAIN_MOVES = 200
const show = (x: unknown) => (typeof x === 'string' ? x : JSON.stringify(x) ?? String(x))

/** Plays a case from beginning to end. Always the same way: its luck comes from the length of the game so far, or the step's `seed`. */
export function runCase(c: EffectCase): CaseRun {
  const start = c.start()
  const frames: Frame[] = [{ state: start, step: -1, say: 'The position at the start.', results: [] }]
  const problems: string[] = []
  let state = start
  for (const [i, step] of c.script.entries()) {
    const before = state
    const luck = () => step.seed ?? 1000 + state.actionHistory.length
    const results: CheckResult[] = []
    let refusal: string | undefined
    const wrong = (text: string) => {
      results.push({ text, ok: false })
      problems.push(`${c.id}, step ${i + 1} (${step.say}): ${text}`)
    }
    let broken = false
    try {
      if (step.refused) {
        let message: string | null = null
        try {
          apply(state, step.move!(state), luck())
        } catch (error) {
          message = (error as Error).message.replace(/^\w+ rejected: /, '')
        }
        if (message === null) wrong('The rules allow the move; they should refuse it.')
        else if (!step.refused.test(message)) wrong(`The rules refuse it for another reason: ${message}`)
        else {
          refusal = message
          results.push({ text: 'The rules refuse it', ok: true })
        }
      } else if (step.until) {
        let n = 0
        while (!step.until(state)) {
          if (n++ >= MAX_PLAIN_MOVES) throw new Error(`Still not there after ${MAX_PLAIN_MOVES} moves.`)
          const move = simplestMove(state, step.seed ?? 0)
          state = apply(state, move, step.seed ? step.seed + n : luck())
          if (!step.until(state)) frames.push({ state, step: i, say: step.say, results: [] })
        }
      } else if (step.move) state = apply(state, step.move(state), luck())
    } catch (error) {
      wrong((error as Error).message)
      broken = true
    }
    if (!broken) {
      for (const k of step.checks) {
        let got: unknown
        try {
          got = k.got(state, before, start)
        } catch (error) {
          got = (error as Error).message
        }
        const ok = show(got) === show(k.want)
        results.push(ok ? { text: k.text, ok } : { text: k.text, ok, got: show(got) })
        if (!ok) problems.push(`${c.id}, step ${i + 1} (${step.say}): ${k.text} — expected ${show(k.want)}, got ${show(got)}`)
      }
    }
    frames.push({ state, step: i, say: step.say, ...(refusal ? { refusal } : {}), results })
    if (broken) break
  }
  return { frames, ok: problems.length === 0, problems }
}
