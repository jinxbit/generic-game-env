// The end of a turn and of an empire: Free progress and the Dark ages, with
// and without cadence markers, the Discard empire action, empires that fall
// by themselves, neutral kingdoms, and a player who leaves the game.

import { DARK_LEVELS } from '../../src/data/progress.ts'
import type { GameState } from '../../src/rules.ts'
import type { ActionKind, MarkerFace } from '../../src/types.ts'
import { trade } from '../artefacts/parts.ts'
import { by, check, cityIs, disordered, empireOf, endAction, endMovement, flip, gainsGlory, gainsLevels, holds, look, march, nextTurn, placeName, play, refuse, unitsIn, until, waitsFor, world, type EffectCase, type EmpireSpec, type WorldSpec } from '../kit.ts'
import { before, discarded, gone, hasFort, heldByNobody, kingdom, levelIs, placeMarkers, placing, start, turnOver } from './parts.ts'

const theTurnEnds = (...checks: Parameters<typeof until>[2][]) => until('The turn ends, with its Free progress.', nextTurn, ...checks)

// ------------------------------------------------------------ Dark ages

const quiet = (red: Partial<EmpireSpec>, more: Partial<WorldSpec> = {}) => () => world({ red: { areas: ['rome'], ...red }, blue: { areas: ['greece'], level: 10 }, markers: [['green', 'civilise']], ...more })
/** Red turns over a Wild card as a Destiny. */
const wild = (red: Partial<EmpireSpec>, more: Partial<WorldSpec> = {}) => quiet(red, { markers: [['red', 'wild'], ['green', 'civilise']], edit: (g) => { g.step = { kind: 'flip', action: 'destiny', player: 'p1', passed: [] } }, ...more })

const darkAges: EffectCase[] = [
  { id: 'DRK-1a', title: 'Free progress', covers: ['DRK-1'], start: quiet({ level: 26 }), script: [theTurnEnds(gainsLevels('red', 1), gainsLevels('blue', 1), gainsLevels('green', 1))] },
  ...DARK_LEVELS.map((level, i): EffectCase => ({ id: `DRK-2${'abcdefghijkl'[i]}`, title: `A Dark age on level ${level}`, covers: ['DRK-2'], start: quiet({ level }), script: [look(`Red is in a Dark age, on level ${level}.`), theTurnEnds(gainsLevels('red', 0), gainsLevels('blue', 1))] })),
  { id: 'DRK-3a', title: 'Into a Dark age', covers: ['DRK-3'], start: quiet({ level: 32 }), script: [theTurnEnds(levelIs('red', 33, 'a Dark age'))] },
  { id: 'DRK-4a', title: 'A Scientist in a Dark age', covers: ['DRK-4'], start: quiet({ level: 18, leaders: { rome: ['scientist'] } }), script: [theTurnEnds(levelIs('red', 19, 'the next Dark age'))] },
  trade({ id: 'DRK-5a', title: 'Trading out of a Dark age', covers: ['DRK-5'], red: { level: 18, age: 3 }, blue: { level: 30, age: 5 }, cards: [2, 3], worth: [4, 1], say: 'Red’s card is worth more, and it goes on past the Dark age of level 19 too.', checks: [check('Red is past level 19', (s) => empireOf(s.game, 'red').level > 19)] }),
  { id: 'DRK-6a', title: 'A Wild card costs the progress', covers: ['DRK-6'], start: wild({ level: 26 }), script: [play('Red turns over a Wild card as Destiny.', flip('red', 'destiny')), theTurnEnds(gainsLevels('red', 0), gainsLevels('blue', 1))] },
  { id: 'DRK-7a', title: 'A Wild card and an Administrator', covers: ['DRK-7'], start: wild({ level: 26, leaders: { rome: ['administrator'] } }), script: [play('Red turns over a Wild card as Destiny. It has an Administrator.', flip('red', 'destiny')), theTurnEnds(gainsLevels('red', 1))] },
  {
    id: 'DRK-8a', title: 'An empire started with a Wild card', covers: ['DRK-8'],
    start: () => before({ cards: [25], top: 28, at: ['cambodia'], edit: (g) => { g.markers[0].face = 'wild'; g.step = { kind: 'flip', action: 'start', player: 'p1', passed: [] } } }),
    script: [{ ...turnOver, say: 'Red turns over the Wild card in front of it, as Start empire.' }, play('It starts the Khmers.', start(25), levelIs('red', 26)), play('With a Spear.', by('red', { type: 'BUILD', unitType: 'spear', area: 'cambodia', count: 1 })), play('That is all.', endAction('red')), theTurnEnds(levelIs('red', 27))],
  },
]

