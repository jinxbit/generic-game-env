// What a Civilise would let this empire do, asked before the marker is placed
// (Lior, 15 Dec 2026: "when long pressing the civilize button, show a pop up
// saying which actions are expected to be available"). The answer is the
// rules' own: the game as it stands now, with a Civilise of this empire begun
// on it (a made-up step, never sent), and every part the Civilise planner
// could offer tried there alone through applyAction — the same dry run the
// planner makes (./useCivilisePlan.ts). So it is a forecast, not a promise:
// money, units and hands change before the marker flips (Production first,
// a war, a card played), and the parts are tried one by one, not together.

import { createRandom } from '@game-platform/sdk'
import { ARTEFACT_BY_ID } from '../../data/artefacts.ts'
import { cardById } from '../../data/cards/index.ts'
import { UNIT_TYPES } from '../../data/units.ts'
import { artefactOnMap, artefactProblem, leaderOutlook, treatyProblem } from '../../engine/civilise.ts'
import { areasOf, isDowngrade, landAreasOf, religionsOf, UNIT_TYPE } from '../../engine/query.ts'
import { contextFor, gameDefinition, type GameState } from '../../rules.ts'
import type { AreaId, CivilisePart, Empire, EmpireId, PlayerId } from '../../types.ts'
import { eventTargets, playableEventCards } from '../eventTargets.ts'

export interface OutlookPart {
  /** The Civilise part (0 cards … 8 homeland, engine/civilise.ts STAGES). */
  stage: number
  /** The row's title when it isn't the part's own (OUTLOOK_TITLE): part 0 has an Events and an Artefacts row. */
  title?: string
  items: string[]
  /** The items that can go on the civilising empire itself (part 0's cards). */
  own?: string[]
  /** The items that are a step back (part 4's downgrades), shown in red. */
  down?: string[]
}

export interface CiviliseOutlook {
  parts: OutlookPart[]
  money: number
}

export const OUTLOOK_TITLE = ['Cards', 'Leaders', 'Adopt', 'Discard', 'Modernise', 'Disorder', 'Urbanise', 'Temples', 'Homeland']

/** The game as it would be with a Civilise of this empire just begun (nothing sent). */
export function civilisingState(state: GameState, me: PlayerId, empireId: EmpireId): GameState {
  const step = { kind: 'civilise' as const, marker: 'outlook', player: me, empireId, stage: 0, used: [], leaderDraws: 0, drawnLeader: null, urbanised: [] }
  return { ...state, game: { ...state.game, step }, activePlayerId: me, pendingPlayerIds: [me] }
}

const cache = new WeakMap<GameState, Map<string, CiviliseOutlook | null>>()

/** What a Civilise of this empire could do now, part by part (null for an empire that isn't yours or a finished game). Cached per state object. */
export function civiliseOutlook(state: GameState, me: PlayerId, empireId: EmpireId, names: { area: (a: AreaId) => string; empire: (e: EmpireId) => string }): CiviliseOutlook | null {
  let seen = cache.get(state)
  if (!seen) cache.set(state, (seen = new Map()))
  const key = `${me}|${empireId}`
  if (!seen.has(key)) seen.set(key, outlookOf(state, me, empireId, names))
  return seen.get(key)!
}

