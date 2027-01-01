// Playing, starting, adopting and discarding: what all religions and governments have in common.

import { check, disordered, flip, gainsGlory, harvested, has, hasNot, nextTurn, play, playArtefact, refuse, tradeWith, until, world, type EffectCase, type EmpireSpec, type WorldSpec } from '../kit.ts'
import { setUp } from '../artefacts/parts.ts'
import { acting, adopt, discardFaith, dominant, inHand, startFaith } from './parts.ts'

/** Red's Civilise, with these cards in hand. */
const civilise = (o: { id: string; title: string; covers: string[]; red: EmpireSpec; blue?: EmpireSpec; hand?: string[]; more?: Partial<WorldSpec>; say: string; script: EffectCase['script'] }): EffectCase => ({
  id: o.id,
  title: o.title,
  covers: o.covers,
  start: () => world({ red: o.red, blue: o.blue ?? { areas: ['greece'] }, markers: [['red', 'civilise']], hands: { red: o.hand ?? [] }, ...o.more }),
  script: [play(`Red civilises. ${o.say}`, flip('red', 'civilise')), ...o.script],
})
const deusVult = { options: { deusVult: true } }
/** In Range of Palestine, with an Indian area. */
const wide = ['rome', 'deccan']

export const cases: EffectCase[] = [
  // ------------------------------------------------------------ playing
  setUp({
    id: 'FTH-1a', title: 'Playing a religion', covers: ['FTH-1', 'FTH-3'], artefact: 'pantheism',
    world: { red: { areas: ['rome'] }, blue: { areas: ['greece'], has: ['pantheism'], leaders: { greece: ['artist'] } } },
    wrong: [],
    right: { on: 'red', why: 'Blue has it already, so it gains 1 glory. Blue’s Artist is in Range and gains nothing' },
    more: [gainsGlory('blue', 0), check('The marker is on Red’s card, not on the map', (s) => Object.values(s.game.areas).some((a) => a.artefacts.length), false)],
  }),
  {
    id: 'FTH-2a',
    title: 'The first empire with a government gains 1 glory more',
    covers: ['FTH-2'],
    start: () => world({ red: { areas: ['rome'], has: ['autocracy'], leaders: { rome: ['artist'] } }, blue: { areas: ['greece'] }, markers: [['red', 'civilise'], ['blue', 'civilise']], hands: { blue: ['autocracy'] } }),
    script: [
      play('Red civilises. It is the only Autocracy.', flip('red', 'civilise')),
      play('Red gives it up.', discardFaith('red', 'autocracy'), hasNot('red', 'autocracy')),
      play('Red is done.', (s) => ({ type: 'END_ACTION', playerId: s.game.empires.red.owner })),
      play('Blue civilises.', flip('blue', 'civilise')),
      play('Blue plays Autocracy: 1 glory, and 1 more as no other empire has it now, though Red had it before.', playArtefact('blue', 'autocracy'), has('blue', 'autocracy'), gainsGlory('blue', 2)),
    ],
  },
  civilise({
    id: 'FTH-4a', title: 'One religion in each Civilise', covers: ['FTH-4'], red: { areas: wide }, hand: ['pantheism', 'hinduism'], more: deusVult,
    say: 'With Deus Vult! it may have two religions.',
    script: [
      play('It plays Pantheism.', playArtefact('red', 'pantheism'), has('red', 'pantheism')),
      refuse('And Hinduism in the same Civilise.', playArtefact('red', 'hinduism'), /Only one religion/),
    ],
  }),
  setUp({
    id: 'FTH-6a', title: 'Two religions for the Shogunate', covers: ['FTH-5', 'FTH-6'], artefact: 'hinduism',
    world: { red: { areas: ['deccan'], card: 22, has: ['pantheism'] }, blue: { areas: ['mysore'], has: ['pantheism'] }, orange: { areas: ['bihar'], card: 22, has: ['pantheism', 'judaism'] } },
    wrong: [
      { on: 'blue', why: 'it has a religion already', because: /can’t take another religion/ },
      { on: 'orange', why: 'its card allows two religions, and it has two', because: /can’t take another religion/ },
    ],
    right: { on: 'red', why: 'its card has two religious glory categories, so there is room for a second religion' }, glory: 2,
  }),
  setUp({
    id: 'FTH-7a', title: 'Deus Vult!: two religions for anyone', covers: ['FTH-7'], artefact: 'hinduism',
    world: { red: { areas: ['deccan'], has: ['pantheism'] }, blue: { areas: ['mysore'], has: ['pantheism', 'judaism'] }, ...deusVult },
    wrong: [{ on: 'blue', why: 'it has two religions', because: /can’t take another religion/ }],
    right: { on: 'red', why: 'with Deus Vult! there is room for a second religion' }, glory: 2,
  }),
  civilise({
    id: 'FTH-8a', title: 'A Religious leader starts a religion', covers: ['FTH-8', 'FTH-9'], red: { areas: ['gaul'], leaders: { gaul: ['religious'] } },
    say: 'It has a Religious leader and no card.',
    script: [
      refuse('Islam: Mecca is out of Range, so its card couldn’t be played either.', startFaith('red', 'islam'), /needs Range of Mecca/),
      play('Pantheism, as if its card were played: 1 glory, and 1 for being the first.', startFaith('red', 'pantheism'), has('red', 'pantheism'), gainsGlory('red', 2)),
    ],
  }),
  civilise({
    id: 'FTH-10a', title: 'Only a Religious leader starts a religion', covers: ['FTH-10'], red: { areas: ['rome'], leaders: { rome: ['philosopher'] } },
    say: 'It has a Philosopher.',
    script: [refuse('Pantheism, without a card.', startFaith('red', 'pantheism'), /need a Religious leader/)],
  }),
  civilise({
    id: 'FTH-11a', title: 'A leader’s religion is the Civilise’s one religion', covers: ['FTH-11'], red: { areas: wide, leaders: { rome: ['religious'] } }, hand: ['pantheism'], more: deusVult,
    say: 'It has a Religious leader and, with Deus Vult!, room for two religions.',
    script: [
      play('It plays Pantheism.', playArtefact('red', 'pantheism'), has('red', 'pantheism')),
      refuse('Its Religious leader starts Hinduism too.', startFaith('red', 'hinduism'), /Only one religion/),
    ],
  }),
  setUp({
    id: 'FTH-12a', title: 'One government at a time', covers: ['FTH-12'], artefact: 'democracy',
    world: { red: { areas: ['rome'] }, blue: { areas: ['greece'], has: ['autocracy'] } },
    wrong: [{ on: 'blue', why: 'it is an Autocracy', because: /already have a government/ }],
    right: { on: 'red', why: 'it has no government' }, glory: 2,
  }),
  civilise({
    id: 'FTH-13a', title: 'A religion and a government in one Civilise', covers: ['FTH-13'], red: { areas: ['rome'] }, hand: ['pantheism', 'democracy'],
    say: 'It has both in hand.',
    script: [
      play('It plays Pantheism.', playArtefact('red', 'pantheism'), has('red', 'pantheism')),
      play('And Democracy.', playArtefact('red', 'democracy'), has('red', 'pantheism'), has('red', 'democracy')),
    ],
  }),
  civilise({
    id: 'FTH-14a', title: 'Religions don’t run out', covers: ['FTH-14'], red: { areas: ['syria'], }, blue: { areas: ['greece'], has: ['judaism'] }, hand: ['judaism'],
    more: { green: { areas: ['honshu'], has: ['judaism'] }, orange: { areas: ['egypt'], has: ['judaism'] } },
    say: 'The three other empires are all Jewish.',
    script: [play('Red becomes the fourth. The markers have another religion on the back and may be swapped.', playArtefact('red', 'judaism'), has('red', 'judaism'), gainsGlory('red', 1))],
  }),
  {
    id: 'FTH-15a',
    title: 'A government counts as an artefact',
    covers: ['FTH-15'],
    start: () => world({ red: { areas: ['rome'], card: 1, age: 2, has: ['autocracy'] }, blue: { areas: ['greece'], age: 2 }, markers: [['red', 'destiny']] }),
    script: [until('The turn is played to its Harvest. Red’s card pays 2 for the most artefacts, and its only one is Autocracy.', nextTurn, harvested('red', 'artefacts', 2))],
  },
  // ------------------------------------------------------------ adopting
  civilise({
    id: 'ADO-1a', title: 'Adopting a religion', covers: ['ADO-1', 'ADO-2', 'ADO-4'], red: { areas: ['rome'] }, blue: { areas: ['greece'], has: ['judaism', 'democracy'] }, more: { green: { areas: ['honshu'], has: ['hinduism'] } },
    say: 'Blue, in Range, has Judaism and Democracy; Green, far away, has Hinduism.',
    script: [
      refuse('Hinduism, from Green.', adopt('red', 'hinduism', 'green'), /out of Range/),
      play('Judaism, from Blue.', adopt('red', 'judaism', 'blue'), has('red', 'judaism'), has('blue', 'judaism'), gainsGlory('red', 1), gainsGlory('blue', 0)),
      refuse('Democracy as well, from Blue.', adopt('red', 'democracy', 'blue'), /Only one adoption/),
    ],
  }),
  civilise({
    id: 'ADO-1b', title: 'Adopting a government', covers: ['ADO-1'], red: { areas: ['rome'] }, blue: { areas: ['greece'], has: ['democracy'] },
    say: 'Blue, in Range, is a Democracy.',
    script: [play('Red adopts Democracy.', adopt('red', 'democracy', 'blue'), has('red', 'democracy'), gainsGlory('red', 1))],
  }),
  civilise({
    id: 'ADO-3a', title: 'No adopting with an area in disorder', covers: ['ADO-3'], red: { areas: ['rome', 'apulia'], disordered: ['apulia'] }, blue: { areas: ['greece'], has: ['judaism'] },
    say: 'Its area Apulia is in disorder.',
    script: [refuse('Judaism, from Blue.', adopt('red', 'judaism', 'blue'), /No area of the adopting empire may be disordered/)],
  }),
  civilise({
    id: 'ADO-5a', title: 'After playing a religion, only a government', covers: ['ADO-5', 'ADO-6'], red: { areas: ['rome'] }, blue: { areas: ['greece'], has: ['judaism', 'democracy'] }, hand: ['pantheism'], more: deusVult,
    say: 'With Deus Vult! it may have two religions.',
    script: [
      play('It plays Pantheism.', playArtefact('red', 'pantheism'), has('red', 'pantheism')),
      refuse('It adopts Judaism too.', adopt('red', 'judaism', 'blue'), /already played a religion/),
      play('But Blue’s Democracy it may adopt.', adopt('red', 'democracy', 'blue'), has('red', 'democracy'), gainsGlory('red', 1)),
    ],
  }),
  ...([['ADO-7a', 'islam', 'Mecca is far out of its Range'], ['ADO-7b', 'confucianism', 'It holds no land in China or South East Asia'], ['ADO-7c', 'hinduism', 'It holds no land in India']] as const).map(([id, faith, why]) =>
    civilise({
      id, title: `Adopting ${faith[0].toUpperCase()}${faith.slice(1)} far from its home`, covers: ['ADO-7'], red: { areas: ['aragon'] }, blue: { areas: ['castile'], has: [faith] }, hand: [faith],
      say: `${why}, so it can’t play the card.`,
      script: [refuse('It plays the card all the same.', playArtefact('red', faith), /needs/), play('It adopts it from Blue, next door in Castile.', adopt('red', faith, 'blue'), has('red', faith), gainsGlory('red', 1))],
    })),
  civilise({
    id: 'ADO-8a', title: 'Adopting doesn’t change the ages', covers: ['ADO-8'], red: { areas: ['rome'], age: 2 }, blue: { areas: ['greece'], has: ['islam'] },
    say: 'It is in age 2.',
    script: [refuse('Islam, which is for ages 3 to 7.', adopt('red', 'islam', 'blue'), /in age/)],
  }),
  civilise({
    id: 'ADO-8b', title: 'Nor what a government needs first', covers: ['ADO-8'], red: { areas: ['rome'], age: 5 }, blue: { areas: ['greece'], age: 5, has: ['industrialRevolution', 'capitalism'] },
    say: 'It has no Industrial Revolution.',
    script: [refuse('Capitalism, which needs that first.', adopt('red', 'capitalism', 'blue'), /needs Industrial Revolution/)],
  }),
  civilise({
    id: 'ADO-9a', title: 'No room to adopt', covers: ['ADO-9'], red: { areas: ['rome'], has: ['pantheism', 'autocracy'] }, blue: { areas: ['greece'], has: ['judaism', 'democracy'] },
    say: 'It has a religion and a government.',
    script: [
      refuse('Judaism.', adopt('red', 'judaism', 'blue'), /can’t take another religion/),
      refuse('Democracy.', adopt('red', 'democracy', 'blue'), /already have a government/),
    ],
  }),
  civilise({
    id: 'ADO-10a', title: 'Putting two religions in order', covers: ['ADO-10'], red: { areas: ['rome'], has: ['pantheism'] }, blue: { areas: ['greece'], has: ['judaism'] }, more: deusVult,
    say: 'With Deus Vult! it may have two religions.',
    script: [play('It adopts Judaism and puts it first.', adopt('red', 'judaism', 'blue', ['judaism', 'pantheism']), dominant('red', 'judaism'), has('red', 'pantheism'))],
  }),
  ...([true, false] as const).map((first): EffectCase => ({
    id: first ? 'ADO-11a' : 'ADO-11b',
    title: first ? 'The first religion has its powers' : 'The second religion has no powers',
    covers: ['ADO-11'],
    start: () => world({ red: { areas: ['rome'], age: 1, has: first ? ['judaism', 'pantheism'] : ['pantheism', 'judaism'] }, blue: { areas: ['epirus'], age: 1 }, markers: [['red', 'trade']], options: { deusVult: true } }),
    script: [
      play('Red trades. It is in age 1, and Epirus is 2 areas away.', flip('red', 'trade')),
      first ? play('Judaism is its first religion, so its Range is 2: it may trade with Blue.', tradeWith('red', 'blue'), acting('trade', 'Red trades with Blue')) : refuse('Judaism is its second religion, so its Range is still 1: it can’t trade with Blue.', tradeWith('red', 'blue'), /within Range/),
    ],
  })),
  // ------------------------------------------------------------ discarding
  civilise({
    id: 'DIS-1a', title: 'Discarding a religion', covers: ['DIS-1', 'DIS-3', 'DIS-4', 'DIS-5'],
    red: { areas: ['rome', 'apulia', 'sicily', 'cisalpine'], has: ['judaism', 'autocracy'], cities: { sicily: 1 }, leaders: { apulia: ['artist'], sicily: ['builder'] } },
    say: 'Rome has a city, Apulia a leader, Sicily both and Cis-Alpine neither.',
    script: [
      play('Red discards Judaism without its card. Rome and Apulia fall into disorder.', discardFaith('red', 'judaism'), hasNot('red', 'judaism'), disordered('rome', 'apulia'), gainsGlory('red', 0)),
      refuse('And Autocracy.', discardFaith('red', 'autocracy'), /Only one religion or government/),
    ],
  }),
  civilise({
    id: 'DIS-1b', title: 'Discarding a government', covers: ['DIS-3', 'DIS-4', 'DIS-5'],
    red: { areas: ['rome', 'apulia', 'sicily', 'cisalpine'], has: ['autocracy'], cities: { sicily: 1 }, leaders: { apulia: ['artist'], sicily: ['builder'] } },
    say: 'Rome has a city, Apulia a leader, Sicily both and Cis-Alpine neither.',
    script: [play('Red discards Autocracy without its card. Rome and Apulia fall into disorder.', discardFaith('red', 'autocracy'), hasNot('red', 'autocracy'), disordered('rome', 'apulia'))],
  }),
  civilise({
    id: 'DIS-2a', title: 'Discarding with the card', covers: ['DIS-2'], red: { areas: ['rome', 'apulia'], has: ['judaism'], leaders: { apulia: ['artist'] } }, hand: ['judaism'],
    say: 'It has Judaism, and a card of Judaism in hand.',
    script: [play('Red discards Judaism and plays the card with it: nothing falls into disorder.', discardFaith('red', 'judaism', true), hasNot('red', 'judaism'), disordered(), inHand('red', 0))],
  }),
  civilise({
    id: 'DIS-6a', title: 'Discarding a religion with Deus Vult!', covers: ['DIS-6'],
    red: { areas: ['rome', 'apulia', 'sicily', 'cisalpine'], has: ['judaism'], temples: { apulia: 'judaism', sicily: 'judaism', cisalpine: 'pantheism' }, leaders: { sicily: ['religious'] } }, more: deusVult,
    say: 'Apulia and Sicily have a temple of Judaism, and Sicily a Religious leader; Cis-Alpine has one of Pantheism. Rome has a city.',
    script: [play('Red discards Judaism without its card. Only Apulia falls into disorder.', discardFaith('red', 'judaism'), hasNot('red', 'judaism'), disordered('apulia'))],
  }),
  civilise({
    id: 'DIS-7a', title: 'Adopting a religion and giving it up again', covers: ['DIS-7'], red: { areas: ['rome', 'apulia'] }, blue: { areas: ['greece'], has: ['judaism'] }, more: deusVult,
    say: 'Blue has Judaism. Red has no temple.',
    script: [
      play('Red adopts Judaism, for 1 glory.', adopt('red', 'judaism', 'blue'), has('red', 'judaism'), gainsGlory('red', 1)),
      play('And gives it up at once: nothing falls into disorder.', discardFaith('red', 'judaism'), hasNot('red', 'judaism'), disordered(), check('The history tells of no unrest', (s) => s.game.chronicle.findLast((x) => x.kind === 'abandon')?.text.includes('unrest'), false)),
    ],
  }),
]
