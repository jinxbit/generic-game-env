// Answering an event: who is asked, in which order, what an answer does, and
// the cards that are nothing but answers (Bad Augury, Strange Omen, Blowback,
// Intervention). The cards that cancel one event by name are in cancels.cases.ts.

import { by, cardId, check, disordered, endAction, endMovement, flip, gainsGlory, gainsMoney, hasNot, look, play, playArtefact, refuse, unitsIn, waitsFor, world, type Check, type EffectCase, type ScriptStep, type Seat, type WorldSpec } from '../kit.ts'
import { discarded, event, inHand, mayAnswer, mayPlay, passWindow, react } from './parts.ts'
import type { ReactionPart } from '../../src/types.ts'

interface Spec {
  id: string
  title: string
  covers: string[]
  hands: WorldSpec['hands']
  world?: Partial<WorldSpec>
  action?: 'civilise' | 'production' | 'manoeuvre'
  script: ScriptStep[]
}
/** Red acts; Blue has forests in Germany and Normandy, and is Red's neighbour. Green is far away. */
const table = (o: Spec): EffectCase => ({
  id: o.id,
  title: o.title,
  covers: o.covers,
  start: () => world({ red: { areas: ['rome', 'england'] }, blue: { areas: ['greece', 'germany'] }, markers: [['red', o.action ?? 'civilise'], ['green', 'discard']], ...o.world, hands: o.hands }),
  script: [play({ civilise: 'Red civilises.', production: 'Red produces.', manoeuvre: 'Red manoeuvres.' }[o.action ?? 'civilise'], flip('red', o.action ?? 'civilise')), ...o.script],
})
const fire = (...checks: Check[]) => play('Red plays Fire on Germany, Blue’s forest.', event('red', 'Fire', 'germany'), ...checks)
const onMyTurn = (seat: Seat, card: string | number, part: ReactionPart) => by(seat, { type: 'ASK_REACTION', cardId: cardId(card), part, ask: 'myTurn' })
const burnt = disordered('germany')
const nothing = disordered()

