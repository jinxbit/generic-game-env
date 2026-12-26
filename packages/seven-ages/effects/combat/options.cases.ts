// Nukes and Star Wars, and the options that change battles: Pursuit (6),
// Neutral kingdoms (10), Quick conflict resolution (13) and Marines (14).

import type { GameData, GameOptions } from '../../src/types.ts'
import { check, endMovement, flip, gainsGlory, gainsLevels, play, refuse, waitsFor, world, type Check, type EffectCase, type EmpireSpec, type ScriptStep } from '../kit.ts'
import { addsAll, attack, battleAsks, between, CARD, commit, field, has, heldBy, inDisorder, invade, leadersIn, loses, markers, over, pickAgain, retreat, round, roundsFought, send, totals, unitsWorth, valued, words, type Army } from './parts.ts'

// ------------------------------------------------------------ pursuit

interface Chase { red: Army; blue: Army; to?: string; home?: string; age?: number; blueAge?: number; options?: Partial<GameOptions>; more?: Partial<EmpireSpec> }

/** Red spends its whole army on one Spear, then Blue retreats with everything else. */
function chase(id: string, title: string, covers: string[], o: Chase, say: string, ...checks: Check[]): EffectCase {
  const to = o.to ?? 'rome'
  return {
    id, title, covers,
    start: () => between('cisalpine', to, o.red, [['spear', 1], ...o.blue], { red: { age: o.age ?? 7 }, blue: { age: o.blueAge ?? o.age ?? 7, areas: ['honshu', to, o.home ?? 'apulia'], ...o.more }, world: { options: { pursuit: true, ...o.options } } }),
    script: [
      ...invade('cisalpine', [to], o.red),
      play(`Red commits ${words(o.red)}.`, commit('red', o.red)),
      play('Blue commits only its Spear and loses it. Red is spent, so Blue may retreat.', commit('blue', [['spear', 1]]), loses('red', 0), loses('blue', 1), markers(1, 0)),
      play(say, retreat('blue'), ...checks, over),
    ],
  }
}

// ------------------------------------------------------------ kingdoms

/** A neutral kingdom in Rome with these units. */
const kingdom = (army: Army) => (g: GameData) => {
  g.areas.rome.heldBy = 'kingdom'
  for (const [type, n] of army) for (let i = 1; i <= n; i++) g.units[`k-${type}-${i}`] = { id: `k-${type}-${i}`, empireId: 'kingdom', type, set: 'kingdom-striped', area: 'rome', mp: 0 }
}
const realm = (red: Army, army: Army, more: { red?: Partial<EmpireSpec>; blue?: Partial<EmpireSpec>; green?: Partial<EmpireSpec>; options?: Partial<GameOptions> } = {}) =>
  world({
    red: { areas: ['cisalpine'], ...more.red, units: { cisalpine: [['spear', 1], ...red] } },
    blue: { areas: ['honshu'], ...more.blue }, green: { areas: ['aragon'], ...more.green },
    markers: [['red', 'manoeuvre']], deck: [CARD], options: { neutralKingdoms: true, ...more.options }, edit: kingdom(army),
  })

// ------------------------------------------------------------ marines

const FLEETS = (red: Army, blue: Army) =>
  world({
    red: { areas: ['rome'], units: { rome: [['spear', 1], ...red] } }, blue: { areas: ['carthage'], units: { westernMediterranean: blue } }, green: { areas: ['java'] },
    markers: [['red', 'manoeuvre']], deck: [CARD], options: { marines: true },
  })
const QUICK = { options: { quickConflict: true } }
const nuclear = { red: { age: 7, level: 49 }, blue: { age: 7, level: 49 } }
/** Red's army enters Rome, and then its Nuke or Star Wars, which move by themselves. */
const launch = (others: Army, second = 'A Nuke follows them'): ScriptStep[] => [
  play('Red manoeuvres.', flip('red', 'manoeuvre')),
  play(`${words(others)} enter${others[0][1] === 1 ? 's' : ''} Rome.`.replace(/^./, (c) => c.toUpperCase()), send('red', 'cisalpine', ['rome'], others)),
  play(`${second}.`, send('red', 'cisalpine', ['rome'], [[second.startsWith('A Nuke') ? 'nuke' : 'starwars', 1]])),
  play('The battle begins.', endMovement('red')),
]

