// Retreats, what Tacticians and Strategists do in a battle, and what the
// battle leaves behind: elites, disorder, cities, capitals and treasuries.

import type { GameData } from '../../src/types.ts'
import { answer, check, cityIs, endMovement, flip, gainsMoney, hasElites, play, refuse, waitsFor, world, type EffectCase } from '../kit.ts'
import { attack, battleAsks, between, CARD, commit, conflictOf, field, fightIn, fortIn, has, hasMoney, heldBy, inDisorder, invade, leadersIn, loses, markers, over, pickAgain, retreat, round, roundsFought, send, stay, totals, type Army } from './parts.ts'

/** Red commits its whole army and beats a Spear; Red now has a conflict disorder marker, so Blue may retreat. */
const redSpent = (army: Army = [['sword', 2]]) => round(army, [['spear', 1]], {}, loses('red', 0), loses('blue', 1), markers(1, 0))
/** Blue has lost its capital: Honshu is an ordinary city. */
const noCapital = (g: GameData) => {
  g.empires.blue.capital = null
  g.areas.honshu.capitalOf = null
}
const SHIPS = { markers: [['red', 'manoeuvre']] as [['red', 'manoeuvre']], deck: [CARD] }

/** Blue holds Rome alone against five Swords and loses it in one round. */
const fall = (blue: object, army: Army = [['spear', 1]], red: object = {}) => field([['sword', 4]], army, { red, blue })
const falls = (army: Army = [['spear', 1]]) => [...attack([['sword', 4]]), play(`Red commits all four Swords; Blue’s ${army[0][1] === 1 ? 'only unit is' : 'units are'} beaten.`, commit('red', [['sword', 4]]))]

