// Temples in the Civilise planner (Lior, 20 Dec 2026: "Separate the area from
// the type of temple. Also, show how much the temple will contribute to the
// religious score."): the religion is one pick, the area another, and each area
// button says what the temple adds to that religion's score (its temple value,
// 11.016b), from the plan's outcome (view/table/CivilisePlanner.tsx TemplePicker).
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { PlatformSlots } from '@game-platform/sdk/ui'
import { afterEach, describe, expect, it } from 'vitest'
import { ARTEFACT_BY_ID } from '../data/artefacts.ts'
import { simplestMove } from '../bots.ts'
import { contextFor, gameDefinition, type GameState } from '../rules.ts'
import { ix, landAreasOf } from '../engine/query.ts'
import { religiousValue } from '../engine/harvest.ts'
import { createRandom } from '@game-platform/sdk'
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

/** A Deus Vult Civilise of an empire with 2+ undisordered land areas, Christian and Muslim, no temples yet. */
function templeMoment(): { s: GameState; areas: string[] } {
  let s = newGame({ players: 3, seed: 5, options: { endAfterTurn: 12, deusVult: true } })
  for (let i = 0; i < 4000 && s.status === 'active'; i++) {
    const st = s.game.step
    if (st.kind === 'civilise' && st.empireId && st.stage === 0 && !st.drawnLeader) {
      const areas = landAreasOf(contextFor(s, null), st.empireId).filter((a) => !s.game.areas[a].disordered)
      if (areas.length >= 2) {
        const out = arrange(s, (g) => {
          const e = g.empires[st.empireId!]
          e.cardArtefacts = [...e.cardArtefacts.filter((id) => id !== 'christianity' && id !== 'islam'), 'christianity', 'islam']
          for (const a of Object.keys(g.areas)) g.areas[a].temple = null
        })
        return { s: out, areas }
      }
    }
    s = play(s, simplestMove(s, 3), 6000 + i)
  }
  throw new Error('no such Civilise came up')
}

