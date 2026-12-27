#!/usr/bin/env node
// How many training games a computer plays in an hour: `node speed.ts` (or the one-file build of it, see the README).
//
// Every worker plays the very same games at the same time, so the answer depends on the computer and not on which
// games it happened to get, and the checks (glory and moves) say that two computers played alike. The busiest level
// ends with its first game again: slower than the first time, the computer has grown hot and slowed itself down.
// The games are the standard ones: 5 players with at most 3 empires each, from age 1, stopped after turn 8.
import { fork } from 'node:child_process'
import { arch, cpus, loadavg, platform, totalmem } from 'node:os'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { playGame, type Job } from './play.ts'

const here = fileURLToPath(import.meta.url)

interface Played { seconds: number; check: string; moves: number; megabytes: number }

if (process.argv[2] === 'worker') {
  process.on('message', (job: Job) => {
    const g = playGame(job)
    const answer: Played = { seconds: g.seconds, check: `${g.glory.join('-')}/${g.moves}`, moves: g.moves, megabytes: Math.round(process.memoryUsage().rss / 1e6) }
    process.send!(answer)
  })
} else {
  const { values: o } = parseArgs({ options: { 'at-once': { type: 'string' }, seeds: { type: 'string', default: '7000,7001,7002' }, cut: { type: 'string', default: '8' } } })
  const threads = cpus().length
  const levels = (o['at-once'] ?? [...new Set([1, Math.max(1, threads / 2), threads])].join(',')).split(',').map(Number)
  const seeds = o.seeds.split(',').map(Number)
  const jobOf = (seed: number): Job => ({
    n: 0, seed, turns: 14, cut: Number(o.cut),
    // maxEmpires is a number, which a round's options don't take yet.
    options: { totalHistory: true, maxEmpires: 3 } as unknown as Job['options'],
    seats: Array.from({ length: 5 }, () => ({})),
  })
  console.log(`${cpus()[0].model.trim()}, ${threads} threads, ${Math.round(totalmem() / 2 ** 30)} GB, ${platform()} ${arch()}, node ${process.version}, load before ${loadavg()[0].toFixed(1)}`)

  const playAt = async (many: number, games: number[]) => {
    const played = await Promise.all(Array.from({ length: many }, async () => {
      const child = fork(here, ['worker'], { execArgv: [...process.execArgv, '--max-old-space-size=1500'] })
      const mine: Played[] = []
      for (const seed of games) {
        mine.push(await new Promise<Played>((done, fail) => {
          child.once('message', (m) => done(m as Played))
          child.once('exit', (code, signal) => fail(new Error(`A worker ended (${signal ?? code}).`)))
          child.send(jobOf(seed))
        }))
        child.removeAllListeners()
      }
      child.kill()
      return mine
    }))
    const seconds = games.map((_, i) => played.reduce((n, mine) => n + mine[i].seconds, 0) / many)
    const mean = seconds.slice(0, seeds.length).reduce((a, b) => a + b, 0) / seeds.length
    const all = played.flat()
    console.log(`${many} at once: ${((many * 3600) / mean).toFixed(0)} games an hour, ${seconds.map((s) => s.toFixed(1)).join(' ')} s a game, up to ${Math.max(...all.map((g) => g.megabytes))} MB each, checks ${[...new Set(all.map((g) => g.check))].join(' ')}`)
  }
  for (const [i, many] of levels.entries()) await playAt(many, i === levels.length - 1 ? [...seeds, seeds[0]] : seeds)
}
