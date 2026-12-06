// Focus-group scenarios: starting positions that skip the parts of the game a
// focus group isn't testing, so a group can sit straight down to (say) the
// Deus Vult! rules. Pick one with the `scenario` option when creating a room
// (or `newGame({ options: { scenario } })` in tests). TEST_PLAN.md lists
// which group plays which scenario and what to look for.
//
// A scenario replaces the pre-game set-up (bidding, colours, dealing): each
// player gets a colour in seat order, the cards listed for them plus random
// cards up to 6, and the empires listed, then turn 1 begins as normal.
// Scenarios may also switch options on (`options`), which the room's own
// choices can't turn off.
//
// Everything here runs inside `setup`, so it must be deterministic: hands are
// topped up with the framework's Random only.

import { cardById } from './data/cards/index.ts'
import { COLOURS, counterSetId } from './data/units.ts'
import { chronicle, newId, type Ctx } from './engine/context.ts'
import { drawInto, religionsOf } from './engine/query.ts'
import { beginTurn } from './engine/turn.ts'
import { CE_SCENARIOS } from './scenariosCe.ts'
import type { AreaId, Empire, GameOptions, LeaderType, PlayerId, Religion, Shade } from './types.ts'

export interface ScenarioEmpire {
  /** Seat index (0 = first seat). */
  seat: number
  cardId: number
  shade?: Shade
  level: number
  money?: number
  capital?: AreaId
  /** Units by area. */
  units: Record<AreaId, string[]>
  /** Cities by area (value). */
  cities?: Record<AreaId, number>
  leaders?: { area: AreaId; types: LeaderType[]; name?: string }[]
  /** Artefacts on the card (religions in dominance order, governments, red...). */
  cardArtefacts?: string[]
  /** Map artefacts by area. */
  mapArtefacts?: Record<AreaId, string[]>
  temples?: Record<AreaId, Religion>
  disordered?: AreaId[]
}

export interface Scenario {
  title: string
  focus: string
  description: string
  minPlayers: number
  options?: Partial<GameOptions>
  /** Cards dealt first, per seat (the rest is random up to 6). */
  hands?: Record<number, number[]>
  empires: ScenarioEmpire[]
  /** Glory per seat at the start. */
  glory?: Record<number, number>
}

