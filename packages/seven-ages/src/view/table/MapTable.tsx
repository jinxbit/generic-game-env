// The map table: 7 Ages' in-game screen on a desktop, filling the window
// (the game asks the platform for it with `layout: 'fullWindow'`, and gets
// the platform's menu, history, chat and log as `platform` slots).
//
//   ┌──────────────────────── top bar (TopBar.tsx) ────────────────────────┐
//   │ Empires │            the map, with its overlays           │ Orders   │
//   │─────────│  mode bar · layers · zoom · hover card │ (choices │
//   │ Log|…   │  battle board / trade table                     │  + plan) │
//   └─────────┴──────────── optional bottom dock ─────────────────┴──────────┘
//
// The docks are resizable and collapsible (react-resizable-panels) and every
// panel can move — to a dock, floating over the map, or popped out into a
// second window (./layout.ts, ./Panels.tsx). The map's mode (Terrain,
// Political, Range, Religion) and layers colour it for the question at hand;
// the step being played adds its own marks: pink outlines where you can act,
// "n left" badges while building, movement costs while moving, conflicts in red.
//
// Under 900px wide the map fills the screen under the top bar, and a panel at
// the bottom shows an area tapped, the game's information or the plan, from
// two small buttons in the map's bottom corners — MobileTable.

import type { GameViewProps, PlatformSlots } from '@game-platform/sdk/ui'
import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react'
import { Group, Panel, Separator, usePanelRef } from 'react-resizable-panels'
import { cardById } from '../../data/cards/index.ts'
import { retreatOptions, pendingRetreatSide } from '../../engine/conflict.ts'
import { placementLimit } from '../../engine/production.ts'
import { inRangeOfAreas, religionsOf, UNIT_TYPE } from '../../engine/query.ts'
import { startAge, startOptions } from '../../engine/start.ts'
import { contextFor, type GameState } from '../../rules.ts'
import type { AreaId, EmpireId, GameAction, GameData, GameOptions } from '../../types.ts'
import { MapSvg, unitColour } from '../Board.tsx'
import { GridMap } from '../grid/GridMap.tsx'
import { hasGrid } from '../grid/gridLayout.ts'
import { buildOptions, type BuildChoice } from '../buildOptions.ts'
import { useAutoChapter } from '../chronicle/autoChapter.ts'
import { useTableClaude } from '../chronicle/useTableClaude.ts'
import { ChroniclePanel } from '../ChroniclePanel.tsx'
import { CombatRounds, RecentBattles } from '../CombatLog.tsx'
import { ink, RELIGION_COLOUR, type Layers } from '../MapPieces.tsx'
import { UnitIcon } from '../unitIcons.tsx'
import { RadialUnits } from '../MovePanel.tsx'
import { useCivilisePlan } from './useCivilisePlan.ts'
import { Tooltip } from '../tooltip.tsx'
import { placeAt, placingAreas, placingNow, type Placing } from './leaderPlacing.ts'
import { optionText, urbaniseOptions } from './urbaniseOptions.ts'
import { useBuildPlan } from './useBuildPlan.ts'
import { useMovePlan } from '../useMovePlan.ts'
import { CombatBoard } from './CombatBoard.tsx'
import { makeQueries, type ActionBody, type MapMode, type Table } from './context.ts'
import { EmpireChips, EmpiresPanel, empireFocusAreas, focusEmpire } from './EmpiresPanel.tsx'
import { EmpireTipCard, type EmpirePeek } from './EmpireTip.tsx'
import { CardTipCard, type CardPeek } from './CardTip.tsx'
import { AmbitionTipCard, type AmbitionPeek } from './AmbitionTip.tsx'
import { HandTray, handPickMode } from './HandTray.tsx'
import { HarvestOverlay, HarvestPanel, harvestJustHappened } from './HarvestReport.tsx'
import { HoverCard } from './HoverCard.tsx'
import { headOf, PANEL_ICON, PANEL_TITLE, PRESET_SIZES, PRESETS, panelsIn, saveSizes, savedSizes, useTableLayout, type MapView, type PanelId, type Preset, type TableLayoutApi } from './layout.ts'
import { buildNow, Orders } from './Orders.tsx'
import { PlanDockTarget } from './PlanDock.tsx'
import { TurnNoteBox, useTurnNote } from './TurnNote.tsx'
import { StanceWindow, useStances } from './Stances.tsx'
import { TreasuryPanel } from './Treasury.tsx'
import { ProgressTrack } from './ProgressTrack.tsx'
import { DockContent, FloatingPanels, PopoutWindow, type RenderPanel } from './Panels.tsx'
import { TopBar } from './TopBar.tsx'
import { useKeyHints } from '../keyHints.tsx'
import { useLongPressHover } from '../longPress.tsx'
import { TradeTable } from './TradeTable.tsx'
import { WhyNotCard } from './WhyNot.tsx'

const GAME_TYPE = 'seven-ages'

type Props = GameViewProps<GameData, GameOptions, GameAction>

