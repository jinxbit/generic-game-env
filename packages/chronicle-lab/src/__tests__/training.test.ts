// The training of the 7 Ages computer player (src/training): a round survives
// being cut off, its games are the same wherever they are played, today's
// numbers are left as they were, and what it says of a change is sound.
import { appendFileSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { applyLoggedAction, type LoggedAction } from '@game-platform/sdk'
import type { GameState } from '@game-platform/seven-ages/rules'
import { WEIGHT_INFO, WEIGHTS } from '@game-platform/seven-ages/training'
import { describe, expect, it } from 'vitest'
import { beginGame, settled } from '../training/begin.ts'
import { playGame } from '../training/play.ts'
import { candidateSeats, empireCurve, jobOf, numbers } from '../training/rounds.ts'
import { effects, estimate, lessons, proposal, testResult } from '../training/stats.ts'
import { addGame, listRounds, readGames, saveRound } from '../training/store.ts'
import type { GameResult, Round } from '../training/types.ts'
import { trainingGames, trainingView } from '../training/view.ts'

const round = (more: Partial<Round>): Round => ({ id: 'r', kind: 'test', title: 'A round', created: '2026-12-27T12:00:00.000Z', turns: 2, players: 3, games: 60, seed: 5, base: { ...WEIGHTS }, candidate: { unit: 0.4 }, ...more })

/** A made-up game: only the glory matters. */
const played = (n: number, glory: number[], more: Partial<GameResult> = {}): GameResult => ({ n, seed: n, seats: glory.map(() => ({})), glory, curve: [glory.map(() => 0), glory], empires: [], turns: 2, moves: 1, finished: true, seconds: 1, at: new Date(Date.UTC(2026, 11, 27, 12, n)).toISOString(), ...more })

describe('a training game', () => {
  const job = { n: 0, seed: 3, turns: 2, seats: [{ unit: 0.5 }, {}, { horizon: 1 }], positions: true }

  it('plays the same again, by the rules, and leaves the AI’s numbers as they were', { timeout: 60_000 }, () => {
    const before = { ...WEIGHTS }
    const a = playGame(job)
    const b = playGame(job)
    const { seconds: _a, at: _b, log: _la, ...one } = a
    const { seconds: _c, at: _d, log: _lb, ...two } = b
    expect(one).toEqual(two)
    expect(WEIGHTS).toEqual(before)
    expect(a.finished).toBe(true)
    expect(a.curve.at(-1)).toEqual(a.glory)
    // Every Harvest an empire was seen before is accounted for.
    for (const look of a.looks!) expect(look.later).toHaveLength(2 - look.turn + 1)
    expect(a.empires.length).toBeGreaterThan(2)
  })

  it('begins in the age its round asks for, and its log plays back from there', { timeout: 120_000 }, () => {
    for (const seed of [1, 2, 3]) {
      const options = { fromAge: 2 }
      const game = playGame({ n: 0, seed, turns: 2, seats: [{}, {}, {}, {}, {}], options })
      expect(game.empires.length).toBeGreaterThan(4)
      // The first one is in age 2; some that start far behind it still stand at the end of age 1.
      expect(game.empires[0].age).toBe(2)
      expect(game.empires.filter((e) => e.age === 2).length).toBeGreaterThanOrEqual(game.empires.length / 2)
      let s = beginGame({ players: 5, seed, turns: 2, options })
      for (const entry of JSON.parse(gunzipSync(Buffer.from(game.log!, 'base64')).toString()) as LoggedAction[]) {
        const next = applyLoggedAction(s, entry)
        if (!next.ok) throw new Error(next.error)
        s = settled(next.state as GameState, options)
      }
      expect(Object.keys(s.game.players).sort().map((p) => s.game.players[p].glory)).toEqual(game.glory)
    }
  })

  it('goes by the room options of its round: Total History starts in age 1', { timeout: 60_000 }, () => {
    const ages = (n: number, options?: Round['options']) => playGame(jobOf(round({ turns: 1, options }), n)).empires.map((e) => e.age!)
    // Six deals on, the same table begins later without it.
    const n = [0, 6, 12, 18, 24].find((k) => Math.min(...ages(k)) > 1)!
    expect(Math.min(...ages(n, { totalHistory: true }))).toBe(1)
  })

  it('cuts a game off that has no last turn', { timeout: 60_000 }, () => {
    const options = { endAfterTurn: 0 }
    expect(beginGame({ players: 3, seed: 1, turns: 30, options }).options.endAfterTurn).toBe(0)
    expect(playGame({ n: 0, seed: 1, turns: 30, cut: 2, seats: [{}, {}, {}], options })).toMatchObject({ turns: 2, finished: true })
  })
})

describe('the design of a round', () => {
  it('gives the candidate every seat as often as today’s AI, over the same deal', () => {
    const counts = [0, 0, 0]
    for (let n = 0; n < 6; n++) for (const i of candidateSeats(n, 3)) counts[i] += 1
    expect(counts).toEqual([3, 3, 3])
    const five = Array.from({ length: 10 }, (_, n) => candidateSeats(n, 5))
    expect(five.map((x) => x.length)).toEqual([2, 2, 2, 2, 2, 3, 3, 3, 3, 3])
    for (const i of [0, 1, 2, 3, 4]) expect(five.filter((x) => x.includes(i))).toHaveLength(5)
    expect(Array.from({ length: 6 }, (_, n) => candidateSeats(n, 3))).toEqual([[0], [1], [2], [1, 2], [0, 2], [0, 1]])
    expect(new Set(Array.from({ length: 6 }, (_, n) => jobOf(round({}), n).seed)).size).toBe(1)
    expect(jobOf(round({}), 6).seed).toBe(6)
  })

  it('shakes each chosen number up or down, the same way every time', () => {
    const learn = round({ kind: 'learn', candidate: undefined, shaken: ['unit', 'land'], spread: 2 })
    const job = jobOf(learn, 4)
    expect(job).toEqual(jobOf(learn, 4))
    for (const seat of job.seats) {
      expect(Object.keys(seat)).toEqual(['unit', 'land'])
      expect([WEIGHT_INFO.unit.value * 2, WEIGHT_INFO.unit.value / 2]).toContain(seat.unit)
    }
  })

  it('switches a rule on or off where a round names two values, and proposes the better one', () => {
    const learn = round({ kind: 'learn', candidate: undefined, shaken: ['city'], levels: { city: [0, 1] } })
    const games = Array.from({ length: 30 }, (_, n) => {
      const { seats } = jobOf(learn, n)
      return played(n, seats.map((s, i) => 10 * s.city! + ((n + i) % 3)), { seats })
    })
    expect(new Set(games.flatMap((g) => g.seats.map((s) => s.city)))).toEqual(new Set([0, 1]))
    const found = effects(learn, games)
    expect(found[0].value).toBeCloseTo(10, 0)
    expect(proposal(learn, found)).toEqual({ city: 1 })
  })
})

describe('what a round says', () => {
  it('leaves out a number that is 0 and can’t be shaken, and still weighs the others', () => {
    const learn = round({ kind: 'learn', candidate: undefined, shaken: ['unit', 'city'], spread: 2, base: { ...WEIGHTS, city: 0 } })
    const games = Array.from({ length: 30 }, (_, n) => {
      const { seats } = jobOf(learn, n)
      return played(n, seats.map((s) => (s.unit! > WEIGHTS.unit ? 20 : 10)), { seats })
    })
    expect(effects(learn, games)).toMatchObject([{ weight: 'unit' }])
    expect(effects(learn, games)[0].value).toBeCloseTo(10)
  })

  it('finds a gain that is there, and none where there is none', () => {
    const roll = numbers(9)
    const games = (gain: number) => Array.from({ length: 120 }, (_, n) => played(n, [0, 1, 2].map((i) => 100 + 30 * (roll() - 0.5) + (candidateSeats(n, 3).includes(i) ? gain : 0))))
    const better = testResult(round({}), games(10))
    expect(better.deals).toBe(20)
    expect(better.margin.value - better.margin.give!).toBeGreaterThan(0)
    expect(better.sure).toBeGreaterThan(0.99)
    const same = testResult(round({}), games(0))
    expect(Math.abs(same.margin.value)).toBeLessThan(same.margin.give! * 1.5)
  })

  it('tells which number brought the glory', () => {
    const learn = round({ kind: 'learn', candidate: undefined, shaken: ['unit', 'land', 'income'], spread: 2 })
    const roll = numbers(2)
    const games = Array.from({ length: 80 }, (_, n) => {
      const { seats } = jobOf(learn, n)
      return played(n, seats.map((s) => 100 + 20 * (roll() - 0.5) + (s.unit! > WEIGHTS.unit ? 12 : 0) - (s.land! > WEIGHTS.land ? 8 : 0)), { seats })
    })
    const [unit, land, income] = effects(learn, games)
    expect(unit.value).toBeGreaterThan(9)
    expect(unit.value).toBeLessThan(15)
    expect(land.value).toBeLessThan(-5)
    expect(Math.abs(income.value)).toBeLessThan(4)
    const next = proposal(learn, [unit, land, { ...income, value: 0 }])
    expect(next.unit).toBeCloseTo(WEIGHTS.unit * 2, 1)
    expect(next.land).toBeLessThan(WEIGHTS.land)
    expect(next).not.toHaveProperty('income')
  })

  it('reads what followed from what empires had', () => {
    const roll = numbers(4)
    const games = Array.from({ length: 20 }, (_, n) => played(n, [0, 0, 0], {
      looks: Array.from({ length: 30 }, (_, k) => {
        const [rate, unit] = [5 * roll(), 10 * roll()]
        return { turn: 1, empire: `e${k}`, seat: 0, rate, has: { unit }, later: [2 * rate + 0.3 * unit + roll(), 0] }
      }),
    }))
    const found = lessons(games, 2, ['unit'])
    expect(found[0].value).toBeCloseTo(2, 0)
    expect(found[1].value).toBeCloseTo(0.3, 1)
  })

  it('claims nothing from two games', () => {
    expect(estimate([1, 2]).give).toBeNull()
  })
})

describe('the training folder', () => {
  it('goes on after a line was cut off, takes two machines’ games as one round, and shows them', () => {
    const dir = mkdtempSync(join(tmpdir(), 'training-'))
    saveRound(round({}), dir)
    addGame('r', played(0, [3, 2, 1]), 'nic', dir)
    appendFileSync(join(dir, 'r', 'games-nic.jsonl'), '{"n":1,"glo')
    addGame('r', played(2, [5, 5, 5]), 'nic', dir)
    addGame('r', played(2, [5, 5, 5]), 'cloud', dir)
    addGame('r', played(3, [1, 5, 5]), 'cloud', dir)
    expect(readGames('r', dir).map((g) => g.n)).toEqual([0, 2, 3])
    expect(listRounds(dir)).toHaveLength(1)
    const { rounds } = trainingView(dir)
    expect(rounds[0].played).toBe(3)
    expect(rounds[0].test?.games).toBe(3)
    expect(trainingGames('r', dir).map((g) => [g.n, g.candidate])).toEqual([[3, [1, 2]], [2, [2]], [0, [0]]])
    expect(trainingGames('nothing', dir)).toEqual([])
    expect(() => trainingGames('../r', dir)).toThrow()
  })
})

describe('an empire’s glory by turn', () => {
  it('adds up its Harvests from the turn it began in, and stays where it was once it is gone', () => {
    expect(empireCurve({ started: 2, paid: [1, 3, 2] }, 4)).toEqual([0, 1, 4, 6])
    expect(empireCurve({ started: 1, paid: [2, -1] }, 4)).toEqual([0, 2, 1, 1, 1])
    expect(empireCurve({ started: 1 }, 4)).toBeUndefined()
  })
})
