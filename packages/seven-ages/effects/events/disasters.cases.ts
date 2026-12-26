// Natural and civil disasters: a card is picked, the leaders of the empire
// struck are counted against it. The deck of each case holds cards of one
// value only, so the pick is known.

import { check, cityIs, disordered, gainsLevels, play, refuse, unitsIn, type EffectCase } from '../kit.ts'
import { armyIs, chooseArea, civilising, event, ownedBy, used } from './parts.ts'

const red = { areas: ['rome'] }

export const cases: EffectCase[] = [
  civilising({
    id: 'C26-1a',
    title: 'Equine Fever: cavalry in one area',
    covers: ['C26-1', 'C26-3', 'EV-5'],
    world: { red, blue: { areas: ['greece', 'thracia'], units: { greece: [['chariot', 3], ['spear', 2]], thracia: [['chariot', 1]] }, leaders: { thracia: ['artist'] } }, deck: [3] },
    hand: ['Equine Fever & Tank Traps'],
    script: [
      play('Red picks a 3, less Blue’s 1 leader: 2 Chariots go. The Spears, and the Chariot in Thracia, stay.', event('red', 'Equine Fever & Tank Traps', 'greece'), armyIs('blue', 'greece', { chariot: 1, spear: 2 }, 'A Chariot and 2 Spears are left in Greece'), unitsIn('blue', 'thracia', 1), check('The card picked is on the discard pile too', (s) => s.game.discard.length, 2)),
    ],
  }),
  civilising({
    id: 'C26-2a',
    title: 'Equine Fever: one at least, and only where there is cavalry',
    covers: ['C26-2', 'C26-4'],
    world: { red, blue: { areas: ['greece', 'thracia'], units: { greece: [['chariot', 3]], thracia: [['spear', 3]] } }, deck: [0] },
    hand: ['Equine Fever & Tank Traps'],
    script: [
      refuse('Red tries it on Thracia, which has only Spears.', event('red', 'Equine Fever & Tank Traps', 'thracia'), /no cavalry there/),
      play('In Greece Red picks a 0. One Chariot goes all the same.', event('red', 'Equine Fever & Tank Traps', 'greece'), unitsIn('blue', 'greece', 2)),
    ],
  }),

  civilising({
    id: 'C80-1a',
    title: 'Volcano: units of every kind',
    covers: ['C80-1', 'C80-4'],
    world: { red, blue: { areas: ['greece', 'epirus'], units: { greece: [['spear', 3], ['chariot', 1], ['archer', 1]], epirus: [['spear', 2]] }, leaders: { epirus: ['artist'] } }, deck: [5] },
    hand: ['Volcano'],
    script: [play('Red picks a 5, less Blue’s 1 leader: 4 of the 5 units in Greece are lost. Epirus next to it is spared.', event('red', 'Volcano', 'greece'), armyIs('blue', 'greece', { spear: 1 }, 'One Spear is left in Greece'), unitsIn('blue', 'epirus', 2))],
  }),
  civilising({
    id: 'C80-2a',
    title: 'Volcano: one at least, and only in the mountains of an empire',
    covers: ['C80-2', 'C80-3'],
    world: { red, blue: { areas: ['greece', 'thracia'], units: { greece: [['spear', 3]], thracia: [['spear', 3]] }, leaders: { greece: ['artist', 'scientist', 'tactician'] } }, deck: [2] },
    hand: ['Volcano'],
    script: [
      refuse('Thracia isn’t a mountain area.', event('red', 'Volcano', 'thracia'), /mountain area/),
      refuse('Nobody holds Epirus.', event('red', 'Volcano', 'epirus'), /an empire controls/),
      play('Greece: a 2 less 3 leaders. One unit is lost all the same.', event('red', 'Volcano', 'greece'), unitsIn('blue', 'greece', 2)),
    ],
  }),

  civilising({
    id: 'C101-1a',
    title: 'Tsunami: at sea, aircraft first',
    covers: ['C101-1', 'C101-3', 'C101-4'],
    world: { red: { ...red, age: 7 }, blue: { areas: ['greece'], age: 7, units: { greece: [['rifle', 3]], centralMediterranean: [['cruiser', 2], ['fighter', 2]] }, leaders: { greece: ['artist'] } }, deck: [4] },
    hand: ['Tsunami'],
    script: [
      refuse('Red tries it on Greece.', event('red', 'Tsunami', 'greece'), /sea or ocean area/),
      play('In the Central Mediterranean: a 4 less 1 leader. Both Fighters go first, then a Cruiser.', event('red', 'Tsunami', 'centralMediterranean'), armyIs('blue', 'centralMediterranean', { cruiser: 1 }, 'One Cruiser is left')),
    ],
  }),
  civilising({
    id: 'C101-2a',
    title: 'Tsunami: one unit at least',
    covers: ['C101-2'],
    world: { red, blue: { areas: ['greece'], units: { greece: [['spear', 1]], centralMediterranean: [['galley', 3]] } }, deck: [0] },
    hand: ['Tsunami'],
    script: [play('Red picks a 0. One Galley is lost all the same.', event('red', 'Tsunami', 'centralMediterranean'), unitsIn('blue', 'centralMediterranean', 2))],
  }),

  civilising({
    id: 'C8-1a',
    title: 'Earthquake: the mountains around, of any empire',
    covers: ['C8-1', 'C8-2', 'C8-3', 'C8-4', 'C8-5'],
    world: { red, blue: { areas: ['greece', 'epirus', 'thracia'], cities: { greece: 3, epirus: 1 } }, green: { areas: ['achaea'] }, deck: [5] },
    hand: ['Earthquake'],
    script: [
      play('Red picks a 5. Greece’s city falls from 3 to 1; Greece, Achaea and Epirus are disordered. Thracia is no mountain area. Blue goes back one level for its two areas, Green one for its one.', event('red', 'Earthquake', 'greece'), cityIs('greece', 1), cityIs('epirus', 1), disordered('greece', 'achaea', 'epirus'), gainsLevels('blue', -1), gainsLevels('green', -1), gainsLevels('red', 0)),
    ],
  }),
  civilising({
    id: 'C8-2a',
    title: 'Earthquake: no farther than the card reaches',
    covers: ['C8-2'],
    world: { red, blue: { areas: ['greece', 'epirus', 'achaea'], leaders: { epirus: ['artist'] } }, deck: [2] },
    hand: ['Earthquake'],
    script: [play('Red picks a 2, less Blue’s 1 leader: Greece alone is struck.', event('red', 'Earthquake', 'greece'), disordered('greece'))],
  }),
  civilising({
    id: 'C8-6a',
    title: 'Earthquake: a total of 0 does nothing',
    covers: ['C8-6', 'C8-7'],
    world: { red, blue: { areas: ['greece', 'thracia'], cities: { greece: 3 }, leaders: { greece: ['artist', 'scientist'] } }, deck: [2] },
    hand: ['Earthquake'],
    script: [
      refuse('Thracia isn’t a mountain area.', event('red', 'Earthquake', 'thracia'), /mountain area/),
      refuse('Nobody holds Epirus.', event('red', 'Earthquake', 'epirus'), /an empire controls/),
      play('Greece: a 2 less 2 leaders is 0. The earth is still.', event('red', 'Earthquake', 'greece'), cityIs('greece', 3), disordered(), gainsLevels('blue', 0)),
    ],
  }),

  civilising({
    id: 'C110-1a',
    title: 'Fire: from forest to forest',
    covers: ['C110-1'],
    world: { red, blue: { areas: ['austria', 'dacia', 'germany', 'poland'], leaders: { austria: ['artist'] } }, deck: [3] },
    hand: ['Fire'],
    script: [play('Red picks a 3, less Blue’s 1 leader: Austria and one forest next to it, Dacia.', event('red', 'Fire', 'austria'), disordered('austria', 'dacia'))],
  }),
  civilising({
    id: 'C110-3a',
    title: 'Fire: only forest and jungle burn',
    covers: ['C110-3', 'C110-4'],
    world: { red, blue: { areas: ['austria', 'dacia', 'alps', 'hungary'] }, deck: [6] },
    hand: ['Fire'],
    script: [
      refuse('Hungary is fertile land.', event('red', 'Fire', 'hungary'), /forest or jungle/),
      refuse('Nobody holds Germany.', event('red', 'Fire', 'germany'), /an empire controls/),
      play('A 6 is enough for all around Austria. The Alps and Hungary don’t burn.', event('red', 'Fire', 'austria'), disordered('austria', 'dacia')),
    ],
  }),
  civilising({
    id: 'C110-2a',
    title: 'Fire: the area itself at least',
    covers: ['C110-2'],
    world: { red, blue: { areas: ['austria', 'dacia'], leaders: { dacia: ['artist', 'scientist'] } }, deck: [1] },
    hand: ['Fire'],
    script: [play('A 1 less 2 leaders: Austria burns all the same, and nothing else.', event('red', 'Fire', 'austria'), disordered('austria'))],
  }),

  civilising({
    id: 'C63-1a',
    title: 'Flood: down the Nile',
    covers: ['C63-1', 'C63-4'],
    world: { red, blue: { areas: ['sudan', 'egypt', 'nubia', 'ethiopia'], leaders: { nubia: ['artist'] } }, deck: [4] },
    hand: ['Flood'],
    script: [play('Sudan lies on the Nile and the Congo; Red has the Nile flood. A 4 less 1 leader: Sudan, Egypt and Ethiopia. Cyrenaica, which nobody holds, is passed over.', event('red', 'Flood', 'sudan', '1'), disordered('sudan', 'egypt', 'ethiopia'))],
  }),
  civilising({
    id: 'C63-2a',
    title: 'Flood: the area itself at least, and only by a river',
    covers: ['C63-2', 'C63-5'],
    world: { red, blue: { areas: ['egypt', 'nubia', 'carthage'] }, deck: [0] },
    hand: ['Flood'],
    script: [
      refuse('Carthage has no river.', event('red', 'Flood', 'carthage'), /next to a river/),
      play('Red picks a 0. Egypt is flooded all the same, and Egypt alone.', event('red', 'Flood', 'egypt'), disordered('egypt')),
    ],
  }),
  civilising({
    id: 'C63-3a',
    title: 'Flood: never up the river',
    covers: ['C63-3'],
    world: { red, blue: { areas: ['egypt', 'nubia', 'sudan'] }, deck: [7] },
    hand: ['Flood'],
    script: [play('A 7 at the mouth of the Nile: Egypt, and Nubia across from it on the Red Sea. Sudan lies up the river, and stays dry.', event('red', 'Flood', 'egypt'), disordered('egypt', 'nubia'))],
  }),
  civilising({
    id: 'C63-1b',
    title: 'Flood: along one river, not over to the next',
    covers: ['C63-1'],
    world: { red, blue: { areas: ['mordovia', 'donBasin', 'volga', 'gorky'] }, deck: [7] },
    hand: ['Flood'],
    script: [play('Mordovia lies between the Volga and the Don. Red has the Don flood: Mordovia and the Don Basin. The Volga keeps to its bed.', event('red', 'Flood', 'mordovia', '1'), disordered('mordovia', 'donBasin'))],
  }),

  civilising({
    id: 'C66-1a',
    title: 'Hurricane: a unit in the sea and in each area around it',
    covers: ['C66-1', 'C66-4'],
    world: { red: { areas: ['gaul'] }, blue: { areas: ['greece', 'epirus'], units: { greece: [['spear', 2]], epirus: [['spear', 2]], centralMediterranean: [['galley', 2]] }, leaders: { greece: ['artist'] } }, green: { areas: ['carthage'], units: { carthage: [['spear', 2]] } }, deck: [4] },
    hand: ['Hurricane'],
    script: [play('A 4 less Blue’s 1 leader: 3 areas. A Galley in the Central Mediterranean, a unit in Carthage and one in Epirus; Greece is out of its reach.', event('red', 'Hurricane', 'centralMediterranean'), unitsIn('blue', 'centralMediterranean', 1), unitsIn('green', 'carthage', 1), unitsIn('blue', 'epirus', 1), unitsIn('blue', 'greece', 2), disordered('carthage', 'epirus'))],
  }),
  civilising({
    id: 'C66-2a',
    title: 'Hurricane: at least the sea itself, an aircraft first',
    covers: ['C66-2', 'C66-3', 'C66-5'],
    world: { red: { areas: ['gaul'], age: 7 }, blue: { areas: ['greece'], age: 7, units: { greece: [['rifle', 2]], centralMediterranean: [['cruiser', 1], ['fighter', 1]] } }, deck: [0] },
    hand: ['Hurricane'],
    script: [
      refuse('Red tries it on Greece.', event('red', 'Hurricane', 'greece'), /sea or ocean area/),
      refuse('Nobody holds the Black Sea.', event('red', 'Hurricane', 'blackSea'), /an empire controls/),
      play('Red picks a 0: the Fighter is lost all the same, and nothing else.', event('red', 'Hurricane', 'centralMediterranean'), armyIs('blue', 'centralMediterranean', { cruiser: 1 }, 'The Cruiser is left'), unitsIn('blue', 'greece', 2), disordered()),
    ],
  }),

  civilising({
    id: 'C59-1a',
    title: 'Urban Riots: the biggest cities first',
    covers: ['C59-1', 'C59-3'],
    world: { red, blue: { areas: ['greece', 'epirus', 'thracia', 'achaea'], age: 4, cities: { greece: 5, epirus: 3, thracia: 3, achaea: 1 }, leaders: { greece: ['artist'] } }, deck: [3] },
    hand: ['Urban Riots'],
    script: [play('A 3 less 1 leader: Greece falls from 5 to 3 and Epirus from 3 to 1, both disordered.', event('red', 'Urban Riots', 'blue'), cityIs('greece', 3), cityIs('epirus', 1), cityIs('thracia', 3), disordered('greece', 'epirus'))],
  }),
  civilising({
    id: 'C59-2a',
    title: 'Urban Riots: one at least, none below 3',
    covers: ['C59-2', 'C59-3'],
    world: { red, blue: { areas: ['greece', 'epirus', 'achaea'], cities: { greece: 3, epirus: 3, achaea: 1 }, leaders: { epirus: ['artist', 'scientist', 'tactician'] } }, deck: [2] },
    hand: ['Urban Riots'],
    script: [play('A 2 less 3 leaders: one city all the same.', event('red', 'Urban Riots', 'blue'), disordered('epirus'), cityIs('epirus', 1), cityIs('greece', 3), cityIs('achaea', 1))],
  }),
  civilising({
    id: 'C59-1b',
    title: 'Urban Riots: a 7 can’t touch a city of 1',
    covers: ['C59-3', 'C59-4', 'C59-5'],
    world: { red, blue: { areas: ['greece', 'achaea'], cities: { greece: 3, achaea: 1 } }, green: { areas: ['egypt'] }, orange: { areas: ['carthage'], cities: { carthage: 3 }, has: ['justRule'], leaders: { carthage: ['artist'] } }, deck: [7] },
    hand: ['Urban Riots'],
    script: [
      refuse('Green’s only city is one of 1.', event('red', 'Urban Riots', 'green'), /no city of level 3/),
      refuse('Orange has Just rule.', event('red', 'Urban Riots', 'orange'), /Just rule/),
      play('Blue: a 7 is more than enough for Greece. Achaea’s city of 1 is spared.', event('red', 'Urban Riots', 'blue'), cityIs('greece', 1), cityIs('achaea', 1), disordered('greece')),
    ],
  }),

  civilising({
    id: 'C11-1a',
    title: 'Barracks Revolt: the biggest army without a leader',
    covers: ['C11-1', 'C11-2', 'C11-3'],
    world: { red, blue: { areas: ['greece', 'epirus', 'thracia', 'achaea'], units: { greece: [['spear', 4]], epirus: [['spear', 5]], thracia: [['spear', 3]], achaea: [['spear', 2]] }, leaders: { epirus: ['tactician'] } }, deck: [1] },
    hand: ['Barracks Revolt'],
    script: [play('It starts in Greece with 4 units; the 5 in Epirus have a leader. A 1 plus that leader is 2: Thracia’s 3 join, Achaea’s 2 don’t.', event('red', 'Barracks Revolt', 'blue'), disordered('greece', 'thracia'))],
  }),
  civilising({
    id: 'C11-4a',
    title: 'Barracks Revolt: more than the total, not as many',
    covers: ['C11-4'],
    world: { red, blue: { areas: ['greece', 'thracia', 'achaea'], units: { greece: [['spear', 5]], thracia: [['spear', 3]], achaea: [['spear', 4]] } }, deck: [3] },
    hand: ['Barracks Revolt'],
    script: [play('A 3 and no leaders: Achaea’s 4 join Greece, Thracia’s 3 don’t.', event('red', 'Barracks Revolt', 'blue'), disordered('greece', 'achaea'))],
  }),
  civilising({
    id: 'C11-5a',
    title: 'Barracks Revolt: a tie is the player’s choice',
    covers: ['C11-5'],
    world: { red, blue: { areas: ['greece', 'thracia', 'achaea'], units: { greece: [['spear', 3]], thracia: [['spear', 3]], achaea: [['spear', 1]] } }, deck: [6] },
    hand: ['Barracks Revolt'],
    script: [
      refuse('Achaea has only 1 unit: it can’t start there.', event('red', 'Barracks Revolt', 'blue', 'achaea'), /choose/),
      play('Greece and Thracia both have 3. Red chooses Thracia; the 6 it picks keeps the rest quiet.', event('red', 'Barracks Revolt', 'blue', 'thracia'), disordered('thracia')),
    ],
  }),

  civilising({
    id: 'C102-1a',
    title: 'Plague: from area to area, each player in turn',
    covers: ['C102-2', 'C102-3', 'C102-4', 'C102-5'],
    world: { red, blue: { areas: ['greece', 'epirus'], units: { greece: [['spear', 2]], epirus: [['spear', 2]] }, leaders: { greece: ['artist'] } }, green: { areas: ['thracia'], units: { thracia: [['spear', 2]] }, leaders: { thracia: ['artist', 'scientist', 'tactician'] } }, deck: [3] },
    hand: ['Plague'],
    script: [
      play('Greece: a 3 is more than Blue’s 1 leader. A unit dies and the area is disordered.', event('red', 'Plague', 'greece'), unitsIn('blue', 'greece', 1), disordered('greece')),
      play('Blue, on Red’s left, chooses Epirus next to Greece: another 3.', chooseArea('blue', 'epirus'), unitsIn('blue', 'epirus', 1), disordered('greece', 'epirus')),
      refuse('Green is next. Greece has had it already.', chooseArea('green', 'greece'), /unchosen/),
      play('It chooses Thracia: a 3 isn’t more than Green’s 3 leaders. The plague ends there.', chooseArea('green', 'thracia'), unitsIn('green', 'thracia', 2), disordered('greece', 'epirus'), check('Nobody is asked to go on', (s) => s.game.plague ?? null, null)),
    ],
  }),
  civilising({
    id: 'C102-1b',
    title: 'Plague: no more than the leaders, no plague',
    covers: ['C102-1', 'C102-7'],
    world: { red, blue: { areas: ['greece', 'epirus'], units: { greece: [['spear', 2]] }, leaders: { epirus: ['artist', 'scientist'] } }, deck: [2] },
    hand: ['Plague'],
    script: [
      refuse('Nobody holds Thracia.', event('red', 'Plague', 'thracia'), /an empire holds/),
      play('Greece: a 2 isn’t more than Blue’s 2 leaders. Nothing happens.', event('red', 'Plague', 'greece'), unitsIn('blue', 'greece', 2), disordered()),
    ],
  }),
  civilising({
    id: 'C102-6a',
    title: 'Plague: nowhere left to go',
    covers: ['C102-6'],
    world: { red, blue: { areas: ['crete'], units: { crete: [['spear', 2]] } }, deck: [5] },
    hand: ['Plague'],
    script: [play('Crete is struck, and no empire holds anything next to it: nobody is asked where it goes.', event('red', 'Plague', 'crete'), unitsIn('blue', 'crete', 1), disordered('crete'), check('Nobody is asked to go on', (s) => s.game.plague ?? null, null))],
  }),

  civilising({
    id: 'C1-1a',
    title: 'New Dynasty: an empire in disorder changes hands',
    covers: ['C1-1', 'C1-3', 'C1-4'],
    world: { red, blue: { areas: ['greece', 'epirus', 'thracia', 'achaea', 'syria'], disordered: ['epirus', 'thracia', 'achaea', 'syria'], leaders: { greece: ['artist'] } }, deck: [2] },
    later: [['blue', 'civilise']],
    hand: ['New Dynasty'],
    script: [
      play('A 2 plus Blue’s 1 leader is 3, less than its 4 areas in disorder. Red’s player takes the empire; its capital, Greece, is disordered.', event('red', 'New Dynasty', 'blue'), ownedBy('blue', 'red'), disordered('greece', 'epirus', 'thracia', 'achaea', 'syria'), check('Its units are in a colour of Red’s player', (s) => Object.values(s.game.units).filter((u) => u.empireId === 'blue').every((u) => u.set === s.game.empires.blue.counterSet) && s.game.empires.blue.counterSet !== 'blue-dark'), check('Its Civilise marker is Red’s player’s to turn over', (s) => s.game.markers.find((m) => m.empireId === 'blue')?.owner, 'p1')),
    ],
  }),
  civilising({
    id: 'C1-2a',
    title: 'New Dynasty: as much as the disorder isn’t less',
    covers: ['C1-2', 'C1-6', 'C1-7'],
    world: { red, blue: { areas: ['greece', 'epirus', 'thracia', 'achaea'], disordered: ['epirus', 'thracia', 'achaea'], leaders: { greece: ['artist'] } }, green: { areas: ['egypt', 'nubia'], disordered: ['nubia'], leaders: { egypt: ['artist'] }, has: ['justRule'] }, deck: [2] },
    hand: ['New Dynasty'],
    script: [
      refuse('Red tries it on itself.', event('red', 'New Dynasty', 'red'), /another player’s empire/),
      refuse('Green has Just rule.', event('red', 'New Dynasty', 'green'), /Just rule/),
      play('Blue: a 2 plus 1 leader is 3, as many as its areas in disorder. Nothing changes.', event('red', 'New Dynasty', 'blue'), ownedBy('blue', 'blue'), disordered('epirus', 'thracia', 'achaea', 'nubia')),
    ],
  }),
  civilising({
    id: 'C1-5a',
    title: 'New Dynasty: not past your maximum of empires',
    covers: ['C1-5'],
    world: { red, blue: { areas: ['greece', 'epirus'], disordered: ['epirus'] }, options: { maxEmpires: 1 }, deck: [0] },
    hand: ['New Dynasty'],
    script: [refuse('In this room a player may have 1 empire, and Red has it.', event('red', 'New Dynasty', 'blue'), /already have your maximum/)],
  }),

  civilising({
    id: 'EV-6a',
    title: 'Leaders against an event: an Administrator is two',
    covers: ['EV-6', 'EV-7'],
    world: { red, blue: { areas: ['greece', 'epirus'], units: { greece: [['spear', 5]] }, leaders: { epirus: ['administrator', 'artist'] } }, deck: [4], edit: (g) => { g.goldenAge = { area: 'epirus', empireId: 'blue', turn: g.turn } } },
    hand: ['Volcano'],
    script: [play('A 4, less 2 for Blue’s Administrator and 1 for its Artist. The Golden Age in Epirus is no leader: 1 unit is lost.', event('red', 'Volcano', 'greece'), unitsIn('blue', 'greece', 4), ...used('Volcano'))],
  }),
  civilising({
    id: 'EV-8a',
    title: 'A Builder keeps his city standing',
    covers: ['EV-8'],
    world: { red, blue: { areas: ['greece', 'epirus'], cities: { greece: 3, epirus: 3 }, leaders: { epirus: ['builder'] } }, deck: [3] },
    hand: ['Urban Riots'],
    script: [play('A 3 less 1 leader: both cities are struck. Greece’s falls to 1, the Builder’s in Epirus stays at 3; both areas are disordered.', event('red', 'Urban Riots', 'blue'), cityIs('greece', 1), cityIs('epirus', 3), disordered('greece', 'epirus'))],
  }),
  ...(['on', 'off'] as const).map((takeThat) =>
    civilising({
      id: takeThat === 'on' ? 'EV-9a' : 'EV-9b',
      title: `Take that! ${takeThat}: an event on an empire out of Range`,
      covers: ['EV-9'],
      world: { red, blue: { areas: ['greece'] }, green: { areas: ['honshu'], money: 7 }, options: { takeThat } },
      hand: ['Top Stocks!'],
      script: [
        takeThat === 'on'
          ? refuse('Green is in Honshu, far out of the Range of Red’s Rome.', event('red', 'Top Stocks!', 'green'), /out of Range/)
          : play('Green is in Honshu, far out of Red’s Range. Without the option that doesn’t matter.', event('red', 'Top Stocks!', 'green'), check('Green has 14 money', (s) => s.game.empires.green.money, 14)),
      ],
    }),
  ),
]