// ------------------------------------------------------------ cadence

const DUTCH = 49 // Trade number +2
const SPANISH = 35 // +1
const OTTOMANS = 47 // below 0
interface Boxes { no?: ActionKind; neg?: ActionKind; extra?: ActionKind }
/** Red does `face`; the boxes hold these cadence markers, already face down (as if the First player had just placed them). */
const cadenced = (red: Partial<EmpireSpec>, face: MarkerFace, boxes: Boxes, more: Partial<WorldSpec> = {}) => () => {
  const free: ActionKind[] = ['start', 'destiny', 'trade']
  return world({
    red: { areas: ['rome'], level: 26, ...red }, blue: { areas: ['greece'], level: 10 }, markers: [['red', face], ['blue', 'civilise']], options: { cadencedProgress: true }, ...more,
    edit: (g) => {
      const [a, b, c] = free
      g.cadence = { noProgress: boxes.no ?? a, noProgressIfTradeNeg: boxes.neg ?? b, extraIfTradeHigh: boxes.extra ?? c }
      if (face === 'wild') g.step = { kind: 'flip', action: 'production', player: 'p1', passed: [] }
      more.edit?.(g)
    },
  })
}
const BOX: Record<keyof Boxes, string> = { no: '“no progress”', neg: '“no progress if trade <0”', extra: '“extra progress if trade >1”' }
const acted = (say: string) => play(say, flip('red', 'production'))
/** An empire that does a Production, with the Production marker in one of the boxes (or none). */
const produces = (id: string, title: string, box: keyof Boxes | null, card: number | undefined, whose: string, levels: number, more: Partial<EmpireSpec> = {}, face: MarkerFace = 'production', covers: string[] = []): EffectCase => ({
  id, title, covers: [id.slice(0, -1), ...covers], start: cadenced({ card, ...more }, face, box ? { [box]: 'production' } : {}),
  script: [
    look(`${box ? `The Production cadence marker is in the ${BOX[box]} box` : 'No Production cadence marker is on the track'}. Red’s empire has a Trade number of ${whose}.`),
    acted(face === 'wild' ? 'Red turns over a Wild card as Production.' : 'Red turns over its Production.'),
    theTurnEnds(gainsLevels('red', levels)),
  ],
})
/** Red discards its empire and has two others, Green's and Orange's seats. */
const discards = (card: number, box: keyof Boxes) => cadenced({ card }, 'discard', { [box]: 'discard' }, { markers: [['red', 'discard'], ['blue', 'discard']], green: { areas: ['honshu'], level: 23, owner: 'red' }, orange: { areas: ['peru'], level: 23, owner: 'red' } })
const afterDiscard = play('Red discards its first empire.', flip('red', 'discard'), gone('red'))

