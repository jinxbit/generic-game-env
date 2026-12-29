// Teaches the computer player what a battle is worth from any moment of it
// (src/ai/combat/worth.ts), by fighting made-up battles against itself:
//
//   node --experimental-strip-types packages/seven-ages/scripts/train-combat.ts [rounds] [positions a round]
//
// Each round of learning solves the present round of many battles, both sides
// at their best mix, with what the net says of the positions after it, and
// then teaches the net the answers. The last rounds of a battle are decided by
// the rules alone, so what it knows grows backwards from the end. Writes
// src/ai/combat/learned.ts. A few minutes on four cores.
import { writeFileSync } from 'node:fs'
import { cpus } from 'node:os'
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads'
import { dice, madeUp } from '../src/ai/combat/field.ts'
import { worthOf, type Outcome } from '../src/ai/combat/model.ts'
import { solveRound, withRetreats } from '../src/ai/combat/solve.ts'
import { features, INPUTS, judged, type Net } from '../src/ai/combat/worth.ts'

const HIDDEN = 24
const ROW = INPUTS + 3

/** Positions and what they come to: per side the inputs, the chance to hold, the share lost, and how much it matters. */
function lessons(net: Net, seed: number, count: number): Float32Array {
  const random = dice(seed)
  const out = new Float32Array(2 * count * ROW)
  for (let n = 0; n < count; n++) {
    const { battle, at } = madeUp(random)
    const o: Outcome = withRetreats(battle, at, () => solveRound(battle, at, (b, p) => judged(net, b, p), [null, null], 60).outcome)
    const f = features(battle, at)
    for (const s of [0, 1] as const) {
      const row = (2 * n + s) * ROW
      out.set(f.subarray(s * INPUTS, (s + 1) * INPUTS), row)
      const has = worthOf(battle.sides[s], at.free[s]) + worthOf(battle.sides[s], at.set[s])
      out[row + INPUTS] = o[s]
      out[row + INPUTS + 1] = Math.min(1, o[2 + s] / has)
      out[row + INPUTS + 2] = has
    }
  }
  return out
}

if (!isMainThread) {
  const { net, seed, count } = workerData as { net: Net; seed: number; count: number }
  parentPort!.postMessage(lessons(net, seed, count))
} else {
  const [rounds, positions] = [Number(process.argv[2] ?? 12), Number(process.argv[3] ?? 40_000)]
  const threads = Math.max(1, cpus().length)
  const size = HIDDEN * (INPUTS + 1) + 2 * (HIDDEN + 1)
  const random = dice(1)
  const w = new Float64Array(size).map(() => (random() - 0.5) * 0.5)
  const [m, v] = [new Float64Array(size), new Float64Array(size)]
  let step = 0
  const learn = (data: Float32Array, epochs: number, rate: number): number => {
    const rows = data.length / ROW
    const g = new Float64Array(size)
    const h = new Float64Array(HIDDEN)
    const last = HIDDEN * (INPUTS + 1)
    let error = 0
    for (let e = 0; e < epochs; e++) {
      error = 0
      const speed = rate * (1 - (0.9 * e) / epochs)
      for (let b = 0; b + 64 <= rows; b += 64) {
        g.fill(0)
        for (let k = 0; k < 64; k++) {
          const r = Math.floor(random() * rows) * ROW
          for (let j = 0; j < HIDDEN; j++) {
            let t = w[j * (INPUTS + 1) + INPUTS]
            for (let i = 0; i < INPUTS; i++) t += w[j * (INPUTS + 1) + i] * data[r + i]
            h[j] = Math.tanh(t)
          }
          const back = new Float64Array(HIDDEN)
          for (const a of [0, 1]) {
            const at = last + a * (HIDDEN + 1)
            let t = w[at + HIDDEN]
            for (let j = 0; j < HIDDEN; j++) t += w[at + j] * h[j]
            const d = 1 / (1 + Math.exp(-t)) - data[r + INPUTS + a]
            error += d * d
            for (let j = 0; j < HIDDEN; j++) {
              g[at + j] += d * h[j]
              back[j] += d * w[at + j]
            }
            g[at + HIDDEN] += d
          }
          for (let j = 0; j < HIDDEN; j++) {
            const d = back[j] * (1 - h[j] * h[j])
            for (let i = 0; i < INPUTS; i++) g[j * (INPUTS + 1) + i] += d * data[r + i]
            g[j * (INPUTS + 1) + INPUTS] += d
          }
        }
        step++
        const [c1, c2] = [1 - 0.9 ** step, 1 - 0.999 ** step]
        for (let i = 0; i < size; i++) {
          const x = g[i] / 64
          m[i] = 0.9 * m[i] + 0.1 * x
          v[i] = 0.999 * v[i] + 0.001 * x * x
          w[i] -= (speed * (m[i] / c1)) / (Math.sqrt(v[i] / c2) + 1e-8)
        }
      }
    }
    return Math.sqrt(error / rows / 2)
  }
  const kept: Float32Array[] = []
  for (let round = 1; round <= rounds; round++) {
    const began = Date.now()
    const net: Net = { hidden: HIDDEN, weights: Array.from(w) }
    const parts = await Promise.all(Array.from({ length: threads }, (_, i) => new Promise<Float32Array>((done, fail) => {
      const x = new Worker(new URL(import.meta.url), { workerData: { net, seed: round * 1000 + i, count: Math.ceil(positions / threads) } })
      x.once('message', done)
      x.once('error', fail)
    })))
    const solved = Date.now()
    // From the fourth round on what was learned before still holds, so the last few rounds' lessons are taught together.
    kept.push(...parts)
    if (kept.length > (round > 4 ? 4 : 1) * threads) kept.splice(0, kept.length - (round > 4 ? 4 : 1) * threads)
    const data = new Float32Array(kept.reduce((n, x) => n + x.length, 0))
    kept.reduce((n, x) => (data.set(x, n), n + x.length), 0)
    const error = learn(data, round === rounds ? 16 : 6, round < rounds ? 0.004 : 0.003)
    console.log(`round ${round}: off by ${error.toFixed(4)}, ${Math.round((solved - began) / 1000)} s solving, ${Math.round((Date.now() - solved) / 1000)} s learning`)
    writeFileSync(new URL('../src/ai/combat/learned.ts', import.meta.url), `// Written by packages/seven-ages/scripts/train-combat.ts: don't edit by hand.\nimport type { Net } from './worth.ts'\n\nexport const LEARNED: Net = {\n  hidden: ${HIDDEN},\n  weights: [${Array.from(w, (x) => Number(x.toFixed(4))).join(', ')}],\n}\n`)
  }
}

