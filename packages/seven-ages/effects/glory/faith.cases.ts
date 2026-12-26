// Glory from religion: the icon on the card, the holy sites and, with Deus
// Vult! (option 12), the temples.

import { check, endAction, flip, harvested, nextTurn, play, until, type EffectCase, type EmpireSpec } from '../kit.ts'
import { discardFaith } from '../faiths/parts.ts'
import { harvest, paid, position } from './parts.ts'

const deusVult = { options: { deusVult: true } }
const temple = 'temples of pantheism'

/** The rulebook's table (p.16): what the 1st, 2nd… of so many empires with a religion gain. */
const TABLE = [[2], [1, 1], [2, 1, 0], [2, 1, 1, 0], [2, 2, 1, 0, 0], [2, 2, 1, 1, 0, 0], [3, 2, 2, 1, 0, 0, 0], [3, 3, 2, 1, 1, 0, 0, 0], [4, 3, 2, 2, 1, 0, 0, 0, 0], [4, 3, 3, 2, 1, 1, 0, 0, 0, 0], [4, 3, 3, 2, 1, 1, 0, 0, 0, 0, 0]]

/** Eleven Pantheist empires, each with a temple in one fertile area, from the most income to the least: 3 and the city, half of it for the temple, doubled again by a Religious leader. */
const FAITHFUL: [seat: string, area: string, city: number, leader: boolean, card: number][] = [
  ['red', 'rome', 7, true, 163], ['blue', 'denmark', 6, true, 109], ['green', 'syria', 5, true, 68], ['orange', 'kenya', 4, true, 118],
  ['brown', 'senegal', 3, true, 42], ['grey', 'mysore', 2, true, 75], ['purple', 'ireland', 6, false, 90], ['pink', 'portugal', 5, false, 132],
  ['yellow', 'hungary', 4, false, 20], ['sky', 'cyprus', 3, false, 19], ['lime', 'zululand', 2, false, 26],
]

function table(n: number): EffectCase {
  const spec = ([seat, area, city, leader, card]: (typeof FAITHFUL)[number], i: number): EmpireSpec => ({ areas: [area], age: 7, card, cities: { [area]: city }, ...(i < n ? { has: ['pantheism'], temples: { [area]: 'pantheism' }, ...(leader ? { leaders: { [area]: ['religious'] } } : {}) } : {}), ...(i > 3 ? { owner: (['red', 'blue', 'green', 'orange'] as const)[i % 4] } : {}), money: seat === 'red' ? 21 : 20 })
  const [red, blue, green, orange, ...more] = FAITHFUL.map(spec)
  const others = Object.fromEntries(more.slice(0, Math.max(0, n - 4)).map((e, i) => [FAITHFUL[i + 4][0], e]))
  const pays = TABLE[n - 1]
  return harvest(`TPL-6${'abcdefghijk'[n - 1]}`, `Temples: ${n} empire${n === 1 ? '' : 's'} of one religion`, ['TPL-6'], { red, blue, green, orange, others: others as never, ...deusVult }, `${n === 1 ? 'Only Red is Pantheist' : `${n} empires are Pantheists, each with less income from its temple than the one before`}: ${pays.filter(Boolean).join(', ')} glory.`, ...pays.map((glory, i) => harvested(FAITHFUL[i][0], temple, glory)))
}

const value = (what: string, seat: string, n: number) => check(`${seat[0].toUpperCase() + seat.slice(1)}’s ${what} come to ${n}`, (s) => ((s.game.chronicle.findLast((x) => x.kind === 'harvest')?.data?.lines ?? []) as { empireId: string; what: string; value?: number }[]).find((l) => l.empireId === seat && l.what === what)?.value, n)

