// The manual test cases (../MANUAL_TESTS.md) as data for the play-test page
// (./playtest.tsx): each case says how to reach its position — players,
// scenario, options, which marker each empire gets, an optional edit of the
// position, where to stop, and scripted moves after the stop — plus the
// steps and expected results shown beside the board. The ids match
// MANUAL_TESTS.md. The cases play on the real CE map with the CE deck, from
// the CE versions of the focus-group scenarios (../src/scenariosCe.ts).
// Not part of the app.
//
// Reaching a position: `buildCase` starts a game, applies `arrange`, then a
// director plays until `stop` holds — it places the markers the case asks
// for (other empires get harmless faces, Start first: on an existing empire
// it does nothing, 01.004), flips the case's marker only for the case's
// action, and otherwise lets the test bot (simplestMove) play. The position
// reached becomes the case's genesis: its log starts empty, and Undo goes
// back no further than the start of the case.

import type { LoadedArea } from '../effects/areas.ts'
import type { EffectCase } from '../effects/kit.ts'
import { createRandom } from '@game-platform/sdk'
import { simplestMove } from '../src/bots.ts'
import { CE_CARDS } from '../src/data/cards/ce/index.ts'
import { firstLevelOf } from '../src/data/progress.ts'
import { candidates, markerFaces } from '../src/engine/turn.ts'
import { contextFor, gameDefinition, withEnvelope, type GameState } from '../src/rules.ts'
import { newGame, play } from '../src/testing.ts'
import type { ActionKind, AreaId, GameAction, GameData, GameOptions, Leader, MarkerFace, Step } from '../src/types.ts'

export interface Want {
  /** An empire by name, or a seat's marker in front of them (0 = first seat). */
  empire?: string
  seat?: number
  face: MarkerFace
}

export interface Stop {
  step: Step['kind']
  /** For 'flip': the action being flipped for. */
  action?: ActionKind
  /** The empire the step is about (or whose marker is flipped). */
  empire?: string
  /** The seat that must act (for steps not about an empire). */
  seat?: number
  stage?: 'build' | 'capital' | 'manoeuvre'
}

export interface Setup {
  players?: number
  scenario?: string
  options?: Partial<GameOptions>
  seed?: number
  hidden?: boolean
  markers?: Want[]
  /** Edit the position right after genesis (money, units, disorder…). */
  arrange?: (g: GameData) => void
  stop?: Stop
  /** Scripted moves once stopped (moves into a battle, starts an empire…). */
  then?: (s: GameState, k: Kit) => GameState
}

export interface Case {
  id: string
  section: string
  title: string
  /** Everyday, edge, or an effect test to watch (../effects, ./EffectPlayer.tsx). */
  tag: 'R' | 'E' | 'W'
  rules?: string
  /** Only testable in a real room (two browsers, the options form, the server). */
  room?: boolean
  setup?: Setup
  /** The effect test this is; it plays itself, so it has no steps or expected results of its own. */
  watch?: { area: LoadedArea; case: EffectCase }
  steps: string[]
  expected: string[]
}

// ------------------------------------------------------------ the director

const HARMLESS: MarkerFace[] = ['start', 'destiny', 'civilise', 'trade', 'production', 'manoeuvre', 'wild', 'discard']

function accepted(s: GameState, a: GameAction): boolean {
  try {
    return gameDefinition.applyAction(s, a, createRandom('playtest-probe', s.actionHistory.length)).ok
  } catch {
    return false
  }
}

function empireId(g: GameData, name: string): string | null {
  return Object.values(g.empires).find((e) => e.name === name)?.id ?? null
}

function seatId(s: GameState, seat: number): string {
  return s.turnOrder[seat] ?? s.players[seat]?.id
}

/** The case's own markers: those of the wanted empires / seats. */
function isWanted(s: GameState, wants: Want[], m: { owner: string; empireId: string | null }): Want | undefined {
  return wants.find((w) => (w.empire ? m.empireId === empireId(s.game, w.empire) : w.seat !== undefined && !m.empireId && m.owner === seatId(s, w.seat)))
}

function placeMarkers(s: GameState, player: string, wants: Want[]): GameAction | null {
  const g = s.game
  const step = g.step
  if (step.kind !== 'markers') return null
  const ctx = contextFor(s, null)
  const pool = [...markerFaces(ctx, player)]
  const take = (f: MarkerFace): MarkerFace | null => {
    const i = pool.indexOf(f)
    if (i < 0) return null
    pool.splice(i, 1)
    return f
  }
  const reserved = new Set(wants.map((w) => w.face))
  const placements: { empireId: string | null; face: MarkerFace }[] = []
  const mine = Object.values(g.empires).filter((e) => e.owner === player)
  for (const e of mine) {
    const w = wants.find((x) => x.empire === e.name)
    if (w && take(w.face)) {
      placements.push({ empireId: e.id, face: w.face })
      continue
    }
    const f = HARMLESS.find((x) => !reserved.has(x) && pool.includes(x)) ?? pool[0]
    if (f && take(f)) placements.push({ empireId: e.id, face: f })
  }
  for (const w of wants) if (w.seat !== undefined && seatId(s, w.seat) === player && take(w.face)) placements.push({ empireId: null, face: w.face })
  return { type: 'PLACE_MARKERS', playerId: player, prompt: step.prompt, placements } as GameAction
}

function stopped(s: GameState, stop: Stop | undefined): boolean {
  if (!stop) return true
  const g = s.game
  const st = g.step
  if (st.kind !== stop.step) return false
  if (stop.stage && !(st.kind === 'setup' && st.stage === stop.stage)) return false
  if (st.kind === 'flip') {
    if (stop.action && st.action !== stop.action) return false
    const ms = candidates(contextFor(s, null), st.player, st.action)
    if (stop.empire) return ms.some((m) => m.empireId === empireId(g, stop.empire!))
    if (stop.seat !== undefined) return st.player === seatId(s, stop.seat) && ms.some((m) => !m.empireId)
    return true
  }
  if (stop.empire) {
    const id = empireId(g, stop.empire)
    const about = 'empireId' in st ? st.empireId : st.kind === 'trade' ? st.trade.empireId : undefined
    if (about !== id) return false
  }
  if (stop.seat !== undefined && !s.pendingPlayerIds.includes(seatId(s, stop.seat))) return false
  return true
}

function direct(s: GameState, setup: Setup, seed: number): GameAction {
  const wants = setup.markers ?? []
  const st = s.game.step
  // A card window or reaction (rules version 12, hotseat) waits on its players: they pass.
  if (s.game.window || s.game.reaction) return simplestMove(s, seed)
  if (st.kind === 'markers') {
    const a = placeMarkers(s, st.waiting[0], wants)
    if (a && accepted(s, a)) return a
  }
  if (st.kind === 'flip') {
    const ms = candidates(contextFor(s, null), st.player, st.action)
    const forCase = ms.filter((m) => isWanted(s, wants, m))
    const other = ms.find((m) => !isWanted(s, wants, m))
    // The case's marker flips only for the case's action.
    const caseAction = forCase.find((m) => isWanted(s, wants, m)!.face === st.action || (m.face === 'wild' && setup.stop?.action === st.action))
    const pick = caseAction ?? other
    if (pick) {
      const a = { type: 'FLIP', playerId: st.player, markerId: pick.id, ...(pick.face === 'wild' ? { as: st.action } : {}) } as GameAction
      if (accepted(s, a)) return a
    }
    const pass = { type: 'PASS_ACTION', playerId: st.player } as GameAction
    if (forCase.length && accepted(s, pass)) return pass
  }
  return simplestMove(s, seed)
}

export interface Built {
  genesis: GameState
  /** Why the director gave up before the stop, if it did. */
  problem: string | null
}

export function buildCase(c: Case): Built {
  const setup = c.setup ?? {}
  const seed = setup.seed ?? 3
  let s = newGame({ players: setup.players ?? 4, playMode: 'hotseat', hiddenInformationEnabled: setup.hidden, options: { ...setup.options, ...(setup.scenario ? { scenario: setup.scenario } : {}) }, seed })
  if (setup.arrange) {
    const g = structuredClone(s.game)
    setup.arrange(g)
    s = withEnvelope(s, g)
  }
  let problem: string | null = null
  try {
    for (let i = 0; i < 3000 && s.status === 'active' && !stopped(s, setup.stop); i++) s = play(s, direct(s, setup, seed + i), 500 + i)
    if (!stopped(s, setup.stop)) problem = `Didn't reach ${setup.stop?.step}${setup.stop?.empire ? ` for ${setup.stop.empire}` : ''}: the game is at ${s.game.step.kind}.`
    else if (setup.then) s = setup.then(s, kit)
  } catch (e) {
    problem = (e as Error).message
  }
  return { genesis: { ...s, actionHistory: [] }, problem }
}

// ------------------------------------------------------------ helpers for cases

export interface Kit {
  empire: (s: GameState, name: string) => string
  units: (s: GameState, empire: string, area: AreaId) => string[]
  leaders: (s: GameState, empire: string, area: AreaId) => string[]
  act: (s: GameState, a: Record<string, unknown>) => GameState
}

const kit: Kit = {
  empire: (s, name) => {
    const id = empireId(s.game, name)
    if (!id) throw new Error(`No empire ${name}.`)
    return id
  },
  units: (s, empire, area) => Object.values(s.game.units).filter((u) => u.empireId === kit.empire(s, empire) && u.area === area).map((u) => u.id),
  leaders: (s, empire, area) => Object.values(s.game.leaders).filter((l) => l.empireId === kit.empire(s, empire) && l.area === area).map((l) => l.id),
  act: (s, a) => play(s, { playerId: s.pendingPlayerIds[0], ...a } as GameAction, 900 + s.actionHistory.length),
}

/** Puts CE event cards (by printed number) into a seat's hand (seat 0 = p1). */
function give(g: GameData, seat: number, cards: number[]): void {
  const hand = g.players[`p${seat + 1}`]?.hand ?? Object.values(g.players)[seat].hand
  for (const no of cards) if (!hand.includes(1000 + no)) hand.push(1000 + no)
}

function addUnits(g: GameData, empire: string, area: AreaId, type: string, n: number): void {
  const e = Object.values(g.empires).find((x) => x.name === empire)!
  for (let i = 0; i < n; i++) {
    const id = `pt-${area}-${type}-${i}`
    g.units[id] = { id, empireId: e.id, type, set: e.counterSet, area, mp: 0 }
  }
}

/** A CE card's empire name, by printed number. */
function cardName(no: number): string {
  return CE_CARDS.find((c) => c.id === 1000 + no)!.empire.name
}

/** Turns a scenario's empire into another CE card's empire (same areas, units and leaders), optionally at the first level of `age`. */
function recard(g: GameData, name: string, no: number, age?: number): void {
  const e = Object.values(g.empires).find((x) => x.name === name)!
  e.cardId = 1000 + no
  e.name = cardName(no)
  if (age) {
    e.level = firstLevelOf(age)
    e.startAge = age
  }
}

/** Gives an empire an area: control plus `units` there. */
function holdArea(g: GameData, empire: string, area: AreaId, units: string[]): void {
  const e = Object.values(g.empires).find((x) => x.name === empire)!
  g.areas[area].heldBy = e.id
  units.forEach((type, i) => {
    const id = `pt-${area}-${type}-h${i}`
    g.units[id] = { id, empireId: e.id, type, set: e.counterSet, area, mp: 0 }
  })
}

/** A leader (named or not) for an empire. */
function addLeader(g: GameData, empire: string, area: AreaId, name: string, types: Leader['types'] = [], named = true): void {
  const e = Object.values(g.empires).find((x) => x.name === empire)!
  const id = `pt-leader-${name.replace(/\W/g, '')}`
  g.leaders[id] = { id, counter: name, name, types, named, empireId: e.id, area }
}

/** Into battle: the move, then the conflict chosen. */
function attack(from: AreaId, to: AreaId, empire: string, leave = 1) {
  return (s: GameState, k: Kit) => {
    const ids = k.units(s, empire, from)
    let t = k.act(s, { type: 'MOVES', moves: [{ unitIds: ids.slice(leave), leaderIds: k.leaders(s, empire, from), path: [to] }] })
    // Conflicts are fought when the movement pass ends.
    if (t.game.step.kind === 'move') t = k.act(t, { type: 'END_MOVEMENT' })
    if (t.game.step.kind === 'conflicts' && !t.game.step.conflict) t = k.act(t, { type: 'RESOLVE_CONFLICT', area: to })
    return t
  }
}

