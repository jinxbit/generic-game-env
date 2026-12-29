// What the AI weighed, kept with a round's games (../training/thoughts.ts): a
// game played has it from the AI that played it, the page adds what it had to
// work out, and neither holds longer than it should.
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gunzipSync, gzipSync } from 'node:zlib'
import { applyLoggedAction, type LoggedAction } from '@game-platform/sdk'
import { explain, tuned, type GameAction, type PlayerId } from '@game-platform/seven-ages/why'
import { chooseWithCare, WEIGHTS } from '@game-platform/seven-ages/training'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { genesisOf } from '../../ui/replay.ts'
import { createApi } from '../api.ts'
import { playGame } from '../training/play.ts'
import { addGame, readGames, saveRound } from '../training/store.ts'
import { reasonsOf } from '../training/reasons.ts'
import { keepThoughts, readThoughts, saveThoughts, type KeptThought } from '../training/thoughts.ts'
import { trainingGame, type WatchData } from '../training/view.ts'

const folder = () => {
  const dir = mkdtempSync(join(tmpdir(), 'thoughts-'))
  saveRound({ id: 'r', kind: 'test', title: 'A round', created: '2026-12-29T06:00:00.000Z', turns: 2, players: 3, games: 6, seed: 5, base: { ...WEIGHTS } }, dir)
  return dir
}
const thought = (text: string, same = true): KeptThought => ({ same, choices: [], said: [text] })
const [EARLIER, LATER] = ['2026-12-29T07:00:00.000Z', '2026-12-29T08:00:00.000Z']

describe('what the AI weighed', () => {
  afterEach(() => vi.unstubAllEnvs())

  it('is kept as a game is played, beside its line, and is what the AI says when asked again', { timeout: 90_000 }, () => {
    const dir = folder()
    addGame('r', playGame({ n: 2, seed: 3, turns: 2, seats: [{ unit: 0.5 }, {}, {}] }), '', dir)
    expect(readGames('r', dir)[0]).not.toHaveProperty('thoughts')
    const data = trainingGame('r', 2, dir)
    const kept = readThoughts('r', 2, data.at, dir)
    const log = JSON.parse(gunzipSync(Buffer.from(data.log, 'base64')).toString()) as LoggedAction[]
    let state = genesisOf(data)
    let checked = 0
    log.forEach((entry, i) => {
      const action = entry.action as unknown as GameAction
      if (['PLACE_MARKERS', 'CIVILISE', 'MOVES', 'BUILD'].includes(action.type)) {
        const player = action.playerId as PlayerId
        const { action: _, ...asked } = tuned(data.numbers[Number(player.slice(1)) - 1], () => explain(state, player, action))
        expect(kept[i], `move ${i}, ${action.type}`).toEqual(JSON.parse(JSON.stringify(asked, (_, x) => (typeof x === 'number' ? Math.round(x * 1000) / 1000 : x))))
        checked += 1
      }
      const next = applyLoggedAction(state, entry)
      if (!next.ok) throw new Error(next.error)
      state = next.state as typeof state
    })
    expect(checked).toBeGreaterThan(5)
    // The same for a game that noted nothing, all at once.
    rmSync(join(dir, 'r', 'thoughts'), { recursive: true })
    expect(reasonsOf('r', 2, dir).other).toBe(0)
    for (const [i, x] of Object.entries(readThoughts('r', 2, data.at, dir))) expect(kept[Number(i)], `move ${i}`).toEqual(x)
    expect(reasonsOf('r', 2, dir).asked).toBe(0)
  })

  it('changes no move: each is the one the AI makes when it takes no notes', { timeout: 90_000 }, () => {
    const seats = [{}, { unit: 0.5 }, {}]
    const game = playGame({ n: 0, seed: 11, turns: 3, seats })
    const log = JSON.parse(gunzipSync(Buffer.from(game.log!, 'base64')).toString()) as LoggedAction[]
    let state = genesisOf({ ...game, log: game.log!, turns: 3, players: 3 } as unknown as WatchData)
    let refused = 0
    for (const entry of log) {
      const player = entry.action.playerId as PlayerId
      const wish = tuned({ rehearse: 0, ...seats[Number(player.slice(1)) - 1] }, () => chooseWithCare(state, player, 11))
      if (JSON.stringify(wish) !== JSON.stringify(entry.action)) refused += 1
      const next = applyLoggedAction(state, entry)
      if (!next.ok) throw new Error(next.error)
      state = next.state as typeof state
    }
    expect(refused).toBe(game.refused?.length ?? 0)
  })

  it('stays as the AI that played noted it, and goes with a game played anew', () => {
    const dir = folder()
    saveThoughts('r', 1, EARLIER, { 4: thought('as it played') }, dir)
    keepThoughts('r', 1, EARLIER, { 4: thought('worked out') }, dir)
    keepThoughts('r', 1, EARLIER, { 7: thought('worked out') }, dir)
    expect(readThoughts('r', 1, EARLIER, dir)).toEqual({ 4: thought('as it played'), 7: thought('worked out') })
    saveThoughts('r', 1, LATER, { 4: thought('anew') }, dir)
    expect(readThoughts('r', 1, EARLIER, dir)).toEqual({})
    // A page still open on the earlier game doesn't take the new one's away.
    keepThoughts('r', 1, EARLIER, { 5: thought('late') }, dir)
    expect(readThoughts('r', 1, LATER, dir)).toEqual({ 4: thought('anew') })
  })

  it('is asked anew once the AI has changed, where it was another version’s judgement', () => {
    const dir = folder()
    keepThoughts('r', 1, EARLIER, { 3: thought('the same move') }, dir)
    keepThoughts('r', 1, EARLIER, { 4: thought('it would do otherwise', false) }, dir)
    expect(Object.keys(readThoughts('r', 1, EARLIER, dir))).toEqual(['3', '4'])
    const path = join(dir, 'r', 'thoughts', '1.json.gz')
    const file = JSON.parse(gunzipSync(readFileSync(path)).toString()) as { thoughts: Record<string, { by?: string }> }
    file.thoughts[4].by = 'an older AI'
    writeFileSync(path, gzipSync(JSON.stringify(file)))
    expect(Object.keys(readThoughts('r', 1, EARLIER, dir))).toEqual(['3'])
    writeFileSync(path, 'cut off')
    expect(readThoughts('r', 1, EARLIER, dir)).toEqual({})
  })

  it('is read and handed in by the page', async () => {
    const dir = folder()
    vi.stubEnv('AI_TRAINING_DIR', dir)
    const { route } = createApi({ runs: dir })
    const url = new URL('http://lab/api/training/r/1/thoughts')
    await route('POST', url, () => Promise.resolve({ at: EARLIER, index: 6, thought: thought('from the page') }))
    url.searchParams.set('at', EARLIER)
    expect(await route('GET', url, () => Promise.resolve(null))).toEqual({ 6: thought('from the page') })
    expect(readdirSync(join(dir, 'r', 'thoughts'))).toEqual(['1.json.gz'])
    expect(() => keepThoughts('r', 1, EARLIER, { [-1]: thought('x') }, dir)).toThrow()
    expect(() => keepThoughts('nowhere', 1, EARLIER, { 1: thought('x') }, dir)).toThrow()
  })
})
