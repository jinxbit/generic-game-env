// The Defender of the faith and its holy war.

import { battleOver, by, check, endMovement, firstRound, flip, fought, gainsGlory, harvested, has, hasNot, holds, march, nextTurn, noPower, play, refuse, until, world, type EffectCase, type EmpireSpec, type Seat } from '../kit.ts'
import type { GameData } from '../../src/types.ts'

const defender = ['christianity', 'defenderOfFaith']
const declare = (seat: Seat, area: string) => by(seat, { type: 'PLACE_HOLY_WAR', area })
/** A holy war of the Christians is on in this area. */
const war = (area: string) => (g: GameData) => void g.holyWars.push({ religion: 'christianity', area })
const holyWarIn = (area: string | null) => check(area ? 'The holy war is still in its area' : 'There is no holy war on the map', (s) => s.game.holyWars[0]?.area ?? null, area)
const holyWarOnCard = (seat: Seat, yes: boolean) => check(yes ? 'The holy war is on its card' : 'There is no holy war on its card', (s) => Boolean(s.game.empires[seat].holyWarOnCard), yes)
/** Seat takes an area with an army of 7 out of 8, which can’t lose against one or two units. */
const takes = (christian: boolean, seat: Seat, name: string, from: string, area: string, why: string, ...checks: Parameters<typeof until>[2][]) => [
  play(`${name} manoeuvres.`, flip(seat, 'manoeuvre')),
  ...(christian ? [play('It converts nobody first.', noPower(seat))] : []),
  play(`Seven units attack. ${why}`, march(seat, from, [area], { count: 7 })),
  play(`${name} has finished moving.`, endMovement(seat)),
  until('The battle is fought out.', battleOver, holds(seat, area), ...checks),
]
const army = (area: string): Partial<EmpireSpec> => ({ units: { [area]: [['spear', 8]] } })
const vote = (seat: Seat) => by(seat, { type: 'VOTE_DEFENDER' })