const cadence: EffectCase[] = [
  {
    id: 'CDN-1a', title: 'Placing the cadence markers', covers: ['CDN-1', 'CDN-2'],
    start: () => world({ red: { areas: ['rome'] }, blue: { areas: ['greece'] }, markers: [], options: { cadencedProgress: true }, edit: placing }),
    script: [
      play('Red puts down its action marker.', placeMarkers('red', { red: 'production' })), play('So does Blue.', placeMarkers('blue', { blue: 'trade' })), play('And Green. Now Red, the First player, places the cadence markers.', placeMarkers('green', { green: 'civilise' }), waitsFor('red')),
      refuse('Blue isn’t First player.', by('blue', { type: 'PLACE_CADENCE', noProgress: 'trade', noProgressIfTradeNeg: 'civilise', extraIfTradeHigh: 'production' }), /not your turn/),
      refuse('Red can’t use the Trade marker twice.', by('red', { type: 'PLACE_CADENCE', noProgress: 'trade', noProgressIfTradeNeg: 'trade', extraIfTradeHigh: 'production' }), /three different/),
      play('Red puts Trade in “no progress”, Civilise in “no progress if trade <0” and Production in “extra progress if trade >1”.', by('red', { type: 'PLACE_CADENCE', noProgress: 'trade', noProgressIfTradeNeg: 'civilise', extraIfTradeHigh: 'production' }), check('The actions begin', (s) => s.game.step.kind, 'flip')),
    ],
  },
  produces('CDN-4a', 'An action in no box', null, undefined, '0', 1),
  produces('CDN-5a', 'Extra progress with +2', 'extra', DUTCH, '+2', 2),
  produces('CDN-5b', 'Not for another action', null, DUTCH, '+2', 1),
  produces('CDN-6a', 'No extra progress with +1', 'extra', SPANISH, '+1', 1),
  produces('CDN-7a', 'No progress', 'no', undefined, '0', 0),
  produces('CDN-7b', 'No progress with +2 either', 'no', DUTCH, '+2', 0),
  produces('CDN-8a', 'No progress below 0', 'neg', OTTOMANS, 'less than 0', 0),
  produces('CDN-9a', 'Progress with 0', 'neg', undefined, '0', 1),
  produces('CDN-10a', 'A Wild card in the extra box', 'extra', DUTCH, '+2', 1, {}, 'wild'),
  produces('CDN-10b', 'A Wild card with an Administrator', 'extra', DUTCH, '+2', 2, { leaders: { rome: ['administrator'] } }, 'wild'),
  {
    id: 'CDN-11a', title: 'Extra progress of a discarded empire', covers: ['CDN-11'], start: discards(DUTCH, 'extra'),
    script: [look('The Discard empire marker is in the “extra progress” box. Red has the Dutch, with +2, and two other empires.'), afterDiscard, until('At the end of the turn Red chooses who gets the extra level.', (s) => s.game.step.kind === 'cadenceChoice', waitsFor('red')), play('The empire in Peru.', by('red', (s) => ({ type: 'CADENCE_BONUS', empireId: empireOf(s.game, 'orange').id })), levelIs('orange', 25, '1 as usual and 1 more'), levelIs('green', 24, '1 as usual'))],
  },
  ...([['a', undefined, 'no'], ['b', OTTOMANS, 'neg']] as const).map(([k, card, box]): EffectCase => ({ id: `CDN-12${k}`, title: `The price of a discarded empire: ${BOX[box]}`, covers: ['CDN-12'], start: discards(card ?? 136, box), script: [look(`The Discard empire marker is in the ${BOX[box]} box.${card ? ' Red’s Ottomans have a Trade number below 0.' : ''} Red has two other empires.`), afterDiscard, theTurnEnds(gainsLevels('green', 0), gainsLevels('orange', 0))] })),
  produces('CDN-13a', 'In a Dark age', 'extra', DUTCH, '+2', 0, { level: 33 }),
  produces('CDN-14a', 'Backwards out of a Dark age', 'no', undefined, '0', -1, { level: 33 }, 'wild'),
  produces('CDN-15a', 'Two levels stop in a Dark age', 'extra', DUTCH, '+2', 1, { level: 32 }),
  {
    id: 'CDN-15b', title: 'Three levels stop in a Dark age', covers: ['CDN-15'],
    start: () => world({
      red: { areas: ['greece'], age: 5, card: DUTCH }, blue: { areas: ['epirus'], age: 5, units: { epirus: [['rifle', 8]] } }, green: { areas: ['honshu'], level: 31, card: 56, owner: 'red' },
      markers: [['red', 'production'], ['green', 'production'], ['blue', 'manoeuvre']], options: { cadencedProgress: true }, edit: (g) => { g.cadence = { noProgress: 'start', noProgressIfTradeNeg: 'destiny', extraIfTradeHigh: 'production' } },
    }),
    script: [
      look('The Production marker is in the “extra progress” box. Red has two empires with a Trade number of +2, and both produce.'),
      until('Both have produced.', (s) => s.game.step.kind === 'flip' && s.game.step.action === 'manoeuvre'),
      play('Blue turns over its Manoeuvre.', flip('blue', 'manoeuvre')), play('Seven Rifles march into Greece.', march('blue', 'epirus', ['greece'], { count: 7 })), play('Blue has moved.', endMovement('blue')),
      until('Red’s first empire falls. At the end of the turn Red chooses who gets its extra level.', (s) => s.game.step.kind === 'cadenceChoice', gone('red')),
      play('The other one: 1 level as usual, 1 of its own and 1 from the fallen empire. From level 31 that is past the Dark age of level 33, so it stops there.', by('red', (s) => ({ type: 'CADENCE_BONUS', empireId: empireOf(s.game, 'green').id })), levelIs('green', 33)),
    ],
  },
  produces('CDN-16a', 'Two levels with a Scientist', 'extra', DUTCH, '+2', 2, { level: 32, leaders: { rome: ['scientist'] } }),
]

