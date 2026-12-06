// The chronicle: the history of the world and the political and personal
// stories that emerge from a game, written by Claude (or a player) chapter by
// chapter. It never affects the rules.
//
// What the game keeps (GameData):
//   - `chronicle`         structured events the engine records as they happen
//                         (an empire rises, a battle, a city founded, a leader
//                         dies, a harvest...), each numbered (`seq`);
//   - `chronicleEntries`  the chapters written so far — persistent for the
//                         whole game, each saying which event it covers up to;
//   - `journal`           notes the players write for the narrative: strategy
//                         deliberations, speeches, in-character letters.
//                         Private ones stay hidden from the others until the game ends.
//
//   - `chronicleNotebook` the game's notebook: cast (which leader is which
//                         character), places, objects, nicknames, how each
//                         empire keeps its records, threads, table preferences.
//
// To write the next chapter, `chronicleExport` builds one Markdown document:
// the chronicler's standing instructions (chronicleGuide.ts), the notebook,
// the earlier chapters (so the new one builds on them), every event since the
// last chapter, the journal notes since then, the moves players took back
// (undos say a lot about what players feared), the table chat, and a snapshot
// of the world. Paste it to Claude, then post its reply back with the
// CHRONICLE action (the "Chronicle" tab in the game view does both, and
// `splitChronicleReply` separates the chapter from the updated notebook).
//
// Pure — no React, no I/O — so the platform's "Copy chronicle export" can call
// it through `GameDefinition.chronicle`.

import { resolveHistory, type ChronicleChatLine, type LoggedAction } from '@game-platform/sdk'
import { CHRONICLE_GUIDE, NOTEBOOK_TEMPLATE } from './chronicleGuide.ts'
import { cardById } from './data/cards/index.ts'
import { ageOf } from './data/progress.ts'
import type { GameState } from './rules.ts'
import type { ChronicleEvent, GameAction, GameData, JournalNote } from './types.ts'

export type ChatLine = ChronicleChatLine

export interface ChronicleDigest {
  title: string
  turn: number
  notebook: string
  previousChapters: GameData['chronicleEntries']
  /** Events after the last chapter. */
  newEvents: ChronicleEvent[]
  /** Journal notes written since the last chapter (all notes when there is none). */
  notes: JournalNote[]
  /** Moves made and then taken back, oldest first. */
  undone: string[]
  world: string[]
  /** The event number the next chapter will cover up to. */
  coversThroughEvent: number
}

function name(state: GameState, id: string): string {
  return state.players.find((p) => p.id === id)?.displayName ?? id
}

function describeUndone(state: GameState, entry: LoggedAction): string {
  const a = entry.action as GameAction
  const who = name(state, a.playerId)
  const g = state.game
  switch (a.type) {
    case 'MOVE':
      return `${who} moved units toward ${g.map.areas.find((x) => x.id === a.path[a.path.length - 1])?.name ?? a.path[a.path.length - 1]}, then thought better of it`
    case 'MOVES':
      return `${who} moved ${a.moves.length === 1 ? 'a stack' : `${a.moves.length} stacks`}, then thought better of it`
    case 'START_EMPIRE':
      return `${who} began to raise the ${cardById(a.cardId).empire.name}, then changed their mind`
    case 'PLAY_ARTEFACT':
      return `${who} played ${cardById(a.cardId).artefact} on ${g.empires[a.empireId]?.name ?? 'an empire'}, then took it back`
    case 'TRADE_WITH':
      return `${who} proposed trade with ${a.partner === 'deck' ? 'the deck' : g.empires[a.partner]?.name ?? 'an empire'}, then withdrew`
    case 'NOTE':
    case 'CHRONICLE':
    case 'NOTEBOOK':
      return `${who} withdrew something they had written`
    default:
      return `${who}: ${a.type.toLowerCase().replace(/_/g, ' ')} (taken back, turn ${entry.turn})`
  }
}

/** Gameplay entries that are no longer in effect because they were undone. */
export function undoneEntries(history: LoggedAction[]): LoggedAction[] {
  const effective = new Set(resolveHistory(history).effective)
  return history.filter((e) => !effective.has(e) && !['UNDO_ACTION', 'REDO_ACTION', 'SET_ADMIN_MODE'].includes(e.action.type))
}

function world(state: GameState): string[] {
  const g = state.game
  const area = (id: string | null) => (id ? g.map.areas.find((a) => a.id === id)?.name ?? id : 'none')
  const lines: string[] = []
  for (const p of state.turnOrder) {
    const pd = g.players[p]
    lines.push(`- ${name(state, p)} (${pd.colour ?? 'no colour'}), glory ${pd.glory < 0 ? 'secret' : pd.glory}`)
    for (const e of Object.values(g.empires).filter((x) => x.owner === p)) {
      const held = Object.entries(g.areas).filter(([, a]) => a.heldBy === e.id).map(([id]) => area(id))
      const leaders = Object.values(g.leaders).filter((l) => l.empireId === e.id).map((l) => `${l.name} [${l.id}] in ${area(l.area)}`)
      lines.push(`  - the ${e.name}: level ${e.level} (age ${ageOf(e.level)}), money ${e.money}, capital ${area(e.capital)}, printed Leader number ${cardById(e.cardId).empire.leaders}, ${held.length} areas (${held.join(', ')})${e.cardArtefacts.length ? `, artefacts: ${e.cardArtefacts.join(', ')}` : ''}${leaders.length ? `, leaders: ${leaders.join('; ')}` : ''}`)
    }
  }
  if (g.fallen.length) lines.push(`- Fallen empires: ${g.fallen.map((e) => e.name).join(', ')}`)
  return lines
}