export const cases: EffectCase[] = [
  {
    id: 'DEF-3a',
    title: 'The Defender of the faith frees a holy site',
    covers: ['DEF-3'],
    start: () => world({ red: { areas: ['syria'], has: defender, leaders: { syria: ['artist'] }, ...army('syria') }, blue: { areas: ['arabia', 'palestine'], has: ['islam'] }, markers: [['red', 'manoeuvre'], ['green', 'civilise']] }),
    script: takes(true, 'red', 'Red', 'syria', 'palestine', 'Red defends Christianity; Palestine is one of its sites, and Blue is Muslim.', gainsGlory('red', 1)),
  },
  {
    id: 'DEF-3b',
    title: 'The Defender of the faith takes a site from its own faith: nothing',
    covers: ['DEF-3'],
    start: () => world({ red: { areas: ['syria'], has: defender, leaders: { syria: ['artist'] }, ...army('syria') }, blue: { areas: ['arabia', 'palestine'], has: ['christianity'] }, markers: [['red', 'manoeuvre'], ['green', 'civilise']] }),
    script: takes(true, 'red', 'Red', 'syria', 'palestine', 'Red defends Christianity; Palestine is one of its sites, but Blue is Christian too.', gainsGlory('red', 0)),
  },
  {
    id: 'DEF-4a',
    title: 'The Defender of the faith ends an empire of another faith',
    covers: ['DEF-4'],
    start: () => world({ red: { areas: ['rome'], has: defender, leaders: { rome: ['artist'] }, ...army('rome') }, blue: { areas: ['apulia'], has: ['islam'] }, markers: [['red', 'manoeuvre'], ['green', 'civilise']] }),
    script: takes(true, 'red', 'Red', 'rome', 'apulia', 'It is the last area of Blue, which is Muslim.', gainsGlory('red', 1)),
  },
  {
    id: 'DEF-5a',
    title: 'Another faith takes a holy site: the Defender loses glory',
    covers: ['DEF-5'],
    start: () => world({ red: { areas: ['rome'], has: defender, leaders: { rome: ['artist'] } }, blue: { areas: ['syria'], has: ['judaism'], ...army('syria') }, orange: { areas: ['arabia', 'palestine'] }, markers: [['blue', 'manoeuvre'], ['green', 'civilise']] }),
    script: takes(false, 'blue', 'Blue', 'syria', 'palestine', 'Blue is Jewish, Orange has no religion, and Palestine is a site of Christianity.', gainsGlory('red', -1), has('red', 'defenderOfFaith')),
  },
  {
    id: 'DEF-6a',
    title: 'Another faith ends an empire of the faith: the Defender loses glory',
    covers: ['DEF-6'],
    start: () => world({ red: { areas: ['rome'], has: defender, leaders: { rome: ['artist'] } }, blue: { areas: ['greece'], has: ['judaism'], ...army('greece') }, orange: { areas: ['achaea'], has: ['christianity'] }, markers: [['blue', 'manoeuvre'], ['green', 'civilise']] }),
    script: takes(false, 'blue', 'Blue', 'greece', 'achaea', 'It is the last area of Orange, which is Christian.', gainsGlory('red', -1)),
  },
  {
    id: 'DEF-7a',
    title: 'The Defender of the faith can’t change the order of its religions',
    covers: ['DEF-7'],
    start: () => world({ red: { areas: ['rome', 'syria'], age: 4, has: defender, leaders: { rome: ['religious'] } }, blue: { areas: ['egypt'], has: ['judaism'] }, markers: [['red', 'civilise']], options: { deusVult: true } }),
    script: [
      play('Red civilises. With Deus Vult! an empire may have two religions.', flip('red', 'civilise')),
      refuse('Red adopts Judaism from Blue and wants to put it first.', by('red', { type: 'ADOPT', artefact: 'judaism', fromEmpireId: 'blue', order: ['judaism', 'christianity'] }), /can’t change the order/),
      play('It may adopt it as its second.', by('red', { type: 'ADOPT', artefact: 'judaism', fromEmpireId: 'blue' }), has('red', 'judaism'), check('Christianity is still its dominant religion', (s) => s.game.empires.red.cardArtefacts[0], 'christianity')),
    ],
  },
  {
    id: 'DEF-8a',
    title: 'Declaring a holy war',
    covers: ['DEF-8', 'DEF-9'],
    start: () => world({ red: { areas: ['rome'], age: 4, has: defender, leaders: { rome: ['artist'] } }, blue: { areas: ['egypt'], has: ['islam'] }, green: { areas: ['honshu'], age: 4 }, orange: { areas: ['greece'], has: ['judaism', 'christianity'] }, markers: [['red', 'civilise']] }),
    script: [
      play('Red, Defender of Christianity, civilises.', flip('red', 'civilise')),
      refuse('A holy war on Honshu: Green has no religion.', declare('red', 'honshu'), /Religious empire/),
      refuse('On Greece: Orange is Jewish first, but Christian too.', declare('red', 'greece'), /no holy war there/),
      play('On Egypt: Blue is Muslim.', declare('red', 'egypt'), holyWarIn('egypt')),
      refuse('It took the place of adopting, so Red can’t adopt now.', by('red', { type: 'ADOPT', artefact: 'judaism', fromEmpireId: 'orange' }), /adoption|already/i),
    ],
  },
  ...([
    ['DEF-10a', 'A holy war: +1 and +1 for the faithful in its area', ['DEF-10'], 'apulia', [], 'The holy war is in Apulia itself.', 1],
    ['DEF-10b', 'A holy war: +1 and +1 next to its area too', ['DEF-10'], 'sicily', [], 'The holy war is in Sicily, next to Apulia.', 1],
    ['DEF-10c', 'A holy war: nothing further away', ['DEF-10'], 'carthage', [], 'The holy war is in Carthage, not next to Apulia.', 0],
    ['DEF-12a', 'A holy war doesn’t draw in an empire with Renaissance', ['DEF-12'], 'apulia', ['renaissance'], 'The holy war is in Apulia, but Red has Renaissance.', 0],
  ] as const).map(([id, title, covers, at, more, why, plus]): EffectCase => ({
    id,
    title,
    covers: [...covers],
    start: () => world({ red: { areas: ['rome'], has: ['christianity', ...more], units: { rome: [['spear', 4]] } }, blue: { areas: ['apulia', 'sicily', 'carthage'], has: ['islam'], units: { apulia: [['spear', 3]] } }, orange: { areas: ['greece'], has: defender, leaders: { greece: ['artist'] } }, markers: [['red', 'manoeuvre'], ['orange', 'manoeuvre']], edit: war(at) }),
    script: [
      play('Red, a Christian empire, manoeuvres.', flip('red', 'manoeuvre')),
      play('It converts nobody first.', noPower('red')),
      play('Three Spears attack Apulia.', march('red', 'rome', ['apulia'], { count: 3 })),
      play('Red has finished moving.', endMovement('red')),
      until(`The first round is fought. ${why}`, firstRound, fought(`Red’s Spears fight with ${2 + plus} in front and ${2 + plus} in support`, 'active', [0, 1].map(() => ({ front: 2 + plus, support: 2 + plus }))), fought('Blue’s Spears, who are Muslim, with 2 and 2', 'defender', [0, 1].map(() => ({ front: 2, support: 2 })))),
    ],
  })),
  {
    id: 'DEF-11a',
    title: 'Idle during a holy war',
    covers: ['DEF-11', 'DEF-12'],
    start: () => world({ red: { areas: ['rome'], age: 4, has: defender, leaders: { rome: ['artist'] } }, blue: { areas: ['egypt'], age: 4, has: ['christianity', 'renaissance'] }, green: { areas: ['honshu'], age: 4, has: ['islam'] }, orange: { areas: ['greece'], age: 4, has: ['christianity'] }, markers: [['red', 'manoeuvre'], ['red', 'civilise']], edit: war('honshu') }),
    script: [
      play('Red, the Defender, manoeuvres. The holy war is on Green, in Honshu.', flip('red', 'manoeuvre')),
      play('Red moves nothing, but it did manoeuvre, and that ends the Manoeuvre action. Orange, Christian too, did nothing; Blue is Christian but has Renaissance; Green is Muslim.', endMovement('red'), gainsGlory('red', 0), gainsGlory('orange', -2), gainsGlory('blue', 0), gainsGlory('green', 0)),
    ],
  },
  {
    id: 'DEF-13a',
    title: 'Winning a holy war: glory for the area, its city and the site',
    covers: ['DEF-13', 'DEF-14'],
    start: () => world({ red: { areas: ['rome'], has: defender, leaders: { rome: ['artist'] } }, blue: { areas: ['arabia', 'palestine'], has: ['islam'], cities: { palestine: 3 } }, orange: { areas: ['syria'], has: ['christianity'], ...army('syria') }, markers: [['orange', 'manoeuvre'], ['green', 'civilise']], edit: war('palestine') }),
    script: takes(true, 'orange', 'Orange', 'syria', 'palestine', 'Orange is Christian; the holy war is in Palestine, which has a city and is a site of Christianity.', gainsGlory('orange', 3), holyWarIn(null), holyWarOnCard('orange', true)),
  },
  {
    id: 'DEF-13b',
    title: 'Winning a holy war for an area with neither',
    covers: ['DEF-13', 'DEF-14'],
    start: () => world({ red: { areas: ['rome'], has: defender, leaders: { rome: ['artist'] } }, blue: { areas: ['palestine', 'arabia'], has: ['islam'] }, orange: { areas: ['mesopotamia'], has: ['christianity'], ...army('mesopotamia') }, markers: [['orange', 'manoeuvre'], ['green', 'civilise']], edit: war('arabia') }),
    script: takes(true, 'orange', 'Orange', 'mesopotamia', 'arabia', 'Orange is Christian; the holy war is in Arabia, which has no city and is no site of Christianity.', gainsGlory('orange', 1), holyWarIn(null), holyWarOnCard('orange', true)),
  },
  {
    id: 'DEF-17a',
    title: 'Another faith takes the holy war’s area',
    covers: ['DEF-17'],
    start: () => world({ red: { areas: ['rome'], has: defender, leaders: { rome: ['artist'] } }, blue: { areas: ['palestine', 'arabia'], has: ['islam'] }, orange: { areas: ['mesopotamia'], has: ['judaism'], ...army('mesopotamia') }, markers: [['orange', 'manoeuvre'], ['green', 'civilise']], edit: war('arabia') }),
    script: takes(false, 'orange', 'Orange', 'mesopotamia', 'arabia', 'Orange is Jewish.', gainsGlory('orange', 0), holyWarIn('arabia'), holyWarOnCard('orange', false)),
  },
  {
    id: 'DEF-15a',
    title: 'A holy war on the card goes with the age',
    covers: ['DEF-15'],
    start: () => world({ red: { areas: ['rome'], level: 28, has: ['christianity'] }, blue: { areas: ['greece'] }, markers: [['red', 'destiny']], edit: (g) => { g.empires.red.holyWarOnCard = 'christianity' } }),
    script: [until('The turn is played out. Free progress takes Red from age 4 to age 5.', nextTurn, holyWarOnCard('red', false))],
  },
  {
    id: 'DEF-16a',
    title: 'A holy war on the card goes with the religion',
    covers: ['DEF-16'],
    start: () => world({ red: { areas: ['rome'], has: ['christianity'] }, blue: { areas: ['greece'] }, markers: [['red', 'civilise']], edit: (g) => { g.empires.red.holyWarOnCard = 'christianity' } }),
    script: [play('Red civilises, with a holy war on its card.', flip('red', 'civilise'), holyWarOnCard('red', true)), play('It discards Christianity.', by('red', { type: 'DISCARD_FAITH', artefact: 'christianity' }), holyWarOnCard('red', false))],
  },
  {
    id: 'DEF-18a',
    title: 'A holy war ends as its victim takes up the faith',
    covers: ['DEF-18'],
    start: () => world({ red: { areas: ['rome'], has: defender, leaders: { rome: ['artist'] } }, blue: { areas: ['egypt'], has: ['judaism'] }, orange: { areas: ['syria'], has: ['christianity'] }, markers: [['blue', 'civilise']], options: { deusVult: true }, edit: war('egypt') }),
    script: [play('Blue civilises. A holy war of the Christians is on in its Egypt. With Deus Vult! an empire may have two religions.', flip('blue', 'civilise'), holyWarIn('egypt')), play('Blue adopts Christianity from Orange.', by('blue', { type: 'ADOPT', artefact: 'christianity', fromEmpireId: 'orange' }), has('blue', 'christianity'), holyWarIn(null))],
  },
  {
    id: 'DEF-19a',
    title: 'A holy war ends as its victim enters another age',
    covers: ['DEF-19'],
    start: () => world({ red: { areas: ['rome'], has: ['christianity', 'defenderOfFaith', 'renaissance'], age: 4, leaders: { rome: ['artist'] } }, blue: { areas: ['egypt'], level: 28, has: ['judaism'] }, markers: [['red', 'destiny']], edit: war('egypt') }),
    script: [until('The turn is played out. Free progress takes Blue from age 4 to age 5.', nextTurn, holyWarIn(null), has('red', 'defenderOfFaith'))],
  },
  {
    id: 'DEF-20a',
    title: 'The Defender gives up its religion',
    covers: ['DEF-20', 'DEF-26'],
    start: () => world({ red: { areas: ['rome'], has: defender, leaders: { rome: ['artist'] } }, blue: { areas: ['egypt'], has: ['judaism'] }, markers: [['red', 'civilise']], edit: war('egypt') }),
    script: [play('Red, the Defender of Christianity, civilises.', flip('red', 'civilise')), play('It discards Christianity: the Defender goes too, and the holy war with it.', by('red', { type: 'DISCARD_FAITH', artefact: 'christianity' }), hasNot('red', 'defenderOfFaith'), holyWarIn(null))],
  },
  {
    id: 'DEF-21a',
    title: 'A holy war counts as an artefact of its victim',
    covers: ['DEF-21'],
    start: () => world({ red: { areas: ['rome'], has: ['renaissance', 'christianity'], onMap: { rome: ['forum'] } }, blue: { areas: ['egypt'], card: 1, has: ['judaism'], onMap: { egypt: ['forum'] } }, markers: [['red', 'destiny']], edit: war('egypt') }),
    script: [until('The turn is played to its Harvest. Blue’s card pays 2 for the most artefacts. Red and Blue each have one on the map; the holy war is Blue’s second.', nextTurn, harvested('blue', 'artefacts', 2))],
  },
  {
    id: 'DEF-22a',
    title: 'The faithful vote the Defender out',
    covers: ['DEF-22'],
    start: () => world({ red: { areas: ['rome'], has: defender, leaders: { rome: ['artist'] } }, blue: { areas: ['egypt'], has: ['christianity'] }, orange: { areas: ['greece'], has: ['christianity'] }, markers: [['blue', 'civilise']] }),
    script: [play('Blue civilises. Red is the Defender of Christianity; Blue and Orange are Christian too.', flip('blue', 'civilise')), play('Blue calls a vote: 2 against the Defender, 1 for.', vote('blue'), hasNot('red', 'defenderOfFaith'), gainsGlory('blue', 0))],
  },
  {
    id: 'DEF-22b',
    title: 'A holy site is a vote more',
    covers: ['DEF-22'],
    start: () => world({ red: { areas: ['rome'], has: defender, leaders: { rome: ['artist'] } }, blue: { areas: ['egypt', 'palestine'], has: ['christianity'] }, markers: [['blue', 'civilise']] }),
    script: [play('Blue civilises. Red is the Defender of Christianity; Blue is Christian and holds Palestine, a site.', flip('blue', 'civilise')), play('Blue calls a vote: 2 against, 1 for.', vote('blue'), hasNot('red', 'defenderOfFaith'))],
  },
  {
    id: 'DEF-23a',
    title: 'A vote against the Defender fails',
    covers: ['DEF-22', 'DEF-23'],
    start: () => world({ red: { areas: ['rome'], has: defender, leaders: { rome: ['artist'] } }, blue: { areas: ['egypt'], has: ['christianity'] }, markers: [['blue', 'civilise']] }),
    script: [play('Blue civilises. Red is the Defender of Christianity; Blue is the only other Christian empire.', flip('blue', 'civilise')), play('Blue calls a vote: 1 against, 1 for. That isn’t more than half.', vote('blue'), has('red', 'defenderOfFaith'), gainsGlory('blue', -1))],
  },
  {
    id: 'DEF-24a',
    title: 'The Defender has no leader left',
    covers: ['DEF-24'],
    start: () => world({ red: { areas: ['rome', 'apulia'], has: defender, leaders: { apulia: ['artist'] } }, blue: { areas: ['sicily'], has: ['christianity'], ...army('sicily') }, markers: [['blue', 'manoeuvre'], ['green', 'civilise']] }),
    script: takes(false, 'blue', 'Blue', 'sicily', 'apulia', 'Red’s only leader is there.', hasNot('red', 'defenderOfFaith')),
  },
  {
    id: 'DEF-25a',
    title: 'The Defender loses a holy site',
    covers: ['DEF-5', 'DEF-25'],
    start: () => world({ red: { areas: ['rome', 'palestine'], has: defender, leaders: { rome: ['artist'] } }, blue: { areas: ['syria'], has: ['judaism'], ...army('syria') }, markers: [['blue', 'manoeuvre'], ['green', 'civilise']] }),
    script: takes(false, 'blue', 'Blue', 'syria', 'palestine', 'Palestine, a site of Christianity, is Red’s, its Defender. Blue is Jewish.', hasNot('red', 'defenderOfFaith'), gainsGlory('red', -1)),
  },
  {
    id: 'DEF-27a',
    title: 'The Defender enters age 7',
    covers: ['DEF-27'],
    start: () => world({ red: { areas: ['rome'], level: 42, has: defender, leaders: { rome: ['artist'], }, }, blue: { areas: ['egypt'] }, markers: [['red', 'destiny']] }),
    script: [until('The turn is played out. Free progress takes Red from age 6 to age 7.', nextTurn, check('Red is on level 43', (s) => s.game.empires.red.level, 43), hasNot('red', 'defenderOfFaith'), has('red', 'christianity'))],
  },
]
