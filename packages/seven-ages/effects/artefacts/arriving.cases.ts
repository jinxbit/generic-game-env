// When each artefact may be played: the ages, the artefacts it needs first and
// the empires and areas it may go to. One case for each artefact; the card may
// go on any empire, so Red tries it on one that is too early, on one that is
// too late and on one that lacks something before playing it on Red.

import { check, disordered, gainsLevels, hasNot, noPower, play, type EmpireSpec, type Seat, type WorldSpec } from '../kit.ts'
import { setUp } from './parts.ts'

type Wrong = Parameters<typeof setUp>[0]['wrong'][number]

/** Red may have the artefact; Blue is too early for it, Green too late, Orange lacks what it needs. */
function when(o: {
  id: string
  covers?: string[]
  artefact: string
  title: string
  /** Red, the empire it goes to, and where. */
  red: EmpireSpec
  at?: string
  early?: Partial<EmpireSpec>
  late?: Partial<EmpireSpec>
  /** Empires of the right age without all it needs: what is missing, and the rules' words. */
  lacks?: [has: string[], why: string, because: RegExp][]
  /** Red's own areas where it can't go. */
  notAt?: [area: string, why: string, because: RegExp][]
  more?: Parameters<typeof setUp>[0]['more']
  glory?: number
  /** Blue, where the case doesn't need it for an empire that is too early. */
  blue?: Partial<EmpireSpec>
  edit?: WorldSpec['edit']
}) {
  const onMap = o.at !== undefined
  const age = o.red.age ?? 3
  const wrong: Wrong[] = []
  const place = (area: string) => (onMap ? { at: area } : {})
  const others: Partial<Record<Seat, EmpireSpec>> = {}
  if (o.early) {
    others.blue = { ...o.early, areas: o.early.areas ?? ['greece'] }
    wrong.push({ on: 'blue', ...place(others.blue.areas[0]), why: `an empire in age ${others.blue.age} is too early`, because: /can only be played on an empire in age/ })
  }
  if (o.late) {
    others.green = { ...o.late, areas: o.late.areas ?? ['egypt'] }
    wrong.push({ on: 'green', ...place(others.green.areas[0]), why: `an empire in age ${others.green.age} is too late`, because: /can only be played on an empire in age/ })
  }
  if (o.blue) others.blue = { age, ...o.blue, areas: ['greece'] }
  const free = (['blue', 'green', 'orange'] as Seat[]).filter((s) => !others[s])
  const homes: Record<Seat, string> = { red: 'rome', blue: 'greece', green: 'egypt', orange: 'carthage' }
  for (const [artefacts, why, because] of o.lacks ?? []) {
    const seat = free.shift()!
    others[seat] = { areas: [homes[seat]], age, has: artefacts }
    wrong.push({ on: seat, ...place(homes[seat]), why, because })
  }
  for (const [area, why, because] of o.notAt ?? []) wrong.push({ on: 'red', at: area, why, because })
  return setUp({
    id: o.id,
    covers: o.covers ?? [o.id.replace(/[a-z]$/, '')],
    title: o.title,
    artefact: o.artefact,
    world: { red: o.red, blue: others.blue ?? { areas: ['greece'], age }, ...(others.green ? { green: others.green } : {}), ...(others.orange ? { orange: others.orange } : {}), ...(o.edit ? { edit: o.edit } : {}) },
    wrong,
    right: { on: 'red', at: o.at, why: 'everything is as it should be' },
    glory: o.glory,
    // The Satellites could look at others' cards first.
    first: o.red.has?.includes('satellites') ? [play('Red doesn’t use its Satellites now.', noPower('red'))] : [],
    more: o.more,
  })
}

const needs = /first \(08\.022\)/
const [renaissance, printing, industry, roads, radio, computing, rutters, satellites] = ['renaissance', 'printing', 'industrialRevolution', 'pavedRoads', 'radio', 'computing', 'rutters', 'satellites']

