// The seven religions.

import { answer, asks, by, cardId, check, cityIs, disordered, endMovement, flip, gainsGlory, harvested, has, hasElites, hasNot, holds, march, nextTurn, play, refuse, tradeValue, tradeWith, unitsIn, until, waitsFor, world, type Check, type EffectCase, type EmpireSpec, type Seat } from '../kit.ts'
import type { GameData } from '../../src/types.ts'
import { trade, when } from '../artefacts/parts.ts'
import { acting, adopt, convert, eight, inHand, isDisordered, spark, startFaith, takes } from './parts.ts'

const calm = (seat: Seat, area: string) => by(seat, { type: 'PRE_ACTION', power: 'buddhismCalm', area })
const end = [['green', 'civilise']] as [Seat, 'civilise'][]

/** Red takes Sicily and perhaps Cis-Alpine from Blue; what Blue's religion, or Red's, makes of it. */
const conquest = (o: { id: string; title: string; covers: string[]; red?: Partial<EmpireSpec>; blue?: Partial<EmpireSpec>; hand?: string[]; two?: boolean; deck?: number[]; asked?: boolean; why: string; done: string; checks: Check[]; then?: EffectCase['script'] }): EffectCase => ({
  id: o.id,
  title: o.title,
  covers: o.covers,
  start: () => world({ red: { areas: ['apulia', 'alps'], units: eight('apulia', 'alps'), ...o.red }, blue: { areas: ['greece', 'sicily', 'cisalpine'], ...o.blue }, markers: [['red', 'manoeuvre'], ...end], hands: { red: o.hand ?? [] }, ...(o.deck ? { deck: o.deck } : {}) }),
  script: [...takes('red', [['apulia', 'sicily', o.why], ...(o.two ? [['alps', 'cisalpine', 'it is Blue’s too.'] as [string, string, string]] : [])], o.done, o.checks, o.asked), ...(o.then ?? [])],
})

/** Red, a Christian empire in Rome, brings disorder to Apulia of Blue; `more` empires stand beside it. */
const sparks = (o: { id: string; title: string; covers: string[]; blue: Partial<EmpireSpec>; deck?: number[]; say: string; hit: boolean }): EffectCase => ({
  id: o.id,
  title: o.title,
  covers: o.covers,
  start: () => world({ red: { areas: ['rome'], has: ['christianity'] }, blue: { areas: ['apulia', 'greece'], ...o.blue }, markers: [['red', 'civilise']], ...(o.deck ? { deck: o.deck } : {}) }),
  script: [
    play('Red, a Christian empire, turns over its Civilise marker. Blue’s Apulia is next to it.', flip('red', 'civilise')),
    play(`Red wants to bring disorder to Apulia. ${o.say}`, spark('red', 'apulia'), isDisordered('apulia', o.hit)),
  ],
})

/** Kingdom units in an area nobody holds (option 10). */
const kingdom = (area: string, n: number) => (g: GameData) => {
  for (let i = 1; i <= n; i++) g.units[`k-${i}`] = { id: `k-${i}`, empireId: 'kingdom', type: 'spear', set: 'kingdom', area, mp: 0 }
  g.areas[area].heldBy = 'kingdom'
}

/** Blue takes land from Red, a Christian empire. */
const penance = (o: { id: string; title: string; covers: string[]; red: Partial<EmpireSpec>; edit?: (g: GameData) => void; moves: [string, string, string][]; done: string; checks: Check[]; then?: EffectCase['script'] }): EffectCase => ({
  id: o.id,
  title: o.title,
  covers: o.covers,
  start: () => world({ red: { areas: ['rome', 'sicily', 'cisalpine'], has: ['christianity'], ...o.red }, blue: { areas: [...new Set(o.moves.map(([from]) => from))], units: eight(...o.moves.map(([from]) => from)) }, markers: [['blue', 'manoeuvre'], ...end], ...(o.edit ? { edit: o.edit } : {}) }),
  script: [...takes('blue', o.moves, o.done, o.checks), ...(o.then ?? [])],
})

