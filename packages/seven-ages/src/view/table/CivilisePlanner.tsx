// Civilise on the map table: the nine parts in the rulebook's order, each
// with what this empire could do there as buttons. A click adds it to the
// plan (useCivilisePlan.ts); the plan is pinned under the parts (./PlanDock.tsx)
// with ✕ to drop a part, the map shows the game as the plan leaves it, and one
// button sends it all and ends Civilise. Choices that need an area take it from the map or from the
// buttons; anything the rules would refuse isn't offered, or is faded with
// the reason.

import { reactionPossible } from '../../engine/reactions.ts'
import { useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { ARTEFACT_BY_ID } from '../../data/artefacts.ts'
import { cardById } from '../../data/cards/index.ts'
import { UNIT_TYPES } from '../../data/units.ts'
import { artefactEndsGame, artefactOnMap, artefactProblem, describeStage, leaderOutlook, treatyProblem } from '../../engine/civilise.ts'
import { contextFor } from '../../rules.ts'
import { religiousValue } from '../../engine/harvest.ts'
import { areasOf, isDowngrade, landAreasOf, religionsOf, UNIT_TYPE } from '../../engine/query.ts'
import type { AreaId, CivilisePart, Empire, EmpireId, Leader, LeaderType, Religion, Unit } from '../../types.ts'
import { LEADER_CUP } from '../../data/leaders.ts'
import { LeaderChip, LeaderTags, leaderTypesText } from '../LeaderTags.tsx'
import { placeAt, placingAreas } from './leaderPlacing.ts'
import type { Table } from './context.ts'
import { problem } from '../probe.ts'
import { PlanDock, PlanFlow } from './PlanDock.tsx'
import { PlanHeading } from './PlanNote.tsx'
import { IncomeChange } from './IncomeChange.tsx'
import { ReligionStandings } from './Religions.tsx'
import { FertileIcon } from '../landMarks.tsx'
import { groupAreasByRegion } from '../areaGroups.ts'
import { AreaButton, AreaTag } from './AreaButton.tsx'
import { HighlightAreas } from './AreaList.tsx'
import { areaHover } from './areaHover.ts'
import { holyWarAreas } from './holyWarAreas.ts'
import { empireHover } from './EmpireTip.tsx'
import { empireButton } from '../empireButton.ts'
import { optionText, urbaniseBlocked, urbaniseOptions } from './urbaniseOptions.ts'
import { PART_STAGE } from './useCivilisePlan.ts'
import { EventPicker } from './EventPicker.tsx'
import { eventCards, eventChoiceLabel } from '../eventTargets.ts'
import { cardOf, eventOnCard } from '../../playedCard.ts'
import { cardHover } from './CardTip.tsx'
import { ArtefactBadge, ArtefactDetails, ArtefactEffect } from '../ArtefactBadge.tsx'
import { Tooltip } from '../tooltip.tsx'
import { EmpireSides } from './EmpireSides.tsx'
import { FaithRows } from './FaithRows.tsx'
import { WhyNotButton } from './WhyNot.tsx'

/** A button that picks an empire, with a band of its colour. */
const empireBtn = (e: Empire) => {
  const look = empireButton(e.counterSet)
  return { className: `${look.className} px-2 py-1 text-xs`, style: look.style }
}
const btn = 'rounded border border-neutral-600 px-2 py-1 text-xs text-neutral-100 hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-35'
/** The same button for a step back (a modernise that is really a downgrade): a faded red, not to draw the eye (Lior, 24 Dec 2026). */
const btnDown = 'rounded border border-red-900/70 px-2 py-1 text-xs text-red-300/70 hover:bg-red-950 disabled:cursor-not-allowed disabled:opacity-35'
const on = 'rounded border border-amber-400 bg-amber-900/60 px-2 py-1 text-xs text-amber-100'
const cap = (s: string) => s[0].toUpperCase() + s.slice(1)

const STAGE_TITLE = ['Cards: artefacts', 'Leaders', 'Adopt a religion or government', 'Discard a religion or government', 'Modernise units', 'Remove disorder', 'Urbanise', 'Temples', 'Homeland']

/** A city's value now and as the plan leaves it: ": city 1 → 3". */
function cityChange(t: Table, a: AreaId): string {
  const before = t.g.areas[a]?.city ?? 0
  const after = t.civilising?.preview.game.areas[a]?.city ?? before
  return after !== before ? `: city ${before || '—'} → ${after}` : ''
}

/** One plan part, as words. */
function describePart(t: Table, p: CivilisePart): string {
  const area = t.areaName
  switch (p.type) {
    case 'PLAY_ARTEFACT':
      return `Play ${ARTEFACT_BY_ID[cardById(p.cardId).artefact]?.name ?? 'an artefact'} (${cardOf(p.cardId)}) on ${t.empireName(p.empireId)}${p.area ? ` in ${area(p.area)}` : ''}${p.secondEmpireId ? ` with ${t.empireName(p.secondEmpireId)}` : ''}`
    case 'REMOVE_LEADER': {
      const l = t.g.leaders[p.leaderId]
      return `Retire ${l?.name ?? 'a leader'}${l?.types.length ? ` (${leaderTypesText(l.types)})` : ''}`
    }
    case 'PROMOTE_NAMED': {
      const types = namedTypes(t, p.name)
      return `Promote ${p.name}${types.length ? ` (${leaderTypesText(types)})` : ''} → ${area(p.area)}`
    }
    case 'DRAW_LEADER':
      return 'Draw a leader'
    case 'PLAY_EVENT': {
      const target = p.target ? (t.g.empires[p.target] ? t.empireName(p.target) : t.g.players[p.target] ? (t.state.players.find((x) => x.id === p.target)?.displayName ?? p.target) : area(p.target)) : null
      return `Play ${eventOnCard(p.cardId)}${target ? ` on ${target}` : ''}${p.choice ? ` (${UNIT_TYPE[p.choice]?.name ?? ARTEFACT_BY_ID[p.choice]?.name ?? (p.choice === 'disorder' ? 'remove disorder' : t.me ? eventChoiceLabel(t.state, t.me, p.cardId, p.target, p.choice) : p.choice)})` : ''}`
    }
    case 'KEEP_LEADER':
      return p.keep ? `Keep the leader${p.area ? ` in ${area(p.area)}` : ''}` : 'Return the leader'
    case 'ADOPT':
      return `Adopt ${ARTEFACT_BY_ID[p.artefact]?.name ?? p.artefact}`
    case 'FOUND_RELIGION':
      return `Start ${ARTEFACT_BY_ID[p.artefact]?.name ?? p.artefact} (Religious leader)`
    case 'PLACE_HOLY_WAR':
      return `Holy war on ${area(p.area)}`
    case 'DISCARD_FAITH':
      return `Discard ${ARTEFACT_BY_ID[p.artefact]?.name ?? p.artefact}${p.cardId ? ` with the ${cardOf(p.cardId)}` : ''}`
    case 'VOTE_DEFENDER':
      return 'Vote against the Defender of the faith'
    case 'MODERNISE':
      return `Modernise ${p.unitIds.length} to ${UNIT_TYPE[p.toType]?.name ?? p.toType}`
    case 'REFORM':
      return `Reform ${p.unitIds.length} as ${UNIT_TYPE[p.toType]?.name ?? p.toType}`
    case 'PAY_DISORDER':
      return `Pay off disorder in ${p.areas.map(area).join(', ')}`
    case 'FREE_DISORDER':
      return p.via === 'greatPyramid' ? 'Great Pyramid calms its land' : `Summer Palace calms ${area(p.area)}`
    case 'URBANISE':
      return `Urbanise ${p.areas.map((a) => `${area(a)}${cityChange(t, a)}`).join(' and ')}`
    case 'BUILDER':
      return `Builder: ${p.what} in ${area(p.area)}${p.what === 'city' ? cityChange(t, p.area) : ''}`
    case 'BUILD_TEMPLE':
      return `Temple of ${cap(p.religion)} in ${area(p.area)}`
    case 'DESTROY_TEMPLE':
      return `Tear down the temple in ${area(p.area)}`
    case 'SET_HOMELAND':
      return 'Make the capital the homeland'
  }
}

/** The area a plan part is about, if one (for its hover card and right-click). */
function partArea(p: CivilisePart, t: Table): AreaId | undefined {
  if (p.type === 'REMOVE_LEADER') return t.g.leaders[p.leaderId]?.area
  if ('area' in p && typeof p.area === 'string') return p.area
  if ('areas' in p && p.areas.length === 1) return p.areas[0]
  return undefined
}

/**
 * The religion pop-up: hovering (a long press on a phone) what `on` is spread
 * on shows `card`; `tip` is the pop-up, to render beside it. Nothing without a card.
 */
function useFaithTip(card: ReactNode) {
  const [at, setAt] = useState<{ x: number; y: number; anchor: Element } | null>(null)
  if (!card) return { on: {}, tip: null }
  return {
    on: { onMouseMove: (ev: MouseEvent) => setAt({ x: ev.clientX, y: ev.clientY, anchor: ev.currentTarget }), onMouseLeave: () => setAt(null), onMouseDown: () => setAt(null) },
    tip: at && (
      <Tooltip x={at.x} y={at.y} anchor={at.anchor} onGone={() => setAt(null)}>
        {card}
      </Tooltip>
    ),
  }
}

/**
 * A religion by name in the temple section, with how the empires stand in it as its
 * pop-up (./Religions.tsx ReligionStandings): a button to pick it
 * (`onPick`), or just its name. `inButton`: the name is inside an area's button, whose own
 * hover card gives way to the religion's while the name is pointed at.
 */
function ReligionPick({ t, e, religion, onPick, inButton = false }: { t: Table; e: Empire; religion: Religion; onPick?: () => void; inButton?: boolean }) {
  const tip = useFaithTip(<ReligionStandings t={t} religion={religion} empire={e.id} />)
  const faith = inButton
    ? {
        ...tip,
        on: {
          ...tip.on,
          onMouseMove: (ev: MouseEvent) => {
            ev.stopPropagation()
            t.setPeek(null)
            tip.on.onMouseMove?.(ev)
          },
        },
      }
    : tip
  const inside = (
    <>
      {cap(religion)}
      {faith.tip}
    </>
  )
  return onPick ? (
    <button type="button" className={btn} onClick={onPick} {...faith.on}>
      {inside}
    </button>
  ) : (
    <span {...faith.on}>{inside}</span>
  )
}

/** The pop-up of a religion's or government's button: what it does, and what adopting, playing or discarding it does to the empire's income (./IncomeChange.tsx). */
function FaithCard({ t, part, artefact }: { t: Table; part: CivilisePart; artefact: string }) {
  const plan = t.civilising!
  const step = plan.preview.game.step
  const empireId = part.type === 'PLAY_ARTEFACT' ? part.empireId : step.kind === 'civilise' ? step.empireId : null
  const after = plan.outcome(part)
  return (
    <div className="flex w-72 flex-col gap-1 rounded-lg border border-neutral-700 bg-neutral-950/95 p-2 text-left text-xs leading-snug font-normal text-neutral-200 shadow-xl" role="tooltip">
      <ArtefactDetails id={artefact} />
      {empireId && after && <IncomeChange t={t} now={contextFor(plan.preview, null)} after={contextFor(after, null)} empireId={empireId} always={artefact === 'autocracy'} />}
    </div>
  )
}

/**
 * A button that adds one part to the plan — shown only when the rules would accept it after the plan so far.
 * `artefact`: the religion or government it adopts, plays or discards — hovering it (a long
 * press on a phone) shows what that faith does and how it changes the empire's income (FaithCard), in place of an area's hover card (Lior, 19 Dec 2026: "under adopt
 * religion, show in the buttons pop-up the religion's effects").
 * `place`: it puts something in an area — the standard area button (./AreaButton.tsx), `children` its tags.
 */
function Add({ t, part, artefact, down = false, place, children }: { t: Table; part: CivilisePart; artefact?: string; down?: boolean; place?: { area: AreaId; label: string }; children?: ReactNode }) {
  const plan = t.civilising!
  const faith = useFaithTip(artefact && <FaithCard t={t} part={part} artefact={artefact} />)
  if (plan.check(part)) return null
  // Hotseat (rules version 12): an artefact another player could cancel (Strange Omen) is sent with the plan so far.
  const answerable = part.type === 'PLAY_ARTEFACT' && Boolean(plan.preview.game.moreReactions) && Boolean(t.me) && reactionPossible(plan.preview.game, t.me!, part.cardId, true)
  // General AI and Internet end the game: never a step of a plan to go on with.
  const ends = part.type === 'PLAY_ARTEFACT' && artefactEndsGame({ g: plan.preview.game, opts: plan.preview.options }, cardById(part.cardId).artefact)
  const sends = answerable || ends
  const title = ends ? 'This ends the game: it sends your plan so far with it' : answerable ? 'Another player could cancel it: this sends your plan so far with it' : down ? 'A downgrade: the older side of the counter' : undefined
  const add = () => (sends ? t.onAction(plan.action(false, part)) : plan.add(part))
  if (place)
    return (
      <AreaButton t={t} area={place.area} label={`${place.label}${sends ? ' (sends the plan so far)' : ''}`} title={title} onClick={add}>
        {children}
        {sends && <AreaTag>sends the plan so far</AreaTag>}
      </AreaButton>
    )
  return (
    <button type="button" {...areaHover(t, partArea(part, t))} {...faith.on} className={down ? btnDown : btn} title={title} onClick={add}>
      {children}
      {ends ? ' (ends the game)' : answerable ? ' (sends the plan so far)' : ''}
      {faith.tip}
    </button>
  )
}

function Section({ n, now, title, children }: { n: number; now: number; title?: string; children: ReactNode }) {
  const state = n < now ? 'past' : n === now ? 'now' : 'later'
  return (
    <section className={`rounded border px-2 py-1.5 ${state === 'now' ? 'border-amber-600/70' : 'border-neutral-800'} ${state === 'past' ? 'opacity-50' : ''}`}>
      <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-neutral-300">
        <span className="w-4 text-center text-neutral-500">{state === 'past' ? '✓' : n + 1}</span>
        {title ?? STAGE_TITLE[n] ?? describeStage(n)}
        {state === 'past' && <span className="font-normal text-neutral-500">· passed</span>}
      </div>
      <div className="flex flex-wrap gap-1 empty:before:text-xs empty:before:text-neutral-500 empty:before:content-['Nothing_to_do_here.']">{children}</div>
    </section>
  )
}

/**
 * One choice of a multi-step pick (the artefact picker: card, empire, area):
 * a numbered question, and under it the choices. A step already answered
 * folds to its answer, with "change"; the step waiting for an answer has an
 * accent border, and when it appears it is scrolled into view and flashes
 * once (not with reduced motion) — players missed the area row when it was
 * just another row of buttons appearing under the last.
 */
function PickStep({ n, question, label, answer, onChange, children }: { n: number; question: string; label?: string; answer?: ReactNode; onChange?: () => void; children?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const active = answer === undefined
  useEffect(() => {
    const el = ref.current
    if (!el || !active || n === 1) return
    const reduce = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    el.scrollIntoView?.({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' })
    if (!reduce) el.animate?.([{ backgroundColor: 'rgba(245, 158, 11, 0.35)' }, { backgroundColor: 'rgba(245, 158, 11, 0)' }], { duration: 900, easing: 'ease-out' })
  }, [active, n])
  if (!active) {
    return (
      <div className="flex flex-wrap items-center gap-1.5 text-xs" data-pick-step={n} data-answered>
        <span className="text-neutral-500">{n}. {question}</span>
        <span className={`${on} flex items-center gap-1`}>✓ {answer}</span>
        {onChange && (
          <button type="button" className="text-[11px] text-neutral-500 underline hover:text-neutral-300" onClick={onChange}>
            change
          </button>
        )}
      </div>
    )
  }
  return (
    <div ref={ref} className="rounded-md border border-amber-500/70 bg-amber-950/20 px-2 py-1.5" data-pick-step={n} role="group" aria-label={label ?? question}>
      <div className="mb-1.5 text-xs font-semibold text-amber-200">
        {n}. {question}
      </div>
      <div className="flex flex-wrap items-center gap-1.5">{children}</div>
    </div>
  )
}

/** Areas a step leaves out, each with the rules' reason (one line per distinct reason). */
function Refused({ t, refused }: { t: Table; refused: { area: AreaId; why: string }[] }) {
  if (!refused.length) return null
  const byWhy = new Map<string, AreaId[]>()
  for (const r of refused) byWhy.set(r.why, [...(byWhy.get(r.why) ?? []), r.area])
  return (
    <div className="flex w-full flex-col gap-0.5">
      {[...byWhy].map(([why, areas]) => (
        <span key={why} className="text-[11px] text-rose-300">
          not {areas.map((a) => t.areaName(a)).join(', ')}: {why}
        </span>
      ))}
    </div>
  )
}

/**
 * Why no area of an empire takes an artefact, for its pop-up: one line per distinct reason, the
 * one holding in most areas first, with its areas named only when the reasons differ and the
 * reason doesn't name its area itself.
 */
export function blockedReasons(tried: { area?: AreaId; why: string }[], areaName: (a: AreaId) => string): string[] {
  const byWhy = new Map<string, AreaId[]>()
  for (const { area, why } of tried) byWhy.set(why, [...(byWhy.get(why) ?? []), ...(area ? [area] : [])])
  if (byWhy.size <= 1) return [...byWhy.keys()]
  return [...byWhy]
    .sort((a, b) => b[1].length - a[1].length)
    .map(([why, areas]) => {
      const names = areas.map(areaName)
      return !names.length || names.some((n) => why.includes(n)) ? why : `${names.join(', ')}: ${why}`
    })
}

/** A card played for its artefact: the artefact, then whose card it is, as the events name theirs (./EventPicker.tsx). */
function CardArtefact({ id }: { id: number }) {
  return (
    <>
      <ArtefactBadge card={id} className="font-semibold" /> <span className="text-[10px] font-semibold whitespace-nowrap text-neutral-200">· {cardOf(id)}</span>
    </>
  )
}

/**
 * Cards: an artefact from the hand — the card, the empire it goes on, then its
 * area(s) if it goes on the map, each a step of its own (PickStep). Only
 * artefacts the rules would take now are offered, each on the empires it
 * could go on, the unlikely side folded (./EmpireSides.tsx); an empire it can't
 * go on is a greyed button whose pop-up (hover or tap) says why (Lior,
 * 24 Dec 2026). Heresy's empires are grouped by religion (./FaithRows.tsx).
 * A cheap pre-filter with the engine's own `artefactProblem`,
 * then the plan's dry run (useCivilisePlan.ts `check`) on the first place
 * that passes it. An artefact for the map waits for its area like a named
 * leader (./leaderPlacing.ts): the areas are lit on the map and listed, and
 * either adds it. Each artefact names the card it is on, whose pop-up opens on
 * hover or a long press (Lior, 2 Jan 2027: "It should be clear which card is played").
 */
function ArtefactPicker({ t, e }: { t: Table; e: Empire }) {
  const plan = t.civilising!
  const g = plan.preview.game
  const ctx = useMemo(() => contextFor(plan.preview, null), [plan.preview])
  const [pick, setPick] = useState<{ card: number | null; on: EmpireId | null; area: AreaId | null; second: EmpireId | null }>({ card: null, on: null, area: null, second: null })
  // Hidden Treasure (c133): another empire's card artefact, offered as if in the hand.
  const ps = g.step
  const borrowed = ps.kind === 'civilise' ? ps.used.filter((u) => u.startsWith('borrow:')).map((u) => Number(u.slice('borrow:'.length))) : []
  const held = [...(t.me ? g.players[t.me]?.hand ?? [] : []), ...borrowed].filter((c): c is number => Boolean(c) && Boolean(ARTEFACT_BY_ID[cardById(c!).artefact]))
  const empires = [e, ...Object.values(g.empires).filter((x) => x.id !== e.id)]
  const effects = t.state.options.artefactEffects
  // Each held artefact card: the empires it could be played on now, and why not the others.
  const { targets, blocked } = useMemo(() => {
    const targets = new Map<number, EmpireId[]>()
    const blocked = new Map<number, Map<EmpireId, string[]>>()
    const name = (a: AreaId) => g.map.areas.find((x) => x.id === a)?.name ?? a
    for (const c of held) {
      const d = ARTEFACT_BY_ID[cardById(c).artefact]
      const map = artefactOnMap(ctx, d)
      const isTreaty = d.id === 'peaceTreaty' && effects
      /** Why the artefact can't go on the empire (in that area), or null when it can. */
      const why = (x: Empire, a: AreaId | undefined): string | null => {
        const p = artefactProblem(ctx, d, x, { area: a })
        if (p) return p
        if (!isTreaty) return plan.check({ type: 'PLAY_ARTEFACT', cardId: c, empireId: x.id, ...(a ? { area: a } : {}) })
        let first: string | null = null
        for (const y of Object.values(g.empires)) {
          const theirs = y.id === x.id ? undefined : landAreasOf(ctx, y.id).find((b) => !treatyProblem(ctx, x, y, b))
          if (!theirs) continue
          const w = plan.check({ type: 'PLAY_ARTEFACT', cardId: c, empireId: x.id, area: a, secondEmpireId: y.id, secondArea: theirs })
          if (!w) return null
          first ??= w
        }
        return first ?? (g.printedTreaty ? 'No other player’s empire in Range can sign it.' : 'No other empire to sign with.')
      }
      const ok: EmpireId[] = []
      const off = new Map<EmpireId, string[]>()
      for (const x of empires) {
        const areas = map || isTreaty ? landAreasOf(ctx, x.id) : [undefined]
        const tried: { area?: AreaId; why: string }[] = []
        const fits = areas.some((area) => {
          const w = why(x, area)
          if (w) tried.push({ area, why: w })
          return !w
        })
        if (fits) ok.push(x.id)
        else off.set(x.id, tried.length ? blockedReasons(tried, name) : [`${d.name} goes on a land area, and the ${x.name} have none.`])
      }
      targets.set(c, ok)
      blocked.set(c, off)
    }
    return { targets, blocked }
    // The plan's check is a function of its preview; `held` and `empires` are read from it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx, plan.preview, held.join(','), effects])
  const hand = held.filter((c) => targets.get(c)?.length)
  const card = pick.card && hand.includes(pick.card) ? cardById(pick.card) : null
  const def = card ? ARTEFACT_BY_ID[card.artefact] : null
  const onMap = def ? artefactOnMap(ctx, def) : false
  const treaty = def?.id === 'peaceTreaty' && effects
  // The empire: for a map artefact it is the placing (so the map lights its areas), else the local pick.
  const placing = t.placing?.kind === 'artefact' && card && t.placing.cardId === card.id ? t.placing : null
  const chosen = onMap && !treaty ? (placing?.empireId ?? null) : pick.on
  const target = card && chosen && targets.get(card.id)?.includes(chosen) ? g.empires[chosen] : null
  // A map artefact added from the map (or a part dropped) leaves a stale pick: start over.
  useEffect(() => {
    if (pick.card && !hand.includes(pick.card)) setPick({ card: null, on: null, area: null, second: null })
  }, [pick.card, hand])
  // Peace treaty (Lior, 20 Dec 2026: "the area selection buttons were not showing up"): an
  // area of either empire is offered only when the rules would take the treaty there, and the
  // others are named with the rules' reason (one artefact per area, 08.019…), so a pick can't
  // lead to an empty step.
  const treatyTry = (a: AreaId, y: EmpireId, b: AreaId) => (card && target ? plan.check({ type: 'PLAY_ARTEFACT', cardId: card.id, empireId: target.id, area: a, secondEmpireId: y, secondArea: b }) : 'no card')
  const sortAreas = (areas: AreaId[], why: (a: AreaId) => string | null) => {
    const ok: AreaId[] = []
    const refused: { area: AreaId; why: string }[] = []
    for (const a of areas) {
      const w = why(a)
      if (w) refused.push({ area: a, why: w })
      else ok.push(a)
    }
    return { ok, refused }
  }
  const treatyAreas =
    card && target && treaty
      ? sortAreas(landAreasOf(ctx, target.id), (a) => {
          let first: string | null = 'No other empire to sign with.'
          for (const y of Object.values(g.empires)) {
            const b = y.id === target.id ? undefined : landAreasOf(ctx, y.id).find((x) => !treatyProblem(ctx, target, y, x))
            if (!b) continue
            const w = treatyTry(a, y.id, b)
            if (!w) return null
            if (first === 'No other empire to sign with.') first = w
          }
          return first
        })
      : { ok: [], refused: [] }
  const theirAreas = card && target && treaty && pick.area && pick.second ? sortAreas(landAreasOf(ctx, pick.second), (b) => treatyTry(pick.area!, pick.second!, b)) : { ok: [], refused: [] }
  if (!held.length) return <span className="text-xs text-neutral-500">No artefact in your hand.</span>
  if (!hand.length) return <span className="text-xs text-neutral-500">No artefact in your hand can be played now.</span>
  const part = (area?: AreaId, second?: EmpireId, secondArea?: AreaId): CivilisePart => ({ type: 'PLAY_ARTEFACT', cardId: card!.id, empireId: target!.id, ...(area ? { area } : {}), ...(second ? { secondEmpireId: second } : {}), ...(secondArea ? { secondArea } : {}) })
  const unplace = () => {
    if (t.placing?.kind === 'artefact') t.setPlacing(null)
  }
  const reset = () => {
    unplace()
    setPick({ card: null, on: null, area: null, second: null })
  }
  const chooseEmpire = (x: EmpireId) => {
    if (onMap && !treaty) t.setPlacing({ kind: 'artefact', cardId: card!.id, empireId: x, name: def!.name })
    setPick({ ...pick, on: x, area: null, second: null })
  }
  const changeEmpire = () => {
    unplace()
    setPick({ ...pick, on: null, area: null, second: null })
  }
  const empireChoice = (x: Empire) =>
    targets.get(card!.id)?.includes(x.id) ? (
      <button key={x.id} type="button" {...empireHover(t, x.id)} {...empireBtn(x)} onClick={() => chooseEmpire(x.id)}>
        {x.name}
      </button>
    ) : (
      <WhyNotButton key={x.id} name={x.name} cant={`can’t take ${def!.name} now`} reasons={blocked.get(card!.id)?.get(x.id) ?? []} {...empireBtn(x)} />
    )
  const where = target && onMap && !treaty ? placingAreas(t) : []
  return (
    <div className="flex w-full flex-col gap-2">
      <PickStep n={1} question="Which artefact?" label="Artefacts you can play" answer={card ? <span {...cardHover(t, card.id)}><CardArtefact id={card.id} /></span> : undefined} onChange={reset}>
        <div className="grid w-full grid-cols-[repeat(auto-fill,minmax(min(13rem,100%),1fr))] gap-1.5">
          {hand.map((c) => (
            <button key={c} type="button" className={`${btn} text-left`} onClick={() => setPick({ card: c, on: null, area: null, second: null })} {...cardHover(t, c)} aria-label={`${ARTEFACT_BY_ID[cardById(c).artefact].name} (the ${cardOf(c)})`}>
              <CardArtefact id={c} />
              <span className="text-[10px] text-neutral-400"> · {cardById(c).event.name}{borrowed.includes(c) ? ' · through Hidden Treasure' : ''}</span>
              <ArtefactEffect card={c} />
            </button>
          ))}
        </div>
      </PickStep>
      {card && <ArtefactEffect id={card.artefact} lines={0} className="pl-3 text-[11px]" />}
      {card && (
        <PickStep key={`on-${card.id}`} n={2} question={`On which empire? (${def!.name})`} answer={target ? target.name : undefined} onChange={changeEmpire}>
          <EmpireSides
            t={t}
            empires={empires}
            harmful={def!.colour === 'red'}
            can={(x) => Boolean(targets.get(card.id)?.includes(x.id))}
            button={empireChoice}
            rows={def!.id === 'heresy' ? (of) => <FaithRows ctx={ctx} me={t.me} of={of} button={empireChoice} /> : undefined}
          />
        </PickStep>
      )}
      {card && target && !onMap && !treaty && (
        <PickStep key={`add-${card.id}-${target.id}`} n={3} question={artefactEndsGame({ g, opts: plan.preview.options }, card.artefact) ? 'Play it and end the game' : 'Add it to the plan'}>
          <Add t={t} part={part()} artefact={def?.kind === 'government' ? def.id : undefined}>
            + {def?.name} on {target.name}
            <PartDisorder t={t} part={part()} />
          </Add>
        </PickStep>
      )}
      {card && target && onMap && !treaty && (
        <PickStep key={`in-${card.id}-${target.id}`} n={3} question={`${def?.name}: in which ${target.name} area?`}>
          <HighlightAreas t={t} areas={where} of="where it can go" />
          {where.map((a) => (
            <AreaButton key={a} t={t} area={a} label={`${def?.name} in ${t.areaName(a)}`} onClick={() => placeAt(t, a)} />
          ))}
          {where.length === 0 && <span className="text-[11px] text-rose-300">no area of the {target.name} takes {def?.name} now</span>}
          <span className="text-[11px] text-neutral-400">· or click a lit area on the map</span>
        </PickStep>
      )}
      {card && target && treaty && (
        <>
          <PickStep key={`area-${target.id}`} n={3} question={`Which ${target.name} area?`} answer={pick.area ? t.areaName(pick.area) : undefined} onChange={() => setPick({ ...pick, area: null, second: null })}>
            <HighlightAreas t={t} areas={treatyAreas.ok} of={`${target.name} areas`} />
            {treatyAreas.ok.map((a) => (
              <AreaButton key={a} t={t} area={a} label={`${def?.name} in ${t.areaName(a)}`} onClick={() => setPick({ ...pick, area: a })} />
            ))}
            <Refused t={t} refused={treatyAreas.refused} />
          </PickStep>
          {pick.area && (
            <PickStep key={`with-${pick.area}`} n={4} question="With which empire?" answer={pick.second ? g.empires[pick.second]?.name : undefined} onChange={() => setPick({ ...pick, second: null })}>
              {Object.values(g.empires)
                .filter((x) => x.id !== target.id && !treatyProblem(ctx, target, x))
                .map((x) => (
                  <button key={x.id} type="button" {...empireHover(t, x.id)} {...empireBtn(x)} onClick={() => setPick({ ...pick, second: x.id })}>
                    {x.name}
                  </button>
                ))}
              {Object.values(g.empires).map((x) => {
                const why = x.id === target.id ? null : treatyProblem(ctx, target, x)
                return why && <span key={x.id} className="w-full text-[11px] text-rose-300">not the {x.name}: {why}</span>
              })}
            </PickStep>
          )}
          {pick.area && pick.second && (
            <PickStep key={`theirs-${pick.second}`} n={5} question={`In which ${g.empires[pick.second]?.name} area?`}>
              <HighlightAreas t={t} areas={theirAreas.ok} of={`${g.empires[pick.second]?.name} areas`} />
              {theirAreas.ok.map((a) => (
                <Add key={a} t={t} part={part(pick.area!, pick.second!, a)} place={{ area: a, label: `${def?.name} in ${t.areaName(a)}` }} />
              ))}
              <Refused t={t} refused={theirAreas.refused} />
            </PickStep>
          )}
        </>
      )}
      {card && (
        <button type="button" className="self-start text-[11px] text-neutral-500 underline" onClick={reset}>
          cancel
        </button>
      )}
    </div>
  )
}

/**
 * Reform the Army (c146): once played, per kind of unit in each area, how
 * many and into what — every type the rules would take there (up to 5 in
 * all, free).
 */
function ReformPicker({ t, e }: { t: Table; e: Empire }) {
  const g = t.civilising!.preview.game
  const s = g.step
  const [count, setCount] = useState<Record<string, number>>({})
  if (s.kind !== 'civilise' || !e.eventEffects?.some((x) => x.effect === 'reformArmy' && x.marker === s.marker)) return null
  const left = 5 - s.used.filter((u) => u === 'reform').length
  if (left <= 0) return <span className="text-xs text-neutral-500">Reform the Army: all 5 units replaced.</span>
  const planned = new Set(t.civilising!.parts.flatMap((p) => (p.type === 'REFORM' ? p.unitIds : [])))
  const units = Object.values(g.units).filter((u) => u.empireId === e.id && !planned.has(u.id))
  const groups = [...new Set(units.map((u) => `${u.area}|${u.type}`))].sort()
  const rows = groups
    .map((key) => {
      const [area, type] = key.split('|')
      const of = units.filter((u) => u.area === area && u.type === type)
      const into = UNIT_TYPES.filter((x) => x.id !== type && !['elephant', 'nuke', 'starwars'].includes(x.cls) && !t.civilising!.check({ type: 'REFORM', unitIds: [of[0].id], toType: x.id }))
      return { key, area, type, of, into }
    })
    .filter((r) => r.into.length)
  if (!rows.length) return <span className="text-xs text-neutral-500">Reform the Army: no unit can be replaced.</span>
  return (
    <div className="flex w-full flex-col gap-1">
      <div className="text-[11px] text-neutral-400">Reform the Army: replace up to {left} more unit{left === 1 ? '' : 's'}, free</div>
      {rows.map(({ key, area, type, of, into }) => {
        const n = Math.min(count[key] ?? 1, of.length, left)
        return (
          <div key={key} className="flex flex-wrap items-center gap-1 text-xs">
            <button type="button" className={btn} disabled={n <= 1} onClick={() => setCount({ ...count, [key]: n - 1 })} aria-label="One fewer">
              −
            </button>
            <span className="w-40" {...areaHover(t, area)}>
              {n} of {of.length} {UNIT_TYPE[type]?.name} in {t.areaName(area)}
            </span>
            <button type="button" className={btn} disabled={n >= Math.min(of.length, left)} onClick={() => setCount({ ...count, [key]: n + 1 })} aria-label="One more">
              +
            </button>
            <span className="text-neutral-500">→</span>
            {into.map((x) => (
              <Add key={x.id} t={t} part={{ type: 'REFORM', unitIds: of.slice(0, n).map((u) => u.id), toType: x.id }}>
                {x.name}
              </Add>
            ))}
          </div>
        )
      })}
    </div>
  )
}

/** One kind of unit of an empire, and what it may turn into. */
interface ModerniseRow {
  type: string
  of: Unit[]
  into: (typeof UNIT_TYPES)[number][]
}

/**
 * Modernise: per kind of unit, how many and into what. Downgrades are seldom
 * wanted, so they wait in a folded section of their own under the rest (Lior,
 * 26 Dec 2026), still in red (24 Dec 2026).
 */
function ModernisePicker({ t, e }: { t: Table; e: Empire }) {
  const g = t.civilising!.preview.game
  const planned = new Set(t.civilising!.parts.flatMap((p) => (p.type === 'MODERNISE' ? p.unitIds : [])))
  const units = Object.values(g.units).filter((u) => u.empireId === e.id && !planned.has(u.id))
  const types = [...new Set(units.map((u) => u.type))]
  // Only what is legal to become (tried with all the units of the kind).
  const rows: ModerniseRow[] = types.map((type) => {
    const of = units.filter((u) => u.type === type)
    const into = UNIT_TYPES.filter((x) => x.line === UNIT_TYPE[type]?.line && x.id !== type && !t.civilising!.check({ type: 'MODERNISE', unitIds: of.map((u) => u.id), toType: x.id }))
    return { type, of, into }
  })
  const pick = (down: boolean) => rows.map((r) => ({ ...r, into: r.into.filter((x) => isDowngrade(r.type, x.id) === down) })).filter((r) => r.into.length)
  const newer = pick(false)
  const older = pick(true)
  if (!newer.length && !older.length) return null
  return (
    <div className="flex w-full flex-col gap-1">
      {newer.length > 0 && <ModerniseRows t={t} rows={newer} />}
      {older.length > 0 && (
        <details className="w-full">
          <summary className="cursor-pointer py-1 text-[11px] text-neutral-400 hover:text-neutral-200">Downgrades ({older.length})</summary>
          <ModerniseRows t={t} rows={older} down />
        </details>
      )}
    </div>
  )
}

function ModerniseRows({ t, rows, down = false }: { t: Table; rows: ModerniseRow[]; down?: boolean }) {
  const [count, setCount] = useState<Record<string, number>>({})
  return (
    <div className="flex w-full flex-col gap-1">
      {rows.map(({ type, of, into }) => {
        const n = Math.min(count[type] ?? of.length, of.length)
        return (
          <div key={type} className="flex flex-wrap items-center gap-1 text-xs">
            <button type="button" className={btn} disabled={n <= 1} onClick={() => setCount({ ...count, [type]: n - 1 })} aria-label="One fewer">
              −
            </button>
            <span className="w-24">
              {n} of {of.length} {UNIT_TYPE[type]?.name}
            </span>
            <button type="button" className={btn} disabled={n >= of.length} onClick={() => setCount({ ...count, [type]: n + 1 })} aria-label="One more">
              +
            </button>
            <span className="text-neutral-500">→</span>
            {into.map((x) => (
              <Add key={x.id} t={t} down={down} part={{ type: 'MODERNISE', unitIds: of.slice(0, n).map((u) => u.id), toType: x.id }}>
                {x.name}
              </Add>
            ))}
          </div>
        )
      })}
    </div>
  )
}

/** What a temple part does to its religion's score (the temple value, 11.016b), or null when the rules refuse it. */
function templeChange(t: Table, e: Empire, religion: Religion, part: CivilisePart): number | null {
  const plan = t.civilising!
  const after = plan.outcome(part)
  if (!after) return null
  return religiousValue(contextFor(after, null), after.game.empires[e.id], religion) - religiousValue(contextFor(plan.preview, null), plan.preview.game.empires[e.id], religion)
}

/** The areas a part would throw into disorder (a rival temple next door, a torn-down temple and its outraged neighbours, 08.047; the capital of an empire gaining Christianity, AMBIG-53), from the plan's own outcome, so a leader or a pick that spares one isn't warned about. */
function partDisorder(t: Table, part: CivilisePart): AreaId[] {
  const plan = t.civilising!
  const after = plan.outcome(part)
  if (!after) return []
  return Object.keys(after.game.areas).filter((a) => after.game.areas[a]?.disordered && !plan.preview.game.areas[a]?.disordered)
}

/** " · disorders Gaul": the warning, inside a part's button, when it would cause disorder (Lior 20 Dec 2026). */
function PartDisorder({ t, part }: { t: Table; part: CivilisePart }) {
  const areas = partDisorder(t, part)
  if (!areas.length) return null
  const names = areas.map((a) => t.areaName(a)).join(', ')
  return (
    <span className="text-amber-300" title={`This throws ${names} into disorder`}>
      {' '}· disorders {names}
    </span>
  )
}

const signed = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : '±'}${Math.abs(n)}`

/** " · score +3": a temple part's effect on its religion's score, inside its button. */
function TempleGain({ t, e, religion, part }: { t: Table; e: Empire; religion: Religion | null; part: CivilisePart }) {
  const c = religion ? templeChange(t, e, religion, part) : null
  if (c === null) return null
  return (
    <span className={c > 0 ? 'text-emerald-300' : c < 0 ? 'text-red-300' : 'text-neutral-400'}>
      {' '}· score {signed(c)}
    </span>
  )
}

// Temples (option 12, 08.047), Lior 20 Dec 2026: the religion and the area are picked
// apart ("Separate the area from the type of temple"), and each area says what the
// temple adds to that religion's score (its temple value, 11.016b; no glory, Lior), from the plan's own outcome (a rival temple next door
// disorders, the temple halves its area's income).
// A temple that would disorder an area (a rival next door) says so on its button, and so
// does tearing one down (PartDisorder; Lior 20 Dec 2026). Holding a religion shows its
// pop-up, as under Adopt (Lior, 23 Dec 2026).
function TemplePicker({ t, e, religions, land }: { t: Table; e: Empire; religions: Religion[]; land: AreaId[] }) {
  const plan = t.civilising!
  const [picked, setPicked] = useState<Religion | null>(null)
  const open = religions.filter((r) => land.some((a) => !plan.check({ type: 'BUILD_TEMPLE', area: a, religion: r })))
  if (!open.length) return null
  const religion = picked && open.includes(picked) ? picked : open.length === 1 ? open[0] : null
  const ctx = contextFor(plan.preview, null)
  const standing = religion ? religiousValue(ctx, plan.preview.game.empires[e.id], religion) : null
  const areas = religion
    ? land
        .map((a) => ({ a, c: templeChange(t, e, religion, { type: 'BUILD_TEMPLE', area: a, religion }) }))
        .filter((x): x is { a: AreaId; c: number } => x.c !== null)
        .sort((x, y) => y.c - x.c || t.areaName(x.a).localeCompare(t.areaName(y.a)))
    : []
  return (
    <div className="flex w-full flex-col gap-2">
      <PickStep n={1} question="Temple of which religion?" answer={religion ? <ReligionPick t={t} e={e} religion={religion} /> : undefined} onChange={open.length > 1 ? () => setPicked(null) : undefined}>
        {open.map((r) => (
          <ReligionPick key={r} t={t} e={e} religion={r} onPick={() => setPicked(r)} />
        ))}
      </PickStep>
      {religion && standing !== null && (
        <>
          <p className="pl-3 text-[11px] text-neutral-400">
            {cap(religion)} score now {standing} (income of your undisordered temple areas of it).
          </p>
          <PickStep key={`area-${religion}`} n={2} question={`In which area? (temple of ${cap(religion)})`}>
            <HighlightAreas t={t} areas={areas.map((x) => x.a)} of="where the temple can go" />
            {areas.map(({ a, c }) => {
              const part: CivilisePart = { type: 'BUILD_TEMPLE', area: a, religion }
              const disorders = partDisorder(t, part).map((x) => t.areaName(x)).join(', ')
              return (
                <Add key={a} t={t} part={part} place={{ area: a, label: `Temple of ${cap(religion)} in ${t.areaName(a)}: score ${signed(c)}${disorders ? `, disorders ${disorders}` : ''}` }}>
                  <AreaTag className={c > 0 ? 'text-emerald-300' : c < 0 ? 'text-red-300' : 'text-neutral-400'}>score {signed(c)}</AreaTag>
                  {disorders && (
                    <AreaTag className="text-amber-300" title={`This throws ${disorders} into disorder`}>
                      disorders {disorders}
                    </AreaTag>
                  )}
                </Add>
              )
            })}
          </PickStep>
        </>
      )}
    </div>
  )
}

/**
 * Holy War: the areas it may go in by region, each empire's together, as buttons in their holder's colour (./AreaButton.tsx), the
 * same ones the map marks; either adds it to the plan. Pass folds the list and takes the marks off the map, which then shows what
 * comes next (Lior, 26 Dec 2026).
 */
function HolyWarPicker({ t, areas, insteadOfAdopting }: { t: Table; areas: AreaId[]; insteadOfAdopting: boolean }) {
  if (t.holyWarPassed)
    return (
      <div className="flex w-full items-center gap-2 text-xs text-neutral-500">
        No holy war this time.
        <button type="button" className="underline hover:text-neutral-300" onClick={() => t.setHolyWarPassed(false)}>
          Choose an area
        </button>
      </div>
    )
  return (
    <div className="flex w-full flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-400">
        <button type="button" className={btn} onClick={() => t.setHolyWarPassed(true)} aria-label="Pass: no holy war">
          Pass
        </button>
        <HighlightAreas t={t} areas={areas} of="where the holy war can go" />
        <span>Pick an area here or on the map{insteadOfAdopting ? ', instead of adopting' : ''}.</span>
      </div>
      {groupAreasByRegion(t.g.map, areas, t.areaName, (a) => t.g.areas[a]?.heldBy ?? '').map((grp) => (
        <div key={grp.name} role="group" aria-label={`Holy War in ${grp.name}`}>
          <div className="mb-1 text-[11px] text-neutral-400">{grp.name}</div>
          <div className="flex flex-wrap gap-1.5">
            {grp.areas.map((a) => (
              <AreaButton key={a} t={t} area={a} label={`Holy War in ${t.areaName(a)}`} onClick={() => t.civilising!.add({ type: 'PLACE_HOLY_WAR', area: a })} />
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

/**
 * Urbanise: only what the rules would take now, one click each — every area
 * with its outcome (a new city, a city a → b, the second of two fertile
 * areas, a Builder's city or fort) as its own button, tagged when a leader or
 * a special changes it (./urbaniseOptions.ts). The areas that can be one of two
 * carry the green field sign, as on the map, and a line above says what it means.
 */
function UrbanisePicker({ t }: { t: Table }) {
  const plan = t.civilising!
  const options = [...urbaniseOptions(t).values()].flat()
  const planned = plan.parts.find((p) => p.type === 'URBANISE')
  // Why the areas without a button have none (a disordered area, a city at its age's limit...).
  const blocked = planned ? [] : urbaniseBlocked(t)
  const why = blocked.length > 0 && (
    <ul className="w-full text-xs text-neutral-500" aria-label="Why not urbanise">
      {blocked.map((b) => (
        <li key={b.area ?? 'all'} {...areaHover(t, b.area)}>
          {b.area ? <span className="text-neutral-300">{t.areaName(b.area)}: </span> : null}
          {b.why}
        </li>
      ))}
    </ul>
  )
  if (!options.length)
    return (
      <div className="w-full">
        <span className="text-xs text-neutral-500">Nothing to urbanise now.</span>
        {why}
      </div>
    )
  return (
    <div className="flex w-full flex-wrap gap-1">
      <HighlightAreas t={t} areas={[...new Set(options.map((o) => o.area))]} of="where you can urbanise" />
      {options.some((o) => o.oneOfTwo) && (
        <p className="w-full text-xs text-neutral-400">
          <FertileIcon />
          {options.some((o) => o.kind === 'pair') ? 'Fertile: you can build in one of these too.' : 'Fertile: you can build in two of these, or in one area of any kind.'}
        </p>
      )}
      {options.map((o) => (
        <AreaButton
          // The part's type too: an area's plain city and its Builder's city are both of kind 'city', and two buttons with one key are left behind on the screen as the plan changes.
          key={`${o.area}-${o.kind}-${o.part.type}`}
          t={t}
          area={o.area}
          onClick={() => (o.kind === 'pair' && planned ? plan.swap(planned, o.part) : plan.add(o.part))}
          label={`Urbanise ${t.areaName(o.area)}: ${optionText(o, t)}${o.oneOfTwo ? ', fertile' : ''}${o.tags.length ? ` (${o.tags.map((x) => x.text).join(', ')})` : ''}`}
        >
          {o.oneOfTwo && <span className="ml-1"><FertileIcon /></span>}
          <AreaTag>{optionText(o, t)}</AreaTag>
          {o.tags.map((x) => (
            <span key={x.text} title={x.title} className="ml-1 inline-flex items-center gap-0.5 rounded bg-violet-900 px-1 text-[10px] font-normal text-violet-100">
              {x.leader && <LeaderChip named={x.leader.named} types={x.leader.types} name={x.leader.name} />}
              {x.text}
            </span>
          ))}
        </AreaButton>
      ))}
      {why}
    </div>
  )
}

/**
 * Remove disorder: one click per area, at what it adds to the price. Areas
 * paid in one go share a price (08.040), so a second area joins the planned
 * payment rather than starting another; only areas the treasury can still
 * cover are offered.
 */
function DisorderPicker({ t, areas }: { t: Table; areas: AreaId[] }) {
  const plan = t.civilising!
  const s = t.g.step
  if (s.kind !== 'civilise' || !s.empireId || !areas.length) return null
  const id = s.empireId
  const planned = plan.parts.find((p) => p.type === 'PAY_DISORDER')
  const paid = planned?.type === 'PAY_DISORDER' ? planned.areas : []
  const money = plan.preview.game.empires[id]?.money ?? 0
  const offers = areas.flatMap((a) => {
    if (paid.includes(a)) return []
    const part: CivilisePart = { type: 'PAY_DISORDER', areas: [...paid, a] }
    const next = planned ? plan.outcomeOf(plan.parts.map((p) => (p === planned ? part : p))) : plan.outcome(part)
    return next ? [{ a, part, cost: money - (next.game.empires[id]?.money ?? 0) }] : []
  })
  if (!offers.length) return paid.length ? null : <span className="text-xs text-neutral-500">The treasury can’t pay off any disorder.</span>
  return (
    <div className="flex w-full flex-wrap gap-1">
      <HighlightAreas t={t} areas={offers.map((o) => o.a)} of="disordered areas" />
      {offers.map((o) => (
        <button key={o.a} type="button" {...areaHover(t, o.a)} className={btn} onClick={() => (planned ? plan.swap(planned, o.part) : plan.add(o.part))} aria-label={`Pay off disorder in ${t.areaName(o.a)}: $${o.cost}`}>
          {t.areaName(o.a)} <span className="text-neutral-400">· pay ${o.cost}</span>
        </button>
      ))}
    </div>
  )
}

/** A named leader's abilities, from the empire cards. */
function namedTypes(t: Table, name: string): LeaderType[] {
  const s = t.g.step
  const e = s.kind === 'civilise' && s.empireId ? t.g.empires[s.empireId] : null
  return (e ? cardById(e.cardId).empire.namedLeaders?.find((l) => l.name === name)?.types : undefined) ?? []
}

/**
 * Leaders: retire one of the empire's leaders; raise a named leader — the
 * leader first, then where (the areas it may go are lit on the map and
 * listed; either adds it to the plan); or draw from the cup.
 */
function LeaderPicker({ t, leaders, named, max }: { t: Table; leaders: Leader[]; named: { name: string; types: LeaderType[] }[]; max: number }) {
  const plan = t.civilising!
  const picking = t.placing?.kind === 'named' ? t.placing : null
  const where = picking ? placingAreas(t) : []
  // Only the named leaders some area would take now (the rules decide: room under the Leader number, once per Civilise).
  const raisable = named.filter((l) => areasFor(t, l.name).length > 0)
  // The Leader number (08.027) against the leaders on the map after the plan so far.
  const full = leaders.length >= max
  return (
    <div className="flex w-full flex-col gap-1.5">
      <div data-leader-count className="text-xs text-neutral-300" title={`Leader number ${max}: the empire may have ${max} leader${max === 1 ? '' : 's'}; ${leaders.length} on the map${plan.parts.length ? ' after the plan' : ''}`}>
        ♛ Leaders <strong className={full ? 'text-amber-300' : 'text-neutral-100'}>{leaders.length}</strong> of <strong className="text-neutral-100">{max}</strong>
        <span className="text-neutral-500"> · {full ? 'no room for more' : `room for ${max - leaders.length}`}</span>
      </div>
      {leaders.length > 0 && (
        <div className="flex flex-wrap items-center gap-1">
          {leaders.map((l) => (
            <Add key={l.id} t={t} part={{ type: 'REMOVE_LEADER', leaderId: l.id }}>
              ✕ Retire <LeaderChip named={l.named} types={l.types} name={l.name} /> {l.named ? l.name : 'leader'} <LeaderTags types={l.types} full /> <span className="text-neutral-500">in {t.areaName(l.area)}</span>
            </Add>
          ))}
        </div>
      )}
      {raisable.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {raisable.map((l) => (
            <button
              key={l.name}
              type="button"
              className={`flex items-center gap-1.5 rounded border px-2 py-1 text-left text-xs ${picking?.name === l.name ? 'border-amber-400 bg-amber-900/60 text-amber-100' : 'border-neutral-600 text-neutral-100 hover:bg-neutral-800'}`}
              onClick={() => t.setPlacing(picking?.name === l.name ? null : { kind: 'named', name: l.name, types: l.types })}
              aria-pressed={picking?.name === l.name}
              aria-label={`Raise ${l.name} (${leaderTypesText(l.types)})`}
            >
              <LeaderChip named types={l.types} name={l.name} big />
              <span className="flex flex-col">
                <span className="font-semibold">{l.name}</span>
                <span className="text-[10px] text-neutral-400">{leaderTypesText(l.types)}</span>
              </span>
            </button>
          ))}
        </div>
      )}
      {picking && (
        <div className="flex flex-wrap items-center gap-1 pl-2">
          <span className="text-[11px] text-neutral-500">{picking.name} to</span>
          <HighlightAreas t={t} areas={where} of={`where ${picking.name} can go`} />
          {where.map((a) => (
            <AreaButton key={a} t={t} area={a} label={`${picking.name} to ${t.areaName(a)}`} onClick={() => placeAt(t, a)} />
          ))}
          {where.length === 0 && <span className="text-[11px] text-rose-300">no area takes {picking.name} now</span>}
          <span className="text-[11px] text-neutral-500">· or click a lit area on the map</span>
        </div>
      )}
      {!plan.check({ type: 'DRAW_LEADER' }) && (
        <button type="button" className={`${btn} self-start`} disabled={t.submitting} title="Drawing is random: this sends your plan so far, then draws" onClick={() => t.onAction(plan.action(false, { type: 'DRAW_LEADER' }))}>
          ♛ Draw from the cup{plan.parts.length ? ' (sends the plan so far)' : ''}
        </button>
      )}
    </div>
  )
}

/** The areas a named leader could be raised in after the plan so far. */
function areasFor(t: Table, name: string): AreaId[] {
  const plan = t.civilising!
  const s = t.g.step
  if (s.kind !== 'civilise' || !s.empireId) return []
  return areasOf(contextFor(plan.preview, null), s.empireId).filter((a) => !plan.check({ type: 'PROMOTE_NAMED', name, area: a }))
}

export function CivilisePlanner({ t }: { t: Table }) {
  const s = t.g.step
  const plan = t.civilising
  if (s.kind !== 'civilise') return null
  const e = s.empireId ? t.g.empires[s.empireId] : null
  // A leader drawn from the cup: keep it (in an area lit on the map, or a button) or put it back, before planning on.
  if (s.drawnLeader) {
    // Maestro (c53) may bring a named leader of another age: `named:<name>`.
    const namedDrawn = s.drawnLeader.startsWith('named:') ? s.drawnLeader.slice('named:'.length) : null
    const drawn = namedDrawn ? { name: namedDrawn, types: namedTypes(t, namedDrawn) } : LEADER_CUP.find((x) => x.id === s.drawnLeader)
    const where = placingAreas(t)
    // Return it and draw another in one go, when the rules allow another draw (Lior, 18 Dec 2026): one CIVILISE action, so one Undo takes both back.
    const again: CivilisePart[] = [{ type: 'KEEP_LEADER', keep: false }, { type: 'DRAW_LEADER' }]
    const canDrawAgain = Boolean(t.me) && !problem(t.state, { type: 'CIVILISE', playerId: t.me!, parts: again, end: false })
    return (
      <div>
        <PlanHeading>
          <h3 className="text-base font-semibold">
            You {namedDrawn ? 'chose' : 'drew'} {drawn?.types.length ? <><LeaderChip named={false} types={drawn.types} big /> {drawn.name} <LeaderTags types={drawn.types} full /></> : '“no leader”'}
          </h3>
        </PlanHeading>
        <p className="mb-2 text-xs text-neutral-400">{drawn?.types.length ? 'Keep it in an area with your units, or return it.' : 'A “no leader” marker goes back to the cup.'}</p>
        {where.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-1.5" role="group" aria-label="Keep it in">
            <HighlightAreas t={t} areas={where} of="where the leader can go" />
            {where.map((a) => (
              <AreaButton key={a} t={t} area={a} label={`Keep in ${t.areaName(a)}`} disabled={t.submitting} onClick={() => placeAt(t, a)} />
            ))}
          </div>
        )}
        <div className="flex flex-wrap gap-1">
          <button type="button" className={btn} disabled={t.submitting} onClick={() => t.act({ type: 'KEEP_LEADER', keep: false })}>
            Return it
          </button>
          {canDrawAgain && (
            <button type="button" className={btn} disabled={t.submitting} title={drawn?.types.length ? 'Return it to the cup and draw another' : 'Draw another from the cup'} onClick={() => t.act({ type: 'CIVILISE', parts: again, end: false })}>
              ♛ {drawn?.types.length ? 'Return it and draw again' : 'Draw again'}
            </button>
          )}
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
  const outlook = pe ? leaderOutlook(ctx, pe) : null
  const named = outlook?.named ?? []
  const faiths = pe ? pe.cardArtefacts.filter((id) => ARTEFACT_BY_ID[id]?.kind === 'religion' || ARTEFACT_BY_ID[id]?.kind === 'government') : []
  // One choice per religion or government: who it is adopted from changes nothing, so take the first empire the rules accept (the plan's check), else the first that has it (Add then hides it).
  const adoptable: CivilisePart[] = []
  if (pe) {
    const sources = new Map<string, EmpireId[]>()
    for (const x of Object.values(g.empires)) {
      if (x.id === pe.id) continue
      for (const id of x.cardArtefacts) if (ARTEFACT_BY_ID[id]?.kind === 'religion' || ARTEFACT_BY_ID[id]?.kind === 'government') sources.set(id, [...(sources.get(id) ?? []), x.id])
    }
    for (const [artefact, from] of sources) {
      const parts = from.map((fromEmpireId): CivilisePart => ({ type: 'ADOPT', artefact, fromEmpireId }))
      adoptable.push(parts.find((part) => !plan.check(part)) ?? parts[0])
    }
  }
  // A Religious leader starts a religion as if its card were played (Add hides those the rules refuse).
  const foundable: CivilisePart[] = pe && leaders.some((l) => l.types.includes('religious')) ? Object.values(ARTEFACT_BY_ID).filter((d) => d.kind === 'religion').map((d): CivilisePart => ({ type: 'FOUND_RELIGION', artefact: d.id })) : []
  const disordered = pe ? areasOf(ctx, pe.id).filter((a) => g.areas[a].disordered) : []
  const land = pe ? landAreasOf(ctx, pe.id).filter((a) => !g.areas[a].disordered) : []
  const religions: Religion[] = pe ? religionsOf(pe) : []
  const temples = pe ? areasOf(ctx, pe.id).filter((a) => g.areas[a].temple) : []
  const faithsBefore = pe ? pe.cardArtefacts.filter((id) => ARTEFACT_BY_ID[id]?.kind === 'religion') : []
  const holyWar = pe ? holyWarAreas(t) : []
  const canAdopt = [...adoptable, ...foundable].some((part) => !plan.check(part))
  const handCards = t.me ? (g.players[t.me]?.hand ?? []) : []
  const submit = plan.action(true)
  // Gods' Favourite (c108): a Destiny playing cards as if Civilising — only the cards part, then back to the Destiny.
  const favour = ps.kind === 'civilise' && Boolean(ps.favour)
  const endLabel = favour ? 'go on to fill your hand' : 'end Civilise'
  const dock = (
    <PlanDock
      t={t}
      items={plan.parts.map((p, i) => ({
        label: (
          <>
            <span className="text-neutral-500">{STAGE_TITLE[PART_STAGE[p.type]]?.split(':')[0]} ·</span>{' '}
            {p.type === 'PROMOTE_NAMED' && <LeaderChip named types={namedTypes(t, p.name)} name={p.name} />}
            {p.type === 'REMOVE_LEADER' && t.g.leaders[p.leaderId] && <LeaderChip named={t.g.leaders[p.leaderId].named} types={t.g.leaders[p.leaderId].types} name={t.g.leaders[p.leaderId].name} />} {describePart(t, p)}
          </>
        ),
        onDrop: () => plan.remove(i),
        dropLabel: `Drop ${describePart(t, p)}`,
        area: partArea(p, t),
      }))}
      empty="Nothing planned: sending ends Civilise."
      restored={plan.restored}
      onClear={plan.clear}
      totals={pe ? <>Treasury{plan.parts.length ? ' after' : ''} <strong className="text-amber-300">${pe.money}</strong></> : undefined}
      error={plan.error}
      actions={
        <button type="button" className="rounded bg-amber-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-amber-500 disabled:opacity-40" disabled={t.submitting || Boolean(plan.error)} onClick={() => t.onAction(submit)}>
          {plan.parts.length ? `Do ${plan.parts.length} thing${plan.parts.length === 1 ? '' : 's'} and ${endLabel}` : endLabel.charAt(0).toUpperCase() + endLabel.slice(1)}
        </button>
      }
    >
      {g.lastEvents.length > 0 && plan.parts.length > 0 && (
        <div className="mt-1 border-t border-neutral-800 pt-1 text-[11px] text-neutral-400">
          {g.lastEvents.slice(-6).map((x, i) => (
            <div key={i}>{x}</div>
          ))}
        </div>
      )}
    </PlanDock>
  )
  return (
    <PlanFlow dock={dock}>
      <div className="flex flex-col gap-2">
        <div>
          <PlanHeading>
            <h3 className="text-base font-semibold">{favour ? 'Gods’ Favourite' : 'Civilise'}{e ? ` ${e.name}` : ''}</h3>
          </PlanHeading>
        </div>
        {/* Events (08.001), always open, only those playable now: they join the plan, first with the cards; one a card pick decides is sent with the plan so far. */}
        {t.me && eventCards(t.state, t.me, 'civilise').length > 0 && (
          <div className="rounded border border-neutral-800 px-1.5 py-1">
            <div className="text-xs font-semibold text-neutral-300">Play an event</div>
            <div className="mt-1.5">
              <EventPicker t={t} timing="civilise" plan={{ state: plan.preview, probe: (x) => plan.check(x), add: (x) => plan.add(x), sendWith: (x) => t.onAction(plan.action(false, x)) }} />
            </div>
          </div>
        )}
        <Section n={0} now={now}>
          {pe && <ReformPicker t={t} e={pe} />}
          {pe ? <ArtefactPicker t={t} e={pe} /> : <span className="text-xs text-neutral-500">This marker isn’t on an empire: cards only.</span>}
        </Section>
        {pe && !favour && (
          <>
            <Section n={1} now={now}>
            <LeaderPicker t={t} leaders={leaders} named={named} max={outlook?.number ?? 0} />
          </Section>
          {/* A holy war replaces adopting (08.034), so it has the same number; alone when there is nothing to adopt. */}
          {(canAdopt || !holyWar.length) && (
            <Section n={2} now={now}>
              {adoptable.map((part) => part.type === 'ADOPT' && (
                <Add key={part.artefact} t={t} part={part} artefact={part.artefact}>
                  Adopt {ARTEFACT_BY_ID[part.artefact]?.name}
                  <PartDisorder t={t} part={part} />
                </Add>
              ))}
              {/* 08.033: the adopted religion may go first, as the dominant one (its powers are the empire's); without this it goes last. */}
              {ctx.opts.artefactEffects && adoptable.map((part) => part.type === 'ADOPT' && faithsBefore.length > 0 && ARTEFACT_BY_ID[part.artefact]?.kind === 'religion' && (
                <Add key={`first-${part.artefact}`} t={t} part={{ ...part, order: [part.artefact, ...faithsBefore] }} artefact={part.artefact}>
                  Adopt {ARTEFACT_BY_ID[part.artefact]?.name} as the dominant religion
                  <PartDisorder t={t} part={part} />
                </Add>
              ))}
              {foundable.map((part) => part.type === 'FOUND_RELIGION' && (
                <Add key={`found-${part.artefact}`} t={t} part={part} artefact={part.artefact}>
                  Start {ARTEFACT_BY_ID[part.artefact]?.name} (Religious leader)
                  <PartDisorder t={t} part={part} />
                </Add>
              ))}
            </Section>
            )}
            {holyWar.length > 0 && (
              <Section n={2} now={now} title="Holy War">
                <HolyWarPicker t={t} areas={holyWar} insteadOfAdopting={canAdopt} />
              </Section>
            )}
            <Section n={3} now={now}>
              {faiths.map((id) => (
                <Add key={id} t={t} part={{ type: 'DISCARD_FAITH', artefact: id }} artefact={id}>
                  Discard {ARTEFACT_BY_ID[id]?.name}
                </Add>
              ))}
              {faiths.flatMap((id) =>
                handCards
                  .filter((c) => c && cardById(c).artefact === id)
                  .map((c) => (
                    <Add key={`${id}-${c}`} t={t} part={{ type: 'DISCARD_FAITH', artefact: id, cardId: c }} artefact={id}>
                      Discard {ARTEFACT_BY_ID[id]?.name} with the {cardOf(c)} (no unrest)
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
              <DisorderPicker t={t} areas={disordered} />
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
              <UrbanisePicker t={t} />
            </Section>
            {t.state.options.deusVult && (
              <Section n={7} now={now}>
                <TemplePicker t={t} e={pe} religions={religions} land={land} />
                {temples.length > 0 && (
                  <div className="mt-3 flex w-full flex-wrap items-center gap-1.5 border-t border-neutral-800 pt-2" role="group" aria-label="Tear down a temple">
                    <div className="w-full text-xs font-semibold text-neutral-300">Tear down a temple</div>
                    <HighlightAreas t={t} areas={temples} of="temples to tear down" />
                    {temples.map((a) => (
                      <Add key={a} t={t} part={{ type: 'DESTROY_TEMPLE', area: a }}>
                        <ReligionPick t={t} e={pe} religion={g.areas[a].temple!.religion} inButton /> in {t.areaName(a)}
                        <TempleGain t={t} e={pe} religion={g.areas[a].temple?.religion ?? null} part={{ type: 'DESTROY_TEMPLE', area: a }} />
                        <PartDisorder t={t} part={{ type: 'DESTROY_TEMPLE', area: a }} />
                      </Add>
                    ))}
                  </div>
                )}
              </Section>
            )}
            <Section n={8} now={now}>
              <Add t={t} part={{ type: 'SET_HOMELAND' }}>
                Make the capital the homeland
              </Add>
            </Section>
          </>
        )}
      </div>
    </PlanFlow>
  )
}
