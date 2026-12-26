// Artefacts that govern a whole empire or trouble it: Just rule, Concentrated
// ownership, Heresy, Religious strife, Revolution, the World war and the
// United Nations.

import { answer, asks, battleOver, build, by, cardId, check, disordered, endAction, endMovement, flip, gainsGlory, gainsLevels, gainsMoney, has, hasNot, holds, march, nextTurn, play, playArtefact, putUp, refuse, tradeWith, unitsIn, until, waitsFor, world, type EffectCase, type EmpireSpec, type Move, type Seat } from '../kit.ts'
import { traded } from './reach.cases.ts'

/** The neighbour's Christians put an area into disorder: the simplest way to trouble one. */
const spark = (seat: Seat, area: string) => by(seat, { type: 'PRE_ACTION', power: 'christianityDisorder', area })
const event = (seat: Seat, card: string, on: Seat) => by(seat, { type: 'PLAY_EVENT', cardId: cardId(card), target: on })
const fort = (seat: Seat, area: string) => by(seat, { type: 'BUILD_FORT', area })
const adopt = (seat: Seat, artefact: string, from: Seat) => by(seat, { type: 'ADOPT', artefact, fromEmpireId: from })
const propose = (seat: Seat, proposal: Partial<Record<Seat, number>>) => by(seat, { type: 'HERESY_PROPOSE', removeWithLeader: false, proposal: proposal as Record<string, number> })
const votes = (seat: Seat, yes: boolean): Move => by(seat, (s) => ({ type: 'HERESY_VOTE', prompt: s.game.step.kind === 'heresyVote' ? s.game.step.prompt : -1, yes }))
const toLose = (n: number) => check(`The card is a ${n}: ${n} levels to lose`, (s) => (s.game.step.kind === 'heresyVote' ? s.game.step.pick : null), n)
const inVote = check('The action has become a Vote', (s) => s.game.step.kind, 'heresyVote')
const worldWarOn = (yes: boolean) => check(yes ? 'The World war goes on' : 'There is no World war', (s) => s.game.worldWar !== null, yes)
const pass = (n: number, who = 'Red') => check(`${who} is in its movement number ${n}`, (s) => (s.game.step.kind === 'move' ? s.game.step.pass : null), n)
/** An empire enters its next age by free progress at the end of the turn. */
const nextAge = 'The turn is played out. Free progress takes Red from age 4 to age 5.'

const just = (o: { id: string; title: string; covers: string[]; card: number; falls: boolean }): EffectCase => ({
  id: o.id,
  title: o.title,
  covers: o.covers,
  start: () => world({ red: { areas: ['rome', 'apulia'], has: ['justRule'], leaders: { rome: ['artist', 'explorer'] } }, blue: { areas: ['sicily'], has: ['christianity'] }, markers: [['blue', 'civilise']], deck: [o.card] }),
  script: [
    play('Blue, a Christian empire, turns over its Civilise marker.', flip('blue', 'civilise')),
    play(`It sparks unrest in Red’s Apulia. Red has Just rule and 2 leaders, and the card picked is a ${o.card}.`, spark('blue', 'apulia'), o.falls ? disordered('apulia') : disordered()),
  ],
})

const barred = (id: string, card: string, blue: Partial<EmpireSpec> = {}): EffectCase => ({
  id,
  title: `Just rule keeps off ${card}`,
  covers: ['JUS-5'],
  start: () => world({ red: { areas: ['rome', 'apulia'], has: ['justRule'], leaders: { rome: ['artist'] }, cities: { rome: 3 } }, blue: { areas: ['sicily'], ...blue }, orange: { areas: ['cisalpine'], cities: { cisalpine: 3 } }, markers: [['blue', 'civilise']], hands: { blue: [card] } }),
  script: [
    play(`Blue civilises, with ${card} in hand.`, flip('blue', 'civilise')),
    refuse('It plays it on Red, who has Just rule.', event('blue', card, 'red'), /they have Just rule/),
  ],
})

/** Red goes Christian with a heresy on its card; Blue is Christian too. */
const heretics = (red: Partial<EmpireSpec> = {}, blue: Partial<EmpireSpec> = {}): { red: EmpireSpec; blue: EmpireSpec } => ({
  red: { areas: ['rome'], age: 4, has: ['christianity', 'heresy'], ...red },
  blue: { areas: ['egypt'], age: 4, has: ['christianity'], ...blue },
})

