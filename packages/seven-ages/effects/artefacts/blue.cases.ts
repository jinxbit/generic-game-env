// Blue artefacts: what each gives the empires that have it.

import { build, by, cardId, check, endAction, endMovement, flip, gainsGlory, gainsLevels, gainsMoney, march, Name, noPower, play, playArtefact, putUp, refuse, tradeWith, unitsIn, until, waitsFor, world, type Check, type EffectCase, type EmpireSpec, type Seat, type WorldSpec } from '../kit.ts'
import { traded, tradeValue } from './reach.cases.ts'

const inHand = (seat: Seat, n: number) => check(`${Name(seat)}’s player holds ${n} card${n === 1 ? '' : 's'}`, (s) => s.game.players[s.game.empires[seat].owner].hand.length, n)
const buyGlory = (seat: Seat, n: number) => by(seat, { type: 'BUY_GLORY', purchases: { [seat]: n } })
const used = (seat: Seat, area: string, n: number) => check(`Its unit has used ${n} movement`, (s) => Math.max(...Object.values(s.game.units).filter((u) => u.empireId === seat && u.area === area).map((u) => u.mp)), n)
const spy = (cards: number, ...stacks: [Seat, string][]) => by('red', { type: 'PRE_ACTION', power: 'satellites', target: 'p2', cards, stacks: stacks.map(([empireId, area]) => ({ empireId, area })) })

/** One trade between Red and Blue, each with one card, played out. Card values are in the text. */
function trade(o: { id: string; title: string; covers: string[]; red: Partial<EmpireSpec>; blue?: Partial<EmpireSpec>; cards: [red: number, blue: number]; worth: [number, number]; say: string; checks: Check[]; more?: Partial<WorldSpec> }): EffectCase {
  return {
    id: o.id,
    title: o.title,
    covers: o.covers,
    start: () => world({ red: { areas: ['rome'], age: 6, ...o.red }, blue: { areas: ['epirus'], age: 6, ...o.blue }, markers: [['red', 'trade'], ['green', 'civilise']], hands: { red: [o.cards[0]], blue: [o.cards[1]] }, ...o.more }),
    script: [
      play('Red trades.', flip('red', 'trade')),
      play('With Blue.', tradeWith('red', 'blue')),
      play(`Red puts up a card worth ${o.worth[0]}.`, putUp('red', cardId(o.cards[0]))),
      play(`Blue puts up a card worth ${o.worth[1]}.`, putUp('blue', cardId(o.cards[1]))),
      until(o.say, traded, ...o.checks),
    ],
  }
}

/** Red may or may not trade with someone: whether they are in its Range. */
const reaches = (o: { id: string; title: string; covers: string[]; red: EmpireSpec; blue?: EmpireSpec; partner: Seat; green?: EmpireSpec; say: string; yes: boolean }): EffectCase => ({
  id: o.id,
  title: o.title,
  covers: o.covers,
  start: () => world({ red: o.red, blue: o.blue ?? { areas: ['bengal'], age: 5 }, ...(o.green ? { green: o.green } : {}), markers: [['red', 'trade']], hands: { red: [153], blue: [152], green: [155] } }),
  script: [
    play('Red trades, which takes an empire within Range.', flip('red', 'trade')),
    ...(o.red.has?.includes('satellites') ? [play('It spies on nobody first.', noPower('red'))] : []),
    o.yes ? play(o.say, tradeWith('red', o.partner), check(`Red trades with ${Name(o.partner)}`, (s) => s.game.step.kind, 'trade')) : refuse(o.say, tradeWith('red', o.partner), /within Range/),
  ],
})

