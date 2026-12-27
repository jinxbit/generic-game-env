// The map table's panels and where they sit — a small registry, so every
// panel has a stable id, a title and a home, and the player can move it:
// to the left, right or bottom dock, floating over the map, or popped out
// into a second window. Presets set them all at once; Reset layout goes back
// to the default. The arrangement, the docks' sizes and the map's layer
// toggles are saved in this browser per game type (localStorage).
//
// By default the right dock is the Orders panel alone, full height (its
// choices scroll, the plan and its send button stay pinned at the bottom,
// ./PlanDock.tsx), and the other tabs (the Progress track among them,
// ./ProgressTrack.tsx, the Harvest, ./HarvestReport.tsx, the Events,
// ./EventsPanel.tsx, the Religions, ./Religions.tsx, the Reference, ./Reference.tsx, the Area selected last,
// ./AreaPanel.tsx, the Empire history, ./EmpireHistory.tsx, the computer players' Goals,
// ./GoalsPanel.tsx, and the Treasury, ./Treasury.tsx) sit under the Empires
// on the left.

import { useCallback, useEffect, useMemo, useState } from 'react'
import { DEFAULT_LAYERS, type Layers } from '../MapPieces.tsx'

export type PanelId = 'orders' | 'empires' | 'treasury' | 'harvest' | 'events' | 'religions' | 'reference' | 'log' | 'combat' | 'chat' | 'chronicle' | 'cards' | 'progress' | 'area' | 'past' | 'goals'
export type Dock = 'left' | 'right' | 'bottom' | 'float' | 'popout'
export type Preset = 'table' | 'commander' | 'twoScreens'

export const PANELS: { id: PanelId; title: string }[] = [
  { id: 'orders', title: 'Orders' },
  { id: 'empires', title: 'Empires' },
  // The hand first, so it is the tab a dock opens on and never off the end of the row.
  { id: 'cards', title: 'Hand' },
  { id: 'area', title: 'Area' },
  { id: 'past', title: 'Empire history' },
  { id: 'goals', title: 'Goals' },
  { id: 'progress', title: 'Progress' },
  { id: 'harvest', title: 'Harvest' },
  { id: 'events', title: 'Events' },
  { id: 'religions', title: 'Religions' },
  { id: 'reference', title: 'Reference' },
  { id: 'treasury', title: 'Treasury' },
  { id: 'log', title: 'Log' },
  { id: 'combat', title: 'Combat' },
  { id: 'chat', title: 'Chat' },
  { id: 'chronicle', title: 'Chronicle' },
]

export const PANEL_TITLE = Object.fromEntries(PANELS.map((p) => [p.id, p.title])) as Record<PanelId, string>

/** Icons for the folded left dock's strip, which opens a panel with one click; the Harvest's, the Events', the Religions', the Reference's and the Chronicle's are drawn (HarvestIcon, EventsIcon, ReligionsIcon, ReferenceIcon, ./MapTable.tsx, like the Area's AreaIcon, the Empire history's EmpirePastIcon and the Goals' GoalsIcon; ScrollIcon, ../icons.tsx), no emoji (Lior, 17 Dec 2026). */
export const PANEL_ICON: Record<Exclude<PanelId, 'harvest' | 'events' | 'religions' | 'reference' | 'chronicle' | 'area' | 'past' | 'goals'>, string> = { orders: '✎', empires: '♛', log: '☰', combat: '⚔', chat: '✉', cards: '🂠', progress: '▦', treasury: '$' }

/** The panel a dock shows on top, with the rest as tabs under it: Orders, else the Empires. */
export function headOf(layout: TableLayout, dock: Dock): PanelId | null {
  const ids = panelsIn(layout, dock)
  return ids.includes('orders') ? 'orders' : ids.includes('empires') ? 'empires' : null
}

export const PRESETS: Record<Preset, { label: string; help: string; dock: Record<PanelId, Dock> }> = {
  table: {
    label: 'Table',
    help: 'Empires and the tabs on the left, Orders full height on the right, the map in between.',
    dock: { orders: 'right', empires: 'left', log: 'left', combat: 'left', chat: 'left', chronicle: 'left', cards: 'left', progress: 'left', treasury: 'left', harvest: 'left', events: 'left', religions: 'left', reference: 'left', area: 'left', past: 'left', goals: 'left' },
  },
  commander: {
    label: 'Commander',
    help: 'For wide screens: both docks wide, the log, combat and chat on the left with the empires, the Chronicle and cards under the map.',
    dock: { orders: 'right', empires: 'left', log: 'left', combat: 'left', chat: 'left', chronicle: 'bottom', cards: 'bottom', progress: 'left', treasury: 'left', harvest: 'left', events: 'left', religions: 'left', reference: 'left', area: 'left', past: 'left', goals: 'left' },
  },
  twoScreens: {
    label: 'Two screens',
    help: 'The map, your Orders and the area selected here; the log, combat, chat, chronicle and cards in a second window.',
    dock: { orders: 'right', empires: 'left', log: 'popout', combat: 'popout', chat: 'popout', chronicle: 'popout', cards: 'popout', progress: 'popout', treasury: 'popout', harvest: 'popout', events: 'popout', religions: 'popout', reference: 'popout', area: 'left', past: 'popout', goals: 'popout' },
  },
}

