// Glory bought and sold, the glory cards on bought glory, the secret victory
// and who wins.

import { check, gainsGlory, gainsMoney, harvested, play, refuse, until, waitsFor, type EffectCase, type EmpireSpec, type ScriptStep } from '../kit.ts'
import { buyGlory, counted, gloryIs, harvestTotal, over, paid, playCard, position, sell, toBuying, toHarvestCards, winners, type Position } from './parts.ts'

/** Marathas (113): 2 for the most money and 2 for the most land. */
const rich: EmpireSpec = { areas: ['rome'], card: 113, money: 120 }

const buying = (id: string, title: string, covers: string[], start: Position, ...script: ScriptStep[]): EffectCase => ({ id, title, covers, start: () => position(start), script })

/** Red, First player, plays a glory card as the Harvest starts. */
const withCard = (id: string, title: string, covers: string[], card: string, start: Position, say: string, on: 'red' | undefined, ...script: ScriptStep[]): EffectCase => ({
  id,
  title,
  covers,
  start: () => position({ ...start, hands: { red: [card] } }),
  script: [toHarvestCards, play(say, playCard('red', card, on)), ...script],
})

/** Red still has its homeland. */
const lands = (g: { empires: Record<string, { homeland: string | null }> }) => { g.empires.red.homeland = 'rome' }

/** The game's last Harvest: Red passes level 49. */
const last: EmpireSpec = { areas: ['rome'], level: 48, card: 163 }

