// The table's Claude settings per chronicle step (chronicleClaude.ts):
// kept in the game by CHRONICLE_SETTINGS, applied to each request as it is
// sent.
import { describe, expect, it } from 'vitest'
import { annalsRequest, askRequest } from '../chronicleAI.ts'
import { claudeSettingsText, cleanClaudeSettings, withClaudeSettings } from '../chronicleClaude.ts'
import { newGame, play, rejection } from '../testing.ts'

describe('Claude settings per chronicle step', () => {
  const s = newGame({ players: 3, seed: 5, options: { map: 'ce', cardSets: ['ce'] } })
  const me = s.players[0].id

  it('keeps only what is a setting, for steps the chronicle has', () => {
    expect(cleanClaudeSettings({ annals: { model: 'claude-sonnet-5-5', effort: 'xhigh', maxTokens: 48000, batch: true }, frame: { effort: 'huge', maxTokens: 5 }, nonsense: { effort: 'low' }, ask: {} })).toEqual({ annals: { model: 'claude-sonnet-5-5', effort: 'xhigh', maxTokens: 48000, batch: true } })
    expect(cleanClaudeSettings({ frame: { model: 'gpt-9' } })).toEqual({})
  })

  it('is the table’s: set by a move, taken back by Undo, put back with {}', () => {
    const set = play(s, { type: 'CHRONICLE_SETTINGS', playerId: me, claude: { frame: { model: 'claude-haiku-5-5' }, annals: { effort: 'medium', batch: true } } })
    expect(set.game.chronicleClaude).toEqual({ frame: { model: 'claude-haiku-5-5' }, annals: { effort: 'medium', batch: true } })
    expect(set.game.lastEvents.at(-1)).toMatch(/frame: haiku-5-5; annals: medium effort, batch/)
    expect(rejection(set, { type: 'CHRONICLE_SETTINGS', playerId: me, claude: { annals: { batch: true, effort: 'medium' }, frame: { model: 'claude-haiku-5-5' } } })).toMatch(/already so/)
    const back = play(set, { type: 'CHRONICLE_SETTINGS', playerId: me, claude: {} })
    expect(back.game.chronicleClaude).toBeUndefined()
    expect(claudeSettingsText(back.game.chronicleClaude)).toBe('every step as the game sets it')
  })

  it('sends each request with its step’s settings, and the others as the game builds them', () => {
    const set = play(s, { type: 'CHRONICLE_SETTINGS', playerId: me, claude: { ask: { model: 'claude-sonnet-5-5', effort: 'high', maxTokens: 12000, batch: true } } })
    const ask = withClaudeSettings(set.game.chronicleClaude, askRequest(set, 'Who rules Kush?', []))
    expect(ask).toMatchObject({ kind: 'ask', model: 'claude-sonnet-5-5', effort: 'high', maxTokens: 12000, batch: true })
    const annals = annalsRequest(set)
    if (annals) expect(withClaudeSettings(set.game.chronicleClaude, annals)).toBe(annals)
  })
})
