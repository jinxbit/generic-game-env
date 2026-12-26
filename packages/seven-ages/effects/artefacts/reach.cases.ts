// Green artefacts that work from a distance: the Oracle, the Peace treaty,
// the Pharos, the Summer Palace and the Temple of Diana, and those of the
// later ages: the Great Canal, the Great University, Social Media.

import { answer, asks, battleOver, build, by, cardId, check, disordered, endAction, endMovement, firstRound, flip, fought, gainsMoney, harvested, has, hasNot, holds, march, modifier, Name, nextTurn, play, playArtefact, refuse, putUp, tradeWith, unitsIn, until, waitsFor, world, type EffectCase, type EmpireSpec, type Seat } from '../kit.ts'
import type { GameState } from '../../src/rules.ts'

const oracle = (target: Seat) => by('red', (s) => ({ type: 'PRE_ACTION', power: 'oracle', target: s.game.empires[target].owner }))
const saw = (n: number) => check(`Red’s player has seen ${n} cards`, (s) => s.game.peeks.filter((p) => p.player === 'p1').at(-1)?.cards.length ?? 0, n)
const inHand = (seat: Seat, n: number) => check(`${Name(seat)}’s player holds ${n} card${n === 1 ? '' : 's'}`, (s) => s.game.players[s.game.empires[seat].owner].hand.length, n)
const calm = (area: string) => by('red', { type: 'FREE_DISORDER', via: 'summerPalace', area })
/** What each side's trade came to. */
export const tradeValue = (seat: Seat, n: number) => check(`${Name(seat)}’s trade comes to ${n}`, (s) => (s.game.chronicle.findLast((x) => x.kind === 'trade')?.data?.values as Record<string, number> | undefined)?.[seat], n)
export const traded = (s: GameState) => s.game.chronicle.some((x) => x.kind === 'trade')
const signed = (g: { peaceTreaties: { a: string; b: string; areaA: string; areaB: string }[] }, area: string, area2: string) => void g.peaceTreaties.push({ a: 'red', b: 'blue', areaA: area, areaB: area2 })
const setPrice = (seat: Seat, price: number | null, canal = 'suez') => by(seat, { type: 'SET_CANAL', canal, price })

const suez = (red: Partial<EmpireSpec> = {}, blue: Partial<EmpireSpec> = {}): { red: EmpireSpec; blue: EmpireSpec } => ({
  red: { areas: ['egypt'], age: 6, onMap: { egypt: ['greatCanal'] }, units: { egypt: [['rifle', 1]], easternMediterranean: [['cruiser', 1]] }, level: 36, ...red },
  blue: { areas: ['greece'], age: 6, level: 36, money: 20, units: { greece: [['rifle', 1], ['cruiser', 2]] }, ...blue },
})
const through = ['easternMediterranean', 'redSea']