export function chronicleDigest(state: GameState): ChronicleDigest {
  const g = state.game
  const last = g.chronicleEntries[g.chronicleEntries.length - 1]
  const from = last?.coversThroughEvent ?? 0
  const lastTurn = last?.turn ?? 0
  return {
    title: '7 Ages',
    turn: g.turn,
    notebook: g.chronicleNotebook ?? NOTEBOOK_TEMPLATE,
    previousChapters: g.chronicleEntries,
    newEvents: g.chronicle.filter((e) => e.seq > from),
    notes: g.journal.filter((n) => !last || n.turn >= lastTurn),
    undone: undoneEntries(state.actionHistory).filter((e) => !last || e.turn >= lastTurn).map((e) => describeUndone(state, e)),
    world: world(state),
    coversThroughEvent: g.chronicle[g.chronicle.length - 1]?.seq ?? 0,
  }
}

/** The Markdown document to give Claude for the next chapter. */
export function chronicleExport(state: GameState, extras: { chat?: ChatLine[] } = {}): string {
  const d = chronicleDigest(state)
  const out: string[] = []
  out.push(`# 7 Ages — chronicle export (turn ${d.turn})`)
  out.push('')
  out.push('You are the chronicler of this world. Write the next chapter of its history, covering everything below “What happened since”: the rise and fall of empires, and the political and personal stories behind them. Build on the earlier chapters and the notebook: keep their names, voices and running threads, and pick up what they left unresolved. Use the players’ chat, their notes and the moves they took back as the inner life of the world’s rulers (a move taken back is a decision almost made). Don’t contradict the events.')
  out.push('')
  out.push('Reply in this shape, so the Chronicle tab can store both parts:')
  out.push('')
  out.push('1. The chapter, starting with its title on the first line as `# Title`.')
  out.push(`2. Then a line \`${NOTEBOOK_HEADING}\` followed by the whole updated notebook (not only the changes): add the new characters (with the leader id of each leader on the map), places, objects, nicknames, record-keeping changes and threads, and keep everything still relevant.`)
  out.push('')
  out.push(`The chapter covers events up to #${d.coversThroughEvent}.`)
  out.push('')
  out.push('# The chronicler’s instructions')
  out.push('')
  out.push(CHRONICLE_GUIDE)
  out.push('')
  out.push('# This game')
  out.push('')
  out.push('## The notebook')
  out.push(d.notebook)
  out.push('')
  out.push('## The chronicle so far')
  if (!d.previousChapters.length) out.push('_Nothing has been written yet: this is the first chapter._')
  for (const c of d.previousChapters) {
    out.push(`### ${c.title} (turn ${c.turn})`)
    out.push(c.text)
    out.push('')
  }
  out.push('## What happened since')
  if (!d.newEvents.length) out.push('_No new events._')
  for (const e of d.newEvents) out.push(`- #${e.seq} (turn ${e.turn}, ${e.when}) ${e.text}`)
  out.push('')
  if (d.notes.length) {
    out.push('## The rulers’ notes')
    for (const n of d.notes) {
      const empire = n.empireId ? state.game.empires[n.empireId]?.name ?? state.game.fallen.find((f) => f.id === n.empireId)?.name : null
      out.push(`- ${name(state, n.author)}${empire ? ` (as the ${empire})` : ''}${n.private ? ' [private]' : ''}, turn ${n.turn}: ${n.text}`)
    }
    out.push('')
  }
  if (d.undone.length) {
    out.push('## Moves taken back')
    for (const u of d.undone) out.push(`- ${u}`)
    out.push('')
  }
  if (extras.chat?.length) {
    out.push('## Table talk')
    for (const c of extras.chat) out.push(`- [${c.at}] ${c.author}: ${c.text}`)
    out.push('')
  }
  out.push('## The world now')
  out.push(...d.world)
  return out.join('\n')
}

/** The line that separates a reply's chapter from its updated notebook. */
export const NOTEBOOK_HEADING = '## Notebook'

/**
 * Split Claude's reply (chronicleExport's requested shape) into the chapter's
 * title and text and the updated notebook. Tolerates a reply without a title
 * line or without a notebook.
 */
export function splitChronicleReply(reply: string): { title: string; text: string; notebook: string | null } {
  const lines = reply.replace(/\r\n/g, '\n').split('\n')
  const at = lines.findIndex((l) => l.trim().toLowerCase() === NOTEBOOK_HEADING.toLowerCase())
  const chapter = (at >= 0 ? lines.slice(0, at) : lines).join('\n').trim()
  const notebook = at >= 0 ? lines.slice(at + 1).join('\n').trim() || null : null
  const first = chapter.split('\n')[0] ?? ''
  const heading = /^#{1,3}\s+(.+)$/.exec(first.trim())
  return heading ? { title: heading[1].trim(), text: chapter.split('\n').slice(1).join('\n').trim(), notebook } : { title: '', text: chapter, notebook }
}
