// The general rules of starting an empire: the marker, the card, the counters,
// the first units, the battles, the capital and the forts. Mostly shown with
// the Khmers (c25), who start in one area, are never Barbarians and convert
// nobody.

import type { GameState } from '../../src/rules.ts'
import type { GameData, MarkerFace } from '../../src/types.ts'
import { build, by, cardId, check, cityIs, disordered, empireOf, endAction, flip, has, holds, look, nextTurn, placeName, play, refuse, unitsIn, until, waitsFor, world, type Check, type EffectCase, type EmpireSpec, type ScriptStep, type Seat } from '../kit.ts'
import { before, capital, capitalIn, discarded, fort, gone, hasFort, inHand, leader, levelIs, moneyIs, nobody, placeMarkers, placing, setUp, start, startsIn, TOP, turnOver, type Before } from './parts.ts'

interface Rule {
  id: string
  title: string
  also?: string[]
  from: Before
  script: ScriptStep[]
}

/** A case that begins with Red's Start empire marker face down. */
const rule = (o: Rule): EffectCase => ({ id: o.id, title: o.title, covers: [o.id.slice(0, -1), ...(o.also ?? [])], start: () => before(o.from), script: [turnOver, ...o.script] })

const KHMERS = 25
const khmers = (more: Partial<Before> = {}): Before => ({ cards: [KHMERS], top: TOP[3], at: ['cambodia'], ...more })
const theKhmers = play('Red starts the Khmers.', start(KHMERS))
const spear = (area: string) => play(`A Spear is set up in ${placeName(area)}.`, build('red', 'spear', area))
const done = (say = 'Red has built all it wants.', ...checks: Check[]) => play(say, endAction('red'), ...checks)
const finished = (...checks: Check[]) => until('The set-up is finished.', setUp, ...checks)
const stage = (s: GameState) => (s.game.step.kind === 'setup' ? s.game.step.stage : s.game.step.kind)
const nowAt = (text: string, want: string) => check(text, stage, want)
/** The set-up battles are over: the capital, the forts, or the next marker. */
const fightOver = (s: GameState) => s.game.step.kind !== 'conflicts'

// ------------------------------------------------------------ the marker

const markersPhase = (red: EmpireSpec | undefined, edit?: (g: GameData) => void, maxEmpires = 0) => () =>
  world({ red, blue: { areas: ['greece'] }, markers: [], options: { maxEmpires }, edit: (g) => { placing(g); edit?.(g) } })
/** A marker in front of Red that isn't Start empire. */
const looseMarker = (face: MarkerFace) => () =>
  world({ blue: { areas: ['greece'] }, markers: [], hands: { red: [KHMERS] }, edit: (g) => {
    g.markers = [{ id: 'm1', owner: 'p1', face, empireId: null, flipped: false, usedAs: null }, { id: 'm2', owner: 'p2', face: face === 'wild' ? 'start' : 'discard', empireId: 'blue', flipped: false, usedAs: null }]
    const action = face === 'wild' ? 'start' : (face as 'trade')
    g.step = { kind: 'flip', action, player: 'p1', passed: [] }
    g.flipMemory = { action, passed: [] }
  } })
const none = check('Red has no empire', (s) => Object.values(s.game.empires).filter((e) => e.owner === 'p1').length, 0)
const placed = (n: number) => check(`Red has ${n} marker${n === 1 ? '' : 's'} down, ${n - 1} in front of it`, (s) => [s.game.markers.filter((m) => m.owner === 'p1').length, s.game.markers.filter((m) => m.owner === 'p1' && m.empireId === null).length], [n, n - 1])

