// The specials only one or two empires have: riding along, buying off an
// attacker, slipping away before a battle, marriage, prizes, assassins, popes,
// a government or religion to begin with, and the empires that break away from
// another and take after it.

import { cardById } from '../../src/data/cards/index.ts'
import type { GameState } from '../../src/rules.ts'
import type { GameData, Leader } from '../../src/types.ts'
import { by, cardId, check, disordered, empireOf, endAction, endMovement, flip, gainsGlory, gainsMoney, has, hasElites, harvested, hasNot, holds, idOf, lucky, march, modifier, Name, nextTurn, placeName, play, refuse, tradeWith, unitsIn, until, waitsFor, world, type Check, type EffectCase, type EmpireSpec, type Move, type ScriptStep, type Seat, type WorldSpec } from '../kit.ts'
import { actionOver, alone, attack, beforeStart, empire, far, fightOver, freeManoeuvres, home, inBattle, nameOf, orders, quiet, rise, startWith, type Rising } from './parts.ts'

/** Units picked by type and number, as one stack. */
const ride = (seat: Seat, from: string, path: string[], pick: Record<string, number>): Move =>
  by(seat, (s) => ({ type: 'MOVE', unitIds: Object.entries(pick).flatMap(([type, n]) => Object.values(s.game.units).filter((u) => u.empireId === idOf(s.game, seat) && u.area === from && u.type === type).slice(0, n).map((u) => u.id)), leaderIds: [], path }))
const typeIn = (seat: Seat, area: string, type: string, n: number) => check(`${n} ${type === 'spear' ? 'Spears' : 'Chariots'} of ${Name(seat)}’s in ${placeName(area)}`, (s) => Object.values(s.game.units).filter((u) => u.empireId === idOf(s.game, seat) && u.area === area && u.type === type).length, n)
/** A named leader already on the map. */
const named = (seat: Seat, area: string, name: string, types: Leader['types']) => (g: GameData) => {
  g.leaders[name] = { id: name, counter: name, name, types, named: true, empireId: seat, area }
  g.namedUsed.push(name)
}
const leaderIs = (name: string, area: string | null) => check(area ? `${name} is in ${placeName(area)}` : `${name} is gone`, (s) => Object.values(s.game.leaders).find((l) => l.name === name)?.area ?? null, area)

/** How many battles were fought out, not counting those an evasion ended before the first round. */
const fights = (s: GameState) => s.game.chronicle.filter((x) => x.kind === 'battle' && ((x.data?.rounds as unknown[] | undefined) ?? []).length).length

// ------------------------------------------------------------ in a Manoeuvre

const bribe = (seat: Seat, pay: boolean): Move => by(seat, { type: 'BRIBE', pay })
const phoenicia = (spec: Partial<WorldSpec> = {}) => () => world({ red: empire(9, { areas: ['syria'], age: 2, units: { syria: [['spear', 2]] } }), blue: { areas: ['cappadocia'], age: 2, units: { cappadocia: [['spear', 4]] } }, markers: [['blue', 'manoeuvre'], ['red', 'civilise']], ...spec })

const riders = () => alone(empire(14, { areas: ['austria', 'hungary', 'ukraine'], age: 2, units: { austria: [['chariot', 2], ['spear', 3]] } }), { markers: [['red', 'manoeuvre']] })

/** Red's ships carry units over the sea. */
const ferry = (age: number) => () => alone(empire(23, { areas: ['germany'], age, units: { germany: [['spear', 4], ['galley', 1]] } }), { markers: [['red', 'manoeuvre']] })

const evade = (seat: Seat, to: string | null): Move =>
  by(seat, (s) => {
    const c = s.game.step.kind === 'conflicts' ? s.game.step.conflict : null
    return to ? { type: 'RETREAT', retreat: true, to: Object.fromEntries(Object.values(s.game.units).filter((u) => u.empireId === idOf(s.game, seat) && u.area === c?.area).map((u) => [u.id, to])) } : { type: 'RETREAT', retreat: false }
  })
const vietnam = () => world({ red: empire(84, { areas: ['tongKing', 'champa', 'kwangsi'], age: 3, units: { tongKing: [['spear', 2]], champa: [['spear', 1]], kwangsi: [['spear', 1]] } }), blue: { areas: ['yunnan'], age: 3, units: { yunnan: [['spear', 7]] } }, markers: [['blue', 'manoeuvre'], ['red', 'civilise']] })

const invasion = (age: number, letter: string, k: number, want: number): EffectCase => ({
  id: `E87-${k}${letter}`,
  title: `Irish: a landing in age ${age}`,
  covers: [`E87-${k}`],
  start: () => world({ red: empire(87, { areas: ['ireland'], age, units: { ireland: [['spear', 1]], northSea: [['galley', 3], ['spear', 3]] } }), blue: { areas: ['england'], age, units: { england: [['spear', 1]] } }, markers: [['red', 'manoeuvre'], ['blue', 'civilise']] }),
  script: [
    ...attack('red', 'northSea', 'england', 3, 'Red’s Spears land in England from the sea.').map((s, i) => (i === 1 ? { ...s, move: march('red', 'northSea', ['england'], { type: 'spear' }) } : s)),
    until('The battle is fought out.', fightOver, modifier(want ? 'Blue gets 2 for defending against a landing' : 'Blue gets nothing for defending against a landing', 'defender', 'invasion', want)),
  ],
})

