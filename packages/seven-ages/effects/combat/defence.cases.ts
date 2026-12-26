// What the defender adds: the land, a river or crossing arrow, a fort, a city
// and a landing from the sea, and what rough land does to fast units.

import { endMovement, flip, march, play, world, type EffectCase, type ScriptStep } from '../kit.ts'
import { adds, addsAll, between, CARD, field, invade, attack, round, send, valued, type Army } from './parts.ts'

const LAND: [id: string, name: string, from: string, to: string, defence: number][] = [
  ['DFN-2a', 'fertile land', 'cisalpine', 'rome', 0],
  ['DFN-3a', 'forest', 'cisalpine', 'gaul', 1],
  ['DFN-4a', 'jungle', 'mexico', 'yucatan', 2],
  ['DFN-5a', 'mountains', 'cisalpine', 'illyria', 3],
  ['DFN-6a', 'steppe', 'muscovy', 'mordovia', 0],
  ['DFN-7a', 'tundra', 'muscovy', 'komi', 1],
  ['DFN-8a', 'desert', 'carthage', 'sahara', 0],
]

const siege = (id: string, type: string, plural: string): EffectCase => ({
  id, title: `${plural} take the city’s bonus away`, covers: ['DFN-15'],
  start: () => field([['sword', 1], [type, 2]], [['sword', 3]], { blue: { cities: { rome: 3 } } }),
  script: [...attack([['sword', 1], [type, 2]]), ...round([['sword', 1], [type, 1]], [['sword', 1]], {}, addsAll('defender', 0, 'The city of 3 counts nothing: a siege unit was committed'))],
})

/** Fast units and others at the same place: `values` are what Red's units count there. */
const rough = (id: string, title: string, covers: string[], from: string, to: string, army: Army, values: string[], age = 3, blue: Army = [['spear', 3]]): EffectCase => ({
  id, title, covers,
  // A Catapult is held back: a last unit would commit itself.
  start: () => between(from, to, [...army, ['catapult', 1]], blue, { red: { age }, blue: { age } }),
  script: [...invade(from, [to], [...army, ['catapult', 1]]), ...round(army, [['spear', 1]], {}, valued('active', values))],
})

const landing = (o: { units: Army; spec?: object; say: string; last: ScriptStep[] }) => ({
  start: () => world({ red: { areas: ['carthage'], units: { carthage: [['spear', 1], ...o.units] } }, blue: { areas: ['honshu', 'rome'], units: { rome: [['sword', 3]] } }, green: { areas: ['java'] }, markers: [['red', 'manoeuvre']], deck: [CARD], ...o.spec }),
  script: invade('carthage', ['centralMediterranean', 'rome'], o.units, { say: o.say }).concat(o.last),
})

const canal = (id: string, title: string, age: number, greenAge: number, defence: number): EffectCase => ({
  id, title, covers: ['DFN-13'],
  start: () => between('egypt', 'palestine', [['sword', 2]], [['sword', 3]], { red: { age }, blue: { age }, world: { green: { areas: ['java'], age: greenAge }, options: { artefactEffects: false } } }),
  script: [...invade('egypt', ['palestine'], [['sword', 2]]), ...round([['sword', 1]], [['sword', 1]], {}, adds('defender', 'river or crossing', defence))],
})

