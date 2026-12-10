// How a pass is named, for the judge, marks and the page alike: an annals
// turn (`2-annals/turn-04`) or a sources pass (`3-sources/turn-05/empire-e69`).
// No Node imports: the page imports this module too.

export type Stage = 'annals' | 'sources'

/** Which stage a pass folder belongs to. */
export const stageOf = (pass: string): Stage => (pass.startsWith('3-sources/') ? 'sources' : 'annals')

/**
 * How a run's passes line up with another run's: an annals pass of a run by
 * empire action (`2-annals/turn-04-e69`) keys as its turn (`2-annals/turn-04`)
 * when it is that turn's only pass; every other pass keys as itself.
 */
export function pairKey(passes: string[]): (pass: string) => string {
  return (pass) => {
    const m = /^2-annals\/turn-(\d+)-/.exec(pass)
    if (!m) return pass
    const turn = `2-annals/turn-${m[1]}`
    return passes.filter((p) => p === turn || p.startsWith(`${turn}-`)).length === 1 ? turn : pass
  }
}

/** A pass's name in the judge's folder and in marks: `turn-04`, `sources/turn-05/empire-e69`. */
export const itemKey = (pass: string) => pass.replace(/^2-annals\//, '').replace(/^3-sources\//, 'sources/')

/** `Turn 4`, or `Turn 5 sources: empire:e69`. */
export const itemLabel = (t: { turn: number; stage: Stage; subject?: string; pass: string }) => (t.stage === 'sources' ? `Turn ${t.turn} sources: ${t.subject ?? t.pass.split('/').pop()}` : `Turn ${t.turn}`)
