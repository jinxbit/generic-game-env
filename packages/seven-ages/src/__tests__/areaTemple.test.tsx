// A temple in an area's details (../view/table/HoverCard.tsx): named with its
// religion's sign, above the artefacts, and marked when the plan builds it or
// tears it down (Lior, 26 Dec 2026).
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { contextFor } from '../rules.ts'
import { arrange, newGame, play, simplestMove } from '../testing.ts'
import type { Religion } from '../types.ts'
import type { Table } from '../view/table/context.ts'
import { HoverCard } from '../view/table/HoverCard.tsx'

afterEach(cleanup)

/** An empire's area with an artefact, and a temple of `was` now and of `planned` in the plan. */
function show(was: Religion | null, planned: Religion | null) {
  let s = newGame({ players: 2 })
  const held = () => Object.values(s.game.units).find((u) => u.empireId !== 'kingdom' && s.game.areas[u.area]?.heldBy === u.empireId)
  for (let i = 0; i < 2000 && !held(); i++) s = play(s, simplestMove(s, 1), i)
  const { area, empireId } = held()!
  const withTemple = (religion: Religion | null) =>
    contextFor(
      arrange(s, (g) => {
        g.areas[area].temple = religion && { religion, empireId: empireId as string }
        g.areas[area].artefacts = [{ id: 'monument', empireId: empireId as string }]
      }),
      null,
    )
  const ctx = withTemple(was)
  const viewCtx = was === planned ? ctx : withTemple(planned)
  const t = {
    g: ctx.g,
    view: viewCtx.g,
    ctx,
    viewCtx,
    me: ctx.g.empires[empireId as string].owner,
    empireName: (id: string) => ctx.g.empires[id]?.name ?? id,
    areaName: (id: string) => ctx.g.map.areas.find((a) => a.id === id)?.name ?? id,
  } as unknown as Table
  const text = render(<HoverCard t={t} area={area} inline />).container.textContent!
  return { text, line: screen.queryByTestId('temple') }
}

describe('a temple in an area’s details', () => {
  it('is named with its sign, above the artefacts', () => {
    const { text, line } = show('islam', 'islam')
    expect(line).toHaveTextContent('Temple of Islam')
    expect(line).not.toHaveTextContent('planned')
    expect(line!.querySelector('svg')).not.toBeNull()
    expect(text.indexOf('Temple of Islam')).toBeLessThan(text.indexOf('Artefacts:'))
  })

  it('is marked when the plan builds it', () => {
    expect(show(null, 'hinduism').line).toHaveTextContent(/Temple of Hinduism .*planned/)
  })

  it('stays in view, struck through, when the plan tears it down', () => {
    const { line } = show('buddhism', null)
    expect(line).toHaveTextContent('Temple of Buddhism torn down (planned)')
    expect(line!.querySelector('.line-through')).toHaveTextContent('Temple of Buddhism')
  })

  it('has no line without one', () => {
    expect(show(null, null).line).toBeNull()
  })
})