export const SCENARIOS: Record<string, Scenario> = {
  opening: {
    title: 'Opening turns',
    focus: 'FG-1 Turn structure & Start empire',
    description: 'No bidding: colours by seat, 6 cards each, straight into placing markers for turn 1. For learning the action sequence, Start empire and set-up.',
    minPlayers: 2,
    hands: { 0: [1, 9], 1: [2, 4], 2: [3, 10], 3: [7, 8] },
    empires: [],
  },
  'production-trade': {
    title: 'Production and trade',
    focus: 'FG-2 Production, maintenance & Trade',
    description: 'Each player runs an established age-1/2 empire with cities and units. Test income, maintenance, building, and trading cards for progress.',
    minPlayers: 2,
    empires: [
      { seat: 0, cardId: 1, level: 5, money: 12, capital: 'egypt', units: { egypt: ['spear', 'spear', 'archer'], nubia: ['spear'] }, cities: { egypt: 3 } },
      { seat: 1, cardId: 2, level: 4, money: 10, capital: 'mesopotamia', units: { mesopotamia: ['spear', 'spear'], persia: ['archer'] }, cities: { mesopotamia: 3 } },
      { seat: 2, cardId: 5, level: 4, money: 15, capital: 'palestine', units: { palestine: ['spear'], eastMed: ['galley'] }, cities: { palestine: 1 } },
      { seat: 3, cardId: 8, level: 6, money: 12, capital: 'huangHe', units: { huangHe: ['spear', 'chariot'], yangtze: ['spear'] }, cities: { huangHe: 3 } },
    ],
  },
  conflict: {
    title: 'Border war',
    focus: 'FG-3 Manoeuvre & conflict',
    description: 'Romans and Celts face each other across the Alps with leaders, a fort and a river. Test movement, crossing, conflict rounds, retreats, Tacticians and Strategists.',
    minPlayers: 2,
    options: { pursuit: true },
    empires: [
      { seat: 0, cardId: 12, level: 12, money: 20, capital: 'latium', units: { latium: ['sword', 'sword'], padania: ['sword', 'sword', 'archer', 'ltHorse'] }, cities: { latium: 3 }, leaders: [{ area: 'padania', types: ['tactician'] }] },
      { seat: 1, cardId: 9, level: 10, money: 15, capital: 'gallia', units: { gallia: ['sword', 'sword'], burgundy: ['sword', 'sword', 'archer', 'chariot'], germania: ['spear'] }, cities: { gallia: 1 }, leaders: [{ area: 'burgundy', types: ['strategist'] }] },
      { seat: 2, cardId: 14, level: 11, money: 12, capital: 'thracia', units: { thracia: ['sword', 'ltHorse', 'ltHorse'], epirus: ['spear'] }, cities: { thracia: 1 } },
      { seat: 3, cardId: 4, level: 10, money: 12, capital: 'anatolia', units: { anatolia: ['spear', 'chariot', 'chariot'] }, cities: { anatolia: 1 } },
    ],
  },
  artefacts: {
    title: 'Age of discovery (Option 16)',
    focus: 'FG-4 Civilise & artefact effects (rule 16)',
    description: 'Age-4/5 empires holding prerequisites (Renaissance, Paved roads) and hands full of artefacts: test prerequisites, blue markers, Dark ages, governments and their effects.',
    minPlayers: 2,
    options: { artefactEffects: true },
    hands: { 0: [27, 33, 41], 1: [21, 38, 42], 2: [28, 45], 3: [36, 63] },
    empires: [
      { seat: 0, cardId: 34, level: 26, money: 40, capital: 'gallia', units: { gallia: ['spear', 'spear'], burgundy: ['spear', 'knight'] }, cities: { gallia: 5, burgundy: 1 }, leaders: [{ area: 'gallia', types: ['scientist'] }], mapArtefacts: { burgundy: ['renaissance'] }, cardArtefacts: ['christianity'] },
      { seat: 1, cardId: 32, level: 24, money: 35, capital: 'castile', units: { castile: ['spear', 'spear'], andalucia: ['spear'], westMed: ['shipOfTheLine'] }, cities: { castile: 3, andalucia: 3 }, leaders: [{ area: 'castile', types: ['artist'] }], cardArtefacts: ['christianity'] },
      { seat: 2, cardId: 31, level: 25, money: 30, capital: 'anatolia', units: { anatolia: ['spear', 'knight'], thracia: ['spear', 'spear'] }, cities: { anatolia: 3, thracia: 3 }, mapArtefacts: { thracia: ['pavedRoads'] }, cardArtefacts: ['islam'] },
      { seat: 3, cardId: 37, level: 27, money: 30, capital: 'huangHe', units: { huangHe: ['spear', 'spear'], yangtze: ['spear'] }, cities: { huangHe: 5, yangtze: 3 }, leaders: [{ area: 'huangHe', types: ['philosopher'] }], cardArtefacts: ['confucianism'] },
    ],
  },
  'deus-vult': {
    title: 'Deus Vult! (Option 12)',
    focus: 'FG-5 Religion, temples & Deus Vult! (rule 12, with rule 16)',
    description: 'Christian, Islamic and Jewish empires around the Holy Land with temples, Religious leaders and a Defender of the faith. Test temples, religious value, temple glory, discarding faith, holy war and heresy.',
    minPlayers: 2,
    options: { deusVult: true, artefactEffects: true },
    hands: { 0: [64, 22], 1: [53, 23], 2: [54, 19], 3: [30, 21] },
    empires: [
      { seat: 0, cardId: 22, level: 16, money: 25, capital: 'thracia', units: { thracia: ['spear', 'spear'], anatolia: ['spear', 'knight'] }, cities: { thracia: 5, anatolia: 1 }, leaders: [{ area: 'thracia', types: ['religious'] }], cardArtefacts: ['christianity', 'defenderOfFaith'], temples: { thracia: 'christianity', anatolia: 'christianity' } },
      { seat: 1, cardId: 53, level: 17, money: 25, capital: 'mesopotamia', units: { mesopotamia: ['spear', 'spear'], arabia: ['spear'], mecca: ['spear'] }, cities: { mesopotamia: 3 }, cardArtefacts: ['islam'], temples: { mesopotamia: 'islam', mecca: 'islam' } },
      { seat: 2, cardId: 54, level: 15, money: 15, capital: 'caucasus', units: { caucasus: ['spear', 'knight'], palestine: ['spear'] }, cities: { caucasus: 1, palestine: 1 }, leaders: [{ area: 'palestine', types: ['religious'] }], cardArtefacts: ['judaism'], temples: { palestine: 'judaism' } },
      { seat: 3, cardId: 21, level: 15, money: 20, capital: 'gallia', units: { gallia: ['spear', 'knight'], burgundy: ['spear'] }, cities: { gallia: 3 }, cardArtefacts: ['christianity'], temples: { gallia: 'christianity' } },
    ],
  },
  endgame: {
    title: 'The last age',
    focus: 'FG-6 Harvest glory & game end',
    description: 'Age-7 empires close to level 49 and a close glory race: test Harvest scoring, buying glory, hocking, passing 49 and the end of the game.',
    minPlayers: 2,
    options: { hocking: true },
    glory: { 0: 60, 1: 58, 2: 55, 3: 61 },
    empires: [
      { seat: 0, cardId: 41, level: 47, money: 120, capital: 'germania', units: { germania: ['tank', 'motorised'], polonia: ['rifle'] }, cities: { germania: 7, polonia: 3 } },
      { seat: 1, cardId: 42, level: 46, money: 150, capital: 'newEngland', units: { newEngland: ['tank', 'rifle'], mexico: ['rifle'], atlantic: ['battleship'] }, cities: { newEngland: 7 } },
      { seat: 2, cardId: 46, level: 45, money: 90, capital: 'muscovy', units: { muscovy: ['tank', 'tank'], ukraine: ['rifle'], siberia: ['rifle'] }, cities: { muscovy: 7, ukraine: 3 } },
      { seat: 3, cardId: 48, level: 48, money: 80, capital: 'huangHe', units: { huangHe: ['rifle', 'rifle'], yangtze: ['motorised'] }, cities: { huangHe: 7, yangtze: 5 } },
    ],
  },
  // The same situations on the real CE map with the CE deck (scenariosCe.ts).
  ...CE_SCENARIOS,
}