/** An empire that can't reach Palestine. */
const palestine = { lacks: [[[], 'Palestine is out of its Range', /needs Range of Palestine/]] as [string[], string, RegExp][], far: 'gaul' }

export const cases: EffectCase[] = [
  // ------------------------------------------------------------ Buddhism
  when({ id: 'BUD-1a', covers: ['BUD-1', 'BUD-2'], artefact: 'buddhism', title: 'Buddhism: from age 2, in Range of India', red: { areas: ['persia'], age: 2 }, early: { age: 1, areas: ['bengal'] }, lacks: [[[], 'India is out of its Range', /needs Range of India/]], glory: 2 }),
  {
    id: 'BUD-3a',
    title: 'Buddhism: calm before an action',
    covers: ['BUD-3'],
    start: () => world({ red: { areas: ['rome', 'apulia'], has: ['buddhism'], disordered: ['rome', 'apulia'] }, blue: { areas: ['greece'] }, markers: [['red', 'civilise']] }),
    script: [
      play('Red, a Buddhist empire, turns over its Civilise marker. Rome and Apulia are in disorder.', flip('red', 'civilise')),
      play('It ends the disorder in Rome, for nothing. Apulia has to wait.', calm('red', 'rome'), disordered('apulia'), acting('civilise', 'Red goes on to its Civilise')),
      refuse('A second area before the same action.', calm('red', 'apulia'), /nothing to do before this action/),
    ],
  },
  conquest({
    id: 'BUD-4a', title: 'Buddhism: an answer to conquest', covers: ['BUD-4', 'BUD-5', 'BUD-6'], red: { areas: ['apulia', 'alps', 'syria', 'honshu'] }, blue: { has: ['buddhism'] }, two: true, why: 'it is Blue’s, a Buddhist empire.',
    done: 'The battles are fought out. At the end of the action Blue may disorder one of Red’s areas.', checks: [asks('buddhism'), waitsFor('blue')],
    then: [
      refuse('Red’s Honshu is out of its Range.', answer('blue', 'honshu'), /not one of the answers/),
      play('Blue chooses Apulia. It lost two areas, but there is one answer.', answer('blue', 'apulia'), disordered('apulia'), asks(null)),
    ],
  }),
  conquest({
    id: 'BUD-7a', title: 'Buddhism: leaving the conqueror in peace', covers: ['BUD-7'], blue: { has: ['buddhism'] }, why: 'it is Blue’s, a Buddhist empire.',
    done: 'The battle is fought out. Blue may disorder one of Red’s areas.', checks: [asks('buddhism')],
    then: [play('Blue does nothing.', answer('blue', 'none'), disordered(), asks(null))],
  }),
  // ------------------------------------------------------------ Christianity
  when({ id: 'CHR-1a', covers: ['CHR-1', 'CHR-2', 'CHR-3'], artefact: 'christianity', title: 'Christianity: from age 2, in Range of Palestine, and it disorders the capital', red: { areas: ['syria', 'armenia'], age: 2, cities: { armenia: 1 } }, early: { age: 1, areas: ['egypt'] }, ...palestine, glory: 2, more: [disordered('syria')] }),
  {
    id: 'CHR-4a',
    title: 'Adopting Christianity disorders the capital',
    covers: ['CHR-4'],
    start: () => world({ red: { areas: ['rome', 'apulia'] }, blue: { areas: ['greece'], has: ['christianity'] }, markers: [['red', 'civilise']] }),
    script: [play('Red civilises. Blue, near by, is Christian.', flip('red', 'civilise')), play('Red adopts Christianity.', adopt('red', 'christianity', 'blue'), has('red', 'christianity'), disordered('rome'))],
  },
  {
    id: 'CHR-5a',
    title: 'A leader who starts Christianity disorders the capital',
    covers: ['CHR-5'],
    start: () => world({ red: { areas: ['syria', 'armenia'], leaders: { syria: ['religious'] } }, blue: { areas: ['greece'] }, markers: [['red', 'civilise']] }),
    script: [play('Red civilises, with a Religious leader in Syria.', flip('red', 'civilise')), play('They start Christianity.', startFaith('red', 'christianity'), has('red', 'christianity'), disordered('syria'))],
  },
  {
    id: 'CHR-6a',
    title: 'Christianity: converting the neighbours',
    covers: ['CHR-6', 'CHR-7', 'CHR-10'],
    start: () => world({ red: { areas: ['rome', 'alps'], has: ['christianity'], units: { rome: [['spear', 2]] } }, blue: { areas: ['greece'] }, markers: [['red', 'civilise']] }),
    script: [
      play('Red, a Christian empire, turns over its Civilise marker.', flip('red', 'civilise')),
      refuse('A unit goes from the Alps to Gaul: it is the only one there.', convert('red', 'alps', 'gaul'), /one adjacent unit/),
      refuse('Sicily isn’t next to Rome.', convert('red', 'rome', 'sicily'), /one adjacent unit/),
      play('A unit goes from Rome, where there are two, to Apulia, which is now Red’s.', convert('red', 'rome', 'apulia'), holds('red', 'apulia'), unitsIn('red', 'rome', 1), unitsIn('red', 'apulia', 1), acting('civilise', 'Red goes on to its Civilise')),
      refuse('It can’t convert another area.', convert('red', 'rome', 'cisalpine'), /nothing to do before this action/),
    ],
  },
  {
    id: 'CHR-8a',
    title: 'Christianity: disorder next door',
    covers: ['CHR-8', 'CHR-9', 'CHR-10'],
    start: () => world({ red: { areas: ['rome'], has: ['christianity'], units: { rome: [['spear', 2]] } }, blue: { areas: ['apulia', 'greece'], has: ['judaism'] }, orange: { areas: ['cisalpine'], has: ['christianity'] }, markers: [['red', 'civilise']] }),
    script: [
      play('Red, a Christian empire, turns over its Civilise marker.', flip('red', 'civilise')),
      refuse('Disorder in Cis-Alpine: Orange is Christian too.', spark('red', 'cisalpine'), /adjacent land area of a non-Christian empire/),
      refuse('In Greece: it isn’t next to Red.', spark('red', 'greece'), /adjacent land area of a non-Christian empire/),
      play('In Apulia: Blue isn’t Christian.', spark('red', 'apulia'), disordered('apulia'), acting('civilise', 'Red goes on to its Civilise')),
    ],
  },
  ...([[3, 'CHR-11a', 'CHR-11'], [1, 'CHR-12a', 'CHR-12']] as const).map(([card, id, effect]): EffectCase => ({
    id,
    title: card === 3 ? 'Christianity converts a kingdom' : 'A kingdom resists conversion',
    covers: [effect],
    start: () => world({ red: { areas: ['rome'], has: ['christianity'], units: { rome: [['spear', 2]] } }, blue: { areas: ['greece'] }, markers: [['red', 'civilise']], options: { neutralKingdoms: true }, deck: [card], edit: kingdom('apulia', card === 3 ? 3 : 2) }),
    script: [
      play(`Red, a Christian empire, turns over its Civilise marker. Apulia is a kingdom with ${card === 3 ? 3 : 2} units.`, flip('red', 'civilise')),
      card === 3
        ? play('Red converts Apulia. The card picked is a 3, just enough for 3 units.', convert('red', 'rome', 'apulia'), holds('red', 'apulia'), unitsIn('red', 'apulia', 1), check('The kingdom’s units are gone', (s) => Object.values(s.game.units).filter((u) => u.empireId === 'kingdom' && u.area === 'apulia').length, 0))
        : play('Red tries to convert Apulia. The card picked is a 1, too low for 2 units.', convert('red', 'rome', 'apulia'), holds('red', 'apulia', false), unitsIn('red', 'rome', 2), check('The kingdom’s 2 units are still there', (s) => Object.values(s.game.units).filter((u) => u.empireId === 'kingdom' && u.area === 'apulia').length, 2), acting('civilise', 'Red goes on to its Civilise')),
    ],
  })),
  penance({ id: 'CHR-13a', title: 'Christianity: penance for fertile land', covers: ['CHR-13'], red: {}, moves: [['apulia', 'sicily', 'fertile land of Red, a Christian empire.']], done: 'The battle is fought out. Rome, Red’s capital, falls into disorder.', checks: [disordered('rome'), asks(null)] }),
  penance({
    id: 'CHR-14a', title: 'Christianity: penance with the capital in disorder', covers: ['CHR-14'], red: { areas: ['rome', 'sicily', 'cisalpine', 'gaul', 'aragon'], disordered: ['rome'], cities: { cisalpine: 1, gaul: 1 } }, moves: [['apulia', 'sicily', 'fertile land of Red, a Christian empire.']],
    done: 'The battle is fought out. Rome is in disorder already, so Red chooses another area with a city.', checks: [asks('penance'), waitsFor('red')],
    then: [refuse('Aragon has no city.', answer('red', 'aragon'), /not one of the answers/), play('Red chooses Gaul.', answer('red', 'gaul'), disordered('rome', 'gaul'))],
  }),
  penance({
    id: 'CHR-15a', title: 'Christianity: penance without another city', covers: ['CHR-15'], red: { areas: ['rome', 'sicily', 'cisalpine', 'gaul'], disordered: ['rome'] }, moves: [['apulia', 'sicily', 'fertile land of Red, a Christian empire.']],
    done: 'The battle is fought out. Rome is in disorder already and there is no other city: Red chooses any other area.', checks: [asks('penance')],
    then: [play('Red chooses Cis-Alpine.', answer('red', 'cisalpine'), disordered('rome', 'cisalpine'))],
  }),
  penance({
    id: 'CHR-16a', title: 'Christianity: penance twice for two fertile areas', covers: ['CHR-16'], red: { areas: ['rome', 'sicily', 'cisalpine', 'gaul', 'aragon'], cities: { gaul: 1 } }, moves: [['apulia', 'sicily', 'fertile land of Red, a Christian empire.'], ['alps', 'cisalpine', 'fertile land of Red too.']],
    done: 'The battles are fought out. Rome falls into disorder for the first area, and Gaul, the only other city, for the second.', checks: [disordered('rome', 'gaul')],
  }),
  penance({ id: 'CHR-17a', title: 'Christianity: no penance for other land', covers: ['CHR-17'], red: { areas: ['rome', 'apulia'] }, moves: [['sicily', 'apulia', 'a mountain area of Red, a Christian empire.']], done: 'The battle is fought out. Rome stays calm.', checks: [isDisordered('rome', false), asks(null)] }),
  // ------------------------------------------------------------ Confucianism
  when({ id: 'CFU-1a', covers: ['CFU-1', 'CFU-2'], artefact: 'confucianism', title: 'Confucianism: from age 2, with land in China or South East Asia', red: { areas: ['siam'], age: 2 }, early: { age: 1, areas: ['shantung'] }, lacks: [[[], 'it has no land in China or South East Asia', /needs a Chinese or S.E. Asian land area/]], glory: 2 }),
  sparks({ id: 'CFU-3a', title: 'Confucianism: disorder avoided', covers: ['CFU-3'], blue: { has: ['confucianism'] }, deck: [3], say: 'Blue is Confucian and in age 3; the card picked is a 3, just enough to avoid it.', hit: false }),
  sparks({ id: 'CFU-4a', title: 'Confucianism: disorder not avoided', covers: ['CFU-4'], blue: { has: ['confucianism'] }, deck: [2], say: 'Blue is Confucian and in age 3; the card picked is a 2, too low.', hit: true }),
  conquest({
    id: 'CFU-5a', title: 'Taking Confucian land and turning Confucian', covers: ['CFU-5'], blue: { has: ['confucianism'] }, why: 'it is Blue’s, a Confucian empire.', done: 'The battle is fought out. Red may adopt Confucianism.', checks: [asks('confucianism'), waitsFor('red')],
    then: [play('Red adopts it, for 1 glory. Sicily stays calm.', answer('red', 'adopt'), has('red', 'confucianism'), gainsGlory('red', 1), disordered())],
  }),
  conquest({
    id: 'CFU-6a', title: 'Taking Confucian land and staying as you are', covers: ['CFU-6'], blue: { has: ['confucianism'] }, why: 'it is Blue’s, a Confucian empire.', done: 'The battle is fought out. Red may adopt Confucianism.', checks: [asks('confucianism')],
    then: [play('Red doesn’t: Sicily falls into disorder.', answer('red', 'no'), hasNot('red', 'confucianism'), disordered('sicily'))],
  }),
  conquest({ id: 'CFU-7a', title: 'Confucians take Confucian land', covers: ['CFU-7'], red: { has: ['confucianism'] }, blue: { has: ['confucianism'] }, deck: [1], why: 'it is Blue’s, Confucian like Red.', done: 'The battle is fought out. Red can’t adopt what it has, so Sicily falls into disorder; the card picked, a 1, doesn’t avoid it.', checks: [asks(null), disordered('sicily')] }),
  conquest({
    id: 'CFU-8a', title: 'Giving up a religion for Confucianism', covers: ['CFU-8'], red: { has: ['judaism'], cities: { apulia: 1, alps: 0 } }, blue: { has: ['confucianism'] }, why: 'it is Blue’s, a Confucian empire.', done: 'The battle is fought out. Red may adopt Confucianism instead of Judaism.', checks: [asks('confucianism')],
    then: [play('Red does. Apulia has a city and no leader: it falls into disorder.', answer('red', 'judaism'), has('red', 'confucianism'), hasNot('red', 'judaism'), gainsGlory('red', 1), isDisordered('apulia'), isDisordered('alps', false), isDisordered('sicily', false))],
  }),
  conquest({
    id: 'CFU-9a', title: 'Giving up a religion for Confucianism with its card', covers: ['CFU-9'], red: { has: ['judaism'], cities: { apulia: 1 } }, hand: ['judaism'], blue: { has: ['confucianism'] }, why: 'it is Blue’s, a Confucian empire.', done: 'The battle is fought out. Red may adopt Confucianism instead of Judaism.', checks: [asks('confucianism')],
    then: [play('Red does, and plays a card of Judaism with it: nothing falls into disorder.', answer('red', `judaism:${cardId('judaism')}`), has('red', 'confucianism'), hasNot('red', 'judaism'), disordered(), inHand('red', 0))],
  }),
  trade({ id: 'CFU-10a', title: 'Confucianism: a lower Trade number', covers: ['CFU-10'], red: { has: ['confucianism'] }, cards: [153, 152], worth: [3, 3], say: 'Both cards are worth 3, but Red’s Trade number is 1 lower: 2 against 3. Blue wins.', checks: [tradeValue('red', 2), tradeValue('blue', 3)] }),
  // ------------------------------------------------------------ Hinduism
  when({ id: 'HIN-1a', covers: ['HIN-1', 'HIN-2'], artefact: 'hinduism', title: 'Hinduism: in any age, with land in India', red: { areas: ['deccan'], age: 1 }, lacks: [[[], 'it has no land in India', /needs an Indian land area/]], glory: 2 }),
  when({ id: 'HIN-1b', covers: ['HIN-1'], artefact: 'hinduism', title: 'Hinduism in age 7', red: { areas: ['deccan'], age: 7 }, glory: 2 }),
  {
    id: 'HIN-3a',
    title: 'Hindus and the Christians next door',
    covers: ['HIN-3'],
    start: () => world({ red: { areas: ['rome'], has: ['christianity'] }, blue: { areas: ['apulia'], has: ['hinduism'] }, orange: { areas: ['cisalpine'] }, markers: [['red', 'civilise']] }),
    script: [
      play('Red, a Christian empire, turns over its Civilise marker. Blue and Orange are next to it.', flip('red', 'civilise')),
      refuse('Disorder in Apulia: Blue is Hindu, and other religions do nothing to it.', spark('red', 'apulia'), /non-Christian empire/),
      play('In Cis-Alpine: Orange isn’t.', spark('red', 'cisalpine'), disordered('cisalpine')),
    ],
  },
  conquest({ id: 'HIN-4a', title: 'Hindus take Buddhist land', covers: ['HIN-4'], red: { has: ['hinduism'] }, blue: { has: ['buddhism'] }, why: 'it is Blue’s, a Buddhist empire.', done: 'The battle is fought out. Red is Hindu, so Blue can’t answer.', checks: [asks(null), disordered()] }),
  conquest({ id: 'HIN-5a', title: 'Hindus take Confucian land', covers: ['HIN-5'], red: { has: ['hinduism'] }, blue: { has: ['confucianism'] }, why: 'it is Blue’s, a Confucian empire.', done: 'The battle is fought out. Red is Hindu: nothing is asked and Sicily stays calm.', checks: [asks(null), has('red', 'hinduism'), disordered()] }),
  ...([
    ['HIN-6a', 'Hinduism: 1 more for a poor Harvest', 'HIN-6', { areas: ['rome'] }, 'Red scores nothing else, so Hinduism gives it 1.', 0, 1],
    ['HIN-7a', 'Hinduism: 1 less for a rich Harvest', 'HIN-7', { areas: ['rome', 'deccan'], age: 7, card: 29, money: 200, cities: { rome: 7, deccan: 7 }, onMap: { rome: ['colossus'], deccan: ['pharos'] } }, 'Red scores 7 or more, so Hinduism takes 1.', 7, -1],
    ['HIN-8a', 'Hinduism: nothing for an ordinary Harvest', 'HIN-8', { areas: ['rome'], card: 1 }, 'Red scores 2 for its artefacts, so Hinduism changes nothing.', 2, 0],
  ] as [string, string, string, EmpireSpec, string, number, number][]).map(([id, title, covers, red, say, , n]): EffectCase => ({
    id,
    title,
    covers: [covers],
    start: () => world({ red: { ...red, has: ['hinduism'] }, blue: { areas: ['greece'], ...(red.age ? { age: red.age } : {}) }, markers: [['red', 'destiny']] }),
    script: [until(`The turn is played to its Harvest. ${say}`, nextTurn, harvested('red', 'Hinduism', n))],
  })),
  // ------------------------------------------------------------ Islam
  when({ id: 'ISL-1a', covers: ['ISL-1', 'ISL-2', 'ISL-3'], artefact: 'islam', title: 'Islam: from age 3, in Range of Mecca, with an elite marker', red: { areas: ['egypt'], age: 3 }, early: { age: 2, areas: ['palestine'] }, lacks: [[[], 'Mecca is out of its Range', /needs Range of Mecca/]], far: 'gaul', glory: 2, more: [hasElites('red', 1)] }),
  ...([0, 3] as const).map((n): EffectCase => ({
    id: n ? 'ISL-4a' : 'ISL-3a',
    title: n ? 'Islam: never more than 3 elite markers' : 'Adopting Islam gives an elite marker too',
    covers: [n ? 'ISL-4' : 'ISL-3'],
    start: () => world({ red: { areas: ['rome'], elites: n }, blue: { areas: ['greece'], has: ['islam'] }, markers: [['red', 'civilise']] }),
    script: [play(`Red civilises. It has ${n || 'no'} elite markers.`, flip('red', 'civilise')), play('It adopts Islam from Blue.', adopt('red', 'islam', 'blue'), has('red', 'islam'), hasElites('red', n || 1))],
  })),
  conquest({ id: 'ISL-5a', title: 'Islam: glory for conquest', covers: ['ISL-5'], red: { has: ['islam'] }, blue: { has: ['judaism'] }, two: true, why: 'it is Blue’s, who isn’t Muslim.', done: 'The battles are fought out: 1 glory for each area.', checks: [gainsGlory('red', 2)] }),
  conquest({ id: 'ISL-6a', title: 'Islam: glory lost for taking Muslim land', covers: ['ISL-6'], red: { has: ['islam'] }, blue: { has: ['islam'] }, two: true, why: 'it is Blue’s, Muslim like Red.', done: 'The battles are fought out: 1 glory lost for each area.', checks: [gainsGlory('red', -2)] }),
  {
    id: 'ISL-7a',
    title: 'Islam: nothing for neutral land',
    covers: ['ISL-7'],
    start: () => world({ red: { areas: ['apulia'], has: ['islam'], units: { apulia: [['spear', 2]] } }, blue: { areas: ['greece'] }, markers: [['red', 'manoeuvre'], ...end] }),
    script: [
      play('Red, a Muslim empire, manoeuvres.', flip('red', 'manoeuvre')),
      play('A unit goes to Sicily, which nobody holds.', march('red', 'apulia', ['sicily'], { count: 1 })),
      play('Red has finished moving.', endMovement('red'), holds('red', 'sicily'), gainsGlory('red', 0)),
    ],
  },
  // ------------------------------------------------------------ Judaism
  when({ id: 'JUD-1a', covers: ['JUD-1', 'JUD-2'], artefact: 'judaism', title: 'Judaism: in any age, in Range of Palestine', red: { areas: ['syria'], age: 1 }, ...palestine, glory: 2 }),
  when({ id: 'JUD-1b', covers: ['JUD-1'], artefact: 'judaism', title: 'Judaism in age 7', red: { areas: ['syria'], age: 7 }, glory: 2 }),
  ...([true, false] as const).map((yes): EffectCase => ({
    id: yes ? 'JUD-3a' : 'JUD-3b',
    title: yes ? 'Judaism: 1 more Range' : 'Without Judaism: out of Range',
    covers: ['JUD-3'],
    start: () => world({ red: { areas: ['rome'], age: 1, has: [yes ? 'judaism' : 'pantheism'] }, blue: { areas: ['epirus'], age: 1 }, markers: [['red', 'trade']] }),
    script: [
      play('Red trades. It is in age 1, and Epirus is 2 areas away.', flip('red', 'trade')),
      yes ? play('Judaism makes its Range 2: it may trade with Blue.', tradeWith('red', 'blue'), acting('trade', 'Red trades with Blue')) : refuse('Its Range is 1: it can’t trade with Blue.', tradeWith('red', 'blue'), /within Range/),
    ],
  })),
  ...([
    ['JUD-4a', 'Judaism: Religious leaders as Philosophers in Destiny', 'JUD-4', { rome: ['religious'], apulia: ['religious'] }, 'judaism', 'It has 2 Religious leaders, so it fills its hand to 2 cards more than usual', 8],
    ['JUD-4b', 'Religious leaders without Judaism', 'JUD-4', { rome: ['religious'], apulia: ['religious'] }, 'pantheism', 'Its 2 Religious leaders change nothing, as it isn’t Jewish', 6],
  ] as [string, string, string, EmpireSpec['leaders'], string, string, number][]).map(([id, title, covers, leaders, faith, say, n]): EffectCase => ({
    id,
    title,
    covers: [covers],
    start: () => world({ red: { areas: ['rome', 'apulia'], has: [faith], leaders }, blue: { areas: ['greece'] }, markers: [['red', 'destiny'], ...end] }),
    script: [play('Red has a Destiny.', flip('red', 'destiny')), play(`${say}: ${n}.`, by('red', { type: 'DESTINY', discard: [] }), inHand('red', n))],
  })),
  ...([true, false] as const).map((yes): EffectCase => ({
    id: yes ? 'JUD-5a' : 'JUD-5b',
    title: yes ? 'Judaism: a Religious leader wins ties' : 'The same tie without Judaism',
    covers: ['JUD-5'],
    start: () => world({ red: { areas: ['rome'], money: 40 }, blue: { areas: ['greece'], card: 10, money: 40, has: [yes ? 'judaism' : 'pantheism'], leaders: { greece: ['religious'] } }, markers: [['red', 'destiny']] }),
    script: [until(`The turn is played to its Harvest. Blue’s card pays 2 for the most money. Red has as much, and wins ties as the First player’s empire. ${yes ? 'But Blue’s Religious leader is a Philosopher too: Blue wins the tie.' : 'So Blue is second: 1.'}`, nextTurn, harvested('blue', 'money', yes ? 2 : 1))],
  })),
  {
    id: 'JUD-6a',
    title: 'Judaism: a leader who is both a Religious leader and a Philosopher',
    covers: ['JUD-6'],
    start: () => world({ red: { areas: ['rome'], has: ['judaism'], leaders: { rome: ['religious'] } }, blue: { areas: ['greece'] }, markers: [['red', 'destiny'], ...end], edit: (g) => { for (const l of Object.values(g.leaders)) l.types = ['religious', 'philosopher'] } }),
    script: [play('Red has a Destiny. Its leader is both Religious and a Philosopher.', flip('red', 'destiny')), play('That is 1 card more than usual, not 2: 7.', by('red', { type: 'DESTINY', discard: [] }), inHand('red', 7))],
  },
  // ------------------------------------------------------------ Pantheism
  when({ id: 'PTH-1a', covers: ['PTH-1'], artefact: 'pantheism', title: 'Pantheism in age 1, anywhere', red: { areas: ['rome'], age: 1 }, glory: 2 }),
  when({ id: 'PTH-1b', covers: ['PTH-1'], artefact: 'pantheism', title: 'Pantheism in age 7, anywhere', red: { areas: ['california'], age: 7 }, glory: 2 }),
  sparks({ id: 'PTH-2a', title: 'Pantheism: a leader keeps the peace', covers: ['PTH-2'], blue: { has: ['pantheism'], leaders: { apulia: ['artist'] } }, say: 'Blue is Pantheist and has a leader there: nothing happens.', hit: false }),
  {
    id: 'PTH-3a',
    title: 'Pantheism: riots don’t disorder a city with a leader',
    covers: ['PTH-3'],
    start: () => world({ red: { areas: ['rome'] }, blue: { areas: ['greece', 'apulia'], has: ['pantheism'], cities: { greece: 3, apulia: 3 }, leaders: { greece: ['artist'] } }, markers: [['red', 'civilise']], hands: { red: ['Urban Riots'] }, deck: [4] }),
    script: [
      play('Red civilises, with Urban Riots in hand.', flip('red', 'civilise')),
      play('It plays the event on Blue. The card picked is a 4, less 1 for Blue’s leader: enough for both of its cities. They shrink from 3 to 1, but only Apulia, without a leader, falls into disorder.', by('red', { type: 'PLAY_EVENT', cardId: cardId('Urban Riots'), target: 'blue' }), cityIs('greece', 1), cityIs('apulia', 1), disordered('apulia')),
    ],
  },
  sparks({ id: 'PTH-4a', title: 'Pantheism: no peace without a leader', covers: ['PTH-4'], blue: { has: ['pantheism'], leaders: { greece: ['artist'] } }, say: 'Blue is Pantheist, but its leader is in Greece.', hit: true }),
]
