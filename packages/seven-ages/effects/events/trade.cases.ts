// Events of a Trade and progress action.

import { by, cardId, check, flip, gainsGlory, gainsLevels, gainsMoney, play, putUp, refuse, settle, tradeValue, tradeWith, world, type EffectCase, type EmpireSpec, type ScriptStep, type Seat, type WorldSpec } from '../kit.ts'
import { event, handOf, inHand, mayPlay, passWindow } from './parts.ts'

const red: EmpireSpec = { areas: ['rome'] }
const blue: EmpireSpec = { areas: ['greece'] }
const up = (seat: Seat, card: string) => putUp(seat, cardId(card))
const settledSo = (say: string, ...checks: ScriptStep['checks']) => [play('Red settles the trade.', settle('red')), play(say, settle('blue'), ...checks)]
const settled = (...checks: ScriptStep['checks']) => settledSo('So does Blue, and the cards change hands.', ...checks)

/** Red trades with Blue. `mine` and `theirs` are the cards they put up; Red's events are in `hand`. */
function trading(o: { id: string; title: string; covers: string[]; world?: Partial<WorldSpec>; mine: string; theirs: string; red?: (string | number)[]; blue?: (string | number)[]; script: ScriptStep[] }): EffectCase {
  const { hands, ...rest } = o.world ?? {}
  return {
    id: o.id,
    title: o.title,
    covers: o.covers,
    start: () => world({ red, blue, markers: [['red', 'trade'], ['green', 'civilise']], ...rest, hands: { ...hands, red: [...(o.red ?? []), o.mine], blue: [...(o.blue ?? []), o.theirs] } }),
    script: o.script,
  }
}
const turns = play('Red turns to Trade and progress.', flip('red', 'trade'))
const withBlue = (...checks: ScriptStep['checks']) => play('It trades with Blue.', tradeWith('red', 'blue'), ...checks)
/** Both put up their card, by name and value; the trade is worked out after the second. */
const both = (mine: [string, number], theirs: [string, number]) => [
  play(`Red puts up a card worth ${mine[1]},`, up('red', mine[0])),
  play(`Blue one worth ${theirs[1]}.`, up('blue', theirs[0])),
]
/** Blue plays its card in Red's trade, before the partner is chosen. */
const blues = (say: string, card: string, on: string, choice?: string) => [play(say, event('blue', card, on, choice)), play('Blue is done.', passWindow('blue'))]
const keeps = by('red', (s) => ({ type: 'TRADE_CARD', prompt: s.game.step.kind === 'trade' ? s.game.step.trade.prompt : -1, cardId: 'none' }))

