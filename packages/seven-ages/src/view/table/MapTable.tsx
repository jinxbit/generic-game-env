// The map table: 7 Ages' in-game screen on a desktop, filling the window
// (the game asks the platform for it with `layout: 'fullWindow'`, and gets
// the platform's menu, history, chat and log as `platform` slots).
//
//   ┌──────────────────────── top bar (TopBar.tsx) ────────────────────────┐
//   │ Empires │            the map, with its overlays           │ Orders   │
//   │─────────│  mode bar · layers · hover card         │ (choices │
//   │ Log|…   │  battle board / trade table                     │  + plan) │
//   └─────────┴──────────── optional bottom dock ─────────────────┴──────────┘
//
// The docks are resizable and collapsible (react-resizable-panels) and every
// panel can move — to a dock, floating over the map, or popped out into a
// second window (./layout.ts, ./Panels.tsx). The map's mode (Terrain,
// Political, Range, Religion, Zones (continents and regions, ./zones.tsx),
// Income, Development, Governments, Strength and Balance (./valueModes.tsx), Battles (./battleMap.tsx),
// Contents, and History: the map as it was, ./WorldHistory.tsx) and layers colour it for the question at hand, on
// whichever view of it is picked (outlined, grid, or the globe,
// ../globe/GlobeMap.tsx);
// the step being played adds its own marks: pink outlines where you can act,
// "n left" badges while building, movement costs while moving, conflicts in red.
// While computer players move, the same steps go by on their own (./Live.tsx).
// "What happened" (./Recap.tsx), at the map's bottom left, turns the map back to
// the end of your last turn and steps through what the others did since.
// The mode bar folds away to one button (▸) to clear the map, and the map has
// no zoom buttons: the wheel or a trackpad pinch zooms (Lior, 19 Dec 2026).
//
// Under 900px wide the map fills the screen under the top bar, and a panel at
// the bottom shows an area tapped, the game's information or the plan, from
// two small buttons in the map's bottom corners — MobileTable.

import type { GameViewProps, PlatformSlots } from '@game-platform/sdk/ui'
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react'
import { Group, Panel, Separator, usePanelRef } from 'react-resizable-panels'
import { cardById } from '../../data/cards/index.ts'
import { retreatOptions, pendingRetreatSide } from '../../engine/conflict.ts'
import { placedToLimit, placementLimit } from '../../engine/production.ts'
import { areasInRange, religionsOf, UNIT_TYPE } from '../../engine/query.ts'
import { startAge, startOptions } from '../../engine/start.ts'
import { contextFor, type GameState } from '../../rules.ts'
import type { AreaId, Empire, EmpireId, GameAction, GameData, GameOptions, Religion } from '../../types.ts'
import { MapSvg } from '../Board.tsx'
import { mixColour } from '../mixColour.ts'
import { GridMap } from '../grid/GridMap.tsx'
import { hasGrid } from '../grid/gridLayout.ts'
import { buildOptions, toggleBuildPick } from '../buildOptions.ts'
import { useAutoChapter } from '../chronicle/autoChapter.ts'
import { useTableClaude } from '../chronicle/useTableClaude.ts'
import { ChroniclePanel } from '../ChroniclePanel.tsx'
import { CombatRounds, RecentBattles } from '../CombatLog.tsx'
import { RELIGION_COLOUR, religionName, type Layers } from '../MapPieces.tsx'
import { ReligionSign } from '../religionSigns.tsx'
import { useDisorderAsk } from './useDisorderAsk.ts'
import { useCivilisePlan } from './useCivilisePlan.ts'
import { Tooltip, touchPlacementNow } from '../tooltip.tsx'
import { holyWarMarks } from './holyWarAreas.ts'
import { placeAt, placingAreas, placingNow, type Placing } from './leaderPlacing.ts'
import { cityText, optionText, urbaniseOptions } from './urbaniseOptions.ts'
import { useBuildPlan } from './useBuildPlan.ts'
import { mapArrows, useMovePlan } from '../useMovePlan.ts'
import { useLatest, useStable } from '../useStable.ts'
import { CombatBoard } from './CombatBoard.tsx'
import { defaultMode, makeQueries, type ActionBody, type EventAreaPick, type Lit, type MapMode, type Table } from './context.ts'
import { EmpireChips, EmpiresPanel, EmpiresPreview, empireFocusAreas, focusEmpire } from './EmpiresPanel.tsx'
import { type EmpirePeek } from './EmpireTip.tsx'
import { type CardPeek } from './CardTip.tsx'
import { type AmbitionPeek } from './AmbitionTip.tsx'
import { HandPreview, HandTray, handPickMode } from './HandTray.tsx'
import { harvestEvents, HarvestOverlay, HarvestPanel, harvestJustHappened } from './HarvestReport.tsx'
import { EventsPanel, playsThisTurn } from './EventsPanel.tsx'
import { GameLog } from './GameLog.tsx'
import { HoverCard } from './HoverCard.tsx'
import { AreaDetails, PeekTips } from './PeekTips.tsx'
import { AreaPanel } from './AreaPanel.tsx'
import { EmpireHistoryPanel, type HistoryPick } from './EmpireHistory.tsx'
import { GoalsPanel } from './GoalsPanel.tsx'
import { headOf, PANEL_ICON, PANEL_TITLE, PRESET_SIZES, PRESETS, panelsIn, saveSizes, savedSizes, useTableLayout, type MapView, type PanelId, type Preset, type TableLayoutApi } from './layout.ts'
import { CardQuestion, Orders, StartPanel } from './Orders.tsx'
import { BattleKey } from './battleMap.tsx'
import { groupShades, isFigureMode, ValueKey, valueMap } from './valueModes.tsx'
import { PhoneOrders, PlanDockTarget } from './PlanDock.tsx'
import { isNarrative, TurnNoteBox, useTurnNote } from './TurnNote.tsx'
import { actingOwnEmpire, AheadNoteInput, EmpireNotes, hasEmpireNote, useAheadNotes } from './AheadNote.tsx'
import { StanceWindow, useStances } from './Stances.tsx'
import { ReferencePanel } from './Reference.tsx'
import { ReligionsPanel } from './Religions.tsx'
import { TreasuryPanel } from './Treasury.tsx'
import { PanelPreviewProvider, usePanelPeek, usePeekArea } from './PanelPreview.tsx'
import { ProgressTrack } from './ProgressTrack.tsx'
import { DockContent, FloatingPanels, PopoutWindow, type RenderPanel } from './Panels.tsx'
import { TopBar } from './TopBar.tsx'
import { MapIcon, PencilIcon, ScrollIcon, SwapSidesIcon } from '../icons.tsx'
import { useKeyHints } from '../keyHints.tsx'
import { useLongPressHover } from '../longPress.tsx'
import { TradeTable } from './TradeTable.tsx'
import { eventNumbers } from './recap.ts'
import { BestMoveButton } from './BestMove.tsx'
import { RecapButton, RecapPanel, useRecap, type Recap } from './Recap.tsx'
import { LivePanel, useLive, useWatchSetting, WatchSwitch, type Live } from './Live.tsx'
import { addressOf, askedIn, HistoryButton, type HistoryAsk } from './historyLink.tsx'
import { HistoryTimeline, useWorldHistory, type History } from './WorldHistory.tsx'
import { AreaSearch } from './AreaSearch.tsx'
import { choiceMark } from '../alongside.ts'
import { withVacantCleared } from '../vacantAreas.ts'
import { ZoneKey, zoneTint } from './zones.tsx'

const GAME_TYPE = 'seven-ages'

/** The globe comes with its own large outline data, so it is only fetched when first picked. */
const GlobeMap = lazy(() => import('../globe/GlobeMap.tsx'))

type Props = GameViewProps<GameData, GameOptions, GameAction>

/** Everything the table's parts share, rebuilt each render (./context.ts). */
/** `watching`: the computers' moves are shown one by one (./Live.tsx), which brings a battle's result up when its turn comes. */
function useTable({ state: raw, players, myPlayerId, submitting, onAction, platform }: Props, watching: boolean): Table & { focus: number | null; setFocus: (id: number | null) => void } {
  const state = raw as GameState
  const g = state.game
  const at = choiceMark(state, myPlayerId)
  const [selected, setSelected] = useState<AreaId | null>(null)
  const [lastArea, setLastArea] = useState<AreaId | null>(null)
  const select = (a: AreaId | null) => {
    setSelected(a)
    if (a) setLastArea(a)
  }
  const [buildPicks, setBuildPicks] = useState<{ at: string; ids: AreaId[] }>({ at, ids: [] })
  const [mode, setMode] = useState<MapMode>(() => defaultMode(g.map.id))
  // The page's address may ask for an empire's history (./historyLink.tsx).
  const [historyAsk, setHistoryAsk] = useState<HistoryAsk | null>(() => askedIn(window.location.search, g))
  const [pick, setPick] = useState<{ at: string; ids: number[] }>({ at, ids: [] })
  const [startColour, setStartColour] = useState<{ at: string; set: string | null }>({ at, set: null })
  const [converting, setConverting] = useState<{ at: string; on: boolean }>({ at, on: false })
  const [placing, setPlacing] = useState<{ at: string; p: Placing | null }>({ at, p: null })
  // The Civilise whose holy war was passed on: by turn and empire, as a leader draw in the middle of it moves the history on.
  const civiliseKey = g.step.kind === 'civilise' ? `${g.turn}|${g.step.empireId}` : null
  const [holyWarPass, setHolyWarPass] = useState<string | null>(null)
  // Not tied to the history length like the others: the event picker publishes and clears it itself, on every change of its question (./EventPicker.tsx).
  const [eventPick, setEventPick] = useState<EventAreaPick | null>(null)
  const [focus, setFocus] = useState<number | null>(null)
  const [areaFocus, setAreaFocus] = useState<{ areas: AreaId[]; n: number } | null>(null)
  const [markerFocus, setMarkerFocus] = useState<{ at: string; id: EmpireId | null }>({ at, id: null })
  const [flash, setFlash] = useState<AreaId[]>([])
  const [lit, setLit] = useState<Lit | null>(null)
  useEffect(() => {
    if (!flash.length) return
    const id = setTimeout(() => setFlash([]), 1600)
    return () => clearTimeout(id)
  }, [flash])
  const [peek, setPeek] = useState<{ at: string; p: { area: AreaId; x: number; y: number; anchor?: Element } | null }>({ at, p: null })
  const [empirePeek, setEmpirePeek] = useState<{ at: string; p: EmpirePeek | null }>({ at, p: null })
  const [cardPeek, setCardPeek] = useState<{ at: string; p: CardPeek | null }>({ at, p: null })
  const [ambitionPeek, setAmbitionPeek] = useState<{ at: string; p: AmbitionPeek | null }>({ at, p: null })
  const [combatOpen, setCombatOpen] = useState(true)
  const [battleResult, setBattleResult] = useState<number | null>(null)
  const [harvestView, setHarvestView] = useState<number | null>(null)
  const q = useMemo(() => makeQueries(state, players), [state, players])
  const moving = useMovePlan(state, myPlayerId, converting.at === at && converting.on ? 'christianity' : 'manoeuvre')
  const disorderAsk = useDisorderAsk(state, myPlayerId, moving)
  // Where a manoeuvre sends units counts as selected however it was opened: on the map, from its arrow, or from the list of planned moves.
  const moveTarget = moving?.target ?? null
  useEffect(() => {
    if (moveTarget) setLastArea(moveTarget)
  }, [moveTarget])
  const civilising = useCivilisePlan(state, myPlayerId)
  const buildPlan = useBuildPlan(state, myPlayerId)
  const planned = buildPlan?.preview ?? state
  // What the table shows while a plan is being made: the game as the plan leaves it.
  // An area left with no units shows as nobody's at once, as the end of the action will leave it (../vacantAreas.ts; Lior, 19 Dec 2026).
  const planView = moving?.preview ?? civilising?.preview.game ?? buildPlan?.preview.game ?? g
  const view = useMemo(() => withVacantCleared(planView), [planView])
  const viewCtx = useMemo(() => (view === g ? q.ctx : contextFor({ ...state, game: view }, null)), [view, g, q.ctx, state])
  const building = useMemo(() => buildOptions(planned, myPlayerId), [planned, myPlayerId])
  // A new conflict (or round) brings the battle board back.
  const conflictKey = g.step.kind === 'conflicts' && g.step.conflict ? `${g.step.conflict.area}:${g.step.conflict.round}:${g.step.conflict.sub}` : null
  useEffect(() => {
    if (conflictKey) setCombatOpen(true)
  }, [conflictKey])
  // A battle that ends while the table is open keeps the board up with its
  // result until it is closed (Lior, 11 Dec 2026: inspect the result in
  // hotseat). Only battles fought from now on: loading the game, or an Undo
  // taking the battle back, shows nothing.
  const lastBattle = useMemo(() => g.chronicle.reduce((m, e) => (e.kind === 'battle' ? Math.max(m, e.seq) : m), -1), [g.chronicle])
  const seenBattle = useRef(lastBattle)
  useEffect(() => {
    if (lastBattle > seenBattle.current && !watching) setBattleResult(lastBattle)
    seenBattle.current = lastBattle
  }, [lastBattle, watching])
  // A map with a grid opens on Contents and stays there until the player picks another mode (Lior, 24 Dec 2026).
  // A map without one has no Contents, so its mode follows the question: markers are placed on the political map, trade partners are found by range.
  const stepKind = g.step.kind
  const gridMap = hasGrid(g.map.id)
  useEffect(() => {
    if (gridMap) return
    // Not away from the History map: the step is often someone else's, and whoever is watching the past leaves it themselves.
    const follow = (to: MapMode) => setMode((now) => (now === 'history' ? now : to))
    if (stepKind === 'markers') follow('political')
    if (stepKind === 'tradePartner') follow('range')
  }, [stepKind, gridMap])
  const me = myPlayerId
  const myTurn = Boolean(me && state.status === 'active' && state.pendingPlayerIds.includes(me))
  // Every move the table sends carries the turn note, when one is written (./TurnNote.tsx), and an empire's last move opens the stance window first (./Stances.tsx): note, stances, move.
  const stances = useStances(state, me, onAction)
  const turnNote = useTurnNote(state, me, stances.send)
  // The notes for your empires' next turn go with the move too (./AheadNote.tsx).
  const aheadNotes = useAheadNotes(state, me)
  const send = (a: GameAction, before: GameAction[] = []) => turnNote.send(a, isNarrative(a) || a.playerId !== me ? before : [...before, ...aheadNotes.take()])
  const act = (a: ActionBody, before?: GameAction[]) => {
    if (!me) return
    send({ ...a, playerId: me } as GameAction, before)
  }
  const acting = g.step.kind !== 'gameOver' ? ('empireId' in g.step && typeof g.step.empireId === 'string' ? g.step.empireId : null) : null
  const mine = Object.values(g.empires).filter((e) => e.owner === me)
  const rangeFrom: EmpireId | null = acting && g.empires[acting]?.owner === me ? acting : (mine[0]?.id ?? acting)
  return {
    state,
    g,
    ctx: q.ctx,
    view,
    viewCtx,
    computers: platform?.computerPlayers ?? NO_COMPUTERS,
    me,
    myTurn,
    submitting,
    onAction: send,
    act,
    turnNote,
    aheadNotes,
    stances,
    players,
    selected,
    setSelected: select,
    lastArea,
    setLastArea,
    buildPicks: buildPicks.at === at ? buildPicks.ids : [],
    setBuildPicks: (ids) => setBuildPicks({ at, ids }),
    mode,
    setMode,
    historyAsk,
    showHistory: (empire, turn = null) => setHistoryAsk((x) => ({ empires: [empire], turn, n: (x?.n ?? 0) + 1 })),
    rangeFrom,
    moving,
    disorderAsk,
    setConverting: (on) => setConverting({ at, on }),
    building,
    civilising,
    buildPlan,
    undo: platform?.undo ?? null,
    handPick: pick.at === at ? pick.ids : [],
    setHandPick: (ids) => setPick({ at, ids }),
    startColour: startColour.at === at ? startColour.set : null,
    setStartColour: (set) => setStartColour({ at, set }),
    placing: placing.at === at ? placing.p : null,
    goTo: (area) => {
      setAreaFocus((f) => ({ areas: [area], n: (f?.n ?? 0) + 1 }))
      select(area)
    },
    centre: (area) => setAreaFocus((f) => ({ areas: Array.isArray(area) ? area : [area], n: (f?.n ?? 0) + 1 })),
    showAreas: (areas) => {
      if (!areas.length) return
      setAreaFocus((f) => ({ areas, n: (f?.n ?? 0) + 1 }))
      setFlash([...areas])
    },
    flash,
    lit,
    setLit,
    areaFocus,
    markerFocus: markerFocus.at === at ? markerFocus.id : null,
    setMarkerFocus: (id) => setMarkerFocus({ at, id }),
    // A new action (the button gone with the question) drops the peek.
    peek: peek.at === at ? peek.p : null,
    setPeek: (p) => setPeek({ at, p }),
    empirePeek: empirePeek.at === at ? empirePeek.p : null,
    setEmpirePeek: (p) => setEmpirePeek({ at, p }),
    cardPeek: cardPeek.at === at ? cardPeek.p : null,
    setCardPeek: (p) => setCardPeek({ at, p }),
    ambitionPeek: ambitionPeek.at === at ? ambitionPeek.p : null,
    setAmbitionPeek: (p) => setAmbitionPeek({ at, p }),
    setPlacing: (p) => setPlacing({ at, p }),
    holyWarPassed: civiliseKey !== null && holyWarPass === civiliseKey,
    setHolyWarPassed: (passed) => setHolyWarPass(passed ? civiliseKey : null),
    eventPick,
    setEventPick,
    combatOpen,
    setCombatOpen,
    battleResult,
    setBattleResult,
    harvestView,
    setHarvestView,
    name: q.name,
    areaName: q.areaName,
    empireName: q.empireName,
    focus,
    setFocus,
  }
}