describe('Temples in the Civilise planner', () => {
  it('picks the religion, then the area, and each area shows what it adds to the score', () => {
    const { s, areas } = templeMoment()
    const st = s.game.step
    if (st.kind !== 'civilise') throw new Error('not civilising')
    const name = (a: string) => s.game.map.areas.find((x) => x.id === a)!.name
    const e = s.game.empires[st.empireId!]
    render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={st.player} submitting={false} onAction={() => {}} platform={platform} />)
    const temples = [...document.querySelectorAll('section')].find((x) => x.firstElementChild?.textContent?.includes('Temples'))!
    // No button names a religion and an area together.
    expect(within(temples).queryAllByRole('button').some((b) => /Temple of .* in /.test(b.textContent ?? ''))).toBe(false)
    const religionStep = temples.querySelector('[data-pick-step="1"]') as HTMLElement
    expect(within(religionStep).getAllByRole('button').map((b) => b.textContent)).toEqual(['Christianity', 'Islam'])
    fireEvent.click(within(religionStep).getByRole('button', { name: 'Islam' }))
    const areaStep = temples.querySelector('[data-pick-step="2"]') as HTMLElement
    const labels = within(areaStep).getAllByRole('button', { name: /^(?!Highlight on the map)/ }).map((b) => b.textContent ?? '')
    expect(labels.length).toBe(areas.length)
    // The score each area shows is the temple value the plan would leave.
    for (const a of areas) {
      const label = labels.find((l) => l.startsWith(name(a)))!
      const r = gameDefinition.applyAction(s, { type: 'CIVILISE', playerId: st.player, parts: [{ type: 'BUILD_TEMPLE', area: a, religion: 'islam' }], end: false }, createRandom('t', 0))
      if (!r.ok) throw new Error(r.error)
      const gain = religiousValue(contextFor(r.state, null), r.state.game.empires[e.id], 'islam')
      expect(label).toContain(`score ${gain > 0 ? '+' : gain < 0 ? '−' : '±'}${Math.abs(gain)}`)
      expect(label).not.toContain('glory')
    }
    fireEvent.click(within(areaStep).getByRole('button', { name: new RegExp(`^Temple of Islam in ${name(areas[0])}:`) }))
    // The plan now holds that temple.
    expect(document.body.textContent).toContain(`Temple of Islam in ${name(areas[0])}`)
  }, 120000)

  // Lior, 23 Dec 2026: "in the temple section, allow holding the religion to
  // show the religion pop up", and then: "I meant to show the standings between
  // the different empires".
  it('shows how the empires stand in a religion while it is held, before and after it is picked and on its temples', () => {
    const { s: base, areas } = templeMoment()
    const st = base.game.step
    if (st.kind !== 'civilise') throw new Error('not civilising')
    // With artefact effects on, so the religion does something.
    const s = arrange({ ...base, options: { ...base.options, artefactEffects: true } }, (g) => {
      g.areas[areas[0]].temple = { religion: 'christianity', empireId: st.empireId! }
      // A second empire of Islam, with no temple.
      const other = Object.values(g.empires).find((x) => x.id !== st.empireId)!
      other.cardArtefacts = [...other.cardArtefacts.filter((id) => id !== 'islam'), 'islam']
    })
    const other = Object.values(s.game.empires).find((x) => x.id !== st.empireId && x.cardArtefacts.includes('islam'))!
    render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={st.player} submitting={false} onAction={() => {}} platform={platform} />)
    const temples = [...document.querySelectorAll('section')].find((x) => x.firstElementChild?.textContent?.includes('Temples'))!
    const step = () => temples.querySelector('[data-pick-step="1"]') as HTMLElement
    const card = (id: string) => screen.queryByRole('tooltip', { name: `${ARTEFACT_BY_ID[id].name} standings` })
    const popup = (id: string) => card(id) !== null
    // On a phone a hold sends these same mouse events (view/longPress.tsx).
    const hold = (el: Element, id: string) => {
      expect(popup(id)).toBe(false)
      fireEvent.mouseMove(el, { clientX: 50, clientY: 50 })
      expect(popup(id)).toBe(true)
      fireEvent.mouseOut(el)
      expect(popup(id)).toBe(false)
    }
    hold(within(step()).getByRole('button', { name: 'Islam' }), 'islam')
    // Every empire that follows it, with its place, score and glory; what the religion does below.
    const islam = within(step()).getByRole('button', { name: 'Islam' })
    fireEvent.mouseMove(islam, { clientX: 50, clientY: 50 })
    const table = within(card('islam')!).getByRole('table', { name: 'Standings in Islam' })
    const rows = within(table).getAllByRole('row').slice(1).map((x) => x.textContent!)
    const followers = Object.values(s.game.empires).filter((x) => x.cardArtefacts.includes('islam'))
    expect(rows).toHaveLength(followers.length)
    for (const f of followers) expect(rows.some((x) => x.includes(f.name) && x.includes(String(religiousValue(contextFor(s, null), f, 'islam'))))).toBe(true)
    expect(rows.some((x) => x.includes(other.name))).toBe(true)
    expect(card('islam')!.textContent).toContain(`with ${followers.length} empires following it`)
    expect(card('islam')!.textContent).toContain(ARTEFACT_BY_ID.islam.effect!)
    fireEvent.mouseOut(islam)
    fireEvent.click(islam)
    expect(step().hasAttribute('data-answered')).toBe(true)
    hold(within(step()).getByText('Islam'), 'islam')
    // A temple to tear down: its religion's name shows the religion, the rest of the button still the area's card.
    const tear = within(temples.querySelector('[aria-label="Tear down a temple"]') as HTMLElement).getAllByRole('button', { name: /^(?!Highlight on the map)/ })[0]
    const area = s.game.map.areas.find((a) => a.id === areas[0])!.name
    const areaCard = () => [...document.querySelectorAll('body > .fixed')].some((x) => x.textContent?.includes(area))
    fireEvent.mouseMove(tear, { clientX: 50, clientY: 50 })
    expect(areaCard()).toBe(true)
    fireEvent.mouseMove(within(tear).getByText('Christianity'), { clientX: 50, clientY: 50 })
    expect(areaCard()).toBe(false)
    expect(popup('christianity')).toBe(true)
  }, 120000)

  // Lior, 20 Dec 2026: "When building a temple, warn if it's going to cause a
  // disorder. Same for tearing temples."
  it('warns on a temple button when building or tearing it down disorders an area', () => {
    const { s: base, areas } = templeMoment()
    const st = base.game.step
    if (st.kind !== 'civilise') throw new Error('not civilising')
    const neighbours = (a: string) => [...(ix(contextFor(base, null)).neighbours.get(a) ?? [])]
    // Two neighbouring areas of the empire: a Christian temple in one, so Islam next door disorders it.
    const pair = areas.flatMap((a) => areas.filter((b) => b !== a && neighbours(a).includes(b)).map((b) => [a, b] as const))[0]
    if (!pair) throw new Error('no two neighbouring areas')
    const [home, next] = pair
    const s = arrange(base, (g) => {
      g.areas[next].temple = { religion: 'christianity', empireId: st.empireId! }
    })
    const name = (a: string) => s.game.map.areas.find((x) => x.id === a)!.name
    const disorders = (part: { type: 'BUILD_TEMPLE'; area: string; religion: 'islam' } | { type: 'DESTROY_TEMPLE'; area: string }) => {
      const r = gameDefinition.applyAction(s, { type: 'CIVILISE', playerId: st.player, parts: [part], end: false }, createRandom('t', 0))
      if (!r.ok) throw new Error(r.error)
      return Object.keys(r.state.game.areas).filter((a) => r.state.game.areas[a].disordered && !s.game.areas[a].disordered)
    }
    render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={st.player} submitting={false} onAction={() => {}} platform={platform} />)
    const temples = [...document.querySelectorAll('section')].find((x) => x.firstElementChild?.textContent?.includes('Temples'))!
    fireEvent.click(within(temples.querySelector('[data-pick-step="1"]') as HTMLElement).getByRole('button', { name: 'Islam' }))
    const areaStep = temples.querySelector('[data-pick-step="2"]') as HTMLElement
    for (const b of within(areaStep).getAllByRole('button', { name: /^(?!Highlight on the map)/ })) {
      const a = areas.find((x) => (b.textContent ?? '').startsWith(name(x)))
      if (!a) continue
      const hit = disorders({ type: 'BUILD_TEMPLE', area: a, religion: 'islam' })
      if (hit.length) expect(b.textContent).toContain(`disorders ${hit.map(name).join(', ')}`)
      else expect(b.textContent).not.toContain('disorders')
    }
    expect(disorders({ type: 'BUILD_TEMPLE', area: home, religion: 'islam' })).toContain(next)
    // Tearing the Christian temple down disorders its own area.
    const tear = within(temples.querySelector('[aria-label="Tear down a temple"]') as HTMLElement).getByRole('button', { name: new RegExp(name(next)) })
    const hit = disorders({ type: 'DESTROY_TEMPLE', area: next })
    expect(hit).toContain(next)
    expect(tear.textContent).toContain(`disorders ${hit.map(name).join(', ')}`)
  }, 120000)
})
