// The in-game screen. Inside the platform (which passes its menu, chat and
// log as `platform` slots, since view.ts asks for the full window) it is the
// map table (./table/MapTable.tsx). Without them — embedded somewhere else, or
// in a test — it is the simple page below: the map, what the game is waiting
// for and the controls for it, the players and their empires, your hand, the
// log of the last action, and the Chronicle tab.

import type { GameViewProps } from '@game-platform/sdk/ui'
import { useMemo, useState } from 'react'
import { ARTEFACT_BY_ID } from '../data/artefacts.ts'
import { ageOf } from '../data/progress.ts'
import { contextFor, gameDefinition, type GameState } from '../rules.ts'
import { startAge, startOptions } from '../engine/start.ts'
import { cardById } from '../data/cards/index.ts'
import type { AreaId, GameAction, GameData, GameOptions } from '../types.ts'
import { ActionPanel } from './ActionPanel.tsx'
import { buildOptions } from './buildOptions.ts'
import { RecentBattles } from './CombatLog.tsx'
import { MapSvg, unitColour } from './Board.tsx'
import { ChroniclePanel } from './ChroniclePanel.tsx'
import { HandList } from './HandCard.tsx'
import { MovePanel, RadialUnits } from './MovePanel.tsx'
import { mapArrows, useMovePlan } from './useMovePlan.ts'
import { ReplayBar } from './table/BestMove.tsx'
import { MapTable } from './table/MapTable.tsx'
import { swatch } from './counterStripes.tsx'

const DIM_KEY = 'seven-ages:dimOthers'
const POLITICAL_KEY = 'seven-ages:politicalMap'

type Tab = 'board' | 'chronicle' | 'cards'

function stepText(state: GameState): string {
  const g = state.game
  const s = g.step
  const who = (p: string) => state.players.find((x) => x.id === p)?.displayName ?? p
  const phase = gameDefinition.describePhase(state.phase)
  if (s.kind === 'gameOver') return `Game over — ${g.ended?.reason ?? ''}`
  if ('player' in s && typeof s.player === 'string') return `Turn ${g.turn} · ${phase} · ${who(s.player)} (${s.kind})`
  return `Turn ${g.turn} · ${phase}`
}

export function GameView(props: GameViewProps<GameData, GameOptions, GameAction>) {
  const replay = props.platform?.replay
  if (replay)
    return (
      <>
        <div className="min-h-0 flex-1">
          <MapTable {...props} />
        </div>
        <ReplayBar replay={replay} name={(id) => props.players.find((p) => p.id === id)?.display_name ?? id} />
      </>
    )
  if (props.platform) return <MapTable {...props} />
  return <PageView {...props} />
}