export const cases: EffectCase[] = [
  // ------------------------------------------------------------ Sweet Deal
  trading({
    id: 'C119-1a',
    title: 'Sweet Deal: one more trade number',
    covers: ['C119-1'],
    mine: 'Inflation',
    theirs: 'Shortcut',
    red: ['Sweet Deal'],
    script: [
      turns,
      play('It has a sweet deal in mind.', event('red', 'Sweet Deal', 'red')),
      withBlue(),
      ...both(['Inflation', 3], ['Shortcut', 2]),
      ...settled(tradeValue('red', 4), tradeValue('blue', 2)),
    ],
  }),
  trading({
    id: 'C119-2a',
    title: 'Sweet Deal: a partner one area further',
    covers: ['C119-2'],
    world: { blue: { areas: ['nubia'] } },
    mine: 'Inflation',
    theirs: 'Shortcut',
    red: ['Sweet Deal'],
    script: [
      turns,
      refuse('Blue, in Nubia, is 4 areas away: one too many in age 3.', tradeWith('red', 'blue'), /within Range/),
      play('It has a sweet deal in mind.', event('red', 'Sweet Deal', 'red')),
      play('Now Blue is within reach.', tradeWith('red', 'blue')),
    ],
  }),

  // ------------------------------------------------------------ Crack Trader
  trading({
    id: 'C98-1a',
    title: 'Crack Trader: twice the progress',
    covers: ['C98-1', 'C98-3'],
    mine: 'Volcano',
    theirs: 'Shortcut',
    red: ['Crack Trader'],
    script: [
      turns,
      refuse('Its crack trader must first know the partner.', event('red', 'Crack Trader', 'red'), /partner is chosen/),
      withBlue(mayPlay('red')),
      play('Now he sets to work.', event('red', 'Crack Trader', 'red')),
      play('Red plays nothing more.', passWindow('red')),
      ...both(['Volcano', 4], ['Shortcut', 2]),
      ...settled(gainsLevels('red', 4), gainsLevels('blue', 0)),
    ],
  }),
  trading({
    id: 'C98-1b',
    title: 'Crack Trader: for the other side too',
    covers: ['C98-1'],
    mine: 'Shortcut',
    theirs: 'Volcano',
    red: ['Crack Trader'],
    script: [
      turns,
      withBlue(),
      play('Red brings a crack trader.', event('red', 'Crack Trader', 'red')),
      play('Red plays nothing more.', passWindow('red')),
      ...both(['Shortcut', 2], ['Volcano', 4]),
      ...settled(gainsLevels('red', 0), gainsLevels('blue', 2)),
    ],
  }),
  trading({
    id: 'C98-2a',
    title: 'Crack Trader: 3 more at most',
    covers: ['C98-2'],
    world: { red: { ...red, level: 24, has: ['printing'] }, blue: { ...blue, level: 26 } },
    mine: 'Glorious Glory!',
    theirs: 'Flood',
    red: ['Crack Trader'],
    script: [
      turns,
      withBlue(),
      play('Red brings a crack trader.', event('red', 'Crack Trader', 'red')),
      play('Red plays nothing more.', passWindow('red')),
      ...both(['Glorious Glory!', 7], ['Flood', 0]),
      ...settledSo('So does Blue. Red won, began it, trades with somebody more advanced, and won by 7 with Printing: 4 levels, and 3 more, not 4.', gainsLevels('red', 7)),
    ],
  }),
  trading({
    id: 'C98-4a',
    title: 'Crack Trader: nothing for a tie',
    covers: ['C98-4'],
    mine: 'Volcano',
    theirs: 'Barracks Revolt',
    red: ['Crack Trader'],
    script: [
      turns,
      withBlue(),
      play('Red brings a crack trader.', event('red', 'Crack Trader', 'red')),
      play('Red plays nothing more.', passWindow('red')),
      ...both(['Volcano', 4], ['Barracks Revolt', 4]),
      ...settled(gainsLevels('red', 1), gainsLevels('blue', 0)),
    ],
  }),

  // ------------------------------------------------------------ Joint Venture
  trading({
    id: 'C85-1a',
    title: 'Joint Venture: both go a level further',
    covers: ['C85-1', 'C85-5'],
    mine: 'Volcano',
    theirs: 'Shortcut',
    red: ['Joint Venture'],
    script: [
      turns,
      refuse('It has no partner yet: too early for Joint Venture.', event('red', 'Joint Venture', 'red'), /partner is chosen/),
      withBlue(),
      play('Red offers a joint venture.', event('red', 'Joint Venture', 'red')),
      ...both(['Volcano', 4], ['Shortcut', 2]),
      ...settled(gainsLevels('red', 3), gainsLevels('blue', 1)),
    ],
  }),
  trading({
    id: 'C85-2a',
    title: 'Joint Venture: nothing on top of 3 levels',
    covers: ['C85-2'],
    world: { blue: { ...blue, level: 20 } },
    mine: 'Volcano',
    theirs: 'Shortcut',
    red: ['Joint Venture'],
    script: [
      turns,
      play('It trades with Blue, who is more advanced.', tradeWith('red', 'blue')),
      play('Red offers a joint venture.', event('red', 'Joint Venture', 'red')),
      ...both(['Volcano', 4], ['Shortcut', 2]),
      ...settled(gainsLevels('red', 3), gainsLevels('blue', 1)),
    ],
  }),

  // ------------------------------------------------------------ Grifter
  trading({
    id: 'C36-1a',
    title: 'Grifter: another card, once both are shown',
    covers: ['C36-1', 'C36-3'],
    mine: 'Flood',
    theirs: 'Inflation',
    red: ['Grifter', 'Glorious Glory!'],
    script: [
      turns,
      refuse('It has no partner yet: too early for Grifter.', event('red', 'Grifter', 'red'), /partner is chosen/),
      withBlue(),
      play('Red has a trick up its sleeve.', event('red', 'Grifter', 'red')),
      ...both(['Flood', 0], ['Inflation', 3]),
      play('Red sees it would lose, and puts up a 7 instead.', up('red', 'Glorious Glory!'), inHand('red', 'Flood')),
      ...settled(tradeValue('red', 7), gainsLevels('red', 2), inHand('blue', 'Glorious Glory!')),
    ],
  }),
  trading({
    id: 'C36-2a',
    title: 'Grifter: or the same card after all',
    covers: ['C36-2'],
    mine: 'Volcano',
    theirs: 'Inflation',
    red: ['Grifter', 'Glorious Glory!'],
    script: [
      turns,
      withBlue(),
      play('Red has a trick up its sleeve.', event('red', 'Grifter', 'red')),
      ...both(['Volcano', 4], ['Inflation', 3]),
      play('Red sees it wins, and keeps its card where it is.', keeps),
      ...settled(tradeValue('red', 4), gainsLevels('red', 2), inHand('red', 'Glorious Glory!')),
    ],
  }),

  // ------------------------------------------------------------ Multilateralism
  trading({
    id: 'C125-1a',
    title: 'Multilateralism: a card drawn, and traded instead',
    covers: ['C125-1', 'C125-2', 'C125-4'],
    world: { deck: [7] },
    mine: 'Fire',
    theirs: 'Inflation',
    red: ['Multilateralism'],
    script: [
      turns,
      refuse('It has no partner yet: too early for Multilateralism.', event('red', 'Multilateralism', 'red'), /partner is chosen/),
      withBlue(),
      play('Red talks to everybody.', event('red', 'Multilateralism', 'red')),
      play('Red puts up a card worth 1,', up('red', 'Fire')),
      play('Blue one worth 3. Red draws a card from the deck: a 7.', up('blue', 'Inflation'), handOf('red', 1)),
      play('Red trades it instead, and takes its 1 back.', by('red', (s) => ({ type: 'TRADE_CARD', prompt: s.game.step.kind === 'trade' ? s.game.step.trade.prompt : -1, cardId: s.game.players.p1.hand[0] })), inHand('red', 'Fire')),
      ...settled(tradeValue('red', 7), gainsGlory('red', 1)),
    ],
  }),
  trading({
    id: 'C125-3a',
    title: 'Multilateralism: no glory without winning',
    covers: ['C125-3'],
    world: { deck: [0] },
    mine: 'Fire',
    theirs: 'Inflation',
    red: ['Multilateralism'],
    script: [
      turns,
      withBlue(),
      play('Red talks to everybody.', event('red', 'Multilateralism', 'red')),
      play('Red puts up a card worth 1,', up('red', 'Fire')),
      play('Blue one worth 3. Red draws a card from the deck: a 0.', up('blue', 'Inflation'), handOf('red', 1)),
      play('It keeps the 0 in hand, and its 1 on the table.', keeps),
      ...settled(tradeValue('red', 1), gainsGlory('red', 0), handOf('red', 2)),
    ],
  }),

  // ------------------------------------------------------------ Rare Commodity
  trading({
    id: 'C42-1a',
    title: 'Rare Commodity: the cards stay where they are',
    covers: ['C42-1', 'C42-2', 'C42-6'],
    mine: 'Glorious Glory!',
    theirs: 'Inflation',
    red: ['Rare Commodity'],
    script: [
      turns,
      refuse('It has no partner yet: too early for Rare Commodity.', event('red', 'Rare Commodity', 'red'), /partner is chosen/),
      withBlue(),
      play('Red deals in a rare commodity.', event('red', 'Rare Commodity', 'red')),
      ...both(['Glorious Glory!', 7], ['Inflation', 3]),
      play('Red would rather not part with its 7, and says so.', by('red', { type: 'TRADE_SETTLE', gift: 0, noSwap: true })),
      play('Blue has no say in it, and doesn’t get 7 money for a card it doesn’t get.', settle('blue'), inHand('red', 'Glorious Glory!'), inHand('blue', 'Inflation'), gainsMoney('blue', 0), gainsLevels('red', 2)),
    ],
  }),
  trading({
    id: 'C42-1b',
    title: 'Rare Commodity: or they are swapped',
    covers: ['C42-1'],
    mine: 'Glorious Glory!',
    theirs: 'Inflation',
    red: ['Rare Commodity'],
    script: [
      turns,
      withBlue(),
      play('Red deals in a rare commodity.', event('red', 'Rare Commodity', 'red')),
      ...both(['Glorious Glory!', 7], ['Inflation', 3]),
      ...settled(inHand('blue', 'Glorious Glory!'), inHand('red', 'Inflation'), gainsMoney('blue', 7)),
    ],
  }),
  trading({
    id: 'C42-1c',
    title: 'Without Rare Commodity nobody decides that',
    covers: ['C42-1'],
    mine: 'Glorious Glory!',
    theirs: 'Inflation',
    script: [turns, withBlue(), ...both(['Glorious Glory!', 7], ['Inflation', 3]), refuse('Red would like to keep its 7. It can’t.', by('red', { type: 'TRADE_SETTLE', gift: 0, noSwap: true }), /Rare Commodity/)],
  }),

  // ------------------------------------------------------------ Gazumped!
  trading({
    id: 'C132-1a',
    title: 'Gazumped!: a card counts double',
    covers: ['C132-1', 'C132-5'],
    mine: 'Volcano',
    theirs: 'Glorious Glory!',
    red: ['Gazumped!'],
    script: [
      turns,
      refuse('It has no partner yet: too early for Gazumped!.', event('red', 'Gazumped!', 'red'), /partner is chosen/),
      withBlue(),
      play('Red means to gazump.', event('red', 'Gazumped!', 'red')),
      ...both(['Volcano', 4], ['Glorious Glory!', 7]),
      ...settled(tradeValue('red', 8), tradeValue('blue', 7), gainsLevels('red', 2)),
    ],
  }),

  trading({
    id: 'C132-5a',
    title: 'Gazumped!: too late once your card is up',
    covers: ['C132-5'],
    mine: 'Volcano',
    theirs: 'Glorious Glory!',
    red: ['Gazumped!'],
    script: [
      turns,
      withBlue(mayPlay()),
      play('Red puts up a card worth 4,', up('red', 'Volcano')),
      refuse('and would now like it doubled. Too late: it lies on the table.', event('red', 'Gazumped!', 'red'), /only at your own moment/),
    ],
  }),
  trading({
    id: 'C132-5b',
    title: 'Gazumped!: by the partner, or somebody else nearby',
    covers: ['C132-1', 'C132-5'],
    world: { green: { areas: ['egypt'] }, hands: { green: ['Grifter'] } },
    mine: 'Glorious Glory!',
    theirs: 'Volcano',
    blue: ['Gazumped!'],
    script: [
      turns,
      withBlue(mayPlay('green')),
      play('Green, who isn’t trading, is asked before the cards, and passes.', passWindow('green')),
      play('Red puts up a card worth 7,', up('red', 'Glorious Glory!')),
      play('Blue gazumps', event('blue', 'Gazumped!', 'blue')),
      play('and puts up its 4.', up('blue', 'Volcano')),
      ...settled(tradeValue('red', 7), tradeValue('blue', 8), gainsLevels('red', 0)),
    ],
  }),
  trading({
    id: 'C132-6a',
    title: 'Gazumped!: the partner stays',
    covers: ['C132-6'],
    mine: 'Volcano',
    theirs: 'Glorious Glory!',
    red: ['Gazumped!'],
    script: [
      turns,
      withBlue(),
      play('Red means to gazump.', event('red', 'Gazumped!', 'red')),
      refuse('It can’t look for another partner with a card played on this trade.', by('red', { type: 'TRADE_BACK' }), /can no longer be changed/),
    ],
  }),

  // ------------------------------------------------------------ Blind Alley
  trading({
    id: 'C17-1a',
    title: 'Blind Alley: the winner goes back a level',
    covers: ['C17-1'],
    world: { deck: [3] },
    mine: 'Volcano',
    theirs: 'Shortcut',
    blue: ['Blind Alley'],
    script: [
      turns,
      ...blues('Blue leads Red up a blind alley.', 'Blind Alley', 'red', 'winner'),
      withBlue(),
      ...both(['Volcano', 4], ['Shortcut', 2]),
      ...settledSo('So does Blue. A 3 is picked against no leaders: of the 2 levels Red won it goes back 1.', gainsLevels('red', 1)),
    ],
  }),
  trading({
    id: 'C17-2a',
    title: 'Blind Alley: leaders who know the way',
    covers: ['C17-2'],
    world: { deck: [3], red: { ...red, leaders: { rome: ['artist', 'philosopher', 'explorer'] } } },
    mine: 'Volcano',
    theirs: 'Shortcut',
    blue: ['Blind Alley'],
    script: [
      turns,
      ...blues('Blue leads Red up a blind alley.', 'Blind Alley', 'red', 'winner'),
      withBlue(),
      ...both(['Volcano', 4], ['Shortcut', 2]),
      ...settledSo('So does Blue. A 3 is picked against Red’s 3 leaders: not more, and nothing happens.', gainsLevels('red', 2)),
    ],
  }),
  trading({
    id: 'C17-3a',
    title: 'Blind Alley: the winner goes back twice',
    covers: ['C17-3'],
    world: { deck: [5], red: { ...red, leaders: { rome: ['artist'] } } },
    mine: 'Volcano',
    theirs: 'Shortcut',
    blue: ['Blind Alley'],
    script: [
      turns,
      ...blues('Blue leads Red up a blind alley, and names the winner for a second level.', 'Blind Alley', 'red', 'winner'),
      withBlue(),
      ...both(['Volcano', 4], ['Shortcut', 2]),
      ...settledSo('So does Blue. A 5 is picked, 4 more than the 1 leader of both together: Red’s 2 levels are gone again.', gainsLevels('red', 0), gainsLevels('blue', 0)),
    ],
  }),
  trading({
    id: 'C17-3b',
    title: 'Blind Alley: or its partner goes back',
    covers: ['C17-3'],
    world: { deck: [5], red: { ...red, leaders: { rome: ['artist'] } }, green: { areas: ['egypt'] }, hands: { green: ['Blind Alley'] } },
    mine: 'Volcano',
    theirs: 'Shortcut',
    script: [
      turns,
      play('Green leads Red up a blind alley, and names its partner for a second level.', event('green', 'Blind Alley', 'red', 'partner')),
      play('Green is done.', passWindow('green')),
      withBlue(),
      ...both(['Volcano', 4], ['Shortcut', 2]),
      ...settledSo('So does Blue. A 5 is picked, 4 more than the 1 leader of both together: Red goes back 1 of its 2 levels, and Blue 1.', gainsLevels('red', 1), gainsLevels('blue', -1)),
    ],
  }),
  trading({
    id: 'C17-3c',
    title: 'Blind Alley: only one level below 4 more',
    covers: ['C17-3'],
    world: { deck: [4], red: { ...red, leaders: { rome: ['artist'] } } },
    mine: 'Volcano',
    theirs: 'Shortcut',
    blue: ['Blind Alley'],
    script: [
      turns,
      ...blues('Blue leads Red up a blind alley, and names the winner for a second level.', 'Blind Alley', 'red', 'winner'),
      withBlue(),
      ...both(['Volcano', 4], ['Shortcut', 2]),
      ...settledSo('So does Blue. A 4 is picked against 1 leader, 3 more: Red goes back 1 of its 2 levels, no second one.', gainsLevels('red', 1)),
    ],
  }),
  trading({
    id: 'C17-4a',
    title: 'Blind Alley: nothing for the loser',
    covers: ['C17-4'],
    world: { deck: [5] },
    mine: 'Shortcut',
    theirs: 'Inflation',
    blue: ['Blind Alley'],
    script: [
      turns,
      ...blues('Blue leads Red up a blind alley.', 'Blind Alley', 'red', 'winner'),
      withBlue(),
      ...both(['Shortcut', 2], ['Inflation', 3]),
      ...settled(gainsLevels('red', 0), gainsLevels('blue', 1)),
    ],
  }),

  // ------------------------------------------------------------ Cyberthief
  trading({
    id: 'C10-1a',
    title: 'Cyberthief: the card is stolen back',
    covers: ['C10-1'],
    mine: 'Fire',
    theirs: 'Glorious Glory!',
    blue: ['Cyberthief'],
    script: [
      turns,
      ...blues('Blue hires a thief.', 'Cyberthief', 'red'),
      withBlue(),
      ...both(['Fire', 1], ['Glorious Glory!', 7]),
      ...settledSo('So does Blue. Red gets the 7 for its 1, and the thief takes it back to Blue.', inHand('blue', 'Glorious Glory!'), inHand('blue', 'Fire'), handOf('red', 0)),
    ],
  }),
  trading({
    id: 'C10-2a',
    title: 'Cyberthief: not on one’s own empire',
    covers: ['C10-2'],
    mine: 'Fire',
    theirs: 'Volcano',
    red: ['Cyberthief'],
    script: [turns, refuse('Red can’t rob itself.', event('red', 'Cyberthief', 'red'), /another player/)],
  }),
  trading({
    id: 'C10-2b',
    title: 'Cyberthief: on the partner in one’s own trade',
    covers: ['C10-1', 'C10-2'],
    mine: 'Glorious Glory!',
    theirs: 'Fire',
    red: ['Cyberthief'],
    script: [
      turns,
      play('Red sends a thief to Blue.', event('red', 'Cyberthief', 'blue')),
      withBlue(),
      ...both(['Glorious Glory!', 7], ['Fire', 1]),
      ...settled(inHand('red', 'Glorious Glory!'), inHand('red', 'Fire'), handOf('blue', 0), check('Blue still gets 7 money for losing', (now, before) => now.game.empires.blue.money - before.game.empires.blue.money, 7)),
    ],
  }),
]
