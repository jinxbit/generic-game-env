// Stances (stances.ts, view/table/Stances.tsx): story only; set for the acting
// empire in a window its last move opens, with the number keys; sent before that move;
// persistent, dropped with the target; private like notes; read by Frame as
// beliefs.

import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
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
import { endsAction, stanceHolder } from '../view/table/Stances.tsx'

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

describe('the stance window', () => {
  it('opens on the empire’s last move with nothing to click: number keys set and move on, Tab skips, B writes a belief, Enter sends stances then the move', async () => {
    const { s, me, holder, others } = civiliseTurn()
    const sent: GameAction[] = []
    let finish = () => {}
    show(s, me, (a) => {
      sent.push(a)
      if (a.type === 'STANCE') return new Promise<void>((r) => (finish = r))
    })
    expect(screen.queryByRole('dialog')).toBeNull()
    fireEvent.click(screen.getByText('End Civilise'))
    // The move is held; the window is open with the first empire highlighted.
    expect(sent).toEqual([])
    expect(screen.getByRole('dialog').getAttribute('aria-label')).toBe(`Stances of the ${s.game.empires[holder].name}`)
    expect(screen.getAllByRole('option')[0].getAttribute('aria-selected')).toBe('true')
    // 2 = existential threat for the first, then the second is highlighted.
    fireEvent.keyDown(window, { key: '2' })
    expect(screen.getAllByRole('option')[1].getAttribute('aria-selected')).toBe('true')
    // Shift+Tab back to the first, B for its belief.
    fireEvent.keyDown(window, { key: 'Tab', shiftKey: true })
    fireEvent.keyDown(window, { key: 'b' })
    const belief = screen.getByPlaceholderText(/Why\?/)
    fireEvent.change(belief, { target: { value: 'Their fleet grows every year.' } })
    fireEvent.keyDown(belief, { key: 'Enter' })
    expect(sent).toEqual([])
    // Tab skips the second unchanged; 3 = shared interests for the third (if any).
    fireEvent.keyDown(window, { key: 'Tab' })
    fireEvent.keyDown(window, { key: 'Tab' })
    if (others.length > 2) fireEvent.keyDown(window, { key: '3' })
    fireEvent.keyDown(window, { key: 'Enter' })
    expect(sent).toEqual([
      {
        type: 'STANCE',
        playerId: me,
        empireId: holder,
        private: s.options.privateNotes,
        set: [{ target: others[0], stance: 'existential', belief: 'Their fleet grows every year.' }, ...(others.length > 2 ? [{ target: others[2], stance: 'shared' }] : [])],
      },
    ])
    expect(screen.queryByRole('dialog')).toBeNull()
    await act(async () => finish())
    expect(sent.map((a) => a.type)).toEqual(['STANCE', 'CIVILISE'])
  })

  it('unchanged, Enter sends the move alone; Esc goes back to the plan unsent', () => {
    const { s, me } = civiliseTurn()
    const sent: GameAction[] = []
    show(s, me, (a) => void sent.push(a))
    fireEvent.click(screen.getByText('End Civilise'))
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(sent).toEqual([])
    fireEvent.click(screen.getByText('End Civilise'))
    fireEvent.keyDown(window, { key: 'Enter' })
    expect(sent.map((a) => a.type)).toEqual(['CIVILISE'])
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
})