export const cases: EffectCase[] = [
  // ------------------------------------------------------------ Renaissance
  {
    id: 'REN-2a',
    title: 'Renaissance: a second card in a trade',
    covers: ['REN-2', 'REN-3', 'REN-4'],
    start: () => world({ red: { areas: ['rome'], age: 6, has: ['renaissance', 'computing'] }, blue: { areas: ['epirus'], age: 6 }, markers: [['red', 'trade'], ['green', 'civilise']], hands: { red: [153, 158], blue: [152, 155] } }),
    script: [
      play('Red, who has Renaissance and Computing, trades.', flip('red', 'trade')),
      play('With Blue.', tradeWith('red', 'blue')),
      play('Red puts up a card worth 3.', putUp('red', cardId(153))),
      play('Blue puts up a card worth 3. Now Red may add a second; Blue may not.', putUp('blue', cardId(152)), waitsFor('red')),
      refuse('Not one from the deck, though it has Computing.', putUp('red', 'deck'), /Computing|deck/),
      play('Red adds a card worth 2.', putUp('red', cardId(158))),
      until('Red’s cards come to 5, against 3. Both go to Blue, who gives one.', traded, tradeValue('red', 5), tradeValue('blue', 3), inHand('red', 1), inHand('blue', 3)),
    ],
  },
  {
    id: 'REN-5a',
    title: 'Renaissance: glory for 30 money',
    covers: ['REN-5'],
    start: () => world({ red: { areas: ['rome'], age: 5, money: 49, has: ['renaissance'] }, blue: { areas: ['epirus'], age: 5, money: 50 }, markers: [['red', 'destiny']] }),
    script: [
      until('The turn is played to its Harvest, where empires may buy glory.', (s) => s.game.step.kind === 'buyGlory', waitsFor('red')),
      refuse('Red has 49 money: not enough for 2 glory.', buyGlory('red', 2), /can't afford/),
      play('It buys 1 for 30.', buyGlory('red', 1), gainsMoney('red', -30), check('Red’s player has bought 1 glory', (s) => s.game.boughtGlory?.p1, 1), waitsFor('blue')),
      play('Blue has no Renaissance. It buys 1 for 50.', buyGlory('blue', 1), gainsMoney('blue', -50)),
    ],
  },
  // ------------------------------------------------------------ Printing
  trade({ id: 'PRI-2a', title: 'Printing: +1 Trade number, and 1 level more for winning by 7', covers: ['PRI-2', 'PRI-3'], red: { has: ['renaissance', 'printing'] }, cards: [157, 123], worth: [6, 0], say: 'Red has Printing: 7 against 0. It gains 1 level for winning, 1 for starting the trade and 1 for winning by 7.', checks: [tradeValue('red', 7), tradeValue('blue', 0), gainsLevels('red', 3)] }),
  trade({ id: 'PRI-4a', title: 'Printing: nothing more for winning by 6', covers: ['PRI-4'], red: { has: ['renaissance', 'printing'] }, cards: [156, 123], worth: [5, 0], say: 'Red has Printing: 6 against 0. It gains 1 level for winning and 1 for starting the trade.', checks: [tradeValue('red', 6), tradeValue('blue', 0), gainsLevels('red', 2)] }),
  // ------------------------------------------------------------ Industrial Revolution
  {
    id: 'IND-3a',
    title: 'Industrial Revolution: double money from cities',
    covers: ['IND-3'],
    start: () => world({ red: { areas: ['rome', 'cisalpine'], age: 6, has: ['renaissance', 'industrialRevolution'], cities: { rome: 3 } }, blue: { areas: ['greece'], age: 6 }, markers: [['red', 'production']] }),
    script: [play('Red produces. Rome pays 3 and its city of 3 pays 6, Cis-Alpine 3; less 2 for the units.', flip('red', 'production'), gainsMoney('red', 10))],
  },
  // ------------------------------------------------------------ Paved roads
  {
    id: 'PAV-2a',
    title: 'Paved roads: a city in the mountains',
    covers: ['PAV-2', 'PAV-4'],
    start: () => world({ red: { areas: ['rome', 'apulia', 'greece', 'epirus'], has: ['pavedRoads'], cities: { apulia: 1 }, units: { rome: [['spear', 2]], greece: [['spear', 2]] } }, blue: { areas: ['egypt'] }, markers: [['red', 'manoeuvre']] }),
    script: [
      play('Red, who has Paved roads, manoeuvres.', flip('red', 'manoeuvre')),
      play('A Spear enters Apulia, a mountain area with a city: 1.', march('red', 'rome', ['apulia'], { count: 1 }), used('red', 'apulia', 1)),
      play('Another enters Epirus, a mountain area without one: 2.', march('red', 'greece', ['epirus'], { count: 1 }), used('red', 'epirus', 2)),
    ],
  },
  {
    id: 'PAV-3a',
    title: 'Paved roads help an attacker too',
    covers: ['PAV-3'],
    start: () => world({ red: { areas: ['rome', 'apulia'], has: ['pavedRoads'], cities: { apulia: 1 } }, blue: { areas: ['sicily'], units: { sicily: [['spear', 3]] } }, markers: [['blue', 'manoeuvre']] }),
    script: [
      play('Blue manoeuvres. It has no Paved roads, but Red has.', flip('blue', 'manoeuvre')),
      play('Two Spears attack Apulia, a mountain area with Red’s city: 1.', march('blue', 'sicily', ['apulia'], { count: 2 }), used('blue', 'apulia', 1)),
    ],
  },
  // ------------------------------------------------------------ Railways
  reaches({ id: 'RAI-2a', title: 'Without Railways: Range 5 in age 5', covers: ['RAI-2'], red: { areas: ['rome'], age: 5, has: ['pavedRoads', 'industrialRevolution'] }, blue: { areas: ['sweden'], age: 5 }, partner: 'blue', say: 'Blue, in Sweden, is 6 areas away.', yes: false }),
  reaches({ id: 'RAI-2b', title: 'Railways: 1 more Range', covers: ['RAI-2'], red: { areas: ['rome'], age: 5, has: ['pavedRoads', 'industrialRevolution', 'railways'] }, blue: { areas: ['sweden'], age: 5 }, partner: 'blue', say: 'Blue, in Sweden, is 6 areas away. Red has Railways.', yes: true }),
  {
    id: 'RAI-3a',
    title: 'Railways: into its own cities for nothing',
    covers: ['RAI-3', 'RAI-4'],
    start: () => world({ red: { areas: ['rome', 'apulia', 'cisalpine'], age: 5, has: ['pavedRoads', 'industrialRevolution', 'railways'], cities: { apulia: 1 }, units: { rome: [['rifle', 3]] } }, blue: { areas: ['gaul'], age: 5 }, markers: [['red', 'manoeuvre']] }),
    script: [
      play('Red, who has Railways, manoeuvres.', flip('red', 'manoeuvre')),
      play('A Rifle enters Apulia, where Red has a city: 0.', march('red', 'rome', ['apulia'], { count: 1 }), used('red', 'apulia', 0)),
      play('Another enters Cis-Alpine, where it has none: 1.', march('red', 'rome', ['cisalpine'], { count: 1 }), used('red', 'cisalpine', 1)),
      play('It goes on into Gaul, where Blue has a city: 1 more.', march('red', 'cisalpine', ['gaul'], { count: 1 }), used('red', 'gaul', 2)),
    ],
  },
  // ------------------------------------------------------------ Radio
  ...([
    ['RAD-2a', 'Without Radio: no Range through other empires', [], false],
    ['RAD-2b', 'Radio: Range through other empires', ['radio'], true],
  ] as const).map(([id, title, more, yes]) =>
    reaches({ id, title, covers: ['RAD-2'], red: { areas: ['muscovy'], age: 6, has: [...more] }, blue: { areas: ['gorky', 'komi', 'mordovia', 'smolensk'], age: 6 }, green: { areas: ['poland'], age: 6 }, partner: 'green', say: `Blue is on every side of Red’s Muscovy; Green is behind it, in Poland.${yes ? ' Red has Radio.' : ''}`, yes })),
  ...([
    ['RAD-3a', 'Radio: a Tactician next to the battle', ['radio'], 'rome', 'The Tactician is in Rome, next to Apulia, and Red has Radio.', true],
    ['RAD-3b', 'Without Radio a Tactician must be there', [], 'rome', 'The Tactician is in Rome, next to Apulia. Red has no Radio.', false],
    ['RAD-4a', 'Radio: not a Tactician further away', ['radio'], 'alps', 'The Tactician is in the Alps, two areas from Apulia.', false],
  ] as const).map(([id, title, more, at, why, yes]): EffectCase => ({
    id,
    title,
    covers: [id.slice(0, 5)],
    start: () => world({ red: { areas: ['rome', 'alps'], age: 6, has: [...more], leaders: { [at]: ['tactician'] }, units: { rome: [['rifle', 4]] } }, blue: { areas: ['apulia', 'greece'], age: 6, units: { apulia: [['rifle', 2]] } }, markers: [['red', 'manoeuvre']] }),
    script: [
      play('Red manoeuvres.', flip('red', 'manoeuvre')),
      play('Three Rifles attack Apulia.', march('red', 'rome', ['apulia'], { count: 3 })),
      play('Red has finished moving, and the battle begins: each side has picked its card.', endMovement('red')),
      yes
        ? play(`${why} Red may pick another card.`, by('red', { type: 'REDRAW', redraw: true }), check('Red has picked again', (s) => s.game.step.kind === 'conflicts' && s.game.step.conflict?.active.redrawn))
        : refuse(`${why} Red can’t pick another card.`, by('red', { type: 'REDRAW', redraw: true }), /pick|card|Tactician|redraw|again/i),
    ],
  })),
  // ------------------------------------------------------------ Computing
  ...([true, false] as const).map((yes): EffectCase => ({
    id: yes ? 'COM-2a' : 'COM-3a',
    title: yes ? 'Computing: a card from the deck' : 'Without Computing: no card from the deck',
    covers: [yes ? 'COM-2' : 'COM-3'],
    start: () => world({ red: { areas: ['rome'], age: 6, has: yes ? ['computing'] : [] }, blue: { areas: ['epirus'], age: 6 }, markers: [['red', 'trade'], ['green', 'civilise']], hands: { red: [153], blue: [152] }, deck: [5] }),
    script: [
      play(`Red trades. It has ${yes ? 'Computing' : 'no Computing'}.`, flip('red', 'trade')),
      play('With Blue.', tradeWith('red', 'blue')),
      ...(yes
        ? [
            play('Red keeps its own card and puts up one from the deck, where every card is worth 5.', putUp('red', 'deck'), inHand('red', 1)),
            play('Blue puts up a card worth 3.', putUp('blue', cardId(152))),
            until('5 against 3.', traded, tradeValue('red', 5), tradeValue('blue', 3)),
          ]
        : [refuse('Red wants to put up a card from the deck.', putUp('red', 'deck'), /Only an empire with Computing/)]),
    ],
  })),
  // ------------------------------------------------------------ Rutters
  {
    id: 'RUT-2a',
    title: 'Rutters: Ships of the line before level 23',
    covers: ['RUT-2'],
    start: () => world({ red: { areas: ['rome'], level: 16, has: ['rutters'] }, blue: { areas: ['greece'], level: 16 }, markers: [['red', 'production'], ['blue', 'production']] }),
    script: [
      play('Red, on level 16 with Rutters, produces.', flip('red', 'production')),
      play('It builds a Ship of the line.', build('red', 'shipOfTheLine', 'rome'), unitsIn('red', 'rome', 2)),
      play('Red ends its Production.', endAction('red')),
      play('Blue, on level 16 without, produces.', flip('blue', 'production')),
      refuse('It can’t build one.', build('blue', 'shipOfTheLine', 'greece'), /needs progress level 23/),
    ],
  },
  {
    id: 'RUT-3a',
    title: 'Rutters: into the oceans',
    covers: ['RUT-3'],
    start: () => world({ red: { areas: ['portugal'], age: 4, has: ['rutters'], units: { portugal: [['spear', 1], ['shipOfTheLine', 1]] } }, blue: { areas: ['ireland'], age: 4, units: { ireland: [['spear', 1], ['shipOfTheLine', 1]] } }, markers: [['red', 'manoeuvre'], ['blue', 'manoeuvre']] }),
    script: [
      play('Red, who has Rutters, manoeuvres.', flip('red', 'manoeuvre')),
      play('Its ship sails into the North Atlantic, an ocean.', march('red', 'portugal', ['bayOfBiscay', 'northAtlantic'], { type: 'shipOfTheLine' }), unitsIn('red', 'northAtlantic', 1)),
      play('Red has finished moving.', endMovement('red')),
      play('Blue, who hasn’t, manoeuvres.', flip('blue', 'manoeuvre')),
      refuse('Its ship can’t follow.', march('blue', 'ireland', ['bayOfBiscay', 'northAtlantic'], { type: 'shipOfTheLine' }), /Only an empire with Rutters/),
    ],
  },
  reaches({ id: 'RUT-4a', title: 'Without Rutters: no Range over an ocean', covers: ['RUT-4'], red: { areas: ['ireland'], age: 4 }, blue: { areas: ['quebec'], age: 4 }, partner: 'blue', say: 'Blue is in Quebec, 4 areas away over the ocean.', yes: false }),
  reaches({ id: 'RUT-4b', title: 'Rutters: Range over an ocean', covers: ['RUT-4'], red: { areas: ['ireland'], age: 4, has: ['rutters'] }, blue: { areas: ['quebec'], age: 4 }, partner: 'blue', say: 'Blue is in Quebec, 4 areas away over the ocean. Red has Rutters.', yes: true }),
  // ------------------------------------------------------------ Satellites
  reaches({ id: 'SAT-2a', title: 'Satellites: the whole world within Range', covers: ['SAT-2'], red: { areas: ['rome'], age: 7, has: ['satellites'] }, blue: { areas: ['tasmania'], age: 7 }, partner: 'blue', say: 'Blue is in Tasmania.', yes: true }),
  {
    id: 'SAT-3a',
    title: 'Satellites look at cards and units',
    covers: ['SAT-3', 'SAT-4'],
    start: () => world({ red: { areas: ['rome'], age: 7, has: ['satellites'], money: 10 }, blue: { areas: ['egypt', 'nubia'], age: 7 }, markers: [['red', 'civilise']], hands: { blue: [153, 155, 157] } }),
    script: [
      play('Red turns over its Civilise marker. Before it acts it may use its Satellites.', flip('red', 'civilise'), waitsFor('red')),
      play('It looks at 2 of the 3 cards of Blue’s player and at Blue’s units in Egypt: 3 money.', spy(2, ['blue', 'egypt']), gainsMoney('red', -3), check('It has seen 2 cards', (s) => s.game.peeks.at(-1)?.cards.length, 2), check('And 1 stack of units', (s) => (s.game.peeks.at(-1) as { stacks?: unknown[] } | undefined)?.stacks?.length, 1), inHand('blue', 3)),
    ],
  },
  {
    id: 'SAT-5a',
    title: 'Satellites: no more than it can pay for',
    covers: ['SAT-5'],
    start: () => world({ red: { areas: ['rome'], age: 7, has: ['satellites'], money: 1 }, blue: { areas: ['egypt', 'nubia'], age: 7 }, markers: [['red', 'civilise']], hands: { blue: [153, 155, 157] } }),
    script: [
      play('Red, with 1 money, turns over its Civilise marker.', flip('red', 'civilise')),
      refuse('It wants to look at two stacks.', spy(0, ['blue', 'egypt'], ['blue', 'nubia']), /costs 1 money/),
      play('It asks for 2 cards, and sees the 1 it can pay for.', spy(2), gainsMoney('red', -1), check('It has seen 1 card', (s) => s.game.peeks.at(-1)?.cards.length, 1)),
    ],
  },
  // ------------------------------------------------------------ Universal suffrage
  {
    id: 'SUF-2a',
    title: 'Universal suffrage: units in cities cost less',
    covers: ['SUF-2', 'SUF-3'],
    start: () => world({ red: { areas: ['rome', 'cisalpine', 'sicily'], age: 5, has: ['renaissance', 'democracy', 'universalSuffrage'], cities: { rome: 3, cisalpine: 1, sicily: 3 }, disordered: ['sicily'], units: { rome: [['rifle', 3]], cisalpine: [['rifle', 3]], sicily: [['rifle', 2]] } }, blue: { areas: ['greece'], age: 5 }, markers: [['red', 'production']] }),
    script: [play('Red, a Democracy, produces. Rome pays 6 and Cis-Alpine 4; Sicily is in disorder. Of 3 units in Rome, with a city of 3, 1 must be paid for all the same; of 3 in Cis-Alpine, with a city of 1, 2; of 2 in disordered Sicily, both: 5.', flip('red', 'production'), gainsMoney('red', 5))],
  },
  trade({ id: 'SUF-4a', title: 'Universal suffrage: money for a lost trade', covers: ['SUF-4'], red: { has: ['renaissance', 'democracy', 'universalSuffrage'] }, cards: [153, 157], worth: [3, 6], say: 'Red loses, and as a Democracy with Universal suffrage takes the money of both cards: 9.', checks: [tradeValue('red', 3), tradeValue('blue', 6), gainsLevels('red', 0), gainsMoney('red', 9), gainsMoney('blue', 0)] }),
  trade({ id: 'SUF-5a', title: 'Universal suffrage without a government', covers: ['SUF-5'], red: { has: ['renaissance', 'universalSuffrage'] }, cards: [153, 157], worth: [3, 6], say: 'Red loses. It has no government, so Universal suffrage does nothing: it takes the 6 of Blue’s card.', checks: [gainsLevels('red', 0), gainsMoney('red', 6)] }),
  {
    id: 'SUF-5b',
    title: 'Universal suffrage without a government, in Production',
    covers: ['SUF-5'],
    start: () => world({ red: { areas: ['rome'], age: 5, has: ['renaissance', 'universalSuffrage'], cities: { rome: 3 }, units: { rome: [['rifle', 3]] } }, blue: { areas: ['greece'], age: 5 }, markers: [['red', 'production']] }),
    script: [play('Red produces. Rome pays 6, and all 3 units must be paid for.', flip('red', 'production'), gainsMoney('red', 3))],
  },
  trade({ id: 'SUF-6a', title: 'Universal suffrage and an Autocracy', covers: ['SUF-6'], red: { has: ['renaissance', 'autocracy', 'universalSuffrage'] }, cards: [153, 157], worth: [3, 6], say: 'Red loses. It is an Autocracy, so Universal suffrage does nothing: it takes the 6 of Blue’s card.', checks: [gainsLevels('red', 0), gainsMoney('red', 6)] }),
  // ------------------------------------------------------------ Moon landing, Mars landing
  {
    id: 'MOO-2a',
    title: 'Moon landing: 1 glory for each Civilise',
    covers: ['MOO-2'],
    start: () => world({ red: { areas: ['rome'], age: 7, has: ['moonLanding'] }, blue: { areas: ['greece'], age: 7 }, markers: [['red', 'production'], ['red', 'civilise'], ['red', 'civilise']] }),
    script: [
      play('Red produces: nothing.', flip('red', 'production'), gainsGlory('red', 0)),
      play('Red ends its Production.', endAction('red')),
      play('Red civilises.', flip('red', 'civilise'), gainsGlory('red', 1)),
      play('Red ends its Civilise.', endAction('red'), gainsGlory('red', 0)),
      play('And civilises again.', flip('red', 'civilise'), gainsGlory('red', 1)),
    ],
  },
  ...([true, false] as const).map((moon): EffectCase => ({
    id: moon ? 'MOO-3a' : 'MOO-3b',
    title: moon ? 'Moon landing: 7 more for ending the game' : 'Ending the game without the Moon landing',
    covers: ['MOO-3'],
    start: () => world({ red: { areas: ['honshu'], level: 49, has: moon ? ['moonLanding'] : [], leaders: { honshu: ['scientist'] } }, blue: { areas: ['greece'], age: 7 }, green: { areas: ['egypt'], age: 7 }, markers: [['red', 'destiny']] }),
    script: [until(`The turn is played out. With its Scientist Red passes the last level, for 7 glory.${moon ? ' The Moon landing brings 7 more.' : ''}`, (s) => s.game.step.kind === 'gameOver', check(`Red’s glory for it is ${moon ? 14 : 7}`, (s) => s.game.chronicle.filter((x) => x.kind === 'glory' && x.empires?.includes('red') && /last level|Moon landing/.test(x.text)).reduce((n, x) => n + Number(x.data?.glory ?? x.data?.n ?? 0), 0), moon ? 14 : 7))],
  })),
  {
    id: 'MOO-4a',
    title: 'Moon landing: 7 more for ending the game with the Internet',
    covers: ['MOO-4', 'NET-2', 'NET-3'],
    start: () => world({ red: { areas: ['rome'], age: 7, has: ['computing', 'satellites', 'moonLanding'], money: 0 }, blue: { areas: ['greece'], age: 7 }, markers: [['red', 'civilise']], hands: { red: ['internet'] }, glory: { red: 10, blue: 20, green: 5 }, deck: [2] }),
    script: [
      play('Red civilises, with the Internet in hand.', flip('red', 'civilise')),
      play('It plays it. Blue’s player is ahead in glory: 2 cards from the deck, where every card is worth 2. That is 4, and 7 for the Moon landing.', playArtefact('red', 'internet'), gainsGlory('red', 11), check('The game is over', (s) => s.status, 'completed')),
    ],
  },
  {
    id: 'MAR-3a',
    title: 'Mars landing: 1 glory for each action',
    covers: ['MAR-3'],
    start: () => world({ red: { areas: ['rome'], age: 7, has: ['marsLanding'] }, blue: { areas: ['greece'], age: 7 }, markers: [['red', 'production'], ['red', 'civilise'], ['blue', 'civilise']] }),
    script: [
      play('Red produces.', flip('red', 'production'), gainsGlory('red', 1)),
      play('It builds a Rifle.', build('red', 'motorised', 'rome'), gainsGlory('red', 0)),
      play('Red ends its Production.', endAction('red'), gainsGlory('red', 0)),
      play('Red civilises.', flip('red', 'civilise'), gainsGlory('red', 1)),
      play('Red ends its Civilise.', endAction('red')),
      play('Blue civilises: nothing for Red.', flip('blue', 'civilise'), gainsGlory('red', 0), gainsGlory('blue', 0)),
    ],
  },
  {
    id: 'MAR-4a',
    title: 'Mars landing: nothing for a pass',
    covers: ['MAR-4'],
    start: () => world({ red: { areas: ['rome'], age: 7, has: ['marsLanding'], onMap: { rome: ['forum'] } }, blue: { areas: ['greece'], age: 7 }, markers: [['red', 'production'], ['blue', 'civilise']] }),
    script: [play('Red turns over its Production marker and passes, to save a +1 go with its Forum.', flip('red', 'production', true), gainsGlory('red', 0), check('Red has saved a +1 go', (s) => s.game.empires.red.plusGo, 1))],
  },
  {
    id: 'MAR-5a',
    title: 'Mars landing: nothing for a Vote',
    covers: ['MAR-5'],
    start: () => world({ red: { areas: ['rome'], age: 7, has: ['christianity', 'marsLanding', 'heresy'] }, blue: { areas: ['greece'], age: 7 }, markers: [['red', 'production']], deck: [3] }),
    script: [play('Red turns over its Production marker. There is a heresy in its faith, so the action becomes a Vote.', flip('red', 'production'), gainsGlory('red', 0), check('Red is in a Vote', (s) => s.game.step.kind, 'heresyVote'))],
  },
  // ------------------------------------------------------------ General AI, Internet
  {
    id: 'NET-2a',
    title: 'The Internet: 2 cards for each player ahead',
    covers: ['NET-2', 'NET-3'],
    start: () => world({ red: { areas: ['rome'], age: 7, has: ['computing', 'satellites'], money: 0 }, blue: { areas: ['greece'], age: 7 }, markers: [['red', 'civilise']], hands: { red: ['internet'] }, glory: { red: 10, blue: 20, green: 11 }, deck: [2] }),
    script: [
      play('Red civilises, with the Internet in hand.', flip('red', 'civilise')),
      play('It plays it. Both other players are ahead in glory: 4 cards from the deck, where every card is worth 2. History ends, and Blue’s player, with 20, has won.', playArtefact('red', 'internet'), gainsGlory('red', 8), check('The game is over', (s) => s.status, 'completed'), check('Blue’s player has won', (s) => s.winnerPlayerIds, ['p2'])),
    ],
  },
]
