#!/usr/bin/env node
// The chronicle lab's command line: `npm run lab -- <command>` from the repo
// root. See packages/chronicle-lab/README.md.
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { compareRuns } from './compare.ts'
import { loadEnv, model, runsDir } from './env.ts'
import { hashOf, parseSlice } from './game.ts'
import { executeRun, summaryMarkdown } from './run.ts'
import { commit, findRun, forkRun, newRunId, readJson, rebuildIndex, runConfig, writeJson, writeText, type RunConfig } from './store.ts'
import { apiWriter, manualWriter, replayWriter, type Writer, type WriterName } from './writers.ts'

const HELP = `The chronicle lab: runs the 7 Ages chronicle pipeline from a game export, on your own machine.

  npm run lab -- run <export.json> [--label <name>] [--slice <slice>]... [--writer api|manual|replay] [--from <run>] [--steps <n>]
      Start a run: the engine story, then the annals turn by turn.
      --slice  empire:<id> | kind:<event kind> | turns:<a>-<b> | events:<n>,<n>   (several narrow together)
      --writer api (Claude through the API; needs ANTHROPIC_API_KEY), manual (default: write the brief, wait
               for a pasted reply.md), replay (reuse the replies of the run named by --from)
      --steps  stop after this many turns (0 = the engine story only)
  npm run lab -- resume <run> [--writer ...] [--from <run>]
      Continue a run: after pasting a reply, editing a reply.md, or adding a brief.override.md.
  npm run lab -- fork <run> [--label <name>]
      Copy a run to edit it; resume the copy to re-run what follows your edit.
  npm run lab -- compare <run A> <run B>
      Write the two runs side by side to <runs>/compares/.
  npm run lab -- list
      Every run, newest last.
  npm run lab -- mark <run> [--star] [--unstar] [--note <text>]

Runs are kept in ${'${CHRONICLE_RUNS_DIR}'} (default: chronicle-runs beside the repo). A run name can be any unique part of its id.`

function parse(argv: string[]): { args: string[]; opts: Map<string, string[]> } {
  const args: string[] = []
  const opts = new Map<string, string[]>()
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (!a.startsWith('--')) {
      args.push(a)
      continue
    }
    const key = a.slice(2)
    const value = argv[i + 1] !== undefined && !argv[i + 1].startsWith('--') ? argv[++i] : 'true'
    opts.set(key, [...(opts.get(key) ?? []), value])
  }
  return { args, opts }
}

function writerFor(name: WriterName, from: string | undefined, runs: string): Writer {
  if (name === 'api') return apiWriter()
  if (name === 'replay') {
    if (!from) throw new Error('The replay writer needs --from <run>.')
    return replayWriter(join(runs, findRun(runs, from)))
  }
  return manualWriter()
}

async function main(): Promise<void> {
  loadEnv()
  const { args, opts } = parse(process.argv.slice(2))
  const one = (k: string) => opts.get(k)?.at(-1)
  const runs = runsDir()
  const [command, ...rest] = args
  if (!command || command === 'help' || opts.has('help')) {
    console.log(HELP)
    return
  }
  if (command === 'run') {
    const file = rest[0]
    if (!file || !existsSync(file)) throw new Error('run needs a game export file (from "Copy game export").')
    const text = readFileSync(file, 'utf8')
    const slices = opts.get('slice') ?? []
    slices.forEach(parseSlice)
    const writer = (one('writer') ?? 'manual') as WriterName
    const label = one('label') ?? (slices.length ? slices.join(' ') : 'whole game')
    const id = newRunId(runs, label)
    const steps = one('steps')
    const from = one('from')
    const config: RunConfig = { id, label, createdAt: new Date().toISOString(), gameFile: resolve(file), gameHash: hashOf(text), slices, writer: { name: writer, ...(from ? { from: findRun(runs, from) } : {}) }, model: model(), ...(steps !== undefined ? { maxSteps: Number(steps) } : {}), commit: commit() }
    writeJson(join(runs, id, 'run.json'), config)
    writeText(join(runs, id, '0-game', 'game.json'), text)
    console.log(`Run ${id} in ${runs}`)
    await report(runs, id, writerFor(writer, from, runs))
    return
  }
  if (command === 'resume') {
    const id = findRun(runs, rest[0] ?? '')
    const c = runConfig(runs, id)
    const name = (one('writer') ?? c.writer.name) as WriterName
    await report(runs, id, writerFor(name, one('from') ?? c.writer.from, runs))
    return
  }
  if (command === 'fork') {
    const id = findRun(runs, rest[0] ?? '')
    const child = forkRun(runs, id, one('label') ?? `${runConfig(runs, id).label} (fork)`)
    rebuildIndex(runs)
    console.log(`Forked ${id} as ${child}.\nEdit any reply.md (or add a brief.override.md) under ${join(runs, child)}, then: npm run lab -- resume ${child}`)
    return
  }
  if (command === 'compare') {
    const [a, b] = rest.map((r) => findRun(runs, r))
    if (!a || !b) throw new Error('compare needs two runs.')
    console.log(`Written ${compareRuns(runs, a, b).file}`)
    return
  }
  if (command === 'list') {
    const lines = rebuildIndex(runs)
    if (!lines.length) console.log(`No runs yet in ${runs}.`)
    for (const l of lines) console.log(`${l.starred ? '★' : ' '} ${l.id}  ${l.status}  ${l.slices.join(' ') || 'whole game'}  ${l.writer}  ${l.entries} entries  ${l.usd == null ? '' : `$${l.usd.toFixed(4)}`}  ${l.problems} problems${l.note ? `  — ${l.note}` : ''}`)
    return
  }
  if (command === 'mark') {
    const id = findRun(runs, rest[0] ?? '')
    const file = join(runs, id, 'marks.json')
    const marks = readJson<{ starred?: boolean; note?: string }>(file) ?? {}
    if (opts.has('star')) marks.starred = true
    if (opts.has('unstar')) delete marks.starred
    if (one('note') !== undefined) marks.note = one('note')
    writeJson(file, marks)
    rebuildIndex(runs)
    console.log(`Marked ${id}.`)
    return
  }
  throw new Error(`Unknown command "${command}". Try: npm run lab -- help`)
}

async function report(runs: string, id: string, writer: Writer): Promise<void> {
  const summary = await executeRun(runs, id, writer)
  rebuildIndex(runs)
  console.log('')
  console.log(summaryMarkdown(runConfig(runs, id).label, summary))
  console.log(`Summary: ${join(runs, id, 'summary.md')}`)
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error))
  process.exit(1)
})
