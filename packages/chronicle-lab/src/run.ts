// Running a run: stage 0 and 1 (game.ts), then stage 2, the base annals, one
// step per turn, exactly as the game writes them (annalsRequest builds the
// brief, annalsAction parses and checks the reply, the CHRONICLE_ANNALS
// action keeps it through the game's own reducer).
//
// A run can always be resumed, and resuming is how edits re-run what
// follows them. Each step remembers the hash of the brief it sent and of the
// reply it kept:
// - same brief, reply.md present: the reply is reused ("cached", or "edited"
//   when reply.md was changed by hand, or "pasted" for a manual reply);
// - the brief changed (an earlier step was edited, the code changed, or a
//   brief.override.md was added): the old reply is stale and the writer is
//   asked again.
// Edit a step's reply.md, resume, and only that step and the ones after it
// change. A run stops at the first step that waits for a pasted reply or
// can't be kept.
import { existsSync, readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { applyAction } from '@game-platform/sdk'
import { ANNALS_GUIDE_VERSION, annalsAction, recordRolls, annalsFixRequest, annalsLedger, annalsRequest, annalsThrough, gameWords, type AnnalEntry, type GameAction, type GameState, type ParsedAnnals } from '@game-platform/seven-ages/lab'
import { hashOf, parseSlice, prepare, sliceLabel, storyMarkdown } from './game.ts'
import { duplicateLines, ledgerNames, repeated6gramPct, wordCount, type CallMetrics } from './metrics.ts'
import { listRuns, readJson, readText, runConfig, writeJson, writeText } from './store.ts'
import { addMetrics, type Writer } from './writers.ts'

export type StepStatus = 'new' | 'cached' | 'edited' | 'pasted' | 'waiting' | 'failed'

export interface StepChecks {
  errors: string[]
  problems: string[]
  entries: number
  words: number
  wordsPerEntry: number
  eventsInStep: number
  eventsTold: number
  missingEvents: number[]
  gameWords: { id: string; words: string[] }[]
  repeated6gramPct: number
  duplicateLines: number
  newNames: string[]
  /** Contests whose ledger line names another lens than the engine's sheet gave (older runs lack this). */
  lensMismatches?: string[]
}

export interface StepRecord {
  step: string
  turn: number
  through: number
  status: StepStatus
  briefHash: string
  replyHash?: string
  briefTokens: number
  metrics: CallMetrics | null
  checks: StepChecks | null
  why?: string
  at: string
}

export interface RunSummary {
  id: string
  status: 'done' | 'waiting' | 'failed'
  guide: string
  slice: string
  steps: StepRecord[]
  totals: { steps: number; entries: number; usd: number | null; seconds: number | null; input: number; output: number; errors: number; problems: number; gameWords: number; estimated: boolean }
  names: string[]
  reusedNames: { name: string; runs: string[] }[]
}

const pad = (n: number) => String(n).padStart(2, '0')

function entryMarkdown(e: AnnalEntry): string {
  const head = [e.id, `turn ${e.turn}`, e.year, e.place].filter(Boolean).join(' · ')
  const meta = [`events ${e.events.map((n) => `#${n}`).join(', ')}`, e.knownTo?.length ? `known to ${e.knownTo.join(', ')}` : '', e.followsFrom?.length ? `follows from ${e.followsFrom.join(', ')}` : '', e.serves?.length ? `serves ${e.serves.join(', ')}` : ''].filter(Boolean).join(' · ')
  return `### ${head}\n\n${e.text}\n\n_${meta}_\n`
}

/** The lines of one ledger section (`### <title>`). */
function ledgerSection(ledger: string, title: string): string[] {
  const out: string[] = []
  let inside = false
  for (const line of ledger.split('\n')) {
    if (line.startsWith('### ')) inside = line.slice(4).trim() === title
    else if (inside && line.startsWith('- ')) out.push(line)
  }
  return out
}

/**
 * The ledger's new Contests lines against the engine's contest sheets: the
 * lens is the engine's roll and binding, so a line that names another one
 * ("lens: battle" where the sheet said war) is flagged.
 */
export function lensMismatches(prompt: string, entries: { id: string; events: number[] }[], ledgerBefore: string, ledgerAfter: string): string[] {
  const engine = new Map([...prompt.matchAll(/\(event #(\d+)\), lens: ([^\n]+)/g)].map((m) => [Number(m[1]), m[2].trim().toLowerCase()]))
  const before = new Set(ledgerSection(ledgerBefore, 'Contests'))
  const out: string[] = []
  for (const line of ledgerSection(ledgerAfter, 'Contests')) {
    if (before.has(line)) continue
    const id = /`(annal:\d+)`/.exec(line)?.[1]
    const said = /lens:\s*([^;]+)/.exec(line)?.[1]?.trim().toLowerCase()
    const entry = entries.find((e) => e.id === id)
    const lens = entry?.events.map((n) => engine.get(n)).find(Boolean)
    if (!id || !said || !lens) continue
    const fits = said === lens || lens.split(' or ').includes(said) || said.includes(lens)
    if (!fits) out.push(`${id}: the ledger says lens "${said}", the engine's sheet gave "${lens}"`)
  }
  return out
}

function checksOf(parsed: ParsedAnnals, stepEvents: number[], ledgerBefore: string, ledgerAfter: string, prompt = ''): StepChecks {
  const entries = parsed.entries
  const text = entries.map((e) => e.text).join('\n')
  const told = new Set(entries.flatMap((e) => e.events))
  const before = new Set(ledgerNames(ledgerBefore))
  const words = wordCount(text)
  return {
    errors: parsed.errors,
    problems: parsed.problems,
    entries: entries.length,
    words,
    wordsPerEntry: entries.length ? Math.round(words / entries.length) : 0,
    eventsInStep: stepEvents.length,
    eventsTold: stepEvents.filter((n) => told.has(n)).length,
    missingEvents: stepEvents.filter((n) => !told.has(n)),
    gameWords: entries.map((e) => ({ id: e.id, words: gameWords(e.text) })).filter((x) => x.words.length),
    repeated6gramPct: repeated6gramPct(text),
    duplicateLines: duplicateLines(text),
    newNames: ledgerNames(ledgerAfter).filter((n) => !before.has(n)),
    lensMismatches: lensMismatches(prompt, entries, ledgerBefore, ledgerAfter),
  }
}

function resultMarkdown(step: string, parsed: ParsedAnnals, checks: StepChecks): string {
  const out = [`# ${step}`, '']
  if (checks.errors.length) out.push('**Errors (not kept):**', ...checks.errors.map((e) => `- ${e}`), '')
  if (checks.problems.length) out.push('**Problems (kept anyway):**', ...checks.problems.map((e) => `- ${e}`), '')
  if (checks.gameWords.length) out.push('**Game words:**', ...checks.gameWords.map((g) => `- ${g.id}: ${g.words.join(', ')}`), '')
  if (checks.missingEvents.length) out.push(`**Events not told:** ${checks.missingEvents.map((n) => `#${n}`).join(', ')}`, '')
  if (checks.newNames.length) out.push(`**New names:** ${checks.newNames.join(', ')}`, '')
  if (checks.lensMismatches?.length) out.push('**Lens not the engine\'s:**', ...checks.lensMismatches.map((l) => `- ${l}`), '')
  out.push(...parsed.entries.map(entryMarkdown))
  return out.join('\n')
}

/** Steps' folders under 2-annals, by name. */
function stepFolders(dir: string): string[] {
  const root = join(dir, '2-annals')
  return existsSync(root) ? readdirSync(root).filter((n) => n.startsWith('turn-')).sort() : []
}

/** Runs (or resumes) a run with `writer`. */
export async function executeRun(runs: string, id: string, writer: Writer, log: (line: string) => void = console.log): Promise<RunSummary> {
  const dir = join(runs, id)
  const config = runConfig(runs, id)
  const exportText = readText(join(dir, '0-game', 'game.json'))
  if (exportText === null) throw new Error(`The run ${id} has no 0-game/game.json.`)
  const slices = config.slices.map(parseSlice)
  log(`Stage 1: replaying the game for the engine story (${sliceLabel(slices)})…`)
  const prepared = prepare(exportText, slices)
  const { feed, slice } = prepared
  writeJson(join(dir, '0-game', 'slice.json'), { slices: config.slices, events: slice })
  writeText(join(dir, '1-story', 'events.jsonl'), prepared.story.map((e) => JSON.stringify(e)).join('\n') + '\n')
  writeText(join(dir, '0-game', 'record.md'), storyMarkdown(prepared.story, sliceLabel(slices), true))
  writeText(join(dir, '1-story', 'events.md'), storyMarkdown(prepared.story, sliceLabel(slices)))

  let state = prepared.state
  const playerId = state.players[0].id
  const steps: StepRecord[] = []
  const visited = new Set<string>()
  let status: RunSummary['status'] = 'done'
  const sliceTurns = slice ? [...new Set(state.game.chronicle.filter((e) => slice.includes(e.seq)).map((e) => e.turn))].sort((a, b) => a - b) : null

  for (let i = 0; config.maxSteps === undefined || i < config.maxSteps; i++) {
    const only = sliceTurns ? (i < sliceTurns.length ? slice!.filter((seq) => state.game.chronicle.find((e) => e.seq === seq)!.turn === sliceTurns[i]) : null) : undefined
    if (only === null) break
    // The brief, with every seeded roll that put words in it (rolls.json: what was chosen, from what).
    const { result: request, rolls } = recordRolls(() => annalsRequest(state, { feed, ...(only ? { only } : {}) }))
    if (!request) break
    const through = (request.context as { through: number }).through
    const turn = state.game.chronicle.find((e) => e.seq === through)!.turn
    const step = `2-annals/turn-${pad(turn)}`
    const sdir = join(dir, step)
    visited.add(`turn-${pad(turn)}`)
    const from = annalsThrough(state)
    const stepEvents = (only ?? state.game.chronicle.filter((e) => e.seq > from && e.seq <= through).map((e) => e.seq)).filter((seq) => prepared.story.some((s) => s.seq === seq))
    const prompt = readText(join(sdir, 'brief.override.md')) ?? request.prompt
    writeText(join(sdir, 'system.md'), request.system)
    writeText(join(sdir, 'brief.md'), request.prompt)
    writeJson(join(sdir, 'rolls.json'), [...new Map(rolls.map((r) => [`${r.seed}|${r.chosen}`, r])).values()])
    const briefHash = hashOf(request.system + '\n' + prompt)
    const briefTokens = Math.round((request.system.length + prompt.length) / 4)
    const prev = readJson<StepRecord>(join(sdir, 'step.json'))
    let reply = readText(join(sdir, 'reply.md'))
    let metrics: CallMetrics | null = null
    let stepStatus: StepStatus
    let fix: ((message: string) => Promise<{ reply: string; metrics: CallMetrics }>) | undefined
    const record = (r: Omit<StepRecord, 'step' | 'turn' | 'through' | 'briefHash' | 'briefTokens' | 'at'>): StepRecord => {
      const full: StepRecord = { step, turn, through, briefHash, briefTokens, at: new Date().toISOString(), ...r }
      writeJson(join(sdir, 'step.json'), full)
      steps.push(full)
      return full
    }

    if (reply !== null && prev?.briefHash === briefHash) {
      const fixed = readText(join(sdir, 'reply.fixed.md'))
      if (fixed !== null) reply = fixed
      stepStatus = !prev.replyHash ? 'pasted' : hashOf(reply) === prev.replyHash ? 'cached' : 'edited'
      metrics = stepStatus === 'pasted' || !prev.metrics ? { model: config.model, effort: request.effort ?? 'medium', input: briefTokens, output: Math.round(reply.length / 4), cacheRead: 0, cacheWrite: 0, usd: null, ms: null, firstTokenMs: null, fixRounds: 0, estimated: true } : prev.metrics
    } else {
      for (const f of ['reply.md', 'reply.fixed.md', 'fix.md', 'parsed.json', 'result.md', 'checks.json', 'metrics.json']) rmSync(join(sdir, f), { force: true })
      log(`Turn ${turn}: asking the ${writer.name} writer (${briefTokens.toLocaleString('en')} tokens in the brief)…`)
      const answer = await writer.write({ system: request.system, prompt, effort: request.effort ?? 'medium', maxTokens: request.maxTokens ?? 32000, model: config.model }, step)
      if (answer.kind === 'waiting') {
        record({ status: 'waiting', metrics: null, checks: null, why: answer.why })
        log(`Turn ${turn}: waiting. The brief is ${join(sdir, 'brief.md')} (system prompt: system.md). ${answer.why}`)
        status = 'waiting'
        break
      }
      reply = answer.reply
      metrics = answer.metrics
      fix = answer.fix
      stepStatus = 'new'
      writeText(join(sdir, 'reply.md'), reply)
    }

    const ledgerBefore = annalsLedger(state)
    let kept = annalsAction(reply, state, through, playerId, feed, false, only)
    if (!kept.ok && fix) {
      const message = annalsFixRequest(kept.parsed)
      writeText(join(sdir, 'fix.md'), message)
      log(`Turn ${turn}: the reply can't be kept (${kept.error}); asking for a fix…`)
      const again = await fix(message)
      writeText(join(sdir, 'reply.fixed.md'), again.reply)
      metrics = addMetrics(metrics!, again.metrics)
      reply = again.reply
      kept = annalsAction(reply, state, through, playerId, feed, false, only)
    }
    writeJson(join(sdir, 'metrics.json'), metrics)
    const replyHash = hashOf(readText(join(sdir, 'reply.md')) ?? reply)
    if (!kept.ok) {
      const checks = checksOf(kept.parsed, stepEvents, ledgerBefore, ledgerBefore, prompt)
      writeJson(join(sdir, 'checks.json'), checks)
      writeText(join(sdir, 'result.md'), resultMarkdown(step, kept.parsed, checks))
      record({ status: 'failed', replyHash, metrics, checks, why: kept.error })
      log(`Turn ${turn}: failed: ${kept.error} Edit ${join(sdir, 'reply.md')} and resume.`)
      status = 'failed'
      break
    }
    const applied = applyAction(state, kept.action as GameAction)
    if (!applied.ok) {
      record({ status: 'failed', replyHash, metrics, checks: null, why: applied.error })
      log(`Turn ${turn}: the game refused the annals: ${applied.error}`)
      status = 'failed'
      break
    }
    state = applied.state as GameState
    const checks = checksOf(kept.parsed, stepEvents, ledgerBefore, annalsLedger(state), prompt)
    writeJson(join(sdir, 'parsed.json'), { entries: kept.parsed.entries, ledger: kept.parsed.ledger })
    writeJson(join(sdir, 'checks.json'), checks)
    writeText(join(sdir, 'result.md'), resultMarkdown(step, kept.parsed, checks))
    record({ status: stepStatus, replyHash, metrics, checks })
    log(`Turn ${turn}: ${stepStatus}, ${checks.entries} entries${metrics?.usd != null ? `, $${metrics.usd.toFixed(4)}` : ''}${checks.problems.length ? `, ${checks.problems.length} problems` : ''}.`)
  }

  // Steps a finished run no longer has (a slice or the code changed) are old: removed.
  if (status === 'done') for (const f of stepFolders(dir)) if (!visited.has(f)) rmSync(join(dir, '2-annals', f), { recursive: true, force: true })
  writeText(join(dir, 'annals.md'), `# Annals\n\n${(state.game.annals ?? []).map(entryMarkdown).join('\n')}`)
  writeText(join(dir, 'ledger.md'), annalsLedger(state))
  const summary = summarize(runs, id, status, sliceLabel(slices), steps, state)
  writeJson(join(dir, 'summary.json'), summary)
  writeText(join(dir, 'summary.md'), summaryMarkdown(config.label, summary))
  return summary
}

function summarize(runs: string, id: string, status: RunSummary['status'], slice: string, steps: StepRecord[], state: GameState): RunSummary {
  const kept = steps.filter((s) => s.checks)
  const money = kept.map((s) => s.metrics?.usd ?? null)
  const secs = kept.map((s) => s.metrics?.ms ?? null)
  const names = ledgerNames(annalsLedger(state))
  const config = runConfig(runs, id)
  const others = new Map<string, string[]>()
  for (const other of listRuns(runs)) {
    if (other === id || runConfig(runs, other).gameHash !== config.gameHash) continue
    for (const n of readJson<RunSummary>(join(runs, other, 'summary.json'))?.names ?? []) others.set(n, [...(others.get(n) ?? []), other])
  }
  return {
    id,
    status,
    guide: ANNALS_GUIDE_VERSION,
    slice,
    steps,
    totals: {
      steps: kept.length,
      entries: kept.reduce((t, s) => t + (s.checks?.entries ?? 0), 0),
      usd: money.length && money.every((m) => m !== null) ? Math.round(money.reduce((t, m) => t! + m!, 0)! * 10000) / 10000 : null,
      seconds: secs.length && secs.every((m) => m !== null) ? Math.round(secs.reduce((t, m) => t! + m!, 0)! / 1000) : null,
      input: kept.reduce((t, s) => t + (s.metrics?.input ?? 0) + (s.metrics?.cacheRead ?? 0) + (s.metrics?.cacheWrite ?? 0), 0),
      output: kept.reduce((t, s) => t + (s.metrics?.output ?? 0), 0),
      errors: steps.reduce((t, s) => t + (s.checks?.errors.length ?? 0), 0),
      problems: kept.reduce((t, s) => t + (s.checks?.problems.length ?? 0), 0),
      gameWords: kept.reduce((t, s) => t + (s.checks?.gameWords.length ?? 0), 0),
      estimated: kept.some((s) => s.metrics?.estimated),
    },
    names,
    reusedNames: names.filter((n) => others.has(n)).map((n) => ({ name: n, runs: others.get(n)! })),
  }
}

const money = (n: number | null | undefined) => (n == null ? '–' : `$${n.toFixed(4)}`)
const num = (n: number | null | undefined) => (n == null ? '–' : n.toLocaleString('en'))

export function summaryMarkdown(label: string, s: RunSummary): string {
  const t = s.totals
  const out = [`# ${label}`, '', `Run \`${s.id}\` · ${s.status} · slice: ${s.slice} · annals guide ${s.guide}`, '']
  out.push(`**Totals:** ${t.steps} steps, ${t.entries} entries, ${money(t.usd)}, ${t.seconds ?? '–'} s, ${num(t.input)} tokens in, ${num(t.output)} out${t.estimated ? ' (some counted from pasted text)' : ''}; ${t.errors} errors, ${t.problems} problems, ${t.gameWords} entries with game words.`, '')
  out.push('| Step | Status | Entries | Events told | Brief tokens | In | Out | Cost | Seconds | Words/entry | Repeated 6-grams | Problems | Game words | New names |', '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |')
  for (const st of s.steps) {
    const c = st.checks
    const m = st.metrics
    out.push(`| ${st.step} | ${st.status} | ${c?.entries ?? '–'} | ${c ? `${c.eventsTold}/${c.eventsInStep}` : '–'} | ${num(st.briefTokens)} | ${num(m ? m.input + m.cacheRead + m.cacheWrite : null)}${m?.estimated ? '~' : ''} | ${num(m?.output)}${m?.estimated ? '~' : ''} | ${money(m?.usd)} | ${m?.ms != null ? Math.round(m.ms / 1000) : '–'} | ${c?.wordsPerEntry ?? '–'} | ${c ? `${c.repeated6gramPct}%` : '–'} | ${c ? c.problems.length + c.errors.length : '–'} | ${c?.gameWords.length ?? '–'} | ${c?.newNames.length ?? '–'} |`)
  }
  const waiting = s.steps.find((st) => st.status === 'waiting' || st.status === 'failed')
  if (waiting) out.push('', `**${waiting.status === 'waiting' ? 'Waiting' : 'Failed'} at ${waiting.step}:** ${waiting.why ?? ''}`)
  if (s.reusedNames.length) out.push('', `**Names also minted in earlier runs of this game:** ${s.reusedNames.map((n) => `${n.name} (${n.runs.length})`).join(', ')}`)
  out.push('', '`~` = counted from the text (a pasted reply), not reported by the API.', '')
  return out.join('\n')
}

