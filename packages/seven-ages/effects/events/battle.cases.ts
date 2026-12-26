// Events played while a battle is fought. Every card of the deck is worth the
// same in most of these cases, so a round's totals are what the units and the
// events make them.

import { battleOver, by, check, cityIs, disordered, endMovement, flip, holds, march, modifier, Name, placeName, play, refuse, rounds, unitsIn, until, waitsFor, world, type Check, type EffectCase, type EmpireSpec, type Move, type ScriptStep, type Seat, type WorldSpec } from '../kit.ts'
import type { GameState } from '../../src/rules.ts'
import type { Conflict } from '../../src/types.ts'
import { armyIs, event, mayPlay, passWindow } from './parts.ts'

const now = (s: GameState): Conflict | null => (s.game.step.kind === 'conflicts' ? s.game.step.conflict ?? null : null)

type Units = [string, number][]

/** Red's `army` marches from Gaul into Gascony, open land of Blue's, where `foe` stands; one Chariot stays in Gaul. The battle has begun when the script starts. */
function battle(o: { id: string; title: string; covers: string[]; army: Units; foe: Units; hand?: (string | number)[]; theirs?: (string | number)[]; deck?: number[]; red?: Partial<EmpireSpec>; blue?: Partial<EmpireSpec>; world?: Partial<WorldSpec>; leaders?: boolean; script: ScriptStep[] }): EffectCase {
  return {
    id: o.id,
    title: o.title,
    covers: o.covers,
    start: () => world({
      deck: o.deck ?? [3],
      markers: [['red', 'manoeuvre'], ['green', 'civilise']],
      ...o.world,
      red: { areas: ['gaul'], ...o.red, units: { gaul: [...o.army, ['chariot', 1]], ...o.red?.units } },
      blue: { areas: ['normandy', 'gascony'], ...o.blue, units: { gascony: o.foe, ...o.blue?.units } },
      hands: { red: o.hand ?? [], blue: o.theirs ?? [] },
    }),
    script: [
      play('Red manoeuvres.', flip('red', 'manoeuvre')),
      play('Its army marches into Gascony, and one Chariot stays in Gaul.', by('red', (s) => ({ type: 'MOVE', unitIds: Object.values(s.game.units).filter((u) => u.empireId === 'red' && u.area === 'gaul' && u.type !== 'chariot').map((u) => u.id), leaderIds: Object.values(s.game.leaders).filter((l) => l.empireId === 'red' && l.area === 'gaul').map((l) => l.id), path: ['gascony'] }))),
      play('Red moves no more, and the battle begins.', endMovement('red')),
      ...o.script,
    ],
  }
}

/** Commit some of a side's units: how many of each type (`{ spear: 1 }`), or all of them. */
const commit = (seat: Seat, what: Record<string, number> | 'all' = 'all', more: object | ((s: GameState) => object) = {}): Move =>
  by(seat, (s) => {
    const c = now(s)!
    const side = c.active.empireId === seat ? c.active : c.defender
    const free = Object.values(s.game.units).filter((u) => u.empireId === seat && u.area === c.area && !side.setAside.includes(u.id))
    const unitIds = what === 'all' ? free.map((u) => u.id) : Object.entries(what).flatMap(([type, n]) => free.filter((u) => u.type === type).slice(0, n).map((u) => u.id))
    return { type: 'COMMIT', prompt: c.prompt, unitIds, tactician: false, ...(typeof more === 'function' ? more(s) : more) }
  })
/** Nothing more is played before this round. */
const goOn = (seat: Seat): ScriptStep => play(`${Name(seat)} plays nothing more.`, passWindow(seat))
const keepCard = (seat: Seat): Move => by(seat, { type: 'REDRAW', redraw: false })
const retreat = (seat: Seat, yes: boolean): Move => by(seat, { type: 'RETREAT', retreat: yes })

/** Front and support of a side's units in a round (1 is the first), front line first. */
const values = (text: string, round: number, side: 'active' | 'defender', want: { front: number; support: number }[]): Check =>
  check(text, (s) => rounds(s)[round - 1]?.[side].detail?.units.map((u) => ({ front: u.front, support: u.support })), want)
const lostRound = (round: number, want: 'active' | 'defender' | 'both'): Check =>
  check(want === 'both' ? `Round ${round} is a tie` : `${want === 'active' ? 'Red' : 'Blue'} loses round ${round}`, (s) => rounds(s)[round - 1]?.loser, want)
const totals = (round: number, red: number, blue: number): Check => check(`Round ${round}: Red ${red}, Blue ${blue}`, (s) => [rounds(s)[round - 1]?.active.total, rounds(s)[round - 1]?.defender.total], [red, blue])
const over = check('The battle is over', (s) => battleOver(s))
const markersOf = (seat: Seat, n: number): Check =>
  check(`${Name(seat)} has ${n ? `${n} conflict disorder marker${n > 1 ? 's' : ''}` : 'no conflict disorder marker'}`, (s) => { const c = now(s); return c ? (c.active.empireId === seat ? c.active : c.defender).conflictDisorder : null }, n)
