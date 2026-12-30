// Events of the turn itself: as it starts, once the markers are placed, as an
// empire ends its action, in Free progress and at Harvest. An event for a
// moment of everybody's is asked for then: whoever holds one plays it or not.

import { by, check, cityIs, endAction, endMovement, flip, gainsGlory, gainsMoney, harvested, lucky, march, Name, nextTurn, play, playArtefact, refuse, until, waitsFor, world, type Check, type EffectCase, type EmpireSpec, type Move, type ScriptStep, type Seat, type WorldSpec } from '../kit.ts'
import type { GameState } from '../../src/rules.ts'
import { assassinate, assassinPick, discarded, event, handOf, inHand, leaderAt, leadersAre, levelIs, mayPlay, moneyIs, passWindow, picked, placeMarkers, player, told } from './parts.ts'

type Faces = Parameters<typeof placeMarkers>[1]

interface Turn {
  id: string
  title: string
  covers: string[]
  hands: WorldSpec['hands']
  world?: Partial<WorldSpec>
  script: ScriptStep[]
}

/** The turn before is over; the script goes on from the first moment of the new one. */
const newTurn = (o: Turn): EffectCase => ({
  id: o.id,
  title: o.title,
  covers: o.covers,
  start: () => world({ red: { areas: ['rome'] }, blue: { areas: ['greece'] }, ...o.world, markers: [['red', 'civilise']], hands: o.hands }),
  script: [play('Red civilises, the last action of the turn,', flip('red', 'civilise')), play('and is done. A new turn begins.', endAction('red')), ...o.script],
})
/** Everybody places their markers for the new turn. */
const placing = (faces: Record<'red' | 'blue' | 'green', NonNullable<Faces['red']>>): ScriptStep[] =>
  (['red', 'blue', 'green'] as const).map((seat) => play(`${Name(seat)} places its marker.`, placeMarkers(seat, { [seat]: faces[seat] })))
const markerOf = (seat: Seat) => (s: GameState) => s.game.markers.find((m) => m.empireId === seat && !m.flipped)?.id ?? 'none'
/** Play a card on the marker lying on an empire. */
const onMarker = (seat: Seat, name: string, of: Seat): Move => (s) => event(seat, name, of, markerOf(of)(s))(s)
const passing = (...seats: Seat[]): Check => check(`${seats.length ? seats.map(Name).join(' and ') : 'Nobody'} must pass`, (s) => s.game.markers.filter((m) => m.usedAs === 'pass').map((m) => m.empireId).sort(), [...seats].sort())
const acting = (seat: Seat, action: string): Check => check(`${Name(seat)} is acting: ${action}`, (s) => ('empireId' in s.game.step ? [s.game.step.empireId, s.game.markers.find((m) => 'marker' in s.game.step && m.id === s.game.step.marker)?.usedAs] : null), [seat, action])
const nextIs = (action: string): Check => check(`The turn has come to ${action}`, (s) => (s.game.step.kind === 'flip' ? s.game.step.action : null), action)
const loose = (seat: Seat, n: number): Check => check(`${Name(seat)}’s player has ${n} marker${n === 1 ? '' : 's'} in front of them`, (s) => s.game.markers.filter((m) => m.owner === player(seat) && !m.empireId).length, n)