export const cases: EffectCase[] = [
  ...LAND.map(([id, name, from, to, n]): EffectCase => ({
    id, title: `Defending in ${name}: ${n ? `+${n}` : 'nothing'}`, covers: [id.slice(0, -1), ...(n ? ['DFN-1'] : [])],
    start: () => between(from, to, [['sword', 2]], [['sword', 3]]),
    script: [...invade(from, [to], [['sword', 2]]), ...round([['sword', 1]], [['sword', 1]], {}, addsAll('defender', n, n ? `The defender adds ${n}` : 'The defender adds nothing'), addsAll('active', 0, 'The attacker adds nothing'))],
  })),
  {
    id: 'DFN-3b', title: 'Forest is fertile land to a defender of age 6, whatever the attacker’s age', covers: ['DFN-3', 'DFN-9'],
    start: () => between('cisalpine', 'gaul', [['sword', 2]], [['sword', 3]], { red: { age: 5 }, blue: { age: 6 } }),
    script: [...invade('cisalpine', ['gaul'], [['sword', 2]]), ...round([['sword', 1]], [['sword', 1]], {}, addsAll('defender', 1, 'The defender adds 1, for being an age ahead, and nothing for the land'))],
  },
  {
    id: 'DFN-3c', title: 'It still shelters a defender of age 5 from an attacker of age 6', covers: ['DFN-9'],
    start: () => between('cisalpine', 'gaul', [['sword', 2]], [['sword', 3]], { red: { age: 6 }, blue: { age: 5 } }),
    script: [...invade('cisalpine', ['gaul'], [['sword', 2]]), ...round([['sword', 1]], [['sword', 1]], {}, adds('defender', 'terrain', 1))],
  },
  {
    id: 'DFN-10a', title: 'Over a river into the mountains: +4, as in the rulebook, in every round', covers: ['DFN-1', 'DFN-10', 'DFN-20'],
    start: () => between('dacia', 'epirus', [['sword', 3]], [['sword', 4]]),
    script: [
      ...invade('dacia', ['epirus'], [['sword', 3]], { say: 'Three Swords cross the river from Dacia into Epirus.' }),
      ...round([['sword', 1]], [['sword', 1]], {}, adds('defender', 'terrain', 3), adds('defender', 'river or crossing', 1)),
      ...round([['sword', 1]], [['sword', 1]], {}, addsAll('defender', 4, 'Again the defender adds 4')),
    ],
  },
  {
    id: 'DFN-12a', title: 'A river crossed earlier on the way counts nothing', covers: ['DFN-12'],
    start: () => between('dacia', 'greece', [['ltHorse', 2]], [['sword', 3]], { red: { areas: ['dacia', 'thracia'], units: { thracia: [['spear', 1]] } } }),
    script: [...invade('dacia', ['thracia', 'greece'], [['ltHorse', 2]], { say: 'Two Light horse go over the river to Thracia, Red’s own, and on into Greece.' }), ...round([['ltHorse', 1]], [['sword', 1]], {}, adds('defender', 'river or crossing', 0), adds('defender', 'terrain', 3))],
  },
  {
    id: 'DFN-11a', title: 'Over a crossing arrow: +1', covers: ['DFN-11'],
    start: () => between('thracia', 'asiaMinor', [['sword', 2]], [['sword', 3]]),
    script: [...invade('thracia', ['asiaMinor'], [['sword', 2]]), ...round([['sword', 1]], [['sword', 1]], {}, addsAll('defender', 1, 'The defender adds 1 for the crossing'))],
  },
  {
    id: 'DFN-11b', title: 'Some over a river and some over an arrow: +2', covers: ['DFN-11'],
    start: () => between('dacia', 'thracia', [['sword', 2]], [['sword', 3]], { red: { areas: ['dacia', 'asiaMinor'], units: { asiaMinor: [['spear', 1], ['sword', 1]] } } }),
    script: [
      play('Red manoeuvres.', flip('red', 'manoeuvre')),
      play('Two Swords cross the river from Dacia into Thracia.', send('red', 'dacia', ['thracia'], [['sword', 2]])),
      play('One more comes over the arrow from Asia Minor.', send('red', 'asiaMinor', ['thracia'], [['sword', 1]])),
      play('The battle begins.', endMovement('red')),
      ...round([['sword', 1]], [['sword', 1]], {}, addsAll('defender', 2, 'The defender adds 2 for a river and an arrow')),
    ],
  },
  {
    id: 'DFN-10b', title: 'One unit over the river is enough, even one that isn’t committed', covers: ['DFN-10'],
    start: () => between('dacia', 'epirus', [['sword', 1]], [['sword', 3]], { red: { areas: ['dacia', 'greece'], units: { greece: [['spear', 1], ['archer', 2]] } } }),
    script: [
      play('Red manoeuvres.', flip('red', 'manoeuvre')),
      play('Two Archers go from Greece into Epirus: no river there.', march('red', 'greece', ['epirus'], { type: 'archer' })),
      play('A Sword comes over the river from Dacia.', send('red', 'dacia', ['epirus'], [['sword', 1]])),
      play('The battle begins.', endMovement('red')),
      ...round([['archer', 1]], [['sword', 1]], {}, adds('defender', 'river or crossing', 1)),
    ],
  },
  canal('DFN-13a', 'Without option 16 the Suez canal is a river once an empire reaches age 5', 3, 5, 1),
  canal('DFN-13b', 'Before that it isn’t there', 4, 4, 0),
  {
    id: 'DFN-14a', title: 'A fort adds 2 and the city its value', covers: ['DFN-14', 'DFN-16'],
    start: () => field([['sword', 3]], [['sword', 4]], { blue: { cities: { rome: 3 }, forts: ['rome'] } }),
    script: [
      ...attack([['sword', 3]]),
      ...round([['sword', 1]], [['sword', 1]], {}, adds('defender', 'fort', 2), adds('defender', 'city', 3), addsAll('defender', 5, 'Together 5')),
      ...round([['sword', 1]], [['sword', 1]], {}, addsAll('defender', 5, 'And 5 again in the second round')),
    ],
  },
  siege('DFN-15a', 'catapult', 'Catapults'),
  siege('DFN-15b', 'cannon', 'Cannons'),
  siege('DFN-15c', 'artillery', 'Artillery units'),
  {
    ...landing({ last: round([['battleship', 1]], [['sword', 1]], {}, adds('defender', 'city', 0), adds('defender', 'invasion', 2)), units: [['battleship', 2]], say: 'Two Battleships sail from Carthage by the Central Mediterranean to Rome.', spec: { red: { areas: ['carthage'], age: 7, units: { carthage: [['spear', 1], ['battleship', 2]] } }, blue: { areas: ['honshu', 'rome'], age: 7, units: { rome: [['sword', 3]] }, cities: { rome: 3 } } } }),
    id: 'DFN-15d', title: 'So do Battleships', covers: ['DFN-15'],
  },
  {
    id: 'DFN-15e', title: 'And Bombers', covers: ['DFN-15'],
    start: () => field([['bomber', 2]], [['sword', 3]], { red: { age: 7 }, blue: { age: 7, cities: { rome: 3 } } }),
    script: [...attack([['bomber', 2]]), ...round([['bomber', 1]], [['sword', 1]], {}, addsAll('defender', 0, 'The city counts nothing'))],
  },
  {
    id: 'DFN-15f', title: 'A siege unit held back does nothing, and the defender’s own takes nothing away', covers: ['DFN-15'],
    start: () => field([['sword', 1], ['catapult', 1]], [['catapult', 3]], { blue: { cities: { rome: 3 } } }),
    script: [...attack([['sword', 1], ['catapult', 1]]), ...round([['sword', 1]], [['catapult', 1]], {}, adds('defender', 'city', 3))],
  },
  // ---------------------------------------------------------------- from the sea
  {
    ...landing({ last: round([['sword', 1]], [['sword', 1]], {}, adds('defender', 'invasion', 2)), units: [['sword', 2], ['galley', 2]], say: 'Two Galleys carry two Swords from Carthage by the Central Mediterranean to Rome.' }),
    id: 'DFN-17a', title: 'A landing from the sea: +2', covers: ['DFN-17'],
  },
  {
    ...landing({ last: round([['galley', 1]], [['sword', 1]], {}, adds('defender', 'invasion', 2)), units: [['galley', 2]], say: 'Two empty Galleys sail from Carthage by the Central Mediterranean to Rome.' }),
    id: 'DFN-17b', title: 'Ships alone invade too', covers: ['DFN-17'],
  },
  {
    id: 'DFN-17c', title: 'One landing among those who came by land is enough', covers: ['DFN-17'],
    start: () => field([['sword', 2]], [['sword', 3]], { red: { areas: ['cisalpine', 'carthage'], units: { carthage: [['spear', 1], ['galley', 1]] } } }),
    script: [
      play('Red manoeuvres.', flip('red', 'manoeuvre')),
      play('Two Swords march into Rome.', send('red', 'cisalpine', ['rome'], [['sword', 2]])),
      play('A Galley sails in from Carthage.', send('red', 'carthage', ['centralMediterranean', 'rome'], [['galley', 1]])),
      play('The battle begins.', endMovement('red')),
      ...round([['sword', 1]], [['sword', 1]], {}, adds('defender', 'invasion', 2)),
    ],
  },
  {
    id: 'DFN-19a', title: 'Fort, city, mountains, river and landing all add up', covers: ['DFN-1', 'DFN-19'],
    start: () => between('dacia', 'epirus', [['sword', 2]], [['sword', 3]], { red: { areas: ['dacia', 'carthage'], units: { carthage: [['spear', 1], ['galley', 1]] } }, blue: { cities: { epirus: 3 }, forts: ['epirus'] } }),
    script: [
      play('Red manoeuvres.', flip('red', 'manoeuvre')),
      play('Two Swords cross the river into Epirus.', send('red', 'dacia', ['epirus'], [['sword', 2]])),
      play('A Galley lands there from the sea.', send('red', 'carthage', ['centralMediterranean', 'epirus'], [['galley', 1]])),
      play('The battle begins.', endMovement('red')),
      ...round([['sword', 1]], [['sword', 1]], {}, addsAll('defender', 11, '3 mountains + 1 river + 2 fort + 2 invasion + 3 city = 11'), addsAll('active', 0, 'The attacker adds nothing')),
    ],
  },
  // ---------------------------------------------------------------- rough land
  rough('ROU-1a', 'Cavalry in the forest: 1 less in front and support, infantry and missiles as ever', ['ROU-1', 'ROU-3'], 'cisalpine', 'gaul', [['sword', 1], ['archer', 1], ['ltHorse', 2]], ['4+1', '3+1', '3+1', '0+4']),
  rough('ROU-1b', 'Aircraft in the mountains too', ['ROU-1'], 'cisalpine', 'illyria', [['fighter', 1], ['bomber', 1], ['rifle', 1]], ['8+4', '6+3', '5+8'], 7),
  rough('ROU-1c', 'And in the jungle', ['ROU-1'], 'mexico', 'yucatan', [['knight', 1], ['fighter', 1]], ['8+4', '5+3'], 7),
  rough('ROU-2a', 'Elephants there: 2+1', ['ROU-2'], 'cisalpine', 'illyria', [['elephant', 1]], ['2+1']),
  {
    id: 'ROU-2b', title: 'Star Wars there: 8+8', covers: ['ROU-2'],
    start: () => between('cisalpine', 'illyria', [['starwars', 2]], [['spear', 3]], { red: { age: 7 }, blue: { age: 7 } }),
    script: [...invade('cisalpine', ['illyria'], [['starwars', 2]]), ...round([['starwars', 1]], [['spear', 1]], {}, valued('active', ['8+8']))],
  },
  rough('ROU-4a', 'Tundra isn’t rough', ['ROU-4'], 'muscovy', 'komi', [['ltHorse', 2]], ['4+2', '4+2']),
  rough('ROU-5a', 'Nor is a forest to an empire of age 6', ['ROU-5'], 'cisalpine', 'gaul', [['knight', 2]], ['6+4', '6+4'], 6),
  {
    id: 'ROU-6a', title: 'The defender’s cavalry suffers as much', covers: ['ROU-6'],
    start: () => between('cisalpine', 'illyria', [['sword', 2]], [['ltHorse', 3]]),
    script: [...invade('cisalpine', ['illyria'], [['sword', 2]]), ...round([['sword', 1]], [['ltHorse', 1]], {}, valued('defender', ['3+1']))],
  },
  {
    id: 'ROU-7a', title: 'Ships as well', covers: ['ROU-1'],
    start: () => world({ red: { areas: ['carthage'], units: { carthage: [['spear', 1], ['galley', 2]] } }, blue: { areas: ['honshu', 'apulia'], units: { apulia: [['sword', 3]] } }, green: { areas: ['java'] }, markers: [['red', 'manoeuvre']], deck: [CARD] }),
    script: [...invade('carthage', ['centralMediterranean', 'apulia'], [['galley', 2]]), ...round([['galley', 1]], [['sword', 1]], {}, valued('active', ['2+0']))],
  },
]
