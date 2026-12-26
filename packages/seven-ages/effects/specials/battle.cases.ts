// Specials that make an empire's units count for more in a battle. The battles
// are fought in the same few places in Europe, whatever the empire: only the
// terrain, the age and who attacks matter.

import { UNIT_TYPE } from '../../src/engine/query.ts'
import { ageOf } from '../../src/data/progress.ts'
import { march, placeName, play, rounds, until, world, type EffectCase, type EmpireSpec } from '../kit.ts'
import { attack, empire, fightOver, inBattle, nameOf, unitName, valueOf } from './parts.ts'

/** Where the attackers come from and where the battle is, by its terrain. */
const FIELD: Record<string, [from: string, to: string]> = { fertile: ['austria', 'hungary'], forest: ['hungary', 'austria'], mountain: ['austria', 'alps'], sea: ['balticSea', 'northSea'] }

interface Fight {
  id: string
  no: number
  covers: string[]
  title: string
  unit: string
  /** Its level: the unit's own, unless the special goes by age. */
  level?: number
  side: 'attacks' | 'defends'
  on?: keyof typeof FIELD
  /** What each of its units counts, front and support. */
  worth: [number, number]
  /** And in the second round, for a special of the first. */
  second?: [number, number]
}

/** Two units of a kind on Red's side of a battle, and what they count. */
function fight(o: Fight): EffectCase {
  const [from, to] = FIELD[o.on ?? (UNIT_TYPE[o.unit].cls === 'ship' ? 'sea' : 'fertile')]
  const level = o.level ?? Math.max(UNIT_TYPE[o.unit].level, 2)
  const sea = to === 'northSea'
  const red = o.side === 'attacks'
  const base = red ? from : to
  const n = o.second ? 5 : 2
  const foe = sea ? (level >= 36 ? 'cruiser' : 'galley') : level >= 28 ? 'rifle' : 'spear'
  const mine: EmpireSpec = empire(o.no, { areas: sea ? ['denmark', base] : [base], level, capital: undefined, units: { [base]: [...(red && !sea ? [[o.unit === 'archer' ? 'spear' : 'archer', 1] as [string, number]] : []), [o.unit, n]] } })
  const theirs = red ? to : from
  const his: EmpireSpec = { areas: sea ? ['sweden', theirs] : [theirs], level, units: { [theirs]: [[foe, red ? (o.second ? 4 : 1) : o.second ? 6 : 3]] } }
  const terrain = o.on ?? (sea ? 'sea' : 'fertile')
  return {
    id: o.id,
    title: `${nameOf(o.no)}: ${o.title}`,
    covers: o.covers,
    start: () => world({ red: mine, blue: his, green: { areas: ['tasmania'], level }, markers: [[red ? 'red' : 'blue', 'manoeuvre']], ...(o.unit === 'elephant' ? { options: { kingdomsUnits: true } } : {}) }),
    script: [
      ...(red ? attackWith(o.unit, from, to, n, nameOf(o.no), level) : attack('blue', from, to, o.second ? 5 : 2)),
      until(`The first round is fought, ${sea ? 'at sea' : `in ${terrain}`}. ${red ? 'Red attacks' : `Red, the ${nameOf(o.no)}, defends`} with 2 ${unitName(o.unit)} units.`, (s) => rounds(s).length > 0 || fightOver(s), valueOf(red ? 'active' : 'defender', o.unit, ...o.worth)),
      ...(o.second ? [until('The second round is fought.', (s) => rounds(s).length > 1 || fightOver(s), valueOf(red ? 'active' : 'defender', o.unit, ...o.second, 1))] : []),
      until('The battle is fought out.', fightOver),
    ],
  }
}
/** The units of one kind go; whoever else is there stays behind. */
const moveOf = (unit: string, from: string, to: string, n: number) => play(`${n} ${unitName(unit)} units move from ${placeName(from)} into ${placeName(to)}.`, march('red', from, [to], { count: n, type: unit }))
const attackWith = (unit: string, from: string, to: string, n: number, name: string, level: number) => {
  const [flipStep, , over] = attack('red', from, to, n)
  return [{ ...flipStep, say: `Red, the ${name}, on level ${level}, in age ${ageOf(level)}, manoeuvres.` }, moveOf(unit, from, to, n), { ...over, checks: [inBattle(to)] }]
}

