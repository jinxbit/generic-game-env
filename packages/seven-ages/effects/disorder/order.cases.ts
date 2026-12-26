// The ways to put a disordered area back in order.

import { disordered, endAction, endMovement, flip, gainsMoney, holds, look, march, play, refuse, unitsIn, until, battleOver, world, cityIs, check, placeName, type EffectCase, type EmpireSpec, type WorldSpec } from '../kit.ts'
import { adopt, eight } from '../faiths/parts.ts'
import { doing, pay, restore, send, typeIn, urbanise } from './parts.ts'

/** Red, whose capital is far off, starts its Manoeuvre. */
const red = (o: Omit<EmpireSpec, 'areas'> & { areas: string[] }): EmpireSpec => ({ ...o, areas: ['honan', ...o.areas] })
const manoeuvre = (say: string) => play(`Red manoeuvres. ${say}`, flip('red', 'manoeuvre'))
const begins = (spec: { red: EmpireSpec; blue?: EmpireSpec } & Partial<WorldSpec>) => world({ blue: { areas: ['java'] }, markers: [['red', 'manoeuvre'], ['green', 'civilise']], ...spec })

/** One unit too few in an area, and then, with one more from next door, enough. */
const terrain = (o: { id: string; covers: string[]; area: string; from: string; land: string; need: number; age?: number }): EffectCase => ({
  id: o.id,
  title: `Order in ${o.land}${o.age ? ` in age ${o.age}` : ''}`,
  covers: [...o.covers, 'DMA-12', 'DMA-13'],
  start: () => begins({ red: red({ areas: [o.area, o.from], age: o.age ?? 3, disordered: [o.area], units: { [o.area]: [['spear', o.need - 1]], [o.from]: [['spear', 2]] } }) }),
  script: [
    manoeuvre(`${placeName(o.area)}, ${o.land}, is in disorder. Red has ${o.need - 1} unit${o.need === 2 ? '' : 's'} there.`),
    refuse('That is one too few.', restore('red', o.area), new RegExp(`You need ${o.need} units there .*you have ${o.need - 1}`)),
    play(`One more comes from ${placeName(o.from)}.`, march('red', o.from, [o.area], { count: 1 }), unitsIn('red', o.area, o.need)),
    play(`${o.need} are enough. One of them is lost.`, restore('red', o.area), disordered(), unitsIn('red', o.area, o.need - 1)),
  ],
})

/** Red civilises with land in disorder. */
const civilise = (o: { id: string; title: string; covers: string[]; red: EmpireSpec; blue?: EmpireSpec; more?: Partial<WorldSpec>; say: string; script: EffectCase['script'] }): EffectCase => ({
  id: o.id,
  title: o.title,
  covers: o.covers,
  start: () => world({ red: { money: 40, ...o.red }, blue: o.blue ?? { areas: ['java'] }, markers: [['red', 'civilise']], ...o.more }),
  script: [play(`Red civilises. ${o.say}`, flip('red', 'civilise')), ...o.script],
})

