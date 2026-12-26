// What an empire builds in its Production: where, how many, at what price,
// every unit type, forts, elite markers, and the units all empires share.

import { build, check, endAction, flip, gainsLevels, gainsMoney, hasElites, nextTurn, play, putUp, cardId, refuse, tradeWith, unitsIn, until, world, type EffectCase, type EmpireSpec, type ScriptStep, type WorldSpec } from '../kit.ts'
import { UNIT_TYPE } from '../../src/engine/query.ts'
import type { Shade } from '../../src/types.ts'
import { elephantsInPool, elite, fort, hasMoney, leave, noCapital, placeMarkers, production } from './parts.ts'

const nameOf = (type: string) => UNIT_TYPE[type].name
const many = (n: number, type: string) => `${n} ${nameOf(type)}${n === 1 ? '' : 's'}`

// ------------------------------------------------------------ every unit type

/** The chart printed under the Progress track, read off the map: what each costs, and the level it can first be built at. */
const CHART: [type: string, cost: number, level: number][] = [
  ['spear', 2, 1], ['archer', 3, 1], ['chariot', 4, 3], ['galley', 5, 4], ['ltHorse', 4, 6], ['hsArcher', 4, 8], ['elephant', 4, 10], ['catapult', 3, 11], ['sword', 2, 12], ['knight', 4, 17],
  ['shipOfTheLine', 5, 23], ['cannon', 3, 25], ['rifle', 2, 28], ['artillery', 3, 31], ['horseArtillery', 4, 34], ['cruiser', 5, 36], ['battleship', 5, 39], ['motorised', 2, 40], ['tank', 4, 43], ['fighter', 7, 44], ['bomber', 7, 46], ['nuke', 7, 47], ['starwars', 7, 49],
]
/** Red is one level short of the unit, Blue just far enough. Both have a leader and an elephant area, which the shared units need. */
const unit = ([type, cost, level]: (typeof CHART)[number], i: number): EffectCase => {
  const spec = (areas: string[], at: number): EmpireSpec => ({ areas, level: at, money: 40, leaders: { [areas[0]]: ['artist'] } })
  return {
    id: `UNT-${2 * i + 1}a`,
    title: `${nameOf(type)}: ${cost} money, from level ${level}`,
    covers: [`UNT-${2 * i + 1}`, `UNT-${2 * i + 2}`],
    start: () => world({ red: spec(['rome', 'sahara'], Math.max(1, level - 1)), blue: spec(['greece', 'sudan'], level), markers: [...(level > 1 ? [['red', 'production'] as ['red', 'production']] : []), ['blue', 'production'], ['green', 'civilise']], options: { kingdomsUnits: true } }),
    script: [
      ...(level > 1
        ? [
            play(`Red, at level ${level - 1}, produces.`, flip('red', 'production')),
            refuse(`It can’t build ${/^[AE]/.test(nameOf(type)) ? 'an' : 'a'} ${nameOf(type)} yet.`, build('red', type, 'rome'), new RegExp(`needs progress level ${level}`)),
            play('Its Production ends.', endAction('red')),
          ]
        : []),
      play(`Blue, at level ${level}, produces.`, flip('blue', 'production')),
      play(`It builds one for ${cost}.`, build('blue', type, 'greece'), gainsMoney('blue', -cost), unitsIn('blue', 'greece', 2)),
    ],
  }
}

// ------------------------------------------------------------ the counters of a set

