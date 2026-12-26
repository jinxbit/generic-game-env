// Environmental sustainability and the climate clock it starts.

import { answer, asks, check, endAction, flip, gainsGlory, gainsMoney, harvested, has, nextTurn, play, playArtefact, refuse, until, waitsFor, world, type EffectCase, type EmpireSpec, type ScriptStep, type Seat, type WorldSpec } from '../kit.ts'

const clock = (n: number | null) => check(n === null ? 'The climate clock is off its track' : `The climate clock is on ${n}`, (s) => s.game.climateClock, n)
const collapsed = (yes: boolean) => check(yes ? 'The climate has collapsed' : 'The climate holds', (s) => s.game.climateCollapsed, yes)

/** Everyone holds one fertile area with a city of 1: an income of 4, 1 of which goes to its unit. */
const everyone = (red: Partial<EmpireSpec> = {}): Omit<WorldSpec, 'markers'> => ({
  red: { areas: ['rome'], age: 7, onMap: { rome: ['environmentalSustainability'] }, ...red },
  blue: { areas: ['carthage'], age: 7 },
  green: { areas: ['sicily'], age: 7 },
  orange: { areas: ['syria'], age: 7 },
})

/** An empire turns over its Production marker, answers whether it halves, and builds nothing. */
const produces = (seat: Seat, name: string, pick: 'halve' | 'full', at: number): ScriptStep[] => [
  play(`${name} produces, and is asked whether to halve its income.`, flip(seat, 'production'), asks('climate'), waitsFor(seat)),
  play(pick === 'halve' ? `${name} halves it: 2, less 1 for its unit.` : `${name} takes it all: 4, less 1 for its unit.`, answer(seat, pick), gainsMoney(seat, pick === 'halve' ? 1 : 3), clock(at)),
  play(`${name} ends its Production.`, endAction(seat)),
]
const redProduces = (at: number): ScriptStep[] => [
  play('Red produces. Its income is halved without asking: 2, less 1 for its unit.', flip('red', 'production'), asks(null), gainsMoney('red', 1), gainsGlory('red', 1), clock(at)),
  play('Red ends its Production.', endAction('red')),
]

/** What a single producing empire earns after the climate has collapsed. */
const after = (o: { id: string; title: string; covers: string[]; areas: string[]; cities?: Record<string, number>; say: string; gains: number }): EffectCase => ({
  id: o.id,
  title: o.title,
  covers: o.covers,
  start: () => world({ red: { areas: ['rome'], age: 7 }, blue: { areas: o.areas, age: 7, ...(o.cities ? { cities: o.cities } : {}) }, markers: [['blue', 'production']], edit: (g) => { g.climateClock = 0; g.climateCollapsed = true } }),
  script: [play(o.say, flip('blue', 'production'), asks(null), gainsMoney('blue', o.gains), clock(0))],
})

