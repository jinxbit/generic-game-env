// Writing the annals (Lior, 11 Dec 2026: next missing action, next missing
// turn, all missing): the chronicle lab's Translate, Scope,
// Frame, Tell, in the game. One period at a time, one empire action at a
// time, in order, each waiting for the last to be kept, since the next
// Frame reads the annals and ledger (grudges included) the last Tell kept:
// - Translate and Scope are the engine's (chronicleFrame.ts): the period's
//   untold events, split into empire actions, each grouped by opponent;
// - Frame: Claude, belief, desire, intention (a `frame` request, only shown),
//   checked here, where the narrative feed the check needs already is (the
//   server can't afford to build it), and asked once more when it fails;
// - Tell: the annals brief of the action's events with the frame under each
//   (an `annals` request with `only` and `told`), kept by the server as a
//   move, after its own checks (chronicleAI.ts keep: a strength ratio, a
//   sickness, the dead left nowhere, a person long past their time, a grudge
//   left unwritten).
// The view asks; it waits for each kept telling to reach its state before
// the next action. A move or an undo meanwhile only means the next step reads
// the new state; stopping leaves what was kept, and pressing again goes on
// from there.

import type { ChronicleAIResponse } from '@game-platform/sdk'
import { annalsEnd, annalsThrough, UNTOLD_KINDS } from '../../chronicleAnnals.ts'
import { annalsRequest } from '../../chronicleAI.ts'
import { empireActions, frameBrief, frameFixRequest, FRAME_SYSTEM, lensesOf, parseFrameReply, withFrame } from '../../chronicleFrame.ts'
import type { GameState } from '../../rules.ts'
import { cachedFeed } from '../chronicleFeedCache.ts'
import type { AskClaude } from './autoChapter.ts'

/** One step of a period: an empire action's untold events (or several actions', when their events interleave). */
export interface PeriodPass {
  turn: number
  actor: string | null
  only: number[]
}

/**
 * The passes of the next untold period, in order. The annals keep a stretch
 * that starts where they stopped, so a pass whose events reach back before
 * the end of the one before it joins that one (told together; only the
 * first action is framed).
 */
export function periodPasses(state: GameState): PeriodPass[] {
  const end = annalsEnd(state)
  if (end === null) return []
  const from = annalsThrough(state)
  const turn = state.game.chronicle.find((e) => e.seq === end)!.turn
  const told = state.game.chronicle.filter((e) => e.turn === turn && e.text && !UNTOLD_KINDS.has(e.kind))
  const out: PeriodPass[] = []
  for (const a of empireActions(told)) {
    const only = a.events.filter((s) => s > from && s <= end)
    if (!only.length) continue
    const last = out.at(-1)
    if (last && Math.min(...only) < Math.max(...last.only)) last.only = [...last.only, ...only].sort((x, y) => x - y)
    else out.push({ turn, actor: a.actor, only })
  }
  return out
}

export type PeriodProgress = { turn: number; step: number; of: number; actor: string | null; doing: 'framing' | 'telling' }

/** The state as the view now holds it. */
type Current = () => GameState

/** Wait until the view's state has annals through `through` (the kept telling, pushed like a move), or give up. */
async function arrived(current: Current, through: number, ms = 60_000): Promise<GameState | null> {
  const until = Date.now() + ms
  for (;;) {
    const s = current()
    if (annalsThrough(s) >= through) return s
    if (Date.now() > until) return null
    await new Promise((r) => setTimeout(r, 400))
  }
}

/**
 * Frame and tell one pass. Returns the server's answer for the telling, or
 * an error (the frame could not be read, or the telling was not kept).
 */
export async function framedPass(state: GameState, pass: PeriodPass, askClaude: AskClaude): Promise<ChronicleAIResponse> {
  const feed = cachedFeed(state)
  const tell = annalsRequest(state, { feed, only: pass.only })
  if (!tell) return { ok: false, error: 'Nothing in this action to tell.' }
  const o = { only: pass.only, feed, lenses: lensesOf(tell.prompt) }
  const brief = frameBrief(state, o)
  let prompt = tell.prompt
  if (brief && pass.actor) {
    const ask = (p: string) => askClaude({ kind: 'frame', system: FRAME_SYSTEM, prompt: p, effort: 'medium', maxTokens: 16000 })
    let reply = await ask(brief.prompt)
    if (!reply.ok) return reply
    let parsed = parseFrameReply(reply.text, state, o)
    const fix = frameFixRequest(parsed)
    if (fix) {
      // Once more, with its own reply and what to fix (the instructions stay cached).
      reply = await ask(`${brief.prompt}\n\n# Your earlier reply\n\n${reply.text}\n\n${fix}`)
      if (!reply.ok) return reply
      parsed = parseFrameReply(reply.text, state, o)
      if (parsed.errors.length) return { ok: false, error: `The frame can't be used: ${parsed.errors.join(' ')}` }
    }
    prompt = withFrame(tell.prompt, state, parsed)
  }
  return askClaude({ ...tell, prompt, context: { ...(tell.context as object), only: pass.only, told: true }, background: false })
}

/** How far a click writes: the next untold action, the rest of its period, or everything untold. */
export type WriteScope = 'action' | 'turn' | 'all'

/**
 * Write the untold annals, action by action, as far as `scope` says.
 * `onProgress` hears each step (`of`: the actions left in its period);
 * `stopped` is read between steps. Resolves when done, stopped, or a step
 * fails (with its error).
 */
export async function writeAnnals(current: Current, askClaude: AskClaude, scope: WriteScope, onProgress: (p: PeriodProgress) => void, stopped: () => boolean): Promise<{ ok: true; steps: number } | { ok: false; error: string }> {
  let state = current()
  const first = periodPasses(state)[0]
  if (!first) return { ok: true, steps: 0 }
  let steps = 0
  let inTurn = 0
  let turn = first.turn
  for (;;) {
    if (stopped()) return { ok: true, steps }
    const passes = periodPasses(state)
    const pass = passes[0]
    if (!pass) return { ok: true, steps }
    if (pass.turn !== turn) {
      if (scope !== 'all') return { ok: true, steps }
      turn = pass.turn
      inTurn = 0
    }
    onProgress({ turn, step: inTurn + 1, of: inTurn + passes.length, actor: pass.actor, doing: pass.actor ? 'framing' : 'telling' })
    const r = await framedPass(state, pass, askClaude)
    if (!r.ok) return { ok: false, error: r.error }
    if (!r.stored) return { ok: false, error: r.note ?? 'The annals were written but not kept.' }
    steps++
    inTurn++
    const next = await arrived(current, Math.max(...pass.only))
    if (!next) return { ok: false, error: 'The kept annals did not reach this page. Reload it and press again to go on.' }
    state = next
    if (scope === 'action') return { ok: true, steps }
  }
}

/** Write the next untold period (writeAnnals for one turn). */
export function writePeriod(current: Current, askClaude: AskClaude, onProgress: (p: PeriodProgress) => void, stopped: () => boolean) {
  return writeAnnals(current, askClaude, 'turn', onProgress, stopped)
}
