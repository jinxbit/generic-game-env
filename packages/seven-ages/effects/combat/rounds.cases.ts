// Which battles there are, picking and committing, what a round adds up to and
// who loses what: everything but the defender's bonuses (./defence.cases.ts).

import { check, disordered, endMovement, flip, play, refuse, waitsFor, world, type EffectCase } from '../kit.ts'
import { adds, addsAll, attack, CARD, commit, commitAgain, conflictOf, field, fightIn, has, heldBy, inFront, loses, markers, over, round, roundsFought, send, stay, totals, unitsWorth, valued } from './parts.ts'

const defenderIs = (who: string, text: string) => check(text, (s) => conflictOf(s)?.defender.empireId, who)

export const cases: EffectCase[] = [
  // ---------------------------------------------------------------- which battles
  {
    id: 'BAT-1a', title: 'Battles wait for the last move, and the attacker picks their order', covers: ['BAT-1', 'BAT-2', 'BAT-3'],
    start: () => field([['sword', 4]], [['spear', 1]], { blue: { areas: ['honshu', 'rome', 'illyria'] } }),
    script: [
      play('Red manoeuvres.', flip('red', 'manoeuvre')),
      play('Two Swords enter Rome, which Blue holds: no battle yet.', send('red', 'cisalpine', ['rome'], [['sword', 2]]), check('Red is still moving', (s) => s.game.step.kind, 'move')),
      play('Two more enter Illyria, also Blue’s.', send('red', 'cisalpine', ['illyria'], [['sword', 2]])),
      play('The movement is over. Red has two battles to fight.', endMovement('red'), check('Rome and Illyria are contested', (s) => (s.game.step.kind === 'conflicts' ? [...s.game.step.areas].sort() : null), ['illyria', 'rome']), waitsFor('red')),
      refuse('Not in Gaul: nobody met there.', fightIn('red', 'gaul'), /no conflict to resolve there/),
      play('Red picks Illyria first.', fightIn('red', 'illyria'), check('They fight in Illyria', (s) => conflictOf(s)?.area, 'illyria')),
    ],
  },
  {
    id: 'BAT-4a', title: 'Attacking your own empire: another player commands it', covers: ['BAT-4'],
    start: () => field([['sword', 3]], [['sword', 3]], { blue: { owner: 'red' }, world: { green: { areas: ['java'], owner: 'blue' } } }),
    script: [
      ...attack([['sword', 3]], { say: 'Red marches into Rome, which belongs to another empire of the same player.' }, check('The next player (player 2) commands Blue', (s) => conflictOf(s)?.defender.player, 'p2')),
      play('Red commits a Sword.', commit('red', [['sword', 1]])),
      play('Player 2 commits a Sword for Blue: a tie.', commit('blue', [['sword', 1]], { commander: 'green' }), loses('red', 1), loses('blue', 1)),
    ],
  },
  {
    id: 'BAT-5a', title: 'Two empires in one area are fought one after the other', covers: ['BAT-5', 'BAT-6', 'DSO-8'],
    start: () => field([['sword', 2]], [['spear', 1]], { world: { green: { areas: ['java'], units: { rome: [['spear', 1]] } }, edit: (g) => void (g.areas.rome.heldBy = 'blue') } }),
    script: [
      ...attack([['sword', 2]], { say: 'Red marches into Rome, held by Blue; Green has a Spear there too.' }, defenderIs('blue', 'Red fights Blue, who holds Rome, first')),
      play('Red commits both Swords and beats Blue’s only Spear. The battle with Blue is over, and the one with Green begins.', commit('red', [['sword', 2]]), has('blue', 'rome', []), defenderIs('green', 'Now Red fights Green')),
      play('Red may commit the same Swords again: it is a new battle.', commit('red', [['sword', 2]]), has('green', 'rome', []), heldBy('rome', 'red'), over),
    ],
  },
  // ---------------------------------------------------------------- picking and committing
  {
    id: 'CMT-1a', title: 'A round: a card each, units in front and in support, the lower total loses', covers: ['CMT-1', 'CMT-2', 'CMT-3', 'CMT-4', 'CMT-8', 'TOT-1', 'TOT-5', 'OUT-1', 'OUT-2', 'OUT-4', 'DFN-1'],
    start: () => field([['sword', 4]], [['sword', 3]]),
    script: [
      ...attack([['sword', 4]], {}, check('Both sides picked a card', (s) => [conflictOf(s)?.active.card, conflictOf(s)?.defender.card].every((c) => c !== null)), waitsFor('red', 'blue')),
      refuse('Red can’t commit nothing.', commit('red', []), /at least one unit/),
      play('Red commits two Swords. Blue doesn’t see them until it has committed too.', commit('red', [['sword', 2]]), roundsFought(0), waitsFor('blue')),
      play('Blue commits one Sword. Red: card 4 + 4 in front + 1 in support = 9. Blue: card 4 + 4 = 8.', commit('blue', [['sword', 1]]), totals(9, 8), addsAll('active', 0, 'Nobody adds anything else: same age, no elites, flat land'), addsAll('defender', 0, 'Not the defender either'), loses('red', 0), loses('blue', 1), check('Both cards are discarded', (now) => now.game.discard.length >= 2)),
      refuse('Red’s two Swords are set aside: they can’t fight in the next round.', commitAgain('red'), /only your uncommitted units/),
      play('Red commits one of the two others.', commit('red', [['sword', 1]]), waitsFor('blue')),
    ],
  },
  {
    id: 'CMT-5a', title: 'Half the units in front, rounded up, and their owner says which', covers: ['CMT-5', 'CMT-6'],
    start: () => field([['sword', 2], ['archer', 1]], [['sword', 3]]),
    script: [
      ...attack([['sword', 2], ['archer', 1]]),
      refuse('Of three units two fight in front, not one.', commit('red', [['sword', 2], ['archer', 1]], { front: [['sword', 1]] }), /half the committed units, rounded up/),
      refuse('Nor all three.', commit('red', [['sword', 2], ['archer', 1]], { front: [['sword', 2], ['archer', 1]] }), /half the committed units, rounded up/),
      play('Red puts the Archer and a Sword in front, though it isn’t its best line.', commit('red', [['sword', 2], ['archer', 1]], { front: [['sword', 1], ['archer', 1]] })),
      play('Blue commits a Sword.', commit('blue', [['sword', 1]]), inFront('active', ['archer', 'sword'], 'A Sword and the Archer fought in front'), unitsWorth('active', 5, 'Sword 4 and Archer 0 in front, Sword 1 in support')),
    ],
  },
  {
    id: 'CMT-7a', title: 'A last unit commits itself', covers: ['CMT-7'],
    start: () => field([['sword', 2]], [['sword', 1]]),
    script: [
      ...attack([['sword', 2]], {}, waitsFor('red')),
      play('Red commits both Swords. Blue’s only one had no choice and is already in: the round is fought.', commit('red', [['sword', 2]]), roundsFought(1), over),
    ],
  },
  // ---------------------------------------------------------------- the total
  {
    id: 'TOT-2a', title: 'Elite markers add 1 each, on both sides', covers: ['TOT-2'],
    start: () => field([['sword', 2]], [['sword', 2]], { red: { elites: 2 }, blue: { elites: 1 } }),
    script: [...attack([['sword', 2]]), ...round([['sword', 1]], [['sword', 1]], {}, adds('active', 'elite markers', 2), adds('defender', 'elite markers', 1), totals(10, 9))],
  },
  {
    id: 'TOT-3a', title: 'An attacker two ages ahead adds 2', covers: ['TOT-3', 'TOT-4'],
    start: () => field([['sword', 2]], [['sword', 2]], { red: { age: 5 }, blue: { age: 3 } }),
    script: [...attack([['sword', 2]]), ...round([['sword', 1]], [['sword', 1]], {}, adds('active', '2 ages ahead', 2, 'Red, two ages ahead, adds 2'), addsAll('defender', 0, 'Blue, behind, adds nothing and loses nothing'), totals(10, 8))],
  },
  {
    id: 'TOT-3b', title: 'So does a defender ahead', covers: ['TOT-3'],
    start: () => field([['sword', 2]], [['sword', 2]], { red: { age: 3 }, blue: { age: 4 } }),
    script: [...attack([['sword', 2]]), ...round([['sword', 1]], [['sword', 1]], {}, adds('defender', '1 age ahead', 1, 'Blue, one age ahead, adds 1'), addsAll('active', 0, 'Red adds nothing'), totals(8, 9))],
  },
  {
    id: 'TOT-6a', title: 'Infantry and missiles against cavalry alone: half the front', covers: ['TOT-6'],
    start: () => field([['motorised', 4], ['archer', 1]], [['ltHorse', 3]]),
    script: [
      ...attack([['motorised', 4], ['archer', 1]]),
      ...round([['motorised', 3], ['archer', 1]], [['ltHorse', 1]], {}, unitsWorth('active', 15, '14 in front halved to 7, and 8 in support in full')),
    ],
  },
  {
    id: 'TOT-7a', title: 'The halved total is rounded, and rounded up', covers: ['TOT-7'],
    start: () => field([['motorised', 2]], [['ltHorse', 2]]),
    script: [...attack([['motorised', 2]]), ...round([['motorised', 1]], [['ltHorse', 1]], {}, unitsWorth('active', 4, '7 halved is 3½, rounded up'))],
  },
  {
    id: 'TOT-7b', title: 'The fronts are added up before they are halved', covers: ['TOT-7'],
    start: () => field([['motorised', 5]], [['ltHorse', 2]]),
    script: [...attack([['motorised', 5]]), ...round([['motorised', 3]], [['ltHorse', 1]], {}, unitsWorth('active', 11, '7 and 7 in front make 14, halved 7 (not 4 and 4), and 4 in support'))],
  },
  {
    id: 'TOT-8a', title: 'One Light horse of your own, and nothing is halved', covers: ['TOT-8'],
    start: () => field([['sword', 1], ['ltHorse', 3]], [['ltHorse', 3]]),
    script: [...attack([['sword', 1], ['ltHorse', 2]]), ...round([['sword', 1], ['ltHorse', 1]], [['ltHorse', 1]], {}, unitsWorth('active', 6, 'the Sword 4 in front, the Light horse 2 in support'))],
  },
  {
    id: 'TOT-9a', title: 'Nor when the enemy has a Spear among its cavalry', covers: ['TOT-9'],
    start: () => field([['sword', 3]], [['ltHorse', 2], ['spear', 1]]),
    script: [...attack([['sword', 3]]), ...round([['sword', 1]], [['ltHorse', 1], ['spear', 1]], {}, unitsWorth('active', 4, 'the Sword’s front in full'))],
  },
  {
    id: 'TOT-10a', title: 'Elephants are cavalry', covers: ['TOT-10'],
    start: () => field([['sword', 2]], [['elephant', 2]]),
    script: [...attack([['sword', 2]]), ...round([['sword', 1]], [['elephant', 1]], {}, unitsWorth('active', 2, 'the Sword’s 4 halved against an Elephant alone'))],
  },
  {
    id: 'TOT-10b', title: 'Aircraft, and Star Wars among them, halve it too', covers: ['TOT-6', 'TOT-10'],
    start: () => field([['rifle', 3]], [['starwars', 1], ['fighter', 2]], { red: { level: 49 }, blue: { level: 49 } }),
    script: [
      ...attack([['rifle', 3]]),
      ...round([['rifle', 1]], [['starwars', 1]], {}, unitsWorth('active', 3, 'the Rifle’s 6 halved against Star Wars')),
      ...round([['rifle', 1]], [['fighter', 1]], {}, unitsWorth('active', 3, 'halved against a Fighter')),
    ],
  },
  {
    id: 'TOT-11a', title: 'Against an Elephant the old cavalry has no front', covers: ['TOT-11'],
    start: () => field([['chariot', 1], ['ltHorse', 1], ['hsArcher', 1]], [['elephant', 2]]),
    script: [...attack([['chariot', 1], ['ltHorse', 1], ['hsArcher', 1]]), ...round([['chariot', 1], ['ltHorse', 1], ['hsArcher', 1]], [['elephant', 1]], {}, valued('active', ['0+1', '0+2', '0+5'], 'Chariot, Light horse and Horse archer: front 0, support 1, 2 and 5 as ever'), unitsWorth('active', 5, 'only the Horse archer’s support'))],
  },
  {
    id: 'TOT-12a', title: 'Later cavalry isn’t afraid of it', covers: ['TOT-12'],
    start: () => field([['knight', 1], ['horseArtillery', 1], ['tank', 1]], [['elephant', 2]]),
    script: [...attack([['knight', 1], ['horseArtillery', 1], ['tank', 1]]), ...round([['knight', 1], ['horseArtillery', 1], ['tank', 1]], [['elephant', 1]], {}, valued('active', ['8+5', '6+4', '4+7'], 'Tank, Knight and Horse artillery at full strength'))],
  },
  {
    id: 'TOT-13a', title: 'An Elephant held back frightens nobody', covers: ['TOT-13'],
    start: () => field([['chariot', 3]], [['elephant', 1], ['spear', 1]]),
    script: [...attack([['chariot', 3]]), ...round([['chariot', 1]], [['spear', 1]], {}, valued('active', ['3+1']))],
  },
  // ---------------------------------------------------------------- who loses
  {
    id: 'OUT-3a', title: 'A tie: both lose what they committed', covers: ['OUT-3'],
    start: () => field([['sword', 3]], [['sword', 2]]),
    script: [...attack([['sword', 3]]), ...round([['sword', 1]], [['sword', 1]], {}, totals(8, 8), loses('red', 1), loses('blue', 1))],
  },
  {
    id: 'OUT-5a', title: 'An Elephant lost: the rest of its side retreats at once', covers: ['OUT-5'],
    start: () => field([['sword', 3]], [['elephant', 1], ['sword', 1]], { blue: { areas: ['honshu', 'rome', 'apulia'] } }),
    script: [...attack([['sword', 3]]), ...round([['sword', 3]], [['elephant', 1]], { say: ['Red commits all three Swords: 4 halved from 8, 1 and the card.', 'Blue commits its Elephant.'] }, totals(9, 7), has('blue', 'rome', []), has('blue', 'apulia', ['spear', 'sword']), heldBy('rome', 'red'), over)],
  },
  {
    id: 'OUT-6a', title: 'Both lose an Elephant: both leave, and the area is empty', covers: ['OUT-6'],
    start: () => field([['elephant', 1], ['sword', 1]], [['elephant', 1], ['sword', 1]], { blue: { areas: ['honshu', 'rome', 'apulia'] } }),
    script: [...attack([['elephant', 1], ['sword', 1]]), ...round([['elephant', 1]], [['elephant', 1]], {}, totals(7, 7), loses('red', 1), loses('blue', 1), has('red', 'cisalpine', ['spear', 'sword']), has('blue', 'apulia', ['spear', 'sword']), heldBy('rome', null), over)],
  },
  // ---------------------------------------------------------------- conflict disorder
  {
    id: 'DSO-1a', title: 'Everything committed: the units are free again, for a marker', covers: ['DSO-1', 'DSO-2', 'DSO-7'],
    start: () => field([['sword', 2]], [['sword', 3]]),
    script: [
      ...attack([['sword', 2]]),
      ...round([['sword', 2]], [['sword', 1]], {}, loses('blue', 1), markers(1, 0)),
      play('Blue could retreat now, but stays.', stay('blue')),
      ...round([['sword', 1]], [['sword', 1]], { say: ['Red may commit a Sword it already used.', 'Blue commits one Sword, which gives both its values against the marker.'] }, adds('defender', 'opponent’s conflict disorder', 5, 'Blue adds 4 + 1 for Red’s marker'), addsAll('active', 0, 'Red adds nothing: Blue has none'), totals(8, 13)),
    ],
  },
  {
    id: 'DSO-3a', title: 'The best front and the best support, from two units if need be', covers: ['DSO-3', 'DSO-4'],
    start: () => field([['sword', 2]], [['spear', 1], ['sword', 1], ['archer', 1], ['knight', 1]]),
    script: [
      ...attack([['sword', 2]]),
      ...round([['sword', 2]], [['spear', 1]], {}, loses('blue', 1), markers(1, 0)),
      play('Blue stays.', stay('blue')),
      ...round([['sword', 1]], [['sword', 1], ['archer', 1]], {}, adds('defender', 'opponent’s conflict disorder', 8, 'Blue adds 4 (Sword’s front) + 4 (Archer’s support); the Knight held back doesn’t count')),
    ],
  },
  {
    id: 'DSO-5a', title: 'With their values as changed by the land', covers: ['DSO-5'],
    start: () => field([['sword', 3]], [], { blue: { areas: ['honshu', 'illyria'], units: { illyria: [['spear', 1], ['ltHorse', 2]], rome: [] } } }),
    script: [
      play('Red manoeuvres.', flip('red', 'manoeuvre')),
      play('Three Swords enter the mountains of Illyria.', send('red', 'cisalpine', ['illyria'], [['sword', 3]])),
      play('The battle begins.', endMovement('red')),
      ...round([['sword', 3]], [['spear', 1]], {}, totals(13, 9), markers(1, 0)),
      play('Blue stays.', stay('blue')),
      ...round([['sword', 1]], [['ltHorse', 1]], {}, adds('defender', 'opponent’s conflict disorder', 4, 'A Light horse in the mountains is 3+1, so Blue adds 4, not 6')),
    ],
  },
  {
    id: 'DSO-6a', title: 'And with the front halved where it is halved', covers: ['DSO-6'],
    start: () => field([['knight', 2]], [['spear', 1], ['rifle', 2]], { red: { age: 5 }, blue: { age: 5 } }),
    script: [
      ...attack([['knight', 2]]),
      ...round([['knight', 2]], [['spear', 1]], {}, loses('blue', 1), markers(1, 0)),
      play('Blue stays.', stay('blue')),
      ...round([['knight', 1]], [['rifle', 2]], {}, adds('defender', 'opponent’s conflict disorder', 6, 'Two Rifles against a Knight alone: 3 (6 halved) + 3, not 9'), totals(10, 16)),
    ],
  },
  {
    id: 'DSO-9a', title: 'Two markers count twice', covers: ['DSO-9'],
    start: () => field([['knight', 3]], [['spear', 2], ['sword', 2]]),
    script: [
      ...attack([['knight', 3]]),
      ...round([['knight', 3]], [['spear', 1]], {}, markers(1, 0)),
      play('Blue stays.', stay('blue')),
      ...round([['knight', 3]], [['spear', 1]], {}, loses('blue', 1), markers(2, 0)),
      play('Blue stays again.', stay('blue')),
      ...round([['knight', 1]], [['sword', 1]], {}, adds('defender', 'opponent’s conflict disorder', 6, 'Blue’s Sword (2 when halved, and 1) counts twice: 6')),
    ],
  },
  // ---------------------------------------------------------------- at sea
  {
    id: 'SEA-1a', title: 'A battle at sea: only ships and cards, no disorder afterwards', covers: ['SEA-1', 'SEA-2', 'SEA-3'],
    start: () => world({ red: { areas: ['rome'], units: { rome: [['spear', 1], ['galley', 3]] } }, blue: { areas: ['aragon'], units: { westernMediterranean: [['galley', 2]] } }, markers: [['red', 'manoeuvre']], deck: [CARD] }),
    script: [
      play('Red manoeuvres.', flip('red', 'manoeuvre')),
      play('Three Galleys leave Rome for the Western Mediterranean, where Blue has two.', send('red', 'rome', ['westernMediterranean'], [['galley', 3]])),
      play('The battle begins.', endMovement('red')),
      ...round([['galley', 1]], [['galley', 1]], {}, totals(7, 7), addsAll('defender', 0, 'The sea gives the defender nothing'), loses('red', 1), loses('blue', 1)),
      play('Blue’s last Galley is in by itself. Red commits both of its own and wins.', commit('red', [['galley', 2]]), totals(8, 7), heldBy('westernMediterranean', 'red'), disordered(), over),
    ],
  },
]
