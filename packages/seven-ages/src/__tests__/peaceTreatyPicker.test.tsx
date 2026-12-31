// Peace treaty in the Civilise planner (Lior, 20 Dec 2026: "the area selection
// buttons were not showing up"): an area of the treaty's own empire that
// already holds an artefact (08.019) was offered, and then every area of the
// second empire was silently hidden. Now step 3 offers only areas the rules
// take, and names the others with the reason (view/table/CivilisePlanner.tsx).
import { cleanup, fireEvent, render, within } from '@testing-library/react'
import type { PlatformSlots } from '@game-platform/sdk/ui'
import { afterEach, describe, expect, it } from 'vitest'
import { simplestMove } from '../bots.ts'
import { CE_CARDS } from '../data/cards/ce/index.ts'
import { contextFor, type GameState } from '../rules.ts'
import { landAreasOf } from '../engine/query.ts'
import { arrange, newGame, play } from '../testing.ts'
import { GameView } from '../view/GameView.tsx'

const platform: PlatformSlots = { title: 'Test game', menu: null, nextGame: null, history: null, reviewBanner: null, notices: null, chat: null, chatUnread: 0, log: <p>the log</p> }

afterEach(cleanup)
if (!('ResizeObserver' in globalThis)) {
  ;(globalThis as Record<string, unknown>).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}

const TREATY = CE_CARDS.find((c) => c.artefact === 'peaceTreaty')!.id

/** A Civilise of an empire with 2+ land areas and no artefacts yet, a Peace treaty in hand and a Great Library in its first area. */
function treatyMoment(): { s: GameState; blocked: string; free: string[] } {
  let s = newGame({ players: 3, seed: 3, options: { endAfterTurn: 12, artefactEffects: true } })
  for (let i = 0; i < 4000 && s.status === 'active'; i++) {
    const st = s.game.step
    if (st.kind === 'civilise' && st.empireId && st.stage === 0 && !st.drawnLeader && Object.keys(s.game.empires).length > 1) {
      const areas = landAreasOf(contextFor(s, null), st.empireId)
      if (areas.length >= 2 && areas.every((a) => !s.game.areas[a].artefacts.length)) {
        const [blocked, ...free] = areas
        const out = arrange(s, (g) => {
          g.players[st.player].hand = [TREATY]
          g.areas[blocked].artefacts.push({ id: 'greatLibrary', empireId: st.empireId! })
        })
        return { s: out, blocked, free }
      }
    }
    s = play(s, simplestMove(s, 3), 4000 + i)
  }
  throw new Error('no such Civilise came up')
}

const step = (n: number) => document.querySelector(`[data-pick-step="${n}"]`) as HTMLElement
const buttons = (n: number) => within(step(n)).queryAllByRole('button', { name: /^(?!Highlight on the map)/ }).map((b) => b.textContent ?? '')

describe('Peace treaty areas in the Civilise planner', () => {
  it('leaves out an area that already has an artefact, with the reason, and every offered area leads to areas of the second empire', () => {
    const { s, blocked, free } = treatyMoment()
    const st = s.game.step
    if (st.kind !== 'civilise') throw new Error('not civilising')
    const name = (a: string) => s.game.map.areas.find((x) => x.id === a)!.name
    const e = s.game.empires[st.empireId!]
    render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={st.player} submitting={false} onAction={() => {}} platform={platform} />)
    fireEvent.click(within(step(1)).getAllByRole('button').find((b) => /Peace treaty/.test(b.textContent ?? ''))!)
    fireEvent.click(within(step(2)).getAllByRole('button').find((b) => b.textContent === e.name)!)
    expect(buttons(3)).toEqual(free.map(name))
    expect(step(3).textContent).toContain(`not ${name(blocked)}: `)
    expect(step(3).textContent).toContain('08.019')
    fireEvent.click(within(step(3)).getByRole('button', { name: new RegExp(`^Peace treaty in ${name(free[0])},`) }))
    const other = Object.values(s.game.empires).find((x) => x.id !== e.id)!
    fireEvent.click(within(step(4)).getByRole('button', { name: other.name }))
    // The second marker needs a free area too (rules version 37).
    const theirs = landAreasOf(contextFor(s, null), other.id)
    const taken = theirs.filter((a) => s.game.areas[a].artefacts.length)
    expect(buttons(5)).toEqual(theirs.filter((a) => !taken.includes(a)).map(name))
    for (const a of taken) expect(step(5).textContent).toContain(`${name(a)} already has an artefact`)
  }, 120000)
})