const markers: EffectCase[] = [
  newTurn({
    id: 'C99-1a',
    title: 'Oy! It’s MY go!: the turn marker',
    covers: ['C99-1'],
    hands: { red: ['Oy! It’s MY go!'] },
    script: [play('It would be Blue’s turn to go first. Red says it isn’t.', event('red', 'Oy! It’s MY go!'), check('Red’s player is First player', (s) => s.game.firstPlayer, 'p1'), discarded('Oy! It’s MY go!'))],
  }),
  newTurn({
    id: 'C30-1a',
    title: 'Vibrant Dynasty: one marker more',
    covers: ['C30-1'],
    hands: { red: ['Vibrant Dynasty'] },
    script: [
      play('Red plays it on Blue’s player.', event('red', 'Vibrant Dynasty', 'p2')),
      play('That is all it plays.', passWindow('red')),
      refuse('Red itself may place no more than usual: one on its empire and one in front of it.', placeMarkers('red', { red: 'production' }, ['civilise', 'trade']), /at most 1/),
      refuse('Three in front of it is too many for Blue as well.', placeMarkers('blue', { blue: 'production' }, ['civilise', 'trade', 'destiny']), /at most 2/),
      play('Blue places one on its empire and two in front of it.', placeMarkers('blue', { blue: 'production' }, ['civilise', 'trade']), loose('blue', 2)),
    ],
  }),
  newTurn({
    id: 'C30-2a',
    title: 'Vibrant Dynasty: no empire too many',
    covers: ['C30-2'],
    hands: { red: ['Vibrant Dynasty'] },
    world: { options: { maxEmpires: 1 } },
    script: [
      play('In this game a player may have one empire. Red plays the card on itself.', event('red', 'Vibrant Dynasty', 'p1')),
      play('That is all it plays.', passWindow('red')),
      refuse('Its extra marker can’t be Start empire.', placeMarkers('red', { red: 'production' }, ['start']), /beyond your maximum/),
      play('Destiny is all right.', placeMarkers('red', { red: 'production' }, ['destiny']), loose('red', 1)),
    ],
  }),
  newTurn({
    id: 'C39-1a',
    title: 'Slept in: all with that marker',
    covers: ['C39-1', 'C39-3'],
    hands: { red: ['Slept in'] },
    script: [
      ...placing({ red: 'civilise', blue: 'production', green: 'production' }),
      play('Red plays it on Blue’s marker. It is Production: Blue passes, and so does Green, whose marker is the same.', onMarker('red', 'Slept in', 'blue'), passing('blue', 'green')),
      play('Nobody has anything more to play. Nothing is produced, and Civilise comes at once.', passWindow('red'), nextIs('civilise')),
      play('Red’s own marker is another: it acts.', flip('red', 'civilise'), acting('red', 'civilise')),
    ],
  }),
  newTurn({
    id: 'C39-2a',
    title: 'Slept in: every Wild card',
    covers: ['C39-2'],
    hands: { red: ['Slept in'] },
    script: [
      ...placing({ red: 'production', blue: 'wild', green: 'wild' }),
      play('Blue’s marker is a Wild card. Blue and Green both pass.', onMarker('red', 'Slept in', 'blue'), passing('blue', 'green')),
    ],
  }),
  newTurn({
    id: 'C71-1a',
    title: 'Time Wrinkle: once more, after everybody',
    covers: ['C71-1'],
    hands: { red: ['Time Wrinkle'] },
    script: [
      ...placing({ red: 'civilise', blue: 'civilise', green: 'production' }),
      play('Red plays it on its own marker, Civilise. Blue has the same.', onMarker('red', 'Time Wrinkle', 'red')),
      play('That is all.', passWindow('red')),
      play('Green produces,', flip('green', 'production')),
      play('and is done.', endAction('green')),
      play('Blue is First player. It civilises,', flip('blue', 'civilise')),
      play('and is done.', endAction('blue')),
      play('Red civilises,', flip('red', 'civilise')),
      play('and is done. Now both may once more.', endAction('red'), nextIs('civilise')),
      play('Blue civilises again,', flip('blue', 'civilise'), acting('blue', 'civilise')),
      play('and is done.', endAction('blue')),
      play('So does Red,', flip('red', 'civilise'), acting('red', 'civilise')),
      play('and that is the turn: there is no third time.', endAction('red'), check('The next turn begins', nextTurn)),
    ],
  }),
  newTurn({
    id: 'C131-1a',
    title: 'Bribed Minister: Blue thinks again',
    covers: ['C131-1'],
    hands: { red: ['Bribed Minister'] },
    script: [
      ...placing({ red: 'civilise', blue: 'destiny', green: 'production' }),
      play('Red plays it on Blue, who sees Green’s markers.', event('red', 'Bribed Minister', 'p2', 'p3')),
      play('That is all. Blue may place its markers again.', passWindow('red'), waitsFor('blue')),
      play('It chooses Production instead of Destiny.', placeMarkers('blue', { blue: 'production' }), check('Blue has one marker, Production', (s) => s.game.markers.filter((m) => m.owner === 'p2').map((m) => m.face), ['production']), nextIs('production')),
    ],
  }),
]

// ------------------------------------------------------------ at Harvest, cards of the markers' moment

/** Red with a card that pays 2 for the most cities, and its homeland: 3 in all. Blue, whose card pays 1 for the most, is second with 2 to Red's 3, and has lost its homeland. */
const rich: Partial<WorldSpec> = {
  red: { areas: ['rome'], card: 57, cities: { rome: 3 } },
  blue: { areas: ['greece'], card: 60, cities: { greece: 2 } },
  edit: (g) => { g.empires.red.homeland = 'rome' },
}
/** Everybody passes on to the end of this turn. */
const toHarvest = (say: string, ...checks: Check[]) => until(say, (s) => s.game.turn === 5, ...checks)

