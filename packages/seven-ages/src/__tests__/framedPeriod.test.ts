import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import type { ChronicleAIRequest } from '@game-platform/sdk'
import { describe, expect, it } from 'vitest'
import { decodeGameStateExport } from '../../../../src/lib/gameStateExport.ts'
import { chronicleAI } from '../chronicleAI.ts'
import type { GameState } from '../rules.ts'
import { framedPass, periodPasses, writeAnnals, writePeriod, type WriteScope } from '../view/chronicle/framedPeriod.ts'

const GAME = resolve(process.cwd(), 'packages/seven-ages/src/__tests__/fixtures/annals-game.json')

/** A frame reply for the events a frame brief asks for, as the lab's stand-in writer makes it. */
function frameReply(prompt: string): string {
  const scoped = [...prompt.matchAll(/^## For event #(\d+): .*$/gm)].map((m) => ({ event: Number(m[1]), peoples: [...m[0].matchAll(/`(empire:[a-z0-9]+)`/g)].map((x) => x[1]) }))
  const decide = (n: number) => (prompt.split(`## Event #${n}`)[1] ?? '').split('\n## ')[0].includes('yours to decide')
  const events = scoped.map((s) => ({ event: s.event, ...(decide(s.event) ? { lens: { lens: 'trade or debt', why: 'the debt from their last meeting' } } : {}), beliefs: {}, desires: Object.fromEntries(s.peoples.map((p) => [p, ['the river road']])), intention: { main: 'to hold the river road', secondary: [], risk: 'the homeland left bare', tension: '', link: '' } }))
  return '```json\n' + JSON.stringify({ season: 'One blow, struck north.', events }) + '\n```'
}

describe('Writing the annals: Translate, Scope, Frame, Tell in the game', async () => {
  const { gameState } = await decodeGameStateExport(readFileSync(GAME, 'utf8'))
  const full = gameState as unknown as GameState
  // The annals written through period 4: period 5 is next.
  const state = { ...full, game: { ...full.game, annalsThroughEvent: 74 } } as unknown as GameState

  it("splits the next untold period into empire actions, in order", () => {
    expect(periodPasses(state)).toEqual([
      { turn: 5, actor: 'e27', only: [75, 76, 77, 78, 79] },
      { turn: 5, actor: 'e7', only: [81] },
      { turn: 5, actor: 'e46', only: [84] },
      { turn: 5, actor: 'e80', only: [86] },
    ])
    expect(periodPasses(full)[0]).toEqual({ turn: 1, actor: 'e7', only: [8] })
  })

  it('frames an action, then asks for its annals with the frame under each event, kept at once with the telling checks', async () => {
    const asked: ChronicleAIRequest[] = []
    const r = await framedPass(state, periodPasses(state)[0], async (req) => {
      asked.push(req)
      return req.kind === 'frame' ? { ok: true, text: frameReply(req.prompt), stored: false } : { ok: true, text: '3 annal entries', stored: true }
    })
    expect(r).toEqual({ ok: true, text: '3 annal entries', stored: true })
    expect(asked.map((q) => q.kind)).toEqual(['frame', 'annals'])
    expect(asked[0].prompt).toMatch(/^# Frame brief/)
    expect(asked[1]).toMatchObject({ background: false, context: { only: [75, 76, 77, 78, 79], told: true } })
    expect(asked[1].prompt).toContain('**Tell the frame.**')
    expect(asked[1].prompt).toContain('intention (the frame): to hold the river road')
  })

  it('asks for the frame once more when it cannot be read, and stops when it still cannot', async () => {
    const asked: string[] = []
    const r = await framedPass(state, periodPasses(state)[0], async (req) => {
      asked.push(req.kind)
      return { ok: true, text: '```json\n{}\n```', stored: false }
    })
    expect(asked).toEqual(['frame', 'frame'])
    expect(r.ok).toBe(false)
  })

  it('writes the period action by action, each waiting for the last to arrive, and stops when asked', async () => {
    let current = state
    let stop = false
    const progress: string[] = []
    const r = await writePeriod(() => current, async (req) => {
      if (req.kind === 'frame') return { ok: true, text: frameReply(req.prompt), stored: false }
      const only = (req.context as { only: number[] }).only
      // The kept telling reaches the view, as a pushed move does.
      current = { ...current, game: { ...current.game, annalsThroughEvent: Math.max(...only) } } as unknown as GameState
      if (Math.max(...only) === 81) stop = true
      return { ok: true, text: 'kept', stored: true }
    }, (p) => progress.push(`${p.step}/${p.of} ${p.actor}`), () => stop)
    expect(r).toEqual({ ok: true, steps: 2 })
    expect(progress).toEqual(['1/4 e27', '2/4 e7'])
  })

  it('keeps a frame as text only', () => {
    expect(chronicleAI.keep('frame', ' {"season": "x"} ', state, undefined, 'p1')).toEqual({ ok: true, action: null, text: '{"season": "x"}' })
  })
  it('keeps a framed telling only after its checks, asking once for a fix: a sickness, a grudge left unwritten', async () => {
    let tell: ChronicleAIRequest | null = null
    await framedPass(state, periodPasses(state)[0], async (req) => {
      if (req.kind === 'frame') return { ok: true, text: frameReply(req.prompt), stored: false }
      tell = req
      return { ok: true, text: '', stored: true }
    })
    const req = tell! as ChronicleAIRequest
    const stretch = req.prompt.slice(req.prompt.indexOf('# This stretch'))
    const events = [...stretch.matchAll(/^- #(\d+)/gm)].map((m) => Number(m[1]))
    const arcs = [...req.prompt.matchAll(/^- `(annal:\d+:(?:ambition|custom|result):[a-z0-9]+)`/gm)].map((m) => m[1])
    const reply = (text: string, grudges: string[]) => '```json\n' + JSON.stringify({ entries: [...events.map((n) => ({ events: [n], year: 'c. 1636 BC', place: 'Nubia', text, entities: [], knownTo: [], followsFrom: [] })), ...arcs.map((a) => ({ arc: a, year: 'c. 1636 BC', place: 'the city', text: 'They strove for it.', entities: [], knownTo: [], followsFrom: [] }))], ledger: { Calendar: ['c. 1636 BC'], ...(grudges.length ? { Grudges: grudges } : {}) } }) + '\n```'
    const bad = chronicleAI.keep('annals', reply('Their captain had a fever and the Cretans marched south.', []), state, req.context, 'p1')
    expect(bad.ok).toBe(false)
    expect(!bad.ok && bad.fix).toMatch(/sickness \("fever"\)[\s\S]*no line for `grudge:e69:e27`/)
    // The fixed reply is kept as it is.
    expect(chronicleAI.keep('annals', reply('Their captain had a fever.', []), state, req.context, 'p1', true).ok).toBe(true)
    const good = chronicleAI.keep('annals', reply('The Cretans marched south.', ['`grudge:e69:e27` Kush holds the march on Nubia against Crete (since c. 1636 BC)', '`grudge:e27:e69` Crete holds the old raid on Egypt against Kush']), state, req.context, 'p1')
    expect(good.ok).toBe(true)
  })
  it('writes as far as the button says: the next action, the rest of its turn, or every untold turn', async () => {
    const run = async (scope: WriteScope, from = state) => {
      let current = from
      const told: number[][] = []
      const r = await writeAnnals(() => current, async (req) => {
        if (req.kind === 'frame') return { ok: true, text: frameReply(req.prompt), stored: false }
        const only = (req.context as { only: number[] }).only
        told.push(only)
        current = { ...current, game: { ...current.game, annalsThroughEvent: Math.max(...only) } } as unknown as GameState
        return { ok: true, text: 'kept', stored: true }
      }, scope, () => {}, () => false)
      return { r, turns: [...new Set(told.map((o) => state.game.chronicle.find((e) => e.seq === o[0])!.turn))], told: told.length }
    }
    expect(await run('action')).toEqual({ r: { ok: true, steps: 1 }, turns: [5], told: 1 })
    expect(await run('turn')).toEqual({ r: { ok: true, steps: 4 }, turns: [5], told: 4 })
    // From the middle of period 4: the rest of it, then period 5.
    const all = await run('all', { ...state, game: { ...state.game, annalsThroughEvent: 58 } } as unknown as GameState)
    expect(all.r.ok && all.turns).toEqual([4, 5])
  })
})
