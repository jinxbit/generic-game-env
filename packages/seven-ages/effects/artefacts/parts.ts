// Playing an artefact card where it isn't allowed and then where it is: the
// shape of most cases about when an artefact may be played (also ../faiths).

import { ARTEFACT_BY_ID } from '../../src/data/artefacts.ts'
import { flip, gainsGlory, has, Name, placeName, play, playArtefact, refuse, world, type Check, type EffectCase, type ScriptStep, type Seat, type WorldSpec } from '../kit.ts'

/** Where on the map an artefact goes, in words; '' for one on the card. */
const inArea = (area?: string) => (area ? ` in ${placeName(area)}` : '')

interface Place {
  on: Seat
  at?: string
  /** Why it can or can't go there, to end the sentence. */
  why: string
}

/**
 * Red turns to Civilise with the artefact's card in hand, tries it where the
 * rules forbid it and then plays it where they allow it. The card may go on
 * any empire, so one position can hold one empire for each reason.
 */
export function setUp(o: { id: string; covers: string[]; title: string; artefact: string; world: Omit<WorldSpec, 'markers' | 'hands'>; wrong: (Place & { because: RegExp })[]; right: Place; glory?: number; more?: Check[]; /** What comes between the marker and the card. */ first?: ScriptStep[] }): EffectCase {
  const name = ARTEFACT_BY_ID[o.artefact].name
  return {
    id: o.id,
    title: o.title,
    covers: o.covers,
    start: () => world({ ...o.world, markers: [['red', 'civilise']], hands: { red: [o.artefact] } }),
    script: [
      play(`Red civilises, with ${name} in hand.`, flip('red', 'civilise')),
      ...(o.first ?? []),
      ...o.wrong.map((w) => refuse(`${name} on ${Name(w.on)}${inArea(w.at)}: ${w.why}.`, playArtefact('red', o.artefact, w.on, w.at), w.because)),
      play(`${name} on ${Name(o.right.on)}${inArea(o.right.at)}: ${o.right.why}.`, playArtefact('red', o.artefact, o.right.on, o.right.at), has(o.right.on, o.artefact), gainsGlory(o.right.on, o.glory ?? 1), ...(o.more ?? [])),
    ],
  }
}