/** What the step being played marks on the map. */
function stepMarks(t: Table, focus: number | null) {
  const g = t.g
  const s = g.step
  const highlight = new Set<AreaId>()
  /** Where you can build: one outline round them all, so the empire isn't cut up by it (Lior, 15 Dec 2026). */
  const buildable = new Set<AreaId>()
  const dimmed: AreaId[] = []
  const badges: Record<AreaId, { text: string; tone?: 'ok' | 'off' | 'info' | 'danger'; fertile?: boolean }> = {}
  if (t.moving) {
    // Destination first (../useMovePlan.ts): any area can be pressed, so none is outlined until one is; then the areas whose units can get there.
    if (t.moving.source === 'christianity') for (const a of t.moving.highlight) highlight.add(a)
    else for (const r of t.moving.reaching) highlight.add(r.start)
    for (const [to, paths] of t.moving.targets) badges[to] = { text: t.moving.source === 'christianity' ? 'convert' : `${Math.max(...[...paths.values()].map((p) => p.length))} mp`, tone: 'info' }
  }
  // Upkeep: units left unpaid in the plan (gone from the preview), and every area of the empire to pick from.
  if (t.buildPlan && s.kind === 'maintain') {
    for (const u of Object.values(g.units)) if (u.empireId === s.empireId) highlight.add(u.area)
  }
  if (t.building && (s.kind === 'build' || s.kind === 'setup')) {
    const e = g.empires[s.empireId]
    for (const a of t.building.areas) {
      // A build being planned: what is planned there so far.
      const n = t.buildPlan?.parts.filter((p) => 'area' in p && p.area === a.id).length ?? 0
      if (!a.choices.length) {
        dimmed.push(a.id)
        // Only builds that can't be made now (money, counters, the limit…): the ring says why.
        const why = a.unavailable.length ? 'none now' : 'full'
        badges[a.id] = n ? { text: `+${n} planned · ${why}`, tone: 'info' } : { text: why, tone: 'off' }
        continue
      }
      highlight.add(a.id)
      buildable.add(a.id)
      if (s.kind === 'build' && e) {
        const limit = Math.max(...a.choices.filter((c) => c.kind === 'unit').map((c) => placementLimit(t.ctx, e, a.id, UNIT_TYPE[c.id])), 0)
        const left = limit === Infinity ? '∞' : String(Math.max(0, limit - placedToLimit(s, a.id)))
        badges[a.id] = { text: `${left} left`, tone: 'ok' }
      }
      if (n) badges[a.id] = { text: `+${n} planned`, tone: 'info' }
    }
  }
  if (s.kind === 'startEmpire' && t.myTurn && t.me) {
    for (const id of t.g.players[t.me]?.hand ?? []) {
      if (!id) continue
      const card = cardById(id)
      // With a card picked, only its start areas are outlined.
      if (t.handPick.length && !t.handPick.includes(id)) continue
      if ('age' in startAge(t.ctx, card)) for (const a of startOptions(t.ctx, card).flat()) highlight.add(a)
    }
  }
  if (s.kind === 'setup' && (s.stage === 'capital' || s.stage === 'forts') && t.myTurn) for (const [id, a] of Object.entries(g.areas)) if (a.heldBy === s.empireId && !(s.stage === 'forts' && a.fort)) highlight.add(id)
  if (s.kind === 'conflicts' && !s.conflict) for (const a of s.areas) badges[a] = { text: '⚔', tone: 'danger' }
  if (s.kind === 'conflicts' && s.conflict) {
    const c = s.conflict
    badges[c.area] = { text: `⚔ round ${c.round}`, tone: 'danger' }
    const which = pendingRetreatSide(c)
    if (which && c[which].player === t.me) {
      for (const u of Object.values(g.units)) if (u.area === c.area && u.empireId === c[which].empireId) for (const a of retreatOptions(t.ctx, c.area, u)) highlight.add(a)
    }
  }
  for (const id of t.buildPlan?.notMaintained ?? []) {
    const u = g.units[id]
    if (!u) continue
    const n = (t.buildPlan?.notMaintained ?? []).filter((x) => g.units[x]?.area === u.area).length
    badges[u.area] = { text: `−${n} unpaid`, tone: 'danger' }
  }
  // A leader (or an artefact) being placed in Civilise: where it may go.
  const leader = placingNow(t)
  if (leader) {
    for (const a of placingAreas(t)) {
      highlight.add(a)
      badges[a] = { text: leader.kind === 'artefact' ? `+ ${leader.name}` : `♛ ${leader.name}`, tone: 'ok' }
    }
  }
  // A holy war to declare in Civilise: its areas, until one is picked or it is passed; the marks of Urbanise come after it (Lior, 26 Dec 2026).
  const holyWar = leader ? [] : holyWarMarks(t)
  for (const a of holyWar) {
    highlight.add(a)
    badges[a] = { text: 'Holy War', tone: 'ok' }
  }
  // Urbanise in Civilise: only the areas the rules would take, each with what it would become (one click adds it) and the field sign where it can be one of two.
  if (!leader && !holyWar.length && t.civilising) {
    for (const [a, opts] of urbaniseOptions(t)) {
      highlight.add(a)
      badges[a] = { text: opts.length === 1 ? (opts[0].kind === 'pair' ? cityText(opts[0].before, opts[0].after) : optionText(opts[0], t)) : `${opts.length} options`, tone: 'ok', fertile: opts.some((o) => o.oneOfTwo) }
    }
  }
  // An event's area question open in the Orders (./EventPicker.tsx): it is the question now, so only its areas are outlined.
  if (t.eventPick) {
    highlight.clear()
    buildable.clear()
    for (const a of t.eventPick.areas) {
      highlight.add(a)
      badges[a] = t.eventPick.picked.includes(a) ? { text: 'picked', tone: 'info' } : { text: t.eventPick.label, tone: 'ok' }
    }
  }
  // What the step lets you choose, before the outlines only pointed or flashed areas get (the ~ search lists these first, ./AreaSearch.tsx).
  const choosable = [...highlight]
  // An area pointed at keeps an outline of its own.
  if (t.peek) {
    highlight.add(t.peek.area)
    buildable.delete(t.peek.area)
  }
  for (const a of t.flash) {
    highlight.add(a)
    buildable.delete(a)
  }
  const focusAreas = focus ? startOptions(t.ctx, cardById(focus)).flat() : []
  for (const a of focusAreas) highlight.add(a)
  // A list highlighted by its button (./AreaList.tsx): its areas alone, each with its own outline, the rest darkened (`dimOthers`); an area pointed at still shows.
  if (t.lit) return { highlight: [...new Set([...t.lit.areas, ...(t.peek ? [t.peek.area] : [])])], choosable, mergeHighlight: [], dimmed: [], badges, focusAreas }
  return { highlight: [...highlight], choosable, mergeHighlight: [...buildable], dimmed, badges, focusAreas }
}

/** What the History map marks: the areas that changed at this moment, outlined together, and its battles; while empires are followed, only theirs. */
function momentMarks(h: History): ReturnType<typeof stepMarks> {
  const m = h.moments[h.at]
  const stop = h.following?.stop
  if (stop) {
    const battles = stop.parts.flatMap((p) => p.events).filter((e) => e.kind === 'battle').flatMap((e) => e.areas ?? [])
    return { highlight: stop.areas, choosable: [], mergeHighlight: stop.areas, dimmed: [], badges: Object.fromEntries(battles.map((a) => [a, { text: '⚔', tone: 'danger' as const }])), focusAreas: [] }
  }
  return { highlight: m.changed, choosable: [], mergeHighlight: m.changed, dimmed: [], badges: Object.fromEntries(m.battles.map((a) => [a, { text: '⚔', tone: 'danger' as const }])), focusAreas: [] }
}

/** What "What happened" marks: the areas the step changed, outlined together, and the events' numbers. */
function recapMarks(r: Recap): ReturnType<typeof stepMarks> {
  const { changed, at } = r.shown!
  return { highlight: changed, choosable: [], mergeHighlight: changed, dimmed: [], badges: eventNumbers(r.steps.slice(0, r.end), r.start, at, changed), focusAreas: [] }
}

/** Range mode: areas in the empire's range darker, the rest lighter: tone, not a colour wash (Lior, 20 Dec 2026). */
function modeShade(t: Table): Record<AreaId, 'dark' | 'light'> | undefined {
  if (t.mode !== 'range' || !t.rangeFrom) return undefined
  const e = t.g.empires[t.rangeFrom]
  if (!e) return undefined
  const out: Record<AreaId, 'dark' | 'light'> = {}
  const within = areasInRange(t.ctx, e)
  for (const a of t.g.map.areas) out[a.id] = within.has(a.id) ? 'dark' : 'light'
  return out
}

/**
 * The religion map: each empire's land washed in its religion's colour; land
 * whose holder has none but that keeps a temple, faintly in the temple's
 * (temples stay when an empire falls); every other land muted, like the
 * political map's neutral land (Board's `muted`). Land only: a sea's outline
 * takes in its islands, so a wash there would cover them.
 */
function modeTint(t: Table): Record<AreaId, string> | undefined {
  if (t.mode !== 'religion') return undefined
  const shades = faithShades(t.g)
  const out: Record<AreaId, string> = {}
  for (const area of t.g.map.areas) {
    if (area.kind !== 'land') continue
    const a = t.g.areas[area.id]
    const shade = a?.heldBy && a.heldBy !== 'kingdom' ? shades.get(a.heldBy) : undefined
    if (shade) out[area.id] = shade
    else if (a?.temple) out[area.id] = mixColour(RELIGION_COLOUR[a.temple.religion], '#475569', 0.55)
  }
  return out
}

/** Each empire with a religion: the shade of its first religion's colour its land is washed in. */
const faithShades = (g: GameData): Map<EmpireId, string> => groupShades(g, (e) => religionsOf(e)[0], RELIGION_COLOUR)

/** The religion map's names: each faith written across the land its holders colour (not the faint temple-only land), like the political map's empire names (Lior, 20 Dec 2026). */
function modeTintNames(t: Table): Record<AreaId, string> | undefined {
  if (t.mode !== 'religion') return undefined
  const out: Record<AreaId, string> = {}
  for (const area of t.g.map.areas) {
    if (area.kind !== 'land') continue
    const a = t.g.areas[area.id]
    const e = a?.heldBy && a.heldBy !== 'kingdom' ? t.g.empires[a.heldBy] : null
    const r = e ? religionsOf(e)[0] : null
    if (r) out[area.id] = religionName(r)
  }
  return out
}

/** The religions on the board, for the religion map's key: who holds each and how many temples it has. */
function religionKey(g: GameData): { religion: Religion; empires: Empire[]; temples: number }[] {
  const out = new Map<Religion, { religion: Religion; empires: Empire[]; temples: number }>()
  const entry = (r: Religion) => out.get(r) ?? out.set(r, { religion: r, empires: [], temples: 0 }).get(r)!
  for (const e of Object.values(g.empires)) for (const r of religionsOf(e)) entry(r).empires.push(e)
  for (const a of Object.values(g.areas)) if (a.temple) entry(a.temple.religion).temples++
  return (Object.keys(RELIGION_COLOUR) as Religion[]).filter((r) => out.has(r)).map((r) => out.get(r)!)
}

