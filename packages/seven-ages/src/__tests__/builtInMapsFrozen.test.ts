// A game copies its built-in map into its state at genesis, and genesis is
// rebuilt from the current code: the browser replays from it and checks the
// result against the server's stored state. So any edit to a built-in map's
// data makes every game already under way on that map disagree with the
// server after each move, and the browser falls back to downloading and
// replaying the whole game every time (PR 196's Baltic flag did this to
// ULU5V: moves went from ~0.4 s to 1-4 s plus a freeze).
//
// To change how a built-in map plays, lay the change over the game's own
// copy in engine/map.ts (indexMap, like STRAITS), or ship a new map id. Only
// update a fingerprint here for a map no running game uses yet.

import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { MAPS } from '../data/maps/index.ts'

const FROZEN: Record<string, string> = {
  sample: 'c7f1ecfd0533831a',
  ce: 'e80176458b1107ef',
}

describe('built-in maps', () => {
  it.each(Object.keys(MAPS))('%s keeps the data running games started with', (id) => {
    const fingerprint = createHash('sha256').update(JSON.stringify(MAPS[id].map)).digest('hex').slice(0, 16)
    expect(fingerprint).toBe(FROZEN[id])
  })
})
