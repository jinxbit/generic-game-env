// "Cancel X": every event that takes back another. One case for each pair: X
// is played on somebody, who answers with the card that cancels it. While the
// answer is awaited X hasn't happened yet, so that nothing has changed once
// it is cancelled is the whole of the test.

import { by, check, endAction, endMovement, flip, play, tradeWith, world, type Check, type EffectCase, type EmpireSpec, type Move, type ScriptStep, type Seat, type WorldSpec } from '../kit.ts'
import type { GameState } from '../../src/rules.ts'
import { discarded, event, mayAnswer, passWindow, placeMarkers, raise, react } from './parts.ts'

interface Played {
  /** Who plays it, and who takes it back. */
  by: Seat
  against: Seat
  world?: Partial<WorldSpec>
  target?: string
  choice?: string
  /** The markers on the table; Red's action, or the turn's end. */
  markers?: WorldSpec['markers']
  before: ScriptStep[]
  /** More cards for either of them. */
  hands?: WorldSpec['hands']
}

const flips = (action: Parameters<typeof flip>[1], say: string) => [play(say, flip('red', action))]
const civilising = flips('civilise', 'Red civilises.')
const civil = { markers: [['red', 'civilise']] as WorldSpec['markers'], before: civilising, by: 'red' as const, against: 'blue' as const }
const trade = { markers: [['red', 'trade'], ['green', 'civilise']] as WorldSpec['markers'], before: flips('trade', 'Red turns to Trade and progress.'), by: 'blue' as const, against: 'red' as const, target: 'red' }
/** The partner is chosen: cards played on the trade itself. Each side keeps a card to trade with. */
const onTrade = { ...trade, before: [...trade.before, play('It trades with Blue.', tradeWith('red', 'blue'))], hands: { red: ['Shortcut'], blue: ['Volcano'] } }
const manoeuvre = { markers: [['red', 'manoeuvre'], ['green', 'civilise']] as WorldSpec['markers'], before: flips('manoeuvre', 'Red manoeuvres.'), by: 'blue' as const, against: 'red' as const, target: 'red' }
const production = { markers: [['red', 'production'], ['green', 'civilise']] as WorldSpec['markers'], before: flips('production', 'Red produces.'), by: 'blue' as const, against: 'red' as const, target: 'red' }
const destiny = { markers: [['red', 'destiny'], ['green', 'civilise']] as WorldSpec['markers'], before: flips('destiny', 'Red turns to Destiny.'), by: 'blue' as const, against: 'red' as const, target: 'p1' }
const army: EmpireSpec = { areas: ['gaul'], units: { gaul: [['sword', 4]] } }
/** Red plays it on its own empire, and its neighbour Blue takes it back. */
const own = { by: 'red' as const, against: 'blue' as const, target: 'red' }
const battle: Pick<Played, 'markers' | 'world' | 'before' | 'by' | 'against'> = {
  markers: [['red', 'manoeuvre'], ['green', 'civilise']] as WorldSpec['markers'],
  world: { red: army, blue: { areas: ['burgundy', 'normandy'], units: { normandy: [['spear', 3]] } } },
  before: [
    play('Red manoeuvres.', flip('red', 'manoeuvre')),
    play('Its army marches into Normandy.', by('red', { type: 'MOVE', unitIds: ['red-gaul-sword-1', 'red-gaul-sword-2', 'red-gaul-sword-3'], leaderIds: [], path: ['normandy'] })),
    play('The battle begins.', endMovement('red')),
  ],
  by: 'red' as const,
  against: 'blue' as const,
}
/** The turn's last action is over, and Free progress or Harvest comes. */
const turnEnd = { markers: [['red', 'civilise']] as WorldSpec['markers'], before: [play('Red civilises, the last action of the turn,', flip('red', 'civilise')), play('and is done.', endAction('red'))], by: 'red' as const, against: 'blue' as const }
/** Everybody has placed their markers. */
const placed = {
  markers: [['red', 'civilise']] as WorldSpec['markers'],
  before: [
    play('Red civilises, the last action of the turn,', flip('red', 'civilise')),
    play('and is done. A new turn begins.', endAction('red')),
    play('Red places its marker,', placeMarkers('red', { red: 'production' })),
    play('Blue does,', placeMarkers('blue', { blue: 'production' })),
    play('and Green.', placeMarkers('green', { green: 'civilise' })),
  ],
  by: 'blue' as const,
  against: 'red' as const,
}
const marker = (seat: Seat) => (s: GameState) => s.game.markers.find((m) => m.empireId === seat)!.id

