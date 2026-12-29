// Battles made up for learning (packages/seven-ages/scripts/train-combat.ts)
// and for measuring: armies of every age, of one to nine units and up to
// three kinds, on every sort of ground, each at any moment of its fight. Not
// used in play.

import { UNIT_TYPES, STATS, SHADES } from '../../data/units.ts'
import type { UnitType } from '../../types.ts'
import { pickedAgain, worthOfUnit } from './read.ts'
import { total, type Battle, type Fighter, type Force, type Pair, type Position } from './model.ts'

export type Dice = () => number

/** Numbers between 0 and 1, the same ones for the same seed. */
export function dice(seed: number): Dice {
  let x = seed >>> 0
  return () => {
    x = (x + 0x6d2b79f5) >>> 0
    let t = Math.imul(x ^ (x >>> 15), x | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** The values of the 165 cards of the CE deck. */
export const DECK = [12, 17, 22, 27, 28, 26, 19, 14].map((n) => n / 165)

export function madeUp(random: Dice): { battle: Battle; at: Position } {
  const int = (n: number) => Math.floor(random() * n)
  const sea = random() < 0.12
  const era = random() < 0.6 ? 1 + int(16) : 1 + int(48)
  const ages: Pair<number> = [era, Math.max(1, Math.min(48, era + int(13) - 6))]
  const rough = random() < 0.35
  const count = () => Math.min(9, 1 + int(3) + (random() < 0.5 ? int(4) : 0) + (random() < 0.15 ? int(4) : 0))
  const free: Pair<number[]> = [[], []]
  const set: Pair<number[]> = [[], []]
  const later = Math.floor(ages[0] / 7) - Math.floor(ages[1] / 7)
  const sides = ages.map((level, s): Force => {
    const [mine, shade] = [s as 0 | 1, SHADES[int(3)]]
    const open = UNIT_TYPES.filter((t) => t.level <= level && t.level >= level - 24 && !['nuke', 'starwars'].includes(t.cls) && (sea ? t.cls === 'ship' || t.cls === 'aircraft' : t.cls !== 'ship') && (t.cls !== 'elephant' || random() < 0.3))
    const usable = open.length ? open : UNIT_TYPES.filter((t) => t.id === 'spear')
    const types = new Map<UnitType, number>()
    const picked = Array.from({ length: 1 + int(3) }, () => usable[int(usable.length)])
    for (let i = count(); i > 0; i--) {
      const t = picked[int(picked.length)]
      types.set(t, (types.get(t) ?? 0) + 1)
    }
    const kinds = [...types].map(([t, n]) => {
      const x = STATS[t.id][shade]
      const less = rough && ['cavalry', 'elephant', 'aircraft', 'ship'].includes(t.cls) ? 1 : 0
      const u: Fighter = { front: Math.max(0, x.front - less), support: Math.max(0, x.support - less), foot: t.cls === 'infantry' || t.cls === 'missile', fast: ['cavalry', 'aircraft', 'elephant'].includes(t.cls), elephant: t.cls === 'elephant', shy: ['chariot', 'ltHorse', 'hsArcher'].includes(t.id), siege: Boolean(t.siege), worth: worthOfUnit(x) }
      const gone = random() < 0.4 ? int(n + 1) : 0
      free[mine].push(n - gone)
      set[mine].push(gone)
      return { units: [u], worth: u.worth }
    })
    if (!total(free[mine])) [free[mine], set[mine]] = [set[mine], free[mine]]
    const tactician = random() < 0.1
    const ground = s === 1 ? (rough ? 1 + int(3) : 0) + (random() < 0.3 ? 1 + int(2) : 0) + (random() < 0.2 ? 2 : 0) : 0
    return { kinds, bonus: (random() < 0.4 ? 1 + int(3) : 0) + Math.max(0, s === 0 ? later : -later) + ground, city: s === 1 && random() < 0.4 ? 1 + int(5) : 0, tactician, escape: random() < 0.75, stake: 0.5 + 11.5 * random() ** 1.6, cards: tactician ? pickedAgain(DECK) : DECK }
  }) as Pair<Force>
  const marks = () => (random() < 0.5 ? 0 : random() < 0.6 ? 1 : 1 + int(3))
  return {
    battle: { sides, pursuit: random() < 0.15 ? false : rough ? (random() < 0.5 ? 'mountain' : 'forest') : 'open' },
    at: { free, set, disorder: [marks(), marks()], tactician: [sides[0].tactician, sides[1].tactician] },
  }
}

/** The same battle as it begins: nobody sent in yet and no disorder. */
export const fromTheStart = ({ battle, at }: { battle: Battle; at: Position }): { battle: Battle; at: Position } => ({
  battle,
  at: { ...at, free: [at.free[0].map((n, k) => n + at.set[0][k]), at.free[1].map((n, k) => n + at.set[1][k])], set: [at.set[0].map(() => 0), at.set[1].map(() => 0)], disorder: [0, 0] },
})
