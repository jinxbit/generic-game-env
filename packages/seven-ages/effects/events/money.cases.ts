// Events that bring money, and those that bring glory in a Civilise.

import { build, endAction, flip, gainsGlory, gainsMoney, play, refuse, world, type EffectCase } from '../kit.ts'
import { civilising, event, mayAnswer, moneyIs, player, producing, react, used } from './parts.ts'

/** Gold, Silver and Copper: a sum at any of the player's own moments, twice as much in Civilise. */
const mine = (no: number, name: string, sum: number, more: string[] = []): EffectCase[] => [
  producing({
    id: `C${no}-1a`,
    title: `${name}: ${sum} money in Production`,
    covers: [`C${no}-1`],
    world: { red: { areas: ['rome'] }, blue: { areas: ['greece'] } },
    hand: [name],
    script: [play(`Red plays ${name} on itself.`, event('red', name, 'red'), gainsMoney('red', sum))],
  }),
  civilising({
    id: `C${no}-2a`,
    title: `${name}: ${sum * 2} money in Civilise`,
    covers: [`C${no}-2`, ...more],
    world: { red: { areas: ['rome'] }, blue: { areas: ['greece'] } },
    hand: [name],
    script: [play(`Red plays ${name} ${more.length ? 'on Blue' : 'on itself'}, for twice its ${sum}.`, event('red', name, more.length ? 'blue' : 'red'), gainsMoney(more.length ? 'blue' : 'red', sum * 2))],
  }),
]

const mountains = { areas: ['rome', 'apulia', 'alps'] }