/** Where and on whom each of these events is played. */
const PLAYED: Record<string, Played & { pick?: (s: GameState) => string }> = {
  'Barracks Revolt': { ...civil, target: 'blue' },
  'New Dynasty': { ...civil, target: 'blue' },
  Uprising: { ...civil, target: 'blue' },
  Counterspy: { ...civil, target: 'p2', pick: (s) => String(s.game.players.p2.hand[0]) },
  Eavesdropper: { ...civil, target: 'blue', choice: 'seen' },
  Fire: { ...civil, target: 'germany', world: { blue: { areas: ['greece', 'germany'] } } },
  Flood: { ...civil, target: 'egypt', world: { blue: { areas: ['greece', 'egypt'] } } },
  Earthquake: { ...civil, target: 'greece' },
  Volcano: { ...civil, target: 'greece' },
  Hurricane: { ...civil, target: 'centralMediterranean', world: { blue: { areas: ['greece'], units: { centralMediterranean: [['galley', 1]] } } } },
  Plague: { ...civil, target: 'greece' },
  Chaos: { ...civil, target: 'greece', world: { blue: { areas: ['greece'], onMap: { greece: ['greatWall'] } } } },
  'Golden Age': { ...civil, target: 'greece' },
  'Vital Heir': { ...civil, target: 'blue' },
  'Bumper Harvest': { ...production, ...own },
  Drought: production,
  'Something’s Fishy': production,
  'Brilliant Financier': { ...production, ...own },
  'Corrupt Administration': destiny,
  'Kismet!': destiny,
  'Shooting Star': { markers: [['red', 'start']], world: { edit: (g) => { g.markers[0].empireId = null } }, before: [play('Red turns over Start empire,', by('red', (s) => ({ type: 'FLIP', markerId: s.game.markers[0].id }))), play('and chooses the Hausa States.', raise(82))], by: 'blue', against: 'red', target: 'p1', hands: { red: [82] } },
  'Friendly Natives': { markers: [['red', 'start']], world: { blue: { areas: ['greece', 'hausa'] }, edit: (g) => { g.markers[0].empireId = null } }, before: [play('Red turns over Start empire,', by('red', (s) => ({ type: 'FLIP', markerId: s.game.markers[0].id }))), play('and chooses the Hausa States, where Blue lives.', raise(82))], by: 'red', against: 'blue', target: 'hausa', hands: { red: [82] } },
  'Loyal Satrap': { markers: [['red', 'start']], world: { blue: { areas: ['greece', 'hausa'] }, edit: (g) => { g.markers[0].empireId = null } }, before: [play('Red turns over Start empire,', by('red', (s) => ({ type: 'FLIP', markerId: s.game.markers[0].id }))), play('and chooses the Hausa States, where Blue lives.', raise(82))], by: 'blue', against: 'red', target: 'hausa', hands: { red: [82] } },
  Prodigy: { markers: [['red', 'start']], world: { blue: { areas: ['greece', 'hausa'] }, edit: (g) => { g.markers[0].empireId = null } }, before: [play('Red turns over Start empire,', by('red', (s) => ({ type: 'FLIP', markerId: s.game.markers[0].id }))), play('and chooses the Hausa States.', raise(82))], by: 'red', against: 'blue', target: 'e2', hands: { red: [82] } },
  Grifter: onTrade,
  Multilateralism: onTrade,
  'Joint Venture': onTrade,
  'Rare Commodity': onTrade,
  'Gazumped!': onTrade,
  'Sweet Deal': trade,
  Cyberthief: trade,
  'Crack Trader': onTrade,
  Guerillas: manoeuvre,
  'Lost!': manoeuvre,
  'Gold Mine': { ...civil, ...own },
  'Silver Mine': { ...civil, ...own },
  'Copper Mine': { ...civil, ...own },
  'Forced March': { ...manoeuvre, ...own },
  Shortcut: { ...manoeuvre, ...own },
  'God will protect': manoeuvre,
  'I Spy!': { ...battle, target: 'red' },
  Treachery: { ...battle, target: 'normandy', choice: 'active' },
  'Secret Valley': { ...battle, target: 'red' },
  Sappers: { ...battle, target: 'normandy' },
  'Wrong Hill!': { ...battle, by: 'blue', against: 'red', target: 'normandy' },
  'Rare Conjunction': { ...civil, markers: [['red', 'civilise'], ['green', 'discard']], before: [...civilising, play('It is done.', endAction('red'))], by: 'blue', against: 'red', target: 'red' },
  'Time Wrinkle': { ...placed, target: 'red', pick: marker('red') },
  'Slept in': { ...placed, target: 'red', pick: marker('red') },
  'Partner in Crime': { ...placed, target: 'blue', choice: 'red' },
  Fundamentalism: turnEnd,
  Enlightenment: turnEnd,
  'Glory? Humbug!': turnEnd,
  'Ride to Glory': turnEnd,
}

