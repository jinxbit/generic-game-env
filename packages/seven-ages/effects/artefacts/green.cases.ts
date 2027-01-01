// The green artefacts that go on the map, from the Forum to Machu Pichu.

import { answer, asks, battleOver, build, by, check, disordered, endAction, endMovement, firstRound, flip, gainsMoney, harvested, has, hasNot, holds, march, modifier, nextTurn, play, playArtefact, refuse, unitsIn, until, waitsFor, world, type EffectCase, type Seat } from '../kit.ts'
import type { ActionKind } from '../../src/types.ts'

const plusGo = (seat: Seat, action: ActionKind) => by(seat, { type: 'USE_PLUS_GO', as: action, empireId: seat })
const savedGoes = (seat: Seat, n: number) => check(`${seat === 'red' ? 'Red' : 'Blue'} has ${n || 'no'} saved +1 go${n === 1 ? '' : 'es'}`, (s) => s.game.empires[seat].plusGo, n)
const calm = (via: 'greatPyramid' | 'summerPalace', area: string) => by('red', { type: 'FREE_DISORDER', via, area })
const police = (area: string) => by('red', { type: 'REMOVE_DISORDER', area })
const giveUp = (seat: Seat, artefact: string) => by(seat, { type: 'DISCARD_FAITH', artefact })
const retreatAsked = (s: Parameters<typeof battleOver>[0]) => s.game.step.kind === 'conflicts' && s.game.step.conflict?.sub === 'retreat' && !s.game.window

const forum = { areas: ['rome', 'apulia'], onMap: { rome: ['forum'] } }