// ------------------------------------------------------------ discarding

const discards2 = (red: Partial<EmpireSpec>, more: Partial<WorldSpec> = {}) => () => world({ red: { areas: ['rome', 'apulia', 'sicily'], age: 4, ...red }, blue: { areas: ['greece'], age: 4 }, markers: [['red', 'discard'], ['blue', 'discard']], ...more })
const discardIt = (...checks: Parameters<typeof play>[2][]) => play('Red turns over Discard empire and lets its empire go.', flip('red', 'discard'), gone('red'), ...checks)
const noPiece = check('No unit or leader of Red’s is left', (s) => [...Object.values(s.game.units), ...Object.values(s.game.leaders)].filter((x) => x.empireId === 'red').length, 0)
const artefactsOf = (s: GameState) => Object.values(s.game.areas).flatMap((a) => a.artefacts.map((m) => m.id))

const discarding: EffectCase[] = [
  { id: 'DCD-1a', title: 'Units and leaders', covers: ['DCD-1', 'DCD-8', 'DCD-9'], start: discards2({ units: { rome: [['spear', 2]], apulia: [['knight', 1]], sicily: [['galley', 1]], westernMediterranean: [['galley', 1]] }, leaders: { rome: ['builder'], apulia: ['artist'] } }), script: [discardIt(noPiece, heldByNobody('rome'), heldByNobody('apulia'), heldByNobody('sicily'), discarded(136))] },
  { id: 'DCD-2a', title: 'Capital and cities', covers: ['DCD-2', 'DCD-3'], start: discards2({ cities: { rome: 5, apulia: 3 } }), script: [discardIt(check('Rome is nobody’s capital', (s) => s.game.areas.rome.capitalOf, null), cityIs('rome', 5), cityIs('apulia', 3))] },
  { id: 'DCD-4a', title: 'Forts', covers: ['DCD-4'], start: discards2({ forts: ['rome', 'sicily'] }), script: [discardIt(hasFort('rome', false), hasFort('sicily', false))] },
  { id: 'DCD-5a', title: 'Artefacts', covers: ['DCD-5'], start: discards2({ has: ['christianity', 'feudalism'], onMap: { rome: ['greatLibrary'] } }), script: [look('Red has the Great Library in Rome, and Christianity and Feudalism on its card.'), discardIt(check('No artefact is on the map', artefactsOf, []), check('Nobody has Christianity', (s) => Object.values(s.game.empires).some((e) => e.cardArtefacts.includes('christianity')), false))] },
  { id: 'DCD-6a', title: 'Disorder', covers: ['DCD-6'], start: discards2({ disordered: ['apulia', 'sicily'] }), script: [discardIt(disordered())] },
  { id: 'DCD-7a', title: 'Temples', covers: ['DCD-7'], start: discards2({ has: ['christianity'], temples: { apulia: 'christianity' } }), script: [discardIt(check('The Christian temple still stands in Apulia', (s) => s.game.areas.apulia.temple?.religion, 'christianity'))] },
  { id: 'DCD-10a', title: 'Its glory', covers: ['DCD-10', 'DCD-11'], start: discards2({ cities: { rome: 5 } }, { glory: { red: 33 } }), script: [discardIt(gainsGlory('red', 0), check('Red still has its 33 glory', (s) => s.game.players.p1.glory, 33)), until('The turn ends. The Harvest passes the empty areas by.', nextTurn, gainsGlory('red', 0))] },
  { id: 'DCD-12a', title: 'One’s other empire', covers: ['DCD-12'], start: discards2({}, { green: { areas: ['honshu'], age: 4, owner: 'red' } }), script: [discardIt(gone('green', false), unitsIn('green', 'honshu', 1))] },
  { id: 'DCD-13a', title: 'Keeping the empire after all', covers: ['DCD-13'], start: discards2({}), script: [play('Red leaves its Discard empire marker face down.', by('red', { type: 'PASS_ACTION' }), gone('red', false)), until('The turn ends.', nextTurn, gone('red', false), holds('red', 'rome'))] },
]

// ------------------------------------------------------------ falling

