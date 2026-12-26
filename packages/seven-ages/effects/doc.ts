// Reads an area's list of effects (`<area>/EFFECTS.md`) and fills in which
// cases cover each one. The list is written by hand, from the rulebook, the
// cards and Lior's rulings; only its last column, "Cases", is filled in from
// the cases themselves (./effects.test.ts).
//
// What the reader looks for:
//   ## Colossus of Rhodes                    a section: one artefact, card, rule…
//   In the game (`colossus`): “…”            the subject it is about, and the text the game shows for it
//   | COL-1 | What must be true | COL-1a |   an effect and its cases
//
// An effect no case can cover says so in place of its cases: `none: why`.

export interface Effect {
  id: string
  text: string
  /** The heading it is under. */
  section: string
  /** Case ids as written in the list, or `none: why`. */
  cases: string
}

export interface EffectDoc {
  markdown: string
  effects: Effect[]
  /** The game's own text as the list quotes it, by subject id; '' where a section names a subject without a text. */
  subjects: Record<string, string>
}

const ROW = /^\| ([A-Z0-9]+-\d+) \| (.*) \| (.*?) ?\|$/
const SUBJECT = /^In the game \(`([\w-]+)`\)(?:: “(.*)”)?$/

export function parseEffects(markdown: string): EffectDoc {
  const effects: Effect[] = []
  const subjects: Record<string, string> = {}
  let section = ''
  for (const line of markdown.split('\n')) {
    const heading = /^#{2,3} (.*)$/.exec(line)
    if (heading) section = heading[1]
    const subject = SUBJECT.exec(line)
    if (subject) subjects[subject[1]] = subject[2] ?? ''
    const row = ROW.exec(line)
    if (row) effects.push({ id: row[1], text: row[2], section, cases: row[3] })
  }
  return { markdown, effects, subjects }
}

/** The same list with its Cases column filled in from the cases. */
export function withCases(markdown: string, cases: { id: string; covers: string[] }[]): string {
  return markdown
    .split('\n')
    .map((line) => {
      const row = ROW.exec(line)
      if (!row || row[3].startsWith('none:')) return line
      const ids = cases.filter((c) => c.covers.includes(row[1])).map((c) => c.id).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
      return `| ${row[1]} | ${row[2]} | ${ids.join(', ')} |`
    })
    .join('\n')
}
