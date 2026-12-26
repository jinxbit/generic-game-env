// Going from area to area, leaving units behind, vacant areas and leaders.

import { by, check, cityIs, holds, play, refuse, unitsIn, type EffectCase } from '../kit.ts'
import { cant, cantLead, count, done, fortIn, go, has, inDisorder, lead, leadersIn, NO_POINTS, quiet, red, spent } from './parts.ts'

const EMPTY = /Leave at least one unit/
const ALONE = /one unit for its whole move/
/** A city, and a fort, where nobody is. */
const deserted = (cities: Record<string, number>) => (g: Parameters<NonNullable<Parameters<typeof quiet>[1]>['edit'] & object>[0]) => {
  for (const [area, city] of Object.entries(cities)) g.areas[area].city = city
}
const isCapital = (area: string, yes: boolean) => check(`${area === 'gaul' ? 'Gaul' : 'Rome'} is ${yes ? '' : 'no longer '}a capital`, (s) => s.game.areas[area].capitalOf !== null, yes)

export const cases: EffectCase[] = [
  // ------------------------------------------------------- from area to area
  {
    id: 'WAY-1a', title: 'Only from one area to the next', covers: ['WAY-1'],
    start: () => quiet({ areas: ['rome', 'cisalpine'], units: { rome: [['spear', 2]] } }),
    script: [red, cant('Rome doesn’t border Gaul.', 'rome', ['gaul'], [['spear', 1]], /not adjacent/), go('By way of Cis-Alpine it goes.', 'rome', ['cisalpine', 'gaul'], [['spear', 1]], unitsIn('red', 'gaul', 1))],
  },
  {
    id: 'WAY-2a', title: 'Round the edge of the map', covers: ['WAY-2'],
    start: () => quiet({ areas: ['peru'], age: 5, has: ['rutters'], units: { peru: [['rifle', 1], ['shipOfTheLine', 1]] } }),
    script: [red, go('A Ship-of-the-line sails from Peru by the Peruvian Coast and Galapagos to the South Pacific, on the other side of the map.', 'peru', ['peruvianCoast', 'galapagos', 'southPacific'], [['shipOfTheLine', 1]], unitsIn('red', 'southPacific', 1), spent('shipOfTheLine', 3, 'Ship-of-the-line'))],
  },
  {
    id: 'WAY-3a', title: 'Points left may be used later', covers: ['WAY-3'],
    start: () => quiet({ areas: ['rome', 'cisalpine', 'gaul'], units: { rome: [['spear', 1], ['ltHorse', 2]] } }),
    script: [
      red,
      go('One Light horse goes to Cis-Alpine.', 'rome', ['cisalpine'], [['ltHorse', 1]], spent('ltHorse', 1, 'Light horse')),
      go('The other goes to Apulia.', 'rome', ['apulia'], [['ltHorse', 1]], unitsIn('red', 'apulia', 1)),
      go('Then the first goes on to Gaul and Burgundy, for its other 2 points.', 'cisalpine', ['gaul', 'burgundy'], [['ltHorse', 1]], unitsIn('red', 'burgundy', 1)),
    ],
  },
  {
    id: 'WAY-4a', title: 'Dropping units off', covers: ['WAY-4', 'WAY-5'],
    start: () => quiet({ areas: ['rome'], units: { rome: [['spear', 3], ['ltHorse', 1]] } }),
    script: [
      red,
      cant('Two Spears and a Light horse can’t go together to Burgundy, 3 away: a Spear has only 2 points.', 'rome', ['cisalpine', 'gaul', 'burgundy'], [['spear', 2], ['ltHorse', 1]], /Spear hasn't the movement points/),
      go('They go to Cis-Alpine together.', 'rome', ['cisalpine'], [['spear', 2], ['ltHorse', 1]], unitsIn('red', 'cisalpine', 3)),
      go('One Spear stays; the others go to Gaul.', 'cisalpine', ['gaul'], [['spear', 1], ['ltHorse', 1]], unitsIn('red', 'cisalpine', 1)),
      go('That Spear has no points left. The Light horse goes on alone.', 'gaul', ['burgundy'], [['ltHorse', 1]], unitsIn('red', 'gaul', 1), unitsIn('red', 'burgundy', 1)),
    ],
  },
  {
    id: 'WAY-6a', title: 'Everybody in Rome', covers: ['WAY-6'],
    start: () => quiet({ areas: ['rome', 'cisalpine', 'apulia'], units: { rome: [['spear', 2], ['sword', 3], ['archer', 2]], cisalpine: [['spear', 1], ['chariot', 3], ['catapult', 2]], apulia: [['spear', 1], ['ltHorse', 3], ['hsArcher', 3]] }, leaders: { rome: ['builder', 'artist'], cisalpine: ['tactician'], apulia: ['populist'] } }),
    script: [
      red,
      lead('Five units and a leader come from Cis-Alpine.', 'cisalpine', ['rome'], [['chariot', 3], ['catapult', 2]], unitsIn('red', 'rome', 12)),
      lead('Six more and another leader from Apulia. Nothing limits a stack.', 'apulia', ['rome'], [['ltHorse', 3], ['hsArcher', 3]], unitsIn('red', 'rome', 18), leadersIn('red', 'rome', 4)),
    ],
  },
  {
    id: 'WAY-7a', title: 'Order restored: the movement is over', covers: ['WAY-7'],
    start: () => quiet({ areas: ['rome', 'cisalpine'], units: { rome: [['spear', 2]] }, disordered: ['rome'], leaders: { rome: ['populist'] } }),
    script: [
      red,
      go('A Spear goes to Cis-Alpine.', 'rome', ['cisalpine'], [['spear', 1]]),
      play('Red’s Populist removes the disorder in Rome.', by('red', { type: 'REMOVE_DISORDER', area: 'rome' }), inDisorder('rome', false)),
      cant('The Spear had a point left, but may not go on to Gaul.', 'cisalpine', ['gaul'], [['spear', 1]], /Movement is over/),
    ],
  },
  // ------------------------------------------------------- leaving units behind
  {
    id: 'LEV-1a', title: 'One unit stays at home', covers: ['LEV-1', 'LEV-6'],
    start: () => quiet({ areas: ['rome', 'epirus'], units: { rome: [['spear', 2]], epirus: [['spear', 1], ['galley', 1]] } }),
    script: [
      red,
      cant('Both Spears can’t leave Rome.', 'rome', ['cisalpine'], [['spear', 2]], EMPTY),
      go('One can.', 'rome', ['cisalpine'], [['spear', 1]], unitsIn('red', 'rome', 1)),
      go('In Epirus the Spear may go, for a Galley stays there.', 'epirus', ['thracia'], [['spear', 1]], holds('red', 'epirus')),
      cant('Then the Galley has to stay.', 'epirus', ['centralMediterranean'], [['galley', 1]], EMPTY),
    ],
  },
  {
    id: 'LEV-2a', title: 'Aircraft don’t hold an area', covers: ['LEV-2'],
    start: () => quiet({ areas: ['rome', 'gaul', 'epirus'], age: 7, level: 49, units: { rome: [['rifle', 1], ['fighter', 1]], gaul: [['rifle', 1], ['nuke', 1]], epirus: [['rifle', 1], ['starwars', 1]] } }),
    script: [
      red,
      cant('The Rifle in Rome can’t leave the Fighter alone there.', 'rome', ['cisalpine'], [['rifle', 1]], EMPTY),
      cant('Nor the one in Gaul the Nuke.', 'gaul', ['cisalpine'], [['rifle', 1]], EMPTY),
      cant('Nor the one in Epirus Star Wars.', 'epirus', ['greece'], [['rifle', 1]], EMPTY),
    ],
  },
  {
    id: 'LEV-3a', title: 'Nor is an area left empty on the way', covers: ['LEV-3'],
    start: () => quiet({ areas: ['rome'], units: { rome: [['spear', 3]] } }),
    script: [
      red,
      cant('A Spear can’t go straight through empty Cis-Alpine to Gaul.', 'rome', ['cisalpine', 'gaul'], [['spear', 1]], /would leave it empty/),
      go('Two go to Cis-Alpine.', 'rome', ['cisalpine'], [['spear', 2]]),
      go('One goes on to Gaul, the other holds Cis-Alpine.', 'cisalpine', ['gaul'], [['spear', 1]], holds('red', 'cisalpine'), holds('red', 'gaul')),
    ],
  },
  {
    id: 'LEV-4a', title: 'The sea needs nobody', covers: ['LEV-4'],
    start: () => quiet({ areas: ['rome'], units: { rome: [['spear', 1]], centralMediterranean: [['galley', 2]] } }),
    script: [red, go('Both Galleys leave the Central Mediterranean.', 'centralMediterranean', ['westernMediterranean'], [['galley', 2]], unitsIn('red', 'centralMediterranean', 0))],
  },
  {
    id: 'LEV-5a', title: 'Fighters may leave an area nobody else holds', covers: ['LEV-5', 'VAC-1', 'VAC-2'],
    start: () => quiet({ areas: ['gaul', 'rome'], age: 7, units: { gaul: [['fighter', 2]] }, cities: { gaul: 5 }, forts: ['gaul'], disordered: ['gaul'], onMap: { gaul: ['pharos'] } }, { markers: [['red', 'manoeuvre'], ['green', 'civilise']] }),
    script: [
      red,
      go('Both Fighters, alone in Red’s capital Gaul, fly to Rome.', 'gaul', ['cisalpine', 'rome'], [['fighter', 2]], unitsIn('red', 'gaul', 0)),
      done('The action ends. The fort, the artefact and the disorder in Gaul are gone; the city stays, no longer a capital.', fortIn('gaul', false), inDisorder('gaul', false), check('There is no artefact in Gaul', (s) => s.game.areas.gaul.artefacts.length, 0), cityIs('gaul', 5), isCapital('gaul', false)),
    ],
  },
  // ------------------------------------------------------- vacant areas
  {
    id: 'VAC-1a', title: 'A leader left in an empty area is lost with it', covers: ['VAC-1', 'LDM-6'],
    start: () => quiet({ areas: ['rome', 'gaul'], age: 7, units: { gaul: [['fighter', 1]] }, leaders: { gaul: ['artist'] } }, { markers: [['red', 'manoeuvre'], ['green', 'civilise']] }),
    script: [red, go('The only unit in Gaul flies to Rome, without the Artist there.', 'gaul', ['cisalpine', 'rome'], [['fighter', 1]], leadersIn('red', 'gaul', 1)), done('The action ends: the Artist is lost.', leadersIn('red', 'gaul', 0))],
  },
  {
    id: 'VAC-3a', title: 'An empty city shrinks when it is entered', covers: ['VAC-3', 'VAC-4'],
    start: () => quiet({ areas: ['rome', 'apulia'], units: { rome: [['spear', 3], ['galley', 1], ['fighter', 1]] } }, { edit: deserted({ cisalpine: 7, gaul: 5, epirus: 3, illyria: 1, greece: 3 }) }),
    script: [
      red,
      go('A Spear enters Cis-Alpine, empty with a city of 7.', 'rome', ['cisalpine'], [['spear', 1]], cityIs('cisalpine', 5)),
      go('Another Spear follows: the area is no longer empty.', 'rome', ['cisalpine'], [['spear', 1]], cityIs('cisalpine', 5)),
      go('One of them goes on to Gaul, a city of 5.', 'cisalpine', ['gaul'], [['spear', 1]], cityIs('gaul', 3)),
      go('A Fighter flies over Illyria, a city of 1, and Epirus, 3, to Greece, 3.', 'rome', ['cisalpine', 'illyria', 'epirus', 'greece'], [['fighter', 1]], cityIs('illyria', 0), cityIs('epirus', 1), cityIs('greece', 1)),
    ],
  },
  {
    id: 'VAC-5a', title: 'A Builder keeps it', covers: ['VAC-5'],
    start: () => quiet({ areas: ['rome'], units: { rome: [['spear', 3]] }, leaders: { rome: ['builder'] } }, { edit: deserted({ cisalpine: 5, gaul: 3 }) }),
    script: [
      red,
      lead('Two Spears enter empty Cis-Alpine with a Builder.', 'rome', ['cisalpine'], [['spear', 2]], cityIs('cisalpine', 5)),
      go('One goes on to Gaul without it.', 'cisalpine', ['gaul'], [['spear', 1]], cityIs('gaul', 1)),
    ],
  },
  {
    id: 'VAC-6a', title: 'Star Wars are no Builders either', covers: ['VAC-6'],
    start: () => quiet({ areas: ['rome'], age: 7, level: 49, units: { rome: [['motorised', 1], ['starwars', 1]] } }, { edit: deserted({ peru: 5 }) }),
    script: [red, go('Star Wars take empty Peru, a city of 5.', 'rome', ['peru'], [['starwars', 1]], cityIs('peru', 3), holds('red', 'peru'))],
  },
  // ------------------------------------------------------- leaders
  {
    id: 'LDM-1a', title: 'A leader needs a unit from its own area', covers: ['LDM-1'],
    start: () => quiet({ areas: ['rome', 'cisalpine'], units: { rome: [['spear', 2]], cisalpine: [['spear', 2]] }, leaders: { rome: ['artist'] } }),
    script: [
      red,
      refuse('The Artist can’t go by itself.', by('red', (s) => ({ type: 'MOVE', unitIds: [], leaderIds: Object.keys(s.game.leaders).filter((id) => s.game.leaders[id].empireId === 'red'), path: ['cisalpine'] })), /at least one unit/),
      refuse('Nor with a Spear that leaves from Cis-Alpine.', by('red', (s) => ({ type: 'MOVE', unitIds: ['red-cisalpine-spear-1'], leaderIds: Object.keys(s.game.leaders).filter((id) => s.game.leaders[id].empireId === 'red'), path: ['gaul'] })), /from their own area/),
      lead('With a Spear from Rome it goes to Cis-Alpine.', 'rome', ['cisalpine'], [['spear', 1]], leadersIn('red', 'cisalpine', 1)),
    ],
  },
  {
    id: 'LDM-2a', title: 'One unit, all the way', covers: ['LDM-2'],
    start: () => quiet({ areas: ['rome', 'cisalpine'], units: { rome: [['spear', 2]], cisalpine: [['spear', 1], ['ltHorse', 1]] }, leaders: { rome: ['artist'] } }),
    script: [
      red,
      lead('The Artist goes with a Spear from Rome to Cis-Alpine.', 'rome', ['cisalpine'], [['spear', 1]]),
      cantLead('It can’t change to the Light horse there.', 'cisalpine', ['gaul'], [['ltHorse', 1]], ALONE),
      play('With its own Spear, which has a point left, it goes on to Gaul.', by('red', (s) => ({ type: 'MOVE', unitIds: Object.values(s.game.units).filter((u) => u.area === 'cisalpine' && u.type === 'spear' && u.mp > 0).map((u) => u.id), leaderIds: Object.values(s.game.leaders).filter((l) => l.area === 'cisalpine').map((l) => l.id), path: ['gaul'] })), leadersIn('red', 'gaul', 1)),
    ],
  },
  {
    id: 'LDM-3a', title: 'Nobody is picked up on the way', covers: ['LDM-3'],
    start: () => quiet({ areas: ['rome', 'cisalpine'], units: { rome: [['spear', 1], ['ltHorse', 1]] }, leaders: { cisalpine: ['artist'] } }),
    script: [
      red,
      go('A Light horse goes from Rome to Cis-Alpine, where the Artist is.', 'rome', ['cisalpine'], [['ltHorse', 1]]),
      cantLead('It can’t take the Artist along to Gaul.', 'cisalpine', ['gaul'], [['ltHorse', 1]], ALONE),
      go('Without it, it may go.', 'cisalpine', ['gaul'], [['ltHorse', 1]], leadersIn('red', 'cisalpine', 1)),
    ],
  },
  {
    id: 'LDM-4a', title: 'Not with a Nuke or Star Wars', covers: ['LDM-4'],
    start: () => quiet({ areas: ['rome'], age: 7, level: 49, units: { rome: [['motorised', 1], ['nuke', 1], ['starwars', 1], ['fighter', 1]] }, leaders: { rome: ['artist'] } }),
    script: [
      red,
      cantLead('Not with the Nuke.', 'rome', ['cisalpine'], [['nuke', 1]], /can’t accompany/),
      cantLead('Not with Star Wars.', 'rome', ['cisalpine'], [['starwars', 1]], /can’t accompany/),
      lead('A Fighter may take it.', 'rome', ['cisalpine'], [['fighter', 1]], leadersIn('red', 'cisalpine', 1)),
    ],
  },
  {
    id: 'LDM-5a', title: 'Four leaders and one Spear', covers: ['LDM-5'],
    start: () => quiet({ areas: ['rome', 'carthage'], units: { rome: [['spear', 2]], carthage: [['spear', 1], ['galley', 1]] }, leaders: { rome: ['artist', 'populist', 'scientist', 'tactician'], carthage: ['artist', 'builder', 'philosopher'] } }),
    script: [red, lead('One Spear takes four leaders to Cis-Alpine.', 'rome', ['cisalpine'], [['spear', 1]], leadersIn('red', 'cisalpine', 4)), lead('One Galley takes three to Sicily.', 'carthage', ['centralMediterranean', 'sicily'], [['galley', 1]], leadersIn('red', 'sicily', 3))],
  },
  // ------------------------------------------------------- the Explorer
  {
    id: 'EXP-1a', title: 'One point more', covers: ['EXP-1'],
    start: () => quiet({ areas: ['egypt', 'cyrenaica', 'tripolitania', 'sahara', 'rome'], units: { egypt: [['spear', 3]], rome: [['spear', 1], ['galley', 1]] }, leaders: { egypt: ['explorer'], rome: ['explorer'] } }),
    script: [
      red,
      cant('A Spear alone doesn’t get from Egypt to the Sahara, 3 away.', 'egypt', ['cyrenaica', 'tripolitania', 'sahara'], [['spear', 1]], NO_POINTS),
      lead('With the Explorer it does.', 'egypt', ['cyrenaica', 'tripolitania', 'sahara'], [['spear', 1]], unitsIn('red', 'sahara', 2)),
      lead('And a Galley with one sails 4 areas instead of 3.', 'rome', ['centralMediterranean', 'easternMediterranean', 'blackSea', 'georgia'], [['galley', 1]], count('red', 'galley', 'georgia', 1)),
    ],
  },
  {
    id: 'EXP-2a', title: 'Only for those it is with from the start', covers: ['EXP-2'],
    start: () => quiet({ areas: ['egypt', 'cyrenaica', 'tripolitania', 'sahara', 'mali'], units: { egypt: [['spear', 2]], cyrenaica: [['spear', 1], ['ltHorse', 1]] }, leaders: { cyrenaica: ['explorer'] } }),
    script: [
      red,
      go('A Spear goes from Egypt to Cyrenaica, where the Explorer is.', 'egypt', ['cyrenaica'], [['spear', 1]]),
      play('They go on with the Light horse to Tripolitania: the Explorer goes with that one.', by('red', (s) => ({ type: 'MOVE', unitIds: Object.values(s.game.units).filter((u) => u.area === 'cyrenaica' && (u.type === 'ltHorse' || u.mp > 0)).map((u) => u.id), leaderIds: Object.keys(s.game.leaders), path: ['tripolitania'] })), unitsIn('red', 'tripolitania', 3)),
      refuse('The Spear has used its 2 points and gets no third.', by('red', (s) => ({ type: 'MOVE', unitIds: Object.values(s.game.units).filter((u) => u.area === 'tripolitania' && u.mp > 0).map((u) => u.id), leaderIds: Object.keys(s.game.leaders), path: ['sahara'] })), /Spear hasn't the movement points/),
    ],
  },
  {
    id: 'EXP-3a', title: 'Unknown jungle costs 1, somebody’s jungle 2', covers: ['EXP-3', 'EXP-4'],
    start: () => quiet({ areas: ['burma', 'siam'], units: { burma: [['spear', 3]] }, leaders: { burma: ['explorer'] } }, { blue: { areas: ['honshu', 'champa'] } }),
    script: [
      red,
      cantLead('Siam, Red’s own jungle, costs 2, and Cambodia 1: together 3. Champa, Blue’s, would cost 2 more.', 'burma', ['siam', 'cambodia', 'champa'], [['spear', 1]], /enter Champa/),
      lead('Three points take a Spear and the Explorer through Siam to Cambodia.', 'burma', ['siam', 'cambodia'], [['spear', 1]], unitsIn('red', 'cambodia', 1), check('That Spear has used 3 points', (s) => Object.values(s.game.units).find((u) => u.area === 'cambodia')?.mp, 3)),
    ],
  },
  {
    id: 'EXP-5a', title: 'Nobody has to stay on the way, but somebody at the start', covers: ['EXP-5', 'EXP-6'],
    start: () => quiet({ areas: ['rome'], units: { rome: [['spear', 2]] }, leaders: { rome: ['explorer'] } }),
    script: [
      red,
      cantLead('Both Spears can’t leave Rome, not even with the Explorer.', 'rome', ['cisalpine'], [['spear', 2]], EMPTY),
      lead('One goes with it through empty Cis-Alpine and Gaul to Burgundy.', 'rome', ['cisalpine', 'gaul', 'burgundy'], [['spear', 1]], unitsIn('red', 'cisalpine', 0), unitsIn('red', 'gaul', 0), holds('red', 'burgundy')),
    ],
  },
  {
    id: 'EXP-7a', title: 'Galleys with an Explorer come home', covers: ['EXP-7'],
    start: () => quiet({ areas: ['rome'], units: { rome: [['spear', 1], ['galley', 2]] }, leaders: { rome: ['explorer'] } }, { markers: [['red', 'manoeuvre'], ['green', 'civilise']] }),
    script: [
      red,
      lead('A Galley sails with the Explorer to the Black Sea.', 'rome', ['centralMediterranean', 'easternMediterranean', 'blackSea'], [['galley', 1]]),
      go('Another goes alone to the Eastern Mediterranean.', 'rome', ['centralMediterranean', 'easternMediterranean'], [['galley', 1]]),
      done('The action ends. The second Galley is lost, the one with the Explorer isn’t.', count('red', 'galley', 'blackSea', 1), count('red', 'galley', 'easternMediterranean', 0)),
    ],
  },
  // ------------------------------------------------------- the Strategist's movement
  {
    id: 'STG-1a', title: 'The Strategist takes along only its own stack', covers: ['STG-1', 'STG-2'],
    start: () => quiet({ areas: ['rome', 'cisalpine', 'gaul'], units: { rome: [['spear', 3]], cisalpine: [['spear', 2]] }, leaders: { rome: ['strategist'] } }),
    script: [
      red,
      lead('Two Spears go with the Strategist through Cis-Alpine to Gaul, for both their points.', 'rome', ['cisalpine', 'gaul'], [['spear', 2]], unitsIn('red', 'gaul', 3)),
      done('No battles. Now the Strategist’s movement.', check('Red may move again', (s) => s.game.step.kind, 'move')),
      cant('The Spears in Cis-Alpine weren’t with it.', 'cisalpine', ['alps'], [['spear', 1]], /stacked with a Strategist/),
      lead('A Spear goes back with it to Cis-Alpine: it has its points again.', 'gaul', ['cisalpine'], [['spear', 1]], unitsIn('red', 'cisalpine', 3)),
      refuse('A Spear that stood there can’t join them.', by('red', (s) => ({ type: 'MOVE', unitIds: Object.values(s.game.units).filter((u) => u.area === 'cisalpine').map((u) => u.id).slice(0, 2), leaderIds: Object.keys(s.game.leaders), path: ['rome'] })), /together with them all the way|one unit for its whole move/),
    ],
  },
  {
    id: 'STG-3a', title: 'Landed units march on with the Strategist', covers: ['STG-3'],
    start: () => quiet({ areas: ['rome'], units: { rome: [['spear', 3], ['galley', 2]] }, leaders: { rome: ['strategist'] } }),
    script: [
      red,
      lead('Two Galleys land two Spears and the Strategist in Carthage.', 'rome', ['centralMediterranean', 'carthage'], [['galley', 2], ['spear', 2]]),
      cantLead('A landed Spear can’t go on now.', 'carthage', ['tripolitania'], [['spear', 1]], /landed from ships/),
      done('Red ends its movement; the Strategist’s begins.'),
      lead('Now a Spear goes on with the Strategist to Tripolitania and the Sahara.', 'carthage', ['tripolitania'], [['spear', 1]], has('red', 'tripolitania', ['spear']), leadersIn('red', 'tripolitania', 1)),
    ],
  },
]
