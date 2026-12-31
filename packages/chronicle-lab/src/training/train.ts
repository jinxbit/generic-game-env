#!/usr/bin/env node
// The training program of the 7 Ages computer player: `npm run train -- <command>`.
// See "Training the computer player" in this package's README.
import { execSync, fork, type ChildProcess } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { WEIGHT_INFO, WEIGHTS, type Weights } from '@game-platform/seven-ages/training'
import type { Job } from './play.ts'
import { jobOf } from './rounds.ts'
import { effects, lessons, proposal, testResult } from './stats.ts'
import { addGame, listRounds, readGames, readRound, saveRound, trainingDir } from './store.ts'
import type { GameResult, Round } from './types.ts'
import { MEANS } from './look.ts'
import { reasonsOf } from './reasons.ts'
import { NEW_ROOM_OPTIONS } from '@game-platform/seven-ages/rules'

const HELP = `Training the 7 Ages computer player.

  npm run train -- learn <id> --title <text> [--games 200] [--turns 12] [--cut 9 --carry 3] [--players 3] [--seed 1000] [--shake land,income,…] [--spread 2] [--levels city=0:0.4,…] [--options totalHistory,maxEmpires=3] [--note <text>]
      A round to learn from: every seat plays with its own weights, each half or double today's.
  npm run train -- test <id> --title <text> --change land=0.1,unit=0.3 [--games 120] [--turns 12] [--players 3] [--seed 500000] [--note <text>]
      A round to judge a candidate by: against today's AI, on deals neither has seen, every seat in turn.
      Either kind takes --against name=number,… to play from other numbers than today's, e.g. approach=0 to judge a feature against going without it.
  npm run train -- play [<id>…] [--at-once 3] [--machine <name>] [--from <n>] [--to <n>]
      Plays the games that are missing, of these rounds or of every undecided one, oldest first.
      Stop it whenever; it goes on where it was.
  npm run train -- show [<id>]
  npm run train -- reasons <id> [--from <n>] [--to <n>]
      Works out why the AI made each move of the round's games and saves it, where a game didn't note it as it was played,
      so the page needn't. A minute or a few a game.
  npm run train -- decide <id> --kept yes|no --text <why>
`

const { positionals, values: o } = parseArgs({
  allowPositionals: true,
  options: Object.fromEntries(['title', 'note', 'games', 'turns', 'players', 'seed', 'shake', 'spread', 'levels', 'change', 'at-once', 'machine', 'from', 'to', 'kept', 'text', 'ahead', 'cut', 'carry', 'against', 'options'].map((k) => [k, { type: 'string' as const }])),
})
const text = (k: string) => o[k] as string | undefined
const number = (k: string, fallback: number) => {
  const n = Number(text(k) ?? fallback)
  if (!Number.isFinite(n)) throw new Error(`--${k} takes a number.`)
  return n
}
const weight = (k: string): keyof Weights & string => {
  if (!(k in WEIGHTS)) throw new Error(`The AI has no number called "${k}". It has: ${Object.keys(WEIGHTS).join(', ')}.`)
  return k as keyof Weights & string
}

/** Room options given as totalHistory,maxEmpires=3; fromAge=2 begins the games in that age (begin.ts) */
const optionsOf = (given: string): Round['options'] => Object.fromEntries(given.split(',').map((part) => {
  const [k, v] = part.split('=')
  const value = v === undefined ? true : Number(v)
  if (k !== 'fromAge' && typeof NEW_ROOM_OPTIONS[k as keyof typeof NEW_ROOM_OPTIONS] !== typeof value || Number.isNaN(value) || (k === 'fromAge' && !(Number(v) >= 1))) throw new Error(`A room has no option "${k}" that can be ${v ?? 'switched on'}.`)
  return [k, value]
}))

function code(): string | undefined {
  try {
    return execSync('git rev-parse --short HEAD', { cwd: import.meta.dirname, encoding: 'utf8' }).trim()
  } catch {
    return undefined
  }
}

/** Numbers given as name=number,… */
const numbersOf = (k: string): Partial<Weights> => {
  const given = Object.fromEntries((text(k) ?? '').split(',').filter(Boolean).map((part) => [weight(part.split('=')[0]), Number(part.split('=')[1])]))
  if (Object.values(given).some((v) => !Number.isFinite(v))) throw new Error(`--${k} takes name=number,…`)
  return given
}

