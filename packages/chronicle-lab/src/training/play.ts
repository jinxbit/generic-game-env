// One training game of the 7 Ages computer player: every seat plays with its
// own set of weights, and what comes back is what the seats and their empires
// earned, Harvest by Harvest.
//
// A game is a function of its seed and its seats' weights, so a game that was
// cut off is simply played again, and two machines can share a round without
// talking to each other. The AI is untouched: its weights (`WEIGHTS`, one
// plain object it reads as it thinks) are set before each move and put back
// after the game.
import { gzipSync } from 'node:zlib'
import { play, simplestMove, testRandom } from '@game-platform/seven-ages/testing'
import { chooseWithCare, explain, holds, pendingOf, WEIGHTS, type Weights } from '@game-platform/seven-ages/training'
import type { EmpireRow, GameResult, Round, TurnRow } from './types.ts'
import { lookAt } from './look.ts'
import type { KeptThought } from './thoughts.ts'
import { beginGame, beginningIn, settled } from './begin.ts'

export interface Job {
  n: number
  seed: number
  turns: number
  /** Stop after this turn, the AI not knowing. */
  cut?: number
  options?: Round['options']
  /** What each seat's weights differ in from today's. */
  seats: Partial<Weights>[]
  /** Also keep what each empire looked like at the start of each turn (the learning rounds). */
  positions?: boolean
}

const MOST_MOVES = 20_000

export function playGame(job: Job): GameResult {
  const began = Date.now()
  const today = { ...WEIGHTS }
  // Playing turns out in its head takes ten times as long as all the rest: only where the round asks for it.
  const quick = { ...today, rehearse: 0 }
  const random = testRandom(job.seed)
  let s = beginGame({ players: job.seats.length, seed: job.seed, turns: job.turns, options: job.options })
  const fromAge = Number(job.options?.fromAge ?? 0)
  const ids = Object.keys(s.game.players).sort()
  const curve: number[][] = []
  const looks: TurnRow[] = []
  const owners = new Map<string, { seat: number; name: string; card: number; age: number; started: number }>()
  const refused: string[] = []
  const thoughts: Record<number, KeptThought> = {}
  let turn = 0
  let moves = 0
  try {
    for (; s.status === 'active' && moves < MOST_MOVES; moves++) {
      const g = s.game
      const me = pendingOf(g)[0]
      if (g.turn !== turn && g.step.kind === 'markers') {
        if (job.cut && g.turn > job.cut) break
        turn = g.turn
        curve.push(ids.map((p) => g.players[p].glory))
        if (job.positions) {
          Object.assign(WEIGHTS, today)
          looks.push(...lookAt(s, ids))
        }
      }
      const seat = ids.indexOf(me)
      Object.assign(WEIGHTS, quick, job.seats[seat])
      const at = s.actionHistory.length
      const seen = fromAge ? beginningIn(s, me, fromAge) : s
      // It takes its notes as it chooses, which costs nothing. Only where it plays ahead or rehearses is it asked afterwards.
      const ahead = WEIGHTS.plans || WEIGHTS.rehearse || WEIGHTS.solo
      const first = ahead ? null : explain(seen, me, null, job.seed)
      // Its first idea that the rules take is its move only if it holds with other draws too; else it goes on to its next, as always.
      const noted = first && holds(seen, first.action) ? first : null
      const wish = noted?.action ?? chooseWithCare(seen, me, job.seed)
      const thought = noted ?? (wish.type === 'PASS_WINDOW' ? null : explain(seen, me, wish, job.seed))
      try {
        s = play(s, wish, random)
        // Passing by what it could react to is most of its moves, and says nothing.
        if (thought && (noted || thought.same) && (wish.type !== 'PASS_WINDOW' || thought.choices.length || thought.said.length)) thoughts[at] = { same: true, choices: thought.choices, said: thought.said }
      } catch (error) {
        // It tried its move with draws of its own; with the game's, the rules can refuse it. The page and `show` count these.
        refused.push(`${wish.type}: ${error instanceof Error ? error.message : String(error)}`)
        s = play(s, simplestMove(seen, job.seed), random)
      }
      s = settled(s, job.options)
      for (const e of Object.values(s.game.empires)) if (!owners.has(e.id)) owners.set(e.id, { seat: ids.indexOf(e.owner), name: e.name, card: e.cardId, age: e.startAge, started: s.game.turn })
    }
  } finally {
    Object.assign(WEIGHTS, today)
  }
  const g = s.game
  // What each empire was paid at each Harvest, from the game's own record.
  const paid = new Map<string, Map<number, number>>()
  for (const event of g.chronicle) {
    if (event.kind !== 'harvest') continue
    const data = event.data as { lines: { empireId: string; glory: number }[]; owners: Record<string, string> }
    for (const id of Object.keys(data.owners)) {
      const mine = paid.get(id) ?? new Map<number, number>()
      mine.set(event.turn, data.lines.reduce((n, l) => n + (l.empireId === id ? l.glory : 0), 0))
      paid.set(id, mine)
    }
  }
  const empires: EmpireRow[] = [...owners].map(([id, o]) => {
    const mine = [...(paid.get(id) ?? new Map<number, number>()).values()]
    return { name: o.name, card: o.card, age: o.age, seat: o.seat, started: o.started, harvests: mine.length, glory: mine.reduce((a, b) => a + b, 0), paid: mine, alive: Boolean(g.empires[id]) }
  })
  const glory = ids.map((p) => g.players[p].glory)
  const battles = { begun: ids.map(() => 0), won: ids.map(() => 0), leader: ids.map(() => 0), lands: ids.map(() => 0) }
  for (const event of g.chronicle) {
    const seat = event.kind === 'battle' ? owners.get(event.empires?.[0] ?? '')?.seat : undefined
    if (seat === undefined) continue
    battles.begun[seat] += 1
    if ((event.data as { winner: string | null }).winner !== 'active') continue
    battles.won[seat] += 1
    const standing = curve[event.turn - 1] ?? []
    const against = owners.get(event.empires?.[1] ?? '')?.seat
    if (against !== undefined && against !== seat && standing[against] > 0 && standing[against] === Math.max(...standing)) battles.leader[seat] += 1
  }
  const land = new Set(g.map.areas.filter((a) => a.kind === 'land').map((a) => a.id))
  for (const [area, { heldBy }] of Object.entries(g.areas)) {
    const seat = heldBy ? owners.get(heldBy)?.seat : undefined
    if (seat !== undefined && land.has(area)) battles.lands[seat] += 1
  }
  curve.push(glory)
  for (const row of looks) row.later = [...(paid.get(row.empire) ?? [])].filter(([t]) => t >= row.turn).sort(([a], [b]) => a - b).map(([, n]) => n)
  return {
    n: job.n,
    seed: job.seed,
    seats: job.seats,
    glory,
    curve,
    empires,
    turns: turn,
    moves,
    battles,
    finished: s.status === 'completed' || Boolean(job.cut && g.turn > job.cut),
    seconds: Math.round((Date.now() - began) / 100) / 10,
    at: new Date().toISOString(),
    ...(refused.length ? { refused } : {}),
    rulesVersion: s.rulesVersion,
    log: gzipSync(JSON.stringify(s.actionHistory)).toString('base64'),
    ...(job.positions ? { looks } : {}),
    thoughts,
  }
}