const pacts: EffectCase[] = [
  newTurn({
    id: 'C5-1a',
    title: 'Bless the meek: only from those who do better',
    covers: ['C5-1', 'C5-2'],
    hands: { red: ['Bless the meek'] },
    world: rich,
    script: [
      ...placing({ red: 'civilise', blue: 'civilise', green: 'civilise' }),
      play('Red plays it on Green’s player.', event('red', 'Bless the meek', 'p3')),
      toHarvest('At Harvest Red takes 3, Green 0 and Blue loses 1. Red gives Green 1, and Blue nothing.', harvested('red', 'Bless the meek', -1), harvested('blue', 'Bless the meek', 0), harvested('green', 'Bless the meek', 1)),
    ],
  }),
  newTurn({
    id: 'C49-1a',
    title: 'Side Kick: each takes the other’s',
    covers: ['C49-1'],
    hands: { red: ['Side Kick'] },
    world: rich,
    script: [
      ...placing({ red: 'civilise', blue: 'civilise', green: 'civilise' }),
      play('Red plays it on Blue and Green.', event('red', 'Side Kick', 'blue', 'green')),
      toHarvest('At Harvest Blue would lose 1 and Green have 0: Blue has 0, and Green loses 1.', harvested('blue', 'Side Kick', 1), harvested('green', 'Side Kick', -1), harvested('red', 'Side Kick', 0)),
    ],
  }),
  newTurn({
    id: 'C121-1a',
    title: 'Partner in Crime: half of the other’s as well',
    covers: ['C121-1', 'C121-2'],
    hands: { red: ['Partner in Crime'] },
    world: rich,
    script: [
      ...placing({ red: 'civilise', blue: 'civilise', green: 'civilise' }),
      refuse('An empire can’t be its own partner.', event('red', 'Partner in Crime', 'red', 'red'), /./),
      play('Red and Green are partners.', event('red', 'Partner in Crime', 'green', 'red')),
      toHarvest('Red takes 3 and Green 0. Green gets half of 3, rounded up, as well; half of nothing is nothing for Red.', harvested('green', 'Partner in Crime', 2), harvested('red', 'Partner in Crime', 0), harvested('red', 'cities', 2)),
    ],
  }),
]

// ------------------------------------------------------------ as an action ends

interface Acting {
  id: string
  title: string
  covers: string[]
  hand: (string | number)[]
  hands?: WorldSpec['hands']
  world?: Partial<WorldSpec>
  action?: 'civilise' | 'production' | 'destiny'
  script: ScriptStep[]
}
const action = (o: Acting): EffectCase => ({
  id: o.id,
  title: o.title,
  covers: o.covers,
  start: () => world({ red: { areas: ['rome'] }, blue: { areas: ['greece'] }, ...o.world, markers: o.world?.markers ?? [['red', o.action ?? 'civilise'], ['green', 'discard']], hands: { ...o.hands, red: o.hand } }),
  script: [play({ civilise: 'Red civilises.', production: 'Red produces.', destiny: 'Red turns to Destiny.' }[o.action ?? 'civilise'], flip('red', o.action ?? 'civilise')), ...o.script],
})
const fighter: EmpireSpec = { areas: ['gaul', 'burgundy'], units: { gaul: [['sword', 3]] } }

