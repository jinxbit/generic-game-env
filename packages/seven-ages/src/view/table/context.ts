// What every part of the map table shares: the game, the viewer, the map's
// selection and mode, and the plans being made (a manoeuvre, a hand pick).
// Built once per render in MapTable.tsx and handed down as one prop.

import type { Dispatch, SetStateAction } from 'react'
import type { HistoryAsk } from './historyLink.tsx'
import type { EmpirePeek } from './EmpireTip.tsx'
import type { CardPeek } from './CardTip.tsx'
import type { AmbitionPeek } from './AmbitionTip.tsx'
import type { SeatInfo } from '@game-platform/sdk/ui'
import { contextFor, type GameState } from '../../rules.ts'
import type { Ctx } from '../../engine/context.ts'
import type { ActionKind, AreaId, ChronicleEvent, EmpireId, GameAction, GameData, PlayerId } from '../../types.ts'
import { hasGrid } from '../grid/gridLayout.ts'
import type { BuildOptions } from '../buildOptions.ts'
import type { MovePlan } from '../useMovePlan.ts'
import type { DisorderAsk } from './useDisorderAsk.ts'
import type { CivilisePlan } from './useCivilisePlan.ts'
import type { BuildPlan } from './useBuildPlan.ts'
import type { Placing } from './leaderPlacing.ts'
import type { TurnNote } from './TurnNote.tsx'
import type { AheadNotes } from './AheadNote.tsx'
import type { Stances } from './Stances.tsx'

/** An event's areas to choose from on the map: `picked` are those ticked so far (an event that takes several), `label` the map badge. */
export interface EventAreaPick {
  areas: AreaId[]
  picked: AreaId[]
  label: string
  pick: (area: AreaId) => void
}

/** A list's areas highlighted on the map, and whose: the button that did (./AreaList.tsx HighlightAreas). */
export interface Lit {
  by: string
  areas: AreaId[]
}

export type MapMode = 'terrain' | 'political' | 'range' | 'religion' | 'zones' | 'income' | 'development' | 'governments' | 'strength' | 'balance' | 'battles' | 'contents' | 'history'

/** The mode a map opens on: Contents, what each area holds, wherever the map has a grid to write it on (Lior, 24 Dec 2026). */
export const defaultMode = (mapId: string): MapMode => (hasGrid(mapId) ? 'contents' : 'terrain')

/** An action without its playerId — Table.act fills it in. */
export type ActionBody = GameAction extends infer A ? (A extends unknown ? Omit<A, 'playerId'> : never) : never
/** `before`: notes to send ahead of the action (./TurnNote.tsx `send`). */
export type Act = (action: ActionBody, before?: GameAction[]) => void

