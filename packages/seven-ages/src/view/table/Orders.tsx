// The Orders panel: what the game is asking you, as one question, one primary
// button and a few secondary ones — never a dropdown, and only what the rules
// would accept (every button is dry-run through the rules first, ../probe.ts;
// an illegal one is hidden or faded with the reason). The map and the hand
// tray take part: an area clicked on the map, cards picked in the tray.
//
// A flow that builds up a plan before sending it (builds, the manoeuvre,
// Civilise, markers, glory, heresy, discards, drafts) pins that plan and its
// send button under the choices (./PlanDock.tsx), so neither scrolls away.
//
// Each step of the game has its own flow below. Rarer steps (and the less
// common choices inside a flow) fall back to the generic forms of
// ../ActionPanel.tsx, behind "All options" — they too are buttons, not menus.

import { Fragment, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { cardById } from '../../data/cards/index.ts'
import { UNIT_TYPES } from '../../data/units.ts'
import { ArtefactBadge } from '../ArtefactBadge.tsx'
import { COLOURS } from '../../data/units.ts'
import { contextFor } from '../../rules.ts'
import { ARTEFACT_BY_ID } from '../../data/artefacts.ts'
import { cardOf, eventOnCard } from '../../playedCard.ts'
import { choiceOptions } from '../../engine/artefactChoices.ts'
import { CANAL_NAMES, canalDeniers, canalNeighbours, canalOwned } from '../../engine/coasts.ts'
import { availablePreActions, christianityTargets, oracleTargets, satelliteStacks } from '../../engine/powers.ts'
import { eliteCost, incomeOf, maintenanceCost, moneyForUpkeep, payingAreas } from '../../engine/production.ts'
import { policingUnits } from '../../engine/manoeuvre.ts'
import { ageOfEmpire, areasOf, specialsOfCard, startsOf, UNIT_TYPE, unitsIn } from '../../engine/query.ts'
import { pickable, pickGroups } from '../MovePanel.tsx'
import { orderDestinations } from '../destinationOrder.ts'
import { allowedCounterSets, artefactLabel, nativesAreas, picksStart, secondColourNote, setupSpecialChoices, startAge, startBeside, startOptions } from '../../engine/start.ts'
import { FORT_COST } from '../../data/progress.ts'
import { CE_ID_BASE } from '../../data/cards/ce/index.ts'
import { ceEventEffect } from '../../engine/events.ts'
import { marriageTargets } from '../../engine/marriage.ts'
import { assassinationTargets, pendingAssassinSide } from '../../engine/assassination.ts'
import { rankedTradePartners, tradeValue } from '../../engine/trade.ts'
import { ACTION_LABEL, ACTIONS, candidates, gloryPrice, heresyEmpires, markerFaces, maxEmpires, nonEmpireAllowance, plusGoAvailable } from '../../engine/turn.ts'
import type { ActionKind, AreaId, ArtefactChoice, Card, EmpireId, GameAction, MarkerFace, PlayerId, BuildPlanPart, Unit } from '../../types.ts'
import { EmpireCard, empireFocusAreas, markerEmpire } from './EmpiresPanel.tsx'
import { ActionPanel } from '../ActionPanel.tsx'
import { unitColour } from '../Board.tsx'
import { UnitValues } from '../UnitValues.tsx'
import { toggleBuildPick, type BuildArea, type BuildChoice } from '../buildOptions.ts'
import { problem } from '../probe.ts'
import type { ActionBody, Table } from './context.ts'
import { handPickMode } from './HandTray.tsx'
import { CivilisePlanner } from './CivilisePlanner.tsx'
import { undone } from '../undone.ts'
import { sentMoves } from '../sentMoves.ts'
import { PhoneOrders, PlanDock, PlanFlow, type PlanItem } from './PlanDock.tsx'
import { convertAction, convertMoves } from '../christianityPlan.ts'
import { ProductionHover, productionAfter } from './ProductionTip.tsx'
import { StartHover, startChecks } from './StartTip.tsx'
import { ActionPreviewHover } from './ActionPreview.tsx'
import { AreaButton, AreaTag } from './AreaButton.tsx'
import { AreasByRegion, HighlightAreas } from './AreaList.tsx'
import { areaHover } from './areaHover.ts'
import { byMapPosition } from './areaOrder.ts'
import { WhyNot, WhyNotButton } from './WhyNot.tsx'
import { actionOf, clearRow, leftOf, type MarkerRow, pressFace, removeLoose } from './markerChoice.ts'
import { MoveTo } from './MoveTo.tsx'
import { ConflictBox, PlanConflicts } from './PlanConflicts.tsx'
import { UnitChoice, unitChoiceTitle, UnitFace } from './UnitChoice.tsx'
import { HarvestGloryLine, lastHarvestGlory } from './HarvestReport.tsx'
import { EventPicker, type EventMute, type EventPlan } from './EventPicker.tsx'
import { eventSummary } from '../eventSummaries.ts'
import { playableEventCards, type EventPlay } from '../eventTargets.ts'
import { CardButton, CardChoices } from './CardChoices.tsx'
import { empireHover } from './EmpireTip.tsx'
import { empireBand, empireButton } from '../empireButton.ts'
import { ownTradePerks, tradePerks, type TradePerk } from '../tradePerks.ts'
import { actingPlanEmpire, planNoteActions, PlanHeading, PlanNoteInput, PlanReminder, WithPlanNote } from './PlanNote.tsx'
import { PowerResults } from './PowerResult.tsx'
import { AheadReminder } from './AheadNote.tsx'
import { currentPlan } from '../../notePlan.ts'
import { cancelsPlay, mayAnswerWith, modifierOf, modifiesPlay, muted, playName } from '../../engine/reactions.ts'
import { plagueOptions } from '../../engine/cardEventsMore.ts'
import { infiltratedEmpire, playedChoice, reserveAreas, reserveHolders } from '../../engine/cardEventsReact.ts'
import { cardHover } from './CardTip.tsx'
import { LeaderChip, LeaderTags } from '../LeaderTags.tsx'
import { ink } from '../MapPieces.tsx'
import { UnitIcon } from '../unitIcons.tsx'
import { askedParts, rightClick, toggleOfferedMute } from './muteReaction.ts'
import { swatch } from '../counterStripes.tsx'

// ------------------------------------------------------------------ pieces

const primary = 'rounded bg-amber-600 px-3 py-1.5 text-sm font-semibold text-white shadow hover:bg-amber-500 disabled:cursor-not-allowed disabled:opacity-40'
const secondary = 'rounded border border-neutral-600 px-2 py-1 text-xs text-neutral-200 hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-40'
const chip = (on: boolean) => `rounded border px-2 py-1 text-xs ${on ? 'border-amber-400 bg-amber-900/60 text-amber-100' : 'border-neutral-700 text-neutral-200 hover:bg-neutral-800'} disabled:cursor-not-allowed disabled:opacity-35`

/** A step's question. `inner`: one inside another step's, which already carries the closed plan note's ✎. */
function Question({ children, sub, inner = false }: { children: ReactNode; sub?: ReactNode; inner?: boolean }) {
  const heading = <h3 className="text-base leading-snug font-semibold text-neutral-50">{children}</h3>
  return (
    <div className="mb-2">
      {inner ? heading : <PlanHeading>{heading}</PlanHeading>}
      {sub && <p className="mt-0.5 text-xs text-neutral-400">{sub}</p>}
    </div>
  )
}

/**
 * A button for one complete action: disabled with the rules' reason when they'd refuse it.
 * `area`: the area it names — hovered, its card shows; right-clicked, the map goes there (./areaHover.ts).
 * `empire`: the empire it names — hovered, its tooltip shows (./EmpireTip.tsx; `vs`: compared with that one's trade value).
 * `label`: its name in full, where several buttons read the same (it starts with what the button says).
 * `colourOf`: the empire it picks — a dark button with a band of its colour on the left side (../empireButton.ts).
 */
function Act({ t, action, children, kind = 'secondary', className, area, empire, vs, colourOf, menu, label }: { t: Table; action: ActionBody; children: ReactNode; kind?: 'primary' | 'secondary' | 'chip'; className?: string; area?: AreaId; empire?: EmpireId; vs?: EmpireId; colourOf?: EmpireId; menu?: ReturnType<typeof rightClick>; label?: string }) {
  const full = { ...action, playerId: t.me ?? '' } as GameAction
  const why = t.me ? problem(t.state, full) : 'You are not seated.'
  const set = colourOf && t.g.empires[colourOf]?.counterSet
  const look = set ? empireButton(set) : null
  const base = look ? `${look.className} ${kind === 'primary' ? 'px-3 py-1.5 text-sm font-semibold' : 'px-2 py-1 text-xs'}` : kind === 'primary' ? primary : kind === 'chip' ? chip(false) : secondary
  return (
    <button type="button" {...areaHover(t, area)} {...empireHover(t, empire, vs)} onContextMenu={menu?.onContextMenu} className={`${base} ${className ?? ''}`} style={look?.style} disabled={t.submitting || Boolean(why)} title={why ?? menu?.title} aria-label={label} onClick={() => t.act(action)}>
      {children}
    </button>
  )
}

/**
 * An action that places something in an area (or picks one to start in): the standard area button (./AreaButton.tsx), its
 * children the tags. `label` says it in full, `on`: the area is the one selected on the map.
 */
function PlaceIn({ t, action, area, label, on, children }: { t: Table; action: ActionBody; area: AreaId; label: string; on?: boolean; children?: ReactNode }) {
  const refused = why(t, action)
  return (
    <AreaButton t={t} area={area} label={label} on={on} disabled={t.submitting || Boolean(refused)} title={refused ?? undefined} onClick={() => t.act(action)}>
      {children}
    </AreaButton>
  )
}

/** An Act that is only there when the rules would accept it. */
function Opt(props: { t: Table; action: ActionBody; children: ReactNode; kind?: 'primary' | 'secondary' | 'chip'; className?: string; area?: AreaId }) {
  return why(props.t, props.action) ? null : <Act {...props} />
}

function why(t: Table, action: ActionBody): string | null {
  return t.me ? problem(t.state, { ...action, playerId: t.me } as GameAction) : 'You are not seated.'
}

/** The generic forms, folded away. */
function AllOptions({ t, open: initial = false, label = 'All options' }: { t: Table; open?: boolean; label?: string }) {
  const [open, setOpen] = useState(initial)
  if (!t.me) return null
  return (
    <div className="mt-3 border-t border-neutral-800 pt-2">
      <button type="button" className="text-xs text-neutral-400 hover:text-neutral-200" onClick={() => setOpen(!open)} aria-expanded={open}>
        {open ? '▾' : '▸'} {label}
      </button>
      {open && (
        <div className="mt-2">
          <ActionPanel state={t.state} me={t.me} submitting={t.submitting} onAction={t.onAction} selected={t.selected} onSelect={t.setSelected} hide={t.moving ? ['MOVE', 'MOVES'] : []} />
        </div>
      )}
    </div>
  )
}

// ------------------------------------------------------------------ entry

export function Orders({ t }: { t: Table }) {
  const s = t.g.step
  // An assassination under way (Assassins, c109): whoever is picking keeps a card or picks again.
  if (s.kind === 'civilise' && s.assassination) return <AssassinPicking t={t} />
  if (s.kind === 'civilise' && s.lateral && s.player === t.me) return <LateralKeep t={t} />
  const targets = t.me && t.myTurn ? marriageTargets(t.ctx, t.me) : []
  const victims = t.me && t.myTurn ? assassinationTargets(t.ctx, t.me) : []
  const canals = Boolean(t.me && t.myTurn && ((t.g.printedArtefacts && Object.keys(CANAL_NAMES).some((c) => canalOwned(t.ctx, c)?.owner.owner === t.me)) || canalsBeside(t).length))
  const spied = Boolean(t.myTurn && t.g.peeks.some((p) => p.player === t.me && p.turn === t.g.turn))
  if (!targets.length && !victims.length && !canals && !spied) return <OrdersBody t={t} />
  return (
    <div className="flex h-full min-h-0 flex-col gap-2">
      {targets.length > 0 && <MarriageRow t={t} targets={targets} />}
      {victims.length > 0 && <AssassinRow t={t} leaders={victims} />}
      {canals && <CanalRow t={t} />}
      {spied && <PeekRow t={t} />}
      <div className="min-h-0 flex-1">
        <OrdersBody t={t} />
      </div>
    </div>
  )
}

/** Assassins (c109): pick a leader of an empire in Range to attempt, once each Civilise, before anything but cards. */
function AssassinRow({ t, leaders }: { t: Table; leaders: string[] }) {
  return (
    <details className="rounded border border-neutral-800 px-1.5 py-1">
      <summary className="cursor-pointer text-xs text-neutral-300">Attempt an assassination</summary>
      <p className="mt-1 text-xs text-neutral-500">A higher card kills the leader (2 glory).</p>
      <div className="mt-1 flex flex-wrap gap-1">
        {leaders.map((id) => {
          const l = t.g.leaders[id]
          return (
            <Act key={id} t={t} kind="chip" action={{ type: 'ASSASSINATE', leaderId: id }}>
              {l.name ?? 'Leader'} ({t.empireName(l.empireId)}) <LeaderTags types={l.types} />
            </Act>
          )
        })}
      </div>
    </details>
  )
}

function AssassinPicking({ t }: { t: Table }) {
  const s = t.g.step
  if (s.kind !== 'civilise' || !s.assassination) return null
  const a = s.assassination
  const side = pendingAssassinSide(a)
  const l = t.g.leaders[a.leaderId]
  const who = side === 'assassin' ? t.empireName(a.empireId) : t.empireName(a.targetEmpireId)
  const mine = side && a[side].player === t.me ? a[side] : null
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-base font-semibold">{a.uprising ? `Uprising in the lands of the ${t.empireName(a.targetEmpireId)}` : `Assassination: ${l?.name ?? 'a leader'} of the ${t.empireName(a.targetEmpireId)}`}</h3>
      {!mine && <p className="text-xs text-neutral-400">The {who} are picking a card.</p>}
      {mine && (
        <>
          <p className="text-xs text-neutral-400">
            Your card: <strong>{mine.card ? cardById(mine.card).value : '—'}</strong> (pick {mine.picked} of {mine.max}). {a.uprising ? (side === 'assassin' ? 'Higher than theirs disorders twice the difference in areas; equal, one.' : 'Lower than theirs lets the uprising spread.') : side === 'assassin' ? 'Higher than theirs kills the leader; a tie fails.' : 'The assassin needs a higher card than yours.'}
          </p>
          <div className="flex gap-1">
            <Act t={t} kind="chip" action={{ type: 'ASSASSIN_PICK', keep: true }}>Keep it</Act>
            {mine.picked < mine.max && <Act t={t} kind="chip" action={{ type: 'ASSASSIN_PICK', keep: false }}>Discard and pick another</Act>}
          </div>
        </>
      )}
    </div>
  )
}

/** Lateral Thought (c124): keep some of the cards drawn. */
function LateralKeep({ t }: { t: Table }) {
  const s = t.g.step
  const [picked, setPicked] = useState<number[]>([])
  if (s.kind !== 'civilise' || !s.lateral) return null
  const l = s.lateral
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-base font-semibold">Lateral Thought: keep {l.keep} of these</h3>
      <div className="flex flex-wrap gap-1">
        {l.cards.map((c) => (
          <button key={c} type="button" onClick={() => setPicked(picked.includes(c) ? picked.filter((x) => x !== c) : [...picked, c].slice(-l.keep))} className={`rounded border px-2 py-1 text-xs ${picked.includes(c) ? 'border-amber-300 bg-amber-900/60' : 'border-neutral-600'}`}>
            {cardById(c).empire.name} ({cardById(c).value}) <ArtefactBadge card={c} ctx={t.ctx} />
          </button>
        ))}
      </div>
      <Act t={t} kind="chip" action={{ type: 'KEEP_CARDS', cardIds: picked }}>Keep {picked.length} of {l.keep}</Act>
    </div>
  )
}

/** Hapsburgs (c46): place the marriage marker on an empire's card, once in each of their actions. */
function MarriageRow({ t, targets }: { t: Table; targets: EmpireId[] }) {
  const on = Object.values(t.g.empires).find((e) => e.marriage)?.marriage?.target
  return (
    <details className="rounded border border-neutral-800 px-1.5 py-1">
      <summary className="cursor-pointer text-xs text-neutral-300">Marriage marker{on ? ` (now on the ${t.empireName(on)})` : ''}</summary>
      <p className="mt-1 text-xs text-neutral-500">It loses 3 glory if it moves into your lands next action.</p>
      <div className="mt-1 flex flex-wrap gap-1">
        {targets.map((id) => (
          <Act key={id} t={t} kind="chip" action={{ type: 'MARRY', empireId: id }} empire={id} colourOf={id}>
            {t.empireName(id)}
          </Act>
        ))}
      </div>
    </details>
  )
}

function OrdersBody({ t }: { t: Table }) {
  // Your plan note for the empire acting now, written with its marker (./PlanNote.tsx), above the question.
  // A Harvest's report is in its own panel (./HarvestReport.tsx HarvestPanel), not here (Lior, 20 Dec 2026).
  // What a power used before this action did stays on top while the action goes on (./PowerResult.tsx).
  const planned = actingPlanEmpire(t)
  const flow = (
    <>
      <PowerResults t={t} />
      <OrdersFlow t={t} />
    </>
  )
  if (!planned) return flow
  return (
    <WithPlanNote t={t} empireId={planned}>
      {flow}
    </WithPlanNote>
  )
}

/** Whether a card waits for someone's answer before the step it stops: a reaction, Plague, Nine Lives, what an artefact asks, a window to play a card. */
export function cardAsked(t: Pick<Table, 'g'>): boolean {
  return Boolean(t.g.reaction || t.g.plague || t.g.nineLives || t.g.choices?.length || t.g.window)
}

/** Whether a battle's board is over the map now: not minimised, nor behind the result of the battle before. */
function boardUp(t: Table): boolean {
  return t.g.step.kind === 'conflicts' && t.g.step.conflict !== null && t.combatOpen && t.battleResult === null
}

/** What such a card asks, with its answers: in the Orders, or on the battle board during a battle (./CombatBoard.tsx; Lior, 26 Dec 2026). */
export function CardQuestion({ t }: { t: Table }) {
  if (t.g.reaction) return <ReactionFlow t={t} />
  if (t.g.plague) return <PlagueFlow t={t} />
  if (t.g.nineLives) return <NineLivesFlow t={t} />
  if (t.g.choices?.length) return <ArtefactQuestion t={t} choice={t.g.choices[0]} />
  if (t.g.window) return <WindowFlow t={t} />
  return null
}

function OrdersFlow({ t }: { t: Table }) {
  const s = t.g.step
  if (t.state.status !== 'active' || s.kind === 'gameOver') return <GameOverOrders t={t} />
  if (!t.me) return <Waiting t={t} />
  // A card waiting for someone (a reaction, Plague, Nine Lives, what an artefact asks, a window to play a card) comes before the step it stops.
  const interrupted = cardAsked(t)
  // Markers are placed by everyone at once, so this shows even once yours are locked in. A window at the start of a turn or once
  // every marker is down leaves the step at markers with nobody placing: that is the window's, not this.
  // Keyed: in hotseat the next player places on the same page, and must not inherit the last one's rows.
  if (s.kind === 'markers' && !interrupted) return <MarkersFlow key={`${t.me}-${s.prompt}`} t={t} />
  if (!t.myTurn) return <Waiting t={t} />
  // A card waiting for this player's answer, whatever the step (rules version 11).
  // In a battle it is asked on the battle board, with the battle's other decisions; here only while the board is out of the way.
  if (interrupted) {
    if (boardUp(t)) return <ConflictOrders t={t} />
    return (
      <>
        <CardQuestion t={t} />
        {s.kind === 'conflicts' && s.conflict && !t.combatOpen && (
          <button type="button" className={`mt-2 ${secondary}`} onClick={() => t.setCombatOpen(true)}>
            Open the battle board
          </button>
        )}
      </>
    )
  }
  switch (s.kind) {
    case 'flip':
      return <FlipFlow t={t} />
    case 'preAction':
      return <PreActionFlow t={t} />
    case 'startEmpire':
      return <StartFlow t={t} />
    case 'setup':
      return s.stage === 'capital' ? <CapitalFlow t={t} /> : s.stage === 'forts' ? <SetupFortsFlow t={t} /> : s.stage === 'special' ? <SetupSpecialFlow t={t} /> : s.stage === 'build' ? <BuildFlow t={t} /> : <MoveFlow t={t} />
    case 'build':
      return <BuildFlow t={t} />
    case 'maintain':
      return <BuildFlow t={t} />
    case 'tradePartner':
      return <TradePartnerFlow t={t} />
    case 'trade':
      return <TradeOrders t={t} />
    case 'move':
      return <MoveFlow t={t} />
    case 'conflicts':
      return <ConflictOrders t={t} />
    case 'destiny':
    case 'destinyDiscard':
      return <DestinyFlow t={t} />
    case 'civilise':
      return <CivilisePlanner t={t} />
    case 'cadenceChoice':
      return <CadenceChoiceFlow t={t} />
    case 'heresyVote':
      return <HeresyFlow t={t} />
    case 'subdeck':
      return <SubdeckFlow t={t} />
    case 'cadence':
      return <CadenceFlow t={t} />
    case 'buyGlory':
    case 'hocking':
      return <GlorySheet t={t} />
    case 'colour':
      return <ColourFlow t={t} />
    case 'draft':
      return <DraftFlow t={t} />
    case 'bid':
    case 'redemption':
    case 'enhancedDiscard':
      return <HandPickFlow t={t} />
    default:
      return (
        <div>
          <Question>{t.state.players.find((p) => p.id === t.me)?.displayName}, it is your move</Question>
          <AllOptions t={t} open />
        </div>
      )
  }
}

