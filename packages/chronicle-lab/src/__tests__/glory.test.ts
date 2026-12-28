// What each move did to the glory (src/training/glory.ts): the changes of a
// turn add up to what the board shows, and the board to what the Harvest paid.
import { gunzipSync } from 'node:zlib'
import { applyLoggedAction, type LoggedAction } from '@game-platform/sdk'
import { NEW_ROOM_OPTIONS, type GameState } from '@game-platform/seven-ages/rules'
import { arrange, newGame, play } from '@game-platform/seven-ages/testing'
import { beforeAll, describe, expect, it } from 'vitest'
import { gloryStory, toldOf, totalOf, type GloryStory } from '../training/glory.ts'
import { playGame } from '../training/play.ts'
import { gloryPage, slug } from '../../ui/links.ts'

const options = { totalHistory: true, maxEmpires: 3 }
let story: GloryStory

async function storyOf(seed: number): Promise<GloryStory> {
  const game = playGame({ n: 0, seed, turns: 4, seats: [{}, {}, {}], options })
  const log = JSON.parse(gunzipSync(Buffer.from(game.log!, 'base64')).toString()) as LoggedAction[]
  const states = [newGame({ players: 3, seed, rulesVersion: game.rulesVersion, playMode: 'hotseat', options: { ...NEW_ROOM_OPTIONS, ...options, endAfterTurn: 4 } })]
  for (const entry of log) {
    const next = applyLoggedAction(states[states.length - 1], entry)
    if (!next.ok) throw new Error('refused')
    states.push(next.state as GameState)
  }
  return gloryStory(states)
}

/** What the board pays by the page, where it isn't what the Harvest paid. A card played for the Harvest changes what it pays, not the board: those turns are left out. */
const unpaid = (told: GloryStory) =>
  told.turns.filter((t) => !told.told.some((x) => x.turn === t.turn && x.kind === 'event')).flatMap((t) => Object.entries(t.endGlory).filter(([id, s]) => totalOf(s) !== (t.harvest!.paid[id] ?? 0)).map(([id]) => `turn ${t.turn}: ${id}`))

beforeAll(async () => {
  story = await storyOf(5)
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
    expect(unpaid(story)).toEqual([])
  })

  // The last action, the free progress and the Harvest are one move when nobody is asked in between (seed 7, turn 1).
  it('gives a turn what its last action did, also where the Harvest came in the same move', async () => {
    const other = await storyOf(7)
    expect(other.told.some((x) => x.turn === 1 && x.kind === 'event')).toBe(false)
    expect(unpaid(other)).toEqual([])
  }, 120_000)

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

/** p1's Thracians are about to Civilise, and share their religion with p2's Franks, on whose card a Heresy lies. */
function heresyAhead(): GameState {
  const empire = (id: string, owner: string, name: string, cardArtefacts: string[], heresy: boolean) =>
    ({ id, cardId: 1040, owner, counterSet: 'red-dark', name, level: 20, money: 10, capital: null, homeland: 'palestine', elites: 0, cardArtefacts, heresy, religiousStrife: false, plusGo: 0, plusGoUsedTurn: 0, noCavalry: false, noShips: false, usedWildTurn: 0, tradedTurn: 0, startedTurn: 0, startAge: 3, lostAreaTurn: 0, defendedAgainst: [], renouncedReligions: [], passed49At: null }) as unknown as GameState['game']['empires'][string]
  return arrange(newGame({ players: 3, seed: 5, playMode: 'hotseat', options: NEW_ROOM_OPTIONS }), (g) => {
    g.turn = 2
    g.empires = { e1: empire('e1', 'p1', 'Thracians', ['christianity'], false), e2: empire('e2', 'p2', 'Franks', ['christianity', 'heresy'], true) }
    for (const [id, area] of [['e1', 'palestine'], ['e2', 'egypt']]) {
      g.areas[area].heldBy = id
      g.units[`${id}-u`] = { id: `${id}-u`, empireId: id, type: 'archer', set: 'red-dark', area, mp: 0 }
    }
    g.markers = [{ id: 'm1', owner: 'p1', face: 'civilise', empireId: 'e1', flipped: false, usedAs: null }, { id: 'm2', owner: 'p2', face: 'civilise', empireId: 'e2', flipped: false, usedAs: null }] as never
    g.step = { kind: 'flip', action: 'civilise', player: 'p1', passed: [] }
  })
}

it('says what became of an action a Heresy made a vote of, and who lost how many levels', async () => {
  const states = [heresyAhead()]
  states.push(states[0])
  const go = (action: Record<string, unknown>) => states.push(play(states[states.length - 1], action as never, 3))
  go({ type: 'FLIP', playerId: 'p1', markerId: 'm1' })
  const { step } = states[states.length - 1].game
  if (step.kind !== 'heresyVote') throw new Error(`no vote: ${step.kind}`)
  go({ type: 'HERESY_PROPOSE', playerId: 'p1', removeWithLeader: false, proposal: { e1: step.pick } })
  go({ type: 'HERESY_VOTE', playerId: 'p1', prompt: step.prompt, yes: true })
  const told = await gloryStory(states)
  const [t] = told.turns
  expect(t.idle.e1).toMatchObject({ action: 'civilise', fate: 'heresy' })
  expect(t.idle.e1.why).toContain('a Heresy lay on the Franks')
  expect(t.idle.e1.why).toContain(`the Thracians lose ${step.pick} level`)
  expect(t.levels).toEqual([{ id: 'e1', by: -step.pick, why: 'atoning for heresy', beforeHarvest: false }])
})
