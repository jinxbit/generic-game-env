// The annals' wording, checked by code (no AI): the stock phrases a long
// chronicle wears out, and the simulation's working words that leak into it.
//
// Lior, 13 Dec 2026, reading a whole-game lab run: "long dead and only
// remembered" in 14 entries, "whatever it cost" in 11, "In the years of the"
// opening 29, and "belonged to no tracked people", a word from the annals
// brief itself. `wornPhrases` finds such phrases; `varietyBrief` (an option of
// the lab's annalsBrief step, off by default so the game's brief and every
// earlier run's prompts stay as they are) asks the teller to vary them, lists
// the ones already worn and rewords the line the leak came from.

import type { AnnalEntry } from './types.ts'

/** Phrases this many words long, and longer, are looked for. */
export const WORN_MIN_WORDS = 4
const WORN_MAX_WORDS = 8

/** Words too common for a phrase of nothing else to count as one. */
const COMMON = new Set('a an the of and or but in on at to from by with for as into onto over under after before than then that this these those it its was were be been is are had has have not no nor so his her their them they he she we our who whom which what when where while all any each one'.split(' '))

const words = (text: string): string[] => text.toLowerCase().replace(/[’']/g, "'").replace(/[^\p{L}\p{N}' -]+/gu, ' ').replace(/(^|\s)[-']+|[-']+(\s|$)/g, ' ').split(/\s+/).filter(Boolean)

export interface WornPhrase {
  phrase: string
  /** The entries it is in. */
  entries: string[]
}

/**
 * The phrases of WORN_MIN_WORDS words or more that `minEntries` or more
 * entries share, longest first where a longer one covers a shorter in the
 * same entries; most entries first. A phrase of common words only ("in the
 * same way as") is left out, and so is any part of a name in `names` (the
 * ledger's: a name is meant to come back).
 */
export function wornPhrases(entries: Pick<AnnalEntry, 'id' | 'text'>[], o: { minEntries?: number; names?: string[] } = {}): WornPhrase[] {
  const minEntries = o.minEntries ?? 3
  const names = (o.names ?? []).map((n) => words(n).join(' ')).filter((n) => n.split(' ').length > 1)
  const seen = new Map<string, Set<string>>()
  for (const e of entries)
    // A phrase stays inside its sentence or clause.
    for (const clause of e.text.split(/[.;:!?()"“”]+/).flatMap((c) => names.reduce((parts, n) => parts.flatMap((p) => ` ${p} `.split(` ${n} `)), [words(c).join(' ')]))) {
      const w = clause.split(' ').filter(Boolean)
      for (let n = WORN_MIN_WORDS; n <= WORN_MAX_WORDS; n++)
        for (let i = 0; i + n <= w.length; i++) {
          const gram = w.slice(i, i + n)
          if (gram.every((x) => COMMON.has(x))) continue
          const key = gram.join(' ')
          if (!seen.has(key)) seen.set(key, new Set())
          seen.get(key)!.add(e.id)
        }
    }
  const kept = [...seen].filter(([, ids]) => ids.size >= minEntries).map(([phrase, ids]) => ({ phrase, entries: [...ids] }))
  // A phrase inside a longer one found in (nearly) as many entries is the longer one's.
  const inside = (p: WornPhrase, q: WornPhrase) => q.phrase.length > p.phrase.length && ` ${q.phrase} `.includes(` ${p.phrase} `)
  const longest = kept.filter((p) => !kept.some((q) => inside(p, q) && q.entries.length >= p.entries.length - 1))
  // And a longer one that only adds a name or a word to a phrase in many more entries is that phrase ("in the years of the" + a year's name).
  return longest.filter((q) => !longest.some((p) => inside(p, q))).sort((a, b) => b.entries.length - a.entries.length || b.phrase.split(' ').length - a.phrase.split(' ').length || a.phrase.localeCompare(b.phrase))
}

/** The phrases of `entries` (this pass's) that `earlier` entries have already used `minEarlier` times or more. */
export function phrasesReused(entries: Pick<AnnalEntry, 'id' | 'text'>[], earlier: Pick<AnnalEntry, 'id' | 'text'>[], o: { minEarlier?: number; names?: string[] } = {}): { phrase: string; earlier: number; in: string[] }[] {
  const worn = wornPhrases(earlier, { minEntries: o.minEarlier ?? 2, names: o.names })
  const out: { phrase: string; earlier: number; in: string[] }[] = []
  for (const p of worn) {
    const inNow = entries.filter((e) => ` ${words(e.text).join(' ')} `.includes(` ${p.phrase} `)).map((e) => e.id)
    if (inNow.length) out.push({ phrase: p.phrase, earlier: p.entries.length, in: inNow })
  }
  return out
}

/** How entries open: the first words of each, where `minEntries` or more open alike. */
export function sameOpenings(entries: Pick<AnnalEntry, 'id' | 'text'>[], o: { words?: number; minEntries?: number } = {}): WornPhrase[] {
  const n = o.words ?? 4
  const by = new Map<string, string[]>()
  for (const e of entries) {
    const w = words(e.text).slice(0, n)
    if (w.length < n) continue
    const key = w.join(' ')
    by.set(key, [...(by.get(key) ?? []), e.id])
  }
  return [...by].filter(([, ids]) => ids.length >= (o.minEntries ?? 3)).map(([phrase, ids]) => ({ phrase, entries: ids })).sort((a, b) => b.entries.length - a.entries.length)
}

/** The simulation's working words that are not the world's: "tracked" peoples (from the brief's own wording), "the simulation". */
const PIPELINE_WORDS: [RegExp, string][] = [
  [/\b(un)?tracked\b/i, 'tracked'],
  [/\bsimulation\b/i, 'simulation'],
]

/** The pipeline words in `text`. */
export function pipelineWords(text: string): string[] {
  return PIPELINE_WORDS.filter(([re]) => re.test(text)).map(([, w]) => w)
}

/** The line of the annals brief the "tracked people" leak came from, and what `varietyBrief` puts in its place. */
export const TRACKED_LINE = "- **Lands no tracked people holds** are lands outside any tracked state, full of peoples, cities and kingdoms the simulation doesn't follow."
export const UNHELD_LINE = '- **Lands none of these peoples holds** are full of peoples, cities and kingdoms of their own. Tell them as the world knew them (the hill clans, the river towns, a kingdom of the coast), never by whether anyone follows them.'

/** The other places "tracked" reaches a brief from: the guide's arcs section and the engine's readings (UNTRACKED in data/chronicleTerms.ts). */
const TRACKED_WORDING: [string, string][] = [
  [TRACKED_LINE, UNHELD_LINE],
  ["- **Lands outside any tracked state** are full of peoples, cities and kingdoms the simulation doesn't follow: who a people met there is yours to tell, consistently.", '- **Lands none of these peoples holds** are full of peoples, cities and kingdoms: who a people met there is yours to tell, consistently, in the world’s words.'],
  ['lands outside any tracked state', 'lands none of these peoples held'],
  ['peoples outside any tracked state', 'peoples none of these ruled'],
  ['a state outside the tracked empires', 'a kingdom of its own'],
]

export const VARIETY_GUIDE = `- **Fresh words each time.** A long chronicle wears its phrases out: the same opening for every entry, the same formula for a dead founder, a people's aims, a force left behind or two hosts meeting. Vary how entries open (a year's name, a place, a person, the deed itself), and say a recurring thing in the words that fit this case. Never reuse a turn of phrase the annals so far have already used; the phrases they have worn out are listed at the end of this brief.`

const VARIETY_BEFORE = '\n## Forces and presence'

/**
 * An annals brief with VARIETY_GUIDE at the end of its register, the
 * "tracked people" line reworded, and the phrases the earlier annals have
 * worn (used in three entries or more) listed at its end.
 */
export function varietyBrief(prompt: string, earlier: Pick<AnnalEntry, 'id' | 'text'>[], o: { names?: string[] } = {}): string {
  const at = prompt.indexOf(VARIETY_BEFORE)
  if (at < 0) throw new Error('This brief has no register to add "Fresh words each time" to.')
  let out = `${prompt.slice(0, at)}\n${VARIETY_GUIDE}\n${prompt.slice(at)}`
  for (const [from, to] of TRACKED_WORDING) out = out.replaceAll(from, to)
  const worn = wornPhrases(earlier, { names: o.names }).slice(0, 30)
  const openings = sameOpenings(earlier).slice(0, 10)
  if (worn.length || openings.length) {
    out = `${out.trimEnd()}\n\n## Worn phrases\n\nThe annals so far have used these already (in how many entries): find other words.\n\n`
    out += [...openings.map((p) => `- opening: "${p.phrase}…" (${p.entries.length})`), ...worn.map((p) => `- "${p.phrase}" (${p.entries.length})`)].join('\n') + '\n'
  }
  return out
}