const v = (front: number, support: number) => ({ front, support })

/** A card for one kind of unit: in the first round and still in the second. `foes` fall one a round. */
function better(o: { id: string; no: number; card: string; title: string; type: string; plain: [number, number]; with: [number, number]; other: string; otherIs: [number, number] }): EffectCase {
  return battle({
    id: `C${o.no}-1a`,
    title: `${o.card}: ${o.title}`,
    covers: [`C${o.no}-1`, `C${o.no}-2`],
    army: [[o.type, 1], [o.other, 1]],
    foe: [['spear', 1]],
    hand: [o.card],
    script: [
      play(`Red plays ${o.card}.`, event('red', o.card, 'red')),
      goOn('red'),
      play('It commits both its units. Blue’s Spear has no choice.', commit('red'), check('One of each is as strong as it should be', (s) => JSON.stringify([...(rounds(s)[0]?.active.detail?.units ?? [])].sort((a, b) => a.type.localeCompare(b.type)).map((u) => [u.type, u.front, u.support])), JSON.stringify([[o.type, ...o.with], [o.other, ...o.otherIs]].sort((a, b) => String(a[0]).localeCompare(String(b[0])))))),
    ],
  })
}

/** Red marches one unit of its army from `from` by `path` into an area of Blue's, and a card is played on that area before the first round. The two single units then meet. */
function assault(o: { id: string; title: string; covers: string[]; red: EmpireSpec; blue: EmpireSpec; path: string[]; by?: Seat; card?: string; on?: string; say: string; units?: string[]; checks: Check[] }): EffectCase {
  const [from] = o.red.areas
  const area = o.path[o.path.length - 1]
  const seat = o.by ?? 'red'
  return {
    id: o.id,
    title: o.title,
    covers: o.covers,
    start: () => world({ deck: [3], markers: [['red', 'manoeuvre'], ['green', 'civilise']], red: o.red, blue: o.blue, hands: o.card ? { [seat]: [o.card] } : {} }),
    script: [
      play('Red manoeuvres.', flip('red', 'manoeuvre')),
      play(`It goes to ${placeName(area)}.`, by('red', { type: 'MOVE', unitIds: o.units ?? [`red-${from}-spear-1`], leaderIds: [], path: o.path })),
      play('Red moves no more, and the battle begins.', endMovement('red'), ...(o.card || o.units ? [] : o.checks)),
      ...(o.card ? [play(`${Name(seat)} plays ${o.card}.`, event(seat, o.card, o.on ?? area)), play(o.say, passWindow(seat), ...(o.units ? [] : o.checks))] : []),
      ...(o.units ? [play('The Spear and the Galley fight together.', commit('red'), ...o.checks)] : []),
    ],
  }
}

const swords = (n: number): Units => [['sword', n]]
const spears = (n: number): Units => [['spear', n]]

/** Where Red attacks: over a river, from the sea, over a strait, against walls, up a mountain. */
const river = { red: { areas: ['burgundy'], units: { burgundy: [['spear', 2]] } } satisfies EmpireSpec, blue: { areas: ['greece', 'blackForest'] }, path: ['blackForest'] }
const invasion = { red: { areas: ['rome'], units: { rome: [['spear', 2], ['galley', 1]] } } satisfies EmpireSpec, blue: { areas: ['greece', 'corsicaSardinia'] }, path: ['westernMediterranean', 'corsicaSardinia'], units: ['red-rome-spear-1', 'red-rome-galley-1'] }
const strait = { red: { areas: ['thracia'], units: { thracia: [['spear', 2]] } } satisfies EmpireSpec, blue: { areas: ['syria', 'asiaMinor'] }, path: ['asiaMinor'] }
const walls = { red: { areas: ['gaul'], units: { gaul: [['spear', 2]] } } satisfies EmpireSpec, blue: { areas: ['normandy', 'gascony'], cities: { gascony: 3 }, forts: ['gascony'] }, path: ['gascony'] }
const hill = { red: { areas: ['cisalpine'], units: { cisalpine: [['spear', 2]] } } satisfies EmpireSpec, blue: { areas: ['burgundy', 'alps'] }, path: ['alps'] }

