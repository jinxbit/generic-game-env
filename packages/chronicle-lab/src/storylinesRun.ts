// Running a storylines recipe: finds, picks and casts the threads, then tells
// them all at once (storylines.ts says what each step does, and why).
import { rmSync } from 'node:fs'
import { join } from 'node:path'
import { calendar, castHistories, castMarkdown, castStorylines, checkCast, pickStorylines, recalledOrders, storylineSlug, storylinesOf, witnessOfHinge, worldsMarkdown, worldThreads, type CastStoryline, type GameState, type NarrativeFeed, type RecalledOrder, type Storyline } from '@game-platform/seven-ages/lab'
import type { StoryEvent } from './game.ts'
import type { Recipe } from './recipe.ts'
import type { RunApi, RunSummary, StepRecord } from './run.ts'
import { json } from './storylines.ts'
import { readText, subfolders, writeText } from './store.ts'
import { effectiveOptions, type PassContext } from './transforms.ts'
import type { Writer } from './writers.ts'

/** How many threads a run tells, when its recipe doesn't say. */
export const STORYLINES_TOLD = 6

/** The threads a run tells: the engine's, unless threads.json was edited since the engine last wrote it (as resolvePlan does a plan). */
export function resolveThreads(state: GameState, dir: string, engine: CastStoryline[], all: Storyline[]): { cast: CastStoryline[]; edited: boolean } {
  const file = join(dir, 'threads.json')
  const engineFile = join(dir, 'threads.engine.json')
  const mine = readText(file)
  const last = readText(engineFile)
  const edited = mine !== null && last !== null && mine !== last
  const cast = edited ? checkCast(state, JSON.parse(mine)) : engine
  writeText(engineFile, json(engine))
  if (!edited) writeText(file, json(engine))
  writeText(join(dir, 'threads.md'), castMarkdown(state, cast, all))
  return { cast, edited }
}

export interface StorylineRunInput {
  dir: string
  recipe: Recipe
  writer: Writer
  api: RunApi
  /** run.ts's runPass, given so the two files don't import each other. */
  runPass: (recipe: Recipe, pdir: string, ctx: PassContext, writer: Writer, api: RunApi, log: (line: string) => void) => Promise<{ record: StepRecord; ended: 'waiting' | 'failed' | null; why?: string }>
  state: GameState
  feed: NarrativeFeed
  /** The export's own feed, orders taken back and all (game.ts recalledFeed), read only when asked for. */
  recalled: () => NarrativeFeed | null
  story: StoryEvent[]
  playerId: string
  /** Tell only the first this many threads (0: find and cast them, tell none). */
  maxSteps?: number
  log: (line: string) => void
}

/** Runs (or resumes) the storylines: finds and casts them, then tells every one at once. */
export async function runStorylines(o: StorylineRunInput): Promise<{ status: RunSummary['status']; passes: StepRecord[] }> {
  const { dir, recipe, state, feed, log } = o
  const options = effectiveOptions('storylineThread', recipe.steps.find((s) => s.use === 'storylineThread')?.options, o.api.stepOptions)
  const told = o.story.filter((s) => s.inSlice).map((s) => s.seq)
  const lastTurn = Math.max(1, ...o.story.map((s) => s.turn))
  const whole = told.length === o.story.length
  let recalled: RecalledOrder[] = []
  if (options.recalled && !options.worlds) {
    const played = o.recalled()
    if (played) recalled = recalledOrders(state, played)
    else log('The export\'s own log could not be read for orders taken back: told without them.')
  }
  const all = storylinesOf(state)
  const rolled = castStorylines(state, pickStorylines(all, typeof options.count === 'number' ? options.count : STORYLINES_TOLD, whole ? undefined : new Set(told)), recalled)
  const picked = options.worlds ? worldThreads(state, feed, options.scenes === true) : options.history ? castHistories(state, rolled) : rolled
  const { cast, edited } = resolveThreads(state, dir, picked, all)
  if (options.worlds) writeText(join(dir, 'histories.md'), worldsMarkdown(state, feed))
  const telling = cast.slice(0, o.maxSteps ?? Infinity)
  log(`Storylines: ${all.length} found, ${cast.length} picked${edited ? ' (your edited threads.json)' : ''}, ${telling.length} told at once${options.recalled ? `; ${recalled.length} orders taken back` : ''}.`)

  const spans = calendar(state.gameId, feed.records, lastTurn)
  const words = new Map(o.story.map((s) => [s.seq, s.text]))
  // Only a recipe that tells as the witnesses do needs their account of the thread's turn.
  const asWitness = recipe.steps.some((s) => s.use === 'threadWitness')
  const passes = telling.map((c) => {
    const pass = `4-formats/storyline/${storylineSlug(c)}`
    const last = c.beats.at(-1)!
    const entry = asWitness ? witnessOfHinge(state, c, o.story.map((s) => s.seq), lastTurn) : null
    const ctx: PassContext = { pass, turn: last.turn, through: last.seq, state, feed, playerId: o.playerId, request: { kind: 'format', system: '', prompt: '', context: {} } as unknown as PassContext['request'], rolls: [], events: c.beats.map((b) => b.seq), storyline: { cast: c, spans, told: words, entry }, ...(entry?.frameEvents ? { only: entry.frameEvents } : {}) }
    return { c, pass, ctx }
  })
  const ran = await Promise.all(passes.map((p) => o.runPass(recipe, join(dir, p.pass), p.ctx, o.writer, o.api, log)))
  let status: RunSummary['status'] = 'done'
  const out = ['# Storylines', '']
  for (const [k, { c, pass }] of passes.entries()) {
    const r = ran[k]
    // One story that waits or fails stops only itself; a failure shows over a wait.
    if (r.ended && status !== 'failed') status = r.ended
    const text = r.ended ? null : readText(join(dir, pass, r.record.chain!.at(-1)!.folder, 'parsed.json'))
    const kept = text ? (JSON.parse(text) as { title: string; text: string }) : null
    out.push(kept ? `## ${kept.title}` : `## Not written yet`, '', `_${c.gist} (turns ${c.beats[0].turn} to ${c.beats.at(-1)!.turn}, ${pass})_`, '', kept ? kept.text : `${r.why ?? ''}`, '')
    log(`${pass}: ${r.record.status}${kept ? `, "${kept.title}", ${r.record.format?.words} words` : ''}${r.record.metrics?.usd != null ? `, $${r.record.metrics.usd.toFixed(4)}` : ''}${r.ended === 'failed' ? `: ${r.why}` : ''}.`)
  }
  writeText(join(dir, 'storylines.md'), out.join('\n'))
  // Stories of threads a finished run no longer tells (another count, an edited list) are old: removed.
  if (status === 'done') for (const x of subfolders(join(dir, '4-formats', 'storyline'))) if (!passes.some((p) => p.pass.endsWith(`/${x}`))) rmSync(join(dir, '4-formats', 'storyline', x), { recursive: true, force: true })
  return { status, passes: ran.map((r) => r.record) }
}