const attack = (more: Partial<WorldSpec> = {}) => () => world({ red: { areas: ['greece'], age: 5, ...more.red }, blue: { areas: ['epirus'], age: 5, units: { epirus: [['rifle', 8]] } }, markers: [['blue', 'manoeuvre'], ['red', 'destiny']], ...Object.fromEntries(Object.entries(more).filter(([k]) => k !== 'red')) })
const overrun = [play('Blue turns over its Manoeuvre.', flip('blue', 'manoeuvre')), play('Seven Rifles march into Greece, where Red has its only unit.', march('blue', 'epirus', ['greece'], { count: 7 })), play('Blue has moved.', endMovement('blue')), until('The battle is fought.', (s) => s.game.step.kind !== 'conflicts' && s.game.step.kind !== 'move', gone('red'), holds('blue', 'greece'))]

const falling: EffectCase[] = [
  { id: 'FAL-1a', title: 'The last unit lost in battle', covers: ['FAL-1', 'FAL-4', 'FAL-5'], start: attack(), script: [...overrun, look('Its card is discarded, but Red’s Destiny marker is still there.', discarded(136)), play('Red uses it.', flip('red', 'destiny'), check('Red may draw cards', (s) => s.game.step.kind, 'destiny'))] },
  {
    id: 'FAL-2a', title: 'The last unit lost at sea', covers: ['FAL-2'], start: attack({ red: { areas: [], capital: false, units: { easternMediterranean: [['shipOfTheLine', 1]] } } as unknown as EmpireSpec, blue: { areas: ['greece'], age: 5, units: { greece: [['shipOfTheLine', 6], ['rifle', 1]] } } }),
    script: [play('Blue turns over its Manoeuvre.', flip('blue', 'manoeuvre')), play('Six Ships-of-the-line sail against Red’s last one.', march('blue', 'greece', ['easternMediterranean'], { type: 'shipOfTheLine' })), play('Blue has moved.', endMovement('blue')), until('The battle is fought.', (s) => s.game.step.kind !== 'conflicts' && s.game.step.kind !== 'move', gone('red'))],
  },
  {
    id: 'FAL-3a', title: 'The last unit can’t be paid', covers: ['FAL-3'], start: () => world({ red: { areas: ['rome'], money: 0, disordered: ['rome'] }, blue: { areas: ['greece'] }, markers: [['red', 'production'], ['blue', 'civilise']] }),
    script: [play('Red turns over its Production. It has no money, and Rome, in disorder, brings none.', flip('red', 'production')), until('Its only unit can’t be paid.', (s) => !s.game.empires.red, gone('red'), discarded(136), cityIs('rome', 1))],
  },
  { id: 'FAL-6a', title: 'A fallen empire’s Manoeuvre', covers: ['FAL-6'], start: attack({ markers: [['blue', 'manoeuvre'], ['red', 'manoeuvre'], ['green', 'civilise']], edit: (g) => { g.firstPlayer = 'p2'; g.step = { kind: 'flip', action: 'manoeuvre', player: 'p2', passed: [] } } }), script: [...overrun, play('Red turns over the Manoeuvre marker of its fallen empire. There is nothing to move.', flip('red', 'manoeuvre'), check('The game goes on', (s) => s.game.step.kind, 'flip'), holds('blue', 'greece'))] },
  { id: 'FAL-7a', title: 'Without a capital', covers: ['FAL-7'], start: attack({ red: { areas: ['greece', 'crete'], age: 5 } }), script: [...overrun.slice(0, 3), until('The battle is fought.', (s) => s.game.step.kind !== 'conflicts' && s.game.step.kind !== 'move', holds('blue', 'greece'), gone('red', false), holds('red', 'crete'), check('Red has no capital', (s) => s.game.empires.red.capital, null))] },
  { id: 'FAL-8a', title: 'A fallen empire’s Civilise', covers: ['FAL-8'], start: attack({ markers: [['blue', 'manoeuvre'], ['red', 'civilise']] }), script: [...overrun, play('Red turns over the Civilise marker of its fallen empire.', flip('red', 'civilise'), check('Red may play cards', (s) => s.game.step.kind, 'civilise')), refuse('It has nobody to lead.', by('red', { type: 'DRAW_LEADER' }), /only play cards/)] },
]

// ------------------------------------------------------------ neutral kingdoms

