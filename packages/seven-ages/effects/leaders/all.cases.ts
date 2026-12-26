// What holds for every leader: how one is promoted, removed and lost, where it
// goes, and what two of one type bring.

import { LEADER_CUP } from '../../src/data/leaders.ts'
import type { GameState } from '../../src/rules.ts'
import type { LeaderType } from '../../src/types.ts'
import { by, check, endAction, flip, gainsLevels, holds, idOf, look, lucky, nextTurn, march, Name, play, playArtefact, refuse, until, unitsIn, world, gainsGlory, type EffectCase, type Seat } from '../kit.ts'
import { inHand } from '../faiths/parts.ts'
import { attack, beforeStart, fightOver, orders, rise } from '../specials/parts.ts'
import { counted, draw, keepLeader, leaderAt, promote, retire } from './parts.ts'

const leaders = (seat: Seat, n: number) => check(`${Name(seat)} has ${n || 'no'} leader${n === 1 ? '' : 's'}`, (s) => Object.values(s.game.leaders).filter((l) => l.empireId === idOf(s.game, seat)).length, n)
const drawn = (what: 'leader' | 'none') => check(what === 'none' ? 'It is a “no leader”' : 'It is a leader', (s) => {
  const id = s.game.step.kind === 'civilise' ? s.game.step.drawnLeader : null
  return id && (LEADER_CUP.find((l) => l.id === id)!.types.length ? 'leader' : 'none')
}, what)
/** The Romans, whose Leader number is 4, or the Lombards of Italy with 2, civilising. */
const civilising = (card: number, own: Record<string, LeaderType[]> = {}, age = 2) => () => world({ red: { card, areas: ['rome', 'apulia'], age, leaders: own }, blue: { areas: ['greece'], age }, markers: [['red', 'civilise'], ['red', 'wild']] })
const begin = play('Red civilises.', flip('red', 'civilise'))
const oldAge = (id: string, title: string, level: number, step: number): EffectCase => ({
  id,
  title,
  covers: ['LGE-12'],
  start: () => world({ red: { areas: ['rome', 'apulia'], level, leaders: { rome: ['artist'], apulia: ['builder'] } }, blue: { areas: ['greece'], level: 20, card: step < 0 ? 119 : undefined, units: { greece: [['spear', 9]] } }, markers: [step < 0 ? ['blue', 'manoeuvre'] : ['green', 'destiny'], ['green', 'civilise']] }),
  script: [until('The turn goes on to its Free progress: Red enters the next age, and both its leaders are gone.', (s) => s.game.empires.red.level !== level || s.game.step.kind === 'markers', gainsLevels('red', step), leaders('red', 0))],
})