/** The game but for the cards, the reports and the question itself. */
function table(s: GameState): string {
  const { players, discard: _d, chronicle: _c, lastEvents: _l, reaction: _r, playedEvents: _p, window, step, ...rest } = s.game
  return JSON.stringify({ ...rest, step: { ...step, conflict: undefined }, window: window?.moment, glory: Object.values(players).map((p) => p.glory) })
}
const nothing: Check = check('Nothing on the table has changed', (now, before) => table(now) === table(before))

const say = (seat: Seat) => seat[0].toUpperCase() + seat.slice(1)

function cancels(no: number, effect: number, card: string, event_: string, passes: { at: number; seat: Seat }[] = []): EffectCase {
  const x = PLAYED[event_]
  // Whoever is asked first for a card of their own at that moment lets it go by.
  const before = x.before.flatMap((step, i) => [step, ...passes.filter((p) => p.at === i + 1).map((p) => play(`${say(p.seat)}, asked first, plays nothing.`, passWindow(p.seat)))])
  const move: Move = (s) => event(x.by, event_, x.target, x.pick ? x.pick(s) : x.choice)(s)
  return {
    id: `C${no}-${effect}a`,
    title: `${card}: cancels ${event_}`,
    covers: [`C${no}-${effect}`],
    start: () => {
      const hands: NonNullable<WorldSpec['hands']> = { ...x.hands }
      hands[x.by] = [...(hands[x.by] ?? []), event_]
      hands[x.against] = [...(hands[x.against] ?? []), no]
      return world({ red: { areas: ['rome'] }, blue: { areas: ['greece'] }, ...x.world, markers: x.markers ?? [['red', 'civilise']], hands })
    },
    script: [
      ...before,
      play(`${say(x.by)} plays ${event_}. ${say(x.against)} may answer.`, move, mayAnswer(x.against)),
      play(`${say(x.against)} answers with ${card}: ${event_} has no effect.`, react(x.against, no), nothing, discarded(event_), discarded(no)),
    ],
  }
}