/** The religion map's key, under the mode bar: each religion's colour and sign, the empires holding it in their own shades, its temples. Folds away like the mode bar: open at first on a desktop, folded on a phone (Lior, 21 Dec 2026). */
function ReligionKey({ t, compact = false }: { t: Table; compact?: boolean }) {
  const [open, setOpen] = useState(!compact)
  const rows = religionKey(t.g)
  const shades = faithShades(t.g)
  const fold = (
    <button type="button" className="flex w-full items-center justify-between gap-2 text-left text-neutral-300 hover:text-white" aria-expanded={open} onClick={() => setOpen(!open)} title={open ? 'Hide the religions key' : 'Show the religions key'}>
      <span className="font-semibold">Religions</span>
      <span aria-hidden>{open ? '▴' : '▾'}</span>
    </button>
  )
  return (
    <div className="pointer-events-auto max-w-xs rounded border border-neutral-700 bg-neutral-900/90 px-2 py-1.5 text-xs text-neutral-200" aria-label="Religions">
      {fold}
      {open && (
        <div className="mt-1">
          {rows.length === 0 && <div className="text-neutral-400">No religion on the board yet.</div>}
          {rows.map(({ religion, empires, temples }) => (
            <div key={religion} className="flex items-start gap-1.5 py-0.5">
              <svg viewBox="0 0 10 10" className="mt-px h-4 w-4 shrink-0" aria-hidden>
                <circle cx={5} cy={5} r={4.6} fill={RELIGION_COLOUR[religion]} stroke="#0b0f17" strokeWidth={0.5} />
                <ReligionSign religion={religion} cx={5} cy={5} size={6.4} back={RELIGION_COLOUR[religion]} />
              </svg>
              <div>
                <span className="font-semibold">{religionName(religion)}</span>
                <span className="text-neutral-400">
                  {empires.length ? ' · ' : ' · no empire'}
                  {empires.map((e, i) => (
                    <span key={e.id} className="whitespace-nowrap">
                      {i > 0 && ', '}
                      {shades.has(e.id) && religionsOf(e)[0] === religion && <span className="mr-0.5 inline-block h-2.5 w-2.5 rounded-sm align-[-1px]" style={{ background: shades.get(e.id) }} aria-hidden />}
                      {e.name}
                    </span>
                  ))}
                  {temples ? ` · ${temples} temple${temples === 1 ? '' : 's'}` : ''}
                </span>
              </div>
            </div>
          ))}
          {rows.length > 0 && <div className="mt-0.5 text-[11px] text-neutral-500">Faint: a temple in land whose holder has no religion.</div>}
        </div>
      )}
    </div>
  )
}

const MODES: { id: MapMode; label: string; title?: string }[] = [
  { id: 'terrain', label: 'Terrain' },
  { id: 'political', label: 'Political' },
  { id: 'range', label: 'Range' },
  { id: 'religion', label: 'Religion' },
  { id: 'zones', label: 'Zones' },
  { id: 'income', label: 'Income', title: 'What each area pays at Production' },
  { id: 'development', label: 'Development', title: 'Each empire’s level on the Progress track and its blue artefacts' },
  { id: 'governments', label: 'Governments', title: 'Each empire’s government' },
  { id: 'strength', label: 'Strength', title: 'How strong the units in each area are, and what defending there adds' },
  { id: 'balance', label: 'Balance', title: 'Borders between rivals: how uneven the units on the two sides are, with their modifiers' },
  { id: 'battles', label: 'Battles', title: 'Where battles were fought: how many, who won the last one, and how long ago' },
  // What each area holds, as text: the grid map only (a printed area has no room), so it switches the map to the grid.
  { id: 'contents', label: 'Contents' },
  // The political map at any past moment, with a timeline (./WorldHistory.tsx).
  { id: 'history', label: 'History' },
]

const LAYERS: { key: keyof Layers; label: string; title?: string }[] = [
  { key: 'units', label: 'Units' },
  { key: 'cities', label: 'Cities' },
  { key: 'sites', label: 'Sites', title: 'Forts, disorder, and forests that are something else to their holder' },
  { key: 'artefacts', label: 'Artefacts & temples' },
  { key: 'resources', label: 'Grain & oil', title: 'Areas with grain or oil' },
  { key: 'idleResources', label: 'Unused grain & oil', title: 'Also the grain and oil that neither the empire acting nor the one holding the land can use yet, like oil before age 7' },
  { key: 'holySites', label: 'Holy sites', title: 'The religions’ holy sites' },
  { key: 'homelands', label: 'Homelands' },
]

/** Contents lists what each area holds, so on the grid it always shows these, whatever the layer toggles say (Lior, 19 Dec 2026). */
const CONTENTS_LAYERS: (keyof Layers)[] = ['units', 'cities', 'sites', 'artefacts']

/** The flat religion maps always show the temples (they draw with sites and artefacts) and the holy sites. */
const RELIGION_LAYERS: (keyof Layers)[] = ['cities', 'sites', 'artefacts', 'holySites']

/** What the Strength and Balance maps' defence comes from. */
const STRENGTH_LAYERS: (keyof Layers)[] = ['cities', 'sites']

/** The layers a mode draws whatever the toggles say. None on the globe, where the player may clear any of them to see the realms (Lior, 25 Dec 2026). */
function fixedLayers(mode: MapMode, view: MapView): (keyof Layers)[] {
  return view === 'globe' ? [] : mode === 'contents' ? CONTENTS_LAYERS : mode === 'religion' ? RELIGION_LAYERS : mode === 'strength' || mode === 'balance' ? STRENGTH_LAYERS : []
}

/** The layers the map draws: the player's toggles, with the mode's own always on, and no units where the mode writes its figure in their place. */
function shownLayers(layers: Layers, mode: MapMode, view: MapView): Layers {
  return { ...layers, ...Object.fromEntries(fixedLayers(mode, view).map((k) => [k, true])), ...(isFigureMode(mode) ? { units: false } : {}) }
}

const VIEWS: { id: MapView; label: string; title: string }[] = [
  { id: 'map', label: 'Map', title: 'The printed map' },
  { id: 'grid', label: 'Grid', title: 'Every land area an equal tile, kept where it lies: easier to tap and read' },
  { id: 'oldGrid', label: 'Old grid', title: 'The grid in its earlier shapes: squares with cut corners' },
  { id: 'globe', label: 'Globe', title: 'The world as a globe: drag to turn it, two fingers or the wheel to zoom' },
]

/** Map or grid: the player's choice, else the grid on a phone and the map on a desktop (only maps with a grid). Contents needs a grid or the globe. */
function mapViewOf(t: Table, api: TableLayoutApi): MapView {
  if (!hasGrid(t.g.map.id)) return 'map'
  const view = api.layout.mapView ?? (typeof window !== 'undefined' && window.innerWidth < 900 ? 'grid' : 'map')
  return view === 'map' && t.mode === 'contents' ? 'grid' : view
}

/**
 * The map's view, mode and layers, folding into one button: folded at first on
 * a phone (compact) so the map keeps the screen; open at first on a desktop,
 * where the button (◂ / ▸) folds it away to clear the map (Lior, 19 Dec 2026).
 */
