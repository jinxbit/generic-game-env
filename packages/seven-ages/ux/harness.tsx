// A UX harness for the map table: renders the real GameView, inside a fake
// platform shell, on positions reached by a bot playing the CE map. Not part
// of the app — open it from the dev server (npm run dev):
//
//   http://localhost:5173/packages/seven-ages/ux/harness.html?scene=build
//   (&cards=76,46 puts those CE cards in the acting player's hand and turns on the hotseat card rules)
//   (&view=grid, &view=oldGrid, &view=map or &view=globe picks the grid map, its earlier shapes, the outlined map or the globe; left out, as the device would; &gridZoom=6 zooms it in)
//
// Scenes: table, markers, start (two or more cards that can start, none picked), build, setup, undone-setup (a set-up build an Undo gave back, one start area held by another player's stack), move, area (a move out of a disordered area with a mixed stack, for its details), land (forest, grain and oil held by empires of several ages), income (that, with cities, a Populist, a temple, a desert and disorder, for the income by area), arrows (planned moves by land and by sea, for their lines), disorder (moves sent, two areas whose disorder can still be removed), attack (a move into another player's stack, its combat in the plan), first-conflict (which conflict first?), combat, combat-start (that before any unit is picked, over a city and a fort, with disorder and elites; &many gives both sides seven kinds of unit), trade, tradePartner, upkeep, civilise, urbanise (areas to build in, two of them fertile), heresy (Heresy in hand, empires of three faiths and of none), place (a Forum to put in one of several areas), adopt-autocracy, discard-autocracy, half-price (marker placement, the viewer's empires Democracies that lost an area last turn), stacks,
// leaders, limits, realms, values (those with governments, levels, blue artefacts, cities and forts, for the maps that show them), progress (fourteen empires on the Progress track; &crowded, &early), busy, busy-far, history (seven turns on the History map), battles (the same on the Battles map), past (eleven turns, for the Empire history panel), live (the others are computers and play on by themselves from turn 4, for their moves shown as they happen; &auto also plays the viewer; &case=E41-1a plays that case of ../effects/specials/costs.cases.ts instead, as the first other seat's moves), ahead-act and ahead-markers (a note for an empire's next turn, being written and shown again). The bot prefers starting empires, building and moving, so
// the map fills up. A few scenes then click their way into a plan (a
// manoeuvre, a commit) the way a player would. `?seat=` picks the viewer.

