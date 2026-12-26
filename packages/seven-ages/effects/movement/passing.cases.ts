// Aircraft, going past other empires on land and at sea, and crossing arrows.

import { unitsIn, world, type EffectCase, type EmpireSpec, type WorldSpec } from '../kit.ts'
import { cant, done, go, has, lead, leadersIn, quiet, red } from './parts.ts'

const LATER = { markers: [['red', 'manoeuvre'], ['green', 'civilise']] as [['red', 'manoeuvre'], ['green', 'civilise']] }
const TWICE = /twice as many units already/
const FIGHT = /stay to fight/
const FLEET = /block .*06\.018/
const ARROW = /block that crossing arrow/
/** Red and Blue near each other, Green far away. */
const near = (r: EmpireSpec, b: EmpireSpec, more: Partial<WorldSpec> = {}) => world({ red: r, blue: b, green: { areas: ['java'] }, ...LATER, ...more })
/** Red's fleet in Rome wants to get past Blue's ships in the Western Mediterranean. */
const strait = (rome: [string, number][], there: [string, number][], blue: [string, number][], more: Partial<EmpireSpec> = {}) =>
  near({ areas: ['rome'], age: 7, ...more, units: { rome: [['rifle', 1], ...rome], ...(there.length ? { westernMediterranean: there } : {}), ...more.units } }, { areas: ['andalucia', 'morocco'], age: 7, units: { westernMediterranean: blue } })