/** Dock widths (percent of the window) per preset. */
export const PRESET_SIZES: Record<Preset, { left: number; right: number; bottom: number }> = {
  table: { left: 20, right: 25, bottom: 28 },
  commander: { left: 24, right: 30, bottom: 28 },
  twoScreens: { left: 17, right: 25, bottom: 28 },
}

export interface FloatRect {
  x: number
  y: number
  w: number
  h: number
}

export interface TableLayout {
  preset: Preset
  dock: Record<PanelId, Dock>
  /** The tab shown in each dock that holds several panels. */
  tab: Partial<Record<Dock, PanelId>>
  float: Partial<Record<PanelId, FloatRect>>
  layers: Layers
  /** Keep my stacks fanned out on the map. */
  openStacks: boolean
  /** The outlined map, the grid (../grid/GridMap.tsx) in its present shapes or its old ones, or the globe (../globe/GlobeMap.tsx); left out, the phone shows the grid and a desktop the map. */
  mapView?: MapView
  /** Panels this game has no use for (the Goals without a computer player): in no dock. Not saved. */
  hidden?: readonly PanelId[]
}

export type MapView = 'map' | 'grid' | 'oldGrid' | 'globe'

// v2: the tabs moved from the right dock to the left; an older saved layout
// is left behind, so everyone starts from the new default.
const STORE = (gameType: string) => `${gameType}:tableLayout:v2`

function initial(preset: Preset = 'table'): TableLayout {
  return { preset, dock: { ...PRESETS[preset].dock }, tab: {}, float: {}, layers: { ...DEFAULT_LAYERS }, openStacks: false }
}

function load(gameType: string): TableLayout {
  try {
    const raw = localStorage.getItem(STORE(gameType))
    if (!raw) return initial()
    const saved = JSON.parse(raw) as Partial<TableLayout>
    // Cities were part of Sites until 25 Dec 2026: a browser that hid those keeps both hidden.
    const base = initial(saved.preset && PRESETS[saved.preset] ? saved.preset : 'table')
    return { ...base, ...saved, dock: { ...base.dock, ...saved.dock }, layers: { ...base.layers, cities: saved.layers?.sites ?? true, ...saved.layers } }
  } catch {
    return initial()
  }
}

/** The panels in a dock, in registry order. */
export function panelsIn(layout: TableLayout, dock: Dock): PanelId[] {
  return PANELS.map((p) => p.id).filter((id) => layout.dock[id] === dock && !layout.hidden?.includes(id))
}

/** Saved dock sizes for one Group, keyed by preset and which panels it holds. */
export function savedSizes(gameType: string, key: string): Record<string, number> | undefined {
  try {
    const raw = localStorage.getItem(`${gameType}:sizes:${key}`)
    return raw ? (JSON.parse(raw) as Record<string, number>) : undefined
  } catch {
    return undefined
  }
}

export function saveSizes(gameType: string, key: string, layout: Record<string, number>): void {
  try {
    localStorage.setItem(`${gameType}:sizes:${key}`, JSON.stringify(layout))
  } catch {
    // private mode: sizes just aren't remembered
  }
}

export function clearSizes(gameType: string): void {
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i)
      if (k?.startsWith(`${gameType}:sizes:`)) localStorage.removeItem(k)
    }
  } catch {
    // nothing saved
  }
}

const NONE: readonly PanelId[] = []

export function useTableLayout(gameType: string, hidden: readonly PanelId[] = NONE) {
  const [saved, setLayout] = useState<TableLayout>(() => load(gameType))
  // Bumped when a preset or Reset replaces the sizes, so the docks remount at the new ones.
  const [generation, setGeneration] = useState(0)
  useEffect(() => {
    try {
      localStorage.setItem(STORE(gameType), JSON.stringify(saved))
    } catch {
      // private mode: the layout isn't remembered
    }
  }, [gameType, saved])
  const layout = useMemo(() => ({ ...saved, hidden }), [saved, hidden])
  const move = useCallback((id: PanelId, dock: Dock) => setLayout((l) => ({ ...l, dock: { ...l.dock, [id]: dock }, tab: { ...l.tab, [dock]: id } })), [])
  const showTab = useCallback((dock: Dock, id: PanelId) => setLayout((l) => ({ ...l, tab: { ...l.tab, [dock]: id } })), [])
  const setFloat = useCallback((id: PanelId, rect: FloatRect) => setLayout((l) => ({ ...l, float: { ...l.float, [id]: rect } })), [])
  const setLayers = useCallback((layers: Layers) => setLayout((l) => ({ ...l, layers })), [])
  const setOpenStacks = useCallback((openStacks: boolean) => setLayout((l) => ({ ...l, openStacks })), [])
  const setMapView = useCallback((mapView: MapView) => setLayout((l) => ({ ...l, mapView })), [])
  const applyPreset = useCallback(
    (preset: Preset) => {
      clearSizes(gameType)
      setLayout((l) => ({ ...initial(preset), layers: l.layers, openStacks: l.openStacks, mapView: l.mapView }))
      setGeneration((n) => n + 1)
    },
    [gameType],
  )
  const reset = useCallback(() => {
    clearSizes(gameType)
    setLayout(initial())
    setGeneration((n) => n + 1)
  }, [gameType])
  return { layout, generation, move, showTab, setFloat, setLayers, setOpenStacks, setMapView, applyPreset, reset }
}

export type TableLayoutApi = ReturnType<typeof useTableLayout>