const ends: EffectCase[] = [
  action({
    id: 'C13-1a',
    title: 'Rare Conjunction: the same again, once',
    covers: ['C13-1', 'C13-2'],
    action: 'production',
    hand: ['Rare Conjunction'],
    script: [
      play('It is done.', endAction('red'), mayPlay('red')),
      play('Red plays the card on itself.', event('red', 'Rare Conjunction', 'red')),
      play('It produces a second time: another income, and its units paid again.', passWindow('red'), acting('red', 'production'), check('It has its income a second time', (now, before) => now.game.empires.red.money > before.game.empires.red.money)),
      play('That was all: there is no third.', endAction('red'), nextIs('discard')),
    ],
  }),
  action({
    id: 'C50-1a',
    title: 'Vitesse!: another action at once',
    covers: ['C50-1', 'C50-2'],
    hand: ['Vitesse!'],
    script: [
      play('It is done.', endAction('red'), mayPlay('red')),
      refuse('It has just civilised: not that again.', event('red', 'Vitesse!', 'red', 'civilise'), /choose Production/),
      play('Production.', event('red', 'Vitesse!', 'red', 'production')),
      play('It produces at once.', passWindow('red'), acting('red', 'production')),
      play('Then its go is over.', endAction('red'), nextIs('discard')),
    ],
  }),
  action({
    id: 'C43-1a',
    title: 'Nine Lives: another card',
    covers: ['C43-1', 'C43-4'],
    action: 'destiny',
    hand: ['Nine Lives'],
    world: { deck: [3] },
    script: [
      refuse('Blue hasn’t drawn a card this turn.', event('red', 'Nine Lives', 'p2'), /drawn this turn/),
      play('Red draws 5 cards: its hand is full.', by('red', { type: 'DESTINY', discard: [] }), handOf('red', 6)),
      play('It throws the last of them back and draws another.', event('red', 'Nine Lives', 'p1'), handOf('red', 5), check('The card thrown back is on the discard pile, another in hand', (now, before) => {
        const [had, has] = [before, now].map((s) => s.game.drawn!.cardId)
        return had !== has && now.game.discard.includes(had) && now.game.players.p1.hand.includes(has)
      })),
    ],
  }),
  action({
    id: 'C43-2a',
    title: 'Nine Lives: Blue throws its card back',
    covers: ['C43-2'],
    action: 'destiny',
    hand: [],
    hands: { blue: ['Nine Lives'] },
    world: { deck: [3] },
    script: [
      play('Red draws 6 cards, and that is its Destiny.', by('red', { type: 'DESTINY', discard: [] }), handOf('red', 6), mayPlay('blue')),
      play('Blue plays the card on Red: Red’s player decides.', event('blue', 'Nine Lives', 'p1'), waitsFor('red')),
      play('Red throws the last card it drew back for another.', by('red', { type: 'NINE_LIVES', redraw: true }), handOf('red', 6), check('Red holds another card instead', (now, before) => now.game.players.p1.hand.at(-1) !== before.game.players.p1.hand.at(-1) && now.game.discard.includes(before.game.players.p1.hand.at(-1)!))),
    ],
  }),
  action({
    id: 'C43-3a',
    title: 'Nine Lives: Red keeps its card',
    covers: ['C43-3'],
    action: 'destiny',
    hand: [],
    hands: { blue: ['Nine Lives'] },
    world: { deck: [3] },
    script: [
      play('Red draws 6 cards, and that is its Destiny.', by('red', { type: 'DESTINY', discard: [] }), mayPlay('blue')),
      play('Blue plays the card on Red.', event('blue', 'Nine Lives', 'p1')),
      play('Red likes the cards it has.', by('red', { type: 'NINE_LIVES', redraw: false }), check('Red holds the same cards', (now, before) => now.game.players.p1.hand.join() === before.game.players.p1.hand.join())),
    ],
  }),
]

const cures: EffectCase[] = [
  {
    id: 'C87-1a',
    title: 'Miracle Cure: the leader lives, where it was',
    covers: ['C87-1'],
    start: () => world({ red: { areas: ['rome'] }, blue: { areas: ['greece', 'epirus'], leaders: { greece: ['tactician'] } }, markers: [['red', 'civilise'], ['green', 'discard']], deck: [2, 6], hands: { red: ['Open window?'], blue: ['Miracle Cure'] } }),
    script: [
      play('Red civilises.', flip('red', 'civilise')),
      play('It hires an assassin.', event('red', 'Open window?')),
      lucky(1, play('Against Blue’s Tactician it picks a 6.', assassinate('red', 'blue-greece-tactician-0'), picked('assassin', 6))),
      lucky(251, play('It keeps it. Blue picks a 2.', assassinPick('red', true), picked('target', 2))),
      play('Blue keeps the 2: the Tactician dies.', assassinPick('blue', true), leadersAre('blue')),
      play('Red is done.', endAction('red'), mayPlay('blue')),
      refuse('Epirus isn’t where it was.', event('blue', 'Miracle Cure', 'blue', 'blue-greece-tactician-0@epirus'), /Miracle Cure: choose/),
      play('A miracle: the Tactician is in Greece still.', event('blue', 'Miracle Cure', 'blue', 'blue-greece-tactician-0@greece'), leaderAt('blue', 'Tactician', 'greece')),
    ],
  },
  {
    id: 'C87-2a',
    title: 'Miracle Cure: with another part of its people',
    covers: ['C87-2'],
    start: () => world({ red: fighter, blue: { areas: ['greece', 'normandy', 'crete'], units: { normandy: [['spear', 1]] }, leaders: { normandy: ['artist'] } }, markers: [['red', 'manoeuvre'], ['green', 'discard']], deck: [3], hands: { blue: ['Miracle Cure'] } }),
    script: [
      play('Red manoeuvres.', flip('red', 'manoeuvre')),
      play('Two Swords march into Normandy, where Blue has a Spear and an Artist.', march('red', 'gaul', ['normandy'], { count: 2 })),
      play('The battle begins.', endMovement('red')),
      until('Normandy falls, and the Artist with it.', (s) => s.game.window?.moment === 'actionEnd' || s.game.window?.moment === 'conflict' && !Object.keys(s.game.leaders).length, leadersAre('blue')),
      refuse('Blue has no units left in Normandy.', event('blue', 'Miracle Cure', 'blue', 'blue-normandy-artist-0@normandy'), /Miracle Cure: choose/),
      play('Blue finds it a new home in Crete.', event('blue', 'Miracle Cure', 'blue', 'blue-normandy-artist-0@crete'), leaderAt('blue', 'Artist', 'crete')),
    ],
  },
  action({
    id: 'C87-3a',
    title: 'Miracle Cure: nobody to cure',
    covers: ['C87-3'],
    hand: ['Miracle Cure'],
    world: { red: { areas: ['rome'], leaders: { rome: ['artist'] } } },
    script: [refuse('Red’s Artist is alive and well.', event('red', 'Miracle Cure', 'red', 'red-rome-artist-0@rome'), /removed this turn/)],
  }),
]

