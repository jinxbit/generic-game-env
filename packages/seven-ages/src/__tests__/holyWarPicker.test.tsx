// Declaring a holy war in the Civilise planner (Lior, 26 Dec 2026: "just make
// the section Holy War, and make the buttons the normal ones with territory
// and empire markings … arranged by region … the map should be marked as well
// (or a pass button should be added to remove the markings from the map)").

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { PlatformSlots } from '@game-platform/sdk/ui'
import { afterEach, describe, expect, it } from 'vitest'
import { simplestMove } from '../bots.ts'
import { CE_MAP } from '../data/maps/ce.ts'
import type { GameState } from '../rules.ts'
import { arrange, newGame, play } from '../testing.ts'
import { GameView } from '../view/GameView.tsx'
import { groupAreasByRegion } from '../view/areaGroups.ts'

const platform: PlatformSlots = { title: 'Test game', menu: null, nextGame: null, history: null, reviewBanner: null, notices: null, chat: null, chatUnread: 0, log: <p>the log</p> }

afterEach(cleanup)
if (!('ResizeObserver' in globalThis)) {
  ;(globalThis as Record<string, unknown>).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}

/** A Civilise of the Defender of Islam, every other empire Christian; `victims`: their land. */
function defending(): { s: GameState; victims: string[] } {
  let s = newGame({ players: 3, seed: 5, options: { map: 'ce', cardSets: ['ce'], artefactEffects: true } })
  for (let i = 0; i < 4000 && s.status === 'active'; i++) {
    const st = s.game.step
    if (st.kind === 'civilise' && st.empireId && st.stage === 0 && !st.drawnLeader && s.game.turn >= 2) {
      const land = new Set(s.game.map.areas.filter((a) => a.kind === 'land').map((a) => a.id))
      const victims = Object.entries(s.game.areas).filter(([id, a]) => land.has(id) && a.heldBy && a.heldBy !== 'kingdom' && a.heldBy !== st.empireId).map(([id]) => id)
      if (victims.length >= 2) {
        const out = arrange(s, (g) => {
          for (const e of Object.values(g.empires)) e.cardArtefacts = e.id === st.empireId ? ['islam', 'defenderOfFaith'] : ['christianity']
          g.empires[st.empireId!].defenderOfFaith = 'islam'
        })
        return { s: out, victims }
      }
    }
    s = play(s, simplestMove(s, 3), 6000 + i)
  }
  throw new Error('no such Civilise came up')
}

function show() {
  const { s, victims } = defending()
  const st = s.game.step
  if (st.kind !== 'civilise') throw new Error('not civilising')
  render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={st.player} submitting={false} onAction={() => {}} platform={platform} />)
  const section = () => [...document.querySelectorAll('section')].find((x) => x.firstElementChild?.textContent?.includes('Holy War')) ?? null
  const buttons = () => within(section()!).queryAllByRole('button', { name: /^Holy War in / })
  /** The map's own marks, not the panel's words. */
  const marks = () => [...document.querySelectorAll('svg text, svg tspan')].filter((x) => x.textContent === 'Holy War').length
  const name = (a: string) => s.game.map.areas.find((x) => x.id === a)!.name
  return { s, victims, section, buttons, marks, name }
}

describe('Holy War in the Civilise planner', () => {
  it('lists the areas by name under their region, in their holder’s colour, and marks them on the map', () => {
    const { s, victims, buttons, marks, name, section } = show()
    expect(buttons().map((b) => b.textContent).sort()).toEqual(victims.map(name).sort())
    for (const b of buttons()) {
      expect(b.getAttribute('aria-label')).toContain('held by')
      expect(b.style.background).not.toBe('')
      expect(b.querySelector('[data-terrain]')).not.toBeNull()
    }
    const groups = within(section()!).getAllByRole('group', { name: /^Holy War in / }).map((x) => x.getAttribute('aria-label'))
    expect(groups).toEqual(groupAreasByRegion(s.game.map, victims, name, (a) => s.game.areas[a].heldBy!).map((x) => `Holy War in ${x.name}`))
    expect(marks()).toBeGreaterThan(0)
  }, 60000)

  it('Pass takes the marks off the map and folds the list, which can be opened again', () => {
    const { buttons, marks, section } = show()
    const before = marks()
    fireEvent.click(screen.getByRole('button', { name: 'Pass: no holy war' }))
    expect(marks()).toBe(0)
    expect(buttons()).toHaveLength(0)
    fireEvent.click(within(section()!).getByRole('button', { name: 'Choose an area' }))
    expect(marks()).toBe(before)
  }, 60000)

  it('a pick joins the plan, and the section and marks are gone', () => {
    const { buttons, marks, section } = show()
    const area = buttons()[0].textContent
    fireEvent.click(buttons()[0])
    expect(document.body.textContent).toContain(`Holy war on ${area}`)
    expect(section()).toBeNull()
    expect(marks()).toBe(0)
  }, 60000)
})

describe('groupAreasByRegion', () => {
  it('puts an area under its smallest region, after its continent’s own land, each holder’s areas together', () => {
    const id = (n: string) => CE_MAP.areas.find((a) => a.name === n)!.id
    const nameOf = (a: string) => CE_MAP.areas.find((x) => x.id === a)!.name
    const holder: Record<string, string> = { [id('Poland')]: 'b', [id('Austria')]: 'b', [id('Germany')]: 'a' }
    const out = groupAreasByRegion(CE_MAP, ['Poland', 'Rome', 'Germany', 'Austria', 'Honan', 'Egypt'].map(id), nameOf, (a) => holder[a] ?? 'c')
    expect(out.map((g) => [g.name, g.areas.map(nameOf)])).toEqual([
      ['Europe', ['Germany', 'Austria', 'Poland']],
      ['Italy', ['Rome']],
      ['Africa', ['Egypt']],
      ['China', ['Honan']],
    ])
  })

  it('keeps the order given when not told how to sort, a sea with the region it lies in, the rest last', () => {
    const id = (n: string) => CE_MAP.areas.find((a) => a.name === n)!.id
    const nameOf = (a: string) => CE_MAP.areas.find((x) => x.id === a)!.name
    const out = groupAreasByRegion(CE_MAP, ['Hawaii', 'Pandya', 'Bay of Bengal', 'Deccan', 'Yemen'].map(id))
    expect(out.map((g) => [g.name, g.areas.map(nameOf)])).toEqual([
      ['Asia', ['Yemen']],
      ['India', ['Pandya', 'Bay of Bengal', 'Deccan']],
      ['Oceans and islands', ['Hawaii']],
    ])
  })
})
