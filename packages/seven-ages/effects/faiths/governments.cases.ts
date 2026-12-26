// The four governments: Autocracy, Democracy, Capitalism and Socialism.

import { battleOver, build, by, cardId, check, disordered, endMovement, firstRound, flip, fought, gainsGlory, gainsLevels, gainsMoney, harvested, has, hasNot, holds, march, nextTurn, noPower, play, playArtefact, putUp, refuse, traded, tradeValue, tradeWith, unitsIn, until, waitsFor, world, type EffectCase, type EmpireSpec, type Seat, type WorldSpec } from '../kit.ts'
import type { GameState } from '../../src/rules.ts'
import { trade, when } from '../artefacts/parts.ts'
import { acting, adopt, discardFaith, eight, isDisordered, spark, takes } from './parts.ts'

const [renaissance, industry] = ['renaissance', 'industrialRevolution']
const calm = (seat: Seat, power: 'populistCalm' | 'buddhismCalm', area: string) => by(seat, { type: 'PRE_ACTION', power, area })
const drawLeader = by('red', { type: 'DRAW_LEADER' })
const noCapital: WorldSpec['edit'] = (g) => {
  g.empires.red.capital = null
  g.areas.rome.capitalOf = null
}
/** Red's Production, its income first. */
const production = (o: { id: string; title: string; covers: string[]; red: EmpireSpec; more?: Partial<WorldSpec>; say: string; income?: number; script?: EffectCase['script'] }): EffectCase => ({
  id: o.id,
  title: o.title,
  covers: o.covers,
  start: () => world({ red: o.red, blue: { areas: ['greece'] }, markers: [['red', 'production']], ...o.more }),
  script: [play(`Red produces. ${o.say}`, flip('red', 'production'), ...(o.income === undefined ? [] : [gainsMoney('red', o.income)])), ...(o.script ?? [])],
})
/** Everyone puts a marker on each of their empires for the next turn: Production on `producer`, Civilise on the others. */
const placed = (producer: Seat) =>
  (['p1', 'p2', 'p3', 'p4'] as const).map((p) => ({
    seat: p,
    move: (s: GameState) => ({ type: 'PLACE_MARKERS' as const, playerId: p, prompt: s.game.step.kind === 'markers' ? s.game.step.prompt : -1, placements: Object.values(s.game.empires).filter((e) => e.owner === p).map((e) => ({ empireId: e.id, face: e.id === producer ? ('production' as const) : ('civilise' as const) })) }),
  }))
/** Blue, a Democracy, loses Sicily to `to`; next turn it builds. */
const afterLoss = (o: { id: string; title: string; covers: string[]; owner?: Seat; say: string; cost: number }): EffectCase => ({
  id: o.id,
  title: o.title,
  covers: o.covers,
  start: () => world({ red: { areas: ['apulia'], units: eight('apulia'), ...(o.owner ? { owner: o.owner } : {}) }, blue: { areas: ['greece', 'sicily'], has: ['democracy'], money: 40, units: { greece: [['spear', 1]] } }, orange: { areas: ['carthage'] }, markers: [['red', 'manoeuvre']] }),
  script: [
    ...takes('red', [['apulia', 'sicily', o.owner ? 'Red belongs to the same player as Blue.' : 'it is Blue’s, a Democracy.']], 'The battle is fought out.', []),
    until('The turn is played to its end.', nextTurn),
    ...placed('blue').map(({ seat, move }) => play(`${{ p1: 'The first', p2: 'The second', p3: 'The third', p4: 'The fourth' }[seat]} player places markers for the next turn${seat === 'p2' ? ': Production on Blue' : ''}.`, move)),
    until('Blue’s Production comes up.', (s) => s.game.step.kind === 'build' || s.game.step.kind === 'flip'),
    play('Blue produces.', flip('blue', 'production')),
    play(o.say, build('blue', 'archer', 'greece'), gainsMoney('blue', -o.cost)),
  ],
})