export const cases = [
  when({ id: 'COL-1a', covers: ['COL-1', 'COL-2'], artefact: 'colossus', title: 'The Colossus: ages 1 and 2, on the coast', red: { areas: ['rome', 'alps'], age: 2 }, at: 'rome', late: { age: 3 }, notAt: [['alps', 'it isn’t on the coast', /goes on a coastal area/]] }),
  when({ id: 'HAN-1a', artefact: 'hangingGardens', title: 'The Hanging gardens: ages 1 and 2', red: { areas: ['rome'], age: 2 }, at: 'rome', late: { age: 3 } }),
  when({ id: 'LIB-1a', artefact: 'greatLibrary', title: 'The Great Library: ages 2 and 3', red: { areas: ['rome'], age: 3 }, at: 'rome', early: { age: 1 }, late: { age: 4 } }),
  when({ id: 'ZIM-1a', artefact: 'greatZimbabwe', title: 'Great Zimbabwe: ages 2 to 5', red: { areas: ['rome'], age: 5 }, at: 'rome', early: { age: 1 }, late: { age: 6 } }),
  when({ id: 'FBC-1a', artefact: 'forbiddenCity', title: 'The Forbidden City: ages 3 to 7', red: { areas: ['rome'], age: 3 }, at: 'rome', early: { age: 2 } }),
  when({ id: 'FRM-1a', artefact: 'forum', title: 'The Forum: a city without disorder', red: { areas: ['rome', 'apulia', 'cisalpine'], cities: { apulia: 1 }, disordered: ['apulia'], age: 7 }, at: 'rome', notAt: [['cisalpine', 'there is no city', /undisordered area with a city/], ['apulia', 'its city is in disorder', /undisordered area with a city/]] }),
  when({ id: 'PYR-1a', artefact: 'greatPyramid', title: 'The Great Pyramid: ages 1 to 3', red: { areas: ['rome'], age: 3 }, at: 'rome', late: { age: 4 } }),
  when({
    id: 'SHY-1a',
    covers: ['SHY-1', 'SHY-2'],
    artefact: 'greatShipyard',
    title: 'The Great Shipyard: from age 3, on the coast with the most ships of the whole map',
    red: { areas: ['rome', 'alps', 'apulia'], age: 3, units: { rome: [['spear', 1], ['galley', 2]], apulia: [['spear', 1], ['galley', 1]] } },
    at: 'rome',
    early: { age: 2, areas: ['greece'], units: { greece: [['spear', 1], ['galley', 2]] } },
    notAt: [['alps', 'it isn’t on the coast', /goes on a coastal area/], ['apulia', 'Rome and Blue’s Greece have more ships', /as many ships as on any other coast/]],
  }),
  when({ id: 'TEM-1a', covers: ['TEM-1', 'TEM-2'], artefact: 'greatTemple', title: 'The Great Temple: a religion two empires share, and no religious site', red: { areas: ['palestine', 'syria'], has: ['judaism'], age: 5 }, at: 'syria', lacks: [[[], 'it has no religion', /needs a Religious empire/], [['islam', 'judaism'], 'nobody else has its dominant religion, Islam', /shared by 2\+ empires/]], notAt: [['palestine', 'it is a religious site already', /Not on a religious site/]] }),
  when({ id: 'WAL-1a', artefact: 'greatWall', title: 'The Great Wall: ages 2 to 4', red: { areas: ['rome'], age: 4 }, at: 'rome', early: { age: 1 }, late: { age: 5 } }),
  when({ id: 'IRR-1a', covers: ['IRR-1', 'IRR-6'], artefact: 'irrigation', title: 'Irrigation: beside a river, not where one only ends', red: { areas: ['blackForest', 'lowCountries', 'westSiberia', 'poland'], age: 6 }, at: 'blackForest', notAt: [['poland', 'no river runs there', /goes on a River area/], ['westSiberia', 'the Ural only ends there', /goes on a River area/]] }),
  when({ id: 'MAC-1a', covers: ['MAC-1', 'MAC-2'], artefact: 'machuPichu', title: 'Machu Pichu: ages 3 to 5, in forest, jungle or mountains', red: { areas: ['rome', 'apulia'], age: 3 }, at: 'apulia', early: { age: 2 }, late: { age: 6 }, notAt: [['rome', 'it is fertile land', /forest, jungle or mountain/]] }),
  when({ id: 'ORA-1a', artefact: 'oracle', title: 'The Oracle: ages 1 and 2', red: { areas: ['rome'], age: 2 }, at: 'rome', late: { age: 3 } }),
  when({ id: 'PHA-1a', covers: ['PHA-1', 'PHA-2'], artefact: 'pharos', title: 'The Pharos: ages 1 and 2, on the coast', red: { areas: ['rome', 'alps'], age: 1 }, at: 'rome', late: { age: 3 }, notAt: [['alps', 'it isn’t on the coast', /goes on a coastal area/]] }),
  when({ id: 'DIA-1a', artefact: 'templeOfDiana', title: 'The Temple of Diana: ages 1 and 2', red: { areas: ['rome'], age: 2 }, at: 'rome', late: { age: 3 } }),
  when({ id: 'CAN-1a', covers: ['CAN-1', 'CAN-2'], artefact: 'greatCanal', title: 'The Great Canal: from age 5, with Industrial Revolution, beside its canal', red: { areas: ['palestine', 'syria'], age: 5, has: [industry] }, at: 'palestine', early: { areas: ['denmark'], age: 4, has: [industry] }, lacks: [[[], 'it has no Industrial Revolution', needs]], notAt: [['syria', 'no canal runs beside it', /goes next to a canal/]] }),
  when({ id: 'UNI-1a', artefact: 'greatUniversity', title: 'The Great University: from age 4, with Renaissance', red: { areas: ['rome'], age: 4, has: [renaissance] }, at: 'rome', early: { age: 3, has: [renaissance] }, lacks: [[[], 'it has no Renaissance', needs]] }),
  when({ id: 'SOC-1a', artefact: 'socialMedia', title: 'Social Media: age 7, with Computing and Satellites', red: { areas: ['rome'], age: 7, has: [computing, satellites] }, at: 'rome', early: { age: 6, has: [computing, satellites] }, lacks: [[[computing], 'it has no Satellites', needs], [[satellites], 'it has no Computing', needs]] }),
  when({ id: 'ENV-1a', covers: ['ENV-1', 'ENV-3'], artefact: 'environmentalSustainability', title: 'Environmental sustainability: age 7, with Industrial Revolution; the clock starts at 5', red: { areas: ['rome'], age: 7, has: [industry] }, at: 'rome', early: { age: 6, has: [industry] }, lacks: [[[], 'it has no Industrial Revolution', needs]], more: [check('The climate clock stands at 5', (s) => s.game.climateClock, 5)] }),
  when({ id: 'DEF-1a', covers: ['DEF-1', 'DEF-2'], artefact: 'defenderOfFaith', title: 'The Defender of the faith: a religion without a defender, and a leader', red: { areas: ['rome'], age: 6, has: ['judaism'], leaders: { rome: ['artist'] } }, blue: { has: ['christianity', 'defenderOfFaith'], leaders: { greece: ['artist'] } }, lacks: [[['judaism'], 'it has no leader', /needs a religion and a leader/], [['christianity'], 'its religion, Christianity, has a defender', /already has a defender/]], edit: (g) => { g.leaders.carthage = { id: 'carthage', counter: 'carthage', name: 'Artist', types: ['artist'], named: false, empireId: 'orange', area: 'carthage' } } }),
  when({ id: 'DEF-1b', artefact: 'defenderOfFaith', title: 'The Defender of the faith: not in age 7', red: { areas: ['rome'], age: 1, has: ['judaism'], leaders: { rome: ['artist'] } }, late: { age: 7, has: ['christianity'], leaders: { egypt: ['artist'] } } }),
  when({ id: 'JUS-1a', covers: ['JUS-1', 'JUS-2'], artefact: 'justRule', title: 'Just rule: a leader; every disorder of the empire ends', red: { areas: ['rome', 'apulia', 'sicily'], disordered: ['rome', 'sicily'], leaders: { apulia: ['artist'] }, age: 7 }, lacks: [[[], 'it has no leader', /needs a leader/]], more: [disordered()] }),
  when({ id: 'MOO-1a', artefact: 'moonLanding', title: 'The Moon landing: age 7, with Computing and Satellites', red: { areas: ['rome'], age: 7, has: [computing, satellites] }, early: { age: 6, has: [computing, satellites] }, lacks: [[[computing], 'it has no Satellites', needs], [[satellites], 'it has no Computing', needs]] }),
  when({ id: 'MAR-1a', covers: ['MAR-1', 'MAR-2'], artefact: 'marsLanding', title: 'The Mars landing: age 7, with the Moon landing; 7 glory as it arrives', red: { areas: ['rome'], age: 7, has: ['moonLanding'] }, early: { age: 6, has: ['moonLanding'] }, lacks: [[[computing, satellites], 'it has no Moon landing', needs]], glory: 8 }),
  when({ id: 'REN-1a', artefact: 'renaissance', title: 'Renaissance: from age 4', red: { areas: ['rome'], age: 4 }, at: 'rome', early: { age: 3 } }),
  when({ id: 'PRI-1a', artefact: 'printing', title: 'Printing: from age 4, with Renaissance', red: { areas: ['rome'], age: 4, has: [renaissance] }, at: 'rome', early: { age: 3, has: [renaissance] }, lacks: [[[], 'it has no Renaissance', needs]] }),
  when({ id: 'IND-1a', artefact: 'industrialRevolution', title: 'Industrial Revolution: from age 6, with Renaissance', red: { areas: ['rome'], age: 6, has: [renaissance] }, at: 'rome', early: { age: 5, has: [renaissance] }, lacks: [[[], 'it has no Renaissance', needs]] }),
  when({ id: 'IND-2a', artefact: 'industrialRevolution', title: 'Industrial Revolution in age 5, thanks to Printing', red: { areas: ['rome'], age: 5, has: [renaissance, printing] }, at: 'rome', early: { age: 5, has: [renaissance] } }),
  when({ id: 'PAV-1a', artefact: 'pavedRoads', title: 'Paved roads: from age 2', red: { areas: ['rome'], age: 2 }, at: 'rome', early: { age: 1 } }),
  when({ id: 'RAI-1a', artefact: 'railways', title: 'Railways: from age 5, with Paved roads and Industrial Revolution', red: { areas: ['rome'], age: 5, has: [roads, industry] }, at: 'rome', early: { age: 4, has: [roads, industry] }, lacks: [[[roads], 'it has no Industrial Revolution', needs], [[industry], 'it has no Paved roads', needs]] }),
  when({ id: 'RAD-1a', artefact: 'radio', title: 'Radio: from age 6, with Industrial Revolution and Printing', red: { areas: ['rome'], age: 6, has: [industry, printing] }, at: 'rome', early: { age: 5, has: [industry, printing] }, lacks: [[[industry], 'it has no Printing', needs], [[printing], 'it has no Industrial Revolution', needs]] }),
  when({ id: 'COM-1a', artefact: 'computing', title: 'Computing: from age 6, with Radio', red: { areas: ['rome'], age: 6, has: [radio] }, at: 'rome', early: { age: 5, has: [radio] }, lacks: [[[], 'it has no Radio', needs]] }),
  when({ id: 'RUT-1a', artefact: 'rutters', title: 'Rutters: from age 3, for an empire that may build ships', red: { areas: ['rome'], age: 3 }, at: 'rome', early: { age: 2 }, lacks: [[[], 'it may not build ships', /may build ships/]], edit: (g) => { g.empires.green.noShips = true } }),
  when({ id: 'SAT-1a', artefact: 'satellites', title: 'Satellites: age 7, with Rutters and Radio', red: { areas: ['rome'], age: 7, has: [rutters, radio] }, at: 'rome', early: { age: 6, has: [rutters, radio] }, lacks: [[[rutters], 'it has no Radio', needs], [[radio], 'it has no Rutters', needs]] }),
  when({ id: 'SUF-1a', artefact: 'universalSuffrage', title: 'Universal suffrage: from age 5, with Renaissance and Capitalism, Democracy or Socialism', red: { areas: ['rome'], age: 5, has: [renaissance, 'democracy'] }, at: 'rome', early: { age: 4, has: [renaissance, 'democracy'] }, lacks: [[[renaissance, 'autocracy'], 'an Autocracy won’t do', /Capitalist, Democratic or Socialist/], [['capitalism'], 'it has no Renaissance', needs]] }),
  when({ id: 'HER-1a', artefact: 'heresy', title: 'Heresy: on a Religious empire', red: { areas: ['rome'], has: ['christianity'] }, lacks: [[[], 'it has no religion', /Religious empire/]], glory: -1 }),
  when({ id: 'STR-1a', artefact: 'religiousStrife', title: 'Religious strife: a religion and no Religious leader', red: { areas: ['rome'], has: ['christianity'], leaders: { rome: ['artist'] } }, lacks: [[[], 'it has no religion', /needs a religion/], [['judaism'], 'it has a Religious leader', /no Religious leader/]], glory: -1, edit: (g) => { g.leaders.priest = { id: 'priest', counter: 'priest', name: 'Priest', types: ['religious'], named: false, empireId: 'green', area: 'egypt' } } }),
  when({ id: 'REV-1a', covers: ['REV-1', 'REV-2', 'REV-3', 'REV-4', 'CON-4', 'STR-4'], artefact: 'revolution', title: 'Revolution: on an empire in disorder; its levels, order and religions go', red: { areas: ['rome', 'sicily'], level: 24, age: 4, disordered: ['sicily'], has: ['judaism', 'christianity', 'religiousStrife', 'concentratedOwnership'] }, lacks: [[[], 'nothing is in disorder there', /needs a disordered area/]], glory: -1, more: [gainsLevels('red', -3), disordered('rome', 'sicily'), hasNot('red', 'judaism'), hasNot('red', 'christianity'), hasNot('red', 'religiousStrife'), hasNot('red', 'concentratedOwnership')] }),
  when({ id: 'WAR-1a', covers: ['WAR-1', 'WAR-2'], artefact: 'worldWar', title: 'World war: age 7', red: { areas: ['rome'], level: 44, age: 7 }, early: { age: 6 }, glory: -1, more: [check('The World war marker is on level 44', (s) => s.game.worldWar, 44)] }),
  when({ id: 'WAR-1b', covers: ['WAR-1', 'WAR-2'], artefact: 'worldWar', title: 'World war in any age, with Industrial Revolution', red: { areas: ['rome'], level: 31, age: 5, has: [industry] }, early: { age: 6 }, glory: -1, more: [check('The World war marker is on level 31', (s) => s.game.worldWar, 31)] }),
  when({ id: 'GAI-1a', covers: ['GAI-1', 'GAI-2', 'GAI-3'], artefact: 'generalAI', title: 'General AI: the empire ahead of all others, with the Mars landing; the game is over', red: { areas: ['rome'], level: 47, age: 7, has: ['marsLanding'] }, early: { age: 6, has: ['marsLanding'] }, lacks: [[[], 'it has no Mars landing', needs], [['marsLanding'], 'Red is further ahead', /alone the most advanced/]], glory: 0, edit: (g) => { Object.assign(g.players.p1, { glory: 5 }); Object.assign(g.players.p2, { glory: 60 }); Object.assign(g.players.p3, { glory: 40 }) }, more: [check('The game is over', (s) => s.status, 'completed'), check('Red’s player has won, with 5 glory', (s) => s.winnerPlayerIds, ['p1']), check('The others come in the order of their glory: Blue’s player with 60, Green’s with 40', (s) => [s.game.players.p2.glory, s.game.players.p3.glory], [60, 40])] }),
  when({ id: 'NET-1a', covers: ['NET-1', 'NET-3'], artefact: 'internet', title: 'The Internet: age 7, with Computing and Satellites; the game is over', red: { areas: ['rome'], age: 7, has: [computing, satellites] }, early: { age: 6, has: [computing, satellites] }, lacks: [[[computing], 'it has no Satellites', needs], [[satellites], 'it has no Computing', needs]], glory: 0, edit: (g) => { for (const [i, p] of ['p1', 'p2', 'p3', 'p4'].entries()) if (g.players[p]) g.players[p].glory = 40 - i }, more: [check('The game is over', (s) => s.status, 'completed')] }),
]