/** Everything the table's parts share, rebuilt each render (./context.ts). */
function useTable({ state: raw, players, myPlayerId, submitting, onAction, platform }: Props): Table & { focus: number | null; setFocus: (id: number | null) => void } {
  const state = raw as GameState
  const g = state.game
  const at = state.actionHistory.length
  const [selected, setSelected] = useState<AreaId | null>(null)
  const [mode, setMode] = useState<MapMode>('terrain')
  const [pick, setPick] = useState<{ at: number; ids: number[] }>({ at, ids: [] })
  const [converting, setConverting] = useState<{ at: number; on: boolean }>({ at, on: false })
  const [placing, setPlacing] = useState<{ at: number; p: Placing | null }>({ at, p: null })
  const [focus, setFocus] = useState<number | null>(null)
  const [areaFocus, setAreaFocus] = useState<{ areas: AreaId[]; n: number } | null>(null)
  const [markerFocus, setMarkerFocus] = useState<{ at: number; id: EmpireId | null }>({ at, id: null })
  const [flash, setFlash] = useState<AreaId[]>([])
  useEffect(() => {
    if (!flash.length) return
    const id = setTimeout(() => setFlash([]), 1600)
    return () => clearTimeout(id)
  }, [flash])
  const [peek, setPeek] = useState<{ at: number; p: { area: AreaId; x: number; y: number } | null }>({ at, p: null })
  const [empirePeek, setEmpirePeek] = useState<{ at: number; p: EmpirePeek | null }>({ at, p: null })
  const [cardPeek, setCardPeek] = useState<{ at: number; p: CardPeek | null }>({ at, p: null })
  const [ambitionPeek, setAmbitionPeek] = useState<{ at: number; p: AmbitionPeek | null }>({ at, p: null })
  const [combatOpen, setCombatOpen] = useState(true)
  const [battleResult, setBattleResult] = useState<number | null>(null)
  const [harvestView, setHarvestView] = useState<number | null>(null)
  const q = useMemo(() => makeQueries(state, players), [state, players])
  const moving = useMovePlan(state, myPlayerId, converting.at === at && converting.on ? 'christianity' : 'manoeuvre')
  const civilising = useCivilisePlan(state, myPlayerId)
  const buildPlan = useBuildPlan(state, myPlayerId)
  const planned = buildPlan?.preview ?? state
  // What the table shows while a plan is being made: the game as the plan leaves it.
  const view = moving?.preview ?? civilising?.preview.game ?? buildPlan?.preview.game ?? g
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
    if (lastBattle > seenBattle.current) setBattleResult(lastBattle)
    seenBattle.current = lastBattle
  }, [lastBattle])
  // The map mode follows the question: markers are placed on the political map, trade partners are found by range,
  // and building shows what each area holds (Contents, on maps with a grid; Lior, 15 Dec 2026).
  const stepKind = g.step.kind
  const buildStep = stepKind === 'build' || (stepKind === 'setup' && 'stage' in g.step && g.step.stage === 'build')
  const gridMap = hasGrid(g.map.id)
  useEffect(() => {
    if (stepKind === 'markers') setMode('political')
    if (stepKind === 'tradePartner') setMode('range')
    if (buildStep && gridMap) setMode('contents')
  }, [stepKind, buildStep, gridMap])
  const me = myPlayerId
  const myTurn = Boolean(me && state.status === 'active' && state.pendingPlayerIds.includes(me))
  // Every move the table sends carries the turn note, when one is written (./TurnNote.tsx), and an empire's last move opens the stance window first (./Stances.tsx): note, stances, move.
  const stances = useStances(state, me, onAction)
  const turnNote = useTurnNote(state, me, stances.send)
  const act = (a: ActionBody, before?: GameAction[]) => {
    if (!me) return
    turnNote.send({ ...a, playerId: me } as GameAction, before)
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
    me,
    myTurn,
    submitting,
    onAction: turnNote.send,
    act,
    turnNote,
    stances,
    players,
    selected,
    setSelected,
    mode,
    setMode,
    rangeFrom,
    moving,
    setConverting: (on) => setConverting({ at, on }),
    building,
    civilising,
    buildPlan,
    undo: platform?.undo ?? null,
    handPick: pick.at === at ? pick.ids : [],
    setHandPick: (ids) => setPick({ at, ids }),
    placing: placing.at === at ? placing.p : null,
    goTo: (area) => {
      setAreaFocus((f) => ({ areas: [area], n: (f?.n ?? 0) + 1 }))
      setSelected(area)
    },
    centre: (area) => setAreaFocus((f) => ({ areas: Array.isArray(area) ? area : [area], n: (f?.n ?? 0) + 1 })),
    showAreas: (areas) => {
      if (!areas.length) return
      setAreaFocus((f) => ({ areas, n: (f?.n ?? 0) + 1 }))
      setFlash([...areas])
    },
    flash,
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
  const badges: Record<AreaId, { text: string; tone?: 'ok' | 'off' | 'info' | 'danger' }> = {}
  if (t.moving) {
    for (const a of t.moving.highlight) highlight.add(a)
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
        const left = limit === Infinity ? '∞' : String(Math.max(0, limit - (s.placed[a.id] ?? 0)))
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
  if (s.kind === 'setup' && s.stage === 'capital' && t.myTurn) for (const [id, a] of Object.entries(g.areas)) if (a.heldBy === s.empireId) highlight.add(id)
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
  // Urbanise in Civilise: only the areas the rules would take, each with what it would become (one click adds it).
  if (!leader && t.civilising) {
    for (const [a, opts] of urbaniseOptions(t)) {
      highlight.add(a)
      badges[a] = { text: opts.length === 1 ? optionText(opts[0], t) : `${opts.length} options`, tone: 'ok' }
    }
  }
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
  return { highlight: [...highlight], mergeHighlight: [...buildable], dimmed, badges, focusAreas }
}

/** Map-mode washes: the viewer's range, or each realm's religion. */
function modeTint(t: Table): Record<AreaId, string> | undefined {
  if (t.mode === 'range' && t.rangeFrom) {
    const e = t.g.empires[t.rangeFrom]
    if (!e) return undefined
    const out: Record<AreaId, string> = {}
    for (const a of t.g.map.areas) if (inRangeOfAreas(t.ctx, e, [a.id])) out[a.id] = '#22c55e'
    return out
  }
  if (t.mode === 'religion') {
    const out: Record<AreaId, string> = {}
    for (const [id, a] of Object.entries(t.g.areas)) {
      const e = a.heldBy && a.heldBy !== 'kingdom' ? t.g.empires[a.heldBy] : null
      const r = e ? religionsOf(e)[0] : null
      if (r) out[id] = RELIGION_COLOUR[r]
    }
    return out
  }
  return undefined
}

/** The ring of priced builds around the area picked on the map, with the icons of the Contents map (Lior, 15 Dec 2026); what can't be built now is greyed out and says why on hover. */
function BuildRadial({ t, area, k }: { t: Table; area: AreaId; k: number }) {
  const [why, setWhy] = useState<{ i: number; x: number; y: number } | null>(null)
  const a = t.building?.areas.find((x) => x.id === area)
  if (!a || !(a.choices.length || a.unavailable.length)) return null
  const items: (BuildChoice & { reasons?: string[] })[] = [...a.choices, ...a.unavailable]
  const w = 26 * k
  const radius = Math.max(40 * k, (items.length * (w + 10 * k)) / (2 * Math.PI))
  const money = t.building?.money ?? 0
  const set = t.g.step.kind !== 'gameOver' && 'empireId' in t.g.step && typeof t.g.step.empireId === 'string' ? t.g.empires[t.g.step.empireId]?.counterSet : undefined
  const colour = set ? unitColour(set) : '#6b7280'
  return (
    <g>
      <circle r={radius} fill="none" stroke="#f472b6" strokeOpacity={0.6} strokeWidth={1.2 * k} strokeDasharray={`${3 * k} ${3 * k}`} pointerEvents="none" />
      {items.map((c, i) => {
        const angle = -Math.PI / 2 + (i * 2 * Math.PI) / items.length
        const x = Math.cos(angle) * radius
        const y = Math.sin(angle) * radius
        const afford = !c.reasons && c.cost <= money && !t.submitting
        return (
          <g
            key={`${c.kind}-${c.id}`}
            role="button"
            aria-label={c.reasons ? `${c.name} $${c.cost}: ${c.reasons.join(' ')}` : `Build ${c.name} for ${c.cost}`}
            aria-disabled={!afford}
            onClick={(ev) => (ev.stopPropagation(), afford && buildNow(t, area, c))}
            onMouseMove={c.reasons ? (ev) => setWhy({ i, x: ev.clientX, y: ev.clientY }) : undefined}
            onMouseLeave={c.reasons ? () => setWhy(null) : undefined}
            style={{ cursor: afford ? 'pointer' : 'not-allowed' }}
            opacity={afford ? 1 : 0.35}
          >
            {!c.reasons && <title>{`${c.name} — $${c.cost}`}</title>}
            <circle cx={x} cy={y} r={w * 0.72} fill="#020617" fillOpacity={0.8} stroke="#f472b6" strokeWidth={1 * k} />
            {c.kind === 'leader' ? (
              <text x={x} y={y + 2 * k} textAnchor="middle" fontSize={14 * k} fill="#fbbf24">
                ♛
              </text>
            ) : (
              <UnitIcon type={c.kind === 'fort' ? 'fort' : c.id} x={x - w / 2} y={y - w / 2} size={w} fill={colour} ink={ink(colour)} />
            )}
            <text x={x} y={y + w * 0.72 + 8 * k} textAnchor="middle" fontSize={8 * k} fontWeight={700} fill="#fde68a" stroke="#020617" strokeWidth={0.8 * k} paintOrder="stroke">
              ${c.cost}
            </text>
          </g>
        )
      })}
      {why && items[why.i]?.reasons && (
        <Tooltip x={why.x} y={why.y}>
          <WhyNotCard name={items[why.i].name} cost={items[why.i].cost} reasons={items[why.i].reasons!} />
        </Tooltip>
      )}
    </g>
  )
}

const MODES: { id: MapMode; label: string }[] = [
  { id: 'terrain', label: 'Terrain' },
  { id: 'political', label: 'Political' },
  { id: 'range', label: 'Range' },
  { id: 'religion', label: 'Religion' },
  // What each area holds, as text: the grid map only (a printed area has no room), so it switches the map to the grid.
  { id: 'contents', label: 'Contents' },
]

const LAYERS: { key: keyof Layers; label: string }[] = [
  { key: 'units', label: 'Units' },
  { key: 'sites', label: 'Sites' },
  { key: 'artefacts', label: 'Artefacts & temples' },
  { key: 'homelands', label: 'Homelands' },
]

const VIEWS: { id: MapView; label: string; title: string }[] = [
  { id: 'map', label: 'Map', title: 'The printed map' },
  { id: 'grid', label: 'Grid', title: 'Every area a square, kept where it lies: easier to tap and read' },
]

/** Map or grid: the player's choice, else the grid on a phone and the map on a desktop (only maps with a grid). */
function mapViewOf(t: Table, api: TableLayoutApi): MapView {
  if (!hasGrid(t.g.map.id)) return 'map'
  return api.layout.mapView ?? (typeof window !== 'undefined' && window.innerWidth < 900 ? 'grid' : 'map')
}

/** The map's view, mode and layers; on a phone (compact) folded into one button so the map keeps the screen. */
function MapModeBar({ t, api, compact = false }: { t: Table; api: TableLayoutApi; compact?: boolean }) {
  const [unfolded, setUnfolded] = useState(false)
  const layers = api.layout.layers
  const seg = (on: boolean) => `px-2 py-1 text-xs ${on ? 'bg-amber-600 text-white' : 'text-neutral-300 hover:bg-neutral-800'}`
  const fold = compact && (
    <button type="button" className="rounded border border-neutral-700 bg-neutral-900/90 px-2 py-1 text-xs text-neutral-200" aria-expanded={unfolded} onClick={() => setUnfolded(!unfolded)} title="Map view, mode and layers">
      🗺 {MODES.find((m) => m.id === t.mode)?.label ?? 'Map'} {unfolded ? '▴' : '▾'}
    </button>
  )
  if (compact && !unfolded) return <div className="pointer-events-auto flex">{fold}</div>
  return (
    <div className="pointer-events-auto flex flex-wrap items-center gap-2">
      {fold}
      {hasGrid(t.g.map.id) && (
        <div className="flex overflow-hidden rounded border border-neutral-700 bg-neutral-900/90" role="group" aria-label="Map or grid">
          {VIEWS.map((v) => (
            <button key={v.id} type="button" className={seg(mapViewOf(t, api) === v.id)} aria-pressed={mapViewOf(t, api) === v.id} onClick={() => api.setMapView(v.id)} title={v.title}>
              {v.label}
            </button>
          ))}
        </div>
      )}
      <div className="flex overflow-hidden rounded border border-neutral-700 bg-neutral-900/90" role="group" aria-label="Map mode">
        {MODES.filter((m) => m.id !== 'contents' || hasGrid(t.g.map.id)).map((m) => (
          <button key={m.id} type="button" className={seg(t.mode === m.id)} aria-pressed={t.mode === m.id} onClick={() => t.setMode(m.id)}>
            {m.label}
          </button>
        ))}
      </div>
      <div className="flex overflow-hidden rounded border border-neutral-700 bg-neutral-900/90" role="group" aria-label="Map layers">
        {LAYERS.map((l) => {
          const off = l.key === 'homelands' && t.mode !== 'political'
          return (
            <button key={l.key} type="button" disabled={off} title={off ? 'Homelands show in Political mode' : undefined} className={`${seg(layers[l.key] && !off)} disabled:opacity-40`} aria-pressed={layers[l.key]} onClick={() => api.setLayers({ ...layers, [l.key]: !layers[l.key] })}>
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

function usePanelRenderer(t: Table & { focus: number | null; setFocus: (id: number | null) => void }, platform: PlatformSlots | undefined): RenderPanel {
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
            {t.stances.canRate && (
              <button type="button" className="shrink-0 self-start rounded border border-neutral-700 px-2 py-0.5 text-xs text-neutral-300 hover:bg-neutral-800" onClick={t.stances.rate} title="How this empire sees the empires in reach: a threat, shared interests… (story only)">
                ⚖ Rate empires
              </button>
            )}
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
      case 'log':
        return platform?.log ?? <ul className="text-xs text-neutral-300">{t.g.lastEvents.map((x, i) => <li key={i}>{x}</li>)}</ul>
      case 'combat':
        return <CombatTab t={t} />
      case 'chat':
        return platform?.chat ? platform.chat(true) : <p className="text-xs text-neutral-500">Chat is off in this game.</p>
      case 'chronicle':
        return <ChroniclePanel state={t.state} me={t.me} submitting={t.submitting} onAction={t.onAction} loadChat={platform?.chatLines ?? null} actionError={platform?.actionError ?? null} askClaude={platform?.askClaude ?? null} connectorLink={platform?.connectorLink ?? null} uploadImage={platform?.uploadImage ?? null} />
      case 'cards':
        // The hand is a panel, not a tray over the map (Lior, 15 Dec 2026: no card overlay on a desktop) — the same tray the phone's Hand tab shows.
        return t.me ? <HandTray t={t} focus={t.focus} setFocus={t.setFocus} /> : <p className="text-xs text-neutral-500">Spectating: no hand.</p>
    }
  }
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

/** The outlined map, or the same props drawn as the grid of squares. */
function MapOrGrid({ grid, ...props }: Parameters<typeof MapSvg>[0] & { grid: boolean }) {
  return grid ? <GridMap {...props} /> : <MapSvg {...props} />
}

/** The map and everything drawn over it. */
/** `onAreaPick`: a tap that only selects an area (or clears it), not one a plan or a step takes — the phone shows the area in its sheet. */
function MapStage({ t, api, platform, render, focus, compact = false, onAreaPick }: { t: Table; api: TableLayoutApi; platform?: PlatformSlots; render: RenderPanel; focus: number | null; compact?: boolean; onAreaPick?: (area: AreaId | null) => void }) {
  const [hover, setHover] = useState<AreaId | null>(null)
  const [pointer, setPointer] = useState({ x: 0, y: 0 })
  const stage = useRef<HTMLDivElement>(null)
  const marks = stepMarks(t, focus)
  const tint = useMemo(() => modeTint(t), [t.mode, t.rangeFrom, t.state]) // eslint-disable-line react-hooks/exhaustive-deps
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
    const areas = e ? empireFocusAreas(t, e) : []
    if (areas.length) setGlide((x) => ({ areas, key: x.key + 1 }))
  }, [acting]) // eslint-disable-line react-hooks/exhaustive-deps
  const b = t.building
  // On a phone the units to move and the builds are picked in the Orders, not on a ring round the area (Lior, 13 Dec 2026).
  const overlay = compact
    ? undefined
    : t.moving?.origin
    ? { area: t.moving.origin, render: (k: number) => <RadialUnits game={t.g} plan={t.moving!} k={k} /> }
    : b && t.selected && b.areas.some((a) => a.id === t.selected && (a.choices.length || a.unavailable.length))
      ? { area: t.selected, render: (k: number) => <BuildRadial t={t} area={t.selected!} k={k} /> }
      : undefined
  const onSelect = (a: AreaId) => {
    if (t.moving) return t.moving.clickArea(a)
    if (placingNow(t) && placingAreas(t).includes(a)) return placeAt(t, a)
    // One Urbanise outcome there: the click adds it (several: the area is selected, the Orders list them).
    if (t.civilising && !placingNow(t)) {
      const opts = urbaniseOptions(t).get(a)
      if (opts?.length === 1) return opts[0].kind === 'pair' ? t.civilising.swap(t.civilising.parts.find((p) => p.type === 'URBANISE')!, opts[0].part) : t.civilising.add(opts[0].part)
    }
    const s = t.g.step
    if (t.myTurn && s.kind === 'setup' && s.stage === 'capital' && t.selected === a) return t.act({ type: 'SETUP_CAPITAL', area: a })
    if (t.myTurn && s.kind === 'conflicts' && !s.conflict && s.areas.includes(a)) return t.act({ type: 'RESOLVE_CONFLICT', area: a })
    const next = a === t.selected ? null : a
    t.setSelected(next)
    onAreaPick?.(next)
  }
  return (
    <div
      ref={stage}
      className="relative h-full w-full overflow-hidden bg-sky-950"
      onMouseMove={(e) => setPointer({ x: e.clientX, y: e.clientY })}
      onMouseLeave={() => setHover(null)}
    >
      <MapOrGrid
        grid={mapViewOf(t, api) === 'grid' || (t.mode === 'contents' && hasGrid(t.g.map.id))}
        contents={t.mode === 'contents'}
        fill
        noZoomButtons={compact}
        map={t.g.map}
        game={t.view}
        me={t.me}
        layers={api.layout.layers}
        openStacks={api.layout.openStacks}
        political={t.mode === 'political'}
        tint={tint}
        highlight={marks.highlight}
        mergeHighlight={marks.mergeHighlight}
        rings={t.moving?.starts.map((x) => x.area)}
        dimmed={marks.dimmed}
        badges={marks.badges}
        focus={glide.areas}
        focusKey={glide.key}
        arrows={t.moving?.arrows}
        onArrowClick={t.moving ? (i) => t.moving!.pickMove(i) : undefined}
        onArrowDrop={t.moving ? (i, a) => void t.moving!.retarget(i, a) : undefined}
        overlay={overlay}
        selected={t.moving ? t.moving.origin : t.selected}
        onSelect={onSelect}
        onHover={setHover}
      />
      <div className={`pointer-events-none absolute top-2 left-2 z-20 flex flex-col gap-2 ${compact ? 'max-w-[calc(100%-1rem)]' : 'max-w-[calc(100%-14rem)]'}`}>
        <MapModeBar t={t} api={api} compact={compact} />
        {platform?.reviewBanner && <div className="pointer-events-auto">{platform.reviewBanner}</div>}
        {platform?.notices && <div className="pointer-events-auto max-w-xl">{platform.notices}</div>}
      </div>
      {/* A phone has no hover: a tap shows the area in the sheet instead (MobileTable). */}
      {hover && !compact && !t.moving?.origin && (
        <Tooltip x={pointer.x} y={pointer.y}>
          <HoverCard t={t} area={hover} />
        </Tooltip>
      )}
      {!hover && t.peek && (
        <Tooltip x={t.peek.x} y={t.peek.y}>
          <HoverCard t={t} area={t.peek.area} />
        </Tooltip>
      )}
      {!hover && !t.peek && t.empirePeek && (
        <Tooltip x={t.empirePeek.x} y={t.empirePeek.y}>
          <EmpireTipCard t={t} peek={t.empirePeek} />
        </Tooltip>
      )}
      {!hover && !t.peek && !t.empirePeek && t.cardPeek && (
        <Tooltip x={t.cardPeek.x} y={t.cardPeek.y}>
          <CardTipCard t={t} id={t.cardPeek.card} />
        </Tooltip>
      )}
      {!hover && !t.peek && !t.empirePeek && !t.cardPeek && t.ambitionPeek && (
        <Tooltip x={t.ambitionPeek.x} y={t.ambitionPeek.y}>
          <AmbitionTipCard t={t} peek={t.ambitionPeek} />
        </Tooltip>
      )}
      <CombatBoard t={t} />
      <TradeTable t={t} />
      <FloatingPanels api={api} render={render} />
      <HarvestOverlay t={t} />
    </div>
  )
}

/** A dock that holds panels, or nothing. */
function hasDock(api: TableLayoutApi, dock: 'left' | 'right' | 'bottom'): boolean {
  return panelsIn(api.layout, dock).length > 0
}

export function MapTable(props: Props) {
  const t = useTable(props)
  const api = useTableLayout(GAME_TYPE)
  // Every request to Claude goes out with the table's settings for its step (chronicleClaude.ts).
  const askClaude = useTableClaude(t.state, props.platform?.askClaude ?? null)
  const platform = props.platform && { ...props.platform, askClaude }
  useAutoChapter(t.state, t.me, askClaude, platform?.chatLines ?? null)
  const render = usePanelRenderer(t, platform)
  // Right after a Harvest the Orders keep one line; its details are the Harvest panel's (./HarvestReport.tsx): a • on its tab, and a docked one comes to the front once.
  const harvestNew = harvestJustHappened(t)?.seq ?? null
  const badges = { chat: platform?.chatUnread ?? 0, harvest: harvestNew !== null ? 1 : 0 }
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
  if (narrow) return <MobileTable t={t} api={api} platform={platform} render={render} />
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
                        <button
                          key={id}
                          type="button"
                          title={PANEL_TITLE[id]}
                          aria-label={`Open ${PANEL_TITLE[id]}`}
                          className="relative h-7 w-7 rounded text-sm text-neutral-400 hover:bg-neutral-800 hover:text-neutral-100"
                          onClick={() => {
                            api.showTab('left', id)
                            left.current?.expand()
                          }}
                        >
                          {id === 'harvest' ? <HarvestIcon /> : PANEL_ICON[id]}
                          {badges[id as keyof typeof badges] ? <span className="absolute -top-0.5 -right-0.5 rounded-full bg-sky-600 px-1 text-[9px] font-semibold text-white">{badges[id as keyof typeof badges]}</span> : null}
                        </button>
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
                <MapStage t={t} api={api} platform={platform} render={render} focus={t.focus} />
              </Panel>
              <Separator className="h-1 bg-neutral-800 transition-colors hover:bg-amber-600" />
              <Panel id="bottom" defaultSize={String(sizes.bottom)} minSize="10" collapsible collapsedSize="0" className="bg-neutral-950">
                <DockContent dock="bottom" api={api} render={render} badges={badges} gameType={GAME_TYPE} />
              </Panel>
            </Group>
          ) : (
            <MapStage t={t} api={api} platform={platform} render={render} focus={t.focus} />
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
 *    on its choices instead, and one picked to build in a Build tab with only
 *    what can be built there (BuildStrip), between the Orders and the Plan;
 *  - otherwise the panel is one row of tabs with the Orders in the middle
 *    (Lior, 13 Dec 2026: "unify the left and right button panes"). Rightwards
 *    the turn: the Plan (what is planned and the button that sends it, drawn
 *    there from the Orders: ./PlanDock.tsx PlanDockTarget), the Hand, Rate
 *    empires (the stance window, ./Stances.tsx; it comes up by itself after an
 *    empire's last move) and Thoughts (the turn note, ./TurnNote.tsx).
 *    Leftwards the game, nearest first: the Empires (your own unfolded), the
 *    Harvest (./HarvestReport.tsx; marked 1 right after one), the Progress
 *    track (./ProgressTrack.tsx), the Money (./Treasury.tsx), the Log
 *    (with Chat) and the Chronicle. The Combat tab is the nearest of them
 *    (Lior, 17 Dec 2026: "on mobile, the combat panel doesn't exist" — it was
 *    inside the Log): marked while a battle is being fought, it opens the
 *    battle board and the result of any recent battle again.
 *  - the one small button, at the bottom left (Lior, 13 Dec 2026), opens it
 *    on the Orders (on the Hand when the step asks for a card) and shuts it;
 *    the plan's send button is mirrored above it, and so is a Battle button
 *    while a battle is being fought with its board minimised.
 * A sideways swipe on the panel's content moves to the next or previous tab.
 * The tab row scrolls on its own, apart from the content, so a far tab is a
 * flick of the row and a tap away; it is scrolled to the tab on show when that
 * changes. The map's views, modes and layers fold into one button at the top
 * left (MapModeBar), and the map has no zoom buttons: two fingers zoom.
 *
 * The map shrinks above the panel, so it stays in view and can be played while
 * the Orders are open; the panel's content scrolls, and ▴ raises it. Every tab
 * stays mounted while shut (only hidden), so a plan being made in the Orders
 * keeps its state. The button that sends the plan is mirrored above the corner
 * button while the Plan tab doesn't show (useSubmitMirror), so a manoeuvre can be
 * planned on the whole map and sent without opening them.
 */
function MobileTable({ t, api, platform, render }: { t: Table & { focus: number | null; setFocus: (id: number | null) => void }; api: TableLayoutApi; platform?: PlatformSlots; render: RenderPanel }) {
  // What the panel shows: an area, the tabs, or nothing.
  const [open, setOpen] = useState<'tabs' | 'area' | null>(null)
  const [area, setArea] = useState<AreaId | null>(null)
  const [current, setCurrent] = useState('orders')
  const tabRow = useRef<HTMLDivElement>(null)
  const [tall, setTall] = useState(false)
  // The Plan tab: the Orders' plan dock is drawn into it (./PlanDock.tsx PlanDockTarget), and its send button mirrored over the map.
  const planRef = useRef<HTMLDivElement>(null)
  const [planTarget, setPlanTarget] = useState<HTMLDivElement | null>(null)
  const submit = useSubmitMirror(planRef)
  // No ring menus on the map on a phone (MapStage): an area opened for a manoeuvre brings the Orders up with its choices; one picked to build in, its builds.
  const movingFrom = t.moving?.origin ?? null
  const buildArea = t.building && t.selected && t.building.areas.some((a) => a.id === t.selected && (a.choices.length || a.unavailable.length)) ? t.selected : null
  // An area picked to build in shows only what can be built there, not the whole Orders: the Build tab (BuildStrip), there while such
  // an area is picked, with the other tabs a tap away (Lior, 15 Dec 2026).
  useEffect(() => {
    if (!movingFrom && !buildArea) return
    setCurrent(movingFrom ? 'orders' : 'build')
    setOpen('tabs')
  }, [movingFrom, buildArea])
  // The Build tab goes with its area; if it was on show, the panel shuts.
  useEffect(() => {
    if (buildArea || current !== 'build') return
    setCurrent('orders')
    setOpen((o) => (o === 'tabs' ? null : o))
  }, [buildArea, current])
  // An empire's last move, held for its stances, brings the Stances tab up.
  // The battle board (or a battle's result) coming up closes the panel, so the board has the screen (Lior, 13 Dec 2026).
  const conflict = t.g.step.kind === 'conflicts' ? t.g.step.conflict : null
  // Whether the board (or a result) is over the map now; if not, a button brings a battle's board back.
  const boardUp = t.battleResult !== null || (conflict !== null && t.combatOpen)
  const combatKey = t.battleResult !== null ? `result:${t.battleResult}` : conflict && t.combatOpen ? `${conflict.area}:${conflict.round}:${conflict.sub}` : null
  useEffect(() => {
    if (combatKey) setOpen(null)
  }, [combatKey])
  const holder = t.stances.holder
  useEffect(() => {
    if (!holder) return
    setCurrent('stances')
    setOpen('tabs')
  }, [holder])
  const chatUnread = platform?.chatUnread ?? 0
  const handAsked = handPickMode(t) !== null
  // A long press shows what a hover would (../longPress.tsx).
  const root = useRef<HTMLDivElement>(null)
  const pressTip = useLongPressHover(root)
  // The game leftwards of the Orders, nearest first; the turn rightwards.
  const tabs: SheetTab[] = [
    { id: 'chronicle', label: 'Chronicle', render: () => render('chronicle') },
    { id: 'log', label: 'Log', badge: chatUnread, render: () => <LogTabs render={render} chatUnread={chatUnread} /> },
    { id: 'treasury', label: 'Money', render: () => <TreasuryPanel t={t} compact /> },
    { id: 'progress', label: 'Progress', render: () => <ProgressTrack t={t} /> },
    { id: 'harvest', label: 'Harvest', badge: harvestJustHappened(t) ? 1 : 0, render: () => <HarvestPanel t={t} /> },
    { id: 'empires', label: 'Empires', render: () => <EmpiresPanel t={t} compact /> },
    { id: 'combat', label: 'Combat', badge: conflict ? 1 : 0, render: () => render('combat') },
    {
      id: 'orders',
      label: 'Orders',
      render: () => (
        <PlanDockTarget.Provider value={planTarget}>
          <Orders t={t} />
        </PlanDockTarget.Provider>
      ),
    },
    ...(buildArea ? [{ id: 'build', label: 'Build', render: () => <BuildStrip t={t} area={buildArea} onPlan={() => setCurrent('plan')} /> }] : []),
    {
      id: 'plan',
      label: 'Plan',
      render: () => (
        <div ref={planRef} className="flex h-full min-h-0 flex-col">
          <div ref={setPlanTarget} className="peer flex min-h-0 flex-1 flex-col gap-2 [&>section]:max-h-none [&>section]:flex-1" />
          <p className="hidden text-neutral-500 peer-empty:block">Nothing to plan at this step: the Orders tab has the question.</p>
        </div>
      ),
    },
    // The hand right after the plan (Lior, 17 Dec 2026).
    { id: 'hand', label: 'Hand', render: () => (t.me ? <HandTray t={t} focus={t.focus} setFocus={t.setFocus} /> : render('cards')) },
    {
      id: 'stances',
      label: 'Rate empires',
      render: () =>
        t.stances.holder ? (
          <StanceWindow stances={t.stances} empireName={t.empireName} counterSet={(id) => t.g.empires[id]?.counterSet ?? ''} isMine={(id) => Boolean(t.me) && t.g.empires[id]?.owner === t.me} submitting={t.submitting} />
        ) : t.stances.canRate ? (
          <div className="flex flex-col items-start gap-2">
            <p className="text-neutral-400">How this empire sees the empires in reach: a threat, shared interests… (story only)</p>
            <button type="button" className="rounded border border-neutral-600 px-3 py-1.5 text-neutral-200" onClick={t.stances.rate}>
              ⚖ Rate empires
            </button>
          </div>
        ) : (
          <p className="text-neutral-500">None of your empires is acting now. Its stances come up after its last move.</p>
        ),
    },
    {
      id: 'thoughts',
      label: 'Thoughts',
      render: () => (t.me && t.state.status === 'active' ? <TurnNoteBox note={t.turnNote} submitting={t.submitting} myTurn={t.myTurn} expanded /> : <p className="text-neutral-500">No note to write now.</p>),
    },
  ]
  const at = tabs.findIndex((x) => x.id === current)
  const step = (d: 1 | -1) => {
    if (open !== 'tabs') return
    const next = tabs[at + d]
    if (next) setCurrent(next.id)
  }
  // The tab on show stays in view in the tab row.
  useEffect(() => {
    tabRow.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest', inline: 'center' })
  }, [current, open])
  const swipe = useSwipe(step)
  /** The corner button: open the tabs on the Orders (the Hand while the step asks for a card), or close them. */
  const press = (start: string) => {
    if (open === 'tabs') return setOpen(null)
    setCurrent(start)
    setOpen('tabs')
  }
  const planStart = handAsked ? 'hand' : 'orders'
  const turnTabs = ['orders', 'plan', 'hand', 'stances', 'thoughts']
  const onTurn = open === 'tabs' && turnTabs.includes(current)
  // A tap that selects an area shows it (unless the plan is open: the tap is part of it); clearing the selection closes it.
  const onAreaPick = (a: AreaId | null) => {
    if (a && a === buildArea) {
      setCurrent('build')
      setOpen('tabs')
    } else if (a) {
      setArea(a)
      if (!onTurn) setOpen('area')
    } else if (open === 'area') setOpen(null)
  }
  const corner = (on: boolean, hot: boolean) => `relative flex h-11 w-11 items-center justify-center rounded-full border text-lg leading-none shadow-xl ${on ? 'border-amber-400 bg-amber-900 text-amber-100' : hot ? 'border-amber-300 bg-amber-700 text-white' : 'border-neutral-600 bg-neutral-900/90 text-neutral-200'}`
  const visibleTab = (x: SheetTab) => open === 'tabs' && x.id === current
  return (
    <div ref={root} className="flex h-full min-h-0 flex-col select-none [-webkit-touch-callout:none] [&_input]:select-text [&_textarea]:select-text">
      {pressTip}
      <TopBar t={t} platform={platform} />
      <div className="relative min-h-0 flex-1 overflow-hidden">
        <MapStage t={t} api={api} platform={platform} render={render} focus={t.focus} compact onAreaPick={onAreaPick} />
        <div className="absolute bottom-3 left-3 z-30 flex flex-col items-start gap-2">
          {conflict && !boardUp && (
            <button type="button" onClick={() => t.setCombatOpen(true)} className="max-w-[60vw] truncate rounded-lg border border-rose-500 bg-rose-800 px-3 py-2 text-sm font-semibold text-white shadow-xl">
              Battle in {t.areaName(conflict.area)}
            </button>
          )}
          {!(open === 'tabs' && current === 'plan') && submit && (
            <button
              type="button"
              disabled={submit.disabled || t.submitting}
              onClick={submit.press}
              title={submit.label}
              className="max-w-[60vw] truncate rounded-lg border border-amber-400 bg-amber-600 px-3 py-2 text-sm font-semibold text-white shadow-xl disabled:border-neutral-600 disabled:bg-neutral-800 disabled:text-neutral-400"
            >
              ↵ {submit.label}
            </button>
          )}
          <button type="button" onClick={() => press(planStart)} aria-label={open === 'tabs' ? 'Close the panel' : 'Open the orders (swipe right for the plan and the hand, left for the empires)'} aria-expanded={open === 'tabs'} className={corner(open === 'tabs', t.myTurn || handAsked)}>
            <span aria-hidden>{PANEL_ICON.orders}</span>
            {(t.myTurn || handAsked) && !onTurn ? <span className="absolute -top-0.5 -right-0.5 h-3 w-3 rounded-full bg-amber-300 ring-2 ring-neutral-900" /> : null}
            {chatUnread && !open ? <span className="absolute -top-1 -left-1 rounded-full bg-sky-600 px-1 text-[10px] font-semibold text-white">{chatUnread}</span> : null}
          </button>
        </div>
      </div>
      <section hidden={!open} aria-label="Panel" className={`flex shrink-0 flex-col rounded-t-xl border-t border-neutral-700 bg-neutral-950 shadow-[0_-8px_20px_rgba(0,0,0,0.5)] ${open === 'area' || current === 'build' ? 'max-h-[48dvh]' : tall ? 'h-[80dvh]' : 'h-[48dvh]'}`}>
        <div className="flex shrink-0 items-center border-b border-neutral-800 pr-1">
          {open === 'tabs' ? (
            // The tab row scrolls on its own (no swipe-to-turn here), so a far tab is a flick and a tap away (Lior, 13 Dec 2026).
            <div ref={tabRow} className="flex min-w-0 flex-1 overflow-x-auto overscroll-x-contain [scrollbar-width:none]" role="tablist">
              {tabs.map((x) => (
                <button key={x.id} type="button" role="tab" aria-selected={x.id === current} onClick={() => setCurrent(x.id)} className={`shrink-0 border-b-2 px-2.5 py-2 text-xs ${x.id === current ? 'border-amber-400 text-amber-200' : x.id === 'orders' ? 'border-transparent font-semibold text-neutral-200' : 'border-transparent text-neutral-400'}`}>
                  {x.label}
                  {x.badge ? <span className="ml-1 rounded-full bg-sky-600 px-1 text-[10px] font-semibold text-white">{x.badge}</span> : null}
                </button>
              ))}
            </div>
          ) : (
            <div className="min-w-0 flex-1 px-2.5 py-2 text-xs text-neutral-400">Area</div>
          )}
          {open === 'tabs' && current !== 'build' && (
            <button type="button" className="shrink-0 px-2 py-2 text-sm text-neutral-400" onClick={() => setTall(!tall)} aria-label={tall ? 'Lower the panel' : 'Raise the panel'}>
              {tall ? '▾' : '▴'}
            </button>
          )}
          <button type="button" className="shrink-0 px-2 py-2 text-sm text-neutral-400" onClick={() => setOpen(null)} aria-label="Close the panel">
            ✕
          </button>
        </div>
        {open === 'area' && area && (
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2">
            <HoverCard t={t} area={area} inline />
          </div>
        )}
        {/* Every tab stays mounted (a plan in the Orders, a chat draft); only the one on show is visible, it scrolls, and a sideways swipe turns to the next.
            The swipe is caught around all the tabs, not on the one on show: the Plan tab's dock is portalled from the Orders tab (./PlanDock.tsx),
            so React hands its touches to the Orders, never to the Plan tab; this wrapper holds both (Lior, 17 Dec 2026). */}
        <div hidden={open !== 'tabs'} {...swipe.handlers} className="flex min-h-0 flex-1 flex-col">
          {tabs.map((x) => (
            <div key={x.id} hidden={!visibleTab(x)} style={visibleTab(x) && swipe.dx ? { transform: `translateX(${swipe.dx}px)` } : undefined} className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2 text-xs [&_h3]:text-sm!">
              {x.render()}
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}

/**
 * On a phone, an area picked to build in: only the units (and fort, leaders)
 * that can be built there now, one tap each to add to the plan, rather than the
 * whole Orders panel (Lior, 15 Dec 2026). What can't be built is left out; the
 * Orders tab still lists it with the reasons why. The whole plan is one tap
 * away (`onPlan`), and its send button is mirrored over the map.
 */
function BuildStrip({ t, area, onPlan }: { t: Table; area: AreaId; onPlan: () => void }) {
  const a = t.building?.areas.find((x) => x.id === area)
  const money = t.building?.money ?? 0
  const set = t.g.step.kind !== 'gameOver' && 'empireId' in t.g.step && typeof t.g.step.empireId === 'string' ? t.g.empires[t.g.step.empireId]?.counterSet : undefined
  const planned = t.buildPlan?.parts.length ?? 0
  const here = t.buildPlan?.parts.filter((p) => 'area' in p && p.area === area).length ?? 0
  return (
    <div className="flex flex-col gap-2">
      <p className="text-neutral-400">
        Build in <span className="font-semibold text-neutral-200">{t.areaName(area)}</span> · <span className="text-amber-300">${money}</span> left
      </p>
      {!a?.choices.length && <p className="text-neutral-500">Nothing can be built here now; the Orders tab says why.</p>}
      <div className="flex flex-wrap gap-2">
        {a?.choices.map((c) => {
          const afford = c.cost <= money && !t.submitting
          return (
            <button
              key={`${c.kind}-${c.id}`}
              type="button"
              disabled={!afford}
              onClick={() => buildNow(t, area, c)}
              aria-label={`Build ${c.name} for ${c.cost}${c.pool ? `, ${c.pool.left} of ${c.pool.total} left` : ''}`}
              className="flex w-16 flex-col items-center gap-0.5 rounded-lg border border-neutral-700 bg-neutral-900 px-1 py-1.5 text-[11px] text-neutral-200 active:border-amber-400 disabled:opacity-35"
            >
              {c.kind === 'leader' ? <span className="text-xl leading-7 text-amber-300">♛</span> : <UnitIcon type={c.kind === 'fort' ? 'fort' : c.id} x={0} y={0} size={28} fill={set ? unitColour(set) : '#6b7280'} ink={ink(set ? unitColour(set) : '#6b7280')} />}
              <span className="w-full truncate text-center">{c.name}</span>
              <span className="font-semibold text-amber-300">${c.cost}</span>
              {c.pool && <span className="whitespace-nowrap text-[10px] text-neutral-400">{c.pool.left}/{c.pool.total} left</span>}
            </button>
          )
        })}
      </div>
      {planned ? (
        <button type="button" onClick={onPlan} className="self-start rounded border border-neutral-600 px-3 py-1.5 text-neutral-200">
          See the whole plan ({planned}{here < planned ? `, ${here} here` : ''})
        </button>
      ) : null}
    </div>
  )
}

/** Something inside `el` (up to `root`) that scrolls sideways itself: a swipe there scrolls it, not the tabs. */
function scrollsSideways(el: Element | null, root: Element): boolean {
  for (let x = el; x && x !== root; x = x.parentElement) {
    if (x.scrollWidth > x.clientWidth + 1) {
      const o = getComputedStyle(x).overflowX
      if (o === 'auto' || o === 'scroll') return true
    }
  }
  return false
}

/**
 * A sideways swipe: the content follows the finger, and past a third of the
 * way (or a quick flick) `step` turns to the next tab (left) or the previous
 * one (right). A mostly vertical drag is left to scroll the panel.
 */
function useSwipe(step: (d: 1 | -1) => void) {
  const start = useRef<{ x: number; y: number; t: number; axis: 'x' | 'y' | null; off: boolean } | null>(null)
  const [dx, setDx] = useState(0)
  const handlers = {
    onTouchStart: (e: React.TouchEvent) => {
      if (e.touches.length !== 1) return (start.current = null)
      const p = e.touches[0]
      start.current = { x: p.clientX, y: p.clientY, t: Date.now(), axis: null, off: scrollsSideways(e.target as Element, e.currentTarget) }
    },
    onTouchMove: (e: React.TouchEvent) => {
      const s = start.current
      if (!s || s.off) return
      const p = e.touches[0]
      const mx = p.clientX - s.x
      const my = p.clientY - s.y
      if (!s.axis && Math.hypot(mx, my) > 10) s.axis = Math.abs(mx) > Math.abs(my) * 1.3 ? 'x' : 'y'
      if (s.axis === 'x') setDx(mx)
    },
    onTouchEnd: (e: React.TouchEvent) => {
      const s = start.current
      start.current = null
      setDx(0)
      if (!s || s.off || s.axis !== 'x') return
      const mx = (e.changedTouches[0]?.clientX ?? s.x) - s.x
      const w = (e.currentTarget as HTMLElement).clientWidth || 300
      const fast = Math.abs(mx) > 40 && Date.now() - s.t < 300
      if (Math.abs(mx) > w / 3 || fast) step(mx < 0 ? 1 : -1)
    },
    onTouchCancel: () => {
      start.current = null
      setDx(0)
    },
  }
  return { dx, handlers }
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
function useSubmitMirror(ref: RefObject<HTMLDivElement | null>): { label: string; disabled: boolean; press: () => void } | null {
  const [seen, setSeen] = useState<{ label: string; disabled: boolean } | null>(null)
  useEffect(() => {
    const root = ref.current
    if (!root) return
    const read = () => {
      const el = sendButton(root)
      const next = el ? { label: (el.textContent ?? '').replace(/\s+/g, ' ').trim() || 'Send', disabled: el.disabled || el.getAttribute('aria-disabled') === 'true' } : null
      setSeen((x) => (x?.label === next?.label && x?.disabled === next?.disabled ? x : next))
    }
    read()
    const observer = new MutationObserver(read)
    observer.observe(root, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['disabled', 'aria-disabled', 'hidden'] })
    return () => observer.disconnect()
  }, [ref])
  if (!seen) return null
  return {
    ...seen,
    press: () => {
      const root = ref.current
      const el = root && sendButton(root)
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