/** An event that involves you was played: cancel it with a card from your hand, or let it happen (engine/reactions.ts; hotseat, rules version 11). */
function ReactionFlow({ t }: { t: Table }) {
  const r = t.g.reaction!
  const top = r.plays[r.plays.length - 1]
  const base = r.plays[0]
  const ev = (id: number) => cardById(id).event.name
  // Infiltration plays the event on an empire's card: that event is what there is to answer (Lior, 31 Dec 2026).
  const source = base.artefact ? null : infiltratedEmpire(t.g, base)
  const told = cardById(source && top === base ? source.cardId : top.cardId)
  const summary = eventSummary(told)
  // Which card, by its empire: another of the same name may follow one that was cancelled.
  const played = `${base.artefact ? `${playName(base).slice(0, -1)}, ${cardOf(base.cardId)})` : eventOnCard(base.cardId)}${source ? ` for ${eventOnCard(source.cardId)}` : ''}`
  const choice = playedChoice(t.ctx, base)
  const aim = base.artefact?.empireId ?? base.target
  const target = aim ? (t.g.empires[aim] ? t.empireName(aim) : t.g.players[aim] ? t.name(aim) : t.areaName(aim)) : null
  const mine = t.me ? (t.g.players[t.me]?.hand ?? []).filter((id): id is number => id != null && cancelsPlay(id, top) && mayAnswerWith(r, t.me!, id)) : []
  // Right-click a card to stop being asked about it (./muteReaction.ts); muting the last one offered lets it happen.
  const off = (id: number, part: 'cancel' | 'effect') => muted(t.g, t.me!, id, part)
  const changers = r.plays.length === 1 && t.me ? (t.g.players[t.me]?.hand ?? []).filter((id): id is number => id != null && !cancelsPlay(id, base) && modifiesPlay(t.g, id, base) && mayAnswerWith(r, t.me!, id) && !off(id, 'effect')) : []
  const menu = (id: number) =>
    rightClick(() => toggleOfferedMute(t, id, 'cancel', mine.filter((x) => x !== id && !off(x, 'cancel')).length + changers.length, { type: 'REACT' }), off(id, 'cancel') ? 'You won’t be asked about this card again. Right-click to be asked again.' : 'Right-click: don’t ask me about this card again')
  return (
    <div>
      <Question sub={r.plays.length > 1 ? `It was played against ${t.name(base.player)}’s ${played}${target ? ` on ${target}` : ''}${choice ? ` (${choice})` : ''}.` : base.artefact ? undefined : <>{source && <span {...cardHover(t, source.cardId)}><strong className="font-medium text-amber-100">{told.event.name}</strong>, on the {source.name}’ card: </span>}{summary && <strong className="font-medium text-neutral-100">{summary}. </strong>}{told.event.text}{choice && <span className="mt-1 block text-neutral-300">Chosen: <strong className="font-medium text-amber-100">{choice}</strong></span>}</>}>
        {t.name(top.player)} {r.plays.length > 1 ? (top.kind && top.kind !== 'cancel' ? 'changed it with' : 'cancelled with') : 'played'} {r.plays.length > 1 ? eventOnCard(top.cardId) : played}
        {r.plays.length === 1 && target ? ` on ${target}` : ''}. Answer it?
      </Question>
      <div className="flex flex-wrap gap-2">
        {mine.map((id) => (
          <Act key={id} t={t} kind="primary" action={{ type: 'REACT', cardId: id }} menu={menu(id)} className={off(id, 'cancel') ? 'line-through opacity-60' : undefined}>
            <span {...cardHover(t, id)}>Cancel it with {ev(id)} <ArtefactBadge card={id} ctx={t.ctx} className="text-xs font-normal" /></span>
          </Act>
        ))}
        <Act t={t} action={{ type: 'REACT' }}>
          Let it happen
        </Act>
      </div>
      {r.plays.length === 1 && <ChangeEvent t={t} />}
    </div>
  )
}