export const cases: EffectCase[] = [
  // ------------------------------------------------------------ who is asked
  table({
    id: 'EQ-1a',
    title: 'Who may answer: the one it is played on',
    covers: ['EQ-1', 'EQ-3', 'EQ-4', 'EQ-13'],
    hands: { red: ['Fire', 15], blue: [35], green: [38] },
    world: { green: { areas: ['epirus'] } },
    script: [fire(mayAnswer('blue'), check('Red and Green hold a Bad Augury too', (s) => [s.game.players.p1.hand.includes(cardId(15)), s.game.players.p3.hand.includes(cardId(38))], [true, true]))],
  }),
  table({
    id: 'EQ-1b',
    title: 'Who may answer: the one acting',
    covers: ['EQ-1'],
    action: 'production',
    hands: { red: [15], blue: ['Drought'] },
    script: [play('Blue plays Drought on Red, whose Production it is.', event('blue', 'Drought', 'red'), mayAnswer('red'))],
  }),
  table({
    id: 'EQ-2a',
    title: 'Nobody holds an answer',
    covers: ['EQ-2'],
    hands: { red: ['Fire'], blue: ['Drought'] },
    script: [fire(mayAnswer(), burnt)],
  }),
  table({
    id: 'EQ-12a',
    title: 'A neighbour with a card that names it',
    covers: ['EQ-12', 'EQ-13'],
    hands: { red: ['Gold Mine'], blue: ['Earthquake', 15], green: ['Volcano'] },
    script: [
      play('Red plays a Gold Mine on itself. Blue lives within its Range, and Earthquake cancels it by name. So does Green’s Volcano, but Honshu is too far.', event('red', 'Gold Mine', 'red'), mayAnswer('blue')),
      refuse('Its Bad Augury names no event, and is no use here.', react('blue', 15), /only a card that names/),
      play('Blue plays Earthquake.', react('blue', 'Earthquake'), gainsMoney('red', 0), discarded('Gold Mine')),
    ],
  }),
  table({
    id: 'EQ-12b',
    title: 'A neighbour defends the card they answered with',
    covers: ['EQ-12', 'EQ-7'],
    hands: { red: ['Gold Mine', 35], blue: ['Earthquake', 15] },
    script: [
      play('Red plays a Gold Mine on itself.', event('red', 'Gold Mine', 'red'), mayAnswer('blue')),
      play('Blue cancels it with Earthquake.', react('blue', 'Earthquake'), mayAnswer('red')),
      play('Red cancels that with Bad Augury. Blue’s own card is at stake now, and it may answer with its Bad Augury.', react('red', 35), mayAnswer('blue')),
      play('It does: there is no gold.', react('blue', 15), gainsMoney('red', 0), discarded('Gold Mine')),
    ],
  }),
  table({
    id: 'EQ-13a',
    title: 'A neighbour with Bad Augury only',
    covers: ['EQ-13'],
    hands: { red: ['Gold Mine'], blue: [15] },
    script: [play('Red plays a Gold Mine on itself. That is no business of Blue’s, whose card names no event.', event('red', 'Gold Mine', 'red'), mayAnswer(), check('Red has its money', (now, before) => now.game.empires.red.money > before.game.empires.red.money))],
  }),
  table({
    id: 'EQ-14a',
    title: 'An event on everybody, answered in turn order',
    covers: ['EQ-5', 'EQ-8', 'EQ-14'],
    hands: { red: ['Rip Van Winkle'], blue: [15], green: [35] },
    world: { markers: [['red', 'civilise']], edit: (g) => { g.firstPlayer = 'p3' } },
    script: [
      play('It is done, and Free progress comes. Green is First player in this turn.', endAction('red'), mayPlay('red')),
      play('Red plays Rip Van Winkle. Green is asked first, then Blue.', event('red', 'Rip Van Winkle'), mayAnswer('green', 'blue')),
      play('Green lets it happen, and isn’t asked again.', react('green'), mayAnswer('blue')),
      play('So does Blue: the event stands.', react('blue'), mayAnswer(), check('No Free progress this turn', (s) => JSON.stringify(s.game.progressMods ?? {}).includes('true'))),
    ],
  }),
  table({
    id: 'EQ-9a',
    title: 'Answered before the card is picked',
    covers: ['EQ-9'],
    hands: { red: ['Volcano'], blue: [15] },
    script: [
      play('Red plays Volcano on Greece. Nothing is picked while Blue is asked.', event('red', 'Volcano', 'greece'), mayAnswer('blue'), check('Only Volcano is on the discard pile', (s) => s.game.discard, [cardId('Volcano')]), unitsIn('blue', 'greece', 1)),
      play('Blue lets it happen. Now the card is picked.', react('blue'), check('The card picked is on the pile too', (s) => s.game.discard.length, 2), unitsIn('blue', 'greece', 0)),
    ],
  }),
  table({
    id: 'EQ-10a',
    title: 'Don’t ask me',
    covers: ['EQ-10'],
    hands: { red: ['Fire'], blue: [15] },
    script: [
      play('Blue’s player doesn’t want to be asked about Bad Augury.', by('blue', { type: 'ASK_REACTION', cardId: cardId(15), part: 'cancel', ask: false })),
      fire(mayAnswer(), burnt, inHand('blue', 15)),
    ],
  }),
  table({
    id: 'EQ-11a',
    title: 'A cancel does nothing else',
    covers: ['EQ-6', 'EQ-11'],
    hands: { red: ['Fire'], blue: ['Flood'] },
    script: [
      fire(mayAnswer('blue')),
      play('Blue answers with Flood. There is neither fire nor flood.', react('blue', 'Flood'), nothing, discarded('Fire'), discarded('Flood')),
    ],
  }),

  // ------------------------------------------------------------ Bad Augury
  table({
    id: 'C15-1a',
    title: 'Bad Augury: it has no effect',
    covers: ['C15-1', 'EQ-6'],
    hands: { red: ['Fire'], blue: [15] },
    script: [fire(mayAnswer('blue')), play('Blue answers with Bad Augury.', react('blue', 15), nothing, discarded('Fire'), discarded(15))],
  }),
  table({
    id: 'C15-2a',
    title: 'Bad Augury against Bad Augury',
    covers: ['C15-2', 'EQ-7'],
    hands: { red: ['Fire', 35], blue: [15] },
    script: [
      fire(mayAnswer('blue')),
      play('Blue answers with Bad Augury. Red may answer that.', react('blue', 15), mayAnswer('red')),
      play('Red has one as well: Germany burns after all.', react('red', 35), burnt, discarded(15), discarded(35)),
    ],
  }),
  table({
    id: 'C113-3a',
    title: 'God will protect: cancels Bad Augury',
    covers: ['C113-3'],
    hands: { red: ['Fire', 'God will protect'], blue: [15] },
    script: [
      fire(mayAnswer('blue')),
      play('Blue answers with Bad Augury.', react('blue', 15), mayAnswer('red')),
      play('Red answers with God will protect: Germany burns after all.', react('red', 'God will protect'), burnt, discarded('God will protect')),
    ],
  }),

  // ------------------------------------------------------------ Strange Omen
  table({
    id: 'C84-1a',
    title: 'Strange Omen: no artefact',
    covers: ['C84-1', 'C84-2'],
    hands: { red: ['summerPalace'], blue: ['Strange Omen'] },
    script: [
      play('Red plays the Summer Palace in Greece, on Blue: Blue would have the glory, and may answer.', playArtefact('red', 'summerPalace', 'blue', 'greece'), mayAnswer('blue')),
      play('Blue doesn’t want it.', react('blue', 'Strange Omen'), hasNot('blue', 'summerPalace'), gainsGlory('blue', 0), gainsGlory('red', 0), discarded('summerPalace'), discarded('Strange Omen')),
    ],
  }),

  // ------------------------------------------------------------ Blowback
  table({
    id: 'C28-1a',
    title: 'Blowback: turned on Red',
    covers: ['C28-1', 'C28-2', 'C28-3'],
    hands: { red: ['Fire'], blue: ['Blowback'] },
    script: [
      fire(mayAnswer('blue')),
      refuse('Rome isn’t a forest.', react('blue', 'Blowback', 'rome'), /forest or jungle/),
      play('Blue turns the Fire on England, Red’s own forest. Germany is spared.', react('blue', 'Blowback', 'england'), disordered('england'), discarded('Blowback')),
    ],
  }),
  table({
    id: 'C28-4a',
    title: 'Blowback: nowhere else to turn it',
    covers: ['C28-4'],
    world: { red: { areas: ['rome'] }, green: { areas: ['egypt'] } },
    hands: { red: ['Fire'], blue: ['Blowback'] },
    script: [
      fire(mayAnswer('blue')),
      refuse('Germany is the only forest anybody has. Greece isn’t one,', react('blue', 'Blowback', 'greece'), /forest or jungle/),
      refuse('nor is Rome,', react('blue', 'Blowback', 'rome'), /forest or jungle/),
      refuse('nor Egypt.', react('blue', 'Blowback', 'egypt'), /forest or jungle/),
      play('Blue has to let it happen, and keeps its card.', react('blue'), burnt, inHand('blue', 'Blowback')),
    ],
  }),

  // ------------------------------------------------------------ Intervention
  table({
    id: 'C138-1a',
    title: 'Intervention: a card from the hand',
    covers: ['C138-1', 'C138-3'],
    world: { deck: [7], blue: { areas: ['greece'], units: { greece: [['spear', 8]] } } },
    hands: { red: ['Volcano'], blue: ['Intervention', 'Flood'] },
    script: [
      play('Red plays Volcano on Greece, where 8 Spears stand. Every card of the deck is a 7.', event('red', 'Volcano', 'greece'), mayAnswer('blue')),
      play('Blue puts its Flood, a 0, in place of the card. The least a volcano takes is 1.', react('blue', 'Intervention', undefined, String(cardId('Flood'))), unitsIn('blue', 'greece', 7), discarded('Flood'), discarded('Intervention')),
    ],
  }),
  table({
    id: 'C138-2a',
    title: 'Intervention: the card itself',
    covers: ['C138-2', 'C138-3'],
    world: { deck: [7], blue: { areas: ['greece'], units: { greece: [['spear', 8]] } } },
    hands: { red: ['Volcano'], blue: ['Intervention'] },
    script: [
      play('Red plays Volcano on Greece, where 8 Spears stand. Every card of the deck is a 7.', event('red', 'Volcano', 'greece'), mayAnswer('blue')),
      play('Blue puts Intervention itself, a 5, in its place: 5 Spears are lost.', react('blue', 'Intervention'), unitsIn('blue', 'greece', 3), discarded('Intervention')),
    ],
  }),
  table({
    id: 'C138-4a',
    title: 'Intervention: no card, nothing to replace',
    covers: ['C138-4'],
    world: { blue: { areas: ['greece'], onMap: { greece: ['greatWall'] } } },
    hands: { red: ['Chaos'], blue: ['Intervention'] },
    script: [play('Red plays Chaos on Greece. No card is picked for that, and Blue isn’t asked.', event('red', 'Chaos', 'greece'), mayAnswer(), hasNot('blue', 'greatWall'), inHand('blue', 'Intervention'))],
  }),

  // ------------------------------------------------------------ who may play at a moment
  table({
    id: 'EW-1a',
    title: 'At the start and the end of an action: the neighbours',
    covers: ['EW-1', 'EW-2'],
    action: 'production',
    hands: { red: [], blue: ['Drought', 'Rare Conjunction'], green: ['Something’s Fishy', 'Vitesse!'] },
    script: [
      play('It is asked at the start: Blue, who holds Drought and lives within Red’s Range, plays nothing. Green’s Something’s Fishy would do as well, but Honshu is too far.', passWindow('blue'), mayPlay()),
      play('Red is done. Blue holds Rare Conjunction too, and Green Vitesse!: Blue is asked, and Green isn’t.', endAction('red'), mayPlay('blue')),
    ],
  }),
  table({
    id: 'EW-3a',
    title: 'A moment of everybody’s',
    covers: ['EW-3'],
    world: { markers: [['red', 'civilise']], edit: (g) => { g.firstPlayer = 'p2' } },
    hands: { red: ['Rip Van Winkle'], green: ['Enlightenment'], blue: ['Eureka!'] },
    script: [
      play('It is done, and Free progress comes. Everybody holds a card for it, and Blue is First player: Blue, Green, Red, wherever they live.', endAction('red'), mayPlay('blue', 'green', 'red')),
      play('Blue passes.', passWindow('blue'), mayPlay('green', 'red')),
    ],
  }),
  table({
    id: 'EW-4a',
    title: 'More than one card',
    covers: ['EW-4'],
    action: 'manoeuvre',
    hands: { blue: ['Lost!', 'Guerillas'] },
    script: [
      play('Blue may play a card. It plays Lost! on Red,', event('blue', 'Lost!', 'red'), mayPlay('blue')),
      play('and Guerillas as well.', event('blue', 'Guerillas', 'red'), discarded('Lost!'), discarded('Guerillas')),
    ],
  }),
  table({
    id: 'EW-5a',
    title: 'A card that could only help Red',
    covers: ['EW-5'],
    action: 'manoeuvre',
    hands: { blue: ['Forced March'] },
    script: [look('Blue holds Forced March, which would only help Red: it isn’t asked, and Red moves at once.', mayPlay(), waitsFor('red'), inHand('blue', 'Forced March'))],
  }),
  // ------------------------------------------------------ only on my turn
  {
    id: 'EQ-15a',
    title: 'Ask me only on my turn: an answer',
    covers: ['EQ-15'],
    start: () => world({ red: { areas: ['rome', 'england'] }, blue: { areas: ['greece', 'germany'] }, markers: [['red', 'civilise'], ['blue', 'manoeuvre']], hands: { red: ['Fire', 'Lost!'], blue: [15] } }),
    script: [
      play('Blue’s player wants to be asked about Bad Augury only on their own turn.', onMyTurn('blue', 15, 'cancel')),
      play('It is Blue’s turn: it manoeuvres, and Red may play a card.', flip('blue', 'manoeuvre'), mayPlay('red')),
      play('Red plays Lost! on Blue, and Blue is asked.', event('red', 'Lost!', 'blue'), mayAnswer('blue')),
      play('Blue lets it happen,', react('blue')),
      play('Red plays nothing more,', passWindow('red')),
      play('and Blue moves nothing.', endMovement('blue')),
      play('Red civilises.', flip('red', 'civilise')),
      fire(mayAnswer(), burnt, inHand('blue', 15)),
    ],
  },
  {
    id: 'EW-6a',
    title: 'Ask me only on my turn: a card to play',
    covers: ['EW-6'],
    start: () => world({ red: { areas: ['rome', 'england'] }, blue: { areas: ['greece', 'germany'] }, markers: [['red', 'civilise'], ['blue', 'civilise']], hands: { blue: ['Vitesse!'] } }),
    script: [
      play('Blue’s player wants to be asked about Vitesse! only on their own turn.', onMyTurn('blue', 'Vitesse!', 'effect')),
      play('Red civilises.', flip('red', 'civilise')),
      play('Red’s action ends, and Blue isn’t asked.', endAction('red'), mayPlay(), inHand('blue', 'Vitesse!')),
      play('Blue civilises.', flip('blue', 'civilise')),
      play('Blue’s own action ends: now it is asked.', endAction('blue'), mayPlay('blue')),
    ],
  },
]