// ------------------------------------------------------------ at any time

const anytime: EffectCase[] = [
  action({
    id: 'C164-1a',
    title: 'Eavesdropper: an empire overheard',
    covers: ['C164-1', 'C164-2'],
    hand: ['Eavesdropper'],
    hands: { blue: ['Fire'] },
    script: [
      refuse('Red’s own empire has no secrets for it.', event('red', 'Eavesdropper', 'red'), /another player/),
      play('Red listens in on Blue. Its player sees Blue’s cards in the list they choose from; the units lie open in a hotseat game.', event('red', 'Eavesdropper', 'blue', 'seen'), told('Red’s player listened in on Blue', /listens in on the Blue/), inHand('blue', 'Fire'), discarded('Eavesdropper')),
    ],
  }),
  action({
    id: 'C161-1a',
    title: 'Golden Age: four leaders in one',
    covers: ['C161-1', 'C161-2', 'C161-3'],
    hand: ['Golden Age', 'Infiltration'],
    world: { red: { areas: ['rome', 'apulia'] }, blue: { areas: ['greece', 'epirus'], disordered: ['epirus'] }, green: { areas: ['honshu'], card: 161 } },
    script: [
      refuse('Blue has an area in disorder.', event('red', 'Golden Age', 'greece'), /have disorder/),
      refuse('It isn’t for the sea.', event('red', 'Golden Age', 'tyrrhenianSea'), /land area/),
      play('Red puts it in Rome.', event('red', 'Golden Age', 'rome'), check('The marker is in Rome', (s) => s.game.goldenAge?.area, 'rome')),
      refuse('Green’s card has the event too, but there is only one marker.', event('red', 'Infiltration', 'apulia', 'green'), /already on the map/),
      play('As a Builder it raises the city of Rome, though Red has no leader there.', by('red', { type: 'BUILDER', what: 'city', area: 'rome' }), cityIs('rome', 3)),
    ],
  }),
  {
    id: 'C161-4a',
    title: 'Golden Age: over with the turn',
    covers: ['C161-4'],
    start: () => world({ red: { areas: ['rome'], level: 18 }, blue: { areas: ['greece'] }, markers: [['red', 'civilise']], hands: { red: ['Golden Age'] } }),
    script: [
      play('Red civilises.', flip('red', 'civilise')),
      play('A Golden Age in Rome.', event('red', 'Golden Age', 'rome')),
      play('Red is done, and the turn is over. The Scientist of the Golden Age brings Red on in the Dark age at level 19.', endAction('red'), check('The marker is gone', (s) => s.game.goldenAge?.turn === s.game.turn, false)),
    ],
  },
  {
    id: 'C161-5a',
    title: 'Golden Age: over with the area',
    covers: ['C161-5'],
    start: () => world({ red: fighter, blue: { areas: ['greece', 'normandy'], units: { normandy: [['spear', 1]] } }, markers: [['red', 'manoeuvre'], ['green', 'discard']], deck: [3], hands: { blue: ['Golden Age'] } }),
    script: [
      play('Red manoeuvres.', flip('red', 'manoeuvre'), mayPlay('blue')),
      play('Blue has a Golden Age in Normandy.', event('blue', 'Golden Age', 'normandy'), check('The marker is there', (s) => s.game.goldenAge?.area, 'normandy')),
      play('That is all it plays.', passWindow('blue')),
      play('Two Swords march in.', march('red', 'gaul', ['normandy'], { count: 2 })),
      play('The battle begins.', endMovement('red')),
      until('Normandy is Red’s, and the Golden Age is over.', (s) => s.game.step.kind === 'flip', check('Red holds Normandy', (s) => s.game.areas.normandy.heldBy, 'red'), check('The marker is gone', (s) => s.game.goldenAge ?? null, null)),
    ],
  },
  action({
    id: 'C92-1a',
    title: 'Vizier: the top of the pile',
    covers: ['C92-1', 'C92-3'],
    hand: ['Vizier', 'Land Reforms'],
    world: { edit: (g) => { g.discard = [] } },
    script: [
      refuse('The pile is empty.', event('red', 'Vizier'), /pile is empty/),
      play('Red throws away Land Reforms by playing it.', event('red', 'Land Reforms', 'red', 'disorder')),
      play('The Vizier brings it back.', event('red', 'Vizier'), inHand('red', 'Land Reforms'), discarded('Vizier')),
    ],
  }),
  action({
    id: 'C92-2a',
    title: 'Vizier: not a second one at once',
    covers: ['C92-2'],
    hand: [92],
    world: { edit: (g) => { g.discard = [1100, 1143] } },
    script: [
      play('The other Vizier is on top of the pile. Red’s player takes it.', event('red', 92), inHand('red', 143)),
      refuse('It can’t be played in the same action.', event('red', 143), /./),
    ],
  }),
  action({
    id: 'C104-1a',
    title: 'Infiltration: Blue’s own card',
    covers: ['C104-1', 'C104-2', 'C104-3'],
    hand: ['Infiltration'],
    world: { red: { areas: ['rome'] }, blue: { areas: ['greece', 'egypt'], units: { egypt: [['spear', 3]] }, card: 63 }, green: { areas: ['honshu'], card: 100 }, deck: [4] },
    script: [
      refuse('Green’s card has Drought, an event for Production: not now.', event('red', 'Infiltration', 'red', 'green'), /Infiltration: choose/),
      play('Blue’s card has Flood. Red floods Egypt.', event('red', 'Infiltration', 'egypt', 'blue'), check('Blue still has its card', (s) => s.game.empires.blue.cardId, 1063), check('It isn’t on the discard pile', (s) => s.game.discard.includes(1063), false), discarded('Infiltration')),
    ],
  }),
  action({
    id: 'C104-4a',
    title: 'Infiltration: Blue’s Vizier',
    covers: ['C104-4', 'C104-5', 'C104-2'],
    hand: ['Infiltration', 'Land Reforms'],
    world: { blue: { areas: ['greece'], card: 92 }, edit: (g) => { g.discard = [] } },
    script: [
      refuse('The pile is empty.', event('red', 'Infiltration', undefined, 'blue'), /pile is empty/),
      play('Red throws away Land Reforms by playing it.', event('red', 'Land Reforms', 'red', 'disorder')),
      play('Blue’s Vizier brings it back for Red.', event('red', 'Infiltration', undefined, 'blue'), inHand('red', 'Land Reforms'), check('Blue still has its card', (s) => s.game.empires.blue.cardId, 1092), discarded('Infiltration')),
    ],
  }),
]