export const cases: EffectCase[] = [
  {
    id: 'LGE-1a',
    title: 'Promoting a leader, up to the Leader number',
    covers: ['LGE-1', 'LGE-3'],
    start: civilising(12, { rome: ['artist', 'builder', 'scientist'] }),
    script: [begin, play('Red, the Romans, have 3 leaders and a Leader number of 4: they promote Caesar.', promote('Caesar', 'rome'), leaderAt('Caesar', 'rome'), leaders('red', 4)), refuse('Another would be one too many, and only one may be promoted in a Civilise.', promote('Jesus', 'rome'), /Only one leader/)],
  },
  {
    id: 'LGE-2a',
    title: 'As many leaders as the Leader number',
    covers: ['LGE-2'],
    start: civilising(12, { rome: ['artist', 'builder', 'scientist', 'explorer'] }),
    script: [begin, refuse('Red, the Romans, have 4 leaders already, their Leader number.', promote('Caesar', 'rome'), /as many leaders as/)],
  },
  {
    id: 'LGE-3a',
    title: 'One promotion in a Civilise',
    covers: ['LGE-3'],
    start: civilising(12),
    script: [begin, play('Red promotes Caesar.', promote('Caesar', 'rome')), refuse('It can’t promote Jesus too.', promote('Jesus', 'rome'), /Only one leader/), refuse('Nor draw a leader from the cup.', draw('red'), /Only one leader/)],
  },
  {
    id: 'LGE-4a',
    title: 'Removing a leader and promoting another',
    covers: ['LGE-4', 'LGE-5'],
    start: civilising(12, { rome: ['artist', 'builder', 'scientist', 'explorer'] }),
    script: [begin, play('Red removes its Artist.', retire('Artist'), leaders('red', 3)), refuse('It can’t remove its Builder too.', retire('Builder'), /Only one leader may be removed/), play('It promotes Caesar.', promote('Caesar', 'rome'), leaders('red', 4))],
  },
  {
    id: 'LGE-6a',
    title: 'A named leader’s age',
    covers: ['LGE-6'],
    start: civilising(37, {}, 5),
    script: [begin, refuse('Red, the English, are in age 5: Shakespeare is a leader of age 4.', promote('Shakespeare', 'rome'), /isn’t a leader of/), refuse('Darwin is one of age 6.', promote('Darwin', 'rome'), /isn’t a leader of/), play('Newton is one of age 5.', promote('Newton', 'rome'), leaderAt('Newton', 'rome'))],
  },
  {
    id: 'LGE-7a',
    title: 'A named leader appears once',
    covers: ['LGE-7', 'LGE-11'],
    start: civilising(12),
    script: [
      begin,
      play('Red promotes Caesar.', promote('Caesar', 'rome')),
      play('Red ends its Civilise.', endAction('red')),
      play('With its Wild card it civilises once more.', by('red', (s: GameState) => ({ type: 'FLIP' as const, markerId: s.game.markers.find((m) => m.face === 'wild')!.id, as: 'civilise' as const }))),
      play('It removes Caesar: he leaves the game.', retire('Caesar'), leaderAt('Caesar', null)),
      refuse('He can’t come back.', promote('Caesar', 'rome'), /already appeared|once/),
    ],
  },
  {
    id: 'LGE-8a',
    title: 'Drawing a leader',
    covers: ['LGE-8'],
    start: civilising(44, {}, 3),
    script: [
      begin,
      lucky(1, play('Red picks a leader from the cup.', draw('red'), drawn('leader'))),
      play('It doesn’t want that one and puts it back.', keepLeader('red', false), leaders('red', 0)),
      lucky(2, play('It picks again: twice in all, as its Leader number is 2.', draw('red'), drawn('leader'))),
      play('It doesn’t want that one either.', keepLeader('red', false), leaders('red', 0)),
      refuse('It can’t pick a third time.', draw('red'), /at most 2 times/),
    ],
  },
  {
    id: 'LGE-8b',
    title: 'Keeping the leader drawn',
    covers: ['LGE-8', 'LGE-10'],
    start: civilising(44, {}, 3),
    script: [begin, lucky(1, play('Red picks a leader from the cup.', draw('red'), drawn('leader'))), refuse('It can’t go to Greece, Blue’s.', keepLeader('red', true, 'greece'), /controls/), play('Red puts it in Apulia.', keepLeader('red', true, 'apulia'), leaders('red', 1), check('It is in Apulia', (s) => Object.values(s.game.leaders)[0].area, 'apulia'))],
  },
  {
    id: 'LGE-9a',
    title: 'A “no leader” from the cup',
    covers: ['LGE-9'],
    start: civilising(44, {}, 3),
    script: [begin, lucky(71271, play('Red picks from the cup.', draw('red'), drawn('none'))), refuse('It can’t be kept.', keepLeader('red', true, 'rome'), /must be returned/), play('It goes back, and Red may pick once more.', keepLeader('red', false)), lucky(1, play('It does.', draw('red'), drawn('leader')))],
  },
  {
    id: 'LGE-10a',
    title: 'Where a new leader goes',
    covers: ['LGE-10'],
    start: civilising(12),
    script: [begin, refuse('Caesar can’t start in Greece, Blue’s.', promote('Caesar', 'greece'), /controls/), refuse('Nor in Cisalpine, nobody’s.', promote('Caesar', 'cisalpine'), /controls/), play('Any area of the Romans will do: Apulia.', promote('Caesar', 'apulia'), leaderAt('Caesar', 'apulia'))],
  },
  {
    id: 'LGE-11a',
    title: 'An unnamed leader goes back to the cup',
    covers: ['LGE-11'],
    start: () => {
      const s = civilising(12)()
      return { ...s, game: { ...s.game, leaders: { x: { id: 'x', counter: 'ar-1', name: 'Artist', types: ['artist'], named: false, empireId: 'red', area: 'rome' } } } }
    },
    script: [begin, play('Red removes its Artist, whose counter goes back to the cup.', retire('Artist'), leaders('red', 0), check('He isn’t out of the game: only named leaders are', (s) => s.game.namedUsed.length, 0))],
  },
  oldAge('LGE-12a', 'Old age: the next age', 14, 1),
  {
    id: 'LGE-12b',
    title: 'Old age: back into an earlier age',
    covers: ['LGE-12'],
    start: () => world({ red: { areas: ['rome', 'apulia'], level: 24, disordered: ['apulia'], leaders: { rome: ['artist', 'builder'] } }, blue: { areas: ['greece'], age: 4 }, markers: [['red', 'civilise']], hands: { red: ['revolution'] } }),
    script: [begin, play('Red plays Revolution on itself and falls back 2 levels, from age 4 to age 3: its leaders are gone.', playArtefact('red', 'revolution'), check('Red is in an earlier age', (s) => s.game.empires.red.level < 23), leaders('red', 0))],
  },
  {
    id: 'LGE-13a',
    title: 'A leader without troops',
    covers: ['LGE-13'],
    start: () => world({ red: { areas: ['rome', 'cisalpine'], leaders: { cisalpine: ['artist'] } }, blue: { areas: ['alps'], units: { alps: [['spear', 8]] } }, markers: [['blue', 'manoeuvre'], ['red', 'civilise']] }),
    script: [...attack('blue', 'alps', 'cisalpine', 7), until('The battle is fought out: Red’s last unit in Cisalpine is lost, and the Artist with it.', fightOver, holds('blue', 'cisalpine'), leaders('red', 0))],
  },
  {
    id: 'LGE-14a',
    title: 'Leaders travel with units',
    covers: ['LGE-14'],
    start: () => world({ red: { areas: ['rome'], units: { rome: [['spear', 3]] }, leaders: { rome: ['artist'] } }, blue: { areas: ['greece'] }, markers: [['red', 'manoeuvre']] }),
    script: [
      play('Red manoeuvres.', flip('red', 'manoeuvre')),
      refuse('The Artist can’t go to Apulia alone.', by('red', (s) => ({ type: 'MOVE', unitIds: [], leaderIds: Object.keys(s.game.leaders), path: ['apulia'] })), /at least one unit/),
      play('He goes with a Spear.', march('red', 'rome', ['apulia'], { count: 1, leaders: true }), leaderAt('Artist', 'apulia'), unitsIn('red', 'apulia', 1)),
    ],
  },
  {
    id: 'LGE-15a',
    title: 'Not with a Nuke',
    covers: ['LGE-15'],
    start: () => world({ red: { areas: ['rome'], age: 7, units: { rome: [['rifle', 1], ['nuke', 1], ['starwars', 1]] }, leaders: { rome: ['artist'] } }, blue: { areas: ['greece'], age: 7 }, markers: [['red', 'manoeuvre']], options: { kingdomsUnits: true } }),
    script: [play('Red manoeuvres.', flip('red', 'manoeuvre')), ...(['nuke', 'starwars'] as const).map((type) => refuse(`The Artist can’t go with a ${type === 'nuke' ? 'Nuke' : 'Star Wars'}.`, march('red', 'rome', ['apulia'], { type, leaders: true }), /can’t accompany/))],
  },
  // Two of one type in one area bring what one does.
  ...([
    ['LGE-16a', { rome: ['artist', 'artist'] }, 'Red’s 2 Artists are both in Rome: 1 glory', 1],
    ['LGE-16b', { rome: ['artist'], apulia: ['artist'] }, 'Red’s 2 Artists are in Rome and in Apulia: 2 glory', 2],
  ] as [string, Record<string, LeaderType[]>, string, number][]).map(([id, own, say, n]): EffectCase => ({
    id,
    title: `Two Artists in ${n === 1 ? 'one area' : 'two areas'}, near a new artefact`,
    covers: ['LGE-16'],
    start: () => world({ red: { areas: ['rome', 'apulia'], leaders: own }, blue: { areas: ['greece'] }, markers: [['blue', 'civilise']], hands: { blue: ['greatWall'] } }),
    script: [play('Blue civilises, with the Great Wall in hand.', flip('blue', 'civilise')), play(`Blue puts it in Greece, in Red’s Range. ${say}.`, playArtefact('blue', 'greatWall', 'blue', 'greece'), gainsGlory('red', n))],
  })),
  ...([
    ['LGE-16c', { rome: ['religious', 'religious'] }, 'Its 2 Religious leaders are both in Rome, with a city of 1: 2 more than its 2 areas', 4],
    ['LGE-16d', { rome: ['religious'], apulia: ['religious'] }, 'Its Religious leaders are in Rome, with a city of 1, and in Apulia, with none: 3 more than its 2 areas', 5],
  ] as [string, Record<string, LeaderType[]>, string, number][]).map(([id, own, say, n]): EffectCase => ({
    id,
    title: `Two Religious leaders in ${n === 4 ? 'one area' : 'two areas'} at Harvest`,
    covers: ['LGE-16'],
    start: () => world({ red: { card: 24, areas: ['rome', 'apulia'], has: ['islam'], leaders: own }, blue: { areas: ['greece'], has: ['islam'] }, markers: [['red', 'destiny']] }),
    script: [until(`The turn is played to its Harvest. Red counts for the glory from Islam. ${say}.`, nextTurn, counted('red', 'islam', n))],
  })),
  {
    id: 'LGE-16e',
    title: 'Two Builders in one area',
    covers: ['LGE-16'],
    start: () => world({ red: { areas: ['rome', 'apulia'], leaders: { apulia: ['builder', 'builder'] } }, blue: { areas: ['greece'] }, markers: [['red', 'civilise']] }),
    script: [begin, play('A Builder raises a fort in Apulia.', by('red', { type: 'BUILDER', area: 'apulia', what: 'fort' })), refuse('The other can’t build a city there too.', by('red', { type: 'BUILDER', area: 'apulia', what: 'city' }), /No unused Builder/)],
  },
  ...([
    ['LGE-16f', { rome: ['philosopher', 'philosopher'] }, 'both in Rome: 1 card more than 6', 7],
    ['LGE-16g', { rome: ['philosopher'], apulia: ['philosopher'] }, 'in Rome and Apulia: 2 cards more than 6', 8],
  ] as [string, Record<string, LeaderType[]>, string, number][]).map(([id, own, say, n]): EffectCase => ({
    id,
    title: `Two Philosophers in ${n === 7 ? 'one area' : 'two areas'}`,
    covers: ['LGE-16'],
    start: () => world({ red: { areas: ['rome', 'apulia'], leaders: own }, blue: { areas: ['greece'] }, markers: [['red', 'destiny'], ['green', 'civilise']] }),
    script: [play('Red has a Destiny.', flip('red', 'destiny')), play(`It draws. Its 2 Philosophers are ${say}.`, by('red', { type: 'DESTINY', discard: [] }), inHand('red', n))],
  })),
  {
    id: 'LGE-17a',
    title: 'A leader of several types',
    covers: ['LGE-17'],
    start: civilising(15),
    script: [
      begin,
      play('Red, the Macedonians, promotes Alexander, a Builder, a Strategist and a Tactician.', promote('Alexander', 'rome')),
      play('As a Builder he raises a fort in Rome.', by('red', { type: 'BUILDER', area: 'rome', what: 'fort' }), check('Rome has a fort', (s) => s.game.areas.rome.fort)),
      look('He is a Strategist and a Tactician as well.', check('His other types', (s) => Object.values(s.game.leaders)[0].types.filter((t) => t !== 'builder'), ['strategist', 'tactician'])),
    ],
  },
  {
    id: 'LGE-18a',
    title: 'A named leader at set-up',
    covers: ['LGE-18', 'LGE-19'],
    start: () => beforeStart({ no: 12, age: 2 }),
    script: [
      ...rise({ no: 12, age: 2 }),
      ...orders('red', [['spear', 2]], 'rome'),
      refuse('Caesar can’t start in Apulia, not a start area of the Romans.', by('red', { type: 'SETUP_LEADER', name: 'Caesar', area: 'apulia' }), /start area/),
      play('Red puts Caesar in Rome, for nothing.', by('red', { type: 'SETUP_LEADER', name: 'Caesar', area: 'rome' }), leaderAt('Caesar', 'rome'), check('It cost nothing', (now, before) => Object.values(now.game.empires).find((e) => e.owner === 'p1')!.money === Object.values(before.game.empires).find((e) => e.owner === 'p1')!.money)),
      refuse('Jesus can’t come too: one leader.', by('red', { type: 'SETUP_LEADER', name: 'Jesus', area: 'rome' }), /Only one named leader/),
    ],
  },
]