const markers: EffectCase[] = [
  { id: 'MKR-1a', title: 'A marker in front of the player', covers: ['MKR-1'], start: markersPhase({ areas: ['rome'] }), script: [play('Red has one empire and room for more. It puts Production on it and Start empire in front of itself.', placeMarkers('red', { red: 'production' }, 'start'), placed(2))] },
  { id: 'MKR-2a', title: 'Only one marker in front of the player', covers: ['MKR-2'], start: markersPhase({ areas: ['rome'] }), script: [refuse('Red wants a Start empire and a Destiny in front of itself.', placeMarkers('red', { red: 'production' }, 'start', 'destiny'), /at most 1 marker/)] },
  { id: 'MKR-3a', title: 'No marker in front with the maximum of empires', covers: ['MKR-3'], start: markersPhase({ areas: ['rome'] }, undefined, 1), script: [refuse('In this game each player may have one empire, and Red has it.', placeMarkers('red', { red: 'production' }, 'start'), /maximum number of empires/), play('It only marks its empire.', placeMarkers('red', { red: 'production' }), placed(1))] },
  { id: 'MKR-4a', title: 'Start empire in front of the player', covers: ['MKR-4'], start: () => before(khmers()), script: [play('Red turns over the Start empire marker in front of it.', flip('red', 'start'), nowAt('Red may start an empire', 'startEmpire')), theKhmers] },
  { id: 'MKR-5a', title: 'A Wild card starts an empire', covers: ['MKR-5'], start: looseMarker('wild'), script: [play('Red turns over the Wild card in front of it, as Start empire.', flip('red', 'start'), nowAt('Red may start an empire', 'startEmpire')), theKhmers] },
  {
    id: 'MKR-6a', title: 'Start empire on an empire', covers: ['MKR-6'],
    start: () => world({ red: { areas: ['rome'] }, blue: { areas: ['greece'] }, markers: [['red', 'start'], ['blue', 'discard']], hands: { red: [KHMERS] }, edit: (g) => { g.markers[0].empireId = 'red' } }),
    script: [play('Red turns over the Start empire marker on its empire. Nothing comes of it.', flip('red', 'start'), nowAt('The game goes on to the next marker', 'flip'), waitsFor('blue'))],
  },
  ...(['production', 'trade', 'manoeuvre', 'discard'] as const).map((face, i): EffectCase => ({
    id: `MKR-7${'abcd'[i]}`, title: `${{ production: 'Production', trade: 'Trade', manoeuvre: 'Manoeuvre', discard: 'Discard empire' }[face]} in front of the player`, covers: ['MKR-7'], start: looseMarker(face),
    script: [play('Red turns over the marker in front of it. Nothing comes of it.', flip('red', face), check('Red isn’t asked anything', (s) => s.pendingPlayerIds.includes('p1'), false), none)],
  })),
  ...([['a', 'p1', 'red', 'blue'], ['b', 'p2', 'blue', 'red']] as const).map(([k, first, one, two]): EffectCase => ({
    id: `MKR-8${k}`, title: `Who starts first: ${one}`, covers: ['MKR-8'],
    start: () => world({ blue: { areas: ['greece'] }, markers: [['red', 'start'], ['blue', 'start']], hands: { red: [KHMERS], blue: [21] }, edit: (g) => { g.firstPlayer = first; g.step = { kind: 'flip', action: 'start', player: first, passed: [] } } }),
    script: [
      look(`Both have a Start empire marker. ${one[0].toUpperCase()}${one.slice(1)} is First player.`, waitsFor(one)),
      play(`${one[0].toUpperCase()}${one.slice(1)} turns it over`, by(one, (s) => ({ type: 'FLIP', markerId: s.game.markers.find((m) => m.owner === first)!.id })), waitsFor(one)),
      play('and starts nothing.', endAction(one), waitsFor(two)),
    ],
  })),
  rule({ id: 'MKR-9a', title: 'Starting nothing after all', from: khmers(), script: [play('Red starts no empire.', endAction('red'), none, inHand(KHMERS))] }),
]

// ------------------------------------------------------------ which empire