/** Blowback (c28) and Intervention (c138), rules version 13, and Efficient Mines (c147) on a mine, version 55: change the event rather than cancel it. */
function ChangeEvent({ t }: { t: Table }) {
  const base = t.g.reaction!.plays[0]
  const hand = t.me ? (t.g.players[t.me]?.hand ?? []).filter((id): id is number => id != null) : []
  const cards = hand.filter((id) => !cancelsPlay(id, base) && modifiesPlay(t.g, id, base) && mayAnswerWith(t.g.reaction!, t.me!, id))
  const blowback = cards.find((id) => modifierOf(id) === 'blowback')
  // Blowback: the targets of the same kind the rules would take instead.
  const targets = useMemo(() => {
    if (blowback == null || !t.me) return []
    const g = t.g
    const kind = base.target ? (g.empires[base.target] ? 'empire' : g.players[base.target] ? 'player' : 'area') : null
    const pool = kind === 'empire' ? Object.keys(g.empires) : kind === 'player' ? Object.keys(g.players) : kind === 'area' ? Object.keys(g.areas).filter((a) => g.areas[a].heldBy) : []
    return pool.filter((x) => x !== base.target && !problem(t.state, { type: 'REACT', playerId: t.me!, cardId: blowback, target: x } as GameAction))
  }, [t.state, t.me, blowback, base.target, t.g])
  if (!cards.length) return null
  const label = (x: string) => (t.g.empires[x] ? t.empireName(x) : t.g.players[x] ? t.name(x) : t.areaName(x))
  const mines = cards.find((id) => modifierOf(id) === 'efficientMines')
  return (
    <div className="mt-3 space-y-2">
      {mines != null && (
        <Act t={t} kind="chip" action={{ type: 'REACT', cardId: mines }}>
          <span {...cardHover(t, mines)}>Efficient Mines: {base.moment === 'civilise' ? 'three times the mine’s value' : 'double the mine’s value'}</span>
        </Act>
      )}
      {blowback != null && (
        <div>
          <p className="mb-1 text-xs text-neutral-400">
            <span {...cardHover(t, blowback)}>Blowback</span>: you control this event. Turn it on:
          </p>
          <div className="flex flex-wrap gap-2">
            {targets.length ? targets.map((x) => (
              <Act key={x} t={t} kind="chip" {...(t.g.areas[x] ? { area: x } : t.g.empires[x] ? { empire: x, colourOf: x } : {})} action={{ type: 'REACT', cardId: blowback, target: x }}>
                {label(x)}
              </Act>
            )) : <span className="text-xs text-neutral-500">No other target would take it.</span>}
          </div>
        </div>
      )}
      {cards.filter((id) => modifierOf(id) === 'intervention').map((iv) => (
        <div key={iv}>
          <p className="mb-1 text-xs text-neutral-400">
            <span {...cardHover(t, iv)}>Intervention</span>: put in a card of your own.
          </p>
          <div className="flex flex-wrap gap-2">
            {[iv, ...hand.filter((id) => id !== iv)].map((id) => (
              <Act key={id} t={t} kind="chip" action={{ type: 'REACT', cardId: iv, choice: String(id) }}>
                <span {...cardHover(t, id)}>{id === iv ? 'Intervention itself' : cardById(id).event.name} ({cardById(id).value}) <ArtefactBadge card={id} ctx={t.ctx} /></span>
              </Act>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

const WINDOW_TIMING = { productionStart: 'production', manoeuvreStart: 'manoeuvre', tradeStart: 'trade', freeProgress: 'any', harvest: 'harvest', conflict: 'manoeuvre', turnStart: 'any', markersPlaced: 'any', destinyStart: 'destiny', startStart: 'start', startPicked: 'start', startChosen: 'start', actionEnd: 'any', discard: 'discard', retreat: 'manoeuvre', tradeBegun: 'trade', lastStand: 'manoeuvre' } as const
const WINDOW_WORDS = { productionStart: 'Production', manoeuvreStart: 'Manoeuvre', tradeStart: 'Trade', freeProgress: 'Free progress', harvest: 'Harvest glory', conflict: 'Conflict', turnStart: 'A new turn', markersPlaced: 'Flipping action markers', destinyStart: 'Destiny', startStart: 'Start empire', startPicked: 'Start empire', startChosen: 'Start empire', actionEnd: 'The end of the action', discard: 'Discarding the empire', retreat: 'A retreat', tradeBegun: 'Trade', lastStand: 'Conflict' } as const

/** Another empire's action starts and you may play a card now (./windows.ts; hotseat, rules version 12). */
function WindowFlow({ t }: { t: Table }) {
  const w = t.g.window!
  const who = w.empireId ? t.empireName(w.empireId) : 'An empire'
  // Right-click a card to stop being asked about it (./muteReaction.ts); muting the last one offered passes.
  const mute: EventMute | undefined = t.me && t.g.reactions
    ? {
        muted: (id) => askedParts(t, id).includes('effect') && muted(t.g, t.me!, id, 'effect'),
        toggle: (id, others) => {
          const reserve = w.moment === 'manoeuvreStart' && t.g.deepReactions && reserveHolders(t.ctx).includes(t.me!) ? 1 : 0
          toggleOfferedMute(t, id, 'effect', others + reserve, { type: 'PASS_WINDOW' })
        },
      }
    : undefined
  // The empire chosen to start, before it sets up (rules version 18): Shooting Star is played on it now.
  const picked = w.moment === 'startPicked' && t.g.step.kind === 'startEmpire' && t.g.step.picked ? { player: t.g.step.player, ...t.g.step.picked } : null
  // A side retreating from a conflict (rules version 15): Rout is played now, on them.
  const fight = w.moment === 'retreat' && t.g.step.kind === 'conflicts' ? t.g.step.conflict : null
  // Your own Trade starting: the same cards are offered again beside the partners (TradeStartEvents), so passing here moves on to them. Rules version 28 asks nothing here.
  const ownTrade = w.moment === 'tradeStart' && Boolean(w.empireId && t.g.empires[w.empireId]?.owner === t.me)
  // A trade whose partner is chosen (rules version 22): Crack Trader is played now, before any card is put up.
  const traded = w.moment === 'tradeBegun' && t.g.step.kind === 'trade' ? t.g.step.trade : null
  const retreating = fight?.pendingRetreat ? (t.g.empires[fight[fight.pendingRetreat.side].empireId as string]?.name ?? 'neutral kingdom') : null
  return (
    <div>
      <Question>
        {traded ? `${who} trade with ${traded.partner === 'deck' ? 'distant lands' : t.empireName(traded.partner)}, before any card is put up.` : picked ? `${t.name(picked.player)} ${picked.player === t.me ? 'raise' : 'raises'} the ${cardById(picked.cardId).empire.name} in ${(picked.starts ?? cardById(picked.cardId).empire.starts).map(t.areaName).join(', ')}.` : w.moment === 'startChosen' && w.empireId && t.g.empires[w.empireId] ? `The ${who} rise in ${startsOf(t.g.empires[w.empireId]).map(t.areaName).join(', ')}.` : retreating ? `The ${retreating} retreat from ${t.areaName((t.g.step as { conflict: { area: string } }).conflict.area)}.` : w.moment === 'conflict' && t.g.step.kind === 'conflicts' && t.g.step.conflict ? `A round of conflict in ${t.areaName(t.g.step.conflict.area)} starts.` : w.moment === 'lastStand' && t.g.step.kind === 'conflicts' && t.g.step.conflict ? `The last units of a side have fallen in ${t.areaName(t.g.step.conflict.area)}.` : w.empireId ? `${who} ${t.g.empires[w.empireId]?.owner === t.me ? 'start' : 'starts'} ${w.moment === 'tradeStart' ? 'a' : 'its'} ${WINDOW_WORDS[w.moment]}.` : `${WINDOW_WORDS[w.moment]} is next.`} Play a card?
      </Question>
      <EventPicker t={t} timing={WINDOW_TIMING[w.moment]} mute={mute} />
      <ReserveButtons t={t} />
      {/* Stays in view under a long list of cards. */}
      <div className="sticky -bottom-2 -mb-2 bg-neutral-950 py-2">
        <Act t={t} kind="primary" action={{ type: 'PASS_WINDOW' }}>
          {ownTrade ? 'Choose a trade partner' : 'Pass'}
        </Act>
      </div>
    </div>
  )
}

/** Secret Mobilisation (rules version 13): your empires' reserve units, put all together in one area they control. */
function ReserveButtons({ t }: { t: Table }) {
  if (!t.me) return null
  const mine = Object.values(t.g.empires).filter((e) => e.owner === t.me && e.reserve?.length)
  const rows = mine.map((e) => ({ e, ...reserveAreas(t.ctx, t.me!, e.id) })).filter((r) => r.areas.length)
  if (!rows.length) return null
  return (
    <div className="my-2 space-y-1">
      {rows.map(({ e, areas }) => (
        <div key={e.id}>
          <p className="mb-1 text-xs text-neutral-400">
            {t.empireName(e.id)}: {e.reserve!.length} unit{e.reserve!.length === 1 ? '' : 's'} in reserve (Secret Mobilisation). Place them all in:
          </p>
          <div className="flex flex-wrap gap-1">
            <HighlightAreas t={t} areas={areas} of="where the reserve can go" />
            {areas.map((a) => (
              <PlaceIn key={a} t={t} area={a} label={`Place the reserve in ${t.areaName(a)}`} action={{ type: 'PLACE_RESERVE', empireId: e.id, area: a }} />
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

/** Nine Lives was played on you (rules version 13): keep the card you drew, or throw it back for another. */
function NineLivesFlow({ t }: { t: Table }) {
  const n = t.g.nineLives!
  return (
    <div>
      <Question>
        Nine Lives: keep <span {...cardHover(t, n.cardId)}>{cardById(n.cardId).event.name} <ArtefactBadge card={n.cardId} ctx={t.ctx} className="text-sm font-normal" /></span>, the card you drew?
      </Question>
      <div className="flex flex-wrap gap-2">
        <Act t={t} kind="primary" action={{ type: 'NINE_LIVES', redraw: true }}>
          Throw it back, draw another
        </Act>
        <Act t={t} action={{ type: 'NINE_LIVES', redraw: false }}>
          Keep it
        </Act>
      </div>
    </div>
  )
}

/** What an artefact asks (rules version 46, ../../engine/artefactChoices.ts), in words. */
function artefactAsks(t: Table, c: ArtefactChoice): { question: string; sub?: string } {
  const who = c.empireId ? `the ${t.empireName(c.empireId)}` : ''
  switch (c.kind) {
    case 'confucianism':
      return { question: `Adopt Confucianism, or have ${t.areaName(c.area)} disordered?`, sub: `The land just taken by ${who} was Confucian. Adopting it pays the glory of adopting a religion.` }
    case 'buddhism':
      return { question: `Disorder a land area of the ${t.empireName(c.against)}?`, sub: `They took land from ${who}, who are Buddhist.` }
    case 'penance':
      return { question: `Which area of ${who} falls into disorder?`, sub: 'They are Christian and lost a fertile area; their capital is not there to take it.' }
    case 'monument':
      return { question: `Keep ${ARTEFACT_BY_ID[c.artefact].name} in ${t.areaName(c.area)}?`, sub: `It belongs to ${who} now.` }
    case 'sack':
      return { question: `Destroy the city in ${t.areaName(c.area)}?`, sub: `${who[0].toUpperCase()}${who.slice(1)} are Barbarians. A city they keep pays and defends, but they can’t improve it without a Builder.` }
    case 'temple':
      return { question: `Destroy the temple in ${t.areaName(c.area)}?`, sub: `${who.replace(/^t/, 'T')} just took the area. Its temple halves the income there.` }
    case 'climate':
      return { question: `Halve the income of ${who} for the climate?`, sub: `The climate clock is at ${t.g.climateClock}. Two halved Productions in a row push the collapse back.` }
    case 'censure': {
      const about = c.event ? `${eventOnCard(c.event.cardId)}, played by ${t.name(c.mover)}` : `${who} for the units in other empires’ areas`
      if (c.ask === 'call') return { question: `Call a vote of the United Nations on ${about}?`, sub: 'Every other player must agree; if one doesn’t, you lose 1 glory.' }
      if (c.ask === 'vote') return { question: `Censure ${about}?`, sub: 'It takes every vote.' }
      return { question: `The United Nations censure ${c.event ? 'your card' : 'your empire'}: accept?`, sub: c.event ? `Accepting stops ${about}.` : 'Accepting sends the units back to the last area of yours they left, and none may end in another empire’s area for the rest of this action.' }
    }
  }
}

function ArtefactQuestion({ t, choice }: { t: Table; choice: ArtefactChoice }) {
  const { question, sub } = artefactAsks(t, choice)
  return (
    <div>
      <Question sub={sub}>{question}</Question>
      <div className="flex flex-wrap gap-2">
        {choiceOptions(t.ctx, choice).map((o) => (
          <Act key={o.id} t={t} kind={o.area ? 'chip' : 'secondary'} area={o.area} action={{ type: 'ANSWER_ARTEFACT', pick: o.id }}>
            {o.label}
          </Act>
        ))}
      </div>
    </div>
  )
}

const TOLLS = [0, 1, 2, 3, 5, 10]

/** Without option 16: the canals your empires hold land beside, once an empire can sail them (rules version 58). */
function canalsBeside(t: Table) {
  if (!Object.values(t.g.empires).some((e) => ageOfEmpire(e) >= 5)) return []
  return Object.keys(CANAL_NAMES).flatMap((canal) => {
    const mine = canalNeighbours(t.ctx, canal).filter((e) => e.owner === t.me)
    return mine.length ? [{ canal, empires: mine.map((e) => e.name), closed: canalDeniers(t.ctx, canal).some((e) => e.owner === t.me) }] : []
  })
}

/** Your Great Canals (rules version 46): what other players' ships pay to use each, changed at any time. */
function CanalRow({ t }: { t: Table }) {
  const mine = Object.keys(CANAL_NAMES).flatMap((canal) => {
    const c = canalOwned(t.ctx, canal)
    return c && c.owner.owner === t.me ? [{ canal, ...c }] : []
  })
  const beside = canalsBeside(t)
  if ((!mine.length && !beside.length) || t.state.status !== 'active') return null
  return (
    <>
      {beside.map(({ canal, empires, closed }) => (
        <details key={canal} className="rounded border border-neutral-800 px-1.5 py-1">
          <summary className="cursor-pointer text-xs text-neutral-300">
            {CANAL_NAMES[canal]} canal, beside the {empires.join(' and the ')}: {closed ? 'closed to others' : 'open to others'}
          </summary>
          <p className="mt-1 text-xs text-neutral-500">While you hold land beside it you may close it to other players’ ships. Your own empires always pass.</p>
          <div className="mt-1 flex flex-wrap gap-1">
            {[false, true].map((shut) => (
              <Act key={String(shut)} t={t} kind="chip" className={shut === closed ? 'border-amber-400 bg-amber-900/60' : undefined} action={{ type: 'SET_CANAL', canal, price: shut ? null : 0 }}>
                {shut ? 'Closed' : 'Open'}
              </Act>
            ))}
          </div>
        </details>
      ))}
      {mine.map(({ canal, owner, price, area }) => (
        <details key={canal} className="rounded border border-neutral-800 px-1.5 py-1">
          <summary className="cursor-pointer text-xs text-neutral-300" {...areaHover(t, area)}>
            {CANAL_NAMES[canal]} canal of the {owner.name}: {price === null ? 'closed to others' : price ? `$${price} for others` : 'free for all'}
          </summary>
          <p className="mt-1 text-xs text-neutral-500">What another player’s empire pays you, once an action, to sail through. Your own empires always pass free.</p>
          <div className="mt-1 flex flex-wrap gap-1">
            {[...new Set([...TOLLS, ...(price ? [price] : [])])].sort((a, b) => a - b).map((p) => (
              <Act key={p} t={t} kind="chip" className={p === price ? 'border-amber-400 bg-amber-900/60' : undefined} action={{ type: 'SET_CANAL', canal, price: p }}>
                {p ? `$${p}` : 'Free'}
              </Act>
            ))}
            <Act t={t} kind="chip" className={price === null ? 'border-amber-400 bg-amber-900/60' : undefined} action={{ type: 'SET_CANAL', canal, price: null }}>
              Closed
            </Act>
          </div>
        </details>
      ))}
    </>
  )
}

/** What your Oracle or Satellites showed you this turn: the cards, and from rules version 46 the stacks of units. Only you receive it (redact in ../../rules.ts). */
function PeekRow({ t }: { t: Table }) {
  const seen = t.g.peeks.filter((p) => p.player === t.me && p.turn === t.g.turn)
  if (!seen.length) return null
  return (
    <details className="rounded border border-neutral-800 px-1.5 py-1">
      <summary className="cursor-pointer text-xs text-neutral-300">What you spied out this turn</summary>
      {seen.map((p, i) => (
        <div key={i} className="mt-1 text-xs text-neutral-300">
          <span className="text-neutral-500">{p.source}, {t.name(p.target)}:</span>{' '}
          {p.cards.map((c, j) => (
            <span key={j} {...cardHover(t, c)}>
              {j ? ', ' : ''}
              {cardById(c).event.name}
            </span>
          ))}
          {(p.stacks ?? []).map((s) => (
            <div key={`${s.area}-${s.empireId}`} {...areaHover(t, s.area)}>
              {t.areaName(s.area)}, {t.empireName(s.empireId)}: {s.types.map((x) => UNIT_TYPE[x]?.name ?? x).join(', ')}
            </div>
          ))}
        </div>
      ))}
    </details>
  )
}

/** Plague struck: choose the next area it goes to, next to the last one (rules version 11). */
function PlagueFlow({ t }: { t: Table }) {
  const p = t.g.plague!
  const options = plagueOptions(t.ctx, p.last, p.chosen)
  return (
    <div>
      <Question sub={`It strikes if the card picked is more than that empire’s leaders.`}>Where does the plague go next?</Question>
      <div className="flex flex-wrap gap-2">
        <HighlightAreas t={t} areas={options} of="where the plague can go" />
        {options.map((a) => (
          <Act key={a} t={t} kind="chip" area={a} action={{ type: 'PLAGUE_AREA', area: a }}>
            {t.areaName(a)}
            {t.g.areas[a]?.heldBy ? <span className="ml-1 opacity-70">· {t.empireName(t.g.areas[a].heldBy!)}</span> : null}
          </Act>
        ))}
      </div>
    </div>
  )
}

function Waiting({ t }: { t: Table }) {
  const s = t.g.step
  const who = t.state.pendingPlayerIds.map(t.name)
  return (
    <div>
      <Question sub={t.g.lastEvents.length ? t.g.lastEvents.slice(-3).join(' ') : undefined}>{who.length ? `Waiting for ${who.join(', ')}` : 'Nothing to do right now'}</Question>
      {'player' in s && <p className="text-xs text-neutral-500">{describeStep(t)}</p>}
      <WildPlans t={t} />
      <div className="mt-2 flex flex-col gap-1">
        <CanalRow t={t} />
        <PeekRow t={t} />
      </div>
    </div>
  )
}

function describeStep(t: Table): string {
  const s = t.g.step
  switch (s.kind) {
    case 'flip':
      return `${ACTION_LABEL[s.action]}: ${t.name(s.player)} may flip a marker.`
    case 'build':
      return `${t.empireName(s.empireId)} is building.`
    case 'move':
      return `${t.empireName(s.empireId)} is manoeuvring.`
    case 'conflicts':
      return s.conflict ? `Battle in ${t.areaName(s.conflict.area)}, round ${s.conflict.round}.` : `${t.empireName(s.empireId)} chooses which conflict to resolve.`
    case 'trade':
      return `${t.empireName(s.trade.empireId)} trades with ${s.trade.partner === 'deck' ? 'distant lands' : t.empireName(s.trade.partner)}.`
    case 'civilise':
      return `${s.empireId ? t.empireName(s.empireId) : t.name(s.player)} is civilising.`
    default:
      return ''
  }
}

function GameOverOrders({ t }: { t: Table }) {
  // The winner first, also when glory doesn't decide it (General AI).
  const won = (p: PlayerId) => (t.state.winnerPlayerIds?.includes(p) ? 1 : 0)
  const ranking = [...t.state.turnOrder].sort((a, b) => won(b) - won(a) || (t.g.players[b]?.glory ?? 0) - (t.g.players[a]?.glory ?? 0))
  return (
    <div>
      <Question sub={t.g.ended?.reason}>The game is over</Question>
      <ol className="flex flex-col gap-1 text-sm">
        {ranking.map((p, i) => (
          <li key={p} className="flex justify-between">
            <span>
              {i + 1}. {t.name(p)}
            </span>
            <strong className="text-amber-200">{t.g.players[p]?.glory} glory</strong>
          </li>
        ))}
      </ol>
    </div>
  )
}

// ------------------------------------------------------------------ markers

const FACES: { face: MarkerFace; letter: string; label: string }[] = [
  { face: 'start', letter: 'S', label: 'Start' },
  { face: 'production', letter: 'P', label: 'Production' },
  { face: 'trade', letter: 'T', label: 'Trade' },
  { face: 'manoeuvre', letter: 'M', label: 'Manoeuvre' },
  { face: 'destiny', letter: 'D', label: 'Destiny' },
  { face: 'civilise', letter: 'C', label: 'Civilise' },
  { face: 'discard', letter: 'X', label: 'Discard' },
  { face: 'wild', letter: 'W', label: 'Wild' },
]

/**
 * Placing markers: a face for each of your empires and the ones in front of you, secret until flipped.
 * On a phone (Lior, 20 Dec 2026) each empire comes as its card from the Empires panel with its marker row
 * under it, one after another, and the panel scrolls as a whole down to the next empire (no clicks to reach
 * it); no list of the chosen markers above the Lock in button (the rows say it).
 * The Wild card goes by itself to an action whose marker is already on another row (./markerChoice.ts).
 */
function MarkersFlow({ t }: { t: Table }) {
  const phone = useContext(PhoneOrders)
  const s = t.g.step
  const me = t.me!
  const mine = useMemo(() => Object.values(t.g.empires).filter((e) => e.owner === me), [t.g.empires, me])
  const pool = useMemo(() => markerFaces(t.ctx, me), [t.ctx, me])
  const allowance = nonEmpireAllowance(t.ctx, me)
  // After an Undo of these markers, start from the faces undone.
  const again = undone(t.state, me, 'PLACE_MARKERS')
  const [faces, setFaces] = useState<Record<string, MarkerFace | null>>(() => Object.fromEntries((again?.placements ?? []).filter((p) => p.empireId).map((p) => [p.empireId!, p.face])))
  // What each Wild card really is, by row (an empire id, or loose-<i>): set, it is offered only at that action (ActionMarker.plan).
  const [plans, setPlans] = useState<Record<string, ActionKind>>(() => Object.fromEntries((again?.placements ?? []).flatMap((p, i, all) => (p.plan ? [[p.empireId ?? `loose-${all.slice(0, i).filter((x) => !x.empireId).length}`, p.plan]] : []))))
  // A note per empire (./PlanNote.tsx), starting from the ones already written this turn (after an Undo).
  const [notes, setNotes] = useState<Record<string, string>>(() => Object.fromEntries(mine.map((e) => [e.id, currentPlan(t.g, me, e.id)?.text ?? ''])))
  const [loose, setLoose] = useState<(MarkerFace | null)[]>(() => {
    const placed = (again?.placements ?? []).filter((p) => !p.empireId).map((p) => p.face as MarkerFace | null)
    // Never more than the rules allow now (none once you hold your maximum of empires, 01.003).
    return placed.length ? placed.slice(0, allowance) : allowance > 0 ? [null] : []
  })
  if (s.kind !== 'markers') return null
  const waitingMe = s.waiting.includes(me)
  // Bribed Minister (c131): the markers of the player you were shown.
  const bribe = t.g.turnCards?.turn === t.g.turn ? t.g.turnCards.bribed : undefined
  const peeked = bribe && bribe.player === me && waitingMe ? t.g.markers.filter((m) => m.owner === bribe.peek && !m.flipped) : []
  // No list of the players here: the bar at the top shows who is still placing (Lior, 26 Dec 2026).
  const header = (title: string) => (
    <div className={`mb-1.5 flex flex-wrap items-center gap-1 ${phone ? 'pr-9 [&>h3]:pr-0!' : ''}`}>
      <h3 className="text-sm font-semibold text-neutral-50">{title}</h3>
    </div>
  )
  if (!waitingMe) return header('Markers locked in')
  // Every marker being chosen: your empires in order, then the ones in front of you.
  const rows: MarkerRow[] = [...mine.map((e) => ({ key: e.id as string, face: faces[e.id] ?? null })), ...loose.map((face, i) => ({ key: `loose-${i}`, face }))].map((r) => (r.face === 'wild' && plans[r.key] ? { ...r, plan: plans[r.key] } : r))
  const keep = (next: MarkerRow[]) => {
    const own = next.filter((r) => !r.key.startsWith('loose-'))
    setFaces(Object.fromEntries(own.map((r) => [r.key, r.face])))
    setLoose(next.filter((r) => r.key.startsWith('loose-')).map((r) => r.face))
    setPlans(Object.fromEntries(next.flatMap((r) => (r.plan ? [[r.key, r.plan]] : []))))
  }
  const left = (face: MarkerFace) => leftOf(rows, pool, face)
  const remaining = pool.length - rows.filter((r) => r.face).length
  const missing = mine.find((e) => !faces[e.id])
  const action: ActionBody = { type: 'PLACE_MARKERS', prompt: s.prompt, placements: rows.filter((r) => r.face).map((r) => ({ empireId: r.key.startsWith('loose-') ? null : r.key, face: r.face!, ...(r.plan ? { plan: r.plan } : {}) })) }
  const reason = missing ? `Choose a marker for ${missing.name}.` : loose.some((f) => !f) ? 'Choose a face for the marker in front of you, or remove it.' : why(t, action)
  // The keyboard (../keyHints.tsx): the first row still without a face takes the face letters as keys (S, P, T…); once all are set, the last row does.
  const lettered = (rows.find((r) => !r.face) ?? rows[rows.length - 1])?.key
  const startNow = startChecks(t)
  // The highlighted empire row (the top one until another is clicked; choosing a face moves it to the next empire without one): its card is pinned in the Empires dock and the map turns to it (./EmpiresPanel.tsx markerEmpire).
  const lit = markerEmpire(t)
  // Each empire's glory and place at the last Harvest, under the highlighted row only (Lior, 17 and 20 Dec 2026).
  const harvested = lastHarvestGlory(t)
  const pick = (key: string) => {
    if (!t.g.empires[key]) return
    if (key === lit) {
      t.centre(empireFocusAreas(t, t.g.empires[key]))
    } else t.setMarkerFocus(key)
  }
  const press = (key: string, next: MarkerRow[]) => {
    keep(next)
    // A face chosen for an empire: the highlight moves on to the next one still without a marker (wrapping), if any.
    const i = mine.findIndex((e) => e.id === key)
    if (i < 0 || !next.find((r) => r.key === key)?.face) return
    const on = [...mine.slice(i + 1), ...mine.slice(0, i)].find((e) => !next.find((r) => r.key === e.id)?.face)
    if (on) t.setMarkerFocus(on.id)
  }
  const row = (key: string, label: ReactNode, extra?: ReactNode, below?: ReactNode) => {
    const chosen = rows.find((r) => r.key === key)
    const value = chosen?.face ?? null
    const current = actionOf(chosen)
    return (
    <div key={key} onClick={(ev) => !(ev.target as HTMLElement).closest('button, textarea, input') && pick(key)} aria-current={key === lit ? 'true' : undefined} className={`flex flex-col gap-1 rounded border p-1.5 ${key === lit ? 'border-amber-400 bg-amber-950/30 ring-1 ring-amber-400/40' : t.g.empires[key] ? 'cursor-pointer border-neutral-800 hover:border-neutral-600' : 'border-neutral-800'}`}>
      <div className="flex items-center gap-1 text-xs text-neutral-300">
        {label}
        {extra}
      </div>
      <div className="flex flex-wrap items-center gap-1">
        {FACES.filter((f) => pool.includes(f.face)).map((f) => {
          // Production on an empire shows the treasury after it, green when that is more than now, red when less or short for upkeep,
          // and on a phone, where there is no hovering, the income beside it (Lior, 22 Dec 2026);
          // Start turns red when no card in your hand can start now (./StartTip.tsx).
          const prod = f.face === 'production' && t.g.empires[key] ? productionAfter(t, t.g.empires[key]) : null
          const noStart = f.face === 'start' && !startNow.some((c) => 'age' in c)
          // Start on an empire already in play is a very special case: a tiny button (Lior, 25 Dec 2026). Its ::after
          // (::before is the key badge, on its corner here, ../keyHints.tsx) reaches into the row's padding and gaps, so it still takes a thumb like the others.
          const tiny = f.face === 'start' && Boolean(t.g.empires[key])
          const size = tiny ? "relative h-5 w-5 text-[10px] after:absolute after:-inset-y-1.5 after:-right-1 after:-left-1.5 after:content-['']" : `h-8 text-sm ${prod === null ? 'w-8' : 'min-w-8 px-1.5'}`
          // What pressing it would do (./markerChoice.ts). With a Wild card on the row the action it really is is marked too (Lior, 13 Dec 2026): it is offered only at that action (ActionMarker.plan).
          const next = pressFace(rows, key, f.face, pool)
          const on = value === f.face
          const planned = !on && current === f.face
          // Its own marker is on another row: it would be placed with the Wild card (Lior, 30 Dec 2026).
          const byWild = f.face !== 'wild' && !on && (planned || next?.find((r) => r.key === key)?.face === 'wild')
          // Civilise and Trade on an empire: hovering (a long press on a phone) shows what they would bring (./ActionPreview.tsx).
          const preview = (f.face === 'civilise' || f.face === 'trade') && t.g.empires[key] ? f.face : null
          const tone = on ? 'border-amber-300 bg-amber-600 text-white' : planned ? 'border-amber-300 bg-amber-900/70 text-amber-100 ring-1 ring-amber-300' : noStart ? 'border-rose-700 bg-rose-950/60 text-rose-300 hover:bg-rose-900/60' : `${byWild ? 'border-dashed border-amber-500/80' : 'border-neutral-600'} bg-neutral-800 text-neutral-100 hover:bg-neutral-700`
          const b = (
            <button key={f.face} type="button" title={prod !== null || f.face === 'start' || preview ? undefined : byWild ? `${f.label}, with your Wild card: offered only then, not at every action` : `${f.label} (${left(f.face)} left)`} aria-label={byWild ? `Wild as ${f.label}` : `${f.label} (${left(f.face)} left)`} aria-pressed={on || planned} className={`${size} rounded border font-bold ${tone} disabled:opacity-25`} disabled={!next} data-key-corner={tiny || undefined} data-key-prefer={key === lettered ? f.letter : undefined} onClick={() => next && press(key, next)}>
              {f.letter}
              {prod !== null && <span className={`ml-1 text-xs ${prod.after < 0 || prod.net < 0 ? 'text-rose-300' : prod.net > 0 ? 'text-emerald-300' : 'text-neutral-300'}`}>{prod.after < 0 ? `short $${-prod.after}` : `$${prod.after}`}</span>}
              {prod !== null && phone && <span className={`ml-1 text-xs font-normal ${value === f.face ? 'text-white' : 'text-neutral-300'}`}>(+{prod.income})</span>}
            </button>
          )
          // Production: hovering shows what it would bring this empire (income, upkeep, what's left).
          return f.face === 'production' && t.g.empires[key] ? (
            <ProductionHover key={f.face} t={t} empires={[t.g.empires[key]]}>
              {b}
            </ProductionHover>
          ) : f.face === 'start' ? (
            <StartHover key={f.face} t={t} checks={startNow}>
              {b}
            </StartHover>
          ) : preview ? (
            <ActionPreviewHover key={f.face} t={t} e={t.g.empires[key]} face={preview}>
              {b}
            </ActionPreviewHover>
          ) : (
            b
          )
        })}
      </div>
      {value === 'wild' && <p className="text-xs text-neutral-400">{plans[key] ? `Wild as ${ACTION_LABEL[plans[key]]}` : 'Wild: asked at every action'}</p>}
      {below}
    </div>
    )
  }
  const faceLabel = (f: MarkerFace) => FACES.find((x) => x.face === f)?.label ?? f
  const dock = (
    <PlanDock
      t={t}
      title="Your markers"
      items={phone ? [] : [
        ...mine.filter((e) => faces[e.id]).map((e) => ({ label: <><strong>{e.name}</strong>: {faceLabel(faces[e.id]!)}{faces[e.id] === 'wild' && plans[e.id] ? ` as ${ACTION_LABEL[plans[e.id]]}` : ''}{notes[e.id]?.trim() ? <span className="text-amber-300" title={notes[e.id]}> ✎</span> : null}</>, onDrop: () => keep(clearRow(rows, e.id, pool)), dropLabel: `Take the marker off ${e.name}` })),
        ...loose.flatMap((f, i) => (f ? [{ label: <>In front of you: {faceLabel(f)}{f === 'wild' && plans[`loose-${i}`] ? ` as ${ACTION_LABEL[plans[`loose-${i}`]]}` : ''}</>, onDrop: () => keep(clearRow(rows, `loose-${i}`, pool)), dropLabel: 'Clear this marker' }] : [])),
      ]}
      empty={null}
      totals={
        <>
          <strong className="text-neutral-100">{remaining}</strong> left
        </>
      }
      actions={
        <button type="button" className={primary} disabled={t.submitting || Boolean(reason)} onClick={() => t.act(action, planNoteActions(t, notes, faces, mine.map((e) => e.id)))}>
          Lock in markers
        </button>
      }
      reason={reason}
    />
  )
  const markerRow = (e: (typeof mine)[number]) =>
    row(
      e.id,
      <><span className="h-2.5 w-2.5 rounded-sm" style={{ background: swatch(unitColour(e.counterSet)) }} /><strong {...empireHover(t, e.id)}>{e.name}</strong></>,
      undefined,
      <>
        {e.id === lit && !phone && <HarvestGloryLine t={t} id={e.id} last={harvested} />}
        <AheadReminder t={t} empireId={e.id} />
        <PlanNoteInput empireName={e.name} value={notes[e.id] ?? ''} onChange={(text) => setNotes({ ...notes, [e.id]: text })} privateNote={t.turnNote.privateAllowed} />
      </>,
    )
  const looseRows = loose.map((_, i) =>
    row(
      `loose-${i}`,
      <span>In front of you</span>,
      <button type="button" className="ml-auto text-neutral-500 hover:text-rose-300" onClick={() => keep(removeLoose(rows, i, pool))} aria-label="Remove this marker">
        ✕
      </button>,
    ),
  )
  const looseExtras = (
    <>
      {allowance === 0 && (
        <p className="text-xs text-neutral-400" title="01.003">At your maximum of {maxEmpires(t.ctx)} empire{maxEmpires(t.ctx) === 1 ? '' : 's'}: no marker in front of you.</p>
      )}
      {loose.length < allowance && (
        <button type="button" className={secondary} onClick={() => setLoose([...loose, null])}>
          + Marker in front of you ({allowance - loose.length})
        </button>
      )}
    </>
  )
  if (phone) {
    return (
      <div className="flex flex-col gap-1.5">
        {header('Place your markers')}
        {peeked.length > 0 && bribe && (
          <p className="rounded border border-amber-700/60 bg-amber-950/30 p-1.5 text-xs text-amber-200">
            Bribed Minister: {t.name(bribe.peek)}’s markers are {peeked.map((m) => `${faceLabel(m.face)}${m.empireId ? ` on ${t.empireName(m.empireId)}` : ' (loose)'}`).join(', ')}. Place yours again.
          </p>
        )}
        {mine.map((e) => (
          <section key={e.id} aria-label={`Marker for ${e.name}`} className="flex flex-col gap-1">
            {/* Only the highlighted empire shows its card; the others are just their marker rows until picked (Lior, 21 Dec 2026). */}
            {e.id === lit && <EmpireCard t={t} e={t.view.empires[e.id] ?? e} was={e} acting={false} compact folded />}
            {markerRow(e)}
          </section>
        ))}
        {looseRows}
        {looseExtras}
        {dock}
      </div>
    )
  }
  return (
    <PlanFlow dock={dock}>
      {header('Place your markers')}
      {peeked.length > 0 && bribe && (
        <p className="mb-2 rounded border border-amber-700/60 bg-amber-950/30 p-1.5 text-xs text-amber-200">
          Bribed Minister: {t.name(bribe.peek)}’s markers are {peeked.map((m) => `${faceLabel(m.face)}${m.empireId ? ` on ${t.empireName(m.empireId)}` : ' (loose)'}`).join(', ')}. Place yours again.
        </p>
      )}
      <div className="flex flex-col gap-1.5">
        {mine.map(markerRow)}
        {looseRows}
        {looseExtras}
      </div>
    </PlanFlow>
  )
}

/** What a Wild card really is: one action, or ask at each (the rulebook's way, and the default). */
function WildPlanPicker({ plan, set, disabled = false }: { plan: ActionKind | null; set: (a: ActionKind | null) => void; disabled?: boolean }) {
  const tone = (on: boolean) => `h-6 rounded border px-1.5 text-xs ${on ? 'border-amber-300 bg-amber-600 text-white' : 'border-neutral-700 bg-neutral-900 text-neutral-300 hover:bg-neutral-800'} disabled:opacity-40`
  return (
    <div className="flex flex-wrap items-center gap-1" role="group" aria-label="What the Wild card really is">
      <span className="text-xs text-neutral-400">Wild really is:</span>
      {ACTIONS.map((a) => (
        <button key={a} type="button" className={tone(plan === a)} disabled={disabled} title={`Offer it only at ${ACTION_LABEL[a]}: you won't be asked at the other actions`} aria-pressed={plan === a} onClick={() => set(plan === a ? null : a)}>
          {FACES.find((f) => f.face === a)?.letter ?? a} <span className="sr-only">{ACTION_LABEL[a]}</span>
        </button>
      ))}
      <button type="button" className={tone(plan === null)} disabled={disabled} title="Ask me at every action, as the rulebook does" aria-pressed={plan === null} onClick={() => set(null)}>
        Ask each action
      </button>
    </div>
  )
}

/** Your face-down Wild cards once markers are down: what each really is, changeable until it is flipped (WILD_PLAN). Secret. */
function WildPlans({ t }: { t: Table }) {
  const me = t.me
  if (!me || t.g.step.kind === 'markers' || t.state.status !== 'active') return null
  const wilds = t.g.markers.filter((m) => m.owner === me && !m.flipped && m.face === 'wild')
  if (!wilds.length) return null
  return (
    <div className="mt-3 flex flex-col gap-1 border-t border-neutral-800 pt-2">
      {wilds.map((m) => (
        <div key={m.id} className="flex flex-col gap-0.5">
          <span className="text-xs text-neutral-300">
            Your Wild card {m.empireId ? <>on <strong>{t.empireName(m.empireId)}</strong></> : 'in front of you'}
            {m.plan ? ` waits for ${ACTION_LABEL[m.plan]}.` : ' is offered at every action.'}
          </span>
          <WildPlanPicker plan={m.plan ?? null} disabled={t.submitting} set={(plan) => t.act({ type: 'WILD_PLAN', markerId: m.id, plan })} />
        </div>
      ))}
    </div>
  )
}

// ------------------------------------------------------------------ flip

function FlipFlow({ t }: { t: Table }) {
  const s = t.g.step
  const phone = useContext(PhoneOrders)
  if (s.kind !== 'flip') return null
  const ms = candidates(t.ctx, t.me!, s.action)
  const plusGo = plusGoAvailable(t.ctx, t.me!) ? t.g.lastActed : null
  // The highlighted empire (the top one until another row is clicked): pinned in the Empires dock, the map fitted to it (./EmpiresPanel.tsx markerEmpire).
  const lit = markerEmpire(t)
  const pick = (id: EmpireId | null) => {
    if (!id || !t.g.empires[id]) return
    if (id === lit) {
      t.centre(empireFocusAreas(t, t.g.empires[id]))
    } else t.setMarkerFocus(id)
  }
  return (
    <div className={phone ? 'flex min-h-full flex-col' : undefined}>
      <Question>{ACTION_LABEL[s.action]}: act now?</Question>
      <div className="flex flex-col gap-1.5">
        {ms.map((m) => (
          <ProductionHover key={m.id} t={t} empires={s.action === 'production' && m.empireId && t.g.empires[m.empireId] ? [t.g.empires[m.empireId]] : []}>
          <div onClick={(ev) => !(ev.target as HTMLElement).closest('button') && pick(m.empireId)} aria-current={m.empireId && m.empireId === lit ? 'true' : undefined} className={`flex items-center gap-2 rounded border p-1.5 ${phone ? 'flex-wrap' : ''} ${m.empireId && m.empireId === lit ? 'border-amber-400 bg-amber-950/30 ring-1 ring-amber-400/40' : m.empireId ? 'cursor-pointer border-neutral-800 hover:border-neutral-600' : 'border-neutral-800'}`}>
            <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: m.empireId && t.g.empires[m.empireId] ? swatch(unitColour(t.g.empires[m.empireId].counterSet)) : '#666' }} />
            <span className={`text-sm ${phone ? 'min-w-0 flex-1' : ''}`}>
              <strong>{m.empireId ? t.empireName(m.empireId) : 'Marker in front of you'}</strong>
              <span className="text-xs text-neutral-400"> · {m.face === 'wild' ? 'Wild' : ACTION_LABEL[m.face]}</span>
              {m.empireId && <PlanReminder t={t} empireId={m.empireId} />}
            </span>
            {/* On a phone the buttons have a line of their own from the left edge, Flip and act first: in reach of the left thumb (Lior, 25 Dec 2026). */}
            <span className={phone ? 'flex w-full flex-row-reverse justify-end gap-2' : 'ml-auto flex gap-1'}>
              <Opt t={t} action={{ type: 'FLIP', markerId: m.id, forumPass: true, ...(m.face === 'wild' ? { as: s.action } : {}) }}>
                Pass, bank a +1 go
              </Opt>
              <Act t={t} kind="primary" colourOf={m.empireId ?? undefined} action={{ type: 'FLIP', markerId: m.id, ...(m.face === 'wild' ? { as: s.action } : {}) }}>
                Flip and act
              </Act>
            </span>
          </div>
          </ProductionHover>
        ))}
      </div>
      {plusGo && (
        <div className="mt-2 rounded border border-amber-800/60 p-1.5">
          <div className="mb-1 text-xs text-neutral-300">
            Forum: spend a +1 go — <strong>{t.empireName(plusGo.empireId)}</strong> take a second, different action now
          </div>
          <div className="flex flex-wrap gap-1">
            {ACTIONS.filter((a) => a !== plusGo.action).map((a) => (
              <Opt key={a} t={t} kind="chip" action={{ type: 'USE_PLUS_GO', as: a, empireId: plusGo.empireId }}>
                {ACTION_LABEL[a]}
              </Opt>
            ))}
          </div>
        </div>
      )}
      {phone && <WildPlans t={t} />}
      {/* On a phone at the foot of the panel, away from Flip and act (Lior, 25 Dec 2026), and in view however long the list. */}
      <div className={phone ? 'sticky bottom-0 mt-auto flex bg-neutral-950 pt-2' : 'mt-2 flex gap-2'}>
        <Act t={t} action={{ type: 'PASS_ACTION' }}>
          Not yet
        </Act>
      </div>
      {!phone && <WildPlans t={t} />}
    </div>
  )
}

/** Sends the conversion planned (ConvertPlanner); disabled until its unit and area are picked. */
function ConvertButton({ t }: { t: Table }) {
  const mv = t.moving?.source === 'christianity' ? t.moving.plan[0] : undefined
  const to = mv?.path[mv.path.length - 1]
  return (
    <button type="button" className={primary} disabled={t.submitting || !mv || !to} onClick={() => mv && to && (t.act(convertAction(mv.unitIds[0], to)), t.setConverting(false))}>
      Convert{to ? ` ${t.areaName(to)}` : ''}
    </button>
  )
}

/**
 * Christianity's conversion move, planned like a Manoeuvre (useMovePlan with
 * source 'christianity'): where from, which unit, which neutral area — only
 * what the power allows (engine/powers.ts christianityTargets), on the map
 * or with these buttons — then one Submit. The heading is always the next
 * thing to do. The areas it can start from are only outlined on the map, not
 * listed here too (Lior, 26 Dec 2026), so choosing the power brings them all
 * into view (PreActionFlow). Once planned, the move stands here on a phone,
 * whose plan dock is a tab of its own.
 */
function ConvertPlanner({ t }: { t: Table }) {
  const p = t.moving
  const phone = useContext(PhoneOrders)
  if (!p || p.source !== 'christianity') return null
  const mv = p.plan[0]
  const to = mv?.path[mv.path.length - 1]
  const unit = mv ? t.g.units[mv.unitIds[0]] : null
  const dock = (
    <PlanDock
      t={t}
      title="Conversion"
      items={mv && unit && to ? [{ label: <>{UNIT_TYPE[unit.type]?.name ?? 'Unit'}: {t.areaName(unit.area)} → {t.areaName(to)}</>, area: to, onDrop: p.clear, dropLabel: 'Drop the move' }] : []}
      empty="No move planned yet."
      onClear={p.clear}
      error={p.error}
      actions={<ConvertButton t={t} />}
    >
      {p.narration.length > 0 && (
        <div className="mt-1 border-t border-neutral-800 pt-1 text-[11px] text-neutral-400">
          <div className="mb-0.5 font-semibold">What this will do</div>
          {p.narration.map((x, i) => (
            <div key={i}>{x}</div>
          ))}
        </div>
      )}
    </PlanDock>
  )
  return (
    <div className="w-full">
      <PlanFlow dock={dock}>
        {p.origin ? (
          <Question inner>{p.units.length ? 'Which area does it convert?' : `Which unit goes from ${t.areaName(p.origin)}?`}</Question>
        ) : unit && to ? (
          <Question inner sub={phone ? undefined : 'The move is planned: send it with Convert below.'}>Ready to convert {t.areaName(to)}</Question>
        ) : p.starts.length ? (
          <Question inner sub="It moves into a neutral area next to it and converts it.">Pick an outlined area on the map to send a unit from</Question>
        ) : (
          <Question inner>No unit can convert an area now</Question>
        )}
        {p.origin && <ConvertSteps t={t} p={p} />}
        {!p.origin && unit && to && phone && (
          <div className="mb-2 text-xs text-neutral-300">
            <div className="flex items-center gap-2 text-sm" role="group" aria-label="The conversion planned">
              <UnitFace type={unit.type} set={unit.set} />
              <span>
                {t.areaName(unit.area)} → <strong>{t.areaName(to)}</strong>
              </span>
            </div>
            {/* The first line says the move again; the rest what may stop it. */}
            {p.narration.slice(1).map((x, i) => (
              <p key={i} className="mt-1">
                {x}
              </p>
            ))}
          </div>
        )}
        {(p.origin || mv) && (
          <button type="button" className={secondary} onClick={p.clear}>
            {p.origin ? '← Pick another area' : 'Change the move'}
          </button>
        )}
      </PlanFlow>
    </div>
  )
}

const POWER_LABEL: Record<string, string> = {
  christianityConvert: 'Christianity: convert',
  christianityDisorder: 'Christianity: disorder',
  buddhismCalm: 'Buddhism: calm disorder',
  populistCalm: 'Populist: calm disorder',
  oracle: 'Oracle',
  satellites: 'Satellites',
}

/**
 * Powers that act before the action, each with its target as buttons: an
 * area (lit on the map too), a unit to send in, a player to look at, how many
 * cards Satellites buy. A power with one choice to make is one click; the
 * conversion (area, then unit) and Satellites (player, then cards) are a
 * small plan with one button to send. While the conversion is planned, Convert
 * is the main button and going on without it a smaller one (Lior, 26 Dec
 * 2026); on a phone, where the plan dock is a tab of its own, Convert stands
 * here too.
 */
function PreActionFlow({ t }: { t: Table }) {
  const s = t.g.step
  const phone = useContext(PhoneOrders)
  const [plan, setPlan] = useState<{ power: string | null; area: AreaId | null; target: PlayerId | null; cards: number; stacks: { area: AreaId; empireId: EmpireId }[] }>({ power: null, area: null, target: null, cards: 1, stacks: [] })
  if (s.kind !== 'preAction') return null
  const m = t.g.markers.find((x) => x.id === s.marker)
  const e = m?.empireId ? t.g.empires[m.empireId] : null
  const powers = e ? availablePreActions(t.ctx, e, s.used) : []
  const christian = e && (powers.includes('christianityConvert') || powers.includes('christianityDisorder')) ? christianityTargets(t.ctx, e) : null
  const disordered = e ? areasOf(t.ctx, e.id).filter((a) => t.g.areas[a].disordered) : []
  const others = t.state.players.filter((p) => p.id !== t.me)
  const converting = plan.power === 'christianityConvert'
  const pick = (power: string) => {
    const next = plan.power === power ? null : power
    setPlan({ power: next, area: null, target: null, cards: 1, stacks: [] })
    // The conversion move is planned with the Manoeuvre planner (map and buttons alike).
    t.setConverting(next === 'christianityConvert')
    // Where it can start from is only on the map, so all of it comes into view.
    const moves = next === 'christianityConvert' ? convertMoves(t.state, t.me) : null
    if (moves?.byUnit.size) t.centre([...new Set([...moves.byUnit.keys()].map((id) => t.g.units[id].area))])
  }
  const head = (power: string, label: string) => (
    <button type="button" className={chip(plan.power === power)} onClick={() => pick(power)}>
      {label}
    </button>
  )
  return (
    <div>
      <Question>Use a power first?</Question>
      <div className="flex flex-wrap gap-1.5">{powers.map((p) => <span key={p}>{head(p, POWER_LABEL[p] ?? p)}</span>)}</div>
      <div className="mt-2 flex flex-wrap gap-1">
        {converting && <ConvertPlanner t={t} />}
        {plan.power === 'christianityDisorder' && <HighlightAreas t={t} areas={christian?.disorder ?? []} of="areas to disorder" />}
        {plan.power === 'christianityDisorder' &&
          christian?.disorder.map((a) => (
            <Opt key={a} t={t} kind="chip" area={a} action={{ type: 'PRE_ACTION', power: 'christianityDisorder', area: a }}>
              Disorder {t.areaName(a)}
            </Opt>
          ))}
        {(plan.power === 'buddhismCalm' || plan.power === 'populistCalm') && <HighlightAreas t={t} areas={disordered} of="areas to calm" />}
        {(plan.power === 'buddhismCalm' || plan.power === 'populistCalm') &&
          disordered.map((a) => (
            <Opt key={a} t={t} kind="chip" area={a} action={{ type: 'PRE_ACTION', power: plan.power as 'buddhismCalm' | 'populistCalm', area: a }}>
              Calm {t.areaName(a)}
            </Opt>
          ))}
        {plan.power === 'oracle' &&
          e &&
          oracleTargets(t.ctx, e).map((p) => (
            <Opt key={p} t={t} kind="chip" action={{ type: 'PRE_ACTION', power: 'oracle', target: p }}>
              Look at {t.name(p)}’s hand
            </Opt>
          ))}
        {plan.power === 'satellites' && e && (
          <div className="flex w-full flex-col gap-1">
            <div className="flex flex-wrap gap-1">
              {others.map((p) => (
                <button key={p.id} type="button" className={chip(plan.target === p.id)} onClick={() => setPlan({ ...plan, target: p.id, stacks: [] })}>
                  {t.name(p.id)}
                </button>
              ))}
            </div>
            {plan.target && t.g.printedArtefacts && (
              <div className="flex flex-wrap gap-1">
                {satelliteStacks(t.ctx, plan.target).map((s) => {
                  const at = plan.stacks.findIndex((x) => x.area === s.area && x.empireId === s.empireId)
                  return (
                    <button key={`${s.area}-${s.empireId}`} type="button" className={chip(at >= 0)} aria-pressed={at >= 0} disabled={at < 0 && plan.cards + plan.stacks.length >= e.money} onClick={() => setPlan({ ...plan, stacks: at >= 0 ? plan.stacks.filter((_, i) => i !== at) : [...plan.stacks, s] })} {...areaHover(t, s.area)}>
                      Units in {t.areaName(s.area)}
                    </button>
                  )
                })}
              </div>
            )}
            {plan.target && (
              <div className="flex items-center gap-1 text-xs">
                <button type="button" className={secondary} disabled={plan.cards <= (t.g.printedArtefacts && plan.stacks.length ? 0 : 1)} onClick={() => setPlan({ ...plan, cards: plan.cards - 1 })} aria-label="One card fewer">
                  −
                </button>
                <span className="w-28 text-center">
                  {plan.cards} card{plan.cards === 1 ? '' : 's'} · ${plan.cards + plan.stacks.length}
                </span>
                <button type="button" className={secondary} disabled={plan.cards >= Math.min(e.money - plan.stacks.length, t.g.players[plan.target]?.hand.length ?? 0)} onClick={() => setPlan({ ...plan, cards: plan.cards + 1 })} aria-label="One card more">
                  +
                </button>
                <Opt t={t} kind="primary" action={{ type: 'PRE_ACTION', power: 'satellites', target: plan.target, cards: plan.cards, ...(plan.stacks.length ? { stacks: plan.stacks } : {}) }}>
                  Spy
                </Opt>
              </div>
            )}
          </div>
        )}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {converting && phone && <ConvertButton t={t} />}
        <Act t={t} kind={converting ? 'secondary' : 'primary'} action={{ type: 'PRE_ACTION', power: 'none' }}>
          Go on to {ACTION_LABEL[s.action]}
        </Act>
      </div>
    </div>
  )
}

// ------------------------------------------------------------------ start

const FRIENDLY_NATIVES = CE_ID_BASE + 141

/**
 * Friendly Natives in your hand (c141, rules version 16: played once the
 * empire is chosen): the start areas of this card it could win over, with
 * whose units, in words — null when you don't hold it or it could do nothing.
 * A card with a start rule counts every area it could start in.
 */
function nativesNote(t: Table, card: Card): string | null {
  if (!t.me || !t.g.chosenStart || !t.g.players[t.me]?.hand.includes(FRIENDLY_NATIVES) || !ceEventEffect(t.g, FRIENDLY_NATIVES)) return null
  if (specialsOfCard(t.g, card).convert === true) return null
  const starts = [...new Set(startOptions(t.ctx, card).flat())]
  const areas = nativesAreas(t.ctx, starts)
  if (!areas.length) return null
  const whose = (a: AreaId) => {
    const owners = [...new Set(unitsIn(t.ctx, a).map((u) => u.empireId))]
    return owners.map((o) => (o === 'kingdom' ? 'neutral' : t.empireName(o))).join(' and ')
  }
  const shown = areas.slice(0, 3).map((x) => `${t.areaName(x.area)} (${x.units} ${whose(x.area)})`)
  const more = areas.length > 3 ? ` and ${areas.length - 3} more` : ''
  return `Friendly Natives: once it starts, you may play it to win over ${shown.join(', ')}${more}.`
}

/**
 * What it takes to start a card: its age, the colour of its counters and the
 * Start button. Opens right under the picked card (Lior, 25 Dec 2026: not at
 * the foot of the list), in the Orders and in the phone's Hand tab alike;
 * `inHand`: says here what the Orders say on every card's row, why it can't
 * start or what Friendly Natives could win over.
 */
export function StartPanel({ t, card, inHand = false }: { t: Table; card: Card; inHand?: boolean }) {
  const [beside, setBeside] = useState<EmpireId | null>(null)
  const age = startAge(t.ctx, card)
  if (!('age' in age)) return inHand ? <p className="text-[11px] text-rose-300">{age.problem}</p> : null
  const sets = allowedCounterSets(t.ctx, t.me!)
  const colourNote = secondColourNote(t.ctx, t.me!)
  const counterSet = t.startColour && sets.includes(t.startColour) ? t.startColour : sets[0]
  // "-2 or Goths" (rules version 61): level with that empire, or by the set-up number.
  const besides = startBeside(t.ctx, card)
  const level = besides.find((x) => x.empireId === beside)
  const at = level ?? age
  const extra = level ? { beside: level.empireId } : {}
  // Hellenes, Novgorod (c5, c159): may start with democracy, with its glory (rules version 8).
  const startWith = specialsOfCard(t.g, card).mayStartWith
  return (
    <div role="group" aria-label={`Start ${card.empire.name}`} className="rounded border border-emerald-800 bg-emerald-950/30 p-2">
      <div className="text-xs text-neutral-300">
        <span className="mr-1.5 rounded bg-emerald-700 px-1.5 py-0.5 font-bold text-white">Age {at.age}</span>
        enters at level {at.level}
      </div>
      {besides.length > 0 && (
        <div className="mt-1 flex flex-wrap gap-1">
          <button type="button" className={chip(!level)} aria-pressed={!level} onClick={() => setBeside(null)}>
            Set-up {card.empire.setup}: level {age.level}
          </button>
          {besides.map((x) => (
            <button key={x.empireId} type="button" className={chip(x === level)} aria-pressed={x === level} onClick={() => setBeside(x.empireId)}>
              Level with the {x.name}: {x.level}
            </button>
          ))}
        </div>
      )}
      {inHand && nativesNote(t, card) && <p className="mt-1 text-xs text-sky-300">{nativesNote(t, card)}</p>}
      <div className="mt-2 text-xs text-neutral-400">Counters</div>
      <div className="mt-1 flex flex-wrap gap-1">
        {sets.map((cs) => (
          <button key={cs} type="button" className={chip(cs === counterSet)} onClick={() => t.setStartColour(cs)}>
            <span className="mr-1 inline-block h-2.5 w-2.5 rounded-sm align-middle" style={{ background: swatch(unitColour(cs)) }} />
            {cs.replace('-', ' ')}
          </button>
        ))}
      </div>
      {colourNote && <p className="mt-1 text-[11px] text-neutral-400">{colourNote}</p>}
      {!card.empire.startRule && picksStart(t.ctx, card) ? (
        <StartAreasPicker t={t} card={card} counterSet={counterSet} extra={extra} />
      ) : card.empire.startRule ? (
        <StartRulePicker key={card.id} t={t} card={card} counterSet={counterSet} />
      ) : (
        <div className="mt-2 flex flex-wrap gap-1">
          <Act t={t} kind="primary" action={{ type: 'START_EMPIRE', cardId: card.id, counterSet, ...extra }}>
            Start {card.empire.name}
          </Act>
          {startWith && (!startWith.ages || startWith.ages.includes(age.age)) && (
            <Act t={t} action={{ type: 'START_EMPIRE', cardId: card.id, counterSet, startsWith: startWith.artefact }}>
              Start with {artefactLabel(startWith.artefact)}
            </Act>
          )}
        </div>
      )}
    </div>
  )
}

/** Named start areas that leave a choice (rules version 61): one of two joined by "or", or with which areas of another empire. One button starts it there. */
function StartAreasPicker({ t, card, counterSet, extra }: { t: Table; card: Card; counterSet: string; extra: { beside?: EmpireId } }) {
  return (
    <div className="mt-2">
      <div className="text-xs text-neutral-400">Where do the {card.empire.name} start?</div>
      <div className="mt-1 flex flex-wrap gap-1">
        <HighlightAreas t={t} areas={[...new Set(startOptions(t.ctx, card).flat())]} of="start areas" />
        {startOptions(t.ctx, card).map((o) => (
          <PlaceIn key={o.join('+')} t={t} area={o[0]} label={`Start in ${o.map(t.areaName).join(', ')}`} action={{ type: 'START_EMPIRE', cardId: card.id, counterSet, starts: o, ...extra }}>
            {o.length > 1 && <AreaTag>+ {o.slice(1).map(t.areaName).join(', ')}</AreaTag>}
          </PlaceIn>
        ))}
      </div>
    </div>
  )
}

function StartFlow({ t }: { t: Table }) {
  const me = t.me!
  const hand = (t.g.players[me]?.hand ?? []).filter(Boolean)
  const startable = hand.filter((id) => 'age' in startAge(t.ctx, cardById(id)))
  return (
    <div>
      <Question>Start an empire?</Question>
      {startable.length === 0 && <p className="mb-1 text-xs text-neutral-500">No card in your hand can start now.</p>}
      <CardChoices
        t={t}
        many={false}
        label="Cards to start"
        why={(id) => { const a = startAge(t.ctx, cardById(id)); return 'problem' in a ? a.problem : null }}
        note={(id) => ('age' in startAge(t.ctx, cardById(id)) ? nativesNote(t, cardById(id)) : null)}
        under={(id) => <StartPanel t={t} card={cardById(id)} />}
      />
      <OwnMomentEvents t={t} timing="start" />
      <div className="mt-3">
        <Act t={t} action={{ type: 'END_ACTION' }}>
          Start no empire
        </Act>
      </div>
    </div>
  )
}

/**
 * A card with a start rule ('any steppe area'): pick where it starts, from the
 * areas the rule allows only (`startOptions`) — a button per area (or a click
 * on a highlighted map area), then for India an optional adjacent second
 * area; Successor State picks the leaderless empire whose disordered areas it
 * takes.
 */
function StartRulePicker({ t, card, counterSet }: { t: Table; card: Card; counterSet: string }) {
  const rule = card.empire.startRule!
  const options = startOptions(t.ctx, card)
  const [first, setFirst] = useState<AreaId | null>(null)
  const name = card.empire.name
  const start = (starts: AreaId[], label: ReactNode, primary = false, colourOf?: EmpireId) => (
    <Act key={starts.join('+')} t={t} kind={primary ? 'primary' : 'chip'} action={{ type: 'START_EMPIRE', cardId: card.id, counterSet, starts }} colourOf={colourOf}>
      {label}
    </Act>
  )
  if (rule.pick === 'disorderedOfLeaderlessEmpire') {
    return (
      <div className="mt-2">
        <div className="text-xs text-neutral-400">Take over the disordered areas of a leaderless empire</div>
        <div className="mt-1 flex flex-wrap gap-1">
          {options.map((o) => {
            const owner = t.g.areas[o[0]]?.heldBy
            return start(o, `${owner && owner !== 'kingdom' ? t.empireName(owner) : '?'}: ${o.map(t.areaName).join(', ')}`, false, owner && owner !== 'kingdom' ? owner : undefined)
          })}
        </div>
      </div>
    )
  }
  const singles = options.filter((o) => o.length === 1).map((o) => o[0])
  const chosen = first && singles.includes(first) ? first : t.selected && singles.includes(t.selected) ? t.selected : null
  const partners = chosen ? options.filter((o) => o.length === 2 && o.includes(chosen)).map((o) => o.find((a) => a !== chosen)!) : []
  return (
    <div className="mt-2">
      <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-400">
        {chosen ? 'Starts in' : `Where do the ${name} start?`}
        <HighlightAreas t={t} areas={singles} of="start areas" />
      </div>
      {/* The padding keeps the picked one's ring inside the scrolling box. */}
      <div className="max-h-40 overflow-y-auto p-1">
        <AreasByRegion t={t} areas={singles}>
          {(a) => <AreaButton t={t} area={a} label={`Start in ${t.areaName(a)}`} on={a === chosen} onClick={() => setFirst(a === chosen ? null : a)} />}
        </AreasByRegion>
      </div>
      {chosen && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {start([chosen], `Start ${name} in ${t.areaName(chosen)}`, true)}
          {partners.length > 0 && <span className="text-xs text-neutral-400">or there and in</span>}
          {partners.map((b) => (
            <PlaceIn key={b} t={t} area={b} label={`Start ${name} in ${t.areaName(chosen)} and ${t.areaName(b)}`} action={{ type: 'START_EMPIRE', cardId: card.id, counterSet, starts: [chosen, b] }} />
          ))}
        </div>
      )}
    </div>
  )
}

function CapitalFlow({ t }: { t: Table }) {
  const s = t.g.step
  if (s.kind !== 'setup') return null
  const areas = areasOf(t.ctx, s.empireId).filter((a) => !why(t, { type: 'SETUP_CAPITAL', area: a }))
  return (
    <div>
      <Question>Where is {t.empireName(s.empireId)}’s capital?</Question>
      <div className="flex flex-wrap gap-1.5">
        <HighlightAreas t={t} areas={areas} of="where the capital can be" />
        {areas.map((a) => (
          <PlaceIn key={a} t={t} area={a} label={`Capital in ${t.areaName(a)}`} on={t.selected === a} action={{ type: 'SETUP_CAPITAL', area: a }} />
        ))}
      </div>
      <AllOptions t={t} />
    </div>
  )
}

/** Forts after a battle over the start areas, once the capital stands (rules version 61). */
function SetupFortsFlow({ t }: { t: Table }) {
  const s = t.g.step
  if (s.kind !== 'setup') return null
  const areas = areasOf(t.ctx, s.empireId).filter((a) => !why(t, { type: 'BUILD_FORT', area: a }))
  return (
    <div>
      <Question>Build forts in the start areas?</Question>
      <div className="flex flex-wrap gap-1.5">
        <HighlightAreas t={t} areas={areas} of="where forts can be built" />
        {areas.map((a) => (
          <PlaceIn key={a} t={t} area={a} label={`Fort in ${t.areaName(a)}, $${FORT_COST}`} on={t.selected === a} action={{ type: 'BUILD_FORT', area: a }}>
            <AreaTag>${FORT_COST}</AreaTag>
          </PlaceIn>
        ))}
      </div>
      <div className="mt-3">
        <Act t={t} action={{ type: 'END_ACTION' }}>
          No more forts
        </Act>
      </div>
    </div>
  )
}

/** India, Pakistan, Iran (c151, c152, c154): the set-up choice the special offers — or none. */
function SetupSpecialFlow({ t }: { t: Table }) {
  const s = t.g.step
  if (s.kind !== 'setup') return null
  const e = t.g.empires[s.empireId]
  const c = setupSpecialChoices(t.ctx, e)
  return (
    <div>
      <Question>{t.empireName(s.empireId)}: a last set-up choice</Question>
      {c.disorder.length > 0 && (
        <>
          <div className="text-xs text-neutral-400">Disorder one neighbouring area</div>
          <div className="mt-1 flex flex-wrap gap-1">
            <HighlightAreas t={t} areas={c.disorder} of="areas to disorder" />
            {c.disorder.map((a) => (
              <Act key={a} t={t} area={a} kind={t.selected === a ? 'primary' : 'chip'} action={{ type: 'SETUP_SPECIAL', disorder: a }}>
                {t.areaName(a)}
              </Act>
            ))}
          </div>
        </>
      )}
      {c.adopt.length > 0 && (
        <>
          <div className="mt-2 text-xs text-neutral-400">Adopt a religion</div>
          <div className="mt-1 flex flex-wrap gap-1">
            {c.adopt.map((o) => (
              <Act key={o.artefact} t={t} kind="chip" action={{ type: 'SETUP_SPECIAL', adopt: o.artefact, fromEmpireId: o.from }} empire={o.from} colourOf={o.from}>
                {artefactLabel(o.artefact)} (from the {t.empireName(o.from)})
              </Act>
            ))}
          </div>
        </>
      )}
      {c.disorder.length === 0 && (
        <div className="mt-3">
          <Act t={t} action={{ type: 'END_ACTION' }}>
            Adopt nothing
          </Act>
        </div>
      )}
    </div>
  )
}

// ------------------------------------------------------------------ build

/** The planned part for a choice in an area. */
function partFor(area: AreaId, c: BuildChoice): BuildPlanPart {
  return c.kind === 'unit' ? { type: 'BUILD', unitType: c.id, area, count: 1 } : c.kind === 'fort' ? { type: 'BUILD_FORT', area } : { type: 'SETUP_LEADER', name: c.id, area }
}

/**
 * The areas picked to build in (Table.buildPicks), or the area selected on the
 * map when none are; only those the build offers.
 */
function pickedBuildAreas(t: Table): BuildArea[] {
  const b = t.building
  if (!b) return []
  const ids = t.buildPicks.length ? t.buildPicks : t.selected ? [t.selected] : []
  return ids.flatMap((id) => b.areas.filter((a) => a.id === id))
}

const choiceKey = (c: BuildChoice) => `${c.kind}-${c.id}`

/** One choice over every area picked: where it can be built now, where not (and why), and how many of those the counters and the treasury allow. */
interface PickedChoice {
  choice: BuildChoice
  /** How many the plan has of it in the picked areas. */
  planned: number
  /** Buildable there before the plan's own builds: its button stays in its place, dimmed once they use up what it needs. */
  offered: boolean
  can: { area: BuildArea; choice: BuildChoice }[]
  cant: { area: BuildArea; reasons: string[] }[]
  /** How many a click adds, at most: the counters left and the treasury, in the order the areas were picked. */
  fits: number
  /** Why `fits` is short of `can`, or null. */
  short: string | null
}

/** Units by kind (foot, missile, cavalry, ships, …), the older before the more modern of each (Lior, 25 Dec 2026); then forts and leaders. */
const CLASS_ORDER = [...new Set(UNIT_TYPES.map((u) => u.cls))]
function byKindThenAge(a: BuildChoice, b: BuildChoice): number {
  const rank = (c: BuildChoice) => (c.kind === 'unit' ? CLASS_ORDER.indexOf(UNIT_TYPE[c.id].cls) : CLASS_ORDER.length + (c.kind === 'fort' ? 0 : 1))
  const age = (c: BuildChoice) => (c.kind === 'unit' ? UNIT_TYPE[c.id].level : 0)
  return rank(a) - rank(b) || age(a) - age(b)
}

/** Whether a planned part is this choice, in one of these areas. */
function isBuildOf(p: BuildPlanPart, c: BuildChoice, areas: AreaId[]): boolean {
  if (!('area' in p) || !areas.includes(p.area)) return false
  return p.type === 'BUILD' ? c.kind === 'unit' && p.unitType === c.id : p.type === 'BUILD_FORT' ? c.kind === 'fort' : c.kind === 'leader' && p.name === c.id
}

/** `offered`: the areas as the build offers them before anything is planned; what they list comes first and never leaves the list. */
function pickedChoices(picks: BuildArea[], money: number, offered: BuildArea[], parts: BuildPlanPart[]): PickedChoice[] {
  const ids = picks.map((a) => a.id)
  const before = offered.filter((a) => ids.includes(a.id))
  const keys: string[] = []
  const first = new Map<string, BuildChoice>()
  for (const a of [...before, ...picks])
    for (const c of [...a.choices, ...a.unavailable])
      if (!first.has(choiceKey(c))) {
        first.set(choiceKey(c), c)
        keys.push(choiceKey(c))
      }
  return keys.sort((x, y) => byKindThenAge(first.get(x)!, first.get(y)!)).map((k) => {
    const choice = first.get(k)!
    const can: PickedChoice['can'] = []
    const cant: PickedChoice['cant'] = []
    for (const area of picks) {
      const c = area.choices.find((x) => choiceKey(x) === k)
      if (c) can.push({ area, choice: c })
      else cant.push({ area, reasons: area.unavailable.find((x) => choiceKey(x) === k)?.reasons ?? [`${choice.name} can't be built in ${area.name}.`] })
    }
    // A named leader is placed once; a unit draws on its counters (shared by the type's line); each costs its price.
    const counters = choice.kind === 'leader' ? 1 : (can[0]?.choice.pool?.left ?? Infinity)
    let fits = 0
    let spent = 0
    let why: string | null = null
    for (const x of can) {
      if (fits >= counters) {
        why = choice.kind === 'leader' ? 'one leader' : `only ${counters} counter${counters === 1 ? '' : 's'} left`
        break
      }
      if (spent + x.choice.cost > money) {
        why = `money for ${fits}`
        break
      }
      spent += x.choice.cost
      fits++
    }
    const planned = parts.reduce((n, p) => n + (isBuildOf(p, choice, ids) ? (p.type === 'BUILD' ? (p.count ?? 1) : 1) : 0), 0)
    return { choice, planned, offered: before.some((a) => a.choices.some((x) => choiceKey(x) === k)), can, cant, fits, short: fits < can.length ? why : null }
  })
}

/** Add a choice to the plan in every picked area that takes it, as far as the rules allow (counters, treasury, each area's limit). */
function buildInPicked(t: Table, pc: PickedChoice): void {
  t.buildPlan?.addAll(pc.can.map(({ area, choice }) => partFor(area.id, choice)))
}

/**
 * The build's areas and what can be built in those picked: the Orders' build
 * panel, on a desktop and on a phone alike (Lior, 17 Dec 2026: one panel,
 * no separate Build tab). The area buttons go left-most first, then top-most,
 * as the areas lie on the map (./areaOrder.ts). Areas are picked several at once — a click here or
 * on the map adds or drops one (Lior, 19 Dec 2026), or replaces picks that can build nothing more (../buildOptions.ts toggleBuildPick) — and a unit clicked is
 * planned in each picked area that takes it. A picked area that can't take
 * anything more while others still can is marked, and so is one that can't
 * take the unit pointed at; a unit with too few counters (or too little money)
 * for every picked area says how many it will add.
 * A unit's button counts what is planned ("2/6": two of the six counters it
 * could take) and stays where it is; as in a Manoeuvre, a click past the last
 * that can be built takes them all back (Lior, 25 Dec 2026). One the plan leaves
 * nothing for in the picked areas is dimmed, with the counters left now; so is
 * an area that takes no more units, which can still be picked.
 */
function BuildPicker({ t }: { t: Table }) {
  const b = t.building
  const s = (t.buildPlan?.preview.game ?? t.g).step
  const picks = pickedBuildAreas(t)
  const [pointed, setPointed] = useState<string | null>(null)
  const units = useRef<HTMLDivElement>(null)
  const pickKey = picks.map((a) => a.id).join(',')
  // A pick on the map brings its builds into view (on a phone the panel is short); one made here doesn't,
  // so the area buttons stay put while more are picked (Lior, 17 Dec 2026).
  const pickedHere = useRef(false)
  useEffect(() => {
    if (pickedHere.current) pickedHere.current = false
    else if (pickKey) units.current?.scrollIntoView?.({ block: 'nearest' })
  }, [pickKey])
  if (!b) return null
  const set = 'empireId' in s && typeof s.empireId === 'string' ? t.g.empires[s.empireId]?.counterSet : undefined
  const colour = set ? unitColour(set) : '#6b7280'
  const anyLeft = picks.some((a) => a.choices.length > 0)
  const parts = t.buildPlan?.parts ?? []
  const options = pickedChoices(picks, b.money, t.buildPlan?.offered?.areas ?? [], parts)
  // The money left after what's planned, beside the units to build (Lior, 21 Dec 2026), and what the plan has spent of the treasury.
  const before = 'empireId' in s && typeof s.empireId === 'string' ? t.g.empires[s.empireId]?.money : undefined
  const spentSoFar = before !== undefined ? before - b.money : 0
  const moneyLeft = (
    <div className="flex w-full items-baseline gap-1.5 text-xs text-neutral-400" aria-live="polite">
      Money left <strong className={`text-base leading-none ${b.money > 0 ? 'text-amber-300' : 'text-rose-300'}`}>${b.money}</strong>
      {spentSoFar > 0 && (
        <span>
          of ${before} · <span className="text-rose-300">−${spentSoFar}</span> planned
        </span>
      )}
    </div>
  )
  const pointedAt = options.find((o) => choiceKey(o.choice) === pointed) ?? null
  const toggle = (id: AreaId) => {
    const next = toggleBuildPick(b.areas, picks.map((a) => a.id), id)
    pickedHere.current = true
    t.setBuildPicks(next)
    t.setSelected(next[next.length - 1] ?? null)
  }
  return (
    <>
      {picks.length === 0 && <div className="mb-1">{moneyLeft}</div>}
      <div className="flex flex-wrap gap-1.5">
        <HighlightAreas t={t} areas={b.areas.map((a) => a.id)} of="where you can build" />
        {byMapPosition(t.g.map, b.areas).map((a) => {
          // Nothing at all: struck through. No more units now, though a fort may still go there: greyed, but open,
          // to see why or to take a build back (Lior, 26 Dec 2026).
          const on = picks.some((x) => x.id === a.id)
          const full = a.choices.length === 0 && a.unavailable.length === 0
          const blocked = !full && a.choices.every((c) => c.kind === 'fort')
          const blockedTitle = `No more units can be built here now${a.choices.length ? '; a fort still can' : ''}. ${on ? 'Picked: click to drop it' : 'Click to see why'}`
          // Picked, but nothing more can be built here while other picks still can (or not the unit pointed at): marked.
          const spent = on && a.choices.length === 0 && anyLeft
          const notThis = on && !spent && pointedAt !== null && pointedAt.can.length > 0 && !pointedAt.can.some((x) => x.area.id === a.id)
          const mark = spent ? (full ? 'full' : 'none now') : notThis ? `no ${pointedAt!.choice.name}` : null
          return (
            <AreaButton
              key={a.id}
              t={t}
              area={a.id}
              label={`Build in ${a.name}${s.kind === 'build' && s.placed[a.id] ? `: ${s.placed[a.id]} built` : ''}${mark ? `, ${mark}` : ''}`}
              disabled={full && !on}
              on={on}
              onClick={() => toggle(a.id)}
              className={`${full ? 'line-through' : ''} ${blocked && !mark ? 'opacity-50' : ''} ${mark ? 'border-dashed border-rose-400! ring-rose-400!' : ''}`}
              title={spent ? 'Nothing more can be built here now; the other picked areas still take builds' : notThis ? `${pointedAt!.choice.name} can't be built here` : full ? 'Nothing more can be built here' : blocked ? blockedTitle : on ? 'Picked: click to drop it' : 'Click to pick it too'}
            >
              {s.kind === 'build' && s.placed[a.id] ? <AreaTag>{s.placed[a.id]} built</AreaTag> : null}
              {mark && <span className="ml-1 inline-block rounded bg-rose-900 px-1 text-[10px] font-normal text-rose-100 no-underline">{mark}</span>}
            </AreaButton>
          )
        })}
        {picks.length > 1 && (
          <button
            type="button"
            className="rounded px-1.5 py-1 text-xs text-neutral-400 hover:text-neutral-200"
            onClick={() => {
              pickedHere.current = true
              t.setBuildPicks([])
              t.setSelected(null)
            }}
          >
            Clear picks
          </button>
        )}
      </div>
      {picks.length > 0 && (
        <div ref={units} className="mt-2 flex flex-wrap gap-2">
          {moneyLeft}
          {options.map((o) => {
            const k = choiceKey(o.choice)
            const reasons = picks.length > 1 ? o.cant.flatMap((x) => x.reasons.map((r) => `${x.area.name}: ${r}`)) : (o.cant[0]?.reasons ?? [])
            // The counters left after the plan, also where no picked area takes it any more.
            const pool = o.can[0]?.choice.pool ?? o.cant.flatMap((x) => x.area.unavailable.find((u) => choiceKey(u) === k)?.pool ?? [])[0]
            // Offered, none planned here, and the rest of the plan has used up what it needs: the same button, dimmed
            // like any other that can't be built (Lior, 26 Dec 2026), which says why on a tap.
            if (!o.can.length && !o.planned && o.offered) {
              return (
                <WhyNotButton key={k} name={o.choice.name} cant="can’t be added to this plan" reasons={reasons} className="flex w-16 flex-col items-center rounded-lg border border-neutral-800 px-1 py-1 text-[11px] leading-tight text-neutral-500 aria-disabled:cursor-not-allowed aria-disabled:opacity-60">
                  <ChoiceIcon c={o.choice} colour={colour} />
                  <ChoiceStats c={o.choice} set={set} />
                  <span className="w-full truncate text-center">{o.choice.name}</span>
                  <ChoicePrice costs={[o.choice.cost]} pool={pool ?? o.choice.pool} planned={0} />
                </WhyNotButton>
              )
            }
            if (!o.can.length && !o.planned) {
              return (
                <WhyNot key={k} name={o.choice.name} cost={o.choice.cost} reasons={reasons}>
                  <span className="pointer-events-none flex w-16 flex-col items-center rounded-lg border border-neutral-800 px-1 py-1 text-[11px] leading-tight text-neutral-500 opacity-60" aria-label={`${o.choice.name} $${o.choice.cost}: ${reasons.join(' ')}`}>
                    <ChoiceIcon c={o.choice} colour={colour} />
                    <ChoiceStats c={o.choice} set={set} />
                    <span className="w-full truncate text-center">{o.choice.name}</span>
                    <span className="whitespace-nowrap">
                      ${o.choice.cost}
                      {o.choice.pool && (
                        <span className="text-[10px]" title={`${o.choice.pool.left} of ${o.choice.pool.total} counters left`}>
                          {' '}· {o.choice.pool.left}/{o.choice.pool.total}
                        </span>
                      )}
                    </span>
                  </span>
                </WhyNot>
              )
            }
            const several = picks.length > 1
            const reset = o.fits === 0 && o.planned > 0
            const costs = o.can.length ? o.can.map((x) => x.choice.cost) : [o.choice.cost]
            const total = o.can.slice(0, o.fits).reduce((n, x) => n + x.choice.cost, 0)
            return (
              <button
                key={k}
                type="button"
                disabled={t.submitting || (o.fits === 0 && !reset)}
                onClick={() => (reset ? t.buildPlan?.removeAll((p) => isBuildOf(p, o.choice, picks.map((a) => a.id))) : buildInPicked(t, o))}
                aria-pressed={o.planned > 0}
                onMouseEnter={() => setPointed(k)}
                onMouseLeave={() => setPointed((x) => (x === k ? null : x))}
                onFocus={() => setPointed(k)}
                onBlur={() => setPointed((x) => (x === k ? null : x))}
                title={reset ? `No more can be added: click to take ${o.planned === 1 ? 'it' : `all ${o.planned}`} back${reasons.length ? `. ${reasons.join(' ')}` : ''}` : o.short ? `Picked areas that take it: ${o.can.length}; ${o.short}, so ${o.fits} will be planned` : o.cant.length ? `Not in ${o.cant.map((x) => x.area.name).join(', ')}` : undefined}
                aria-label={reset ? `Take back ${o.choice.name}: ${o.planned} planned` : `Build ${o.choice.name}${several ? ` in ${o.fits} of ${picks.length} areas` : ''} for ${several ? total : costs[0]}${pool ? `, ${pool.left} of ${pool.total} left` : ''}${o.short ? ` (${o.short})` : ''}${o.planned ? `, ${o.planned} planned` : ''}`}
                className={`relative flex w-16 flex-col items-center rounded-lg border px-1 py-1 text-[11px] leading-tight text-neutral-200 hover:border-amber-400 active:border-amber-400 disabled:opacity-35 ${o.planned ? 'bg-amber-900/60' : 'bg-neutral-900'} ${o.short && !reset ? 'border-dashed border-amber-500' : o.planned ? 'border-amber-400' : 'border-neutral-700'}`}
              >
                <ChoiceIcon c={o.choice} colour={colour} />
                <ChoiceStats c={o.choice} set={set} />
                <span className="w-full truncate text-center">{o.choice.name}</span>
                <ChoicePrice costs={costs} pool={pool} planned={o.planned} />
                {several && !reset && (
                  <span className={`absolute -top-1.5 -right-1.5 rounded-full px-1 text-[10px] font-semibold tabular-nums ${o.short ? 'bg-amber-600 text-white' : o.cant.length ? 'bg-neutral-700 text-neutral-100' : 'bg-emerald-700 text-white'}`}>
                    ×{o.fits}
                    {o.fits < picks.length ? `/${picks.length}` : ''}
                  </span>
                )}
                {o.short && !reset && <span className="text-[9px] leading-tight text-amber-300">{o.short}</span>}
              </button>
            )
          })}
          {picks.length === 1 && !options.length && <span className="text-xs text-neutral-500">Nothing more can be built in {picks[0].name}.</span>}
        </div>
      )}
    </>
  )
}

/**
 * A unit's printed strength and movement, under its icon, as on the counter the
 * empire would build it from: "F-S | M" = front, support, movement points
 * (Lior, 19 Dec 2026).
 * Stats depend on the counter set's shade (data/units.ts); a Nuke's front and
 * Star Wars' movement are unlimited ("U" on the counter). Forts and leaders have none.
 */
function ChoiceStats({ c, set }: { c: BuildChoice; set: string | undefined }) {
  if (c.kind !== 'unit') return null
  return <UnitValues type={c.id} set={set} className="flex text-[10px] text-neutral-300" />
}

/** The foot of a choice's button: its price, and how many are planned of the counters there are for it ("×6", then "2/6"). */
function ChoicePrice({ costs, pool, planned }: { costs: number[]; pool: BuildChoice['pool']; planned: number }) {
  const [low, high] = [Math.min(...costs), Math.max(...costs)]
  const of = pool && pool.left + planned
  return (
    <span className="flex items-baseline gap-1 whitespace-nowrap">
      <span className="font-semibold text-amber-300">${low}{high > low ? `–${high}` : ''}</span>
      {(of !== undefined || planned > 0) && (
        <span className={planned ? 'text-xs font-bold text-white tabular-nums' : 'text-[10px] text-neutral-400 tabular-nums'} title={pool ? `${planned ? `${planned} planned, ` : ''}${pool.left} of ${pool.total} counters left` : undefined}>
          {planned && of !== undefined ? `${planned}/${of}` : `×${planned || of}`}
        </span>
      )}
    </span>
  )
}

function ChoiceIcon({ c, colour }: { c: BuildChoice; colour: string }) {
  return c.kind === 'leader' ? <span className="text-lg leading-6 text-amber-300">♛</span> : <UnitIcon type={c.kind === 'fort' ? 'fort' : c.id} x={0} y={0} size={24} fill={colour} ink={ink(colour)} />
}

/** A planned card and what it is played on: "Play Forced March on Poles". */
function eventPartName(t: Table, p: EventPlay): string {
  const target = p.target ? (t.g.empires[p.target] ? t.empireName(p.target) : t.g.players[p.target] ? (t.state.players.find((x) => x.id === p.target)?.displayName ?? p.target) : t.areaName(p.target)) : null
  return `Play ${cardById(p.cardId).event.name}${target ? ` on ${target}` : ''}`
}

/** A named leader of the empire being set up, with the types it has in its age: "Bolivar (tactician)". */
function leaderWithTypes(t: Table, name: string): string {
  const s = t.g.step
  const e = s.kind === 'setup' ? t.g.empires[s.empireId] : undefined
  const l = e && cardById(e.cardId).empire.namedLeaders?.find((x) => x.name === name && x.age === ageOfEmpire(e))
  return l ? `${name} (${l.types.join('/')})` : name
}

function partName(t: Table, p: BuildPlanPart): string {
  if (p.type === 'PLAY_EVENT') return eventPartName(t, p)
  if (p.type === 'BUILD_ELITE') return 'Elite marker'
  if (p.type === 'DISBAND') return `${p.unitIds.length} unit(s) not maintained`
  const what = p.type === 'BUILD' ? (UNIT_TYPE[p.unitType]?.name ?? p.unitType) : p.type === 'BUILD_FORT' ? 'Fort' : leaderWithTypes(t, p.name)
  return `${what} in ${t.areaName(p.area)}`
}

/**
 * Building — a new empire's set-up or a Production — is a plan: every unit,
 * fort, leader or elite clicked joins a list (✕ drops one), the treasury, the
 * map and the choices follow the plan, and one button sends it all and ends
 * the build.
 */
/**
 * Upkeep, first in a Production's plan (04.016-04.018): one line when every
 * unit can be paid for; otherwise the units to leave unpaid, picked by
 * clicking them (they leave the map, and their land areas fall into
 * disorder, in the plan's preview) — no more than the treasury needs.
 */
function Upkeep({ t }: { t: Table }) {
  const live = t.g.step
  const bp = t.buildPlan
  if (!bp || (live.kind !== 'build' && live.kind !== 'maintain')) return null
  const e = t.g.empires[live.empireId]
  if (!e) return null
  const income = incomeOf(t.ctx, e)
  const box = 'mb-2 rounded border border-neutral-800 bg-neutral-900 p-2 text-xs text-neutral-300'
  const head = (
    <>
      Income this turn: <strong className="text-emerald-300">+${income.total}</strong>
      <span className="text-neutral-500"> from {payingAreas(income)} area{payingAreas(income) === 1 ? '' : 's'}{income.halvings.length ? ` · halved: ${income.halvings.join(', ')}` : ''}</span>
    </>
  )
  if (live.kind === 'build') {
    const paid = maintenanceCost(t.ctx, e)
    return (
      <div className={box}>
        {head}
        <div>
          Upkeep of every unit: <strong className="text-rose-300">−${paid}</strong>
        </div>
      </div>
    )
  }
  const picked = bp.notMaintained
  const cost = maintenanceCost(t.ctx, e, new Set(picked))
  const money = moneyForUpkeep(t.ctx, e, picked.length)
  const short = cost - money
  const units = Object.values(t.g.units).filter((u) => u.empireId === e.id)
  const areas = [...new Set(units.map((u) => u.area))]
  // Alike units (same area — its disorder is what an unpaid unit costs — type and counter set) are one button:
  // a click leaves one more unpaid (the first by id), − pays one again (the last picked).
  const groups = (a: string) => {
    const out = new Map<string, Unit[]>()
    for (const u of units.filter((x) => x.area === a).sort((x, y) => x.id.localeCompare(y.id))) {
      const k = `${u.type}|${u.set}`
      out.set(k, [...(out.get(k) ?? []), u])
    }
    return [...out.values()]
  }
  const leaveOne = (of: Unit[]) => {
    const next = of.find((u) => !picked.includes(u.id))
    if (next) bp.setNotMaintained([...picked, next.id])
  }
  const payOne = (of: Unit[]) => {
    const last = [...picked].reverse().find((id) => of.some((u) => u.id === id))
    if (last) bp.setNotMaintained(picked.filter((x) => x !== last))
  }
  return (
    <div className={box}>
      {head}
      <div className="mt-1 font-semibold text-neutral-100">Upkeep: ${maintenanceCost(t.ctx, e)} for every unit, treasury ${e.money}</div>
      <p className="mb-1 text-neutral-400">
        {short > 0 ? (
          <span className="text-amber-300">Leave units unpaid until upkeep fits: ${short} still short.</span>
        ) : (
          <>
            Upkeep now <strong className="text-rose-300">−${cost}</strong> → ${money - cost}. Unpaid units are lost and their areas disordered.
          </>
        )}
      </p>
      {/* A card has brought the money since: every unit is to be paid, and none may be left. */}
      {short <= 0 && !picked.length && <Act t={t} kind="primary" action={{ type: 'DISBAND', unitIds: [] }}>Pay every unit</Act>}
      <div className="flex flex-col items-start gap-1">
        <HighlightAreas t={t} areas={areas} of="areas with units to pay" />
        {areas.map((a) => (
          <div key={a} className="flex flex-wrap items-center gap-1">
            <span className="w-28 truncate text-neutral-400" {...areaHover(t, a)}>
              {t.areaName(a)}
            </span>
            {groups(a).map((of) => {
              const name = UNIT_TYPE[of[0].type]?.name ?? of[0].type
              const unpaid = of.filter((u) => picked.includes(u.id)).length
              return (
                <span key={of[0].id} className="inline-flex items-center">
                  <button type="button" className={`${chip(unpaid > 0)} ${unpaid ? 'rounded-r-none' : ''}`} disabled={unpaid >= of.length} onClick={() => leaveOne(of)} aria-label={`Leave one ${name} in ${t.areaName(a)} unpaid (${unpaid} of ${of.length} unpaid)`}>
                    {name} <span className="opacity-70">×{of.length}</span>
                    {unpaid > 0 && <span className="ml-1 rounded bg-rose-900/70 px-1 text-[10px] text-rose-200">{unpaid} unpaid</span>}
                  </button>
                  {unpaid > 0 && (
                    <button type="button" className={`${chip(true)} rounded-l-none border-l-0 px-1.5`} onClick={() => payOne(of)} aria-label={`Pay for one ${name} in ${t.areaName(a)} again`}>
                      −
                    </button>
                  )}
                </span>
              )
            })}
          </div>
        ))}
      </div>
    </div>
  )
}

function BuildFlow({ t }: { t: Table }) {
  const b = t.building
  const bp = t.buildPlan
  const pg = bp?.preview.game ?? t.g
  const s = pg.step
  if (bp && t.g.step.kind === 'maintain' && s.kind === 'maintain') {
    // The units not maintained aren't settled yet: nothing to build until they are.
    const dock = (
      <PlanDock
        t={t}
        items={(() => {
          // Alike units left unpaid (area, type, counter set) are one line; ✕ pays for one of them again.
          const lines = new Map<string, string[]>()
          for (const id of bp.notMaintained) {
            const u = t.g.units[id]
            const k = `${u?.area}|${u?.type}|${u?.set}`
            lines.set(k, [...(lines.get(k) ?? []), id])
          }
          return [...lines.values()].map((ids) => {
            const u = t.g.units[ids[0]]
            const name = UNIT_TYPE[u?.type]?.name ?? 'unit'
            return {
              label: <>Leave unpaid: {name}{ids.length > 1 ? ` ×${ids.length}` : ''} in {t.areaName(u?.area)}</>,
              area: u?.area,
              onDrop: () => bp.setNotMaintained(bp.notMaintained.filter((x) => x !== ids[ids.length - 1])),
              dropLabel: `Pay for one ${name} again`,
            }
          })
        })()}
        empty="Upkeep first: pick the units to leave unpaid above."
        error={bp.notMaintained.length > 0 ? bp.error : null}
        actions={
          <button type="button" className={primary} disabled>
            Finish building
          </button>
        }
      />
    )
    return (
      <PlanFlow dock={dock}>
        <Question>Production for {t.empireName(t.g.step.empireId)}</Question>
        <Upkeep t={t} />
        <OwnMomentEvents t={t} timing="production" />
      </PlanFlow>
    )
  }
  if (!b || !bp || (s.kind !== 'build' && s.kind !== 'setup')) return null
  const e = pg.empires[s.empireId]
  const elite = s.kind === 'build' && e && !problem(bp.preview, { type: 'BUILD_ELITE', playerId: t.me ?? '' } as GameAction) ? eliteCost(contextFor(bp.preview, null), e) : null
  // Built before the planned units, an elite marker is cheaper (04.030): offered while that saves money, or is the only way to pay for it.
  const eliteAt = bp.parts.findIndex((p) => p.type === 'BUILD_ELITE')
  const eliteNow = eliteAt >= 0 ? (bp.error ? null : bp.costs[eliteAt]) : elite
  const eliteFirst = bp.eliteFirst !== null && (eliteNow === null || bp.eliteFirst < eliteNow) ? bp.eliteFirst : null
  const built = bp.parts.filter((p) => p.type !== 'DISBAND')
  const dock = (
    <PlanDock
      t={t}
      items={bp.parts.flatMap((p, i) =>
        p.type === 'DISBAND'
          ? []
          : [{ label: i === eliteAt && eliteFirst !== null ? (
              <>
                {partName(t, p)}{' '}
                <button type="button" className="ml-1 rounded border border-neutral-600 px-1.5 text-neutral-200 hover:bg-neutral-800" onClick={bp.putEliteFirst} title="Built before the new units, it costs less">
                  Build first <strong className="text-amber-300">${eliteFirst}</strong>
                </button>
              </>
            ) : partName(t, p), area: 'area' in p ? p.area : undefined, figure: p.type !== 'PLAY_EVENT' && bp.costs[i] ? <span className="text-rose-300">−${bp.costs[i]}</span> : null, onDrop: () => bp.remove(i), dropLabel: `Drop ${partName(t, p)}` }],
      )}
      empty="Nothing planned yet."
      restored={bp.restored}
      onClear={bp.clear}
      totals={
        <>
          Treasury{bp.parts.length ? ' after' : ''} <strong className="text-lg leading-none text-amber-300">${b.money}</strong>
        </>
      }
      error={bp.error}
      actions={
        <button type="button" className={primary} disabled={t.submitting || Boolean(bp.error)} onClick={() => t.onAction(bp.action(true))}>
          {b.inSetup ? 'Finish the set-up build' : 'Finish building'}
          {built.length ? ` (${built.length})` : ''}
        </button>
      }
    >
      {s.kind === 'setup' && <PlanConflicts t={t} g={pg} empireId={s.empireId} />}
    </PlanDock>
  )
  return (
    <PlanFlow dock={dock}>
      <Upkeep t={t} />
      <Question>{b.inSetup ? `Set up ${b.empireName}` : `Build with ${b.empireName}`}</Question>
      <OwnMomentEvents t={t} timing={s.kind === 'setup' ? 'start' : 'production'} />
      <BuildPicker t={t} />
      {(elite !== null || eliteFirst !== null) && (
        <div className="mt-2 flex flex-wrap gap-2">
          {elite !== null && (
            <button type="button" className={secondary} disabled={t.submitting} onClick={() => bp.add({ type: 'BUILD_ELITE' })}>
              Add an elite <strong className="text-amber-300">${elite}</strong>
            </button>
          )}
          {eliteFirst !== null && (
            <button type="button" className={secondary} disabled={t.submitting} onClick={bp.putEliteFirst} title="Built before the new units, it costs less">
              {eliteAt >= 0 ? 'Build the elite first' : 'Add an elite, built first'} <strong className="text-amber-300">${eliteFirst}</strong>
              {eliteAt >= 0 && eliteNow !== null && ` instead of $${eliteNow}`}
            </button>
          )}
        </div>
      )}
    </PlanFlow>
  )
}

/**
 * Events at the player's own Production or Start empire (rules version 7,
 * engine/cardEvents.ts) — offered only when the hand holds one, so nothing
 * shows for games under older rules or a hand without such cards.
 */
function OwnMomentEvents({ t, timing }: { t: Table; timing: 'production' | 'start' }) {
  // During a build (Production, or the set-up build) a chosen event joins the
  // build plan, ahead of every build; with no plan open (choosing the empire
  // to start) it is played at once.
  const bp = t.buildPlan
  const plan: EventPlan | undefined = bp ? { state: bp.preview, probe: (x) => bp.check(x), add: (x) => bp.add(x), sendWith: (x) => t.onAction(bp.action(false, x)) } : undefined
  if (!t.g.cardEvents || !t.me || !playableEventCards(plan?.state ?? t.state, t.me, timing, plan?.probe).length) return null
  return (
    <div className="mb-2 border-y border-neutral-800 py-2">
      <div className="mb-1 text-xs font-semibold text-neutral-300">Play {timing === 'production' ? 'a Production' : 'a Start empire'} event{timing === 'production' ? ' (before building anything)' : ''}</div>
      <EventPicker t={t} timing={timing} plan={plan} />
    </div>
  )
}

// ------------------------------------------------------------------ trade

/** Every row of the partner list: name, trade value and progress in the same three columns, abilities on a line below. */
// On a span inside the button, not on the button: the keyboard badges (../keyHints.tsx) go into the button beside it.
const TRADE_ROW = 'grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_3rem_3rem] items-center gap-x-1.5 gap-y-1 text-left'
const TRADE_BUTTON = 'flex w-full items-center text-left'
const TRADE_FIGURE = 'rounded px-1.5 text-right text-sm leading-5 font-bold tabular-nums'

/** A number with a real minus sign, as wide as a digit in tabular figures. */
const signed = (n: number) => (n < 0 ? `−${-n}` : `${n}`)

/** What the numbers leave out: Renaissance, Scientists, its special… (../tradePerks.ts). */
function TradePerks({ perks }: { perks: TradePerk[] }) {
  if (!perks.length) return null
  return (
    <span className="col-span-3 flex flex-wrap gap-x-3 gap-y-0.5 text-[10px]">
      {perks.map((x) => (
        <span key={`${x.name}|${x.short}`} title={x.text} className="font-normal text-neutral-300">
          <span className="font-semibold text-amber-200">{x.name}</span> {x.short}
        </span>
      ))}
    </span>
  )
}

/**
 * "Trade with whom?": first the trading empire's own trade value, level and
 * abilities, then the partners as rows of one width, best first
 * (engine/trade.ts rankedTradePartners; Lior, 25 Dec 2026). One figure a
 * column, so they scan downwards: your own value stands once at the top, not
 * on every row, and theirs is green where yours is higher, red where lower.
 * The empire's colour is a band on the left edge, not the whole button as
 * elsewhere: a list of full fills drowned the figures (Lior, same day).
 */
function TradePartnerFlow({ t }: { t: Table }) {
  const s = t.g.step
  if (s.kind !== 'tradePartner') return null
  const e = t.g.empires[s.empireId]
  const partners = e ? rankedTradePartners(t.ctx, e) : []
  const mine = e ? tradeValue(t.ctx, e).total : 0
  const own = e ? ownTradePerks(t.ctx, e) : []
  return (
    <div>
      <TradeStartEvents t={t} />
      <Question>{s.again ? 'Trade again?' : 'Trade with whom?'}</Question>
      <div className="grid max-w-xl gap-1.5">
        <div className={`${TRADE_ROW} border border-transparent px-2 text-[10px] text-neutral-400`} aria-hidden>
          <span>Best for you first</span>
          <span className="text-right leading-tight">Trade</span>
          <span className="text-right leading-tight">Level</span>
        </div>
        {e && (
          <div role="group" aria-label={`${e.name} in this trade`} {...empireHover(t, e.id)} className={`${TRADE_ROW} rounded border border-transparent bg-neutral-900 px-2 py-1 text-xs text-neutral-200`} style={empireBand(unitColour(e.counterSet))}>
            <span className="min-w-0">
              <span className="font-semibold">{e.name}</span> <span className="text-neutral-400">(trading)</span>
            </span>
            <span className={`${TRADE_FIGURE} bg-neutral-800 text-neutral-300`} aria-label={`Trade value ${mine}`}>
              {signed(mine)}
            </span>
            <span className={`${TRADE_FIGURE} bg-neutral-800 text-neutral-300`} aria-label={`Level ${e.level}`}>
              {e.level}
            </span>
            {own.length ? <TradePerks perks={own} /> : <span className="col-span-3 text-[10px] text-neutral-500">No other trade effects</span>}
          </div>
        )}
        {partners.map((p) => {
          // Each side's trade value before the cards (engine/trade.ts tradeValue): yours against theirs.
          const theirs = tradeValue(t.ctx, t.g.empires[p]).total
          const lead = mine - theirs
          // Their progress level against the trading empire's: ▲ ahead, = same, ▼ behind.
          const gap = t.g.empires[p].level - e.level
          return (
            <Act key={p} t={t} kind="chip" action={{ type: 'TRADE_WITH', partner: p }} empire={p} vs={s.empireId} colourOf={p} className={TRADE_BUTTON}>
              <span className={TRADE_ROW}>
                <span className="min-w-0">
                  <span className="font-semibold">{t.empireName(p)}</span> <span className="text-neutral-400">({t.name(t.g.empires[p].owner)})</span>
                </span>
                <span className={`${TRADE_FIGURE} ${lead > 0 ? 'bg-emerald-950 text-emerald-200' : lead < 0 ? 'bg-rose-950 text-rose-200' : 'bg-neutral-800 text-neutral-300'}`} aria-label={`Trade value ${mine} against ${theirs}`}>
                  {signed(theirs)}
                </span>
                <span className={`${TRADE_FIGURE} ${gap > 0 ? 'bg-sky-950 text-sky-200' : 'bg-neutral-800 text-neutral-300'}`} aria-label={gap > 0 ? `${gap} level${gap === 1 ? '' : 's'} ahead` : gap < 0 ? `${-gap} level${gap === -1 ? '' : 's'} behind` : 'Same level'}>
                  {gap > 0 ? `▲${gap}` : gap < 0 ? `▼${-gap}` : '='}
                </span>
                <TradePerks perks={tradePerks(t.ctx, t.g.empires[p], e)} />
              </span>
            </Act>
          )
        })}
        <Act t={t} kind="chip" action={{ type: 'TRADE_WITH', partner: 'deck' }} className={TRADE_BUTTON}>
          <span className={TRADE_ROW}>
            <span className="min-w-0">Distant lands (the deck)</span>
            <span className={`${TRADE_FIGURE} bg-neutral-800 text-neutral-300`} title="The deck has no trade value: only the card it draws." aria-label={`Trade value ${mine} against the deck's card`}>
              card
            </span>
          </span>
        </Act>
        {s.again && (
          <Act t={t} kind="chip" action={{ type: 'END_ACTION' }} className={TRADE_BUTTON}>
            No second trade
          </Act>
        )}
      </div>
    </div>
  )
}

/**
 * The trade cards in the trader's hand (Sweet Deal, Gazumped!, Blind Alley…),
 * offered above the partners (rules version 12, hotseat): choosing whom to
 * trade with still counts as the start of the Trade (engine/events.ts
 * eventMoment), so the cards are planned together with the partner. From rules
 * version 28 this is the only place the trader is offered them (Lior, 23 Dec
 * 2026); before, a question came first (WindowFlow). Shown only when the hand
 * holds one the rules would take now.
 */
function TradeStartEvents({ t }: { t: Table }) {
  const s = t.g.step
  const later = s.kind === 'tradePartner' ? cardsForTheTrade(t) : []
  const now = s.kind === 'tradePartner' && !s.again && Boolean(t.g.moreReactions && t.me && playableEventCards(t.state, t.me, 'trade').length)
  if (!now && !later.length) return null
  return (
    <div className="mb-2 border-b border-neutral-800 pb-2">
      <div className="mb-1 text-xs font-semibold text-neutral-300">Your trade events</div>
      {now && <EventPicker t={t} timing="trade" />}
      {later.length > 0 && (
        <p className="text-xs text-neutral-400">
          Once you have chosen a partner you can play {later.map((id, i) => (
            <Fragment key={id}>
              {i > 0 && (i === later.length - 1 ? ' and ' : ', ')}
              <span {...cardHover(t, id)} className="font-semibold text-sky-300">{cardById(id).event.name}</span>
            </Fragment>
          ))}.
        </p>
      )}
    </div>
  )
}

/** The cards in hand that are played on a trade once its partner is chosen (rules version 62, hotseat), for the screen before it. */
function cardsForTheTrade(t: Table): number[] {
  if (!t.me || !t.g.tradeCardsOnTrade || !t.g.moreReactions) return []
  return t.g.players[t.me].hand.filter((id) => ceEventEffect(t.g, id)?.onTrade)
}

/**
 * The trade cards played on the trade itself (Gazumped!, Grifter…; rules
 * version 62, RULES.md AMBIG-220), above the card to put up: once that lies on
 * the table it is too late for them. The trade window names them too
 * (TradeTable.tsx), as Lior couldn't tell when Gazumped! is played (27 Dec 2026).
 */
function TradeEvents({ t }: { t: Table }) {
  if (!t.g.tradeCardsOnTrade || !t.me || !playableEventCards(t.state, t.me, 'trade').length) return null
  return (
    <section className="my-2 border-y border-neutral-800 py-2" aria-label="Your trade events">
      <div className="mb-1 text-xs font-semibold text-neutral-300">Your trade events, before your card</div>
      <EventPicker t={t} timing="trade" />
    </section>
  )
}

/** Trade: the trade table itself is an overlay on the map (TradeTable.tsx); here the summary. */
function TradeOrders({ t }: { t: Table }) {
  const s = t.g.step
  if (s.kind !== 'trade') return null
  const tr = s.trade
  return (
    <div>
      <Question>
        Trade: {t.empireName(tr.empireId)} and {tr.partner === 'deck' ? 'distant lands' : t.empireName(tr.partner)}
      </Question>
      <p className="text-xs text-neutral-400">{tr.waiting.includes(t.me!) ? 'Pick a card — below or in your hand — and play it face-down.' : tr.settling.includes(t.me!) ? 'Settle: levels, gifts.' : 'Waiting for the other side.'}</p>
      {tr.waiting.includes(t.me!) && (
        <>
          <TradeEvents t={t} />
          <CardChoices t={t} many={false} label="Trade card" why={(id) => why(t, { type: 'TRADE_CARD', prompt: tr.prompt, cardId: id })} />
          {(() => {
            const staged = t.handPick.find((id) => t.g.players[t.me!]?.hand.includes(id))
            return staged ? (
              <Act t={t} kind="primary" action={{ type: 'TRADE_CARD', prompt: tr.prompt, cardId: staged }}>
                Play {cardById(staged).empire.name} face-down
              </Act>
            ) : null
          })()}
        </>
      )}
      <div className="mt-2">
        <Opt t={t} action={{ type: 'TRADE_BACK' }}>
          Choose another partner
        </Opt>
      </div>
      <AllOptions t={t} />
    </div>
  )
}

// ------------------------------------------------------------------ manoeuvre

function MoveFlow({ t }: { t: Table }) {
  const p = t.moving
  const s = t.g.step
  const sent = useMemo(() => sentMoves(t.state, t.me), [t.state, t.me])
  // Destination first, then where from, then which units (./MoveTo.tsx).
  if (!p) {
    return (
      <div>
        <Question sub={t.g.disorderRemovedThisPass ? 'Movement is over.' : undefined}>{t.disorderAsk.areas.length ? 'Remove more disorder?' : 'Manoeuvre'}</Question>
        <DisorderButtons t={t} />
        <ReserveButtons t={t} />
        {s.kind === 'move' && (
          <div className="mb-2">
            <Act t={t} kind="primary" action={{ type: 'END_MOVEMENT' }}>
              End manoeuvre
            </Act>
          </div>
        )}
        <AllOptions t={t} />
      </div>
    )
  }
  const g = p.preview
  const name = (id: string) => g.map.areas.find((a) => a.id === id)?.name ?? id
  const conflicts = p.arrows.filter((a) => a.danger).length
  // Conflicts already standing (moves submitted this pass): fought when movement ends, before any Strategist's movement (06.074).
  const mover = s.kind === 'move' ? s.empireId : ''
  const fights = new Set(Object.values(t.g.units).filter((u) => u.empireId === mover && !u.aboard && Object.values(t.g.units).some((x) => x.area === u.area && !x.aboard && x.empireId !== mover)).map((u) => u.area))
  const strategist = s.kind === 'move' && s.strategistOnly
  const endLabel = fights.size ? `End movement and fight ${fights.size} conflict${fights.size === 1 ? '' : 's'}` : strategist ? 'End the Strategist’s movement' : 'End manoeuvre'
  const dock = (
    <PlanDock
      t={t}
      title="Your moves"
      items={[...p.events.map((x, i) => ({
        label: <span {...cardHover(t, x.cardId)}>{eventPartName(t, x)}</span>,
        onDrop: () => p.removeEvent(i),
        dropLabel: `Drop ${eventPartName(t, x)}`,
      })), ...p.plan.map((mv, i) => ({
        label: (
          <>
            {i + 1}. {mv.unitIds.length} unit{mv.unitIds.length === 1 ? '' : 's'}
            {mv.leaderIds.length ? ` + ${mv.leaderIds.length} leader${mv.leaderIds.length === 1 ? '' : 's'}` : ''}: {[mv.from, ...mv.path].filter((a): a is string => Boolean(a)).map(name).join(' → ')}
            <MovingUnits t={t} unitIds={mv.unitIds} leaderIds={mv.leaderIds} />
          </>
        ),
        area: mv.path[mv.path.length - 1],
        warn: p.arrows[i]?.danger,
        figure: p.arrows[i]?.danger ? <span className="text-rose-300">conflict</span> : null,
        onDrop: () => p.removeMove(i),
        dropLabel: `Drop move ${i + 1}`,
      }))]}
      empty={sent.moves.length ? 'No further moves planned.' : 'No moves planned yet.'}
      restored={p.restored}
      onClear={p.clear}
      totals={conflicts ? <span className="text-rose-300">{conflicts} conflict{conflicts === 1 ? '' : 's'}</span> : undefined}
      error={p.error}
      actions={
        p.plan.length + p.events.length > 0 ? (
          <button type="button" className={primary} disabled={t.submitting || Boolean(p.error)} onClick={() => t.onAction(p.action())}>
            Submit {[p.events.length ? `${p.events.length} card${p.events.length === 1 ? '' : 's'}` : '', p.plan.length ? `${p.plan.length} move${p.plan.length === 1 ? '' : 's'}` : ''].filter(Boolean).join(' and ')}
          </button>
        ) : t.disorderAsk.open ? null : t.disorderAsk.areas.length ? (
          // Disorder can still be removed: that is asked first (./useDisorderAsk.ts).
          <button type="button" className={primary} disabled={t.submitting} onClick={t.disorderAsk.ask}>
            {endLabel}
          </button>
        ) : (
          <Act t={t} kind="primary" action={{ type: 'END_MOVEMENT' }}>
            {endLabel}
          </Act>
        )
      }
    >
      {sent.moves.length > 0 && (
        <section className="mt-1.5 border-t border-neutral-800 pt-1.5" aria-label="Moves already sent">
          <div className="mb-0.5 text-[11px] text-neutral-400">
            <strong className="text-neutral-200">Already sent</strong>
            {sent.undoable && (sent.submissions > 1 ? '. Undo takes back the last ones sent.' : '. Undo takes them back.')}
          </div>
          <ul className="flex flex-col gap-0.5">
            {sent.moves.map((mv, i) => {
              const end = mv.path[mv.path.length - 1]
              return (
                <li key={i} {...areaHover(t, end)} className={`flex items-center gap-1 rounded px-0.5 hover:bg-neutral-800 ${fights.has(end) ? 'bg-rose-950/50' : ''}`}>
                  <span className="min-w-0">
                    {mv.unitIds.length} unit{mv.unitIds.length === 1 ? '' : 's'}
                    {mv.leaderIds.length ? ` + ${mv.leaderIds.length} leader${mv.leaderIds.length === 1 ? '' : 's'}` : ''}{mv.from ? ': ' : ' → '}{[mv.from, ...mv.path].filter((a): a is string => Boolean(a)).map(name).join(' → ')}
                    <MovingUnits t={t} unitIds={mv.unitIds} leaderIds={mv.leaderIds} />
                  </span>
                  {fights.has(end) && <span className="ml-auto shrink-0 text-rose-300">conflict</span>}
                </li>
              )
            })}
          </ul>
        </section>
      )}
      {p.source === 'manoeuvre' && <PlanConflicts t={t} g={p.preview} empireId={p.empireId} />}
      {p.narration.length > 0 && (
        <div className="mt-1 border-t border-neutral-800 pt-1 text-[11px] text-neutral-400">
          <div className="mb-0.5 font-semibold">What this will do</div>
          {p.narration.slice(-8).map((x, i) => (
            <div key={i}>{x}</div>
          ))}
        </div>
      )}
    </PlanDock>
  )
  if (t.disorderAsk.open) {
    return (
      <PlanFlow dock={dock}>
        <Question sub="No more movement once you start.">Remove disorder before you end?</Question>
        <DisorderButtons t={t} asked />
        <div className="mb-2 flex flex-wrap gap-2 border-t border-neutral-800 pt-2">
          {p.starts.length > 0 && (
            <button type="button" className={secondary} onClick={t.disorderAsk.later}>
              Move more units
            </button>
          )}
          <Act t={t} action={{ type: 'END_MOVEMENT' }}>
            Leave it. {endLabel}
          </Act>
        </div>
      </PlanFlow>
    )
  }
  return (
    <PlanFlow dock={dock}>
      {strategist && <p className="mb-1 rounded border border-emerald-800 bg-emerald-950/40 px-2 py-1 text-xs text-emerald-200">Only units stacked with a Strategist may move now.</p>}
      {!strategist && fights.size > 0 && <p className="mb-1 rounded border border-rose-900 bg-rose-950/30 px-2 py-1 text-xs text-rose-200">{fights.size} conflict{fights.size === 1 ? '' : 's'} will be fought when you end movement{s.kind === 'move' && Object.values(t.g.leaders).some((l) => l.empireId === mover && l.types.includes('strategist')) ? '; the Strategist’s second movement comes after them' : ''}.</p>}
      <Question>
        {s.kind === 'setup' ? 'Move the starting units' : strategist ? `Strategist’s movement of ${t.empireName(s.empireId)}` : `Plan the manoeuvre of ${s.kind === 'move' ? t.empireName(s.empireId) : ''}`}
      </Question>
      {/* With a destination open, its units come first. */}
      {!p.target && <ManoeuvreEvents t={t} p={p} />}
      <MoveTo t={t} p={p} />
      {p.target && <ManoeuvreEvents t={t} p={p} />}
      <ReserveButtons t={t} />
      <DisorderButtons t={t} />
    </PlanFlow>
  )
}

/**
 * The manoeuvring player's own cards (rules version 32; Lior, 24 Dec 2026:
 * "as part of their action planning, not as a selection before"): offered
 * until a unit has moved, and only when the hand holds one the rules would
 * take. A card joins the plan ahead of every move, so the map shows at once
 * what it changes; one another player could answer is played on its own.
 */
function ManoeuvreEvents({ t, p }: { t: Table; p: NonNullable<Table['moving']> }) {
  if (!t.g.cardsInPlan || !t.g.moreReactions || !t.me || !playableEventCards(p.base, t.me, 'manoeuvre', p.checkEvent).length) return null
  return (
    <div className="mb-2 border-y border-neutral-800 py-2">
      <div className="mb-1 text-xs font-semibold text-neutral-300">Your Manoeuvre events</div>
      <EventPicker t={t} timing="manoeuvre" plan={{ state: p.base, probe: p.checkEvent, add: p.addEvent, sendWith: (x) => t.act(x), answered: p.answered }} />
    </div>
  )
}

/**
 * Under a planned move, which units go (Lior, 17 Dec 2026): each kind once,
 * as its drawn icon in the counter colour with a count and its name, then the
 * leaders going with them. Only the moving empire's own units, so nothing the
 * planner may not see.
 */
function MovingUnits({ t, unitIds, leaderIds }: { t: Table; unitIds: string[]; leaderIds: string[] }) {
  const kinds: { type: string; set: string; count: number }[] = []
  for (const id of unitIds) {
    const u = t.g.units[id]
    if (!u) continue
    const hit = kinds.find((k) => k.type === u.type && k.set === u.set)
    if (hit) hit.count++
    else kinds.push({ type: u.type, set: u.set, count: 1 })
  }
  const leaders = leaderIds.map((id) => t.g.leaders[id]).filter((l) => Boolean(l))
  if (!kinds.length && !leaders.length) return null
  return (
    <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-neutral-400" aria-label="Moving units">
      {kinds.map((k) => {
        const fill = unitColour(k.set)
        const label = UNIT_TYPE[k.type]?.name ?? k.type
        return (
          <span key={`${k.type}|${k.set}`} className="inline-flex items-center gap-0.5 whitespace-nowrap" title={`${k.count} × ${label}`}>
            <svg width={14} height={14} overflow="visible" className={`shrink-0 ${k.count > 1 ? 'mr-1' : ''}`} aria-hidden>
              <UnitIcon type={k.type} x={0} y={0} size={14} fill={fill} ink={ink(fill)} count={k.count} />
            </svg>
            {label}
          </span>
        )
      })}
      {leaders.map((l) => (
        <span key={l.id} className="inline-flex items-center gap-0.5 whitespace-nowrap">
          <LeaderChip named={l.named} types={l.types} name={l.name} />
          {l.named ? l.name : 'Leader'}
          <LeaderTags types={l.types} full />
        </span>
      ))}
    </span>
  )
}

/**
 * Remove disorder (06.029): every disordered area the empire held when the
 * Manoeuvre began, by name, with a "Remove disorder" button under it (Lior, 26
 * Dec 2026) — or, when the rules would refuse it (too few units there, a fort
 * counting one), their reason instead. It ends movement, so while moves are planned it waits for them to
 * be submitted or cleared. Beside each is the unit the policing costs (06.031),
 * for the player to pick where several kinds stand there, drawn as the map
 * draws it (./UnitChoice.tsx UnitFace; Lior, 26 Dec 2026).
 * `asked`: under the question about it (./useDisorderAsk.ts), which says the rest.
 */
function DisorderButtons({ t, asked = false }: { t: Table; asked?: boolean }) {
  /** The kind of unit picked to lose, by area. */
  const [lose, setLose] = useState<Record<AreaId, string>>({})
  const s = t.g.step
  if (s.kind !== 'move') return null
  const areas = s.startControl.filter((a) => t.g.areas[a]?.disordered)
  if (!areas.length) return null
  const planned = Boolean(t.moving && t.moving.plan.length + t.moving.events.length)
  return (
    <div className="mt-2 mb-2 border-t border-neutral-800 pt-2" role="group" aria-label="Remove disorder">
      <div className="mb-1 text-[11px] text-neutral-400" hidden={asked}>Remove disorder{t.g.disorderRemovedThisPass ? '' : ' — no more movement once you start'}</div>
      <div className="flex flex-col items-start gap-2">
        <HighlightAreas t={t} areas={areas} of="disordered areas" />
        {areas.map((a) => {
          const reason = planned ? 'Submit or clear your plan first.' : why(t, { type: 'REMOVE_DISORDER', area: a })
          // The kinds of unit the policing may cost, the weakest first: more than one, and the player picks (rules: any of them, 06.031).
          const kinds = reason ? [] : policingUnits(t.ctx, t.g.empires[s.empireId], a).filter((u, i, all) => all.findIndex((x) => x.type === u.type) === i)
          const cost = kinds.find((u) => u.type === lose[a]) ?? kinds[0]
          return (
            <div key={a} className="flex flex-wrap items-center gap-2">
              <span {...areaHover(t, a)} className="text-sm font-semibold text-neutral-100">
                {t.areaName(a)}
              </span>
              {reason && <span className="text-[11px] text-rose-300">{reason}</span>}
              {!reason && !cost && <span className="text-[11px] text-neutral-400">costs no unit</span>}
              {cost && kinds.length === 1 && (
                <span className="flex items-center gap-1 text-[11px] text-neutral-400">
                  costs 1
                  <span role="img" aria-label={UNIT_TYPE[cost.type]?.name ?? cost.type} title={unitChoiceTitle(cost)}>
                    <UnitFace type={cost.type} set={cost.set} />
                  </span>
                </span>
              )}
              {kinds.length > 1 && (
                <span className="flex flex-wrap items-center gap-1 text-[11px] text-neutral-400" role="group" aria-label={`The unit it costs in ${t.areaName(a)}`}>
                  costs 1
                  {kinds.map((u) => (
                    <button key={u.type} type="button" className={chip(u === cost)} aria-pressed={u === cost} aria-label={UNIT_TYPE[u.type]?.name ?? u.type} title={unitChoiceTitle(u)} onClick={() => setLose({ ...lose, [a]: u.type })}>
                      <UnitFace type={u.type} set={u.set} />
                    </button>
                  ))}
                </span>
              )}
              {!reason && (
                <span className="basis-full">
                  <Act t={t} kind={asked ? 'primary' : 'secondary'} label={`Remove disorder in ${t.areaName(a)}`} area={a} action={{ type: 'REMOVE_DISORDER', area: a, ...(cost && kinds.length > 1 ? { unitId: cost.id } : {}) }}>
                    Remove disorder
                  </Act>
                </span>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

/**
 * The unit, then where, for Christianity's conversion (a Manoeuvre goes
 * destination first: ./MoveTo.tsx). The picked area's units, one button per
 * kind and only one picked, since the power sends one; then the neutral areas
 * beside it, the empty ones last, a ⚔ where a kingdom may resist.
 */
function ConvertSteps({ t, p }: { t: Table; p: NonNullable<Table['moving']> }) {
  const groups = pickGroups(pickable(t.g, p).units)
  const resists = (area: AreaId) => Object.values(p.preview.units).some((u) => u.area === area && !u.aboard && u.empireId !== p.empireId)
  const targets = orderDestinations([...p.targets.keys()], { ctx: t.ctx, preview: p.preview, empireId: p.empireId, name: t.areaName })
  return (
    <div className="mb-2 flex flex-col gap-2">
      <div role="group" aria-label={`Units in ${t.areaName(p.origin!)}`}>
        <div className="mb-1 text-[11px] text-neutral-400">From {t.areaName(p.origin!)}</div>
        <div className="flex flex-wrap gap-1.5">
          {groups.map(({ unit, same }) => {
            const on = same.some((u) => p.units.includes(u.id))
            const kind = { type: unit.type, set: unit.set, left: unit.move }
            return (
              <button key={unit.id} type="button" className={chip(on)} aria-pressed={on} aria-label={`${UNIT_TYPE[unit.type]?.name ?? unit.type}: ${same.length} there`} onClick={() => p.setUnits(on ? [] : [same[0].id])} title={unitChoiceTitle(kind)}>
                <UnitChoice {...kind} going={0} of={same.length} />
              </button>
            )
          })}
        </div>
      </div>
      {p.units.length > 0 && (
        <div role="group" aria-label="Send it to">
          <div className="mb-1 flex items-center gap-2 text-[11px] text-neutral-400">
            Convert
            <HighlightAreas t={t} areas={targets} of="areas to convert" />
          </div>
          <AreasByRegion t={t} areas={targets}>
            {(area) => (
              <AreaButton t={t} area={area} onClick={() => p.clickArea(area)} label={`Send to ${t.areaName(area)}${resists(area) ? ' (its kingdom may resist)' : ''}`}>
                {resists(area) && <AreaTag className="text-rose-300">⚔</AreaTag>}
              </AreaButton>
            )}
          </AreasByRegion>
        </div>
      )}
    </div>
  )
}

// ------------------------------------------------------------------ conflicts

function ConflictOrders({ t }: { t: Table }) {
  const s = t.g.step
  if (s.kind !== 'conflicts') return null
  const c = s.conflict
  if (!c) {
    return (
      <div>
        <Question sub="First round, all units committed, before cards.">Which conflict first?</Question>
        <HighlightAreas t={t} areas={s.areas} of="conflicts" className="mb-1.5" />
        <div className="flex flex-col gap-1.5">
          {s.areas.map((a) => (
            <ConflictBox key={a} t={t} ctx={t.ctx} area={a}>
              <Act t={t} area={a} kind={t.selected === a ? 'primary' : 'chip'} action={{ type: 'RESOLVE_CONFLICT', area: a }}>
                {t.areaName(a)}
              </Act>
            </ConflictBox>
          ))}
        </div>
      </div>
    )
  }
  return (
    <div>
      <Question sub={`Round ${c.round}${t.combatOpen && t.myTurn ? ' · decide in the battle window' : ''}`}>Battle in {t.areaName(c.area)}</Question>
      {!t.combatOpen && (
        <button type="button" className={primary} onClick={() => t.setCombatOpen(true)}>
          Open the battle board
        </button>
      )}
    </div>
  )
}

// ------------------------------------------------------------------ destiny

function DestinyFlow({ t }: { t: Table }) {
  const s = t.g.step
  const me = t.me!
  if (s.kind !== 'destiny' && s.kind !== 'destinyDiscard') return null
  const hand = t.g.players[me]?.hand ?? []
  const picked = t.handPick.filter((id) => hand.includes(id))
  // Kismet (c7): the card just drawn, kept or thrown back for another.
  if (s.kind === 'destiny' && s.kismet) {
    return (
      <div className="flex flex-col gap-2">
        <Question sub={`${s.kismet.want} card${s.kismet.want === 1 ? '' : 's'} still to draw; ${s.kismet.left} discard${s.kismet.left === 1 ? '' : 's'} left.`}>Kismet: keep this card?</Question>
        <CardButton t={t} id={s.kismet.card} />
        <div className="flex gap-1">
          <Act t={t} kind="chip" action={{ type: 'KISMET', keep: true }}>Keep it</Act>
          <Act t={t} kind="chip" action={{ type: 'KISMET', keep: false }}>Discard it and draw another</Act>
        </div>
      </div>
    )
  }
  if (s.kind === 'destinyDiscard') {
    const need = Math.max(0, hand.length - s.limit)
    const action: ActionBody = { type: 'DESTINY_DISCARD', discard: picked }
    return (
      <PlanFlow
        dock={
          <PlanDock
            t={t}
            title="To discard"
            items={pickedItems(t, picked)}
            empty="Pick cards in your hand."
            totals={`${picked.length} of ${need}`}
            actions={
              <button type="button" className={primary} disabled={t.submitting || Boolean(why(t, action))} onClick={() => t.act(action)}>
                Discard {picked.length}
              </button>
            }
            reason={picked.length ? why(t, action) : null}
          />
        }
      >
        <Question sub={`Pick ${need} card${need === 1 ? '' : 's'}.`}>Discard down to {s.limit}</Question>
        <CardChoices t={t} many label="Cards to discard" />
      </PlanFlow>
    )
  }
  return (
    <PlanFlow
      dock={
        <PlanDock
          t={t}
          title="To discard"
          items={pickedItems(t, picked)}
          empty="Nothing: you keep your hand."
          actions={
            <Act t={t} kind="primary" action={{ type: 'DESTINY', discard: picked }}>
              {picked.length ? `Discard ${picked.length} and draw` : 'Keep my hand and draw'}
            </Act>
          }
        />
      }
    >
      <Question>Destiny: discard, then draw</Question>
      <CardChoices t={t} many label="Cards to discard" />
      <div className="mt-2 border-t border-neutral-800 pt-2">
        <div className="mb-1 text-xs font-semibold text-neutral-300">Play a Destiny event</div>
        <EventPicker t={t} timing="destiny" />
      </div>
    </PlanFlow>
  )
}

/** Cards picked in the hand tray, as plan items (✕ unpicks). */
function pickedItems(t: Table, picked: number[]): PlanItem[] {
  return picked.map((id) => ({ label: cardById(id).empire.name, onDrop: () => t.setHandPick(t.handPick.filter((x) => x !== id)), dropLabel: `Unpick ${cardById(id).empire.name}` }))
}

// ------------------------------------------------------------------ civilise

// ------------------------------------------------------------------ harvest & set-up

function CadenceChoiceFlow({ t }: { t: Table }) {
  const mine = Object.values(t.g.empires).filter((e) => e.owner === t.me)
  return (
    <div>
      <Question>Which empire takes the cadence bonus?</Question>
      <div className="flex flex-wrap gap-1.5">
        {mine.map((e) => (
          <Act key={e.id} t={t} kind="chip" action={{ type: 'CADENCE_BONUS', empireId: e.id }} empire={e.id}>
            {e.name}
          </Act>
        ))}
      </div>
    </div>
  )
}

/** Harvest: buy glory (or hock it) per empire, with the price on every button. */
function GlorySheet({ t }: { t: Table }) {
  const s = t.g.step
  const hocking = s.kind === 'hocking'
  const mine = Object.values(t.g.empires).filter((e) => e.owner === t.me)
  const [n, setN] = useState<Record<EmpireId, number>>({})
  const price = (e: (typeof mine)[number]) => (hocking ? 5 : gloryPrice(t.ctx, e))
  const total = mine.reduce((sum, e) => sum + (n[e.id] ?? 0) * price(e), 0)
  const count = mine.reduce((sum, e) => sum + (n[e.id] ?? 0), 0)
  const body: Record<EmpireId, number> = Object.fromEntries(mine.filter((e) => n[e.id]).map((e) => [e.id, n[e.id]]))
  const action: ActionBody = hocking ? { type: 'HOCK', sales: body } : { type: 'BUY_GLORY', purchases: body }
  const dock = (
    <PlanDock
      t={t}
      title={hocking ? 'To sell' : 'To buy'}
      items={mine
        .filter((e) => n[e.id])
        .map((e) => ({ label: <>{n[e.id]} glory · {e.name}</>, figure: <span className={hocking ? 'text-emerald-300' : 'text-rose-300'}>{hocking ? '+' : '−'}${n[e.id] * price(e)}</span>, onDrop: () => setN({ ...n, [e.id]: 0 }), dropLabel: `None for ${e.name}` }))}
      empty={hocking ? 'Nothing to sell.' : 'Nothing to buy.'}
      onClear={() => setN({})}
      totals={count ? <><strong className="text-amber-300">{count}</strong> glory · ${total}</> : undefined}
      actions={
        <Act t={t} kind="primary" action={action}>
          {count ? `${hocking ? 'Sell' : 'Buy'} ${count} glory for $${total}` : hocking ? 'Sell none' : 'Buy none'}
        </Act>
      }
    />
  )
  return (
    <PlanFlow dock={dock}>
      <Question sub={hocking ? '$5 per glory, up to each empire’s undisordered cities.' : undefined}>{hocking ? 'Hock the crown jewels?' : 'Buy glory?'}</Question>
      <table className="w-full text-xs">
        <tbody>
          {mine.map((e) => {
            const k = n[e.id] ?? 0
            const next: ActionBody = hocking ? { type: 'HOCK', sales: { ...body, [e.id]: k + 1 } } : { type: 'BUY_GLORY', purchases: { ...body, [e.id]: k + 1 } }
            return (
              <tr key={e.id} className="border-b border-neutral-800">
                <td className="py-1">
                  <strong {...empireHover(t, e.id)}>{e.name}</strong>
                  <div className="text-neutral-500">treasury ${e.money}</div>
                </td>
                <td className="py-1 text-right">
                  <button type="button" className={secondary} disabled={k === 0} onClick={() => setN({ ...n, [e.id]: k - 1 })} aria-label="One fewer">
                    −
                  </button>
                  <span className="mx-2 font-bold tabular-nums">{k}</span>
                  <button type="button" className={secondary} disabled={Boolean(why(t, next))} title={why(t, next) ?? undefined} onClick={() => setN({ ...n, [e.id]: k + 1 })}>
                    {hocking ? 'Sell' : 'Buy'} glory ${price(e)}
                  </button>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </PlanFlow>
  )
}

function ColourFlow({ t }: { t: Table }) {
  // The engine's own list (data/units.ts), so every colour in play is offered; the rules decide which are still free.
  const colours = COLOURS
  return (
    <div>
      <Question>Choose your colour</Question>
      <div className="flex flex-wrap gap-1.5">
        {colours
          .filter((c) => !why(t, { type: 'CHOOSE_COLOUR', colour: c }))
          .map((c) => (
            <Act key={c} t={t} kind="chip" action={{ type: 'CHOOSE_COLOUR', colour: c }}>
              <span className="mr-1 inline-block h-3 w-3 rounded-sm align-middle" style={{ background: unitColour(`${c}-light`) }} />
              {c}
            </Act>
          ))}
      </div>
    </div>
  )
}

function DraftFlow({ t }: { t: Table }) {
  const s = t.g.step
  if (s.kind !== 'draft') return null
  return (
    <div>
      <Question>Draft a marker</Question>
      <div className="flex flex-wrap gap-1.5">
        {[...new Set(s.pool)].map((f) => (
          <Act key={f} t={t} kind="chip" action={{ type: 'DRAFT_MARKER', face: f }}>
            {FACES.find((x) => x.face === f)?.label ?? f}
          </Act>
        ))}
      </div>
    </div>
  )
}

/**
 * Heresy (08.024): the active player either ends it with a Religious leader
 * or plans who loses how many levels (exactly the card's number), then sends
 * the proposal; the empires losing levels vote on it.
 */
function HeresyFlow({ t }: { t: Table }) {
  const s = t.g.step
  const [plan, setPlan] = useState<{ at: number; p: Record<EmpireId, number> }>({ at: -1, p: {} })
  if (s.kind !== 'heresyVote') return null
  const m = t.g.markers.find((x) => x.id === s.marker)
  const e = m?.empireId ? t.g.empires[m.empireId] : null
  if (s.proposal) {
    const lines = Object.entries(s.proposal).filter(([, n]) => n > 0)
    return (
      <div>
        <Question sub={`The card drawn is a ${s.pick}.`}>Heresy: accept the atonement?</Question>
        <ul className="mb-2 text-sm">
          {lines.length ? (
            lines.map(([id, n]) => (
              <li key={id}>
                {t.empireName(id)} lose <strong>{n}</strong> level{n === 1 ? '' : 's'}
              </li>
            ))
          ) : (
            <li>Nobody loses a level.</li>
          )}
        </ul>
        <div className="flex gap-2">
          <Act t={t} kind="primary" action={{ type: 'HERESY_VOTE', prompt: s.prompt, yes: true }}>
            Yes
          </Act>
          <Act t={t} action={{ type: 'HERESY_VOTE', prompt: s.prompt, yes: false }}>
            No
          </Act>
        </div>
      </div>
    )
  }
  const affected = e ? heresyEmpires(t.ctx, e) : []
  // After an Undo of this proposal, start from it.
  const again = undone(t.state, t.me, 'HERESY_PROPOSE')
  const p = plan.at === s.prompt ? plan.p : (again?.proposal ?? {})
  const total = Object.values(p).reduce((a, b) => a + b, 0)
  const set = (id: EmpireId, n: number) => setPlan({ at: s.prompt, p: { ...p, [id]: Math.max(0, n) } })
  const propose: ActionBody = { type: 'HERESY_PROPOSE', removeWithLeader: false, proposal: p }
  const dock = (
    <PlanDock
      t={t}
      title="Your proposal"
      items={Object.entries(p)
        .filter(([, n]) => n > 0)
        .map(([id, n]) => ({ label: <>{t.empireName(id)} lose <strong>{n}</strong> level{n === 1 ? '' : 's'}</>, onDrop: () => set(id, 0), dropLabel: `No losses for ${t.empireName(id)}` }))}
      empty="Nobody loses a level yet."
      onClear={() => setPlan({ at: s.prompt, p: {} })}
      totals={
        <>
          <strong className={total === s.pick ? 'text-emerald-300' : 'text-amber-300'}>{total}</strong> of {s.pick}
        </>
      }
      actions={
        <Act t={t} kind="primary" action={propose}>
          Propose ({total} of {s.pick})
        </Act>
      }
      reason={why(t, propose)}
    />
  )
  return (
    <PlanFlow dock={dock}>
      <Question sub={`The card drawn is a ${s.pick}: share out ${s.pick} level${s.pick === 1 ? '' : 's'} of losses.`}>Heresy{e ? ` among the ${e.name}` : ''}</Question>
      <Opt t={t} action={{ type: 'HERESY_PROPOSE', removeWithLeader: true }}>
        End it with your Religious leader
      </Opt>
      <div className="my-2 flex flex-col gap-1">
        {affected.map((x) => (
          <div key={x.id} className="flex items-center gap-1 text-sm">
            <span className="w-40 truncate" {...empireHover(t, x.id)}>{x.name}</span>
            <button type="button" className={secondary} disabled={!(p[x.id] > 0)} onClick={() => set(x.id, (p[x.id] ?? 0) - 1)} aria-label={`One level fewer for ${x.name}`}>
              −
            </button>
            <span className="w-6 text-center tabular-nums">{p[x.id] ?? 0}</span>
            <button type="button" className={secondary} disabled={total >= s.pick} onClick={() => set(x.id, (p[x.id] ?? 0) + 1)} aria-label={`One level more for ${x.name}`}>
              +
            </button>
            <span className="text-xs text-neutral-500">level {x.level}</span>
          </div>
        ))}
      </div>
    </PlanFlow>
  )
}

/** Option 2's sub-deck draft: a card for the middle, one out of the game, and whether you are happy — then send. */
function SubdeckFlow({ t }: { t: Table }) {
  const s = t.g.step
  const [plan, setPlan] = useState<{ at: number; middle: number | null; discard: number | null; happy: boolean }>({ at: -1, middle: null, discard: null, happy: false })
  if (s.kind !== 'subdeck') return null
  const again = undone(t.state, t.me, 'SUBDECK_PICK')
  const p = plan.at === s.prompt ? plan : again && again.prompt === s.prompt ? { at: s.prompt, middle: again.middle, discard: again.discard, happy: again.happy } : { at: s.prompt, middle: null, discard: null, happy: false }
  const mine = (t.me && t.g.subdecks?.[t.me]) || []
  const set = (x: Partial<typeof p>) => setPlan({ ...p, ...x })
  const row = (label: string, key: 'middle' | 'discard', other: number | null) => (
    <div className="mb-2">
      <div className="mb-1 text-xs text-neutral-400">{label}</div>
      <div className="flex flex-wrap gap-1">
        {mine.map((id) => (
          <button key={id} type="button" disabled={id === other} className={chip(p[key] === id)} onClick={() => set({ [key]: p[key] === id ? null : id })}>
            {cardById(id).empire.name} <ArtefactBadge card={id} ctx={t.ctx} />
          </button>
        ))}
      </div>
    </div>
  )
  const dock = (
    <PlanDock
      t={t}
      title="Your picks"
      items={[
        ...(p.middle !== null ? [{ label: <>Middle: {cardById(p.middle).empire.name}</>, onDrop: () => set({ middle: null }), dropLabel: 'Unpick the card for the middle' }] : []),
        ...(p.discard !== null ? [{ label: <>Out of the game: {cardById(p.discard).empire.name}</>, onDrop: () => set({ discard: null }), dropLabel: 'Unpick the card to take out' }] : []),
      ]}
      empty="Pick a card for the middle and one to take out."
      totals={p.happy ? 'happy with the deck' : 'keep drafting'}
      actions={
        p.middle !== null && p.discard !== null ? (
          <Act t={t} kind="primary" action={{ type: 'SUBDECK_PICK', prompt: s.prompt, middle: p.middle, discard: p.discard, happy: p.happy }}>
            Send
          </Act>
        ) : (
          <button type="button" className={primary} disabled>
            Pick a card for each
          </button>
        )
      }
    />
  )
  return (
    <PlanFlow dock={dock}>
      <Question sub={`Round ${s.round}. The rest passes to your left.`}>Shape the deck</Question>
      {row('Keep in the middle (it goes into the deck)', 'middle', p.discard)}
      {row('Take out of the game', 'discard', p.middle)}
      <div className="mb-3 flex gap-1">
        <button type="button" className={chip(!p.happy)} onClick={() => set({ happy: false })}>
          Keep drafting
        </button>
        <button type="button" className={chip(p.happy)} onClick={() => set({ happy: true })}>
          I’m happy with the deck
        </button>
      </div>
    </PlanFlow>
  )
}

/** Option 9: the First player sets three different cadence markers face-down. */
function CadenceFlow({ t }: { t: Table }) {
  const s = t.g.step
  const [plan, setPlan] = useState<{ noProgress: MarkerFace | null; neg: MarkerFace | null; high: MarkerFace | null }>(() => {
    const again = undone(t.state, t.me, 'PLACE_CADENCE')
    return again ? { noProgress: again.noProgress, neg: again.noProgressIfTradeNeg, high: again.extraIfTradeHigh } : { noProgress: null, neg: null, high: null }
  })
  if (s.kind !== 'cadence') return null
  const rows: { key: keyof typeof plan; label: string }[] = [
    { key: 'noProgress', label: 'No progress' },
    { key: 'neg', label: 'No progress if trade is negative' },
    { key: 'high', label: 'Extra if trade is high' },
  ]
  const faces = FACES.filter((f) => f.face !== 'wild')
  const dock = (
    <PlanDock
      t={t}
      title="Your cadence markers"
      items={rows.flatMap((r) => (plan[r.key] ? [{ label: <>{r.label}: <strong>{FACES.find((f) => f.face === plan[r.key])?.label}</strong></>, onDrop: () => setPlan({ ...plan, [r.key]: null }), dropLabel: `Clear ${r.label}` }] : []))}
      empty="Pick an action for each marker."
      onClear={() => setPlan({ noProgress: null, neg: null, high: null })}
      actions={
        plan.noProgress && plan.neg && plan.high ? (
          <Act t={t} kind="primary" action={{ type: 'PLACE_CADENCE', noProgress: plan.noProgress, noProgressIfTradeNeg: plan.neg, extraIfTradeHigh: plan.high }}>
            Place them
          </Act>
        ) : (
          <button type="button" className={primary} disabled>
            Pick one for each
          </button>
        )
      }
    />
  )
  return (
    <PlanFlow dock={dock}>
      <Question sub="Three different actions, secret until the end of the turn.">Place the cadence markers</Question>
      {rows.map((r) => (
        <div key={r.key} className="mb-2">
          <div className="mb-1 text-xs text-neutral-400">{r.label}</div>
          <div className="flex flex-wrap gap-1">
            {faces.map((f) => {
              const taken = rows.some((o) => o.key !== r.key && plan[o.key] === f.face)
              return (
                <button key={f.face} type="button" disabled={taken} className={chip(plan[r.key] === f.face)} onClick={() => setPlan({ ...plan, [r.key]: f.face })}>
                  {f.label}
                </button>
              )
            })}
          </div>
        </div>
      ))}
    </PlanFlow>
  )
}

function HandPickFlow({ t }: { t: Table }) {
  const s = t.g.step
  const mode = handPickMode(t)
  const picked = t.handPick
  let action: ActionBody | null = null
  if (s.kind === 'bid' && picked[0]) action = { type: 'BID', prompt: s.prompt, cardId: picked[0] }
  if (s.kind === 'redemption') action = { type: 'REDEEM', discard: picked }
  if (s.kind === 'enhancedDiscard') action = { type: 'DISCARD_TO_LIMIT', discard: picked }
  return (
    <PlanFlow
      dock={
        <PlanDock
          t={t}
          title={s.kind === 'bid' ? 'Your bid' : 'To discard'}
          items={pickedItems(t, picked)}
          empty="Pick in your hand."
          actions={
            action ? (
              <Act t={t} kind="primary" action={action}>
                {s.kind === 'bid' ? 'Bid this card' : `Discard ${picked.length}`}
              </Act>
            ) : (
              <button type="button" className={primary} disabled>
                Pick a card first
              </button>
            )
          }
        />
      }
    >
      <Question>{mode?.label ?? 'Pick cards'}</Question>
      <CardChoices t={t} many={mode?.many ?? true} label={s.kind === 'bid' ? 'Card to bid' : 'Cards to discard'} why={s.kind === 'bid' ? (id) => why(t, { type: 'BID', prompt: s.prompt, cardId: id }) : undefined} />
    </PlanFlow>
  )
}
