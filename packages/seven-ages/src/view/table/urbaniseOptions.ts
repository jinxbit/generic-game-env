// What Urbanise can do now, area by area — each a part that one click adds
// to the Civilise plan (the planner's rows and the map's rings both read
// this). Legality and outcomes come from the rules themselves: every part is
// probed against the plan so far (`civilising.outcome`), so an area is only
// offered when the engine would take it, and the city value shown is the one
// the engine builds. An outcome that a leader or an empire's special changes
// (a Builder's city one age early or its fort, Capitalism's double step, a
// capital one level higher, terrain counted as fertile) carries a tag saying
// why. Areas that can be one of two cities in the same Urbanise (08.042: two
// fertile areas, or one of any other) are marked as such (Lior, 26 Dec 2026).
// A city both the empire's Urbanise and a Builder standing there could build,
// to the same value, is offered once, as the Builder's: he works nowhere else,
// so it leaves the Urbanise for another area. Once he raises a fort instead,
// the plain city is offered again (Lior, 31 Dec 2026).

import { cardById } from '../../data/cards/index.ts'
import { maxCityValue, nextCityValue } from '../../data/progress.ts'
import { effectiveTerrain } from '../../data/terrain.ts'
import { builderFor, disorderCost, fertileToUrbanise } from '../../engine/civilise.ts'
import { ageOfEmpire, goldenBuilder, hasEffect, isBarbarian, ix, landAreasOf, specialsOf } from '../../engine/query.ts'
import { contextFor } from '../../rules.ts'
import type { AreaId, CivilisePart, Leader } from '../../types.ts'
import type { Table } from './context.ts'

export interface OptionTag {
  text: string
  /** The hover explanation. */
  title: string
  /** The leader behind it, drawn as its counter. */
  leader?: Leader
}

export interface UrbaniseOption {
  area: AreaId
  part: CivilisePart
  kind: 'city' | 'pair' | 'fort'
  /** The city before and after (equal for a fort). */
  before: number
  after: number
  /** The other area of a two-fertile Urbanise. */
  with?: AreaId
  /** It can be one of two: fertile to the empire, with another such area to build in too (or already planned). */
  oneOfTwo?: boolean
  tags: OptionTag[]
}

/** The outcome in an area alone: on the map, where naming a pair's other area would run over the neighbours. */
export const cityText = (before: number, after: number) => (before ? `City ${before} → ${after}` : `New city ${after}`)

export function optionText(o: UrbaniseOption, t: Table): string {
  if (o.kind === 'fort') return 'Fort'
  if (o.kind === 'pair') return `${cityText(o.before, o.after)} · with ${t.areaName(o.with!)}`
  return cityText(o.before, o.after)
}

/**
 * Each plan's options, by its preview and parts: the map's rings, the planner's rows and a map click all ask on every render, and
 * each answer probes every area against the rules (a copy of the whole game for each). A new game state is a new preview,
 * so a cached answer is never stale.
 */
const optionsByPreview = new WeakMap<object, Map<string, Map<AreaId, UrbaniseOption[]>>>()

/** Every legal Urbanise outcome per area, in the plan's current state; empty when Urbanise isn't possible. */
export function urbaniseOptions(t: Table): Map<AreaId, UrbaniseOption[]> {
  const plan = t.civilising
  const s = t.g.step
  if (!plan || s.kind !== 'civilise' || !s.empireId) return new Map()
  // A refused plan previews the unchanged game, so the parts are part of the key.
  const key = `${s.empireId}|${plan.error ?? ''}|${JSON.stringify(plan.parts)}`
  let byPlan = optionsByPreview.get(plan.preview)
  if (!byPlan) optionsByPreview.set(plan.preview, (byPlan = new Map()))
  const known = byPlan.get(key)
  if (known) return known
  const out = computeOptions(t, plan, s.empireId)
  byPlan.set(key, out)
  return out
}