export const cases: EffectCase[] = [
  // ------------------------------------------------------------ Oracle
  {
    id: 'ORA-2a',
    title: 'The Oracle shows another player’s cards before the action',
    covers: ['ORA-2', 'ORA-3', 'ORA-5'],
    start: () => world({ red: { areas: ['rome'], age: 2, onMap: { rome: ['oracle'] } }, blue: { areas: ['epirus'] }, markers: [['red', 'civilise']], hands: { blue: ['forum', 'greatWall'], green: ['judaism'] } }),
    script: [
      play('Red turns over its Civilise marker. Before it acts it may ask the Oracle, in Rome; Red is in age 2, so its Range is 2.', flip('red', 'civilise'), waitsFor('red')),
      refuse('Green is far off in Honshu.', oracle('green'), /within Range of the Oracle/),
      play('Blue is 2 areas away, in Epirus. Red sees its player’s cards and leaves them.', oracle('blue'), saw(2), inHand('blue', 2), inHand('red', 0), check('Red goes on to its Civilise', (s) => s.game.step.kind, 'civilise')),
      refuse('The Oracle answers once for each action.', oracle('blue'), /nothing to do before this action/),
    ],
  },
  {
    id: 'ORA-4a',
    title: 'The Oracle keeps a card when the capital is in disorder',
    covers: ['ORA-4'],
    start: () => world({ red: { areas: ['rome'], age: 2, onMap: { rome: ['oracle'] } }, blue: { areas: ['epirus'], disordered: ['epirus'] }, markers: [['red', 'civilise']], hands: { blue: ['forum', 'greatWall'] } }),
    script: [
      play('Red turns over its Civilise marker. Blue’s capital, Epirus, is in disorder.', flip('red', 'civilise')),
      play('Red asks the Oracle about Blue, and keeps one of the two cards.', oracle('blue'), saw(2), inHand('blue', 1), inHand('red', 1)),
    ],
  },
  // ------------------------------------------------------------ Peace treaty
  {
    id: 'TRE-1a',
    title: 'Signing a Peace treaty',
    covers: ['TRE-1', 'TRE-2'],
    start: () => world({ red: { areas: ['rome'] }, blue: { areas: ['greece'] }, orange: { areas: ['apulia'], owner: 'red' }, markers: [['red', 'civilise']], hands: { red: ['peaceTreaty'] } }),
    script: [
      play('Red civilises, with a Peace treaty in hand.', flip('red', 'civilise')),
      refuse('With Green, in Honshu.', playArtefact('red', 'peaceTreaty', 'red', 'rome', ['green', 'honshu']), /out of the Red’s Range/),
      refuse('With Orange, which belongs to the same player.', playArtefact('red', 'peaceTreaty', 'red', 'rome', ['orange', 'apulia']), /another player’s empire/),
      play('With Blue, in Greece: one marker in each empire.', playArtefact('red', 'peaceTreaty', 'red', 'rome', ['blue', 'greece']), has('red', 'peaceTreaty'), has('blue', 'peaceTreaty')),
    ],
  },
  ...(['red', 'blue'] as const).map((seat): EffectCase => ({
    id: seat === 'red' ? 'TRE-3a' : 'TRE-3b',
    title: `A Peace treaty: ${seat === 'red' ? 'Red may not enter Blue’s land' : 'nor may Blue enter Red’s'}`,
    covers: ['TRE-3'],
    start: () => world({ red: { areas: ['rome', 'apulia'], onMap: { rome: ['peaceTreaty'] }, units: { apulia: [['spear', 3]] } }, blue: { areas: ['greece', 'sicily'], onMap: { greece: ['peaceTreaty'] }, units: { sicily: [['spear', 3]] } }, orange: { areas: ['cisalpine'] }, markers: [[seat, 'manoeuvre']], edit: (g) => signed(g, 'rome', 'greece') }),
    script: [
      play(`${Name(seat)} manoeuvres. Red and Blue have a Peace treaty, signed in Rome and Greece.`, flip(seat, 'manoeuvre')),
      refuse(`${Name(seat)} tries to cross the strait into ${seat === 'red' ? 'Sicily' : 'Apulia'}.`, seat === 'red' ? march('red', 'apulia', ['sicily'], { count: 2 }) : march('blue', 'sicily', ['apulia'], { count: 2 }), /treaty/i),
    ],
  })),
  {
    id: 'TRE-4a',
    title: 'A Peace treaty ends with an age',
    covers: ['TRE-4'],
    start: () => world({ red: { areas: ['rome'], onMap: { rome: ['peaceTreaty'] } }, blue: { areas: ['greece'], level: 28, onMap: { greece: ['peaceTreaty'] } }, markers: [['red', 'destiny']], edit: (g) => signed(g, 'rome', 'greece') }),
    script: [until('The turn is played out. Free progress takes Blue from age 4 to age 5.', nextTurn, check('Blue is on level 29', (s) => s.game.empires.blue.level, 29), hasNot('red', 'peaceTreaty'), hasNot('blue', 'peaceTreaty'), check('No treaty is in force', (s) => s.game.peaceTreaties.length, 0))],
  },
  {
    id: 'TRE-5a',
    title: 'A Peace treaty ends when someone else takes one of its areas',
    covers: ['TRE-5'],
    start: () => world({ red: { areas: ['rome', 'apulia'], onMap: { apulia: ['peaceTreaty'] } }, blue: { areas: ['greece'], onMap: { greece: ['peaceTreaty'] } }, orange: { areas: ['sicily'], units: { sicily: [['spear', 8]] } }, markers: [['orange', 'manoeuvre']], edit: (g) => signed(g, 'apulia', 'greece') }),
    script: [
      play('Orange manoeuvres.', flip('orange', 'manoeuvre')),
      play('Seven units go to Apulia, where Red’s half of the treaty is.', march('orange', 'sicily', ['apulia'], { count: 7 })),
      play('Orange has finished moving.', endMovement('orange')),
      until('The battle is fought out.', battleOver, holds('orange', 'apulia'), hasNot('red', 'peaceTreaty'), hasNot('blue', 'peaceTreaty'), hasNot('orange', 'peaceTreaty')),
    ],
  },
  {
    id: 'TRE-6a',
    title: 'Two Peace treaties at a time',
    covers: ['TRE-6'],
    start: () => world({ red: { areas: ['rome', 'apulia'] }, blue: { areas: ['greece'] }, orange: { areas: ['carthage', 'sicily'], leaders: { carthage: ['artist'] } }, green: { areas: ['egypt'], leaders: { egypt: ['artist'] }, onMap: { egypt: ['peaceTreaty'] } }, markers: [['red', 'civilise']], hands: { red: [71, 92] }, edit: (g) => { g.areas.greece.artefacts.push({ id: 'peaceTreaty', empireId: 'blue' }); g.peaceTreaties.push({ a: 'blue', b: 'green', areaA: 'greece', areaB: 'egypt' }) } }),
    script: [
      play('Red civilises, with two Peace treaties in hand. Blue and Green have signed one already.', flip('red', 'civilise')),
      play('Red signs with Orange: the second treaty.', playArtefact('red', 71, 'red', 'rome', ['orange', 'carthage']), check('Two treaties are in force', (s) => s.game.peaceTreaties.length, 2)),
      refuse('A third, between Red and Blue, has no markers left.', playArtefact('red', 92, 'red', 'apulia', ['blue', 'greece']), /counter|marker/i),
    ],
  },
  // ------------------------------------------------------------ Pharos
  {
    id: 'PHA-3a',
    title: 'The Pharos in a trade',
    covers: ['PHA-3'],
    start: () => world({ red: { areas: ['rome'], age: 2, onMap: { rome: ['pharos'] } }, blue: { areas: ['epirus'], age: 2 }, markers: [['red', 'trade']], hands: { red: [153], blue: [152] } }),
    script: [
      play('Red trades.', flip('red', 'trade')),
      play('With Blue.', tradeWith('red', 'blue')),
      play('Red puts up a card worth 3.', putUp('red', cardId(153))),
      play('Blue puts up a card worth 3.', putUp('blue', cardId(152))),
      until('Both have the same Trade number on their cards, 0, but Red has the Pharos: 4 against 3.', traded, tradeValue('red', 4), tradeValue('blue', 3)),
    ],
  },
  ...([
    ['PHA-4a', 'The Pharos helps its empire’s ships', ['PHA-4'], 'rome', 'The Pharos is 1 area away, in Rome.', 1],
    ['PHA-5a', 'The Pharos doesn’t help ships out of its Range', ['PHA-5'], 'lowCountries', 'The Pharos is far away, in the Low Countries.', 0],
  ] as const).map(([id, title, covers, at, why, more]): EffectCase => ({
    id,
    title,
    covers: [...covers],
    start: () => world({ red: { areas: ['rome', 'sicily', 'lowCountries'], age: 2, onMap: { [at]: ['pharos'] }, units: { centralMediterranean: [['galley', 2]] } }, blue: { areas: ['epirus'], age: 2, units: { epirus: [['spear', 1], ['galley', 2]] } }, markers: [['blue', 'manoeuvre']] }),
    script: [
      play('Blue manoeuvres.', flip('blue', 'manoeuvre')),
      play('Its two Galleys attack Red’s two in the Central Mediterranean.', march('blue', 'epirus', ['centralMediterranean'], { type: 'galley' })),
      play('Blue has finished moving.', endMovement('blue')),
      until(`The first round is fought. ${why}`, firstRound, fought(`Red’s Galley in front fights with ${3 + more}, the one in support with ${1 + more}`, 'defender', [{ front: 3 + more, support: 1 + more }, { front: 3 + more, support: 1 + more }]), fought('Blue’s Galleys fight with 3 and 1', 'active', [{ front: 3, support: 1 }, { front: 3, support: 1 }])),
    ],
  })),
  // ------------------------------------------------------------ Summer Palace
  {
    id: 'SUM-1a',
    title: 'The Summer Palace calms one area within Range',
    covers: ['SUM-1', 'SUM-2', 'SUM-3'],
    start: () => world({ red: { areas: ['rome', 'sicily', 'egypt'], age: 2, onMap: { rome: ['summerPalace'] }, disordered: ['rome', 'sicily', 'egypt'] }, blue: { areas: ['greece'] }, markers: [['red', 'civilise']] }),
    script: [
      play('Red civilises. The Summer Palace is in Rome, and Red is in age 2: Range 2.', flip('red', 'civilise')),
      refuse('Egypt is too far away.', calm('egypt'), /within Range/),
      play('Sicily is 2 areas away.', calm('sicily'), disordered('rome', 'egypt'), gainsMoney('red', 0)),
      refuse('It has done its work for this Civilise.', calm('rome'), /Already used this Civilise/),
    ],
  },
  // ------------------------------------------------------------ Temple of Diana
  {
    id: 'DIA-2a',
    title: 'The Temple of Diana: income from areas in disorder',
    covers: ['DIA-2', 'DIA-4'],
    start: () => world({ red: { areas: ['rome', 'sicily', 'egypt'], age: 2, onMap: { rome: ['templeOfDiana'] }, disordered: ['rome', 'sicily', 'egypt'] }, blue: { areas: ['greece'] }, markers: [['red', 'production']] }),
    script: [play('Red produces, with all its land in disorder. The temple is in Rome, and Red’s Range is 2. Rome pays 3 and its city 1, Sicily 3; Egypt, out of Range, nothing; less 3 for the units.', flip('red', 'production'), gainsMoney('red', 4))],
  },
  {
    id: 'DIA-3a',
    title: 'The Temple of Diana: glory for areas in disorder',
    covers: ['DIA-3', 'DIA-4'],
    start: () => world({ red: { areas: ['rome', 'sicily', 'egypt'], card: 13, age: 2, onMap: { rome: ['templeOfDiana'] }, disordered: ['rome', 'sicily', 'egypt'], cities: { rome: 1, sicily: 1, egypt: 3 } }, blue: { areas: ['greece'], cities: { greece: 3 }, card: 11, age: 2 }, markers: [['red', 'destiny']] }),
    script: [
      until('The turn is played to its Harvest. Red’s and Blue’s cards pay 2 for the most cities. Red’s in Rome and Sicily count, 2 in all; the one of 3 in Egypt, out of the temple’s Range, doesn’t. Blue has 3.', nextTurn, harvested('blue', 'cities', 2), harvested('red', 'cities', 1)),
    ],
  },
  // ------------------------------------------------------------ Great Canal
  {
    id: 'CAN-3a',
    title: 'The Great Canal opens Suez to ships',
    covers: ['CAN-3', 'CAN-4', 'CAN-6'],
    start: () => world({ ...suez(), markers: [['red', 'manoeuvre'], ['blue', 'manoeuvre']] }),
    script: [
      play('Red, who has the Great Canal, manoeuvres.', flip('red', 'manoeuvre')),
      play('Red asks 4 money of others for its canal.', setPrice('red', 4)),
      play('Its own Cruiser sails through for nothing.', march('red', 'easternMediterranean', ['redSea']), gainsMoney('red', 0), unitsIn('red', 'redSea', 1)),
      play('Red has finished moving.', endMovement('red')),
      until('Red’s action is over.', (s) => s.game.step.kind === 'flip'),
      play('Blue manoeuvres.', flip('blue', 'manoeuvre')),
      play('Blue’s first Cruiser sails through, and pays Red 4.', march('blue', 'greece', through, { type: 'cruiser', count: 1 }), gainsMoney('blue', -4), gainsMoney('red', 4)),
      play('The second follows in the same action, and pays nothing more. It has used 2 of its movement, one for each sea.', march('blue', 'greece', through, { type: 'cruiser', count: 1 }), gainsMoney('blue', 0), gainsMoney('red', 0), check('It has used 2 movement', (s) => Object.values(s.game.units).filter((u) => u.empireId === 'blue' && u.area === 'redSea').map((u) => u.mp), [2, 2])),
    ],
  },
  {
    id: 'CAN-3b',
    title: 'Without the Great Canal no ship passes Suez',
    covers: ['CAN-3'],
    start: () => world({ ...suez({ onMap: {} }), markers: [['blue', 'manoeuvre']] }),
    script: [play('Blue manoeuvres. Red holds Egypt, but the Great Canal isn’t built.', flip('blue', 'manoeuvre')), refuse('A Cruiser tries to sail from the Eastern Mediterranean to the Red Sea.', march('blue', 'greece', through, { type: 'cruiser' }), /canal/i)],
  },
  {
    id: 'CAN-4a',
    title: 'The Great Canal is free until its owner asks a price',
    covers: ['CAN-4'],
    start: () => world({ ...suez(), markers: [['blue', 'manoeuvre']] }),
    script: [play('Blue manoeuvres. Red has asked nothing for its canal.', flip('blue', 'manoeuvre')), play('Blue’s Cruisers sail through for nothing.', march('blue', 'greece', through, { type: 'cruiser' }), gainsMoney('blue', 0), unitsIn('blue', 'redSea', 2))],
  },
  {
    id: 'CAN-5a',
    title: 'The owner of the Great Canal closes it to others',
    covers: ['CAN-5'],
    start: () => world({ ...suez(), markers: [['red', 'civilise'], ['blue', 'manoeuvre']] }),
    script: [
      play('Blue manoeuvres.', flip('blue', 'manoeuvre')),
      play('Red closes its canal to others.', setPrice('red', null)),
      refuse('Blue’s Cruisers may not pass.', march('blue', 'greece', through, { type: 'cruiser' }), /canal is closed/),
    ],
  },
  {
    id: 'CAN-11a',
    title: 'Too poor for the Great Canal',
    covers: ['CAN-11'],
    start: () => world({ ...suez({}, { money: 3 }), markers: [['red', 'civilise'], ['blue', 'manoeuvre']] }),
    script: [
      play('Blue, with 3 money, manoeuvres.', flip('blue', 'manoeuvre')),
      play('Red asks 4 for its canal.', setPrice('red', 4)),
      refuse('Blue can’t pay, so its Cruisers can’t pass.', march('blue', 'greece', through, { type: 'cruiser' }), /canal/i),
    ],
  },
  {
    id: 'CAN-7a',
    title: 'The Kiel canal: Schleswig’s ships are on both seas',
    covers: ['CAN-7'],
    start: () => world({ red: { areas: ['schleswig'], level: 36, onMap: { schleswig: ['greatCanal'] }, units: { schleswig: [['rifle', 1]], northSea: [['cruiser', 1]] } }, blue: { areas: ['greece'] }, markers: [['red', 'manoeuvre']] }),
    script: [
      play('Red manoeuvres. The Kiel canal is in its Schleswig.', flip('red', 'manoeuvre')),
      play('A Cruiser goes from the North Sea to Schleswig.', march('red', 'northSea', ['schleswig'])),
      play('And on into the Baltic, on the other side.', march('red', 'schleswig', ['balticSea'], { type: 'cruiser' }), unitsIn('red', 'balticSea', 1)),
    ],
  },
  {
    id: 'CAN-8a',
    title: 'The Great Canal is a river to an attacker',
    covers: ['CAN-8'],
    start: () => world({ red: { areas: ['egypt'], level: 36, onMap: { egypt: ['greatCanal'] } }, blue: { areas: ['palestine'], level: 36, units: { palestine: [['rifle', 5]] } }, markers: [['blue', 'manoeuvre']] }),
    script: [
      play('Blue manoeuvres.', flip('blue', 'manoeuvre')),
      play('Four units attack Egypt from Palestine, across the canal.', march('blue', 'palestine', ['egypt'], { count: 4 })),
      play('Blue has finished moving.', endMovement('blue')),
      until('The first round is fought.', firstRound, modifier('Red counts 1 for a river', 'defender', 'river or crossing', 1)),
    ],
  },
  ...(['keep', 'destroy'] as const).map((pick): EffectCase => ({
    id: pick === 'keep' ? 'CAN-9a' : 'CAN-9b',
    title: `The Great Canal is taken: the winner ${pick === 'keep' ? 'keeps it' : 'destroys it'}`,
    covers: ['CAN-9'],
    start: () => world({ red: { areas: ['nubia', 'egypt'], level: 36, onMap: { egypt: ['greatCanal'] } }, blue: { areas: ['palestine'], level: 36, units: { palestine: [['rifle', 8]] } }, markers: [['blue', 'manoeuvre']] }),
    script: [
      play('Blue manoeuvres.', flip('blue', 'manoeuvre')),
      play('Seven units attack Egypt.', march('blue', 'palestine', ['egypt'], { count: 7 })),
      play('Blue has finished moving.', endMovement('blue')),
      until('Blue takes Egypt, and is asked what to do with the canal.', battleOver, holds('blue', 'egypt'), asks('monument'), waitsFor('blue')),
      pick === 'keep' ? play('Blue keeps it.', answer('blue', 'keep'), has('blue', 'greatCanal')) : play('Blue destroys it.', answer('blue', 'destroy'), hasNot('blue', 'greatCanal'), hasNot('red', 'greatCanal')),
    ],
  })),
  {
    id: 'CAN-10a',
    title: 'Each canal is built once',
    covers: ['CAN-10'],
    start: () => world({ red: { areas: ['palestine'], level: 36, has: ['industrialRevolution'] }, blue: { areas: ['egypt'], level: 36, onMap: { egypt: ['greatCanal'] } }, green: { areas: ['llanos'], level: 36, has: ['industrialRevolution'] }, markers: [['red', 'civilise']], hands: { red: ['greatCanal'] } }),
    script: [
      play('Red civilises, with a Great Canal in hand. Blue has the one at Suez.', flip('red', 'civilise')),
      refuse('Red’s Palestine is on the Suez canal too.', playArtefact('red', 'greatCanal', 'red', 'palestine'), /That canal is already open/),
      play('The one at Panama is still free: in Green’s Llanos.', playArtefact('red', 'greatCanal', 'green', 'llanos'), has('green', 'greatCanal')),
    ],
  },
  // ------------------------------------------------------------ Great University
  {
    id: 'UNI-2a',
    title: 'Great Universities in a trade',
    covers: ['UNI-2', 'UNI-4'],
    start: () => world({ red: { areas: ['rome', 'apulia'], age: 4, onMap: { rome: ['greatUniversity'], apulia: ['greatUniversity'] } }, blue: { areas: ['epirus'], age: 4 }, markers: [['red', 'trade']], hands: { red: [153], blue: [152] } }),
    script: [
      play('Red trades. It has two Great Universities.', flip('red', 'trade')),
      play('With Blue.', tradeWith('red', 'blue')),
      play('Red puts up a card worth 3.', putUp('red', cardId(153))),
      play('Blue puts up a card worth 3.', putUp('blue', cardId(152))),
      until('1 more for each university: 5 against 3.', traded, tradeValue('red', 5), tradeValue('blue', 3)),
    ],
  },
  {
    id: 'UNI-3a',
    title: 'Great Universities: units ahead of their time',
    covers: ['UNI-3', 'UNI-4'],
    start: () => world({ red: { areas: ['rome', 'apulia'], level: 27, onMap: { rome: ['greatUniversity'] } }, blue: { areas: ['greece', 'achaea'], level: 26, onMap: { greece: ['greatUniversity'], achaea: ['greatUniversity'] } }, green: { areas: ['egypt'], level: 26, onMap: { egypt: ['greatUniversity'] } }, markers: [['red', 'production'], ['blue', 'production'], ['green', 'production']] }),
    script: [
      play('Red, on level 27 with one Great University, produces.', flip('red', 'production')),
      play('It builds a Rifle, a unit of level 28.', build('red', 'rifle', 'rome'), unitsIn('red', 'rome', 2)),
      play('Red ends its Production.', endAction('red')),
      play('Blue, on level 26 with two, produces.', flip('blue', 'production')),
      play('It builds a Rifle too.', build('blue', 'rifle', 'greece'), unitsIn('blue', 'greece', 2)),
      play('Blue ends its Production.', endAction('blue')),
      play('Green, on level 26 with one, produces.', flip('green', 'production')),
      refuse('It can’t build a Rifle yet.', build('green', 'rifle', 'egypt'), /needs progress level 28/),
    ],
  },
  // ------------------------------------------------------------ Social Media
  {
    id: 'SOC-2a',
    title: 'Social Media: no Internet',
    covers: ['SOC-2'],
    start: () => world({ red: { areas: ['rome'], age: 7, has: ['computing', 'satellites'], money: 0 }, blue: { areas: ['greece'], age: 7, onMap: { greece: ['socialMedia'] } }, markers: [['red', 'civilise']], hands: { red: ['internet'] } }),
    script: [play('Red civilises, with the Internet in hand. Blue has Social Media.', flip('red', 'civilise')), refuse('Red tries to play the Internet.', playArtefact('red', 'internet'), /Not while Social Media is on the map/)],
  },
]