export const cases: EffectCase[] = [
  ...mine(93, 'Gold Mine', 15, ['C93-3']),
  ...mine(57, 'Silver Mine', 10),
  ...mine(94, 'Copper Mine', 5),

  producing({
    id: 'C147-1a',
    title: 'Efficient Mines: 4 more from each mountain area',
    covers: ['C147-1', 'C147-2'],
    world: { red: { areas: ['rome', 'apulia', 'alps', 'aragon'], disordered: ['aragon'] }, blue: { areas: ['greece'] } },
    hand: ['Efficient Mines'],
    script: [play('Red plays Efficient Mines. Apulia and the Alps are mountains: 4 each. Aragon is one too, but in disorder; Rome isn’t one.', event('red', 'Efficient Mines', 'red'), gainsMoney('red', 8))],
  }),
  producing({
    id: 'C147-3a',
    title: 'Efficient Mines: before anything is built',
    covers: ['C147-3'],
    world: { red: mountains, blue: { areas: ['greece'] } },
    hand: ['Efficient Mines'],
    script: [
      play('Red builds a Spear in Rome first.', build('red', 'spear', 'rome')),
      refuse('Now it is too late for Efficient Mines.', event('red', 'Efficient Mines', 'red'), /before building anything/),
    ],
  }),
  producing({
    id: 'C147-4a',
    title: 'Efficient Mines: only on the empire producing, and only with mountains',
    covers: ['C147-4', 'C147-5'],
    world: { red: { areas: ['rome', 'apulia'], disordered: ['apulia'] }, blue: { areas: ['greece'] } },
    hand: ['Efficient Mines'],
    script: [
      refuse('On Blue, which holds a mountain area but isn’t producing.', event('red', 'Efficient Mines', 'blue'), /empire taking this action/),
      refuse('On Red itself: its only mountain area is in disorder.', event('red', 'Efficient Mines', 'red'), /nothing from mountains/),
    ],
  }),
  producing({
    id: 'C147-6a',
    title: 'Efficient Mines: a mine pays double in Production',
    covers: ['C147-6', 'C147-8'],
    world: { red: { areas: ['rome'] }, blue: { areas: ['greece'] } },
    hand: ['Silver Mine', 'Efficient Mines'],
    script: [
      play('Red plays a Silver Mine on itself, and may add Efficient Mines from its own hand.', event('red', 'Silver Mine', 'red'), mayAnswer('red'), gainsMoney('red', 0)),
      play('It does: 20 instead of 10.', react('red', 'Efficient Mines'), gainsMoney('red', 20)),
    ],
  }),
  civilising({
    id: 'C147-7a',
    title: 'Efficient Mines: a Gold Mine worth 45 in Civilise',
    covers: ['C147-7'],
    world: { red: { areas: ['rome'] }, blue: { areas: ['greece'] }, hands: { blue: ['Efficient Mines'] } },
    hand: ['Gold Mine'],
    script: [
      play('Red plays a Gold Mine on Blue, whose player may answer.', event('red', 'Gold Mine', 'blue'), mayAnswer('blue')),
      play('Blue adds Efficient Mines: three times 15.', react('blue', 'Efficient Mines'), gainsMoney('blue', 45)),
    ],
  }),
  civilising({
    id: 'C147-9a',
    title: 'Efficient Mines: not on another event',
    covers: ['C147-9'],
    world: { red: { areas: ['rome'] }, blue: { areas: ['greece'], money: 12 }, hands: { blue: ['Efficient Mines'] } },
    hand: ['Top Stocks!'],
    script: [play('Red plays Top Stocks! on Blue. Efficient Mines has no part in it, and Blue isn’t asked.', event('red', 'Top Stocks!', 'blue'), mayAnswer(), gainsMoney('blue', 12))],
  }),

  producing({
    id: 'C14-1a',
    title: 'Merchant Fleet: 3 money for each ship at sea',
    covers: ['C14-1', 'C14-3'],
    world: { red: { areas: ['rome'], units: { rome: [['spear', 1], ['galley', 1]], centralMediterranean: [['galley', 2]], westernMediterranean: [['galley', 1]] } }, blue: { areas: ['greece'] } },
    hand: ['Merchant Fleet'],
    script: [play('Red has 3 Galleys at sea; the one in Rome doesn’t count.', event('red', 'Merchant Fleet', 'red'), gainsMoney('red', 9))],
  }),
  civilising({
    id: 'C14-2a',
    title: 'Merchant Fleet: 5 for each in Civilise',
    covers: ['C14-2', 'C14-3', 'C14-4'],
    world: { red: { areas: ['rome'], age: 7, units: { rome: [['rifle', 1]], centralMediterranean: [['cruiser', 2], ['fighter', 1]] } }, blue: { areas: ['greece'], age: 7, units: { greece: [['cruiser', 1]] } } },
    hand: ['Merchant Fleet'],
    script: [
      refuse('On Blue, whose only ship lies in Greece.', event('red', 'Merchant Fleet', 'blue'), /no ships at sea/),
      play('On Red: 2 ships at sea; the Fighter with them isn’t a ship.', event('red', 'Merchant Fleet', 'red'), gainsMoney('red', 10)),
    ],
  }),
  civilising({
    id: 'C21-1a',
    title: 'Inflation: everyone’s money is halved',
    covers: ['C21-1', 'C21-2'],
    world: { red: { areas: ['rome'], money: 30 }, blue: { areas: ['greece'], money: 21 }, green: { areas: ['egypt'], money: 1 } },
    hand: ['Inflation'],
    script: [play('Red’s 30 becomes 15, Blue’s 21 becomes 11 and Green keeps its 1.', event('red', 'Inflation'), moneyIs('red', 15), moneyIs('blue', 11), moneyIs('green', 1))],
  }),
  civilising({
    id: 'C144-1a',
    title: 'Top Stocks!: saved money doubled',
    covers: ['C144-1', 'C144-2'],
    world: { red: { areas: ['rome'], money: 30 }, blue: { areas: ['greece'], money: 13 } },
    hand: ['Top Stocks!'],
    script: [play('Red plays Top Stocks! on Blue: 13 becomes 26.', event('red', 'Top Stocks!', 'blue'), moneyIs('blue', 26), gainsMoney('red', 0))],
  }),
  civilising({
    id: 'C89-1a',
    title: 'Rubes Ahoy!: 5 money for each artefact worth a visit',
    covers: ['C89-1', 'C89-2', 'C89-3'],
    world: { red: { areas: ['rome', 'apulia', 'sicily'], has: ['hinduism', 'democracy', 'revolution'], onMap: { rome: ['colossus'], apulia: ['renaissance'], sicily: ['greatPyramid'] }, disordered: ['sicily'] }, blue: { areas: ['greece'] } },
    hand: ['Rubes Ahoy!'],
    script: [play('The Colossus and Renaissance: 5 each. The Great Pyramid stands in disorder, and nobody travels for Hinduism, Democracy or a Revolution.', event('red', 'Rubes Ahoy!', 'red'), gainsMoney('red', 10))],
  }),
  ...[
    { id: 'C74-1a', covers: ['C74-1', 'C74-2', 'C74-3'], title: 'Currency Crisis: half of another empire’s money', take: 11, say: 'Red takes 11 of Blue’s 21: half, rounded up. Blue is left with 11.' },
    { id: 'C74-2a', covers: ['C74-2', 'C74-3'], title: 'Currency Crisis: less than half', take: 4, say: 'Red takes only 4 of Blue’s 21. Blue is left with 4.' },
    { id: 'C74-5a', covers: ['C74-5'], title: 'Currency Crisis: taking nothing leaves nothing', take: 0, say: 'Red takes nothing, and Blue is left with nothing.' },
  ].map((o) =>
    civilising({
      id: o.id,
      title: o.title,
      covers: o.covers,
      world: { red: { areas: ['rome'] }, blue: { areas: ['greece'], money: 21 } },
      hand: ['Currency Crisis'],
      script: [play(o.say, event('red', 'Currency Crisis', 'red', `blue:${o.take}`), gainsMoney('red', o.take), moneyIs('blue', o.take))],
    }),
  ),
  civilising({
    id: 'C74-4a',
    title: 'Currency Crisis: not more than half, and only on your own empire',
    covers: ['C74-4', 'C74-6'],
    world: { red: { areas: ['rome'] }, blue: { areas: ['greece'], money: 21 } },
    hand: ['Currency Crisis'],
    script: [
      refuse('Red tries to take 12 of Blue’s 21.', event('red', 'Currency Crisis', 'red', 'blue:12'), /choose/),
      refuse('Red tries to play it on Blue, taking from Green.', event('red', 'Currency Crisis', 'blue', 'green:5'), /your own empires/),
    ],
  }),

  civilising({
    id: 'C34-1a',
    title: 'Glorious Pity: half the way to the next player',
    covers: ['C34-1', 'C34-2'],
    world: { red: { areas: ['rome'] }, blue: { areas: ['greece'] }, glory: { red: 20, blue: 31, green: 60 } },
    hand: ['Glorious Pity'],
    script: [play('Red has 20 glory and Blue, next ahead, 31: half of 11 is 6. Green’s 60 don’t matter.', event('red', 'Glorious Pity', player('red')), gainsGlory('red', 6))],
  }),
  civilising({
    id: 'C34-3a',
    title: 'Glorious Pity: 1 for the leader',
    covers: ['C34-3'],
    world: { red: { areas: ['rome'] }, blue: { areas: ['greece'] }, glory: { red: 20, blue: 31, green: 15 } },
    hand: ['Glorious Pity'],
    script: [play('Red plays it on Blue’s player, who has the most.', event('red', 'Glorious Pity', player('blue')), gainsGlory('blue', 1), gainsGlory('red', 0))],
  }),
  civilising({
    id: 'C96-1a',
    title: 'The sun never sets: Africa, China, India and the rest of Asia',
    covers: ['C96-1', 'C96-3'],
    world: { red: { areas: ['egypt', 'shantung', 'deccan', 'syria'] }, blue: { areas: ['greece'] } },
    hand: ['The sun never sets'],
    script: [play('Egypt is in Africa, Shantung in China, the Deccan in India and Syria elsewhere in Asia: 4, the example on the card.', event('red', 'The sun never sets', 'red'), gainsGlory('red', 4))],
  }),
  civilising({
    id: 'C96-2a',
    title: 'The sun never sets: a region counts once, a sea never',
    covers: ['C96-2', 'C96-4'],
    world: { red: { areas: ['egypt', 'carthage', 'sahara'], units: { egypt: [['spear', 1]], carthage: [['spear', 1]], sahara: [['spear', 1]], bayOfBengal: [['galley', 1]] } }, blue: { areas: ['greece'] } },
    hand: ['The sun never sets'],
    script: [play('Three areas in Africa count once. The Bay of Bengal touches India, but it is a sea.', event('red', 'The sun never sets', 'red'), gainsGlory('red', 1))],
  }),
  ...[
    { id: 'C151-1a', covers: ['C151-1'], title: 'Alms for the Poor: 2 to everyone with less', glory: [30, 20, 10], gains: [-4, 0, 4], say: 'Red gives 2 to Blue and 2 to Green; Blue gives 2 to Green.' },
    { id: 'C151-2a', covers: ['C151-2'], title: 'Alms for the Poor: nothing between equals', glory: [20, 20, 10], gains: [-2, -2, 4], say: 'Red and Blue have the same and give each other nothing. Both give 2 to Green.' },
    { id: 'C151-3a', covers: ['C151-3'], title: 'Alms for the Poor: nobody gives more than they have', glory: [3, 1, 0], gains: [-3, 0, 3], say: 'Red has only 3: 2 for Green, the poorest, and 1 for Blue. Blue’s 1 goes to Green.' },
  ].map((o) =>
    civilising({
      id: o.id,
      title: o.title,
      covers: o.covers,
      world: { red: { areas: ['rome'] }, blue: { areas: ['greece'] }, glory: { red: o.glory[0], blue: o.glory[1], green: o.glory[2] } },
      hand: ['Alms for the Poor'],
      script: [play(o.say, event('red', 'Alms for the Poor'), gainsGlory('red', o.gains[0]), gainsGlory('blue', o.gains[1]), gainsGlory('green', o.gains[2]))],
    }),
  ),

  {
    id: 'EV-4a',
    title: '∞: at any moment of your own, not at another player’s',
    covers: ['EV-4'],
    start: () => world({ red: { areas: ['rome'] }, blue: { areas: ['greece'] }, markers: [['red', 'production'], ['blue', 'production']], hands: { red: ['Gold Mine', 'Copper Mine'], blue: ['Silver Mine'] } }),
    script: [
      play('Red produces.', flip('red', 'production')),
      refuse('Blue wants to play its Silver Mine in Red’s Production.', event('blue', 'Silver Mine', 'blue'), /turn|own moment|waiting/i),
      play('Red plays its Copper Mine in its own Production.', event('red', 'Copper Mine', 'red'), gainsMoney('red', 5)),
      play('Red ends its Production.', endAction('red')),
      play('Blue produces.', flip('blue', 'production')),
      play('Now Blue’s Silver Mine is played.', event('blue', 'Silver Mine', 'blue'), gainsMoney('blue', 10)),
    ],
  },
  civilising({
    id: 'EV-1a',
    title: 'Playing events: several in one Civilise, each at its moment',
    covers: ['EV-1', 'EV-2', 'EV-3'],
    world: { red: { areas: ['rome'], money: 10 }, blue: { areas: ['greece'] } },
    hand: ['Gold Mine', 'Top Stocks!', 'Brilliant Financier'],
    script: [
      refuse('Brilliant Financier has the letter of Production.', event('red', 'Brilliant Financier', 'red'), /can’t be played in Civilise/),
      play('Red plays its Gold Mine: 30 in Civilise. The card goes to the discard pile.', event('red', 'Gold Mine', 'red'), gainsMoney('red', 30), ...used('Gold Mine')),
      play('And Top Stocks! in the same Civilise: 40 becomes 80.', event('red', 'Top Stocks!', 'red'), gainsMoney('red', 40), ...used('Top Stocks!')),
    ],
  }),
]