/** Empire shapes for the Political view (A7): repaint the map with big, split, long thin, ring-shaped and holed empires. */
function paintShapes(g: GameData): void {
  const land = new Set(g.map.areas.filter((a) => a.kind === 'land').map((a) => a.id))
  const next: Record<AreaId, AreaId[]> = {}
  for (const b of g.map.borders) {
    if (b.wrap) continue
    ;(next[b.a] ??= []).push(b.b)
    ;(next[b.b] ??= []).push(b.a)
  }
  // Land steps only (crossing arrows count, open sea doesn't).
  const landNext = (a: AreaId) => (next[a] ?? []).filter((x) => land.has(x))
  const owner: Record<AreaId, string> = {}
  const capitals: AreaId[] = ['muscovy', 'chile', 'theCape', 'asiaMinor']
  const free = (a: AreaId) => land.has(a) && !owner[a]
  const dist = (from: AreaId) => {
    const d: Record<AreaId, number> = { [from]: 0 }
    const q = [from]
    while (q.length) {
      const a = q.shift()!
      for (const b of landNext(a)) if (d[b] === undefined) { d[b] = d[a] + 1; q.push(b) }
    }
    return d
  }
  const path = (from: AreaId, to: AreaId): AreaId[] => {
    const prev: Record<AreaId, AreaId | null> = { [from]: null }
    const q = [from]
    while (q.length && !(to in prev)) {
      const a = q.shift()!
      for (const b of landNext(a)) if (!(b in prev)) { prev[b] = a; q.push(b) }
    }
    const out: AreaId[] = []
    let a: AreaId | null = to in prev ? to : null
    while (a) { out.unshift(a); a = prev[a] }
    return out
  }
  const id = (name: string) => Object.values(g.empires).find((e) => e.name === name)!.id
  const [germans, soviets, americans, chinese] = ['Germans', 'Soviet Union', 'United States', 'Modern Chinese'].map(id)
  const take = (empire: string, areas: AreaId[]) => { for (const a of areas) if (free(a)) owner[a] = empire }
  // Germans: a ring round Hungary (the hole is Soviet), plus far-off pieces.
  owner.hungary = soviets
  take(germans, landNext('hungary'))
  take(germans, ['theCape', 'papua', 'honshu'])
  // Modern Chinese: the rest of the Black Sea's shore, a horseshoe round the sea.
  take(chinese, next.blackSea ?? [])
  // United States: one long thin line, Chile to Mexico.
  take(americans, path('chile', 'mexico'))
  // Soviet Union: big, ~30 areas grown from Muscovy.
  const ds = dist('muscovy')
  take(soviets, ['muscovy'])
  take(soviets, Object.keys(ds).filter(free).sort((a, b) => ds[a] - ds[b]).slice(0, 30))
  // Clear the board, then place one rifle per area and a capital per empire.
  g.units = {}
  for (const a of Object.values(g.areas)) { a.heldBy = null; a.capitalOf = null }
  for (const e of Object.values(g.empires)) { e.capital = null; e.homeland = null }
  for (const [a, empire] of Object.entries(owner)) {
    const e = g.empires[empire]
    g.areas[a].heldBy = empire
    const uid = `pt-shape-${a}`
    g.units[uid] = { id: uid, empireId: empire, type: 'rifle', set: e.counterSet, area: a, mp: 0 }
    if (capitals.includes(a)) { e.capital = a; e.homeland = a; g.areas[a].capitalOf = empire; g.areas[a].city = Math.max(g.areas[a].city, 7) }
  }
}

// ------------------------------------------------------------ the cases

const romansMove: Setup = { scenario: 'conflict-ce', markers: [{ empire: 'Romans', face: 'manoeuvre' }], stop: { step: 'move', empire: 'Romans' } }