const theirs = (area: string, ...types: string[]) => check(`${placeName(area)} is a neutral kingdom’s: ${types.map((t) => t[0].toUpperCase() + t.slice(1)).join(', ')}`, (s) => [s.game.areas[area].heldBy, ...Object.values(s.game.units).filter((u) => u.area === area && u.empireId === 'kingdom').map((u) => u.type).sort()], ['kingdom', ...types])
const withKingdoms = { options: { neutralKingdoms: true, kingdomsUnits: true } } as const
const kingdoms: EffectCase[] = [
  { id: 'KGD-1a', title: 'A discarded empire’s units', covers: ['KGD-1', 'KGD-3'], start: discards2({ units: { rome: [['knight', 1], ['spear', 2]], apulia: [['archer', 1]], sicily: [['spear', 1]] }, cities: { rome: 5 }, forts: ['rome'], disordered: ['apulia'], onMap: { rome: ['greatLibrary'] } }, withKingdoms), script: [discardIt(theirs('rome', 'knight', 'spear', 'spear'), theirs('apulia', 'archer'), theirs('sicily', 'spear')), look('The kingdom in Rome has the city, and nothing else.', cityIs('rome', 5), hasFort('rome', false), check('No artefact is on the map', artefactsOf, []), disordered())] },
  { id: 'KGD-2a', title: 'Not at sea, no ships, no aircraft', covers: ['KGD-2'], start: discards2({ age: 7, units: { rome: [['rifle', 1]], apulia: [['battleship', 1]], sicily: [['fighter', 1]], westernMediterranean: [['battleship', 1], ['rifle', 1]] } }, { blue: { areas: ['greece'], age: 7 }, ...withKingdoms }), script: [discardIt(theirs('rome', 'rifle'), heldByNobody('apulia'), heldByNobody('sicily'), heldByNobody('westernMediterranean'))] },
  {
    id: 'KGD-4a', title: 'An area that can’t be paid', covers: ['KGD-4'], start: () => world({ red: { areas: ['rome', 'apulia'], money: 1, disordered: ['rome', 'apulia'], forts: ['apulia'], cities: { apulia: 1 }, units: { rome: [['spear', 1]], apulia: [['archer', 1]] } }, blue: { areas: ['greece'] }, markers: [['red', 'production'], ['blue', 'civilise']], ...withKingdoms }),
    script: [play('Red turns over its Production. It has 1 money for two units.', flip('red', 'production')), play('It leaves the Archer in Apulia unpaid.', by('red', { type: 'DISBAND', unitIds: ['red-apulia-archer-1'] }), theirs('apulia', 'archer'), hasFort('apulia', false), cityIs('apulia', 1), disordered('rome'))],
  },
  { id: 'KGD-5a', title: 'No kingdom counters left', covers: ['KGD-5'], start: discards2({ units: { rome: [['spear', 1]], apulia: [['catapult', 1]], sicily: [['spear', 1]] } }, { ...withKingdoms, edit: (g) => kingdom(g, 'tasmania', ...Array<string>(8).fill('catapult')) }), script: [look('All eight Catapults of the kingdoms are in Tasmania.'), discardIt(theirs('rome', 'spear'), heldByNobody('apulia'))] },
  { id: 'KGD-6a', title: 'Without the option', covers: ['KGD-6'], start: discards2({}), script: [discardIt(heldByNobody('rome'), check('There is no kingdom', (s) => Object.values(s.game.units).some((u) => u.empireId === 'kingdom'), false))] },
]

const leaving: EffectCase[] = [
  {
    id: 'LVE-1a', title: 'A player gives up', covers: ['LVE-1', 'LVE-2'], start: () => world({ red: { areas: ['rome'] }, blue: { areas: ['greece'] }, markers: [['red', 'production'], ['blue', 'production'], ['red', 'destiny'], ['green', 'civilise']] }),
    script: [play('Red gives up. Blue and Green play on.', (() => ({ type: 'CONCEDE', playerId: 'p1' })) as never, gone('red'), heldByNobody('rome'), discarded(136), check('Red’s markers are gone', (s) => s.game.markers.some((m) => m.owner === 'p1'), false), waitsFor('blue')), until('The turn goes on to its end.', nextTurn, check('Blue and Green place markers', (s) => [...s.pendingPlayerIds].sort(), ['p2', 'p3']))],
  },
]

export const cases: EffectCase[] = [...darkAges, ...cadence, ...discarding, ...falling, ...kingdoms, ...leaving]
