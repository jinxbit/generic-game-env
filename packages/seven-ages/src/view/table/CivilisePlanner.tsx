// Civilise on the map table: the nine parts in the rulebook's order, each
// with what this empire could do there as buttons. A click adds it to the
// plan (useCivilisePlan.ts); the plan is listed with ✕ to drop a part, the map
// shows the game as the plan leaves it, and one button sends it all and ends
// Civilise. Choices that need an area take it from the map or from the
// buttons; anything the rules would refuse isn't offered, or is faded with
// the reason.

import { useState, type ReactNode } from 'react'
import { ARTEFACT_BY_ID } from '../../data/artefacts.ts'
import { cardById } from '../../data/cards/index.ts'
import { UNIT_TYPES } from '../../data/units.ts'
import { artefactOnMap, describeStage, disorderCost } from '../../engine/civilise.ts'
import { contextFor } from '../../rules.ts'
import { ageOfEmpire, areasOf, landAreasOf, religionsOf, UNIT_TYPE } from '../../engine/query.ts'
import type { AreaId, CivilisePart, Empire, EmpireId, Religion } from '../../types.ts'
import type { Table } from './context.ts'
import { Restored } from './Restored.tsx'
import { PART_STAGE } from './useCivilisePlan.ts'

const btn = 'rounded border border-neutral-600 px-2 py-1 text-xs text-neutral-100 hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-35'
const on = 'rounded border border-amber-400 bg-amber-900/60 px-2 py-1 text-xs text-amber-100'
const cap = (s: string) => s[0].toUpperCase() + s.slice(1)

const STAGE_TITLE = ['Cards: artefacts', 'Leaders', 'Adopt a religion or government', 'Discard a religion or government', 'Modernise units', 'Remove disorder', 'Urbanise', 'Temples', 'Homeland']

/** One plan part, as words. */
function describePart(t: Table, p: CivilisePart): string {
  const area = t.areaName
  switch (p.type) {
    case 'PLAY_ARTEFACT':
      return `Play ${ARTEFACT_BY_ID[cardById(p.cardId).artefact]?.name ?? 'an artefact'} on ${t.empireName(p.empireId)}${p.area ? ` in ${area(p.area)}` : ''}${p.secondEmpireId ? ` with ${t.empireName(p.secondEmpireId)}` : ''}`
    case 'REMOVE_LEADER':
      return `Retire ${t.g.leaders[p.leaderId]?.name ?? 'a leader'}`
    case 'PROMOTE_NAMED':
      return `Promote ${p.name} in ${area(p.area)}`
    case 'DRAW_LEADER':
      return 'Draw a leader'
    case 'KEEP_LEADER':
      return p.keep ? `Keep the leader${p.area ? ` in ${area(p.area)}` : ''}` : 'Return the leader'
    case 'ADOPT':
      return `Adopt ${ARTEFACT_BY_ID[p.artefact]?.name ?? p.artefact} from ${t.empireName(p.fromEmpireId)}`
    case 'PLACE_HOLY_WAR':
      return `Holy war on ${area(p.area)}`
    case 'DISCARD_FAITH':
      return `Discard ${ARTEFACT_BY_ID[p.artefact]?.name ?? p.artefact}${p.cardId ? ' with its card' : ''}`
    case 'VOTE_DEFENDER':
      return 'Vote against the Defender of the faith'
    case 'MODERNISE':
      return `Modernise ${p.unitIds.length} to ${UNIT_TYPE[p.toType]?.name ?? p.toType}`
    case 'PAY_DISORDER':
      return `Pay off disorder in ${p.areas.map(area).join(', ')}`
    case 'FREE_DISORDER':
      return p.via === 'greatPyramid' ? 'Great Pyramid calms its land' : `Summer Palace calms ${area(p.area)}`
    case 'URBANISE':
      return `Urbanise ${p.areas.map(area).join(' and ')}`
    case 'BUILDER':
      return `Builder: ${p.what} in ${area(p.area)}`
    case 'BUILD_TEMPLE':
      return `Temple of ${cap(p.religion)} in ${area(p.area)}`
    case 'DESTROY_TEMPLE':
      return `Tear down the temple in ${area(p.area)}`
    case 'SET_HOMELAND':
      return 'Make the capital the homeland'
  }
}

