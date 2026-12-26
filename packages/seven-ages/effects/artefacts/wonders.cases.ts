// The five wonders that raise a glory category at Harvest (11.020). Each is
// shown on an empire whose card has the category, and on one whose card has not.

import { harvested, nextTurn, until, world, type EffectCase, type EmpireSpec, type WorldSpec } from '../kit.ts'

/** Red has the wonder in Rome; the turn is played to its Harvest. */
function harvest(id: string, title: string, covers: string, wonder: string, red: Omit<EmpireSpec, 'areas'>, say: string, category: string, glory: number, blue: Partial<EmpireSpec> = {}, edit?: WorldSpec['edit']): EffectCase {
  return {
    id,
    title,
    covers: [covers],
    start: () => world({ red: { areas: ['rome'], onMap: { rome: [wonder] }, ...red }, blue: { areas: ['greece'], ...blue }, markers: [['red', 'destiny']], ...(edit ? { edit } : {}) }),
    script: [until(`The turn is played to its Harvest. ${say}`, nextTurn, harvested('red', category, glory))],
  }
}

export const cases: EffectCase[] = [
  harvest('COL-3a', 'The Colossus: 2 for the most ships becomes 3', 'COL-3', 'colossus', { age: 2, card: 62, units: { rome: [['spear', 1], ['galley', 2]] } }, 'Red’s card pays 2 for the most ships, and Red has the most.', 'ships', 3),
  harvest('COL-3b', 'The Colossus: the second place pays more too', 'COL-3', 'colossus', { age: 2, card: 62, units: { rome: [['spear', 1], ['galley', 1]] } }, 'Red’s card pays 2 for the most ships, but Blue has more: 1 for the second place, 2 with the Colossus.', 'ships', 2, { age: 2, units: { greece: [['spear', 1], ['galley', 3]] } }),
  harvest('COL-4a', 'The Colossus on an empire that has no glory for ships', 'COL-4', 'colossus', { age: 2, units: { rome: [['spear', 1], ['galley', 2]] } }, 'Red’s card says nothing about ships, and Red has the most.', 'ships', 1),
  harvest('HAN-2a', 'The Hanging gardens: 2 for the most artefacts becomes 3', 'HAN-2', 'hangingGardens', { age: 2, card: 1 }, 'Red’s card pays 2 for the most artefacts, and Red has the only one.', 'artefacts', 3),
  harvest('HAN-3a', 'The Hanging gardens on an empire that has no glory for artefacts', 'HAN-3', 'hangingGardens', { age: 2 }, 'Red’s card says nothing about artefacts, and Red has the only one.', 'artefacts', 1),
  harvest('LIB-2a', 'The Great Library: 2 for the most progress becomes 3', 'LIB-2', 'greatLibrary', { age: 3, card: 3 }, 'Red’s card pays 2 for the most progress, and Red is ahead.', 'progress', 3, { age: 2 }, (g) => { g.empires.green.level = 9 }),
  harvest('LIB-3a', 'The Great Library on an empire that has no glory for progress', 'LIB-3', 'greatLibrary', { age: 3 }, 'Red’s card says nothing about progress, and Red is ahead.', 'progress', 1, { age: 2 }, (g) => { g.empires.green.level = 9 }),
  harvest('ZIM-2a', 'Great Zimbabwe: 2 for the most money becomes 3', 'ZIM-2', 'greatZimbabwe', { age: 3, card: 10, money: 25 }, 'Red’s card pays 2 for the most money, and Red has the most.', 'money', 3),
  harvest('ZIM-3a', 'Great Zimbabwe on an empire that has no glory for money', 'ZIM-3', 'greatZimbabwe', { age: 3, money: 25 }, 'Red’s card says nothing about money, and Red has the most.', 'money', 1),
  harvest('FBC-2a', 'The Forbidden City: 2 for the most cities becomes 3', 'FBC-2', 'forbiddenCity', { age: 3, card: 13, cities: { rome: 3 } }, 'Red’s card pays 2 for the most cities, and Red’s city is the largest.', 'cities', 3),
  harvest('FBC-3a', 'The Forbidden City on an empire that has no glory for cities', 'FBC-3', 'forbiddenCity', { age: 3, cities: { rome: 3 } }, 'Red’s card says nothing about cities, and Red’s city is the largest.', 'cities', 1),
]