export const cases: EffectCase[] = [
  // ------------------------------------------------------------ Just rule
  just({ id: 'JUS-3a', title: 'Just rule spares an area', covers: ['JUS-3'], card: 2, falls: false }),
  just({ id: 'JUS-4a', title: 'Just rule doesn’t spare an area', covers: ['JUS-4'], card: 3, falls: true }),
  barred('JUS-5a', 'New Dynasty'),
  barred('JUS-5b', 'Uprising'),
  barred('JUS-5c', 'Urban Riots'),
  {
    id: 'JUS-5d',
    title: 'Just rule keeps off Corrupt Administration',
    covers: ['JUS-5'],
    start: () => world({ red: { areas: ['rome'], has: ['justRule'], leaders: { rome: ['artist'] } }, blue: { areas: ['sicily'] }, markers: [['red', 'destiny'], ['green', 'destiny']], hands: { blue: ['Corrupt Administration'] } }),
    script: [
      play('Red, who has Just rule, turns over its Destiny marker. Blue holds Corrupt Administration, which would have a player draw fewer cards.', flip('red', 'destiny'), waitsFor('blue')),
      refuse('Blue plays it on Red.', by('blue', { type: 'PLAY_EVENT', cardId: cardId('Corrupt Administration'), target: 'p1' }), /they have Just rule/),
    ],
  },
  {
    id: 'JUS-6a',
    title: 'Just rule goes with the last leader',
    covers: ['JUS-6'],
    start: () => world({ red: { areas: ['rome', 'apulia'], has: ['justRule'], leaders: { apulia: ['artist'] } }, blue: { areas: ['sicily'], units: { sicily: [['spear', 8]] } }, markers: [['blue', 'manoeuvre'], ['green', 'civilise']] }),
    script: [
      play('Blue manoeuvres.', flip('blue', 'manoeuvre')),
      play('Seven units attack Apulia, where Red’s only leader is.', march('blue', 'sicily', ['apulia'], { count: 7 })),
      play('Blue has finished moving.', endMovement('blue')),
      until('The battle is fought out.', battleOver, holds('blue', 'apulia'), hasNot('red', 'justRule')),
    ],
  },
  // ------------------------------------------------------------ Concentrated ownership
  {
    id: 'CON-1a',
    title: 'Concentrated ownership: every unit costs 1 more',
    covers: ['CON-1', 'CON-2'],
    start: () => world({ red: { areas: ['rome', 'apulia', 'cisalpine'], age: 3, has: ['concentratedOwnership'], money: 40 }, blue: { areas: ['greece'] }, markers: [['red', 'production']] }),
    script: [
      play('Red produces.', flip('red', 'production')),
      play('A Sword costs 3 instead of 2.', build('red', 'sword', 'rome'), gainsMoney('red', -3)),
      play('An Archer 4 instead of 3.', build('red', 'archer', 'apulia'), gainsMoney('red', -4)),
      play('A Galley 6 instead of 5.', build('red', 'galley', 'cisalpine'), gainsMoney('red', -6)),
      play('A fort is still 5.', fort('red', 'rome'), gainsMoney('red', -5)),
    ],
  },
  {
    id: 'CON-3a',
    title: 'Concentrated ownership ends with the age',
    covers: ['CON-3'],
    start: () => world({ red: { areas: ['rome'], level: 28, has: ['concentratedOwnership'] }, blue: { areas: ['greece'] }, markers: [['red', 'destiny']] }),
    script: [until(nextAge, nextTurn, hasNot('red', 'concentratedOwnership'))],
  },
  // ------------------------------------------------------------ Heresy
  {
    id: 'HER-2a',
    title: 'Heresy: the next action of the faith becomes a Vote, and it passes',
    covers: ['HER-2', 'HER-3', 'HER-5', 'HER-6'],
    start: () => world({ ...heretics(), green: { areas: ['honshu'], age: 4, has: ['buddhism'] }, markers: [['green', 'production'], ['blue', 'civilise'], ['green', 'civilise']], deck: [3] }),
    script: [
      play('Green, a Buddhist empire, produces as ever, though there is a heresy among the Christians.', flip('green', 'production'), check('Green produces', (s) => s.game.step.kind, 'build')),
      play('Green ends its Production.', endAction('green')),
      play('Blue, Christian like Red who has the heresy, turns over its Civilise marker.', flip('blue', 'civilise'), inVote, toLose(3)),
      refuse('Blue proposes that Red loses 2: not enough.', propose('blue', { red: 2 }), /exactly 3/),
      play('It proposes 1 for itself and 2 for Red. Both vote: Blue with 1 vote, Red with 2.', propose('blue', { blue: 1, red: 2 }), waitsFor('red', 'blue')),
      play('Blue votes against.', votes('blue', false)),
      play('Red votes in favour: 2 of 3, more than half.', votes('red', true), gainsLevels('red', -2), gainsLevels('blue', -1), hasNot('red', 'heresy')),
    ],
  },
  {
    id: 'HER-7a',
    title: 'Heresy: the vote fails',
    covers: ['HER-7'],
    start: () => world({ ...heretics(), markers: [['blue', 'production'], ['red', 'civilise']], deck: [4] }),
    script: [
      play('Blue, Christian like Red who has the heresy, turns over its Production marker.', flip('blue', 'production'), inVote, toLose(4)),
      play('It proposes 2 levels for each: 2 votes each.', propose('blue', { blue: 2, red: 2 })),
      play('Blue votes in favour.', votes('blue', true)),
      play('Red votes against. 2 of 4 isn’t more than half.', votes('red', false), gainsLevels('red', 0), gainsLevels('blue', 0), has('red', 'heresy')),
      play('So Red’s Civilise becomes a Vote as well.', flip('red', 'civilise'), inVote),
    ],
  },
  {
    id: 'HER-4a',
    title: 'Heresy: a Religious leader ends it',
    covers: ['HER-4'],
    start: () => world({ ...heretics({}, { leaders: { egypt: ['religious'] } }), markers: [['blue', 'production'], ['red', 'civilise']], deck: [4] }),
    script: [
      play('Blue, Christian like Red who has the heresy, turns over its Production marker.', flip('blue', 'production'), inVote),
      play('It has a Religious leader, who removes the heresy. The action is over.', by('blue', { type: 'HERESY_PROPOSE', removeWithLeader: true }), hasNot('red', 'heresy'), gainsLevels('red', 0), gainsLevels('blue', 0), check('It is time for the next action', (s) => s.game.step.kind, 'flip')),
    ],
  },
  {
    id: 'HER-4b',
    title: 'Heresy: nobody to end it without a Religious leader',
    covers: ['HER-4'],
    start: () => world({ ...heretics({ leaders: { rome: ['religious'] } }, { leaders: { egypt: ['artist'] } }), markers: [['blue', 'production']], deck: [4] }),
    script: [
      play('Blue, Christian like Red who has the heresy, turns over its Production marker.', flip('blue', 'production'), inVote),
      refuse('Its leader is an Artist. Red’s Religious leader doesn’t help Blue.', by('blue', { type: 'HERESY_PROPOSE', removeWithLeader: true }), /Religious leader/),
    ],
  },
  {
    id: 'HER-8a',
    title: 'Heresy on a 0',
    covers: ['HER-8'],
    start: () => world({ ...heretics(), markers: [['blue', 'production'], ['red', 'civilise']], deck: [0] }),
    script: [play('Blue, Christian like Red who has the heresy, turns over its Production marker. The card is a 0: the vote passes and the action is over.', flip('blue', 'production'), hasNot('red', 'heresy'), gainsLevels('red', 0), gainsLevels('blue', 0), check('It is time for the next action', (s) => s.game.step.kind, 'flip'))],
  },
  // ------------------------------------------------------------ Religious strife
  {
    id: 'STR-2a',
    title: 'Religious strife: no powers',
    covers: ['STR-2'],
    start: () => world({ red: { areas: ['rome', 'apulia'], has: ['christianity', 'religiousStrife'] }, blue: { areas: ['cisalpine'], has: ['christianity'] }, orange: { areas: ['sicily', 'gaul'] }, markers: [['red', 'civilise'], ['blue', 'civilise']] }),
    script: [
      play('Red, a Christian empire in Religious strife, turns over its Civilise marker. Orange is its neighbour, but it can’t use its power there: it civilises at once.', flip('red', 'civilise'), check('Red civilises', (s) => s.game.step.kind, 'civilise')),
      play('Red ends its Civilise.', endAction('red')),
      play('Blue, Christian without strife, may first use its power on Orange.', flip('blue', 'civilise'), check('Blue may use a power', (s) => s.game.step.kind, 'preAction')),
    ],
  },
  {
    id: 'STR-3a',
    title: 'Religious strife: still the penalties',
    covers: ['STR-3'],
    start: () => world({ red: { areas: ['rome', 'sicily'], has: ['christianity', 'religiousStrife'] }, blue: { areas: ['apulia'], units: { apulia: [['spear', 8]] } }, markers: [['blue', 'manoeuvre'], ['green', 'civilise']] }),
    script: [
      play('Blue manoeuvres.', flip('blue', 'manoeuvre')),
      play('Seven units attack Sicily, a fertile area of Red, a Christian empire in Religious strife.', march('blue', 'apulia', ['sicily'], { count: 7 })),
      play('Blue has finished moving.', endMovement('blue')),
      until('The battle is fought out. For losing fertile land Red’s capital falls into disorder.', battleOver, holds('blue', 'sicily'), check('Rome is in disorder', (s) => s.game.areas.rome.disordered)),
    ],
  },
  {
    id: 'STR-5a',
    title: 'Religious strife ends as a heresy is settled',
    covers: ['STR-5'],
    start: () => world({ ...heretics({}, { has: ['christianity', 'religiousStrife'] }), markers: [['red', 'production'], ['green', 'civilise']], deck: [1] }),
    script: [
      play('Red, who has a heresy, turns over its Production marker. Blue, of the same faith, is in Religious strife.', flip('red', 'production'), inVote, toLose(1)),
      play('Red proposes to lose the level itself.', propose('red', { red: 1 })),
      play('It votes in favour.', votes('red', true), gainsLevels('red', -1), hasNot('red', 'heresy'), hasNot('blue', 'religiousStrife')),
    ],
  },
  {
    id: 'STR-6a',
    title: 'Religious strife ends with the age',
    covers: ['STR-6'],
    start: () => world({ red: { areas: ['rome'], level: 28, has: ['christianity', 'religiousStrife'] }, blue: { areas: ['greece'] }, markers: [['red', 'destiny']] }),
    script: [until(nextAge, nextTurn, hasNot('red', 'religiousStrife'), has('red', 'christianity'))],
  },
  // ------------------------------------------------------------ Revolution
  {
    id: 'REV-5a',
    title: 'Revolution: cheap infantry, dear ships and aircraft',
    covers: ['REV-5', 'REV-6'],
    start: () => world({ red: { areas: ['rome', 'apulia', 'cisalpine', 'sicily'], level: 44, has: ['revolution'], money: 60 }, blue: { areas: ['greece'] }, markers: [['red', 'production']] }),
    script: [
      play('Red, in Revolution, produces.', flip('red', 'production')),
      play('Motorised infantry costs 1 instead of 2.', build('red', 'motorised', 'rome'), gainsMoney('red', -1)),
      play('A Battleship 6 instead of 5.', build('red', 'battleship', 'apulia'), gainsMoney('red', -6)),
      play('A Fighter 8 instead of 7.', build('red', 'fighter', 'cisalpine'), gainsMoney('red', -8)),
      play('A Tank costs 4, as ever.', build('red', 'tank', 'sicily'), gainsMoney('red', -4)),
    ],
  },
  {
    id: 'REV-5b',
    title: 'Revolution: infantry never for less than 1',
    covers: ['REV-5'],
    start: () => world({ red: { areas: ['rome'], age: 5, has: ['autocracy', 'revolution'] }, blue: { areas: ['greece'] }, markers: [['red', 'production']] }),
    script: [play('Red, an Autocracy in Revolution, produces. Each takes 1 off the 2 for infantry.', flip('red', 'production')), play('A Rifle costs 1, not 0.', build('red', 'rifle', 'rome'), gainsMoney('red', -1))],
  },
  {
    id: 'REV-7a',
    title: 'Revolution ends in Socialism',
    covers: ['REV-7'],
    start: () => world({ red: { areas: ['rome'], age: 6, has: ['renaissance', 'industrialRevolution', 'revolution'] }, blue: { areas: ['greece'], age: 6, has: ['socialism'] }, markers: [['red', 'civilise']] }),
    script: [play('Red, in Revolution, civilises.', flip('red', 'civilise')), play('It adopts Socialism from Blue.', adopt('red', 'socialism', 'blue'), has('red', 'socialism'), hasNot('red', 'revolution'))],
  },
  {
    id: 'REV-8a',
    title: 'Revolution ends in a religion',
    covers: ['REV-8'],
    start: () => world({ red: { areas: ['rome'], age: 4, has: ['revolution'] }, blue: { areas: ['greece'], age: 4, has: ['judaism'] }, markers: [['red', 'civilise']] }),
    script: [play('Red, in Revolution, civilises.', flip('red', 'civilise')), play('It adopts Judaism from Blue.', adopt('red', 'judaism', 'blue'), has('red', 'judaism'), hasNot('red', 'revolution'))],
  },
  {
    id: 'REV-9a',
    title: 'Revolution ends with the age',
    covers: ['REV-9'],
    start: () => world({ red: { areas: ['rome'], level: 28, has: ['revolution'] }, blue: { areas: ['greece'] }, markers: [['red', 'destiny']] }),
    script: [until(nextAge, nextTurn, hasNot('red', 'revolution'))],
  },
  // ------------------------------------------------------------ World war
  {
    id: 'WAR-3a',
    title: 'World war: units at half the total price, as many as you like',
    covers: ['WAR-3', 'WAR-4'],
    start: () => world({ red: { areas: ['rome'], level: 44, money: 40 }, blue: { areas: ['greece'], age: 7, has: ['worldWar'] }, markers: [['red', 'production']] }),
    script: [
      play('Red produces. There is a World war, which Blue brought on. Rome has a city of 1.', flip('red', 'production')),
      play('A Fighter costs 7, half of it 3½, rounded up: 4.', build('red', 'fighter', 'rome'), gainsMoney('red', -4)),
      play('With a second the total is 14, half of it 7: 3 more.', build('red', 'fighter', 'rome'), gainsMoney('red', -3)),
      play('Three Tanks are 12, half of it 6.', build('red', 'tank', 'rome', 3), gainsMoney('red', -6), unitsIn('red', 'rome', 6)),
      play('A fort isn’t a unit: 5.', fort('red', 'rome'), gainsMoney('red', -5)),
    ],
  },
  {
    id: 'WAR-5a',
    title: 'World war: move and fight twice, three times with a Strategist',
    covers: ['WAR-5', 'WAR-6'],
    start: () => world({ red: { areas: ['rome', 'greece'], age: 7, leaders: { rome: ['strategist'] }, units: { rome: [['motorised', 3]], greece: [['motorised', 3]] } }, blue: { areas: ['egypt'], age: 7, has: ['worldWar'] }, markers: [['red', 'manoeuvre'], ['green', 'civilise']] }),
    script: [
      play('Red manoeuvres during the World war.', flip('red', 'manoeuvre'), pass(1)),
      play('Two units go from Greece to Epirus.', march('red', 'greece', ['epirus'], { count: 2 }), unitsIn('red', 'epirus', 2)),
      play('Two units and the Strategist go from Rome to Cis-Alpine.', march('red', 'rome', ['cisalpine'], { count: 2, leaders: true }), unitsIn('red', 'cisalpine', 2)),
      play('Red has finished its first movement.', endMovement('red'), pass(2)),
      play('One of them moves again, to Illyria.', march('red', 'epirus', ['illyria'], { count: 1 }), unitsIn('red', 'illyria', 1)),
      play('Red has finished its second.', endMovement('red'), pass(3)),
      refuse('Illyria has no Strategist: its unit stays.', march('red', 'illyria', ['austria'], { count: 1 }), /Strategist/),
      play('One of the units in Cis-Alpine goes on to Gaul with the Strategist.', march('red', 'cisalpine', ['gaul'], { count: 1, leaders: true }), unitsIn('red', 'gaul', 1)),
    ],
  },
  {
    id: 'WAR-7a',
    title: 'World war: a trade wins 1 level at most, and ends it with a new age',
    covers: ['WAR-7', 'WAR-9', 'WAR-10'],
    start: () => world({ red: { areas: ['rome', 'cisalpine', 'apulia'], level: 34, has: ['renaissance', 'industrialRevolution', 'worldWar'] }, blue: { areas: ['epirus', 'sicily'], level: 35 }, markers: [['blue', 'trade'], ['green', 'civilise']], hands: { red: [153], blue: [156] } }),
    script: [
      play('Blue, on the last level of age 5, trades. Red brought on a World war in the same age.', flip('blue', 'trade'), worldWarOn(true)),
      play('With Red.', tradeWith('blue', 'red')),
      play('Blue puts up a card worth 5.', putUp('blue', cardId(156))),
      play('Red puts up a card worth 3.', putUp('red', cardId(153))),
      until('Blue wins the trade it started: 1 level instead of 2. That takes it to age 6 and ends the war. Red gains 1 glory for each of its two fertile areas; Blue, who ended it, nothing for Sicily.', traded, gainsLevels('blue', 1), worldWarOn(false), hasNot('red', 'worldWar'), gainsGlory('red', 2), gainsGlory('blue', 0)),
    ],
  },
  {
    id: 'WAR-8a',
    title: 'World war: no Free progress',
    covers: ['WAR-8'],
    start: () => world({ red: { areas: ['rome'], age: 7, has: ['worldWar'], leaders: { rome: ['scientist'] } }, blue: { areas: ['greece'], age: 6 }, markers: [['red', 'destiny']] }),
    script: [until('The turn is played out. Nobody progresses, not even Red with its Scientist.', nextTurn, gainsLevels('red', 0), gainsLevels('blue', 0), gainsLevels('green', 0), worldWarOn(true))],
  },
  // ------------------------------------------------------------ United Nations
  {
    id: 'UNO-1a',
    title: 'The United Nations: only during a World war',
    covers: ['UNO-1'],
    start: () => world({ red: { areas: ['rome'], age: 7 }, blue: { areas: ['egypt'], age: 7 }, markers: [['red', 'civilise']], hands: { red: ['unitedNations'] } }),
    script: [play('Red civilises, with the United Nations in hand. There is no World war.', flip('red', 'civilise'), worldWarOn(false)), refuse('Red tries to play them.', playArtefact('red', 'unitedNations'), /Only while there is a world war/)],
  },
  {
    id: 'UNO-2a',
    title: 'The United Nations end the World war',
    covers: ['UNO-2', 'UNO-3', 'WAR-10'],
    start: () => world({ red: { areas: ['rome', 'cisalpine', 'apulia'], age: 7 }, blue: { areas: ['carthage'], age: 7, has: ['worldWar'] }, green: { areas: ['epirus'], age: 7, has: ['industrialRevolution'] }, markers: [['red', 'civilise']], hands: { red: ['unitedNations', 'worldWar'] } }),
    script: [
      play('Red civilises, with the United Nations in hand. Blue brought on a World war.', flip('red', 'civilise'), worldWarOn(true)),
      play('Red plays them. The war is over: 1 glory for each fertile area, for everyone. Red gets 2, and 1 for the artefact; Blue 1.', playArtefact('red', 'unitedNations'), has('red', 'unitedNations'), worldWarOn(false), hasNot('blue', 'worldWar'), gainsGlory('red', 3), gainsGlory('blue', 1), gainsGlory('green', 0)),
      refuse('No new World war while they are in play.', playArtefact('red', 'worldWar', 'green'), /United Nations/),
    ],
  },
  ...(['accept', 'refuse'] as const).map((pick): EffectCase => ({
    id: pick === 'accept' ? 'UNO-4a' : 'UNO-6a',
    title: pick === 'accept' ? 'The United Nations send an army back' : 'An army ignores the United Nations',
    covers: pick === 'accept' ? ['UNO-4', 'UNO-5'] : ['UNO-4', 'UNO-6'],
    start: () => world({ red: { areas: ['rome'], age: 7, has: ['unitedNations'] }, blue: { areas: ['greece', 'epirus'], age: 7, units: { epirus: [['motorised', 5]] } }, green: { areas: ['dacia'], age: 7, units: { dacia: [['motorised', 3]] } }, markers: [['blue', 'manoeuvre'], ['green', 'civilise']] }),
    script: [
      play('Blue manoeuvres.', flip('blue', 'manoeuvre')),
      play('Four units go from Epirus into Green’s Dacia.', march('blue', 'epirus', ['dacia'], { count: 4 }), unitsIn('blue', 'dacia', 4)),
      play('Blue has finished moving. Red, who has the United Nations, is asked whether to call a vote.', endMovement('blue'), asks('censure'), waitsFor('red')),
      play('Red calls one. Its own vote is in favour.', answer('red', 'call'), waitsFor('green')),
      play('Green agrees, and that is everyone. Blue must answer.', answer('green', 'yes'), waitsFor('blue')),
      pick === 'accept'
        ? play('Blue accepts: its army goes back to Epirus.', answer('blue', 'accept'), unitsIn('blue', 'dacia', 0), unitsIn('blue', 'epirus', 5), gainsGlory('blue', 0))
        : play('Blue refuses. With fewer than 4 players that costs 2 glory for each of the 2 voters, and the battle begins.', answer('blue', 'refuse'), gainsGlory('blue', -4), check('A battle is on', (s) => s.game.step.kind, 'conflicts')),
    ],
  })),
  {
    id: 'UNO-6b',
    title: 'Ignoring the United Nations with 4 players',
    covers: ['UNO-6'],
    start: () => world({ red: { areas: ['rome'], age: 7, has: ['unitedNations'] }, blue: { areas: ['sicily'], age: 7, units: { sicily: [['motorised', 5]] } }, green: { areas: ['apulia'], age: 7, units: { apulia: [['motorised', 3]] } }, orange: { areas: ['egypt'], age: 7 }, markers: [['blue', 'manoeuvre'], ['green', 'civilise']] }),
    script: [
      play('Blue manoeuvres.', flip('blue', 'manoeuvre')),
      play('Four units attack Green’s Apulia.', march('blue', 'sicily', ['apulia'], { count: 4 })),
      play('Blue has finished moving.', endMovement('blue'), asks('censure')),
      play('Red calls a vote.', answer('red', 'call')),
      play('Green agrees.', answer('green', 'yes')),
      play('So does Orange.', answer('orange', 'yes'), waitsFor('blue')),
      play('Blue refuses: 1 glory for each of the 3 voters.', answer('blue', 'refuse'), gainsGlory('blue', -3)),
    ],
  },
  ...([
    ['UNO-7a', 'A vote of the United Nations fails', ['UNO-7'], 'call'],
    ['UNO-8a', 'The United Nations let it be', ['UNO-8'], 'let'],
  ] as const).map(([id, title, covers, pick]): EffectCase => ({
    id,
    title,
    covers: [...covers],
    start: () => world({ red: { areas: ['rome'], age: 7, has: ['unitedNations'] }, blue: { areas: ['sicily'], age: 7, units: { sicily: [['motorised', 5]] } }, green: { areas: ['egypt'], age: 7 }, orange: { areas: ['apulia'], age: 7, units: { apulia: [['motorised', 3]] } }, markers: [['blue', 'manoeuvre'], ['green', 'civilise']] }),
    script: [
      play('Blue manoeuvres.', flip('blue', 'manoeuvre')),
      play('Four units attack Orange’s Apulia.', march('blue', 'sicily', ['apulia'], { count: 4 })),
      play('Blue has finished moving.', endMovement('blue'), asks('censure')),
      ...(pick === 'call'
        ? [play('Red calls a vote.', answer('red', 'call'), waitsFor('green')), play('Green votes against, and one is enough. Red loses 1 glory and the battle begins.', answer('green', 'no'), gainsGlory('red', -1), gainsGlory('blue', 0), check('A battle is on', (s) => s.game.step.kind, 'conflicts'))]
        : [play('Red lets it be, and the battle begins.', answer('red', 'let'), gainsGlory('red', 0), gainsGlory('blue', 0), check('A battle is on', (s) => s.game.step.kind, 'conflicts'))]),
    ],
  })),
  {
    id: 'UNO-9a',
    title: 'The United Nations censure an Uprising',
    covers: ['UNO-9'],
    start: () => world({ red: { areas: ['rome'], age: 7, has: ['unitedNations'] }, blue: { areas: ['sicily'], age: 7 }, green: { areas: ['egypt'], age: 7 }, markers: [['blue', 'civilise']], hands: { blue: [45, 'Urban Riots'] } }),
    script: [
      play('Blue civilises, with Uprising and Urban Riots in hand.', flip('blue', 'civilise')),
      play('It plays Uprising on Green. Red, who has the United Nations, is asked whether to call a vote.', by('blue', { type: 'PLAY_EVENT', cardId: 1045, target: 'green' }), asks('censure'), waitsFor('red')),
      play('Red calls one.', answer('red', 'call')),
      play('Green agrees.', answer('green', 'yes')),
      play('Blue accepts: the card does nothing, and is gone.', answer('blue', 'accept'), disordered(), check('Blue’s player holds 1 card', (s) => s.game.players.p2.hand.length, 1), check('Uprising is discarded', (s) => s.game.discard.includes(1045))),
      refuse('Nor may it play Urban Riots in this action.', event('blue', 'Urban Riots', 'green'), /accepted the United Nations/),
    ],
  },
]