function start(kind: Round['kind'], id: string | undefined): void {
  if (!id || !text('title')) throw new Error('A round needs an id and a --title.')
  if (existsSync(join(trainingDir(), id))) throw new Error(`There is a round "${id}" already.`)
  const round: Round = {
    id,
    kind,
    title: text('title')!,
    ...(text('note') ? { note: text('note') } : {}),
    created: new Date().toISOString(),
    turns: number('turns', 12),
    ...(text('cut') ? { cut: number('cut', 0), carry: number('carry', 3) } : {}),
    ...(text('options') ? { options: optionsOf(text('options')!) } : {}),
    players: number('players', 3),
    games: number('games', kind === 'learn' ? 200 : 120),
    seed: number('seed', kind === 'learn' ? 1000 : 500_000),
    code: code(),
    base: { ...WEIGHTS, rehearse: 0, ...numbersOf('against') },
    info: Object.fromEntries(Object.entries(WEIGHT_INFO).map(([k, { label, group, means }]) => [k, { label, group, means }])),
  }
  if (kind === 'learn') {
    // Half or double of nothing is nothing: such a number would look the same in every seat, and below nothing halving would count as more.
    const named = text('shake')?.split(',').map(weight)
    const levels = Object.fromEntries((text('levels') ?? '').split(',').filter(Boolean).map((part) => {
      const [k, low, high] = part.split(/[=:]/)
      if (!(Number(low) < Number(high))) throw new Error('--levels takes name=low:high,…')
      return [weight(k), [Number(low), Number(high)] as [number, number]]
    }))
    if (Object.keys(levels).length) round.levels = levels
    const still = named?.filter((k) => round.base[k] <= 0 && !levels[k]) ?? []
    if (still.length) throw new Error(`${still.join(', ')}: a number that is 0 or less can't be halved or doubled. Give it a start with --against ${still[0]}=….`)
    Object.assign(round, { shaken: named ?? (Object.keys(WEIGHTS) as (keyof Weights & string)[]).filter((k) => round.base[k] > 0 && WEIGHT_INFO[k].group !== 'Fixes'), spread: number('spread', 2) })
  }
  else {
    const candidate = numbersOf('change')
    if (!Object.keys(candidate).length) throw new Error('A test needs --change name=number,…')
    round.candidate = candidate
  }
  saveRound(round)
  console.log(`Round "${id}" is ready: ${round.games} games of ${round.cut ?? round.turns} turns.`)
}

async function playRound(round: Round, atOnce: number): Promise<void> {
  // The weights a round was made with are today's as far as it is concerned, whatever the code says by now.
  const have = new Set(readGames(round.id).map((g) => g.n))
  const todo: Job[] = []
  for (let n = number('from', 0); n < Math.min(round.games, number('to', Number.MAX_SAFE_INTEGER)); n++) if (!have.has(n)) {
    const job = jobOf(round, n)
    todo.push({ ...job, seats: job.seats.map((s) => ({ ...round.base, ...s })) })
  }
  console.log(`${round.id}: ${have.size} games played, ${todo.length} to go.`)
  let failed = 0
  let inARow = 0
  await Promise.all(Array.from({ length: Math.min(atOnce, todo.length) }, async () => {
    let child: ChildProcess | null = null
    for (let job = todo.shift(); job; job = todo.shift()) {
      child ??= fork(join(import.meta.dirname, 'worker.ts'), { execArgv: ['--experimental-strip-types', '--no-warnings=ExperimentalWarning', '--max-old-space-size=1500'] })
      const answer = await ask(child, job)
      if ('game' in answer) {
        const { game } = answer
        inARow = 0
        addGame(round.id, { ...game, seats: jobOf(round, game.n).seats }, text('machine'))
        console.log(`${round.id} #${game.n}: ${game.glory.join(' ')} in ${game.seconds}s`)
      } else {
        failed += 1
        inARow += 1
        console.error(`${round.id} #${job.n} failed: ${answer.error}`)
        child.kill()
        child = null
        // Something is wrong with the AI or the machine, not with one game.
        if (inARow >= 10) todo.length = 0
      }
    }
    child?.kill()
  }))
  if (failed) console.log(`${failed} games failed; the next start tries them again.`)
}

/** A game takes a minute or a few; one that takes far longer is given up on. */
const TOO_LONG = 40 * 60_000