function placeEmpire(ctx: Ctx, player: PlayerId, s: ScenarioEmpire): Empire {
  const g = ctx.g
  const card = cardById(s.cardId)
  const colour = g.players[player].colour ?? COLOURS[0]
  const id = newId(ctx, 'e')
  const age = Math.ceil(s.level / 7)
  const e: Empire = {
    id,
    cardId: s.cardId,
    owner: player,
    counterSet: counterSetId(colour, s.shade ?? 'light'),
    name: card.empire.name,
    level: s.level,
    money: s.money ?? card.empire.money,
    capital: null,
    homeland: null,
    elites: card.empire.elites ?? 0,
    cardArtefacts: [...(s.cardArtefacts ?? [])],
    plusGo: 0,
    plusGoUsedTurn: 0,
    noCavalry: false,
    noShips: false,
    usedWildTurn: 0,
    tradedTurn: 0,
    startedTurn: 0,
    startAge: age,
    lostAreaTurn: 0,
    defendedAgainst: [],
    renouncedReligions: [],
    passed49At: null,
  }
  g.empires[id] = e
  // Take the empire's card out of every hand (it is in play now).
  for (const p of Object.values(g.players)) p.hand = p.hand.filter((c) => c !== s.cardId)
  for (const [area, types] of Object.entries(s.units)) {
    for (const type of types) {
      const uid = newId(ctx, 'u')
      g.units[uid] = { id: uid, empireId: id, type, set: e.counterSet, area, mp: 0 }
    }
    g.areas[area].heldBy = id
  }
  for (const [area, value] of Object.entries(s.cities ?? {})) g.areas[area].city = value
  if (s.capital) {
    e.capital = s.capital
    e.homeland = s.capital
    g.areas[s.capital].capitalOf = id
    if (!g.areas[s.capital].city) g.areas[s.capital].city = 1
  }
  for (const l of s.leaders ?? []) {
    const lid = newId(ctx, 'l')
    const name = l.name ?? l.types.map((t) => t[0].toUpperCase() + t.slice(1)).join('-')
    g.leaders[lid] = { id: lid, counter: `scenario-${lid}`, name, types: l.types, named: Boolean(l.name), empireId: id, area: l.area }
  }
  for (const [area, ids] of Object.entries(s.mapArtefacts ?? {})) {
    for (const a of ids) {
      g.areas[area].artefacts.push({ id: a, empireId: id })
      // Blue artefacts put their marker on the Progress track (08.023).
      if (['renaissance', 'printing', 'industrialRevolution', 'pavedRoads', 'railways', 'radio', 'computing', 'rutters', 'satellites', 'universalSuffrage'].includes(a) && g.blueMarkers[a] === undefined) g.blueMarkers[a] = Math.min(50, s.level + (7 - age))
    }
  }
  for (const [area, religion] of Object.entries(s.temples ?? {})) g.areas[area].temple = { religion, empireId: id }
  for (const area of s.disordered ?? []) g.areas[area].disordered = true
  if (e.cardArtefacts.includes('defenderOfFaith')) e.defenderOfFaith = religionsOf(e)[0]
  return e
}

