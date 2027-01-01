// What each of the ten leader types does. Their part in a battle is in the list
// about combat; what they do in an event is in the one about event cards.

import type { LeaderType } from '../../src/types.ts'
import { build, by, check, cityIs, disordered, endAction, endMovement, flip, gainsGlory, gainsLevels, gainsMoney, has, hasElites, harvested, holds, march, Name, nextTurn, placeName, play, playArtefact, putUp, refuse, settle, tradeWith, unitsIn, until, world, type EffectCase, type EmpireSpec, type WorldSpec } from '../kit.ts'
import { inHand, startFaith } from '../faiths/parts.ts'
import { fightOver, hasFort } from '../specials/parts.ts'
import { builds, counted, leaderAt } from './parts.ts'

const alone = (red: EmpireSpec, marker: WorldSpec['markers'][number][1], spec: Partial<WorldSpec> = {}) => () => world({ red, blue: { areas: ['greece'], age: red.age, level: red.level }, markers: [['red', marker], ['green', 'civilise']], ...spec })
const restore = (area: string) => by('red', { type: 'REMOVE_DISORDER', area })
const destroyed = check('Red has no unit left at sea', (s) => Object.values(s.game.units).filter((u) => u.empireId === 'red' && u.type === 'galley').length, 0)
const temple = (area: string) => by('red', { type: 'BUILD_TEMPLE', area, religion: 'pantheism' })
const templeIn = (area: string) => check(`${placeName(area)} has a temple`, (s) => Boolean(s.game.areas[area].temple))
const wild = by('red', (s) => ({ type: 'FLIP' as const, markerId: s.game.markers.find((m) => m.face === 'wild' && m.empireId === 'red')!.id, as: 'civilise' as const }))

/** A trade of one card each, with Scientists or without. */
const trade = (o: { id: string; covers: string[]; title: string; leaders: Record<string, LeaderType[]>; cards: [number, number]; say: string; checks: Parameters<typeof play>[2][]; keep?: boolean }): EffectCase => ({
  id: o.id,
  title: o.title,
  covers: o.covers,
  start: () => world({ red: { areas: ['rome', 'apulia'], leaders: o.leaders }, blue: { areas: ['greece'] }, markers: [['red', 'trade'], ['green', 'civilise']], hands: { red: [o.cards[0]], blue: [o.cards[1]] } }),
  script: [play('Red trades.', flip('red', 'trade')), play('It trades with Blue.', tradeWith('red', 'blue')), play('Red puts up its card.', putUp('red', 1000 + o.cards[0])), play(`Blue puts up its own. ${o.say}`, putUp('blue', 1000 + o.cards[1]), ...o.checks)],
})
const worth = (red: number, blue: number) => check(`The trade is ${red} against ${blue}`, (s) => { const t = s.game.step.kind === 'trade' ? s.game.step.trade.result : null; return t && [t.values.red, t.values.blue] }, [red, blue])
const picks = (n: number) => check(`Red picks ${n || 'no'} card${n === 1 ? '' : 's'} from the deck`, (s) => (s.game.step.kind === 'trade' ? (s.game.step.trade.scientistDraw?.length ?? 0) : null), n)

/** A turn played to its Harvest. */
const harvest = (id: string, covers: string[], title: string, red: EmpireSpec, blue: Partial<EmpireSpec>, say: string, checks: Parameters<typeof play>[2][], spec: Partial<WorldSpec> = {}): EffectCase => ({
  id,
  title,
  covers,
  start: () => world({ red, blue: { areas: ['greece'], ...blue }, markers: [['red', 'destiny']], ...spec }),
  script: [until(`The turn is played to its Harvest. ${say}`, nextTurn, ...checks)],
})
const placing = (id: string, covers: string[], title: string, type: LeaderType, artefact: string, say: string, n: number, area = 'greece'): EffectCase => ({
  id,
  title,
  covers,
  start: () => world({ red: { areas: ['rome', 'apulia'], leaders: { rome: [type] } }, blue: { areas: ['greece'] }, markers: [['blue', 'civilise']], hands: { blue: [artefact] } }),
  script: [play('Blue civilises.', flip('blue', 'civilise')), play(say, playArtefact('blue', artefact, 'blue', area), gainsGlory('red', n))],
})
const dark = (id: string, covers: string[], leader: LeaderType, n: number): EffectCase => ({
  id,
  title: `Free progress in a Dark age with a${/^a/.test(leader) ? 'n' : ''} ${Name(leader)}`,
  covers,
  start: () => world({ red: { areas: ['rome'], level: DARK, leaders: { rome: [leader] } }, blue: { areas: ['greece'] }, markers: [['red', 'destiny']] }),
  script: [until(`The turn is played to its end. Red is in a Dark age, and ${n ? 'moves on a level all the same' : 'stays where it is'}.`, nextTurn, gainsLevels('red', n))],
})
/** The first level of the Dark age that ends age 2 (the Progress track). */
const DARK = 13