import '../../../src/index.css'
import { cases as SPECIAL_CASES } from '../effects/specials/costs.cases.ts'
import { runCase } from '../effects/kit.ts'
import { useReplay } from '../../../src/hooks/useReplay.ts'
import { replayedPast } from '../../../src/lib/pastStates.ts'
import { buildGameLogFrom, createGameLogBuilder, createRandom } from '@game-platform/sdk'
import type { PlatformSlots } from '@game-platform/sdk/ui'
import { StrictMode, useEffect, useMemo, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { chooseMove } from '../src/ai/player.ts'
import { candidateMoves, simplestMove } from '../src/bots.ts'
import { contextFor, gameDefinition, redact, type GameState } from '../src/rules.ts'
import { areasOf, landAreasOf, inRangeOfEmpire, stackKey, startsOf } from '../src/engine/query.ts'
import { startAge } from '../src/engine/start.ts'
import { tradePartners } from '../src/engine/trade.ts'
import { christianityTargets } from '../src/engine/powers.ts'
import { newGame, play } from '../src/testing.ts'
import type { AreaId, BuildPlanPart, ChronicleEvent, GameAction } from '../src/types.ts'
import { ARTEFACT_BY_ID } from '../src/data/artefacts.ts'
import { COLOURS as COUNTER_COLOURS, SHADES } from '../src/data/units.ts'
import { ALL_CARDS, cardById } from '../src/data/cards/index.ts'
import { CE_ID_BASE } from '../src/data/cards/ce/index.ts'
import { firstLevelOf } from '../src/data/progress.ts'
import { buildOptions } from '../src/view/buildOptions.ts'
import { GameView } from '../src/view/GameView.tsx'
import { reachers } from '../src/view/movePlanner.ts'
import { planKey, planStamp, savePlan } from '../src/view/planStore.ts'

const params = new URLSearchParams(location.search)
const scene = params.get('scene') ?? 'table'
const COLOURS = ['#dc2626', '#2563eb', '#16a34a', '#ca8a04']
const PREFER = ['START_EMPIRE', 'SETUP_CAPITAL', 'BUILD', 'MOVES', 'MOVE', 'TRADE_WITH', 'URBANISE']

function ok(s: GameState, a: GameAction): boolean {
  try {
    return gameDefinition.applyAction(s, a, createRandom('harness', s.actionHistory.length)).ok
  } catch {
    return false
  }
}

/** A bot that would rather grow: start, build and move when it can. */
function eagerMove(s: GameState, seed: number): GameAction {
  for (const p of s.pendingPlayerIds) {
    const cands = candidateMoves(s, p, seed)
    for (const type of PREFER) {
      const a = cands.find((c) => c.type === type && ok(s, c))
      if (a) return a
    }
  }
  return simplestMove(s, seed)
}

const genesis = newGame({ players: 4, options: { map: 'ce', cardSets: ['ce'], ...(scene === 'values' ? { artefactEffects: true } : {}) }, seed: 11 })

function playUntil(stop: (s: GameState) => boolean, limit = 4000): GameState {
  let s = genesis
  for (let i = 0; i < limit && s.status === 'active'; i++) {
    if (stop(s)) return s
    // The computer player's reasons (view/table/Why.tsx) are for its own moves.
    s = play(s, scene === 'why' ? chooseMove(s, s.pendingPlayerIds[0]) : eagerMove(s, 1 + (i % 5)), 100 + i)
  }
  return s
}

const empires = (s: GameState) => Object.keys(s.game.empires).length
const busy = (s: GameState) => s.game.turn >= 3 && empires(s) >= 5

/** An area held by another player's empire that the manoeuvring one can reach. */
function attackable(s: GameState): AreaId | null {
  const st = s.game.step
  if (st.kind !== 'move' || s.game.turn < 3) return null
  for (const area of reachers(s, st.player, []).keys()) {
    const held = s.game.areas[area].heldBy
    if (held && held !== 'kingdom' && s.game.empires[held].owner !== st.player) return area
  }
  return null
}

/** A Civilise of an empire with a capital, a few areas and another empire in Range. */
function civilisingNear(s: GameState): boolean {
  const st = s.game.step
  if (st.kind !== 'civilise' || !st.empireId || s.game.turn < 3) return false
  const ctx = contextFor(s, null)
  const e = s.game.empires[st.empireId]
  return Boolean(e.capital) && areasOf(ctx, e.id).length >= 2 && Object.values(s.game.empires).some((x) => x.id !== e.id && inRangeOfEmpire(ctx, e, x.id))
}

/** How many cards the player starting an empire could start now (0 outside that step). */
function startableCards(s: GameState): number {
  const st = s.game.step
  if (st.kind !== 'startEmpire') return 0
  const hand = new Set(s.game.players[st.player].hand.filter((id): id is number => Boolean(id)))
  return [...hand].filter((id) => 'age' in startAge(contextFor(s, null), cardById(id))).length
}

const STOPS: Record<string, (s: GameState) => boolean> = {
  table: (s) => busy(s) && s.game.step.kind === 'flip',
  why: (s) => s.game.turn >= 4 && s.game.step.kind === 'flip',
  goals: (s) => s.game.turn >= 6 && s.game.step.kind === 'flip',
  markers: (s) => s.game.turn >= 3 && s.game.step.kind === 'markers',
  'half-price': (s) => s.game.turn >= 3 && s.game.step.kind === 'markers',
  start: (s) => startableCards(s) >= 2,
  build: (s) => s.game.turn >= 2 && s.game.step.kind === 'build',
  land: (s) => s.game.turn >= 2 && s.game.step.kind === 'build',
  income: (s) => s.game.turn >= 2 && s.game.step.kind === 'build',
  progress: (s) => s.game.turn >= 2 && s.game.step.kind === 'build',
  setup: (s) => s.game.step.kind === 'setup' && s.game.step.stage === 'build',
  'undone-setup': (s) => s.game.step.kind === 'setup' && s.game.step.stage === 'build' && Object.values(s.game.units).some((u) => s.game.empires[u.empireId] && s.game.empires[u.empireId].owner !== (s.game.step as { player: string }).player),
  move: (s) => s.game.turn >= 2 && s.game.step.kind === 'move',
  area: (s) => s.game.turn >= 2 && s.game.step.kind === 'move',
  disorder: (s) => s.game.turn >= 2 && s.game.step.kind === 'move',
  arrows: (s) => s.game.turn >= 2 && s.game.step.kind === 'move',
  attack: (s) => attackable(s) !== null,
  'first-conflict': (s) => attackable(s) !== null,
  combat: (s) => s.game.step.kind === 'conflicts' && s.game.step.conflict?.sub === 'commit',
  'combat-start': (s) => s.game.step.kind === 'conflicts' && s.game.step.conflict?.sub === 'commit',
  trade: (s) => s.game.step.kind === 'trade' && s.game.step.trade.waiting.length > 0,
  upkeep: (s) => s.game.turn >= 2 && s.game.step.kind === 'build' && Object.values(s.game.units).filter((u) => u.empireId === (s.game.step as { empireId: string }).empireId).length >= 2,
  tradePartner: (s) => s.game.step.kind === 'tradePartner' && tradePartners(contextFor(s, null), s.game.empires[s.game.step.empireId]).length > 0,
  kismet: (s) => s.game.turn >= 2 && s.game.step.kind === 'destiny',
  civilise: (s) => s.game.turn >= 2 && s.game.step.kind === 'civilise',
  'adopt-autocracy': civilisingNear,
  'discard-autocracy': civilisingNear,
  'blocked-artefact': civilisingNear,
  'hidden-treasure': civilisingNear,
  heresy: civilisingNear,
  infiltration: civilisingNear,
  urbanise: (s) => s.game.turn >= 2 && s.game.step.kind === 'civilise' && Boolean(s.game.step.empireId) && landAreasOf(contextFor(s, null), s.game.step.empireId!).length >= 4,
  place: (s) => busy(s) && s.game.step.kind === 'civilise' && Boolean(s.game.step.empireId) && landAreasOf(contextFor(s, null), s.game.step.empireId!).length >= 4,
  modernise: (s) => s.game.turn >= 2 && s.game.step.kind === 'civilise' && Boolean(s.game.step.empireId) && Object.values(s.game.units).filter((u) => u.empireId === (s.game.step as { empireId?: string }).empireId).length >= 2,
  'holy-war': (s) => busy(s) && s.game.step.kind === 'civilise' && Boolean(s.game.step.empireId),
  realms: busy,
  stacks: busy,
  leaders: busy,
  busy,
  'busy-far': busy,
  history: (s) => s.game.turn >= 8,
  battles: (s) => s.game.turn >= 8 && s.game.step.kind === 'civilise',
  past: (s) => s.game.turn >= 12 && s.game.step.kind === 'flip',
}

/**
 * Plan-note scenes (../src/view/table/PlanNote.tsx): at a marker placement
 * one player writes a plan note for an empire, then the game plays on until
 * that marker can be flipped ('plan-flip') or that empire acts ('plan-act').
 */
function planScene(which: string): GameState {
  let s = playUntil((x) => x.game.turn >= 3 && x.game.step.kind === 'markers' && x.game.step.waiting.some((p) => Object.values(x.game.empires).some((e) => e.owner === p)))
  const st = s.game.step
  if (st.kind !== 'markers') return s
  const me = st.waiting.find((p) => Object.values(s.game.empires).some((e) => e.owner === p))!
  const empire = Object.values(s.game.empires).find((e) => e.owner === me)!.id
  s = play(s, { type: 'NOTE', playerId: me, text: 'Hold the river crossings this turn; if the Hittites come south, fall back to the capital and let them overreach. Build only if the treasury stays above 3.', private: true, empireId: empire, plan: { action: null } })
  for (let i = 0; i < 4000 && s.status === 'active'; i++) {
    const k = s.game.step
    const mine = s.pendingPlayerIds.includes(me)
    if (which === 'plan-flip' && mine && k.kind === 'flip' && s.game.markers.some((m) => m.owner === me && m.empireId === empire && !m.flipped && (m.face === k.action || m.face === 'wild'))) break
    if (which === 'plan-act' && mine && k.kind !== 'flip' && 'empireId' in k && k.empireId === empire) break
    s = play(s, eagerMove(s, 1 + (i % 5)), 100 + i)
  }
  const face = s.game.markers.find((m) => m.owner === me && m.empireId === empire)?.face ?? null
  for (const n of s.game.journal) if (n.plan) n.plan.action = face
  return s
}

const CE_FINNS = CE_ID_BASE + 94
/**
 * Notes for next turn (../src/view/table/AheadNote.tsx): written while an empire
 * manoeuvres ('ahead-act'), and back at the next action selection ('ahead-markers').
 */
function aheadScene(which: string): GameState {
  let s = playUntil(STOPS.move)
  const st = s.game.step
  if (st.kind !== 'move') return s
  const turn = s.game.turn
  s = play(s, { type: 'NOTE', playerId: st.player, text: 'Trade next: the treasury is thin. Then take the coast before the Hittites do.', private: true, empireId: st.empireId, ahead: true })
  for (let i = 0; which === 'ahead-markers' && i < 4000 && s.status === 'active' && !(s.game.turn > turn && s.game.step.kind === 'markers' && s.pendingPlayerIds.includes(st.player)); i++) s = play(s, eagerMove(s, 1 + (i % 5)), 100 + i)
  aheadSeat = st.player
  return s
}
let aheadSeat: string | null = null

/** Christianity's conversion before an action ('convert'): every empire made Christian until one may convert. */
function convertScene(): GameState {
  let s = newGame({ players: 4, options: { map: 'ce', cardSets: ['ce'], artefactEffects: true }, seed: 11 })
  for (let i = 0; i < 4000 && s.status === 'active'; i++) {
    const st = s.game.step
    if (st.kind === 'preAction' && s.game.turn >= 2) {
      const e = s.game.empires[s.game.markers.find((m) => m.id === st.marker)!.empireId!]
      const [first] = christianityTargets(contextFor(s, null), e).convert
      if (first) {
        // A second kind of unit to choose from, and a kingdom that may resist.
        s = structuredClone(s)
        s.options = { ...s.options, neutralKingdoms: true }
        const u = s.game.units[first.units[0]]
        s.game.units.hc1 = { ...u, id: 'hc1', type: 'ltHorse' }
        for (const n of [1, 2]) s.game.units[`hk${n}`] = { ...u, id: `hk${n}`, area: first.area, empireId: 'kingdom' }
        return s
      }
    }
    if (st.kind === 'flip') {
      s = structuredClone(s)
      for (const e of Object.values(s.game.empires)) if (!e.cardArtefacts.includes('christianity')) e.cardArtefacts = ['christianity', ...e.cardArtefacts]
    }
    s = play(s, eagerMove(s, 1 + (i % 5)), 100 + i)
  }
  return s
}

const state = scene === 'convert' ? convertScene() : scene.startsWith('ahead-') ? aheadScene(scene) : scene.startsWith('plan-') ? planScene(scene) : playUntil(STOPS[scene] ?? STOPS.table)
// Limits scene: make the viewer's empires show the Barbarian badge and a "Can't build" line
// (view/Limits.tsx) — the first plays the Early Finns (c94, Barbarian in every age), and none
// may build cavalry yet.
if (scene === 'limits') {
  const viewer = params.get('seat') ?? state.pendingPlayerIds[0] ?? state.turnOrder[0]
  for (const e of Object.values(state.game.empires)) e.noCavalry = true
  const mine = Object.values(state.game.empires).find((e) => e.owner === viewer)
  if (mine) Object.assign(mine, { cardId: CE_FINNS, name: 'Early Finns' })
  // And a hand card that shows them on its tooltip: the Toltecs (c10, no cavalry, no ships).
  state.game.players[viewer]?.hand.unshift(CE_ID_BASE + 10)
}
const cards = (params.get('cards') ?? '').split(',').filter(Boolean).map((n) => CE_ID_BASE + Number(n))
if (cards.length) {
  Object.assign(state.game, { reactions: true, moreReactions: true, deepReactions: true, cardsInPlan: true })
  state.game.players[state.pendingPlayerIds[0]]?.hand.push(...cards)
}
// Move scene: the moving empire also stands in the areas round it, two units in each (one must stay), so a destination can be reached from several.
if ((scene === 'move' || scene === 'area' || scene === 'disorder') && state.game.step.kind === 'move') {
  const g = state.game
  const { empireId } = state.game.step
  const u = Object.values(g.units).find((x) => x.empireId === empireId)
  const land = new Set(g.map.areas.filter((a) => a.kind === 'land').map((a) => a.id))
  if (u)
    for (const b of g.map.borders) {
      const n = b.a === u.area ? b.b : b.b === u.area ? b.a : null
      if (n && land.has(n) && !Object.values(g.units).some((x) => x.area === n)) for (const k of [1, 2]) g.units[`hm-${n}-${k}`] = { ...u, id: `hm-${n}-${k}`, area: n }
    }
}
// Land scene: the empires differ in age, for land and resources that depend on it: the first two in age 7 and 6, the rest as they are.
if (scene === 'land' || scene === 'income') {
  Object.values(state.game.empires).forEach((e, i) => (e.level = i % 3 === 0 ? 40 : i % 3 === 1 ? 36 : 12))
  if (state.game.step.kind === 'build') state.game.empires[state.game.step.empireId].level = params.has('early') ? 12 : 36
  const byAge = Object.values(state.game.empires)
  // One in two stays unheld; all of it is shown for the empire building, in age 6 (&early: age 2).
  for (const [i, a] of state.game.map.areas.filter((x) => x.kind === 'land' && (x.terrain === 'forest' || x.resources?.length)).entries()) {
    const st = state.game.areas[a.id]
    const e = byAge[i % byAge.length]
    const unit = Object.values(state.game.units).find((u) => u.empireId === e.id)
    if (!st || st.heldBy || !unit || i % 2) continue
    st.heldBy = e.id
    state.game.units[`land${i}`] = { ...unit, id: `land${i}`, area: a.id }
  }
}
// Income scene: on the land scene, one empire with cities, a Populist, a temple, a desert and two areas in disorder, for its income by area.
if (scene === 'income' && state.game.step.kind === 'build') {
  const g = state.game
  const { empireId } = state.game.step
  Object.assign(state.options, { artefactEffects: true, deusVult: true })
  const lands = g.map.areas.filter((a) => a.kind === 'land' && g.areas[a.id]?.heldBy === empireId)
  const desert = g.map.areas.find((a) => a.terrain === 'desert' && !g.areas[a.id].heldBy && !a.resources?.length)!
  g.areas[desert.id].heldBy = empireId
  g.units.inc0 = { ...Object.values(g.units).find((u) => u.empireId === empireId)!, id: 'inc0', area: desert.id }
  g.empires[empireId].cardArtefacts.push('industrialRevolution')
  g.areas[lands[0].id].city = 5
  g.areas[lands[1].id].temple = { religion: 'pantheism', empireId }
  g.leaders.inc0 = { id: 'inc0', counter: 'inc0', name: 'Populist', types: ['populist'], named: false, empireId, area: lands[2].id } as (typeof g.leaders)[string]
  for (const a of lands.slice(3, 5)) g.areas[a.id].disordered = true
}
// Area scene: on top of that, a disordered area with a fort, a temple, three kinds of unit, a cup leader and a named one, and a neighbour's stack beside them.
if (scene === 'area' && state.game.step.kind === 'move') {
  const g = state.game
  const { empireId } = state.game.step
  const u = Object.values(g.units).find((x) => x.empireId === empireId)
  const other = Object.values(g.units).find((x) => x.empireId !== empireId && x.empireId !== 'kingdom')
  if (u) {
    ;['galley', 'galley', 'galley', 'rifle', 'shipOfTheLine', 'shipOfTheLine'].forEach((type, i) => (g.units[`har${i}`] = { ...u, id: `har${i}`, type }))
    if (other) for (const i of [0, 1]) g.units[`hao${i}`] = { ...other, id: `hao${i}`, area: u.area }
    Object.assign(g.areas[u.area], { disordered: true, fort: true, city: Math.max(1, g.areas[u.area].city) })
    g.leaders.har0 = { id: 'har0', counter: 'har0', name: 'Populist', types: ['populist'], named: false, empireId, area: u.area } as (typeof g.leaders)[string]
    g.leaders.har1 = { id: 'har1', counter: 'har1', name: 'Hammurabi', types: ['administrator', 'strategist'], named: true, empireId, area: u.area } as (typeof g.leaders)[string]
    g.areas[u.area].temple = { religion: 'pantheism', empireId }
  }
}
// Disorder scene: the first two areas held at the start disordered, the first crowded enough to calm with several kinds of unit, the second with its fort.
if (scene === 'disorder' && state.game.step.kind === 'move') {
  const g = state.game
  const { empireId, startControl } = state.game.step
  const u = Object.values(g.units).find((x) => x.empireId === empireId)
  startControl.slice(0, 2).forEach((a, n) => {
    if (!u) return
    Object.assign(g.areas[a], { disordered: true, fort: n === 1 })
    for (let k = 0; k < 7; k++) g.units[`hd${n}-${k}`] = { ...u, id: `hd${n}-${k}`, area: a, ...(n === 0 && k < 3 ? { type: ['cannon', 'artillery', 'rifle'][k] } : {}) }
  })
}
// Arrows scene: ships and an army in Egypt, more in Sicily and Italy, and a plan sending some a sea away, some two, some by land, one leaving nothing behind.
if (scene === 'arrows' && state.game.step.kind === 'move') {
  const g = state.game
  const { empireId, player, pass } = state.game.step
  const u = Object.values(g.units).find((x) => x.empireId === empireId)
  g.empires[empireId].level = Math.max(g.empires[empireId].level, 30)
  g.shipsKeepCoast = true
  const put = (id: string, type: string, area: AreaId, sea?: AreaId) => {
    const { coast: _, ...rest } = u!
    g.units[id] = { ...rest, id, type, area, ...(sea ? { coast: { area, sea } } : {}) } as typeof rest
  }
  const id = (name: string) => g.map.areas.find((a) => a.name === name)!.id
  const [egypt, sicily, apulia, rome, achaea, greece, carthage] = ['Egypt', 'Sicily', 'Apulia', 'Rome', 'Achaea', 'Greece', 'Carthage'].map(id)
  const [east, central] = ['Eastern Mediterranean', 'Central Mediterranean'].map(id)
  for (const x of Object.values(g.units)) if ([egypt, sicily, apulia, rome, achaea, greece, carthage, east, central].includes(x.area)) delete g.units[x.id]
  for (const n of [1, 2, 3]) put(`hs${n}`, 'galley', egypt, east)
  put('hs4', 'shipOfTheLine', egypt, east)
  for (const [n, type] of ['cannon', 'sword', 'rifle', 'rifle'].entries()) put(`hl${n}`, type, egypt)
  for (const n of [1, 2, 3]) put(`hr${n}`, 'rifle', rome)
  for (const n of [1, 2]) put(`hc${n}`, 'sword', carthage)
  for (const n of [1, 2]) put(`ha${n}`, 'cannon', achaea)
  put('hs5', 'shipOfTheLine', id('Western Mediterranean'))
  const move = (unitIds: string[], ...path: AreaId[]) => ({ unitIds, leaderIds: [], path })
  const plan = [move(['hs1'], east), move(['hs2'], east, central), move(['hr1', 'hr2'], apulia), move(['ha1'], greece), move(['hs5'], central), move(['hc1'], id('Sahara'))]
  savePlan(planKey(state, player, empireId, `move:${pass}`), planStamp(state), { events: [], moves: plan })
}
// Realms scene: empires spread over the land round them, most with a religion and some kingdom land, for the names across the Political and Religion maps.
if (scene === 'realms' || scene === 'values' || scene === 'stripes' || scene === 'holy-war') {
  const g = state.game
  const land = new Set(g.map.areas.filter((a) => a.kind === 'land').map((a) => a.id))
  Object.values(g.empires).forEach((e, i) => {
    const held = g.map.areas.filter((a) => g.areas[a.id].heldBy === e.id).map((a) => a.id)
    for (let k = 0; k < held.length && held.length < [1, 3, 6, 12, 2, 20][i % 6]; k++)
      for (const b of g.map.borders) {
        const n = b.a === held[k] ? b.b : b.b === held[k] ? b.a : null
        if (n && land.has(n) && !g.areas[n].heldBy && held.length < 20) {
          g.areas[n].heldBy = e.id
          held.push(n)
          // A unit there keeps it held.
          const u = Object.values(g.units).find((x) => x.empireId === e.id)
          if (u) g.units[`hr-${n}`] = { ...u, id: `hr-${n}`, area: n }
        }
      }
    const faith = Object.values(ARTEFACT_BY_ID).filter((a) => a.kind === 'religion')[i % 4]
    if (i % 3 !== 2) e.cardArtefacts.push(faith.id)
  })
  for (const id of ['gaul', 'burgundy', 'aragon']) if (!g.areas[id].heldBy) g.areas[id].heldBy = 'kingdom'
}
// Battles scene: battles of earlier turns beside those the bot fought, some areas fought over more than once, one at sea and one against a kingdom.
if (scene === 'battles') {
  const g = state.game
  const ids = Object.keys(g.empires)
  const where = ['asiaMinor', 'egypt', 'rome', 'gaul', 'persia', 'asiaMinor', 'greece', 'easternMediterranean', 'egypt', 'palestine', 'asiaMinor'].filter((id) => g.map.areas.some((x) => x.id === id))
  const fought = where.map((area, i): ChronicleEvent => ({ ...g.chronicle[0], seq: -100 + i, turn: 1 + Math.floor((i * 7) / where.length), kind: 'battle', text: 'A battle.', empires: i === 3 ? [ids[3]] : [ids[i % 5], ids[(i * 2 + 1) % 5 === i % 5 ? 5 : (i * 2 + 1) % 5]], areas: [area], data: { winner: i === 6 ? null : i % 3 ? 'active' : 'defender', losses: { active: i % 3, defender: 1 + (i % 4) } } }))
  g.chronicle = [...fought, ...g.chronicle].sort((a, b) => a.turn - b.turn)
}
// Values scene: on the realms, governments, levels apart, blue artefacts on the track, forts, cities, disorder and stacks of several units, for the Income, Development, Governments, Strength and Balance maps.
if (scene === 'values') {
  const g = state.game
  const governments = ['autocracy', 'democracy', null, 'capitalism', 'socialism', 'autocracy']
  Object.values(g.empires).forEach((e, i) => {
    const government = governments[i % governments.length]
    if (government) e.cardArtefacts.push(government)
    e.level = [31, 24, 9, 40, 36, 17][i % 6]
    g.areas[g.map.areas.find((a) => g.areas[a.id].heldBy === e.id)!.id].fort = true
  })
  Object.assign(g.blueMarkers, { renaissance: 22, industrialRevolution: 34, printing: 28 })
  Object.values(g.units).filter((u) => u.id.startsWith('hr-')).forEach((u, i) => {
    for (let n = 0; n < i % 4; n++) g.units[`${u.id}-${n}`] = { ...u, id: `${u.id}-${n}` }
    if (i % 5 === 1) g.areas[u.area].city = 3
    if (i % 9 === 4) g.areas[u.area].disordered = true
  })
}
// Stripes scene: the realms again, in the three shades of the same colours, to tell a striped set from its light and dark ones; `from` = the first of the 21 sets used.
if (scene === 'stripes') {
  const sets = COUNTER_COLOURS.flatMap((c) => SHADES.map((shade) => `${c}-${shade}`))
  const from = Number(params.get('from') ?? 0)
  Object.values(state.game.empires).forEach((e, i) => {
    e.counterSet = sets[(from + i) % sets.length]
    for (const u of Object.values(state.game.units)) if (u.empireId === e.id) u.set = e.counterSet
  })
}
// Progress scene: fourteen empires on the Progress track as in a long game, several to a space, three of them beginning with "Ma"; &crowded puts empires on every space of an age and beyond the track, &early eight of them in age 1.
if (scene === 'progress') {
  const g = state.game
  const model = Object.values(g.empires)[0]
  const sets = COUNTER_COLOURS.flatMap((c) => SHADES.map((shade) => `${c}-${shade}`))
  const on: [string, number][] = params.has('early')
    ? [['Harappans', 7], ['Akkadians', 5], ['Andronovo', 5], ['Pharaonic Egyptians', 5], ['Shang (Yin)', 5], ['Celts, Gauls', 5], ['Xia (Hsia)', 4], ['Pirate State', 3]]
    : params.has('crowded')
    ? [['Zimbabweans', 29], ['Kingdom of Israel & Judah', 30], ['Teotihuacán, Olmec', 31], ['Carthaginians', 32], ['Hopewell/Algonquin', 33], ['Srivijayans, Majahapit', 34], ['Scythian/Sarmatian', 35], ['Mongols', 53], ['Magyars', 51]]
    : [['Castile & Leon', 38], ['Magyars', 37], ['Hapsburgs', 37], ['Syracusans', 37], ['Mapuche', 36], ['French', 35], ['Swedes', 33], ['Manchu (Qing)', 33], ['Zimbabweans', 33], ['Vietnamese', 33], ['Umayyad', 30], ['The Shogunate', 21], ['Aryans', 21], ['Hopewell/Algonquin', 18]]
  const ids = Object.keys(g.empires)
  for (const id of ids.slice(on.length)) delete g.empires[id]
  on.forEach(([name, level], i) => {
    const e = g.empires[ids[i]] ?? (g.empires[`hp${i}`] = { ...model, id: `hp${i}`, owner: state.turnOrder[i % state.turnOrder.length] })
    Object.assign(e, { name, level, counterSet: sets[(i * 4) % sets.length], ...(level > 49 ? { passed49At: i } : {}) })
  })
  if (!params.has('early')) g.blueMarkers = { rutters: 21, pavedRoads: 25, renaissance: 25, printing: 34, universalSuffrage: 34 }
}
// Modernise scene: a civilising empire advanced enough to have cannons and spears, so its units can go both ways (a downgrade shows in red).
if (scene === 'modernise' && state.game.step.kind === 'civilise' && state.game.step.empireId) {
  const e = state.game.empires[state.game.step.empireId]
  e.level = 30
  Object.values(state.game.units).filter((u) => u.empireId === e.id).forEach((u, i) => (u.type = i % 2 ? 'spear' : 'cannon'))
}
// Urbanise scene: an age 5 empire with no cities or disorder, two of its areas fertile and the rest not.
if (scene === 'urbanise' && state.game.step.kind === 'civilise' && state.game.step.empireId) {
  const e = state.game.empires[state.game.step.empireId]
  e.level = firstLevelOf(5)
  landAreasOf(contextFor(state, null), e.id).forEach((a, i) => {
    state.game.map.areas.find((x) => x.id === a)!.terrain = i < 2 ? 'fertile' : 'mountain'
    Object.assign(state.game.areas[a], { city: 0, disordered: false })
  })
}
// Holy War scene: the civilising empire defends Islam, every other empire is Christian.
if (scene === 'holy-war' && state.game.step.kind === 'civilise' && state.game.step.empireId) {
  for (const e of Object.values(state.game.empires)) e.cardArtefacts = [...e.cardArtefacts.filter((a) => a !== 'islam' && a !== 'christianity'), 'christianity']
  const e = state.game.empires[state.game.step.empireId]
  e.cardArtefacts = [...e.cardArtefacts.filter((a) => a !== 'christianity'), 'islam', 'defenderOfFaith']
  state.options.artefactEffects = true
  e.defenderOfFaith = 'islam'
}
// Blocked artefact scene: Paved roads in hand, and every other empire (the civilising one too) in a Dark age without a Scientist, so it is greyed with a reason.
if (scene === 'blocked-artefact' && state.game.step.kind === 'civilise') {
  const { player, empireId } = state.game.step
  state.options = { ...state.options, artefactEffects: true, takeThat: 'off' }
  state.game.leaders = {}
  state.game.players[player].hand = [ALL_CARDS.find((c) => c.artefact === 'pavedRoads')!.id]
  Object.values(state.game.empires)
    .sort((a, b) => Number(b.id === empireId) - Number(a.id === empireId))
    .forEach((e, i) => (e.level = i % 2 === 0 ? 13 : 10))
}
// Heresy scene: Heresy in hand, the empires of three faiths and one of none, for the choice grouped by religion.
if (scene === 'heresy' && state.game.step.kind === 'civilise') {
  state.options = { ...state.options, artefactEffects: true, takeThat: 'off' }
  state.game.players[state.game.step.player].hand = [ALL_CARDS.find((c) => c.artefact === 'heresy')!.id]
  Object.values(state.game.empires).forEach((e, i) => (e.cardArtefacts = [['pantheism'], ['buddhism'], [], ['pantheism'], ['judaism']][i % 5]))
}
// Place scene: an artefact for the map in hand (the Forum), the civilising empire on several areas with cities, for its area buttons.
if (scene === 'place' && state.game.step.kind === 'civilise' && state.game.step.empireId) {
  const { player, empireId } = state.game.step
  state.options = { ...state.options, artefactEffects: true, takeThat: 'off' }
  state.game.players[player].hand = [ALL_CARDS.find((c) => c.artefact === 'forum')!.id]
  for (const a of landAreasOf(contextFor(state, null), empireId)) Object.assign(state.game.areas[a], { city: 1, disordered: false })
}
// Kismet scene: the first card drawn under Kismet, to keep or throw back.
if (scene === 'kismet' && state.game.step.kind === 'destiny') state.game.step.kismet = { card: ALL_CARDS.find((c) => c.id > CE_ID_BASE && c.artefact === 'unitedNations')!.id, want: 2, left: 2 }
// Hidden Treasure scene: the event in hand, the artefact on one empire's card with its counters all on the map.
if (scene === 'hidden-treasure' && state.game.step.kind === 'civilise') {
  const g = state.game
  g.players[state.game.step.player].hand = [ALL_CARDS.find((c) => c.event.name === 'Hidden Treasure')!.id]
  const cards = Object.values(g.empires).map((e) => ARTEFACT_BY_ID[cardById(e.cardId).artefact])
  const def = cards.find((a) => a?.colour === 'blue')
  const area = Object.keys(g.areas).find((a) => g.areas[a].heldBy)!
  if (def) for (let i = 0; i < 6; i++) g.areas[area].artefacts.push({ id: def.id, empireId: g.areas[area].heldBy! })
}
// Infiltration scene: the event in hand, and events for now, for another step and with a second choice on the empires' cards.
if (scene === 'infiltration' && state.game.step.kind === 'civilise') {
  const g = state.game
  Object.assign(g, { cardEvents: true, moreCardEvents: true, reactions: true, moreReactions: true, deepReactions: true, exactCards: true })
  g.players[state.game.step.player].hand = [ALL_CARDS.find((c) => c.event.name === 'Infiltration')!.id]
  const events = ['Flood', 'Currency Crisis', 'Gold Mine', 'Barracks Revolt']
  Object.values(g.empires).forEach((e, i) => {
    e.cardId = ALL_CARDS.find((c) => c.id > CE_ID_BASE && c.event.name === (events[i] ?? 'Drought'))!.id
    e.money = 7
  })
}
// Spent artefact scene: the only Forum counter on the map, so its card shows no counter left beside two that can still be played.
if (scene === 'spent-artefact') {
  const g = state.game
  const e = Object.values(g.empires)[0]
  const area = Object.keys(g.areas).find((a) => g.areas[a].heldBy === e.id)!
  g.areas[area].artefacts.push({ id: 'forum', empireId: e.id })
  g.players[state.pendingPlayerIds[0]].hand = ['forum', 'irrigation', 'pantheism'].map((x) => ALL_CARDS.find((c) => c.artefact === x)!.id)
}
// Dark scene: every other empire on a Dark age space (src/view/DarkAge.tsx).
if (scene === 'dark') {
  Object.values(state.game.empires).forEach((e, i) => {
    if (i % 2 === 0) e.level = 7
  })
}
// Half-price scene (src/view/table/HalfPrice.tsx): the viewer's empires are Democracies, and each lost an area to another player's last turn.
if (scene === 'half-price') {
  const g = state.game
  Object.assign(state.options, { artefactEffects: true })
  const viewer = params.get('seat') ?? state.pendingPlayerIds[0] ?? state.turnOrder[0]
  const by = Object.values(g.empires).find((e) => e.owner !== viewer)
  const lost = g.map.areas.find((a) => a.name === 'Argentina') ?? g.map.areas[0]
  for (const e of Object.values(g.empires).filter((x) => x.owner === viewer)) {
    e.cardArtefacts = ['democracy']
    e.lostAreaTurn = g.turn - 1
    if (by) g.chronicle.push({ seq: (g.chronicle.at(-1)?.seq ?? 0) + 1, turn: g.turn - 1, when: 'start', kind: 'battle', text: `Battle of ${lost.name}.`, empires: [by.id, e.id], areas: [lost.id], data: { winner: 'active' } })
  }
}
// Leaders scene: the bots seldom raise any, so put a few counters on the map —
// a named and an unnamed one with a stack, three on one stack, one alone.
if (scene === 'leaders') {
  const g = state.game
  const byArea = new Map<string, string>()
  for (const u of Object.values(g.units)) if (!byArea.has(u.area)) byArea.set(u.area, u.empireId)
  const spots = [...byArea.entries()]
  const put = (id: string, at: [string, string], named: boolean, name: string, types: string[]) => {
    g.leaders[id] = { id, counter: id, name, types, named, empireId: at[1], area: at[0] } as (typeof g.leaders)[string]
  }
  if (spots[0]) {
    put('hl1', spots[0], true, 'Hammurabi', ['administrator', 'strategist'])
    put('hl2', spots[0], false, 'Tactician', ['tactician'])
  }
  if (spots[1]) for (const [i, t] of ['builder', 'religious', 'explorer'].entries()) put(`hl3${i}`, spots[1], i === 0, i === 0 ? 'Imhotep' : 'Leader', [t])
  const empty = g.map.areas.find((a) => g.areas[a.id]?.heldBy && g.areas[a.id].heldBy !== 'kingdom' && !byArea.has(a.id))
  if (empty) put('hl4', [empty.id, g.areas[empty.id].heldBy as string], true, 'Sargon', ['strategist', 'tactician', 'populist'])
}
// Attack scene: the defender's stack two counters higher, with a leader, behind a fort and a city; the attacker has a leader too.
const attackOn = scene === 'attack' || scene === 'first-conflict' ? attackable(state) : null
if (attackOn && state.game.step.kind === 'move') {
  const g = state.game
  const held = g.areas[attackOn].heldBy!
  const mover = state.game.step.empireId
  const there = Object.values(g.units).find((u) => u.area === attackOn && u.empireId === held)
  if (there) for (const i of [0, 1]) g.units[`ha${i}`] = { ...there, id: `ha${i}` }
  g.areas[attackOn] = { ...g.areas[attackOn], fort: true, city: Math.max(2, g.areas[attackOn].city) }
  g.leaders.ha0 = { id: 'ha0', counter: 'ha0', name: 'Hammurabi', types: ['administrator', 'tactician'], named: true, empireId: held, area: attackOn } as (typeof g.leaders)[string]
  g.empires[mover].elites = 1
  if (scene === 'first-conflict') {
    // The move made and movement over; a second area contested by a kingdom's unit.
    const st = state.game.step
    const mine = Object.values(g.units).filter((u) => u.empireId === mover)
    mine[0].area = attackOn
    const home = mine.find((u) => u.area !== attackOn)?.area
    if (home) g.units.hk0 = { ...mine[0], id: 'hk0', empireId: 'kingdom', set: 'kingdom', type: 'sword', area: home }
    g.moveMemory = { pass: 1, strategistOnly: false, specialLeft: 0, invaded: [], crossed: [attackOn], startControl: [] }
    g.step = { kind: 'conflicts', marker: st.marker, player: st.player, empireId: mover, areas: home ? [attackOn, home] : [attackOn], conflict: null, after: 'move' }
  }
}
// Combat start scene: what counts anyway for both sides (src/view/table/CombatBoard.tsx).
if (scene === 'combat-start' && state.game.step.kind === 'conflicts' && state.game.step.conflict) {
  const g = state.game
  const c = state.game.step.conflict
  Object.assign(g.areas[c.area], { city: 2, fort: true })
  c.active.conflictDisorder = 1
  for (const side of [c.active, c.defender]) if (side.empireId !== 'kingdom') g.empires[side.empireId].elites = 1
  if (params.has('many')) {
    for (const side of [c.active, c.defender]) {
      const like = Object.values(g.units).find((u) => u.area === c.area && u.empireId === side.empireId)!
      for (const [i, type] of ['sword', 'archer', 'ltHorse', 'chariot', 'catapult', 'elephant', 'rifle'].entries()) g.units[`hm${side.empireId}${i}`] = { ...like, id: `hm${side.empireId}${i}`, type }
    }
  }
}
// Undone set-up scene: a stack of three stands in the first start area; units planned there and in the next, sent and undone.
if (scene === 'undone-setup' && state.game.step.kind === 'setup') {
  const g = state.game
  const { empireId, player } = state.game.step
  const [a, b] = startsOf(g.empires[empireId])
  const enemy = Object.values(g.units).find((u) => g.empires[u.empireId] && g.empires[u.empireId].owner !== player)
  g.empires[empireId].money = 20
  if (enemy) {
    for (const i of [0, 1, 2]) g.units[`hs${i}`] = { ...enemy, id: `hs${i}`, area: a }
    Object.assign(g.areas[a], { heldBy: enemy.empireId, fort: true })
    g.stackTops = { ...g.stackTops, [stackKey(a, enemy.empireId)]: 'hs0' }
  }
  const parts: BuildPlanPart[] = []
  let cur = state
  for (const area of [a, a, a, b ?? a]) {
    const c = buildOptions(cur, player)?.areas.find((x) => x.id === area)?.choices.filter((x) => x.kind === 'unit').at(-1)
    if (!c) continue
    const part: BuildPlanPart = { type: 'BUILD', unitType: c.id, area, count: 1 }
    parts.push(part)
    cur = play(cur, { ...part, playerId: player } as GameAction)
  }
  const last = state.actionHistory[state.actionHistory.length - 1]
  state.actionHistory = [...state.actionHistory, { ...last, action: { type: 'BUILD_PLAN', playerId: player, parts, end: true } }, { ...last, action: { type: 'UNDO_ACTION', playerId: player } }] as typeof state.actionHistory
}
// Autocracy scenes: the civilising empire has it, or one in its Range does (the income in the Adopt and Discard pop-ups).
if (scene.endsWith('-autocracy') && state.game.step.kind === 'civilise') {
  const { empireId } = state.game.step
  Object.assign(state.options, { artefactEffects: true })
  for (const a of Object.values(state.game.areas)) if (a.heldBy === empireId) a.disordered = false
  // Governments come in age 2.
  state.game.empires[empireId!].level = Math.max(state.game.empires[empireId!].level, 12)
  const near = Object.values(state.game.empires).find((e) => e.id !== empireId && inRangeOfEmpire(contextFor(state, null), state.game.empires[empireId!], e.id))
  state.game.empires[scene === 'discard-autocracy' || !near ? empireId! : near.id].cardArtefacts.push('autocracy')
}
// Trade partner scene: the partners have abilities their trade number leaves out (src/view/tradePerks.ts), the first of them the most.
if (scene === 'tradePartner' && state.game.step.kind === 'tradePartner') {
  const g = state.game
  Object.assign(state.options, { artefactEffects: true })
  tradePartners(contextFor(state, null), g.empires[state.game.step.empireId]).forEach((id, i) => {
    const area = Object.values(g.units).find((u) => u.empireId === id)?.area
    if (!area) return
    for (const a of i === 0 ? ['renaissance', 'printing', 'computing'] : ['renaissance']) g.areas[area].artefacts.push({ id: a, empireId: id })
    if (i === 0) g.leaders.ht0 = { id: 'ht0', counter: 'ht0', name: 'Archimedes', types: ['scientist'], named: true, empireId: id, area } as (typeof g.leaders)[string]
  })
}
// Upkeep scene: the bots rarely run short, so turn the Production into one whose
// treasury can't pay upkeep, with a few alike units to leave unpaid.
if (scene === 'upkeep' && state.game.step.kind === 'build') {
  const g = state.game
  const st = state.game.step
  const mine = Object.values(g.units).filter((u) => u.empireId === st.empireId)
  for (const [i, u] of mine.slice(0, 2).entries()) g.units[`hu${i}`] = { ...u, id: `hu${i}` }
  g.step = { kind: 'maintain', marker: st.marker, player: st.player, empireId: st.empireId }
  g.empires[st.empireId].money = 1
}
const seat = params.get('seat') ?? aheadSeat ?? state.pendingPlayerIds[0] ?? state.turnOrder[0]
// The viewer sees what the server would send them.
const viewed: GameState = { ...state, game: redact({ ...state, hiddenInformationEnabled: true }, seat) }

if (params.get('zoom')) localStorage.setItem('seven-ages:mapZoom', params.get('zoom')!)
else if (scene === 'busy-far') localStorage.setItem('seven-ages:mapZoom', '1')
else if (scene === 'stacks' || scene === 'leaders') localStorage.setItem('seven-ages:mapZoom', '4')
else localStorage.setItem('seven-ages:mapZoom', '2')
if (params.get('gridZoom')) localStorage.setItem('seven-ages:gridZoomX', params.get('gridZoom')!)
const layout = JSON.parse(localStorage.getItem('seven-ages:tableLayout:v2') ?? '{}')
localStorage.setItem('seven-ages:tableLayout:v2', JSON.stringify({ ...layout, openStacks: scene === 'stacks' || scene === 'leaders', mapView: params.get('view') ?? undefined }))

const reader = createGameLogBuilder(genesis)
reader.build(state.actionHistory)
const stateAfter = async (index: number) => {
  const steps = reader.stateAfter(index)
  let step = steps.next()
  while (!step.done) step = steps.next()
  return step.value
}

const chip = 'rounded bg-neutral-800 px-2 py-1 text-xs text-neutral-200'
const platform: PlatformSlots = {
  title: `Harness · ${scene}`,
  menu: <button className={chip}>☰</button>,
  nextGame: null,
  history: (
    <span className="flex gap-1">
      <button className={chip}>↶</button>
      <button className={chip}>↷</button>
      <button className={chip}>History</button>
    </span>
  ),
  reviewBanner: null,
  notices: null,
  chat: () => <p className="text-xs text-neutral-400">Chat goes here.</p>,
  chatUnread: 2,
  computerPlayers: scene === 'goals' || scene === 'why' ? state.players.filter((p) => p.id !== seat).map((p) => p.id) : [],
  reportMove: async (report) => {
    console.info('bad move', JSON.stringify(report))
    return { ok: true }
  },
  pastStates: async () => replayedPast(genesis, state.actionHistory),
  logEvents: buildGameLogFrom(genesis, state.actionHistory),
  stateAfter,
  reviewAt: (i) => console.info('review after', i),
  undoFrom: (i) => console.info('undo from', i),
  log: (
    <ul className="flex flex-col gap-1 text-xs text-neutral-300">
      {state.game.lastEvents.map((x, i) => (
        <li key={i}>{x}</li>
      ))}
    </ul>
  ),
}

/** The others' moves coming in one by one, as a room with computer players has them (view/table/Live.tsx). */
function LiveHarness() {
  const [script] = useState(() => {
    const c = SPECIAL_CASES.find((x) => x.id === params.get('case'))
    return c ? runCase(c).frames.map((f) => f.state) : null
  })
  const [s, setS] = useState(() => script?.[0] ?? playUntil((x) => x.game.turn >= Number(params.get('turn') ?? 4)))
  const me = s.turnOrder[Number(params.get('seat') ?? (script ? 1 : 0))]
  const computers = s.turnOrder.filter((p) => p !== me)
  const [live] = useState(() => createGameLogBuilder(script?.[0] ?? genesis))
  const next = s.pendingPlayerIds.find((p) => p !== me) ?? (params.has('auto') ? s.pendingPlayerIds[0] : undefined)
  useEffect(() => {
    if (script) {
      const then = script.find((x) => x.actionHistory.length > s.actionHistory.length)
      const id = then && setTimeout(() => setS(then), 400)
      return () => clearTimeout(id)
    }
    if (!next || s.status !== 'active') return
    const id = setTimeout(() => setS(play(s, eagerMove(next === me ? s : { ...s, pendingPlayerIds: [next] }, 1 + (s.actionHistory.length % 5)), 100 + s.actionHistory.length)), 400)
    return () => clearTimeout(id)
  }, [s, next, me, script])
  const events = useMemo(() => live.build(s.actionHistory), [live, s])
  const seats = s.players.map((p, i) => ({ id: p.id, display_name: p.displayName, color: COLOURS[i % 4] }))
  const boardAfter = async (index: number) => {
    const steps = live.stateAfter(index)
    let step = steps.next()
    while (!step.done) step = steps.next()
    return step.value
  }
  return (
    <div className="fixed inset-0 flex h-[100dvh] flex-col overflow-hidden bg-neutral-950 text-neutral-100">
      <GameView
        state={s}
        players={seats}
        myPlayerId={me}
        submitting={false}
        onAction={(a) => {
          try {
            setS(play(s, a))
          } catch (e) {
            console.warn((e as Error).message)
          }
        }}
        platform={{ ...platform, computerPlayers: computers, logEvents: events, stateAfter: boardAfter }}
      />
    </div>
  )
}

function Harness() {
  const [s, setS] = useState(viewed)
  // "Best move": a turn played again on the side, as GamePage.tsx has it; going on from it only leaves it here.
  const { run, begin, play: playAside, undo, end } = useReplay()
  const seats = state.players.map((p, i) => ({ id: p.id, display_name: p.displayName, color: COLOURS[i % 4] }))
  if (run) {
    const { playerId } = run.start
    const replay = { playerId, moves: run.moves, done: run.done, answering: run.answering, error: run.error, undo: run.moves.length ? undo : null, takesBack: state.actionHistory.length - run.start.from, playOn: end, leave: end, save: async (comment: string) => (console.info('best move', comment, JSON.stringify(run.moves)), { ok: true as const }) }
    return (
      <div className="fixed inset-0 flex h-[100dvh] flex-col overflow-hidden bg-neutral-950 text-neutral-100">
        <GameView key="replay" state={run.states[run.states.length - 1] as GameState} players={seats} myPlayerId={playerId} submitting={false} onAction={playAside} platform={{ ...platform, menu: null, history: null, chat: null, logEvents: undefined, reportMove: null, undo: replay.undo, replay }} />
      </div>
    )
  }
  const startReplay: PlatformSlots['startReplay'] = async (from) => {
    begin(from, (await stateAfter(from.from - 1))!)
    return { ok: true }
  }
  return (
    <div className="fixed inset-0 flex h-[100dvh] flex-col overflow-hidden bg-neutral-950 text-neutral-100">
      <GameView
        state={s}
        players={seats}
        myPlayerId={seat}
        submitting={false}
        onAction={(a) => {
          try {
            const next = play(state, a)
            setS({ ...next, game: redact({ ...next, hiddenInformationEnabled: true }, seat) })
          } catch (e) {
            console.warn((e as Error).message)
          }
        }}
        platform={{ ...platform, startReplay }}
      />
    </div>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {scene === 'live' ? <LiveHarness /> : <Harness />}
  </StrictMode>,
)

// ------------------------------------------------------------ scripted clicks

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
const area = (id: string) => document.querySelector(`[data-area="${id}"]`)
const click = (el: Element | null | undefined) => el?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
const hover = (el: Element | null | undefined) => {
  el?.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))
  el?.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: 900, clientY: 420 }))
}

