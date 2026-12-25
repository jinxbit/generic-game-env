// On the Contents map a small island's tile with a two-line name, a city and
// a temple had no room left for its units, and showed only "…" (Shikoku &
// Kyushu; Lior 2026-12-25: "Units are not showing up in Shikoku").

import { render } from '@testing-library/react'
import { expect, it } from 'vitest'
import { arrange, newGame } from '../testing.ts'
import { GridMap } from '../view/grid/GridMap.tsx'
import type { Unit } from '../types.ts'

it.each([
  ['the grid', false],
  ['the old grid', true],
])('%s shows the units of every land area under a city and a temple', (_name, old) => {
  const start = newGame({ players: 2, options: { map: 'ce', cardSets: ['ce'] } })
  const land = start.game.map.areas.filter((a) => a.kind === 'land')
  const { game } = arrange(start, (g) => {
    for (const a of land) {
      Object.assign(g.areas[a.id], { heldBy: 'kingdom', city: 3, temple: { religion: 'buddhism', empireId: null } })
      g.units[`t-${a.id}`] = { id: `t-${a.id}`, type: 'spear', empireId: 'kingdom', area: a.id } as unknown as Unit
    }
  })
  const { container } = render(<GridMap map={game.map} game={game} contents old={old} />)
  const lists = new Map([...container.querySelectorAll('[data-contents]')].map((el) => [el.getAttribute('data-contents'), el]))
  expect(lists.has('shikokuKyushu')).toBe(true)
  const without = land.filter((a) => !lists.get(a.id)?.querySelector('[data-unit-icon]'))
  expect(without.map((a) => a.name)).toEqual([])
})