// ------------------------------------------------------------ Free progress

/** Red ends the last action of the turn, and its player is asked for a card of Free progress. */
const progress = (o: Acting): EffectCase => action({ ...o, world: { ...o.world, markers: o.world?.markers ?? [['red', 'civilise']] }, script: [play('It is done, and Free progress comes.', endAction('red'), mayPlay('red')), ...o.script] })

const free: EffectCase[] = [
  progress({
    id: 'C54-1a',
    title: 'Rip Van Winkle: a turn asleep',
    covers: ['C54-1'],
    hand: ['Rip Van Winkle'],
    script: [
      play('Red plays it.', event('red', 'Rip Van Winkle')),
      play('Nobody advances.', passWindow('red'), levelIs('red', 16), levelIs('blue', 16), levelIs('green', 16)),
    ],
  }),
  progress({
    id: 'C51-1a',
    title: 'Eureka!: on in a Dark age',
    covers: ['C51-1', 'C51-3'],
    hand: ['Eureka!'],
    world: { red: { areas: ['rome'], level: 19 }, blue: { areas: ['greece'], level: 19 }, green: { areas: ['honshu'], level: 16 } },
    script: [
      play('Red and Blue are at 19, a Dark age. Red plays it on itself.', event('red', 'Eureka!', 'red')),
      play('Red goes on to 20. Blue stays where it is.', passWindow('red'), levelIs('red', 20), levelIs('blue', 19)),
    ],
  }),
  {
    id: 'C51-2a',
    title: 'Eureka!: a Wild card doesn’t matter',
    covers: ['C51-2'],
    start: () => world({ red: { areas: ['rome'] }, blue: { areas: ['greece'] }, markers: [['red', 'wild'], ['blue', 'wild']], hands: { red: ['Eureka!'] }, edit: (g) => { g.step = { kind: 'flip', action: 'civilise', player: 'p1', passed: [] } } }),
    script: [
      play('Red uses its Wild card to civilise.', flip('red', 'civilise')),
      play('It is done.', endAction('red')),
      play('So does Blue,', flip('blue', 'civilise')),
      play('and is done.', endAction('blue'), mayPlay('red')),
      play('Eureka!', event('red', 'Eureka!', 'red')),
      play('Red advances all the same, and Blue doesn’t.', passWindow('red'), levelIs('red', 17), levelIs('blue', 16)),
    ],
  },
  progress({
    id: 'C139-1a',
    title: 'Enlightenment: no Dark ages',
    covers: ['C139-1'],
    hand: ['Enlightenment'],
    world: { red: { areas: ['rome'], level: 19 }, blue: { areas: ['greece'], level: 21 }, green: { areas: ['honshu'], level: 16 } },
    script: [
      play('Red is at 19 and Blue at 21, both Dark ages.', event('red', 'Enlightenment')),
      play('All three advance.', passWindow('red'), levelIs('red', 20), levelIs('blue', 22), levelIs('green', 17)),
    ],
  }),
  progress({
    id: 'C142-1a',
    title: 'Fundamentalism: Dark ages for all',
    covers: ['C142-1'],
    hand: ['Fundamentalism'],
    script: [
      play('Nobody is in a Dark age. Red plays it.', event('red', 'Fundamentalism')),
      play('Nobody advances.', passWindow('red'), levelIs('red', 16), levelIs('blue', 16), levelIs('green', 16)),
    ],
  }),
]