/** Scroll the map so an area sits in the middle. */
function centreOn(id: string) {
  const a = state.game.map.areas.find((x) => x.id === id)
  const box = [...document.querySelectorAll('div')].find((d) => d.classList.contains('overflow-auto') && d.querySelector('svg [data-area]'))
  if (!a || !box) return
  // The grid map: bring the area's square in the middle copy into view.
  if (box.querySelector('svg[aria-label^="Grid map"]')) return document.querySelectorAll(`[data-area="${id}"]`)[1]?.scrollIntoView({ block: 'center', inline: 'center' })
  const w = state.game.map.width ?? 1000
  const h = state.game.map.height ?? 600
  box.scrollLeft = (a.x / w) * box.scrollWidth - box.clientWidth / 2
  box.scrollTop = (a.y / h) * box.scrollHeight - box.clientHeight / 2
}

async function script() {
  await wait(600)
  const g = state.game
  const s = g.step
  const mine = Object.values(g.units).filter((u) => g.empires[u.empireId]?.owner === seat)
  if ((scene === 'build' && s.kind === 'build') || (scene === 'setup' && s.kind === 'setup')) {
    const target = s.kind === 'build' ? Object.entries(g.areas).find(([, a]) => a.heldBy === s.empireId)?.[0] : s.kind === 'setup' ? cardById(g.empires[s.empireId].cardId).empire.starts[0] : undefined
    if (target) {
      centreOn(target)
      await wait(200)
      click(area(target))
    }
    // Plan two builds (nothing is sent until the finish button).
    for (let i = 0; i < 2; i++) {
      await wait(300)
      click([...document.querySelectorAll('button')].find((x) => /\$\d/.test(x.textContent ?? '') && !x.disabled && !(x.textContent ?? '').includes('elite')))
    }
  }
  if ((scene === 'move' || scene === 'area' || scene === 'disorder') && s.kind === 'move') {
    // Destination first: the one most areas can send units to, then one of those areas and one of its units, so the map shows a To, a From and areas still to add.
    const [to, from] = [...reachers(state, s.player, [])].map(([a, rs]) => [a, [...new Set(rs.map((r) => r.start))]] as const).sort((a, b) => b[1].length - a[1].length)[0] ?? []
    if (to && from) {
      centreOn(to)
      await wait(200)
      click(area(to))
      await wait(300)
      click(area(from[0]))
      await wait(300)
      click(document.querySelector('button[aria-label*=" going"]'))
      if (scene === 'disorder') {
        await wait(300)
        click([...document.querySelectorAll('button')].find((b) => /^Submit /.test(b.textContent ?? '')))
      }
    }
  }
  if (scene === 'arrows') centreOn(g.map.areas.find((a) => a.name === (params.get('at') ?? 'Eastern Mediterranean'))!.id)
  if (attackOn && scene === 'attack') {
    const press = async (label: RegExp) => {
      const b = [...document.querySelectorAll('button')].filter((x) => label.test(x.getAttribute('aria-label') ?? ''))
      for (const x of b) (click(x), await wait(300))
    }
    const name = g.map.areas.find((a) => a.id === attackOn)!.name
    await press(new RegExp(`^Move to ${name}: `))
    await press(/^From /)
    await press(/ from .*: 0 of \d+ going/)
    centreOn(attackOn)
  }
  if (scene === 'combat') {
    for (let i = 0; i < 3; i++) {
      click([...document.querySelectorAll('button')].find((b) => b.title === 'Commit one (to the front line)'))
      await wait(150)
    }
  }
  if (scene === 'history' || scene === 'battles') {
    const mode = scene === 'history' ? 'History' : 'Battles'
    const button = (text: string) => [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === text)
    // A phone's mode bar is folded at first.
    if (!button(mode)?.hasAttribute('aria-pressed')) click(document.querySelector('[title="Map view, mode and layers"]'))
    await wait(200)
    click([...document.querySelectorAll('[aria-label="Map mode"] button')].find((b) => b.textContent === mode))
  }
  if (scene === 'goals') {
    click(document.querySelector('button[aria-label^="Open the orders"]'))
    await wait(300)
    click([...document.querySelectorAll('[role="tab"]')].find((b) => b.textContent === 'Goals'))
  }
  if (scene === 'past') {
    // A phone's tabs are folded away at first.
    click(document.querySelector('button[aria-label^="Open the orders"]'))
    await wait(300)
    click([...document.querySelectorAll('[role="tab"]')].find((b) => b.textContent === 'Empire history'))
  }
  if (scene === 'trade') click([...document.querySelectorAll('[aria-label="Your hand"] button')][0])
  if (scene === 'leaders') {
    const first = Object.values(g.leaders)[0]
    if (first) centreOn(first.area)
  }
  if (scene === 'stacks' || scene === 'busy' || scene === 'busy-far') {
    const own = mine[0]?.area ?? Object.keys(g.areas).find((a) => g.areas[a].heldBy)
    const target = scene === 'stacks' ? own : (g.map.areas.find((a) => a.name === 'Asia Minor' || a.name === 'Anatolia')?.id ?? own)
    if (target) centreOn(target)
    if (scene === 'stacks') {
      await wait(300)
      const theirs = [...document.querySelectorAll('svg [data-stack]')].find((el) => el.getAttribute('data-mine') === 'false')
      hover(theirs)
      if (own) hover(area(own))
    }
  }
}
void script()
