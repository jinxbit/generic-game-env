// Events of a Manoeuvre: how far units go, what they may leave behind, and what becomes of the areas they take.

import { battleOver, by, check, cityIs, disordered, endMovement, flip, has, hasNot, holds, march, placeName, play, refuse, rounds, unitsIn, until, world, type EffectCase, type EmpireSpec, type ScriptStep, type WorldSpec } from '../kit.ts'
import type { GameData } from '../../src/types.ts'
import { event, mayPlay, passWindow } from './parts.ts'

/** Red manoeuvres with `hand`. Cards of its own Manoeuvre are played before it moves. */
function marching(o: { id: string; title: string; covers: string[]; world: Omit<WorldSpec, 'markers' | 'hands'> & Partial<Pick<WorldSpec, 'markers' | 'hands'>>; hand?: (string | number)[]; script: ScriptStep[] }): EffectCase {
  return {
    id: o.id,
    title: o.title,
    covers: o.covers,
    start: () => world({ markers: [['red', 'manoeuvre'], ['green', 'civilise']], ...o.world, hands: { ...o.world.hands, red: o.hand ?? [] } }),
    script: [play('Red manoeuvres.', flip('red', 'manoeuvre')), ...o.script],
  }
}
/** Blue plays a card at the start of Red's Manoeuvre. */
const blues = (say: string, card: string, on: string, choice?: string) => [play(say, event('blue', card, on, choice)), play('Blue is done.', passWindow('blue'))]
/** Red's movement is over: its battles are fought. The army of a case is big enough to win. */
const fight = (say: string, ...checks: ScriptStep['checks']) => until(say, battleOver, ...checks)
const fort = (area: string, yes: boolean) => check(`${placeName(area)} has ${yes ? 'its' : 'no'} fort`, (s) => s.game.areas[area].fort, yes)
const strategy = (yes: boolean) => check(yes ? 'Red moves a second time' : 'Red’s movement is over', (s) => s.game.step.kind === 'move' && s.game.step.strategistOnly, yes)
const redrawing = (yes: boolean) => check(yes ? 'Red may throw back its card and pick another' : 'Red isn’t asked about its card', (s) => s.game.step.kind === 'conflicts' && s.game.step.conflict?.sub === 'redraw' && s.pendingPlayerIds[0] === 'p1', yes)

const blue: EmpireSpec = { areas: ['greece'] }
const home = { red: { areas: ['rome'], units: { rome: [['spear', 4]] } } satisfies EmpireSpec, blue }
/** Red's 6 Swords in Gaul face one Spear of Blue's in Normandy, with a city of 3. Every card picked is a 3: Red loses the first round, 8 against 9, and wins the second. */
const conquest = {
  deck: [3],
  red: { areas: ['gaul'], units: { gaul: [['sword', 6]] } } satisfies EmpireSpec,
  blue: { areas: ['burgundy', 'normandy'], cities: { normandy: 3 } } satisfies EmpireSpec,
}
/** One Spear of a neutral kingdom's holds an area. */
const kingdomIn = (area: string) => (g: GameData) => {
  g.units['k-1'] = { id: 'k-1', empireId: 'kingdom', type: 'spear', set: 'kingdom', area, mp: 0 }
  g.areas[area].heldBy = 'kingdom'
}
const strike = play('5 Swords march into Normandy.', march('red', 'gaul', ['normandy'], { count: 5 }))
const onward = play('Red moves no more.', endMovement('red'))