/** A button that adds one part to the plan — shown only when the rules would accept it after the plan so far. */
function Add({ t, part, children }: { t: Table; part: CivilisePart; children: ReactNode }) {
  const plan = t.civilising!
  if (plan.check(part)) return null
  return (
    <button type="button" className={btn} onClick={() => plan.add(part)}>
      {children}
    </button>
  )
}

function Section({ n, now, children }: { n: number; now: number; children: ReactNode }) {
  const state = n < now ? 'past' : n === now ? 'now' : 'later'
  return (
    <section className={`rounded border px-2 py-1.5 ${state === 'now' ? 'border-amber-600/70' : 'border-neutral-800'} ${state === 'past' ? 'opacity-50' : ''}`}>
      <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-neutral-300">
        <span className="w-4 text-center text-neutral-500">{state === 'past' ? '✓' : n + 1}</span>
        {STAGE_TITLE[n] ?? describeStage(n)}
        {state === 'past' && <span className="font-normal text-neutral-500">· passed</span>}
      </div>
      <div className="flex flex-wrap gap-1 empty:before:text-xs empty:before:text-neutral-500 empty:before:content-['Nothing_to_do_here.']">{children}</div>
    </section>
  )
}

/** Cards: an artefact from the hand — the card, the empire it goes on, then its area(s) if it goes on the map. */
function ArtefactPicker({ t, e }: { t: Table; e: Empire }) {
  const g = t.civilising!.preview.game
  const ctx = contextFor(t.civilising!.preview, null)
  const [pick, setPick] = useState<{ card: number | null; on: EmpireId | null; area: AreaId | null; second: EmpireId | null }>({ card: null, on: null, area: null, second: null })
  const hand = (t.me ? g.players[t.me]?.hand ?? [] : []).filter((c) => c && ARTEFACT_BY_ID[cardById(c).artefact])
  if (!hand.length) return <span className="text-xs text-neutral-500">No artefact in your hand.</span>
  const card = pick.card ? cardById(pick.card) : null
  const def = card ? ARTEFACT_BY_ID[card.artefact] : null
  const target = pick.on ? g.empires[pick.on] : null
  const onMap = def ? artefactOnMap(ctx, def) : false
  const treaty = def?.id === 'peaceTreaty' && t.state.options.artefactEffects
  const empires = [e, ...Object.values(g.empires).filter((x) => x.id !== e.id)]
  const part = (area?: AreaId, second?: EmpireId, secondArea?: AreaId): CivilisePart => ({ type: 'PLAY_ARTEFACT', cardId: pick.card!, empireId: pick.on!, ...(area ? { area } : {}), ...(second ? { secondEmpireId: second } : {}), ...(secondArea ? { secondArea } : {}) })
  const reset = () => setPick({ card: null, on: null, area: null, second: null })
  return (
    <div className="flex w-full flex-col gap-1">
      <div className="flex flex-wrap gap-1">
        {hand.map((c) => (
          <button key={c} type="button" className={pick.card === c ? on : btn} onClick={() => setPick({ card: pick.card === c ? null : c, on: null, area: null, second: null })}>
            {ARTEFACT_BY_ID[cardById(c).artefact]?.name}
          </button>
        ))}
      </div>
      {card && (
        <div className="flex flex-wrap items-center gap-1 pl-3">
          <span className="text-[11px] text-neutral-500">on</span>
          {empires.map((x) => (
            <button key={x.id} type="button" className={pick.on === x.id ? on : btn} onClick={() => setPick({ ...pick, on: x.id, area: null, second: null })}>
              {x.name}
            </button>
          ))}
        </div>
      )}
      {card && target && !onMap && !treaty && (
        <div className="pl-3">
          <Add t={t} part={part()}>
            + {def?.name} on {target.name}
          </Add>
        </div>
      )}
      {card && target && onMap && !treaty && (
        <div className="flex flex-wrap items-center gap-1 pl-3">
          <span className="text-[11px] text-neutral-500">in</span>
          {landAreasOf(ctx, target.id).map((a) => (
            <Add key={a} t={t} part={part(a)}>
              {t.areaName(a)}
            </Add>
          ))}
        </div>
      )}
      {card && target && treaty && (
        <div className="flex flex-col gap-1 pl-3">
          <div className="flex flex-wrap items-center gap-1">
            <span className="text-[11px] text-neutral-500">its area</span>
            {landAreasOf(ctx, target.id).map((a) => (
              <button key={a} type="button" className={pick.area === a ? on : btn} onClick={() => setPick({ ...pick, area: a })}>
                {t.areaName(a)}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1">
            <span className="text-[11px] text-neutral-500">with</span>
            {Object.values(g.empires)
              .filter((x) => x.id !== target.id)
              .map((x) => (
                <button key={x.id} type="button" className={pick.second === x.id ? on : btn} onClick={() => setPick({ ...pick, second: x.id })}>
                  {x.name}
                </button>
              ))}
          </div>
          {pick.area && pick.second && (
            <div className="flex flex-wrap items-center gap-1">
              <span className="text-[11px] text-neutral-500">their area</span>
              {landAreasOf(ctx, pick.second).map((a) => (
                <Add key={a} t={t} part={part(pick.area!, pick.second!, a)}>
                  {t.areaName(a)}
                </Add>
              ))}
            </div>
          )}
        </div>
      )}
      {card && (
        <button type="button" className="self-start text-[11px] text-neutral-500 underline" onClick={reset}>
          cancel
        </button>
      )}
    </div>
  )
}

/** Modernise: per kind of unit, how many and into what. */
function ModernisePicker({ t, e }: { t: Table; e: Empire }) {
  const g = t.civilising!.preview.game
  const [count, setCount] = useState<Record<string, number>>({})
  const planned = new Set(t.civilising!.parts.flatMap((p) => (p.type === 'MODERNISE' ? p.unitIds : [])))
  const units = Object.values(g.units).filter((u) => u.empireId === e.id && !planned.has(u.id))
  const types = [...new Set(units.map((u) => u.type))]
  // Only the kinds of unit with something legal to become (tried with all of them).
  const rows = types
    .map((type) => {
      const of = units.filter((u) => u.type === type)
      const from = UNIT_TYPE[type]
      const into = UNIT_TYPES.filter((x) => x.line === from?.line && x.id !== type && !t.civilising!.check({ type: 'MODERNISE', unitIds: of.map((u) => u.id), toType: x.id }))
      return { type, of, from, into }
    })
    .filter((r) => r.into.length)
  if (!rows.length) return null
  return (
    <div className="flex w-full flex-col gap-1">
      {rows.map(({ type, of, from, into }) => {
        const n = Math.min(count[type] ?? of.length, of.length)
        return (
          <div key={type} className="flex flex-wrap items-center gap-1 text-xs">
            <button type="button" className={btn} disabled={n <= 1} onClick={() => setCount({ ...count, [type]: n - 1 })} aria-label="One fewer">
              −
            </button>
            <span className="w-24">
              {n} of {of.length} {from?.name}
            </span>
            <button type="button" className={btn} disabled={n >= of.length} onClick={() => setCount({ ...count, [type]: n + 1 })} aria-label="One more">
              +
            </button>
            <span className="text-neutral-500">→</span>
            {into.map((x) => (
              <Add key={x.id} t={t} part={{ type: 'MODERNISE', unitIds: of.slice(0, n).map((u) => u.id), toType: x.id }}>
                {x.name}
              </Add>
            ))}
          </div>
        )
      })}
    </div>
  )
}

/** Areas picked as a set (disorder to pay off, cities to found), then added as one part. */
function AreaSet({ t, areas, label, make, note }: { t: Table; areas: AreaId[]; label: (picked: AreaId[]) => string; make: (picked: AreaId[]) => CivilisePart; note?: (picked: AreaId[]) => string }) {
  const [picked, setPicked] = useState<AreaId[]>([])
  const live = picked.filter((a) => areas.includes(a))
  if (!areas.length) return null
  return (
    <div className="flex w-full flex-wrap items-center gap-1">
      {areas.map((a) => (
        <button key={a} type="button" className={live.includes(a) ? on : btn} onClick={() => setPicked(live.includes(a) ? live.filter((x) => x !== a) : [...live, a])}>
          {t.areaName(a)}
        </button>
      ))}
      {live.length > 0 && (
        <span onClick={() => setPicked([])}>
          <Add t={t} part={make(live)}>
            + {label(live)}
          </Add>
        </span>
      )}
      {live.length > 0 && note && <span className="text-[11px] text-neutral-500">{note(live)}</span>}
    </div>
  )
}

export function CivilisePlanner({ t }: { t: Table }) {
  const s = t.g.step
  const plan = t.civilising
  if (s.kind !== 'civilise') return null
  const e = s.empireId ? t.g.empires[s.empireId] : null
  // A leader drawn from the cup: keep it (somewhere) or put it back, before planning on.
  if (s.drawnLeader) {
    const ctx = t.ctx
    const where = e ? areasOf(ctx, e.id).filter((a) => Object.values(t.g.units).some((u) => u.empireId === e.id && u.area === a)) : []
    return (
      <div>
        <h3 className="text-base font-semibold">You drew {s.drawnLeader}</h3>
        <p className="mb-2 text-xs text-neutral-400">Keep it in an area with your units, or return it to the cup.</p>
        <div className="flex flex-wrap gap-1">
          {where.map((a) => (
            <button key={a} type="button" className={btn} disabled={t.submitting} onClick={() => t.act({ type: 'KEEP_LEADER', keep: true, area: a })}>
              ♛ Keep in {t.areaName(a)}
            </button>
          ))}
          <button type="button" className={btn} disabled={t.submitting} onClick={() => t.act({ type: 'KEEP_LEADER', keep: false })}>
            Return it
          </button>
        </div>
      </div>
    )
  }
  if (!plan) return null
  const g = plan.preview.game
  const ps = g.step.kind === 'civilise' ? g.step : s
  const now = ps.stage
  const pe = e ? g.empires[e.id] : null
  const ctx = contextFor(plan.preview, null)
  const leaders = pe ? Object.values(g.leaders).filter((l) => l.empireId === pe.id) : []
  const named = pe ? (cardById(pe.cardId).empire.namedLeaders ?? []).filter((l) => l.age === ageOfEmpire(pe) && !g.namedUsed.includes(l.name)) : []
  const withUnits = pe ? areasOf(ctx, pe.id).filter((a) => Object.values(g.units).some((u) => u.empireId === pe.id && u.area === a)) : []
  const faiths = pe ? pe.cardArtefacts.filter((id) => ARTEFACT_BY_ID[id]?.kind === 'religion' || ARTEFACT_BY_ID[id]?.kind === 'government') : []
  const adoptable = pe ? Object.values(g.empires).filter((x) => x.id !== pe.id).flatMap((x) => x.cardArtefacts.filter((id) => ARTEFACT_BY_ID[id]?.kind === 'religion' || ARTEFACT_BY_ID[id]?.kind === 'government').map((id) => ({ id, from: x }))) : []
  const disordered = pe ? areasOf(ctx, pe.id).filter((a) => g.areas[a].disordered) : []
  const land = pe ? landAreasOf(ctx, pe.id).filter((a) => !g.areas[a].disordered) : []
  const builders = pe ? leaders.filter((l) => l.types.includes('builder')) : []
  const religions: Religion[] = pe ? religionsOf(pe) : []
  const temples = pe ? areasOf(ctx, pe.id).filter((a) => g.areas[a].temple) : []
  const holyWarTargets = pe?.defenderOfFaith ? Object.entries(g.areas).filter(([, a]) => a.heldBy && a.heldBy !== 'kingdom' && a.heldBy !== pe.id && religionsOf(g.empires[a.heldBy] ?? ({ cardArtefacts: [] } as unknown as Empire))[0] && religionsOf(g.empires[a.heldBy])[0] !== pe.defenderOfFaith).map(([id]) => id) : []
  const handCards = t.me ? (g.players[t.me]?.hand ?? []) : []
  const submit = plan.action(true)
  return (
    <div className="flex flex-col gap-2">
      <div>
        <h3 className="text-base font-semibold">Civilise{e ? ` ${e.name}` : ''}</h3>
        <p className="text-xs text-neutral-400">Plan what to do — add, drop, change — then send it all at once. The map shows the plan’s result.</p>
      </div>
      <Section n={0} now={now}>
        {pe ? <ArtefactPicker t={t} e={pe} /> : <span className="text-xs text-neutral-500">This marker isn’t on an empire: cards only.</span>}
      </Section>
      {pe && (
        <>
          <Section n={1} now={now}>
            {leaders.map((l) => (
              <Add key={l.id} t={t} part={{ type: 'REMOVE_LEADER', leaderId: l.id }}>
                ✕ Retire {l.name}
              </Add>
            ))}
            {named.flatMap((l) =>
              withUnits.map((a) => (
                <Add key={`${l.name}-${a}`} t={t} part={{ type: 'PROMOTE_NAMED', name: l.name, area: a }}>
                  ♛ {l.name} in {t.areaName(a)}
                </Add>
              )),
            )}
            {!plan.check({ type: 'DRAW_LEADER' }) && (
              <button type="button" className={btn} disabled={t.submitting} title="Drawing is random: this sends your plan so far, then draws" onClick={() => t.onAction(plan.action(false, { type: 'DRAW_LEADER' }))}>
                ♛ Draw from the cup{plan.parts.length ? ' (sends the plan so far)' : ''}
              </button>
            )}
          </Section>
          <Section n={2} now={now}>
            {adoptable.map(({ id, from }) => (
              <Add key={`${id}-${from.id}`} t={t} part={{ type: 'ADOPT', artefact: id, fromEmpireId: from.id }}>
                Adopt {ARTEFACT_BY_ID[id]?.name} from {from.name}
              </Add>
            ))}
            {holyWarTargets.map((a) => (
              <Add key={a} t={t} part={{ type: 'PLACE_HOLY_WAR', area: a }}>
                ⚔ Holy war on {t.areaName(a)}
              </Add>
            ))}
          </Section>
          <Section n={3} now={now}>
            {faiths.map((id) => (
              <Add key={id} t={t} part={{ type: 'DISCARD_FAITH', artefact: id }}>
                Discard {ARTEFACT_BY_ID[id]?.name}
              </Add>
            ))}
            {faiths.flatMap((id) =>
              handCards
                .filter((c) => c && cardById(c).artefact === id)
                .map((c) => (
                  <Add key={`${id}-${c}`} t={t} part={{ type: 'DISCARD_FAITH', artefact: id, cardId: c }}>
                    Discard {ARTEFACT_BY_ID[id]?.name} with its card (no unrest)
                  </Add>
                )),
            )}
            <Add t={t} part={{ type: 'VOTE_DEFENDER' }}>
              Vote against the Defender
            </Add>
          </Section>
          <Section n={4} now={now}>
            <ModernisePicker t={t} e={pe} />
          </Section>
          <Section n={5} now={now}>
            <AreaSet t={t} areas={disordered} label={(a) => `Pay $${disorderCost(ctx, pe, a)}`} make={(a) => ({ type: 'PAY_DISORDER', areas: a })} note={() => `treasury $${pe.money}`} />
            {disordered.length > 0 && (
              <Add t={t} part={{ type: 'FREE_DISORDER', via: 'greatPyramid', area: disordered[0] }}>
                Great Pyramid calms its land
              </Add>
            )}
            {disordered.map((a) => (
              <Add key={a} t={t} part={{ type: 'FREE_DISORDER', via: 'summerPalace', area: a }}>
                Summer Palace: {t.areaName(a)}
              </Add>
            ))}
          </Section>
          <Section n={6} now={now}>
            <AreaSet t={t} areas={land} label={(a) => `Urbanise ${a.length === 1 ? t.areaName(a[0]) : `${a.length} areas`}`} make={(a) => ({ type: 'URBANISE', areas: a })} note={() => '1 area, or 2 fertile'} />
            {builders.flatMap((b) =>
              (['city', 'fort'] as const).map((what) => (
                <Add key={`${b.id}-${what}`} t={t} part={{ type: 'BUILDER', area: b.area, what }}>
                  {b.name}: {what} in {t.areaName(b.area)}
                </Add>
              )),
            )}
          </Section>
          {t.state.options.deusVult && (
            <Section n={7} now={now}>
              {religions.flatMap((r) =>
                land.map((a) => (
                  <Add key={`${r}-${a}`} t={t} part={{ type: 'BUILD_TEMPLE', area: a, religion: r }}>
                    Temple of {cap(r)} in {t.areaName(a)}
                  </Add>
                )),
              )}
              {temples.map((a) => (
                <Add key={a} t={t} part={{ type: 'DESTROY_TEMPLE', area: a }}>
                  Tear down the temple in {t.areaName(a)}
                </Add>
              ))}
            </Section>
          )}
          <Section n={8} now={now}>
            <Add t={t} part={{ type: 'SET_HOMELAND' }}>
              Make the capital the homeland
            </Add>
          </Section>
        </>
      )}
      <div className="rounded border border-neutral-700 bg-neutral-900 p-2">
        <div className="mb-1 text-xs font-semibold text-neutral-300">Your plan</div>
        <Restored show={plan.restored} onClear={plan.clear} />
        {plan.parts.length ? (
          <ol className="flex flex-col gap-0.5 text-xs">
            {plan.parts.map((p, i) => (
              <li key={i} className="flex items-center gap-1">
                <button type="button" className="rounded px-1 text-neutral-500 hover:text-rose-300" onClick={() => plan.remove(i)} aria-label={`Drop ${describePart(t, p)}`}>
                  ✕
                </button>
                <span className="text-neutral-500">{STAGE_TITLE[PART_STAGE[p.type]]?.split(':')[0]} ·</span> {describePart(t, p)}
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-xs text-neutral-500">Nothing planned: sending ends Civilise.</p>
        )}
        {plan.error && <p className="mt-1 text-xs text-rose-300">{plan.error}</p>}
        {g.lastEvents.length > 0 && plan.parts.length > 0 && (
          <div className="mt-1 border-t border-neutral-800 pt-1 text-[11px] text-neutral-400">
            {g.lastEvents.slice(-6).map((x, i) => (
              <div key={i}>{x}</div>
            ))}
          </div>
        )}
        <div className="mt-2 flex items-center gap-2">
          <button type="button" className="rounded bg-amber-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-amber-500 disabled:opacity-40" disabled={t.submitting || Boolean(plan.error)} onClick={() => t.onAction(submit)}>
            {plan.parts.length ? `Do ${plan.parts.length} thing${plan.parts.length === 1 ? '' : 's'} and end Civilise` : 'End Civilise'}
          </button>
          {plan.parts.length > 0 && (
            <button type="button" className={btn} onClick={plan.clear}>
              Clear
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