const pirates = (at: 'easternMediterranean' | 'syria') => () =>
  world({
    red: empire(98, { areas: ['cyprus'], age: 3, units: { cyprus: [['galley', 3], ['spear', 1]], ...(at === 'syria' ? { easternMediterranean: [['galley', 4], ['spear', 4]] } : {}) } }),
    blue: { areas: ['egypt', ...(at === 'syria' ? ['syria'] : [])], age: 3, units: { egypt: [['spear', 1]], ...(at === 'syria' ? { syria: [['spear', 1]] } : { easternMediterranean: [['galley', 1]] }) } },
    markers: [['red', 'manoeuvre'], ['blue', 'civilise']],
  })
const prize = (what: 'ship' | 'money'): Move =>
  by('red', (s) => {
    const c = s.game.step.kind === 'conflicts' ? s.game.step.conflict! : null
    return { type: 'COMMIT', prompt: c?.prompt ?? -1, unitIds: Object.values(s.game.units).filter((u) => u.empireId === 'red' && u.area === c?.area).map((u) => u.id), tactician: false, prize: what }
  })
const captured = (n: number) => check(n ? 'Red has taken a Galley' : 'Red has taken no ship', (s) => Object.values(s.game.units).filter((u) => u.empireId === 'red' && !u.id.startsWith('red-')).length, n)
const committing = (s: GameState) => (s.game.step.kind === 'conflicts' && s.game.step.conflict?.sub === 'commit') || fightOver(s)

const marry = (seat: Seat, to: string): Move => by(seat, { type: 'MARRY', empireId: to })
const married = (to: Seat | null) => check(to ? `The marriage marker is on ${Name(to)}` : 'The marriage marker is off', (s) => empireOf(s.game, 'red').marriage?.target ?? null, to)
const habsburg = () => world({ red: empire(46, { areas: ['austria'], age: 4 }), blue: { areas: ['hungary'], age: 4, units: { hungary: [['spear', 4]] } }, markers: [['red', 'production'], ['blue', 'manoeuvre'], ['blue', 'civilise']] })

// ------------------------------------------------------------ in a Civilise

const civilise = (seat: Seat, action: 'civilise' | 'wild' = 'civilise') => (action === 'wild' ? by(seat, (s: GameState) => ({ type: 'FLIP' as const, markerId: s.game.markers.find((m) => m.empireId === seat && m.face === 'wild')!.id, as: 'civilise' as const })) : flip(seat, 'civilise'))
const promote = (name: string, area: string): Move => by('red', { type: 'PROMOTE_NAMED', name, area })
const retire = (name: string): Move => by('red', (s) => ({ type: 'REMOVE_LEADER', leaderId: Object.values(s.game.leaders).find((l) => l.name === name)?.id ?? '' }))

/** Il Papa and the Dalai Lama: back in each new age, but once in an age. */
const again = (no: number, name: string, ks: [number, number]): EffectCase[] => [
  {
    id: `E${no}-${ks[0]}a`,
    title: `${nameOf(no)}: ${name} in a new age`,
    covers: [`E${no}-${ks[0]}`],
    start: () =>
      alone(empire(no, { age: 4, startAge: 3 }), {
        markers: [['red', 'civilise']],
        // He was promoted in age 3 and has died since.
        edit: (g) => {
          g.namedUsed.push(name)
          g.empires.red.specialsUsed = [`repromote:${name}:age3`]
        },
      }),
    script: [play(`Red, the ${nameOf(no)}, now in age 4, civilises. It had ${name} in age 3; he is dead.`, civilise('red')), play(`It promotes ${name} again.`, promote(name, home(no)), leaderIs(name, home(no)))],
  },
  {
    id: `E${no}-${ks[1]}a`,
    title: `${nameOf(no)}: ${name} once in an age`,
    covers: [`E${no}-${ks[1]}`, `E${no}-${ks[0]}`],
    start: () => alone(empire(no, { age: 3 }), { markers: [['red', 'civilise'], ['red', 'wild']] }),
    script: [
      play('Red civilises.', civilise('red')),
      play(`It promotes ${name}.`, promote(name, home(no)), leaderIs(name, home(no))),
      play('Red ends its Civilise.', endAction('red')),
      play('With its Wild card it civilises once more.', civilise('red', 'wild')),
      play(`${name} is retired.`, retire(name), leaderIs(name, null)),
      refuse(`He can’t come back in the same age.`, promote(name, home(no)), /once per age/),
    ],
  },
]

/** Whom an empire on its way to a Production pays. */
const tithe = (id: string, k: number, title: string, blue: EmpireSpec, say: string, pays: number, unit: number): EffectCase => ({
  id,
  title: `Papal States: ${title}`,
  covers: [`E89-${k}`],
  start: () => world({ red: empire(89, { areas: ['rome'], age: 3, has: ['christianity'] }), blue, markers: [['blue', 'production']] }),
  script: [play(say, flip('blue', 'production'), gainsMoney('red', pays), gainsMoney('blue', unit - pays))],
})

const assassins = (deck: number[], blueCard: number) => () =>
  world({ red: empire(109, { areas: ['alamut'], age: 3 }), blue: { card: blueCard, areas: ['oxiana'], age: 3, leaders: { oxiana: ['artist'] } }, markers: [['red', 'civilise']], deck })
