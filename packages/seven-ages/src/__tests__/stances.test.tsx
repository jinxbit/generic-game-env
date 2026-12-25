// Stances (stances.ts, view/table/Stances.tsx): story only; set for the acting
// empire in a window its last move opens, with the number keys; sent before that move;
// persistent, dropped with the target; private like notes; read by Frame as
// beliefs.

import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { PlatformSlots } from '@game-platform/sdk/ui'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { decodeGameStateExport } from '../../../../src/lib/gameStateExport.ts'
import { narrativeFeed } from '../chronicleFeed.ts'
import { frameBrief, parseFrameReply } from '../chronicleFrame.ts'
import { newGame, play, simplestMove } from '../testing.ts'
import { redact, type GameState } from '../rules.ts'
import { stancesOf, stanceTargets } from '../stances.ts'
import type { GameAction, StanceEntry } from '../types.ts'
import { GameView } from '../view/GameView.tsx'
import { endsAction, stanceHolder, stancePrompts } from '../view/table/Stances.tsx'
import { stanceReach } from '../stanceReach.ts'

const platform: PlatformSlots = { title: 'Test game', menu: null, nextGame: null, history: null, reviewBanner: null, notices: null, chat: null, chatUnread: 0, log: <p>the log</p> }

if (!('ResizeObserver' in globalThis)) {
  ;(globalThis as Record<string, unknown>).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}

/** A Civilise of one of `me`'s empires, with another player's empire in play. */
function civiliseTurn(): { s: GameState; me: string; holder: string; others: string[] } {
  let s = newGame({ players: 3 })
  for (let i = 0; i < 4000 && s.status === 'active'; i++) {
    const st = s.game.step
    if (st.kind === 'civilise' && st.empireId && !st.drawnLeader) {
      const others = stanceTargets(s.game, st.empireId)
      if (others.filter((x) => s.game.empires[x].owner !== st.player).length >= 2) return { s, me: st.player, holder: st.empireId, others }
    }
    s = play(s, simplestMove(s, 1), i)
  }
  throw new Error('no Civilise with two other empires reached')
}

function show(s: GameState, me: string, onAction: (a: GameAction) => unknown) {
  return render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={me} submitting={false} onAction={onAction as (a: GameAction) => void} platform={platform} />)
}

beforeEach(() => localStorage.clear())
afterEach(cleanup)

describe('stances in the rules', () => {
  it('are stored, persist, follow the latest, and change nothing else', () => {
    const { s, me, holder, others } = civiliseTurn()
    const [a, b] = others
    const after = play(s, { type: 'STANCE', playerId: me, empireId: holder, private: false, set: [{ target: a, stance: 'existential', belief: '  They want our river.  ' }, { target: b, stance: 'shared' }] })
    expect(after.game.step).toEqual(s.game.step)
    expect(after.game.units).toEqual(s.game.units)
    expect(Object.fromEntries(stancesOf(after.game, holder))).toEqual({ [a]: { stance: 'existential', belief: 'They want our river.', turn: s.game.turn }, [b]: { stance: 'shared', turn: s.game.turn } })
    const again = play(after, { type: 'STANCE', playerId: me, empireId: holder, private: false, set: [{ target: a, stance: 'shared-threat' }] })
    expect(stancesOf(again.game, holder).get(a)?.stance).toBe('shared-threat')
    expect(stancesOf(again.game, holder).get(b)?.stance).toBe('shared')
    // A fallen target's stance is gone (ids are never reused).
    const fallen = { ...again.game, empires: Object.fromEntries(Object.entries(again.game.empires).filter(([id]) => id !== a)) }
    expect([...stancesOf(fallen, holder).keys()]).toEqual([b])
  })

  it('takes the same player’s other empires as targets too', () => {
    const { s, me, holder } = civiliseTurn()
    const g = structuredClone(s.game)
    // A second empire of the same player (a copy of the holder under a new id).
    g.empires.eMine = { ...g.empires[holder], id: 'eMine' }
    expect(stanceTargets(g, holder)).toContain('eMine')
    expect(stanceTargets(g, holder)).not.toContain(holder)
    const after = play({ ...s, game: g }, { type: 'STANCE', playerId: me, empireId: holder, private: false, set: [{ target: 'eMine', stance: 'shared-threat', belief: 'Our younger kingdom grows proud.' }] })
    expect(stancesOf(after.game, holder).get('eMine')).toMatchObject({ stance: 'shared-threat', belief: 'Our younger kingdom grows proud.' })
  })

  it('refuses another player’s empire as holder, the empire itself, a made-up stance, and private ones when private notes are off', () => {
    const { s, me, holder, others } = civiliseTurn()
    const theirs = others.find((x) => s.game.empires[x].owner !== me)!
    const owner = s.game.empires[theirs].owner
    expect(() => play(s, { type: 'STANCE', playerId: owner, empireId: holder, private: false, set: [{ target: theirs, stance: 'threat' }] })).toThrow(/your own empires/)
    expect(() => play(s, { type: 'STANCE', playerId: me, empireId: holder, private: false, set: [{ target: holder, stance: 'threat' }] })).toThrow(/toward itself/)
    expect(() => play(s, { type: 'STANCE', playerId: me, empireId: holder, private: false, set: [{ target: theirs, stance: 'friend' as never }] })).toThrow(/not a stance/)
    const off = { ...s, options: { ...s.options, privateNotes: false } }
    expect(() => play(off, { type: 'STANCE', playerId: me, empireId: holder, private: true, set: [{ target: theirs, stance: 'threat' }] })).toThrow(/Private notes/)
  })

  it('private ones are hidden from the others until the game ends', () => {
    const { s, me, holder, others } = civiliseTurn()
    const theirs = others.find((x) => s.game.empires[x].owner !== me)!
    const after = play(s, { type: 'STANCE', playerId: me, empireId: holder, private: true, set: [{ target: theirs, stance: 'threat' }] })
    expect(redact(after, me).stances).toHaveLength(1)
    expect(redact(after, s.game.empires[theirs].owner).stances).toHaveLength(0)
  })
})

