#!/usr/bin/env node
// Builds the speed test page: `node packages/chronicle-lab/browser/build.mjs <folder>` writes index.html, worker.js
// and games.json there (see the README, "The speed test in a browser").
//
// games.json says how each test game goes on this computer: its result, and how much of its time has passed after
// each move. By that the page counts parts of games, so one minute is enough on any device.
import { copyFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'
import { playGame } from '../src/training/play.ts'

const here = dirname(fileURLToPath(import.meta.url))
const out = resolve(process.argv[2] ?? 'speed-page')

await build({
  configFile: false,
  logLevel: 'warn',
  root: here,
  resolve: { alias: { 'node:zlib': join(here, 'zlib.ts') } },
  build: {
    outDir: out,
    emptyOutDir: false,
    minify: false,
    target: 'es2022',
    lib: { entry: join(here, 'worker.ts'), formats: ['iife'], name: 'speed', fileName: () => 'worker.js' },
  },
})

const games = []
for (const seed of [7000, 7001, 7002]) {
  const times = []
  const began = performance.now()
  const g = playGame({ n: 0, seed, turns: 14, cut: 8, options: { totalHistory: true, maxEmpires: 3 }, seats: Array.from({ length: 5 }, () => ({})) }, () => times.push(performance.now() - began))
  const seconds = times.at(-1) / 1000
  games.push({ seed, seconds: Math.round(seconds * 100) / 100, check: `${g.glory.join('-')}/${g.moves}`, share: times.map((t) => Math.round((t / times.at(-1)) * 1e4) / 1e4) })
}
writeFileSync(join(out, 'games.json'), JSON.stringify(games))
copyFileSync(join(here, 'index.html'), join(out, 'index.html'))
console.log(games.map((g) => `${g.seed}: ${g.check}, ${g.seconds} s`).join('\n'))