const empty = (cards: number[], at: string[]): Before => ({ cards, top: 1, at, edit: nobody })
const which: EffectCase[] = [
  rule({ id: 'EMP-1a', title: 'A card from the hand', from: khmers(), script: [look('Red has the Khmers’ card.', inHand(KHMERS)), play('Red starts the Khmers.', start(KHMERS), inHand(KHMERS, false), startsIn('cambodia'))] }),
  rule({ id: 'EMP-2a', title: 'A card not in the hand', from: khmers({ cards: [30] }), script: [refuse('Red doesn’t have the Khmers’ card.', start(KHMERS), /not in your hand/)] }),
  rule({ id: 'EMP-3a', title: 'The most advanced empire sets the age', from: { cards: [100, KHMERS], top: 9, at: ['cambodia', 'shensi'], green: { level: 20 } }, script: [refuse('Blue is in age 2, but Green in age 3. The Qin only start in age 2.', start(100), /can't start in age 3/), play('The Khmers start in age 3.', start(KHMERS), levelIs('red', 18, 'as Green’s empire sets it'))] }),
  rule({ id: 'EMP-3b', title: 'The most advanced empire may be one’s own', also: ['EMP-3'], from: { cards: [KHMERS], top: 9, at: ['cambodia'], green: { owner: 'red', level: 20 } }, script: [play('Red’s own second empire is the most advanced, in age 3.', start(KHMERS), check('The Khmers are at level 18', (s) => Object.values(s.game.empires).find((e) => e.cardId === cardId(KHMERS))?.level, 18))] }),
  rule({ id: 'EMP-4a', title: 'Any age on an empty map', also: ['EMP-5', 'EMP-7'], from: empty([37], ['england']), script: [play('There are no empires on the map. Red starts the English: ages 4 to 7, and 3 under a condition. A set-up number of −2 leaves them on the first space of age 4.', start(37), levelIs('red', 22, 'the rulebook’s own example'))] }),
  rule({ id: 'EMP-4b', title: 'Even age 7 on an empty map', from: empty([139], ['benin']), script: [play('Red starts Nigeria: age 7, and 6 under a condition.', start(139), levelIs('red', 43))] }),
  rule({ id: 'EMP-8a', title: 'The Pirate State on an empty map', from: empty([98], ['cuba']), script: [refuse('The Pirates start near an empire that may build ships, and there is none.', start(98, { starts: ['cuba'] }), /No area fits/)] }),
  rule({ id: 'EMP-9a', title: 'The same empire a second time', from: khmers({ edit: (g) => { g.fallen.push({ ...g.empires.blue, id: 'old', cardId: cardId(KHMERS), name: 'Khmers' }) } }), script: [play('The Khmers fell earlier in the game, and Red has drawn their card. It starts them again.', start(KHMERS), levelIs('red', 18), startsIn('cambodia'))] }),
]

// ------------------------------------------------------------ counters

const setIs = (set: string, words: string) => check(`The Khmers have the ${words} counters`, (s) => empireOf(s.game, 'red').counterSet, set)
/** Every player has a colour: Red red, Blue blue, Green green; `used` are the sets of Blue's and Green's empires. */
const colours = (used: [string, string] = ['blue-dark', 'green-dark'], own?: string) => khmers({
  ...(own ? { spec: { orange: { areas: ['newZealand'], level: TOP[3] } } } : {}),
  edit: (g) => {
    g.players.p1.colour = 'red'
    g.players.p2.colour = 'blue'
    g.players.p3.colour = 'green'
    g.empires.blue.counterSet = used[0]
    g.empires.green.counterSet = used[1]
    if (own) g.empires.orange.counterSet = own
  },
})
const REDS = ['red-dark', 'red-light', 'red-striped']
/** As `colours`, with more empires on the map: the sets the empires of Red's and Blue's players wear, each on an island of its own. */
const worn = (sets: { red: string[]; blue?: string[] }) => {
  const from = colours()
  return { ...from, edit: (g: GameData) => {
    from.edit!(g)
    for (const [owner, list] of [['p1', sets.red], ['p2', sets.blue ?? []]] as const) for (const set of list) g.empires[set] = { ...structuredClone(g.empires.blue), id: set, owner, counterSet: set, name: set, capital: null }
  } }
}
const counters: EffectCase[] = [
  rule({ id: 'CLR-1a', title: 'One’s own colour first', from: colours(), script: [refuse('Red is dedicated to red, and has red sets free. It asks for a grey one.', start(KHMERS, { colour: 'grey-dark' }), /counter set is not available/), play('With a red set it may start.', start(KHMERS), setIs('red-dark', 'dark red'))] }),
  ...(['light', 'striped', 'dark'] as const).map((shade, i) => rule({ id: `CLR-2${'abc'[i]}`, title: `Any free set: ${shade}`, from: colours(), script: [play(`Red takes its ${shade} set.`, start(KHMERS, { colour: `red-${shade}` }), setIs(`red-${shade}`, `${shade} red`))] })),
  rule({ id: 'CLR-3a', title: 'A set in use', from: colours(['red-dark', 'green-dark']), script: [refuse('The dark red counters are on the map.', start(KHMERS), /counter set is not available/), play('The light ones are free.', start(KHMERS, { colour: 'red-light' }), setIs('red-light', 'light red'))] }),
  rule({ id: 'CLR-4a', title: 'None of one’s own left', also: ['CLR-5'], from: colours(['red-dark', 'red-light'], 'red-striped'), script: [refuse('All red sets are on the map. Blue’s are Blue’s.', start(KHMERS, { colour: 'blue-light' }), /counter set is not available/), play('Grey is nobody’s colour.', start(KHMERS, { colour: 'grey-light' }), setIs('grey-light', 'light grey'))] }),
  rule({ id: 'CLR-7a', title: 'Committed to a second colour', from: worn({ red: [...REDS, 'grey-dark'] }), script: [refuse('Red’s sets are all in use, and it has taken the dark grey one. It asks for dark brown.', start(KHMERS, { colour: 'brown-dark' }), /counter set is not available/), play('Striped grey is one of the two grey sets left.', start(KHMERS, { colour: 'grey-striped' }), setIs('grey-striped', 'striped grey'))] }),
  rule({ id: 'CLR-8a', title: 'The second colour used up', from: worn({ red: [...REDS, 'grey-dark', 'grey-striped', 'grey-light'] }), script: [play('Red has all of red and all of grey on the map. It chooses a third colour.', start(KHMERS, { colour: 'brown-dark' }), setIs('brown-dark', 'dark brown'))] }),
  rule({ id: 'CLR-9a', title: 'Another player’s second colour', from: worn({ red: REDS, blue: ['grey-dark'] }), script: [refuse('Grey is Blue’s second colour.', start(KHMERS, { colour: 'grey-light' }), /counter set is not available/), play('Brown is nobody’s.', start(KHMERS, { colour: 'brown-dark' }), setIs('brown-dark', 'dark brown'))] }),
  rule({ id: 'CLR-10a', title: 'One’s own colour free again', from: worn({ red: ['red-light', 'red-striped', 'grey-dark'] }), script: [refuse('Red’s dark red empire has fallen, so a red set is free.', start(KHMERS, { colour: 'grey-light' }), /counter set is not available/), play('It takes that one.', start(KHMERS), setIs('red-dark', 'dark red'))] }),
  {
    id: 'CLR-6a', title: 'A fallen empire’s set is free again', covers: ['CLR-6'],
    start: () => world({ red: { areas: ['newZealand'], level: TOP[3] }, blue: { areas: ['greece'], level: TOP[3] }, markers: [['red', 'discard']], hands: { red: [KHMERS] } }),
    script: [
      play('Red discards its empire, which had the dark red counters.', flip('red', 'discard'), gone('red')),
      until('The turn ends.', nextTurn),
      play('In the next turn Red puts Start empire in front of itself.', placeMarkers('red', {}, 'start')),
      play('Blue marks its empire.', placeMarkers('blue', { blue: 'discard' })),
      play('So does Green.', placeMarkers('green', { green: 'discard' })),
      turnOver,
      play('Red starts the Khmers with the dark red counters.', start(KHMERS), setIs('red-dark', 'dark red')),
    ],
  },
]

// ------------------------------------------------------------ level, money, leaders

const named = (name: string, area: string) => check(`${name} is in ${placeName(area)}`, (s) => Object.values(s.game.leaders).find((l) => l.name === name)?.area ?? null, area)
const level: EffectCase[] = [
  rule({ id: 'LVL-1a', title: 'The Assyrians, 3 levels behind', from: { cards: [6], top: 5, at: ['assyria'], green: { level: 8 } }, script: [play('The most advanced empire is Green’s, on level 8. Red starts the Assyrians, with a set-up number of −3.', start(6), levelIs('red', 5, 'the rulebook’s own example'))] }),
  rule({ id: 'LVL-2a', title: 'Never lower than level 1', from: { cards: [6], top: 2, at: ['assyria'] }, script: [play('The most advanced empire is on level 2. The Assyrians would come 3 levels behind it.', start(6), levelIs('red', 1))] }),
  rule({ id: 'LVL-3a', title: 'An age behind the game', also: ['NAM-1'], from: { cards: [28], top: 24, at: ['sweden'] }, script: [play('The game is in age 4. Red starts the Swedes 5 levels behind.', start(28), levelIs('red', 19)), refuse('Gustavus leads the Swedes from age 4 on.', leader('Gustavus', 'sweden'), /not available to Swedes in age 3/)] }),
  rule({ id: 'LVL-4a', title: 'Money by its own age', from: { cards: [33], top: 32, at: ['blackForest'] }, script: [play('The game is in age 5. The Germans start 5 levels behind, in age 4, with 5 money for each age.', start(33), levelIs('red', 27), moneyIs('red', 20, 'four times 5'))] }),
  rule({ id: 'NAM-1a', title: 'A leader of the empire’s own age', from: { cards: [127], top: 23, at: ['volga'] }, script: [play('The game is in age 4. The Golden Horde start in age 3.', start(127), levelIs('red', 20)), play('Subutai, who belongs to age 3, leads them.', leader('Subutai', 'volga'), named('Subutai', 'volga'))] }),
  rule({ id: 'NAM-2a', title: 'A leader who has already lived', from: { cards: [127], top: 23, at: ['volga'], edit: (g) => { g.namedUsed.push('Subutai') } }, script: [play('The Golden Horde were here before, and so was Subutai.', start(127)), refuse('He doesn’t come back.', leader('Subutai', 'volga'), /already appeared/)] }),
  rule({ id: 'NAM-3a', title: 'A leader outside the start area', from: { cards: [127], top: 23, at: ['volga'] }, script: [play('Red starts the Golden Horde.', start(127)), refuse('Ukraine isn’t their start area.', leader('Subutai', 'ukraine'), /start area/)] }),
  rule({ id: 'NAM-4a', title: 'An Administrator at the start', from: { cards: [21], top: 20, at: ['burgundy'] }, script: [play('Red starts the Franks in Burgundy, with 25 money.', start(21, { starts: ['burgundy'] }), moneyIs('red', 25)), play('Charlemagne, an Administrator, leads them.', leader('Charlemagne', 'burgundy')), play('A Catapult costs 2 instead of 3.', build('red', 'catapult', 'burgundy'), moneyIs('red', 23)), play('A Spear still costs 2: there is no capital yet.', build('red', 'spear', 'burgundy'), moneyIs('red', 21))] }),
  rule({ id: 'NAM-5a', title: 'A leader without a unit', from: { cards: [54], top: 20, at: ['thracia'], blue: { card: 5, areas: ['epirus', 'greece'] } }, script: [play('Red starts the Byzantines in Thracia and in Greece, where the Hellenes come over.', start(54), unitsIn('red', 'greece', 1)), play('Justinian is set up in Thracia, without a unit.', leader('Justinian', 'thracia'), named('Justinian', 'thracia')), done(), finished(check('Justinian is gone', (s) => Object.values(s.game.leaders).some((l) => l.name === 'Justinian'), false), holds('red', 'greece'))] }),
]

// ------------------------------------------------------------ the first units

const byzantines = (more: Partial<Before> = {}): Before => ({ cards: [54], top: 20, at: ['thracia'], blue: { card: 5, areas: ['epirus', 'greece', 'crete'], money: 20 }, ...more })
const theByzantines = play('Red starts the Byzantines in Thracia and, where the Hellenes come over, in Greece and Crete.', start(54), startsIn('thracia', 'greece', 'crete'), moneyIs('red', 20, '10, and half the Hellenes’ 20'))
const units: EffectCase[] = [
  rule({ id: 'FST-1a', title: 'What the first units cost', from: khmers(), script: [theKhmers, play('A Spear costs 2.', build('red', 'spear', 'cambodia'), moneyIs('red', 13)), play('An Archer costs 3.', build('red', 'archer', 'cambodia'), moneyIs('red', 10)), play('A Chariot costs 4.', build('red', 'chariot', 'cambodia'), moneyIs('red', 6)), play('A Galley costs 5.', build('red', 'galley', 'cambodia'), moneyIs('red', 1))] }),
  rule({ id: 'FST-2a', title: 'Seven units in one area', from: khmers(), script: [theKhmers, play('Four Spears.', build('red', 'spear', 'cambodia', 4)), play('And three Swords, in an area without a city.', build('red', 'sword', 'cambodia', 3), unitsIn('red', 'cambodia', 7), moneyIs('red', 1))] }),
  rule({ id: 'FST-3a', title: 'Units spread over the start areas', also: ['FST-4'], from: { cards: [14], top: TOP[2], at: ['blackForest', 'austria'] }, script: [play('Red starts the Celts in Black Forest and Austria.', start(14)), play('Two Spears in Black Forest.', build('red', 'spear', 'blackForest', 2), unitsIn('red', 'blackForest', 2)), play('One in Austria.', build('red', 'spear', 'austria'), unitsIn('red', 'austria', 1)), refuse('Germany isn’t a start area.', build('red', 'spear', 'germany'), /start areas/)] }),
  rule({ id: 'FST-3b', title: 'A start area left empty', also: ['FST-3'], from: { cards: [14], top: TOP[2], at: ['blackForest', 'austria'] }, script: [play('Red starts the Celts in Black Forest and Austria.', start(14)), spear('austria'), done(), finished(holds('red', 'austria'), holds('red', 'blackForest', false))] }),
  rule({ id: 'FST-5a', title: 'Not more than it can pay', from: khmers(), script: [theKhmers, play('Three Galleys cost all 15 money.', build('red', 'galley', 'cambodia', 3), moneyIs('red', 0)), refuse('Nothing is left for a Spear.', build('red', 'spear', 'cambodia'), /costs 2; Khmers have 0/)] }),
  rule({ id: 'FST-6a', title: 'Not ahead of its level', from: khmers(), script: [theKhmers, refuse('Blue has Rifles at level 28. The Khmers, at level 18, can’t build them.', build('red', 'rifle', 'cambodia'), /level 28/)] }),
  rule({ id: 'FST-7a', title: 'Not more than its counters', from: khmers(), script: [theKhmers, play('The dark set has two Catapults.', build('red', 'catapult', 'cambodia', 2)), refuse('There is no third.', build('red', 'catapult', 'cambodia'), /left/)] }),
  rule({ id: 'FST-8a', title: 'Ships only on a coast', from: { cards: [102], top: 20, at: ['shansi'] }, script: [play('Red starts the Tang in Shansi.', start(102, { starts: ['shansi'] })), refuse('Shansi has no coast.', build('red', 'galley', 'shansi'), /coastal/)] }),
  rule({ id: 'FST-9a', title: 'Half the cost in a World war', from: { cards: [142], top: 48, at: ['chile'], blue: { has: ['worldWar'] } }, script: [play('A World war is on. Red starts Chile with 15 money.', start(142), moneyIs('red', 15)), play('Three Cannons cost 9, halved 5.', build('red', 'cannon', 'chile', 3), moneyIs('red', 10)), play('With another three units for 6 the total is 15, halved 8.', build('red', 'rifle', 'chile', 3), moneyIs('red', 7))] }),
  rule({ id: 'FST-10a', title: 'Elephants need leaders', from: { cards: [77], top: 42, at: ['siam'], spec: { options: { kingdomsUnits: true } } }, script: [play('Red starts the Siamese in Siam, where there are Elephants.', start(77), levelIs('red', 37)), spear('siam'), refuse('They have no leader to raise an Elephant.', build('red', 'elephant', 'siam'), /than your leaders/), play('Rama V, an Administrator, counts as two.', leader('Rama V', 'siam')), play('Two Elephants.', build('red', 'elephant', 'siam', 2), unitsIn('red', 'siam', 3)), refuse('Not a third.', build('red', 'elephant', 'siam'), /than your leaders/)] }),
  rule({ id: 'FST-11a', title: 'No unit at all', from: khmers(), script: [theKhmers, done('Red sets up nothing.', none, discarded(KHMERS))] }),
]

// ------------------------------------------------------------ someone is there

const inTheWay = (n: number, more: Partial<EmpireSpec> = {}): Partial<EmpireSpec> => ({ areas: ['siam', 'cambodia'], units: { siam: [['spear', 1]], cambodia: [['spear', n]] }, ...more })
/** The English convert whoever is in England: Blue's Rifles there, and its capital in Scotland. */
const england = (blue: Partial<EmpireSpec> = {}, more: Partial<Before> = {}): Before => ({ cards: [37], top: 28, at: ['england'], blue: { areas: ['scotland', 'england'], ...blue }, ...more })
const theEnglish = (say: string, ...checks: Check[]) => play(`Red starts the English in England, where everyone comes over. ${say}`, start(37), ...checks)
const theHorde = (say: string, ...checks: Check[]) => play(`Red starts the Golden Horde on the Volga, where the Mongols come over. ${say}`, start(127), ...checks)
const mongols = (blue: Partial<EmpireSpec> = {}): Before => ({ cards: [127], top: 20, at: ['volga'], blue: { card: 41, areas: ['mongolia', 'volga'], ...blue } })
const leaderOf = (area: string, seat: Seat, yes = true) => check(`${seat[0].toUpperCase()}${seat.slice(1)} has ${yes ? 'the' : 'no'} leader in ${placeName(area)}`, (s) => Object.values(s.game.leaders).some((l) => l.area === area && l.empireId === empireOf(s.game, seat).id), yes)

const occupied: EffectCase[] = [
  rule({ id: 'OCC-1a', title: 'A battle for the start area', from: khmers({ blue: inTheWay(1) }), script: [theKhmers, play('Blue has a Spear in Cambodia. Red sets up five Swords beside it.', build('red', 'sword', 'cambodia', 5), unitsIn('blue', 'cambodia', 1)), done('They must fight.', nowAt('There is a battle', 'conflicts')), until('The battle is fought.', fightOver, holds('red', 'cambodia'), unitsIn('blue', 'cambodia', 0), nowAt('Then it may build forts', 'forts'))] }),
  rule({
    id: 'OCC-2a', title: 'Battles in two start areas', from: { cards: [14], top: TOP[2], at: [], blue: { areas: ['rome', 'blackForest', 'austria'], units: { rome: [['spear', 1]], blackForest: [['spear', 1]], austria: [['spear', 1]] } } },
    script: [
      play('Red starts the Celts in Black Forest and Austria. Blue is in both.', start(14)), play('Red sets up two Spears in Black Forest', build('red', 'spear', 'blackForest', 2)), play('and three in Austria.', build('red', 'spear', 'austria', 3)),
      done('Two battles wait, and Red chooses.', waitsFor('red'), check('In Black Forest and Austria', (s) => (s.game.step.kind === 'conflicts' ? [...s.game.step.areas].sort() : []), ['austria', 'blackForest'])),
      play('Austria first.', by('red', { type: 'RESOLVE_CONFLICT', area: 'austria' }), check('The battle is in Austria', (s) => (s.game.step.kind === 'conflicts' ? s.game.step.conflict?.area : undefined) ?? s.game.chronicle.findLast((x) => x.kind === 'battle')?.areas?.[0], 'austria')),
      until('Then Black Forest.', fightOver),
    ],
  }),
  rule({ id: 'OCC-3a', title: 'Beaten at the start', from: khmers({ blue: inTheWay(8, { level: 28, units: { siam: [['rifle', 1]], cambodia: [['rifle', 8]] } }) , top: 28 }), script: [theKhmers, spear('cambodia'), done('One Spear against eight Rifles.', nowAt('There is a battle', 'conflicts')), until('The battle is fought.', fightOver, none, discarded(KHMERS), holds('blue', 'cambodia'))] }),
  rule({ id: 'OCC-4a', title: 'Units come over as they are', from: england({ units: { scotland: [['rifle', 1]], england: [['rifle', 2], ['cannon', 1]] } }), script: [theEnglish('They are at level 26, too early for Rifles, but take over two.', levelIs('red', 26), check('Red has two Rifles and a Cannon in England', (s) => Object.values(s.game.units).filter((u) => u.area === 'england' && u.empireId === empireOf(s.game, 'red').id).map((u) => u.type).sort(), ['cannon', 'rifle', 'rifle']), unitsIn('blue', 'england', 0))] }),
  rule({ id: 'OCC-5a', title: 'The fort comes over', from: england({ forts: ['england'] }), script: [theEnglish('So does the fort.', holds('red', 'england'), hasFort('england'))] }),
  rule({ id: 'OCC-6a', title: 'The city comes over', also: ['CPL-3'], from: england({ level: 48, cities: { england: 7 }, units: { scotland: [['rifle', 1]], england: [['rifle', 1]] } }, { top: 28, green: { level: 28 }, edit: (g) => { g.empires.blue.level = 28 } }), script: [theEnglish('So does a city of 7, more than they could build in age 4.', cityIs('england', 7)), done(), finished(capitalIn('red', 'england'), cityIs('england', 7))] }),
  rule({ id: 'OCC-7a', title: 'Barbarians destroy city and fort', from: mongols({ cities: { volga: 3 }, forts: ['volga'] }), script: [theHorde('They are Barbarians in age 3, and leave nothing standing.', cityIs('volga', 0), hasFort('volga', false), holds('red', 'volga'))] }),
  rule({ id: 'OCC-8a', title: 'Artefacts come over', from: england({ onMap: { england: ['greatLibrary'] } }), script: [theEnglish('So does the Great Library.', has('red', 'greatLibrary'))] }),
  rule({ id: 'OCC-9a', title: 'The temple comes over', from: england({ has: ['christianity'], temples: { england: 'christianity' } }), script: [theEnglish('So does the temple.', check('The temple in England is Red’s', (s) => s.game.areas.england.temple?.empireId === empireOf(s.game, 'red').id))] }),
  rule({ id: 'OCC-10a', title: 'Unnamed leaders come over', from: england({ leaders: { england: ['builder'] } }), script: [theEnglish('So does the Builder.', leaderOf('england', 'red'))] }),
  rule({ id: 'OCC-11a', title: 'A named leader gets away', from: england({ areas: ['rome', 'gaul', 'england'], leaders: { england: ['builder'] } }, { edit: (g) => { for (const l of Object.values(g.leaders)) Object.assign(l, { named: true, name: 'Eiffel' }) } }), script: [theEnglish('Blue’s named leader goes to the nearest of its areas: Gaul, not Rome.', leaderOf('england', 'red', false), leaderOf('gaul', 'blue'))] }),
  rule({ id: 'OCC-12a', title: 'A capital taken at the start', from: england({ areas: ['england', 'scotland'], cities: { england: 3 } }), script: [theEnglish('England was Blue’s capital.', capitalIn('blue', null), gone('blue', false))] }),
  rule({ id: 'OCC-13a', title: 'A whole empire absorbed', from: england({ areas: ['england'] }), script: [theEnglish('Blue had nothing else.', gone('blue'), discarded(141))] }),
  rule({ id: 'OCC-15a', title: 'A start area in disorder', from: england({ disordered: ['england'] }), script: [theEnglish('The disorder there stays.', holds('red', 'england'), disordered('england'))] }),
  rule({
    id: 'OCC-14a', title: 'Not enough counters', from: england({ units: { scotland: [['rifle', 1]], england: [['cannon', 4]] } }),
    script: [
      play('Red starts the English in England with the striped counters, among them two Cannons. Blue has four there.', start(37, { colour: 'red-striped' }), unitsIn('red', 'england', 2), unitsIn('blue', 'england', 2)),
      done('The two that weren’t replaced must be fought.', nowAt('There is a battle', 'conflicts')),
    ],
  }),
]

// ------------------------------------------------------------ the capital

const value = (k: string, no: number, name: string, top: number, at: string, n: number, age: number, starts?: string[]) =>
  rule({ id: `CPL-2${k}`, title: `A capital of ${n} in age ${age}`, from: { cards: [no], top, at: [at] }, script: [play(`Red starts the ${name}.`, start(no, starts ? { starts } : {}), check(`They are in age ${age}`, (s) => empireOf(s.game, 'red').startAge, age)), spear(at), done(), finished(capitalIn('red', at), cityIs(at, n))] })
const capitals: EffectCase[] = [
  rule({ id: 'CPL-1a', title: 'The capital comes after the battle', from: khmers({ blue: inTheWay(1) }), script: [theKhmers, play('Five Swords against Blue’s Spear in Cambodia.', build('red', 'sword', 'cambodia', 5)), done('First they fight.', capitalIn('red', null)), until('Then the capital is placed.', fightOver, capitalIn('red', 'cambodia'))] }),
  value('a', 111, 'Xia', 7, 'turkestan', 1, 1),
  value('b', 100, 'Qin', 12, 'shensi', 3, 2),
  value('c', 25, 'Khmers', 20, 'cambodia', 3, 3),
  value('d', 25, 'Khmers', 28, 'cambodia', 5, 4),
  value('e', 48, 'Mughals', 35, 'transOxiana', 5, 5),
  value('f', 25, 'Khmers', 40, 'cambodia', 5, 6),
  value('g', 142, 'Chileans', 48, 'chile', 7, 7),
  rule({ id: 'CPL-3a', title: 'A higher city keeps its value', from: khmers({ edit: (g) => { g.areas.cambodia.city = 5 } }), script: [theKhmers, spear('cambodia'), done('An old city of 5 stands there. In age 3 a new capital would be worth 3.'), finished(capitalIn('red', 'cambodia'), cityIs('cambodia', 5))] }),
  rule({ id: 'CPL-4a', title: 'A lower city becomes the capital', from: khmers({ edit: (g) => { g.areas.cambodia.city = 1 } }), script: [theKhmers, spear('cambodia'), done('An old city of 1 stands there.'), finished(capitalIn('red', 'cambodia'), cityIs('cambodia', 3))] }),
  rule({ id: 'CPL-5a', title: 'The player chooses the capital', also: ['CPL-6', 'CPL-7'], from: byzantines(), script: [theByzantines, done('Nothing is set up in Thracia. The Byzantines hold Greece and Crete.', nowAt('Red places its capital', 'capital')), refuse('Thracia isn’t theirs.', capital('thracia'), /start area you hold/), play('Red chooses Crete.', capital('crete'), capitalIn('red', 'crete'), check('Crete is its homeland', (s) => empireOf(s.game, 'red').homeland, 'crete'), cityIs('crete', 3), cityIs('greece', 0))] }),
  rule({ id: 'CPL-8a', title: 'Barbarians have a homeland only', from: { cards: [14], top: TOP[2], at: ['blackForest', 'austria'] }, script: [play('Red starts the Celts, who are Barbarians in age 2.', start(14)), spear('blackForest'), spear('austria'), done('They hold both start areas.', nowAt('Red names their homeland', 'capital')), play('Red names Austria.', capital('austria'), capitalIn('red', null), check('Austria is their homeland', (s) => empireOf(s.game, 'red').homeland, 'austria'), cityIs('austria', 0))] }),
]

// ------------------------------------------------------------ forts, and what comes last

const forts: EffectCase[] = [
  rule({ id: 'FRT-1a', title: 'Forts in two start areas', also: ['FRT-4', 'FRT-5'], from: byzantines(), script: [theByzantines, play('A fort in Greece, for 5.', fort('red', 'greece'), hasFort('greece'), moneyIs('red', 15)), refuse('Not a second one there.', fort('red', 'greece'), /already a fort/), play('One in Crete.', fort('red', 'crete'), hasFort('crete'), moneyIs('red', 10)), refuse('Epirus isn’t a start area.', fort('red', 'epirus'), /start area/i)] }),
  rule({ id: 'FRT-2a', title: 'A fort after the battle', also: ['FRT-3'], from: khmers({ blue: inTheWay(1) }), script: [theKhmers, play('Red sets up five Swords beside Blue’s Spear and keeps 5 money.', build('red', 'sword', 'cambodia', 5), moneyIs('red', 5)), refuse('While Blue is there, it can’t fortify Cambodia.', fort('red', 'cambodia'), /only in your land areas/), done('They fight.'), until('Red wins, and its capital stands.', fightOver, capitalIn('red', 'cambodia'), nowAt('It may still build forts', 'forts')), play('Now it pays for one.', fort('red', 'cambodia'), hasFort('cambodia'), moneyIs('red', 0))] }),
  rule({ id: 'FRT-2b', title: 'No fort after the battle', from: khmers({ blue: inTheWay(1) }), script: [theKhmers, play('Red sets up five Swords beside Blue’s Spear.', build('red', 'sword', 'cambodia', 5)), done('They fight.'), until('Red wins.', fightOver, nowAt('It may build forts', 'forts')), play('It keeps its money.', endAction('red'), hasFort('cambodia', false), moneyIs('red', 5), check('The set-up is over', setUp))] }),
  rule({ id: 'FRT-6a', title: 'Barbarians build no forts', from: { cards: [14], top: TOP[2], at: ['blackForest', 'austria'] }, script: [play('Red starts the Celts, who are Barbarians in age 2.', start(14)), spear('austria'), refuse('They can’t fortify Austria.', fort('red', 'austria'), /Barbarian/)] }),
  rule({ id: 'FRT-7a', title: 'The free Manoeuvre comes last', from: { cards: [12], top: 14, at: [], blue: { areas: ['apulia', 'rome'], units: { apulia: [['spear', 1]], rome: [['spear', 1]] } } }, script: [play('Red starts the Romans, who have a free Manoeuvre. Blue has a Spear in Rome.', start(12)), play('Five Swords.', build('red', 'sword', 'rome', 5)), done('The battle first.', nowAt('There is a battle', 'conflicts')), until('Then the capital, and forts if they like.', fightOver, capitalIn('red', 'rome'), nowAt('They may build forts', 'forts')), play('They build none. Now they manoeuvre.', endAction('red'), nowAt('Red moves', 'move'))] }),
  rule({ id: 'FRT-8a', title: 'Free progress and Harvest in its first turn', also: ['FRT-9'], from: khmers({ top: 28 }), script: [play('Red starts the Khmers.', start(KHMERS), levelIs('red', 26)), spear('cambodia'), done(), until('The turn ends.', nextTurn, levelIs('red', 27), check('Red takes glory for the Khmers at the Harvest', (s) => ((s.game.chronicle.findLast((x) => x.kind === 'harvest')?.data?.lines ?? []) as { empireId: string }[]).some((l) => l.empireId === empireOf(s.game, 'red').id)))] }),
]

export const cases: EffectCase[] = [...markers, ...which, ...counters, ...level, ...units, ...occupied, ...capitals, ...forts]