/** Options a scenario switches on (applied by `setup` before anything else). Scenarios are laid out on the sample map unless their own options pick another (the CE ones, scenariosCe.ts). */
export function scenarioOptions(id: string | null): Partial<GameOptions> {
  if (!id || !SCENARIOS[id]) return {}
  return { map: 'sample', ...SCENARIOS[id].options }
}

/** Builds the scenario's position on a fresh game and begins turn 1. */
export function applyScenario(ctx: Ctx, id: string): void {
  const s = SCENARIOS[id]
  const g = ctx.g
  const seats = ctx.seats
  seats.forEach((p, i) => {
    g.players[p].colour = COLOURS[i % COLOURS.length]
    g.players[p].glory = s.glory?.[i] ?? 0
  })
  g.colourOrder = [...seats]
  g.firstPlayer = seats[0]
  // Cards for the scenario first (if this game's deck has them), then empires, then top up hands.
  const inDeck = new Set(g.cardIds)
  const taken = new Set(s.empires.filter((e) => e.seat < seats.length).map((e) => e.cardId))
  seats.forEach((p, i) => {
    g.players[p].hand = (s.hands?.[i] ?? []).filter((c) => inDeck.has(c) && !taken.has(c))
  })
  for (const e of s.empires) if (e.seat < seats.length && inDeck.has(e.cardId)) placeEmpire(ctx, seats[e.seat], e)
  for (const p of seats) drawInto(ctx, p, Math.max(0, 6 - g.players[p].hand.length))
  chronicle(ctx, { kind: 'scenario', when: 'setup', text: `The chronicle opens on a world already in motion: ${s.title}.`, data: { scenario: id } })
  beginTurn(ctx)
}
