// The engine's seeded rolls, made visible (Lior, 10 Dec 2026: "for the words
// that the engine randomizes, is there perhaps an easy way to see from which
// words they were randomized, in the context of where they appear?").
//
// Every roll that puts words in a brief (a lens, an edge in arms, what lay
// outside a side's control, a venture, an origin, a closing, the calendar's
// spans, a people's customs, the first sounds of new names) reports here what
// it chose, from which options with which weights, and its seed. Nothing
// listens in the game: `recordRolls` is for the chronicle lab, which runs a
// brief builder inside it and keeps the rolls beside the brief. Recording
// never changes a roll.

export interface Roll {
  /** What was rolled: lens, edge, outside, form, venture, origin, closing, span, custom, names. */
  what: string
  seed: string
  /** The words the roll put in the brief. */
  chosen: string
  options: { item: string; weight: number }[]
  /** For a roll that isn't a pick from a list (a span of years): how it was made. */
  note?: string
}

let recording: Roll[] | null = null

/** Runs `fn`, collecting every roll made inside it. */
export function recordRolls<T>(fn: () => T): { result: T; rolls: Roll[] } {
  const outer = recording
  recording = []
  try {
    const result = fn()
    return { result, rolls: recording }
  } finally {
    recording = outer
  }
}

/** Reports a roll, when someone is recording. */
export function noteRoll(roll: Roll | (() => Roll)): void {
  if (recording) recording.push(typeof roll === 'function' ? roll() : roll)
}

/** A seed's kind: the word after the game id (`<game>:lens:3:e1|e2` is a lens). */
export function rollKind(seed: string): string {
  return seed.split(':')[1] ?? 'roll'
}
