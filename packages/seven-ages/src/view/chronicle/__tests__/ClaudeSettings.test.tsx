import type { ChronicleAIRequest } from '@game-platform/sdk'
import { fireEvent, render, renderHook, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { newGame, play } from '../../../testing.ts'
import type { GameAction } from '../../../types.ts'
import { ClaudeSettings } from '../ClaudeSettings.tsx'
import { useTableClaude } from '../useTableClaude.ts'

describe('the table’s Claude settings', () => {
  const s = newGame({ players: 3, seed: 5, options: { map: 'ce', cardSets: ['ce'] } })
  const me = s.players[0].id

  it('sets a step’s model, effort, budget and batch as one settings move each', () => {
    const sent: GameAction[] = []
    render(<ClaudeSettings state={s} me={me} submitting={false} onAction={(a) => sent.push(a)} />)
    fireEvent.change(screen.getByLabelText('Frame (each empire’s recall and motives, before the annals): model'), { target: { value: 'claude-sonnet-5-5' } })
    fireEvent.change(screen.getByLabelText('Tell (the annals): effort'), { target: { value: 'max' } })
    const budget = screen.getByLabelText('Wiki articles: max tokens')
    fireEvent.change(budget, { target: { value: '24000' } })
    fireEvent.blur(budget)
    fireEvent.click(screen.getByLabelText('Short stories: batch'))
    expect(sent).toEqual([
      { type: 'CHRONICLE_SETTINGS', playerId: me, claude: { frame: { model: 'claude-sonnet-5-5' } } },
      { type: 'CHRONICLE_SETTINGS', playerId: me, claude: { annals: { effort: 'max' } } },
      { type: 'CHRONICLE_SETTINGS', playerId: me, claude: { article: { maxTokens: 24000 } } },
      { type: 'CHRONICLE_SETTINGS', playerId: me, claude: { shortStory: { batch: true } } },
    ])
  })

  it('sends every request with the settings the table has when it is sent', async () => {
    const asked: ChronicleAIRequest[] = []
    const ask = async (r: ChronicleAIRequest) => (asked.push(r), { ok: true as const, text: '', stored: false })
    const hook = renderHook(({ state }) => useTableClaude(state, ask), { initialProps: { state: s } })
    await hook.result.current!({ kind: 'frame', system: '', prompt: 'p' })
    hook.rerender({ state: play(s, { type: 'CHRONICLE_SETTINGS', playerId: me, claude: { frame: { model: 'claude-haiku-5-5', batch: true } } }) })
    await hook.result.current!({ kind: 'frame', system: '', prompt: 'p' })
    expect(asked).toEqual([
      { kind: 'frame', system: '', prompt: 'p' },
      { kind: 'frame', system: '', prompt: 'p', model: 'claude-haiku-5-5', batch: true },
    ])
  })
})