export interface Table {
  state: GameState
  g: GameData
  /** A read-only rules context over the (possibly redacted) state, for queries. */
  ctx: Ctx
  /**
   * The game as the viewer's plan being made leaves it (a manoeuvre, a
   * Civilise, a build), else `g`: what the map, the hover cards and the
   * empire cards show while planning. Only ever the viewer's own plan.
   * An area left with no units shows cleared at once (owner, capital, fort,
   * artefacts, leaders), as the end of the action will leave it
   * (../vacantAreas.ts).
   */
  view: GameData
  /** A query context over `view`. */
  viewCtx: Ctx
  me: PlayerId | null
  /** The seats computer players have: their stacks are open on the Strength and Balance maps (./valueModes.tsx). */
  computers: readonly PlayerId[]
  /** This table is a past moment of the History map (./WorldHistory.tsx pastTable): nothing in it can be played, so it gives no advice. */
  past?: boolean
  /** In a past moment: the chronicle as far as that moment, which its game doesn't carry. */
  told?: () => ChronicleEvent[]
  /** True when the viewer may act right now. */
  myTurn: boolean
  submitting: boolean
  /** Submit an action (sends the turn note first when one is written, ./TurnNote.tsx). */
  onAction: (a: GameAction, before?: GameAction[]) => void
  /** Submit as the viewer (fills in playerId). */
  act: Act
  /** The note box under the Orders (./TurnNote.tsx). */
  turnNote: TurnNote
  /** The notes for your empires' next turn, written during their action (./AheadNote.tsx). */
  aheadNotes: AheadNotes
  /** The stance window an empire's last move opens (./Stances.tsx). */
  stances: Stances
  players: SeatInfo[]
  selected: AreaId | null
  setSelected: (a: AreaId | null) => void
  /** The area selected last, kept when the selection is cleared: what the Area panel shows (./AreaPanel.tsx). */
  lastArea: AreaId | null
  setLastArea: (a: AreaId) => void
  /** The areas picked to build in, several at once (./Orders.tsx BuildFlow; Lior, 17 Dec 2026): a unit picked is built in each that takes it. A map click picks only the area clicked. Resets when the game moves on. */
  buildPicks: AreaId[]
  setBuildPicks: (a: AreaId[]) => void
  mode: MapMode
  setMode: (m: MapMode) => void
  /** The empire whose history was asked for last, by a button or the page's address (./historyLink.tsx). */
  historyAsk: HistoryAsk | null
  /** Open the Empire history on an empire and follow it on the map. */
  showHistory: (empire: EmpireId, turn?: number | null) => void
  /** The empire Range mode measures from: the acting one, or the viewer's selection. */
  rangeFrom: EmpireId | null
  moving: MovePlan | null
  /** Whether to ask about removing disorder before the movement ends (./useDisorderAsk.ts). */
  disorderAsk: DisorderAsk
  /** Plan Christianity's conversion move with the Manoeuvre planner (`moving` then has source 'christianity'), or stop. Resets when the game moves on. */
  setConverting: (on: boolean) => void
  building: BuildOptions | null
  /** A Civilise being planned (the map shows its result). */
  civilising: CivilisePlan | null
  /** A new empire's set-up build being planned (`building` and the map follow it). */
  buildPlan: BuildPlan | null
  /** Undo the last action, when the platform allows it now. */
  undo: (() => void) | null
  /** Glide the map to an area and select it (an empire card's capital, its areas list). */
  goTo: (area: AreaId) => void
  /** Glide the map to an area without choosing it (a right-click on an area button, ./areaHover.ts); several: fit them all, zooming out only. */
  centre: (area: AreaId | AreaId[]) => void
  /** Glide the map to fit some areas and light them for a moment (H: the empire's homeland). */
  showAreas: (areas: AreaId[]) => void
  /** Areas lit for a moment by showAreas. */
  flash: AreaId[]
  /** The list of areas highlighted now, everything else darkened; null for none. */
  lit: Lit | null
  setLit: Dispatch<SetStateAction<Lit | null>>
  /** The last areas asked for (goTo, centre, showAreas); `n` counts the asks, so the same area glides again. */
  areaFocus: { areas: AreaId[]; n: number } | null
  /** While placing markers: the empire row clicked last (./Orders.tsx MarkersFlow); its card is pinned and the map turns to it. Resets when the game moves on. */
  markerFocus: EmpireId | null
  setMarkerFocus: (id: EmpireId | null) => void
  /** An area hovered outside the map (any button or row naming one, ./areaHover.ts): lit on the map, its hover card at the cursor. */
  peek: { area: AreaId; x: number; y: number; anchor?: Element } | null
  setPeek: (peek: { area: AreaId; x: number; y: number; anchor?: Element } | null) => void
  /** An empire hovered (any button or row naming one, ./EmpireTip.tsx): its tooltip at the cursor. */
  empirePeek: EmpirePeek | null
  setEmpirePeek: (peek: EmpirePeek | null) => void
  /** The card under the pointer, for its tooltip (./CardTip.tsx). */
  cardPeek: CardPeek | null
  setCardPeek: (peek: CardPeek | null) => void
  /** An ambition hovered on an empire card: its category's standings at the last Harvest (./AmbitionTip.tsx). */
  ambitionPeek: AmbitionPeek | null
  setAmbitionPeek: (peek: AmbitionPeek | null) => void
  /** A named leader or a map artefact picked in Civilise, waiting for its area (./leaderPlacing.ts). */
  placing: Placing | null
  setPlacing: (p: Placing | null) => void
  /** The player passed on the holy war of this Civilise (./CivilisePlanner.tsx HolyWarPicker): the map stops marking its areas (./holyWarAreas.ts). Kept through the whole Civilise, a leader draw or event included. */
  holyWarPassed: boolean
  setHolyWarPassed: (passed: boolean) => void
  /** An event card's area question, open in the Orders (./EventPicker.tsx; Lior, 19 Dec 2026): the map outlines these areas and a click on one, or Enter in the ~ search, answers it. The picker sets and clears it as its question changes (not tied to the history length, so an action meanwhile keeps it). */
  eventPick: EventAreaPick | null
  setEventPick: (p: EventAreaPick | null) => void
  /** Hand cards picked for the current choice (Destiny discards, a trade card, an empire to start). */
  handPick: number[]
  setHandPick: (ids: number[]) => void
  /** The counter set picked for the empire to start (Orders.tsx StartPanel); null = the first free one. */
  startColour: string | null
  setStartColour: (set: string) => void
  /** The battle board is shown (not minimised). */
  combatOpen: boolean
  setCombatOpen: (open: boolean) => void
  /** The battle just fought, kept on the battle board until closed: its 'battle' chronicle event's seq, or null. */
  battleResult: number | null
  setBattleResult: (seq: number | null) => void
  /** The Harvest report expanded over the map (./HarvestReport.tsx): the 'harvest' chronicle event's seq, or null. */
  harvestView: number | null
  setHarvestView: (seq: number | null) => void
  name: (player: PlayerId) => string
  areaName: (area: AreaId) => string
  empireName: (id: EmpireId | 'kingdom') => string
}