// ------------------------------------------------------------ Harvest

const total = (seat: Seat, n: number): Check => check(`The Harvest brings ${Name(seat)} ${n}`, (s) => ((s.game.chronicle.findLast((x) => x.kind === 'harvest')?.data?.perPlayer ?? {}) as Record<string, number>)[player(seat)], n)

/** Red ends the last action of the turn; Harvest comes, and its player plays these cards. */
const harvest = (o: { id: string; title: string; covers: string[]; cards: [name: string, target?: string][]; say: string; world?: Partial<WorldSpec>; checks: Check[] }): EffectCase =>
  action({
    id: o.id,
    title: o.title,
    covers: o.covers,
    hand: o.cards.map(([name]) => name),
    world: { ...rich, ...o.world, markers: [['red', 'civilise']] },
    script: [
      play('It is done, and Harvest comes. Red’s card pays 2 for the most cities, and it has its homeland: 3. Blue’s pays 1 for the most, and it is second; it has lost its homeland: −1.', endAction('red'), mayPlay('red')),
      ...o.cards.map(([name, target]) => play(`Red plays ${name}${target ? ` on ${Name(target)}` : ''}.`, event('red', name, target))),
      until(o.say, nextTurn, ...o.checks),
    ],
  })

const harvests: EffectCase[] = [
  harvest({ id: 'C12-1a', title: 'Glory? Humbug!: nobody gains or loses', covers: ['C12-1', 'C12-2'], cards: [['Glory? Humbug!']], say: 'Red doesn’t get its 3, and Blue doesn’t lose 1.', checks: [gainsGlory('red', 0), gainsGlory('blue', 0), total('red', 0), total('blue', 0)] }),
  harvest({ id: 'C29-1a', title: 'Glorious Glory!: double, for better and worse', covers: ['C29-1', 'C29-2'], cards: [['Glorious Glory!']], say: 'Red takes 6, and Blue loses 2.', checks: [gainsGlory('red', 6), gainsGlory('blue', -2)] }),
  harvest({ id: 'C32-1a', title: 'La Gloire pour moi!: one empire’s doubled', covers: ['C32-1', 'C32-3'], cards: [['La Gloire pour moi!', 'red']], say: 'Red takes 6. Blue loses 1, as it would have.', checks: [gainsGlory('red', 6), gainsGlory('blue', -1)] }),
  harvest({ id: 'C32-2a', title: 'La Gloire pour moi! and Glorious Glory!', covers: ['C32-2'], cards: [['La Gloire pour moi!', 'red'], ['Glorious Glory!']], say: 'Red takes 3 times its 3: 9. Blue’s loss is doubled.', checks: [gainsGlory('red', 9), gainsGlory('blue', -2)] }),
  harvest({ id: 'C33-1a', title: 'Glory Plus: one place more', covers: ['C33-1', 'C33-2'], cards: [['Glory Plus']], say: 'Cities pay Red 3 and Blue, second, 1. A homeland is worth 1 still.', checks: [harvested('red', 'cities', 3), harvested('blue', 'cities', 1), harvested('red', 'homeland', 1), harvested('blue', 'homeland', -1)] }),
  harvest({ id: 'C134-1a', title: 'Glory Wilt: one less, never below 0', covers: ['C134-1', 'C134-2', 'C134-3'], world: { blue: { areas: ['greece'], card: 60, cities: { greece: 4 } } }, cards: [['Glory Wilt']], say: 'With 4 Blue has the most cities here. Its category of 1 pays nothing instead, and Red’s of 2, where it is second, nothing as well. Homelands count as ever.', checks: [harvested('red', 'cities', 0), harvested('blue', 'cities', 0), harvested('red', 'homeland', 1), harvested('blue', 'homeland', -1)] }),
  harvest({ id: 'C134-1b', title: 'Glory Wilt: 1 instead of 2', covers: ['C134-1'], cards: [['Glory Wilt']], say: 'Red has the most cities: 1 instead of 2.', checks: [harvested('red', 'cities', 1)] }),
  harvest({ id: 'C105-1a', title: 'Glory?: half of it', covers: ['C105-1'], cards: [['Glory?']], say: 'Half of 3, rounded up, is 2 for Red.', checks: [gainsGlory('red', 2)] }),
  {
    id: 'C127-1a',
    title: 'Bargain Glory: at half price',
    covers: ['C127-1', 'C127-2'],
    start: () => world({ red: { areas: ['rome'], money: 60 }, blue: { areas: ['greece'], money: 60 }, markers: [['red', 'civilise']], hands: { red: ['Bargain Glory'] } }),
    script: [
      play('Red civilises.', flip('red', 'civilise')),
      play('It is done, and Harvest comes.', endAction('red'), mayPlay('red')),
      play('Red plays Bargain Glory on itself.', event('red', 'Bargain Glory', 'red')),
      play('Red buys first.', passWindow('red'), waitsFor('red')),
      refuse('With 60 money it can’t buy 3.', by('red', { type: 'BUY_GLORY', purchases: { red: 3 } }), /./),
      play('It buys 2 for 50.', by('red', { type: 'BUY_GLORY', purchases: { red: 2 } }), gainsMoney('red', -50), waitsFor('blue')),
      refuse('Blue pays the full price: 2 are too many.', by('blue', { type: 'BUY_GLORY', purchases: { blue: 2 } }), /./),
      play('One costs it 50.', by('blue', { type: 'BUY_GLORY', purchases: { blue: 1 } }), moneyIs('blue', 10)),
    ],
  },
  harvest({ id: 'C135-1a', title: 'Ride to Glory: every category doubled', covers: ['C135-1'], cards: [['Ride to Glory']], say: 'Red takes 6. Blue loses 2.', checks: [gainsGlory('red', 6), gainsGlory('blue', -2)] }),
]