export const cases: EffectCase[] = [
  // ------------------------------------------------------------ Shortcut, Forced March, Lost!
  marching({
    id: 'C75-1a',
    title: 'Shortcut: mountains like plains',
    covers: ['C75-1'],
    world: { red: { areas: ['alps', 'illyria'], units: { alps: [['spear', 3]] } }, blue: { areas: ['thracia'] } },
    hand: ['Shortcut'],
    script: [
      refuse('Illyria and Epirus are mountains, 2 points each: too far for a Spear with 2.', march('red', 'alps', ['illyria', 'epirus'], { count: 2 }), /movement points/),
      play('Red knows a shortcut.', event('red', 'Shortcut', 'red')),
      play('Now they cost 1 each.', march('red', 'alps', ['illyria', 'epirus'], { count: 2 }), unitsIn('red', 'epirus', 2)),
    ],
  }),
  marching({
    id: 'C76-1a',
    title: 'Forced March: horsemen 2 areas further, foot soldiers 1',
    covers: ['C76-1', 'C76-2'],
    world: { red: { areas: ['rome', 'cisalpine', 'gaul', 'burgundy', 'lowCountries'], units: { rome: [['spear', 2], ['ltHorse', 1]] } }, blue },
    hand: ['Forced March'],
    script: [
      refuse('A Spear has 2 movement points: Burgundy is 3 away.', march('red', 'rome', ['cisalpine', 'gaul', 'burgundy'], { type: 'spear', count: 1 }), /movement points/),
      refuse('Light horse have 3: the Low Countries are 4 away.', march('red', 'rome', ['cisalpine', 'gaul', 'burgundy', 'lowCountries'], { type: 'ltHorse' }), /movement points/),
      play('Red forces the march.', event('red', 'Forced March', 'red')),
      play('A Spear reaches Burgundy,', march('red', 'rome', ['cisalpine', 'gaul', 'burgundy'], { type: 'spear', count: 1 }), unitsIn('red', 'burgundy', 2)),
      play('the horse goes 5 areas, to Schleswig.', march('red', 'rome', ['cisalpine', 'gaul', 'burgundy', 'lowCountries', 'schleswig'], { type: 'ltHorse' }), unitsIn('red', 'schleswig', 1)),
      refuse('Another point it hasn’t.', march('red', 'schleswig', ['denmark']), /movement points|Leave at least one/),
    ],
  }),
  marching({
    id: 'C76-1b',
    title: 'Forced March: ships 2 areas further too',
    covers: ['C76-1'],
    world: { red: { areas: ['burgundy'], units: { burgundy: [['spear', 1], ['galley', 1]] } }, blue },
    hand: ['Forced March'],
    script: [
      refuse('A Galley has 3 movement points: Morocco is 4 areas away.', march('red', 'burgundy', ['northSea', 'bayOfBiscay', 'pillarsOfHercules', 'morocco'], { type: 'galley' }), /movement points/),
      play('Red forces the pace.', event('red', 'Forced March', 'red')),
      play('Its Galley sails there.', march('red', 'burgundy', ['northSea', 'bayOfBiscay', 'pillarsOfHercules', 'morocco'], { type: 'galley' }), unitsIn('red', 'morocco', 1)),
    ],
  }),
  marching({
    id: 'C120-1a',
    title: 'Lost!: every area costs 1 more',
    covers: ['C120-1'],
    world: { ...home, red: { ...home.red, areas: ['rome', 'cisalpine'] }, hands: { blue: ['Lost!'] } },
    script: [
      ...blues('Red’s army is lost.', 'Lost!', 'red'),
      refuse('Gaul is 2 areas away, and now 4 points.', march('red', 'rome', ['cisalpine', 'gaul'], { count: 2 }), /movement points/),
      play('Cis-Alpine costs 2 instead of 1, and that is as far as they get.', march('red', 'rome', ['cisalpine'], { count: 2 }), unitsIn('red', 'cisalpine', 3)),
    ],
  }),
  marching({
    id: 'C120-1b',
    title: 'Not lost: two areas',
    covers: ['C120-1'],
    world: { ...home, red: { ...home.red, areas: ['rome', 'cisalpine'] } },
    script: [play('Without the card they reach Gaul.', march('red', 'rome', ['cisalpine', 'gaul'], { count: 2 }), unitsIn('red', 'gaul', 2))],
  }),

  // ------------------------------------------------------------ Mass Migration
  marching({
    id: 'C109-1a',
    title: 'Mass Migration: everybody goes',
    covers: ['C109-1', 'C109-2'],
    world: { red: { areas: ['rome', 'apulia'], units: { apulia: [['spear', 2]] }, leaders: { apulia: ['artist'] } }, blue },
    hand: ['Mass Migration'],
    script: [
      refuse('One unit must stay in Apulia.', march('red', 'apulia', ['rome']), /at least one unit/),
      play('Red’s people migrate.', event('red', 'Mass Migration', 'red')),
      play('Now both may go, with their artist.', march('red', 'apulia', ['rome'], { leaders: true }), unitsIn('red', 'apulia', 0), unitsIn('red', 'rome', 3)),
      play('Red moves no more.', endMovement('red'), holds('red', 'apulia', false)),
    ],
  }),

  // ------------------------------------------------------------ Breakthrough!
  marching({
    id: 'C40-1a',
    title: 'Breakthrough!: through the enemy’s lines',
    covers: ['C40-1', 'C40-3'],
    world: { red: { areas: ['cisalpine'], units: { cisalpine: [['sword', 6]] } }, blue: { areas: ['burgundy', 'gaul'] } },
    hand: ['Breakthrough!'],
    script: [
      refuse('Blue’s Spear in Gaul stops Red’s way to Normandy.', march('red', 'cisalpine', ['gaul', 'normandy'], { count: 3 }), /twice as many/),
      play('Red breaks through Blue’s lines.', event('red', 'Breakthrough!', 'red', 'blue')),
      refuse('A unit must stay in each area on the way.', march('red', 'cisalpine', ['gaul', 'normandy'], { count: 3 }), /Gaul/),
      play('2 Swords go into Gaul and stay to fight.', march('red', 'cisalpine', ['gaul'], { count: 2 })),
      play('3 more go on to Normandy.', march('red', 'cisalpine', ['gaul', 'normandy'], { count: 3 }), unitsIn('red', 'normandy', 3), unitsIn('red', 'gaul', 2)),
      onward,
      fight('Gaul is fought for.', check('There was a battle', (s) => rounds(s).length > 0)),
    ],
  }),
  marching({
    id: 'C40-2a',
    title: 'Breakthrough!: only the one empire’s lines',
    covers: ['C40-2'],
    world: { red: { areas: ['cisalpine'], units: { cisalpine: [['sword', 6]] } }, blue: { areas: ['burgundy'] }, green: { areas: ['gaul'] } },
    hand: ['Breakthrough!'],
    script: [
      play('Red breaks through Blue’s lines.', event('red', 'Breakthrough!', 'red', 'blue')),
      play('2 Swords go into Green’s Gaul.', march('red', 'cisalpine', ['gaul'], { count: 1 })),
      refuse('Through Green’s they can’t.', march('red', 'cisalpine', ['gaul', 'normandy'], { count: 3 }), /twice as many/),
    ],
  }),

  // ------------------------------------------------------------ Blitzkrieg
  marching({
    id: 'C70-1a',
    title: 'Blitzkrieg: every leader a Tactician and a Strategist',
    covers: ['C70-1', 'C70-2'],
    world: { red: { areas: ['cisalpine'], units: { cisalpine: [['sword', 6]] }, leaders: { cisalpine: ['artist'] } }, blue: { areas: ['burgundy', 'normandy'] } },
    hand: ['Blitzkrieg'],
    script: [
      play('Red wages lightning war.', event('red', 'Blitzkrieg', 'red')),
      play('5 Swords go to Gaul with their Artist.', march('red', 'cisalpine', ['gaul'], { count: 5, leaders: true })),
      play('Red ends its movement: the Artist counts as a Strategist, so there is another.', endMovement('red'), strategy(true)),
      play('4 Swords and the Artist go on to Normandy.', march('red', 'gaul', ['normandy'], { count: 4, leaders: true })),
      play('Red ends that too. In the battle the Artist counts as a Tactician.', endMovement('red'), redrawing(true)),
    ],
  }),
  marching({
    id: 'C70-1b',
    title: 'Without Blitzkrieg an Artist is an Artist',
    covers: ['C70-1', 'C70-2'],
    world: { red: { areas: ['gaul'], units: { gaul: [['sword', 6]] }, leaders: { gaul: ['artist'] } }, blue: { areas: ['burgundy', 'normandy'] } },
    script: [
      play('5 Swords go to Normandy with their Artist.', march('red', 'gaul', ['normandy'], { count: 5, leaders: true })),
      play('Red ends its movement: no second one. In the battle it must do with the card it picks.', endMovement('red'), strategy(false), redrawing(false)),
    ],
  }),

  // ------------------------------------------------------------ Veni! Vidi! Vici!, Guerillas, Conservator
  marching({
    id: 'C130-1a',
    title: 'Veni! Vidi! Vici!: the city spared, the area in order',
    covers: ['C130-1', 'C130-2'],
    world: conquest,
    hand: ['Veni! Vidi! Vici!'],
    script: [play('Red comes, sees and conquers.', event('red', 'Veni! Vidi! Vici!', 'red')), strike, onward, fight('Both sides lose units, and Red wins.', holds('red', 'normandy'), cityIs('normandy', 3), disordered(), check('Red lost a unit', (s) => Object.values(s.game.units).filter((u) => u.empireId === 'red').length < 6))],
  }),
  marching({
    id: 'C130-3a',
    title: 'Without it: a smaller city, in disorder',
    covers: ['C130-3'],
    world: conquest,
    script: [strike, onward, fight('Both sides lose units, and Red wins.', holds('red', 'normandy'), cityIs('normandy', 1), disordered('normandy'))],
  }),
  marching({
    id: 'C149-1a',
    title: 'Guerillas: a unit lost in the area taken',
    covers: ['C149-1', 'C149-2'],
    world: { ...conquest, blue: { areas: ['burgundy', 'normandy'] }, hands: { blue: ['Guerillas'] } },
    script: [
      ...blues('Blue’s people take to the woods.', 'Guerillas', 'red'),
      strike,
      onward,
      fight('Red wins without a loss in the battle, and still loses a Sword in Normandy.', holds('red', 'normandy'), unitsIn('red', 'normandy', 4), check('No Sword fell in the battle', (s) => (s.game.chronicle.findLast((x) => x.kind === 'battle')?.data?.losses as { active: number } | undefined)?.active, 0)),
    ],
  }),
  marching({
    id: 'C149-5a',
    title: 'Guerillas: empty land is liberated as well',
    covers: ['C149-5', 'C149-6'],
    world: { red: { areas: ['rome', 'cisalpine'], units: { rome: [['spear', 7]], cisalpine: [['spear', 1]] } }, blue: { areas: ['illyria'] }, hands: { blue: ['Guerillas'] } },
    script: [
      ...blues('Blue’s people take to the woods.', 'Guerillas', 'red'),
      play('One Spear joins the one in Cis-Alpine, which Red holds already.', march('red', 'rome', ['cisalpine'], { count: 1 })),
      play('3 Spears march into empty Apulia,', march('red', 'rome', ['apulia'], { count: 3 }), unitsIn('red', 'apulia', 3)),
      play('and a single one into empty Gaul.', march('red', 'cisalpine', ['gaul'], { count: 1 }), unitsIn('red', 'gaul', 1)),
      play(
        'The movement ends: Red loses a Spear in Apulia and the only one in Gaul, which is empty again. Rome and Cis-Alpine lose nothing.',
        endMovement('red'),
        unitsIn('red', 'apulia', 2),
        unitsIn('red', 'gaul', 0),
        unitsIn('red', 'rome', 3),
        unitsIn('red', 'cisalpine', 1),
        check('The Events panel names both losses', (s) => s.game.playedEvents?.at(-1)?.did?.filter((x) => /lose a Spear in/.test(x)).length, 2),
      ),
    ],
  }),
  marching({
    id: 'C149-5b',
    title: 'Guerillas: an empire that scatters into empty land is gone',
    covers: ['C149-5'],
    // Lior's game of 29 Dec 2026: the Aryans (card 7) left Oxiana, one Spear to each area.
    world: { red: { card: 7, age: 1, areas: ['oxiana'], units: { oxiana: [['spear', 3]] } }, blue: { areas: ['turkestan'] }, hands: { blue: ['Guerillas'] } },
    script: [
      ...blues('Blue’s people take to the hills.', 'Guerillas', 'red'),
      play('A Spear to Bihar,', march('red', 'oxiana', ['bihar'], { count: 1 })),
      play('one to Parthia,', march('red', 'oxiana', ['parthia'], { count: 1 })),
      play('and the last to Trans-Oxiana. The Aryans may leave land empty.', march('red', 'oxiana', ['transOxiana'], { count: 1 })),
      play('Each area costs a unit, and each had only one.', endMovement('red'), check('Red has no units left', (s) => Object.values(s.game.units).filter((u) => u.empireId === 'red').length, 0), check('The Manoeuvre is over', (s) => s.game.step.kind !== 'move')),
    ],
  }),
  marching({
    id: 'C149-7a',
    title: 'Guerillas: a kingdom’s land too',
    covers: ['C149-7'],
    world: { deck: [3], red: conquest.red, blue: { areas: ['burgundy'] }, hands: { blue: ['Guerillas'] }, edit: kingdomIn('normandy') },
    script: [
      ...blues('Blue’s people take to the woods.', 'Guerillas', 'red'),
      play('5 Swords march on the kingdom in Normandy.', march('red', 'gaul', ['normandy'], { count: 5 })),
      onward,
      fight('Red wins and loses a Sword to the guerillas.', holds('red', 'normandy'), check('One Sword less than the battle left', (s) => Object.values(s.game.units).filter((u) => u.empireId === 'red' && u.area === 'normandy').length + ((s.game.chronicle.findLast((x) => x.kind === 'battle')?.data?.losses as { active: number } | undefined)?.active ?? 0), 4)),
    ],
  }),
  marching({
    id: 'C46-1a',
    title: 'Conservator: the fort and the artefacts stay',
    covers: ['C46-1', 'C46-2'],
    world: { ...conquest, blue: { ...conquest.blue, forts: ['normandy'], onMap: { normandy: ['summerPalace'] } } },
    hand: ['Conservator'],
    script: [play('Red conserves what it finds.', event('red', 'Conservator', 'red')), strike, onward, fight('Red takes Normandy.', holds('red', 'normandy'), fort('normandy', true), has('red', 'summerPalace'), hasNot('blue', 'summerPalace'))],
  }),
  marching({
    id: 'C46-3a',
    title: 'Conservator: the Golden Age goes on',
    covers: ['C46-3'],
    world: { ...conquest, hands: { blue: ['Golden Age'] } },
    hand: ['Conservator'],
    script: [
      play('Blue has a Golden Age in Normandy.', event('blue', 'Golden Age', 'normandy')),
      play('Blue is done.', passWindow('blue')),
      play('Red conserves what it finds.', event('red', 'Conservator', 'red')),
      strike,
      onward,
      fight('Red takes Normandy, and the Golden Age with it.', holds('red', 'normandy'), check('The Golden Age in Normandy is Red’s', (s) => [s.game.goldenAge?.area, s.game.goldenAge?.empireId], ['normandy', 'red'])),
    ],
  }),
  marching({
    id: 'C46-4a',
    title: 'Without it both are lost',
    covers: ['C46-4'],
    world: { ...conquest, blue: { ...conquest.blue, forts: ['normandy'], onMap: { normandy: ['summerPalace'] } } },
    script: [strike, onward, fight('Red takes Normandy.', holds('red', 'normandy'), fort('normandy', false), hasNot('red', 'summerPalace'), hasNot('blue', 'summerPalace'))],
  }),

  // ------------------------------------------------------------ God will protect
  marching({
    id: 'C113-1a',
    title: 'God will protect: no war among believers',
    covers: ['C113-1', 'C113-2'],
    world: { red: { areas: ['gaul'], units: { gaul: [['sword', 6]] }, has: ['pantheism'] }, blue: { areas: ['burgundy', 'normandy'], has: ['pantheism'] }, green: { areas: ['cisalpine'] }, hands: { blue: ['God will protect'] } },
    script: [
      ...blues('Blue trusts in the god it shares with Red.', 'God will protect', 'red'),
      refuse('Red’s army may not enter Normandy.', march('red', 'gaul', ['normandy'], { count: 3 }), /share your religion/),
      play('Green believes in nothing: Cis-Alpine is open.', march('red', 'gaul', ['cisalpine'], { count: 3 }), unitsIn('red', 'cisalpine', 3)),
    ],
  }),

  // ------------------------------------------------------------ Ships in the Night
  marching({
    id: 'C165-1a',
    title: 'Ships in the Night: past the enemy fleet, into his land',
    covers: ['C165-1', 'C165-2'],
    world: { red: { areas: ['rome'], units: { rome: [['spear', 2], ['galley', 1]] } }, blue: { areas: ['greece', 'carthage', 'westernMediterranean'], units: { westernMediterranean: [['galley', 2]] } } },
    hand: ['Ships in the Night'],
    script: [
      refuse('Blue’s 2 Galleys in the Western Mediterranean bar the way to Blue’s Carthage.', by('red', { type: 'MOVE', unitIds: ['red-rome-galley-1', 'red-rome-spear-1'], leaderIds: [], path: ['westernMediterranean', 'carthage'] }), /block Western Mediterranean/),
      play('Red waits for the night.', event('red', 'Ships in the Night', 'red')),
      play('Its Galley slips through with a Spear, and leaves nothing behind.', by('red', { type: 'MOVE', unitIds: ['red-rome-galley-1', 'red-rome-spear-1'], leaderIds: [], path: ['westernMediterranean', 'carthage'] }), unitsIn('red', 'carthage', 2), unitsIn('red', 'westernMediterranean', 0)),
    ],
  }),

  // ------------------------------------------------------------ Stolen March
  marching({
    id: 'C129-1a',
    title: 'Stolen March: into the enemy’s camp before he moves',
    covers: ['C129-1', 'C129-2', 'C129-3'],
    world: { ...conquest, blue: { areas: ['burgundy', 'normandy'], units: { normandy: [['spear', 3]] } }, hands: { blue: ['Stolen March'] } },
    script: [
      ...blues('2 of Blue’s 3 Spears in Normandy march into Red’s Gaul.', 'Stolen March', 'normandy', 'gaul').map((s, i) => (i ? s : { ...s, checks: [unitsIn('blue', 'gaul', 2), unitsIn('blue', 'normandy', 1)] })),
      refuse('Red’s army there can’t move now.', march('red', 'gaul', ['normandy'], { count: 4 }), /Stolen March/),
      onward,
      fight('It fights for Gaul instead.', check('There was a battle', (s) => rounds(s).length > 0)),
    ],
  }),
  marching({
    id: 'C129-1b',
    title: 'Stolen March: or into an area of one’s own',
    covers: ['C129-1'],
    world: { ...conquest, blue: { areas: ['burgundy', 'normandy'], units: { normandy: [['spear', 3]] } }, hands: { blue: ['Stolen March'] } },
    script: [
      play('2 of Blue’s 3 Spears in Normandy fall back to Burgundy.', event('blue', 'Stolen March', 'normandy', 'burgundy'), unitsIn('blue', 'burgundy', 3), unitsIn('blue', 'normandy', 1)),
      play('Blue is done.', passWindow('blue')),
      play('Red’s army moves as it likes.', march('red', 'gaul', ['normandy'], { count: 4 })),
    ],
  }),
  marching({
    id: 'C129-4a',
    title: 'Stolen March: not with the last unit',
    covers: ['C129-4', 'C129-1'],
    world: { ...conquest, blue: { areas: ['burgundy', 'normandy'], units: { burgundy: [['spear', 2]] } }, hands: { blue: ['Stolen March'] } },
    script: [
      refuse('Blue has only one Spear in Normandy.', event('blue', 'Stolen March', 'normandy', 'gaul'), /last/),
      refuse('Red’s own Gaul isn’t Blue’s to march from.', event('blue', 'Stolen March', 'gaul', 'normandy'), /your own empire/),
    ],
  }),

  // ------------------------------------------------------------ La Belle Alliance
  marching({
    id: 'C77-1a',
    title: 'La Belle Alliance: friends pass through',
    covers: ['C77-1', 'C77-2', 'C77-3'],
    world: { red: { areas: ['gaul'], units: { gaul: [['spear', 4]] } }, blue: { areas: ['burgundy'], units: { burgundy: [['spear', 2]] } }, green: { areas: ['honshu'] }, markers: [['red', 'manoeuvre'], ['blue', 'manoeuvre'], ['green', 'civilise']] },
    hand: ['La Belle Alliance'],
    script: [
      play('Red and Blue are allies. Their markers are turned face up.', event('red', 'La Belle Alliance', 'red', 'blue'), check('Everybody knows Blue is going to manoeuvre', (s) => s.game.lastEvents.some((x) => /Blue: Manoeuvre/.test(x)))),
      refuse('Red’s Spears can’t stop in Blue’s Burgundy,', march('red', 'gaul', ['burgundy'], { count: 2 }), /not stop/),
      play('but they may go through it, to the Low Countries.', march('red', 'gaul', ['burgundy', 'lowCountries'], { count: 2 }), unitsIn('red', 'lowCountries', 2)),
      play('Red moves no more.', endMovement('red')),
      until('Red ends its action.', (s) => s.game.step.kind !== 'conflicts' && !(s.game.step.kind === 'move' && s.game.step.empireId === 'red'), mayPlay()),
      play('Blue manoeuvres.', flip('blue', 'manoeuvre')),
      refuse('It can’t stop in Red’s Gaul either.', march('blue', 'burgundy', ['gaul'], { count: 1 }), /not stop/),
      play('Through it, to Normandy, it can.', march('blue', 'burgundy', ['gaul', 'normandy'], { count: 1 }), unitsIn('blue', 'normandy', 1)),
    ],
  }),
]