export const cases: EffectCase[] = [
  cancels(8, 8, 'Earthquake', 'Gold Mine'),
  cancels(8, 9, 'Earthquake', 'Silver Mine'),
  cancels(8, 10, 'Earthquake', 'Copper Mine'),
  cancels(80, 5, 'Volcano', 'Gold Mine'),
  cancels(80, 6, 'Volcano', 'Silver Mine'),
  cancels(80, 7, 'Volcano', 'Copper Mine'),
  cancels(147, 10, 'Efficient Mines', 'Earthquake'),
  cancels(147, 11, 'Efficient Mines', 'Volcano'),
  cancels(110, 5, 'Fire', 'Bumper Harvest'),
  cancels(110, 6, 'Fire', 'Flood'),
  cancels(63, 6, 'Flood', 'Bumper Harvest'),
  cancels(63, 7, 'Flood', 'Drought'),
  cancels(63, 8, 'Flood', 'Fire'),
  cancels(66, 6, 'Hurricane', 'Bumper Harvest'),
  cancels(66, 7, 'Hurricane', 'Drought'),
  cancels(66, 8, 'Hurricane', 'Fire'),
  cancels(2, 4, 'Vital Heir', 'Shooting Star'),
  cancels(2, 5, 'Vital Heir', 'Barracks Revolt'),
  cancels(2, 6, 'Vital Heir', 'New Dynasty'),
  cancels(2, 7, 'Vital Heir', 'Uprising'),
  cancels(4, 4, 'Official Enquiry', 'Corrupt Administration'),
  cancels(159, 6, 'The king is dead...', 'Partner in Crime'),
  cancels(133, 4, 'Hidden Treasure', 'Chaos'),
  cancels(22, 3, 'Counterspy', 'Cyberthief'),
  cancels(22, 4, 'Counterspy', 'Guerillas'),
  cancels(22, 5, 'Counterspy', 'I Spy!'),
  cancels(22, 6, 'Counterspy', 'Treachery'),
  cancels(7, 4, 'Kismet!', 'Corrupt Administration'),
  cancels(72, 5, 'Corrupt Administration', 'Golden Age'),
  cancels(72, 6, 'Corrupt Administration', 'Prodigy'),
  cancels(72, 7, 'Corrupt Administration', 'Vital Heir'),
  cancels(72, 8, 'Corrupt Administration', 'Kismet!'),
  cancels(58, 5, 'Bumper Harvest', 'Fire'),
  cancels(58, 6, 'Bumper Harvest', 'Flood'),
  cancels(58, 7, 'Bumper Harvest', 'Drought'),
  cancels(100, 4, 'Drought', 'Flood'),
  cancels(100, 5, 'Drought', 'Hurricane'),
  cancels(100, 6, 'Drought', 'Brilliant Financier', [{ at: 1, seat: 'blue' }]),
  cancels(158, 3, 'Fruits de Mer', 'Hurricane'),
  cancels(158, 4, 'Fruits de Mer', 'Something’s Fishy'),
  cancels(141, 4, 'Friendly Natives', 'Loyal Satrap', [{ at: 2, seat: 'red' }]),
  cancels(140, 2, 'Loyal Satrap', 'Friendly Natives'),
  cancels(98, 5, 'Crack Trader', 'Grifter', [{ at: 2, seat: 'red' }]),
  cancels(98, 6, 'Crack Trader', 'Multilateralism', [{ at: 2, seat: 'red' }]),
  cancels(85, 3, 'Joint Venture', 'Grifter'),
  cancels(85, 4, 'Joint Venture', 'Rare Commodity'),
  cancels(42, 3, 'Rare Commodity', 'Crack Trader'),
  cancels(42, 4, 'Rare Commodity', 'Gazumped!'),
  cancels(42, 5, 'Rare Commodity', 'Sweet Deal'),
  cancels(132, 3, 'Gazumped!', 'Rare Commodity'),
  cancels(132, 4, 'Gazumped!', 'Joint Venture'),
  cancels(17, 5, 'Blind Alley', 'Crack Trader'),
  cancels(17, 6, 'Blind Alley', 'Gazumped!'),
  cancels(10, 3, 'Cyberthief', 'Counterspy'),
  cancels(10, 4, 'Cyberthief', 'Eavesdropper'),
  cancels(10, 5, 'Cyberthief', 'Joint Venture'),
  cancels(120, 2, 'Lost!', 'Forced March', [{ at: 1, seat: 'blue' }]),
  cancels(120, 3, 'Lost!', 'Secret Valley', [{ at: 1, seat: 'blue' }]),
  cancels(149, 3, 'Guerillas', 'Secret Valley', [{ at: 1, seat: 'blue' }]),
  cancels(149, 4, 'Guerillas', 'Shortcut', [{ at: 1, seat: 'blue' }]),
  cancels(150, 4, 'Kamikaze', 'God will protect'),
  cancels(81, 2, 'I Spy!', 'Counterspy'),
  cancels(81, 3, 'I Spy!', 'Eavesdropper'),
  cancels(115, 2, 'Stout Walls', 'Sappers'),
  cancels(56, 2, 'Wrong Hill!', 'Secret Valley'),
  cancels(128, 4, 'Secret Valley', 'Guerillas'),
  cancels(128, 5, 'Secret Valley', 'Lost!'),
  cancels(128, 6, 'Secret Valley', 'Wrong Hill!', [{ at: 3, seat: 'red' }]),
  cancels(39, 4, 'Slept in', 'Rare Conjunction'),
  cancels(39, 5, 'Slept in', 'Time Wrinkle'),
  cancels(71, 2, 'Time Wrinkle', 'Slept in'),
  cancels(87, 4, 'Miracle Cure', 'Plague'),
  cancels(164, 3, 'Eavesdropper', 'Cyberthief'),
  cancels(164, 4, 'Eavesdropper', 'I Spy!', [{ at: 1, seat: 'blue' }]),
  cancels(139, 2, 'Enlightenment', 'Fundamentalism'),
  cancels(142, 2, 'Fundamentalism', 'Enlightenment'),
  cancels(12, 4, 'Glory? Humbug!', 'Ride to Glory'),
  cancels(29, 4, 'Glorious Glory!', 'Glory? Humbug!'),
  cancels(135, 4, 'Ride to Glory', 'Glory? Humbug!'),
]