export const cases: EffectCase[] = [
  // ------------------------------------------------------------ the icon
  harvest('RLG-1a', 'Religion: the most areas, land and sea', ['RLG-1', 'RLG-2', 'RLG-4', 'RLG-5'], { red: { areas: ['england'], units: { theFaeroes: [['galley', 1]], northSea: [['galley', 1]] }, card: 144, has: ['pantheism'] }, blue: { areas: ['greece', 'mexico'], has: ['pantheism'] }, green: { areas: ['honshu', 'korea', 'mtFuji', 'manchuria'], has: ['judaism'] } }, 'Red has one land area and two seas, 3 in all; Blue, a Pantheist too, 2. Green has 4, but isn’t a Pantheist.', ...paid('pantheism', { red: 2 })),
  harvest('RLG-5a', 'Religion: others of the faith stand in the way', ['RLG-5'], { red: { areas: ['gaul'], card: 144, has: ['pantheism'] }, blue: { areas: ['greece', 'mexico'], has: ['pantheism'] } }, 'Blue’s card has no glory for religion, but Blue is a Pantheist with 2 areas against Red’s 1.', ...paid('pantheism', { red: 1, blue: 0 })),
  harvest('RLG-3a', 'Religion: no desert, tundra or disorder', ['RLG-3'], { red: { areas: ['gaul', 'arabia', 'lapland', 'poland'], disordered: ['poland'], card: 144, has: ['pantheism'] }, blue: { areas: ['greece', 'mexico'], has: ['pantheism'] } }, 'Of Red’s four areas Arabia is desert, Lapland tundra, and Poland in disorder: 1 against Blue’s 2.', ...paid('pantheism', { red: 1 })),
  harvest('RLG-6a', 'Religion: only the one on the icon', ['RLG-6'], { red: { areas: ['gaul', 'poland'], card: 144, has: ['judaism'] } }, 'Red’s card pays for Pantheism, and Red is Jewish.', ...paid('pantheism', { red: 0 }), ...paid('judaism', { red: 0 })),
  harvest('RLG-7a', 'Religion: a Religious leader in the country', ['RLG-7'], { red: { areas: ['gaul', 'poland'], card: 144, has: ['pantheism'], leaders: { poland: ['religious'] } }, blue: { areas: ['greece', 'mexico', 'cuba'], has: ['pantheism'] } }, 'Two areas and a Religious leader make 3, as many as Blue has, and Red is First player.', value('pantheism', 'red', 3), ...paid('pantheism', { red: 2 })),
  harvest('RLG-8a', 'Religion: a Religious leader in a city', ['RLG-8'], { red: { areas: ['gaul', 'poland'], card: 144, has: ['pantheism'], cities: { poland: 3 }, leaders: { poland: ['religious'] } }, blue: { areas: ['greece', 'mexico', 'cuba', 'florida', 'yucatan'], has: ['pantheism'] } }, 'Two areas, 1 for the leader and 3 for their city: 6, against Blue’s 5.', value('pantheism', 'red', 6), ...paid('pantheism', { red: 2 })),
  harvest('RLG-9a', 'Religion: two Religious leaders together', ['RLG-9'], { red: { areas: ['gaul', 'poland'], card: 144, has: ['pantheism'], cities: { poland: 3 }, leaders: { poland: ['religious', 'religious'] } } }, 'Only one of the two works in Poland: 2 areas, 1 and 3.', value('pantheism', 'red', 6)),
  harvest('RLG-10a', 'Religion: two religions, two icons', ['RLG-10'], { red: { areas: ['gaul'], card: 25, has: ['buddhism', 'hinduism'] } }, 'Red’s card has 2 for Hinduism and 1 for Buddhism. It has both religions, Buddhism first, and nobody else has either.', ...paid('hinduism', { red: 2 }), ...paid('buddhism', { red: 1 })),
  // ------------------------------------------------------------ holy sites
  harvest('SIT-1a', 'Holy sites: Christian Rome and Palestine', ['SIT-1', 'SIT-2'], { red: { areas: ['rome', 'palestine'], card: 12, has: ['christianity'] } }, 'The rulebook’s example: Rome’s card has no glory for religion, but it is Christian and controls Palestine.', ...paid('religious sites of christianity', { red: 1 })),
  harvest('SIT-3a', 'Holy sites: not in disorder', ['SIT-3'], { red: { areas: ['rome', 'palestine'], disordered: ['palestine'], card: 12, has: ['christianity'] } }, 'Palestine is in disorder.', ...paid('religious sites of christianity', { red: 0 })),
  harvest('SIT-4a', 'Holy sites: only those of its religion', ['SIT-4'], { red: { areas: ['rome', 'palestine'], card: 12, has: ['islam'] }, blue: { areas: ['greece', 'mecca'], has: ['islam'] } }, 'Palestine is holy to Christians and Jews, not to Muslims. Blue has Mecca, desert or not.', ...paid('religious sites of islam', { red: 0, blue: 1 })),
  harvest('SIT-5a', 'Holy sites: only the dominant religion’s', ['SIT-5'], { red: { areas: ['gaul', 'palestine', 'mecca'], card: 139, has: ['christianity', 'islam'] } }, 'Red has Christianity first and Islam second. It holds a holy site of each.', ...paid('religious sites of christianity', { red: 1 }), ...paid('religious sites of islam', { red: 0 })),
  harvest('SIT-6a', 'Holy sites: both religions’ without the artefact effects', ['SIT-6'], { red: { areas: ['gaul', 'palestine', 'mecca'], card: 139, has: ['christianity', 'islam'] }, options: { artefactEffects: false } }, 'The same without option 16: there is no dominant religion.', ...paid('religious sites of christianity', { red: 1 }), ...paid('religious sites of islam', { red: 1 })),
  harvest('SIT-7a', 'Holy sites with Deus Vult!, without a temple', ['SIT-7'], { red: { areas: ['rome', 'palestine'], card: 12, has: ['christianity'] }, ...deusVult }, 'Red has no temple anywhere: nothing for temples, 1 for the holy site.', ...paid('temples of christianity', { red: 0 }), ...paid('religious sites of christianity', { red: 1 })),
  harvest('SIT-8a', 'Holy sites: every one, for everyone', ['SIT-8'], { red: { areas: ['deccan', 'thracia'], has: ['buddhism'], onMap: { thracia: ['greatTemple'] } }, blue: { areas: ['greece', 'palestine'], has: ['judaism'] }, green: { areas: ['honshu'], has: ['buddhism'] } }, 'The Deccan is holy to Buddhists, and Red’s Great Temple makes Thrace so too: 2. Blue still gets 1 for Palestine.', ...paid('religious sites of buddhism', { red: 2 }), ...paid('religious sites of judaism', { blue: 1 })),
  // ------------------------------------------------------------ temples
  harvest('TPL-1a', 'Temples: the income of their areas', ['TPL-1', 'TPL-2', 'TPL-3'], { red: { areas: ['ukraine', 'rome', 'sicily'], age: 7, cities: { ukraine: 7, rome: 7, sicily: 7 }, has: ['islam', 'pantheism'], temples: { ukraine: 'islam', sicily: 'pantheism' } }, blue: { areas: ['greece'], age: 7 }, ...deusVult }, 'The rulebook’s example: the Ukraine earns 3, 2 for its grain and 7 for its city, 12, and half of that with a mosque: 6. Rome has no temple and Sicily one of another religion.', value('temples of islam', 'red', 6), value(temple, 'red', 5)),
  harvest('TPL-4a', 'Temples: not in disorder', ['TPL-4', 'TPL-8'], { red: { areas: ['rome', 'sicily'], cities: { rome: 3 }, disordered: ['rome'], has: ['pantheism'], temples: { rome: 'pantheism' } }, blue: { areas: ['greece', 'thracia'], has: ['pantheism'], temples: { thracia: 'pantheism' } }, green: { areas: ['honshu'], has: ['pantheism'], temples: { honshu: 'pantheism' } }, ...deusVult }, 'Red’s only temple is in disorder. Three empires share the glory, so the first gets 2 and the second 1; Red counts as one of them, but gets nothing.', value(temple, 'red', 0), ...paid(temple, { red: 0, blue: 1, green: 2 })),
  harvest('TPL-5a', 'Temples: a Religious leader doubles the value', ['TPL-5', 'TPL-9'], { red: { areas: ['rome'], cities: { rome: 1 }, has: ['pantheism'], temples: { rome: 'pantheism' }, leaders: { rome: ['religious'] } }, blue: { areas: ['sicily'], cities: { sicily: 3 }, has: ['pantheism'], temples: { sicily: 'pantheism' } }, green: { areas: ['honshu'], has: ['pantheism'] }, ...deusVult }, 'Rome earns 3 and 1, half of it 2, and the leader makes it 4. Sicily earns 3 and 3: 3. Neither card has glory for religion.', value(temple, 'red', 4), value(temple, 'blue', 3), ...paid(temple, { red: 2, blue: 1 })),
  ...TABLE.map((_, i) => table(i + 1)),
  harvest('TPL-7a', 'Temples: glory from both religions', ['TPL-7'], { red: { areas: ['rome', 'gaul'], has: ['christianity', 'pantheism'], temples: { rome: 'christianity', gaul: 'pantheism' } }, ...deusVult }, 'Red has a temple of each of its religions, and nobody else has either: 2 for each.', ...paid('temples of christianity', { red: 2 }), ...paid(temple, { red: 2 })),
  harvest('TPL-10a', 'Temples and the icon on the card', ['TPL-10'], { red: { areas: ['rome'], card: 24, has: ['islam'], temples: { rome: 'islam' }, cities: { rome: 3 } }, blue: { areas: ['egypt'], card: 69, has: ['islam'], temples: { egypt: 'islam' } }, green: { areas: ['denmark'], card: 21, has: ['islam'], temples: { denmark: 'islam' } }, orange: { areas: ['poland', 'gaul', 'alps', 'baltic', 'muscovy'], has: ['islam'], temples: { poland: 'islam' } }, ...deusVult }, 'The rulebook’s example: Umayyads (Red), Fatimids (Blue), Franks (Green) and another empire, in this order. The temples pay 2, 1, 1 and 0. The Umayyads’ card has 3 for Islam and the Fatimids’ 2, by the temples too, not by areas: 3 and 1 more.', ...paid('temples of islam', { red: 2, blue: 1, green: 1, orange: 0 }), ...paid('islam', { red: 3, blue: 1, green: 0, orange: 0 })),
  harvest('TPL-11a', 'Temples: a tie', ['TPL-11'], { red: { areas: ['rome'], has: ['pantheism'], temples: { rome: 'pantheism' } }, blue: { areas: ['denmark'], has: ['pantheism'], temples: { denmark: 'pantheism' }, leaders: { denmark: ['philosopher'] } }, green: { areas: ['syria'], has: ['pantheism'] }, ...deusVult }, 'Both temples are worth 2. Blue has a Philosopher: 2 for Blue, and 1 for Red.', ...paid(temple, { blue: 2, red: 1 })),
  {
    id: 'TPL-12a',
    title: 'Temples of a religion given up',
    covers: ['TPL-12'],
    start: () => position({ red: { areas: ['rome', 'gaul'], has: ['pantheism'], temples: { gaul: 'pantheism' }, leaders: { gaul: ['religious'] } }, blue: { areas: ['denmark'], has: ['pantheism'], temples: { denmark: 'pantheism' } }, markers: [['red', 'civilise'], ['green', 'civilise']], ...deusVult }),
    script: [
      play('Red civilises. Its temple in Gaul is worth more than Blue’s in Denmark.', flip('red', 'civilise')),
      play('It gives Pantheism up. Its Religious leader keeps Gaul calm, and the temple stays.', discardFaith('red', 'pantheism'), check('Gaul still has its temple', (s) => s.game.areas.gaul.temple?.religion, 'pantheism')),
      play('Red is done.', endAction('red')),
      until('The turn is played to its Harvest. Blue is the only Pantheist now: 2 for it, and nothing for Red’s temple.', nextTurn, ...paid(temple, { red: 0, blue: 2 })),
    ],
  },
]