export const cases: EffectCase[] = [
  {
    id: 'ENV-2a',
    title: 'Environmental sustainability: not while the clock is on its track',
    covers: ['ENV-2'],
    start: () => world({ red: { areas: ['rome'], age: 7, has: ['industrialRevolution'] }, blue: { areas: ['carthage'], age: 7 }, markers: [['red', 'civilise']], hands: { red: ['environmentalSustainability'] }, edit: (g) => { g.climateClock = 4 } }),
    script: [
      play('Red civilises, with Environmental sustainability in hand. The climate clock is on 4, though the artefact that started it is gone.', flip('red', 'civilise'), clock(4)),
      refuse('Red tries to play it.', playArtefact('red', 'environmentalSustainability', 'red', 'rome'), /climate/i),
    ],
  },
  {
    id: 'ENV-4a',
    title: 'Environmental sustainability: half the income, and 1 glory',
    covers: ['ENV-4', 'ENV-5'],
    start: () => world({ ...everyone(), markers: [['red', 'production']] }),
    script: [redProduces(5)[0]],
  },
  {
    id: 'ENV-5a',
    title: 'Environmental sustainability: still 1 glory once the clock is gone',
    covers: ['ENV-5', 'ENV-9'],
    start: () => world({ ...everyone(), markers: [['red', 'production']], edit: (g) => { g.climateClock = null } }),
    script: [play('Red produces. The climate is saved and the clock is gone: its whole income of 4, less 1 for its unit.', flip('red', 'production'), gainsMoney('red', 3), gainsGlory('red', 1), clock(null))],
  },
  {
    id: 'ENV-6a',
    title: 'The climate clock: every second empire in a row that halves moves it up',
    covers: ['ENV-6', 'ENV-8'],
    start: () => world({ ...everyone(), markers: [['red', 'production'], ['blue', 'production'], ['green', 'production'], ['orange', 'production']] }),
    script: [...redProduces(5), ...produces('blue', 'Blue', 'halve', 6), ...produces('green', 'Green', 'halve', 6), ...produces('orange', 'Orange', 'halve', 7)],
  },
  {
    id: 'ENV-7a',
    title: 'The climate clock: each empire that doesn’t halve moves it down',
    covers: ['ENV-6', 'ENV-7', 'ENV-8'],
    start: () => world({ ...everyone(), markers: [['red', 'production'], ['blue', 'production'], ['green', 'production'], ['orange', 'production']] }),
    script: [...redProduces(5), ...produces('blue', 'Blue', 'full', 4), ...produces('green', 'Green', 'halve', 4), ...produces('orange', 'Orange', 'full', 3)],
  },
  {
    id: 'ENV-9a',
    title: 'The climate is saved',
    covers: ['ENV-9'],
    start: () => world({ ...everyone(), markers: [['red', 'production'], ['blue', 'production'], ['green', 'production']], edit: (g) => { g.climateClock = 9 } }),
    script: [
      ...redProduces(9),
      play('Blue produces, and is asked whether to halve its income.', flip('blue', 'production')),
      play('Blue halves it, the second in a row: the clock reaches 10.', answer('blue', 'halve'), clock(null), collapsed(false), has('red', 'environmentalSustainability')),
      play('Blue ends its Production.', endAction('blue')),
      play('Green produces, and isn’t asked any more: 4, less 1 for its unit.', flip('green', 'production'), asks(null), gainsMoney('green', 3)),
    ],
  },
  {
    id: 'ENV-10a',
    title: 'The climate collapses',
    covers: ['ENV-10'],
    start: () => world({ ...everyone(), markers: [['blue', 'production'], ['green', 'production']], edit: (g) => { g.climateClock = 1 } }),
    script: [
      play('Blue produces, and is asked whether to halve its income. The clock is on 1.', flip('blue', 'production')),
      play('Blue takes it all.', answer('blue', 'full'), gainsMoney('blue', 3), clock(0), collapsed(true)),
      play('Blue ends its Production.', endAction('blue')),
      play('Green produces. Sicily is a desert now and pays nothing; its city of 1 pays half, rounded up to 1; less 1 for its unit.', flip('green', 'production'), asks(null), gainsMoney('green', 0)),
    ],
  },
  after({ id: 'ENV-11a', title: 'After the collapse: fertile and forest are desert', covers: ['ENV-10', 'ENV-11'], areas: ['carthage', 'normandy'], cities: { carthage: 5, normandy: 1 }, say: 'Blue produces with Carthage, once fertile, and Normandy, once forest. The land pays nothing, the cities 5 and 1: 6, halved to 3, less 2 for the units.', gains: 1 }),
  after({ id: 'ENV-11b', title: 'After the collapse: jungle is forest and tundra is fertile', covers: ['ENV-10', 'ENV-11'], areas: ['iceland', 'burma'], cities: { iceland: 3 }, say: 'Blue produces with Iceland, once tundra, and Burma, once jungle. Iceland pays 3 as fertile land and 3 for its city, Burma 2 as forest: 8, halved to 4, less 2 for the units.', gains: 2 }),
  after({ id: 'ENV-12a', title: 'After the collapse: no money for grain and oil', covers: ['ENV-12'], areas: ['alaska', 'california'], cities: { alaska: 1 }, say: 'Blue produces with Alaska and California, which both have oil. Alaska pays 3 as fertile land and 1 for its city, California 2 as mountain, and the oil nothing: 6, halved to 3, less 2 for the units.', gains: 1 }),
  {
    id: 'ENV-13a',
    title: 'After the collapse: glory for oil',
    covers: ['ENV-13'],
    start: () => world({ red: { areas: ['rome'], age: 7 }, blue: { areas: ['alaska', 'california'], card: 33, age: 7 }, markers: [['red', 'destiny']], edit: (g) => { g.climateClock = 0; g.climateCollapsed = true } }),
    script: [until('The turn is played to its Harvest. Blue’s card pays for oil, and it has two areas with oil.', nextTurn, harvested('blue', 'oil', 2))],
  },
]