export const cases: EffectCase[] = [
  // ------------------------------------------------------------ Autocracy
  when({ id: 'AUT-1a', artefact: 'autocracy', title: 'Autocracy: from age 2', red: { areas: ['rome'], age: 2 }, early: { age: 1 }, glory: 2 }),
  production({
    id: 'AUT-2a', title: 'Autocracy: cheaper infantry and cavalry', covers: ['AUT-2', 'AUT-3'], red: { areas: ['rome', 'apulia', 'sicily', 'cisalpine'], has: ['autocracy'], money: 40 }, say: 'It is an Autocracy.',
    script: [
      play('Infantry: a Sword for 1 instead of 2.', build('red', 'sword', 'rome'), gainsMoney('red', -1)),
      play('Cavalry: a Lt. horse for 3 instead of 4.', build('red', 'ltHorse', 'apulia'), gainsMoney('red', -3)),
      play('An Archer costs 3 as ever.', build('red', 'archer', 'sicily'), gainsMoney('red', -3)),
      play('And a Galley 5.', build('red', 'galley', 'cisalpine'), gainsMoney('red', -5)),
    ],
  }),
  production({
    id: 'AUT-4a', title: 'Autocracy: never for nothing', covers: ['AUT-4'], red: { areas: ['rome'], has: ['autocracy', 'revolution'], money: 40 }, say: 'It is an Autocracy in Revolution, which makes infantry 1 cheaper too.',
    script: [play('A Sword: 2, less 1, less 1, but at least 1.', build('red', 'sword', 'rome'), gainsMoney('red', -1))],
  }),
  production({
    id: 'AUT-5a', title: 'Autocracy: half the income, no upkeep', covers: ['AUT-5', 'AUT-6'], red: { areas: ['rome', 'cisalpine', 'apulia'], has: ['autocracy'], units: { rome: [['spear', 5]] } },
    say: 'Rome pays 3 and 1 for its city, Cis-Alpine 3 and Apulia 2: 9. It gets half of that, rounded up to 5, and pays nothing for its 7 units.', income: 5,
  }),
  production({
    id: 'AUT-5b', title: 'The same empire without Autocracy', covers: ['AUT-5', 'AUT-6'], red: { areas: ['rome', 'cisalpine', 'apulia'], units: { rome: [['spear', 5]] } },
    say: 'The same land pays all of the 9, and the 7 units cost 7.', income: 2,
  }),
  production({
    id: 'AUT-7a', title: 'Autocracy without a capital: a quarter', covers: ['AUT-7'], red: { areas: ['rome', 'cisalpine', 'apulia'], has: ['autocracy'], card: 53, age: 2, cities: { rome: 0 } }, more: { edit: noCapital },
    say: 'It is a Barbarian empire: it has no capital, which halves its income. As an Autocracy it gets half of that again: 8 becomes 2.', income: 2,
  }),
  trade({ id: 'AUT-8a', title: 'Autocracy: 1 level less from a trade it starts', covers: ['AUT-8'], red: { has: ['autocracy'] }, cards: [157, 153], worth: [6, 3], say: 'Red wins the trade it started: 1 level for winning and 1 for starting it, less 1 as an Autocracy.', checks: [gainsLevels('red', 1), gainsLevels('blue', 0)] }),
  trade({ id: 'AUT-9a', title: 'Autocracy: no less from a trade someone else starts', covers: ['AUT-9'], red: { has: ['autocracy'] }, starts: 'blue', cards: [157, 153], worth: [6, 3], say: 'Red wins the trade Blue started: 1 level for winning, as for anyone.', checks: [gainsLevels('red', 1), gainsLevels('blue', 0)] }),
  production({
    id: 'AUT-10a', title: 'Autocracy: no Universal suffrage', covers: ['AUT-10'], red: { areas: ['rome'], age: 5, has: [renaissance, 'autocracy', 'universalSuffrage'], cities: { rome: 3 } },
    say: 'Rome pays 6, and Red gets half of it. Universal suffrage changes nothing.', income: 3,
  }),
  trade({ id: 'AUT-10b', title: 'Autocracy: no Universal suffrage in a trade', covers: ['AUT-10'], red: { has: [renaissance, 'autocracy', 'universalSuffrage'] }, cards: [153, 157], worth: [3, 6], say: 'Red loses and takes the 6 of Blue’s card. With Universal suffrage at work it would have 9.', checks: [gainsLevels('red', 0), gainsMoney('red', 6)] }),
  // ------------------------------------------------------------ Democracy
  when({ id: 'DCY-1a', artefact: 'democracy', title: 'Democracy: from age 2', red: { areas: ['rome'], age: 2 }, early: { age: 1 }, glory: 2 }),
  ...([true, false] as const).map((yes): EffectCase => ({
    id: yes ? 'DCY-2a' : 'DCY-2b',
    title: yes ? 'Democracy: a third leader for a Leader number of 2' : 'Without Democracy: no third leader',
    covers: ['DCY-2'],
    start: () => world({ red: { areas: ['rome', 'apulia'], has: [yes ? 'democracy' : 'autocracy'], leaders: { rome: ['artist'], apulia: ['builder'] } }, blue: { areas: ['greece'] }, markers: [['red', 'civilise']] }),
    script: [
      play('Red civilises. Its card has a Leader number of 2, and it has 2 leaders.', flip('red', 'civilise')),
      yes ? play('As a Democracy it may promote a third.', drawLeader, check('A leader is drawn', (s) => s.game.step.kind === 'civilise' && s.game.step.drawnLeader !== null)) : refuse('It can’t promote a third.', drawLeader, /as many leaders as their Leader number/),
    ],
  })),
  trade({ id: 'DCY-3a', title: 'Two Democracies trade', covers: ['DCY-3'], red: { has: ['democracy'] }, blue: { has: ['democracy'] }, cards: [153, 157], worth: [3, 6], say: 'Blue wins. Red takes the 6 of Blue’s card, and both get 2 more: 1 for each of the two cards traded.', checks: [gainsMoney('red', 8), gainsMoney('blue', 2)] }),
  {
    id: 'DCY-3b',
    title: 'Two Democracies trade three cards',
    covers: ['DCY-3'],
    start: () => world({ red: { areas: ['rome'], age: 6, has: [renaissance, 'democracy'] }, blue: { areas: ['epirus'], age: 6, has: ['democracy'] }, markers: [['red', 'trade'], ['green', 'civilise']], hands: { red: [153, 158], blue: [157] } }),
    script: [
      play('Red trades.', flip('red', 'trade')),
      play('With Blue. Both are Democracies.', tradeWith('red', 'blue')),
      play('Red puts up a card worth 3.', putUp('red', cardId(153))),
      play('Blue puts up a card worth 6.', putUp('blue', cardId(157))),
      play('Red, with Renaissance, adds a card worth 2.', putUp('red', cardId(158))),
      until('Blue wins, 6 against 5. Red takes 6, and both get 3 more for the three cards.', traded, tradeValue('red', 5), gainsMoney('red', 9), gainsMoney('blue', 3)),
    ],
  },
  trade({ id: 'DCY-4a', title: 'A Democracy trades with an Autocracy', covers: ['DCY-4'], red: { has: ['democracy'] }, blue: { has: ['autocracy'] }, cards: [153, 157], worth: [3, 6], say: 'Blue wins. Red takes the 6 of Blue’s card, and neither gets more.', checks: [gainsMoney('red', 6), gainsMoney('blue', 0)] }),
  afterLoss({ id: 'DCY-5a', title: 'Democracy: half price after losing an area', covers: ['DCY-5'], say: 'It lost Sicily to another player last turn: an Archer costs half of 3, rounded up to 2.', cost: 2 }),
  afterLoss({ id: 'DCY-7a', title: 'Democracy: full price after losing an area to its own player', covers: ['DCY-7'], owner: 'blue', say: 'Sicily went to an empire of the same player: an Archer costs 3 as ever.', cost: 3 }),
  ...([['DCY-5b', 3, 'in this turn', 'DCY-5'], ['DCY-5c', 2, 'in the last turn', 'DCY-5'], ['DCY-6a', 1, 'two turns ago', 'DCY-6']] as const).map(([id, turn, when_, covers]) =>
    production({
      id, title: `Democracy: units after losing an area ${when_}`, covers: [covers], red: { areas: ['rome'], has: ['democracy'], money: 40 }, more: { edit: (g) => { g.empires.red.lostAreaTurn = turn } },
      say: `It is a Democracy that lost an area to another player ${when_}.`,
      script: [
        turn === 1 ? play('A Lt. horse costs 4 as ever.', build('red', 'ltHorse', 'rome'), gainsMoney('red', -4)) : play('A Lt. horse costs 2 instead of 4.', build('red', 'ltHorse', 'rome'), gainsMoney('red', -2)),
      ],
    })),
  {
    id: 'DCY-8a',
    title: 'Democracy: conquering costs glory',
    covers: ['DCY-8'],
    start: () => world({ red: { areas: ['apulia', 'alps'], has: ['democracy'], units: eight('apulia', 'alps') }, blue: { areas: ['greece', 'sicily', 'cisalpine'] }, markers: [['red', 'manoeuvre'], ['green', 'civilise']] }),
    script: takes('red', [['apulia', 'sicily', 'it is Blue’s.'], ['alps', 'cisalpine', 'it is Blue’s too.']], 'Both battles are fought out: 1 glory lost for each area taken.', [gainsGlory('red', -2)]),
  },
  {
    id: 'DCY-9a',
    title: 'Democracy: striking back costs nothing',
    covers: ['DCY-9'],
    start: () => world({ red: { areas: ['apulia', 'rome'], units: { apulia: [['spear', 2]] } }, blue: { areas: ['sicily', 'greece'], has: ['democracy'], units: eight('sicily') }, markers: [['red', 'manoeuvre'], ['blue', 'manoeuvre'], ['green', 'civilise']] }),
    script: [
      play('Red manoeuvres.', flip('red', 'manoeuvre')),
      play('One unit moves to Sicily, where Blue has eight.', march('red', 'apulia', ['sicily'], { count: 1 })),
      play('Red has finished moving.', endMovement('red')),
      until('Blue defends itself and wins.', battleOver, holds('blue', 'sicily')),
      ...takes('blue', [['sicily', 'apulia', 'it is Red’s, who attacked Blue this turn.']], 'The battle is fought out. No glory is lost.', [gainsGlory('blue', 0)]),
    ],
  },
  {
    id: 'DCY-10a',
    title: 'Democracy: neutral land costs nothing',
    covers: ['DCY-10'],
    start: () => world({ red: { areas: ['apulia'], has: ['democracy'], units: { apulia: [['spear', 3]] } }, blue: { areas: ['greece'] }, markers: [['red', 'manoeuvre'], ['green', 'civilise']] }),
    script: [
      play('Red manoeuvres.', flip('red', 'manoeuvre')),
      play('Two units go to Sicily, which nobody holds.', march('red', 'apulia', ['sicily'], { count: 2 })),
      play('Red has finished moving.', endMovement('red'), holds('red', 'sicily'), gainsGlory('red', 0)),
    ],
  },
  // ------------------------------------------------------------ Capitalism
  when({ id: 'CAP-1a', covers: ['CAP-1', 'CAP-2'], artefact: 'capitalism', title: 'Capitalism: from age 5, with Industrial Revolution', red: { areas: ['rome'], age: 5, has: [industry] }, early: { age: 4, has: [industry] }, lacks: [[[], 'it has no Industrial Revolution', /needs Industrial Revolution/]], glory: 2 }),
  trade({ id: 'CAP-3a', title: 'Capitalism: glory for a trade it starts and wins', covers: ['CAP-3', 'CAP-7'], red: { has: [industry, 'capitalism'] }, cards: [157, 153], worth: [6, 3], say: 'Red wins: 1 glory. The winner gains levels and no money.', checks: [gainsGlory('red', 1), gainsLevels('red', 2), gainsMoney('red', 0), gainsGlory('blue', 0)] }),
  trade({ id: 'CAP-3b', title: 'Capitalism: glory for a trade someone else starts', covers: ['CAP-3'], red: { has: [industry, 'capitalism'] }, starts: 'blue', cards: [157, 153], worth: [6, 3], say: 'Red wins the trade Blue started: 1 glory.', checks: [gainsGlory('red', 1), gainsLevels('red', 1)] }),
  trade({ id: 'CAP-4a', title: 'Capitalism: a lost trade pays twice', covers: ['CAP-4'], red: { has: [industry, 'capitalism'] }, cards: [153, 157], worth: [3, 6], say: 'Red loses. Blue’s only card, worth 6, pays it 12.', checks: [gainsGlory('red', 0), gainsMoney('red', 12)] }),
  {
    id: 'CAP-4b',
    title: 'Capitalism: only the lowest of two cards pays twice',
    covers: ['CAP-4'],
    start: () => world({ red: { areas: ['rome'], age: 6, has: [industry, 'capitalism'] }, blue: { areas: ['epirus'], age: 6, has: [renaissance] }, markers: [['red', 'trade'], ['green', 'civilise']], hands: { red: [153], blue: [157, 158] } }),
    script: [
      play('Red trades.', flip('red', 'trade')),
      play('With Blue.', tradeWith('red', 'blue')),
      play('Red puts up a card worth 3.', putUp('red', cardId(153))),
      play('Blue puts up a card worth 6.', putUp('blue', cardId(157))),
      play('Blue, with Renaissance, adds a card worth 2.', putUp('blue', cardId(158))),
      until('Red loses, 3 against 8. It takes 6, and twice the 2: 10.', traded, tradeValue('blue', 8), gainsMoney('red', 10)),
    ],
  },
  {
    id: 'CAP-5a',
    title: 'Capitalism: a trade lost to the deck pays twice too',
    covers: ['CAP-5'],
    start: () => world({ red: { areas: ['rome'], age: 6, has: [industry, 'capitalism'] }, blue: { areas: ['argentina'], age: 6 }, markers: [['red', 'trade'], ['green', 'civilise']], hands: { red: [153] }, deck: [6] }),
    script: [
      play('Red trades.', flip('red', 'trade')),
      play('Nobody is in Range, so with the deck.', tradeWith('red', 'deck')),
      play('Red puts up a card worth 3.', putUp('red', cardId(153))),
      until('The deck’s card is worth 6. Red loses, and gets 12.', traded, gainsMoney('red', 12)),
    ],
  },
  trade({ id: 'CAP-6a', title: 'Capitalism: a tie pays twice too', covers: ['CAP-6'], red: { has: [industry, 'capitalism'] }, starts: 'blue', cards: [153, 152], worth: [3, 3], say: 'A tie. Blue, who started the trade, gains a level. Red doesn’t, and takes the 3 of Blue’s card twice.', checks: [tradeValue('red', 3), tradeValue('blue', 3), gainsGlory('red', 0), gainsLevels('red', 0), gainsMoney('red', 6), gainsLevels('blue', 1)] }),
  {
    id: 'CAP-8a',
    title: 'Capitalism: cities grow two steps',
    covers: ['CAP-8'],
    start: () => world({ red: { areas: ['rome', 'sicily'], age: 5, has: [industry, 'capitalism'] }, blue: { areas: ['greece'], age: 5 }, markers: [['red', 'civilise']] }),
    script: [
      play('Red civilises.', flip('red', 'civilise')),
      play('It urbanises Sicily, which has no city, and Rome, which has one of 1.', by('red', { type: 'URBANISE', areas: ['sicily', 'rome'] }), check('Sicily has a city of 3 and Rome one of 5', (s) => [s.game.areas.sicily.city, s.game.areas.rome.city], [3, 5])),
    ],
  },
  {
    id: 'CAP-9a',
    title: 'Capitalism: no larger than the age allows',
    covers: ['CAP-9'],
    start: () => world({ red: { areas: ['rome', 'sicily'], age: 5, has: [industry, 'capitalism'], cities: { rome: 3, sicily: 5 } }, blue: { areas: ['greece'], age: 5 }, markers: [['red', 'civilise']] }),
    script: [
      play('Red civilises. In age 5 a city may have a value of 5 at most.', flip('red', 'civilise')),
      refuse('Sicily has a city of 5 already.', by('red', { type: 'URBANISE', areas: ['sicily'] }), /can’t grow further/),
      play('Rome grows from 3 to 5, not to 7.', by('red', { type: 'URBANISE', areas: ['rome'] }), check('Rome has a city of 5', (s) => s.game.areas.rome.city, 5)),
    ],
  },
  // ------------------------------------------------------------ Socialism
  when({
    id: 'SLM-1a', covers: ['SLM-1', 'SLM-2', 'SLM-3'], artefact: 'socialism', title: 'Socialism: from age 5, with Industrial Revolution, and it brings disorder', red: { areas: ['rome', 'sicily', 'apulia', 'cisalpine'], age: 5, has: [industry], cities: { sicily: 1, cisalpine: 1 }, leaders: { sicily: ['artist'] } },
    early: { age: 4, has: [industry] }, lacks: [[[], 'it has no Industrial Revolution', /needs Industrial Revolution/]], glory: 2, more: [disordered('rome', 'cisalpine')],
  }),
  {
    id: 'SLM-4a',
    title: 'Socialism: money for a unit lost in battle',
    covers: ['SLM-4'],
    start: () => world({ red: { areas: ['apulia'], age: 5, units: { apulia: [['rifle', 8]] } }, blue: { areas: ['greece', 'sicily'], age: 5, has: [industry, 'socialism'], units: { sicily: [['rifle', 2]] } }, markers: [['red', 'manoeuvre'], ['green', 'civilise']] }),
    script: takes('red', [['apulia', 'sicily', 'Blue, a Socialist empire, has 2 units there.']], 'The battle is fought out. Blue loses both units, and gains 1 money for each.', [unitsIn('blue', 'sicily', 0), gainsMoney('blue', 2)]),
  },
  {
    id: 'SLM-5a',
    title: 'Socialism: one unit disbanded pays for another',
    covers: ['SLM-5'],
    start: () => world({ red: { areas: ['rome'], age: 5, has: [industry, 'socialism'], money: 0, units: { rome: [['rifle', 9]] } }, blue: { areas: ['greece'], age: 5 }, markers: [['red', 'production']] }),
    script: [
      play('Red produces. Rome pays 3 and 2 for its city: 5, for 9 units.', flip('red', 'production')),
      play('Red disbands 2 units: 1 money for each, which makes 7 for the 7 that are left.', by('red', { type: 'DISBAND', unitIds: ['red-rome-rifle-1', 'red-rome-rifle-2'] }), unitsIn('red', 'rome', 7), check('Red has no money left', (s) => s.game.empires.red.money, 0)),
    ],
  },
  {
    id: 'SLM-6a',
    title: 'Socialism: Populists bring order before an action',
    covers: ['SLM-6', 'SLM-8'],
    start: () => world({ red: { areas: ['rome', 'apulia', 'sicily'], age: 5, has: [industry, 'socialism'], disordered: ['rome', 'apulia', 'sicily'], leaders: { rome: ['populist'], apulia: ['populist'], sicily: ['artist'] } }, blue: { areas: ['greece'], age: 5 }, markers: [['red', 'civilise']] }),
    script: [
      play('Red turns over its Civilise marker. Three areas are in disorder; two have a Populist.', flip('red', 'civilise')),
      refuse('Sicily has only an Artist.', calm('red', 'populistCalm', 'sicily'), /Populist must be in that area/),
      play('The Populist in Rome ends the disorder there.', calm('red', 'populistCalm', 'rome'), disordered('apulia', 'sicily'), gainsMoney('red', 0)),
      play('So does the one in Apulia.', calm('red', 'populistCalm', 'apulia'), disordered('sicily'), acting('civilise', 'Red goes on to its Civilise')),
    ],
  },
  {
    id: 'SLM-7a',
    title: 'Socialism: Populists at the end of movement',
    covers: ['SLM-7'],
    start: () => world({ red: { areas: ['rome', 'apulia'], age: 5, has: [industry, 'socialism'], disordered: ['apulia'], leaders: { rome: ['populist'] }, units: { rome: [['rifle', 2]] } }, blue: { areas: ['greece'], age: 5 }, markers: [['red', 'manoeuvre']] }),
    script: [
      play('Red manoeuvres. Apulia is in disorder, and its Populist is in Rome.', flip('red', 'manoeuvre')),
      play('The Populist goes to Apulia with a unit.', march('red', 'rome', ['apulia'], { count: 1, leaders: true })),
      play('There they end the disorder.', by('red', { type: 'REMOVE_DISORDER', area: 'apulia' }), disordered(), unitsIn('red', 'apulia', 2)),
    ],
  },
  {
    id: 'SLM-9a',
    title: 'Socialism spreads',
    covers: ['SLM-9', 'SLM-11'],
    start: () => world({ red: { areas: ['rome'], age: 5, has: [industry] }, blue: { areas: ['greece'], age: 5, has: [industry, 'socialism'] }, green: { areas: ['honshu'], age: 5, has: [industry, 'socialism'] }, markers: [['red', 'civilise']], hands: { red: ['socialism'] } }),
    script: [
      play('Red civilises, with Socialism in hand. Blue, near by, and Green, far away, are Socialist.', flip('red', 'civilise')),
      play('Red turns Socialist: 1 glory for it, and 1 for Blue. Red is out of Green’s Range.', playArtefact('red', 'socialism'), gainsGlory('red', 1), gainsGlory('blue', 1), gainsGlory('green', 0)),
    ],
  },
  {
    id: 'SLM-10a',
    title: 'Socialism: glory when another government falls',
    covers: ['SLM-10', 'SLM-11'],
    start: () => world({ red: { areas: ['rome'], age: 5, has: ['autocracy'] }, blue: { areas: ['greece'], age: 5, has: [industry, 'socialism'] }, green: { areas: ['honshu'], age: 5, has: [industry, 'socialism'] }, markers: [['red', 'civilise']] }),
    script: [
      play('Red, an Autocracy, civilises. Blue, near by, and Green, far away, are Socialist.', flip('red', 'civilise')),
      play('Red gives up Autocracy: 1 glory for Blue, none for Green.', discardFaith('red', 'autocracy'), gainsGlory('red', 0), gainsGlory('blue', 1), gainsGlory('green', 0)),
    ],
  },
  {
    id: 'SLM-10b',
    title: 'Socialism: nothing when Socialism falls',
    covers: ['SLM-10'],
    start: () => world({ red: { areas: ['rome'], age: 5, has: [industry, 'socialism'] }, blue: { areas: ['greece'], age: 5, has: [industry, 'socialism'] }, markers: [['red', 'civilise']] }),
    script: [play('Red civilises. Red and Blue are both Socialist.', flip('red', 'civilise')), play('Red gives up Socialism: that isn’t another government, and Blue gains nothing.', discardFaith('red', 'socialism'), hasNot('red', 'socialism'), gainsGlory('blue', 0))],
  },
  {
    id: 'SLM-12a',
    title: 'Socialists and the Christians next door',
    covers: ['SLM-12'],
    start: () => world({ red: { areas: ['rome'], age: 5, has: ['christianity'] }, blue: { areas: ['apulia'], age: 5, has: [industry, 'socialism'] }, orange: { areas: ['cisalpine'], age: 5 }, markers: [['red', 'civilise']] }),
    script: [
      play('Red, a Christian empire, turns over its Civilise marker. Blue and Orange are next to it.', flip('red', 'civilise')),
      refuse('It wants to bring disorder to Apulia. Blue is Socialist: religions do nothing to it.', spark('red', 'apulia'), /non-Christian empire/),
      play('Orange, in Cis-Alpine, isn’t.', spark('red', 'cisalpine'), isDisordered('cisalpine')),
    ],
  },
  {
    id: 'SLM-12b',
    title: 'Socialists take Buddhist and Confucian land',
    covers: ['SLM-12'],
    start: () => world({ red: { areas: ['apulia', 'alps'], age: 5, has: [industry, 'socialism'], units: { apulia: [['rifle', 8]], alps: [['rifle', 8]] } }, blue: { areas: ['greece', 'sicily'], age: 5, has: ['buddhism'] }, orange: { areas: ['gaul', 'cisalpine'], age: 5, has: ['confucianism'] }, markers: [['red', 'manoeuvre'], ['green', 'civilise']] }),
    script: takes('red', [['apulia', 'sicily', 'it is Blue’s, a Buddhist empire.'], ['alps', 'cisalpine', 'it is Orange’s, a Confucian empire.']], 'The battles are fought out. Red isn’t asked to turn Confucian, and Blue can’t take its revenge.', [disordered(), check('Nothing is asked', (s) => s.game.choices?.length ?? 0, 0), hasNot('red', 'confucianism')]),
  },
  {
    id: 'SLM-13a',
    title: 'Socialists turn Christian',
    covers: ['SLM-13'],
    start: () => world({ red: { areas: ['rome'], age: 5, has: [industry, 'socialism'] }, blue: { areas: ['greece'], age: 5, has: ['christianity'] }, markers: [['red', 'civilise'], ['red', 'production']] }),
    script: [
      play('Red, a Socialist empire, produces.', flip('red', 'production')),
      play('It is done.', (s) => ({ type: 'END_ACTION', playerId: s.game.empires.red.owner })),
      play('Red civilises.', flip('red', 'civilise')),
      play('It adopts Christianity from Blue. Its capital stays calm.', adopt('red', 'christianity', 'blue'), has('red', 'christianity'), disordered()),
    ],
  },
  {
    id: 'SLM-13b',
    title: 'Socialist Christians have no power over their neighbours',
    covers: ['SLM-13'],
    start: () => world({ red: { areas: ['rome'], age: 5, has: [industry, 'socialism', 'christianity'] }, blue: { areas: ['apulia'], age: 5 }, markers: [['red', 'civilise']] }),
    script: [play('Red, Socialist and Christian, turns over its Civilise marker. It isn’t asked about converting or disorder next door.', flip('red', 'civilise'), acting('civilise', 'Red goes straight on to its Civilise'))],
  },
  trade({ id: 'SLM-13c', title: 'Socialist Confucians trade as well as anyone', covers: ['SLM-13'], red: { has: [industry, 'socialism', 'confucianism'] }, cards: [153, 157], worth: [3, 6], say: 'Red’s Trade number stays 0: its card is worth 3.', checks: [tradeValue('red', 3)] }),
  {
    id: 'SLM-13d',
    title: 'Socialists still take glory for their religion',
    covers: ['SLM-13'],
    start: () => world({ red: { areas: ['rome'], age: 5, has: [industry, 'socialism', 'christianity'] }, blue: { areas: ['greece'], age: 5 }, markers: [['red', 'destiny']] }),
    script: [until('The turn is played to its Harvest. Red’s card pays 2 for the most Christian areas, and it is the only Christian empire. That isn’t a power.', nextTurn, harvested('red', 'christianity', 2))],
  },
  {
    id: 'SLM-14a',
    title: 'Socialists and a heresy',
    covers: ['SLM-14'],
    start: () => world({ red: { areas: ['rome'], age: 5, has: ['christianity', 'heresy'] }, blue: { areas: ['greece'], age: 5, has: [industry, 'socialism', 'christianity'] }, markers: [['blue', 'production'], ['red', 'civilise']], deck: [1] }),
    script: [
      play('Blue, Socialist and Christian, produces as ever, though there is a heresy among the Christians.', flip('blue', 'production'), acting('build', 'Blue produces')),
      play('It is done.', (s) => ({ type: 'END_ACTION', playerId: s.game.empires.blue.owner })),
      play('Red, Christian too, turns over its Civilise marker: a Vote about 1 level.', flip('red', 'civilise'), acting('heresyVote', 'The action has become a Vote')),
      refuse('Red proposes that Blue loses it.', by('red', { type: 'HERESY_PROPOSE', removeWithLeader: false, proposal: { blue: 1 } }), /./),
      play('It has to lose the level itself, and nobody else votes.', by('red', { type: 'HERESY_PROPOSE', removeWithLeader: false, proposal: { red: 1 } }), waitsFor('red')),
    ],
  },
  ...([true, false] as const).map((socialist): EffectCase => ({
    id: socialist ? 'SLM-15a' : 'SLM-15b',
    title: socialist ? 'Socialists in a holy war' : 'Other Christians in the same holy war',
    covers: ['SLM-15'],
    start: () => world({ red: { areas: ['apulia'], age: 5, has: ['christianity', industry, ...(socialist ? ['socialism'] : [])], units: { apulia: [['rifle', 2]] } }, blue: { areas: ['greece', 'sicily'], age: 5, has: ['islam'] }, markers: [['red', 'manoeuvre'], ['green', 'civilise']], edit: (g) => void g.holyWars.push({ religion: 'christianity', area: 'sicily' }) }),
    script: [
      play(`Red manoeuvres. It is Christian${socialist ? ' and Socialist' : ''}, and there is a holy war in Sicily.`, flip('red', 'manoeuvre')),
      ...(socialist ? [] : [play('It uses no power of its religion first.', noPower('red'))]),
      play('A Rifle goes to Sicily.', march('red', 'apulia', ['sicily'], { count: 1 })),
      play('Red has finished moving.', endMovement('red')),
      until(socialist ? 'In the first round the Rifle has 6 and 3, as ever.' : 'In the first round the Rifle has 1 more of each: 7 and 4.', firstRound, fought('Red’s unit in the front', 'active', [{ front: socialist ? 6 : 7, support: socialist ? 3 : 4 }])),
    ],
  })),
  {
    id: 'SLM-15c',
    title: 'Socialists sit out a holy war',
    covers: ['SLM-15'],
    start: () => world({ red: { areas: ['rome'], age: 5, has: ['christianity', industry, 'socialism'] }, blue: { areas: ['greece', 'sicily'], age: 5, has: ['islam'] }, green: { areas: ['honshu'], age: 5 }, orange: { areas: ['gaul'], age: 5, has: ['christianity'] }, markers: [['green', 'manoeuvre'], ['green', 'civilise']], edit: (g) => void g.holyWars.push({ religion: 'christianity', area: 'sicily' }) }),
    script: [
      play('Green manoeuvres, and nobody else does. There is a holy war of the Christians in Sicily.', flip('green', 'manoeuvre')),
      play('Green stays where it is, and the Manoeuvres are over. Orange, Christian, loses 2 glory for sitting out the holy war. Red, Christian and Socialist, loses nothing.', endMovement('green'), gainsGlory('orange', -2), gainsGlory('red', 0)),
    ],
  },
]