function PageView({ state, myPlayerId, submitting, onAction }: GameViewProps<GameData, GameOptions, GameAction>) {
  const s = state as GameState
  const g = s.game
  const [tab, setTab] = useState<Tab>('board')
  const [selected, setSelected] = useState<AreaId | null>(null)
  // While building, the map shows where you still can (pink) and where you're done (grey, dashed).
  const building = useMemo(() => buildOptions(s, myPlayerId), [s, myPlayerId])
  // Starting an empire: the start areas of every card in your hand that could start now.
  const startAreas = useMemo(() => {
    if (!myPlayerId || g.step.kind !== 'startEmpire' || g.step.player !== myPlayerId) return []
    const ctx = contextFor(s, null)
    return (g.players[myPlayerId]?.hand ?? []).filter(Boolean).flatMap((id) => {
      const card = cardById(id)
      return 'age' in startAge(ctx, card) ? startOptions(ctx, card).flat() : []
    })
  }, [s, g, myPlayerId])
  // A hand card you opened: its start areas are marked and the map scrolls to them.
  const [focusCard, setFocusCard] = useState<number | null>(null)
  const [focusKey, setFocusKey] = useState(0)
  const focusAreas = focusCard ? cardById(focusCard).empire.starts : []
  const onFocusCard = (id: number | null) => {
    setFocusCard(id)
    setFocusKey((k) => k + 1)
  }
  const [dimOthers, setDimOthers] = useState(() => {
    try {
      return localStorage.getItem(DIM_KEY) !== '0'
    } catch {
      return true
    }
  })
  const toggleDim = () => {
    setDimOthers(!dimOthers)
    try {
      localStorage.setItem(DIM_KEY, dimOthers ? '0' : '1')
    } catch {
      // private mode: not remembered
    }
  }
  // Manoeuvring: the map shows the game after the queued moves and drives the plan (MovePanel).
  const moving = useMovePlan(s, myPlayerId)
  const [political, setPolitical] = useState(() => {
    try {
      return localStorage.getItem(POLITICAL_KEY) === '1'
    } catch {
      return false
    }
  })
  const togglePolitical = () => {
    setPolitical(!political)
    try {
      localStorage.setItem(POLITICAL_KEY, political ? '0' : '1')
    } catch {
      // private mode: not remembered
    }
  }
  const highlight = [...new Set([...(moving?.highlight ?? []), ...(building?.areas.filter((a) => a.choices.length).map((a) => a.id) ?? []), ...startAreas, ...focusAreas])]
  const dimmed = building?.areas.filter((a) => !a.choices.length).map((a) => a.id)
  const sel = selected ? g.map.areas.find((a) => a.id === selected) : null
  const selState = selected ? g.areas[selected] : null
  const tabButton = (t: Tab, label: string) => (
    <button className={`rounded-t px-3 py-1 text-sm ${tab === t ? 'bg-neutral-800 text-amber-200' : 'text-neutral-400'}`} onClick={() => setTab(t)}>
      {label}
    </button>
  )
  return (
    <div className="flex flex-col gap-2 text-neutral-100">
      <div className="rounded bg-neutral-900 px-3 py-2 text-sm">
        <strong>{stepText(s)}</strong>
        {g.lastEvents.length > 0 && <p className="mt-1 text-xs text-neutral-400">{g.lastEvents.join(' ')}</p>}
      </div>
      <div className="flex gap-1 border-b border-neutral-800">
        {tabButton('board', 'Board')}
        {tabButton('chronicle', `Chronicle (${g.chronicleEntries.length})`)}
        {tabButton('cards', 'Cards & reference')}
      </div>
      {tab === 'board' && (
        <div className="grid gap-3 lg:grid-cols-[2fr_1fr]">
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-2 text-xs">
              <button type="button" onClick={toggleDim} className={`rounded border px-2 py-0.5 ${dimOthers ? 'border-amber-400 bg-amber-900/50 text-amber-100' : 'border-neutral-700 text-neutral-300'}`} aria-pressed={dimOthers}>
                Dim other areas
              </button>
              <button type="button" onClick={togglePolitical} className={`rounded border px-2 py-0.5 ${political ? 'border-amber-400 bg-amber-900/50 text-amber-100' : 'border-neutral-700 text-neutral-300'}`} aria-pressed={political} title="Tint each empire's realm in its colour, with its frontier and name">
                Political map
              </button>
              {highlight.length > 0 && <span className="text-neutral-500">Pink outline: {[building && 'where you can build', moving && (moving.units.length ? 'where the chosen units can go' : !moving.origin && 'areas with units that can move'), startAreas.length && 'start areas of cards you can start', focusCard && `${cardById(focusCard).empire.name} start areas`].filter(Boolean).join(' · ')}</span>}
            </div>
            <MapSvg map={g.map} game={moving?.preview ?? g} highlight={highlight} rings={moving?.starts.map((x) => x.area)} dimmed={dimmed} dimOthers={dimOthers} focus={focusAreas} focusKey={focusKey} arrows={moving ? mapArrows(moving) : undefined} political={political} overlay={moving?.origin ? { area: moving.origin, render: (k) => <RadialUnits game={g} plan={moving} k={k} /> } : undefined} selected={moving ? moving.origin : selected} onSelect={(a) => (moving ? moving.clickArea(a) : setSelected(a === selected ? null : a))} />
            {sel && selState && (
              <div className="rounded bg-neutral-900 p-2 text-xs">
                <strong>{sel.name}</strong> ({sel.grid}) · {sel.kind === 'land' ? sel.terrain : sel.kind}
                {sel.resources?.length ? ` · ${sel.resources.join(', ')}` : ''}
                {selState.city ? ` · city ${selState.city}${selState.capitalOf ? ' (capital)' : ''}` : ''}
                {selState.fort ? ' · fort' : ''}
                {selState.disordered ? ' · DISORDERED' : ''}
                {selState.temple ? ` · temple of ${selState.temple.religion}` : ''}
                {selState.artefacts.length ? ` · ${selState.artefacts.map((a) => ARTEFACT_BY_ID[a.id]?.name ?? a.id).join(', ')}` : ''}
                <ul>
                  {Object.values(g.units)
                    .filter((u) => u.area === selected)
                    .map((u) => (
                      <li key={u.id}>
                        <span className="mr-1 inline-block h-2 w-2" style={{ background: swatch(unitColour(u.set)) }} />
                        {u.type} — {u.empireId === 'kingdom' ? 'kingdom' : g.empires[u.empireId]?.name}
                      </li>
                    ))}
                  {Object.values(g.leaders)
                    .filter((l) => l.area === selected)
                    .map((l) => (
                      <li key={l.id}>
                        ♛ {l.name} ({l.types.join(', ')}) — {g.empires[l.empireId]?.name}
                      </li>
                    ))}
                </ul>
              </div>
            )}
            {myPlayerId && s.status === 'active' && <>
              {moving && <MovePanel plan={moving} submitting={submitting} onAction={onAction} />}
              <ActionPanel state={s} me={myPlayerId} submitting={submitting} onAction={onAction} selected={selected} onSelect={setSelected} hide={moving ? (moving.plan.length ? ['MOVE', 'END_MOVEMENT', 'REMOVE_DISORDER'] : ['MOVE']) : []} />
            </>}

            <RecentBattles events={g.chronicle} areaName={(id) => g.map.areas.find((a) => a.id === id)?.name ?? id} playerName={(id) => s.players.find((p) => p.id === id)?.displayName ?? id} />
          </div>
          <Sidebar state={s} me={myPlayerId} focusCard={focusCard} onFocusCard={onFocusCard} />
        </div>
      )}
      {tab === 'chronicle' && <ChroniclePanel state={s} me={myPlayerId} submitting={submitting} onAction={onAction} />}
      {tab === 'cards' && <CardsTab state={s} me={myPlayerId} />}
    </div>
  )
}