export const cases: EffectCase[] = [
  // ------------------------------------------------------------ Forum
  {
    id: 'FRM-2a',
    title: 'The Forum: passing an action for a +1 go',
    covers: ['FRM-2', 'FRM-6', 'FRM-9'],
    start: () => world({ red: forum, blue: { areas: ['greece'] }, markers: [['red', 'production'], ['red', 'civilise'], ['blue', 'production']] }),
    script: [
      play('Red turns over its Production marker and passes: no income and no upkeep.', flip('red', 'production', true), savedGoes('red', 1), gainsMoney('red', 0)),
      refuse('Red can’t spend it at once: it has only passed.', plusGo('red', 'trade'), /no \+1 go to spend now/),
      refuse('Blue has no Forum and can’t pass for a +1 go.', flip('blue', 'production', true), /Only an empire with a Forum/),
    ],
  },
  {
    id: 'FRM-3a',
    title: 'The Forum: a second action straight after the first',
    covers: ['FRM-3', 'FRM-4', 'FRM-5'],
    start: () => world({ red: forum, blue: { areas: ['greece'] }, markers: [['red', 'civilise']], edit: (g) => { g.empires.red.plusGo = 2 } }),
    script: [
      play('Red, with two +1 goes saved, civilises.', flip('red', 'civilise')),
      play('Red ends its Civilise.', endAction('red')),
      refuse('It can’t civilise again.', plusGo('red', 'civilise'), /must differ from the first/),
      play('It spends a +1 go on Production, whose turn is long past: 3 for Rome, 1 for its city and 2 for Apulia, less 2 for its units.', plusGo('red', 'production'), savedGoes('red', 1), gainsMoney('red', 4)),
      play('Red ends its Production.', endAction('red')),
      refuse('The other +1 go must wait for another turn.', plusGo('red', 'trade'), /no \+1 go to spend now/),
    ],
  },
  {
    id: 'FRM-3b',
    title: 'The Forum: a second action before its place in the turn',
    covers: ['FRM-3'],
    start: () => world({ red: forum, blue: { areas: ['greece'] }, markers: [['red', 'production'], ['blue', 'trade']], edit: (g) => { g.empires.red.plusGo = 1 } }),
    script: [
      play('Red produces.', flip('red', 'production')),
      play('Red ends its Production.', endAction('red')),
      play('It spends its +1 go on Civilise, before Blue’s Trade.', plusGo('red', 'civilise'), savedGoes('red', 0), check('Red is civilising', (s) => s.game.step.kind, 'civilise')),
      play('Red ends its Civilise, and it is Blue’s turn to trade.', endAction('red'), check('Trade is next', (s) => s.game.step.kind === 'flip' && s.game.step.action, 'trade')),
    ],
  },
  {
    id: 'FRM-7a',
    title: 'The Forum: no second action after a Vote',
    covers: ['FRM-7'],
    start: () => world({ red: { ...forum, has: ['christianity'] }, blue: { areas: ['greece'], has: ['christianity', 'heresy'] }, markers: [['red', 'civilise'], ['blue', 'discard']], deck: [0], edit: (g) => { g.empires.red.plusGo = 1 } }),
    script: [
      play('Red turns over its Civilise marker. The heresy among the Christians makes it a Vote, and the card picked is a 0: nobody loses a level.', flip('red', 'civilise')),
      until('The vote is over.', (s) => s.game.step.kind === 'flip', savedGoes('red', 1)),
      refuse('Red can’t spend its +1 go now.', plusGo('red', 'production'), /no \+1 go to spend now/),
    ],
  },
  {
    id: 'FRM-8a',
    title: 'The Forum: the saved goes are lost with it',
    covers: ['FRM-8'],
    start: () => world({ red: { areas: ['rome', 'apulia'], onMap: { apulia: ['forum'] }, cities: { apulia: 1 } }, blue: { areas: ['sicily'], units: { sicily: [['spear', 8]] } }, markers: [['blue', 'manoeuvre']], edit: (g) => { g.empires.red.plusGo = 3 } }),
    script: [
      play('Blue manoeuvres. Red has three +1 goes saved.', flip('blue', 'manoeuvre')),
      play('Seven units go to Apulia, where the Forum is.', march('blue', 'sicily', ['apulia'], { count: 7 })),
      play('Blue has finished moving.', endMovement('blue')),
      until('The battle is fought out.', battleOver, holds('blue', 'apulia'), hasNot('red', 'forum'), savedGoes('red', 0)),
    ],
  },
  // ------------------------------------------------------------ Great Pyramid
  {
    id: 'PYR-2a',
    title: 'The Great Pyramid calms its area and those next to it',
    covers: ['PYR-2', 'PYR-3', 'PYR-4'],
    start: () => world({ red: { areas: ['rome', 'cisalpine', 'apulia', 'sicily'], onMap: { rome: ['greatPyramid'] }, disordered: ['rome', 'cisalpine', 'apulia', 'sicily'] }, blue: { areas: ['greece'], disordered: ['greece'] }, markers: [['red', 'civilise']] }),
    script: [
      play('Red civilises. All its land is in disorder, and the Pyramid stands in Rome.', flip('red', 'civilise')),
      play('Red uses the Pyramid. Cis-Alpine and Apulia are next to Rome; Sicily is not, and Greece is Blue’s.', calm('greatPyramid', 'rome'), disordered('sicily', 'greece'), gainsMoney('red', 0)),
      refuse('It has done its work for this Civilise.', calm('greatPyramid', 'rome'), /Already used this Civilise/),
    ],
  },
  // ------------------------------------------------------------ Great Shipyard
  {
    id: 'SHY-3a',
    title: 'The Great Shipyard: cheaper ships, as many as you like',
    covers: ['SHY-3', 'SHY-4', 'SHY-5'],
    start: () => world({ red: { areas: ['rome', 'apulia'], money: 40, onMap: { rome: ['greatShipyard'] }, cities: { apulia: 1 } }, blue: { areas: ['greece'] }, markers: [['red', 'production']] }),
    script: [
      play('Red produces. Rome has the Shipyard and a city of 1, so 1 unit that isn’t a ship fits there.', flip('red', 'production')),
      play('Two Galleys in Rome, at 4 each instead of 5.', build('red', 'galley', 'rome', 2), gainsMoney('red', -8), unitsIn('red', 'rome', 3)),
      play('A Galley in Apulia costs 5.', build('red', 'galley', 'apulia'), gainsMoney('red', -5)),
      refuse('A second Galley doesn’t fit in Apulia.', build('red', 'galley', 'apulia'), /Place at most 1 unit/),
      play('A Spear in Rome costs 2, as ever.', build('red', 'spear', 'rome'), gainsMoney('red', -2)),
      refuse('A second Spear doesn’t fit in Rome.', build('red', 'spear', 'rome'), /Place at most 1 unit/),
    ],
  },
  {
    id: 'SHY-3b',
    title: 'The Great Shipyard: never less than 2 for a ship',
    covers: ['SHY-3'],
    start: () => world({ red: { areas: ['rome', 'apulia'], card: 9, money: 40, onMap: { rome: ['greatShipyard'] }, leaders: { rome: ['administrator'], apulia: ['administrator'] } }, blue: { areas: ['greece'] }, markers: [['red', 'production']] }),
    script: [
      play('Red’s card, the Phoenicians, builds ships for 3. It produces, with an Administrator in both its areas: 1 less there.', flip('red', 'production')),
      play('A Galley in Apulia costs 2.', build('red', 'galley', 'apulia'), gainsMoney('red', -2)),
      play('A Galley at the Shipyard in Rome costs 2 as well, not 1.', build('red', 'galley', 'rome'), gainsMoney('red', -2)),
    ],
  },
  // ------------------------------------------------------------ Great Temple
  {
    id: 'TEM-3a',
    title: 'The Great Temple makes its area a religious site',
    covers: ['TEM-3'],
    start: () => world({ red: { areas: ['rome', 'apulia'], has: ['christianity'], onMap: { apulia: ['greatTemple'] }, age: 5 }, blue: { areas: ['greece'], has: ['christianity'], age: 5 }, markers: [['red', 'destiny']] }),
    script: [until('The turn is played to its Harvest. Red, a Christian empire, has the Great Temple in Apulia and no other site.', nextTurn, harvested('red', 'religious sites of christianity', 1))],
  },
  ...(['keep', 'destroy'] as const).map((pick): EffectCase => ({
    id: pick === 'keep' ? 'TEM-4a' : 'TEM-4b',
    title: `The Great Temple is taken: the winner ${pick === 'keep' ? 'keeps it' : 'destroys it'}`,
    covers: ['TEM-4'],
    start: () => world({ red: { areas: ['rome', 'apulia'], has: ['judaism'], onMap: { apulia: ['greatTemple'] } }, blue: { areas: ['sicily'], units: { sicily: [['spear', 8]] } }, green: { areas: ['egypt'], has: ['judaism'] }, orange: { areas: ['syria'], has: ['judaism'] }, markers: [['blue', 'manoeuvre']] }),
    script: [
      play('Blue manoeuvres.', flip('blue', 'manoeuvre')),
      play('Seven units go to Apulia, where the Great Temple of Judaism is.', march('blue', 'sicily', ['apulia'], { count: 7 })),
      play('Blue has finished moving.', endMovement('blue')),
      until('Blue wins the battle, and is asked what to do with the Great Temple.', battleOver, holds('blue', 'apulia'), asks('monument'), waitsFor('blue')),
      pick === 'keep' ? play('Blue keeps it.', answer('blue', 'keep'), has('blue', 'greatTemple')) : play('Blue destroys it.', answer('blue', 'destroy'), hasNot('blue', 'greatTemple'), hasNot('red', 'greatTemple')),
    ],
  })),
  {
    id: 'TEM-5a',
    title: 'The Great Temple is gone when only one empire is left in its religion',
    covers: ['TEM-5'],
    start: () => world({ red: { areas: ['rome', 'apulia'], has: ['judaism'], onMap: { apulia: ['greatTemple'] } }, blue: { areas: ['greece'], has: ['judaism'] }, markers: [['blue', 'civilise']] }),
    script: [
      play('Blue civilises. It and Red are the only Jewish empires.', flip('blue', 'civilise'), has('red', 'greatTemple')),
      play('Blue gives up Judaism.', giveUp('blue', 'judaism'), hasNot('red', 'greatTemple')),
    ],
  },
  {
    id: 'TEM-5b',
    title: 'The Great Temple is gone with the empire it was taken from',
    covers: ['TEM-5', 'TEM-7'],
    start: () => world({ red: { areas: ['apulia'], has: ['judaism'], onMap: { apulia: ['greatTemple'] } }, blue: { areas: ['sicily'], units: { sicily: [['spear', 8]] } }, green: { areas: ['egypt'], has: ['judaism'] }, markers: [['blue', 'manoeuvre'], ['green', 'destiny']] }),
    script: [
      play('Blue manoeuvres.', flip('blue', 'manoeuvre')),
      play('Seven units go to Apulia, Red’s only area. Red and Green are the only Jewish empires.', march('blue', 'sicily', ['apulia'], { count: 7 })),
      play('Blue has finished moving.', endMovement('blue')),
      until('Blue wins and Red is wiped out. The Great Temple goes with it, so Blue isn’t asked about it and the turn goes on.', battleOver, holds('blue', 'apulia'), hasNot('blue', 'greatTemple'), check('Nothing is asked', (s) => s.game.choices ?? null, null), waitsFor('green')),
    ],
  },
  {
    id: 'TEM-6a',
    title: 'One Great Temple for each religion',
    covers: ['TEM-6'],
    start: () => world({ red: { areas: ['rome', 'apulia'], has: ['judaism'] }, blue: { areas: ['greece'], has: ['judaism'], onMap: { greece: ['greatTemple'] } }, green: { areas: ['egypt'], has: ['islam'] }, orange: { areas: ['syria'], has: ['islam'] }, markers: [['red', 'civilise']], hands: { red: ['greatTemple'] } }),
    script: [
      play('Red civilises, with a Great Temple in hand. The Jews have theirs already, in Blue’s Greece.', flip('red', 'civilise')),
      refuse('A second one for Judaism.', playArtefact('red', 'greatTemple', 'red', 'apulia'), /The Great Temple of Judaism is already in Greece/),
      play('One for Islam, in Green’s Egypt.', playArtefact('red', 'greatTemple', 'green', 'egypt'), has('green', 'greatTemple')),
    ],
  },
  // ------------------------------------------------------------ Great Wall
  ...([
    ['WAL-2a', 'The Great Wall defends its own area', ['WAL-2'], 'rome', 'cisalpine', [], 2, 'The Wall is there.'],
    ['WAL-3a', 'The Great Wall defends the area next to it', ['WAL-3'], 'apulia', 'sicily', [], 2, 'The Wall is next door, in Rome.'],
    ['WAL-3b', 'The Great Wall doesn’t reach two areas away', ['WAL-3'], 'apulia', 'sicily', [], 0, 'The Wall is in Cis-Alpine, two areas away.'],
    ['WAL-4a', 'The Great Wall adds nothing to a fort', ['WAL-4'], 'rome', 'cisalpine', ['rome'], 2, 'The Wall is there, and a real fort.'],
  ] as const).map(([id, title, covers, target, from, forts, bonus, why]): EffectCase => ({
    id,
    title,
    covers: [...covers],
    start: () =>
      world({
        red: { areas: ['rome', 'apulia', ...(bonus ? [] : ['cisalpine'])], onMap: { [bonus ? 'rome' : 'cisalpine']: ['greatWall'] }, forts: [...forts] },
        blue: { areas: [from], units: { [from]: [['spear', 5]] } },
        markers: [['blue', 'manoeuvre']],
      }),
    script: [
      play('Blue manoeuvres.', flip('blue', 'manoeuvre')),
      play('Four units attack Red.', march('blue', from, [target], { count: 4 })),
      play('Blue has finished moving.', endMovement('blue')),
      until(`The first round is fought. ${why}`, firstRound, modifier(bonus ? 'Red counts 2 for a fort, once' : 'Red counts nothing for a fort', 'defender', 'fort', bonus)),
    ],
  })),
  {
    id: 'WAL-5a',
    title: 'The Great Wall helps to end disorder in a Manoeuvre',
    covers: ['WAL-5'],
    start: () =>
      world({
        red: { areas: ['rome', 'cisalpine', 'sicily'], onMap: { rome: ['greatWall'] }, disordered: ['cisalpine', 'sicily'], units: { rome: [['spear', 1]], cisalpine: [['spear', 1]], sicily: [['spear', 1]] } },
        blue: { areas: ['greece'] },
        markers: [['red', 'manoeuvre']],
      }),
    script: [
      play('Red manoeuvres. Cis-Alpine and Sicily are in disorder, with one Spear each. Fertile land takes 2 units to calm.', flip('red', 'manoeuvre')),
      play('In Cis-Alpine, next to the Wall, the Wall is the second. As with a fort, no unit is lost.', police('cisalpine'), disordered('sicily'), unitsIn('red', 'cisalpine', 1)),
      refuse('Sicily is too far from the Wall.', police('sicily'), /You need 2 units there/),
    ],
  },
  // ------------------------------------------------------------ Irrigation
  {
    id: 'IRR-2a',
    title: 'Irrigation along the whole Nile, for everyone',
    covers: ['IRR-2', 'IRR-3'],
    start: () => world({ red: { areas: ['ethiopia', 'cyrenaica'], onMap: { ethiopia: ['irrigation'] } }, blue: { areas: ['nubia', 'chad'] }, markers: [['red', 'production'], ['blue', 'production']] }),
    script: [
      play('Red has Irrigation in Ethiopia, on the upper Nile, and holds Cyrenaica, on the lower. Its Production: Ethiopia 2, its city 1, the desert of Cyrenaica 0, and 1 more for the Nile in each; less 2 for its units.', flip('red', 'production'), gainsMoney('red', 3)),
      play('Red builds nothing.', endAction('red')),
      play('Blue produces: Nubia 2, its city 1, and 1 more for the Nile; the desert of Chad, away from the Nile, 0; less 2 for its units.', flip('blue', 'production'), gainsMoney('blue', 2)),
    ],
  },
  {
    id: 'IRR-4a',
    title: 'Irrigation where two rivers meet: 1 more at most, along both',
    covers: ['IRR-4', 'IRR-7'],
    start: () => world({ red: { areas: ['honan', 'hunan', 'shansi'], onMap: { honan: ['irrigation'], hunan: ['irrigation'] } }, blue: { areas: ['greece'] }, markers: [['red', 'production']] }),
    script: [play('Honan lies on the Yangtze and on the Huang He, Hunan only on the Yangtze, Shansi only on the Huang He. Honan and Hunan have an Irrigation each. Red’s three mountain areas pay 2 and 1 more each, its city 1; less 3 for its units.', flip('red', 'production'), gainsMoney('red', 7))],
  },
  {
    id: 'IRR-5a',
    title: 'The Rhine and the Danube are one river',
    covers: ['IRR-5'],
    start: () => world({ red: { areas: ['lowCountries'], onMap: { lowCountries: ['irrigation'] } }, blue: { areas: ['epirus', 'hungary'] }, markers: [['blue', 'production']] }),
    script: [play('Red has Irrigation at the mouth of the Rhine. Blue, in Epirus on the Danube, produces: 2 for its mountains, 1 for its city, 1 for the river; Hungary, away from it, 3; less 2 for its units.', flip('blue', 'production'), gainsMoney('blue', 5))],
  },
  // ------------------------------------------------------------ Machu Pichu
  ...([
    ['MAC-3a', 'Machu Pichu: a retreat before the first round', ['MAC-3'], 'red', 'apulia', 'Machu Pichu is in Apulia itself.', true],
    ['MAC-4a', 'Machu Pichu: a retreat from the area next to it', ['MAC-4'], 'red', 'rome', 'Machu Pichu is next door, in Apulia.', true],
    ['MAC-5a', 'Machu Pichu doesn’t help its empire’s enemies', ['MAC-5'], 'blue', 'apulia', 'Machu Pichu is Red’s: Blue, who attacks, may not retreat.', false],
  ] as const).map(([id, title, covers, seat, target, why, may]): EffectCase => ({
    id,
    title,
    covers: [...covers],
    start: () => world({ red: { areas: ['rome', 'apulia'], onMap: { apulia: ['machuPichu'] } }, blue: { areas: ['corsicaSardinia', 'cisalpine', 'sicily'], units: { corsicaSardinia: [['spear', 1]], cisalpine: [['spear', 5]], sicily: [['spear', 5]] } }, markers: [['blue', 'manoeuvre']] }),
    script: [
      play('Blue manoeuvres.', flip('blue', 'manoeuvre')),
      play('Four units attack Red.', march('blue', target === 'rome' ? 'cisalpine' : 'sicily', [target], { count: 4 })),
      play('Blue has finished moving.', endMovement('blue')),
      ...(may
        ? [
            until(`Before the first round is fought Red may retreat. ${why}`, retreatAsked, waitsFor('red'), check('No round has been fought', firstRound, false)),
            play('Red retreats.', by(seat, { type: 'RETREAT', retreat: true })),
            until('The battle is over before it began.', battleOver, holds('blue', target), unitsIn('red', target, 0), unitsIn('red', target === 'rome' ? 'apulia' : 'rome', 2)),
          ]
        : [until(`A round is fought. ${why}`, firstRound, check('Blue was never asked whether to retreat', (s) => s.game.step.kind === 'conflicts' && s.game.step.conflict?.sub === 'retreat' && s.pendingPlayerIds.includes('p2') && s.game.step.conflict.round === 1, false))]),
    ],
  })),
]