export const cases: EffectCase[] = [
  // ------------------------------------------------------------ always
  fight({ id: 'E5-2a', no: 5, covers: ['E5-2'], title: 'Galleys attacking', unit: 'galley', side: 'attacks', worth: [4, 1] }),
  fight({ id: 'E5-2b', no: 5, covers: ['E5-2'], title: 'Galleys defending', unit: 'galley', side: 'defends', worth: [4, 1] }),
  fight({ id: 'E12-2a', no: 12, covers: ['E12-2'], title: 'Swords attacking', unit: 'sword', side: 'attacks', worth: [5, 1] }),
  fight({ id: 'E12-2b', no: 12, covers: ['E12-2'], title: 'Swords defending', unit: 'sword', side: 'defends', worth: [5, 1] }),
  fight({ id: 'E13-3a', no: 13, covers: ['E13-3'], title: 'Hs. archers attacking', unit: 'hsArcher', side: 'attacks', worth: [2, 6] }),
  fight({ id: 'E13-3b', no: 13, covers: ['E13-3'], title: 'Hs. archers defending', unit: 'hsArcher', side: 'defends', worth: [2, 6] }),
  fight({ id: 'E15-1a', no: 15, covers: ['E15-1'], title: 'Lt. horse attacking', unit: 'ltHorse', side: 'attacks', worth: [5, 2] }),
  fight({ id: 'E15-1b', no: 15, covers: ['E15-1'], title: 'Lt. horse defending', unit: 'ltHorse', side: 'defends', worth: [5, 2] }),
  fight({ id: 'E15-2a', no: 15, covers: ['E15-2'], title: 'Spears attacking', unit: 'spear', side: 'attacks', worth: [2, 3] }),
  fight({ id: 'E15-2b', no: 15, covers: ['E15-2'], title: 'Spears defending', unit: 'spear', side: 'defends', worth: [2, 3] }),
  fight({ id: 'E17-2a', no: 17, covers: ['E17-2'], title: 'Elephants attacking', unit: 'elephant', side: 'attacks', worth: [4, 2] }),
  fight({ id: 'E17-2b', no: 17, covers: ['E17-2'], title: 'Elephants defending', unit: 'elephant', side: 'defends', worth: [4, 2] }),
  fight({ id: 'E20-1a', no: 20, covers: ['E20-1'], title: 'Lt. horse attacking', unit: 'ltHorse', side: 'attacks', worth: [5, 2] }),
  fight({ id: 'E20-1b', no: 20, covers: ['E20-1'], title: 'Lt. horse defending', unit: 'ltHorse', side: 'defends', worth: [5, 2] }),
  fight({ id: 'E21-2a', no: 21, covers: ['E21-2'], title: 'Knights attacking', unit: 'knight', side: 'attacks', worth: [7, 4] }),
  fight({ id: 'E21-2b', no: 21, covers: ['E21-2'], title: 'Knights defending', unit: 'knight', side: 'defends', worth: [7, 4] }),
  fight({ id: 'E22-2a', no: 22, covers: ['E22-2'], title: 'Swords attacking', unit: 'sword', side: 'attacks', worth: [5, 1] }),
  fight({ id: 'E22-2b', no: 22, covers: ['E22-2'], title: 'Swords defending', unit: 'sword', side: 'defends', worth: [5, 1] }),
  fight({ id: 'E24-2a', no: 24, covers: ['E24-2'], title: 'Hs. archers attacking', unit: 'hsArcher', side: 'attacks', worth: [2, 6] }),
  fight({ id: 'E24-2b', no: 24, covers: ['E24-2'], title: 'Hs. archers defending', unit: 'hsArcher', side: 'defends', worth: [2, 6] }),
  fight({ id: 'E25-2a', no: 25, covers: ['E25-2'], title: 'Elephants attacking', unit: 'elephant', side: 'attacks', worth: [3, 3] }),
  fight({ id: 'E25-2b', no: 25, covers: ['E25-2'], title: 'Elephants defending', unit: 'elephant', side: 'defends', worth: [3, 3] }),
  fight({ id: 'E36-5a', no: 36, covers: ['E36-5'], title: 'Knights attacking', unit: 'knight', side: 'attacks', worth: [7, 4] }),
  fight({ id: 'E36-5b', no: 36, covers: ['E36-5'], title: 'Lt. horse defending', unit: 'ltHorse', side: 'defends', worth: [5, 2] }),
  fight({ id: 'E36-5c', no: 36, covers: ['E36-5'], title: 'Hs. archers attacking', unit: 'hsArcher', side: 'attacks', worth: [3, 5] }),
  fight({ id: 'E37-4a', no: 37, covers: ['E37-4'], title: 'Ships-of-the-line attacking', unit: 'shipOfTheLine', side: 'attacks', worth: [6, 3] }),
  fight({ id: 'E37-4b', no: 37, covers: ['E37-4'], title: 'Galleys defending', unit: 'galley', level: 22, side: 'defends', worth: [4, 2] }),
  fight({ id: 'E37-4c', no: 37, covers: ['E37-4'], title: 'Cruisers attacking', unit: 'cruiser', side: 'attacks', worth: [8, 6] }),
  fight({ id: 'E39-2a', no: 39, covers: ['E39-2'], title: 'Knights attacking', unit: 'knight', side: 'attacks', worth: [7, 4] }),
  fight({ id: 'E39-2b', no: 39, covers: ['E39-2'], title: 'Knights defending', unit: 'knight', side: 'defends', worth: [7, 4] }),
  fight({ id: 'E54-3a', no: 54, covers: ['E54-3'], title: 'Knights attacking', unit: 'knight', side: 'attacks', worth: [7, 4] }),
  fight({ id: 'E54-3b', no: 54, covers: ['E54-3'], title: 'Knights defending', unit: 'knight', side: 'defends', worth: [7, 4] }),
  fight({ id: 'E72-5a', no: 72, covers: ['E72-5'], title: 'Hs. archers attacking', unit: 'hsArcher', side: 'attacks', worth: [4, 5] }),
  fight({ id: 'E72-5b', no: 72, covers: ['E72-5'], title: 'Hs. archers defending', unit: 'hsArcher', side: 'defends', worth: [4, 5] }),
  fight({ id: 'E95-1a', no: 95, covers: ['E95-1'], title: 'Archers attacking', unit: 'archer', side: 'attacks', worth: [2, 4] }),
  fight({ id: 'E95-1b', no: 95, covers: ['E95-1'], title: 'Archers defending', unit: 'archer', side: 'defends', worth: [2, 4] }),
  fight({ id: 'E112-2a', no: 112, covers: ['E112-2'], title: 'Spears attacking', unit: 'spear', side: 'attacks', worth: [3, 2] }),
  fight({ id: 'E112-3a', no: 112, covers: ['E112-3', 'E112-2'], title: 'Spears defending', unit: 'spear', side: 'defends', worth: [3, 3] }),
  fight({ id: 'E114-2a', no: 114, covers: ['E114-2'], title: 'Lt. horse attacking', unit: 'ltHorse', side: 'attacks', worth: [5, 2] }),
  fight({ id: 'E114-2b', no: 114, covers: ['E114-2'], title: 'Lt. horse defending', unit: 'ltHorse', side: 'defends', worth: [5, 2] }),
  fight({ id: 'E120-2a', no: 120, covers: ['E120-2'], title: 'Archers attacking', unit: 'archer', side: 'attacks', worth: [1, 5] }),
  fight({ id: 'E120-2b', no: 120, covers: ['E120-2'], title: 'Archers defending', unit: 'archer', side: 'defends', worth: [1, 5] }),
  fight({ id: 'E134-5a', no: 134, covers: ['E134-5'], title: 'Tanks attacking', unit: 'tank', side: 'attacks', worth: [9, 5] }),
  fight({ id: 'E134-5b', no: 134, covers: ['E134-5'], title: 'Tanks defending', unit: 'tank', side: 'defends', worth: [9, 5] }),
  fight({ id: 'E146-4a', no: 146, covers: ['E146-4'], title: 'Knights attacking', unit: 'knight', side: 'attacks', worth: [7, 4] }),
  fight({ id: 'E146-4b', no: 146, covers: ['E146-4'], title: 'Knights defending', unit: 'knight', side: 'defends', worth: [7, 4] }),
  fight({ id: 'E149-3a', no: 149, covers: ['E149-3'], title: 'Tanks attacking', unit: 'tank', side: 'attacks', worth: [9, 5] }),
  fight({ id: 'E149-3b', no: 149, covers: ['E149-3'], title: 'Tanks defending', unit: 'tank', side: 'defends', worth: [9, 5] }),
  // ------------------------------------------------------------ in some terrain
  ...[26, 76].flatMap((no) => [
    fight({ id: `E${no}-1a`, no, covers: [`E${no}-1`], title: 'Spears attacking in forest', unit: 'spear', side: 'attacks', on: 'forest', worth: [3, 2] }),
    fight({ id: `E${no}-1b`, no, covers: [`E${no}-1`], title: 'Swords defending in forest', unit: 'sword', side: 'defends', on: 'forest', worth: [5, 1] }),
    fight({ id: `E${no}-2a`, no, covers: [`E${no}-2`], title: 'Spears attacking on fertile land', unit: 'spear', side: 'attacks', worth: [2, 2] }),
    fight({ id: `E${no}-2b`, no, covers: [`E${no}-2`], title: 'Spears defending in mountains', unit: 'spear', side: 'defends', on: 'mountain', worth: [2, 2] }),
  ]),
  ...[66, 129].flatMap((no) => [
    fight({ id: `E${no}-1a`, no, covers: [`E${no}-1`], title: 'Spears defending in mountains', unit: 'spear', side: 'defends', on: 'mountain', worth: [3, 2] }),
    fight({ id: `E${no}-2a`, no, covers: [`E${no}-2`], title: 'Spears attacking in mountains', unit: 'spear', side: 'attacks', on: 'mountain', worth: [2, 2] }),
    fight({ id: `E${no}-3a`, no, covers: [`E${no}-3`], title: 'Spears defending on fertile land', unit: 'spear', side: 'defends', worth: [2, 2] }),
  ]),
  // ------------------------------------------------------------ attacking or defending only
  fight({ id: 'E33-4a', no: 33, covers: ['E33-4'], title: 'Tanks attacking', unit: 'tank', side: 'attacks', worth: [10, 5] }),
  fight({ id: 'E33-5a', no: 33, covers: ['E33-5'], title: 'Tanks defending', unit: 'tank', side: 'defends', worth: [8, 5] }),
  fight({ id: 'E34-6a', no: 34, covers: ['E34-6'], title: 'Spears defending', unit: 'spear', level: 23, side: 'defends', worth: [3, 2] }),
  fight({ id: 'E34-6b', no: 34, covers: ['E34-6'], title: 'Rifles defending', unit: 'rifle', side: 'defends', worth: [7, 3] }),
  fight({ id: 'E34-7a', no: 34, covers: ['E34-7'], title: 'Rifles attacking', unit: 'rifle', side: 'attacks', worth: [6, 3] }),
  // ------------------------------------------------------------ in some ages
  fight({ id: 'E28-4a', no: 28, covers: ['E28-4'], title: 'Rifles in age 4', unit: 'rifle', level: 28, side: 'attacks', worth: [7, 3] }),
  fight({ id: 'E28-4b', no: 28, covers: ['E28-4'], title: 'Rifles in age 5', unit: 'rifle', level: 29, side: 'defends', worth: [7, 3] }),
  fight({ id: 'E28-5a', no: 28, covers: ['E28-5'], title: 'Rifles in age 6', unit: 'rifle', level: 36, side: 'attacks', worth: [6, 3] }),
  fight({ id: 'E49-2a', no: 49, covers: ['E49-2'], title: 'ships in age 4', unit: 'galley', level: 23, side: 'attacks', worth: [4, 1] }),
  fight({ id: 'E49-2b', no: 49, covers: ['E49-2'], title: 'ships in age 5', unit: 'shipOfTheLine', level: 29, side: 'defends', worth: [6, 2] }),
  fight({ id: 'E49-3a', no: 49, covers: ['E49-3'], title: 'ships in age 6', unit: 'cruiser', level: 36, side: 'attacks', worth: [7, 5] }),
  fight({ id: 'E50-4a', no: 50, covers: ['E50-4'], title: 'ships in age 7', unit: 'battleship', level: 44, side: 'attacks', worth: [10, 7] }),
  fight({ id: 'E50-4b', no: 50, covers: ['E50-4'], title: 'aircraft in age 7', unit: 'fighter', level: 44, side: 'attacks', worth: [10, 6] }),
  fight({ id: 'E50-4c', no: 50, covers: ['E50-4'], title: 'aircraft defending in age 7', unit: 'fighter', level: 44, side: 'defends', worth: [10, 6] }),
  fight({ id: 'E50-5a', no: 50, covers: ['E50-5'], title: 'ships in age 6', unit: 'battleship', level: 39, side: 'attacks', worth: [9, 6] }),
  // ------------------------------------------------------------ in the first round
  ...[74, 80].flatMap((no) => [
    fight({ id: `E${no}-1a`, no, covers: [`E${no}-1`, `E${no}-2`], title: 'infantry attacking, round by round', unit: 'spear', side: 'attacks', worth: [4, 2], second: [2, 2] }),
    fight({ id: `E${no}-1b`, no, covers: [`E${no}-1`, `E${no}-2`], title: 'infantry defending, round by round', unit: 'spear', side: 'defends', worth: [4, 2], second: [2, 2] }),
  ]),
]