function Sidebar({ state, me, focusCard, onFocusCard }: { state: GameState; me: string | null; focusCard: number | null; onFocusCard: (id: number | null) => void }) {
  const g = state.game
  return (
    <div className="flex flex-col gap-2 text-xs">
      {state.turnOrder.map((p) => {
        const pd = g.players[p]
        const markers = g.markers.filter((m) => m.owner === p)
        return (
          <div key={p} className={`rounded border p-2 ${state.pendingPlayerIds.includes(p) ? 'border-amber-500' : 'border-neutral-800'}`}>
            <div className="flex justify-between text-sm">
              <strong>
                {state.players.find((x) => x.id === p)?.displayName ?? p}
                {g.firstPlayer === p ? ' ⚑' : ''}
              </strong>
              <span>
                glory {pd.glory < 0 ? '?' : pd.glory} · {pd.hand.length} cards · {pd.colour ?? '—'}
              </span>
            </div>
            {Object.values(g.empires)
              .filter((e) => e.owner === p)
              .map((e) => (
                <div key={e.id} className="mt-1 border-t border-neutral-800 pt-1">
                  <span className="mr-1 inline-block h-2 w-2" style={{ background: swatch(unitColour(e.counterSet)) }} />
                  <strong>{e.name}</strong> — age {ageOf(e.level)} (level {e.level}), money {e.money}
                  {e.elites ? `, ${e.elites} elite` : ''}
                  {e.cardArtefacts.length > 0 && <div className="text-neutral-400">{e.cardArtefacts.map((a) => ARTEFACT_BY_ID[a]?.name ?? a).join(', ')}</div>}
                  <div className="text-neutral-500">
                    {markers
                      .filter((m) => m.empireId === e.id)
                      .map((m) => (m.flipped ? `${m.usedAs ?? m.face} (used)` : m.hidden ? 'marker (hidden)' : `${m.face} (face-down)`))
                      .join(', ')}
                  </div>
                </div>
              ))}
            {markers.some((m) => !m.empireId) && (
              <div className="text-neutral-500">
                In front: {markers
                  .filter((m) => !m.empireId)
                  .map((m) => (m.flipped ? `${m.usedAs} (used)` : m.hidden ? 'hidden' : m.face))
                  .join(', ')}
              </div>
            )}
            {p === me && pd.hand.length > 0 && (
              <div className="mt-2 border-t border-neutral-800 pt-1">
                <HandList state={state} hand={pd.hand} focused={focusCard} onFocus={onFocusCard} />
              </div>
            )}
          </div>
        )
      })}
      {g.fallen.length > 0 && <div className="text-neutral-500">Fallen: {g.fallen.map((e) => e.name).join(', ')}</div>}
      {Object.keys(g.blueMarkers).length > 0 && <div className="text-neutral-400">Blue markers: {Object.entries(g.blueMarkers).map(([id, l]) => `${ARTEFACT_BY_ID[id]?.name ?? id} @${l}`).join(', ')}</div>}
    </div>
  )
}

function CardsTab({ state, me }: { state: GameState; me: string | null }) {
  const hand = me ? state.game.players[me]?.hand ?? [] : []
  if (hand.length === 0) return <p className="text-xs text-neutral-400">No cards in hand.</p>
  return <HandList state={state} hand={hand} expanded />
}