/** `history`: the platform can hand over the past, so there is a History map. */
function MapModeBar({ t, api, history, compact = false }: { t: Table; api: TableLayoutApi; history: boolean; compact?: boolean }) {
  const [unfolded, setUnfolded] = useState(!compact)
  const layers = api.layout.layers
  // The printed map has no room for Contents, so choosing it leaves that mode.
  const pickView = (v: MapView) => {
    api.setMapView(v)
    if (v === 'map' && t.mode === 'contents') t.setMode('terrain')
  }
  const seg = (on: boolean) => `px-2 py-1 text-xs ${on ? 'bg-amber-600 text-white' : 'text-neutral-300 hover:bg-neutral-800'}`
  const mode = MODES.find((m) => m.id === t.mode)?.label ?? 'Map'
  const fold = compact ? (
    <button type="button" className="rounded border border-neutral-700 bg-neutral-900/90 px-2 py-1 text-xs text-neutral-200" aria-expanded={unfolded} onClick={() => setUnfolded(!unfolded)} title="Map view, mode and layers">
      <MapIcon className="mr-1 inline-block h-3.5 w-3.5 align-[-2px]" />
      {mode} {unfolded ? '▴' : '▾'}
    </button>
  ) : (
    <button type="button" className="rounded border border-neutral-700 bg-neutral-900/90 px-2 py-1 text-xs text-neutral-200 hover:bg-neutral-800" aria-expanded={unfolded} onClick={() => setUnfolded(!unfolded)} title={unfolded ? 'Hide the map view, mode and layers' : 'Show the map view, mode and layers'}>
      {unfolded ? '◂' : `${mode} ▸`}
    </button>
  )
  if (!unfolded) return <div className="pointer-events-auto flex">{fold}</div>
  return (
    <div className="pointer-events-auto flex flex-wrap items-center gap-2">
      {fold}
      {hasGrid(t.g.map.id) && (
        <div className="flex flex-wrap overflow-hidden rounded border border-neutral-700 bg-neutral-900/90" role="group" aria-label="Map or grid">
          {VIEWS.map((v) => (
            <button key={v.id} type="button" className={seg(mapViewOf(t, api) === v.id)} aria-pressed={mapViewOf(t, api) === v.id} onClick={() => pickView(v.id)} title={v.title}>
              {v.label}
            </button>
          ))}
        </div>
      )}
      <div className="flex flex-wrap overflow-hidden rounded border border-neutral-700 bg-neutral-900/90" role="group" aria-label="Map mode">
        {MODES.filter((m) => (m.id !== 'contents' || hasGrid(t.g.map.id)) && (m.id !== 'history' || history)).map((m) => (
          <button key={m.id} type="button" className={seg(t.mode === m.id)} aria-pressed={t.mode === m.id} title={m.title} onClick={() => t.setMode(m.id)}>
            {m.label}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap overflow-hidden rounded border border-neutral-700 bg-neutral-900/90" role="group" aria-label="Map layers">
        {LAYERS.map((l) => {
          const figures = l.key === 'units' && isFigureMode(t.mode)
          const noResources = l.key === 'idleResources' && !layers.resources
          const off = figures || noResources || (l.key === 'homelands' && t.mode !== 'political' && t.mode !== 'history')
          const always = fixedLayers(t.mode, mapViewOf(t, api)).includes(l.key)
          const on = always || (layers[l.key] && !off)
          return (
            <button key={l.key} type="button" disabled={off || always} title={figures ? 'This mode writes its numbers in the units’ place' : noResources ? 'Grain & oil is switched off' : off ? 'Homelands show in Political and History mode' : always ? `Always shown in ${MODES.find((m) => m.id === t.mode)?.label}` : l.title} className={`${seg(on)} ${off ? 'disabled:opacity-40' : 'disabled:cursor-default'}`} aria-pressed={on} onClick={() => api.setLayers({ ...layers, [l.key]: !layers[l.key] })}>
              {l.label}
            </button>
          )
        })}
        <button type="button" className={seg(api.layout.openStacks)} aria-pressed={api.layout.openStacks} onClick={() => api.setOpenStacks(!api.layout.openStacks)} title="Keep your own stacks fanned out">
          Show my stacks open
        </button>
      </div>
    </div>
  )
}

function LayoutBar({ api }: { api: TableLayoutApi }) {
  return (
    <div className="flex items-center gap-1 text-xs">
      <span className="text-neutral-500">Layout</span>
      {(Object.keys(PRESETS) as Preset[]).map((p) => (
        <button key={p} type="button" title={PRESETS[p].help} onClick={() => api.applyPreset(p)} className={`rounded px-2 py-0.5 ${api.layout.preset === p ? 'bg-neutral-700 text-amber-200' : 'text-neutral-400 hover:bg-neutral-800'}`}>
          {PRESETS[p].label}
        </button>
      ))}
      <button type="button" onClick={api.reset} className="rounded px-2 py-0.5 text-neutral-400 hover:bg-neutral-800">
        Reset layout
      </button>
    </div>
  )
}

/** The Combat tab: the battle being fought and the recent ones. */
function CombatTab({ t }: { t: Table }) {
  const s = t.g.step
  const c = s.kind === 'conflicts' ? s.conflict : null
  return (
    <div className="flex flex-col gap-2 text-xs">
      {c && (
        <div>
          <div className="mb-1 font-semibold text-neutral-200">
            Battle in {t.areaName(c.area)} · round {c.round}{' '}
            {!t.combatOpen && (
              <button type="button" className="ml-1 rounded border border-rose-700 px-1.5 text-rose-200" onClick={() => t.setCombatOpen(true)}>
                Open the board
              </button>
            )}
          </div>
          {c.log.length > 0 ? <CombatRounds rounds={c.log} names={{ active: t.empireName(c.active.empireId), defender: t.empireName(c.defender.empireId) }} /> : <p className="text-neutral-500">No round fought yet.</p>}
        </div>
      )}
      <RecentBattles events={t.g.chronicle} areaName={t.areaName} playerName={t.name} onOpen={t.setBattleResult} />
    </div>
  )
}

/** The Orders, their buttons keyed: a badge on each, its key presses it (../keyHints.tsx). */
function KeyedOrders({ t }: { t: Table }) {
  const ref = useRef<HTMLDivElement>(null)
  useKeyHints(ref)
  return (
    <div ref={ref} className="min-h-0 flex-1 overflow-auto">
      <Orders t={t} />
    </div>
  )
}

function usePanelRenderer(t: Table & { focus: number | null; setFocus: (id: number | null) => void }, platform: PlatformSlots | undefined, history: History, recap: Recap): RenderPanel {
  // Held here, so the empire and topic are still there after looking at another tab.
  const [past, setPast] = useState<HistoryPick>({ empires: [], topic: 'all', turn: null })
  // An empire's history asked for: the panel on that empire, and the map following it where the past can be read. Bringing the panel up is the layout's part (MapTable, MobileTable).
  const { historyAsk } = t
  useEffect(() => {
    if (!historyAsk) return
    setPast({ empires: historyAsk.empires, topic: 'all', turn: null })
    if (history.available) history.follow(historyAsk.empires, historyAsk.turn)
  }, [historyAsk]) // eslint-disable-line react-hooks/exhaustive-deps
  const acting = actingOwnEmpire(t)
  return (id: PanelId): ReactNode => {
    switch (id) {
      case 'orders':
        // The turn note sits under the Orders, by the button that sends the move. An empire's last move, held for its stances, shows the stance window in the plan's place (./Stances.tsx).
        return (
          <div className="flex h-full min-h-0 flex-col gap-2">
            {t.stances.holder ? (
              <div className="min-h-0 flex-1 overflow-auto">
                <StanceWindow stances={t.stances} empireName={t.empireName} counterSet={(id) => t.g.empires[id]?.counterSet ?? ''} isMine={(id) => Boolean(t.me) && t.g.empires[id]?.owner === t.me} submitting={t.submitting} />
              </div>
            ) : (
              <KeyedOrders t={t} />
            )}
            <div className="flex shrink-0 flex-wrap items-start gap-1.5 empty:hidden">
              {t.stances.canRate && (
                <button type="button" className="shrink-0 rounded border border-neutral-700 px-2 py-0.5 text-xs text-neutral-300 hover:bg-neutral-800" onClick={t.stances.rate} title="How this empire sees the empires in reach: a threat, shared interests… (story only)">
                  ⚖ Rate empires
                </button>
              )}
              {acting && <AheadNoteInput key={acting} t={t} empireId={acting} />}
            </div>
            {t.me && t.state.status === 'active' && <TurnNoteBox note={t.turnNote} submitting={t.submitting} myTurn={t.myTurn} />}
          </div>
        )
      case 'empires':
        return <EmpiresPanel t={t} />
      case 'progress':
        return <ProgressTrack t={t} />
      case 'treasury':
        return <TreasuryPanel t={t} />
      case 'harvest':
        return <HarvestPanel t={t} />
      case 'events':
        return <EventsPanel t={t} />
      case 'religions':
        return <ReligionsPanel t={t} />
      case 'reference':
        return <ReferencePanel t={t} />
      case 'area':
        return <AreaPanel t={t} shown={recap.past ?? history.past ?? t} />
      case 'past':
        return <EmpireHistoryPanel t={t} history={history} pick={past} setPick={setPast} />
      case 'goals':
        return <GoalsPanel t={t} computers={platform?.computerPlayers ?? NO_COMPUTERS} />
      case 'log':
        return platform?.logEvents || typeof platform?.logReading === 'number' ? <GameLog t={t} platform={platform} recap={recap} /> : platform?.log ?? <ul className="text-xs text-neutral-300">{t.g.lastEvents.map((x, i) => <li key={i}>{x}</li>)}</ul>
      case 'combat':
        return <CombatTab t={t} />
      case 'chat':
        return platform?.chat ? platform.chat(true) : <p className="text-xs text-neutral-500">Chat is off in this game.</p>
      case 'chronicle':
        return <ChroniclePanel state={t.state} me={t.me} submitting={t.submitting} onAction={t.onAction} loadChat={platform?.chatLines ?? null} actionError={platform?.actionError ?? null} askClaude={platform?.askClaude ?? null} connectorLink={platform?.connectorLink ?? null} uploadImage={platform?.uploadImage ?? null} />
      case 'cards':
        // The hand is a panel, not a tray over the map (Lior, 15 Dec 2026: no card overlay on a desktop) — the same tray the phone's Hand tab shows.
        // Its cards wrap and the panel scrolls top to bottom (Lior, 19 Dec 2026); the phone's tab lists them, a full-width row each (Lior, 25 Dec 2026).
        return t.me ? <HandTray t={t} focus={t.focus} setFocus={t.setFocus} wrap /> : <p className="text-xs text-neutral-500">Spectating: no hand.</p>
    }
  }
}

/** A panel as its header's preview shows it over the whole screen (./PanelPreview.tsx): the hand, the empires and the progress laid out for that, the rest as they are. `area`: one held on the map, read from `shown` (the past table on the History map). */
function panelPreview(t: Table, render: RenderPanel, compact: boolean, shown: Table): (id: PanelId, area?: AreaId) => ReactNode {
  return (id, area) => {
    if (area) return <AreaDetails t={shown} area={area} />
    switch (id) {
      // The hand and the track are sized for a dock: bigger where there is a whole desktop for them.
      case 'cards':
        return <div style={compact ? undefined : { zoom: 1.25 }}><HandPreview t={t} /></div>
      case 'empires':
        return <EmpiresPreview t={t} compact={compact} />
      case 'progress':
        return <div style={compact ? undefined : { zoom: 1.5 }}><ProgressTrack t={t} full /></div>
      case 'treasury':
        return <TreasuryPanel t={t} compact={compact} />
      default:
        return <div className="mx-auto max-w-4xl [&_h3]:text-sm!">{render(id)}</div>
    }
  }
}

/** A button of the folded left dock: a click unfolds it on that panel, resting on it previews the panel. */
function StripButton({ id, badge, open }: { id: PanelId; badge?: number; open: () => void }) {
  const peek = usePanelPeek()(id)
  return (
    <button type="button" title={peek.onMouseEnter ? undefined : PANEL_TITLE[id]} aria-label={`Open ${PANEL_TITLE[id]}`} {...peek} className="relative h-7 w-7 rounded text-sm text-neutral-400 hover:bg-neutral-800 hover:text-neutral-100" onClick={open}>
      {id === 'harvest' ? <HarvestIcon /> : id === 'events' ? <EventsIcon /> : id === 'religions' ? <ReligionsIcon /> : id === 'reference' ? <ReferenceIcon /> : id === 'area' ? <AreaIcon /> : id === 'past' ? <EmpirePastIcon /> : id === 'goals' ? <GoalsIcon /> : id === 'chronicle' ? <ScrollIcon className="mx-auto h-4 w-4" /> : PANEL_ICON[id]}
      {badge ? <span className="absolute -top-0.5 -right-0.5 rounded-full bg-sky-600 px-1 text-[9px] font-semibold text-white">{badge}</span> : null}
    </button>
  )
}

/** A phone tab: a tap turns to it, a long press previews its panel. */
function SheetTabButton({ tab, on, right, turn }: { tab: SheetTab; on: boolean; right: boolean; turn: () => void }) {
  const peek = usePanelPeek()
  return (
    <button type="button" role="tab" aria-selected={on} onClick={turn} {...(tab.id === 'hand' ? peek('cards') : tab.id in PANEL_TITLE ? peek(tab.id as PanelId) : {})} className={`${right ? 'border-r-2' : 'border-l-2'} px-1 py-2 text-[11px] leading-tight ${on ? 'border-amber-400 bg-neutral-800 text-amber-200' : tab.id === 'orders' ? 'border-transparent font-semibold text-neutral-200' : 'border-transparent text-neutral-400'}`}>
      {tab.label}
      {tab.badge ? <span className="ml-1 rounded-full bg-sky-600 px-1 text-[10px] font-semibold text-white">{tab.badge}</span> : null}
    </button>
  )
}

/** A sheaf of grain, drawn in the text colour: the Harvest panel's icon on the folded dock's strip. */
function HarvestIcon() {
  return (
    <svg viewBox="0 0 16 16" className="mx-auto h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" aria-hidden>
      <path d="M8 15V6M8 11 5 6.5M8 11l3-4.5M5 15l3-4 3 4" />
      <path d="M8 6c-1-1-1-3 0-4.5C9 3 9 5 8 6ZM5 6.5C3.8 5.8 3.4 4 4 2.8c1.2.6 1.6 2.4 1 3.7ZM11 6.5c1.2-.7 1.6-2.5 1-3.7-1.2.6-1.6 2.4-1 3.7Z" fill="currentColor" stroke="none" />
    </svg>
  )
}

/** A card with a spark on it, drawn in the text colour: the Events panel's icon on the folded dock's strip. */
function EventsIcon() {
  return (
    <svg viewBox="0 0 16 16" className="mx-auto h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" aria-hidden>
      <rect x="3.5" y="1.5" width="9" height="13" rx="1.5" />
      <path d="M8 4.5l.9 2.6 2.6.9-2.6.9L8 11.5l-.9-2.6L4.5 8l2.6-.9Z" fill="currentColor" stroke="none" />
    </svg>
  )
}

/** A temple front, drawn in the text colour: the Religions panel's icon on the folded dock's strip. */
function ReligionsIcon() {
  return (
    <svg viewBox="0 0 16 16" className="mx-auto h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M2 6 8 2l6 4ZM4 6v6M8 6v6M12 6v6M2 13.5h12" />
    </svg>
  )
}

/** An open book, drawn in the text colour: the Reference panel's icon on the folded dock's strip. */
function ReferenceIcon() {
  return (
    <svg viewBox="0 0 16 16" className="mx-auto h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M8 4C6.5 2.8 4.3 2.5 1.8 2.8v9.7c2.5-.3 4.7 0 6.2 1.2 1.5-1.2 3.7-1.5 6.2-1.2V2.8C11.7 2.5 9.5 2.8 8 4ZM8 4v9.7" />
    </svg>
  )
}

/** A map pin, drawn in the text colour: the Area panel's icon on the folded dock's strip. */
function AreaIcon() {
  return (
    <svg viewBox="0 0 16 16" className="mx-auto h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" aria-hidden>
      <path d="M8 14.5C5 10.8 3.5 8.4 3.5 6a4.5 4.5 0 0 1 9 0c0 2.4-1.5 4.8-4.5 8.5Z" />
      <circle cx="8" cy="6" r="1.5" fill="currentColor" stroke="none" />
    </svg>
  )
}

/** Columns rising along a line, drawn in the text colour: the Empire history panel's icon on the folded dock's strip. */
function EmpirePastIcon() {
  return (
    <svg viewBox="0 0 16 16" className="mx-auto h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" aria-hidden>
      <path d="M1.5 14h13" />
      <path d="M3 9h2v3H3ZM7 6h2v6H7ZM11 2.5h2V12h-2Z" fill="currentColor" stroke="none" />
    </svg>
  )
}

/** A target, drawn like the others: the computer players' Goals. */
function GoalsIcon() {
  return (
    <svg viewBox="0 0 16 16" className="mx-auto h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden>
      <circle cx="8" cy="8" r="6" />
      <circle cx="8" cy="8" r="3" />
      <circle cx="8" cy="8" r="0.8" fill="currentColor" stroke="none" />
    </svg>
  )
}

/** The map in the view picked: outlined, the grid (`oldGrid`: in its earlier shapes) or the globe, all from the same props. */
function MapInView({ view, ...props }: Parameters<typeof MapSvg>[0] & { view: MapView }) {
  if (view === 'globe')
    return (
      <Suspense fallback={<div className="flex h-full items-center justify-center text-sm text-neutral-400">Loading the globe…</div>}>
        <GlobeMap {...props} />
      </Suspense>
    )
  return view === 'map' ? <MapSvg {...props} /> : <GridMap {...props} old={view === 'oldGrid'} />
}

/** A tooltip that follows the pointer over the stage: only it re-renders on a mouse move, not the map under it. */
function PointerTooltip({ stage, start, children }: { stage: RefObject<HTMLDivElement | null>; start: { x: number; y: number }; children: ReactNode }) {
  const [at, setAt] = useState(start)
  useEffect(() => {
    const el = stage.current
    if (!el) return
    const move = (e: MouseEvent) => setAt({ x: e.clientX, y: e.clientY })
    el.addEventListener('mousemove', move)
    return () => el.removeEventListener('mousemove', move)
  }, [stage])
  return (
    <Tooltip x={at.x} y={at.y}>
      {children}
    </Tooltip>
  )
}

/** An empire's capital, for a step that names no place (an income, a trade). */
function capitalOf(g: GameData, id: EmpireId | null | undefined): AreaId[] {
  const capital = id ? g.empires[id]?.capital : null
  return capital ? [capital] : []
}

/** The map and everything drawn over it. */
/** `onAreaPick`: a tap that only selects an area (or clears it), not one a plan or a step takes — the phone shows the area in its sheet. */
function MapStage({ t, history, recap, live, api, platform, render, focus, compact = false, onAreaPick }: { t: Table; history: History; recap: Recap; api: TableLayoutApi; platform?: PlatformSlots; render: RenderPanel; focus: number | null; compact?: boolean; onAreaPick?: (area: AreaId | null) => void; live: Live }) {
  const [hover, setHover] = useState<AreaId | null>(null)
  // The pointer lives in a ref and in the tooltip, not in this state: a mouse move must not redraw the map.
  const pointer = useRef({ x: 0, y: 0 })
  const stage = useRef<HTMLDivElement>(null)
  // Rebuilt on every render; kept by identity while the same, so the memoised drawing skips renders that change nothing on it.
  // On the History map the marks are the moment's: what changed hands outlined, where it was fought. In "What happened", the step's.
  const past = recap.past ?? history.past
  // The map is only looked at: nothing planned or asked shows on it.
  const looking = history.on || recap.on
  const drawn = past ?? t
  const marks = recap.past ? recapMarks(recap) : past ? momentMarks(history) : stepMarks(t, focus)
  const highlight = useStable(marks.highlight)
  const mergeHighlight = useStable(marks.mergeHighlight)
  const dimmed = useStable(marks.dimmed)
  const badges = useStable(marks.badges)
  const rings = useStable(looking ? undefined : t.moving?.target || (t.moving?.source === 'christianity' && t.moving.plan.length) ? undefined : t.moving?.starts.map((x) => x.area))
  // Every area picked to build in, outlined like the last one (Lior, 23 Dec 2026); planning moves, every area units are sent from (where they are sent has its own colour: `destination`).
  const picked = useStable(looking ? undefined : t.building ? t.buildPicks : t.moving?.origins)
  const arrows = useStable(recap.past ? recap.shown!.arrows : looking || !t.moving ? undefined : mapArrows(t.moving))
  const onArrowClick = useLatest((i: number) => t.moving?.pickMove(i))
  const onArrowDrop = useLatest((i: number, a: AreaId) => void t.moving?.retarget(i, a))
  // The map's zones never change in a game, so they are not worked out again with each move.
  const zones = useMemo(() => (t.mode === 'zones' ? zoneTint(t.g.map) : null), [t.mode, t.g.map.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const tint = useMemo(() => modeTint(drawn), [t.mode, t.rangeFrom, t.state, drawn.g]) // eslint-disable-line react-hooks/exhaustive-deps
  const shade = useMemo(() => modeShade(drawn), [t.mode, t.rangeFrom, t.state, drawn.g]) // eslint-disable-line react-hooks/exhaustive-deps
  const tintNames = useMemo(() => modeTintNames(drawn), [t.mode, t.state, drawn.g]) // eslint-disable-line react-hooks/exhaustive-deps
  // Whose battles the Battles map shows; null: everyone's.
  const [battlesOf, setBattlesOf] = useState<EmpireId | null>(null)
  const values = useMemo(() => valueMap(drawn, battlesOf), [battlesOf, t.mode, t.state, drawn.g, drawn.view, t.me, t.computers]) // eslint-disable-line react-hooks/exhaustive-deps
  const mapView = mapViewOf(t, api)
  const layers = useMemo(() => shownLayers(api.layout.layers, t.mode, mapView), [api.layout.layers, t.mode, mapView])
  // Where the map glides: a hand card's start areas, an area asked for from an empire card, or the empire whose turn it is.
  const [glide, setGlide] = useState<{ areas: AreaId[]; key: number }>({ areas: [], key: 0 })
  useEffect(() => setGlide((x) => ({ areas: marks.focusAreas, key: x.key + 1 })), [focus]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (t.areaFocus) setGlide((x) => ({ areas: t.areaFocus!.areas, key: x.key + 1 }))
  }, [t.areaFocus]) // eslint-disable-line react-hooks/exhaustive-deps
  // An empire's turn, or the empire highlighted while placing or flipping markers: the map fits all its areas (zooming out only) — once per change, map or grid.
  const acting = focusEmpire(t)
  useEffect(() => {
    const e = acting ? t.g.empires[acting] : null
    const areas = e && !looking ? empireFocusAreas(t, e) : []
    if (areas.length) setGlide((x) => ({ areas, key: x.key + 1 }))
  }, [acting, recap.live]) // eslint-disable-line react-hooks/exhaustive-deps
  // Sending units to an area: once the first origin is picked the panel comes up over half of a phone's map, so the map fits the destination and every area that can still be added
  // into what is left (after the panel has opened: hence the wait).
  const sending = !looking && t.moving?.origins.length ? t.moving.target : null
  useEffect(() => {
    if (!sending) return
    const timer = setTimeout(() => setGlide((x) => ({ areas: [sending, ...new Set(t.moving?.reaching.map((r) => r.start))], key: x.key + 1 })), 350)
    return () => clearTimeout(timer)
  }, [sending]) // eslint-disable-line react-hooks/exhaustive-deps
  // A step of "What happened": to where it happened; its opening page: to the first number, not to all of them, which would zoom a phone's map out past reading.
  const stepShown = recap.shown?.n
  useEffect(() => {
    const areas = !recap.shown ? [] : recap.shown.at < recap.start ? (recap.steps.slice(recap.start, recap.end).flatMap((x) => x.beat.bits).find((x) => x.areas.length)?.areas ?? []) : recap.shown.changed.length || !recap.live ? recap.shown.changed : capitalOf(recap.shown.game, recap.steps[recap.at]?.entry.empireId)
    if (areas.length) setGlide((x) => ({ areas, key: x.key + 1 }))
  }, [stepShown]) // eslint-disable-line react-hooks/exhaustive-deps
  const b = t.building
  const press = (a: AreaId) => {
    // The past is only looked at: a click never plays, plans or picks anything.
    if (looking) {
      const of = recap.on ? recap : history
      const next = a === of.area ? null : a
      of.setArea(next)
      onAreaPick?.(next)
      return
    }
    if (t.moving) return t.moving.source === 'manoeuvre' ? t.moving.tapArea(a) : t.moving.clickArea(a)
    // An event card's area question: a click on one of its areas answers it (Lior, 19 Dec 2026: choose on the map).
    if (t.eventPick?.areas.includes(a)) return t.eventPick.pick(a)
    if (placingNow(t) && placingAreas(t).includes(a)) return placeAt(t, a)
    const holyWar = placingNow(t) ? [] : holyWarMarks(t)
    if (holyWar.includes(a)) return t.civilising?.add({ type: 'PLACE_HOLY_WAR', area: a })
    // One Urbanise outcome there: the click adds it (several: the area is selected, the Orders list them).
    if (t.civilising && !placingNow(t) && !holyWar.length) {
      const opts = urbaniseOptions(t).get(a)
      if (opts?.length === 1) return opts[0].kind === 'pair' ? t.civilising.swap(t.civilising.parts.find((p) => p.type === 'URBANISE')!, opts[0].part) : t.civilising.add(opts[0].part)
    }
    const s = t.g.step
    if (t.myTurn && s.kind === 'setup' && s.stage === 'capital' && t.selected === a) return t.act({ type: 'SETUP_CAPITAL', area: a })
    if (t.myTurn && s.kind === 'setup' && s.stage === 'forts' && t.selected === a) return t.act({ type: 'BUILD_FORT', area: a })
    if (t.myTurn && s.kind === 'conflicts' && !s.conflict && s.areas.includes(a)) return t.act({ type: 'RESOLVE_CONFLICT', area: a })
    // Building: a click on an area the build offers adds it to the picks, drops it, or replaces picks that can build nothing more (../buildOptions.ts toggleBuildPick) — like the Orders' area buttons (./Orders.tsx BuildPicker;
    // Lior, 19 Dec 2026: choose build areas on the map too). An area with nothing at all left can't be picked there either.
    const offered = b?.areas.find((x) => x.id === a)
    if (b && offered) {
      const ids = t.buildPicks.length ? t.buildPicks : t.selected && b.areas.some((x) => x.id === t.selected) ? [t.selected] : []
      const on = ids.includes(a)
      if (on || offered.choices.length || offered.unavailable.length) {
        const picks = toggleBuildPick(b.areas, ids, a)
        const next = on ? (picks[picks.length - 1] ?? null) : a
        t.setBuildPicks(picks)
        t.setSelected(next)
        onAreaPick?.(next)
        return
      }
    }
    // Anything else selects the area (a second click clears it); the build picks stay.
    const next = a === t.selected && t.buildPicks.length <= 1 ? null : a
    t.setSelected(next)
    onAreaPick?.(next)
  }
  // Whatever the click did, the area clicked is the one the Area panel shows (after `press`, which may select another when it drops this one).
  const onSelect = useLatest((a: AreaId) => {
    press(a)
    t.setLastArea(a)
  })
  // On a phone only a long press is a hover (it shows the area's details over the screen, ./PanelPreview.tsx): a tap counts as the mouse entering
  // the area too and nothing says it left, which kept every long press's popup in the panel shut.
  const peekArea = usePeekArea()
  const onHold = useLatest((a: AreaId | null) => {
    if (a && touchPlacementNow()) peekArea(a)
  })
  return (
    <div className="flex h-full w-full flex-col">
      <div
        ref={stage}
        className="relative min-h-0 w-full flex-1 overflow-hidden bg-sky-950"
        onMouseMove={(e) => (pointer.current = { x: e.clientX, y: e.clientY })}
        onMouseLeave={() => setHover(null)}
      >
        <MapInView
          view={mapView}
          contents={t.mode === 'contents'}
          fill
          noZoomButtons
          map={(past ?? t).g.map}
          game={past?.view ?? t.view}
          me={t.me}
          layers={layers}
          openStacks={api.layout.openStacks}
          political={t.mode === 'political' || t.mode === 'history'}
          tint={values?.tint ?? zones?.tint ?? tint}
          muted={t.mode === 'religion' || t.mode === 'zones' || values !== null}
          tintNames={values ? values.names : (zones?.names ?? tintNames)}
          figures={values?.figures}
          fronts={values?.fronts}
          outlined={t.mode !== 'political' && t.mode !== 'history' && t.mode !== 'contents'}
          shade={shade}
          highlight={highlight}
          mergeHighlight={mergeHighlight}
          picked={picked}
          destination={looking ? undefined : (t.moving?.target ?? undefined)}
          rings={rings}
          dimmed={dimmed}
          dimOthers={!looking && t.lit !== null}
          badges={badges}
          focus={glide.areas}
          focusKey={glide.key}
          reach={history.reach}
          arrows={arrows}
          onArrowClick={t.moving && !looking ? onArrowClick : undefined}
          onArrowDrop={t.moving && !looking ? onArrowDrop : undefined}
          selected={recap.on ? recap.area : history.on ? history.area : t.moving ? (t.moving.target ?? t.moving.origin) : t.selected}
          onSelect={onSelect}
          onHover={compact ? onHold : setHover}
        />
        <div className={`pointer-events-none absolute top-2 left-2 z-20 flex flex-col gap-2 max-w-[calc(100%-1rem)]`}>
          <MapModeBar t={t} api={api} history={Boolean(platform?.pastStates)} compact={compact} />
          {t.mode === 'religion' && <ReligionKey t={drawn} compact={compact} />}
          {t.mode === 'zones' && <ZoneKey t={t} compact={compact} />}
          {values && t.mode === 'battles' && <BattleKey t={drawn} map={values} of={battlesOf} setOf={setBattlesOf} compact={compact} />}
          {values && t.mode !== 'battles' && <ValueKey key={t.mode} t={drawn} map={values} compact={compact} />}
          {platform?.reviewBanner && <div className="pointer-events-auto">{platform.reviewBanner}</div>}
          {platform?.notices && <div className="pointer-events-auto max-w-xl">{platform.notices}</div>}
        </div>
        {/* A phone has no hover: a tap shows the area in the sheet, a long press over the whole screen (MobileTable). */}
        {hover && (
          <PointerTooltip stage={stage} start={pointer.current}>
            <HoverCard t={past ?? t} area={hover} />
          </PointerTooltip>
        )}
        {!hover && <PeekTips t={t} />}
        {!compact && <AreaSearch t={t} choosable={marks.choosable} badges={marks.badges} onPick={onSelect} />}
        {/* A phone's button is beside the panel's, while that is shut (MobileTable). */}
        {!compact && (
          <div className="pointer-events-none absolute bottom-3 left-3 z-20 flex gap-2">
            <RecapButton recap={recap} />
            {!recap.on && !history.on && <BestMoveButton t={t} platform={platform} />}
          </div>
        )}
        {/* What is being decided now would cover the map as it was: back with the present. */}
        {!recap.on && !live.covers && <CombatBoard t={t} question={<CardQuestion t={t} />} />}
        {!recap.on && !live.covers && <TradeTable t={t} />}
        <FloatingPanels api={api} render={render} />
        {!recap.on && <HarvestOverlay t={t} />}
      </div>
      {/* A phone's is under the whole map, out of the corner button's way (MobileTable). */}
      {history.on && !compact && <HistoryTimeline h={history} />}
      {!compact && <RecapPanel t={t} recap={recap} platform={platform} options={<WatchSwitch setting={live.setting} />} />}
      {!compact && <LivePanel t={t} recap={recap} live={live} />}
    </div>
  )
}

/** A dock that holds panels, or nothing. */
function hasDock(api: TableLayoutApi, dock: 'left' | 'right' | 'bottom'): boolean {
  return panelsIn(api.layout, dock).length > 0
}

const NO_COMPUTERS: string[] = []
/** The panels of a room without a computer player leave out its Goals. */
const WITHOUT_COMPUTERS: readonly PanelId[] = ['goals']

export function MapTable(props: Props) {
  const watch = useWatchSetting(props.platform, props.myPlayerId)
  const t = useTable(props, watch.on)
  const computers = props.platform?.computerPlayers ?? NO_COMPUTERS
  const api = useTableLayout(GAME_TYPE, computers.length ? undefined : WITHOUT_COMPUTERS)
  // Every request to Claude goes out with the table's settings for its step (chronicleClaude.ts).
  const askClaude = useTableClaude(t.state, props.platform?.askClaude ?? null)
  const platform = props.platform && { ...props.platform, askClaude }
  useAutoChapter(t.state, t.me, askClaude, platform?.chatLines ?? null)
  const history = useWorldHistory(t, platform)
  const recap = useRecap(t, platform, history)
  const live = useLive(t, platform, recap, history.on, watch)
  const render = usePanelRenderer(t, platform, history, recap)
  // Right after a Harvest the Orders keep one line; its details are the Harvest panel's (./HarvestReport.tsx): a • on its tab, and a docked one comes to the front once.
  const harvestNew = harvestJustHappened(t)?.seq ?? null
  const badges = { chat: platform?.chatUnread ?? 0, harvest: harvestNew !== null ? 1 : 0, events: playsThisTurn(t.g) }
  const harvestShown = useRef<number | null>(null)
  const harvestDock = api.layout.dock.harvest
  const showTab = api.showTab
  useEffect(() => {
    if (harvestNew === null || harvestShown.current === harvestNew) return
    harvestShown.current = harvestNew
    if (harvestDock !== 'float') showTab(harvestDock, 'harvest')
  }, [harvestNew, harvestDock, showTab])
  const [narrow, setNarrow] = useState(() => typeof window !== 'undefined' && window.innerWidth < 900)
  useEffect(() => {
    const on = () => setNarrow(window.innerWidth < 900)
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [])
  const left = usePanelRef()
  const [leftCollapsed, setLeftCollapsed] = useState(false)
  // An empire's history asked for (./historyLink.tsx): its panel comes to the front of its dock, which unfolds.
  const { historyAsk } = t
  const historyDock = api.layout.dock.past
  useEffect(() => {
    if (!historyAsk || historyDock === 'float') return
    showTab(historyDock, 'past')
    if (historyDock === 'left' && left.current?.isCollapsed()) left.current.expand()
  }, [historyAsk]) // eslint-disable-line react-hooks/exhaustive-deps
  // The empires followed are in the page's address, to copy or come back to; what the address says is left alone until one has been.
  const followed = history.following?.ids ?? null
  const followedTurn = history.following?.stop?.turn ?? null
  const inAddress = useRef(false)
  useEffect(() => {
    if (followed ? followedTurn === null : !inAddress.current) return
    inAddress.current = followed !== null
    window.history.replaceState(window.history.state, '', addressOf(window.location.href, t.g, followed ? { empires: followed, turn: followedTurn! } : null))
  }, [followed?.join('|'), followedTurn]) // eslint-disable-line react-hooks/exhaustive-deps
  if (narrow)
    return (
      <PanelPreviewProvider render={panelPreview(t, render, true, recap.past ?? history.past ?? t)}>
        <MobileTable t={t} history={history} recap={recap} live={live} api={api} platform={platform} render={render} />
      </PanelPreviewProvider>
    )
  const sizes = PRESET_SIZES[api.layout.preset]
  // M / the top bar's $ button: the Treasury floats over the map, and goes back to its preset's dock (./Treasury.tsx).
  const treasuryFloats = api.layout.dock.treasury === 'float'
  const treasuryHome = PRESETS[api.layout.preset].dock.treasury
  const treasury = { open: treasuryFloats, toggle: () => api.move('treasury', treasuryFloats ? (treasuryHome === 'float' ? 'left' : treasuryHome) : 'float') }
  const showLeft = hasDock(api, 'left')
  const showRight = hasDock(api, 'right')
  const showBottom = hasDock(api, 'bottom')
  // v2: sized for the tabs on the left (./layout.ts).
  const key = `v2:${api.layout.preset}:${showLeft ? 'L' : ''}${showRight ? 'R' : ''}`
  const bottomKey = `${api.layout.preset}:bottom`
  return (
    <PanelPreviewProvider render={panelPreview(t, render, false, recap.past ?? history.past ?? t)}>
      <div className="flex h-full min-h-0 flex-col">
        <TopBar t={t} platform={platform} treasury={treasury} />
        <Group key={`${key}:${api.generation}`} orientation="horizontal" id="seven-ages-table" defaultLayout={savedSizes(GAME_TYPE, key)} onLayoutChanged={(l) => saveSizes(GAME_TYPE, key, l)} className="min-h-0 flex-1">
          {showLeft && (
            <>
              <Panel id="left" panelRef={left} defaultSize={String(sizes.left)} minSize="12" collapsible collapsedSize="40px" onResize={(size) => setLeftCollapsed(size.inPixels < 60)} className="bg-neutral-950">
                {leftCollapsed ? (
                  <div className="flex h-full min-h-0 flex-col">
                    <div className="min-h-0 flex-1">
                      <EmpireChips t={t} onOpen={() => left.current?.expand()} />
                    </div>
                    {/* The folded dock's other panels: one click unfolds it on that tab. */}
                    <div className="flex shrink-0 flex-col items-center gap-1 border-t border-neutral-800 py-1.5">
                      {panelsIn(api.layout, 'left')
                        .filter((id) => id !== headOf(api.layout, 'left'))
                        .map((id) => (
                          <StripButton
                            key={id}
                            id={id}
                            badge={badges[id as keyof typeof badges]}
                            open={() => {
                              api.showTab('left', id)
                              left.current?.expand()
                            }}
                          />
                        ))}
                    </div>
                  </div>
                ) : (
                  <div className="flex h-full min-h-0 flex-col">
                    <div className="flex items-center justify-end border-b border-neutral-800 px-1">
                      <button type="button" className="px-1 text-xs text-neutral-500 hover:text-neutral-200" onClick={() => left.current?.collapse()} title="Fold the dock">
                        ◂
                      </button>
                    </div>
                    <div className="min-h-0 flex-1">
                      <DockContent dock="left" api={api} render={render} badges={badges} gameType={GAME_TYPE} />
                    </div>
                  </div>
                )}
              </Panel>
              <Separator className="w-1 bg-neutral-800 transition-colors hover:bg-amber-600" />
            </>
          )}
          <Panel id="centre" minSize="30">
            {showBottom ? (
              <Group key={`${bottomKey}:${api.generation}`} orientation="vertical" id="seven-ages-centre" defaultLayout={savedSizes(GAME_TYPE, bottomKey)} onLayoutChanged={(l) => saveSizes(GAME_TYPE, bottomKey, l)}>
                <Panel id="map" minSize="30">
                  <MapStage t={t} history={history} recap={recap} live={live} api={api} platform={platform} render={render} focus={t.focus} />
                </Panel>
                <Separator className="h-1 bg-neutral-800 transition-colors hover:bg-amber-600" />
                <Panel id="bottom" defaultSize={String(sizes.bottom)} minSize="10" collapsible collapsedSize="0" className="bg-neutral-950">
                  <DockContent dock="bottom" api={api} render={render} badges={badges} gameType={GAME_TYPE} />
                </Panel>
              </Group>
            ) : (
              <MapStage t={t} history={history} recap={recap} live={live} api={api} platform={platform} render={render} focus={t.focus} />
            )}
          </Panel>
          {showRight && (
            <>
              <Separator className="w-1 bg-neutral-800 transition-colors hover:bg-amber-600" />
              <Panel id="right" defaultSize={String(sizes.right)} minSize="16" collapsible collapsedSize="0" className="bg-neutral-950">
                <div className="flex h-full min-h-0 flex-col">
                  <div className="min-h-0 flex-1">
                    <DockContent dock="right" api={api} render={render} badges={badges} gameType={GAME_TYPE} />
                  </div>
                  <div className="shrink-0 border-t border-neutral-800 px-2 py-1">
                    <LayoutBar api={api} />
                  </div>
                </div>
              </Panel>
            </>
          )}
        </Group>
        {!showRight && (
          <div className="shrink-0 border-t border-neutral-800 bg-neutral-950 px-2 py-1">
            <LayoutBar api={api} />
          </div>
        )}
        {panelsIn(api.layout, 'popout').length > 0 && <PopoutWindow api={api} render={render} badges={badges} title={`${platform?.title ?? '7 Ages'} — second screen`} />}
      </div>
    </PanelPreviewProvider>
  )
}

// ------------------------------------------------------------------ mobile

type SheetTab = { id: string; label: string; badge?: number; render: () => ReactNode }

/**
 * Under 900px: the top bar and the map filling the rest of the screen, with a
 * panel at the bottom that shows only when asked for (Lior, 13 Dec 2026, after
 * side drawers and then a sheet opened from handles on both edges):
 *  - a tap on an area shows it in the panel — the area card a desktop shows
 *    on hover (./HoverCard.tsx), since a phone has no hover; there are no
 *    ring menus on the map: an area opened for a manoeuvre opens the Orders
 *    on its choices instead, and one picked to build in the Orders on its
 *    builds (more areas can be picked there, ./Orders.tsx BuildPicker);
 *  - otherwise the panel is one row of tabs with the Orders in the middle
 *    (Lior, 13 Dec 2026: "unify the left and right button panes"). Rightwards
 *    the turn: the Plan (what is planned and the button that sends it, drawn
 *    there from the Orders: ./PlanDock.tsx PlanDockTarget), the Hand, Rate
 *    empires (the stance window, ./Stances.tsx; it comes up by itself after an
 *    empire's last move) and Thoughts (the turn note, ./TurnNote.tsx).
 *    Leftwards the game, nearest first: the Empires (your own unfolded), the
 *    Progress track (./ProgressTrack.tsx; Lior, 25 Dec 2026), the Area tapped last (./AreaPanel.tsx; it stays while the Orders are open), the
 *    Harvest (./HarvestReport.tsx; marked 1 right after one), the Events
 *    (./EventsPanel.tsx; marked with the cards played this turn), the Empire history (./EmpireHistory.tsx), the Money (./Treasury.tsx), the Log
 *    (with Chat) and the Chronicle. The Combat tab is the nearest of them
 *    (Lior, 17 Dec 2026: "on mobile, the combat panel doesn't exist" — it was
 *    inside the Log): marked while a battle is being fought, it opens the
 *    battle board and the result of any recent battle again.
 *    While actions are chosen (placing or drafting markers; Lior, 20 Dec
 *    2026) the row is trimmed: no Plan tab (the markers and their Lock in
 *    button are all in the Orders), the Empires right left of the Orders
 *    (Combat moves out past the Events), and no Harvest tab: the Harvest is
 *    laid over the whole map instead (HarvestOnMap), ✕ or a press anywhere in
 *    the Orders folding it away.
 *  - the one small button, at the bottom left (Lior, 13 Dec 2026), opens it
 *    on the Orders (on the Hand when the step asks for a card) and shuts it;
 *    above it is a Battle button while a battle is being fought with its board
 *    minimised, and beside it, only while the panel is shut (Lior, 27 Dec 2026),
 *    "What happened" (./Recap.tsx);
 *  - the plan's send button is mirrored small at the foot of the tab column (Lior,
 *    25 Dec 2026: "smaller and only on the panel header side"), or, with the tabs
 *    shut, on a slim bar under the map on that side, off the map. While an
 *    empire's last move waits on the Rate empires tab, it sends the ratings
 *    and that move.
 * When the turn passes to the next player at a shared device, or comes to you
 * in an online game, the panel opens on the Orders by itself (useHandover),
 * and so it does when another of your own empires comes up to act.
 * It does so too when a Manoeuvre's moves are sent and disorder can still be
 * removed, for the question about it (./useDisorderAsk.ts).
 * A sideways swipe on the panel's content moves to the next or previous tab,
 * which slides in beside the one on show under the finger (usePager).
 * The phone is held in the left hand (Lior, 25 Dec 2026: "assume left thumb
 * control"), so the main button of a row is the first from the left. The Orders
 * still start at the panel's top, however short.
 * A long press on a tab shows its panel over the whole screen (./PanelPreview.tsx; Lior, 26 Dec 2026), and one on an area of the map
 * that area's details, without selecting it or turning from the tab on show.
 * The tabs run down the panel's left side, under ▴ and ✕ (Lior, 25 Dec 2026;
 * they were a row along its top): more of them show at once, in reach of that
 * thumb, and the content starts at the panel's top. The column scrolls on
 * its own, apart from the content, so a far tab is a flick and a tap away; it is
 * scrolled to the tab on show when that changes. "Switch side", after the last
 * tab, moves the column to the panel's other side; the choice is kept in this
 * browser (Lior, 25 Dec 2026). The map's views, modes and layers fold into one button at the top
 * left (MapModeBar), and the map has no zoom buttons: two fingers zoom.
 *
 * The map shrinks above the panel, so it stays in view and can be played while
 * the Orders are open; the panel's content
 * scrolls, and ▴ raises it from about a third of the screen (Lior, 25 Dec 2026:
 * "make the panel lower by default"; it was half) to most of it. Every tab
 * stays mounted while shut (only hidden), so a plan being made in the Orders
 * keeps its state. The button that sends the plan is mirrored
 * while the Plan tab doesn't show (useSubmitMirror), so a manoeuvre can be
 * planned on the whole map and sent without opening them.
 */
function MobileTable({ t, history, recap, live, api, platform, render }: { live: Live; history: History; recap: Recap; t: Table & { focus: number | null; setFocus: (id: number | null) => void }; api: TableLayoutApi; platform?: PlatformSlots; render: RenderPanel }) {
  // What the panel shows: an area, the tabs, or nothing.
  // A turn being played again on the side (./BestMove.tsx) begins with its Orders.
  const [open, setOpen] = useState<'tabs' | 'area' | null>(platform?.replay ? 'tabs' : null)
  const [area, setArea] = useState<AreaId | null>(null)
  const [current, setCurrent] = useState('orders')
  // Your empires' notes over the tabs (./AheadNote.tsx EmpireNotes), opened by the pencil; any turn to a tab puts them away.
  // Held with the tab they were opened over, so a tab brought up by the game (or a swipe) shows.
  const [notesOver, setNotesOver] = useState<string | null>(null)
  const notes = open === 'tabs' && notesOver === current
  const tabColumn = useRef<HTMLDivElement>(null)
  const [tall, setTall] = useState(false)
  const [tabsSide, setTabsSide] = useState(readTabsSide)
  const switchSide = () => {
    const side = tabsSide === 'right' ? 'left' : 'right'
    setTabsSide(side)
    try {
      localStorage.setItem(TABS_SIDE_KEY, side)
    } catch {
      // Not remembered, then.
    }
  }
  // The Plan tab: the Orders' plan dock is drawn into it (./PlanDock.tsx PlanDockTarget), and its send button mirrored in the tab column.
  const [planTarget, setPlanTarget] = useState<HTMLDivElement | null>(null)
  const submit = useSubmitMirror(planTarget)
  // No ring menus on the map on a phone (MapStage): an area opened for a manoeuvre brings the Orders up with its choices; one picked to build in, its builds.
  const movingFrom = t.moving?.origin ?? (t.moving?.origins.join('|') || null)
  const buildArea = t.building && t.selected && t.building.areas.some((a) => a.id === t.selected && (a.choices.length || a.unavailable.length)) ? t.selected : null
  // An area picked to build in brings the Orders up on its builds (./Orders.tsx BuildPicker), where more areas can be picked
  // (Lior, 17 Dec 2026: one build panel, the Orders, rather than a Build tab of its own).
  useEffect(() => {
    if (!movingFrom && !buildArea) return
    setNotesOver(null)
    setCurrent('orders')
    setOpen('tabs')
  }, [movingFrom, buildArea])
  // The battle board (or a battle's result) coming up closes the panel, so the board has the screen (Lior, 13 Dec 2026).
  const conflict = t.g.step.kind === 'conflicts' ? t.g.step.conflict : null
  // Whether the board (or a result) is over the map now; if not, a button brings a battle's board back.
  const boardUp = t.battleResult !== null || (conflict !== null && t.combatOpen)
  const combatKey = t.battleResult !== null ? `result:${t.battleResult}` : conflict && t.combatOpen ? `${conflict.area}:${conflict.round}:${conflict.sub}` : null
  useEffect(() => {
    if (combatKey) setOpen(null)
  }, [combatKey])
  // The turn passing on to whoever holds the device opens the Orders (Lior, 24 Dec 2026), and so does the next of their empires coming up to act (Lior, 31 Dec 2026). Under a battle board they are only
  // put on show, for when the panel is opened; a battle's result and the computers' moves being shown (./Live.tsx) are waited out; and the History map is left to whoever is in it.
  const [handover, handoverDone] = useHandover(t)
  const resultUp = t.battleResult !== null
  useEffect(() => {
    if (!handover || resultUp || live.covers) return
    handoverDone()
    setNotesOver(null)
    setCurrent('orders')
    if (!boardUp && !history.on && !recap.on) setOpen('tabs')
  }, [handover, handoverDone, resultUp, boardUp, history.on, recap.on, live.covers])
  // "What happened" takes the panel's place, wherever it was opened from.
  useEffect(() => {
    if (recap.on) setOpen(null)
  }, [recap.on])
  // An empire's last move, held for its stances, brings the Rate empires tab up, again on each press of the move while it waits: from another tab the press did nothing (Lior, 25 Dec 2026).
  const { holder, opened } = t.stances
  useEffect(() => {
    if (!holder) return
    setCurrent('stances')
    setOpen('tabs')
  }, [holder, opened])
  // Moves sent with disorder still to remove, or the movement about to end with it: the question is in the Orders (./useDisorderAsk.ts).
  const { open: disorderOpen, asked: disorderAsked } = t.disorderAsk
  useEffect(() => {
    if (!disorderOpen) return
    setNotesOver(null)
    setCurrent('orders')
    setOpen('tabs')
  }, [disorderOpen, disorderAsked])
  // An empire's history asked for (./historyLink.tsx).
  const { historyAsk } = t
  useEffect(() => {
    if (!historyAsk) return
    setNotesOver(null)
    setCurrent('past')
    setOpen('tabs')
  }, [historyAsk])
  const areaHolder = area ? (recap.past ?? history.past ?? t).g.areas[area]?.heldBy : null
  const chatUnread = platform?.chatUnread ?? 0
  const handAsked = handPickMode(t) !== null
  // A long press shows what a hover would (../longPress.tsx).
  const root = useRef<HTMLDivElement>(null)
  const pressTip = useLongPressHover(root)
  // Choosing actions (placing or drafting markers; Lior, 20 Dec 2026): no Plan tab (the markers and their Lock in button are all in the Orders),
  // and the Harvest laid over the map (HarvestOnMap) rather than in a tab.
  const choosing = t.g.step.kind === 'markers' || t.g.step.kind === 'draft'
  // The Harvest folded away, by its ✕ or by a press anywhere in the Orders (Lior, 31 Dec 2026).
  const harvestSeq = choosing ? (harvestEvents(t.g).at(-1)?.seq ?? null) : null
  const [harvestFolded, setHarvestFolded] = useState<number | null>(null)
  const harvestTab: SheetTab = { id: 'harvest', label: 'Harvest', badge: harvestJustHappened(t) ? 1 : 0, render: () => <HarvestPanel t={t} /> }
  // The game above the Orders, nearest last; the turn below them. The Empires are right before the Orders at every step (Lior, 23 Dec 2026), the Progress next to them (Lior, 25 Dec 2026).
  const all: (SheetTab | false)[] = [
    { id: 'chronicle', label: 'Chronicle', render: () => render('chronicle') },
    { id: 'log', label: 'Log', badge: chatUnread, render: () => <LogTabs render={render} chatUnread={chatUnread} /> },
    { id: 'treasury', label: 'Money', render: () => <TreasuryPanel t={t} compact /> },
    { id: 'religions', label: 'Religions', render: () => <ReligionsPanel t={t} /> },
    // Governments, religions and artefacts to look up (Lior, 26 Dec 2026).
    { id: 'reference', label: 'Reference', render: () => <ReferencePanel t={t} /> },
    { id: 'past', label: 'Empire history', render: () => render('past') },
    // What the computer players make of their goals (Lior, 27 Dec 2026).
    Boolean(platform?.computerPlayers?.length) && { id: 'goals', label: 'Goals', render: () => render('goals') },
    !choosing && harvestTab,
    { id: 'combat', label: 'Combat', badge: conflict ? 1 : 0, render: () => render('combat') },
    { id: 'events', label: 'Events', badge: playsThisTurn(t.g), render: () => <EventsPanel t={t} /> },
    // The area tapped last: while the Orders are open a tap is part of the plan and shows no sheet, so its details are a tab away.
    { id: 'area', label: 'Area', render: () => render('area') },
    { id: 'progress', label: 'Progress', render: () => <div className="pr-9"><ProgressTrack t={t} /></div> },
    { id: 'empires', label: 'Empires', render: () => <EmpiresPanel t={t} compact /> },
    {
      id: 'orders',
      label: 'Orders',
      render: () => (
        <PlanDockTarget.Provider value={planTarget}>
          <PhoneOrders.Provider value>
            <Orders t={t} />
          </PhoneOrders.Provider>
        </PlanDockTarget.Provider>
      ),
    },
    !choosing && {
      id: 'plan',
      label: 'Plan',
      render: () => (
        <div className="flex h-full min-h-0 flex-col">
          <div ref={setPlanTarget} className="peer flex min-h-0 flex-1 flex-col gap-2 [&>section]:max-h-none [&>section]:flex-1" />
          <p className="hidden text-neutral-500 peer-empty:block">Nothing to plan now.</p>
        </div>
      ),
    },
    // The hand right after the plan (Lior, 17 Dec 2026).
    { id: 'hand', label: 'Hand', render: () => (t.me ? <HandTray t={t} focus={t.focus} setFocus={t.setFocus} under={t.g.step.kind === 'startEmpire' ? (card) => <StartPanel t={t} card={card} inHand /> : undefined} /> : render('cards')) },
    {
      id: 'stances',
      label: 'Rate empires',
      render: () =>
        t.stances.holder ? (
          <StanceWindow stances={t.stances} empireName={t.empireName} counterSet={(id) => t.g.empires[id]?.counterSet ?? ''} isMine={(id) => Boolean(t.me) && t.g.empires[id]?.owner === t.me} submitting={t.submitting} />
        ) : t.stances.canRate ? (
          <div className="flex flex-col items-start gap-2">
            <button type="button" className="rounded border border-neutral-600 px-3 py-1.5 text-neutral-200" onClick={t.stances.rate}>
              ⚖ Rate empires
            </button>
          </div>
        ) : (
          <p className="text-neutral-500">None of your empires is acting now.</p>
        ),
    },
    {
      id: 'thoughts',
      label: 'Thoughts',
      render: () => (t.me && t.state.status === 'active' ? <TurnNoteBox note={t.turnNote} submitting={t.submitting} myTurn={t.myTurn} expanded /> : <p className="text-neutral-500">No note to write now.</p>),
    },
  ]
  const tabs = all.filter((x): x is SheetTab => x !== false)
  const at = tabs.findIndex((x) => x.id === current)
  // A tab gone with the step (the Plan, the Harvest while choosing actions): back to the Orders.
  useEffect(() => {
    if (at < 0) setCurrent('orders')
  }, [at])
  // The tab on show stays in view, in the middle of the tab column.
  useEffect(() => {
    const column = tabColumn.current
    const tab = column?.querySelector<HTMLElement>('[aria-selected="true"]')
    if (column && tab) column.scrollTop = tab.offsetTop - (column.clientHeight - tab.offsetHeight) / 2
  }, [current, open])
  const track = useRef<HTMLDivElement>(null)
  const pager = usePager(track, current, tabs[at - 1]?.id, at < 0 ? undefined : tabs[at + 1]?.id, setCurrent)
  // Turning a tab or opening the panel changes only what this component holds itself, so what the map and the tabs draw is kept: every tab is mounted,
  // and drawing them all again on a turn made swiping choppy (Lior, 25 Dec 2026). `t` and the rest are new whenever anything they show changed.
  const contents = useMemo(() => new Map(tabs.map((x) => [x.id, x.render()])), [t, history, recap, api, platform, render, planTarget]) // eslint-disable-line react-hooks/exhaustive-deps
  /** The corner button: open the tabs on the Orders (the Hand while the step asks for a card), or close them. */
  const press = (start: string) => {
    setNotesOver(null)
    if (open === 'tabs') return setOpen(null)
    setCurrent(start)
    setOpen('tabs')
  }
  // The corner button is lit when the Orders wait for you; not in a battle, whose decisions are all on its board.
  const ordersAsk = (t.myTurn && !(conflict && t.combatOpen && !resultUp)) || handAsked
  const planStart = handAsked ? 'hand' : 'orders'
  const turnTabs = ['orders', 'plan', 'hand', 'stances', 'thoughts']
  const onTurn = open === 'tabs' && turnTabs.includes(current)
  // A tap that selects an area shows it (unless the plan is open: the tap is part of it); clearing the selection closes it.
  const onAreaPick = (a: AreaId | null) => {
    if (a && !history.on && !recap.on && t.building?.areas.some((x) => x.id === a && (x.choices.length || x.unavailable.length))) {
      setNotesOver(null)
      setCurrent('orders')
      setOpen('tabs')
    } else if (a) {
      setArea(a)
      if (!onTurn && !(open === 'tabs' && current === 'area')) setOpen('area')
    } else if (open === 'area') setOpen(null)
  }
  const pickArea = useLatest(onAreaPick)
  const map = useMemo(
    () => (
      <>
        <MapStage t={t} history={history} recap={recap} live={live} api={api} platform={platform} render={render} focus={t.focus} compact onAreaPick={pickArea} />
        {choosing && !history.on && !recap.on && <HarvestOnMap t={t} last={harvestSeq} folded={harvestFolded} setFolded={setHarvestFolded} />}
      </>
    ),
    [t, history, recap, live, api, platform, render, choosing, pickArea, harvestSeq, harvestFolded],
  )
  const topBar = useMemo(() => <TopBar t={t} platform={platform} />, [t, platform])
  const corner = (on: boolean, hot: boolean) => `relative flex h-11 w-11 items-center justify-center rounded-full border text-lg leading-none shadow-xl ${on ? 'border-amber-400 bg-amber-900 text-amber-100' : hot ? 'border-amber-300 bg-amber-700 text-white' : 'border-neutral-600 bg-neutral-900/90 text-neutral-200'}`
  // With the held move's ratings on show, the mirrored button sends them and the move: the plan's own button there would only ask for them again.
  const rating = t.stances.held && open === 'tabs' && current === 'stances'
  const send = rating ? { label: t.stances.changes ? 'Send ratings and your move' : 'Skip ratings, send your move', disabled: false, press: t.stances.submit } : submit
  const canNote = t.me !== null && t.state.status === 'active'
  const pencil = canNote && (
    <button
      type="button"
      onClick={() => {
        setOpen('tabs')
        setNotesOver(notes ? null : current)
      }}
      aria-label={notes ? 'Close the empire notes' : 'Empire notes'}
      aria-expanded={notes}
      className={`flex h-8 w-8 items-center justify-center rounded-full border ${notes ? 'border-amber-400 bg-amber-900 text-amber-100' : hasEmpireNote(t) ? 'border-amber-600 bg-neutral-900 text-amber-300' : 'border-neutral-700 bg-neutral-900 text-neutral-300'}`}
    >
      <PencilIcon className="h-4 w-4" />
    </button>
  )
  const showSend = send !== null && !(open === 'tabs' && current === 'plan') && !history.on && !recap.on
  return (
    <div ref={root} className="flex h-full min-h-0 flex-col select-none [-webkit-touch-callout:none] [&_input]:select-text [&_textarea]:select-text">
      {pressTip}
      {topBar}
      <div className="relative min-h-0 flex-1 overflow-hidden">
        {map}
        <div className="absolute bottom-3 left-3 z-30 flex flex-col items-start gap-2">
          {conflict && !boardUp && !recap.on && (
            <button type="button" onClick={() => t.setCombatOpen(true)} className="max-w-[60vw] truncate rounded-lg border border-rose-500 bg-rose-800 px-3 py-2 text-sm font-semibold text-white shadow-xl">
              Battle in {t.areaName(conflict.area)}
            </button>
          )}
          {(!recap.on || open === 'tabs') && (
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => press(planStart)} aria-label={open === 'tabs' ? 'Close the panel' : 'Open the orders (swipe right for the plan and the hand, left for the empires)'} aria-expanded={open === 'tabs'} className={corner(open === 'tabs', ordersAsk)}>
                <span aria-hidden>{PANEL_ICON.orders}</span>
                {ordersAsk && !onTurn ? <span className="absolute -top-0.5 -right-0.5 h-3 w-3 rounded-full bg-amber-300 ring-2 ring-neutral-900" /> : null}
                {chatUnread && !open ? <span className="absolute -top-1 -left-1 rounded-full bg-sky-600 px-1 text-[10px] font-semibold text-white">{chatUnread}</span> : null}
              </button>
              {!open && <RecapButton recap={recap} />}
              {!open && !recap.on && !history.on && <BestMoveButton t={t} platform={platform} compact />}
            </div>
          )}
        </div>
      </div>
      {/* The History map's timeline: a panel under the map too. The tabs take its place; an area of the past map shows under it, kept low so the map stays in view. */}
      {history.on && <HistoryTimeline h={history} compact hidden={open === 'tabs'} />}
      <RecapPanel t={t} recap={recap} platform={platform} compact hidden={open === 'tabs'} options={<WatchSwitch setting={live.setting} />} />
      <LivePanel t={t} recap={recap} live={live} compact hidden={open === 'tabs'} />
      <section hidden={!open} aria-label="Panel" className={`flex shrink-0 overflow-hidden ${open !== 'tabs' ? 'flex-col' : tabsSide === 'right' ? 'flex-row-reverse' : 'flex-row'} rounded-t-xl border-t border-neutral-700 bg-neutral-950 shadow-[0_-8px_20px_rgba(0,0,0,0.5)] ${open === 'area' ? (history.on || recap.on ? 'max-h-[24dvh]' : 'max-h-[36dvh]') : tall ? 'h-[80dvh]' : 'h-[36dvh]'}`}>
        {open === 'tabs' ? (
          <div className={`flex w-16 shrink-0 flex-col border-neutral-800 bg-neutral-900 ${tabsSide === 'right' ? 'border-l' : 'border-r'}`}>
            <div className="flex shrink-0 border-b border-neutral-800 text-sm text-neutral-400">
              <button type="button" className="flex-1 py-2" onClick={() => setTall(!tall)} aria-label={tall ? 'Lower the panel' : 'Raise the panel'}>
                {tall ? '▾' : '▴'}
              </button>
              <button type="button" className="flex-1 py-2" onClick={() => setOpen(null)} aria-label="Close the panel">
                ✕
              </button>
            </div>
            {/* The tab column scrolls on its own, so a far tab is a flick and a tap away (Lior, 13 Dec 2026). `relative`: the tabs' offsetTop is measured in it. */}
            <div ref={tabColumn} className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain [scrollbar-width:none]">
              <div role="tablist" aria-orientation="vertical" className="flex flex-col">
                {tabs.map((x) => (
                  <SheetTabButton key={x.id} tab={x} on={x.id === current} right={tabsSide === 'right'} turn={() => (setNotesOver(null), setCurrent(x.id))} />
                ))}
              </div>
              <button type="button" onClick={switchSide} aria-label={`Move the tabs to the ${tabsSide === 'right' ? 'left' : 'right'}`} className="flex w-full flex-col items-center gap-0.5 border-t border-neutral-800 px-1 py-2 text-[11px] leading-tight text-neutral-400">
                <SwapSidesIcon className="h-4 w-4" />
                Switch side
              </button>
            </div>
            {showSend && (
              <div role="group" aria-label="Send the plan" className="shrink-0 border-t border-neutral-800 px-0.5 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))]">
                <button type="button" disabled={send.disabled || t.submitting} onClick={send.press} title={send.label} className={`w-full rounded-md py-1.5 text-[10px] leading-tight ${SEND_BUTTON}`}>
                  <span className="line-clamp-3">↵ {send.label}</span>
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="flex shrink-0 items-center border-b border-neutral-800 pr-1">
            <div className="min-w-0 flex-1 px-2.5 py-2 text-xs text-neutral-400">Area</div>
            {pencil}
            <button type="button" className="shrink-0 px-2 py-2 text-sm text-neutral-400" onClick={() => setOpen(null)} aria-label="Close the panel">
              ✕
            </button>
          </div>
        )}
        {open === 'area' && area && (
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2">
            <AreaDetails t={recap.past ?? history.past ?? t} area={area} />
            {areaHolder && areaHolder !== 'kingdom' && (
              <HistoryButton t={t} empire={areaHolder} className="mt-2 rounded border border-neutral-700 px-2 py-1 text-xs text-neutral-300">
                {`History of the ${t.empireName(areaHolder)}`}
              </HistoryButton>
            )}
          </div>
        )}
        {/* Every tab stays mounted (a plan in the Orders, a chat draft); only the one on show is visible (and, during a swipe, the one beside it), it scrolls, and a sideways swipe turns to the next.
            The swipe is caught around all the tabs, not on the one on show: the Plan tab's dock is portalled from the Orders tab (./PlanDock.tsx),
            so React hands its touches to the Orders, never to the Plan tab; this wrapper holds both (Lior, 17 Dec 2026). */}
        <div hidden={open !== 'tabs'} className="relative min-h-0 min-w-0 flex-1">
          <div {...pager.handlers} className="absolute inset-0 overflow-clip">
            <div ref={track} className="absolute inset-0">
              {tabs.map((x) => {
                const side = x.id === current ? 0 : pager.beside?.id === x.id ? pager.beside.side : null
                return (
                  <div key={x.id} onClick={choosing && x.id === 'orders' ? () => setHarvestFolded(harvestSeq) : undefined} hidden={open !== 'tabs' || side === null} style={side ? { left: `${side * 100}%` } : undefined} className="absolute inset-y-0 left-0 w-full overflow-y-auto overscroll-contain p-2 text-xs [&_h3]:pr-9 [&_h3]:text-sm!">
                    {contents.get(x.id)}
                  </div>
                )
              })}
            </div>
          </div>
          {notes && <div className="absolute inset-0 overflow-y-auto overscroll-contain bg-neutral-950 p-2 text-xs"><EmpireNotes t={t} close={() => setNotesOver(null)} /></div>}
          {/* The pencil, always at the panel's top right, over whatever tab is on show: it takes no row (Lior, 25 Dec 2026). The headings leave it room. */}
          <div className="absolute top-1 right-1">{pencil}</div>
        </div>
      </section>
      {/* With the tabs shut there is no column to hold it: a small button on that side, on a slim bar of its own under the map. */}
      {showSend && open !== 'tabs' && (
        <div role="group" aria-label="Send the plan" className={`flex shrink-0 border-t border-neutral-800 bg-neutral-950 px-2 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] ${tabsSide === 'right' ? 'justify-end' : 'justify-start'}`}>
          <button type="button" disabled={send.disabled || t.submitting} onClick={send.press} title={send.label} className={`h-8 max-w-[70%] truncate rounded-md px-3 text-xs ${SEND_BUTTON}`}>
            ↵ {send.label}
          </button>
        </div>
      )}
    </div>
  )
}

const SEND_BUTTON = 'border border-amber-600 bg-amber-900/60 font-semibold text-amber-100 disabled:border-neutral-700 disabled:bg-neutral-900 disabled:text-neutral-500'

const TABS_SIDE_KEY = 'seven-ages:phoneTabsSide'

/** The side of the phone's panel its tabs are on: the left, in reach of the left thumb (Lior, 25 Dec 2026), unless this browser was told the right. */
function readTabsSide(): 'left' | 'right' {
  try {
    return localStorage.getItem(TABS_SIDE_KEY) === 'right' ? 'right' : 'left'
  } catch {
    return 'left'
  }
}

/**
 * A phone's Harvest while actions are chosen (Lior, 20 Dec 2026: "in mobile, the
 * Harvest panel should be laid on the map"): the Harvest panel over the whole map
 * space the panel below leaves, as wide as that panel, scrolling on its own. ✕
 * folds it to a small Harvest button that opens it again, and so does a press
 * anywhere in the Orders, where the actions are chosen (Lior, 31 Dec 2026); the
 * next Harvest opens it by itself. `last` is the last Harvest, `folded` the one
 * folded away.
 */
function HarvestOnMap({ t, last, folded, setFolded }: { t: Table; last: number | null; folded: number | null; setFolded: (seq: number | null) => void }) {
  if (last === null) return null
  if (folded === last) {
    return (
      <button type="button" onClick={() => setFolded(null)} aria-label="Show the Harvest" className="absolute top-2 right-2 z-20 flex items-center gap-1 rounded-lg border border-neutral-600 bg-neutral-900/90 px-2 py-1.5 text-xs text-neutral-200 shadow-xl">
        <HarvestIcon />
        Harvest
      </button>
    )
  }
  return (
    <section aria-label="Harvest on the map" className="absolute inset-0 z-30 flex flex-col border-b border-neutral-700 bg-neutral-950 text-xs">
      <div className="flex shrink-0 items-center gap-1 border-b border-neutral-800 px-2 py-1 text-neutral-300">
        <HarvestIcon />
        <span className="font-semibold">Harvest</span>
        <button type="button" className="ml-auto px-1.5 text-sm text-neutral-400" onClick={() => setFolded(last)} aria-label="Fold the Harvest away">
          ✕
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2 [&_h3]:text-sm!">
        <HarvestPanel t={t} />
      </div>
    </section>
  )
}

/** Sideways slack a swipe ignores: a tab a few pixels too wide (the Combat tab was, by 3) must still be swiped away. */
const SLACK = 12

/** Something inside `el` (up to `root`) that scrolls sideways itself: a swipe there scrolls it, not the tabs. */
function scrollsSideways(el: Element | null, root: Element): boolean {
  for (let x = el; x && x !== root; x = x.parentElement) {
    if (x.scrollWidth > x.clientWidth + SLACK) {
      const o = getComputedStyle(x).overflowX
      if (o === 'auto' || o === 'scroll') return true
    }
  }
  return false
}

/** How long a let-go tab takes to slide into place. */
const PAGE_MS = 220

/**
 * A sideways swipe between tabs: the tab on show follows the finger with the next
 * (left) or previous (right) one beside it, and past a third of the way, or on a
 * flick, letting go slides that one in; otherwise the tab slides back. At either
 * end the tab gives a little and springs back. A mostly vertical drag is left to
 * scroll the panel.
 *
 * The finger moves `track`, the element that holds the tabs, directly: a render
 * per finger move redrew every tab and made it choppy (Lior, 25 Dec 2026). React
 * renders only when a swipe starts (to show the tab beside: `beside`) and ends.
 */
function usePager(track: RefObject<HTMLDivElement | null>, current: string, prev: string | undefined, next: string | undefined, turn: (id: string) => void) {
  const start = useRef<{ x: number; y: number; axis: 'x' | 'y' | null; off: boolean; dx: number; trail: { x: number; at: number }[] } | null>(null)
  const [beside, setBeside] = useState<{ id: string; side: 1 | -1 } | null>(null)
  // A drag that starts sideways is the swipe's alone: without this the browser scrolls the tab up or down under it. A tab wider than the panel keeps its own sideways scroll.
  const claim = () => {
    for (const pane of track.current?.children ?? []) if (pane instanceof HTMLElement && !pane.hidden) pane.style.touchAction = pane.scrollWidth > pane.clientWidth + SLACK ? '' : 'pan-y'
  }
  useEffect(claim) // Cheap: one or two tabs show, and this renders only with the table or a turn of the tab.
  // A swipe let go: where the track is, to slide from there into place.
  const [glide, setGlide] = useState<{ from: number } | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const place = (px: number, transition = 'none') => {
    const el = track.current
    if (!el) return
    el.style.transition = transition
    el.style.transform = `translateX(${px}px)`
  }
  // Before the turned tab is painted: the track goes where that tab already was under the finger, then slides.
  useLayoutEffect(() => {
    const el = track.current
    if (!glide || !el) return
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (!still) {
      place(glide.from)
      void el.offsetWidth // The browser has to see the start for the slide to begin there.
      place(0, `transform ${PAGE_MS}ms cubic-bezier(0.2, 0.7, 0.3, 1)`)
    }
    timer.current = setTimeout(
      () => {
        // No transform at rest: it would hold the tabs' own fixed popups.
        el.style.transition = ''
        el.style.transform = ''
        setBeside(null)
      },
      still ? 0 : PAGE_MS + 30,
    )
    return () => clearTimeout(timer.current)
  }, [glide]) // eslint-disable-line react-hooks/exhaustive-deps
  const width = () => track.current?.clientWidth || 300
  const back = () => {
    const s = start.current
    start.current = null
    if (s?.axis === 'x') setGlide({ from: s.dx })
  }
  const handlers = {
    onTouchStart: (e: React.TouchEvent) => {
      if (e.touches.length !== 1) return back()
      claim()
      const p = e.touches[0]
      start.current = { x: p.clientX, y: p.clientY, axis: null, off: scrollsSideways(e.target as Element, e.currentTarget), dx: 0, trail: [] }
    },
    onTouchMove: (e: React.TouchEvent) => {
      const s = start.current
      if (!s || s.off) return
      const p = e.touches[0]
      if (!s.axis) {
        const mx = p.clientX - s.x
        const my = p.clientY - s.y
        if (Math.hypot(mx, my) <= 10) return
        s.axis = Math.abs(mx) > Math.abs(my) * 1.3 ? 'x' : 'y'
        // The tab moves from here on, so it doesn't jump by the distance it took to tell; a slide still going ends.
        if (s.axis === 'x') {
          s.x = p.clientX - Math.sign(mx)
          clearTimeout(timer.current)
        }
      }
      if (s.axis !== 'x') return
      const mx = p.clientX - s.x
      const side = mx < 0 ? 1 : -1
      const id = side > 0 ? next : prev
      const w = width()
      s.dx = id ? Math.max(-w, Math.min(w, mx)) : mx / 4
      const at = Date.now()
      s.trail = [...s.trail.filter((q) => at - q.at < 100), { x: p.clientX, at }]
      place(s.dx)
      if (id && (beside?.id !== id || beside.side !== side)) setBeside({ id, side })
    },
    onTouchEnd: (e: React.TouchEvent) => {
      const s = start.current
      if (!s || s.axis !== 'x') return (start.current = null)
      const side = s.dx < 0 ? 1 : -1
      const id = side > 0 ? next : prev
      // Pixels a millisecond over the last moments, towards the tab beside: a flick turns, and one the other way takes the swipe back.
      const from = s.trail[0]
      const x = e.changedTouches[0]?.clientX ?? from?.x ?? 0
      const speed = from ? (-side * (x - from.x)) / Math.max(16, Date.now() - from.at) : 0
      if (!id || !((speed > 0.3 && Math.abs(s.dx) > 30) || (speed > -0.3 && Math.abs(s.dx) > width() / 3))) return back()
      start.current = null
      turn(id)
      setBeside({ id: current, side: side > 0 ? -1 : 1 })
      setGlide({ from: s.dx + side * width() })
    },
    onTouchCancel: back,
  }
  return { beside, handlers }
}

/**
 * Who was last to act at this device, by game (`who` null: nobody here), and the last action of
 * theirs that came up. Kept outside the table, because the platform's "pass the device" screen takes the
 * table away between two players.
 */
const lastToAct = new Map<string, { who: string | null; action: string | null }>()

/**
 * Whether the turn has just come to the player at this device, or their next action has come up (an
 * empire to act with or to start, or the choice of which goes next) — not on opening the game — and how to say it was dealt with.
 */
function useHandover(t: Table): [boolean, () => void] {
  const [due, setDue] = useState(false)
  const game = t.state.gameId
  const { me, myTurn } = t
  const { step, turn } = t.g
  const mine = myTurn && 'player' in step && step.player === me
  const action = !mine ? null : step.kind === 'flip' ? `${turn}:flip ${step.action}` : 'marker' in step && step.marker ? `${turn}:${step.marker}` : null
  useEffect(() => {
    // Nobody's seat: the history is being reviewed, and the turn hasn't moved.
    if (!me) return
    const now = myTurn ? me : null
    const before = lastToAct.get(game)
    // A question put to them in between is no action of theirs: the one before goes on after it.
    lastToAct.set(game, { who: now, action: action ?? before?.action ?? null })
    if (!before) return
    if (before.who !== now) setDue(now !== null)
    else if (action && action !== before.action) setDue(true)
  }, [game, me, myTurn, action])
  const done = useCallback(() => setDue(false), [])
  return [due, done]
}

/** The Log tab of the sheet: the log and the chat. */
function LogTabs({ render, chatUnread }: { render: RenderPanel; chatUnread: number }) {
  const [tab, setTab] = useState<PanelId>('log')
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex shrink-0 gap-0.5 border-b border-neutral-800" role="tablist">
        {(['log', 'chat'] as const).map((id) => (
          <button key={id} type="button" role="tab" aria-selected={id === tab} onClick={() => setTab(id)} className={`rounded-t px-2 py-1 text-xs ${id === tab ? 'bg-neutral-800 text-amber-200' : 'text-neutral-400'}`}>
            {PANEL_TITLE[id]}
            {id === 'chat' && chatUnread ? <span className="ml-1 rounded-full bg-sky-600 px-1 text-[10px] font-semibold text-white">{chatUnread}</span> : null}
          </button>
        ))}
      </div>
      <div className="min-h-0 flex-1 overflow-auto pt-2">{render(tab)}</div>
    </div>
  )
}

/**
 * The Orders' send button (the one Enter presses, ../keyHints.tsx), mirrored:
 * its label, whether it is enabled, and a press that clicks the real one — so
 * the mirror can never send anything the Orders themselves would not.
 */
function useSubmitMirror(root: HTMLElement | null): { label: string; disabled: boolean; press: () => void } | null {
  const [seen, setSeen] = useState<{ label: string; disabled: boolean } | null>(null)
  useEffect(() => {
    if (!root) return setSeen(null)
    const read = () => {
      const el = sendButton(root)
      const next = el ? { label: (el.textContent ?? '').replace(/\s+/g, ' ').trim() || 'Send', disabled: el.disabled || el.getAttribute('aria-disabled') === 'true' } : null
      setSeen((x) => (x?.label === next?.label && x?.disabled === next?.disabled ? x : next))
    }
    read()
    const observer = new MutationObserver(read)
    observer.observe(root, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['disabled', 'aria-disabled', 'hidden'] })
    return () => observer.disconnect()
  }, [root])
  if (!seen || !root) return null
  return {
    ...seen,
    press: () => {
      const el = sendButton(root)
      if (el && !el.disabled) el.click()
    },
  }
}

/** The first send button in the Orders, skipping any folded away inside them (the drawer itself may be shut). */
function sendButton(root: HTMLElement): HTMLButtonElement | undefined {
  return [...root.querySelectorAll<HTMLButtonElement>('[data-key-submit] button, button[data-key-submit]')].find((b) => {
    const h = b.closest('[hidden]')
    return !h || !root.contains(h)
  })
}
