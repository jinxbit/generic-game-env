// The shapes many cases share, also those of ../faiths: playing an artefact card
// where it isn't allowed and then where it is, and a trade of one card each.

import { ARTEFACT_BY_ID } from '../../src/data/artefacts.ts'
import { cardId, flip, gainsGlory, has, Name, noPower, placeName, play, playArtefact, putUp, refuse, tradeWith, until, world, traded, type Check, type EffectCase, type EmpireSpec, type ScriptStep, type Seat, type WorldSpec } from '../kit.ts'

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

type Wrong = Parameters<typeof setUp>[0]['wrong'][number]

/** Red may have the artefact; Blue is too early for it, Green too late, Orange lacks what it needs. */
export function when(o: {
  id: string
  covers?: string[]
  artefact: string
  title: string
  /** Red, the empire it goes to, and where. */
  red: EmpireSpec
  at?: string
  early?: Partial<EmpireSpec>
  late?: Partial<EmpireSpec>
  /** Empires of the right age without all it needs: what is missing, and the rules' words. */
  lacks?: [has: string[], why: string, because: RegExp][]
  /** Red's own areas where it can't go. */
  notAt?: [area: string, why: string, because: RegExp][]
  more?: Parameters<typeof setUp>[0]['more']
  glory?: number
  /** Blue, where the case doesn't need it for an empire that is too early. */
  blue?: Partial<EmpireSpec>
  edit?: WorldSpec['edit']
  /** Where the empires that lack something are, if not at home. */
  far?: string
}) {
  const onMap = o.at !== undefined
  const age = o.red.age ?? 3
  const wrong: Wrong[] = []
  const place = (area: string) => (onMap ? { at: area } : {})
  const others: Partial<Record<Seat, EmpireSpec>> = {}
  if (o.early) {
    others.blue = { ...o.early, areas: o.early.areas ?? ['greece'] }
    wrong.push({ on: 'blue', ...place(others.blue.areas[0]), why: `an empire in age ${others.blue.age} is too early`, because: /can only be played on an empire in age/ })
  }
  if (o.late) {
    others.green = { ...o.late, areas: o.late.areas ?? ['egypt'] }
    wrong.push({ on: 'green', ...place(others.green.areas[0]), why: `an empire in age ${others.green.age} is too late`, because: /can only be played on an empire in age/ })
  }
  if (o.blue) others.blue = { age, ...o.blue, areas: ['greece'] }
  const free = (['blue', 'green', 'orange'] as Seat[]).filter((s) => !others[s])
  const homes: Record<Seat, string> = { red: 'rome', blue: 'greece', green: 'egypt', orange: 'carthage' }
  for (const [artefacts, why, because] of o.lacks ?? []) {
    const seat = free.shift()!
    others[seat] = { areas: [o.far ?? homes[seat]], age, has: artefacts }
    wrong.push({ on: seat, ...place(o.far ?? homes[seat]), why, because })
  }
  for (const [area, why, because] of o.notAt ?? []) wrong.push({ on: 'red', at: area, why, because })
  return setUp({
    id: o.id,
    covers: o.covers ?? [o.id.replace(/[a-z]$/, '')],
    title: o.title,
    artefact: o.artefact,
    world: { red: o.red, blue: others.blue ?? { areas: ['greece'], age }, ...(others.green ? { green: others.green } : {}), ...(others.orange ? { orange: others.orange } : {}), ...(o.edit ? { edit: o.edit } : {}) },
    wrong,
    right: { on: 'red', at: o.at, why: 'everything is as it should be' },
    glory: o.glory,
    // The Satellites could look at others' cards first.
    first: o.red.has?.includes('satellites') ? [play('Red doesn’t use its Satellites now.', noPower('red'))] : [],
    more: o.more,
  })
}

/** One trade between Red and Blue, each with one card, played out. Card values are in the text. */
export function trade(o: { id: string; title: string; covers: string[]; red: Partial<EmpireSpec>; blue?: Partial<EmpireSpec>; cards: [red: number, blue: number]; worth: [number, number]; say: string; checks: Check[]; more?: Partial<WorldSpec>; /** Who starts the trade, if not Red. */ starts?: 'blue' }): EffectCase {
  const [first, second]: Seat[] = o.starts ? ['blue', 'red'] : ['red', 'blue']
  return {
    id: o.id,
    title: o.title,
    covers: o.covers,
    start: () => world({ red: { areas: ['rome'], age: 6, ...o.red }, blue: { areas: ['epirus'], age: 6, ...o.blue }, markers: [[first, 'trade'], ['green', 'civilise']], hands: { red: [o.cards[0]], blue: [o.cards[1]] }, ...o.more }),
    script: [
      play(`${Name(first)} trades.`, flip(first, 'trade')),
      play(`With ${Name(second)}.`, tradeWith(first, second)),
      play(`Red puts up a card worth ${o.worth[0]}.`, putUp('red', cardId(o.cards[0]))),
      play(`Blue puts up a card worth ${o.worth[1]}.`, putUp('blue', cardId(o.cards[1]))),
      until(o.say, traded, ...o.checks),
    ],
  }
}