export function makeQueries(state: GameState, players: SeatInfo[]) {
  const g = state.game
  return {
    ctx: contextFor(state, null),
    name: (p: PlayerId) => players.find((x) => x.id === p)?.display_name ?? state.players.find((x) => x.id === p)?.displayName ?? p,
    areaName: (id: AreaId) => g.map.areas.find((a) => a.id === id)?.name ?? id,
    empireName: (id: EmpireId | 'kingdom') => (id === 'kingdom' ? 'the kingdom' : (g.empires[id]?.name ?? g.fallen.find((e) => e.id === id)?.name ?? id)),
  }
}

/** The action of the turn the game is in, for the action track; null before the markers or after the actions. */
export function currentAction(g: GameData): ActionKind | 'markers' | 'harvest' | 'setup' | null {
  const s = g.step
  switch (s.kind) {
    case 'subdeck':
    case 'redemption':
    case 'bid':
    case 'colour':
    case 'enhancedDiscard':
      return 'setup'
    case 'draft':
    case 'markers':
    case 'cadence':
      return 'markers'
    case 'flip':
    case 'preAction':
      return s.action
    case 'heresyVote':
      return g.flipMemory?.action ?? null
    case 'startEmpire':
    case 'setup':
      return 'start'
    case 'maintain':
    case 'build':
      return 'production'
    case 'tradePartner':
    case 'trade':
      return 'trade'
    case 'move':
    case 'conflicts':
      return 'manoeuvre'
    case 'destiny':
    case 'destinyDiscard':
      return g.flipMemory?.action === 'discard' ? 'discard' : 'destiny'
    case 'civilise':
      return 'civilise'
    case 'cadenceChoice':
    case 'buyGlory':
    case 'hocking':
      return 'harvest'
    case 'gameOver':
      return null
  }
}

export const TRACK: { key: ActionKind | 'markers' | 'harvest'; label: string; letter: string }[] = [
  { key: 'markers', label: 'Place markers', letter: '•' },
  { key: 'start', label: 'Start', letter: 'S' },
  { key: 'production', label: 'Production', letter: 'P' },
  { key: 'trade', label: 'Trade', letter: 'T' },
  { key: 'manoeuvre', label: 'Manoeuvre', letter: 'M' },
  { key: 'destiny', label: 'Destiny', letter: 'D' },
  { key: 'civilise', label: 'Civilise', letter: 'C' },
  { key: 'discard', label: 'Discard', letter: 'X' },
  { key: 'harvest', label: 'Harvest', letter: 'H' },
]

/** The letters printed on event cards for when they may be played (08.002). */
export const TIMING_LETTER: Record<string, string> = { start: 'S', production: 'P', trade: 'T', manoeuvre: 'M', destiny: 'D', civilise: 'C', discard: 'X', harvest: 'H', any: '∞' }
