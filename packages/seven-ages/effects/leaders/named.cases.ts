// Each card's named leaders, promoted in the age the card gives. What the types
// they have do is in ./types.cases.ts. Which types a leader has comes from
// their counter, as this table has it: the cards don't say. Lincoln's, Whitlam's and Zelensky's come from Lior.

import type { LeaderType } from '../../src/types.ts'
import { check, cityIs, flip, play, refuse, type EffectCase } from '../kit.ts'
import { alone, empire, home, nameOf } from '../specials/parts.ts'
import { builds, leaderAt, promote } from './parts.ts'

const TYPES: Record<string, LeaderType> = { Ad: 'administrator', Ar: 'artist', Bu: 'builder', Ex: 'explorer', Ph: 'philosopher', Po: 'populist', Re: 'religious', Sc: 'scientist', St: 'strategist', Ta: 'tactician' }

/** By card, in the card's order: name, age and types. `any`: every age. */
const NAMED: [card: number, leaders: [name: string, age: number | 'any', types: string][]][] = [
  [1, [['Tuthmosis III', 1, 'Bu St'], ['Cleopatra', 2, 'Ad Po']]],
  [2, [['Gilgamesh', 1, 'Ex Re']]],
  [5, [['Aristotle', 2, 'Ph Sc'], ['Homer', 2, 'Ar'], ['Pythagoras', 2, 'Sc']]],
  [6, [['Ashurbanipal', 2, 'Ad Ar St']]],
  [7, [['Buddha', 2, 'Ph Re']]],
  [10, [['Itzcoatl', 4, 'Ad Bu']]],
  [11, [['Pachacuti', 4, 'Ad Bu']]],
  [12, [['Caesar', 2, 'Po St Ta'], ['Jesus', 2, 'Ph Re']]],
  [13, [['Zoroaster', 2, 'Re'], ['Cyrus', 2, 'St']]],
  [14, [['Boudica', 2, 'Ta']]],
  [15, [['Alexander', 2, 'Bu St Ta']]],
  [17, [['Asoka', 2, 'Ad Ta']]],
  [20, [['Alaric', 2, 'St']]],
  [21, [['Charlemagne', 3, 'Ad St']]],
  [22, [['Tokugawa', 4, 'Ad Ta'], ['Hokusai', 5, 'Ar']]],
  [23, [['Alfred', 3, 'Ad Ta']]],
  [24, [['Muhammad', 3, 'Ph Re']]],
  [25, [['Indravarman', 3, 'Bu']]],
  [28, [['Gustavus', 4, 'Ad Ta'], ['Charles XII', 5, 'St'], ['Linnaeus', 5, 'Sc']]],
  [29, [['Mao', 7, 'Po St']]],
  [30, [['Eriksson', 3, 'Ex'], ['Ragnar', 3, 'Ta']]],
  [31, [['Musa', 4, 'Re']]],
  [32, [['Jeanne', 4, 'Po Ta'], ['Napoleon', 5, 'Ad Po St Ta'], ['Voltaire', 5, 'Ar Ph'], ['Curie', 6, 'Sc']]],
  [33, [['Luther', 4, 'Re'], ['Beethoven', 5, 'Ar'], ['Frederick', 5, 'St Ta'], ['Einstein', 6, 'Sc'], ['Marx', 6, 'Ph']]],
  [34, [['Peter', 5, 'Ad Bu'], ['Catherine', 5, 'Bu Po'], ['Tolstoy', 6, 'Ar']]],
  [35, [['Columbus', 4, 'Ex'], ['Magellan', 4, 'Ex'], ['Picasso', 6, 'Ar']]],
  [36, [['William', 3, 'Ad']]],
  [37, [['Elizabeth', 4, 'Ad St'], ['Shakespeare', 4, 'Ar'], ['Newton', 5, 'Sc'], ['Darwin', 6, 'Sc']]],
  [38, [['Nurhaci', 4, 'Ta'], ['Cixi', 6, 'Ad Po']]],
  [39, [['Casimir', 4, 'Ad Ta'], ['Copernicus', 4, 'Sc']]],
  [40, [['Henry', 4, 'Ad Ex'], ['Da Gama', 4, 'Ex']]],
  [41, [['Genghis', 3, 'St Ta'], ['Kublai', 3, 'Ad St']]],
  [43, [['Polo', 3, 'Ex'], ['Galileo', 4, 'Sc']]],
  [44, [['da Vinci', 4, 'Ar Sc'], ['Michelangelo', 4, 'Ar']]],
  [45, [['Selassie', 7, 'Po Re']]],
  [46, [['Charles V', 4, 'Ad'], ['Mozart', 5, 'Ar']]],
  [47, [['Suleiman', 4, 'Ad Bu St']]],
  [48, [['Akbar', 4, 'Ad Bu']]],
  [49, [['Rembrandt', 4, 'Ar']]],
  [50, [['Jefferson', 5, 'Ph Po'], ['Lincoln', 6, 'Ad St'], ['Edison', 6, 'Sc'], ['Roosevelt', 7, 'Ad Po']]],
  [51, [['Shaka', 6, 'Ta']]],
  [53, [['Gaiseric', 3, 'Ta']]],
  [54, [['Justinian', 3, 'Ad Bu']]],
  [56, [['Archimedes', 2, 'Sc']]],
  [68, [['Attila', 2, 'St']]],
  [71, [['Sejong', 4, 'Ad']]],
  [74, [['the Bruce', 4, 'Ta']]],
  [75, [['Sitting Bull', 6, 'Ta']]],
  [77, [['Rama V', 6, 'Ad']]],
  [78, [['Whitlam', 7, 'Bu']]],
  [80, [['Mahdi', 6, 'Po Re']]],
  [84, [['Ho', 7, 'Po']]],
  [86, [['Nader Shah', 5, 'St Ta']]],
  [87, [['Joyce', 7, 'Ar']]],
  [89, [['Il Papa', 'any', 'Re']]],
  [91, [['Zelensky', 7, 'Ad Ta']]],
  [92, [['Hannibal', 2, 'St Ta']]],
  [93, [['Omar K', 3, 'Ar Sc'], ['Rumi', 3, 'Ar Ph']]],
  [97, [['Zena', 1, 'Ph Ta']]],
  [98, [['Blackbeard', 5, 'Po Ta']]],
  [100, [['Shi', 2, 'Ad Bu']]],
  [101, [['Cai Lun', 2, 'Sc']]],
  [102, [['Du Fu', 3, 'Ar']]],
  [103, [['Chu Hsi', 3, 'Ar Ph Re']]],
  [104, [['Yong Le', 4, 'Ad Bu'], ['Cheng Ho', 4, 'Ex']]],
  [105, [['Alhazen', 3, 'Sc'], ['Saladin', 3, 'Ad St Ta']]],
  [107, [['Hammurabi', 1, 'Ad Ta'], ['Nebuchadnezzar', 2, 'Bu Ta']]],
  [108, [['Confucius', 2, 'Ad Ph Re'], ['Sun Tzu', 2, 'Ph St']]],
  [112, [['Cleomenes', 2, 'Ta']]],
  [115, [['Modu', 2, 'Ta']]],
  [116, [['Spartacus', 2, 'Ta'], ['Orpheus', 2, 'Ar']]],
  [117, [['Tomyris', 2, 'St Ta']]],
  [121, [['Sargon', 1, 'St Ta']]],
  [122, [['Hiawatha', 4, 'Po']]],
  [124, [['Theodoric', 2, 'Po Ta'], ['Theodoric', 3, 'Po Ta']]],
  [125, [['Alaric', 2, 'St']]],
  [126, [['Timur', 4, 'Ad St']]],
  [127, [['Subutai', 3, 'St Ta']]],
  [131, [['Baibars', 3, 'St Ta']]],
  [133, [['Kemal', 7, 'Ad Ta']]],
  [134, [['Stalin', 7, 'Ad Po']]],
  [137, [['Zapata', 6, 'Ta'], ['Kahlo', 7, 'Ar']]],
  [140, [['Adern', 7, 'Ad Po']]],
  [141, [['Suharto', 7, 'Po']]],
  [143, [['Mandela', 7, 'Po']]],
  [144, [['Goliath', 2, 'Ta']]],
  [145, [['Moses', 1, 'Re'], ['David', 2, 'Ta']]],
  [146, [['Bohemond', 3, 'St Ta']]],
  [148, [['Dalai Lama', 'any', 'Re']]],
  [149, [['Ben-Gurion', 7, 'Ad']]],
  [150, [['Lao Tzu', 2, 'Ph']]],
  [151, [['Gandhi', 7, 'Ph Po']]],
  [156, [['Isabella', 4, 'Ta']]],
  [158, [['Croesus', 2, 'Ad Po']]],
  [159, [['Nevsky', 3, 'Po']]],
]

