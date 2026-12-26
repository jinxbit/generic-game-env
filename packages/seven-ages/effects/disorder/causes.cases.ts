// What disorder is, what brings it, what a disordered area loses and what it keeps.

import { battleOver, build, cardId, check, disordered, endAction, flip, gainsMoney, holds, march, endMovement, modifier, nextTurn, play, putUp, refuse, answer, asks, firstRound, traded, tradeValue, tradeWith, unitsIn, until, waitsFor, world, cityIs, type EffectCase } from '../kit.ts'
import { trade } from '../artefacts/parts.ts'
import { eight, takes } from '../faiths/parts.ts'
import { builder, buildTemple, destroyTemple, doing, fort, noCardPicked, pay, templeIn, unpaid, urbanise } from './parts.ts'

const deusVult = { options: { deusVult: true } }

export const cases: EffectCase[] = [
  // ------------------------------------------------------------ what it is
  {
    id: 'DWH-1a',
    title: 'Disorder stays from turn to turn',
    covers: ['DWH-1'],
    start: () => world({ red: { areas: ['rome', 'apulia'], disordered: ['rome', 'apulia'] }, blue: { areas: ['greece'] }, markers: [['red', 'destiny']] }),
    script: [until('Rome and Apulia are in disorder. The turn is played to its end.', nextTurn, disordered('rome', 'apulia'))],
  },
  {
    id: 'DWH-2a',
    title: 'Disorder on disorder',
    covers: ['DWH-2', 'DWH-3'],
    start: () => world({ red: { areas: ['rome', 'apulia'], has: ['confucianism'], disordered: ['apulia'], money: 0, units: { rome: [['spear', 3]], apulia: [['spear', 3]] } }, blue: { areas: ['greece'] }, markers: [['red', 'production'], ['red', 'civilise']], deck: [1] }),
    script: [
      play('Red, a Confucian empire, produces. Rome pays 4, Apulia is in disorder and pays nothing. There are 6 units to pay.', flip('red', 'production'), gainsMoney('red', 4)),
      play('Two units in Apulia stay unpaid. Apulia is in disorder already: Red picks no card to avoid it.', unpaid('red', { apulia: 2 }), disordered('apulia'), noCardPicked),
      play('Red has nothing left to build with.', endAction('red')),
      play('Red civilises.', flip('red', 'civilise')),
    ],
  },
  {
    id: 'DWH-2b',
    title: 'Disorder on disorder is paid for once',
    covers: ['DWH-2'],
    start: () => world({ red: { areas: ['rome', 'cisalpine'], has: ['judaism'], disordered: ['cisalpine'], temples: { rome: 'judaism', cisalpine: 'judaism' }, money: 5 }, blue: { areas: ['greece'] }, markers: [['red', 'civilise'], ['red', 'civilise']], ...deusVult }),
    script: [
      play('Red civilises.', flip('red', 'civilise')),
      play('It destroys the temple in Cis-Alpine, which is in disorder already.', destroyTemple('red', 'cisalpine'), disordered('cisalpine', 'rome')),
      play('Red has finished.', endAction('red')),
      play('It civilises again.', flip('red', 'civilise')),
      play('One payment of 5 puts Cis-Alpine in order.', pay('red', 'cisalpine'), disordered('rome'), gainsMoney('red', -5)),
    ],
  },
  {
    id: 'DWH-4a',
    title: 'Taking an area in disorder',
    covers: ['DWH-4'],
    start: () => world({ red: { areas: ['apulia'], units: eight('apulia') }, blue: { areas: ['greece', 'sicily'], disordered: ['sicily'] }, markers: [['red', 'manoeuvre']] }),
    script: takes('red', [['apulia', 'sicily', 'it is Blue’s, and in disorder.']], 'The battle is fought out. Red lost nobody, but the disorder was there already and stays.', [unitsIn('red', 'sicily', 7), disordered('sicily')]),
  },
  // ------------------------------------------------------------ unpaid units
  {
    id: 'DUP-1a',
    title: 'Units left unpaid',
    covers: ['DUP-1', 'DUP-2'],
    start: () => world({ red: { areas: ['rome', 'apulia', 'sicily'], money: 0, units: { rome: [['spear', 5]], apulia: [['spear', 5]], sicily: [['spear', 2]] } }, blue: { areas: ['greece'] }, markers: [['red', 'production'], ['green', 'civilise']] }),
    script: [
      play('Red produces: 4 for Rome with its city, 2 for Apulia and 3 for Sicily. It has 12 units to pay.', flip('red', 'production'), gainsMoney('red', 9)),
      play('It leaves two units in Apulia and one in Rome unpaid. In Sicily everyone is paid.', unpaid('red', { apulia: 2, rome: 1 }), gainsMoney('red', -9), unitsIn('red', 'apulia', 3), unitsIn('red', 'rome', 4), disordered('rome', 'apulia')),
    ],
  },
  {
    id: 'DUP-3a',
    title: 'The last units of an area left unpaid',
    covers: ['DUP-3', 'DGO-1'],
    start: () => world({ red: { areas: ['rome', 'apulia', 'sicily'], money: 0, disordered: ['sicily'], units: { rome: [['spear', 6]], apulia: [['spear', 1]], sicily: [['spear', 1]] } }, blue: { areas: ['greece'] }, markers: [['red', 'production'], ['green', 'civilise']] }),
    script: [
      play('Red produces: 4 for Rome and 2 for Apulia. Sicily is in disorder. It has 8 units to pay.', flip('red', 'production'), gainsMoney('red', 6)),
      play('It leaves the only unit in Apulia and the only one in Sicily unpaid. Both are vacant now, and Apulia doesn’t fall into disorder.', unpaid('red', { apulia: 1, sicily: 1 }), unitsIn('red', 'apulia', 0), unitsIn('red', 'sicily', 0), check('Apulia is not in disorder', (s) => s.game.areas.apulia.disordered, false)),
      play('Red builds nothing. As its action ends, Sicily’s disorder is gone too.', endAction('red'), holds('red', 'apulia', false), holds('red', 'sicily', false), disordered()),
    ],
  },
  {
    id: 'DUP-4a',
    title: 'Ships left unpaid at sea',
    covers: ['DUP-4'],
    start: () => world({ red: { areas: ['rome'], money: 0, units: { rome: [['spear', 5]], centralMediterranean: [['galley', 3]] } }, blue: { areas: ['egypt'] }, markers: [['red', 'production'], ['green', 'civilise']] }),
    script: [
      play('Red produces: 4 for Rome and 3 for the Central Mediterranean. It has 8 units to pay.', flip('red', 'production'), gainsMoney('red', 7)),
      play('One Galley stays unpaid. A sea can’t be in disorder.', unpaid('red', { centralMediterranean: 1 }), unitsIn('red', 'centralMediterranean', 2), disordered()),
    ],
  },
  {
    id: 'DUP-5a',
    title: 'An area breaks away as a kingdom',
    covers: ['DUP-5'],
    start: () => world({ red: { areas: ['rome', 'apulia'], money: 0, disordered: ['apulia'], units: { rome: [['spear', 3]], apulia: [['spear', 2]] } }, blue: { areas: ['greece'] }, markers: [['red', 'production'], ['green', 'civilise']], options: { neutralKingdoms: true } }),
    script: [
      play('Red produces: 4 for Rome. Apulia is in disorder. It has 5 units to pay.', flip('red', 'production'), gainsMoney('red', 4)),
      refuse('It can’t leave both units in Apulia unpaid when it can pay one of them.', unpaid('red', { apulia: 2 }), /You can afford to maintain more/),
      play('One stays unpaid: Apulia is Red’s still, and in disorder.', unpaid('red', { apulia: 1 }), holds('red', 'apulia'), disordered('apulia')),
    ],
  },
  {
    id: 'DUP-5b',
    title: 'The last unit unpaid: a kingdom without disorder',
    covers: ['DUP-5'],
    start: () => world({ red: { areas: ['rome', 'apulia'], money: 0, disordered: ['apulia'], units: { rome: [['spear', 4]], apulia: [['spear', 1]] } }, blue: { areas: ['greece'] }, markers: [['red', 'production'], ['green', 'civilise']], options: { neutralKingdoms: true } }),
    script: [
      play('Red produces: 4 for Rome. Apulia is in disorder. It has 5 units to pay.', flip('red', 'production'), gainsMoney('red', 4)),
      play('The only unit in Apulia stays unpaid. Apulia is a neutral kingdom now, and calm.', unpaid('red', { apulia: 1 }), check('Apulia is a neutral kingdom', (s) => s.game.areas.apulia.heldBy, 'kingdom'), disordered()),
    ],
  },
  // ------------------------------------------------------------ temples
  {
    id: 'DTE-1a',
    title: 'A new temple beside those of another religion',
    covers: ['DTE-1', 'DTE-2', 'DTE-3'],
    start: () => world({ red: { areas: ['honan', 'rome', 'cisalpine', 'gaul', 'apulia'], has: ['judaism', 'islam'], temples: { rome: 'islam', gaul: 'judaism', apulia: 'islam' } }, blue: { areas: ['egypt', 'alps'], temples: { alps: 'islam' } }, markers: [['red', 'civilise']], ...deusVult }),
    script: [
      play('Red civilises. Rome and Apulia have a temple of Islam, Gaul has one of Judaism, and so has Blue’s area, the Alps, one of Islam.', flip('red', 'civilise')),
      play('It builds a temple of Judaism in Cis-Alpine. Of its areas next to it, Rome has another religion’s; Gaul has the same. Apulia is further away, the Alps are Blue’s.', buildTemple('red', 'cisalpine', 'judaism'), templeIn('cisalpine', 'judaism'), disordered('rome')),
    ],
  },
  {
    id: 'DTE-4a',
    title: 'Two new temples of two religions',
    covers: ['DTE-4'],
    start: () => world({ red: { areas: ['rome', 'cisalpine'], has: ['judaism', 'islam'], leaders: { rome: ['religious'] } }, blue: { areas: ['egypt'] }, markers: [['red', 'civilise']], ...deusVult }),
    script: [
      play('Red civilises. It has a Religious leader in Rome, so it may build two temples.', flip('red', 'civilise')),
      play('One of Islam in Rome: nothing happens.', buildTemple('red', 'rome', 'islam'), disordered()),
      play('One of Judaism in Cis-Alpine, next to it: now Rome falls into disorder.', buildTemple('red', 'cisalpine', 'judaism'), disordered('rome')),
    ],
  },
  {
    id: 'DTE-5a',
    title: 'A temple torn down',
    covers: ['DTE-5', 'DTE-6', 'DTE-7'],
    start: () => world({ red: { areas: ['honan', 'gaul', 'aragon', 'cisalpine', 'gascony', 'castile'], has: ['islam', 'judaism'], temples: { gaul: 'islam', aragon: 'islam', cisalpine: 'judaism', castile: 'islam' } }, blue: { areas: ['egypt', 'alps'], temples: { alps: 'islam' } }, markers: [['red', 'civilise']], ...deusVult }),
    script: [
      play('Red civilises.', flip('red', 'civilise')),
      play('It destroys the temple of Islam in Gaul. Next to it, Aragon has one of Islam too; Cis-Alpine’s is of Judaism, Gascony has none and the Alps are Blue’s. Castile is further away.', destroyTemple('red', 'gaul'), templeIn('gaul', null), disordered('gaul', 'aragon')),
    ],
  },
  {
    id: 'DTE-8a',
    title: 'A temple of a religion given up',
    covers: ['DTE-8'],
    start: () => world({ red: { areas: ['rome', 'cisalpine'], has: ['judaism'], temples: { rome: 'islam', cisalpine: 'islam' } }, blue: { areas: ['egypt'] }, markers: [['red', 'civilise']], ...deusVult }),
    script: [
      play('Red civilises. It is of Judaism now, but its old temples of Islam still stand.', flip('red', 'civilise')),
      play('It destroys the one in Rome: disorder there, and in Cis-Alpine with the other.', destroyTemple('red', 'rome'), disordered('rome', 'cisalpine')),
    ],
  },
  ...(['destroy', 'keep'] as const).map((pick): EffectCase => ({
    id: pick === 'destroy' ? 'DTE-9a' : 'DTE-11a',
    title: pick === 'destroy' ? 'Destroying the temple of an area just taken' : 'Keeping the temple of an area just taken',
    covers: [pick === 'destroy' ? 'DTE-9' : 'DTE-11'],
    start: () => world({ red: { areas: ['honan', 'cisalpine', 'apulia'], temples: { cisalpine: 'judaism', apulia: 'islam' }, units: eight('cisalpine') }, blue: { areas: ['egypt', 'rome'], temples: { rome: 'islam' } }, markers: [['red', 'manoeuvre']], ...deusVult }),
    script: [
      ...takes('red', [['cisalpine', 'rome', 'it is Blue’s, with a temple of Islam.']], 'The battle is fought out. Red has taken Rome, and may destroy the temple.', [asks('temple'), waitsFor('red'), disordered()]),
      pick === 'destroy'
        ? play('Red destroys it: disorder in Rome, and next to it in Apulia, where Red has a temple of Islam. Cis-Alpine’s is of Judaism.', answer('red', 'destroy'), templeIn('rome', null), disordered('rome', 'apulia'))
        : play('Red keeps it: nothing falls into disorder.', answer('red', 'keep'), templeIn('rome', 'islam'), disordered()),
    ],
  })),
  {
    id: 'DTE-10a',
    title: 'The temple of a vacant area',
    covers: ['DTE-10'],
    start: () => world({ red: { areas: ['cisalpine'], units: { cisalpine: [['spear', 3]] } }, blue: { areas: ['egypt'] }, markers: [['red', 'manoeuvre'], ['green', 'civilise']], ...deusVult, edit: (g) => { g.areas.rome.temple = { religion: 'islam', empireId: 'blue' } } }),
    script: [
      play('Red manoeuvres.', flip('red', 'manoeuvre')),
      play('Two units go to Rome. Nobody holds it, but a temple of Islam stands there.', march('red', 'cisalpine', ['rome'], { count: 2 }), holds('red', 'rome')),
      play('Red has finished moving. It may destroy the temple.', endMovement('red'), asks('temple'), waitsFor('red')),
      play('It does: Rome falls into disorder, and the action is over.', answer('red', 'destroy'), templeIn('rome', null), disordered('rome'), asks(null), doing('flip', 'The next action comes up')),
    ],
  },
  // ------------------------------------------------------------ what it loses
  {
    id: 'DLO-1a',
    title: 'No income from areas in disorder',
    covers: ['DLO-1', 'DLO-2', 'DLO-3', 'DLO-5'],
    start: () =>
      world({
        red: { areas: ['rome', 'cisalpine', 'egypt', 'assyria'], age: 7, cities: { cisalpine: 3 }, disordered: ['cisalpine', 'egypt', 'assyria'] },
        blue: { areas: ['denmark', 'sicily', 'lowCountries', 'alberta'], age: 7, cities: { sicily: 3 } },
        markers: [['red', 'production'], ['blue', 'production'], ['green', 'civilise']],
      }),
    script: [
      play('Red produces. Only Rome is calm: 3 and 1 for its city. All 4 units must be paid, so nothing is left.', flip('red', 'production'), gainsMoney('red', 0)),
      play('Red builds nothing.', endAction('red')),
      play('Blue produces, with the same kinds of land in order: 3 and a city of 1; 3 and a city of 3; 3 and 2 for grain; 3 and 4 for oil in age 7. That is 22, less 4 for its units.', flip('blue', 'production'), gainsMoney('blue', 18)),
    ],
  },
  {
    id: 'DLO-4a',
    title: 'A Populist in disorder doubles nothing',
    covers: ['DLO-4'],
    start: () => world({ red: { areas: ['rome', 'sicily', 'cisalpine'], disordered: ['sicily'], leaders: { sicily: ['populist'], cisalpine: ['populist'] } }, blue: { areas: ['greece'] }, markers: [['red', 'production']] }),
    script: [play('Red produces. Rome pays 4, and Cis-Alpine 6, twice its 3, for its Populist. Sicily has one too but is in disorder. 10, less 3 units.', flip('red', 'production'), gainsMoney('red', 7))],
  },
  trade({ id: 'DLO-6a', title: 'Disorder lowers the Trade number', covers: ['DLO-6'], red: { areas: ['rome', 'apulia', 'sicily'], disordered: ['apulia', 'sicily'] }, cards: [153, 152], worth: [3, 3], say: 'Both cards are worth 3. Red has two areas in disorder: 1 against 3. Blue wins.', checks: [tradeValue('red', 1), tradeValue('blue', 3)] }),
  trade({ id: 'DLO-7a', title: 'Disorder at the partner’s', covers: ['DLO-7'], red: {}, blue: { disordered: ['epirus'] }, cards: [153, 152], worth: [3, 3], say: 'Both cards are worth 3. Blue has one area in disorder: 3 against 2. Red wins.', checks: [tradeValue('red', 3), tradeValue('blue', 2)] }),
  {
    id: 'DLO-8a',
    title: 'Disorder in a trade with the deck',
    covers: ['DLO-8'],
    start: () => world({ red: { areas: ['rome', 'apulia'], disordered: ['apulia'] }, blue: { areas: ['honan'] }, markers: [['red', 'trade'], ['green', 'civilise']], hands: { red: [153] }, deck: [3] }),
    script: [
      play('Red trades. Nobody is in Range.', flip('red', 'trade')),
      play('So it trades with the deck.', tradeWith('red', 'deck')),
      play('It puts up a card worth 3; the deck’s is worth 3 too.', putUp('red', cardId(153))),
      until('Apulia is in disorder: 2 against 3. The deck wins, and Red gets 3 money instead of a level.', traded, tradeValue('red', 2), gainsMoney('red', 3)),
    ],
  },
  {
    id: 'DLO-9a',
    title: 'No building in disorder',
    covers: ['DLO-9', 'DLO-10', 'DLO-11'],
    start: () => world({ red: { areas: ['rome', 'cisalpine', 'sicily', 'egypt'], disordered: ['rome', 'cisalpine'], leaders: { cisalpine: ['builder'] } }, blue: { areas: ['greece'] }, markers: [['red', 'civilise']] }),
    script: [
      play('Red civilises. Rome and Cis-Alpine are in disorder.', flip('red', 'civilise')),
      refuse('A new city in Cis-Alpine.', urbanise('red', 'cisalpine'), /Cis-Alpine is disordered/),
      refuse('A bigger one in Rome.', urbanise('red', 'rome'), /Rome is disordered/),
      refuse('A fort by the Builder in Cis-Alpine.', builder('red', 'cisalpine', 'fort'), /Cis-Alpine is disordered/),
      refuse('Or a city by the Builder.', builder('red', 'cisalpine', 'city'), /Cis-Alpine is disordered/),
      play('New cities in Sicily and Egypt, which are calm.', urbanise('red', 'sicily', 'egypt'), cityIs('sicily', 1), cityIs('egypt', 1)),
    ],
  },
  // ------------------------------------------------------------ what it keeps
  {
    id: 'DKE-1a',
    title: 'A capital in disorder is still a capital',
    covers: ['DKE-1', 'DKE-2', 'DKE-3'],
    start: () => world({ red: { areas: ['rome', 'cisalpine', 'sicily'], cities: { rome: 3 }, disordered: ['rome'] }, blue: { areas: ['greece'] }, markers: [['red', 'production']] }),
    script: [
      play('Red produces. Rome, its capital, is in disorder; Cis-Alpine and Sicily pay 6, and that isn’t halved. Less 3 units.', flip('red', 'production'), gainsMoney('red', 3)),
      play('Three units are built in Rome, as its city of 3 allows.', build('red', 'archer', 'rome', 3), unitsIn('red', 'rome', 4)),
      refuse('A fourth doesn’t fit.', build('red', 'spear', 'rome'), /Place at most 3 unit/),
      play('And a fort.', fort('red', 'rome'), gainsMoney('red', -5), check('Rome has a fort', (s) => s.game.areas.rome.fort)),
    ],
  },
  {
    id: 'DKE-4a',
    title: 'Fighting out of disorder and against it',
    covers: ['DKE-4', 'DKE-5'],
    start: () => world({ red: { areas: ['honan', 'rome'], disordered: ['rome'], units: eight('rome') }, blue: { areas: ['egypt', 'apulia'], cities: { apulia: 3 }, disordered: ['apulia'], units: { apulia: [['spear', 2]] } }, markers: [['red', 'manoeuvre']] }),
    script: [
      play('Red manoeuvres. Rome is in disorder.', flip('red', 'manoeuvre')),
      play('Seven of its units there attack Apulia, which is in disorder too.', march('red', 'rome', ['apulia'], { count: 7 }), unitsIn('red', 'apulia', 7)),
      play('Red has finished moving.', endMovement('red')),
      until('In the first round Blue counts 3 for the mountains and 3 for its city, as ever.', firstRound, modifier('The mountains count 3', 'defender', 'terrain (mountain)', 3), modifier('The city counts 3', 'defender', 'city', 3)),
      until('The battle is fought out.', battleOver, holds('red', 'apulia')),
    ],
  },
  {
    id: 'DKE-6a',
    title: 'Range and leaders in disorder',
    covers: ['DKE-6', 'DKE-7'],
    start: () => world({ red: { areas: ['honan', 'apulia'], age: 2, disordered: ['apulia'], leaders: { apulia: ['scientist'] } }, blue: { areas: ['sicily'], age: 2 }, markers: [['red', 'trade'], ['green', 'civilise']], hands: { red: [153], blue: [152] } }),
    script: [
      play('Red trades. Only Apulia, which is in disorder, is near Blue.', flip('red', 'trade')),
      play('It can trade with Blue: its Range counts from Apulia.', tradeWith('red', 'blue')),
      play('Red puts up a card worth 3.', putUp('red', cardId(153))),
      play('Blue puts up a card worth 3.', putUp('blue', cardId(152))),
      until('Red’s Trade number is 1 lower for Apulia and 1 higher for the Scientist there: 3 against 3.', traded, tradeValue('red', 3), tradeValue('blue', 3)),
    ],
  },
  {
    id: 'DKE-8a',
    title: 'A temple in a disordered area',
    covers: ['DKE-8'],
    start: () => world({ red: { areas: ['rome'], has: ['judaism'], disordered: ['rome'] }, blue: { areas: ['egypt'] }, markers: [['red', 'civilise']], ...deusVult }),
    script: [play('Red civilises. Rome is in disorder.', flip('red', 'civilise')), play('It builds a temple there all the same.', buildTemple('red', 'rome', 'judaism'), templeIn('rome', 'judaism'), disordered('rome'))],
  },
]