export const CASES: Case[] = [
  // A. The table
  {
    id: 'A1', section: 'Table', title: 'Layout, docks and presets', tag: 'R',
    setup: { scenario: 'conflict-ce', stop: { step: 'markers' } },
    steps: ['Look at the screen at rest.', 'Drag the dock edges; fold the Empires dock.', 'Layout: switch Table → Commander → Two screens.', 'Float a panel, then pop it out.', 'Reload the page; then Reset layout.'],
    expected: ['Top bar, Empires left, map centre, Orders + tabs right; map uses the rest.', 'Two screens opens a second window with the tabs.', 'Layout survives a reload; Reset brings back Table.'],
  },
  {
    id: 'A2', section: 'Table', title: 'Narrow window and phone', tag: 'E',
    setup: { scenario: 'conflict-ce', stop: { step: 'markers' } },
    steps: ['Shrink the window below 900 px (or DevTools phone).', 'Place markers from the bottom sheet.', 'Widen again.'],
    expected: ['Map + bottom sheet with tabs (Orders, Hand, Empires, Log, Chronicle).', 'Every button reachable.', 'Desktop layout returns without losing the unsent choice.'],
  },
  {
    id: 'A3', section: 'Table', title: 'Zoom and pan', tag: 'R',
    setup: { scenario: 'conflict-ce', stop: { step: 'markers' } },
    steps: ['Wheel-zoom over Italy, then over a map corner and the Pacific islands.', 'Drag to pan.'],
    expected: ['Zoom is smooth and centred on the cursor; no jump at the limits.', 'Detail grows with zoom (far: dots and values; close: labelled glyphs, counter values).'],
  },
  {
    id: 'A4', section: 'Table', title: 'Map modes and layers', tag: 'R',
    setup: { scenario: 'deus-vult-ce', options: { deusVult: true, artefactEffects: true }, stop: { step: 'markers' } },
    steps: ['Switch Terrain → Political → Religion → Range.', 'Toggle each layer.'],
    expected: ['Political: areas in their controller’s colour, homelands hatched.', 'Religion: temples and sites by religion.', 'The map opens on Contents and stays in the mode you pick; no step changes it.'],
  },
  {
    id: 'A5', section: 'Table', title: 'Sites, stack tokens, hover card', tag: 'R',
    setup: { scenario: 'artefacts-ce', options: { artefactEffects: true }, stop: { step: 'markers' } },
    steps: ['Hover Burgundy, Normandy, Castile and the Western Mediterranean.', 'Hover your own stack, then another empire’s.'],
    expected: ['At most a site + stack tokens per area (ring = city, star = capital, diamond = artefact).', 'Token = top counter, layers, height number from 2, gold pips for leaders.', 'Own stacks fan open on hover.'],
  },
  {
    id: 'A6', section: 'Table', title: 'Hidden stacks (hidden information)', tag: 'E', rules: '16 mm counters',
    setup: { ...romansMove, hidden: true },
    steps: ['Viewer: Romans’ player. Plan a move of 2 units from Rome into Cisalpine’s stack and submit.', 'Switch “View as” to the Celts’ player.', 'Hover the Roman stacks, read the log and the hover card.'],
    expected: ['The Celts see only each Roman stack’s top counter and height.', 'The top counter is the last unit to arrive.', 'The log never names the hidden units.', 'Real check: repeat in a Live room with two browsers (network responses).'],
  },
  {
    id: 'A7', section: 'Table', title: 'Empire shapes on the Political map', tag: 'E',
    setup: { scenario: 'endgame-ce', stop: { step: 'markers' }, arrange: paintShapes },
    steps: ['Switch the map to Political.', 'Look at each empire: Soviet Union (big, from Muscovy, plus Hungary as an enclave), United States (one thin line Chile → Mexico), Modern Chinese (a horseshoe round the Black Sea, Thracia → Caucasus), Germans (a ring round Hungary: Poland, Pripet Marshes, Ukraine, Dacia, Austria; plus the Cape, Papua and Honshu).', 'Zoom far out, then close in on each piece; pan to the map edges.', 'Hover a few areas of each empire.'],
    expected: ['Every separate piece carries its empire’s name; the big empire has one label, not one per area.', 'Labels sit on their own land: not over the Black Sea, not over Hungary (the hole), not off the map.', 'The thin US line and the rings stay readable (label fits or follows the shape); one-area pieces get a small label.', 'Hungary shows Soviet colour and its own label inside the German ring.', 'Labels scale or fade sensibly with zoom; homelands (each first area) hatched.'],
  },
  {
    id: 'A8', section: 'Table', title: 'Scroll the hand with the mouse wheel', tag: 'E',
    setup: { scenario: 'opening-ce', stop: { step: 'markers' } },
    steps: ['Narrow the window (or widen the docks) until the hand tray shows its ‹ › buttons.', 'Over the hand, turn the mouse wheel down, then up.', 'Shift + wheel, and a trackpad sideways swipe, over the hand.', 'Turn the wheel over the map beside the hand.'],
    expected: ['Wheel down moves to later cards, up to earlier ones; the ‹ › buttons follow.', 'At either end the wheel does nothing else (no map zoom, no page scroll).', 'Sideways swipes still scroll the hand as before.', 'Over the map the wheel still zooms.'],
  },
  // B. Markers
  {
    id: 'B1', section: 'Markers', title: 'Place, lock in, flip in order', tag: 'R', rules: '02.002',
    setup: { scenario: 'opening-ce', players: 3, stop: { step: 'markers' } },
    steps: ['Each player: place a marker in front of them, try Lock in before choosing, then choose and lock in.', 'Watch the action track.'],
    expected: ['Lock in is disabled with a red reason until every marker has a face.', 'Status row shows who is still placing.', 'Only players with a Start (or Wild) marker are asked “Start: act now?”.'],
  },
  {
    id: 'B2', section: 'Markers', title: 'Markers in front of you vs. the empire limit', tag: 'E', rules: '01.002 01.003',
    setup: { scenario: 'production-trade-ce', players: 2, stop: { step: 'markers' } },
    steps: ['Add “+ Marker in front of you” until the button goes.', 'Remove one with ✕.'],
    expected: ['No more loose markers than allowed (max empires = empires ÷ players, rounded up).', 'At the maximum number of empires, none at all.'],
  },
  {
    id: 'B4', section: 'Markers', title: 'Wild marker', tag: 'E', rules: 'AMBIG-14',
    setup: { scenario: 'production-trade-ce', markers: [{ empire: 'Pharaonic Egyptians', face: 'wild' }], stop: { step: 'flip', action: 'production', empire: 'Pharaonic Egyptians' } },
    steps: ['Flip the Wild for Production.'],
    expected: ['It acts as Production; the empire card says “used as Production”.'],
  },
  {
    id: 'B5', section: 'Markers', title: 'Undo markers', tag: 'E',
    setup: { scenario: 'conflict-ce', stop: { step: 'markers' } },
    steps: ['First player: lock in markers.', 'Undo (top bar).'],
    expected: ['The panel reopens with the faces chosen; change one and lock in again.', 'Nobody else’s markers change.'],
  },
  // C. Start empire
  {
    id: 'C1', section: 'Start empire', title: 'Start an ordinary empire', tag: 'R', rules: '03.002-03.007',
    setup: { scenario: 'opening-ce', markers: [{ seat: 0, face: 'start' }], stop: { step: 'flip', action: 'start', seat: 0 } },
    steps: ['Flip and act.', 'Pick the Pharaonic Egyptians in the hand tray; pick a counter set; Start.'],
    expected: ['Only cards that can start now are offered, with “enters at level N”.', 'Free counter sets only, your dedicated colour first.', 'The set-up build opens.'],
  },
  {
    id: 'C2', section: 'Start empire', title: 'Set-up build as a plan', tag: 'R', rules: '03.011 04.027',
    setup: {
      scenario: 'opening-ce', markers: [{ seat: 0, face: 'start' }], stop: { step: 'flip', action: 'start', seat: 0 },
      then: (s, k) => {
        let t = k.act(s, { type: 'FLIP', markerId: s.game.markers.find((m) => m.owner === s.turnOrder[0] && !m.empireId && !m.flipped)!.id })
        if (t.game.step.kind === 'preAction') t = k.act(t, { type: 'PRE_ACTION', power: 'none' })
        const set = 'red-light'
        return k.act(t, { type: 'START_EMPIRE', cardId: 1001, counterSet: Object.values(t.game.empires).length ? set : set })
      },
    },
    steps: ['Click Egypt: plan 3 units, drop one with ✕, add a fort and the named leader if offered.', 'Watch the treasury; Finish the set-up build.', 'Place the capital; then move the starting units (or End manoeuvre).'],
    expected: ['Nothing is sent before Finish; treasury shows “after”.', 'Unaffordable or over-limit choices aren’t offered; full areas are struck through.', 'One log entry for the whole build; then the capital question; then the free manoeuvre (03.021).'],
  },
  {
    id: 'C4', section: 'Start empire', title: 'Barbarians', tag: 'E', rules: '13.009 13.020 08.042',
    setup: {
      scenario: 'opening-ce', markers: [{ seat: 0, face: 'start' }], stop: { step: 'flip', action: 'start', seat: 0 },
      then: (s, k) => {
        let t = k.act(s, { type: 'FLIP', markerId: s.game.markers.find((m) => m.owner === s.turnOrder[0] && !m.empireId && !m.flipped)!.id })
        if (t.game.step.kind === 'preAction') t = k.act(t, { type: 'PRE_ACTION', power: 'none' })
        return k.act(t, { type: 'START_EMPIRE', cardId: 1014, counterSet: 'red-light' })
      },
    },
    steps: ['Build the Celts, Gauls and finish; place the “capital”.'],
    expected: ['Log: the Celts, Gauls are Barbarians: no capital; their homeland is …', 'No fort is offered.'],
  },
  {
    id: 'C7', section: 'Start empire', title: 'Undo the set-up build', tag: 'E',
    setup: {
      scenario: 'opening-ce', markers: [{ seat: 0, face: 'start' }], stop: { step: 'flip', action: 'start', seat: 0 },
      then: (s, k) => {
        let t = k.act(s, { type: 'FLIP', markerId: s.game.markers.find((m) => m.owner === s.turnOrder[0] && !m.empireId && !m.flipped)!.id })
        if (t.game.step.kind === 'preAction') t = k.act(t, { type: 'PRE_ACTION', power: 'none' })
        return k.act(t, { type: 'START_EMPIRE', cardId: 1001, counterSet: 'red-light' })
      },
    },
    steps: ['Plan and finish a build.', 'Undo.', 'Clear, plan again, finish.'],
    expected: ['The plan reopens with a “restored” note and the same parts.', 'One new log entry after finishing again.'],
  },
  // D. Production
  {
    id: 'D1', section: 'Production', title: 'Income, upkeep, build plan', tag: 'R', rules: '04.016 04.026 04.027',
    setup: { scenario: 'production-trade-ce', markers: [{ empire: 'Pharaonic Egyptians', face: 'production' }], stop: { step: 'flip', action: 'production', empire: 'Pharaonic Egyptians' } },
    steps: ['Flip and act.', 'Read the Upkeep box.', 'Plan builds in Egypt and Nubia; Finish building.'],
    expected: ['Income +$N from k areas; upkeep −$1 per unit.', 'Per-area limits and “n left” badges; ships only in coastal land/sea, not ocean.', 'One log entry with prices and treasury after.'],
  },
  {
    id: 'D2', section: 'Production', title: 'Elite marker', tag: 'R', rules: '04.030',
    setup: { scenario: 'conflict-ce', markers: [{ empire: 'Romans', face: 'production' }], stop: { step: 'flip', action: 'production', empire: 'Romans' } },
    steps: ['Flip and act; Add an elite; look for a second.'],
    expected: ['Cost = max(3, units on the map not with a Tactician).', 'Only one per Production (max 3 per empire).'],
  },
  {
    id: 'D3', section: 'Production', title: 'Upkeep the treasury can’t pay', tag: 'E', rules: '04.016-04.018',
    setup: {
      scenario: 'conflict-ce', markers: [{ empire: 'Romans', face: 'production' }], stop: { step: 'flip', action: 'production', empire: 'Romans' },
      arrange: (g) => {
        const e = Object.values(g.empires).find((x) => x.name === 'Romans')!
        e.money = 0
        addUnits(g, 'Romans', 'rome', 'sword', 6)
        addUnits(g, 'Romans', 'cisalpine', 'spear', 6)
      },
    },
    steps: ['Flip and act.', 'Read “$X still short”; click unit chips to leave them unpaid.', 'Try leaving more than needed.', 'Settle, build with what’s left, finish.'],
    expected: ['Finish disabled while short.', 'Unpaid units leave the preview; their land areas show disorder.', 'Too many: “You can afford to maintain more of those units; you must”.', 'Undo reopens with the same unpaid units and builds.'],
  },
  {
    id: 'D4', section: 'Production', title: 'Production with neutral kingdoms on', tag: 'E', rules: '04.018',
    setup: { ...{ scenario: 'conflict-ce', options: { neutralKingdoms: true } }, markers: [{ empire: 'Romans', face: 'production' }], stop: { step: 'flip', action: 'production', empire: 'Romans' },
      arrange: (g) => {
        Object.values(g.empires).find((x) => x.name === 'Romans')!.money = 0
        addUnits(g, 'Romans', 'rome', 'sword', 8)
      } },
    steps: ['Leave every unit in Cisalpine unpaid.'],
    expected: ['Cisalpine becomes a neutral kingdom.'],
  },
  // E. Trade
  {
    id: 'E1', section: 'Trade', title: 'Trade with an empire in range', tag: 'R', rules: '05.001 05.012',
    setup: { scenario: 'production-trade-ce', markers: [{ empire: 'Sumerians', face: 'trade' }], stop: { step: 'flip', action: 'trade', empire: 'Sumerians' } },
    steps: ['Flip and act; pick a partner (Range mode shows who is in range).', 'Both sides: lay a card, take it back, play face-down.', 'Settle: levels, gift.'],
    expected: ['No “distant lands” while an empire is in range.', 'The other card stays face-down until both are played.', 'Only accepted level counts are offered; cards swap.'],
  },
  {
    id: 'E2', section: 'Trade', title: 'Distant lands', tag: 'E', rules: '05.001',
    setup: { scenario: 'production-trade-ce', markers: [{ empire: 'Shang (Yin)', face: 'trade' }], stop: { step: 'flip', action: 'trade', empire: 'Shang (Yin)' } },
    steps: ['Flip and act; trade with Distant lands if offered.'],
    expected: ['Offered only when no empire is in range; you discard yours and keep the deck’s card.'],
  },
  {
    id: 'E2b', section: 'Trade', title: 'Trade with an empty hand', tag: 'E', rules: '05.006',
    setup: { scenario: 'production-trade-ce', markers: [{ empire: 'Sumerians', face: 'trade' }], stop: { step: 'flip', action: 'trade', empire: 'Sumerians' }, arrange: (g) => { g.players[Object.values(g.empires).find((e) => e.name === 'Sumerians')!.owner].hand = [] } },
    steps: ['Flip and act; trade with anyone.'],
    expected: ['The top card of the deck is played for you.'],
  },
  {
    id: 'E3', section: 'Trade', title: 'Scientist and Renaissance', tag: 'E', rules: '05.009 05.027',
    setup: { scenario: 'artefacts-ce', options: { artefactEffects: true }, markers: [{ empire: 'French', face: 'trade' }], stop: { step: 'flip', action: 'trade', empire: 'French' } },
    steps: ['Flip and act; trade and win.'],
    expected: ['With a Scientist the winner draws and chooses the card to keep.', 'Renaissance lets a second card be played from hand.'],
  },
  {
    id: 'E4', section: 'Trade', title: 'Secret trade card (hidden information)', tag: 'E',
    setup: { scenario: 'production-trade-ce', hidden: true, markers: [{ empire: 'Sumerians', face: 'trade' }], stop: { step: 'flip', action: 'trade', empire: 'Sumerians' } },
    steps: ['Lay and play a card as one side.', 'View as the other side before they play.'],
    expected: ['The other side never sees the card before both are played (table, hover, log).'],
  },
  // F. Manoeuvre
  {
    id: 'F1', section: 'Manoeuvre', title: 'Plan several moves, submit once', tag: 'R',
    setup: romansMove,
    steps: ['Cisalpine → pick 2 units → a lit area.', 'Rome → 1 unit → Cisalpine.', 'Read “What this will do”; drop move 1; re-add; Submit.'],
    expected: ['An arrow per move; the map previews the result.', 'Red arrow + “conflict” for a move among other units.', 'One MOVES log entry.'],
  },
  {
    id: 'F2', section: 'Manoeuvre', title: 'Redirect and drag an arrow', tag: 'R',
    setup: romansMove,
    steps: ['Plan a move; click its arrow and send the units elsewhere.', 'Drag an arrow head to another area.', 'Send back; Cancel pick; Clear all.'],
    expected: ['Redirecting replaces the move (no chained double move).', 'Illegal drops are refused with a message.'],
  },
  {
    id: 'F3', section: 'Manoeuvre', title: 'Must leave a unit', tag: 'E', rules: '06.021',
    setup: romansMove,
    steps: ['Try to move every unit out of Rome.'],
    expected: ['“Leave at least one unit in Rome (06.021)”.'],
  },
  {
    id: 'F4', section: 'Manoeuvre', title: 'River crossing and the Strategist pass', tag: 'E', rules: '06.002 06.023 06.074',
    setup: { scenario: 'conflict-ce', markers: [{ empire: 'Celts, Gauls', face: 'manoeuvre' }], stop: { step: 'move', empire: 'Celts, Gauls' } },
    steps: ['Move Alps → Austria (river) and Alps → Cisalpine (attack).', 'Fight; then look for the Strategist’s second pass.'],
    expected: ['Costs follow the Terrain chart; the crossing shows in the battle header.', 'After the conflicts a second pass for units stacked with the Strategist only.'],
  },
  {
    id: 'F4b', section: 'Manoeuvre', title: 'Crossing arrow', tag: 'E', rules: '06.022',
    setup: { scenario: 'conflict-ce', markers: [{ empire: 'Macedonians', face: 'manoeuvre' }], stop: { step: 'move', empire: 'Macedonians' } },
    steps: ['Attack Asia Minor (Hittites) from Thracia across the Bosporus arrow.', 'Win the battle.'],
    expected: ['Arrow crossing allowed (blocked only by other ships in its sea).', 'The crossing shows in the battle header (06.022/06.038).'],
  },
  {
    id: 'F5', section: 'Manoeuvre', title: 'Ships and transport', tag: 'E', rules: '06.010 06.014 06.015 13.010',
    setup: {
      scenario: 'production-trade-ce', markers: [{ empire: 'Phoenicians', face: 'manoeuvre' }], stop: { step: 'move', empire: 'Phoenicians' },
      // A ship carries units that start the move in its area: the galley waits in Syria's port, with spears to spare (06.021 keeps one at home).
      arrange: (g) => {
        for (const u of Object.values(g.units)) if (u.type === 'galley' && u.area === 'easternMediterranean') u.area = 'syria'
        addUnits(g, 'Phoenicians', 'syria', 'spear', 2)
      },
    },
    steps: ['In Syria pick the galley and one spear, sail into the Eastern Mediterranean and land in Egypt or Cyprus; try the galley with two spears; try moving the landed spear again.', 'End the galley away from a friendly coast.'],
    expected: ['One land unit per ship; landed units can’t move again.', 'Galleys never enter oceans; lost at the end of the action away from friendly coast.'],
  },
  {
    id: 'F7', section: 'Manoeuvre', title: 'Remove disorder', tag: 'R', rules: '06.029-06.031',
    setup: { ...romansMove, arrange: (g) => { g.areas.cisalpine.disordered = true } },
    steps: ['Select Cisalpine with no moves planned → Remove disorder in Cisalpine.'],
    expected: ['Offered only for areas held when the Manoeuvre began and with enough units; one unit (the weakest) is removed.'],
  },
  {
    id: 'F9', section: 'Manoeuvre', title: 'Undo a manoeuvre', tag: 'E',
    setup: romansMove,
    steps: ['Submit 3 moves; Undo; change one; submit.'],
    expected: ['The planner reopens with the 3 arrows; one new log entry; conflicts of the undone plan gone.'],
  },
  // G. Conflict
  {
    id: 'G1', section: 'Conflict', title: 'A normal battle', tag: 'R', rules: '06.033-06.044',
    setup: { ...romansMove, then: attack('cisalpine', 'alps', 'Romans') },
    steps: ['Open the battle board (Orders).', 'Each side: answer the retreat offer, pick a card, click shields (held back → front → support), commit.', 'Repeat rounds; Minimise (Esc) and back.'],
    expected: ['Your card visible, the other face-down until both commit.', 'Live total with modifiers; losses weakest first; each round in the Combat tab.'],
  },
  {
    id: 'G2', section: 'Conflict', title: 'Front line rules', tag: 'E', rules: '06.034 06.036 AMBIG-6',
    setup: { ...romansMove, then: attack('cisalpine', 'alps', 'Romans') },
    steps: ['Commit 3 with 1 in front; then 3 in front; then leave the front untouched.'],
    expected: ['Wrong sizes: “Put half the committed units, rounded up, in the front line: 2 of 3”.', 'Untouched: the engine’s best front.', 'Committing none is refused.'],
  },
  {
    id: 'G3', section: 'Conflict', title: 'Tactician redraw', tag: 'E', rules: '06.033',
    setup: { ...romansMove, then: attack('cisalpine', 'alps', 'Romans') },
    steps: ['As the Romans, pick a card; use the Tactician’s redraw.'],
    expected: ['“Your Tactician may pick the card again” once per round, before committing.'],
  },
  {
    id: 'G4', section: 'Conflict', title: 'Retreat', tag: 'R', rules: '06.046',
    setup: { ...romansMove, then: attack('cisalpine', 'alps', 'Romans') },
    steps: ['As the Celts at the retreat offer: choose destinations per unit kind → Retreat.', 'Undo; this time Stand and fight.'],
    expected: ['Lit areas: adjacent, yours, no other empire’s units.', '“nowhere to go: lost if you retreat” where it applies.', 'Undo reopens the retreat plan.'],
  },
  {
    id: 'G5', section: 'Conflict', title: 'Attacking a fort', tag: 'E', rules: '06.051 06.061',
    setup: { ...romansMove, arrange: (g) => { g.areas.alps.fort = true }, then: attack('cisalpine', 'alps', 'Romans') },
    steps: ['Fight the battle in the Alps.'],
    expected: ['Fort bonus for the defender in the header; the fort goes if the Alps fall.'],
  },
  {
    id: 'G6', section: 'Conflict', title: 'Quick conflict', tag: 'E', rules: '06.048',
    setup: { ...romansMove, options: { quickConflict: true }, then: attack('cisalpine', 'alps', 'Romans') },
    steps: ['Fight the battle.'],
    expected: ['One round, committed vs. reserves.'],
  },
  {
    id: 'G7', section: 'Conflict', title: 'Attack a neutral kingdom', tag: 'E', rules: '06.050',
    setup: {
      ...romansMove, options: { neutralKingdoms: true },
      arrange: (g) => {
        for (let i = 0; i < 2; i++) g.units[`pt-k${i}`] = { id: `pt-k${i}`, empireId: 'kingdom', type: 'spear', set: 'kingdom', area: 'gaul', mp: 0 }
        g.areas.gaul.heldBy = 'kingdom'
      },
      then: attack('cisalpine', 'gaul', 'Romans'),
    },
    steps: ['Watch who is asked to run the kingdom’s side.'],
    expected: ['The nearest other player defends the kingdom; the board says who decides.'],
  },
  {
    id: 'G8', section: 'Conflict', title: 'Two conflicts, chosen order', tag: 'E',
    setup: {
      ...romansMove,
      arrange: (g) => {
        addUnits(g, 'Celts, Gauls', 'gaul', 'spear', 1)
        g.areas.gaul.heldBy = Object.values(g.empires).find((e) => e.name === 'Celts, Gauls')!.id
      },
    },
    steps: ['Plan moves from Cisalpine into the Alps and into Gaul; submit.', 'Choose the order.'],
    expected: ['Red outlines; you choose which first; the Manoeuvre continues after.'],
  },
  {
    id: 'G9', section: 'Conflict', title: 'A lone last unit commits itself', tag: 'E', rules: '06.034 AMBIG-35',
    setup: {
      ...romansMove, options: { neutralKingdoms: true },
      arrange: (g) => {
        g.units['pt-k0'] = { id: 'pt-k0', empireId: 'kingdom', type: 'spear', set: 'kingdom', area: 'gaul', mp: 0 }
        g.areas.gaul.heldBy = 'kingdom'
      },
      then: attack('cisalpine', 'gaul', 'Romans'),
    },
    steps: ['Fight the battle in Gaul: the kingdom has one spear. Answer the retreat offers and pick the cards.', 'As the Romans, commit some units.'],
    expected: ['The kingdom’s side is never asked to commit: once the cards are picked the log says “The kingdom commits its only unit left, a Spear, in Gaul (committed automatically)”, and the round is fought as soon as the Romans commit.', 'A side with a Tactician in the area, or another commit choice (Kamikaze, Reinforcements, a Pirate prize), is still asked. Games started before rules version 23 still ask.'],
  },
  {
    id: 'G10', section: 'Conflict', title: 'Kamikaze in a quick conflict', tag: 'E', rules: '06.048 AMBIG-37',
    setup: { ...romansMove, options: { quickConflict: true }, arrange: (g) => give(g, 0, [150]), then: attack('cisalpine', 'alps', 'Romans') },
    steps: ['The Romans’ player holds Kamikaze (c150): play it on the Romans before the round.', 'As the Romans, tick the kamikaze choice and commit all but one unit; the Celts commit.'],
    expected: ['Every Roman unit committed is lost, also when the Romans win; the log says “The Romans kamikazes are lost (…)”. Games started before rules version 25 lose only the quick conflict’s usual half.'],
  },
  // H. Civilise
  {
    id: 'H1', section: 'Civilise', title: 'A full Civilise plan', tag: 'R', rules: '08.001-08.049',
    setup: { scenario: 'artefacts-ce', options: { artefactEffects: true }, markers: [{ empire: 'French', face: 'civilise' }], stop: { step: 'flip', action: 'civilise', empire: 'French' } },
    steps: ['Flip and act.', 'Add parts in mixed order: an artefact, urbanise, modernise; drop one with ✕; send.'],
    expected: ['Parts listed in rulebook order whatever the click order.', 'Refused options faded with the reason; the map previews the plan.', 'One CIVILISE log entry; Undo reopens the plan.'],
  },
  {
    id: 'H3', section: 'Civilise', title: 'Draw a leader', tag: 'R', rules: '08.025-08.028',
    setup: { scenario: 'artefacts-ce', options: { artefactEffects: true }, markers: [{ empire: 'Ming', face: 'civilise' }], stop: { step: 'flip', action: 'civilise', empire: 'Ming' } },
    steps: ['Plan a part, then Draw a leader.', 'Keep it in an area with units, or return it.'],
    expected: ['The plan so far is sent with the draw; “no leader” must be returned; draws limited by the Leader number.'],
  },
  {
    id: 'H4', section: 'Civilise', title: 'Urbanise and Barbarians', tag: 'E', rules: '08.042-08.046',
    setup: { scenario: 'artefacts-ce', options: { artefactEffects: true }, markers: [{ empire: 'Spanish', face: 'civilise' }], stop: { step: 'flip', action: 'civilise', empire: 'Spanish' }, arrange: (g) => { g.areas.aragon.disordered = true } },
    steps: ['Urbanise: try Aragon (disordered), Castile.'],
    expected: ['2 fertile areas or 1 other land area; no city in a disordered area; no growth beyond the age’s limit.'],
  },
  {
    id: 'H6', section: 'Civilise', title: 'Civilise marker not on an empire', tag: 'E', rules: '02.003',
    setup: { scenario: 'opening-ce', markers: [{ seat: 0, face: 'civilise' }], stop: { step: 'flip', action: 'civilise', seat: 0 } },
    steps: ['Flip and act.'],
    expected: ['“This marker isn’t on an empire: cards only.”'],
  },
  // I. Destiny
  {
    id: 'I1', section: 'Destiny', title: 'Discard and draw', tag: 'R',
    setup: { scenario: 'opening-ce', markers: [{ seat: 0, face: 'destiny' }], stop: { step: 'flip', action: 'destiny', seat: 0 } },
    steps: ['Flip and act; pick 2 cards in the tray; Discard 2 and draw.', 'If over the limit, discard down.'],
    expected: ['Button counts the picked cards; you must reach the limit exactly.'],
  },
  // J. Deus Vult
  {
    id: 'J1', section: 'Deus Vult', title: 'Temples', tag: 'R', rules: '08.047',
    // Asia Minor's temple taken away, so there is somewhere to build one.
    setup: { scenario: 'deus-vult-ce', markers: [{ empire: 'Byzantines', face: 'civilise' }], stop: { step: 'flip', action: 'civilise', empire: 'Byzantines' }, arrange: (g) => { g.areas.asiaMinor.temple = null } },
    steps: ['Flip and act; build a temple (pick the religion, then the area: each area shows what it adds to the score); try a second (Religious leader in Thracia); destroy one.'],
    expected: ['One per area; one per Civilise, two with a Religious leader elsewhere; only your land areas.'],
  },
  {
    id: 'J3', section: 'Deus Vult', title: 'Heresy vote', tag: 'E', rules: '02.013',
    setup: { scenario: 'deus-vult-ce', markers: [{ empire: 'Byzantines', face: 'manoeuvre' }], stop: { step: 'heresyVote' }, arrange: (g) => { Object.values(g.empires).find((e) => e.name === 'Franks')!.heresy = true } },
    steps: ['Propose how the faithful lose the levels (or remove the Heresy with the Religious leader).', 'Each Christian player votes.'],
    expected: ['Proposal must add up; only that religion votes; result applied; the Manoeuvre is replaced.', 'Undo reopens the proposal prefilled.'],
  },
  {
    id: 'J4', section: 'Deus Vult', title: 'Powers before an action', tag: 'E',
    setup: { scenario: 'deus-vult-ce', markers: [{ empire: 'Byzantines', face: 'manoeuvre' }], stop: { step: 'flip', action: 'manoeuvre', empire: 'Byzantines' } },
    steps: ['Flip and act.', 'Use a power first? Pick Christianity: convert or disorder, then a target; or Go on.'],
    expected: ['Only powers this empire has are listed; each target is a button (and lit on the map).'],
  },
  // K. Harvest and end
  {
    id: 'K1', section: 'Harvest & end', title: 'Buying glory', tag: 'R', rules: '11.001-11.016',
    setup: { scenario: 'endgame-ce', stop: { step: 'buyGlory' } },
    steps: ['Read the harvest lines in the log; buy glory for one empire.'],
    expected: ['Price per empire; can’t overspend; ties by Philosophers, then seat order.'],
  },
  {
    id: 'K2', section: 'Harvest & end', title: 'Hocking', tag: 'E', rules: '11.019',
    setup: { scenario: 'endgame-ce', stop: { step: 'hocking' } },
    steps: ['Sell glory.'],
    expected: ['$5 each, at most one per undisordered city.'],
  },
  {
    id: 'K3', section: 'Harvest & end', title: 'Game end and ranking', tag: 'R', rules: '00.013',
    setup: { scenario: 'endgame-ce', options: { endAfterTurn: 1 }, stop: { step: 'buyGlory' } },
    steps: ['Finish the turn.'],
    expected: ['“The game is over” with the reason and the ranking.'],
  },
  // Real room only
  {
    id: 'L2', section: 'Real room', title: 'Undo across players', tag: 'E', room: true,
    steps: ['Hotseat room: A submits, B acts, A presses Undo.'],
    expected: ['The platform’s undo rules apply; never A’s plan restored while B’s later action stays.'],
  },
  {
    id: 'L4', section: 'Real room', title: 'Double click on a slow server', tag: 'E', room: true,
    steps: ['Click Finish building or Submit twice quickly.'],
    expected: ['Buttons disable while sending; one log entry.'],
  },
  {
    id: 'M1', section: 'Real room', title: 'CE map game start', tag: 'R', room: true,
    steps: ['Create a room with the CE world map.'],
    expected: ['CE start areas lit; islands visible and clickable; rivers along borders.'],
  },
  {
    id: 'M2', section: 'Real room', title: 'Scenario after choosing the CE map', tag: 'E', room: true,
    steps: ['Options: CE map first, then a scenario; start.'],
    expected: ['Scenario on the sample map with its empires. Missing empires = bug (deck stays CE).'],
  },
  // N. Chronicle
  {
    id: 'N1', section: 'Chronicle', title: 'One chapter brief that carries the reference as it grows', tag: 'R', room: true,
    steps: ['Hotseat room, 3 players, endAfterTurn 4: before any chapter, Or write the chapter in one pass (Copy chapter brief when nothing is waiting); paste it in an editor.', 'Post a chapter (N2), play into a new area, write a note, move a stack and Undo it; copy it again.', 'Click the links: Starting a new Claude chat? Copy the brief with the whole reference so far; Copy full pack.'],
    expected: ['One main button; its token estimate shows after copying.', 'First brief: Reference = The reference so far (guide plus only the cards, units, leaders, artefacts and areas in play — no card in a hand). Second: New reference since the last chapter plus a line listing earlier entries by id; it says to ask for anything else by id.', 'The new-chat link copies the brief with the whole reference so far; Copy full pack copies every card and area.', 'Then, in order: How to reply, notebook, story so far, last chapters, earlier scenes, What happened since, the full record (jsonl), notes, moves taken back, table talk, world now, ids in play. Copying twice gives the same text.'],
  },
  {
    id: 'N2', section: 'Chronicle', title: 'Paste a JSON chapter', tag: 'R',
    setup: { scenario: 'opening-ce', stop: { step: 'markers' } },
    steps: ['Chronicle tab: paste a reply with a ```json block (title, summary, two segments with anchor, entities and text, notebook).', 'Add chapter.'],
    expected: ['The tab counts the scenes, notes the summary and that the notebook will be replaced.', 'The chapter shows the scenes’ text (datelines in italics); the notebook is the reply’s.'],
  },
  {
    id: 'N3', section: 'Chronicle', title: 'Free text, bare JSON, and a reply that really is broken', tag: 'E',
    setup: { scenario: 'opening-ce', stop: { step: 'markers' } },
    steps: ['Paste “# A Title”, prose, a line “## Notebook” and a notebook; post it.', 'Paste a JSON chapter with no ``` fence.', 'Paste one whose JSON is cut short, then one whose segments are all empty.'],
    expected: ['The first posts as before: title, text, notebook replaced.', 'The bare JSON reads like a fenced one.', 'The broken ones show a red “Can’t add this yet” naming the line and column (or “has no scenes”); Add chapter stays off. A refused post says so in red and keeps the paste.'],
  },
  {
    id: 'N4', section: 'Chronicle', title: 'Entity tags: game ids checked, invented ids registered by use', tag: 'E',
    setup: { scenario: 'opening-ce', stop: { step: 'markers' } },
    steps: ['Paste a JSON chapter whose scene tags an empire and area:rome, a char: linked in the text as [Name](char:slug), a thread: named only by a notebook bullet (“**The Three Dawns**” for thread:the-three-dawns), a motif:, plus empire:nope and a char:ghost named nowhere.'],
    expected: ['Warnings: Unknown entity ids: empire:nope; No name anywhere for char:ghost.', 'The linked and notebook-named ids are not reported; motif: is stored as thread:.', 'The chapter still posts.'],
  },
  {
    id: 'N5', section: 'Chronicle', title: 'Follow a person, place or thing', tag: 'R', room: true,
    steps: ['Post two JSON chapters (N2) whose scenes tag the same leader, empire and area, and link a name as [Name](leader:l…).', 'Click a linked name in a scene, then a chip under a scene; use ← and →.'],
    expected: ['A follow page: name, kind and id, notebook lines, Also called, then a game-order timeline of its scenes (turn, age, dateline, chapter) with un-narrated events greyed between.', 'Appears with lists the entities most often with it, with counts, each opening its page.', '← / → step through the pages; Chapters returns. Works in the map table and the tabbed view.'],
  },
  {
    id: 'N6', section: 'Chronicle', title: 'A notebook edit reaches the next brief', tag: 'R', room: true,
    steps: ['Chronicle notebook → Edit notebook; add a table preference; save.', 'Copy the brief.'],
    expected: ['The log says the notebook was updated; the brief’s notebook is the edited text.'],
  },
  {
    id: 'N7', section: 'Chronicle', title: 'Private notes', tag: 'E', room: true,
    steps: ['Live room, private notes on, 2 browsers: A writes a private note, B a public one; each copies the brief.', 'Play to the end (K3); copy again.'],
    expected: ['During the game B’s brief has no trace of A’s private note text (rulers’ notes or record); A’s own brief has it, marked [private].', 'After the end every brief includes all notes.'],
  },
  {
    id: 'N8', section: 'Chronicle', title: 'Undone moves in the brief', tag: 'E', room: true,
    steps: ['Move a stack, Undo it, move it elsewhere; copy the brief.'],
    expected: ['Moves taken back names the first move; in the record its line has "takenBack":true and what it changed, then the move that stood.'],
  },
  {
    id: 'N9', section: 'Chronicle', title: 'Threads as entities', tag: 'R', room: true,
    steps: ['Post a chapter whose scenes tag a thread: listed in the notebook with its id, one named only by a notebook bullet **Name**, and a motif:; open each from a scene chip.'],
    expected: ['No warnings; each has a follow page named from its link or notebook line, kind Story thread, scenes in game order; motif: shows as thread:.'],
  },
  {
    id: 'N10', section: 'Chronicle', title: 'The index and its search', tag: 'R', room: true,
    steps: ['Index: click each group (People, Empires, Places, Items, Threads, Players).', 'Search part of a name, then part of an id (area:).'],
    expected: ['Each group shows its count and lists entities by scene count, most first; invented characters are under People.', 'Search matches any entity by name or id, scenes or not; each result opens its page; ← returns to the index.'],
  },
  {
    id: 'N11', section: 'Chronicle', title: 'Tell it as one story', tag: 'R', room: true,
    steps: ['On the page of an entity with scenes in two chapters: Tell it as one story; give the brief to Claude; paste the reply (# Title, then the account); Keep this retelling.'],
    expected: ['The brief: guide, notebook entry, all its scenes in game order, its events, reference, one Markdown account that contradicts nothing.', 'The retelling shows above the timeline with live links; the log says it was kept; the board is unchanged; Undo removes it.'],
  },
  {
    id: 'N12', section: 'Chronicle', title: 'Out of date, and the update', tag: 'R', room: true,
    steps: ['After N11, post a chapter with a new scene about the same entity; open its page; Update the retelling; paste the reply; keep it.'],
    expected: ['The retelling is marked out of date: 1 newer scene(s).', 'The update brief carries the previous retelling and only the new scene; once kept, the mark is gone.'],
  },
  {
    id: 'N13', section: 'Chronicle', title: 'Two passes: the annals, then the story', tag: 'R', room: true,
    steps: ['Copy annals brief (1 of 2); give it to Claude; paste its JSON reply (entries, ledger) in the chapter box; Add annals.', 'Copy story brief (2 of 2); paste the chapter; Add chapter.', 'Once more with: Starting a new Claude chat? Copy the story brief with the guide and the story so far.'],
    expected: ['The annals brief carries one round’s record and asks only for annals, readable without knowing the game; game words or a missed event are refused with a fix request.', 'Added annals show on the Annals page; the annals button moves on to the next round.', 'The story brief has the annals, ledger, notebook, identities and rulers’ notes, and no game record, battles, table talk or world.', 'The chapter covers to the annals’ last event and opens them under its title; Copy story brief goes away; Undo removes annals or chapter.'],
  },
  {
    id: 'N14', section: 'Chronicle', title: 'The full annals brief, every unwritten turn at once', tag: 'R', room: true,
    steps: ['With two or more rounds not in the annals: Copy full annals brief (all N unwritten turns), on the Chronicle tab or the Annals page.', 'Give it to Claude; paste its JSON reply; Add annals.'],
    expected: ['The button shows only with more than one unwritten turn, and counts them.', 'The brief covers every event from the annals’ end to now and asks for each turn in order with its own year.', 'Add annals goes to the last event; afterwards the annals buttons go away. A one-round reply still adds just that round.'],
  },
  {
    id: 'N15', section: 'Chronicle', title: 'Write the annals: next action, next turn, all missing', tag: 'R', room: true,
    steps: ['Claude on, two or more rounds behind in the annals, on the Chronicle tab or the Annals page: Write next missing action; then Write next missing turn; then Write all missing (N turns); stay in the game.'],
    expected: ['While writing, one button shows Period P: framing the X’s action (k of n)… Stop; each action’s annals arrive one at a time.', 'Next missing action writes one action; next missing turn finishes that period; all missing goes on until up to date and the buttons go away.', 'Stop ends after the action in flight; any button carries on from there.'],
  },
  {
    id: 'N16', section: 'Chronicle', title: 'Chapters from the annals, write all, clear the chapters only', tag: 'R', room: true,
    steps: ['Claude and the automatic chronicle on: end a round.', 'Write all missing chapters (N turns); then Clear chapters only → Yes, clear the chapters; then Write all missing chapters again.', 'Paste an annals reply that says “raised 4,000 spearmen” for a city founded.'],
    expected: ['Annals first, then the chapter told from them; numbers only in battles, no fixed round thousands.', 'Write all writes missing annals first, then one chapter per round until caught up.', 'Clearing the chapters keeps the annals and the wiki and resets the notebook; Undo brings them back.', 'The pasted reply is flagged: numbers outside a battle.'],
  },
  // O. Card events (rules version 7: own moments only)
  {
    id: 'O1', section: 'Card events', title: 'Money events in Civilise', tag: 'R', rules: '08.002-08.006',
    setup: { scenario: 'production-trade-ce', markers: [{ empire: 'Pharaonic Egyptians', face: 'civilise' }], stop: { step: 'flip', action: 'civilise', empire: 'Pharaonic Egyptians' }, arrange: (g) => give(g, 0, [93, 144, 21, 14]) },
    steps: ['Flip and act. In the planner, Play an event: Gold Mine (c93) on the Egyptians.', 'Top Stocks! (c144) on the Phoenicians.', 'Inflation (c21): no target, one button.', 'Merchant Fleet (c14): hover the empire buttons.', 'Send the plan.'],
    expected: ['Each event joins the plan list (nothing sent yet); on sending, one log entry. Gold Mine: +30 (15 doubled in Civilise); the log names the card and the money.', 'Top Stocks! doubles the Phoenicians’ treasury.', 'Inflation halves every treasury, rounding .5 up.', 'Merchant Fleet offers only the Phoenicians (the only ships at sea): 5 per ship.'],
  },
  {
    id: 'O2', section: 'Card events', title: 'Disasters: pick a card less the leaders', tag: 'R', rules: '08.004',
    setup: { scenario: 'production-trade-ce', markers: [{ empire: 'Pharaonic Egyptians', face: 'civilise' }], stop: { step: 'flip', action: 'civilise', empire: 'Pharaonic Egyptians' }, arrange: (g) => give(g, 0, [101, 59, 26, 80]) },
    steps: ['Tsunami (c101): note which areas it offers, then play it on the Eastern Mediterranean.', 'Urban Riots (c59) on the Sumerians.', 'Equine Fever (c26) and Volcano (c80): look at the offered areas.'],
    expected: ['Tsunami offers only sea areas an empire holds; the galley is lost (min 1); the log shows the card picked.', 'Urban Riots offers only empires with a level 3+ city; Mesopotamia drops to 1 and is disordered.', 'Equine Fever only areas with cavalry (Hopeh); Volcano only held mountain areas (Nubia).'],
  },
  {
    id: 'O3', section: 'Card events', title: 'Chaos, Land Reforms, Vital Heir', tag: 'R', rules: '08.002',
    setup: { scenario: 'artefacts-ce', options: { artefactEffects: true }, markers: [{ empire: 'French', face: 'civilise' }], stop: { step: 'flip', action: 'civilise', empire: 'French' }, arrange: (g) => { give(g, 0, [68, 91, 2]); const fr = Object.values(g.empires).find((e) => e.name === 'French')!; fr.cardArtefacts.push('revolution'); g.areas.normandy.disordered = true } },
    steps: ['Chaos (c68): pick the area with the Ottoman artefact.', 'Land Reforms (c91) on the French: the second row of buttons.', 'Vital Heir (c2) on the French.'],
    expected: ['Chaos offers only areas with an on-map artefact; it is removed and its empire loses 1 progress level.', 'Land Reforms asks Discard Revolution or Remove all disorder (only those that apply); each works.', 'Every French city grows one level, up to one past what age 4 allows (Burgundy 5 → 7).'],
  },
  {
    id: 'O4', section: 'Card events', title: 'Glory events', tag: 'R', rules: '11.001',
    setup: { scenario: 'endgame-ce', markers: [{ empire: 'Germans', face: 'civilise' }], stop: { step: 'flip', action: 'civilise', empire: 'Germans' }, arrange: (g) => give(g, 0, [34, 151, 96]) },
    steps: ['Glorious Pity (c34) on the player with 55.', 'Alms for the Poor (c151).', 'The sun never sets (c96) on the United States.'],
    expected: ['55 → 57 (half the 3 to the next player, rounded up); on the leader (61) it is +1.', 'With fewer than 6 players each gives 2 to everyone below; the log lists every gift.', '1 glory per region (most specific: China, India, Europe, …) with a land area.'],
  },
  {
    id: 'O5', section: 'Card events', title: 'Heimat and Freikorps', tag: 'R',
    setup: { scenario: 'production-trade-ce', markers: [{ empire: 'Pharaonic Egyptians', face: 'civilise' }], stop: { step: 'flip', action: 'civilise', empire: 'Pharaonic Egyptians' }, arrange: (g) => give(g, 0, [157, 155]) },
    steps: ['Heimat (c157): look at the offered areas, play it on Nubia.', 'Freikorps (c155) on the Egyptians: pick a unit type.'],
    expected: ['Heimat offers only your own empires’ land areas; the homeland moves to Nubia.', 'Freikorps lists only land units the Egyptians may build; one goes into each undisordered city area (Egypt); +1 elite marker.'],
  },
  {
    id: 'O6', section: 'Card events', title: 'Production events', tag: 'R', rules: '04.001',
    setup: { scenario: 'production-trade-ce', markers: [{ empire: 'Pharaonic Egyptians', face: 'production' }], stop: { step: 'flip', action: 'production', empire: 'Pharaonic Egyptians' }, arrange: (g) => give(g, 0, [107, 58, 145, 97, 93]) },
    steps: ['Flip and act. Under the build plan: Play a Production event.', 'Brilliant Financier (c107), then Bumper Harvest (c58).', 'Patrie en Danger (c145) and Mass Mobilisation (c97), then plan builds.', 'Each event joins the build plan list; Finish sends it all as one entry.', 'Add a build, Finish, then (new Production) try Brilliant Financier after building.'],
    expected: ['Only the Egyptians are offered; Financier adds the income again; Bumper Harvest adds the land income without cities.', 'Unit prices halve; more than the city’s limit can be placed in Egypt.', 'Gold Mine (∞) is also offered here at 15 (not doubled).', 'One log entry for the whole Production.', 'Income events are refused once builds were sent: “before building anything”.'],
  },
  {
    id: 'O7', section: 'Card events', title: 'Start empire events', tag: 'R', rules: '03.001',
    setup: { scenario: 'opening-ce', markers: [{ seat: 0, face: 'start' }], stop: { step: 'flip', action: 'start', seat: 0 }, arrange: (g) => give(g, 0, [24, 95, 153, 3]) },
    steps: ['Flip. Time Ripple (c24) on yourself before choosing a card.', 'Start an empire; in its set-up build play Brilliant Birth (c95), then Prodigy (c153), then Mercenaries (c3).'],
    expected: ['After Time Ripple, cards one age outside their range turn green.', 'Brilliant Birth +2 levels; Prodigy is refused with no empire ahead (first empire of the game); Mercenaries is accepted (with no other empire in Range nothing changes yet).'],
  },
  {
    id: 'O8', section: 'Card events', title: 'New Administrator in Destiny', tag: 'R', rules: '07.001',
    setup: { scenario: 'production-trade-ce', markers: [{ empire: 'Pharaonic Egyptians', face: 'destiny' }], stop: { step: 'flip', action: 'destiny', empire: 'Pharaonic Egyptians' }, arrange: (g) => give(g, 0, [86]) },
    steps: ['Flip and act. Play New Administrator (c86) on the Egyptians, then Keep my hand and draw.'],
    expected: ['The hand fills to 9 instead of 6.'],
  },
  {
    id: 'O9', section: 'Card events', title: 'Secret Mobilisation, and other players’ moments', tag: 'E',
    setup: { scenario: 'production-trade-ce', markers: [{ empire: 'Pharaonic Egyptians', face: 'production' }], stop: { step: 'flip', action: 'production', empire: 'Pharaonic Egyptians' }, arrange: (g) => give(g, 0, [79]) },
    steps: ['Flip and act. At the card window that opens at the start of the Production, play Secret Mobilisation (c79) on the Egyptians, then pass.', 'Build a unit or two, then end the Production.', 'As another seat, look for event buttons while the Egyptians produce (after the window has been passed).'],
    expected: ['The log says the Egyptians build in secret this Production. (Hotseat rooms from rules version 13; under 12 the card is text only.)', 'The units built don’t appear on the map: the Egyptians’ card holds them in reserve. At the start of any later Manoeuvre their player is asked and can put them all in one area the Egyptians control.', 'Outside a card window (section R) nobody else gets event buttons.'],
  },
  // P. Empire specials (rules versions 8-10)
  {
    id: 'P1', section: 'Empire specials', title: 'Pirate State: prize and glory for a win at sea', tag: 'R', rules: 'c98',
    setup: {
      scenario: 'production-trade-ce', markers: [{ empire: 'Pharaonic Egyptians', face: 'manoeuvre' }], stop: { step: 'move', empire: 'Pharaonic Egyptians' },
      arrange: (g) => { recard(g, 'Phoenicians', 98); addUnits(g, 'Pirate State', 'easternMediterranean', 'galley', 1); addUnits(g, 'Pharaonic Egyptians', 'egypt', 'galley', 2) },
      // Egypt holds spear, spear, archer, then the two galleys: only the galleys sail.
      then: attack('egypt', 'easternMediterranean', 'Pharaonic Egyptians', 3),
    },
    steps: ['Two Egyptian galleys have sailed into the Eastern Mediterranean against the Pirate State’s two. As the Pirates (the view follows), find the prize toggle next to Commit.', 'Toggle it to 3 money and back to a lost ship; commit and fight until someone wins.', 'Undo to the start, set the prize to 3 money and win again.'],
    expected: ['Only the Pirate State’s side shows “Prize if we win: a lost ship / 3 money”; the default is a lost ship.', 'A Pirate win: +1 glory for that player and one of the Egyptians’ lost galleys becomes a Pirate galley there (with money: +3 money, no ship). The log says so.', 'An Egyptian win gives the Pirates nothing.'],
  },
  {
    id: 'P2', section: 'Empire specials', title: 'Phoenicians bribe an invader out', tag: 'R', rules: 'c9',
    setup: {
      scenario: 'production-trade-ce', markers: [{ empire: 'Sumerians', face: 'manoeuvre' }], stop: { step: 'move', empire: 'Sumerians' },
      arrange: (g) => addUnits(g, 'Sumerians', 'assyria', 'spear', 2),
      then: attack('assyria', 'syria', 'Sumerians'),
    },
    steps: ['The Sumerians have moved into Syria, which the Phoenicians control. As the Phoenicians’ player (the view follows), read the bribe question.', 'Pay; then Undo and choose Fight instead.'],
    expected: ['“Pay the Sumerians N money (1 per unit) to retreat before the battle?” with Pay N and Fight; N is the number of Sumerian units in Syria.', 'Pay: the Phoenicians lose N money, the Sumerians gain N, the Sumerian units go back out of Syria with no pursuit, and Syria stays Phoenician. Fight: the battle board opens as usual.'],
  },
  {
    id: 'P3', section: 'Empire specials', title: 'Celts: a spear or archer rides with a chariot', tag: 'E', rules: 'c14',
    setup: { scenario: 'conflict-ce', markers: [{ empire: 'Celts, Gauls', face: 'manoeuvre' }], stop: { step: 'move', empire: 'Celts, Gauls' } },
    steps: ['Select the archer alone in the Alps: Illyria (via Austria) is out of reach.', 'Select the chariot and the archer together and move them Alps → Austria → Illyria.', 'Try to move the chariot on again.'],
    expected: ['Together they reach the chariot’s areas, further than the archer alone.', 'The archer arrives with the chariot; both have ended their move (the chariot can’t go on).', 'Only one foot unit per Manoeuvre rides: a second spear can’t join another chariot ride.'],
  },
  {
    id: 'P4', section: 'Empire specials', title: 'Immediate glory: land from a more advanced empire', tag: 'R', rules: '13.001',
    setup: { scenario: 'conflict-ce', markers: [{ empire: 'Celts, Gauls', face: 'manoeuvre' }], stop: { step: 'move', empire: 'Celts, Gauls' }, then: attack('alps', 'cisalpine', 'Celts, Gauls') },
    steps: ['The Celts (level 10) attack the Romans (level 12) in Cisalpine. Fight it out; Undo and replay until the Celts win once.'],
    expected: ['When the Celts take Cisalpine their player gets +1 glory (“land liberated from a more advanced empire”), named in the log. A Roman win gives the Celts nothing.'],
  },
  {
    id: 'P5', section: 'Empire specials', title: 'Hellenes start with Democracy', tag: 'R', rules: 'c5',
    setup: { scenario: 'conflict-ce', markers: [{ seat: 2, face: 'start' }], stop: { step: 'flip', action: 'start', seat: 2 }, arrange: (g) => give(g, 2, [5, 159]) },
    steps: ['Flip the Start marker in front of you and pick the Hellenes (age 2 game).', 'Start with Democracy.', 'Undo; pick Novgorod.'],
    expected: ['Two buttons: Start Hellenes and Start with Democracy.', 'The Hellenes hold the Democracy artefact and the player gets its glory at once; the log says so.', 'Novgorod (ages 3-4) can’t start in age 2: no buttons, the reason shown.'],
  },
  {
    id: 'P6', section: 'Empire specials', title: 'Free State and Successor State take a parent’s special', tag: 'E', rules: 'c99, c162, AMBIG-18',
    setup: {
      scenario: 'production-trade-ce', markers: [{ seat: 1, face: 'start' }], stop: { step: 'flip', action: 'start', seat: 1 },
      arrange: (g) => { give(g, 1, [99, 162]); holdArea(g, 'Shang (Yin)', 'greece', ['spear']); g.areas.greece.disordered = true; g.areas.shansi.disordered = true },
    },
    steps: ['Flip Start. Pick the Free State: look at the areas it may start in, start in Greece (held by the Shang from China, disordered, no leader).', 'Hover the new empire: its special, trade number and restrictions.', 'Undo. Pick the Successor State: start it on the Shang (no leader, Shansi disordered).'],
    expected: ['The Free State is offered only leaderless, disordered areas whose ruler’s capital is on another continent; after set-up it draws one leader from the cup.', 'It shows the Shang’s special, set-up and trade numbers, without the Shang’s initial benefits.', 'The Successor State takes Greece and Shansi and the Shang’s special and glory icons. If the Shang are discarded later, it takes over the Shang card.'],
  },
  {
    id: 'P7', section: 'Empire specials', title: 'Saxons: two land units on one ship in age 2', tag: 'E', rules: 'c23',
    setup: {
      scenario: 'production-trade-ce', markers: [{ empire: 'Saxons', face: 'manoeuvre' }], stop: { step: 'move', empire: 'Saxons' },
      arrange: (g) => { recard(g, 'Phoenicians', 23, 2); addUnits(g, 'Saxons', 'syria', 'spear', 2); addUnits(g, 'Saxons', 'syria', 'galley', 1) },
    },
    steps: ['Select the galley and two spears in Syria and move them over the Eastern Mediterranean to Cyprus.', 'Undo; try three spears with the one galley.'],
    expected: ['Accepted: one galley carries both spears (age 2); one spear stays in Syria.', 'Three are refused: a ship carries two land units for the Saxons in age 2 (one for everyone else, and for the Saxons from age 3).'],
  },
  {
    id: 'P8', section: 'Empire specials', title: 'Numidians send cavalry to a trade partner', tag: 'E', rules: 'c114',
    setup: {
      scenario: 'production-trade-ce', markers: [{ empire: 'Numidians', face: 'trade' }], stop: { step: 'flip', action: 'trade', empire: 'Numidians' },
      arrange: (g) => { recard(g, 'Pharaonic Egyptians', 114, 2); addUnits(g, 'Numidians', 'egypt', 'ltHorse', 2) },
    },
    steps: ['Flip and trade with the Phoenicians; play the trade through to the settlement.', 'In the settlement, pick the two light horse under Cavalry swap and settle.'],
    expected: ['The settlement shows a Cavalry swap row: pick 2 for +1 glory, or none.', 'The two horsemen leave Egypt and stand in Syria (the Phoenician capital) as Phoenician units; +1 glory; the log says so.'],
  },
  {
    id: 'P9', section: 'Empire specials', title: 'Tibet: the Dalai Lama once per age', tag: 'E', rules: 'c148, c89',
    setup: {
      scenario: 'artefacts-ce', options: { artefactEffects: true }, markers: [{ empire: 'Tibet', face: 'civilise' }], stop: { step: 'flip', action: 'civilise', empire: 'Tibet' },
      arrange: (g) => { recard(g, 'Ming', 148); g.namedUsed.push('Dalai Lama') },
    },
    steps: ['Flip and act. In the Civilise planner, promote the Dalai Lama (he has appeared before in this game).', 'Remove him again (or Undo the plan) and try to promote him a second time in this age.'],
    expected: ['Promotion is offered and works although he appeared before.', 'A second promotion in the same age is refused (“once per age”). Il Papa (Papal States, c89) works the same way.'],
  },
  {
    id: 'P10', section: 'Empire specials', title: 'Vietnamese evade before the battle', tag: 'R', rules: 'c84',
    setup: {
      scenario: 'conflict-ce', markers: [{ empire: 'Macedonians', face: 'manoeuvre' }], stop: { step: 'move', empire: 'Macedonians' },
      arrange: (g) => recard(g, 'Hittites', 84),
      then: attack('thracia', 'asiaMinor', 'Macedonians'),
    },
    steps: ['The Macedonians cross into Asia Minor. As the Vietnamese player, look at the question before the first round.', 'Retreat (evade) to Cappadocia. Then Undo and fight instead.'],
    expected: ['Before round 1 the Vietnamese may retreat; only adjacent areas every unit there may retreat to are offered.', 'All their units go to one area, no battle, no pursuit; the Macedonians take Asia Minor. Only once per enemy action.'],
  },
  {
    id: 'P11', section: 'Empire specials', title: 'Visigoths start where Alaric stands', tag: 'E', rules: 'c125',
    setup: {
      scenario: 'deus-vult-ce', options: { deusVult: true, artefactEffects: true }, markers: [{ seat: 1, face: 'start' }], stop: { step: 'flip', action: 'start', seat: 1 },
      arrange: (g) => { recard(g, 'Franks', 20); addLeader(g, 'Goths', 'lowCountries', 'Alaric'); give(g, 1, [125]) },
    },
    steps: ['Flip Start; pick the Visigoths (age 3 game). Look at the start areas.', 'Start them.'],
    expected: ['Alaric’s area (the Low Countries, with the Goths) is one of the start areas.', 'Alaric and the units with him join the Visigoths. (At sea he would land in Dacia.)'],
  },
  {
    id: 'P12', section: 'Empire specials', title: 'Hapsburg marriage costs 3 glory', tag: 'R', rules: 'c46',
    setup: {
      scenario: 'artefacts-ce', options: { artefactEffects: true }, markers: [{ empire: 'Hapsburgs', face: 'production' }, { empire: 'French', face: 'manoeuvre' }], stop: { step: 'flip', action: 'production', empire: 'Hapsburgs' },
      arrange: (g) => { recard(g, 'Spanish', 46); holdArea(g, 'Hapsburgs', 'gascony', ['spear']) },
    },
    steps: ['Flip the Hapsburgs’ Production. Open Marriage marker in Orders and marry the French; finish.', 'Play on to the French Manoeuvre and move a unit from Normandy into Gascony (Hapsburg).', 'Undo to before the marriage; play the French Manoeuvre without moving into Hapsburg land.'],
    expected: ['The marker goes on the French (shown in the row’s title); a second one in the same action is refused.', 'The French player loses 3 glory as they enter Gascony; the marker comes off.', 'Without moving in, no glory is lost and the marker comes off after the French action.'],
  },
  {
    id: 'P13', section: 'Empire specials', title: 'India disorders a neighbour; Iran adopts a religion', tag: 'E', rules: 'c151, c154',
    setup: {
      scenario: 'endgame-ce', options: { hocking: true }, markers: [{ seat: 2, face: 'start' }], stop: { step: 'flip', action: 'start', seat: 2 },
      arrange: (g) => { give(g, 2, [151, 154]); holdArea(g, 'Modern Chinese', 'tibet', ['rifle']); const ch = Object.values(g.empires).find((e) => e.name === 'Modern Chinese')!; ch.cardArtefacts.push('buddhism') },
    },
    steps: ['Flip Start; start India in Bengal (or Bengal and a neighbour). Finish the set-up build.', 'At “a last set-up choice”, try to finish without choosing, then disorder Tibet.', 'Undo to the Start; start Iran instead and finish its set-up.'],
    expected: ['After the build India gets “Disorder one neighbouring area” listing only non-neutral areas next to its start areas (Tibet).', 'It can’t finish without one; Tibet becomes disordered.', 'Iran gets “Adopt a religion” with what empires in its Range hold (optional).'],
  },
  {
    id: 'P14', section: 'Empire specials', title: 'Start ages that depend on who is in play', tag: 'E', rules: 'c43, c44, AMBIG-17',
    setup: {
      scenario: 'artefacts-ce', options: { artefactEffects: true }, markers: [{ seat: 0, face: 'start' }], stop: { step: 'flip', action: 'start', seat: 0 },
      arrange: (g) => { recard(g, 'Spanish', 44); give(g, 0, [43]) },
    },
    steps: ['Flip Start and pick the Venetians (ages 3-5; this is age 4).', 'Undo the case, and with the Italians gone (or in a room without them) pick the Venetians again.'],
    expected: ['Refused with the reason: Venetians can’t start while Italians is on the map.', 'Without the Italians they start normally. (Other cards: Spartans start in age 1 while the Hellenes are in play; the United States in age 5 when an empire ruled from outside North America holds its start areas.)'],
  },
  {
    id: 'P15', section: 'Empire specials', title: 'Assassins attempt an assassination', tag: 'R', rules: 'c109',
    setup: {
      scenario: 'artefacts-ce', options: { artefactEffects: true }, markers: [{ empire: 'Assassins', face: 'civilise' }], stop: { step: 'flip', action: 'civilise', empire: 'Assassins' },
      arrange: (g) => recard(g, 'Ottomans', 109),
    },
    steps: ['Flip and act. Open “Attempt an assassination” in Orders and pick a leader.', 'Keep a card or discard and pick another (up to 3); then as the target’s player pick (up to its Leader number).', 'Try a second attempt in the same Civilise.'],
    expected: ['Only leaders of empires in Range are listed.', 'Each side sees only its own card. A higher assassin card removes the leader and gives 2 glory; a tie or lower fails.', 'Only one attempt per Civilise.'],
  },
  {
    id: 'P16', section: 'Empire specials', title: 'Sea and ocean income', tag: 'R', rules: '04.003',
    setup: { scenario: 'production-trade-ce', markers: [{ empire: 'Phoenicians', face: 'production' }], stop: { step: 'flip', action: 'production', empire: 'Phoenicians' } },
    steps: ['Flip and act; read the income breakdown.'],
    expected: ['The Eastern Mediterranean (held by the galley) pays 3; an ocean area would pay 2 (3 for New Zealand), oil in age 7.'],
  },
  // Q. More card events (rules version 9, own moments)
  {
    id: 'Q1', section: 'Card events', title: 'Vizier, Currency Crisis, Tribute', tag: 'R', rules: 'AMBIG-20',
    setup: { scenario: 'production-trade-ce', markers: [{ empire: 'Pharaonic Egyptians', face: 'civilise' }], stop: { step: 'flip', action: 'civilise', empire: 'Pharaonic Egyptians' }, arrange: (g) => { give(g, 0, [92, 74, 27]); g.discard.push(1010) } },
    steps: ['Flip and act. Vizier (c92): play it.', 'Currency Crisis (c74) on the Egyptians: look at the choices, take half from the Phoenicians.', 'Tribute (c27) on Egypt: pick Cyrenaica. Send the plan, then look at the next Production income (or the income preview).'],
    expected: ['Vizier takes the top card of the discard pile into your hand (a Vizier picked up can’t be played in the same action).', 'Only your own empires are offered; you pick another empire, shown with its money, then the sum to take, from half (rounded up) down to 0, with what each side is left with; the Phoenicians are left with exactly what the Egyptians gain.', 'Cyrenaica’s income is added to the Egyptians’ income while it stays neutral; an empire that later takes it ends the tribute and loses 1 glory.'],
  },
  {
    id: 'Q2', section: 'Card events', title: 'New World, Union, Anschluss!, Flood', tag: 'R', rules: 'AMBIG-20',
    setup: {
      scenario: 'production-trade-ce', markers: [{ empire: 'Pharaonic Egyptians', face: 'civilise' }], stop: { step: 'flip', action: 'civilise', empire: 'Pharaonic Egyptians' },
      arrange: (g) => { give(g, 0, [16, 154, 112, 63]); holdArea(g, 'Pharaonic Egyptians', 'greece', ['spear', 'spear', 'spear']); holdArea(g, 'Phoenicians', 'palestine', ['spear']); g.areas.palestine.disordered = true },
    },
    steps: ['Flip and act. New World (c16) on Greece (Egyptian, across the sea from their capital): tick two neighbouring neutral areas and play.', 'Union (c154) on Egypt: look at the choices.', 'Anschluss! (c112) on the Egyptians: Palestine (Phoenician, disordered, no leader).', 'Flood (c63) on Nubia.'],
    expected: ['New World is offered only on areas on another continent than the capital; it ticks up to 4 neutral land areas, each gets a land unit moved in, and never leaves an area empty (too many ticks are refused).', 'Union puts a unit in each adjacent vacant land area (with Option 10, or converts an adjacent kingdom).', 'Palestine and its units become Egyptian.', 'Flood disorders Nubia and a chain of held areas along the river towards the sea, as long as the card picked allows.'],
  },
  {
    id: 'Q3', section: 'Card events', title: 'Leaders: Official Enquiry, Cabinet Reshuffle, Maestro, Defector!', tag: 'R', rules: 'AMBIG-20',
    setup: {
      scenario: 'artefacts-ce', options: { artefactEffects: true }, markers: [{ empire: 'French', face: 'civilise' }], stop: { step: 'flip', action: 'civilise', empire: 'French' },
      arrange: (g) => { give(g, 0, [4, 148, 53, 103]); Object.values(g.empires).find((e) => e.name === 'French')!.cardArtefacts.push('autocracy') },
    },
    steps: ['Flip and act. Official Enquiry (c4) on the French (they hold Autocracy): pick the Scientist.', 'Cabinet Reshuffle (c148) on the French, then promote.', 'Maestro (c53) on the French: look at the leaders offered, pick one and place it.', 'Defector! (c103) on Castile (the Spanish Artist).'],
    expected: ['Official Enquiry is only offered on your own empire with a government; the leader goes and you may promote once more this Civilise.', 'Cabinet Reshuffle: Leader number +1; remove any leaders and promote up to it.', 'Maestro offers named leaders of the age before or after (and the cup); the chosen one is placed as a kept leader.', 'Defector!: if the card picked beats the Artist’s abilities, the Artist joins the French in their capital.'],
  },
  {
    id: 'Q4', section: 'Card events', title: 'The king is dead…, Reform the Army, Hidden Treasure, Exotic Artefact', tag: 'R', rules: 'AMBIG-20',
    setup: {
      scenario: 'artefacts-ce', options: { artefactEffects: true }, markers: [{ empire: 'French', face: 'civilise' }], stop: { step: 'flip', action: 'civilise', empire: 'French' },
      arrange: (g) => { give(g, 0, [159, 146, 133, 6]); Object.values(g.empires).find((e) => e.name === 'French')!.cardArtefacts.push('autocracy') },
    },
    steps: ['Flip and act. The king is dead… (c159) on the French: tick Autocracy and Christianity.', 'Reform the Army (c146): in its picker turn two spears into knights.', 'Hidden Treasure (c133) on the Ottomans, then play their card’s artefact from the artefact picker.', 'Exotic Artefact (c6), then a green artefact one age early.'],
    expected: ['Both artefacts are discarded with no disorder.', 'Up to 5 units are replaced free, by types the French may build where they stand (no land units at sea).', 'The Ottomans’ artefact shows in the picker and is played as if from your hand; their card stays theirs.', 'Exotic Artefact allows one green artefact an age early; refused without a green artefact in hand.'],
  },
  {
    id: 'Q5', section: 'Card events', title: 'New Dynasty takes a troubled empire', tag: 'E', rules: 'AMBIG-20',
    setup: {
      scenario: 'production-trade-ce', markers: [{ empire: 'Sumerians', face: 'civilise' }], stop: { step: 'flip', action: 'civilise', empire: 'Sumerians' },
      arrange: (g) => { give(g, 1, [1]); for (const a of ['honan', 'shantung', 'mongolia']) holdArea(g, 'Shang (Yin)', a, ['spear']); for (const a of ['shansi', 'honan', 'shantung', 'mongolia']) g.areas[a].disordered = true },
    },
    steps: ['Flip and act. New Dynasty (c1) on the Shang (4 disordered areas, no leader). Undo and replay a few times.'],
    expected: ['When the card picked plus the Shang’s leaders is less than 4, the Sumerians’ player takes the Shang (units recoloured, unflipped Shang markers pass over) and Hopeh, the capital, is disordered; otherwise nothing happens. The log shows the card.'],
  },
  {
    id: 'Q6', section: 'Card events', title: 'Gods’ Favourite turns Destiny into Civilise', tag: 'E', rules: 'AMBIG-20',
    setup: { scenario: 'production-trade-ce', markers: [{ empire: 'Pharaonic Egyptians', face: 'destiny' }], stop: { step: 'flip', action: 'destiny', empire: 'Pharaonic Egyptians' }, arrange: (g) => give(g, 0, [108, 93]) },
    steps: ['Flip and act. Play Gods’ Favourite (c108) on the Egyptians.', 'Play Gold Mine (c93); try to promote a leader; end the Civilise.'],
    expected: ['A Civilise for cards only opens (events and artefacts).', 'Gold Mine pays 30 (as in Civilise); leader moves are refused; ending it returns to the Destiny with the same hand limit.'],
  },
  {
    id: 'Q7', section: 'Card events', title: 'Near Enough: set up next to a start area', tag: 'E', rules: 'AMBIG-20',
    setup: { scenario: 'opening-ce', markers: [{ seat: 0, face: 'start' }], stop: { step: 'flip', action: 'start', seat: 0 }, arrange: (g) => give(g, 0, [23]) },
    steps: ['Flip and start the Egyptians; in the set-up build play Near Enough (c23).'],
    expected: ['It offers land areas next to a start area (“Egypt > Cyrenaica”…); the empire sets up there instead.'],
  },
  // R. Card reactions (hotseat, rules versions 11-12; R8-R9 the right-click mute)
  {
    id: 'R1', section: 'Reactions', title: 'Cancel an event with a card', tag: 'R', rules: 'AMBIG-21',
    setup: { scenario: 'production-trade-ce', markers: [{ empire: 'Pharaonic Egyptians', face: 'civilise' }], stop: { step: 'flip', action: 'civilise', empire: 'Pharaonic Egyptians' }, arrange: (g) => { give(g, 0, [102]); give(g, 1, [87, 15]); give(g, 2, [15]) } },
    steps: ['Flip and act. Play Plague (c102) on Mesopotamia (Sumerian) and send the plan.', 'The view moves to the Sumerians’ player: read the question; Cancel it with Miracle Cure.', 'Undo; play it again and cancel with Bad Augury instead.'],
    expected: ['Only the players involved (the Sumerians’ owner) are asked; the Phoenicians’ player holds Bad Augury too but is not asked. The hotseat gate hands the device over.', '“… play Plague on Mesopotamia. Answer it?” with Cancel it with Miracle Cure, Cancel it with Bad Augury and Let it happen.', 'Cancelled: both cards are discarded, nothing happens to Mesopotamia, and the view returns to the Egyptians’ Civilise.'],
  },
  {
    id: 'R2', section: 'Reactions', title: 'Cancel the cancel; Plague as printed', tag: 'R', rules: 'AMBIG-21',
    setup: { scenario: 'production-trade-ce', markers: [{ empire: 'Pharaonic Egyptians', face: 'civilise' }], stop: { step: 'flip', action: 'civilise', empire: 'Pharaonic Egyptians' }, arrange: (g) => { give(g, 0, [102, 113]); give(g, 1, [15]) } },
    steps: ['Flip and act. Play Plague on Mesopotamia; as the Sumerians, cancel with Bad Augury.', 'As the Egyptians (asked now), cancel the Bad Augury with God will protect (c113).', 'Plague strikes: as the next player, choose where it goes next. Undo and let the Sumerians simply let it happen.'],
    expected: ['After Bad Augury the Egyptians are asked about it (“cancel with … It was played against Plague on Mesopotamia”).', 'The cancelled cancel lets Plague through.', 'If the card picked beats the leaders, Mesopotamia loses its cheapest unit and is disordered; the player to the left of the one who played it picks the next area: only held areas next to the last one, not chosen before. It goes on while the card beats the leaders.'],
  },
  {
    id: 'R3', section: 'Reactions', title: 'The ↯ badge and “Ask me: Never”', tag: 'E', rules: 'AMBIG-21',
    setup: { scenario: 'production-trade-ce', markers: [{ empire: 'Pharaonic Egyptians', face: 'civilise' }], stop: { step: 'flip', action: 'civilise', empire: 'Pharaonic Egyptians' }, arrange: (g) => { give(g, 0, [102]); give(g, 1, [87, 100]) } },
    steps: ['View as the Sumerians’ player and open the hand: look at Miracle Cure and Drought.', 'On Miracle Cure press “Never”. Back as the Egyptians, flip and play Plague on Mesopotamia.', 'Undo past the mute; press “Always” instead, and play Plague again.', 'On a phone: hold Miracle Cure in the hand and choose in its pop-up; tap beside the buttons.'],
    expected: ['Cards that can react carry ↯ reaction; the card panel shows each part (“↯ Reaction: cancels Plague”) with its own “Ask me” choice. Drought has two parts (cancel, and its own effect).', 'Muted: Plague goes ahead without asking the Sumerians (the mute is a logged action, Undo removes it).', 'Unmuted: they are asked again.', 'The pop-up ends with the same choice, stays open while you choose, and closes on the tap beside it. With a mouse the pop-up only says what is chosen.'],
  },
  {
    id: 'R4', section: 'Reactions', title: 'A window at the start of Production: Drought', tag: 'R', rules: 'AMBIG-22',
    setup: { scenario: 'production-trade-ce', markers: [{ empire: 'Pharaonic Egyptians', face: 'production' }], stop: { step: 'flip', action: 'production', empire: 'Pharaonic Egyptians' }, arrange: (g) => { give(g, 2, [100]); give(g, 3, [100]) } },
    steps: ['Flip the Egyptians’ Production.', 'As whoever is asked, play Drought on the Egyptians, then Pass.', 'Undo; pass without playing.'],
    expected: ['Before income, “Pharaonic Egyptians start their Production. Play a card?” goes to the players in the Egyptians’ Range holding a playable card (the Phoenicians); the Shang hold Drought too but are out of Range and not asked. Only the cards playable now are shown.', 'The land income is halved; Drought only goes on the empire producing.', 'Passing: income as usual.'],
  },
  {
    id: 'R5', section: 'Reactions', title: 'Conflict cards: Trained Bands, Treachery', tag: 'R', rules: 'AMBIG-22',
    setup: { scenario: 'conflict-ce', options: { pursuit: true }, markers: [{ empire: 'Romans', face: 'manoeuvre' }], stop: { step: 'move', empire: 'Romans' }, arrange: (g) => give(g, 1, [106, 62]), then: attack('cisalpine', 'alps', 'Romans') },
    steps: ['The Romans attack the Alps. Before round 1, as the Celts’ player, play Trained Bands (c106) on your side and Pass; fight a round.', 'Undo; play Treachery (c62) on the Alps instead, choosing the Celts as winners.'],
    expected: ['“A round of conflict in the Alps starts. Play a card?” for the Celts’ player; Trained Bands gives their infantry +1 front and support for the rest of the conflict (the battle board shows it).', 'Treachery ends the conflict: the Romans retreat at once (with pursuit losses, Option 6).'],
  },
  {
    id: 'R6', section: 'Reactions', title: 'Manoeuvre cards: Lost!', tag: 'R', rules: 'AMBIG-22',
    setup: { scenario: 'conflict-ce', options: { pursuit: true }, markers: [{ empire: 'Romans', face: 'manoeuvre' }], stop: { step: 'flip', action: 'manoeuvre', empire: 'Romans' }, arrange: (g) => give(g, 1, [120]) },
    steps: ['Flip the Romans’ Manoeuvre. As the Celts’ player, play Lost! (c120) on the Romans and Pass.', 'As the Romans, look at how far a unit can move.'],
    expected: ['The window opens at the start of the Manoeuvre for the involved players holding a playable card, in seat order from the First player: the Celts (in Range) get Lost!.', 'Each area costs the Romans one more movement point to enter for this action.'],
  },
  {
    id: 'R7', section: 'Reactions', title: 'Trade cards: Joint Venture, Grifter', tag: 'E', rules: 'AMBIG-22',
    setup: { scenario: 'production-trade-ce', markers: [{ empire: 'Pharaonic Egyptians', face: 'trade' }], stop: { step: 'flip', action: 'trade', empire: 'Pharaonic Egyptians' }, arrange: (g) => give(g, 2, [85, 36]) },
    steps: ['Flip and trade with the Phoenicians. After both cards are played, as the Phoenicians, play Joint Venture (c85).', 'Undo; play Grifter (c36) on the Phoenicians instead, and change your card once the cards are shown.'],
    expected: ['Joint Venture: both empires progress one level more than the trade gives.', 'Grifter: after the reveal the Phoenicians may swap their trade card before the result is worked out.'],
  },
  {
    id: 'R8', section: 'Reactions', title: 'Right-click a card to stop being asked: the cancel question', tag: 'E', rules: 'AMBIG-21',
    setup: { scenario: 'production-trade-ce', markers: [{ empire: 'Pharaonic Egyptians', face: 'civilise' }], stop: { step: 'flip', action: 'civilise', empire: 'Pharaonic Egyptians' }, arrange: (g) => { give(g, 0, [102]); give(g, 1, [87, 15]) } },
    steps: ['Flip and act. Play Plague (c102) on Mesopotamia and send the plan.', 'As the Sumerians, right-click “Cancel it with Miracle Cure”.', 'Right-click “Cancel it with Bad Augury”.', 'Undo twice (back to the question). Right-click Miracle Cure, then right-click it again.', 'In the hand tray, right-click the Bad Augury card; right-click it again.'],
    expected: ['“Answer it?” goes to the Sumerians’ player with both cancels and Let it happen.', 'No menu opens. Miracle Cure is struck through (hover: “You won’t be asked about this card again…”); the question stays, as Bad Augury is still offered. The log shows the mute.', 'With nothing left to offer, the question is answered at once: Plague happens (the log shows the mute, then Let it happen).', 'The second right-click unstrikes it: you will be asked about it again.', 'Its badge turns to “↯ reaction · muted”, struck through; the second right-click asks again (the card panel’s button shows “Don’t ask me about this” again).'],
  },
  {
    id: 'R9', section: 'Reactions', title: 'Right-click a card to stop being asked: Play a card?', tag: 'E', rules: 'AMBIG-22',
    setup: { scenario: 'production-trade-ce', markers: [{ empire: 'Pharaonic Egyptians', face: 'production' }], stop: { step: 'flip', action: 'production', empire: 'Pharaonic Egyptians' }, arrange: (g) => { give(g, 2, [100]) } },
    steps: ['Flip the Egyptians’ Production.', 'As the Phoenicians’ player (asked “Play a card?”), right-click Drought.', 'Undo twice (back to the question).'],
    expected: ['“Pharaonic Egyptians start their Production. Play a card?” offers Drought.', 'Drought was the only card offered, so the window passes at once and the Production goes on with the usual income.', 'The question is back with Drought not struck through. Had the mute stayed, the Phoenicians would not be asked about Drought at the next Production.'],
  },
  {
    id: 'R10', section: 'Reactions', title: 'Rout is offered only when a side retreats', tag: 'R', rules: 'AMBIG-24',
    setup: { scenario: 'conflict-ce', options: { pursuit: true }, markers: [{ empire: 'Romans', face: 'manoeuvre' }], stop: { step: 'move', empire: 'Romans' }, arrange: (g) => { give(g, 0, [48]); give(g, 1, [62]) }, then: attack('cisalpine', 'alps', 'Romans') },
    steps: ['The Romans attack the Alps (the Romans’ player holds Rout, c48). Look at who is asked before round 1.', 'As the Celts’ player, play Treachery (c62) on the Alps choosing the Romans as winners.', 'As the Romans’ player, play Rout on the Celts and Pass.'],
    expected: ['Only the Celts’ player is asked “A round of conflict in the Alps starts. Play a card?” (for Treachery). The Romans’ player is not asked about Rout: nobody is retreating.', 'Before the Celts move, the Romans’ player is asked “The Celts, Gauls retreat from the Alps. Play a card?” with Rout offered.', 'The log says “Rout: the Celts, Gauls lose …” (a card pick plus leaders, at least 1); the rest retreat. Games started before rules version 15 still offer Rout before every round.'],
  },
  {
    id: 'R11', section: 'Reactions', title: 'Shooting Star once the empire is chosen', tag: 'R', rules: 'AMBIG-30',
    setup: { scenario: 'opening-ce', markers: [{ seat: 0, face: 'start' }], stop: { step: 'flip', action: 'start', seat: 0 }, arrange: (g) => give(g, 1, [37]) },
    steps: ['Flip the first seat’s Start empire (the second seat holds Shooting Star, c37). Look at who is asked before the choice.', 'Choose an empire to start and send it.', 'As the second seat, play Shooting Star on the first seat and Pass.'],
    expected: ['Nobody is asked “Play a card?” before the empire is chosen; the first seat picks a card straight away.', 'Before the empire sets up, the second seat is asked “Tester raises the X in A. Play a card?” with Shooting Star offered.', 'The log names the empire and its leader number, then the pick: above it the card is discarded and no empire starts; otherwise it starts as chosen. Games started before rules version 18 offer Shooting Star at the start of the action.'],
  },
  {
    id: 'R12', section: 'Reactions', title: 'Crack Trader once the trade partner is chosen', tag: 'R', rules: 'AMBIG-34',
    setup: { scenario: 'production-trade-ce', markers: [{ empire: 'Pharaonic Egyptians', face: 'trade' }], stop: { step: 'flip', action: 'trade', empire: 'Pharaonic Egyptians' }, arrange: (g) => give(g, 2, [98, 17]) },
    steps: ['Flip the Egyptians’ Trade (the Phoenicians’ player holds Crack Trader, c98, and Blind Alley, c17). Look at what the Phoenicians’ player is offered; Pass.', 'Choose the Phoenicians as partner.', 'As the Phoenicians’ player, play Crack Trader on the Egyptians and Pass; both sides play their trade cards.'],
    expected: ['“Pharaonic Egyptians start a Trade. Play a card?” offers Blind Alley only, not Crack Trader.', 'Before any card is put up, the Phoenicians’ player is asked “Pharaonic Egyptians trade with Phoenicians, before any card is put up. Play a card?” with Crack Trader offered.', 'The winner’s progress is doubled (3 more at most); the result says “Crack Trader doubles it”. Games started before rules version 22 offer Crack Trader at the start of the Trade.'],
  },
  {
    id: 'R13', section: 'Reactions', title: 'Infiltration of a Crack Trader', tag: 'E', rules: 'AMBIG-37',
    setup: { scenario: 'production-trade-ce', markers: [{ empire: 'Pharaonic Egyptians', face: 'trade' }], stop: { step: 'flip', action: 'trade', empire: 'Pharaonic Egyptians' }, arrange: (g) => { give(g, 2, [104]); Object.values(g.empires).find((e) => e.name === 'Sumerians')!.cardId = 1098 } },
    steps: ['The Sumerians’ card is made Crack Trader’s (c98), and the Phoenicians’ player holds Infiltration (c104). Flip the Egyptians’ Trade.', 'Choose the Phoenicians as partner.', 'As the Phoenicians’ player, play Infiltration with Crack Trader and Pass.'],
    expected: ['Nobody is asked about Infiltration for Crack Trader before the partner is chosen.', 'Once the partner is chosen, the Phoenicians’ player is offered Infiltration, with Crack Trader as a choice. Games started before rules version 25 offer it at the start of the Trade too, and then refuse it.'],
  },
  {
    id: 'R14', section: 'Reactions', title: 'Your own cards while planning a Manoeuvre', tag: 'R', rules: 'AMBIG-44',
    setup: { scenario: 'conflict-ce', options: { pursuit: true }, markers: [{ empire: 'Romans', face: 'manoeuvre' }], stop: { step: 'flip', action: 'manoeuvre', empire: 'Romans' }, arrange: (g) => { give(g, 0, [76]); give(g, 1, [120]) } },
    steps: ['The Romans’ player holds Forced March (c76), the Celts’ player Lost! (c120). Flip the Romans’ Manoeuvre; Pass as the Celts.', 'As the Romans, pick Forced March under “Your Manoeuvre events” and play it on the Romans.', 'Plan a move, drop the card with ✕, add it again, then submit.'],
    expected: ['Only the Celts’ player is asked “Play a card?”; the Romans’ player goes straight to the move plan.', 'It joins “Your moves” and nothing is sent; units reach further at once.', 'Dropping the card takes the extra movement back. The button says “Submit 1 card and 1 move”, and both go in one log entry. The same holds for Production and Destiny cards. Games on rules version 31 or older still ask the Romans first.'],
  },
  // S. Story stances, room options and the platform (11 Dec)
  {
    id: 'S1', section: 'Stances', title: 'Set stances with the keyboard when an action ends', tag: 'R',
    setup: { scenario: 'production-trade-ce', markers: [{ empire: 'Pharaonic Egyptians', face: 'destiny' }], stop: { step: 'flip', action: 'destiny', empire: 'Pharaonic Egyptians' } },
    steps: ['Flip and act; press the button that ends the Destiny.', 'Without clicking: 1, Tab, 3, Shift+Tab, B, type a belief, Enter, then Enter.', 'Next Egyptian action: end it, press Esc; end it again and Enter with nothing changed.'],
    expected: ['The move is held and a stance window opens over the table listing every other player’s empire, the first highlighted.', 'The number sets the highlighted stance and moves on (0 none … 5 shared + existential); Tab skips; Shift+Tab goes back; B opens the belief line, Enter closes it; after the last empire Enter sends the stances, then the Destiny. One STANCE entry in the log, then the move.', 'Esc returns to the plan with nothing sent; the stances set before are shown again (they persist); with nothing changed Enter sends only the move.'],
  },
  {
    id: 'S2', section: 'Room', title: 'Maximum empires per player', tag: 'E', rules: '01.002-01.003',
    setup: { scenario: 'production-trade-ce', options: { maxEmpires: 1 }, stop: { step: 'markers' } },
    steps: ['Place markers for the first seat (cap 1, they hold one empire).', 'Real room: in the create-room form click each “Maximum empires per player” button (Rulebook, 1 … 6); create a room with 2.'],
    expected: ['No marker can go in front of you; Orders says “At your maximum of 1 empire: no marker in front of you.” A Start marker in front is refused.', 'Only the clicked button is highlighted (amber); the room summary shows “max 2 empires each”; Rulebook = empires in the game ÷ players.'],
  },
  {
    id: 'S3', section: 'Room', title: 'The room form starts on 7 Ages in hotseat', tag: 'R', room: true,
    steps: ['Open Create room.'],
    expected: ['7 Ages and Hotseat are already chosen; other games and modes can still be picked.'],
  },
  {
    id: 'S4', section: 'Room', title: 'One-click test logins (local build)', tag: 'R', room: true,
    steps: ['Local build with VITE_TEST_ACCOUNTS=4 and a non-production VITE_ENVIRONMENT, signed out: open the home page; click Tester 2.', 'Sit Tester 2 in a room, sign out, sign in as Tester 2 again (another browser too).', 'Production build (or the hosted site).'],
    expected: ['Tester 1 … Tester 4 buttons; the first click creates the account and signs in, later clicks just sign in.', 'The seat and the games are still Tester 2’s.', 'No tester buttons.'],
  },
  {
    id: 'S5', section: 'Room', title: 'Hotseat reads fetch only new entries', tag: 'E', room: true,
    steps: ['A hotseat room well into a game: DevTools → Network; reload the page.', 'Make a move; switch to another tab and back.'],
    expected: ['Reads go to get-game-state with a sinceActionIndex cursor (a few KB), not the whole game_state row; a reload starts from the cache.', 'Returning to the tab fetches only the new entries; the board is the same as after a full reload.'],
  },
  {
    id: 'S6', section: 'Room', title: 'First player starts (no bid)', tag: 'E', rules: '00.008-00.011',
    setup: { options: { firstPlayerStarts: true, map: 'ce', cardSets: ['ce'] }, stop: { step: 'colour' } },
    steps: ['Look at the table right after the game starts; choose a colour for each seat in turn.', 'Real room: open Create room; untick and tick “First player starts”; create a room with it ticked.'],
    expected: ['No bid is asked for: the first seat holds the ⚑ and chooses a colour first, then the others in seat order; every hand holds 6 cards; the log says the first seat takes the first move. Turn 1 begins with the first seat.', 'The box starts ticked; the room summary shows “first player starts”. A room created with it unticked starts with the bid for First player as before.'],
  },
  {
    id: 'N17', section: 'Chronicle', title: 'No automatic narrative', tag: 'R', room: true,
    steps: ['Room with Claude connected: play to the end of a round; wait a minute.', 'Open an encyclopedia entry that has no article.', 'Look at the room options; then press Write next missing action.'],
    expected: ['Nothing is written on its own: no annals at round end, no sources after annals, no article on open.', 'The entry offers “Write this article”.', 'The option “Claude writes the chronicle after every round” is hidden; every button still writes when clicked.'],
  },
  // T. Notes, ambitions and the Harvest report (7-10 Dec)
  {
    id: 'T1', section: 'Notes & ambitions', title: 'Turn note under the Orders', tag: 'R',
    setup: { scenario: 'production-trade-ce', markers: [{ empire: 'Pharaonic Egyptians', face: 'destiny' }], stop: { step: 'flip', action: 'destiny', empire: 'Pharaonic Egyptians' } },
    steps: ['Write a thought in the turn-note box under the Orders; reload the page (or switch seat and back).', 'Flip and act (the next move).', 'Write another and press Ctrl+Enter.'],
    expected: ['The draft survives the reload and the seat change.', 'The note goes into the log as a note just before the move; the box empties.', 'Ctrl+Enter (or Save now) sends the note alone. An empty box changes nothing.'],
  },
  {
    id: 'T2', section: 'Notes & ambitions', title: 'A plan note per empire when placing markers', tag: 'R',
    setup: { scenario: 'conflict-ce', stop: { step: 'markers' } },
    steps: ['While placing markers, write a note for an empire; lock in.', 'Play on until that empire’s marker comes up, then act.', 'Undo the markers; lock in again without touching the note.'],
    expected: ['The note is sent before the markers.', 'At the flip it shows under the marker beside Flip and act; while the empire acts, “✎ Your plan for …” sits above the Orders question.', 'An unchanged note isn’t sent again.'],
  },
  {
    id: 'T3', section: 'Notes & ambitions', title: 'Ambitions on the empire tooltip, card and hand', tag: 'R',
    setup: { scenario: 'endgame-ce', options: { hocking: true }, stop: { step: 'buyGlory' } },
    steps: ['Hover an empire on the map; look at its card in the Empires dock; hover a card in the hand.', 'Hover an ambition chip on an empire card (a Harvest has just happened).'],
    expected: ['“Ambitions · glory at Harvest”: one row per category with how it pays (1st +2 · 2nd +1, +1 held / −1 lost, +1 each); chips with one dot per scoring place on the card; the hand card shows its printed ambitions.', 'The chip’s tooltip lists that category’s standings at the last Harvest: every empire by place with its value, this one highlighted, the glory taken.'],
  },
  {
    id: 'T4', section: 'Notes & ambitions', title: 'The Harvest report', tag: 'R',
    setup: { scenario: 'endgame-ce', options: { hocking: true }, stop: { step: 'buyGlory' } },
    steps: ['Read the Harvest preview in Orders (and on the Harvest pill of the action track).', 'Expand ⤢; open Standings, Empires and Categories; press Esc.'],
    expected: ['Preview: standings with place change and start → after glory, earlier glory this turn marked ◆, your empires’ reasons.', 'Standings split each change into earlier glory, bought glory and Harvest scoring; Categories show how each value was made and who took what; Esc closes.'],
  },
  {
    id: 'T5', section: 'Real room', title: 'Hotseat pass-the-device toggle', tag: 'E', room: true,
    steps: ['Hotseat room as its owner: room menu → Show “pass the device”; make a move; then Stop showing it.', 'As a non-owner (or an imported game): look at the menu and the gate.'],
    expected: ['Turning it on lets the current player finish; the gate appears from the next hand-off; turning it off removes it at once. No config bump, the game goes on.', 'Only the owner sees the item; imported games start with the prompt off.'],
  },
  {
    id: 'T6', section: 'Real room', title: 'Other players’ moves arrive by push (hidden information)', tag: 'E', room: true,
    steps: ['Live room with hidden information, 2 browsers, DevTools → Network in B. A moves.', 'In B, block the realtime socket (or go offline briefly), let A move, restore.'],
    expected: ['B updates without a get-game-state call (the push carried B’s own patch); B never sees A’s secrets.', 'A missed push falls back to a get-game-state fetch after a short grace; B ends on the same state.'],
  },
]