export const cases: EffectCase[] = [
  buying('BUY-1a', 'Buying glory for 50 money', ['BUY-1', 'BUY-2', 'BUY-6'], { red: rich, blue: { areas: ['greece'], money: 45, card: 85 } },
    toBuying(waitsFor('red')),
    refuse('Red has 120 money. Three glory would cost 150.', buyGlory('red', { red: 3 }), /can't afford 3/),
    play('It buys two, for 100. Only 20 is left, less than Blue’s 45, so Blue takes the 2 glory for the most money and Red the 1 for the second.', buyGlory('red', { red: 2 }), gainsMoney('red', -100), ...paid('money', { red: 1, blue: 2 })),
  ),
  buying('BUY-3a', 'Who buys first', ['BUY-3', 'BUY-7', 'BUY-8'], { red: rich, blue: { areas: ['greece'], money: 60 }, green: { areas: ['honshu'], money: 49 }, orange: { areas: ['egypt'], money: 50 }, edit: (g) => { g.firstPlayer = 'p2' } },
    toBuying(waitsFor('blue')),
    play('Blue is First player. It would rather keep its money. Green has only 49 and isn’t asked: Orange, with 50, is next.', buyGlory('blue', {}), gainsMoney('blue', 0), waitsFor('orange')),
    play('Orange buys one with all it has. Red is last.', buyGlory('orange', { orange: 1 }), gainsMoney('orange', -50), waitsFor('red')),
  ),
  buying('BUY-4a', 'Each empire buys with its own money', ['BUY-4', 'BUY-5'], { red: rich, green: { areas: ['honshu'], owner: 'red', money: 60 }, blue: { areas: ['greece'], money: 90 }, markers: [['blue', 'destiny']] },
    toBuying(waitsFor('red')),
    refuse('Red’s player can’t buy with Blue’s money.', buyGlory('red', { blue: 1 }), /only with your own empires/),
    refuse('Nor two for Green with its 60, though Red has money left.', buyGlory('red', { green: 2 }), /can't afford 2/),
    play('One with Red’s money and one with Green’s.', buyGlory('red', { red: 1, green: 1 }), gainsMoney('red', -50), gainsMoney('green', -50)),
  ),
  // ------------------------------------------------------------ glory cards
  withCard('GLC-1a', 'Glorious Glory! doubles bought glory', ['GLC-1', 'GLC-2'], 'Glorious Glory!', { red: rich, blue: { areas: ['greece'], card: 163, money: 10 } }, 'Red plays Glorious Glory!', undefined,
    until('Glory may be bought.', (s) => s.game.step.kind === 'buyGlory'),
    play('Red buys one: 1, with 2 for the most money and 2 for the most land 5, doubled 10. Blue loses 1 for its homeland, doubled to 2.', buyGlory('red', { red: 1 }), ...paid('money', { red: 2 }), ...paid('homeland', { blue: -1 }), harvestTotal('red', 10), harvestTotal('blue', -2)),
  ),
  withCard('GLC-3a', 'Glory? Humbug! takes bought glory too', ['GLC-3'], 'Glory? Humbug!', { red: rich }, 'Red plays Glory? Humbug!', undefined,
    until('Glory may be bought.', (s) => s.game.step.kind === 'buyGlory'),
    play('Red buys one all the same. Nobody gets any glory, and the 50 money is gone.', buyGlory('red', { red: 1 }), gainsMoney('red', -50), gainsGlory('red', 0), harvestTotal('red', 0)),
  ),
  withCard('GLC-4a', 'Glory? halves what a player gets in all', ['GLC-4'], 'Glory?', { red: { areas: ['rome'], card: 109, money: 10, cities: { rome: 2 } }, green: { areas: ['honshu', 'korea'], owner: 'red', card: 68 }, others: { grey: { areas: ['mysore', 'bihar', 'pandya'], owner: 'red', card: 7, money: 0 } }, blue: { areas: ['greece'], card: 85, money: 30 }, markers: [['blue', 'destiny']], edit: lands }, 'Red plays Glory?', undefined,
    counted('Red’s player has three empires. Red takes 1 for its homeland, Green 2 for the second most land and Grey 3 for India: 6 in all, halved 3. Halved one by one they would have made 1, 1 and 2.', ...paid('homeland', { red: 1 }), ...paid('land areas in world', { green: 2 }), ...paid('all areas in india', { grey: 3 }), harvestTotal('red', 3)),
  ),
  withCard('GLC-5a', 'Glory? on bought glory', ['GLC-5'], 'Glory?', { red: { areas: ['rome'], card: 85, money: 170 } }, 'Red plays Glory?', undefined,
    until('Glory may be bought.', (s) => s.game.step.kind === 'buyGlory'),
    play('Red buys two. With 2 for the most money and 1 lost for its homeland it has 3, halved and rounded 2.', buyGlory('red', { red: 2 }), harvestTotal('red', 2)),
  ),
  withCard('GLC-6a', 'La Gloire pour moi! on bought glory', ['GLC-6'], 'La Gloire pour moi!', { red: { areas: ['rome'], card: 85, money: 170 }, green: { areas: ['honshu'], card: 63, owner: 'red', money: 60 }, markers: [['blue', 'destiny']], edit: lands }, 'Red plays La Gloire pour moi! on its empire Red.', 'red',
    until('Glory may be bought.', (s) => s.game.step.kind === 'buyGlory'),
    play('Red buys one: 1, 2 for the most money and 1 for its homeland make 4, doubled 8. Green, the player’s other empire, buys one too and loses 1 for its homeland: 0, and not doubled.', buyGlory('red', { red: 1, green: 1 }), harvestTotal('red', 8)),
  ),
  withCard('GLC-7a', 'Ride to Glory on bought glory', ['GLC-7'], 'Ride to Glory', { red: { areas: ['rome'], card: 85, money: 170 }, edit: lands }, 'Red plays Ride to Glory.', undefined,
    until('Glory may be bought.', (s) => s.game.step.kind === 'buyGlory'),
    play('Red buys one. 2 for the most money and 1 for its homeland are doubled to 6; the glory it bought stays 1.', buyGlory('red', { red: 1 }), harvestTotal('red', 7)),
  ),
  // ------------------------------------------------------------ hocking
  buying('HOC-1a', 'Selling glory', ['HOC-1', 'HOC-2', 'HOC-4', 'HOC-5'], { red: { areas: ['rome', 'sicily', 'gaul', 'alps'], cities: { rome: 1, sicily: 3, gaul: 1 }, disordered: ['gaul'] }, options: { hocking: true } },
    until('The turn is played past its Harvest. Now glory may be sold.', (s) => s.game.step.kind === 'hocking', waitsFor('red')),
    refuse('Red has three cities, but Gaul’s is in disorder: it can’t sell three.', sell('red', { red: 3 }), /at most 2/),
    play('It sells two, for 5 money each. Blue is next.', sell('red', { red: 2 }), gainsGlory('red', -2), gainsMoney('red', 10), waitsFor('blue')),
    play('Blue sells none.', sell('blue', {}), gainsGlory('blue', 0), gainsMoney('blue', 0), waitsFor('green')),
  ),
  buying('HOC-3a', 'Selling no more glory than you have', ['HOC-3'], { red: { areas: ['rome', 'sicily', 'apulia'], cities: { rome: 1, sicily: 1, apulia: 1 }, card: 68 }, glory: { red: 0 }, blue: { areas: ['greece', 'thracia', 'epirus', 'crete'] }, options: { hocking: true } },
    until('Red had no glory. The Harvest gave it 2, for the second most land.', (s) => s.game.step.kind === 'hocking', gloryIs('red', 2)),
    refuse('It has three cities, but can’t sell three glory.', sell('red', { red: 3 }), /more glory than you have/),
    play('Two it can.', sell('red', { red: 2 }), gloryIs('red', 0), gainsMoney('red', 10)),
  ),
  // ------------------------------------------------------------ secret victory
  ...([[1, true], [2, false]] as const).map(([markers, ends]): EffectCase => ({
    id: ends ? 'SCV-1a' : 'SCV-2a',
    title: ends ? 'Secret victory: more glory than there are markers' : 'Secret victory: the last markers',
    covers: [ends ? 'SCV-1' : 'SCV-2'],
    start: () => position({ red: { areas: ['rome'], card: 113, money: 30 }, blue: { areas: ['greece', 'thracia'] }, green: { areas: ['honshu', 'korea', 'manchuria'] }, options: { secretVictory: true }, edit: (g) => { g.gloryBank = markers } }),
    script: [counted(ends ? 'Red earns 2 for the most money, but only 1 glory marker is left. It gets that one, and the game ends.' : 'Red earns 2 for the most money and takes the last two markers. The game goes on: nobody has asked for more.', gainsGlory('red', markers), over(ends))],
  })),
  buying('SCV-3a', 'Secret victory: lost glory goes back', ['SCV-3'], { red: { areas: ['rome'], card: 163 }, blue: { areas: ['greece'], card: 19 }, green: { areas: ['honshu'], card: 7 }, options: { secretVictory: true }, edit: (g) => { g.gloryBank = 100 } },
    counted('Red loses 1 for its homeland, and nobody earns anything. The marker can be earned again.', gainsGlory('red', -1), check('There are 101 glory markers left', (s) => s.game.gloryBank, 101)),
  ),
  // ------------------------------------------------------------ winning
  buying('WIN-1a', 'Passing the last level ends the game', ['WIN-1', 'WIN-2', 'WIN-3'], { red: last, blue: { areas: ['greece'], age: 6, card: 85, money: 90 }, green: { areas: ['honshu'], age: 6 }, glory: { red: 10, blue: 30, green: 5 }, edit: (g) => { g.empires.red.level = 49; g.empires.red.homeland = 'rome'; g.leaders.s = { id: 's', counter: 's', name: 'Scientist', types: ['scientist'], named: false, empireId: 'red', area: 'rome' } } },
    toBuying(check('Red is past level 49', (s) => s.game.empires.red.level > 49, true), over(false)),
    play('A Scientist brought Red out of the last Dark age, past level 49. The Harvest is still counted: 1 for Red’s homeland. Then Red gains 7 for ending the game, but Blue has more glory and wins.', buyGlory('blue', {}), harvested('red', 'homeland', 1), gainsGlory('red', 8), over(), winners('blue')),
  ),
  ...([
    ['WIN-4a', 'As much glory: the most advanced empire', ['WIN-4'], { red: 38, blue: 39 }, 'Both have 20 glory. Blue’s empire is a level ahead of Red’s.', ['blue']],
    ['WIN-6a', 'As much glory, as advanced', ['WIN-6'], { red: 38, blue: 38 }, 'Both have 20 glory, and their empires are on the same level.', ['red', 'blue']],
  ] as const).map(([id, title, covers, levels, say, who]): EffectCase => ({
    id, title, covers: [...covers],
    start: () => position({ red: { areas: ['rome'], card: 7, level: levels.red }, blue: { areas: ['greece'], card: 19, level: levels.blue }, green: { areas: ['honshu'], card: 73, level: 31 }, glory: { green: 5 }, options: { endAfterTurn: 3 } }),
    script: [counted(`The turn is played to its end, the last by agreement. ${say}`, gloryIs('red', 20), gloryIs('blue', 20), over(), winners(...who))],
  })),
  buying('WIN-5a', 'Both past level 49', ['WIN-5'], { red: { areas: ['rome'], card: 7, level: 48 }, blue: { areas: ['greece'], card: 19, level: 48 }, green: { areas: ['honshu'], card: 73, level: 44 }, glory: { green: 5 }, edit: (g) => { Object.assign(g.empires.blue, { level: 50, passed49At: 1 }); Object.assign(g.empires.red, { level: 50, passed49At: 2 }) } },
    counted('Red and Blue have both passed level 49 this turn, Blue first. Each gains 7 glory and has 27. Blue wins.', gloryIs('red', 27), gloryIs('blue', 27), over(), winners('blue')),
  ),
  buying('WIN-7a', 'An agreed glory total', ['WIN-7'], { red: { areas: ['rome'], card: 113, money: 30 }, blue: { areas: ['greece', 'thracia'] }, green: { areas: ['honshu', 'korea', 'manchuria'] }, glory: { red: 48 }, options: { endAtGlory: 50 } },
    counted('The players agreed to stop at 50 glory. Red had 48 and earns 2.', gloryIs('red', 50), over(), winners('red')),
  ),
  buying('WIN-8a', 'An agreed last turn', ['WIN-8'], { red: { areas: ['rome'] }, blue: { areas: ['greece'], card: 19 }, glory: { blue: 30 }, options: { endAfterTurn: 3 } },
    counted('The players agreed to stop after turn 3, and this is it.', over(), winners('blue')),
  ),
  buying('WIN-9a', 'An agreed age', ['WIN-9'], { red: { areas: ['rome'], level: 21, leaders: { rome: ['scientist'] } }, blue: { areas: ['greece'], card: 19 }, glory: { blue: 30 }, options: { endAtAge: 4 } },
    counted('The players agreed to stop when an empire reaches age 4. A Scientist brings Red out of its Dark age on level 21, and into age 4.', over(), winners('blue')),
  ),
]