const kill: Move = by('red', { type: 'ASSASSINATE', leaderId: 'blue-oxiana-artist-0' })
const pick = (seat: Seat, keep: boolean): Move => by(seat, { type: 'ASSASSIN_PICK', keep })
const lives = (yes: boolean) => check(yes ? 'Blue’s Artist is alive' : 'Blue’s Artist is dead', (s) => Boolean(s.game.leaders['blue-oxiana-artist-0']), yes)
const picking = (seat: Seat, value: number) => check(`${Name(seat)} holds a card of ${value}`, (s) => {
  const a = s.game.step.kind === 'civilise' ? s.game.step.assassination : undefined
  const card = (seat === 'red' ? a?.assassin : a?.target)?.card
  return card ? cardById(card).value : null
}, value)

// ------------------------------------------------------------ at the start

/** An empire that starts with a government or a religion on its card. */
const startsWithIt = (o: Rising & { k: number; artefact: string; name: string; may?: boolean; letter?: string; first?: boolean }): EffectCase => ({
  id: `E${o.no}-${o.k}${o.letter ?? 'a'}`,
  title: `${nameOf(o.no)}: ${o.name} from the start`,
  covers: [`E${o.no}-${o.k}`],
  start: () => beforeStart({ ...o, green: { has: o.first ? [] : [o.artefact] } }),
  script: [play('Red turns over its Start empire marker.', flip('red', 'start')), play(`${o.first ? `Nobody has ${o.name} yet, and being the first brings 1 glory more` : `Green has ${o.name} already`}. Red starts the ${nameOf(o.no)}${o.may ? `, and chooses to start with ${o.name}` : ''}.`, startWith(o.no, { ...(o.at ? { starts: o.at } : {}), ...(o.may ? { startsWith: o.artefact } : {}) }), has('red', o.artefact), gainsGlory('red', o.first ? 2 : 1))],
})

const setupSpecial = (body: { disorder?: string; adopt?: string; fromEmpireId?: string }): Move => by('red', { type: 'SETUP_SPECIAL', ...body })
const unrest = (no: number, at: string, next: string, away: string): EffectCase[] => [
  {
    id: `E${no}-2a`,
    title: `${nameOf(no)}: unrest next door`,
    covers: [`E${no}-2`],
    start: () => beforeStart({ no, age: 7, at: [at], blue: { areas: [far(0), next, away] } }),
    script: [
      ...rise({ no, age: 7, at: cardById(1000 + no).empire.starts.length ? undefined : [at] }),
      ...orders('red', [['rifle', 2]], at),
      play('Red has built all it wants.', endAction('red')),
      refuse(`${placeName(away)}, also Blue’s, isn’t next to ${placeName(at)}.`, setupSpecial({ disorder: away }), /next to a start area/),
      play(`${placeName(next)}, Blue’s, falls into disorder.`, setupSpecial({ disorder: next }), disordered(next)),
    ],
  },
]

/** An empire that breaks away from Blue: a province across the sea, in disorder and without a leader. */
const province = (no: number, parent: number, level: number, extra: Partial<EmpireSpec> = {}, markers: WorldSpec['markers'] = [['green', 'discard']]) => (): GameState => {
  const at = no === 99 ? 'cuba' : 'sicily'
  return world({ blue: { card: parent, areas: ['england', at], level, disordered: [at], units: { england: [['spear', 2]], [at]: [['spear', 2]] }, elites: 0, ...extra }, green: { areas: [far(0)], level }, markers: [['red', 'start'], ...markers], hands: { red: [no] } })
}
const breaksAway = (no: number, ...checks: Check[]): ScriptStep[] => {
  const at = no === 99 ? 'cuba' : 'sicily'
  return [play('Red turns over its Start empire marker.', flip('red', 'start')), play(`Red starts the ${nameOf(no)} in ${placeName(at)}, a disordered area of Blue’s without a leader.`, startWith(no, { starts: [at] }), ...checks)]
}
const takesAfter = (no: number, ks: { special: number; setUp: number; more?: EffectCase[] }): EffectCase[] => {
  const at = no === 99 ? 'cuba' : 'sicily'
  return [
    {
      id: `E${no}-1a`,
      title: `${nameOf(no)}: the units in its start area`,
      covers: [`E${no}-1`],
      start: province(no, 141, 15),
      script: breaksAway(no, holds('red', at), unitsIn('red', at, 2), unitsIn('blue', at, 0), unitsIn('blue', 'england', 2)),
    },
    {
      id: `E${no}-${ks.special}a`,
      title: `${nameOf(no)}: takes after the Umayyad`,
      covers: [`E${no}-${ks.special}`, `E${no}-${ks.setUp}`],
      start: province(no, 24, 17),
      script: [
        ...breaksAway(no, check('It has none of the 2 elite markers the Umayyad set up with', (s) => empireOf(s.game, 'red').elites, 0)),
        ...orders('red', [['hsArcher', 3], ['ltHorse', 4]], at),
        play('Red has built all it wants: it has none of their free Manoeuvres.', endAction('red'), actionOver),
      ],
    },
    ...(ks.more ?? []),
  ]
}

