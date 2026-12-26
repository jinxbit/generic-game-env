// What each unit counts in battle, by its counter's colour: two of a kind on
// each side, so one fights in front and one in support.

import { UNIT_TYPES } from '../../src/data/units.ts'
import type { UnitType } from '../../src/types.ts'
import { endMovement, flip, march, play, until, world, type EffectCase, type EmpireSpec, type Seat } from '../kit.ts'
import type { GameState } from '../../src/rules.ts'
import { CARD, conflictOf, fightIn, send, valued, words } from './parts.ts'

/** Printed on the counters: front+support of the dark, striped and light ones. Written out here, not read from the game. */
const PRINTED: Record<string, [dark: string, striped: string, light: string]> = {
  spear: ['2+2', '2+3', '1+2'],
  sword: ['4+1', '4+2', '3+1'],
  rifle: ['6+3', '6+4', '5+3'],
  motorised: ['7+4', '7+5', '6+4'],
  archer: ['0+4', '1+4', '0+3'],
  catapult: ['1+5', '2+5', '1+4'],
  cannon: ['2+6', '3+6', '2+5'],
  artillery: ['3+8', '4+8', '3+7'],
  chariot: ['3+1', '3+2', '2+1'],
  knight: ['6+4', '6+5', '5+4'],
  ltHorse: ['4+2', '4+3', '3+2'],
  hsArcher: ['2+5', '3+5', '2+4'],
  horseArtillery: ['4+7', '5+7', '4+6'],
  tank: ['8+5', '8+6', '7+5'],
  galley: ['3+1', '3+2', '2+1'],
  shipOfTheLine: ['5+2', '5+3', '4+2'],
  cruiser: ['7+5', '7+6', '6+5'],
  battleship: ['9+6', '9+7', '8+6'],
  fighter: ['9+5', '9+6', '8+5'],
  bomber: ['6+9', '7+9', '6+8'],
  elephant: ['3+2', '3+2', '3+2'],
  starwars: ['9+9', '9+9', '9+9'],
}

const foughtIn = (area: string) => (s: GameState) => {
  const c = conflictOf(s)
  return c?.area === area ? c.log.length > 0 : s.game.chronicle.some((x) => x.kind === 'battle' && x.areas?.includes(area))
}

function unitCase(t: UnitType, n: number): EffectCase {
  const [dark, striped, light] = PRINTED[t.id]
  const sea = t.cls === 'ship'
  const shared = t.cls === 'elephant' || t.cls === 'starwars'
  const home = sea ? 'centralMediterranean' : 'ukraine'
  const [first, second] = sea ? ['westernMediterranean', 'easternMediterranean'] : ['hungary', 'donBasin']
  const two = words([[t.id, 2]])
  const red: EmpireSpec = sea ? { areas: ['rome', 'crete'], units: { [home]: [[t.id, 4]] } } : { areas: [home], units: { [home]: t.id === 'spear' ? [['spear', 5]] : [['spear', 1], [t.id, 4]] } }
  const blue: EmpireSpec = sea ? { areas: ['carthage'], units: { [first]: [[t.id, 2]] } } : { areas: ['honshu', first], units: { [first]: [[t.id, 2]] } }
  const green: EmpireSpec = sea ? { areas: ['cyprus'], units: { [second]: [[t.id, 2]] } } : { areas: ['java', second], units: { [second]: [[t.id, 2]] } }
  const shade = (seat: Seat, name: 'light' | 'striped') => ({ seat, set: `${seat}-${name}` })
  return {
    id: `CNT-${n}a`,
    title: `${words([[t.id, 2]]).replace(/^two /, '').replace(/^./, (c) => c.toUpperCase())}: ${shared ? dark : `${dark} dark, ${light} light, ${striped} striped`}`,
    covers: [`CNT-${n}`],
    start: () =>
      world({
        red, blue, green, markers: [['red', 'manoeuvre']], deck: [CARD],
        edit: (g) => {
          for (const { seat, set } of [shade('blue', 'light'), shade('green', 'striped')]) {
            g.empires[seat].counterSet = set
            for (const u of Object.values(g.units)) if (u.empireId === seat) u.set = set
          }
        },
      }),
    script: [
      play(`Red manoeuvres. Its counters are dark, Blue’s ${shared ? 'and Green’s look the same: these units are shared by all' : 'light and Green’s striped'}.`, flip('red', 'manoeuvre')),
      play(`${two} attack Blue.`.replace(/^./, (c) => c.toUpperCase()), send('red', home, [first], [[t.id, 2]])),
      play(`${two} attack Green.`.replace(/^./, (c) => c.toUpperCase()), march('red', home, [second], { type: t.id, count: 2 })),
      play('Its movement is over.', endMovement('red')),
      play('First the battle with Blue.', fightIn('red', first)),
      until('Both sides commit two units: one in front, one in support.', foughtIn(first), valued('active', [dark, dark]), valued('defender', [light, light])),
      until('Then the battle with Green, the same way.', foughtIn(second), valued('active', [dark, dark]), valued('defender', [striped, striped])),
    ],
  }
}

export const cases: EffectCase[] = UNIT_TYPES.flatMap((t, i) => (PRINTED[t.id] ? [unitCase(t, i + 1)] : []))