export const cases: EffectCase[] = [
  // ---------------------------------------------------------------- nukes
  {
    id: 'NUK-1a', title: 'A Nuke is committed: nobody in the area survives', covers: ['NUK-1', 'NUK-2', 'NUK-3'],
    start: () => field([['rifle', 1], ['nuke', 1]], [['rifle', 3]], { ...nuclear, world: { markers: [['red', 'manoeuvre'], ['blue', 'destiny']] } }),
    script: [
      ...launch([['rifle', 1]]),
      play('Red commits the Nuke and keeps its Rifle back.', commit('red', [['nuke', 1]])),
      play('Blue commits one Rifle. All five units are destroyed. Red’s player pays 7 glory, and Blue, who held Rome, falls back a level.', commit('blue', [['rifle', 1]]), loses('red', 2), loses('blue', 3), heldBy('rome', null), over, gainsGlory('red', -7), gainsLevels('blue', -1)),
    ],
  },
  {
    id: 'NUK-4a', title: 'Star Wars in the same round shoots it down first', covers: ['NUK-3', 'NUK-4'],
    start: () => field([['rifle', 2], ['starwars', 1]], [['rifle', 3], ['nuke', 1]], nuclear),
    script: [
      ...launch([['rifle', 2]], 'Star Wars join them'),
      play('Red commits Star Wars.', commit('red', [['starwars', 1]])),
      play('Blue commits its Nuke and a Rifle. The Nuke is gone before the totals: 4 + 9 against 4 + 3, the Rifle’s 6 halved.', commit('blue', [['nuke', 1], ['rifle', 1]]), roundsFought(1), totals(13, 7), loses('red', 0), loses('blue', 2), gainsGlory('blue', -7), gainsLevels('blue', 0)),
    ],
  },
  {
    id: 'NUK-4b', title: 'Star Wars held back don’t stop it', covers: ['NUK-1', 'NUK-4'],
    start: () => field([['rifle', 2], ['starwars', 1]], [['rifle', 2], ['nuke', 1]], nuclear),
    script: [...launch([['rifle', 2]], 'Star Wars join them'), play('Red commits a Rifle and keeps Star Wars back.', commit('red', [['rifle', 1]])), play('Blue commits its Nuke. All are destroyed.', commit('blue', [['nuke', 1]]), has('red', 'rome', []), has('blue', 'rome', []), over)],
  },
  {
    id: 'NUK-5a', title: 'A Nuke left alone may be destroyed: the others are free again, for a marker', covers: ['NUK-5'],
    start: () => field([['rifle', 2], ['nuke', 1]], [['spear', 1], ['rifle', 3]], nuclear),
    script: [
      ...launch([['rifle', 2]]),
      refuse('Not while Red has other fresh units.', commit('red', [], { destroyNuke: true }), /lone uncommitted nuke/),
      ...round([['rifle', 2]], [['spear', 1]], {}, loses('blue', 1), markers(0, 0)),
      play('Only the Nuke is fresh now. Red destroys it.', commit('red', [], { destroyNuke: true }), loses('red', 1), markers(1, 0), gainsGlory('red', 0), waitsFor('red', 'blue')),
      play('Red commits a Rifle it already used.', commit('red', [['rifle', 1]])),
      play('Blue commits a Rifle, and adds 6 + 3 for Red’s marker.', commit('blue', [['rifle', 1]]), totals(10, 19), loses('red', 1), loses('blue', 0)),
    ],
  },
  {
    id: 'NUK-3a', title: 'Two Nukes cost 14 glory', covers: ['NUK-3'],
    start: () => field([['rifle', 2], ['starwars', 1]], [['nuke', 2], ['rifle', 3]], nuclear),
    script: [...launch([['rifle', 2]], 'Star Wars join them'), play('Red commits Star Wars.', commit('red', [['starwars', 1]])), play('Blue commits both Nukes and a Rifle; both are shot down.', commit('blue', [['nuke', 2], ['rifle', 1]]), gainsGlory('blue', -14), loses('blue', 3))],
  },
  {
    id: 'NUK-3b', title: 'Both sides commit one: both pay', covers: ['NUK-3'],
    start: () => field([['rifle', 1], ['nuke', 1]], [['nuke', 1], ['rifle', 1]], { ...nuclear, world: { markers: [['red', 'manoeuvre'], ['blue', 'destiny']] } }),
    script: [...launch([['rifle', 1]]), play('Red commits its Nuke.', commit('red', [['nuke', 1]])), play('So does Blue. Nobody is left, and each player loses 7 glory.', commit('blue', [['nuke', 1]]), gainsGlory('red', -7), gainsGlory('blue', -7), loses('red', 2), loses('blue', 2))],
  },
  {
    id: 'NUK-6a', title: 'Only the two sides are hit, not a third empire there', covers: ['NUK-6'],
    start: () => field([['rifle', 1], ['nuke', 1]], [['rifle', 2]], { ...nuclear, world: { green: { areas: ['java'], age: 7, level: 49, units: { rome: [['rifle', 1]] } }, edit: (g) => void (g.areas.rome.heldBy = 'blue') } }),
    script: [...launch([['rifle', 1]]), play('Red commits the Nuke.', commit('red', [['nuke', 1]])), play('Blue commits a Rifle. Red’s and Blue’s units are destroyed; Green’s Rifle still stands.', commit('blue', [['rifle', 1]]), has('red', 'rome', []), has('blue', 'rome', []), has('green', 'rome', ['rifle']))],
  },
  // ---------------------------------------------------------------- pursuit
  chase('PUR-1a', 'An aircraft catches 2 units', ['PUR-1', 'PUR-2'], { red: [['fighter', 1], ['rifle', 1]], blue: [['spear', 4]] }, 'Blue retreats. The Fighter catches two Spears, the Rifle none.', loses('blue', 2)),
  chase('PUR-1b', 'A tank catches 1', ['PUR-3'], { red: [['tank', 1], ['rifle', 1]], blue: [['spear', 4]] }, 'Blue retreats. The Tank catches one.', loses('blue', 1)),
  chase('PUR-1c', 'Three other cavalry units catch 1: one for every full two', ['PUR-4'], { red: [['knight', 3]], blue: [['spear', 4]] }, 'Blue retreats and loses one Spear.', loses('blue', 1)),
  chase('PUR-1d', 'Four catch 2, Elephants among them', ['PUR-4', 'PUR-5'], { red: [['knight', 3], ['elephant', 1]], blue: [['spear', 4]] }, 'Blue retreats and loses two Spears.', loses('blue', 2)),
  chase('PUR-1e', 'Star Wars catch 2 each, as aircraft', ['PUR-5'], { red: [['starwars', 2]], blue: [['spear', 5]] }, 'Two of them: Blue retreats and loses four Spears.', loses('blue', 4)),
  chase('PUR-2a', 'Infantry and missiles catch nobody', ['PUR-6'], { red: [['rifle', 2], ['cannon', 2]], blue: [['spear', 4]] }, 'Blue retreats without a loss.', loses('blue', 0)),
  chase('PUR-3a', 'In the mountains half as many', ['PUR-7'], { red: [['fighter', 2]], blue: [['spear', 4]], to: 'illyria', home: 'epirus' }, 'Two Fighters would catch four; in the mountains it is two.', loses('blue', 2)),
  chase('PUR-3b', 'Half of one is one', ['PUR-7'], { red: [['tank', 1], ['rifle', 1]], blue: [['spear', 4]], to: 'illyria', home: 'epirus' }, 'A Tank would catch one; half of that, rounded up, is still one.', loses('blue', 1)),
  chase('PUR-4a', 'In a forest one less', ['PUR-8'], { red: [['fighter', 1], ['rifle', 1]], blue: [['spear', 4]], to: 'gaul', home: 'gascony', blueAge: 5, age: 7 }, 'The Fighter would catch two; the forest saves one of them.', loses('blue', 1)),
  chase('PUR-4b', 'And never less than none', ['PUR-8'], { red: [['ltHorse', 1], ['sword', 1]], blue: [['spear', 2]], to: 'gaul', home: 'gascony', age: 3 }, 'One Light horse catches nobody, and the forest doesn’t make it less.', loses('blue', 0)),
  chase('PUR-4c', 'The forest is fertile land to a fleeing empire of age 6', ['PUR-9'], { red: [['fighter', 1], ['rifle', 1]], blue: [['spear', 4]], to: 'gaul', home: 'gascony', blueAge: 6, age: 7 }, 'The Fighter catches two.', loses('blue', 2)),
  chase('PUR-5a', 'A cavalry unit caught counts as two', ['PUR-10'], { red: [['fighter', 2]], blue: [['chariot', 4]] }, 'Two Fighters catch four units’ worth: two Chariots.', loses('blue', 2)),
  chase('PUR-6a', 'So does a unit more advanced than the best of the pursuers', ['PUR-11'], { red: [['ltHorse', 4], ['spear', 1]], blue: [['sword', 4]], age: 3 }, 'Four Light horse (level 6) catch two units’ worth: one Sword (level 12).', loses('blue', 1)),
  chase('PUR-6b', 'And more advanced cavalry as three', ['PUR-11'], { red: [['chariot', 6]], blue: [['ltHorse', 4]], age: 3 }, 'Six Chariots (level 3) catch three units’ worth: one Light horse (level 6).', loses('blue', 1)),
  chase('PUR-7a', 'Without the option nobody is pursued', ['PUR-12'], { red: [['fighter', 2]], blue: [['spear', 4]], options: { pursuit: false } }, 'Blue retreats without a loss.', loses('blue', 0)),
  // ---------------------------------------------------------------- quick conflict
  {
    id: 'QUI-1a', title: 'One round: the loser loses what it committed, the winner half of the smaller number', covers: ['QUI-1', 'QUI-2', 'QUI-4', 'QUI-5', 'QUI-6'],
    start: () => field([['sword', 5]], [['spear', 3], ['archer', 2]], { blue: { areas: ['honshu', 'rome', 'apulia'] }, world: QUICK }),
    script: [
      ...attack([['sword', 5]]),
      play('Red commits three Swords and keeps two in reserve.', commit('red', [['sword', 3]])),
      play('Blue commits three Spears. It loses them, and one Archer to the reserves (half of two); Red loses two (half of three, rounded). Blue’s last Archer retreats.', commit('blue', [['spear', 3]]), totals(13, 10), loses('red', 2), loses('blue', 4), has('blue', 'apulia', ['archer', 'spear']), heldBy('rome', 'red'), over, roundsFought(1)),
    ],
  },
  {
    id: 'QUI-2a', title: 'The attacker loses: it retreats the same way', covers: ['QUI-4', 'QUI-6'],
    start: () => field([['spear', 1], ['sword', 1]], [['sword', 3]], { world: QUICK }),
    script: [
      ...attack([['spear', 1], ['sword', 1]]),
      play('Red commits its Spear and keeps the Sword in reserve.', commit('red', [['spear', 1]])),
      play('Blue commits two Swords: 9 against 6. Half of one is one: each side loses a unit, and Blue’s one reserve costs Red the Sword.', commit('blue', [['sword', 2]]), totals(6, 9), loses('blue', 1), loses('red', 2), heldBy('rome', 'blue')),
    ],
  },
  {
    id: 'QUI-3a', title: 'Three times the total: the loser is wiped out and the winner loses nobody', covers: ['QUI-3'],
    start: () => field([['sword', 3]], [['spear', 1], ['archer', 2]], { blue: { areas: ['honshu', 'rome', 'apulia'] }, world: { ...QUICK, deck: [0] } }),
    script: [
      ...attack([['sword', 3]]),
      play('Every card in this deck is a 0. Red commits three Swords: 9.', commit('red', [['sword', 3]])),
      play('Blue commits its Spear: 2. Its Archers in reserve are lost too.', commit('blue', [['spear', 1]]), totals(9, 2), loses('red', 0), loses('blue', 3), has('blue', 'rome', []), heldBy('rome', 'red')),
    ],
  },
  {
    id: 'QUI-7a', title: 'A tie: both lose what they committed, and the attacker’s reserves retreat', covers: ['QUI-7'],
    start: () => field([['sword', 2]], [['sword', 2]], { world: QUICK }),
    script: [...attack([['sword', 2]]), ...round([['sword', 1]], [['sword', 1]], {}, totals(8, 8), loses('red', 1), loses('blue', 1), has('red', 'cisalpine', ['spear', 'sword']), heldBy('rome', 'blue'), inDisorder('rome'), over)],
  },
  {
    id: 'QUI-7b', title: 'A tie with nobody left in Rome’s defence: the attacker stays', covers: ['QUI-7'],
    start: () => field([['sword', 2]], [['sword', 1]], { world: QUICK }),
    script: [...attack([['sword', 2]]), play('Red commits a Sword against Blue’s only one. Both are lost, and Red’s other Sword holds Rome.', commit('red', [['sword', 1]]), loses('red', 1), loses('blue', 1), heldBy('rome', 'red'))],
  },
  {
    id: 'QUI-8a', title: 'A Tactician committed saves its side in a tie', covers: ['QUI-7'],
    start: () => field([['sword', 2]], [['sword', 2]], { red: { leaders: { cisalpine: ['tactician'] } }, world: QUICK }),
    script: [...attack([['sword', 2]], { leaders: true }), play('Red keeps its card.', pickAgain('red', false)), ...round([['sword', 1]], [['sword', 1]], { red: { tactician: true } }, loses('red', 0), loses('blue', 1), has('red', 'cisalpine', ['spear', 'sword', 'sword']), leadersIn('red', 'cisalpine', 1))],
  },
  {
    id: 'QUI-8b', title: 'Committed and beaten, it is lost', covers: ['QUI-8'],
    start: () => field([['spear', 1], ['sword', 3]], [['sword', 2]], { red: { leaders: { cisalpine: ['tactician'] } }, world: QUICK }),
    script: [...attack([['spear', 1], ['sword', 3]], { leaders: true }), play('Red keeps its card.', pickAgain('red', false)), ...round([['spear', 1]], [['sword', 1]], { red: { tactician: true } }, totals(6, 8), leadersIn('red', 'cisalpine', 0), leadersIn('red', 'rome', 0))],
  },
  {
    id: 'QUI-9a', title: 'With Pursuit only the reserves pursue, and all losses are added up first', covers: ['QUI-9'],
    start: () => field([['tank', 2], ['rifle', 1]], [['spear', 1], ['chariot', 4]], { red: { age: 7 }, blue: { age: 7, areas: ['honshu', 'rome', 'apulia'] }, world: { options: { quickConflict: true, pursuit: true } } }),
    script: [
      ...attack([['tank', 2], ['rifle', 1]]),
      play('Red commits a Tank and keeps the other and a Rifle in reserve.', commit('red', [['tank', 1]])),
      play('Blue commits its Spear and loses it: 12 against 5. It owes one unit to the two reserves and one to the Tank among them: two together, which is a single Chariot.', commit('blue', [['spear', 1]]), totals(12, 5), loses('red', 1), loses('blue', 2), has('blue', 'apulia', ['chariot', 'chariot', 'chariot', 'rifle'])),
    ],
  },
  {
    id: 'QUI-9b', title: 'Committed units don’t pursue', covers: ['QUI-9'],
    start: () => field([['tank', 2]], [['spear', 2], ['archer', 2]], { red: { age: 7 }, blue: { age: 7, areas: ['honshu', 'rome', 'apulia'] }, world: { options: { quickConflict: true, pursuit: true } } }),
    script: [...attack([['tank', 2]]), play('Red commits both Tanks.', commit('red', [['tank', 2]])), play('Blue commits two Spears and loses them: 17 against 7. Nobody is left to pursue its Archers.', commit('blue', [['spear', 2]]), totals(17, 7), loses('blue', 2), has('blue', 'apulia', ['archer', 'archer', 'rifle']))],
  },
  // ---------------------------------------------------------------- marines
  {
    id: 'MRN-1a', title: 'Infantry and missiles may stay on their ships beside land of their own', covers: ['MRN-1'],
    start: () => FLEETS([['galley', 3], ['sword', 1], ['archer', 1], ['ltHorse', 1]], []),
    script: [
      play('Red manoeuvres.', flip('red', 'manoeuvre')),
      play('Three Galleys with a Sword, an Archer and a Light horse sail into the Central Mediterranean and stay there.', send('red', 'rome', ['centralMediterranean'], [['galley', 3], ['sword', 1], ['archer', 1], ['ltHorse', 1]])),
      play('The action ends. The Light horse, which can’t stay at sea, is lost.', endMovement('red'), has('red', 'centralMediterranean', ['archer', 'galley', 'galley', 'galley', 'sword'])),
    ],
  },
  {
    id: 'MRN-2a', title: 'Far from land of their own they are lost', covers: ['MRN-2'],
    start: () => FLEETS([['galley', 1], ['sword', 1]], []),
    script: [play('Red manoeuvres.', flip('red', 'manoeuvre')), play('A Galley takes a Sword through the Central to the Eastern Mediterranean, where Red holds no coast.', send('red', 'rome', ['centralMediterranean', 'easternMediterranean'], [['galley', 1], ['sword', 1]])), play('The action ends: the Sword is lost.', endMovement('red'), check('No Sword is left', (s) => Object.values(s.game.units).some((u) => u.type === 'sword'), false))],
  },
  {
    id: 'MRN-3a', title: 'In a battle at sea they fight only with their ship, at half strength', covers: ['MRN-3', 'MRN-4'],
    start: () => FLEETS([['galley', 3], ['rifle', 1], ['archer', 1]], [['galley', 2]]),
    script: [
      play('Red manoeuvres.', flip('red', 'manoeuvre')),
      play('Three Galleys sail into the Western Mediterranean with a Rifle and an Archer aboard.', send('red', 'rome', ['westernMediterranean'], [['galley', 3], ['rifle', 1], ['archer', 1]])),
      play('Blue’s Galleys are there: a battle.', endMovement('red')),
      refuse('The Rifle can’t fight without its Galley.', commit('red', [['rifle', 1]]), /Marines are committed with the ships/),
      refuse('Nor a Galley without the unit it carries.', commit('red', [['galley', 1]]), /committed with the land units it carries/),
      play('Red commits everybody.', commit('red', [['galley', 3], ['rifle', 1], ['archer', 1]])),
      play('Blue commits a Galley. The Rifle counts 3+2 and the Archer 0+2.', commit('blue', [['galley', 1]]), valued('active', ['3+1', '3+1', '3+1', '3+2', '0+2']), unitsWorth('active', 13, 'the Galleys in front at 3 each, supports 2 and 2')),
    ],
  },
  // ---------------------------------------------------------------- kingdoms
  {
    id: 'KIN-1a', title: 'A kingdom’s army is commanded by the nearest other player, with the values of black counters', covers: ['KIN-1', 'KIN-2', 'KIN-3'],
    start: () => realm([['sword', 3]], [['sword', 2]]),
    script: [
      ...attack([['sword', 3]], { say: 'Red marches into Rome, a neutral kingdom.' }, waitsFor('red', 'green')),
      play('Red commits a Sword.', commit('red', [['sword', 1]])),
      play('Green, in Aragon and so nearer than Blue in Honshu, commits a Sword for the kingdom.', commit('kingdom', [['sword', 1]], { commander: 'green' }), valued('defender', ['4+2']), addsAll('active', 0, 'Nobody is an age ahead'), addsAll('defender', 0, 'The kingdom adds nothing'), totals(8, 8), loses('kingdom', 1)),
    ],
  },
  {
    id: 'KIN-2a', title: 'It is of the attacker’s age', covers: ['KIN-2'],
    start: () => realm([['sword', 3]], [['sword', 2]], { red: { age: 6 } }),
    script: [...attack([['sword', 3]], { say: 'Red, of age 6, marches into Rome, a neutral kingdom.' }), play('Red commits a Sword.', commit('red', [['sword', 1]])), play('So does the kingdom. Red isn’t an age ahead of it.', commit('kingdom', [['sword', 1]], { commander: 'green' }), addsAll('active', 0, 'Red adds nothing'))],
  },
  {
    id: 'KIN-3a', title: 'Two players equally near: the next to the left of the attacker', covers: ['KIN-3'],
    start: () => realm([['sword', 3]], [['sword', 2]], { blue: { areas: ['sicily'] }, green: { areas: ['gaul'] } }),
    script: [...attack([['sword', 3]], { say: 'Red marches into Rome. Blue in Sicily and Green in Gaul are equally near.' }, waitsFor('red', 'blue'))],
  },
  {
    id: 'KIN-4a', title: 'A kingdom can’t retreat', covers: ['KIN-4'],
    start: () => realm([['sword', 2]], [['spear', 1], ['sword', 2]]),
    script: [
      ...attack([['sword', 2]], { say: 'Red marches into Rome, a neutral kingdom.' }),
      play('Red commits both Swords.', commit('red', [['sword', 2]])),
      play('Green commits the kingdom’s Spear and loses it. Red is spent, yet no retreat is offered.', commit('kingdom', [['spear', 1]], { commander: 'green' }), loses('kingdom', 1), markers(1, 0), battleAsks('commit', 'The next round begins at once')),
    ],
  },
  {
    id: 'KIN-5a', title: 'An empire that beats it takes the area', covers: ['KIN-5'],
    start: () => realm([['sword', 2]], [['spear', 1]]),
    script: [...attack([['sword', 2]], { say: 'Red marches into Rome, held by a kingdom’s only Spear.' }), play('Red commits both Swords and wins.', commit('red', [['sword', 2]]), loses('kingdom', 1), heldBy('rome', 'red'))],
  },
  {
    id: 'KIN-6a', title: 'Its cavalry pursues like anybody’s', covers: ['KIN-6'],
    start: () => realm([['archer', 1], ['sword', 3]], [['knight', 4]], { red: { leaders: { cisalpine: ['tactician'] } }, options: { pursuit: true } }),
    script: [
      ...attack([['archer', 1], ['sword', 3]], { say: 'Red marches into Rome with its Tactician.', leaders: true }),
      play('Red keeps its card.', pickAgain('red', false)),
      play('Red commits its Archer.', commit('red', [['archer', 1]])),
      play('Green commits all four Knights: Red’s Archer is lost, and the kingdom is spent.', commit('kingdom', [['knight', 4]], { commander: 'green' }), loses('red', 1), markers(0, 1)),
      play('Red retreats. Four Knights catch two units’ worth, two Swords.', retreat('red'), loses('red', 2), heldBy('rome', 'kingdom')),
    ],
  },
]