function computeOptions(t: Table, plan: NonNullable<Table['civilising']>, empireId: string): Map<AreaId, UrbaniseOption[]> {
  const out = new Map<AreaId, UrbaniseOption[]>()
  const g = plan.preview.game
  const e = g.empires[empireId]
  if (!e) return out
  const ctx = contextFor(plan.preview, null)
  const age = ageOfEmpire(e)
  const sp = specialsOf(ctx, e)
  const capitalism = hasEffect(ctx, e.id, 'capitalism')
  const m = ix(ctx)
  const done = urbanisedIn(plan)
  const push = (a: AreaId, o: UrbaniseOption) => out.set(a, [...(out.get(a) ?? []), o])
  // Why a city outcome goes beyond the plain one step up to the age's limit.
  const cityTags = (a: AreaId, before: number, after: number, builder = false): OptionTag[] => {
    const plain = Math.min(nextCityValue(before), Math.max(maxCityValue(age + (builder ? 1 : 0)), before))
    if (after <= plain) return []
    const tags: OptionTag[] = []
    if (capitalism) tags.push({ text: 'Capitalism', title: 'Capitalism: the city grows two steps (08.048)' })
    if (e.capital === a && sp.capitalOneHigher) tags.push({ text: 'Special', title: `${cardById(e.cardId).empire.name}: the capital may be one level higher` })
    return tags
  }
  const fertileTag = (a: AreaId): OptionTag[] => {
    const terrain = m.area.get(a)?.terrain
    if (!terrain || effectiveTerrain(terrain, age, g.climateCollapsed) === 'fertile') return []
    return [{ text: 'Special', title: `${cardById(e.cardId).empire.name}: ${effectiveTerrain(terrain, age, g.climateCollapsed)} counts as fertile when urbanising` }]
  }
  const planned = plan.parts.find((p) => p.type === 'URBANISE')
  const golden = goldenBuilder(ctx, e.id)
  const builders = [...Object.values(g.leaders).filter((l) => l.empireId === e.id && l.types.includes('builder')), ...(golden ? [golden] : [])]
  // Areas each Builder could build a city in (Alexander's may be next to him).
  const reach = new Map<string, number>()
  for (const a of landAreasOf(ctx, e.id)) {
    const b = builders.length ? builderFor(ctx, e, a, 'city', []) : undefined
    if (b) reach.set(b.id, (reach.get(b.id) ?? 0) + 1)
  }
  for (const a of landAreasOf(ctx, e.id)) {
    const before = g.areas[a]?.city ?? 0
    // A city built or improved this Civilise is done: only a Builder's fort can still come there.
    const cityDone = done.includes(a)
    const single: CivilisePart = { type: 'URBANISE', areas: [a] }
    const got = cityDone ? null : plan.outcome(single)
    if (got) {
      const after = got.game.areas[a].city
      push(a, { area: a, part: single, kind: 'city', before, after, tags: cityTags(a, before, after) })
    }
    // A second fertile area beside one already planned: one click turns it into the pair.
    if (planned && planned.type === 'URBANISE' && planned.areas.length === 1 && planned.areas[0] !== a && !cityDone) {
      const pair: CivilisePart = { type: 'URBANISE', areas: [planned.areas[0], a] }
      const ok = plan.error ? null : plan.outcomeOf(plan.parts.map((p) => (p === planned ? pair : p)))
      if (ok) {
        const bt = t.g.areas[a]?.city ?? 0
        const at = ok.game.areas[a].city
        push(a, { area: a, part: pair, kind: 'pair', before: bt, after: at, with: planned.areas[0], oneOfTwo: true, tags: [...cityTags(a, bt, at), ...fertileTag(a), ...fertileTag(planned.areas[0])] })
      }
    }
    for (const what of ['city', 'fort'] as const) {
      const b = builders.length ? builderFor(ctx, e, a, what, []) : undefined
      if (b) {
        const part: CivilisePart = { type: 'BUILDER', area: a, what }
        const r = plan.outcome(part)
        if (!r) continue
        const after = r.game.areas[a].city
        // The same city by the plain Urbanise would only be a second button for it (see the top of this file).
        if (what === 'city' && reach.get(b.id) === 1) out.set(a, (out.get(a) ?? []).filter((o) => o.after !== after))
        const why = what === 'fort' ? `${b.name} (Builder) in ${t.areaName(a)}: builds a fort (08.046)` : `${b.name} (Builder) in ${t.areaName(b.area)}: a city of its own, up to one age early (08.046)`
        push(a, { area: a, part, kind: what, before, after: what === 'fort' ? before : after, tags: [{ text: b.id === golden?.id ? 'Golden Age' : 'Builder', title: why, ...(b.id === golden?.id ? {} : { leader: b }) }, ...(what === 'city' ? cityTags(a, before, after, true) : [])] })
      }
    }
  }
  // One fertile area alone is no pair, so it is only marked beside another.
  const fertile = [...out.values()].flat().filter((o) => o.kind === 'city' && o.part.type === 'URBANISE' && fertileToUrbanise(ctx, e, o.area))
  if (fertile.length > 1)
    for (const o of fertile) {
      o.oneOfTwo = true
      o.tags.push(...fertileTag(o.area).filter((x) => !o.tags.some((y) => y.title === x.title)))
    }
  return out
}

/** The areas whose city was built or improved this Civilise, the plan so far included (08.046). */
function urbanisedIn(plan: NonNullable<Table['civilising']>): AreaId[] {
  const s = plan.preview.game.step
  return s.kind === 'civilise' ? s.urbanised : []
}

/**
 * Why Urbanise offers nothing for an area of the civilising empire (shown
 * when an area has no option): Barbarians build no cities, a disordered area
 * can't be urbanised (08.042; with what removing the disorder would cost), a
 * city already as large as the empire's age allows (08.044). Empty when every
 * area has an option.
 */
export function urbaniseBlocked(t: Table): { area: AreaId | null; why: string }[] {
  const plan = t.civilising
  const s = t.g.step
  if (!plan || s.kind !== 'civilise' || !s.empireId) return []
  const g = plan.preview.game
  const e = g.empires[s.empireId]
  if (!e) return []
  const ctx = contextFor(plan.preview, null)
  if (isBarbarian(ctx, e)) return [{ area: null, why: `The ${e.name} are Barbarians: they build no cities (08.042).` }]
  if (s.urbanised.length) return [{ area: null, why: 'The empire has already urbanised this Civilise.' }]
  const options = urbaniseOptions(t)
  const age = ageOfEmpire(e)
  const done = urbanisedIn(plan)
  const out: { area: AreaId | null; why: string }[] = []
  for (const a of landAreasOf(ctx, e.id)) {
    if (options.has(a)) continue
    const st = g.areas[a]
    if (done.includes(a)) out.push({ area: a, why: 'its city was built or improved this action (08.046)' })
    else if (st.disordered) {
      const cost = disorderCost(ctx, e, [a])
      out.push({ area: a, why: `disordered (08.042): removing it costs $${cost}${cost > e.money ? `, the treasury has $${e.money}` : ' (Remove disorder, above)'}` })
    } else if (st.city > 0 && nextCityValue(st.city) > Math.max(maxCityValue(age), st.city)) out.push({ area: a, why: `city ${st.city} is the largest age ${age} allows (08.044)` })
    else out.push({ area: a, why: 'not possible now' })
  }
  return out
}