export const cases: EffectCase[] = [
  // ------------------------------------------------------------ Administrator
  {
    id: 'LAD-1a',
    title: 'Administrator: any number of units, for 1 less',
    covers: ['LAD-1', 'LAD-2', 'LAD-3', 'LAD-5'],
    start: alone({ areas: ['rome', 'sicily', 'apulia'], leaders: { sicily: ['administrator'] } }, 'production'),
    script: [
      play('Red produces. Its Administrator is in Sicily, which has no city.', flip('red', 'production')),
      play('It builds 2 Spears in Sicily, at the usual 2: infantry costs no less.', build('red', 'spear', 'sicily', 2), gainsMoney('red', -4)),
      play('Then a Lt. horse, at 3 where it costs 4.', build('red', 'ltHorse', 'sicily'), gainsMoney('red', -3)),
      play('And a Galley, at 4 where it costs 5.', build('red', 'galley', 'sicily'), gainsMoney('red', -4), unitsIn('red', 'sicily', 5)),
      play('In Apulia, without a city or an Administrator, it builds a Lt. horse at 4.', build('red', 'ltHorse', 'apulia'), gainsMoney('red', -4)),
      refuse('That is all for Apulia: 1 unit.', build('red', 'spear', 'apulia'), /./),
    ],
  },
  {
    id: 'LAD-4a',
    title: 'Administrator in the capital',
    covers: ['LAD-4'],
    start: alone({ areas: ['rome'], leaders: { rome: ['administrator'] } }, 'production'),
    script: [play('Red produces. Its Administrator is in Rome, its capital.', flip('red', 'production')), play('A Spear costs 1.', build('red', 'spear', 'rome'), gainsMoney('red', -1)), play('A Lt. horse costs 3.', build('red', 'ltHorse', 'rome'), gainsMoney('red', -3))],
  },
  {
    id: 'LAD-4b',
    title: 'Administrator in the capital of an Autocracy',
    covers: ['LAD-4'],
    start: alone({ areas: ['rome'], leaders: { rome: ['administrator'] }, has: ['autocracy'] }, 'production'),
    script: [play('Red, an Autocracy, produces. Its Administrator is in Rome, its capital.', flip('red', 'production')), play('A Spear costs 1: 2, less 1 for Autocracy and 1 for the Administrator, but never under 1.', build('red', 'spear', 'rome'), gainsMoney('red', -1))],
  },
  ...([[['administrator'], 'a', 'LAD-6', 'An Administrator counts as 2 leaders', 2], [['artist'], 'a', 'LAD-7', 'An Artist counts as 1', 1]] as [LeaderType[], string, string, string, number][]).map(([own, letter, effect, say, n]): EffectCase => ({
    id: `${effect}${letter}`,
    title: `${Name(own[0])}: Elephants in a Production`,
    covers: [effect],
    start: alone({ areas: ['sind', 'deccan'], cities: { sind: 5 }, level: 17, money: 40, leaders: { sind: own } }, 'production', { options: { kingdomsUnits: true } }),
    script: [play(`Red, with land where there are elephants, produces. ${say}.`, flip('red', 'production')), play(`It builds ${n} Elephant${n > 1 ? 's' : ''}.`, build('red', 'elephant', 'sind', n)), refuse('Another would be more than its leaders.', build('red', 'elephant', 'sind'), /no more elephants/)],
  })),
  ...([['administrator', 'LAD-8', 1], ['artist', 'LAD-9', 0]] as [LeaderType, string, number][]).map(([leader, effect, n]): EffectCase => ({
    id: `${effect}a`,
    title: `Free progress after a Wild card, with an ${Name(leader)}`,
    covers: [effect],
    start: () => world({ red: { areas: ['rome'], leaders: { rome: [leader] } }, blue: { areas: ['greece'] }, markers: [['red', 'civilise'], ['red', 'wild']] }),
    script: [play('Red civilises.', flip('red', 'civilise')), play('It ends its Civilise.', endAction('red')), play('It uses its Wild card to civilise once more.', wild), until(`The turn is played to its end. ${n ? 'Red has an Administrator, so it moves on a level all the same.' : 'Red stays where it is: a Wild card stops its Free progress.'}`, nextTurn, gainsLevels('red', n))],
  })),
  // ------------------------------------------------------------ Artist
  {
    id: 'LAR-1a',
    title: 'Artist: a second artefact in his area',
    covers: ['LAR-1'],
    start: alone({ areas: ['rome', 'apulia'], onMap: { rome: ['forum'], apulia: ['irrigation'] }, leaders: { rome: ['artist'] } }, 'civilise', { hands: { red: ['colossus', 'greatWall'] } }),
    script: [play('Red civilises. Rome and Apulia have an artefact each, and its Artist is in Rome.', flip('red', 'civilise')), refuse('The Great Wall can’t go to Apulia.', playArtefact('red', 'greatWall', 'red', 'apulia'), /needs an Artist/), play('It can to Rome.', playArtefact('red', 'greatWall', 'red', 'rome'), has('red', 'greatWall'))],
  },
  placing('LAR-2a', ['LAR-2'], 'Artist: glory for a green artefact near him', 'artist', 'greatWall', 'Blue puts the Great Wall in Greece, 2 areas from Red’s Artist in Rome.', 1),
  placing('LAR-3a', ['LAR-3'], 'Artist: nothing for a blue artefact', 'artist', 'pavedRoads', 'Blue puts Paved roads, a blue artefact, in Greece, in Range of Red’s Artist.', 0),
  harvest('LAR-4a', ['LAR-4', 'LAR-5'], 'Artist: green artefacts in his area count double', { card: 12, areas: ['rome', 'apulia'], onMap: { rome: ['forum', 'pavedRoads'], apulia: ['irrigation'] }, leaders: { rome: ['artist'] } }, {}, 'Red has the Forum and Paved roads in Rome, with its Artist, and Irrigation in Apulia. The Forum counts 2, Paved roads, blue, 1, and Irrigation 1.', [counted('red', 'artefacts', 4)]),
  harvest('LAR-6a', ['LAR-6'], 'Artist: 1 more glory for the most artefacts', { card: 12, areas: ['rome', 'apulia'], onMap: { apulia: ['irrigation'] }, leaders: { rome: ['artist'] } }, {}, 'Red’s card pays 2 for the most artefacts; with its Artist 3.', [harvested('red', 'artefacts', 3)]),
  harvest('LAR-7a', ['LAR-7'], 'Artist: the most artefacts pay though the card doesn’t', { areas: ['rome', 'apulia'], onMap: { apulia: ['irrigation'] }, leaders: { rome: ['artist'] } }, {}, 'Red’s card pays nothing for artefacts; with its Artist 1.', [harvested('red', 'artefacts', 1)]),
  // ------------------------------------------------------------ Builder
  {
    id: 'LBU-1a',
    title: 'Builder: a fort',
    covers: ['LBU-1', 'LBU-4'],
    start: alone({ areas: ['rome', 'apulia'], leaders: { apulia: ['builder'] } }, 'civilise'),
    script: [play('Red civilises. Its Builder is in Apulia.', flip('red', 'civilise')), refuse('He can’t build in Rome.', builds('rome', 'fort'), /No unused Builder/), play('He raises a fort in Apulia, for nothing.', builds('apulia', 'fort'), hasFort('apulia'), gainsMoney('red', 0)), refuse('He can’t build a city as well.', builds('apulia', 'city'), /No unused Builder/)],
  },
  {
    id: 'LBU-2a',
    title: 'Builder: only one fort in an area',
    covers: ['LBU-2'],
    start: alone({ areas: ['rome', 'apulia'], forts: ['apulia'], leaders: { apulia: ['builder'] } }, 'civilise'),
    script: [play('Red civilises. Its Builder is in Apulia, which has a fort.', flip('red', 'civilise')), refuse('He can’t raise another.', builds('apulia', 'fort'), /already a fort/)],
  },
  {
    id: 'LBU-3a',
    title: 'Builder: an extra city',
    covers: ['LBU-3', 'LBU-7'],
    start: alone({ areas: ['rome', 'sicily', 'illyria'], leaders: { illyria: ['builder'] } }, 'civilise'),
    script: [
      play('Red civilises. Its Builder is in Illyria.', flip('red', 'civilise')),
      play('Red builds a city in Sicily.', by('red', { type: 'URBANISE', areas: ['sicily'] }), cityIs('sicily', 1)),
      play('Its Builder builds one more, in Illyria.', builds('illyria', 'city'), cityIs('illyria', 1)),
    ],
  },
  {
    id: 'LBU-7a',
    title: 'Builder: not twice on one city',
    covers: ['LBU-7'],
    start: alone({ areas: ['rome', 'sicily'], leaders: { sicily: ['builder'] } }, 'civilise'),
    script: [play('Red civilises. Its Builder is in Sicily.', flip('red', 'civilise')), play('Red builds a city in Sicily.', by('red', { type: 'URBANISE', areas: ['sicily'] }), cityIs('sicily', 1)), refuse('The Builder can’t improve it in the same action.', builds('sicily', 'city'), /already built or improved/)],
  },
  {
    id: 'LBU-7b',
    title: 'Builder: not twice on one city, the Builder first',
    covers: ['LBU-7'],
    start: alone({ areas: ['rome', 'sicily'], age: 2, cities: { rome: 1, sicily: 0 }, leaders: { sicily: ['builder'] } }, 'civilise'),
    script: [play('Red, in age 2, civilises. Its Builder is in Sicily.', flip('red', 'civilise')), play('He builds a city there.', builds('sicily', 'city'), cityIs('sicily', 1)), refuse('Red can’t improve it to 3 in the same action.', by('red', { type: 'URBANISE', areas: ['sicily'] }), /already built or improved/), play('It improves Rome instead.', by('red', { type: 'URBANISE', areas: ['rome'] }), cityIs('rome', 3))],
  },
  {
    id: 'LBU-5a',
    title: 'Builder: of a Barbarian empire',
    covers: ['LBU-5'],
    start: alone({ card: 20, areas: ['baltic', 'poland'], age: 2, capital: false, leaders: { baltic: ['builder'] } }, 'civilise'),
    script: [play('Red, the Goths, Barbarians in age 2, civilises.', flip('red', 'civilise')), refuse('It can’t build cities.', by('red', { type: 'URBANISE', areas: ['poland'] }), /Barbarians don/), play('Its Builder can, in the Baltic.', builds('baltic', 'city'), cityIs('baltic', 1))],
  },
  {
    id: 'LBU-6a',
    title: 'Builder: not in a disordered area',
    covers: ['LBU-6'],
    start: alone({ areas: ['rome', 'sicily'], disordered: ['sicily'], leaders: { sicily: ['builder'] } }, 'civilise'),
    script: [play('Red civilises. Its Builder is in Sicily, which is in disorder.', flip('red', 'civilise')), refuse('He can’t raise a fort.', builds('sicily', 'fort'), /disordered/), refuse('Nor a city.', builds('sicily', 'city'), /disordered/)],
  },
  ...([1, 3] as const).map((age): EffectCase => ({
    id: `LBU-8${age === 1 ? 'a' : 'b'}`,
    title: `Builder: a city an age early, in age ${age}`,
    covers: ['LBU-8'],
    start: alone({ areas: ['rome', 'sicily'], age, cities: { rome: 1, sicily: age }, leaders: { sicily: ['builder'] } }, 'civilise'),
    script: [
      play(`Red, in age ${age}, civilises. Its Builder is in Sicily, with a city of ${age}, the most it can have in this age.`, flip('red', 'civilise')),
      refuse('Red can’t improve it itself.', by('red', { type: 'URBANISE', areas: ['sicily'] }), /can’t grow further/),
      play('Its Builder can, as if it were an age later.', builds('sicily', 'city'), cityIs('sicily', age === 1 ? 3 : 5)),
    ],
  })),
  {
    id: 'LBU-9a',
    title: 'Builder: the city his army takes',
    covers: ['LBU-9'],
    start: () => world({ red: { areas: ['rome', 'cisalpine'], units: { cisalpine: [['sword', 8]] }, leaders: { cisalpine: ['builder'] } }, blue: { areas: ['greece', 'alps', 'illyria'], cities: { alps: 3, illyria: 3 } }, markers: [['red', 'manoeuvre'], ['blue', 'civilise']] }),
    script: [
      play('Red manoeuvres.', flip('red', 'manoeuvre')),
      play('4 Swords and the Builder go into Alps, Blue’s, with a city of 3.', march('red', 'cisalpine', ['alps'], { count: 4, leaders: true })),
      play('3 go into Illyria, with a city of 3 too.', march('red', 'cisalpine', ['illyria'], { count: 3 })),
      play('Red has finished moving.', endMovement('red')),
      until('The battles are fought out and Red wins both. The city in Illyria shrinks; the Builder’s doesn’t.', fightOver, holds('red', 'alps'), holds('red', 'illyria'), cityIs('alps', 3), cityIs('illyria', 1)),
    ],
  },
  ...([true, false] as const).map((yes): EffectCase => ({
    id: `LBU-10${yes ? 'a' : 'b'}`,
    title: `${yes ? 'Builder' : 'No Builder'}: entering an empty city`,
    covers: ['LBU-10'],
    start: () => world({ red: { areas: ['rome'], units: { rome: [['spear', 3]] }, leaders: { rome: [yes ? 'builder' : 'artist'] } }, blue: { areas: ['greece'] }, markers: [['red', 'manoeuvre'], ['blue', 'civilise']], edit: (g) => { g.areas.apulia.city = 3 } }),
    script: [play('Red manoeuvres. Nobody holds Apulia, where there is a city of 3.', flip('red', 'manoeuvre')), play(`Red’s Spears go in, with its ${yes ? 'Builder: the city stays as it is' : 'Artist: the city shrinks'}.`, march('red', 'rome', ['apulia'], { count: 2, leaders: true }), cityIs('apulia', yes ? 3 : 1))],
  })),
  // ------------------------------------------------------------ Explorer
  {
    id: 'LEX-1a',
    title: 'Explorer: twice the Range from his area',
    covers: ['LEX-1', 'LEX-2'],
    start: () => world({ red: { areas: ['rome', 'alps'], age: 1, leaders: { alps: ['explorer'] } }, blue: { areas: ['normandy'], age: 1 }, green: { areas: ['carthage'], age: 1 }, markers: [['red', 'trade']] }),
    script: [
      play('Red, in age 1, trades: Range 1, and 2 from Alps, where its Explorer is.', flip('red', 'trade')),
      refuse('Green, in Carthage, is 2 areas from Rome: too far.', tradeWith('red', 'green'), /within Range/),
      play('Blue, in Normandy, is 2 areas from Alps.', tradeWith('red', 'blue'), check('Red trades with Blue', (s) => s.game.step.kind, 'trade')),
    ],
  },
  {
    id: 'LEX-3a',
    title: 'Explorer: a movement point more',
    covers: ['LEX-3', 'LEX-5'],
    start: () => world({ red: { areas: ['rome'], units: { rome: [['spear', 4]] }, leaders: { rome: ['explorer'] } }, blue: { areas: ['greece'] }, markers: [['red', 'manoeuvre']] }),
    script: [
      play('Red manoeuvres. A Spear has 2 movement points.', flip('red', 'manoeuvre')),
      refuse('On its own a Spear can’t go into Alps through Cisalpine: 1 point and 2 for the mountains.', march('red', 'rome', ['cisalpine', 'alps'], { count: 1 }), /movement points/),
      play('With the Explorer it has 3 points, and Alps, nobody’s, costs 1: it goes on to Burgundy.', march('red', 'rome', ['cisalpine', 'alps', 'burgundy'], { count: 1, leaders: true }), unitsIn('red', 'burgundy', 1), leaderAt('Explorer', 'burgundy')),
    ],
  },
  {
    id: 'LEX-4a',
    title: 'Explorer: only for those with him all the way',
    covers: ['LEX-4'],
    start: () => world({ red: { areas: ['rome', 'cisalpine'], units: { rome: [['spear', 3]], cisalpine: [['spear', 2]] }, leaders: { cisalpine: ['explorer'] } }, blue: { areas: ['greece'] }, markers: [['red', 'manoeuvre']] }),
    script: [
      play('Red manoeuvres. Its Explorer is in Cisalpine.', flip('red', 'manoeuvre')),
      play('Two Spears go from Rome to Cisalpine, for 1 of their 2 points.', march('red', 'rome', ['cisalpine'], { count: 2 })),
      refuse('The Explorer goes on with a Spear that was there. The two that joined have no point more: they can’t go 2 areas on with them.', by('red', (s) => ({ type: 'MOVE', unitIds: Object.values(s.game.units).filter((u) => u.empireId === 'red' && u.area === 'cisalpine' && u.id !== 'red-cisalpine-spear-2').map((u) => u.id), leaderIds: Object.keys(s.game.leaders), path: ['alps', 'burgundy'] })), /movement points/),
      play('One area they can, all three.', by('red', (s) => ({ type: 'MOVE', unitIds: Object.values(s.game.units).filter((u) => u.empireId === 'red' && u.area === 'cisalpine' && u.id !== 'red-cisalpine-spear-2').map((u) => u.id), leaderIds: Object.keys(s.game.leaders), path: ['alps'] })), unitsIn('red', 'alps', 3)),
    ],
  },
  ...([true, false] as const).map((yes): EffectCase => ({
    id: `LEX-6${yes ? 'a' : 'b'}`,
    title: `${yes ? 'Explorer' : 'No Explorer'}: Galleys far from land`,
    covers: ['LEX-6'],
    start: () => world({ red: { areas: ['rome', 'sicily'], units: { rome: [['spear', 1]], sicily: [['spear', 1], ['galley', 2]] }, leaders: { sicily: [yes ? 'explorer' : 'artist'] } }, blue: { areas: ['korea'] }, green: { areas: ['tasmania'] }, markers: [['red', 'manoeuvre'], ['blue', 'civilise']] }),
    script: [play('Red manoeuvres.', flip('red', 'manoeuvre')), play(`Its Galleys sail from Sicily to the Eastern Mediterranean, next to no land of Red’s, with its ${yes ? 'Explorer' : 'Artist'}.`, march('red', 'sicily', ['centralMediterranean', 'easternMediterranean'], { type: 'galley', leaders: true })), play(yes ? 'Red has finished moving. The Galleys are still there.' : 'Red has finished moving. The Galleys are lost.', endMovement('red'), yes ? unitsIn('red', 'easternMediterranean', 2) : destroyed)],
  })),
  {
    id: 'LEX-7a',
    title: 'Explorer: nobody left behind on the way',
    covers: ['LEX-7', 'LEX-8'],
    start: () => world({ red: { areas: ['rome'], units: { rome: [['spear', 2]] }, leaders: { rome: ['explorer'] } }, blue: { areas: ['greece'] }, markers: [['red', 'manoeuvre']] }),
    script: [
      play('Red manoeuvres.', flip('red', 'manoeuvre')),
      refuse('Without the Explorer a Spear can’t go through Cisalpine and leave it empty.', march('red', 'rome', ['cisalpine', 'gaul'], { count: 1 }), /leave it empty/),
      refuse('With him both Spears can’t go: one must stay in Rome.', march('red', 'rome', ['cisalpine', 'gaul'], { leaders: true }), /at least one unit in Rome/),
      play('With him one goes through Cisalpine to Gaul.', march('red', 'rome', ['cisalpine', 'gaul'], { count: 1, leaders: true }), unitsIn('red', 'gaul', 1), unitsIn('red', 'cisalpine', 0)),
    ],
  },
  // ------------------------------------------------------------ Philosopher
  {
    id: 'LPH-1a',
    title: 'Philosopher: one card more to choose from',
    covers: ['LPH-1', 'LPH-2'],
    start: () => world({ red: { areas: ['rome'], leaders: { rome: ['philosopher'] } }, blue: { areas: ['greece'] }, markers: [['red', 'destiny'], ['green', 'civilise']], hands: { red: [100, 101] } }),
    script: [
      play('Red has a Destiny.', flip('red', 'destiny')),
      play('It draws up to 7 cards: 1 more than its hand of 6.', by('red', { type: 'DESTINY', discard: [] }), inHand('red', 7)),
      play('Having seen them, it throws one away.', by('red', (s) => ({ type: 'DESTINY_DISCARD', discard: [s.game.players.p1.hand[0]] })), inHand('red', 6)),
    ],
  },
  ...([[['philosopher'], [], 'a', 'LPH-3', 'Red has as much. Blue has a Philosopher and Red none: Blue wins the tie', 2], [['philosopher'], ['philosopher'], 'a', 'LPH-4', 'Red has as much, and a Philosopher too: the First player’s empire wins the tie, and Blue is second', 1]] as [LeaderType[], LeaderType[], string, string, string, number][]).map(([theirs, ours, letter, effect, say, n]) =>
    harvest(`${effect}${letter}`, [effect], n === 2 ? 'Philosopher: the ties' : 'Philosopher: as many on both sides', { areas: ['rome'], money: 40, leaders: { rome: ours } }, { card: 10, money: 40, leaders: { greece: theirs } }, `Blue’s card pays 2 for the most money. ${say}.`, [harvested('blue', 'money', n)])),
  // ------------------------------------------------------------ Populist
  {
    id: 'LPO-1a',
    title: 'Populist: twice the income',
    covers: ['LPO-1'],
    start: alone({ areas: ['rome', 'apulia'], cities: { rome: 2 }, leaders: { rome: ['populist'] } }, 'production'),
    script: [play('Red produces. Rome pays 3 and 2 for its city, twice: 10. Apulia, mountains, pays 2. Less 2 for its units.', flip('red', 'production'), gainsMoney('red', 10))],
  },
  {
    id: 'LPO-2a',
    title: 'Populist: order for nothing',
    covers: ['LPO-2', 'LPO-3'],
    start: () => world({ red: { areas: ['rome', 'apulia', 'sicily'], units: { rome: [['spear', 2]] }, disordered: ['apulia', 'sicily'], leaders: { rome: ['populist'] } }, blue: { areas: ['greece'] }, markers: [['red', 'manoeuvre']] }),
    script: [
      play('Red manoeuvres. Apulia and Sicily are in disorder, with 1 Spear each.', flip('red', 'manoeuvre')),
      refuse('The Spear in Apulia can’t restore order.', restore('apulia'), /You need/),
      play('The Populist goes to Apulia with a Spear.', march('red', 'rome', ['apulia'], { count: 1, leaders: true })),
      play('He restores order there, and it costs no unit.', restore('apulia'), disordered('sicily'), unitsIn('red', 'apulia', 2), gainsMoney('red', 0)),
      refuse('He does nothing for Sicily.', restore('sicily'), /You need/),
    ],
  },
  {
    id: 'LPO-4a',
    title: 'Populist: not in an area just taken',
    covers: ['LPO-4'],
    start: () => world({ red: { areas: ['rome'], units: { rome: [['spear', 3]] }, leaders: { rome: ['populist'] } }, blue: { areas: ['greece'] }, markers: [['red', 'manoeuvre']], edit: (g) => { g.areas.apulia.disordered = true } }),
    script: [play('Red manoeuvres. Apulia, nobody’s, is in disorder.', flip('red', 'manoeuvre')), play('The Populist goes there with 2 Spears.', march('red', 'rome', ['apulia'], { count: 2, leaders: true })), refuse('Red didn’t hold Apulia as its Manoeuvre began: he can’t restore order there now.', restore('apulia'), /controlled when the Manoeuvre began/)],
  },
  // ------------------------------------------------------------ Religious leader
  {
    id: 'LRE-1a',
    title: 'Religious leader: starting a religion',
    covers: ['LRE-1', 'LRE-2'],
    start: alone({ areas: ['gaul'], leaders: { gaul: ['religious'] } }, 'civilise'),
    script: [play('Red civilises. It has a Religious leader and no card.', flip('red', 'civilise')), refuse('Islam: Mecca is out of Range, so its card couldn’t be played either.', startFaith('red', 'islam'), /needs Range of Mecca/), play('Pantheism, as if its card were played: 1 glory, and 1 for being the first.', startFaith('red', 'pantheism'), has('red', 'pantheism'), gainsGlory('red', 2))],
  },
  harvest('LRE-3a', ['LRE-3'], 'Religious leader: worth more areas at Harvest', { card: 24, areas: ['rome', 'apulia'], cities: { rome: 3 }, has: ['islam'], leaders: { rome: ['religious'] } }, { areas: ['greece', 'epirus', 'thracia', 'dacia', 'illyria'], has: ['islam'] }, 'Red and Blue are both Islamic. Red has 2 areas, 1 for its Religious leader and 3 for the city he is in: 6. Blue has 5.', [counted('red', 'islam', 6), counted('blue', 'islam', 5)]),
  {
    id: 'LRE-4a',
    title: 'Religious leader: safe from Religious strife',
    covers: ['LRE-4'],
    start: () => world({ red: { areas: ['rome'] }, blue: { areas: ['greece'], has: ['judaism'], leaders: { greece: ['religious'] } }, green: { areas: ['egypt'], has: ['judaism'], leaders: { egypt: ['artist'] } }, markers: [['red', 'civilise']], hands: { red: ['religiousStrife'] } }),
    script: [play('Red civilises, with Religious strife in hand.', flip('red', 'civilise')), refuse('Blue has a Religious leader: it can’t go there.', playArtefact('red', 'religiousStrife', 'blue'), /no Religious leader/), play('Green has only an Artist: it can.', playArtefact('red', 'religiousStrife', 'green'), has('green', 'religiousStrife'))],
  },
  {
    id: 'LRE-5a',
    title: 'Religious leader: an end to a heresy',
    covers: ['LRE-5'],
    start: () => world({ red: { areas: ['rome'], has: ['christianity', 'heresy'] }, blue: { areas: ['egypt'], has: ['christianity'], leaders: { egypt: ['religious'] } }, markers: [['blue', 'production'], ['red', 'civilise']], deck: [4] }),
    script: [play('Blue, Christian like Red who has the heresy, turns over its Production marker: a vote.', flip('blue', 'production'), check('A vote is called', (s) => s.game.step.kind, 'heresyVote')), play('Its Religious leader removes the heresy instead.', by('blue', { type: 'HERESY_PROPOSE', removeWithLeader: true }), has('red', 'heresy', false), gainsLevels('red', 0), gainsLevels('blue', 0))],
  },
  {
    id: 'LRE-6a',
    title: 'Religious leader: a second temple',
    covers: ['LRE-6'],
    start: alone({ areas: ['rome', 'apulia', 'sicily'], has: ['pantheism'], leaders: { sicily: ['religious'] } }, 'civilise', { options: { deusVult: true } }),
    script: [play('Red civilises, with Deus Vult!. Its Religious leader is in Sicily.', flip('red', 'civilise')), play('Red builds a temple in Rome.', temple('rome'), templeIn('rome')), refuse('It can’t build a second in Apulia.', temple('apulia'), /temple/i), play('In Sicily, with its Religious leader, it can.', temple('sicily'), templeIn('sicily'))],
  },
  harvest('LRE-7a', ['LRE-7'], 'Religious leader: his temple counts double', { card: 24, areas: ['rome', 'apulia', 'sicily'], has: ['islam'], temples: { apulia: 'islam', sicily: 'islam' }, leaders: { sicily: ['religious'] } }, { has: ['islam'] }, 'With Deus Vult! a temple counts what its area pays, which is half as much with a temple there. Apulia counts 1, half of 2. Sicily, where Red’s Religious leader is, counts 3, twice the half of 3.', [counted('red', 'islam', 4)], { options: { deusVult: true } }),
  // ------------------------------------------------------------ Scientist
  trade({ id: 'LSC-1a', covers: ['LSC-1', 'LSC-2'], title: 'Scientist: 1 more in a trade', leaders: { rome: ['scientist'] }, cards: [158, 150], say: 'Red’s 2 and 1 for its Scientist beat Blue’s 2, and it picks a card.', checks: [worth(3, 2), picks(1)] }),
  trade({ id: 'LSC-1b', covers: ['LSC-1', 'LSC-2'], title: 'Scientists in two areas', leaders: { rome: ['scientist'], apulia: ['scientist'] }, cards: [158, 150], say: 'Red’s 2 and 1 for each of its 2 Scientists beat Blue’s 2, and it picks 2 cards.', checks: [worth(4, 2), picks(2)] }),
  trade({ id: 'LSC-3a', covers: ['LSC-3'], title: 'Scientist: a trade lost', leaders: { rome: ['scientist'] }, cards: [158, 154], say: 'Red’s 2 and 1 for its Scientist lose to Blue’s 5: it picks no card.', checks: [worth(3, 5), picks(0)] }),
  {
    id: 'LSC-2a',
    title: 'Scientists: keeping one of the cards',
    covers: ['LSC-2'],
    start: () => world({ red: { areas: ['rome', 'apulia'], leaders: { rome: ['scientist'], apulia: ['scientist'] } }, blue: { areas: ['greece'] }, markers: [['red', 'trade'], ['green', 'civilise']], hands: { red: [158], blue: [150] } }),
    script: [
      play('Red trades.', flip('red', 'trade')),
      play('It trades with Blue.', tradeWith('red', 'blue')),
      play('Red puts up its card.', putUp('red', 1158)),
      play('Blue puts up its own. Red wins and picks 2 cards, for its 2 Scientists.', putUp('blue', 1150), picks(2)),
      play('Red keeps one of them, and has Blue’s card of the trade.', by('red', (s) => ({ type: 'TRADE_SETTLE', gift: 0, keep: s.game.step.kind === 'trade' ? s.game.step.trade.scientistDraw![0] : 0 }))),
      play('Blue settles too. The other card is thrown away.', settle('blue'), inHand('red', 2)),
    ],
  },
  placing('LSC-4a', ['LSC-4'], 'Scientist: glory for a blue artefact near him', 'scientist', 'pavedRoads', 'Blue puts Paved roads, a blue artefact, in Greece, 2 areas from Red’s Scientist in Rome.', 1),
  placing('LSC-5a', ['LSC-5'], 'Scientist: nothing for a green artefact', 'scientist', 'greatWall', 'Blue puts the Great Wall, a green artefact, in Greece, in Range of Red’s Scientist.', 0),
  dark('LSC-6a', ['LSC-6'], 'scientist', 1),
  dark('LSC-7a', ['LSC-7'], 'artist', 0),
  harvest('LSC-8a', ['LSC-8'], 'Scientist: blue artefacts in his area count double', { card: 12, areas: ['rome', 'apulia'], onMap: { rome: ['forum', 'pavedRoads'], apulia: ['irrigation'] }, leaders: { rome: ['scientist'] } }, {}, 'Red has the Forum and Paved roads in Rome, with its Scientist, and Irrigation in Apulia. Paved roads, blue, counts 2; the others 1 each.', [counted('red', 'artefacts', 4)]),
  {
    id: 'LSC-9a',
    title: 'Scientist: a blue artefact beside another',
    covers: ['LSC-9'],
    start: alone({ areas: ['rome', 'apulia'], onMap: { rome: ['forum'], apulia: ['irrigation'] }, leaders: { rome: ['scientist'] } }, 'civilise', { hands: { red: ['pavedRoads'] } }),
    script: [play('Red civilises. Rome and Apulia have an artefact each, and its Scientist is in Rome.', flip('red', 'civilise')), refuse('Paved roads can’t go to Apulia.', playArtefact('red', 'pavedRoads', 'red', 'apulia'), /Scientist/), play('They can to Rome.', playArtefact('red', 'pavedRoads', 'red', 'rome'), has('red', 'pavedRoads'))],
  },
  {
    id: 'LSC-10a',
    title: 'Scientist: a blue artefact in a Dark age',
    covers: ['LSC-10'],
    start: alone({ areas: ['rome', 'apulia'], level: 21, leaders: { rome: ['scientist'] } }, 'civilise', { hands: { red: ['pavedRoads'] } }),
    script: [play('Red, in a Dark age, civilises. Its Scientist is in Rome.', flip('red', 'civilise')), refuse('Paved roads can’t go to Apulia.', playArtefact('red', 'pavedRoads', 'red', 'apulia'), /Dark age/), play('They can to Rome.', playArtefact('red', 'pavedRoads', 'red', 'rome'), has('red', 'pavedRoads'))],
  },
  // ------------------------------------------------------------ Strategist
  {
    id: 'LST-1a',
    title: 'Strategist: a second move',
    covers: ['LST-1', 'LST-2', 'LST-3'],
    start: () => world({ red: { areas: ['rome'], units: { rome: [['spear', 6]] }, leaders: { rome: ['strategist'] } }, blue: { areas: ['greece'] }, markers: [['red', 'manoeuvre']] }),
    script: [
      play('Red manoeuvres.', flip('red', 'manoeuvre')),
      play('The Strategist and 4 Spears go to Cisalpine.', march('red', 'rome', ['cisalpine'], { count: 4, leaders: true })),
      play('1 Spear goes to Apulia.', march('red', 'rome', ['apulia'], { count: 1 })),
      play('Red has finished moving. The Strategist and those with him may move once more.', endMovement('red'), check('Only units with a Strategist may move', (s) => s.game.step.kind === 'move' && s.game.step.strategistOnly)),
      refuse('A Spear in Cisalpine can’t go without him.', march('red', 'cisalpine', ['gaul'], { count: 1 }), /stacked with a Strategist/),
      play('He takes 3 of them to Gaul.', march('red', 'cisalpine', ['gaul'], { count: 3, leaders: true }), unitsIn('red', 'gaul', 3), unitsIn('red', 'cisalpine', 1)),
      play('He leaves 2 there and goes on to Burgundy with 1.', march('red', 'gaul', ['burgundy'], { count: 1, leaders: true }), unitsIn('red', 'gaul', 2), leaderAt('Strategist', 'burgundy')),
      play('Now the Manoeuvre is over.', endMovement('red'), check('The next action begins', (s) => s.game.step.kind !== 'move')),
    ],
  },
  // ------------------------------------------------------------ Tactician
  ...([['tactician', 'LTA-1', 3], ['artist', 'LTA-2', 7]] as [LeaderType, string, number][]).map(([leader, effect, cost]): EffectCase => ({
    id: `${effect}a`,
    title: `${Name(leader)}: the price of an elite marker`,
    covers: [effect],
    start: alone({ areas: ['rome', 'apulia'], units: { rome: [['spear', 5]], apulia: [['spear', 2]] }, leaders: { rome: [leader] } }, 'production'),
    script: [
      play('Red produces. It has 5 Spears in Rome and 2 in Apulia.', flip('red', 'production')),
      play(leader === 'tactician' ? 'An elite marker costs it 3, the least it can: the 5 with its Tactician don’t count.' : 'An elite marker costs it 7, 1 for each unit: its Artist in Rome changes nothing.', by('red', { type: 'BUILD_ELITE' }), gainsMoney('red', -cost), hasElites('red', 1)),
    ],
  })),
]