export const cases: EffectCase[] = [
  // ------------------------------------------------------- aircraft
  {
    id: 'AIR-1a', title: 'Fighters over land, sea and ocean', covers: ['AIR-1', 'AIR-6'],
    start: () => quiet({ areas: ['portugal'], age: 7, units: { portugal: [['rifle', 1], ['fighter', 2], ['nuke', 1]] } }, LATER),
    script: [
      red,
      go('Without Rutters a Fighter flies over the North Atlantic, an ocean, to New England.', 'portugal', ['bayOfBiscay', 'northAtlantic', 'northAmericanBasin', 'newEngland'], [['fighter', 1]], unitsIn('red', 'newEngland', 1)),
      go('Another goes inland to the Alps.', 'portugal', ['castile', 'gascony', 'gaul', 'cisalpine', 'alps'], [['fighter', 1]], unitsIn('red', 'alps', 1)),
      go('A Nuke is an aircraft: it crosses the ocean too.', 'portugal', ['bayOfBiscay', 'northAtlantic', 'northAmericanBasin', 'newEngland', 'midWest'], [['nuke', 1]], unitsIn('red', 'midWest', 1)),
      done('The action ends. On land nobody needs company.', unitsIn('red', 'newEngland', 1), unitsIn('red', 'alps', 1), unitsIn('red', 'midWest', 1)),
    ],
  },
  {
    id: 'AIR-2a', title: 'Somewhere to land', covers: ['AIR-2', 'AIR-3', 'AIR-4', 'AIR-5'],
    start: () => quiet({ areas: ['rome'], age: 7, level: 49, units: { rome: [['motorised', 1], ['fighter', 3], ['nuke', 2], ['starwars', 1]], bayOfBiscay: [['battleship', 1]] } }, LATER),
    script: [
      red,
      go('A Fighter flies to the Western Mediterranean, beside Rome.', 'rome', ['westernMediterranean'], [['fighter', 1]]),
      go('A second to the North Sea, beside the Bay of Biscay with Red’s Battleship.', 'rome', ['cisalpine', 'gaul', 'burgundy', 'northSea'], [['fighter', 1]]),
      go('A third and a Nuke to the Black Sea, where Red has nothing.', 'rome', ['centralMediterranean', 'easternMediterranean', 'blackSea'], [['fighter', 1], ['nuke', 1]]),
      go('Star Wars go to the Black Sea as well.', 'rome', ['blackSea'], [['starwars', 1]], unitsIn('red', 'blackSea', 3)),
      go('The other Nuke to the Central Mediterranean, beside Rome.', 'rome', ['centralMediterranean'], [['nuke', 1]]),
      done('The action ends. In the Black Sea only Star Wars stay: aircraft are no base for each other.', has('red', 'blackSea', ['starwars']), unitsIn('red', 'westernMediterranean', 1), unitsIn('red', 'northSea', 1), unitsIn('red', 'centralMediterranean', 1)),
    ],
  },
  {
    id: 'AIR-7a', title: 'Star Wars shut out Nukes', covers: ['AIR-7'],
    start: () => near({ areas: ['cisalpine'], age: 7, level: 49, units: { cisalpine: [['motorised', 1], ['nuke', 1]] } }, { areas: ['honshu', 'rome'], age: 7, level: 49, units: { rome: [['motorised', 1], ['starwars', 1]] } }),
    script: [
      red,
      cant('Blue has Star Wars in Rome: the Nuke can’t go there.', 'cisalpine', ['rome'], [['nuke', 1]], /never enter/),
      cant('Nor pass to Apulia.', 'cisalpine', ['rome', 'apulia'], [['nuke', 1]], /never enter/),
      go('By sea it gets there.', 'cisalpine', ['centralMediterranean', 'apulia'], [['nuke', 1]], unitsIn('red', 'apulia', 1)),
    ],
  },
  {
    id: 'AIR-8a', title: 'A treaty binds Star Wars', covers: ['AIR-8'],
    start: () => near({ areas: ['cisalpine'], age: 7, level: 49, units: { cisalpine: [['motorised', 1], ['starwars', 1]] }, onMap: { cisalpine: ['peaceTreaty'] } }, { areas: ['rome'], age: 7, level: 49, onMap: { rome: ['peaceTreaty'] } }, { edit: (g) => void g.peaceTreaties.push({ a: 'red', b: 'blue', areaA: 'cisalpine', areaB: 'rome' }) }),
    script: [red, cant('Red and Blue have a peace treaty.', 'cisalpine', ['rome'], [['starwars', 1]], /peace treaty/), go('Peru is open.', 'cisalpine', ['peru'], [['starwars', 1]], unitsIn('red', 'peru', 1))],
  },
  // ------------------------------------------------------- past others on land
  {
    id: 'PAS-1a', title: 'Two to one', covers: ['PAS-1', 'PAS-2'],
    start: () => near({ areas: ['cisalpine'], units: { cisalpine: [['spear', 1], ['ltHorse', 3], ['sword', 4]] } }, { areas: ['honshu', 'rome'], units: { rome: [['spear', 2]] } }),
    script: [
      red,
      cant('Two of Blue’s units stand in Rome. Three Light horse can’t ride through to Apulia.', 'cisalpine', ['rome', 'apulia'], [['ltHorse', 3]], TWICE),
      go('Three Swords go into Rome.', 'cisalpine', ['rome'], [['sword', 3]]),
      cant('Three aren’t twice two.', 'cisalpine', ['rome', 'apulia'], [['ltHorse', 3]], TWICE),
      go('The fourth Sword follows.', 'cisalpine', ['rome'], [['sword', 1]]),
      go('Now the Light horse ride through.', 'cisalpine', ['rome', 'apulia'], [['ltHorse', 3]], unitsIn('red', 'apulia', 3), unitsIn('red', 'rome', 4)),
    ],
  },
  {
    id: 'PAS-2a', title: 'Stopping first doesn’t help', covers: ['PAS-2', 'PAS-3'],
    start: () => near({ areas: ['cisalpine'], units: { cisalpine: [['spear', 1], ['ltHorse', 3]] } }, { areas: ['honshu', 'rome'], units: { rome: [['spear', 1]] } }),
    script: [
      red,
      go('Three Light horse ride into Rome, where one unit of Blue’s stands.', 'cisalpine', ['rome'], [['ltHorse', 3]]),
      cant('Two can’t go on: one that stays isn’t twice one.', 'rome', ['apulia'], [['ltHorse', 2]], FIGHT),
      cant('Nor all three.', 'rome', ['apulia'], [['ltHorse', 3]], FIGHT),
      go('One can: two stay.', 'rome', ['apulia'], [['ltHorse', 1]], unitsIn('red', 'apulia', 1), unitsIn('red', 'rome', 2)),
    ],
  },
  {
    id: 'PAS-4a', title: 'Two enemies, one unit each', covers: ['PAS-4'],
    start: () => near({ areas: ['cisalpine'], units: { cisalpine: [['spear', 1], ['ltHorse', 3]] } }, { areas: ['honshu', 'rome'] }, { green: { areas: ['java'], units: { rome: [['spear', 1]] } }, edit: (g) => void (g.areas.rome.heldBy = 'blue') }),
    script: [
      red,
      go('Blue and Green each have a unit in Rome. Two Light horse ride in.', 'cisalpine', ['rome'], [['ltHorse', 2]]),
      go('Two are twice as many as each has: the third rides through.', 'cisalpine', ['rome', 'apulia'], [['ltHorse', 1]], unitsIn('red', 'apulia', 1)),
    ],
  },
  {
    id: 'PAS-5a', title: 'Fighters stop, Nukes and Star Wars don’t', covers: ['PAS-5', 'PAS-6'],
    start: () => near({ areas: ['cisalpine'], age: 7, level: 49, units: { cisalpine: [['motorised', 1], ['fighter', 1], ['nuke', 1], ['starwars', 1]] } }, { areas: ['honshu', 'rome'], age: 7, level: 49 }),
    script: [
      red,
      cant('A Fighter can’t fly over Blue’s unit in Rome.', 'cisalpine', ['rome', 'apulia'], [['fighter', 1]], TWICE),
      go('A Nuke can.', 'cisalpine', ['rome', 'apulia'], [['nuke', 1]], unitsIn('red', 'apulia', 1)),
      go('Star Wars go into Rome…', 'cisalpine', ['rome'], [['starwars', 1]]),
      go('…and out again.', 'rome', ['sicily'], [['starwars', 1]], unitsIn('red', 'sicily', 1)),
    ],
  },
  {
    id: 'PAS-7a', title: 'A kingdom bars the way too', covers: ['PAS-7'],
    start: () => near({ areas: ['cisalpine'], units: { cisalpine: [['spear', 1], ['ltHorse', 3]] } }, { areas: ['honshu'] }, {
      options: { neutralKingdoms: true },
      edit: (g) => {
        g.units.k1 = { id: 'k1', empireId: 'kingdom', type: 'spear', set: 'kingdom', area: 'rome', mp: 0 }
        g.areas.rome.heldBy = 'kingdom'
      },
    }),
    script: [red, cant('One kingdom unit in Rome: a Light horse can’t pass.', 'cisalpine', ['rome', 'apulia'], [['ltHorse', 1]], TWICE), go('Two go in.', 'cisalpine', ['rome'], [['ltHorse', 2]]), go('Now the third passes.', 'cisalpine', ['rome', 'apulia'], [['ltHorse', 1]], unitsIn('red', 'apulia', 1))],
  },
  // ------------------------------------------------------- past others at sea
  {
    id: 'FLT-1a', title: 'Twice their fleet: through and ashore', covers: ['FLT-1', 'FLT-2'],
    start: () => strait([['cruiser', 1]], [['cruiser', 1], ['fighter', 1]], [['cruiser', 1]]),
    script: [red, go('Blue has a ship in the Western Mediterranean, Red a ship and a Fighter. Red’s Cruiser sails through and lands in Andalucia, which is Blue’s.', 'rome', ['westernMediterranean', 'andalucia'], [['cruiser', 1]], unitsIn('red', 'andalucia', 1))],
  },
  {
    id: 'FLT-2a', title: 'Slipping past, but not to them', covers: ['FLT-2', 'FLT-3'],
    start: () => near({ areas: ['rome', 'portugal'], age: 7, units: { rome: [['rifle', 1], ['cruiser', 2]], portugal: [['rifle', 2]] } }, { areas: ['andalucia', 'morocco'], age: 7, units: { westernMediterranean: [['cruiser', 1]] } }),
    script: [
      red,
      cant('Red has nothing in the Western Mediterranean, where Blue’s Cruiser is. It can’t sail through to Blue’s Andalucia.', 'rome', ['westernMediterranean', 'andalucia'], [['cruiser', 1]], FLEET),
      go('To Aragon, which is nobody’s, it can.', 'rome', ['westernMediterranean', 'aragon'], [['cruiser', 1]], unitsIn('red', 'aragon', 1)),
      cant('Now no unit of Red’s may end in an area of Blue’s: not a Rifle from Portugal in Andalucia.', 'portugal', ['andalucia'], [['rifle', 1]], /went past the Blue at sea/),
      cant('Not even a ship in the sea Blue’s Cruiser holds.', 'rome', ['westernMediterranean'], [['cruiser', 1]], /went past the Blue at sea/),
      go('The Rifle may go to Castile.', 'portugal', ['castile'], [['rifle', 1]], unitsIn('red', 'castile', 1)),
    ],
  },
  {
    id: 'FLT-4a', title: 'Already in their land: no slipping past', covers: ['FLT-4'],
    start: () => near({ areas: ['rome', 'portugal'], age: 7, units: { rome: [['rifle', 1], ['cruiser', 1]], portugal: [['rifle', 2]] } }, { areas: ['andalucia', 'morocco'], age: 7, units: { westernMediterranean: [['cruiser', 1]] } }),
    script: [red, go('A Rifle marches from Portugal into Blue’s Andalucia.', 'portugal', ['andalucia'], [['rifle', 1]]), cant('So Red’s Cruiser can’t slip past Blue’s to Aragon.', 'rome', ['westernMediterranean', 'aragon'], [['cruiser', 1]], FLEET)],
  },
  {
    id: 'FLT-5a', title: 'Stopping among them first', covers: ['FLT-5'],
    start: () => strait([['cruiser', 2]], [], [['cruiser', 1]]),
    script: [
      red,
      go('Two Cruisers sail into the Western Mediterranean, where Blue’s is.', 'rome', ['westernMediterranean'], [['cruiser', 2]]),
      cant('One can’t go on to Blue’s Andalucia: only one ship would stay.', 'westernMediterranean', ['andalucia'], [['cruiser', 1]], FLEET),
    ],
  },
  {
    id: 'FLT-6a', title: 'Fighters over a fleet, and over Fighters', covers: ['FLT-6', 'FLT-7'],
    start: () => near({ areas: ['rome'], age: 7, units: { rome: [['rifle', 1], ['fighter', 3], ['cruiser', 2]] } }, { areas: ['andalucia', 'epirus'], age: 7, units: { westernMediterranean: [['cruiser', 3]], centralMediterranean: [['cruiser', 1], ['fighter', 1]] } }),
    script: [
      red,
      go('Three ships of Blue’s don’t stop a Fighter on its way to Andalucia, which is Blue’s.', 'rome', ['westernMediterranean', 'andalucia'], [['fighter', 1]], unitsIn('red', 'andalucia', 1)),
      cant('In the Central Mediterranean Blue has a Fighter: Red’s can’t fly over it to Epirus.', 'rome', ['centralMediterranean', 'epirus'], [['fighter', 1]], FLEET),
      go('Two Cruisers sail there.', 'rome', ['centralMediterranean'], [['cruiser', 2]]),
      cant('Ships don’t help: it takes twice as many aircraft.', 'rome', ['centralMediterranean', 'epirus'], [['fighter', 1]], FLEET),
    ],
  },
  {
    id: 'FLT-6b', title: 'Two Fighters clear the way for a third', covers: ['FLT-6'],
    start: () => near({ areas: ['rome'], age: 7, units: { rome: [['rifle', 1], ['fighter', 3]] } }, { areas: ['honshu', 'epirus'], age: 7, units: { centralMediterranean: [['fighter', 1]] } }),
    script: [red, go('Two of Red’s Fighters meet Blue’s over the Central Mediterranean.', 'rome', ['centralMediterranean'], [['fighter', 2]]), go('The third flies on to Epirus, which is Blue’s.', 'rome', ['centralMediterranean', 'epirus'], [['fighter', 1]], unitsIn('red', 'epirus', 1))],
  },
  {
    id: 'FLT-8a', title: 'Soldiers aboard are no ships', covers: ['FLT-8'],
    start: () => strait([['cruiser', 2], ['sword', 1]], [], [['cruiser', 1]]),
    script: [
      red,
      go('A Cruiser sails into the Western Mediterranean with a Sword aboard: two units, one ship.', 'rome', ['westernMediterranean'], [['cruiser', 1], ['sword', 1]], unitsIn('red', 'westernMediterranean', 2)),
      cant('That isn’t twice Blue’s one Cruiser: another can’t go through to Andalucia.', 'rome', ['westernMediterranean', 'andalucia'], [['cruiser', 1]], FLEET),
    ],
  },
  // ------------------------------------------------------- crossing arrows
  {
    id: 'ARW-1a', title: 'Enemy ships close a crossing', covers: ['ARW-1', 'ARW-2', 'ARW-6'],
    start: () => near({ areas: ['apulia'], age: 7, units: { apulia: [['rifle', 3], ['fighter', 1]] }, leaders: { apulia: ['artist'] } }, { areas: ['carthage'], age: 7, units: { centralMediterranean: [['cruiser', 1]] } }),
    script: [
      red,
      cant('The arrow from Apulia to Sicily crosses the Central Mediterranean. Blue’s ship is there.', 'apulia', ['sicily'], [['rifle', 1]], ARROW),
      lead('A Fighter flies over, with an Artist.', 'apulia', ['sicily'], [['fighter', 1]], unitsIn('red', 'sicily', 1), leadersIn('red', 'sicily', 1)),
    ],
  },
  {
    id: 'ARW-1b', title: 'With no ships about, they walk', covers: ['ARW-1'],
    start: () => near({ areas: ['apulia'], units: { apulia: [['spear', 2]] } }, { areas: ['carthage'] }),
    script: [red, go('A Spear crosses from Apulia to Sicily without a ship.', 'apulia', ['sicily'], [['spear', 1]], unitsIn('red', 'sicily', 1))],
  },
  {
    id: 'ARW-3a', title: 'Two ships to their one', covers: ['ARW-3'],
    start: () => near({ areas: ['apulia', 'rome'], age: 7, units: { apulia: [['rifle', 2], ['cruiser', 1]], centralMediterranean: [['cruiser', 1]] } }, { areas: ['carthage'], age: 7, units: { centralMediterranean: [['cruiser', 1]] } }),
    script: [
      red,
      cant('One ship each: the crossing is closed.', 'apulia', ['sicily'], [['rifle', 1]], ARROW),
      go('Red’s second Cruiser arrives.', 'apulia', ['centralMediterranean'], [['cruiser', 1]]),
      go('A Rifle crosses.', 'apulia', ['sicily'], [['rifle', 1]], unitsIn('red', 'sicily', 1)),
    ],
  },
  {
    id: 'ARW-4a', title: 'An arrow between two seas', covers: ['ARW-4'],
    start: () => near({ areas: ['mauretania'], units: { mauretania: [['spear', 2]] } }, { areas: ['carthage'], units: { westernMediterranean: [['galley', 1]] } }),
    script: [red, go('Blue’s Galley is in the Western Mediterranean, but nobody in the Pillars of Hercules: a Spear crosses from Mauretania to Andalucia.', 'mauretania', ['andalucia'], [['spear', 1]], unitsIn('red', 'andalucia', 1))],
  },
  {
    id: 'ARW-4b', title: 'Both seas held', covers: ['ARW-4', 'ARW-5'],
    start: () => near({ areas: ['mauretania'], units: { mauretania: [['spear', 2], ['galley', 2]] } }, { areas: ['carthage', 'morocco'], units: { westernMediterranean: [['galley', 1]], pillarsOfHercules: [['galley', 1]] } }),
    script: [
      red,
      cant('Blue has a Galley in each: a Spear can’t cross to Andalucia.', 'mauretania', ['andalucia'], [['spear', 1]], ARROW),
      go('Two Galleys of Red’s sail into the Pillars of Hercules.', 'mauretania', ['pillarsOfHercules'], [['galley', 2]]),
      go('That is enough, though the Western Mediterranean is still Blue’s.', 'mauretania', ['andalucia'], [['spear', 1]], unitsIn('red', 'andalucia', 1)),
    ],
  },
  {
    id: 'ARW-7a', title: 'Over the Great Lakes', covers: ['ARW-7'],
    start: () => near({ areas: ['newEngland'], units: { newEngland: [['spear', 2]] } }, { areas: ['quebec'], units: { northAmericanBasin: [['galley', 1]], hudsonBay: [['galley', 1]] } }),
    script: [red, go('Blue’s Galleys lie in the seas on both sides; a Spear crosses the lake from New England to Ontario.', 'newEngland', ['ontario'], [['spear', 1]], unitsIn('red', 'ontario', 1))],
  },
  ...([
    ['8', 'denmark', 'sweden', 'balticSea', 'poland', 'northSea', 'Denmark', 'Sweden', 'the Baltic Sea', 'the North Sea'],
    ['9', 'labrador', 'newfoundland', 'baffinBay', 'iceland', 'northAmericanBasin', 'Labrador', 'Newfoundland', 'Baffin Bay', 'the North American Basin'],
  ] as const).flatMap(([n, from, to, sea, blue, beside, From, To, Sea, Beside]): EffectCase[] => [
    {
      id: `ARW-${n}a`, title: `${From} to ${To}`, covers: [`ARW-${n}`],
      start: () => near({ areas: [from], age: 5, units: { [from]: [['rifle', 2]] } }, { areas: [blue], age: 5, units: { [beside]: [['shipOfTheLine', 1]] } }),
      script: [red, go(`Blue’s ship in ${Beside} is beside the crossing, not on it: a Rifle goes from ${From} to ${To}.`, from, [to], [['rifle', 1]], unitsIn('red', to, 1))],
    },
    {
      id: `ARW-${n}b`, title: `${From} to ${To}, held from ${Sea}`, covers: [`ARW-${n}`, 'ARW-2'],
      start: () => near({ areas: [from], age: 5, units: { [from]: [['rifle', 2]] } }, { areas: [blue], age: 5, units: { [sea]: [['shipOfTheLine', 1]] } }),
      script: [red, cant(`Blue’s ship in ${Sea} closes it.`, from, [to], [['rifle', 1]], ARROW)],
    },
  ]),
  {
    id: 'ARW-10a', title: 'Formosa: one sea open', covers: ['ARW-10', 'ARW-4'],
    start: () => near({ areas: ['fukien'], units: { fukien: [['spear', 2]] } }, { areas: ['luzon'], units: { southChinaSea: [['galley', 1]] } }),
    script: [red, go('Blue’s Galley is in the South China Sea; the East China Sea is open. A Spear crosses from Fukien to Formosa.', 'fukien', ['formosa'], [['spear', 1]], unitsIn('red', 'formosa', 1))],
  },
  {
    id: 'ARW-10b', title: 'Formosa: both held', covers: ['ARW-10', 'ARW-4'],
    start: () => near({ areas: ['fukien'], units: { fukien: [['spear', 2]] } }, { areas: ['luzon'], units: { southChinaSea: [['galley', 1]], eastChinaSea: [['galley', 1]] } }),
    script: [red, cant('Blue has Galleys in both seas: nobody crosses.', 'fukien', ['formosa'], [['spear', 1]], ARROW)],
  },
]