export const cases: EffectCase[] = [
  // ------------------------------------------------------------ Manoeuvre: how many
  terrain({ id: 'DMA-1a', covers: ['DMA-1'], area: 'rome', from: 'cisalpine', land: 'fertile land', need: 2 }),
  terrain({ id: 'DMA-2a', covers: ['DMA-2'], area: 'westSiberia', from: 'khalka', land: 'steppe', need: 2 }),
  terrain({ id: 'DMA-2b', covers: ['DMA-2'], area: 'tripolitania', from: 'carthage', land: 'desert', need: 2 }),
  terrain({ id: 'DMA-3a', covers: ['DMA-3'], area: 'gaul', from: 'cisalpine', land: 'a forest', need: 3 }),
  terrain({ id: 'DMA-3b', covers: ['DMA-3'], area: 'lapland', from: 'finland', land: 'tundra', need: 3 }),
  terrain({ id: 'DMA-4a', covers: ['DMA-4'], area: 'burma', from: 'bengal', land: 'jungle', need: 4 }),
  terrain({ id: 'DMA-5a', covers: ['DMA-5'], area: 'apulia', from: 'rome', land: 'mountains', need: 5 }),
  terrain({ id: 'DMA-6a', covers: ['DMA-6'], area: 'gaul', from: 'cisalpine', land: 'a forest', need: 2, age: 6 }),
  {
    id: 'DMA-7a',
    title: 'The rulebook’s Mongols in Armenia',
    covers: ['DMA-7', 'DMA-12', 'DMA-13'],
    start: () => begins({ red: red({ areas: ['armenia', 'syria'], disordered: ['armenia'], cities: { armenia: 1 }, units: { armenia: [['spear', 1]], syria: [['spear', 6]] } }) }),
    script: [
      manoeuvre('Armenia, mountains with a city of 1, is in disorder. Red has one unit there: it needs 2, 3 for the mountains and 1 for the city.'),
      play('Four units come from Syria.', march('red', 'syria', ['armenia'], { count: 4 })),
      refuse('That makes 5.', restore('red', 'armenia'), /You need 6 units there .*you have 5/),
      play('A fifth comes.', march('red', 'syria', ['armenia'], { count: 1 })),
      play('Armenia is in order, and one unit is lost.', restore('red', 'armenia'), disordered(), unitsIn('red', 'armenia', 5)),
    ],
  },
  {
    id: 'DMA-8a',
    title: 'The rulebook’s Mongols with a Catapult and a fort',
    covers: ['DMA-8', 'DMA-11', 'DMA-16'],
    start: () => begins({ red: red({ areas: ['armenia', 'syria'], disordered: ['armenia'], cities: { armenia: 1 }, forts: ['armenia'], units: { armenia: [['spear', 3]], syria: [['catapult', 1], ['spear', 1]] } }) }),
    script: [
      manoeuvre('Armenia, mountains with a city of 1 and a fort, is in disorder. With 3 units and the fort it has 4 of the 6 it needs.'),
      refuse('That is too few.', restore('red', 'armenia'), /You need 6 units there .*you have 4/),
      play('A Catapult comes from Syria: now the city doesn’t count, and 5 are enough.', march('red', 'syria', ['armenia'], { type: 'catapult' })),
      play('Armenia is in order. With the fort there no unit is lost.', restore('red', 'armenia'), disordered(), unitsIn('red', 'armenia', 4)),
    ],
  },
  ...(['cannon', 'artillery', 'battleship', 'bomber'] as const).map((type, i): EffectCase => {
    const name = { cannon: 'a Cannon', artillery: 'an Artillery', battleship: 'a Battleship in port', bomber: 'a Bomber' }[type]
    return {
      id: `DMA-8${'bcde'[i]}`,
      title: `Order in a city with ${name}`,
      covers: ['DMA-8'],
      start: () => begins({ red: red({ areas: ['rome', 'sicily'], age: 7, disordered: ['rome', 'sicily'], cities: { rome: 3, sicily: 3 }, units: { rome: [['rifle', 1], [type, 1]], sicily: [['rifle', 2]] } }) }),
      script: [
        manoeuvre(`Rome and Sicily are both in disorder, with a city of 3. In Rome there are a Rifle and ${name}, in Sicily two Rifles.`),
        refuse('In Sicily 2 units are too few.', restore('red', 'sicily'), /You need 5 units there/),
        play('In Rome the city doesn’t count, and 2 are enough.', restore('red', 'rome'), disordered('sicily'), unitsIn('red', 'rome', 1)),
      ],
    }
  }),
  ...([['dacia', 'thracia', 'a', 'over the river'], ['apulia', 'sicily', 'b', 'over the crossing arrow']] as const).map(([from, to, letter, how]): EffectCase => ({
    id: `DMA-9${letter}`,
    title: `Order with units that came ${how}`,
    covers: ['DMA-9'],
    start: () => begins({ red: red({ areas: [from, to], disordered: [to], units: { [from]: [['spear', 3]], [to]: [['spear', 1]] } }) }),
    script: [
      manoeuvre(`${placeName(to)}, fertile land, is in disorder.`),
      play(`A unit comes from ${placeName(from)}, ${how}.`, march('red', from, [to], { count: 1 })),
      refuse('Now 2 units are one too few.', restore('red', to), /You need 3 units there .*you have 2/),
      play('Another comes. That asks no more units than the first did.', march('red', from, [to], { count: 1 })),
      play('3 are enough.', restore('red', to), disordered(), unitsIn('red', to, 2)),
    ],
  })),
  {
    id: 'DMA-10a',
    title: 'Order with units that landed',
    covers: ['DMA-10'],
    start: () => begins({ red: red({ areas: ['rome', 'sicily'], disordered: ['sicily'], units: { rome: [['spear', 3], ['galley', 2]], sicily: [['spear', 1]] } }) }),
    script: [
      manoeuvre('Sicily, fertile land, is in disorder.'),
      play('A Galley lands a unit from Rome there. With the ship that makes 3.', send('red', 'rome', ['centralMediterranean', 'sicily'], [['spear', 1], ['galley', 1]]), unitsIn('red', 'sicily', 3)),
      refuse('Now it takes 4.', restore('red', 'sicily'), /You need 4 units there .*you have 3/),
      play('Another Galley and unit land.', send('red', 'rome', ['centralMediterranean', 'sicily'], [['spear', 1], ['galley', 1]]), unitsIn('red', 'sicily', 5)),
      play('5 are enough.', restore('red', 'sicily'), disordered(), unitsIn('red', 'sicily', 4)),
    ],
  },
  {
    id: 'DMA-28a',
    title: 'Order with units that came over a river and an arrow',
    covers: ['DMA-28'],
    start: () => begins({ red: red({ areas: ['thracia', 'dacia', 'asiaMinor'], disordered: ['thracia'], units: { thracia: [['spear', 1]], dacia: [['spear', 3]], asiaMinor: [['sword', 2]] } }) }),
    script: [
      manoeuvre('Thracia, fertile land, is in disorder.'),
      play('A unit comes from Dacia, over the river.', march('red', 'dacia', ['thracia'], { count: 1 })),
      play('Another comes from Asia Minor, over the crossing arrow.', march('red', 'asiaMinor', ['thracia'], { count: 1 }), unitsIn('red', 'thracia', 3)),
      refuse('For the river alone 3 would be enough. With the arrow it takes 4.', restore('red', 'thracia'), /You need 4 units there .*you have 3/),
      play('A second one comes from Dacia.', march('red', 'dacia', ['thracia'], { count: 1 })),
      play('4 are enough.', restore('red', 'thracia'), disordered(), unitsIn('red', 'thracia', 3)),
    ],
  },
  {
    id: 'DMA-29a',
    title: 'Order with a ship that landed alone',
    covers: ['DMA-29'],
    start: () => begins({ red: red({ areas: ['rome', 'sicily'], age: 7, disordered: ['sicily'], units: { rome: [['rifle', 1]], sicily: [['rifle', 2]], centralMediterranean: [['cruiser', 2]] } }) }),
    script: [
      manoeuvre('Sicily, fertile land, is in disorder. Two Cruisers are at sea next to it.'),
      play('One of them goes there: 3 units.', march('red', 'centralMediterranean', ['sicily'], { type: 'cruiser', count: 1 }), unitsIn('red', 'sicily', 3)),
      refuse('It came from the sea, so now it takes 4.', restore('red', 'sicily'), /You need 4 units there .*you have 3/),
      play('The other one goes there too.', march('red', 'centralMediterranean', ['sicily'], { type: 'cruiser', count: 1 })),
      play('4 are enough.', restore('red', 'sicily'), disordered(), unitsIn('red', 'sicily', 3)),
    ],
  },
  {
    id: 'DMA-11a',
    title: 'Order with a fort',
    covers: ['DMA-11', 'DMA-16'],
    start: () => begins({ red: red({ areas: ['rome', 'sicily'], disordered: ['rome', 'sicily'], forts: ['rome'] }) }),
    script: [
      manoeuvre('Rome and Sicily are in disorder. Red has one unit in each, and a fort in Rome.'),
      refuse('In Sicily one unit is too few.', restore('red', 'sicily'), /You need 2 units there/),
      play('In Rome the fort is the second. No unit is lost.', restore('red', 'rome'), disordered('sicily'), unitsIn('red', 'rome', 1)),
    ],
  },
  // ------------------------------------------------------------ Manoeuvre: what it costs
  {
    id: 'DMA-14a',
    title: 'Which unit is lost',
    covers: ['DMA-14'],
    start: () => begins({ red: red({ areas: ['rome', 'sicily'], disordered: ['rome'], units: { rome: [['spear', 1], ['archer', 1], ['sword', 1]] } }) }),
    script: [
      manoeuvre('Rome is in disorder. There are a Spear, an Archer and a Sword.'),
      refuse('The unit in Sicily can’t be the one.', restore('red', 'rome', 'spear', 'sicily'), /Choose one of the units there/),
      play('Red gives up the Archer.', restore('red', 'rome', 'archer'), disordered(), typeIn('red', 'rome', 'archer', 0), typeIn('red', 'rome', 'spear', 1), typeIn('red', 'rome', 'sword', 1)),
    ],
  },
  {
    id: 'DMA-15a',
    title: 'Not the last unit on the ground',
    covers: ['DMA-15'],
    start: () => begins({ red: red({ areas: ['rome'], age: 7, disordered: ['rome'], units: { rome: [['rifle', 1], ['fighter', 1]] } }) }),
    script: [
      manoeuvre('Rome is in disorder. There are a Rifle and a Fighter.'),
      refuse('Red wants to give up the Rifle: that would leave Rome to an aircraft alone.', restore('red', 'rome', 'rifle'), /land can’t be left to aircraft alone/),
      play('So it is the Fighter.', restore('red', 'rome'), disordered(), typeIn('red', 'rome', 'rifle', 1), typeIn('red', 'rome', 'fighter', 0)),
    ],
  },
  {
    id: 'DMA-17a',
    title: 'A Populist brings order',
    covers: ['DMA-17', 'DMA-18'],
    start: () => begins({ red: red({ areas: ['apulia', 'gaul', 'cisalpine'], disordered: ['apulia', 'gaul'], cities: { apulia: 3 }, leaders: { apulia: ['populist'], cisalpine: ['populist'] }, units: { cisalpine: [['spear', 2]] } }) }),
    script: [
      manoeuvre('Apulia, mountains with a city of 3, and Gaul are in disorder. A Populist is in Apulia, another in Cis-Alpine.'),
      play('A unit goes from Cis-Alpine to Gaul with its Populist.', march('red', 'cisalpine', ['gaul'], { count: 1, leaders: true })),
      play('The Populist in Apulia brings order, with one unit where 8 would be needed. It isn’t lost.', restore('red', 'apulia'), disordered('gaul'), unitsIn('red', 'apulia', 1)),
      play('So does the one who has just come to Gaul.', restore('red', 'gaul'), disordered(), unitsIn('red', 'gaul', 2)),
    ],
  },
  // ------------------------------------------------------------ Manoeuvre: when and where
  {
    id: 'DMA-19a',
    title: 'Order after all movement',
    covers: ['DMA-13', 'DMA-19', 'DMA-20'],
    start: () => begins({ red: red({ areas: ['rome', 'sicily', 'cisalpine'], disordered: ['rome', 'sicily', 'cisalpine'], units: { rome: [['spear', 2]], sicily: [['spear', 2]], cisalpine: [['spear', 2]] } }) }),
    script: [
      manoeuvre('Rome, Sicily and Cis-Alpine are in disorder, with 2 units in each.'),
      play('Order in Rome.', restore('red', 'rome'), disordered('sicily', 'cisalpine'), unitsIn('red', 'rome', 1)),
      refuse('Now no unit can move any more.', march('red', 'cisalpine', ['gaul'], { count: 1 }), /Movement is over/),
      play('Order in Sicily.', restore('red', 'sicily'), disordered('cisalpine'), unitsIn('red', 'sicily', 1)),
      play('And in Cis-Alpine.', restore('red', 'cisalpine'), disordered(), unitsIn('red', 'cisalpine', 1)),
    ],
  },
  {
    id: 'DMA-21a',
    title: 'Order before the battles, or not at all',
    covers: ['DMA-21', 'DMA-27'],
    start: () => begins({ red: red({ areas: ['rome', 'cisalpine'], disordered: ['rome'], units: { rome: [['spear', 2]], ...eight('cisalpine') } }), blue: { areas: ['java', 'gaul'] } }),
    script: [
      manoeuvre('Rome is in disorder, with 2 units.'),
      play('Seven units attack Gaul, which is Blue’s.', march('red', 'cisalpine', ['gaul'], { count: 7 })),
      play('Red has finished moving. It leaves Rome in disorder.', endMovement('red'), doing('conflicts', 'The battle begins')),
      refuse('Now it is too late for order in Rome.', restore('red', 'rome'), /not manoeuvring/),
      until('The battle is fought out, and the action is over.', battleOver, holds('red', 'gaul'), check('Rome is still in disorder', (s) => s.game.areas.rome.disordered), doing('flip', 'The next action comes up')),
    ],
  },
  {
    id: 'DMA-22a',
    title: 'No order in another empire’s land',
    covers: ['DMA-22'],
    start: () => begins({ red: red({ areas: ['cisalpine'], leaders: { cisalpine: ['populist'] }, units: { cisalpine: [['spear', 8]] } }), blue: { areas: ['java', 'rome'], disordered: ['rome'] } }),
    script: [
      manoeuvre('Rome is Blue’s, and in disorder.'),
      play('Seven units go there with a Populist.', march('red', 'cisalpine', ['rome'], { count: 7, leaders: true })),
      refuse('Rome wasn’t Red’s when the action began.', restore('red', 'rome'), /controlled when the Manoeuvre began/),
    ],
  },
  ...([['DMA-23', 'a Strategist'], ['DMA-24', 'a World war']] as const).map(([effect, why]): EffectCase => {
    const war = effect === 'DMA-24'
    return {
      id: `${effect}a`,
      title: `Order in land just taken: the extra movement of ${why}`,
      covers: [effect, 'DMA-26'],
      start: () => begins({ red: red({ areas: ['cisalpine', 'sicily'], age: 7, disordered: ['sicily'], ...(war ? { has: ['worldWar'] } : { leaders: { cisalpine: ['strategist'] } }), units: { cisalpine: [['rifle', 8]], sicily: [['rifle', 2]] } }), blue: { areas: ['java', 'rome'], age: 7, disordered: ['rome'] } }),
      script: [
        manoeuvre(`Rome is Blue’s. Rome and Red’s Sicily are in disorder.${war ? ' There is a World war: Red moves twice.' : ''}`),
        play(`Seven units go to Rome${war ? '' : ' with their Strategist'}.`, march('red', 'cisalpine', ['rome'], { count: 7, ...(war ? {} : { leaders: true }) })),
        refuse('Rome wasn’t Red’s when this movement began: no order there yet.', restore('red', 'rome'), /controlled when the Manoeuvre began/),
        play('Red has finished moving.', endMovement('red')),
        until(`The battle is fought out. ${war ? 'Red may move a second time' : 'The units with the Strategist may move once more'}: a new Manoeuvre.`, battleOver, holds('red', 'rome'), doing('move', 'Red moves again'), disordered('rome', 'sicily')),
        play('Now Rome is Red’s from the start. Its units there bring order.', restore('red', 'rome'), disordered('sicily')),
        play('So do the 2 in Sicily, which Red held all along.', restore('red', 'sicily'), disordered(), unitsIn('red', 'sicily', 1)),
      ],
    }
  }),
  {
    id: 'DMA-25a',
    title: 'A landing no longer counts in the second movement',
    covers: ['DMA-25'],
    start: () => begins({ red: red({ areas: ['rome', 'sicily', 'thracia', 'dacia'], age: 7, has: ['worldWar'], disordered: ['sicily', 'thracia'], units: { rome: [['rifle', 2], ['cruiser', 1]], sicily: [['rifle', 1]], thracia: [['rifle', 1]], dacia: [['rifle', 2]] } }) }),
    script: [
      manoeuvre('There is a World war: it moves twice. Sicily and Thracia are in disorder, with one unit in each.'),
      play('A Cruiser lands a unit from Rome in Sicily: 3 units there now.', send('red', 'rome', ['centralMediterranean', 'sicily'], [['rifle', 1], ['cruiser', 1]]), unitsIn('red', 'sicily', 3)),
      play('A unit crosses the river from Dacia to Thracia: 2 there.', march('red', 'dacia', ['thracia'], { count: 1 }), unitsIn('red', 'thracia', 2)),
      refuse('In Sicily it takes 4 for now: units landed there.', restore('red', 'sicily'), /You need 4 units there .*you have 3/),
      refuse('And 3 in Thracia, where one crossed a river.', restore('red', 'thracia'), /You need 3 units there .*you have 2/),
      play('Red has finished its first movement.', endMovement('red'), doing('move', 'Red moves again')),
      play('The second is a new Manoeuvre. 2 are enough in Sicily.', restore('red', 'sicily'), disordered('thracia'), unitsIn('red', 'sicily', 2)),
      play('And in Thracia.', restore('red', 'thracia'), disordered(), unitsIn('red', 'thracia', 1)),
    ],
  },
  // ------------------------------------------------------------ Civilise
  civilise({
    id: 'DPA-1a', title: 'Paying for order', covers: ['DPA-1', 'DPA-2', 'DPA-11'], red: { areas: ['rome', 'egypt', 'sicily', 'cyrenaica'], cities: { egypt: 3 }, disordered: ['egypt', 'sicily', 'cyrenaica'] }, say: 'Egypt, Sicily and Cyrenaica are in disorder, with one unit in each.',
    script: [
      play('Egypt costs 3, 2 for its grain and 3 for its city.', pay('red', 'egypt'), gainsMoney('red', -8), disordered('sicily', 'cyrenaica'), unitsIn('red', 'egypt', 1)),
      play('Sicily would pay 3 and Cyrenaica, a desert, nothing: 5 each.', pay('red', 'sicily', 'cyrenaica'), gainsMoney('red', -10), disordered()),
    ],
  }),
  civilise({
    id: 'DPA-1b', title: 'Paying for order in age 7', covers: ['DPA-1'], red: { areas: ['rome', 'arabia', 'gaul'], age: 7, cities: { arabia: 3, gaul: 5 }, disordered: ['arabia', 'gaul'] }, say: 'Arabia and Gaul are in disorder.',
    script: [play('Arabia costs 4 for its oil and 3 for its city; Gaul, a forest that is fertile now, 3 and 5.', pay('red', 'arabia', 'gaul'), gainsMoney('red', -15), disordered())],
  }),
  civilise({ id: 'DPA-3a', title: 'Paying where a Populist is', covers: ['DPA-3'], red: { areas: ['rome', 'sicily'], cities: { sicily: 5 }, disordered: ['sicily'], leaders: { sicily: ['populist'] } }, say: 'Sicily is in disorder, with a city of 5 and a Populist.', script: [play('It costs 3 and 5, not twice that.', pay('red', 'sicily'), gainsMoney('red', -8), disordered())] }),
  civilise({
    id: 'DPA-4a', title: 'The rulebook’s Ukraine and Cyrenaica', covers: ['DPA-4', 'DPA-5', 'DPA-6'], red: { areas: ['rome', 'ukraine', 'cyrenaica'], age: 7, has: ['judaism', 'industrialRevolution'], cities: { ukraine: 7 }, temples: { ukraine: 'judaism' }, disordered: ['ukraine', 'cyrenaica'] }, more: { options: { deusVult: true } }, say: 'Ukraine has a city of 7 and a temple, and Red the Industrial Revolution. Ukraine and Cyrenaica are in disorder.',
    script: [play('Ukraine costs 3, 2 for grain and twice 7, halved for the temple: 9½. Cyrenaica costs 5. Together 14½, rounded to 15.', pay('red', 'ukraine', 'cyrenaica'), gainsMoney('red', -15), disordered())],
  }),
  civilise({ id: 'DPA-7a', title: 'An Autocracy pays the full price', covers: ['DPA-7'], red: { areas: ['rome', 'sicily'], has: ['autocracy'], cities: { sicily: 5 }, disordered: ['sicily'] }, say: 'It is an Autocracy, whose income is halved. Sicily is in disorder, with a city of 5.', script: [play('It costs 8 all the same.', pay('red', 'sicily'), gainsMoney('red', -8), disordered())] }),
  civilise({ id: 'DPA-8a', title: 'What a card pays in Production doesn’t count', covers: ['DPA-8'], red: { areas: ['rome', 'sicily'], card: 158, age: 2, cities: { sicily: 5 }, disordered: ['sicily'] }, say: 'It plays the Lydians, whose cities pay 1 more in Production. Sicily is in disorder, with a city of 5.', script: [play('It costs 3 and 5.', pay('red', 'sicily'), gainsMoney('red', -8), disordered())] }),
  civilise({
    id: 'DPA-9a', title: 'What can’t be paid for', covers: ['DPA-9', 'DPA-10'], red: { areas: ['rome', 'sicily', 'cisalpine', 'corsicaSardinia'], money: 9, disordered: ['sicily', 'cisalpine'] }, blue: { areas: ['greece'], disordered: ['greece'] }, say: 'It has 9 money. Sicily and Cis-Alpine are in disorder, and so is Greece, which is Blue’s.',
    script: [
      refuse('Sicily and Cis-Alpine cost 10.', pay('red', 'sicily', 'cisalpine'), /costs 10; .* have 9/),
      refuse('Greece isn’t Red’s.', pay('red', 'greece'), /isn’t a disordered area of/),
      refuse('Rome is calm.', pay('red', 'rome'), /isn’t a disordered area of/),
      play('Sicily alone costs 5.', pay('red', 'sicily'), gainsMoney('red', -5), disordered('cisalpine', 'greece')),
    ],
  }),
  civilise({
    id: 'DPA-12a', title: 'Order first, then a city', covers: ['DPA-12', 'DPA-13'], red: { areas: ['rome', 'sicily', 'cisalpine'], disordered: ['sicily', 'cisalpine'] }, say: 'Sicily and Cis-Alpine are in disorder.',
    script: [
      play('It pays for order in Sicily.', pay('red', 'sicily'), gainsMoney('red', -5)),
      play('Now Sicily can have a city.', urbanise('red', 'sicily'), cityIs('sicily', 1)),
      refuse('After that it is too late to pay for Cis-Alpine.', pay('red', 'cisalpine'), /Too late to disorder/),
      play('It stays in disorder.', endAction('red'), disordered('cisalpine')),
    ],
  }),
  civilise({
    id: 'DPA-14a', title: 'Order comes after adopting', covers: ['DPA-14'], red: { areas: ['rome'], disordered: ['rome'] }, blue: { areas: ['apulia'], has: ['judaism'] }, say: 'Rome is in disorder. Blue, next door, has Judaism.',
    script: [
      refuse('With land in disorder Red can’t adopt it.', adopt('red', 'judaism', 'blue'), /may be disordered/),
      play('It pays for order in Rome.', pay('red', 'rome'), disordered()),
      refuse('Now it is too late in this Civilise to adopt.', adopt('red', 'judaism', 'blue'), /Too late to adopt/),
    ],
  }),
  // ------------------------------------------------------------ by itself
  ...([false, true] as const).map((kingdoms): EffectCase => ({
    id: kingdoms ? 'DGO-3a' : 'DGO-2a',
    title: kingdoms ? 'A discarded empire leaves calm kingdoms' : 'A discarded empire leaves no disorder',
    covers: [kingdoms ? 'DGO-3' : 'DGO-2'],
    start: () => world({ red: { areas: ['rome', 'sicily'], disordered: ['rome', 'sicily'] }, blue: { areas: ['greece'], disordered: ['greece'] }, markers: [['red', 'discard'], ['blue', 'discard']], options: { neutralKingdoms: kingdoms } }),
    script: [
      look('Red’s two areas are in disorder, and so is Blue’s.', disordered('rome', 'sicily', 'greece')),
      play('Red turns over its Discard marker: its empire is discarded.', flip('red', 'discard'), check(kingdoms ? 'Rome and Sicily are neutral kingdoms' : 'Nobody holds Rome and Sicily', (s) => [s.game.areas.rome.heldBy, s.game.areas.sicily.heldBy], kingdoms ? ['kingdom', 'kingdom'] : [null, null]), disordered('greece')),
    ],
  })),
]