const COUNTERS: Record<Shade, [older: string, newer: string, n: number][]> = {
  dark: [['spear', 'rifle', 5], ['sword', 'motorised', 5], ['archer', 'cannon', 3], ['catapult', 'artillery', 2], ['chariot', 'knight', 3], ['ltHorse', 'tank', 3], ['hsArcher', 'horseArtillery', 3], ['galley', 'cruiser', 4], ['shipOfTheLine', 'battleship', 3], ['fighter', 'bomber', 3]],
  striped: [['spear', 'rifle', 5], ['sword', 'motorised', 4], ['archer', 'cannon', 2], ['catapult', 'artillery', 2], ['chariot', 'knight', 3], ['ltHorse', 'tank', 2], ['hsArcher', 'horseArtillery', 2], ['galley', 'cruiser', 5], ['shipOfTheLine', 'battleship', 4], ['fighter', 'bomber', 3]],
  light: [['spear', 'rifle', 6], ['sword', 'motorised', 5], ['archer', 'cannon', 3], ['catapult', 'artillery', 3], ['chariot', 'knight', 3], ['ltHorse', 'tank', 3], ['hsArcher', 'horseArtillery', 2], ['galley', 'cruiser', 4], ['shipOfTheLine', 'battleship', 4], ['fighter', 'bomber', 4]],
}
const counterSet = (shade: Shade, id: string): EffectCase =>
  production({
    id, title: `All the counters of a ${shade} set`, covers: ['BLD-13', 'BLD-14', `BLD-${{ dark: 15, striped: 16, light: 17 }[shade]}`],
    red: { areas: ['rome'], level: 46, money: 199, units: { rome: [['starwars', 1]] }, leaders: { rome: ['administrator'] } },
    more: { edit: (g) => void (g.empires.red.counterSet = `red-${shade}`) },
    say: `It has the ${shade} counters, 199 money, and an Administrator in Rome who lets it build any number there.`,
    script: COUNTERS[shade].flatMap(([older, newer, n]): ScriptStep[] => [
      play(`${many(n - 1, older)} and ${many(1, newer)}: two sides of the same counters.`, build('red', older, 'rome', n - 1)),
      play(`The ${nameOf(newer)} is the last of the ${n}.`, build('red', newer, 'rome')),
      refuse(`Neither another ${nameOf(older)}…`, build('red', older, 'rome'), /counters left/),
      refuse(`…nor another ${nameOf(newer)}.`, build('red', newer, 'rome'), /counters left/),
    ]),
  })

// ------------------------------------------------------------ cavalry and ships until a trade

const barred = (seat: 'red' | 'blue') => (g: Parameters<NonNullable<WorldSpec['edit']>>[0]) => void Object.assign(g.empires[seat], { noCavalry: true, noShips: true })
const mayBuild = (seat: 'red' | 'blue', yes: boolean) => check(`${seat === 'red' ? 'Red' : 'Blue'} may ${yes ? 'now build cavalry and ships' : 'still build neither cavalry nor ships'}`, (s) => [s.game.empires[seat].noCavalry, s.game.empires[seat].noShips], [!yes, !yes])
const barredTrade = (o: { id: string; title: string; covers: string[]; say: string; edit: WorldSpec['edit']; deck?: boolean; then: ReturnType<typeof mayBuild>[]; more?: ScriptStep[] }): EffectCase => ({
  id: o.id, title: o.title, covers: o.covers,
  start: () => world({ red: { areas: ['rome', 'cisalpine'], level: 9, money: 30 }, blue: { areas: [o.deck ? 'hawaii' : 'epirus'], level: 9 }, markers: [['red', 'trade'], ['green', 'civilise']], hands: { red: [153], blue: [157] }, edit: o.edit }),
  script: [
    play(`Red trades. ${o.say}`, flip('red', 'trade')),
    ...(o.deck
      ? [play('No empire is in Range, so it trades with the deck.', tradeWith('red', 'deck')), play('Red puts up its card.', putUp('red', cardId(153)))]
      : [play('With Blue.', tradeWith('red', 'blue')), play('Red puts up a card worth 3.', putUp('red', cardId(153))), play('Blue puts up a card worth 6.', putUp('blue', cardId(157)))]),
    until(o.deck ? 'The trade is played out.' : 'Blue wins the trade.', (s) => s.game.chronicle.some((x) => x.kind === 'trade'), ...o.then),
    ...(o.more ?? []),
  ],
})

const K: Partial<WorldSpec> = { options: { kingdomsUnits: true } }
const herd = (n: number): EmpireSpec => ({ areas: ['epirus'], level: 10, units: { epirus: [['spear', 1], ['elephant', n]] } })

