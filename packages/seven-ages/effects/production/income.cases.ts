// What an empire earns: every terrain in every age, cities, grain and oil,
// and what doubles or halves it.

import { check, gainsMoney, placeName, type EffectCase } from '../kit.ts'
import { earns, hasMoney, noCapital, pays, production } from './parts.ts'

const terrainIs = (area: string, terrain: string) => check(`${placeName(area)} is ${terrain}`, (s) => s.game.map.areas.find((a) => a.id === area)!.terrain, terrain)

/** Every area with grain on the printed map, by what the terrain does with it. */
const FERTILE_GRAIN = ['egypt', 'ukraine', 'greatPlains', 'honshu', 'shantung', 'hopeh', 'szechwan', 'deccan', 'pallava', 'cambodia', 'mesopotamia', 'mexico', 'argentina']
const FOREST_GRAIN = ['england', 'normandy', 'lowCountries', 'germany', 'blackForest', 'burgundy', 'minnesota', 'midWest']
const grainAt = (age: number, fertile: number, forest: number, mountain: number, total: number, why: string) =>
  production({
    id: `INC-8${'abcd'[age - 4]}`,
    title: `All the grain of the world in age ${age}`,
    covers: age === 4 ? ['INC-8', 'INC-9'] : age === 5 ? ['INC-8', 'INC-10'] : ['INC-10'],
    red: { areas: [...FERTILE_GRAIN, ...FOREST_GRAIN, 'bengal'], age },
    more: { green: { areas: ['newZealand'] } },
    say: `It is in age ${age} and controls all 22 areas with grain. ${why}`,
    checks: [...FERTILE_GRAIN.map((a) => pays(a, fertile + (a === 'egypt' ? 1 : 0) + (a === 'mexico' && age === 7 ? 4 : 0))), ...FOREST_GRAIN.map((a) => pays(a, forest)), pays('bengal', mountain), earns('red', total)],
  })

/** Every area with oil on the printed map, with what it pays in age 6. */
const OIL: Record<string, number> = { dacia: 3, alberta: 3, california: 2, alaska: 1, putorana: 1, georgia: 2, borneo: 2, srivijaya: 2, assyria: 3, persia: 2, arabia: 0, benin: 2, texas: 0, mexico: 5, venezuela: 2, appalacians: 3 }
const oilAt = (age: 6 | 7) =>
  production({
    id: age === 6 ? 'INC-11a' : 'INC-12a',
    title: `All the oil of the world in age ${age}`,
    covers: age === 6 ? ['INC-11'] : ['INC-12', 'INC-13'],
    red: { areas: ['rome', ...Object.keys(OIL)], age, units: Object.fromEntries([...['rome', ...Object.keys(OIL)].map((a) => [a, [['rifle', 1]]]), ['northSea', [['cruiser', 1]]], ['persianGulf', [['cruiser', 1]]]]) },
    say: age === 6 ? 'It is in age 6 and controls every area with oil, on land and at sea. None of the oil pays yet.' : 'The same areas in age 7: each pays 4 more.',
    checks: [...Object.entries(OIL).map(([a, n]) => pays(a, n + (age === 7 ? 4 : 0))), ...['northSea', 'persianGulf'].map((a) => pays(a, age === 7 ? 7 : 3)), earns('red', age === 7 ? 115 : 43)],
  })

const germany = (age: 4 | 5 | 6 | 7, n: number, why: string) =>
  production({ id: `INC-14${'abcd'[age - 4]}`, title: `The rulebook’s Germany in age ${age}`, covers: ['INC-14'], red: { areas: ['germany'], age, cities: { germany: 3 } }, say: why, checks: [earns('red', n)] })

