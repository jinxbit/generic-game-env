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

import { createRandom } from '@game-platform/sdk'
import { simplestMove } from '../src/bots.ts'
import { candidates, markerFaces } from '../src/engine/turn.ts'
import { contextFor, gameDefinition, withEnvelope, type GameState } from '../src/rules.ts'
import { newGame, play } from '../src/testing.ts'
import type { ActionKind, AreaId, GameAction, GameData, GameOptions, MarkerFace, Step } from '../src/types.ts'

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
  tag: 'R' | 'E'
  rules?: string
  /** Only testable in a real room (two browsers, the options form, the server). */
  room?: boolean
  setup?: Setup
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
    expected: ['Political: areas in their controller’s colour, homelands hatched.', 'Religion: temples and sites by religion.', 'The markers step shows Political by itself.'],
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
    steps: ['Flip and act; pick a partner (map in Range mode).', 'Both sides: lay a card, take it back, play face-down.', 'Settle: levels, gift.'],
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
    setup: { scenario: 'deus-vult-ce', markers: [{ empire: 'Byzantines', face: 'civilise' }], stop: { step: 'flip', action: 'civilise', empire: 'Byzantines' } },
    steps: ['Flip and act; build a temple; try a second (Religious leader in Thracia); destroy one.'],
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
    id: 'O9', section: 'Card events', title: 'Events not built yet, and other players’ moments', tag: 'E',
    setup: { scenario: 'production-trade-ce', markers: [{ empire: 'Pharaonic Egyptians', face: 'civilise' }], stop: { step: 'flip', action: 'civilise', empire: 'Pharaonic Egyptians' }, arrange: (g) => give(g, 0, [102, 22]) },
    steps: ['Pick Plague (c102) and Counterspy (c22) in the event list.', 'As another seat, look for event buttons while the Egyptians civilise.'],
    expected: ['Both say “no effect in this version yet” and can still be played and discarded.', 'Nobody else gets event buttons: events are only played at your own moment.'],
  },
]
