// The in-game screen: the map, what the game is waiting for and the
// controls for it, the players and their empires, your hand, the log of the
// last action, and the Chronicle tab.

import type { GameViewProps } from '@game-platform/sdk/ui'
import { useState } from 'react'
import { ARTEFACT_BY_ID } from '../data/artefacts.ts'
import { cardById } from '../data/cards/index.ts'
import { ageOf } from '../data/progress.ts'
import { gameDefinition, type GameState } from '../rules.ts'
import type { AreaId, GameAction, GameData, GameOptions } from '../types.ts'
import { ActionPanel } from './ActionPanel.tsx'
import { MapSvg, unitColour } from './Board.tsx'
import { ChroniclePanel } from './ChroniclePanel.tsx'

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

export function GameView({ state, myPlayerId, submitting, onAction }: GameViewProps<GameData, GameOptions, GameAction>) {
  const s = state as GameState
  const g = s.game
  const [tab, setTab] = useState<Tab>('board')
  const [selected, setSelected] = useState<AreaId | null>(null)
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
            <MapSvg map={g.map} game={g} selected={selected} onSelect={(a) => setSelected(a === selected ? null : a)} />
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
                        <span className="mr-1 inline-block h-2 w-2" style={{ background: unitColour(u.set) }} />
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
            {myPlayerId && s.status === 'active' && <ActionPanel state={s} me={myPlayerId} submitting={submitting} onAction={onAction} selected={selected} onSelect={setSelected} />}
          </div>
          <Sidebar state={s} me={myPlayerId} />
        </div>
      )}
      {tab === 'chronicle' && <ChroniclePanel state={s} me={myPlayerId} submitting={submitting} onAction={onAction} />}
      {tab === 'cards' && <CardsTab state={s} me={myPlayerId} />}
    </div>
  )
}

function Sidebar({ state, me }: { state: GameState; me: string | null }) {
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
                  <span className="mr-1 inline-block h-2 w-2" style={{ background: unitColour(e.counterSet) }} />
                  <strong>{e.name}</strong> — level {e.level} (age {ageOf(e.level)}), money {e.money}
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
              <ul className="mt-1 text-neutral-300">
                {pd.hand.map((c, i) => (
                  <li key={`${c}-${i}`}>{c ? `#${c} ${cardById(c).empire.name} / ${ARTEFACT_BY_ID[cardById(c).artefact]?.name} / ${cardById(c).event.name} (${cardById(c).value})` : 'hidden'}</li>
                ))}
              </ul>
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
  const g = state.game
  const hand = me ? g.players[me]?.hand ?? [] : []
  return (
    <div className="grid gap-2 text-xs md:grid-cols-2">
      {hand.filter(Boolean).map((id, i) => {
        const c = cardById(id)
        const a = ARTEFACT_BY_ID[c.artefact]
        return (
          <div key={`${id}-${i}`} className="rounded border border-neutral-700 p-2">
            <div className="text-sm font-semibold">
              #{c.id} {c.empire.name} <span className="text-neutral-400">value {c.value}</span>
            </div>
            <div>
              Ages {c.empire.ages.join(', ')} · set-up {c.empire.setup} · starts {c.empire.starts.join(', ')} · money {c.empire.money} · trade {c.empire.trade} · leaders {c.empire.leaders}
            </div>
            <div>Glory: {c.empire.glory.map((x) => `${x.kind}${x.n ?? ''}${x.region ? `:${x.region}` : ''}${x.religion ? `:${x.religion}` : ''}${x.resource ? `:${x.resource}` : ''}`).join(' ')}</div>
            <div className="text-emerald-300">
              Artefact: {a?.name} ({a?.colour}
              {a?.ages ? `, ages ${a.ages.join('-')}` : ''}){a?.condition ? ` — ${a.condition}` : ''}
            </div>
            <div className="text-sky-300">
              Event: {c.event.name} — {c.event.text}
            </div>
          </div>
        )
      })}
      {hand.length === 0 && <p className="text-neutral-400">No cards in hand.</p>}
    </div>
  )
}
