// Why the computer player made a move (Lior, 27 Dec 2026: "I would also like to
// have clarity to the AI thinking process during a game"): what it compared,
// what each option was worth to it, and what weighed most.
//
// Nothing is kept in the game. The player always makes the same move in the
// same position, so a past move is thought through again from the position it
// was made in, by the code that chose it, this time taking notes: `explain`.
// Where the code that chooses compares things it says so (`compared`,
// `said`); unless somebody is listening those cost nothing. After a change to
// the computer player a move of an older game can come out differently, and
// then the thought says so (`same`).
//
// What the others at the table may not know is marked, for the view to keep
// (../view/table/Why.tsx): an option that gives away a card in hand has words
// without it (`openly`), and a choice still face-down is `secret`.

import type { Ctx } from '../engine/context.ts'
import type { ActionKind, EmpireId, GameAction } from '../types.ts'
import type { Evaluator, Part } from './evaluate.ts'

export interface Option {
  text: string
  /** The same without giving a card in hand away, where `text` does. */
  openly?: string
  /** Glory it is expected to bring, against doing nothing. */
  worth: number
  chosen: boolean
  /** What it would have changed, for an option not chosen: why it was worth no more. */
  because?: Change[]
}

/** What a move changed for the player, in glory. */
export interface Change {
  part: Part
  glory: number
}

/** One thing decided: the options, the chosen first, and why the chosen ones were. */
export interface Choice {
  about: string
  empireId?: EmpireId
  options: Option[]
  because: Change[]
  /** The action chosen, where the choice is a marker's: the step that carries it out finds its reason by it. */
  action?: ActionKind
  /** Not for the others to know until the turn is over. */
  secret?: boolean
}

export interface Thought {
  /** What it would do now in that position. */
  action: GameAction
  /** Whether that is what it did. */
  same: boolean
  choices: Choice[]
  /** What it goes by where it doesn't weigh options, a sentence each. */
  said: string[]
}

interface Notes {
  choices: Choice[]
  said: string[]
}
let notes: Notes | null = null

/** Whether somebody wants to know. */
export const listening = (): boolean => notes !== null

/** Tells of a choice, when somebody is listening. */
export function compared(choice: () => Choice): void {
  if (notes) notes.choices.push(choice())
}

export function said(text: () => string): void {
  if (notes) notes.said.push(text())
}

/** Thinks something through without telling: a plan made only to see what an option is worth. */
export function quietly<T>(think: () => T): T {
  const before = notes
  notes = null
  try {
    return think()
  } finally {
    notes = before
  }
}

/** Thinks something through with its own notes: only one of several plans made in turn is told in the end (`tell`), the one that is played. */
export function overheard<T>(think: () => T): { x: T; notes: Notes | null } {
  if (!notes) return { x: think(), notes: null }
  const before = notes
  const mine: Notes = (notes = { choices: [], said: [] })
  try {
    return { x: think(), notes: mine }
  } finally {
    notes = before
  }
}
export function tell(own: Notes | null | undefined): void {
  if (!notes || !own) return
  notes.choices.push(...own.choices)
  notes.said.push(...own.said)
}

/** What an idea is called and what it is worth. `key`: ideas that are the same thing done in more or less of it. */
export interface Idea {
  text: string
  openly?: string
  worth: number
  key?: string
  because?: Change[]
}

const OTHERS = 4

/** The options of a plan of several things: all that were chosen, alike ones together, then the best of the rest. With none chosen it chose to do `nothing`. */
export function options(chosen: Idea[], others: Idea[], most = OTHERS, nothing = 'Nothing'): Option[] {
  if (!chosen.length) return options([{ text: nothing, worth: 0 }], others, most)
  const out = new Map<string, Option & { n: number }>()
  for (const { text, openly, worth } of chosen) {
    const same = out.get(text)
    if (same) Object.assign(same, { n: same.n + 1, worth: same.worth + worth })
    else out.set(text, { text, ...(openly ? { openly } : {}), worth, chosen: true, n: 1 })
  }
  const taken = new Set(chosen.map((x) => x.key ?? x.text))
  const rest = new Map<string, Idea>()
  for (const x of others) {
    const key = x.key ?? x.text
    if (!taken.has(key) && x.worth > (rest.get(key)?.worth ?? -Infinity)) rest.set(key, x)
  }
  const times = (n: number, text: string) => (n > 1 ? `${text}, ${n} times` : text)
  return [
    ...[...out.values()].map(({ n, ...x }) => ({ ...x, text: times(n, x.text), ...(x.openly ? { openly: times(n, x.openly) } : {}) })),
    ...[...rest.values()].sort((a, b) => b.worth - a.worth).slice(0, most).map(({ text, openly, worth, because }) => ({ text, ...(openly ? { openly } : {}), worth, chosen: false, ...(because?.length ? { because } : {}) })),
  ]
}

/** What makes one position worth more than another to the player, the weightiest first. */
export function changeOf(ev: Evaluator, from: Ctx, to: Ctx, fresh: ReadonlySet<EmpireId> = new Set()): Change[] {
  const [before, after] = [ev.parts(from, fresh), ev.parts(to, fresh)]
  return [...new Set([...before.keys(), ...after.keys()])]
    .map((part) => ({ part, glory: (after.get(part) ?? 0) - (before.get(part) ?? 0) }))
    .filter((x) => Math.abs(x.glory) >= 0.05)
    .sort((a, b) => Math.abs(b.glory) - Math.abs(a.glory))
}

/** Takes notes while `think` finds a move. */
export function noted(think: () => { action: GameAction }, made: GameAction | null): Thought {
  const before = notes
  const mine = (notes = { choices: [], said: [] } as Notes)
  try {
    const { action } = think()
    return { action, same: made === null || JSON.stringify(sorted(action)) === JSON.stringify(sorted(made)), ...mine }
  } finally {
    notes = before
  }
}

/** With its keys in order, and without what the platform adds. */
const sorted = (x: unknown): unknown =>
  Array.isArray(x) ? x.map(sorted) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).filter(([, v]) => v !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => [k, sorted(v)])) : x

