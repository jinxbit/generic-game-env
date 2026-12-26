// What an empire pays for the units it has, and what happens to those it
// can't pay for, without and with Neutral kingdoms (option 10).

import { build, check, cityIs, disordered, endAction, gainsMoney, holds, hasNot, play, refuse, unitsIn, waitsFor, type EffectCase } from '../kit.ts'
import { capitalIs, earns, hasMoney, leave, noCapital, production } from './parts.ts'

const kingdoms = { options: { neutralKingdoms: true } }
const kingdomIn = (area: string, ...types: string[]) => check(`A neutral kingdom holds it, with ${types.length} units of the same types`, (s) => [s.game.areas[area].heldBy, Object.values(s.game.units).filter((u) => u.area === area).map((u) => `${u.empireId} ${u.type}`).sort()], ['kingdom', types.map((t) => `kingdom ${t}`).sort()])
const spearsOnMap = (n: number) => check(`${n} of Red’s 5 Spears are on the map, the others in its Unit pool`, (s) => Object.values(s.game.units).filter((u) => u.set === 'red-dark' && u.type === 'spear').length, n)

export const cases: EffectCase[] = [
  production({
    id: 'UPK-1a', title: 'One money for every unit, and for nothing else', covers: ['UPK-1', 'UPK-2', 'UPK-3'],
    red: { areas: ['rome', 'cisalpine'], age: 7, cities: { cisalpine: 3 }, units: { rome: [['rifle', 1], ['fighter', 1]], centralMediterranean: [['cruiser', 1]], cisalpine: [['tank', 1]] }, leaders: { rome: ['artist'] }, forts: ['rome', 'cisalpine'], onMap: { rome: ['forum'] }, elites: 2 },
    say: 'It earns 4 from Rome, 6 from Cis-Alpine and 3 at sea: 13. A Rifle, a Fighter, a Cruiser and a Tank cost 4. Its leader, forts, cities, artefact and elite markers cost nothing.',
    checks: [earns('red', 13), gainsMoney('red', 9)],
  }),
  production({
    id: 'UPK-4a', title: 'Barbarians pay their units nothing', covers: ['UPK-4'], red: { areas: ['rome', 'cisalpine'], card: 106, units: { rome: [['spear', 5]] } }, more: { edit: noCapital('red', false) },
    say: 'The Medes are Barbarians. They earn 3 and 3, halved without a capital: 3. Their 6 units cost nothing.', checks: [earns('red', 3), gainsMoney('red', 3)],
  }),
  production({
    id: 'UPK-5a', title: 'An empire that can pay must', covers: ['UPK-5'], red: { areas: ['rome'], money: 0, units: { rome: [['spear', 4]] } },
    say: 'It earns 4 and has 4 units: all it has goes to them.', checks: [earns('red', 4), hasMoney('red', 0)],
    script: [refuse('It can’t send a unit home to save money.', leave('red', { rome: 1 }), /no units to disband now/)],
  }),
  production({
    id: 'UPK-6a', title: 'Too many units: which to leave unpaid', covers: ['UPK-6', 'UPK-7', 'UPK-8', 'UPK-9', 'UPK-10'],
    red: { areas: ['mongolia', 'getulia', 'rome'], money: 0, disordered: [], cities: { mongolia: 0 }, units: { mongolia: [['spear', 3]], getulia: [['spear', 2], ['archer', 1]], rome: [['sword', 1]] } },
    say: 'Two deserts pay nothing, Rome 3. It has 7 units and can keep 3.', checks: [earns('red', 3), hasMoney('red', 3), waitsFor('red')],
    script: [
      refuse('Leaving 3 unpaid isn’t enough.', leave('red', { mongolia: 2, getulia: 1 }), /still costs 4/),
      refuse('Leaving 5 unpaid is more than it needs.', leave('red', { mongolia: 2, getulia: 3 }), /afford to maintain more/),
      play('It leaves two Spears in Mongolia, and a Spear and the Archer in Getulia. Both areas fall into disorder; Rome, where all were paid, doesn’t.', leave('red', { mongolia: 2, getulia: [['spear', 1], ['archer', 1]] }), gainsMoney('red', -3), unitsIn('red', 'mongolia', 1), unitsIn('red', 'getulia', 1), unitsIn('red', 'rome', 1), spearsOnMap(2), disordered('getulia', 'mongolia')),
    ],
  }),
  production({
    id: 'UPK-11a', title: 'An area left without units is lost, not in disorder', covers: ['UPK-11', 'UPK-12'], red: { areas: ['mongolia', 'getulia'], money: 0, forts: ['getulia'], units: { mongolia: [['spear', 1]], getulia: [['spear', 2]] } },
    say: 'It earns 1 for the city in Mongolia and has 3 units.', checks: [hasMoney('red', 1)],
    script: [
      play('It leaves both Spears in Getulia unpaid.', leave('red', { getulia: 2 }), unitsIn('red', 'getulia', 0), disordered()),
      refuse('Nothing can be built there any more.', build('red', 'spear', 'getulia'), /areas the empire controls/),
      play('The action ends: Getulia is nobody’s, without its fort.', endAction('red'), holds('red', 'getulia', false), check('Its fort is gone', (s) => s.game.areas.getulia.fort, false)),
    ],
  }),
  production({
    id: 'UPK-13a', title: 'A capital left without units is only a city', covers: ['UPK-13'], red: { areas: ['mongolia', 'getulia'], money: 0, units: { mongolia: [['spear', 2]], getulia: [['spear', 1]] } },
    say: 'It earns 1 and has 3 units.',
    script: [
      play('It leaves both Spears in Mongolia, its capital, unpaid.', leave('red', { mongolia: 2 })),
      play('The action ends. Mongolia keeps its city, but is no capital.', endAction('red'), capitalIs('red', null), cityIs('mongolia', 1), holds('red', 'getulia')),
    ],
  }),
  production({
    id: 'UPK-14a', title: 'No disorder at sea', covers: ['UPK-14'], red: { areas: ['sonora'], money: 0, units: { sonora: [['spear', 3]], gulfOfCalifornia: [['galley', 3]] } },
    say: 'It earns 1 for its city and 3 at sea, and has 6 units.', checks: [hasMoney('red', 4)],
    script: [play('It leaves two of its three Galleys unpaid.', leave('red', { gulfOfCalifornia: 2 }), unitsIn('red', 'gulfOfCalifornia', 1), disordered())],
  }),
  production({
    id: 'UPK-15a', title: 'An empire that can pay for nothing', covers: ['UPK-15'], red: { areas: ['rome'], money: 0, disordered: ['rome'], units: { rome: [['spear', 2]] } },
    say: 'Rome is in disorder and it has no money at all.', checks: [earns('red', 0), hasMoney('red', 0)],
    script: [
      refuse('It can’t keep even one of them.', leave('red', { rome: 1 }), /still costs 1/),
      play('Both Spears go home.', leave('red', { rome: 2 }), unitsIn('red', 'rome', 0)),
      play('The action ends, and with it the empire. Its city stays.', endAction('red'), check('Red is no longer in the game', (s) => 'red' in s.game.empires, false), cityIs('rome', 1)),
    ],
  }),

  // ------------------------------------------------------------ Neutral kingdoms (option 10)
  production({
    id: 'UPK-16a', title: 'Neutral kingdoms: an area nobody pays for breaks away', covers: ['UPK-16', 'UPK-17', 'UPK-18'], more: kingdoms,
    red: { areas: ['rome', 'getulia'], money: 1, disordered: ['rome'], forts: ['rome'], onMap: { rome: ['forum'] }, units: { rome: [['spear', 2], ['sword', 1]], getulia: [['spear', 1]] } },
    say: 'Rome, its capital, is in disorder. It earns nothing and can pay one unit of 4.', checks: [hasMoney('red', 1)],
    script: [
      play('It leaves all three units in Rome unpaid. Rome becomes a neutral kingdom, without disorder, fort or artefact, and is no capital any more.', leave('red', { rome: 3 }), kingdomIn('rome', 'spear', 'spear', 'sword'), disordered(), check('Rome has no fort', (s) => s.game.areas.rome.fort, false), hasNot('red', 'forum'), cityIs('rome', 1), capitalIs('red', null)),
      play('Nothing changes as the action ends.', endAction('red'), kingdomIn('rome', 'spear', 'spear', 'sword'), holds('red', 'getulia')),
    ],
  }),
  production({
    id: 'UPK-19a', title: 'Neutral kingdoms: an area with one unit left', covers: ['UPK-19'], more: kingdoms, red: { areas: ['mongolia', 'getulia'], money: 1, units: { mongolia: [['spear', 1]], getulia: [['spear', 3]] } },
    say: 'It has 2 money for 4 units.',
    script: [play('It leaves two of the three Spears in Getulia unpaid. Getulia stays Red’s, in disorder.', leave('red', { getulia: 2 }), unitsIn('red', 'getulia', 1), holds('red', 'getulia'), disordered('getulia'), check('No kingdom unit is there', (s) => Object.values(s.game.units).some((u) => u.empireId === 'kingdom'), false))],
  }),
  production({
    id: 'UPK-20a', title: 'No kingdoms without option 10', covers: ['UPK-20'], red: { areas: ['rome', 'getulia'], money: 1, disordered: ['rome'], units: { rome: [['spear', 3]], getulia: [['spear', 1]] } },
    say: 'The game is played without Neutral kingdoms.',
    script: [play('It leaves all three units in Rome unpaid.', leave('red', { rome: 3 })), play('The action ends: Rome is empty.', endAction('red'), check('No unit is in Rome', (s) => Object.values(s.game.units).some((u) => u.area === 'rome'), false), holds('red', 'rome', false), disordered())],
  }),
]