// ------------------------------------------------------------ immediate glory

/** Red plays these cards in its Production; later in the turn it plays Just rule, which brings 1 glory at once. */
const immediate = (o: { id: string; title: string; covers: string[]; cards: [name: string, target?: string][]; say: string; glory: number; after?: ScriptStep[] }): EffectCase => ({
  id: o.id,
  title: o.title,
  covers: o.covers,
  start: () => world({ ...rich, blue: rich.blue!, red: { ...rich.red!, leaders: { rome: ['tactician'] } }, markers: [['red', 'production'], ['red', 'civilise']], hands: { red: [...o.cards.map(([name]) => name), 'justRule'] } }),
  script: [
    play('Red produces.', flip('red', 'production')),
    ...o.cards.map(([name, target]) => play(`It plays ${name}${target ? ` on ${Name(target)}` : ''}.`, event('red', name, target))),
    play('It is done.', endAction('red')),
    play('Later in the turn it civilises.', flip('red', 'civilise')),
    play(o.say, playArtefact('red', 'justRule'), gainsGlory('red', o.glory)),
    ...(o.after ?? []),
  ],
})
const instant: EffectCase[] = [
  immediate({ id: 'C135-2a', title: 'Ride to Glory: immediate glory', covers: ['C135-2'], cards: [['Ride to Glory']], say: 'Just rule brings 2 glory at once instead of 1.', glory: 2 }),
  immediate({
    id: 'C136-1a', title: 'Glory Now!: twice at once, the Harvest as ever', covers: ['C136-1', 'C136-3'], cards: [['Glory Now!', 'red']], say: 'Just rule brings 2 glory at once instead of 1.', glory: 2,
    after: [play('At Harvest its card pays 2 for cities and 1 for artefacts, and there is its homeland: 4, not doubled.', endAction('red'), gainsGlory('red', 4))],
  }),
  immediate({ id: 'C136-2a', title: 'Glory Now! and Ride to Glory', covers: ['C136-2'], cards: [['Glory Now!', 'red'], ['Ride to Glory']], say: 'Just rule brings 3 glory at once.', glory: 3 }),
]

export const cases: EffectCase[] = [...markers, ...pacts, ...ends, ...cures, ...anytime, ...free, ...harvests, ...instant]
