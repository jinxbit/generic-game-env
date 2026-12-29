#!/usr/bin/env node
// Builds the program of a round for the page: `node build-round.mjs <checkout of the code to play> <out folder>` writes
// round-<commit>.js, and in programs-<commit>/ the documents that give it to an open page through its database (each file
// is `programs/<its name>`; write the pieces first, the one named <commit> last). The checkout needs its own `npm ci`. Nothing in it is changed: the moves are followed by putting
// round-moves.ts between its playGame and its computer player.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'

const here = dirname(fileURLToPath(import.meta.url))
const [code, out] = process.argv.slice(2).map((p) => resolve(p))
const play = join(code, 'packages/chronicle-lab/src/training/play.ts')
const commit = execFileSync('git', ['-C', code, 'rev-parse', '--short=8', 'HEAD'], { encoding: 'utf8' }).trim()
if (execFileSync('git', ['-C', code, 'status', '--porcelain', '--', 'packages'], { encoding: 'utf8' }).trim()) throw new Error('The checkout has changes of its own: the commit would not say what is played.')

const tree = {
  name: 'tree',
  enforce: 'pre',
  resolveId(source, importer) {
    if (source === 'tree:play') return play
    if (source === 'tree:moves') return join(here, 'round-moves.ts')
    if (source === 'node:zlib') return join(here, 'round-zlib.ts')
    if (source === '@game-platform/seven-ages/training' && importer === play) return join(here, 'round-moves.ts')
    if (source.startsWith('@game-platform/') && importer?.startsWith(here)) return this.resolve(source, play, { skipSelf: true })
  },
}
await build({
  configFile: false,
  logLevel: 'warn',
  root: code,
  plugins: [tree],
  build: { outDir: out, emptyOutDir: false, copyPublicDir: false, minify: false, target: 'es2022', lib: { entry: join(here, 'round-worker.ts'), formats: ['iife'], name: 'round', fileName: () => `round-${commit}.js` } },
})

const program = readFileSync(join(out, `round-${commit}.js`))
const pieces = gzipSync(program, { level: 9 }).toString('base64').match(/.{1,200000}/g)
const folder = join(out, `programs-${commit}`)
mkdirSync(folder, { recursive: true })
pieces.forEach((data, i) => writeFileSync(join(folder, `${commit}-${i}.json`), JSON.stringify({ data })))
writeFileSync(join(folder, `${commit}.json`), JSON.stringify({ pieces: pieces.length, sha256: createHash('sha256').update(program).digest('hex') }))
console.log(`round-${commit}.js, ${pieces.length} pieces`)
