// "Tell it as one story": one entity's scenes, scattered over many chapters,
// re-woven by Claude into a single account. The follow page copies a brief
// (`retellingBrief`), the player pastes Claude's Markdown reply back, and the
// CHRONICLE_RETELLING action keeps it (GameData.chronicleRetellings) — the
// rules only store it, they never read it.
//
// A retelling records the scenes it was written from (`coversSegments`), so
// the page can tell when it is out of date: the entity has scenes it doesn't
// cover (`retellingStatus`). Then the brief for an update sends the previous
// retelling and only those new scenes, not the whole story again.
//
// Pure, no I/O: part of the rules graph through nothing (only views and
// tests import it), but kept server-safe like the rest of the chronicle.

import { parseEntityId } from './chronicleEntities.ts'
import type { NarrativeFeed } from './chronicleFeed.ts'
import { CHRONICLE_GUIDE } from './chronicleGuide.ts'
import { appearsWith, entityDirectory, eventsOfEntity, notebookLines, segmentsByEntity, type SegmentRef } from './chronicleIndex.ts'
import { splitChronicleReply } from './chronicleReply.ts'
import { worldPackEntries } from './chronicleWorldPack.ts'
import type { GameState } from './rules.ts'
import type { ChronicleRetelling } from './types.ts'

/** The retellings of `id`, oldest first. */
export function retellingsOf(state: GameState, id: string): ChronicleRetelling[] {
  return (state.game.chronicleRetellings ?? []).filter((r) => r.entityId === id)
}

export interface RetellingStatus {
  /** The latest retelling of the entity, or null. */
  latest: ChronicleRetelling | null
  /** The entity's scenes, in game order. */
  scenes: SegmentRef[]
  /** Its scenes the latest retelling doesn't cover (all of them when there is none). */
  newer: SegmentRef[]
  /** A retelling exists and scenes have come since. */
  outOfDate: boolean
}

export function retellingStatus(state: GameState, id: string): RetellingStatus {
  const all = retellingsOf(state, id)
  const latest = all[all.length - 1] ?? null
  const scenes = segmentsByEntity(state.game.chronicleEntries).get(id) ?? []
  const covered = new Set(latest?.coversSegments ?? [])
  const newer = scenes.filter((r) => !covered.has(r.segment.id))
  return { latest, scenes, newer, outOfDate: !!latest && newer.length > 0 }
}

/** The world-pack entry an entity id is described by, if any (an empire by its card). */
export function packEntryOf(state: GameState, id: string): string | null {
  const p = parseEntityId(id)
  if (!p) return null
  if (p.kind === 'card' || p.kind === 'area' || p.kind === 'artefact') return id
  if (p.kind === 'empire') {
    const e = state.game.empires[p.local] ?? state.game.fallen.find((f) => f.id === p.local)
    return e ? `card:${e.cardId}` : null
  }
  if (p.kind === 'leader') return 'leaders'
  return null
}

export interface RetellingBrief {
  text: string
  /** The scene ids the retelling will cover: post them with it. */
  covers: string[]
  /** True when it updates an earlier retelling with new scenes only. */
  update: boolean
}

/**
 * The brief for Claude: the chronicler's guide, the entity's notebook entry,
 * its scenes in game order (or, to update, the previous retelling and only
 * the scenes since), its events, the reference for it and those most often
 * with it, and how to reply. Deterministic.
 */
export function retellingBrief(state: GameState, id: string, options: { feed?: NarrativeFeed; update?: boolean } = {}): RetellingBrief {
  const names = entityDirectory(state, options.feed)
  const name = (x: string) => names.get(x)?.name ?? x
  const status = retellingStatus(state, id)
  const update = !!options.update && !!status.latest
  const scenes = update ? status.newer : status.scenes
  const out: string[] = []
  out.push(`# 7 Ages — tell it as one story: ${name(id)} (\`${id}\`)`)
  out.push('')
  out.push(
    update
      ? `Below is the retelling of ${name(id)}'s story so far, and the scenes about ${name(id)} written since. Weave the new scenes into it and give back the whole retelling, updated.`
      : `Below are all the scenes of this chronicle about ${name(id)}, in game order, from the chapters they were written in. Retell them as one coherent account in the chronicler's voice: one story, not a list of scenes.`,
  )
  out.push('')
  out.push('- Don’t contradict the chapters: no new facts about what happened on the board; fill the gaps between scenes with motive, memory and consequence, not events.')
  out.push('- Keep the names, voices and threads the chapters use; link names as `[Name](id)` with the ids below.')
  out.push('- Reply in Markdown: a title on the first line as `# Title`, then the account. Nothing else.')
  out.push('')
  out.push('## The chronicler’s guide')
  out.push(CHRONICLE_GUIDE.trim())
  out.push('')
  const notes = notebookLines(state, id)
  out.push(`## ${name(id)} in the notebook`)
  out.push(notes.length ? notes.join('\n') : '_Nothing in the notebook._')
  out.push('')
  if (update && status.latest) {
    out.push(`## The retelling so far: ${status.latest.title}`)
    out.push(status.latest.text)
    out.push('')
  }
  out.push(update ? '## The scenes since' : '## The scenes, in game order')
  if (!scenes.length) out.push('_No scenes._')
  for (const ref of scenes) {
    const s = ref.segment
    out.push(`### ${s.id} — chapter ${ref.chapter}, turn ${s.anchor.turn}, age ${s.anchor.age}${s.dateline ? `, “${s.dateline}”` : ''}`)
    out.push(s.text)
    out.push('')
  }
  const fromTurn = update && status.latest ? status.latest.turn : -1
  const events = eventsOfEntity(state, id, options.feed).filter((e) => e.turn >= fromTurn)
  out.push(update ? '## Its events since the last retelling' : '## Its events')
  if (!events.length) out.push('_None recorded._')
  for (const e of events) out.push(`- #${e.seq} (turn ${e.turn}, ${e.when}) ${e.text}`)
  out.push('')
  const company = appearsWith(state.game.chronicleEntries, id, 10)
  const refIds = [...new Set([id, ...company.map((c) => c.id)].map((x) => packEntryOf(state, x)).filter((x): x is string => x !== null))]
  if (refIds.length) {
    out.push('## Reference')
    out.push(worldPackEntries(state, refIds))
    out.push('')
  }
  out.push('## Ids')
  for (const x of [id, ...company.map((c) => c.id)]) out.push(`- \`${x}\` ${name(x)}`)
  return { text: out.join('\n'), covers: status.scenes.map((r) => r.segment.id), update }
}

/** Claude's reply: its `# Title` line and the account (a stray notebook section is dropped). */
export function parseRetellingReply(reply: string): { title: string; text: string } {
  const split = splitChronicleReply(String(reply ?? '').replace(/^```(?:markdown|md)?\n([\s\S]*?)\n```\s*$/, '$1'))
  return { title: split.title, text: split.text }
}