/** The state with a battle this period between two empires (the window's second reason to ask). */
function withBattle(s: GameState, a: string, b: string): GameState {
  const seq = (s.game.chronicle[s.game.chronicle.length - 1]?.seq ?? 0) + 1
  return { ...s, game: { ...s.game, chronicle: [...s.game.chronicle, { seq, turn: s.game.turn, when: 'manoeuvre', kind: 'battle', text: 'A battle.', empires: [a, b] }] } }
}

describe('when the stance window asks', () => {
  it('an empire never rated, in reach; one fought this period and not rated a threat; nothing else', () => {
    const { s, holder, others } = civiliseTurn()
    const [a] = others
    // Never rated: asked when in reach.
    const reach = new Set(stanceReach(s, holder, others))
    expect([...stancePrompts(s, holder).keys()]).toEqual(others.filter((t) => reach.has(t)))
    // Everyone rated (none): nothing to ask.
    const rated = { ...s, game: { ...s.game, stances: others.map((t, i) => ({ seq: i + 1, turn: 1, at: 0, author: 'x', holder, target: t, stance: 'none' as const, private: false })) } }
    expect(stancePrompts(rated, holder).size).toBe(0)
    // Fought this period, rated none: asked, whatever the reach.
    expect(stancePrompts(withBattle(rated, holder, a), holder)).toEqual(new Map([[a, 'fought this period']]))
    // Already a threat: not asked again.
    const threat = { ...rated, game: { ...rated.game, stances: [...rated.game.stances, { seq: 99, turn: 1, at: 0, author: 'x', holder, target: a, stance: 'shared-threat' as const, private: false }] } }
    expect(stancePrompts(withBattle(threat, holder, a), holder).size).toBe(0)
  })

  it('reach: an empire with a unit in the holder’s own area is in reach', () => {
    const { s, holder, others } = civiliseTurn()
    const g = structuredClone(s.game)
    const t = others[0]
    const myArea = Object.values(g.units).find((u) => u.empireId === holder)!.area
    // Put one of t's land units on the holder's own area: certainly reached.
    const u = Object.values(g.units).find((x) => x.empireId === t)!
    g.units[u.id] = { ...u, area: myArea }
    expect(stanceReach({ ...s, game: g }, holder, [t])).toEqual([t])
  })
})

