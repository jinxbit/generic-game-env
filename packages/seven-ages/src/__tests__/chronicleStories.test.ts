// Short stories of single events (chronicleStories.ts), on the recorded
// Ancient Citadel game with its full annals. The two sample stories in
// fixtures/stories/ were written from these briefs on 9 Dec 2026 (the fall
// of Kush at Abrimu, the embassy at the gate of Dimai) and must keep passing
// the canon checks.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import type { ChronicleToolResult } from '@game-platform/sdk'
import { SOURCE_TOOLS } from '../chronicleAI.ts'
import { STORY_STYLES, storyAction, storyBrief, storyEvents, storyPeople, storyPick, storyRoll } from '../chronicleStories.ts'
import type { GameState } from '../rules.ts'
import { play, rejection } from '../testing.ts'
import type { GameAction } from '../types.ts'
import { fullAnnalsState } from './annalsFixture.ts'

const STORIES = resolve(process.cwd(), 'packages/seven-ages/src/__tests__/fixtures/stories')
const reply = (name: string) => readFileSync(`${STORIES}/${name}.reply.md`, 'utf8')

let state: GameState
let me: string
beforeAll(async () => {
  state = await fullAnnalsState()
  state = { ...state, status: 'active' }
  me = state.players[0].id
})

const sample = (event: string, style: string, vantage: string) => ({ event, style, narrator: { kind: 'invented' as const, vantage }, items: storyPick(state, event, { style })!.items.filter((i) => i.picked).map((i) => i.id) })

describe('short stories', () => {
  it('finds the event a request means', () => {
    expect(storyEvents(state, 'the embassy at the gate of Dimai')[0].entry.id).toBe('annal:59')
    expect(storyEvents(state, 'Abrimu c. 1628 BC')[0].entry.id).toBe('annal:75')
    expect(storyEvents(state, 'annal:75').map((x) => x.entry.id)).toEqual(['annal:75'])
  })

  it('rolls a style and a narrator, the same for the same roll', () => {
    expect(storyRoll(state, 'annal:75', 0)).toEqual(storyRoll(state, 'annal:75', 0))
    const styles = new Set([0, 1, 2, 3, 4, 5, 6, 7].map((r) => storyRoll(state, 'annal:75', r).style.id))
    expect(styles.size).toBeGreaterThan(3)
    expect(STORY_STYLES.length).toBeGreaterThanOrEqual(12)
  })

  it('offers as narrators the people of the entry, not those it says had died', () => {
    const gate = state.game.annals!.find((a) => a.id === 'annal:59')!
    const names = storyPeople(state, gate).map((x) => x.name)
    expect(names).toContain('Ilkaru')
    expect(names).not.toContain('Rennakh')
  })

  it('picks the entry, what led to it, and what came of it only for a teller looking back', () => {
    const now = storyPick(state, 'annal:59', { style: 'mantel' })!
    expect(now.items.find((i) => i.id === 'annal:59')!.picked).toBe(true)
    expect(now.items.find((i) => i.id === 'annal:30')).toMatchObject({ why: 'before', picked: true })
    expect(now.items.find((i) => i.id === 'annal:75')).toMatchObject({ why: 'after', picked: false })
    expect(storyPick(state, 'annal:59', { style: 'waltari' })!.items.find((i) => i.id === 'annal:75')!.picked).toBe(true)
  })

  it('briefs the style, the narrator and the event', () => {
    const brief = storyBrief(state, sample('annal:75', 'miller', 'fighter'))!
    expect(brief.prompt).toContain('In the manner of **Madeline Miller**')
    expect(brief.prompt).toContain('An **invented participant**: one of the ordinary fighting men')
    expect(brief.prompt).toContain('### [EVENT] `annal:75`')
    expect(brief.prompt).toContain('never borrow their characters')
    expect(brief.items[0]).toBe('annal:75')
  })

  it('keeps the sample stories, which pass the canon checks', () => {
    for (const [name, setup] of [['fall-of-kush', sample('annal:75', 'miller', 'fighter')], ['gate-of-dimai', sample('annal:59', 'kadare', 'household')]] as const) {
      const built = storyAction(reply(name), state, setup, me)
      if (!built.ok) throw new Error(`${name}: ${built.error}`)
      expect(built.problems.filter((p) => !/source:\d+ was not in the material/.test(p))).toEqual([])
      const after = play(state, built.action)
      expect(after.game.chronicleStories).toHaveLength(1)
      expect(after.game.chronicleStories![0]).toMatchObject({ seq: 1, event: setup.event, style: setup.style, guide: 'story-1' })
    }
  })

  it('rejects a story that changes the annals', () => {
    const setup = sample('annal:75', 'miller', 'fighter')
    const story = (text: string) => JSON.stringify({ title: 'T', narrator: { name: null, who: 'x' }, text: text + ' '.repeat(10) + 'The river went by. '.repeat(20), liberties: [], references: ['annal:75'] })
    expect(storyAction(story('There were 4,000 of them at the crossing.'), state, setup, me)).toMatchObject({ ok: false, error: expect.stringMatching(/numbers the annals don't have \(4,000\)/) })
    expect(storyAction(story('It was the year 1500 BC.'), state, setup, me)).toMatchObject({ ok: false, error: expect.stringMatching(/later than anything/) })
    expect(storyAction(story('The players moved their units.'), state, setup, me)).toMatchObject({ ok: false, error: expect.stringMatching(/game words/) })
    expect(storyAction('not json', state, setup, me)).toMatchObject({ ok: false })
  })

  it('deletes a story, and clearing the annals clears the stories', () => {
    const built = storyAction(reply('fall-of-kush'), state, sample('annal:75', 'miller', 'fighter'), me)
    if (!built.ok) throw new Error(built.error)
    const kept = play(state, built.action)
    expect(play(kept, { type: 'CHRONICLE_STORY_DELETE', playerId: me, seq: 1 }).game.chronicleStories).toEqual([])
    expect(rejection(kept, { type: 'CHRONICLE_STORY_DELETE', playerId: me, seq: 9 })).toMatch(/no such story/)
    expect(rejection(state, { ...built.action, event: 'annal:9999' } as GameAction)).toMatch(/entry of the annals/)
    expect(play(kept, { type: 'CHRONICLE_CLEAR', playerId: me, only: 'annals' }).game.chronicleStories).toBeUndefined()
  })

  it('makes stories through the connector', () => {
    const run = (name: string, args: Record<string, unknown>, caller: string | null = null) => {
      const r = SOURCE_TOOLS.find((t) => t.name === name)!.run(state, args, { playerId: caller }) as string | ChronicleToolResult
      return r
    }
    const text = (r: string | ChronicleToolResult) => (typeof r === 'string' ? r : r.text)
    expect(text(run('story_pick', { request: 'the embassy at the gate of Dimai' }))).toContain('`annal:59`')
    expect(text(run('story_pick', { event: 'annal:75' }))).toMatch(/Roll 0: in the manner of \*\*/)
    expect(text(run('story_brief', { event: 'annal:75', style: 'miller', narrator: 'invented', vantage: 'fighter' }))).toContain('In the manner of **Madeline Miller**')
    const kept = run('keep_story', { event: 'annal:75', style: 'miller', narrator: 'invented', vantage: 'fighter', story: reply('fall-of-kush') }, me) as ChronicleToolResult & { action?: GameAction }
    expect(kept.action).toMatchObject({ type: 'CHRONICLE_STORY', event: 'annal:75', style: 'miller' })
    expect(text(run('keep_story', { event: 'annal:75', story: reply('fall-of-kush') }))).toMatch(/can’t act for a player/)
  })
})
