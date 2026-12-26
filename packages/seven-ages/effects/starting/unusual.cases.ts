// The cards whose start is more than a number, a sum and a list: another
// set-up number on an empty map, starting level with another empire, its money
// and its areas, named leaders with a condition, and start areas the card only
// describes.

import { check, empireOf, placeName, play, refuse, type EffectCase, type EmpireSpec } from '../kit.ts'
import { nameOf } from './cards.ts'
import { before, leader, levelIs, moneyIs, nobody, start, startsIn, TOP, turnOver } from './parts.ts'

/** "-2 or Goths": the card started level with that empire instead of by its number. */
function beside(no: number, k: number, letter: string, other: number, age: number, level: number, at: string, number: number): EffectCase {
  const position = () => before({ cards: [no], top: TOP[age], at: [at], blue: { card: other, level }, green: { level: TOP[age] } })
  return {
    id: `S${no}-${k}${letter}`,
    title: `${nameOf(no)}: level with the ${nameOf(other)}`,
    covers: [`S${no}-${k}`],
    start: position,
    script: [turnOver, play(`Blue’s ${nameOf(other)} are at level ${level}. By their set-up number the ${nameOf(no)} would start at level ${TOP[age] + number}; Red chooses to start level with the ${nameOf(other)}.`, start(no, { beside: 'blue' }), levelIs('red', level, `level with the ${nameOf(other)}`))],
  }
}

interface Taking {
  id: string
  title: string
  no: number
  top: number
  blue: Partial<EmpireSpec>
  green?: Partial<EmpireSpec>
  /** Where it starts, picked or not. */
  at: string[]
  picks: boolean
  say: string
  /** Choices the card doesn't leave. */
  not?: [say: string, starts: string[]][]
}

