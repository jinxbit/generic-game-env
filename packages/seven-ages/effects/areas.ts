// Finds every area of the rules that has effect tests: a folder here with an
// `area.ts` (what it is), an `EFFECTS.md` (the list of effects) and any number
// of `*.cases.ts` (the cases). A new area is a new folder; nothing else needs
// to know about it — the tests (./effects.test.ts) and the play-test page
// (../ux/playtest.tsx) both read this list.

import { parseEffects, type EffectDoc } from './doc.ts'
import type { EffectCase } from './kit.ts'

/** One thing in the game whose effects an area lists: an artefact, an event card, a unit type… */
export interface Subject {
  id: string
  name: string
  /** What the game itself tells the players about it, if anything. The list quotes it, so a change to it fails the tests until the list and cases have been looked at. */
  text?: string
}

export interface EffectArea {
  title: string
  /** Where it comes in the play-test page's list. */
  order: number
  /** Everything the game has in this area. Each must have a section in the list. */
  subjects: Subject[]
}

export interface LoadedArea extends EffectArea {
  /** The folder's name. */
  id: string
  doc: EffectDoc
  cases: EffectCase[]
}

const metas = import.meta.glob<EffectArea>('./*/area.ts', { eager: true, import: 'area' })
const docs = import.meta.glob<string>('./*/EFFECTS.md', { eager: true, query: '?raw', import: 'default' })
const cases = import.meta.glob<EffectCase[]>('./*/*.cases.ts', { eager: true, import: 'cases' })

export const AREAS: LoadedArea[] = Object.entries(metas)
  .map(([path, meta]) => {
    const id = path.split('/')[1]
    const doc = parseEffects(docs[`./${id}/EFFECTS.md`] ?? '')
    // In the order of the list, whichever file a case is in.
    const place = new Map(doc.effects.map((e, i) => [e.id, i]))
    const own = Object.entries(cases).filter(([p]) => p.startsWith(`./${id}/`)).flatMap(([, list]) => list)
    own.sort((a, b) => (place.get(a.covers[0]) ?? 0) - (place.get(b.covers[0]) ?? 0) || a.id.localeCompare(b.id))
    return { ...meta, id, doc, cases: own }
  })
  .sort((a, b) => a.order - b.order)
