// What each move did to the glory (src/training/glory.ts): the changes of a
// turn add up to what the board shows, and the board to what the Harvest paid.
import { gunzipSync } from 'node:zlib'
import { applyLoggedAction, type LoggedAction } from '@game-platform/sdk'
import { NEW_ROOM_OPTIONS, type GameState } from '@game-platform/seven-ages/rules'
import { newGame } from '@game-platform/seven-ages/testing'
import { beforeAll, describe, expect, it } from 'vitest'
import { gloryStory, toldOf, totalOf, type GloryStory } from '../training/glory.ts'
import { playGame } from '../training/play.ts'
import { gloryPage, slug } from '../../ui/links.ts'

const options = { totalHistory: true, maxEmpires: 3 }
let story: GloryStory

beforeAll(async () => {
  const game = playGame({ n: 0, seed: 5, turns: 4, seats: [{}, {}, {}], options })
  const log = JSON.parse(gunzipSync(Buffer.from(game.log!, 'base64')).toString()) as LoggedAction[]
  const states = [newGame({ players: 3, seed: 5, rulesVersion: game.rulesVersion, playMode: 'hotseat', options: { ...NEW_ROOM_OPTIONS, ...options, endAfterTurn: 4 } })]
  for (const entry of log) {
    const next = applyLoggedAction(states[states.length - 1], entry)
    if (!next.ok) throw new Error('refused')
    states.push(next.state as GameState)
  }
  story = await gloryStory(states)
}, 120_000)

describe('what each move did to the glory', () => {
  it('has every turn, with its Harvest', () => {
    expect(story.turns.map((t) => t.turn)).toEqual([1, 2, 3, 4])
    expect(story.turns.every((t) => t.harvest)).toBe(true)
  })

  it('leaves no change out: a turn’s changes lead from the last turn’s end to its own', () => {
    let checked = 0
    for (const [k, t] of story.turns.entries()) for (const [id, now] of Object.entries(t.endGlory)) {
      const was = story.turns[k - 1]?.endGlory[id]
      if (!was) continue
      for (const what of new Set([...Object.keys(was), ...Object.keys(now)])) {
        const steps = story.changes.filter((c) => c.turn === t.turn && c.empire === id && c.what === what)
        expect((was[what]?.glory ?? 0) + steps.reduce((n, c) => n + c.to - c.from, 0)).toBe(now[what]?.glory ?? 0)
        checked += steps.length
      }
    }
    expect(checked).toBeGreaterThan(5)
  })

  it('agrees with what the Harvest paid, category by category', () => {
    for (const t of story.turns) {
      // A card played for the Harvest changes what it pays, not the board.
      if (story.told.some((x) => x.turn === t.turn && x.kind === 'event')) continue
      for (const [id, s] of Object.entries(t.endGlory)) expect([t.turn, id, totalOf(s)]).toEqual([t.turn, id, t.harvest!.paid[id] ?? 0])
    }
  })

  it('tells who did it, and what an empire did apart from what was done to it', () => {
    const during = story.changes.filter((c) => !c.cause.atStart && !c.cause.card)
    expect(during.length).toBeGreaterThan(0)
    for (const c of during) expect(c.cause.actor).not.toBeNull()
    const [t] = story.turns
    for (const e of story.empires) for (const x of toldOf(story, t, e.id).own) expect(x.actor).toBe(e.id)
  })
})

it('links to an empire and turn by the name the game has it under', () => {
  expect(slug('Zhou (Chou)')).toBe('zhou')
  expect(gloryPage('r1', 5, 'Celts, Gauls', 4)).toBe('/#/training/r1/5/celts-gauls/4')
  expect(gloryPage('r1', 5, null, null)).toBe('/#/training/r1/5')
})