/** A card that starts in areas of another empire. */
const taking = (o: Taking): EffectCase => ({
  id: o.id,
  title: `${nameOf(o.no)}: ${o.title}`,
  covers: [o.id.slice(0, -1)],
  start: () => before({ cards: [o.no], top: o.top, at: o.at, blue: o.blue, green: o.green }),
  script: [turnOver, ...(o.not ?? []).map(([say, starts]) => refuse(say, start(o.no, { starts }), /isn't a start area/)), play(o.say, start(o.no, o.picks ? { starts: o.at } : {}), startsIn(...o.at))],
})

/** A card that describes its start area: a place that doesn't fit is refused. */
const notThere = (id: string, no: number, age: number, title: string, say: string, starts: string[], blue: Partial<EmpireSpec> = {}): EffectCase => ({
  id,
  title: `${nameOf(no)}: ${title}`,
  covers: [id.slice(0, -1)],
  start: () => before({ cards: [no], top: TOP[age], blue }),
  script: [turnOver, refuse(say, start(no, { starts }), /isn't a start area|No area fits/)],
})

const leads = (id: string, no: number, top: number, at: string, names: [string, string][], blue: Partial<EmpireSpec> = {}): EffectCase[] =>
  names.map(([name, say], i) => ({
    id: `${id}${'ab'[i]}`,
    title: `${nameOf(no)}: ${name} at the start`,
    covers: [id],
    start: () => before({ cards: [no], top, at: [at], blue }),
    script: [turnOver, play(`Red starts the ${nameOf(no)}.`, start(no, no === 116 ? { starts: [at] } : {})), play(say, leader(name, at), check(`${name} is in ${placeName(at)}`, (s) => Object.values(s.game.leaders).filter((l) => l.empireId === empireOf(s.game, 'red').id).map((l) => [l.name, l.area]), [[name, at]]))],
  }))

export const cases: EffectCase[] = [
  {
    id: 'S1-7a',
    title: 'Pharaonic Egyptians: the first empire on the map',
    covers: ['S1-7', 'EMP-5', 'EMP-6'],
    start: () => before({ cards: [1], top: 1, at: ['egypt'], edit: nobody }),
    script: [turnOver, play('There are no empires on the map. Red starts the Egyptians: age 1, 1 level ahead of its first space.', start(1), levelIs('red', 2, 'the rulebook’s own example'))],
  },
  ...leads('S20-7', 20, 14, 'baltic', [['Alaric', 'Alaric leads the Goths.']]),
  {
    id: 'S20-8a',
    title: 'Goths: Alaric belongs to the Visigoths while they are in play',
    covers: ['S20-8'],
    start: () => before({ cards: [20], top: 14, at: ['baltic'], blue: { card: 125 } }),
    script: [turnOver, play('Red starts the Goths. Blue plays the Visigoths.', start(20)), refuse('So Alaric isn’t the Goths’ to have.', leader('Alaric', 'baltic'), /belongs to the/)],
  },
  taking({ id: 'S32-7a', title: 'in the Franks’ areas instead', no: 32, top: 28, blue: { card: 21, areas: ['castile', 'normandy', 'gascony', 'alps'] }, at: ['normandy', 'gascony'], picks: true, say: 'The Franks hold Normandy and Gascony next to it. The French start in both.', not: [['Not in the Frank area farther off.', ['normandy', 'gascony', 'alps']], ['Nor in only one of them.', ['normandy']], ['Nor in Burgundy as well: it is one or the other.', ['burgundy', 'normandy', 'gascony']]] }),
  taking({ id: 'S32-7b', title: 'or still in Burgundy', no: 32, top: 28, blue: { card: 21, areas: ['castile', 'normandy', 'gascony'] }, at: ['burgundy'], picks: true, say: 'With the Franks in and next to Normandy, the French may still choose Burgundy.' }),
  taking({ id: 'S33-7a', title: 'in the Franks’ areas instead', no: 33, top: 28, blue: { card: 21, areas: ['castile', 'germany', 'poland', 'gaul'] }, at: ['germany', 'poland'], picks: true, say: 'The Franks hold Germany and Poland next to it. The Germans start in both.', not: [['Not in the Frank area farther off.', ['germany', 'poland', 'gaul']], ['Nor in Black Forest as well.', ['blackForest', 'germany', 'poland']]] }),
  taking({ id: 'S54-7a', title: 'also in every coastal area the old empires hold on the Eastern Mediterranean', no: 54, top: 20, blue: { card: 5, areas: ['epirus', 'greece', 'crete'] }, green: { card: 12, areas: ['rome', 'cyrenaica'] }, at: ['thracia', 'greece', 'crete', 'cyrenaica'], picks: false, say: 'The Hellenes hold Greece, Crete and Epirus, the Romans Cyrenaica and Rome. The Byzantines start in Thracia, Greece, Crete and Cyrenaica, which lie on the Eastern Mediterranean, and not in Epirus or Rome.' }),
  beside(54, 8, 'a', 12, 3, 16, 'thracia', -2),
  beside(54, 8, 'b', 5, 3, 16, 'thracia', -2),
  beside(54, 8, 'c', 15, 3, 16, 'thracia', -2),
  {
    id: 'S54-9a',
    title: 'Byzantines: half the money of the old empires',
    covers: ['S54-9'],
    start: () => before({ cards: [54], top: 20, at: ['thracia'], blue: { card: 5, money: 13 }, green: { card: 12, money: 20 } }),
    script: [turnOver, play('The Hellenes have 13 money, the Romans 20. The Byzantines take half of each: 7 and 10, half a coin counting up.', start(54), moneyIs('red', 27, '10 of its own, 7 and 10'), moneyIs('blue', 6), moneyIs('green', 10))],
  },
  beside(69, 7, 'a', 24, 3, 16, 'mauretania', -2),
  beside(70, 7, 'a', 30, 4, 23, 'norway', -4),
  ...([34, 26, 134] as const).map((other, i) => beside(91, 7, 'abc'[i], other, 5, 30, 'ukraine', -3)),
  taking({ id: 'S105-7a', title: 'also in one Umayyad area next to Parthia', no: 105, top: 20, blue: { card: 24, areas: ['syria', 'persia', 'alamut'] }, at: ['parthia', 'persia'], picks: true, say: 'The Umayyads hold Persia, Alamut and Syria. The Abbasid start in Parthia and Persia.', not: [['One area, not two.', ['parthia', 'persia', 'alamut']], ['It must be next to Parthia.', ['parthia', 'syria']], ['Parthia alone isn’t enough while there is one.', ['parthia']]] }),
  taking({ id: 'S105-8a', title: 'in Parthia alone', no: 105, top: 20, blue: { card: 24, areas: ['syria'] }, at: ['parthia'], picks: false, say: 'The Umayyads hold nothing next to Parthia. The Abbasid start in Parthia alone.' }),
  ...leads('S116-7', 116, 12, 'thracia', [['Orpheus', 'Orpheus, an Artist, leads the Thracians.'], ['Spartacus', 'Or Spartacus, a Tactician.']]),
  beside(121, 7, 'a', 2, 1, 5, 'assyria', -2),
  beside(124, 7, 'a', 20, 2, 8, 'alps', -2),
  taking({ id: 'S124-8a', title: 'also in one Goth area next to the Alps', no: 124, top: 12, blue: { card: 20, areas: ['baltic', 'cisalpine', 'gaul'] }, at: ['alps', 'gaul'], picks: true, say: 'The Goths hold Cisalpine, Gaul and the Baltic. The Ostrogoths start in the Alps and Gaul.', not: [['One area, not two.', ['alps', 'cisalpine', 'gaul']], ['It must be next to the Alps.', ['alps', 'baltic']]] }),
  taking({ id: 'S124-9a', title: 'in the Alps alone', no: 124, top: 12, blue: { card: 20, areas: ['baltic'] }, at: ['alps'], picks: false, say: 'The Goths hold nothing next to the Alps. The Ostrogoths start in the Alps alone.' }),
  ...leads('S124-10', 124, 12, 'alps', [['Theodoric', 'Theodoric leads them in age 2.']], { card: 20 }),
  ...leads('S124-10', 124, 20, 'alps', [['Theodoric', 'Theodoric leads them in age 3 too.']]).map((c) => ({ ...c, id: 'S124-10b' })),
  beside(125, 7, 'a', 20, 2, 8, 'dacia', -2),
  beside(127, 7, 'a', 41, 3, 15, 'volga', -3),
  {
    id: 'S134-7a',
    title: 'Soviet Union: all the Russians’ money',
    covers: ['S134-7'],
    start: () => before({ cards: [134], top: 48, at: ['muscovy'], blue: { card: 34, money: 17 } }),
    script: [turnOver, play('The Russians have 17 money. The Soviet Union takes all of it.', start(134), moneyIs('red', 37, '20 of its own and 17'), moneyIs('blue', 0))],
  },
  taking({ id: 'S134-8a', title: 'also in all Russian areas in disorder', no: 134, top: 48, blue: { card: 34, areas: ['novgorod', 'gorky', 'komi', 'ukraine'], disordered: ['gorky', 'ukraine'] }, at: ['muscovy', 'gorky', 'ukraine'], picks: false, say: 'The Russians hold Novgorod and Komi in good order, Gorky and Ukraine in disorder. The Soviet Union starts in Muscovy, Gorky and Ukraine.' }),

  notThere('S7-7a', 7, 1, 'not outside the steppe', 'Honan isn’t steppe.', ['honan']),
  notThere('S19-7a', 19, 2, 'not outside the steppe', 'Honan isn’t steppe.', ['honan']),
  notThere('S68-7a', 68, 2, 'not outside the steppe', 'Honan isn’t steppe.', ['honan']),
  notThere('S29-7a', 29, 6, 'not outside China', 'Honshu isn’t in China.', ['honshu']),
  notThere('S50-7a', 50, 6, 'not outside North America', 'Peru isn’t in North America.', ['peru']),
  notThere('S88-7a', 88, 3, 'not outside the tundra', 'The Badlands aren’t tundra.', ['badlands']),
  notThere('S98-7a', 98, 3, 'not far from everyone', 'Cuba is far from any empire that may build ships.', ['cuba'], { areas: ['greece'] }),
  notThere('S98-8a', 98, 3, 'not where someone is', 'Crete is Blue’s.', ['crete'], { areas: ['greece', 'crete'] }),
  notThere('S98-9a', 98, 3, 'not inland', 'Austria has no coast.', ['austria'], { areas: ['greece'] }),
  notThere('S99-7a', 99, 5, 'not under a leader', 'A leader is in Cuba.', ['cuba'], { areas: ['rome', 'cuba'], disordered: ['cuba'], leaders: { cuba: ['builder'] } }),
  notThere('S99-8a', 99, 5, 'not where there is order', 'Cuba is in good order.', ['cuba'], { areas: ['rome', 'cuba'] }),
  notThere('S99-9a', 99, 5, 'not on the capital’s own continent', 'Sicily is in Europe, as Rome is.', ['sicily'], { areas: ['rome', 'sicily'], disordered: ['sicily'] }),
  notThere('S144-7a', 144, 1, 'not on another coast', 'Rome isn’t on the Eastern Mediterranean.', ['rome']),
  notThere('S146-7a', 146, 3, 'not on another coast', 'Rome isn’t on the Eastern Mediterranean.', ['rome']),
  notThere('S146-8a', 146, 3, 'not under a leader', 'A leader is in Syria.', ['syria'], { areas: ['arabia', 'syria'], leaders: { syria: ['strategist'] } }),
  taking({ id: 'S151-7a', title: 'in two areas next to each other', no: 151, top: 48, blue: {}, at: ['sind', 'maharashtra'], picks: true, say: 'India starts in Sind and Maharashtra.', not: [['Rome and Sind don’t touch.', ['rome', 'sind']], ['Two areas, not three.', ['sind', 'maharashtra', 'deccan']]] }),
  notThere('S151-8a', 151, 7, 'not in a capital', 'Sind is Blue’s capital.', ['sind'], { areas: ['sind'] }),
  notThere('S151-9a', 151, 7, 'not under a leader', 'A leader is in Sind.', ['sind'], { areas: ['rome', 'sind'], leaders: { sind: ['strategist'] } }),
  taking({ id: 'S162-7a', title: 'in all of them', no: 162, top: 28, blue: { card: 5, areas: ['rome', 'sicily', 'epirus', 'greece'], disordered: ['sicily', 'epirus'] }, at: ['sicily', 'epirus'], picks: true, say: 'Blue’s Sicily and Epirus are in disorder. The Successor State starts in both.', not: [['Not in only one of them.', ['sicily']], ['Not in an area in good order.', ['sicily', 'epirus', 'greece']]] }),
  notThere('S162-8a', 162, 4, 'not against an empire with a leader', 'Blue has a leader in Rome.', ['sicily'], { card: 5, areas: ['rome', 'sicily'], disordered: ['sicily'], leaders: { rome: ['strategist'] } }),
]