const words = (types: string) => types.split(' ').filter(Boolean).map((t) => TYPES[t])
const list = (types: LeaderType[]) => types.map((t) => `${/^[ae]/.test(t) ? 'an' : 'a'} ${t === 'religious' ? 'Religious leader' : t[0].toUpperCase() + t.slice(1)}`).join(types.length > 2 ? ', ' : ' and ')

export const cases: EffectCase[] = [
  ...NAMED.flatMap(([no, leaders]) =>
    leaders.map(([name, when, types], i): EffectCase => {
      const age = when === 'any' ? 4 : when
      return {
        id: `N${no}-${i + 1}a`,
        title: `${nameOf(no)}: ${name}`,
        covers: [`N${no}-${i + 1}`],
        start: () => alone(empire(no, { age, areas: [home(no)] }), { markers: [['red', 'civilise']] }),
        script: [
          play(`Red, the ${nameOf(no)}, in age ${age}, civilises.`, flip('red', 'civilise')),
          play(`It promotes ${name}: ${list(words(types))}.`, promote(name, home(no)), leaderAt(name, home(no)), check(`${name}’s types`, (s) => Object.values(s.game.leaders).find((l) => l.name === name)!.types, words(types))),
        ],
      }
    })),
  {
    id: 'N15-2a',
    title: 'Macedonians: Alexander builds his city next door',
    covers: ['N15-2'],
    start: () => alone(empire(15, { areas: ['epirus', 'thracia', 'dacia'], age: 2, cities: { epirus: 1 } }), { markers: [['red', 'civilise']] }),
    script: [
      play('Red, the Macedonians, civilises.', flip('red', 'civilise')),
      play('It promotes Alexander in Epirus.', promote('Alexander', 'epirus')),
      refuse('He can’t raise a fort in Thracia, next to Epirus.', builds('thracia', 'fort'), /No unused Builder/),
      refuse('Nor build a city in Asia Minor, not Red’s.', builds('asiaMinor', 'city'), /./),
      play('But he can build his city in Thracia.', builds('thracia', 'city'), cityIs('thracia', 1)),
      refuse('He has built: not in Epirus too.', builds('epirus', 'city'), /No unused Builder/),
    ],
  },
]