export const cases: EffectCase[] = [
  // ------------------------------------------------------------ stronger units
  better({ id: 'cataphracts', no: 31, card: 'Cataphracts', title: 'the cavalry stronger', type: 'knight', plain: [6, 4], with: [7, 5], other: 'spear', otherIs: [2, 2] }),
  better({ id: 'darkening', no: 82, card: 'Darkening the sun', title: 'the archers stronger', type: 'archer', plain: [0, 4], with: [1, 5], other: 'spear', otherIs: [2, 2] }),
  better({ id: 'bands', no: 106, card: 'Trained Bands', title: 'the infantry stronger', type: 'spear', plain: [2, 2], with: [3, 3], other: 'knight', otherIs: [6, 4] }),
  better({ id: 'backbone', no: 111, card: 'Backbone', title: 'every front stronger', type: 'archer', plain: [0, 4], with: [1, 4], other: 'spear', otherIs: [3, 2] }),
  battle({
    id: 'C88-1a',
    title: 'Crossing the T: ships in port stronger',
    covers: ['C88-1', 'C88-2'],
    army: swords(1),
    foe: [['galley', 1], ['spear', 1]],
    theirs: ['Crossing the T'],
    script: [
      play('Blue has a Galley in Gascony, and plays Crossing the T.', event('blue', 'Crossing the T', 'blue')),
      goOn('blue'),
      play('Blue commits the Galley and its Spear against Red’s one Sword.', commit('blue'), values('The Galley fights with 5 and 2 instead of 3 and 1, the Spear with 2 and 2 as ever', 1, 'defender', [v(5, 2), v(2, 2)])),
    ],
  }),
  battle({
    id: 'C31-3a',
    title: 'Cataphracts: to the end of the battle',
    covers: ['C31-3'],
    army: [['knight', 2]],
    foe: spears(2),
    hand: ['Cataphracts'],
    script: [
      play('Red plays Cataphracts.', event('red', 'Cataphracts', 'red')),
      goOn('red'),
      play('It commits one Knight,', commit('red', { knight: 1 })),
      play('Blue one Spear, which falls.', commit('blue', { spear: 1 }), values('Red’s Knight fights with 7 and 5', 1, 'active', [v(7, 5)]), lostRound(1, 'defender')),
      until('The last of each meet.', battleOver, values('Red’s second Knight too', 2, 'active', [v(7, 5)])),
    ],
  }),

  battle({
    id: 'C31-4a',
    title: 'Cataphracts: elephants as well',
    covers: ['C31-4'],
    army: [['elephant', 1]],
    foe: spears(1),
    hand: ['Cataphracts'],
    script: [
      play('Red plays Cataphracts.', event('red', 'Cataphracts', 'red')),
      goOn('red'),
      until('Its Elephant, which fights with 3 and 2 otherwise, has 4 and 3.', battleOver, values('Red’s Elephant fights with 4 and 3', 1, 'active', [v(4, 3)])),
    ],
  }),

  // ------------------------------------------------------------ Outflank
  battle({
    id: 'C64-1a',
    title: 'Outflank: units around the flank',
    covers: ['C64-1', 'C64-2'],
    army: spears(4),
    foe: swords(2),
    hand: ['Outflank'],
    deck: [2],
    script: [
      play('Red means to outflank Blue.', event('red', 'Outflank', 'red')),
      goOn('red'),
      play('It commits 1 Spear, and sends the other 3 around the flank.', commit('red', { spear: 1 }, { outflank: ['red-gaul-spear-2', 'red-gaul-spear-3', 'red-gaul-spear-4'] })),
      play('Blue commits 1 Sword. Red picks a 2: 2 Spears get round and fight doubled, the third is lost.', commit('blue', { sword: 1 }), values('2 Spears with 4 and 4, 1 with 2 and 2', 1, 'active', [v(2, 2), v(4, 4), v(4, 4)]), unitsIn('red', 'gascony', 3)),
    ],
  }),
  battle({
    id: 'C64-3a',
    title: 'Outflank: a Tactician and a Strategist show the way',
    covers: ['C64-3'],
    army: spears(5),
    foe: swords(2),
    hand: ['Outflank'],
    deck: [2],
    red: { leaders: { gaul: ['tactician', 'strategist'] } },
    script: [
      play('Red means to outflank Blue.', event('red', 'Outflank', 'red')),
      goOn('red'),
      play('Its Tactician keeps the card picked.', keepCard('red')),
      play('Red commits 1 Spear, and sends 4 around the flank.', commit('red', { spear: 1 }, { outflank: ['red-gaul-spear-2', 'red-gaul-spear-3', 'red-gaul-spear-4', 'red-gaul-spear-5'] })),
      play('Blue commits 1 Sword. Red picks a 2, and counts 1 for each leader: all 4 get round.', commit('blue', { sword: 1 }), unitsIn('red', 'gascony', 5), check('5 Spears fight, 4 of them doubled', (s) => rounds(s)[0]?.active.detail?.units.filter((u) => u.front === 4).length, 4)),
    ],
  }),
  battle({
    id: 'C64-3b',
    title: 'Outflank: with a Tactician alone, 1 more',
    covers: ['C64-3'],
    army: spears(5),
    foe: swords(2),
    hand: ['Outflank'],
    deck: [2],
    red: { leaders: { gaul: ['tactician'] } },
    script: [
      play('Red means to outflank Blue.', event('red', 'Outflank', 'red')),
      goOn('red'),
      play('Its Tactician keeps the card picked.', keepCard('red')),
      play('Red commits 1 Spear, and sends 4 around the flank.', commit('red', { spear: 1 }, { outflank: ['red-gaul-spear-2', 'red-gaul-spear-3', 'red-gaul-spear-4', 'red-gaul-spear-5'] })),
      play('Blue commits 1 Sword. Red picks a 2, and counts 1 for the Tactician: 3 get round, 1 is lost.', commit('blue', { sword: 1 }), unitsIn('red', 'gascony', 4)),
    ],
  }),

  // ------------------------------------------------------------ Kamikaze
  battle({
    id: 'C150-1a',
    title: 'Kamikaze: twice as strong, and lost',
    covers: ['C150-1', 'C150-2', 'C150-3'],
    army: swords(3),
    foe: swords(2),
    hand: ['Kamikaze'],
    script: [
      play('Red calls for volunteers.', event('red', 'Kamikaze', 'red')),
      goOn('red'),
      play('2 Swords go as kamikazes.', commit('red', { sword: 2 }, { kamikaze: true })),
      play('Blue commits one Sword.', commit('blue', { sword: 1 }), values('Red’s Swords fight with 8 and 2 instead of 4 and 1', 1, 'active', [v(8, 2), v(8, 2)]), lostRound(1, 'defender'), unitsIn('red', 'gascony', 1)),
      play('In the second round Red’s last Sword goes as an ordinary one.', commit('red', { sword: 1 }), values('It fights with 4 and 1', 2, 'active', [v(4, 1)])),
    ],
  }),

  // ------------------------------------------------------------ Sun of Austerlitz, Deserter, I Spy!
  battle({
    id: 'C67-1a',
    title: 'Sun of Austerlitz: Red says who fights',
    covers: ['C67-1', 'C67-2'],
    army: swords(3),
    foe: [['sword', 2], ['spear', 2]],
    hand: ['Sun of Austerlitz'],
    script: [
      play('The sun rises for Red.', event('red', 'Sun of Austerlitz', 'red')),
      goOn('red'),
      refuse('Red may name 3 of Blue’s units at most.', commit('red', { sword: 1 }, { force: ['blue-gascony-sword-1', 'blue-gascony-sword-2', 'blue-gascony-spear-1', 'blue-gascony-spear-2'] }), /1, 2 or 3/),
      play('Red commits a Sword, and names both Blue’s Spears.', commit('red', { sword: 1 }, { force: ['blue-gascony-spear-1', 'blue-gascony-spear-2'] })),
      refuse('Blue would rather send its Swords.', commit('blue', { sword: 2 }), /Commit the units named/),
      play('It must send the Spears, and adds a Sword.', commit('blue', { spear: 2, sword: 1 }), check('3 of Blue’s units fight', (s) => rounds(s)[0]?.defender.units.length, 3)),
    ],
  }),
  battle({
    id: 'C69-1a',
    title: 'Deserter: Blue’s plan is betrayed',
    covers: ['C69-1'],
    army: swords(3),
    foe: [['sword', 1], ['spear', 2]],
    hand: ['Deserter'],
    script: [
      play('A deserter from Blue’s army comes to Red.', event('red', 'Deserter', 'blue')),
      play('Red plays nothing more. Blue must commit first.', passWindow('red'), waitsFor('blue')),
      refuse('Red can wait and see.', commit('red'), /commits first/),
      play('Blue commits its 2 Spears, and everybody knows.', commit('blue', { spear: 2 }), check('The game tells what Blue committed', (s) => s.game.lastEvents.some((x) => /commit 2 Spears/.test(x))), waitsFor('red')),
      play('Red sends just enough: 2 Swords.', commit('red', { sword: 2 }), lostRound(1, 'defender')),
    ],
  }),
  battle({
    id: 'C81-1a',
    title: 'I Spy!: the enemy’s card before one commits',
    covers: ['C81-1'],
    army: swords(3),
    foe: swords(2),
    hand: ['I Spy!'],
    script: [
      play('Red has a spy.', event('red', 'I Spy!', 'red')),
      play('Red plays nothing more. The cards are picked, and Red sees Blue’s before it commits.', passWindow('red'), check('Blue’s card lies open to Red', (s) => { const c = now(s); return Boolean(c?.sub === 'commit' && c.defender.card !== null && c.cards?.some((x) => x.effect === 'spy' && x.side === 'active')) }), waitsFor('red', 'blue')),
    ],
  }),

  // ------------------------------------------------------------ Reinforcements
  battle({
    id: 'C90-1a',
    title: 'Reinforcements: from next door, from the second round on',
    covers: ['C90-1', 'C90-2', 'C90-3'],
    army: swords(2),
    foe: spears(2),
    hand: ['Reinforcements'],
    red: { areas: ['gaul', 'aragon'], units: { aragon: spears(3) } },
    script: [
      play('Red has sent for reinforcements.', event('red', 'Reinforcements', 'red')),
      goOn('red'),
      refuse('In the first round they aren’t there yet.', commit('red', { sword: 1 }, { reinforce: { from: 'aragon', unitIds: ['red-aragon-spear-1'] } }), /No reinforcements/),
      play('One of Red’s 2 Swords', commit('red', { sword: 1 })),
      play('beats one of Blue’s Spears.', commit('blue', { spear: 1 }), lostRound(1, 'defender')),
      refuse('Now 3 Spears can’t come from Aragon: the last stays.', commit('red', { sword: 1 }, { reinforce: { from: 'aragon', unitIds: ['red-aragon-spear-1', 'red-aragon-spear-2', 'red-aragon-spear-3'] } }), /all but the last/),
      play('2 come, and one of them fights at once.', commit('red', { sword: 1 }, { reinforce: { from: 'aragon', unitIds: ['red-aragon-spear-1', 'red-aragon-spear-2'] } }), unitsIn('red', 'aragon', 1), unitsIn('red', 'gascony', 4)),
    ],
  }),

  // ------------------------------------------------------------ Treason!, Reserves Forward!
  battle({
    id: 'C118-1a',
    title: 'Treason!: the beaten change sides',
    covers: ['C118-1', 'C118-2'],
    army: swords(5),
    foe: [['archer', 1], ['spear', 4]],
    hand: ['Treason!'],
    script: [
      play('Red has friends in Blue’s camp.', event('red', 'Treason!', 'red')),
      goOn('red'),
      play('It commits 3 Swords,', commit('red', { sword: 3 })),
      play('Blue its Archer, and loses. An Archer goes over to Red.', commit('blue', { archer: 1 }), totals(1, 12, 3), armyIs('red', 'gascony', { sword: 5, archer: 1 }, 'Red has 5 Swords and an Archer')),
      play('In the second round Red commits 1 Sword,', commit('red', { sword: 1 })),
      play('Blue all 4 Spears, and wins. Nobody goes over.', commit('blue'), lostRound(2, 'active'), armyIs('red', 'gascony', { sword: 4, archer: 1 }, 'Red has 4 Swords and an Archer')),
    ],
  }),
  battle({
    id: 'C20-1a',
    title: 'Reserves Forward!: the fallen rise again',
    covers: ['C20-1', 'C20-2'],
    army: swords(2),
    foe: spears(3),
    theirs: ['Reserves Forward!'],
    script: [
      refuse('Nobody has fallen yet.', event('blue', 'Reserves Forward!', 'blue'), /./),
      play('Red commits both its Swords,', commit('red')),
      play('Blue 2 of its 3 Spears, and loses them.', commit('blue', { spear: 2 }), lostRound(1, 'defender'), unitsIn('blue', 'gascony', 1), mayPlay('blue')),
      play('Blue brings its reserves forward: the 2 Spears are back.', event('blue', 'Reserves Forward!', 'blue'), unitsIn('blue', 'gascony', 3)),
    ],
  }),
  battle({
    id: 'C20-1b',
    title: 'Reserves Forward!: even when they were the last',
    covers: ['C20-1'],
    army: swords(2),
    foe: spears(1),
    theirs: ['Reserves Forward!'],
    script: [
      play('Blue’s one Spear faces 2 Swords, and falls. Red would have won.', commit('red'), lostRound(1, 'defender'), unitsIn('blue', 'gascony', 0), mayPlay('blue')),
      play('Blue brings its reserves forward: the Spear is back.', event('blue', 'Reserves Forward!', 'blue'), unitsIn('blue', 'gascony', 1)),
      play('Blue is done, and the battle goes on.', passWindow('blue'), check('A second round is fought', (s) => now(s)?.round, 2)),
    ],
  }),
  battle({
    id: 'C20-1c',
    title: 'Reserves Forward!: or not, and the battle is over',
    covers: ['C20-1'],
    army: swords(2),
    foe: spears(1),
    theirs: ['Reserves Forward!'],
    script: [
      play('Blue’s one Spear faces 2 Swords, and falls.', commit('red'), unitsIn('blue', 'gascony', 0), mayPlay('blue')),
      play('Blue keeps its card for another day.', passWindow('blue'), over, holds('red', 'gascony')),
    ],
  }),

  // ------------------------------------------------------------ Second Wind, Sauve Qui Peut!, Rout
  battle({
    id: 'C114-1a',
    title: 'Second Wind: fresh again',
    covers: ['C114-1', 'C114-2'],
    army: swords(2),
    foe: spears(3),
    hand: ['Second Wind'],
    script: [
      refuse('Red isn’t in any disorder yet.', event('red', 'Second Wind', 'red'), /./),
      play('Red commits all it has.', commit('red')),
      play('Blue commits 1 of 3 Spears. Red wins the round, and is in conflict disorder.', commit('blue', { spear: 1 }), lostRound(1, 'defender'), markersOf('red', 1)),
      play('Red finds its second wind.', event('red', 'Second Wind', 'red'), markersOf('red', 0)),
    ],
  }),
  battle({
    id: 'C163-1a',
    title: 'Sauve Qui Peut!: away without a loss',
    covers: ['C163-1'],
    army: [['knight', 4]],
    foe: spears(3),
    theirs: ['Sauve Qui Peut!'],
    world: { options: { pursuit: true } },
    script: [
      play('Blue plays Sauve Qui Peut!', event('blue', 'Sauve Qui Peut!', 'blue')),
      goOn('blue'),
      play('It retreats before the first round, though nobody is in disorder. Red’s 4 Knights catch nobody.', retreat('blue', true), unitsIn('blue', 'normandy', 4), holds('red', 'gascony')),
    ],
  }),
  battle({
    id: 'C163-2a',
    title: 'Without it the pursuit catches some',
    covers: ['C163-2'],
    army: [['knight', 4]],
    foe: spears(4),
    world: { options: { pursuit: true } },
    script: [
      play('Red commits all 4 Knights,', commit('red')),
      play('Blue 1 Spear, which falls. Now Red is in conflict disorder, and Blue may retreat.', commit('blue', { spear: 1 }), markersOf('red', 1)),
      play('It does. 4 Knights cost it 2 of its 3 Spears.', retreat('blue', true), unitsIn('blue', 'normandy', 2), holds('red', 'gascony')),
    ],
  }),
  ...([
    ['a', 'as many as the card and the leaders say', ['C48-1', 'C48-3'], 2, { red: 1, blue: 0 }, 5, 3],
    ['b', 'fewer with leaders of its own', ['C48-1'], 2, { red: 0, blue: 1 }, 5, 1],
    ['c', 'at least one', ['C48-2'], 0, { red: 0, blue: 1 }, 3, 1],
  ] as [string, string, string[], number, { red: number; blue: number }, number, number][]).map(([x, title, covers, card, leaders, foe, lost]) =>
    battle({
      id: `${covers[0]}${x}`,
      title: `Rout: ${title}`,
      covers,
      army: swords(3),
      foe: spears(foe),
      hand: ['Rout'],
      deck: [card],
      red: leaders.red ? { leaders: { gaul: ['artist'] } } : {},
      blue: leaders.blue ? { leaders: { normandy: ['artist'] } } : {},
      script: [
        play('Red commits all 3 Swords.', commit('red')),
        play(`Blue commits 1 Spear, which falls. Red is in conflict disorder: Blue may retreat, with ${foe - 1} Spears.`, commit('blue', { spear: 1 }), markersOf('red', 1)),
        play('It does. Red may play a card now.', retreat('blue', true), mayPlay('red')),
        ...(x === 'a' ? [refuse('Red itself isn’t retreating.', event('red', 'Rout', 'red'), /side retreating/)] : []),
        play('The retreat becomes a rout.', event('red', 'Rout', 'blue')),
        play(`Red is done. The card is a ${card}, Red has ${leaders.red || 'no'} leader${leaders.red === 1 ? '' : 's'}, Blue ${leaders.blue || 'none'}: ${lost} Spear${lost > 1 ? 's are' : ' is'} lost, and ${foe - 1 - lost} reach${foe - 1 - lost > 1 ? '' : 'es'} Normandy.`, passWindow('red'), unitsIn('blue', 'normandy', 1 + foe - 1 - lost)),
      ],
    })),
  battle({
    id: 'C48-4a',
    title: 'Rout: nobody gets away, and the general neither',
    covers: ['C48-4'],
    army: swords(3),
    foe: spears(3),
    hand: ['Rout'],
    deck: [4],
    blue: { leaders: { gascony: ['artist'] } },
    script: [
      play('Red commits all 3 Swords.', commit('red')),
      play('Blue commits 1 Spear, which falls, and may retreat.', commit('blue', { spear: 1 })),
      play('It does, with 2 Spears and an Artist.', retreat('blue', true)),
      play('The retreat becomes a rout.', event('red', 'Rout', 'blue')),
      play('Red is done. A 4 less Blue’s 1 leader: both Spears are lost, and the Artist with them.', passWindow('red'), unitsIn('blue', 'normandy', 1), check('Blue’s Artist is gone', (s) => Object.values(s.game.leaders).some((l) => l.empireId === 'blue'), false)),
    ],
  }),

  // ------------------------------------------------------------ Treachery, Scorched Earth
  battle({
    id: 'C62-1a',
    title: 'Treachery: the gates are opened',
    covers: ['C62-1'],
    army: swords(1),
    foe: spears(4),
    hand: ['Treachery'],
    script: [play('Red has bought a way in: Red wins, and Blue’s 4 Spears retreat to Normandy.', event('red', 'Treachery', 'gascony', 'active'), over, holds('red', 'gascony'), unitsIn('blue', 'normandy', 5))],
  }),
  battle({
    id: 'C62-1b',
    title: 'Treachery: or the attacker betrayed',
    covers: ['C62-1'],
    army: swords(4),
    foe: spears(1),
    theirs: ['Treachery'],
    script: [play('Blue has bought Red’s captains: Blue wins, and Red’s 4 Swords go back to Gaul.', event('blue', 'Treachery', 'gascony', 'defender'), over, holds('blue', 'gascony'), unitsIn('red', 'gaul', 5))],
  }),
  battle({
    id: 'C62-2a',
    title: 'Treachery: nowhere to go',
    covers: ['C62-2'],
    army: swords(1),
    foe: spears(4),
    hand: ['Treachery'],
    blue: { areas: ['greece', 'gascony'] },
    script: [play('Blue has no area next to Gascony: its 4 Spears are lost.', event('red', 'Treachery', 'gascony', 'active'), over, holds('red', 'gascony'), armyIs('blue', 'gascony', {}, 'No Spear is left in Gascony'), check('Blue has only its Spear in Greece', (s) => Object.values(s.game.units).filter((u) => u.empireId === 'blue').length, 1))],
  }),
  battle({
    id: 'C160-1a',
    title: 'Scorched Earth: nothing left to win',
    covers: ['C160-1', 'C160-2', 'C160-3'],
    army: swords(4),
    foe: spears(4),
    theirs: ['Scorched Earth'],
    blue: { cities: { gascony: 3 }, forts: ['gascony'], onMap: { gascony: ['summerPalace'] } },
    script: [
      play('Blue burns Gascony and falls back: 2 of its 4 Spears reach Normandy, and 2 of Red’s 4 Swords are left.', event('blue', 'Scorched Earth', 'blue'), over, unitsIn('blue', 'normandy', 3), unitsIn('red', 'gascony', 2), cityIs('gascony', 0), check('Neither fort nor artefact is left', (s) => !s.game.areas.gascony.fort && !s.game.areas.gascony.artefacts.length), disordered('gascony')),
    ],
  }),
  battle({
    id: 'C160-4a',
    title: 'Scorched Earth: only with a way out',
    covers: ['C160-4'],
    army: swords(4),
    foe: spears(4),
    theirs: ['Scorched Earth'],
    blue: { areas: ['greece', 'gascony'] },
    script: [refuse('Blue has nowhere to retreat to.', event('blue', 'Scorched Earth', 'blue'), /./)],
  }),
  battle({
    id: 'C160-4b',
    title: 'Scorched Earth: not for the attacker',
    covers: ['C160-1'],
    army: swords(4),
    foe: spears(4),
    hand: ['Scorched Earth'],
    script: [refuse('It is Blue’s land that would burn, not Red’s.', event('red', 'Scorched Earth', 'red'), /defending/)],
  }),

  // ------------------------------------------------------------ Totaler Krieg
  ...([
    ['C60-1a', 'C60-1', 1, 'a round won by 1 is a tie', 'Red wins by 1: that is a tie, and both lose what they committed.', 'both', 2, 2],
    ['C60-2a', 'C60-2', 2, 'a round won by 2 costs a unit', 'Red wins by 2, and loses its Spear all the same.', 'defender', 2, 2],
    ['C60-3a', 'C60-3', 3, 'a round won by 3 is won', 'Red wins by 3, as always.', 'defender', 3, 2],
  ] as [string, string, number, string, string, 'both' | 'defender', number, number][]).map(([id, covers, elites, title, say, loser, mine, theirs]) =>
    battle({
      id,
      title: `Totaler Krieg: ${title}`,
      covers: [covers],
      army: spears(3),
      foe: spears(3),
      hand: ['Totaler Krieg'],
      red: { elites },
      script: [
        play('Red declares total war.', event('red', 'Totaler Krieg', 'gascony')),
        goOn('red'),
        play(`Red commits 1 Spear; it has ${elites} elite marker${elites > 1 ? 's' : ''}.`, commit('red', { spear: 1 })),
        play(`Blue commits 1 Spear. ${say}`, commit('blue', { spear: 1 }), totals(1, 5 + elites, 5), lostRound(1, loser), unitsIn('red', 'gascony', mine), unitsIn('blue', 'gascony', theirs)),
      ],
    })),

  // ------------------------------------------------------------ the area: Amphibious Training, Sappers, Stout Walls, Wrong Hill!, Secret Valley
  assault({ id: 'C52-1a', title: 'A river crossed counts for the defender', covers: ['C52-1'], ...river, say: '', checks: [modifier('The river counts 1 for Blue', 'defender', 'river or crossing', 1), modifier('and the forest 1', 'defender', 'terrain (forest)', 1)] }),
  assault({ id: 'C52-1b', title: 'Amphibious Training: the river doesn’t', covers: ['C52-1', 'C52-2'], ...river, card: 'Amphibious Training', say: 'Red is done. The river is no hindrance, the forest is.', checks: [modifier('The river counts nothing for Blue', 'defender', 'river or crossing', 0), modifier('the forest 1', 'defender', 'terrain (forest)', 1)] }),
  assault({ id: 'C52-1c', title: 'An invasion counts for the defender', covers: ['C52-1'], ...invasion, say: '', checks: [modifier('The invasion counts 2 for Blue', 'defender', 'invasion', 2), modifier('and the forest 1', 'defender', 'terrain (forest)', 1)] }),
  assault({ id: 'C52-1d', title: 'Amphibious Training: the invasion doesn’t', covers: ['C52-1', 'C52-2'], ...invasion, card: 'Amphibious Training', say: 'Red is done. Its landing goes like clockwork.', checks: [modifier('The invasion counts nothing for Blue', 'defender', 'invasion', 0), modifier('the forest 1', 'defender', 'terrain (forest)', 1)] }),
  assault({ id: 'C52-1e', title: 'A crossing arrow counts for the defender', covers: ['C52-1'], ...strait, say: '', checks: [modifier('The crossing counts 1 for Blue', 'defender', 'river or crossing', 1)] }),
  assault({ id: 'C52-1f', title: 'Amphibious Training: the crossing doesn’t', covers: ['C52-1'], ...strait, card: 'Amphibious Training', say: 'Red is done. The strait is no hindrance.', checks: [modifier('The crossing counts nothing for Blue', 'defender', 'river or crossing', 0)] }),
  assault({ id: 'C55-1a', title: 'A city and a fort count for the defender', covers: ['C55-1', 'C55-2'], ...walls, say: '', checks: [modifier('The city counts 3 for Blue', 'defender', 'city', 3), modifier('the fort 2', 'defender', 'fort', 2)] }),
  assault({ id: 'C55-1b', title: 'Sappers: they don’t', covers: ['C55-1', 'C55-2'], ...walls, card: 'Sappers', say: 'Red is done. The walls are undermined.', checks: [modifier('The city counts nothing for Blue', 'defender', 'city', 0), modifier('nor does the fort', 'defender', 'fort', 0), totals(1, 5, 5)] }),
  assault({ id: 'C115-1a', title: 'Stout Walls: they count double', covers: ['C115-1'], ...walls, by: 'blue', card: 'Stout Walls', say: 'Blue is done. Its walls hold.', checks: [modifier('The city of 3 counts 6 for Blue', 'defender', 'city ×2 (Stout Walls)', 6), modifier('the fort 4', 'defender', 'fort ×2 (Stout Walls)', 4)] }),
  assault({ id: 'C56-1a', title: 'Wrong Hill!: the hill they hold', covers: ['C56-1'], ...hill, by: 'blue', card: 'Wrong Hill!', say: 'Blue is done. Red has attacked the wrong hill.', checks: [modifier('The mountains count 6 for Blue instead of 3', 'defender', 'terrain (mountain) ×2 (Wrong Hill!)', 6)] }),
  assault({ id: 'C128-1a', title: 'Secret Valley: past the mountains', covers: ['C128-1'], ...hill, card: 'Secret Valley', on: 'red', say: 'Red is done. It has found a way round the mountains.', checks: [modifier('The mountains count nothing for Blue', 'defender', 'terrain (mountain)', 0)] }),
  {
    id: 'C128-2a',
    title: 'Secret Valley: for the whole Manoeuvre, and only for the empire moving',
    covers: ['C128-2', 'C128-3'],
    start: () => world({ deck: [3], markers: [['red', 'manoeuvre'], ['green', 'civilise']], red: { areas: ['cisalpine'], units: { cisalpine: [['sword', 5]] } }, blue: { areas: ['burgundy', 'alps', 'gaul'] }, hands: { red: ['Secret Valley'] } }),
    script: [
      play('Red manoeuvres.', flip('red', 'manoeuvre')),
      play('2 Swords climb into the Alps,', march('red', 'cisalpine', ['alps'], { count: 2 })),
      play('2 go into the forests of Gaul.', march('red', 'cisalpine', ['gaul'], { count: 2 })),
      play('Red moves no more.', endMovement('red')),
      play('It fights in the Alps first.', by('red', { type: 'RESOLVE_CONFLICT', area: 'alps' })),
      refuse('The valley helps who attacks, not Blue.', event('red', 'Secret Valley', 'blue'), /manoeuvring/),
      play('Red finds a secret valley.', event('red', 'Secret Valley', 'red')),
      goOn('red'),
      until('The Alps are fought for.', (s) => s.game.chronicle.filter((x) => x.kind === 'battle').length === 1, modifier('The mountains count nothing', 'defender', 'terrain (mountain)', 0)),
      until('Then Gaul, with no more cards played.', battleOver, check('Two battles were fought', (s) => s.game.chronicle.filter((x) => x.kind === 'battle').length, 2), modifier('The forest counts nothing either', 'defender', 'terrain (forest)', 0)),
    ],
  },
]