function outlookOf(state: GameState, me: PlayerId, empireId: EmpireId, names: { area: (a: AreaId) => string; empire: (e: EmpireId) => string }): CiviliseOutlook | null {
  if (state.status !== 'active') return null
  const hypo = civilisingState(state, me, empireId)
  const g = hypo.game
  const e = g.empires[empireId]
  if (!e || e.owner !== me) return null
  const ctx = contextFor(hypo, null)
  const random = createRandom('civilise-outlook', state.actionHistory.length)
  /** The game this part leaves, or null when the rules refuse it. */
  const run = (part: CivilisePart): GameState | null => {
    try {
      const r = gameDefinition.applyAction(hypo, { type: 'CIVILISE', playerId: me, parts: [part], end: false }, random)
      return r.ok ? r.state : null
    } catch {
      return null
    }
  }
  const ok = (part: CivilisePart) => run(part) !== null
  const parts: OutlookPart[] = []
  // One entry per part and title (adopting and a holy war share one), so the popup can key rows by them.
  const add = (stage: number, items: string[], title?: string, own?: string[], down?: string[]) => {
    if (!items.length) return
    const at = parts.find((p) => p.stage === stage && p.title === title)
    if (at) at.items.push(...items)
    else parts.push({ stage, items, ...(title ? { title } : {}), ...(own?.length ? { own } : {}), ...(down?.length ? { down } : {}) })
  }
  const hand = [...new Set((g.players[me]?.hand ?? []).filter((c): c is number => Boolean(c)))]

  // 0 cards: the events playable in Civilise and the artefacts in hand that could go
  // somewhere, by name only (Lior, 19 Dec 2026: "just list the playable events and
  // artifacts instead of also showing on who they can be played. Do indicate if they can be
  // played on the executing empire"). Those it can aim at itself come first and are marked
  // (`own`); an event counts when it may name the empire or one of its areas.
  const ownAreas = new Set(areasOf(ctx, e.id))
  const events: string[] = []
  const ownEvents: string[] = []
  for (const c of playableEventCards(hypo, me, 'civilise')) {
    const name = cardById(c).event.name
    const to = eventTargets(hypo, me, c)
    if (!to.free && (to.empires.includes(e.id) || to.areas.some((a) => ownAreas.has(a)))) ownEvents.push(name)
    else events.push(name)
  }
  const artefacts: string[] = []
  const ownArtefacts: string[] = []
  const others = Object.values(g.empires).filter((x) => x.id !== e.id)
  for (const c of hand) {
    const def = ARTEFACT_BY_ID[cardById(c).artefact]
    if (!def) continue
    const onMap = artefactOnMap(ctx, def)
    const treaty = def.id === 'peaceTreaty' && state.options.artefactEffects
    const fits = (x: Empire) =>
      (onMap || treaty ? landAreasOf(ctx, x.id) : [undefined]).some((a) => !artefactProblem(ctx, def, x, { area: a }) && (treaty ? Object.values(g.empires).some((y) => y.id !== x.id && !treatyProblem(ctx, x, y)) : ok({ type: 'PLAY_ARTEFACT', cardId: c, empireId: x.id, ...(a ? { area: a } : {}) })))
    if (fits(e)) ownArtefacts.push(def.name)
    else if (others.some(fits)) artefacts.push(def.name)
  }
  add(0, [...ownEvents, ...events], 'Events', ownEvents)
  add(0, [...ownArtefacts, ...artefacts], 'Artefacts', ownArtefacts)

  // 1 leaders: retire, raise a named one (somewhere it would go), draw from the cup.
  const leaders: string[] = []
  const outlook = leaderOutlook(ctx, e)
  const mine = Object.values(g.leaders).filter((l) => l.empireId === e.id)
  leaders.push(`${mine.length} of ${outlook.number} leaders on the map`)
  if (mine.some((l) => ok({ type: 'REMOVE_LEADER', leaderId: l.id }))) leaders.push(`Retire ${mine.length === 1 ? (mine[0].named ? mine[0].name : 'the leader') : 'a leader'}`)
  const areas = areasOf(ctx, e.id)
  const raisable = outlook.named.filter((l) => areas.some((a) => ok({ type: 'PROMOTE_NAMED', name: l.name, area: a })))
  if (raisable.length) leaders.push(`Raise ${raisable.map((l) => l.name).join(', ')}`)
  if (ok({ type: 'DRAW_LEADER' })) leaders.push('Draw a leader from the cup')
  // Only the count: nothing to do there.
  if (leaders.length > 1) add(1, leaders)

  // 2 adopt: another empire's religion or government; a holy war.
  const faith = (id: string) => ARTEFACT_BY_ID[id]?.kind === 'religion' || ARTEFACT_BY_ID[id]?.kind === 'government'
  add(
    2,
    Object.values(g.empires)
      .filter((x) => x.id !== e.id)
      .flatMap((x) => x.cardArtefacts.filter(faith).filter((id) => ok({ type: 'ADOPT', artefact: id, fromEmpireId: x.id })))
      // Who it comes from changes nothing: one line per religion or government.
      .filter((id, i, all) => all.indexOf(id) === i)
      .map((id) => ARTEFACT_BY_ID[id].name),
  )
  add(
    2,
    Object.values(ARTEFACT_BY_ID)
      .filter((d) => d.kind === 'religion' && ok({ type: 'FOUND_RELIGION', artefact: d.id }))
      .map((d) => `Start ${d.name} (Religious leader)`),
  )
  if (e.defenderOfFaith) {
    const holy = Object.keys(g.areas).filter((a) => g.areas[a].heldBy && g.areas[a].heldBy !== e.id && g.areas[a].heldBy !== 'kingdom' && ok({ type: 'PLACE_HOLY_WAR', area: a }))
    if (holy.length) add(2, [`Holy war on ${holy.map(names.area).join(', ')}`])
  }

  // 3 discard: a religion or government of its own; a vote against the Defender.
  const discard = e.cardArtefacts.filter(faith).filter((id) => ok({ type: 'DISCARD_FAITH', artefact: id })).map((id) => `Discard ${ARTEFACT_BY_ID[id].name}`)
  if (ok({ type: 'VOTE_DEFENDER' })) discard.push('Vote against the Defender of the faith')
  add(3, discard)

  // 4 modernise: per kind of unit, what all of them could become.
  const units = Object.values(g.units).filter((u) => u.empireId === e.id)
  // One line each for what's newer and what's older, so the downgrade can be marked.
  const downgrades: string[] = []
  add(
    4,
    [...new Set(units.map((u) => u.type))].flatMap((type) => {
      const of = units.filter((u) => u.type === type).map((u) => u.id)
      const into = UNIT_TYPES.filter((x) => x.line === UNIT_TYPE[type]?.line && x.id !== type && ok({ type: 'MODERNISE', unitIds: of, toType: x.id }))
      const line = (to: typeof into) => (to.length ? [`${of.length} ${UNIT_TYPE[type]?.name} → ${to.map((x) => x.name).join(' or ')}`] : [])
      const down = line(into.filter((x) => isDowngrade(type, x.id)))
      downgrades.push(...down)
      return [...line(into.filter((x) => !isDowngrade(type, x.id))), ...down]
    }),
    undefined,
    undefined,
    downgrades,
  )

  // 5 disorder: pay it off area by area (at its price), or a wonder's free calm.
  const disordered = areas.filter((a) => g.areas[a]?.disordered)
  add(
    5,
    disordered.flatMap((a) => {
      const after = run({ type: 'PAY_DISORDER', areas: [a] })
      const free = ok({ type: 'FREE_DISORDER', via: 'summerPalace', area: a }) || ok({ type: 'FREE_DISORDER', via: 'greatPyramid', area: a })
      return after ? [`${names.area(a)}: pay $${e.money - (after.game.empires[e.id]?.money ?? e.money)}`] : free ? [`${names.area(a)}: free (wonder)`] : []
    }),
  )
  if (disordered.length && !parts.some((p) => p.stage === 5)) add(5, [`Can’t pay off the disorder in ${disordered.map(names.area).join(', ')}`])

  // 6 urbanise: each area alone, with the city it would make; a Builder's fort.
  const urban: string[] = []
  for (const a of landAreasOf(ctx, e.id)) {
    const after = run({ type: 'URBANISE', areas: [a] })
    if (after) {
      const before = g.areas[a]?.city ?? 0
      const now = after.game.areas[a]?.city ?? before
      urban.push(`${names.area(a)}: ${before ? `city ${before} → ${now}` : `new city ${now}`}`)
    } else if (ok({ type: 'BUILDER', area: a, what: 'city' })) urban.push(`${names.area(a)}: city (Builder)`)
    else if (ok({ type: 'BUILDER', area: a, what: 'fort' })) urban.push(`${names.area(a)}: fort (Builder)`)
  }
  add(6, urban)

  // 7 temples (Deus Vult!).
  if (state.options.deusVult) {
    const temples = religionsOf(e).flatMap((r) => {
      const where = landAreasOf(ctx, e.id).filter((a) => ok({ type: 'BUILD_TEMPLE', area: a, religion: r }))
      return where.length ? [`Temple of ${r[0].toUpperCase()}${r.slice(1)} in ${where.map(names.area).join(', ')}`] : []
    })
    add(7, temples)
  }

  // 8 homeland.
  if (ok({ type: 'SET_HOMELAND' })) add(8, ['Make the capital the homeland'])

  return { parts: parts.sort((x, y) => x.stage - y.stage), money: e.money }
}