describe('the stance window', () => {
  it('nothing to ask: the empire’s last move goes at once', () => {
    const { s, me, holder, others } = civiliseTurn()
    const rated = { ...s, game: { ...s.game, stances: others.map((t, i) => ({ seq: i + 1, turn: 1, at: 0, author: me, holder, target: t, stance: 'none' as const, private: false })) } }
    const sent: GameAction[] = []
    show(rated, me, (a) => void sent.push(a))
    fireEvent.click(screen.getByText('End Civilise'))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(sent.map((a) => a.type)).toEqual(['CIVILISE'])
  })

  it('on a phone the send button is on a bar under the map, not over it, and sends the same move', () => {
    const { s, me, holder, others } = civiliseTurn()
    const rated = { ...s, game: { ...s.game, stances: others.map((t, i) => ({ seq: i + 1, turn: 1, at: 0, author: me, holder, target: t, stance: 'none' as const, private: false })) } }
    const sent: GameAction[] = []
    const wide = window.innerWidth
    window.innerWidth = 390
    Element.prototype.scrollIntoView ??= () => {}
    try {
      show(rated, me, (a) => void sent.push(a))
      const bar = screen.getByRole('group', { name: 'Send the plan' })
      // Beside the map's box, not inside it.
      expect(bar.parentElement!.querySelector('section[aria-label="Panel"]')!.nextElementSibling).toBe(bar)
      fireEvent.click(within(bar).getByRole('button', { name: /End Civilise/ }))
      expect(sent.map((a) => a.type)).toEqual(['CIVILISE'])
      // The Plan tab has the real button: no second one under it.
      fireEvent.click(screen.getByRole('button', { name: /Open the orders/ }))
      fireEvent.click(screen.getByRole('tab', { name: 'Plan' }))
      expect(screen.queryByRole('group', { name: 'Send the plan' })).toBeNull()
    } finally {
      window.innerWidth = wide
    }
  })

  it('on a phone: pressing the move again from another tab brings the ratings back, and with them on show the bar sends them and the move', () => {
    const { s: s0, me, holder, others } = civiliseTurn()
    const s = withBattle(s0, holder, others[0])
    const sent: GameAction[] = []
    const wide = window.innerWidth
    window.innerWidth = 390
    Element.prototype.scrollIntoView ??= () => {}
    try {
      show(s, me, (a) => void sent.push(a))
      const pressBar = (name: RegExp) => fireEvent.click(within(screen.getByRole('group', { name: 'Send the plan' })).getByRole('button', { name }))
      const tab = (name: string) => screen.getByRole('tab', { name })
      pressBar(/End Civilise/)
      expect(tab('Rate empires').getAttribute('aria-selected')).toBe('true')
      fireEvent.click(tab('Orders'))
      pressBar(/End Civilise/)
      expect(tab('Rate empires').getAttribute('aria-selected')).toBe('true')
      expect(sent).toEqual([])
      // The bar says what it does: skip with nothing rated, else send.
      const first = within(screen.getByRole('dialog')).getAllByRole('option')[0]
      fireEvent.click(within(first).getByRole('button', { name: '1' }))
      pressBar(/Send ratings and your move/)
      expect(sent.map((a) => a.type)).toEqual(['STANCE', 'CIVILISE'])
    } finally {
      window.innerWidth = wide
    }
  })

  it('after a battle with an empire not rated a threat: opens with nothing to click; number keys, B for a belief, Enter sends stances then the move', async () => {
    const { s: s0, me, holder, others } = civiliseTurn()
    const [a] = others
    const rated = { ...s0, game: { ...s0.game, stances: others.map((t, i) => ({ seq: i + 1, turn: 1, at: 0, author: me, holder, target: t, stance: 'none' as const, private: false })) } }
    const s = withBattle(rated, holder, a)
    const sent: GameAction[] = []
    let finish = () => {}
    show(s, me, (x) => {
      sent.push(x)
      if (x.type === 'STANCE') return new Promise<void>((r) => (finish = r))
    })
    fireEvent.click(screen.getByText('End Civilise'))
    expect(sent).toEqual([])
    expect(screen.getByRole('dialog').getAttribute('aria-label')).toBe(`Stances of the ${s.game.empires[holder].name}`)
    expect(screen.getAllByRole('option')).toHaveLength(1)
    expect(screen.getByText('fought this period')).toBeTruthy()
    fireEvent.keyDown(window, { key: 'b' })
    const belief = screen.getByPlaceholderText(/Why\?/)
    fireEvent.change(belief, { target: { value: 'They struck first.' } })
    fireEvent.keyDown(belief, { key: 'Enter' })
    fireEvent.keyDown(window, { key: '2' })
    fireEvent.keyDown(window, { key: 'Enter' })
    expect(sent).toEqual([{ type: 'STANCE', playerId: me, empireId: holder, private: s.options.privateNotes, set: [{ target: a, stance: 'existential', belief: 'They struck first.' }] }])
    await act(async () => finish())
    expect(sent.map((x) => x.type)).toEqual(['STANCE', 'CIVILISE'])
  })

  it('Esc goes back to the plan unsent; the Rate empires button opens it on demand and Enter saves only the stances', () => {
    const { s: s0, me, holder, others } = civiliseTurn()
    const rated = { ...s0, game: { ...s0.game, stances: others.map((t, i) => ({ seq: i + 1, turn: 1, at: 0, author: me, holder, target: t, stance: 'none' as const, private: false })) } }
    const s = withBattle(rated, holder, others[0])
    const sent: GameAction[] = []
    show(s, me, (x) => void sent.push(x))
    fireEvent.click(screen.getByText('End Civilise'))
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(sent).toEqual([])
    fireEvent.click(screen.getByText(/Rate empires/))
    const listed = screen.queryAllByRole('option').length
    expect(listed).toBe(stanceReach(s, holder, stanceTargets(s.game, holder)).length)
    if (listed) fireEvent.keyDown(window, { key: '1' })
    fireEvent.keyDown(window, { key: 'Enter' })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(sent.map((x) => x.type)).toEqual(listed ? ['STANCE'] : [])
  })

  it('"No relationship" (0) is a choice: an empire never rated shows Not rated, and 0 records it', () => {
    const { s: s0, me, holder, others } = civiliseTurn()
    const s = withBattle(s0, holder, others[0])
    const sent: GameAction[] = []
    show(s, me, (x) => void sent.push(x))
    fireEvent.click(screen.getByText('End Civilise'))
    const rows = screen.getAllByRole('option')
    for (const r of rows) {
      expect(r.textContent).toContain('Not rated')
      expect(r.querySelector('[aria-pressed="true"]')).toBeNull()
    }
    expect(screen.getByText('Nothing changed')).toBeTruthy()
    fireEvent.keyDown(window, { key: '0' })
    expect(rows[0].textContent).toContain('No relationship')
    expect(screen.getByText('1 changed')).toBeTruthy()
    fireEvent.keyDown(window, { key: 'Enter' })
    expect(sent[0]).toMatchObject({ type: 'STANCE', empireId: holder })
    expect((sent[0] as Extract<GameAction, { type: 'STANCE' }>).set[0]).toEqual({ target: others[0], stance: 'none' })
  })
})

