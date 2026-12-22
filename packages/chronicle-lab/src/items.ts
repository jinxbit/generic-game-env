// How a pass is named, for the judge, marks and the page alike: an annals
// turn (`2-annals/turn-04`), a sources pass (`3-sources/turn-05/empire-e69`)
// or a format (`4-formats/story/picked`).
// No Node imports: the page imports this module too.

export type Stage = 'annals' | 'sources' | 'formats'

/** A run's whole texts, written when it ends. */
export const WHOLE_TEXTS = new Set(['storylines.md', 'annals.md', 'histories.md', 'witnesses.md', 'relations.md', 'sources.md', 'formats.md'])

/** The files of a run worth hearing: the whole ones, and what an annals, relations, sources or formats step kept. */
export const listenable = (path: string): boolean => WHOLE_TEXTS.has(path) || (/^(2-annals|2-relations|3-sources|4-formats)\//.test(path) && path.endsWith('/result.md'))

/** Which stage a pass folder belongs to. */
export const stageOf = (pass: string): Stage => (pass.startsWith('3-sources/') ? 'sources' : pass.startsWith('4-formats/') ? 'formats' : 'annals')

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

/** A pass's name in the judge's folder and in marks: `turn-04`, `sources/turn-05/empire-e69`, `formats/story/picked`. */
export const itemKey = (pass: string) => pass.replace(/^2-annals\//, '').replace(/^3-sources\//, 'sources/').replace(/^4-formats\//, 'formats/')

/** `Turn 4`, `Turn 5 sources: empire:e69`, or `Story: picked`. */
export const itemLabel = (t: { turn: number; stage: Stage; subject?: string; pass: string }) => {
  if (t.stage === 'formats') {
    const [, kind = '', what = ''] = t.pass.split('/').slice(-3)
    return `${kind.charAt(0).toUpperCase()}${kind.slice(1)}: ${t.subject ?? what}`
  }
  return t.stage === 'sources' ? `Turn ${t.turn} sources: ${t.subject ?? t.pass.split('/').pop()}` : `Turn ${t.turn}`
}