export const cases: EffectCase[] = [
  // ---------------------------------------------------------------- retreat
  {
    id: 'RET-1a', title: 'The enemy has a marker: you may retreat before the next cards', covers: ['RET-1', 'RET-2', 'RET-5', 'RET-12'],
    start: () => field([['sword', 2]], [['spear', 1], ['sword', 2]], { blue: { areas: ['honshu', 'rome', 'apulia'] } }),
    script: [
      ...attack([['sword', 2]], {}, battleAsks('commit', 'Nobody has a marker: no retreat is offered')),
      refuse('Blue can’t retreat now.', retreat('blue'), /no retreat decision now/),
      ...redSpent(),
      play('Only Blue is asked: Red has no Tactician. Blue retreats to Apulia, and Red holds Rome.', retreat('blue'), loses('blue', 0), has('blue', 'rome', []), has('blue', 'apulia', ['spear', 'sword', 'sword']), heldBy('rome', 'red'), over),
    ],
  },
  {
    id: 'RET-1b', title: 'Staying is a choice too', covers: ['RET-1'],
    start: () => field([['sword', 2]], [['spear', 1], ['sword', 2]], { blue: { areas: ['honshu', 'rome', 'apulia'] } }),
    script: [...attack([['sword', 2]]), ...redSpent().slice(0, 1), { ...redSpent()[1], checks: [...redSpent()[1].checks, waitsFor('blue'), battleAsks('retreat', 'Blue is asked whether it retreats')] }, play('Blue stays, and the next round begins.', stay('blue'), battleAsks('commit', 'Both sides have new cards'))],
  },
  {
    id: 'RET-3a', title: 'With a Tactician your own marker is enough', covers: ['RET-3'],
    start: () => field([['sword', 2]], [['spear', 1], ['sword', 2]], { red: { leaders: { cisalpine: ['tactician'] } } }),
    script: [
      ...attack([['sword', 2]], { leaders: true }),
      play('Red keeps its card.', pickAgain('red', false)),
      ...round([['sword', 2]], [['spear', 1]], {}, markers(1, 0), waitsFor('red')),
      play('Red retreats to Cis-Alpine, its Tactician too. Blue holds Rome.', retreat('red'), has('red', 'cisalpine', ['spear', 'sword', 'sword']), leadersIn('red', 'cisalpine', 1), heldBy('rome', 'blue'), over),
    ],
  },
  {
    id: 'RET-4a', title: 'Both may: the empire that acts decides first', covers: ['RET-4', 'DSO-2'],
    start: () => field([['spear', 1], ['sword', 2]], [['sword', 1], ['spear', 1]], { blue: { areas: ['honshu', 'rome', 'apulia'] } }),
    script: [
      ...attack([['spear', 1], ['sword', 2]]),
      ...round([['spear', 1]], [['sword', 1]], {}, loses('red', 1)),
      play('Red commits both Swords against Blue’s last fresh unit, the Spear. Both sides are now spent.', commit('red', [['sword', 2]]), loses('blue', 1), markers(1, 1), waitsFor('red')),
      play('Red stays. Now Blue may decide.', stay('red'), waitsFor('blue')),
      play('Blue retreats.', retreat('blue'), has('blue', 'apulia', ['spear', 'sword']), over),
    ],
  },
  {
    id: 'RET-6a', title: 'The units may go different ways', covers: ['RET-6'],
    start: () => between('cisalpine', 'gaul', [['sword', 2]], [['spear', 1], ['sword', 1], ['archer', 1]], { blue: { areas: ['honshu', 'gaul', 'gascony', 'burgundy'] } }),
    script: [
      ...invade('cisalpine', ['gaul'], [['sword', 2]]),
      ...redSpent(),
      play('Blue sends the Sword to Gascony and the Archer to Burgundy.', retreat('blue', { sword: 'gascony', archer: 'burgundy' }), has('blue', 'gascony', ['spear', 'sword']), has('blue', 'burgundy', ['archer', 'spear'])),
    ],
  },
  {
    id: 'RET-7a', title: 'Not where another empire’s units stand; with nowhere to go they are lost', covers: ['RET-7', 'RET-8'],
    start: () => field([['sword', 2]], [['spear', 1], ['sword', 2]], { blue: { areas: ['honshu', 'rome', 'apulia'], leaders: { rome: ['artist'] } }, world: { green: { areas: ['java'], units: { apulia: [['spear', 1]] } }, edit: (g) => void (g.areas.apulia.heldBy = 'blue') } }),
    script: [
      ...attack([['sword', 2]]),
      ...redSpent(),
      play('Green’s Spear stands in Apulia beside Blue’s, so Blue can’t go there: its two Swords and its Artist are lost.', retreat('blue'), loses('blue', 2), leadersIn('blue', 'apulia', 0), leadersIn('blue', 'rome', 0)),
    ],
  },
  {
    id: 'RET-9a', title: 'Ships get away to a sea of their own, land units don’t go with them', covers: ['RET-9', 'RET-12'],
    start: () => field([['sword', 2]], [['spear', 1], ['galley', 1], ['sword', 1]], { blue: { areas: ['carthage', 'rome'], units: { westernMediterranean: [['galley', 1]] }, leaders: { rome: ['artist'] } } }),
    script: [
      ...attack([['sword', 2]]),
      ...redSpent(),
      play('Blue’s Galley sails to the Western Mediterranean. The Sword is lost; the Artist sails with the Galley.', retreat('blue'), has('blue', 'westernMediterranean', ['galley', 'galley']), leadersIn('blue', 'westernMediterranean', 1), loses('blue', 1)),
    ],
  },
  {
    id: 'RET-10a', title: 'Not over a crossing arrow that enemy ships hold', covers: ['RET-10'],
    start: () => between('rome', 'apulia', [['sword', 3]], [['spear', 1], ['sword', 2]], { red: { units: { centralMediterranean: [['galley', 1]] } }, blue: { areas: ['honshu', 'apulia', 'sicily'] } }),
    script: [...invade('rome', ['apulia'], [['sword', 3]]), ...redSpent([['sword', 3]]), play('Red’s Galley holds the Central Mediterranean, so Blue can’t cross to Sicily: its Swords are lost.', retreat('blue'), loses('blue', 2))],
  },
  {
    id: 'RET-10b', title: 'Without the ships they cross', covers: ['RET-10'],
    start: () => between('rome', 'apulia', [['sword', 3]], [['spear', 1], ['sword', 2]], { blue: { areas: ['honshu', 'apulia', 'sicily'] } }),
    script: [...invade('rome', ['apulia'], [['sword', 3]]), ...redSpent([['sword', 3]]), play('Blue’s Swords cross to Sicily.', retreat('blue'), has('blue', 'sicily', ['spear', 'sword', 'sword']))],
  },
  ...([['a', false], ['b', true]] as const).map(([x, rutters]): EffectCase => ({
    id: `RET-11${x}`, title: rutters ? 'With Rutters it may' : 'A fleet without Rutters can’t flee into the ocean', covers: ['RET-11'],
    start: () =>
      world({
        red: { areas: ['england'], age: 5, units: { england: [['spear', 1], ['shipOfTheLine', 3]] } },
        blue: { areas: ['quebec'], age: 5, has: rutters ? ['rutters'] : [], units: { bayOfBiscay: [['galley', 1], ['shipOfTheLine', 2]], northAtlantic: [['shipOfTheLine', 1]] } },
        green: { areas: ['java'] }, ...SHIPS,
      }),
    script: [
      ...invade('england', ['bayOfBiscay'], [['shipOfTheLine', 3]]),
      ...round([['shipOfTheLine', 3]], [['galley', 1]], {}, markers(1, 0)),
      play(rutters ? 'Blue’s two ships sail to the fleet in the North Atlantic.' : 'Blue’s fleet in the North Atlantic is next door, but the two ships may not enter an ocean: they are lost.', retreat('blue'), loses('blue', rutters ? 0 : 2)),
    ],
  })),
  // ---------------------------------------------------------------- leaders
  {
    id: 'LED-1a', title: 'A Tactician may put its card back and must use the second', covers: ['LED-1', 'LED-2'],
    start: () => field([['sword', 2]], [['sword', 2]], { red: { leaders: { cisalpine: ['tactician'] } }, blue: { leaders: { rome: ['tactician'] } } }),
    script: [
      ...attack([['sword', 2]], { leaders: true }, waitsFor('red'), battleAsks('redraw', 'Red’s Tactician may pick another card')),
      play('Red puts its card on the discard pile and picks another. Now Blue’s Tactician may.', pickAgain('red'), check('One card was discarded', (now, before) => now.game.discard.length - before.game.discard.length, 1), waitsFor('blue')),
      refuse('Red can’t pick a third.', pickAgain('red'), /no card to pick again/),
      play('Blue keeps its card.', pickAgain('blue', false), battleAsks('commit', 'Both sides may commit')),
    ],
  },
  {
    id: 'LED-3a', title: 'A tie: the side that committed its Tactician loses nothing', covers: ['LED-3'],
    start: () => field([['sword', 2]], [['sword', 3]], { red: { leaders: { cisalpine: ['tactician'] } } }),
    script: [
      ...attack([['sword', 2]], { leaders: true }),
      play('Red keeps its card.', pickAgain('red', false)),
      ...round([['sword', 1]], [['sword', 1]], { red: { tactician: true } }, totals(8, 8), loses('red', 0), loses('blue', 1), leadersIn('red', 'rome', 1)),
      play('In the next round the Tactician may be used again.', pickAgain('red')),
      play('Red commits its last Sword and the Tactician once more.', commit('red', [['sword', 1]], { tactician: true })),
      play('Blue commits a Sword: another tie, and again only Blue loses.', commit('blue', [['sword', 1]]), loses('red', 0), loses('blue', 1), leadersIn('red', 'rome', 1)),
    ],
  },
  {
    id: 'LED-3b', title: 'A tie without committing it: both lose their units', covers: ['LED-3', 'LED-5'],
    start: () => field([['sword', 3]], [['sword', 3]], { red: { leaders: { cisalpine: ['tactician'] } } }),
    script: [...attack([['sword', 3]], { leaders: true }), play('Red keeps its card.', pickAgain('red', false)), ...round([['sword', 1]], [['sword', 1]], {}, loses('red', 1), loses('blue', 1), leadersIn('red', 'rome', 1))],
  },
  {
    id: 'LED-4a', title: 'A Tactician committed to a lost round is lost', covers: ['LED-4'],
    start: () => field([['spear', 1], ['sword', 2]], [['sword', 3]], { red: { leaders: { cisalpine: ['tactician', 'tactician'] } } }),
    script: [...attack([['spear', 1], ['sword', 2]], { leaders: true }), play('Red keeps its card.', pickAgain('red', false)), ...round([['spear', 1]], [['sword', 1]], { red: { tactician: true } }, loses('red', 1), loses('blue', 0), leadersIn('red', 'rome', 1))],
  },
  {
    id: 'LED-5a', title: 'One held back is safe', covers: ['LED-5'],
    start: () => field([['spear', 1], ['sword', 2]], [['sword', 3]], { red: { leaders: { cisalpine: ['tactician'] } } }),
    script: [...attack([['spear', 1], ['sword', 2]], { leaders: true }), play('Red keeps its card.', pickAgain('red', false)), ...round([['spear', 1]], [['sword', 1]], {}, loses('red', 1), leadersIn('red', 'rome', 1))],
  },
  {
    id: 'LED-6a', title: 'Only a Tactician may be committed', covers: ['LED-6'],
    start: () => field([['sword', 2]], [['sword', 2]], { red: { leaders: { cisalpine: ['strategist'] } } }),
    script: [...attack([['sword', 2]], { leaders: true }, battleAsks('commit', 'Nobody may pick a second card')), refuse('A Strategist can’t lead the charge.', commit('red', [['sword', 1]], { tactician: true }), /No Tactician in the area/)],
  },
  {
    id: 'LED-7a', title: 'After the battles a Strategist’s stack moves and fights once more', covers: ['LED-7', 'LED-8'],
    start: () => field([['sword', 4]], [['spear', 1]], { red: { leaders: { cisalpine: ['strategist'] } }, blue: { areas: ['honshu', 'rome', 'apulia', 'illyria'] } }),
    script: [
      ...attack([['sword', 4]], { leaders: true }),
      play('Red takes Rome.', commit('red', [['sword', 4]]), heldBy('rome', 'red'), check('Red may move again', (s) => s.game.step.kind, 'move')),
      refuse('Without the Strategist nobody may go.', send('red', 'rome', ['apulia'], [['sword', 2]]), /stacked with a Strategist/),
      play('Three Swords and the Strategist go on to Apulia.', send('red', 'rome', ['apulia'], [['sword', 3]], true)),
      play('The second movement is over: another battle.', endMovement('red'), check('They fight in Apulia', (s) => conflictOf(s)?.area, 'apulia')),
      play('Red takes Apulia too. There is no third movement.', commit('red', [['sword', 3]]), heldBy('apulia', 'red'), check('Red’s Manoeuvre is over', (s) => s.game.step.kind !== 'move' && s.game.step.kind !== 'conflicts')),
    ],
  },
  {
    id: 'LED-9a', title: 'It may drop units on the way', covers: ['LED-9'],
    start: () => world({ red: { areas: ['cisalpine', 'rome'], units: { cisalpine: [['spear', 1], ['ltHorse', 3]] }, leaders: { cisalpine: ['strategist'] } }, blue: { areas: ['honshu'] }, green: { areas: ['java'] }, ...SHIPS }),
    script: [
      play('Red manoeuvres.', flip('red', 'manoeuvre')),
      play('It ends its first movement without a move. The Strategist’s begins.', endMovement('red'), check('Red moves again', (s) => s.game.step.kind, 'move')),
      play('The Strategist leads three Light horse into Rome.', send('red', 'cisalpine', ['rome'], [['ltHorse', 3]], true)),
      play('Two of them go on with it to Apulia, the third stays in Rome.', send('red', 'rome', ['apulia'], [['ltHorse', 2]], true), has('red', 'rome', ['ltHorse', 'spear']), has('red', 'apulia', ['ltHorse', 'ltHorse']), leadersIn('red', 'apulia', 1)),
    ],
  },
  // ---------------------------------------------------------------- the end of a battle
  {
    id: 'END-1a', title: 'Five units lost and a 4 picked: an elite marker goes', covers: ['END-1'],
    start: () => fall({ elites: 2 }, [['spear', 5]], { elites: 1, age: 7 }),
    script: [...attack([['sword', 4]]), ...round([['sword', 4]], [['spear', 5]], {}, loses('blue', 5), hasElites('blue', 1), hasElites('red', 1), over)],
  },
  {
    id: 'END-1b', title: 'Four lost and a 4 picked: it stays', covers: ['END-1'],
    start: () => fall({ elites: 2 }, [['spear', 4]], { age: 7 }),
    script: [...attack([['sword', 4]]), ...round([['sword', 4]], [['spear', 4]], {}, loses('blue', 4), hasElites('blue', 2), over)],
  },
  {
    id: 'END-1c', title: 'One lost: no card is picked, even in a deck of nothing but 0', covers: ['END-2'],
    start: () => field([['sword', 4]], [['spear', 1]], { blue: { elites: 2 }, world: { deck: [0] } }),
    script: [...falls().slice(0, 3), play('Red commits all four Swords; Blue’s only unit is beaten.', commit('red', [['sword', 4]]), loses('blue', 1), hasElites('blue', 2), over)],
  },
  {
    id: 'END-3a', title: 'Both sides lost units: the area is in disorder', covers: ['END-3'],
    start: () => field([['spear', 1], ['sword', 2]], [['sword', 1]]),
    script: [
      ...attack([['spear', 1], ['sword', 2]]),
      play('Red commits its Spear against Blue’s only Sword and loses it.', commit('red', [['spear', 1]]), loses('red', 1), loses('blue', 0)),
      play('Blue’s Sword is free again, for a marker. Red could retreat, but stays.', stay('red')),
      play('Red commits both Swords and wins.', commit('red', [['sword', 2]]), loses('blue', 1), heldBy('rome', 'red'), inDisorder('rome')),
    ],
  },
  {
    id: 'END-3b', title: 'Only one side did: it isn’t', covers: ['END-3'],
    start: () => fall({}),
    script: [...falls(), { say: 'Red lost nobody.', checks: [heldBy('rome', 'red'), inDisorder('rome', false)] }],
  },
  {
    id: 'END-4a', title: 'Both armies destroyed: the area is vacant', covers: ['END-4'],
    start: () => field([['sword', 1]], [['sword', 1]], { blue: { cities: { rome: 3 }, forts: ['rome'] }, red: { age: 5, elites: 3 } }),
    script: [
      ...attack([['sword', 1]]).slice(0, 2),
      play('Its movement is over. The two Swords commit themselves. Red: 4 + 4 + 3 elites + 2 ages ahead. Blue: 4 + 4 + 2 for the fort + 3 for the city. 13 each.', endMovement('red'), over, heldBy('rome', null), fortIn('rome', false), cityIs('rome', 3), inDisorder('rome', false)),
    ],
  },
  {
    id: 'END-5a', title: 'The winner takes a city: one level less, no fort, no artefacts', covers: ['END-5', 'END-6', 'END-7'],
    start: () => fall({ cities: { rome: 3 }, forts: ['rome'], onMap: { rome: ['colossus'] }, age: 2 }, [['spear', 1]], { age: 2 }),
    script: [...falls(), { say: 'Rome is Red’s.', checks: [heldBy('rome', 'red'), cityIs('rome', 1), fortIn('rome', false), check('Rome has no artefact', (s) => s.game.areas.rome.artefacts.length, 0)] }],
  },
  {
    id: 'END-5b', title: 'A city of 5 falls to 3, one of 1 is gone', covers: ['END-5'],
    start: () => fall({ areas: ['honshu', 'rome', 'illyria'], cities: { rome: 5, illyria: 1 } }, [['spear', 1]], { age: 7 }),
    script: [
      play('Red manoeuvres.', flip('red', 'manoeuvre')),
      play('Two Swords enter Rome.', send('red', 'cisalpine', ['rome'], [['sword', 2]])),
      play('Two enter Illyria.', send('red', 'cisalpine', ['illyria'], [['sword', 2]])),
      play('The battles begin.', endMovement('red')),
      play('Rome first.', fightIn('red', 'rome')),
      play('Red takes Rome.', commit('red', [['sword', 2]]), heldBy('rome', 'red'), cityIs('rome', 3)),
      play('Red takes Illyria.', commit('red', [['sword', 2]]), heldBy('illyria', 'red'), cityIs('illyria', 0)),
    ],
  },
  {
    id: 'END-5c', title: 'With a Builder there it keeps its value', covers: ['END-6'],
    start: () => fall({ cities: { rome: 3 } }, [['spear', 1]], { leaders: { cisalpine: ['builder'] }, age: 5 }),
    script: [...attack([['sword', 4]], { leaders: true }), play('Red commits all four Swords and takes Rome.', commit('red', [['sword', 4]]), heldBy('rome', 'red'), cityIs('rome', 3))],
  },
  {
    id: 'END-8a', title: 'A capital taken: it is a city now, and half its empire’s money is the winner’s', covers: ['END-8', 'END-9'],
    start: () => fall({ areas: ['rome', 'honshu'], cities: { rome: 3 }, money: 15 }),
    script: [...falls().slice(0, 3), play('Red commits all four Swords and takes Rome, Blue’s capital.', commit('red', [['sword', 4]]), cityIs('rome', 1), check('Blue has no capital', (s) => s.game.empires.blue.capital, null), hasMoney('blue', 0), gainsMoney('red', 8))],
  },
  {
    id: 'END-10a', title: 'A capital where nobody is left: the money is gone', covers: ['END-10'],
    start: () => field([['sword', 1]], [['sword', 1]], { blue: { areas: ['rome', 'honshu'], money: 15 }, red: { elites: 1 } }),
    script: [...attack([['sword', 1]]).slice(0, 2), play('Its movement is over. The two Swords commit themselves: 9 against 9 with the city, and both are lost.', endMovement('red'), over, heldBy('rome', null), hasMoney('blue', 0), gainsMoney('red', 0))],
  },
  {
    id: 'END-10b', title: 'So it is when both sides lose an Elephant there and retreat', covers: ['END-10'],
    start: () => field([['elephant', 1], ['sword', 1]], [['elephant', 1], ['sword', 1]], { blue: { areas: ['rome', 'honshu', 'apulia'], money: 15 }, red: { elites: 1 } }),
    script: [
      ...attack([['elephant', 1], ['sword', 1]]),
      ...round([['elephant', 1]], [['elephant', 1]], {}, totals(8, 8), has('red', 'cisalpine', ['spear', 'sword']), has('blue', 'apulia', ['spear', 'sword']), heldBy('rome', null), check('Blue has no capital', (s) => s.game.empires.blue.capital, null), hasMoney('blue', 0), gainsMoney('red', 0)),
    ],
  },
  {
    id: 'END-11a', title: 'No capital, a battle and a leader lost: the treasury goes the same way', covers: ['END-11'],
    start: () => field([['sword', 4]], [['spear', 1]], { blue: { money: 15, leaders: { rome: ['artist'] } }, world: { edit: noCapital } }),
    script: [...falls().slice(0, 3), play('Red wins. Blue’s Artist has no army left and is lost with it.', commit('red', [['sword', 4]]), leadersIn('blue', 'rome', 0), hasMoney('blue', 0), gainsMoney('red', 8))],
  },
  {
    id: 'END-11b', title: 'The attacker’s treasury too, when its Tactician falls', covers: ['END-11'],
    start: () => field([['spear', 1]], [['sword', 2]], { red: { areas: ['cisalpine'], money: 15, leaders: { cisalpine: ['tactician'] } }, world: { edit: (g) => { g.empires.red.capital = null; g.areas.cisalpine.capitalOf = null } } }),
    script: [...attack([['spear', 1]], { leaders: true }), play('Red keeps its card.', pickAgain('red', false)), ...round([['spear', 1]], [['sword', 1]], { red: { tactician: true } }, loses('red', 1), hasMoney('red', 0), gainsMoney('blue', 8), over)],
  },
  {
    id: 'END-11c', title: 'Without a leader lost, or with a capital elsewhere, the money stays', covers: ['END-11'],
    start: () => field([['sword', 4]], [['spear', 1]], { blue: { money: 15 }, world: { edit: noCapital } }),
    script: [...falls().slice(0, 3), play('Red wins. Blue had no leader there.', commit('red', [['sword', 4]]), hasMoney('blue', 15), gainsMoney('red', 0))],
  },
  {
    id: 'END-11d', title: 'An empire that still has a capital keeps its money', covers: ['END-11'],
    start: () => field([['sword', 4]], [['spear', 1]], { blue: { money: 15, leaders: { rome: ['artist'] } } }),
    script: [...falls().slice(0, 3), play('Red wins, and Blue’s Artist is lost.', commit('red', [['sword', 4]]), leadersIn('blue', 'rome', 0), hasMoney('blue', 15), gainsMoney('red', 0))],
  },
  ...(['keep', 'destroy'] as const).map((pick, i): EffectCase => ({
    id: `END-12${'ab'[i]}`, title: pick === 'keep' ? 'Barbarians may keep a city they take' : 'Or destroy it', covers: ['END-12'],
    start: () => fall({ cities: { rome: 3 }, age: 2 }, [['spear', 1]], { age: 2, card: 53 }),
    script: [
      ...falls().slice(0, 3),
      play('Red, a barbarian empire, takes Rome. What becomes of its city?', commit('red', [['sword', 4]]), heldBy('rome', 'red'), cityIs('rome', 1), check('Red is asked whether it destroys the city', (s) => s.game.choices?.[0]?.kind, 'sack'), waitsFor('red')),
      play(pick === 'keep' ? 'It keeps it.' : 'It destroys it.', answer('red', pick), cityIs('rome', pick === 'keep' ? 1 : 0)),
    ],
  })),
  {
    id: 'END-13a', title: 'The defender wins: nothing changes there', covers: ['END-13'],
    start: () => field([['spear', 1]], [['sword', 2]], { blue: { cities: { rome: 3 }, forts: ['rome'] } }),
    script: [...attack([['spear', 1]]), play('Red’s Spear is in by itself. Blue commits a Sword and wins.', commit('blue', [['sword', 1]]), roundsFought(1), heldBy('rome', 'blue'), cityIs('rome', 3), fortIn('rome'), inDisorder('rome', false))],
  },
]