describe('Frame reads stances as beliefs', async () => {
  const { gameState } = await decodeGameStateExport(readFileSync(resolve(process.cwd(), 'packages/seven-ages/src/__tests__/fixtures/annals-game.json'), 'utf8'))
  const base = gameState as unknown as GameState
  const only = [75, 77, 79]
  const feed = narrativeFeed(base)
  const entry = (holder: string, target: string, at: number, stance: StanceEntry['stance'], belief?: string): StanceEntry => ({ seq: at, turn: 5, at, author: 'p', holder, target, stance, ...(belief ? { belief } : {}), private: true })
  // The Minoans held Kush an existential threat before the march; a later change (at 80) is not theirs yet.
  const state = { ...base, game: { ...base.game, stances: [entry('e27', 'e69', 70, 'existential', 'The south will come for the delta.'), entry('e27', 'e69', 80, 'shared')] } } as GameState

  it('lists the stance as it stood when the action began', () => {
    const prompt = frameBrief(state, { only, feed })!.prompt
    expect(prompt).toContain('# The rulers\' stances')
    expect(prompt).toContain('- the Minoans (`empire:e27`) hold the Kingdom of Kush an existential threat; in the ruler\'s words: "The south will come for the delta."')
    expect(prompt).not.toContain('shared interests;')
    expect(frameBrief(base, { only, feed })!.prompt).not.toContain('# The rulers\' stances')
  })

  it('accepts a belief resting on the stance, only for the people that holds one', () => {
    const reply = (beliefs: Record<string, unknown[]>) =>
      '```json\n' +
      JSON.stringify({
        season: 'A season of one blow.',
        events: [{ event: 75, lens: { lens: 'war', why: 'they fought before' }, beliefs, desires: { 'empire:e27': ['the south made safe'], 'empire:e69': ['its homeland'] }, intention: { main: 'to end the threat from the south', commitment: 'new', turn: '', secondary: [], risk: 'Crete left bare', tension: '', link: '' } }],
        after: { 'empire:e27': 'to hold the south', 'empire:e69': 'none: fallen' },
      }) +
      '\n```'
    const ok = parseFrameReply(reply({ 'empire:e27': [{ kind: 'threat', belief: 'the south would come for the delta', from: ['stance'], mistaken: '' }] }), state, { only, feed })
    expect(ok.errors).toEqual([])
    expect(ok.frames[0].beliefs['empire:e27'][0].from).toEqual(['stance'])
    const bad = parseFrameReply(reply({ 'empire:e69': [{ kind: 'threat', belief: 'the Minoans are a threat', from: ['stance'], mistaken: '' }] }), state, { only, feed })
    expect(bad.errors.join(' ')).toMatch(/empire:e69: a belief must rest on the scope's events or its grudges' grievances \(/)
  })
})

describe('which move ends an empire’s action', () => {
  it('not a battle commit that hands the turn to the defender; yes the move that ends the action', () => {
    let s = newGame({ players: 3 })
    let commit: { s: GameState; a: GameAction; holder: string; me: string } | null = null
    let ending: { s: GameState; a: GameAction; holder: string; me: string } | null = null
    for (let i = 0; i < 6000 && s.status === 'active' && !(commit && ending); i++) {
      const a = simplestMove(s, 1)
      const st = s.game.step
      const me = a.playerId
      const holder = stanceHolder(s, me)
      if (holder) {
        const after = play(s, a, i)
        if (!commit && st.kind === 'conflicts' && after.game.step.kind === 'conflicts' && !after.pendingPlayerIds.includes(me)) commit = { s, a, holder, me }
        if (!ending && 'marker' in st && 'marker' in after.game.step === false) ending = { s, a, holder, me }
        s = after
      } else s = play(s, a, i)
    }
    expect(commit).not.toBeNull()
    expect(endsAction(commit!.s, commit!.me, commit!.holder, commit!.a)).toBe(false)
    expect(ending).not.toBeNull()
    expect(endsAction(ending!.s, ending!.me, ending!.holder, ending!.a)).toBe(true)
  })

  it('not a battle commit that resolves the last battle, the defender having committed already: Commit goes at once', () => {
    let s = newGame({ players: 3 })
    let last: { s: GameState; a: GameAction; holder: string; me: string } | null = null
    for (let i = 0; i < 12000 && s.status === 'active' && !last; i++) {
      const a = simplestMove(s, 1)
      const st = s.game.step
      const holder = stanceHolder(s, a.playerId)
      const after = play(s, a, i)
      const marker = (x: GameState) => ('marker' in x.game.step ? x.game.step.marker : null)
      if (holder && a.type === 'COMMIT' && st.kind === 'conflicts' && st.conflict?.defender.ready && marker(after) !== marker(s) && stancePrompts(s, holder).size) last = { s, a, holder, me: a.playerId }
      s = after
    }
    expect(last).not.toBeNull()
    expect(endsAction(last!.s, last!.me, last!.holder, last!.a)).toBe(false)
    // On the battle board: the commit is sent, and no stance window opens.
    const sent: GameAction[] = []
    show(last!.s, last!.me, (a) => void sent.push(a))
    for (let n = 0; n < 40; n++) {
      const held = screen.queryAllByTitle('Commit one (to the front line)')
      if (!held.length) break
      fireEvent.click(held[0])
    }
    fireEvent.click(screen.getByRole('button', { name: /^Commit \d+/ }))
    expect(sent.map((a) => a.type)).toEqual(['COMMIT'])
    expect(screen.queryByRole('dialog', { name: /^Stances/ })).toBeNull()
  })

  it('the same player’s other empire starts as shared interests, recorded on Enter; a rating already given stays', () => {
    const { s: s0, me, holder, others } = civiliseTurn()
    const [mine, theirs] = others
    const other = s0.players.find((p) => p.id !== me)!.id
    const own = { ...s0, game: { ...s0.game, empires: { ...s0.game.empires, [mine]: { ...s0.game.empires[mine], owner: me }, [theirs]: { ...s0.game.empires[theirs], owner: other } } } }
    const s = withBattle(withBattle(own, holder, mine), holder, theirs)
    const sent: GameAction[] = []
    const view = show(s, me, (x) => void sent.push(x))
    fireEvent.click(screen.getByText('End Civilise'))
    expect(document.getElementById(`stance-${mine}`)!.textContent).toContain('Shared')
    expect(document.getElementById(`stance-${theirs}`)!.textContent).toContain('Not rated')
    fireEvent.keyDown(window, { key: 'Enter' })
    const set = (sent[0] as Extract<GameAction, { type: 'STANCE' }>).set
    expect(set).toContainEqual({ target: mine, stance: 'shared' })
    expect(set.map((x) => x.target)).not.toContain(theirs)
    view.unmount()

    const rated = { ...s, game: { ...s.game, stances: [{ seq: 1, turn: 1, at: 0, author: me, holder, target: mine, stance: 'none' as const, private: false }] } }
    show(rated, me, () => {})
    fireEvent.click(screen.getByText('End Civilise'))
    expect(document.getElementById(`stance-${mine}`)!.querySelector('[aria-pressed="true"]')!.textContent).toBe('0')
  })
})