export const cases: EffectCase[] = [
  // ------------------------------------------------------------ Phoenicians
  {
    id: 'E9-2a',
    title: 'Phoenicians: money for an attacker to leave',
    covers: ['E9-2'],
    start: phoenicia(),
    script: [
      ...attack('blue', 'cappadocia', 'syria', 3),
      play('Red gives Blue 1 money for each of its 3 units, and they go back.', bribe('red', true), gainsMoney('red', -3), gainsMoney('blue', 3), unitsIn('blue', 'syria', 0), unitsIn('blue', 'cappadocia', 4), unitsIn('red', 'syria', 2), holds('red', 'syria'), quiet),
    ],
  },
  {
    id: 'E9-3a',
    title: 'Phoenicians: not where they attack',
    covers: ['E9-3'],
    start: phoenicia({ red: empire(9, { areas: ['syria'], age: 2, units: { syria: [['spear', 4]] } }), blue: { areas: ['cappadocia'], age: 2 }, markers: [['red', 'manoeuvre'], ['blue', 'civilise']] }),
    script: [...attack('red', 'syria', 'cappadocia', 3), refuse('The Phoenicians don’t control Cappadocia: they can’t buy Blue off there.', bribe('red', true), /no bribe/)],
  },
  {
    id: 'E9-4a',
    title: 'Phoenicians: they fight',
    covers: ['E9-4'],
    start: phoenicia(),
    script: [...attack('blue', 'cappadocia', 'syria', 3), play('Red keeps its money.', bribe('red', false), gainsMoney('red', 0), inBattle('syria')), until('The battle is fought out.', fightOver, check('A battle was fought', (s) => fights(s) > 0))],
  },
  // ------------------------------------------------------------ Romans
  {
    id: 'E12-4a',
    title: 'Romans: land liberated in the free Manoeuvre',
    covers: ['E12-4'],
    start: () => beforeStart({ no: 12, age: 2, blue: { areas: [far(0), 'cisalpine'], units: { cisalpine: [['spear', 1]] } } }),
    script: [
      ...rise({ no: 12, age: 2 }),
      ...orders('red', [['sword', 2, 4]], 'rome'),
      play('Red has built all it wants.', endAction('red'), hasElites('red', 0), freeManoeuvres(1)),
      play('3 Swords go into Cisalpine, Blue’s.', march('red', 'rome', ['cisalpine'], { count: 3 })),
      play('Red has finished moving.', endMovement('red')),
      until('The battle is fought out and Red wins.', fightOver, holds('red', 'cisalpine'), hasElites('red', 1)),
    ],
  },
  {
    id: 'E12-4b',
    title: 'Romans: land Caesar liberates in the free Manoeuvre',
    covers: ['E12-4'],
    start: () => beforeStart({ no: 12, age: 2, blue: { areas: [far(0), 'illyria'], units: { illyria: [['spear', 1]] } } }),
    script: [
      ...rise({ no: 12, age: 2 }),
      ...orders('red', [['sword', 2, 5]], 'rome'),
      play('Caesar, a Strategist, leads them.', by('red', { type: 'SETUP_LEADER', name: 'Caesar', area: 'rome' })),
      play('Red has built all it wants.', endAction('red'), freeManoeuvres(1)),
      play('Caesar and 4 Swords go into Cisalpine, nobody’s.', march('red', 'rome', ['cisalpine'], { count: 4, leaders: true })),
      play('Red has finished moving; Caesar and his men may move again.', endMovement('red'), hasElites('red', 0)),
      play('He leads 3 on into Illyria, Blue’s.', march('red', 'cisalpine', ['illyria'], { count: 3, leaders: true })),
      play('They have finished moving.', endMovement('red')),
      until('The battle is fought out and Red wins.', fightOver, holds('red', 'illyria'), hasElites('red', 1)),
    ],
  },
  {
    id: 'E12-6a',
    title: 'Romans: a leader dies',
    covers: ['E12-6'],
    start: () => world({ red: empire(12, { areas: ['rome', 'cisalpine'], age: 2, elites: 2, units: { cisalpine: [['spear', 1]] }, leaders: { cisalpine: ['artist'] } }), blue: { areas: ['alps'], age: 2, units: { alps: [['sword', 5]] } }, markers: [['blue', 'manoeuvre'], ['red', 'civilise']] }),
    script: [...attack('blue', 'alps', 'cisalpine', 4), until('The battle is fought out. Red’s Artist dies with its last unit there.', fightOver, holds('blue', 'cisalpine'), check('Red’s Artist is dead', (s) => Object.keys(s.game.leaders).length, 0), hasElites('red', 1))],
  },
  // ------------------------------------------------------------ Celts
  {
    id: 'E14-1a',
    title: 'Celts: a Spear rides along',
    covers: ['E14-1'],
    start: riders,
    script: [
      play('Red manoeuvres.', flip('red', 'manoeuvre')),
      play('A Chariot takes a Spear along through Hungary and Ukraine to the Don Basin, 3 areas; on foot a Spear gets no further than Ukraine.', ride('red', 'austria', ['hungary', 'ukraine', 'donBasin'], { chariot: 1, spear: 1 }), typeIn('red', 'donBasin', 'spear', 1), typeIn('red', 'donBasin', 'chariot', 1)),
    ],
  },
  {
    id: 'E14-2a',
    title: 'Celts: one ride in a Manoeuvre',
    covers: ['E14-2'],
    start: riders,
    script: [
      play('Red manoeuvres.', flip('red', 'manoeuvre')),
      play('A Chariot takes a Spear along through Hungary and Ukraine to the Don Basin.', ride('red', 'austria', ['hungary', 'ukraine', 'donBasin'], { chariot: 1, spear: 1 })),
      refuse('The other Chariot can’t take another.', ride('red', 'austria', ['hungary', 'ukraine', 'donBasin'], { chariot: 1, spear: 1 }), /mov/i),
      play('It can go alone.', ride('red', 'austria', ['hungary', 'ukraine', 'donBasin'], { chariot: 1 }), typeIn('red', 'donBasin', 'chariot', 2)),
    ],
  },
  {
    id: 'E14-3a',
    title: 'Celts: the ride ends their move',
    covers: ['E14-3'],
    start: () => alone(empire(14, { areas: ['austria', 'hungary', 'ukraine'], age: 2, units: { austria: [['chariot', 1], ['spear', 2]] } }), { markers: [['red', 'manoeuvre']] }),
    script: [
      play('Red manoeuvres.', flip('red', 'manoeuvre')),
      play('A Chariot takes a Spear along through Hungary and Ukraine to the Don Basin.', ride('red', 'austria', ['hungary', 'ukraine', 'donBasin'], { chariot: 1, spear: 1 })),
      refuse('The Spear can’t go on.', ride('red', 'donBasin', ['caucasus'], { spear: 1 }), /mov/i),
      refuse('Nor can the Chariot.', ride('red', 'donBasin', ['caucasus'], { chariot: 1 }), /mov/i),
    ],
  },
  // ------------------------------------------------------------ Saxons
  {
    id: 'E23-3a',
    title: 'Saxons: 2 units on a ship in age 2',
    covers: ['E23-3'],
    start: ferry(2),
    script: [play('Red manoeuvres. It has 1 Galley and 4 Spears in Germany.', flip('red', 'manoeuvre')), refuse('The Galley can’t take 3 Spears to Sweden.', ride('red', 'germany', ['balticSea', 'sweden'], { galley: 1, spear: 3 }), /ship/i), play('It takes 2.', ride('red', 'germany', ['balticSea', 'sweden'], { galley: 1, spear: 2 }), typeIn('red', 'sweden', 'spear', 2))],
  },
  {
    id: 'E23-4a',
    title: 'Saxons: 1 unit on a ship in age 3',
    covers: ['E23-4'],
    start: ferry(3),
    script: [play('Red manoeuvres. It has 1 Galley and 4 Spears in Germany.', flip('red', 'manoeuvre')), refuse('The Galley can’t take 2 Spears to Sweden.', ride('red', 'germany', ['balticSea', 'sweden'], { galley: 1, spear: 2 }), /ship/i), play('It takes 1.', ride('red', 'germany', ['balticSea', 'sweden'], { galley: 1, spear: 1 }), typeIn('red', 'sweden', 'spear', 1))],
  },
  // ------------------------------------------------------------ Macedonians
  {
    id: 'E15-4b',
    title: 'Macedonians: Alexander moves again after each free Manoeuvre',
    covers: ['E15-4'],
    start: () => beforeStart({ no: 15, age: 2 }),
    script: [
      ...rise({ no: 15, age: 2 }),
      ...orders('red', [['spear', 2, 4], ['archer', 3, 2]], 'epirus'),
      play('Alexander, a Strategist, leads them.', by('red', { type: 'SETUP_LEADER', name: 'Alexander', area: 'epirus' })),
      play('Red has built all it wants.', endAction('red'), freeManoeuvres(2)),
      play('Alexander and 5 units go to Thracia.', march('red', 'epirus', ['thracia'], { count: 5, leaders: true })),
      play('Red has finished moving; Alexander and his men may move again.', endMovement('red')),
      play('He takes 4 of them to Dacia.', march('red', 'thracia', ['dacia'], { count: 4, leaders: true })),
      play('That was the first free Manoeuvre.', endMovement('red'), freeManoeuvres(1)),
      play('In the second he takes 3 to Ukraine.', march('red', 'dacia', ['ukraine'], { count: 3, leaders: true })),
      play('Red has finished moving; Alexander and his men may move again.', endMovement('red')),
      play('He takes 2 to the Don Basin.', march('red', 'ukraine', ['donBasin'], { count: 2, leaders: true }), leaderIs('Alexander', 'donBasin')),
      play('That was the second free Manoeuvre.', endMovement('red'), actionOver),
    ],
  },
  // ------------------------------------------------------------ Mongols
  {
    id: 'E41-10a',
    title: 'Mongols: a neighbour’s end',
    covers: ['E41-10'],
    start: () => world({ red: empire(41, { age: 3 }), blue: { areas: ['manchuria'], age: 3 }, green: { areas: ['iceland'], age: 3 }, orange: { areas: ['tasmania'], age: 3 }, markers: [['blue', 'discard'], ['green', 'discard'], ['orange', 'discard']] }),
    script: [
      play('Blue discards its empire in Manchuria, next to Mongolia.', flip('blue', 'discard'), gainsGlory('red', 2)),
      play('Green discards its empire in Iceland, which isn’t next to the Mongols.', flip('green', 'discard'), gainsGlory('red', 0)),
    ],
  },
  {
    id: 'E41-10b',
    title: 'Mongols: an empire of the same player',
    covers: ['E41-10'],
    start: () => world({ red: empire(41, { age: 3 }), blue: { areas: ['manchuria'], age: 3, owner: 'red' }, green: { areas: ['iceland'], age: 3 }, markers: [['blue', 'discard'], ['green', 'discard']] }),
    script: [play('Red’s player discards their other empire, in Manchuria, next to the Mongols.', flip('blue', 'discard'), gainsGlory('red', 0))],
  },
  // ------------------------------------------------------------ Hapsburgs
  {
    id: 'E46-3a',
    title: 'Hapsburgs: marriage, and the in-laws march in',
    covers: ['E46-3', 'E46-4'],
    start: habsburg,
    script: [
      play('Red, the Hapsburgs, produces.', flip('red', 'production')),
      play('It puts its marriage marker on Blue.', marry('red', 'blue'), married('blue')),
      refuse('Only one a marriage in each action.', marry('red', 'green'), /once each/),
      play('Red ends its Production.', endAction('red'), married('blue')),
      play('Blue manoeuvres: its next action.', flip('blue', 'manoeuvre')),
      play('Blue’s units go into Austria, Hapsburg land.', march('blue', 'hungary', ['austria'], { count: 3 }), gainsGlory('blue', -3)),
    ],
  },
  {
    id: 'E46-5a',
    title: 'Hapsburgs: marriage, and the in-laws stay out',
    covers: ['E46-5', 'E46-3'],
    start: habsburg,
    script: [
      play('Red, the Hapsburgs, produces.', flip('red', 'production')),
      play('It puts its marriage marker on Blue.', marry('red', 'blue'), married('blue')),
      play('Red ends its Production.', endAction('red')),
      play('Blue manoeuvres.', flip('blue', 'manoeuvre')),
      play('Blue’s units go into Dacia, nobody’s.', march('blue', 'hungary', ['dacia'], { count: 3 }), gainsGlory('blue', 0), married('blue')),
      play('Blue has finished moving.', endMovement('blue'), gainsGlory('blue', 0), married(null)),
    ],
  },
  // ------------------------------------------------------------ Vietnamese
  {
    id: 'E84-2a',
    title: 'Vietnamese: they slip away',
    covers: ['E84-2', 'E84-3'],
    start: vietnam,
    script: [
      play('Blue manoeuvres.', flip('blue', 'manoeuvre')),
      play('3 of its units go into Tong King.', march('blue', 'yunnan', ['tongKing'], { count: 3 })),
      play('3 go into Kwangsi.', march('blue', 'yunnan', ['kwangsi'], { count: 3 })),
      play('Blue has finished moving.', endMovement('blue')),
      play('Blue has the battle in Tong King first.', by('blue', { type: 'RESOLVE_CONFLICT', area: 'tongKing' }), inBattle('tongKing')),
      play('Red’s 2 units slip away to Champa, before any battle.', evade('red', 'champa'), unitsIn('red', 'champa', 3), unitsIn('red', 'tongKing', 0), holds('blue', 'tongKing'), check('No battle was fought', (s) => fights(s), 0)),
      refuse('In Kwangsi they must fight: once in an action.', evade('red', 'champa'), /./),
      until('That battle is fought out.', fightOver, check('A battle was fought in Kwangsi', (s) => fights(s) > 0)),
    ],
  },
  {
    id: 'E84-4a',
    title: 'Vietnamese: they stay',
    covers: ['E84-4'],
    start: vietnam,
    script: [...attack('blue', 'yunnan', 'tongKing', 3), play('Red’s units stay and fight.', evade('red', null), inBattle('tongKing'), unitsIn('red', 'tongKing', 2)), until('The battle is fought out.', fightOver, check('A battle was fought', (s) => fights(s) > 0))],
  },
  // ------------------------------------------------------------ Irish
  invasion(2, 'a', 1, 0),
  invasion(3, 'b', 1, 0),
  invasion(4, 'a', 2, 2),
  // ------------------------------------------------------------ Papal States, Tibet
  ...again(89, 'Il Papa', [3, 4]),
  ...again(148, 'Dalai Lama', [1, 2]),
  tithe('E89-5a', 5, 'the tithe', { areas: ['cisalpine'], age: 3, has: ['christianity'] }, 'Blue, Christian and in Cisalpine, produces: 3 for the area, 1 for its city, less 1 for its unit, and 1 for the Pope.', 1, 3),
  tithe('E89-6a', 6, 'no tithe from others', { areas: ['cisalpine'], age: 3 }, 'Blue, in Cisalpine but not Christian, produces: 3 for the area, 1 for its city, less 1 for its unit.', 0, 3),
  tithe('E89-7a', 7, 'no tithe from far away', { areas: ['iceland'], age: 3, has: ['christianity'] }, 'Blue, Christian but in Iceland, out of Range, produces: 1 for the area, 1 for its city, less 1 for its unit.', 0, 1),
  // ------------------------------------------------------------ Pirate State
  {
    id: 'E98-3a',
    title: 'Pirate State: a ship as a prize',
    covers: ['E98-3', 'E98-6'],
    start: pirates('easternMediterranean'),
    script: [...attack('red', 'cyprus', 'easternMediterranean', 3), until('The cards are picked.', committing), play('Red commits its ships, and would have a ship as its prize. It wins: Blue’s lost Galley is Red’s, and it was a battle won at sea.', prize('ship'), unitsIn('blue', 'easternMediterranean', 0), captured(1), gainsMoney('red', 0), gainsGlory('red', 1))],
  },
  {
    id: 'E98-4a',
    title: 'Pirate State: money as a prize',
    covers: ['E98-4'],
    start: pirates('easternMediterranean'),
    script: [...attack('red', 'cyprus', 'easternMediterranean', 3), until('The cards are picked.', committing), play('Red commits its ships, and would have money as its prize. It wins: 3 money.', prize('money'), unitsIn('blue', 'easternMediterranean', 0), captured(0), gainsMoney('red', 3))],
  },
  {
    id: 'E98-5a',
    title: 'Pirate State: no prize on land',
    covers: ['E98-5', 'E98-6'],
    start: pirates('syria'),
    script: [
      play('Red manoeuvres.', flip('red', 'manoeuvre')),
      play('Its 4 Spears land in Syria, Blue’s.', march('red', 'easternMediterranean', ['syria'], { type: 'spear' })),
      play('Red has finished moving.', endMovement('red')),
      until('The battle is fought out and Red wins.', fightOver, holds('red', 'syria'), gainsMoney('red', 0), gainsGlory('red', 0), unitsIn('red', 'easternMediterranean', 4)),
    ],
  },
  // ------------------------------------------------------------ Assassins
  ...(([[109, 'a'], [136, 'b']] as const).map(([no, letter]): EffectCase => ({
    id: `E109-3${letter}`,
    title: no === 109 ? 'Assassins: Range through another empire' : 'Assassins: another empire’s Range stops there',
    covers: ['E109-3'],
    start: () => world({ red: { ...empire(no, { areas: ['alamut'], age: no === 109 ? 3 : 5 }) }, blue: { areas: ['kashmir'], age: 3 }, green: { areas: ['parthia', 'mesopotamia', 'persia', 'armenia', 'caspianSea', 'assyria', 'georgia'], age: 3, units: { caspianSea: [['galley', 1]] } }, markers: [['red', 'trade']], hands: { red: [153], blue: [152] } }),
    script: [
      play(`Red${no === 109 ? ', the Assassins, in age 3: Range 5,' : ', another empire, in age 5: Range 5 too,'} trades. Green’s areas lie all round Alamut.`, flip('red', 'trade')),
      no === 109 ? play('Blue, in Kashmir, 2 areas away behind Green, is in Range.', tradeWith('red', 'blue'), check('Red trades with Blue', (s) => s.game.step.kind, 'trade')) : refuse('Blue, in Kashmir, 2 areas away behind Green, is out of Range.', tradeWith('red', 'blue'), /within Range/),
    ],
  }))),
  {
    id: 'E109-4a',
    title: 'Assassins: a leader dies',
    covers: ['E109-4', 'E109-7'],
    start: assassins([1, 5], 160),
    script: [
      play('Red, the Assassins, civilises.', flip('red', 'civilise')),
      lucky(7919, play('It sends an assassin after Blue’s Artist, and picks a card.', kill, picking('red', 5), waitsFor('red'))),
      lucky(23757, play('It keeps it. Blue, with a Leader number of 1, picks 1 card: a 1. The Artist dies.', pick('red', true), lives(false), gainsGlory('red', 2))),
      refuse('Only one attempt in a Civilise.', kill, /once each Civilise|Target/),
    ],
  },
  {
    id: 'E109-5a',
    title: 'Assassins: a tie',
    covers: ['E109-5'],
    start: assassins([3], 160),
    script: [play('Red, the Assassins, civilises.', flip('red', 'civilise')), play('It sends an assassin after Blue’s Artist, and picks a 3.', kill, picking('red', 3)), play('It keeps it. Blue picks a 3 too: the Artist lives.', pick('red', true), lives(true), gainsGlory('red', 0))],
  },
  {
    id: 'E109-5b',
    title: 'Assassins: a lower card',
    covers: ['E109-5'],
    start: assassins([1, 5], 160),
    script: [play('Red, the Assassins, civilises.', flip('red', 'civilise')), lucky(47514, play('It sends an assassin after Blue’s Artist, and picks a card.', kill, picking('red', 1))), lucky(7919, play('It keeps its 1. Blue picks a 5: the Artist lives.', pick('red', true), lives(true), gainsGlory('red', 0)))],
  },
  {
    id: 'E109-6a',
    title: 'Assassins: how many cards each picks',
    covers: ['E109-6'],
    start: assassins([3], 136),
    script: [
      play('Red, the Assassins, civilises.', flip('red', 'civilise')),
      play('It sends an assassin after Blue’s Artist, and picks a card.', kill, waitsFor('red')),
      play('It throws it away and picks a second.', pick('red', false), waitsFor('red')),
      play(`It throws that away too: it must keep the third. Now Blue has picked one, and may pick up to ${cardById(1136).empire.leaders}, its Leader number.`, pick('red', false), waitsFor('blue')),
      play('Blue throws it away; it must keep the last. The cards are shown: a tie.', pick('blue', false), lives(true), check('The attempt is over', (s) => (s.game.step.kind === 'civilise' ? Boolean(s.game.step.assassination) : null), false)),
    ],
  },
  // ------------------------------------------------------------ Visigoths
  {
    id: 'E125-4a',
    title: 'Visigoths: Alaric at sea',
    covers: ['E125-4'],
    start: () => beforeStart({ no: 125, age: 3, level: undefined, orange: { card: 20, capital: false, areas: ['baltic'], units: { baltic: [['spear', 1]], blackSea: [['galley', 2], ['spear', 2]] } }, spec: { edit: named('orange', 'blackSea', 'Alaric', ['strategist']) } }),
    script: rise({ no: 125, age: 3 }, leaderIs('Alaric', 'dacia'), check('He is Red’s now', (s) => s.game.leaders.Alaric.empireId, 'e2'), check('Red has 2 Spears in Dacia', (s) => Object.values(s.game.units).filter((u) => u.area === 'dacia' && u.type === 'spear' && u.empireId === idOf(s.game, 'red')).length, 2), check('Nothing of the Goths is left in the Black Sea', (s) => Object.values(s.game.units).filter((u) => u.area === 'blackSea').length, 0)),
  },
  // ------------------------------------------------------------ to begin with
  startsWithIt({ no: 5, k: 3, age: 2, artefact: 'democracy', name: 'Democracy', may: true }),
  {
    id: 'E5-4a',
    title: 'Hellenes: no Democracy in age 1',
    covers: ['E5-4'],
    start: () => beforeStart({ no: 5, age: 1 }),
    script: [play('Red turns over its Start empire marker.', flip('red', 'start')), refuse('Starting in age 1, the Hellenes can’t begin with Democracy.', startWith(5, { startsWith: 'democracy' }), /can.t start with/), play('They start without.', startWith(5), hasNot('red', 'democracy'), gainsGlory('red', 0))],
  },
  startsWithIt({ no: 159, k: 1, age: 3, artefact: 'democracy', name: 'Democracy', may: true }),
  startsWithIt({ no: 159, k: 1, age: 4, artefact: 'democracy', name: 'Democracy', may: true, letter: 'b', first: true }),
  startsWithIt({ no: 134, k: 3, age: 7, artefact: 'socialism', name: 'Socialism' }),
  startsWithIt({ no: 146, k: 1, age: 3, artefact: 'christianity', name: 'Christianity', at: ['syria'], blue: { areas: [far(0), 'syria'] } }),
  // ------------------------------------------------------------ India, Pakistan, Iran
  ...unrest(151, 'pallava', 'maharashtra', 'sind'),
  ...unrest(152, 'pakistan', 'sind', 'maharashtra'),
  {
    id: 'E154-1a',
    title: 'Iran: a neighbour’s religion',
    covers: ['E154-1'],
    start: () => beforeStart({ no: 154, age: 6, blue: { areas: ['mesopotamia'], has: ['islam'] } }),
    script: [...rise({ no: 154, age: 6 }), ...orders('red', [['rifle', 2]], 'persia'), play('Red has built all it wants.', endAction('red')), play('It adopts Islam from Blue, in Mesopotamia.', setupSpecial({ adopt: 'islam', fromEmpireId: 'blue' }), has('red', 'islam'), has('blue', 'islam'), gainsGlory('red', 1), actionOver)],
  },
  {
    id: 'E154-2a',
    title: 'Iran: without a religion',
    covers: ['E154-2'],
    start: () => beforeStart({ no: 154, age: 6, blue: { areas: ['mesopotamia'], has: ['islam'] } }),
    script: [...rise({ no: 154, age: 6 }), ...orders('red', [['rifle', 2]], 'persia'), play('Red has built all it wants.', endAction('red')), play('It does without a religion.', endAction('red'), hasNot('red', 'islam'), gainsGlory('red', 0), actionOver)],
  },
  // ------------------------------------------------------------ Free State, Successor State
  ...takesAfter(99, {
    special: 3,
    setUp: 4,
    more: [
      { id: 'E99-2a', title: 'Free State: a leader', covers: ['E99-2'], start: province(99, 141, 15), script: [...breaksAway(99), ...orders('red', [['spear', 2]], 'cuba'), play('Red has built all it wants. A leader is drawn from the cup.', endAction('red'), check('It has a leader in Cuba', (s) => Object.values(s.game.leaders).filter((l) => l.empireId === idOf(s.game, 'red')).map((l) => l.area), ['cuba']))] },
      { id: 'E99-5a', title: 'Free State: takes after the Zulus', covers: ['E99-5'], start: province(99, 51, 26), script: [...breaksAway(99), refuse('Like the Zulus it can’t have ships.', by('red', { type: 'BUILD', unitType: 'galley', area: 'cuba', count: 1 }), /ship/i), refuse('Nor cavalry.', by('red', { type: 'BUILD', unitType: 'knight', area: 'cuba', count: 1 }), /cavalry/i)] },
    ],
  }),
  ...takesAfter(162, {
    special: 2,
    setUp: 3,
    more: [
      {
        id: 'E162-4a',
        title: 'Successor State: the glory of the Umayyad',
        covers: ['E162-4'],
        start: province(162, 24, 17),
        script: [...breaksAway(162), ...orders('red', [['spear', 2]], 'sicily'), play('Red has built all it wants.', endAction('red')), until('The turn goes on to its end.', nextTurn, harvested('red', 'homeland', 1), check('It takes glory for its areas in the world too, as the Umayyad’s card says', (s) => (s.game.chronicle.findLast((x) => x.kind === 'harvest')?.data?.lines as { empireId: string; what: string }[]).some((l) => l.empireId === idOf(s.game, 'red') && l.what === 'all areas in world')))],
      },
      {
        id: 'E162-5a',
        title: 'Successor State: the old empire is discarded',
        covers: ['E162-5'],
        start: province(162, 24, 17, {}, [['blue', 'discard']]),
        script: [
          ...breaksAway(162),
          ...orders('red', [['spear', 2]], 'sicily'),
          play('Red has built all it wants.', endAction('red')),
          play('Blue discards the Umayyad. The Successor State’s card goes instead: Red plays on as the Umayyad.', flip('blue', 'discard'), check('Red’s empire has the card of the Umayyad', (s) => empireOf(s.game, 'red').cardId, 1024), check('The card of the Successor State is discarded', (s) => s.game.discard.includes(1162), true), holds('red', 'sicily'), holds('blue', 'england', false)),
        ],
      },
    ],
  }),
]