export const cases: EffectCase[] = [
  // ------------------------------------------------------------ what and where
  production({
    id: 'BLD-1a', title: 'Units and markers in any order, while the money lasts', covers: ['BLD-1', 'BLD-2'], red: { areas: ['rome', 'cisalpine'], cities: { rome: 3 }, money: 9 },
    say: 'It earns 9, pays 2 for its units and has 16.', checks: [hasMoney('red', 16)],
    script: [
      play('A Spear in Rome, 2.', build('red', 'spear', 'rome'), gainsMoney('red', -2)),
      play('A fort in Rome, 5.', fort('red', 'rome'), gainsMoney('red', -5)),
      play('An Archer in Rome, 3.', build('red', 'archer', 'rome'), gainsMoney('red', -3)),
      play('An elite marker: 4 for the 4 units it has now.', elite('red'), gainsMoney('red', -4)),
      refuse('A Chariot costs 4, and 2 is left.', build('red', 'chariot', 'cisalpine'), /costs 4; Red have 2/),
      play('A Spear in Cis-Alpine for the last 2.', build('red', 'spear', 'cisalpine'), hasMoney('red', 0)),
    ],
  }),
  production({
    id: 'BLD-3a', title: 'Where units may be built', covers: ['BLD-3', 'BLD-4', 'BLD-5', 'BLD-6', 'BLD-7', 'BLD-8'],
    red: { areas: ['rome', 'hungary', 'cisalpine'], level: 23, money: 60, units: { rome: [['spear', 1]], hungary: [['spear', 1]], cisalpine: [['spear', 1]], centralMediterranean: [['galley', 1]], indianOcean: [['shipOfTheLine', 1]] } },
    say: 'It controls Rome and Cis-Alpine on the coast, Hungary inland, a sea and an ocean.',
    script: [
      refuse('A Spear in Epirus: that is Blue’s.', build('red', 'spear', 'epirus'), /areas the empire controls/),
      refuse('A Spear in Greece: that is nobody’s.', build('red', 'spear', 'greece'), /areas the empire controls/),
      refuse('A Galley in Hungary: no coast.', build('red', 'galley', 'hungary'), /coastal areas/),
      refuse('A Ship-of-the-line in the Indian Ocean: not in an ocean.', build('red', 'shipOfTheLine', 'indianOcean'), /ocean areas/),
      refuse('A Spear in the Central Mediterranean: only ships there.', build('red', 'spear', 'centralMediterranean'), /Only ships/),
      play('A Galley in Rome, on the coast.', build('red', 'galley', 'rome'), unitsIn('red', 'rome', 2)),
      play('A Galley at sea, in the Central Mediterranean.', build('red', 'galley', 'centralMediterranean'), unitsIn('red', 'centralMediterranean', 2)),
      play('A Spear in Hungary.', build('red', 'spear', 'hungary'), unitsIn('red', 'hungary', 2)),
    ],
  }),
  production({
    id: 'BLD-9a', title: 'Building in a disordered area', covers: ['BLD-9'], red: { areas: ['rome', 'cisalpine'], disordered: ['cisalpine'], money: 20 }, say: 'Cis-Alpine is in disorder.',
    script: [play('A Spear in Cis-Alpine all the same.', build('red', 'spear', 'cisalpine'), unitsIn('red', 'cisalpine', 2), gainsMoney('red', -2))],
  }),
  production({
    id: 'BLD-10a', title: 'Older units can still be built', covers: ['BLD-10'], red: { areas: ['rome', 'cisalpine'], age: 7, money: 20 }, say: 'It is in age 7.',
    script: [play('A Spear, for 2.', build('red', 'spear', 'rome'), gainsMoney('red', -2)), play('An Archer, for 3.', build('red', 'archer', 'cisalpine'), gainsMoney('red', -3))],
  }),
  {
    id: 'BLD-11a', title: 'Only in its own Production', covers: ['BLD-11'],
    start: () => world({ red: { areas: ['rome'] }, blue: { areas: ['epirus'] }, markers: [['red', 'production'], ['blue', 'production'], ['green', 'civilise']] }),
    script: [play('Red produces.', flip('red', 'production')), refuse('Blue can’t build now.', build('blue', 'spear', 'epirus'), /can’t build now/), play('Red ends its action.', endAction('red')), refuse('Red can’t build any more.', build('red', 'spear', 'rome'), /can’t build now/)],
  },
  counterSet('dark', 'BLD-13a'),
  counterSet('striped', 'BLD-13b'),
  counterSet('light', 'BLD-13c'),

  // ------------------------------------------------------------ no cavalry, no ships
  production({
    id: 'BLD-18a', title: 'An empire that can’t build cavalry or ships', covers: ['BLD-18', 'BLD-19'], red: { areas: ['rome'], money: 20 }, more: { edit: barred('red') }, say: 'Its card shows neither cavalry nor ships.',
    script: [refuse('No Chariot.', build('red', 'chariot', 'rome'), /can't build cavalry until it trades/), refuse('No Galley.', build('red', 'galley', 'rome'), /can't build ships until it trades/), play('A Spear is fine.', build('red', 'spear', 'rome'))],
  }),
  barredTrade({
    id: 'BLD-20a', title: 'Cavalry and ships after the first trade, even a lost one', covers: ['BLD-20'], say: 'It can’t build cavalry or ships; Blue can.', edit: barred('red'), then: [mayBuild('red', true), gainsLevels('red', 0)],
    more: [
      until('The turn is played to its end.', nextTurn),
      ...placeMarkers('red'),
      until('Production comes up.', (s) => s.game.step.kind === 'flip' && s.game.step.action === 'production'),
      play('Red produces.', flip('red', 'production')),
      play('It builds a Chariot.', build('red', 'chariot', 'rome'), gainsMoney('red', -4)),
      play('And a Galley.', build('red', 'galley', 'cisalpine'), gainsMoney('red', -5)),
    ],
  }),
  barredTrade({ id: 'BLD-20b', title: 'The partner learns from the trader too', covers: ['BLD-20'], say: 'Blue is the one that can’t build cavalry or ships.', edit: barred('blue'), then: [mayBuild('blue', true)] }),
  barredTrade({ id: 'BLD-21a', title: 'Two empires without cavalry or ships', covers: ['BLD-21'], say: 'Neither it nor Blue can build cavalry or ships.', edit: (g) => { barred('red')(g); barred('blue')(g) }, then: [mayBuild('red', false), mayBuild('blue', false)] }),
  barredTrade({ id: 'BLD-22a', title: 'The deck teaches no riding', covers: ['BLD-22'], say: 'It can’t build cavalry or ships.', edit: barred('red'), deck: true, then: [mayBuild('red', false)] }),

  // ------------------------------------------------------------ how many in one area
  production({
    id: 'LIM-1a', title: 'As many as the city is worth', covers: ['LIM-1', 'LIM-2', 'LIM-3', 'LIM-4', 'LIM-5', 'LIM-6'],
    red: { areas: ['rome', 'cisalpine'], cities: { rome: 3 }, money: 60, units: { rome: [['sword', 4]], cisalpine: [['sword', 1]], centralMediterranean: [['galley', 1]] } },
    say: 'Rome has a city of 3, Cis-Alpine none. The 4 units already in Rome don’t matter.',
    script: [
      play('Two Spears in Rome.', build('red', 'spear', 'rome', 2)),
      play('An Archer in Rome: that is 3.', build('red', 'archer', 'rome'), unitsIn('red', 'rome', 7)),
      refuse('No fourth unit there, not even a ship.', build('red', 'galley', 'rome'), /at most 3 unit/),
      play('A fort isn’t a unit: it fits.', fort('red', 'rome')),
      play('One Spear in Cis-Alpine, which has no city.', build('red', 'spear', 'cisalpine')),
      refuse('No second one there.', build('red', 'spear', 'cisalpine'), /at most 1 unit/),
      play('One Galley at sea.', build('red', 'galley', 'centralMediterranean')),
      refuse('No second one there.', build('red', 'galley', 'centralMediterranean'), /at most 1 unit/),
    ],
  }),
  production({
    id: 'LIM-7a', title: 'Any number with an Administrator', covers: ['LIM-7'], red: { areas: ['rome', 'cisalpine'], money: 60, leaders: { cisalpine: ['administrator'] } }, say: 'An Administrator is in Cis-Alpine, which has no city.',
    script: [play('Five Swords in Cis-Alpine.', build('red', 'sword', 'cisalpine', 5), unitsIn('red', 'cisalpine', 6), gainsMoney('red', -10)), play('One in Rome, with its city of 1.', build('red', 'spear', 'rome')), refuse('No second one there.', build('red', 'spear', 'rome'), /at most 1 unit/)],
  }),

  ...CHART.map(unit),

  // ------------------------------------------------------------ forts and elite markers
  production({
    id: 'MRK-1a', title: 'Forts: 5 each, one in every land area', covers: ['MRK-1', 'MRK-2', 'MRK-3', 'MRK-4'], red: { areas: ['rome', 'cisalpine', 'greece'], money: 40, units: { rome: [['spear', 1]], cisalpine: [['spear', 1]], greece: [['spear', 1]], centralMediterranean: [['galley', 1]] } },
    say: 'It has three land areas and a sea.',
    script: [
      play('A fort in Rome.', fort('red', 'rome'), gainsMoney('red', -5)),
      refuse('Not a second one there.', fort('red', 'rome'), /already a fort/),
      play('A fort in Cis-Alpine too.', fort('red', 'cisalpine'), gainsMoney('red', -5)),
      play('And one in Greece.', fort('red', 'greece'), gainsMoney('red', -5)),
      refuse('None at sea.', fort('red', 'centralMediterranean'), /only in your land areas/),
      refuse('None in Blue’s Epirus.', fort('red', 'epirus'), /only in your land areas/),
    ],
  }),
  production({
    id: 'MRK-5a', title: 'Barbarians build no forts', covers: ['MRK-5'], red: { areas: ['rome'], card: 106, money: 20 }, more: { edit: noCapital('red', false) }, say: 'The Medes are Barbarians.',
    script: [refuse('No fort.', fort('red', 'rome'), /Barbarians can’t build forts/), play('Units they can build.', build('red', 'spear', 'rome'))],
  }),
  production({ id: 'MRK-6a', title: 'No fort without 5 money', covers: ['MRK-6'], red: { areas: ['rome'], money: 0 }, say: 'It earns 4 and pays 1.', checks: [hasMoney('red', 3)], script: [refuse('A fort costs 5.', fort('red', 'rome'), /A fort costs 5; Red have 3/)] }),
  production({
    id: 'MRK-7a', title: 'Elite marker: the rulebook’s 14 units', covers: ['MRK-7', 'MRK-10'], red: { areas: ['rome', 'cisalpine'], money: 60, units: { rome: [['spear', 5], ['sword', 5], ['archer', 3]], cisalpine: [['catapult', 1]] } }, say: 'It has 14 units.',
    script: [play('An elite marker costs it 14.', elite('red'), gainsMoney('red', -14), hasElites('red', 1)), refuse('Only one in a Production.', elite('red'), /one elite marker per Production/)],
  }),
  production({
    id: 'MRK-8a', title: 'Elite marker: 13 of the 14 with a Tactician', covers: ['MRK-8', 'MRK-9'], red: { areas: ['rome', 'cisalpine'], money: 60, units: { rome: [['spear', 5], ['sword', 5], ['archer', 3]], cisalpine: [['catapult', 1]] }, leaders: { rome: ['tactician'] } }, say: 'It has 14 units, 13 of them in Rome with a Tactician.',
    script: [play('Only the one in Cis-Alpine counts, but it costs at least 3.', elite('red'), gainsMoney('red', -3), hasElites('red', 1))],
  }),
  production({
    id: 'MRK-11a', title: 'Elite marker: units just built count', covers: ['MRK-11', 'MRK-12'], red: { areas: ['rome', 'cisalpine'], money: 60, elites: 2, units: { rome: [['spear', 4]] } }, say: 'It has 5 units and two elite markers.',
    script: [play('It builds a Sword.', build('red', 'sword', 'rome'), gainsMoney('red', -2)), play('Its third elite marker costs 6.', elite('red'), gainsMoney('red', -6), hasElites('red', 3))],
  }),
  production({ id: 'MRK-12a', title: 'Never a fourth elite marker', covers: ['MRK-12'], red: { areas: ['rome'], money: 60, elites: 3 }, say: 'It has three elite markers.', script: [refuse('No fourth.', elite('red'), /at most 3 elite markers/)] }),

  // ------------------------------------------------------------ Elephants, Nukes and Star Wars
  production({
    id: 'ELE-1a', title: 'No Elephants without the Kingdoms units', covers: ['ELE-1'], red: { areas: ['rome', 'sahara'], money: 20, leaders: { rome: ['artist'] } }, more: { options: { kingdomsUnits: false } }, say: 'It controls the Sahara, an elephant area, but the game is played without the Kingdoms units.',
    script: [refuse('No Elephant.', build('red', 'elephant', 'rome'), /Kingdoms expansion/)],
  }),
  production({
    id: 'ELE-2a', title: 'Elephants for whoever has an elephant area', covers: ['ELE-2', 'ELE-4', 'ELE-8'], red: { areas: ['rome', 'sahara'], money: 20, leaders: { rome: ['artist'] } }, more: K, say: 'It controls the Sahara and has one leader.',
    script: [play('An Elephant in Rome: any of its land will do.', build('red', 'elephant', 'rome'), gainsMoney('red', -4)), refuse('One leader, one Elephant: not a second in the Sahara.', build('red', 'elephant', 'sahara'), /than your leaders/)],
  }),
  production({
    id: 'ELE-3a', title: 'No Elephants without an elephant area', covers: ['ELE-3'], red: { areas: ['rome'], money: 20, leaders: { rome: ['artist'] } }, more: K, say: 'It controls no elephant area.',
    script: [refuse('No Elephant.', build('red', 'elephant', 'rome'), /elephant area/)],
  }),
  production({
    id: 'ELE-5a', title: 'Fourteen Elephants for everybody', covers: ['ELE-5'], red: { areas: ['rome', 'sahara'], level: 10, money: 20, leaders: { rome: ['artist'] } }, more: { ...K, blue: herd(14) }, say: 'All 14 Elephants are Blue’s.',
    script: [refuse('None is left.', build('red', 'elephant', 'rome'), /No Elephant left/)],
  }),
  production({
    id: 'ELE-5b', title: 'The fourteenth Elephant', covers: ['ELE-5'], red: { areas: ['rome', 'sahara'], level: 10, money: 20, leaders: { rome: ['artist', 'builder'] } }, more: { ...K, blue: herd(13) }, say: 'Blue has 13 of the 14 Elephants.',
    script: [play('It builds the last.', build('red', 'elephant', 'rome')), refuse('Two leaders would allow another, but none is left.', build('red', 'elephant', 'sahara'), /No Elephant left/)],
  }),
  production({
    id: 'ELE-6a', title: 'Seven Nukes, seven Star Wars', covers: ['ELE-6', 'ELE-7'], red: { areas: ['rome', 'cisalpine'], level: 49, money: 60, leaders: { rome: ['artist'] } }, more: { ...K, blue: { areas: ['epirus'], level: 49, units: { epirus: [['nuke', 7], ['starwars', 6]] } } }, say: 'Blue has all 7 Nukes and 6 of the 7 Star Wars.',
    script: [refuse('No Nuke is left.', build('red', 'nuke', 'rome'), /No Nuke left/), play('It builds the last Star Wars, without any special area.', build('red', 'starwars', 'rome'), gainsMoney('red', -7)), refuse('That was the last.', build('red', 'starwars', 'cisalpine'), /No Star Wars left/)],
  }),
  production({
    id: 'ELE-8a', title: 'As many as it has leaders, of all three kinds together', covers: ['ELE-8', 'ELE-9'], red: { areas: ['rome', 'cisalpine', 'greece'], level: 49, money: 60, leaders: { rome: ['artist'], greece: ['builder'] } }, more: K, say: 'It has two leaders.',
    script: [play('A Nuke.', build('red', 'nuke', 'rome')), play('Star Wars.', build('red', 'starwars', 'cisalpine')), refuse('A third would need a third leader.', build('red', 'nuke', 'greece'), /than your leaders/)],
  }),
  production({
    id: 'ELE-9a', title: 'None without a leader', covers: ['ELE-10'], red: { areas: ['rome', 'sahara'], money: 20 }, more: K, say: 'It controls the Sahara, but has no leader.',
    script: [refuse('No Elephant.', build('red', 'elephant', 'rome'), /than your leaders/)],
  }),
  production({
    id: 'ELE-11a', title: 'An Administrator counts as two leaders', covers: ['ELE-11'], red: { areas: ['rome', 'sahara'], money: 20, leaders: { rome: ['administrator'] } }, more: K, say: 'It controls the Sahara; its only leader is an Administrator, in Rome.',
    script: [play('Two Elephants in Rome, 1 cheaper with the Administrator there.', build('red', 'elephant', 'rome', 2), gainsMoney('red', -6)), refuse('Not a third.', build('red', 'elephant', 'sahara'), /than your leaders/)],
  }),
  {
    id: 'ELE-12a', title: 'An Elephant from a trade', covers: ['ELE-12', 'ELE-15'],
    start: () => world({ red: { areas: ['rome', 'cisalpine'], level: 10, money: 30, leaders: { rome: ['artist', 'builder'] } }, blue: { areas: ['carthage', 'sahara'], level: 10 }, markers: [['red', 'trade'], ['green', 'civilise']], hands: { red: [157], blue: [153] }, ...K }),
    script: [
      play('Red trades.', flip('red', 'trade')),
      play('With Blue, which controls the Sahara and its elephants.', tradeWith('red', 'blue')),
      play('Red puts up a card worth 6.', putUp('red', cardId(157))),
      play('Blue puts up a card worth 3.', putUp('blue', cardId(153))),
      until('Red wins and progresses. An Elephant comes to its Unit pool.', (s) => s.game.chronicle.some((x) => x.kind === 'trade'), gainsLevels('red', 2), elephantsInPool('red', 1), elephantsInPool('blue', 0)),
      until('The turn is played to its end.', nextTurn),
      ...placeMarkers('red'),
      until('Production comes up.', (s) => s.game.step.kind === 'flip' && s.game.step.action === 'production'),
      play('Red produces.', flip('red', 'production')),
      play('It builds its Elephant, without an elephant area of its own.', build('red', 'elephant', 'rome'), gainsMoney('red', -4), elephantsInPool('red', 0)),
      refuse('It had only that one.', build('red', 'elephant', 'cisalpine'), /elephant area/),
    ],
  },
  ...(
    [
      ['ELE-12b', ['ELE-12'], 'A second Elephant from a second trade', 10, [157, 153], 'Red already has one Elephant from an earlier trade. It wins and progresses.', 2, 2, 1],
      ['ELE-13a', ['ELE-13'], 'No Elephant for who doesn’t progress', 10, [153, 157], 'Red loses and doesn’t progress.', 0, 0, 0],
      ['ELE-14a', ['ELE-14'], 'No Elephant below level 10', 6, [157, 153], 'Red wins, but only comes to level 9 with it: Blue was ahead.', 3, 0, 0],
    ] as [string, string[], string, number, [number, number], string, number, number, number][]
  ).map(([id, covers, title, level, cards, say, levels, after, had]): EffectCase => ({
    id, title, covers,
    start: () => world({ red: { areas: ['tripolitania'], level, money: 30 }, blue: { areas: ['carthage', 'sahara'], level: 10 }, markers: [['red', 'trade'], ['green', 'civilise']], hands: { red: [cards[0]], blue: [cards[1]] }, ...K, edit: (g) => void (had && (g.empires.red.elephants = had)) }),
    script: [
      play('Red trades.', flip('red', 'trade')),
      play('With Blue, which controls the Sahara and its elephants.', tradeWith('red', 'blue')),
      play('Red puts up a card.', putUp('red', cardId(cards[0]))),
      play('Blue puts up a card.', putUp('blue', cardId(cards[1]))),
      until(say, (s) => s.game.chronicle.some((x) => x.kind === 'trade'), gainsLevels('red', levels), elephantsInPool('red', after)),
    ],
  })),
  {
    id: 'ELE-16a', title: 'The last Elephants', covers: ['ELE-16'],
    start: () => world({ red: { areas: ['rome'], level: 42 }, blue: { areas: ['epirus', 'sahara'], level: 42, units: { epirus: [['rifle', 1], ['elephant', 2]] } }, markers: [['red', 'trade'], ['green', 'civilise']], hands: { red: [157], blue: [153] }, ...K }),
    script: [
      play('Red trades.', flip('red', 'trade')),
      play('With Blue, which has two Elephants in Epirus.', tradeWith('red', 'blue')),
      play('Red puts up a card worth 6.', putUp('red', cardId(157))),
      play('Blue puts up a card worth 3.', putUp('blue', cardId(153))),
      until('Red wins and enters age 7. All Elephants leave the game, and it gains none.', (s) => s.game.chronicle.some((x) => x.kind === 'trade'), gainsLevels('red', 2), unitsIn('blue', 'epirus', 1), elephantsInPool('red', 0)),
    ],
  },
  {
    id: 'ELE-17a', title: 'Elephants never come back', covers: ['ELE-17'],
    start: () => world({ red: { areas: ['rome'], age: 7, money: 0, disordered: ['rome'] }, green: { areas: ['honshu'], age: 3 }, blue: { areas: ['epirus', 'sahara'], money: 20, leaders: { epirus: ['artist'] } }, markers: [['red', 'production'], ['blue', 'production'], ['green', 'civilise']], ...K }),
    script: [
      play('Red, the only empire in age 7, produces. It has nothing to pay its only unit with.', flip('red', 'production')),
      play('The unit goes home.', leave('red', { rome: 1 })),
      play('That is the end of Red.', endAction('red'), check('Red is no longer in the game', (s) => 'red' in s.game.empires, false)),
      play('Blue, in age 3, produces. It controls the Sahara and has a leader.', flip('blue', 'production')),
      refuse('But the time of Elephants is over.', build('blue', 'elephant', 'epirus'), /Elephants left the game/),
    ],
  },
  production({
    id: 'ELE-18a', title: 'Elephants are cavalry', covers: ['ELE-18'], red: { areas: ['rome', 'sahara'], money: 20, leaders: { rome: ['artist'] } }, more: { ...K, edit: barred('red') }, say: 'It controls the Sahara, but its card shows no cavalry.',
    script: [refuse('No Elephant either.', build('red', 'elephant', 'rome'), /can't build cavalry/)],
  }),
  production({
    id: 'ELE-19a', title: 'Elephants of an Autocracy', covers: ['ELE-19'], red: { areas: ['rome', 'sahara'], money: 20, has: ['autocracy'], leaders: { rome: ['artist'] } }, more: K, say: 'It is an Autocracy, where cavalry costs 1 less.',
    script: [play('An Elephant for 3.', build('red', 'elephant', 'rome'), gainsMoney('red', -3))],
  }),
  production({
    id: 'ELE-20a', title: 'Nukes and Star Wars are aircraft', covers: ['ELE-20'], red: { areas: ['rome', 'cisalpine'], level: 49, money: 40, has: ['revolution'], leaders: { rome: ['artist'], cisalpine: ['builder'] } }, more: K, say: 'It is in Revolution, which makes aircraft cost 1 more.',
    script: [play('A Nuke for 8.', build('red', 'nuke', 'rome'), gainsMoney('red', -8)), play('Star Wars for 8.', build('red', 'starwars', 'cisalpine'), gainsMoney('red', -8))],
  }),
]