export const cases: EffectCase[] = [
  // ------------------------------------------------------------ first of all
  production({
    id: 'INC-1a', title: 'Income of every area, on top of the savings', covers: ['INC-1', 'INC-2', 'INC-4'], red: { areas: ['rome', 'cisalpine', 'greece'], money: 10 },
    say: 'Rome pays 3 and 1 for its city, Cis-Alpine 3, Greece 2: 9 on top of the 10 it had saved. Then its 3 units cost 3.',
    checks: [pays('rome', 4), pays('cisalpine', 3), pays('greece', 2), earns('red', 9), hasMoney('red', 16), gainsMoney('blue', 0), gainsMoney('green', 0)],
  }),
  production({
    id: 'INC-3a', title: 'Never more than 199', covers: ['INC-3'], red: { areas: ['rome', 'cisalpine'], money: 195 },
    say: 'It had 195 and earns 7, but can’t have more than 199. Then its 2 units cost 2.', checks: [earns('red', 7), hasMoney('red', 197)],
  }),
  production({
    id: 'INC-5a', title: 'What a city adds', covers: ['INC-5'], red: { areas: ['rome', 'hungary', 'carthage', 'cisalpine', 'palestine'], age: 7, cities: { rome: 7, hungary: 5, carthage: 3, cisalpine: 1 } },
    say: 'Five fertile areas, with cities of 7, 5, 3, 1 and none.', checks: [pays('rome', 10), pays('hungary', 8), pays('carthage', 6), pays('cisalpine', 4), pays('palestine', 3), earns('red', 31)],
  }),
  production({
    id: 'INC-6a', title: 'Disorder pays nothing', covers: ['INC-6'], red: { areas: ['rome', 'georgia', 'egypt'], age: 7, cities: { georgia: 3, egypt: 5 }, disordered: ['georgia', 'egypt'] },
    say: 'Georgia, with oil and a city, and Egypt, with grain and a city, are in disorder: neither pays anything. Rome pays 4.', checks: [pays('georgia', 0), pays('egypt', 0), earns('red', 4)],
  }),
  production({
    id: 'INC-7a', title: 'A capital in disorder is still a capital', covers: ['INC-7'], red: { areas: ['rome', 'cisalpine', 'greece'], disordered: ['rome'] },
    say: 'Rome, its capital, is in disorder and pays nothing. The rest, 3 and 2, isn’t halved.', checks: [pays('rome', 0), earns('red', 5)],
  }),

  // ------------------------------------------------------------ grain and oil
  grainAt(4, 5, 2, 2, 84, 'Only fertile land gets the 2 for grain.'),
  grainAt(5, 5, 4, 4, 102, 'Now forests and mountains get it too.'),
  grainAt(6, 5, 5, 4, 110, 'The forests count as fertile now: 3 and 2 for the grain.'),
  grainAt(7, 5, 5, 4, 114, 'As in age 6; Mexico has oil besides.'),
  oilAt(6),
  oilAt(7),
  germany(4, 5, 'A forest, 2, and a city of 3. The grain doesn’t count before age 5.'),
  germany(5, 7, 'Now the grain adds 2.'),
  germany(6, 8, 'And the forest counts as fertile: 3, not 2.'),
  germany(7, 8, 'The same as in age 6.'),
  production({ id: 'INC-15a', title: 'The rulebook’s Egypt', covers: ['INC-15'], red: { areas: ['egypt'], age: 1 }, say: 'Fertile land 3, grain 2, a city of 1.', checks: [earns('red', 6)] }),
  production({ id: 'INC-15b', title: 'The rulebook’s Egypt in disorder', covers: ['INC-15', 'INC-6'], red: { areas: ['egypt'], age: 1, disordered: ['egypt'] }, say: 'Egypt is in disorder.', checks: [earns('red', 0)] }),
  production({
    id: 'INC-16a', title: 'Elephant areas and holy sites pay as any other land', covers: ['INC-16'], red: { areas: ['rome', 'siam', 'sahara', 'palestine', 'mecca'] },
    say: 'Siam and the Sahara have an elephant symbol, Palestine and Mecca are holy.', checks: [pays('siam', 2), pays('sahara', 0), pays('palestine', 3), pays('mecca', 0), earns('red', 9)],
  }),

  // ------------------------------------------------------------ terrain
  ...[1, 2, 3, 4, 5, 6, 7].map((age) =>
    production({
      id: `TER-1${'abcdefg'[age - 1]}`,
      title: `Every terrain in age ${age}`,
      covers: ['TER-1', age < 6 ? 'TER-2' : 'TER-3', 'TER-4', 'TER-5', 'TER-6', 'TER-7', 'TER-8'],
      red: { areas: ['rome', 'hungary', 'corsicaSardinia', 'burma', 'greece', 'khalka', 'lapland', 'getulia'], age },
      say: `It is in age ${age} and has one area of every terrain besides Rome${age < 6 ? '' : '; forest counts as fertile now'}.`,
      checks: [pays('hungary', 3), pays('corsicaSardinia', age < 6 ? 2 : 3), pays('burma', 2), pays('greece', 2), pays('khalka', 2), pays('lapland', 1), pays('getulia', 0), earns('red', age < 6 ? 16 : 17)],
    }),
  ),
  production({
    id: 'TER-9a', title: 'Seas and oceans pay too', covers: ['TER-9', 'TER-10'], red: { areas: ['rome'], age: 5, units: { rome: [['rifle', 1]], centralMediterranean: [['galley', 1]], indianOcean: [['shipOfTheLine', 1]] } },
    say: 'Rome pays 4, a Galley in the Central Mediterranean brings 3 and a Ship-of-the-line in the Indian Ocean 2.', checks: [pays('centralMediterranean', 3), pays('indianOcean', 2), earns('red', 9)],
  }),
  production({
    id: 'TER-11a', title: 'Five areas as the printed map has them', covers: ['TER-11'], red: { areas: ['rome', 'lowCountries', 'cyprus', 'kurileIs', 'cambodia', 'mindanao'], age: 3 },
    say: 'It holds the five areas whose terrain was wrong in the game before rules version 60.',
    checks: [terrainIs('lowCountries', 'forest'), pays('lowCountries', 2), terrainIs('cyprus', 'forest'), pays('cyprus', 2), terrainIs('kurileIs', 'forest'), pays('kurileIs', 2), terrainIs('cambodia', 'fertile'), pays('cambodia', 5), terrainIs('mindanao', 'mountain'), pays('mindanao', 2), earns('red', 17)],
  }),

  // ------------------------------------------------------------ doubled and halved
  production({
    id: 'INC-17a', title: 'A Populist on land', covers: ['INC-17'], red: { areas: ['egypt', 'rome'], age: 5, cities: { egypt: 3 }, leaders: { egypt: ['populist'] } },
    say: 'A Populist is in Egypt: 3 for the land, 2 for grain and 3 for the city, doubled. Rome pays its 3.', checks: [pays('egypt', 16), pays('rome', 3), earns('red', 19)],
  }),
  production({
    id: 'INC-18a', title: 'A Populist at sea', covers: ['INC-18'], red: { areas: ['rome'], units: { rome: [['spear', 1]], centralMediterranean: [['galley', 1]] }, leaders: { centralMediterranean: ['populist'] } },
    say: 'A Populist sails the Central Mediterranean: 3, doubled. Rome pays 4.', checks: [pays('centralMediterranean', 6), pays('rome', 4), earns('red', 10)],
  }),
  production({
    id: 'INC-19a', title: 'No capital: half', covers: ['INC-19', 'INC-20'], red: { areas: ['rome', 'cisalpine'] }, more: { edit: noCapital('red') },
    say: 'It has no capital. Rome pays 4 and Cis-Alpine 3: 7, halved 3½, rounded up to 4.', checks: [pays('rome', 4), pays('cisalpine', 3), earns('red', 4)],
  }),
  production({
    id: 'INC-19b', title: 'The same empire with a capital', covers: ['INC-19'], red: { areas: ['rome', 'cisalpine'] },
    say: 'Rome is its capital: all 7.', checks: [earns('red', 7)],
  }),
  production({
    id: 'INC-21a', title: 'Halved twice, rounded once', covers: ['INC-21'], red: { areas: ['rome', 'greece'], has: ['autocracy'], cities: { rome: 0 } }, more: { edit: noCapital('red') },
    say: 'No capital, and an Autocracy: 3 and 2 make 5, halved twice 1¼, rounded to 1. (Rounding after each half would give 2.)', checks: [earns('red', 1), gainsMoney('red', 1)],
  }),
  production({
    id: 'INC-22a', title: 'A temple halves its area (Deus Vult!)', covers: ['INC-22'], red: { areas: ['rome', 'cisalpine', 'greece'], has: ['pantheism'], temples: { rome: 'pantheism', cisalpine: 'pantheism' } }, more: { options: { deusVult: true } },
    say: 'Temples stand in Rome, 4, and Cis-Alpine, 3: half of each, 2 and 1½, and Greece’s 2. That is 5½, rounded up to 6 in the end.', checks: [pays('rome', 2), pays('cisalpine', 1.5), pays('greece', 2), earns('red', 6)],
  }),
  production({
    id: 'INC-23a', title: 'A temple without Deus Vult!', covers: ['INC-23'], red: { areas: ['rome', 'cisalpine'], has: ['pantheism'], temples: { rome: 'pantheism' } },
    say: 'The game is played without option 12.', checks: [pays('rome', 4), earns('red', 7)],
  }),
]
