// Where each line of a brief comes from (Lior, 10 Dec 2026: "would be cool
// to have lines traceable"). A brief is mostly the engine's: the guide, the
// record turned into happenings, the contest sheets, the cues. But two parts
// are carried from earlier replies: the ledger (each reply returns its
// changes, merged in) and the annals so far (the entries earlier replies
// wrote). A line from those is Claude's words coming back, not the engine's,
// and its origin is the step whose reply first had it. A line in an edited
// brief (brief.override.md) that the engine's brief lacks was written by hand.
//
// Matching is by text, which is all the brief keeps: a ledger line is traced
// to the first earlier step whose ledger has that exact line; an annal entry
// line to the step that wrote that entry id. Headings, the ledger template's
// italic notes and blank lines are the engine's.
//
// Inside the engine's lines, the words a seeded roll chose (rolls.json, kept
// when the step's brief was built) are marked where they appear, each with
// the options it was rolled from (Lior, 10 Dec 2026).
//
// `step` is a pass (`2-annals/turn-05`); the brief traced is the one its
// first llm step sent (layout.ts).
import { join } from 'node:path'
import { passLayout } from './layout.ts'
import { readJson, readText } from './store.ts'

import type { Roll } from '@game-platform/seven-ages/lab'

export type LineOrigin = { kind: 'engine' } | { kind: 'hand' } | { kind: 'ledger' | 'entry'; step: string; turn: number }

export interface BriefOrigins {
  step: string
  edited: boolean
  lines: { text: string; from: LineOrigin; rolls: { roll: number; start: number; end: number }[] }[]
  /** The step's rolls (rolls.json); `shown` is false for one whose words this brief doesn't carry. */
  rolls: (Roll & { shown: boolean })[]
  /** Lines carried from each earlier step's reply. */
  carried: Record<string, number>
}

interface Parsed { entries?: { id: string }[]; ledger?: string }

const turnOf = (step: string) => Number(/turn-(\d+)/.exec(step)?.[1] ?? 0)

export function briefOrigins(runs: string, run: string, step: string, steps: string[]): BriefOrigins {
  const dir = join(runs, run)
  const layout = passLayout(dir, step)
  const engine = readText(join(dir, layout.write, 'brief.md')) ?? ''
  const override = readText(join(dir, layout.write, 'brief.override.md'))
  const sent = override ?? engine
  const engineLines = new Set(engine.split('\n'))
  const ledgerFrom = new Map<string, string>()
  const entryFrom = new Map<string, string>()
  for (const earlier of steps.filter((s) => s < step).sort()) {
    const parsed = readJson<Parsed>(join(dir, passLayout(dir, earlier).keep, 'parsed.json'))
    for (const line of (parsed?.ledger ?? '').split('\n')) if (line.trim().startsWith('- ') && !ledgerFrom.has(line)) ledgerFrom.set(line, earlier)
    for (const e of parsed?.entries ?? []) if (!entryFrom.has(e.id)) entryFrom.set(e.id, earlier)
  }
  const rolls = readJson<Roll[]>(join(dir, layout.brief, 'rolls.json')) ?? []
  const shown = new Set<number>()
  const marks = (text: string) => {
    const out: { roll: number; start: number; end: number }[] = []
    rolls.forEach((r, i) => {
      if (r.chosen.length < 3) return
      // A lens is a short word ("war"): only where the brief names it as the lens.
      const needle = r.what === 'lens' ? `lens: ${r.chosen}` : r.chosen
      for (let at = text.indexOf(needle); at >= 0; at = text.indexOf(needle, at + needle.length)) {
        const start = r.what === 'lens' ? at + 6 : at
        if (out.some((m) => start < m.end && start + r.chosen.length > m.start)) continue
        out.push({ roll: i, start, end: start + r.chosen.length })
        shown.add(i)
      }
    })
    return out.sort((a, b) => a.start - b.start)
  }
  const carried: Record<string, number> = {}
  const lines = sent.split('\n').map((text) => {
    let from: LineOrigin = { kind: 'engine' }
    const entry = /^- `(annal:[^`]+)`/.exec(text)?.[1]
    if (override !== null && text.trim() && !engineLines.has(text)) from = { kind: 'hand' }
    else if (entry && entryFrom.has(entry)) from = { kind: 'entry', step: entryFrom.get(entry)!, turn: turnOf(entryFrom.get(entry)!) }
    else if (ledgerFrom.has(text)) from = { kind: 'ledger', step: ledgerFrom.get(text)!, turn: turnOf(ledgerFrom.get(text)!) }
    if (from.kind === 'ledger' || from.kind === 'entry') carried[from.step] = (carried[from.step] ?? 0) + 1
    return { text, from, rolls: from.kind === 'engine' ? marks(text) : [] }
  })
  return { step, edited: override !== null, lines, carried, rolls: rolls.map((r, i) => ({ ...r, shown: shown.has(i) })) }
}