function ask(child: ChildProcess, job: Job): Promise<{ game: GameResult } | { error: string }> {
  return new Promise((done) => {
    const end = (answer: { game: GameResult } | { error: string }) => {
      clearTimeout(timer)
      child.removeAllListeners()
      done(answer)
    }
    const timer = setTimeout(() => end({ error: 'It took too long.' }), TOO_LONG)
    child.once('message', (m) => end(m as { game: GameResult } | { error: string }))
    child.once('error', (e) => end({ error: e.message }))
    child.once('exit', (c, signal) => end({ error: `The program ended (${signal ?? c}).` }))
    child.send(job)
  })
}

const pm = (e: { value: number; give: number | null }, digits = 1) => `${e.value >= 0 ? '+' : ''}${e.value.toFixed(digits)}${e.give === null ? '' : ` ± ${e.give.toFixed(digits)}`}`

function show(round: Round): void {
  const games = readGames(round.id)
  console.log(`\n${round.id} (${round.kind}): ${round.title}\n  ${games.length} of ${round.games} games${round.verdict ? `; ${round.verdict.kept ? 'kept' : 'not kept'}: ${round.verdict.text}` : ''}`)
  if (!games.length) return
  const refused = games.flatMap((g) => (g.refused ?? []).map((why) => `#${g.n} ${why}`))
  if (refused.length) console.log(`  ${refused.length} moves of the AI were refused:\n    ${refused.slice(-5).join('\n    ')}`)
  if (round.kind === 'test') {
    const r = testResult(round, games)
    console.log(`  changes ${JSON.stringify(round.candidate)}\n  glory a seat ${r.candidateGlory.toFixed(1)} against ${r.todayGlory.toFixed(1)}: ${pm(r.margin)} (${r.deals} deals), better with ${r.sure === null ? '?' : Math.round(100 * r.sure)}%\n  glory an empire a Harvest ${pm(r.perHarvest.margin, 2)}; most glory in ${r.wins} games, ${r.fairWins.toFixed(0)} by luck`)
    return
  }
  console.log('  Doubling against halving, in glory a seat a game:')
  for (const e of effects(round, games).sort((a, b) => b.value - a.value)) console.log(`    ${e.weight.padEnd(14)}${pm(e)}`)
  const counted = games.filter((g) => g.battles)
  const seated = counted.filter((g) => g.battles!.leader)
  if (counted.length) {
    const other = (['begun', 'won', 'leader', 'lands'] as const).map((k) => {
      const from = k === 'leader' ? seated : counted
      const usual = from.reduce((n, g) => n + g.battles![k]!.reduce((a, b) => a + b, 0), 0) / Math.max(1, from.length) / round.players
      return { name: { begun: 'battles begun', won: 'battles won', leader: 'battles won against the leader', lands: 'land areas at the end' }[k], usual, found: effects(round, from, (g, i) => g.battles![k]![i]) }
    })
    for (const { name, usual, found } of other) console.log(`  In ${name} (${usual.toFixed(2)} a seat): ${found.map((e) => `${e.weight} ${pm(e, 2)}`).join(', ')}`)
  }
  console.log(`  It proposes: --change ${Object.entries(proposal(round, effects(round, games))).map(([k, v]) => `${k}=${v}`).join(',')}`)
  const ahead = number('ahead', 5)
  console.log(`  What the next ${ahead} Harvests paid for each:`)
  for (const l of lessons(games, ahead, [...MEANS, 'money'])) console.log(`    ${l.weight.padEnd(14)}${pm(l, 3)}   today ${round.base[l.weight]}`)
}

const [command, ...ids] = positionals
if (command === 'learn' || command === 'test') start(command, ids[0])
else if (command === 'play') for (const r of ids.length ? ids.map((id) => readRound(id)) : listRounds().filter((r) => !r.verdict)) await playRound(r, number('at-once', 3))
else if (command === 'show') for (const r of ids.length ? ids.map((id) => readRound(id)) : listRounds()) show(r)
else if (command === 'reasons' && ids[0]) {
  for (const g of readGames(ids[0])) {
    if (!g.finished || !g.log || g.n < number('from', 0) || g.n > number('to', Infinity)) continue
    const { asked, other } = reasonsOf(ids[0], g.n)
    console.log(`Game ${g.n + 1}: ${asked} moves worked out${other ? `, ${other} of them as another version of the AI than played` : ''}.`)
  }
} else if (command === 'decide' && ids[0]) {
  const kept = text('kept')
  if ((kept !== 'yes' && kept !== 'no') || !text('text')) throw new Error('decide takes --kept yes|no and --text.')
  saveRound({ ...readRound(ids[0]), verdict: { kept: kept === 'yes', text: text('text')!, at: new Date().toISOString() } })
} else console.log(HELP)
