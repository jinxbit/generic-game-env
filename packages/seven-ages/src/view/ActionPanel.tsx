// The controls for whatever the game is waiting for: one small form per kind
// of action the viewer could submit now (actionForms.ts), plus "quick
// choices" — complete actions the test bot (bots.ts) would consider, checked
// against the rules first — so most decisions are one click.

import { useMemo, useState } from 'react'
import { candidateMoves } from '../bots.ts'
import { cardById } from '../data/cards/index.ts'
import { contextFor, gameDefinition, type GameState } from '../rules.ts'
import { commitChoices } from '../engine/conflict.ts'
import type { AreaId, GameAction, MarkerFace, PlayerId } from '../types.ts'
import { CombatRounds, TroopsLine } from './CombatLog.tsx'
import { groupUnits } from './groupUnits.ts'
import { UnitShield } from './UnitShield.tsx'
import { statsOf } from '../engine/query.ts'
import { nonEmpireAllowance } from '../engine/turn.ts'
import { buildOptions, type BuildChoice, type BuildOptions } from './buildOptions.ts'
import { cardLabel, FACE_OPTIONS, RELIGION_OPTIONS, specsFor, UNIT_TYPE_OPTIONS, type ActionSpec, type Field } from './actionForms.ts'
import { createRandom } from '@game-platform/sdk'
import { ArtefactBadge } from './ArtefactBadge.tsx'

const input = 'rounded border border-neutral-700 bg-neutral-900 px-2 py-1 text-sm text-neutral-100'
const button = 'rounded bg-amber-700 px-3 py-1 text-sm font-medium text-white hover:bg-amber-600 disabled:opacity-40'

type Values = Record<string, unknown>

function describeQuick(state: GameState, a: GameAction): string {
  const g = state.game
  const area = (id: string) => g.map.areas.find((x) => x.id === id)?.name ?? id
  switch (a.type) {
    case 'FLIP':
      return `Flip ${g.markers.find((m) => m.id === a.markerId)?.face} on ${g.empires[g.markers.find((m) => m.id === a.markerId)?.empireId ?? '']?.name ?? 'no empire'}`
    case 'START_EMPIRE':
      return `Start ${cardLabel(a.cardId)} (${a.counterSet})`
    case 'BUILD':
      return `Build ${a.unitType} in ${area(a.area)}`
    case 'MOVE':
      return `Move ${a.unitIds.length} unit(s) to ${area(a.path[a.path.length - 1])}`
    case 'MOVES':
      return `Move ${a.moves.length} stack(s)`
    case 'TRADE_WITH':
      return `Trade with ${a.partner === 'deck' ? 'the deck' : g.empires[a.partner]?.name}`
    case 'TRADE_BACK':
      return 'Choose another trade partner'
    case 'TRADE_CARD':
      return `Trade card: ${typeof a.cardId === 'number' ? cardLabel(a.cardId) : a.cardId}`
    case 'BID':
      return `Bid ${cardLabel(a.cardId)}`
    case 'URBANISE':
      return `Urbanise ${a.areas.map(area).join(', ')}`
    case 'PLAY_ARTEFACT':
      return `Play artefact ${cardLabel(a.cardId)} on ${g.empires[a.empireId]?.name}`
    case 'SETUP_CAPITAL':
      return `Capital in ${area(a.area)}`
    case 'RESOLVE_CONFLICT':
      return `Resolve the conflict in ${area(a.area)}`
    case 'COMMIT':
      return `Commit ${a.unitIds.length} unit(s)`
    case 'PLACE_MARKERS':
      return `Place markers: ${a.placements.map((p) => `${p.face}→${p.empireId ? g.empires[p.empireId]?.name : 'front'}`).join(', ')}`
    default:
      return a.type.toLowerCase().replace(/_/g, ' ')
  }
}

export function ActionPanel({ state, me, submitting, onAction, selected, onSelect, hide = [] }: { state: GameState; me: PlayerId; submitting: boolean; onAction: (a: GameAction) => void; selected: AreaId | null; onSelect: (a: AreaId | null) => void; hide?: GameAction['type'][] }) {
  const g = state.game
  const building = useMemo(() => buildOptions(state, me), [state, me])
  // The build panel offers every legal build itself; leave those out of the generic forms and quick choices.
  // Options that can't apply right now (a Tactician you don't have, a nuke you can't destroy) aren't shown.
  const choices = g.step.kind === 'conflicts' && g.step.conflict?.sub === 'commit' ? commitChoices(contextFor(state, null), me) : null
  const specs = specsFor(g, me)
    .filter((spec) => !building || !['BUILD', 'BUILD_FORT', 'SETUP_LEADER'].includes(spec.type))
    .filter((spec) => !hide.includes(spec.type))
    .map((spec) => (spec.type === 'COMMIT' ? { ...spec, fields: spec.fields.filter((f) => (f.key === 'tactician' ? choices?.tactician : f.key === 'destroyNuke' ? choices?.destroyNuke : true)) } : spec))
  const quick = useMemo(() => {
    try {
      return candidateMoves(state, me)
        .filter((a) => {
          if (a.type === 'BUILD' || hide.includes(a.type)) return false
          try {
            return gameDefinition.applyAction(state, a, createRandom('ui-probe', state.actionHistory.length)).ok
          } catch {
            return false
          }
        })
        .slice(0, 10)
    } catch {
      return []
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, me, hide.join()])
  if (!state.pendingPlayerIds.includes(me)) return <p className="text-sm text-neutral-400">Waiting for {state.pendingPlayerIds.map((p) => state.players.find((x) => x.id === p)?.displayName ?? p).join(', ') || 'nobody'}.</p>
  return (
    <div className="flex flex-col gap-3">
      {quick.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {quick.map((a, i) => (
            <button key={i} className="rounded border border-amber-700 px-2 py-1 text-xs text-amber-200 hover:bg-amber-900/40 disabled:opacity-40" disabled={submitting} onClick={() => onAction(a)}>
              {describeQuick(state, a)}
            </button>
          ))}
        </div>
      )}
      {g.step.kind === 'conflicts' && g.step.conflict && <ConflictPanel state={state} me={me} />}
      {building && <BuildPanel options={building} me={me} submitting={submitting} onAction={onAction} selected={selected} onSelect={onSelect} />}
      {specs.map((spec) => (
        <SpecForm key={`${g.step.kind}-${spec.type}-${spec.label}`} spec={spec} state={state} me={me} submitting={submitting} onAction={onAction} selected={selected} onSelect={onSelect} />
      ))}
      {g.step.kind === 'conflicts' && g.step.conflict && g.step.conflict.log.length > 0 && (
        <div className="rounded border border-neutral-800 p-2">
          <div className="mb-1 text-sm font-semibold text-neutral-300">Previous rounds</div>
          <CombatRounds rounds={g.step.conflict.log} names={{ active: sideLabel(state, g.step.conflict.active.empireId), defender: sideLabel(state, g.step.conflict.defender.empireId) }} />
        </div>
      )}
    </div>
  )
}

/**
 * Building: pick an area (a button here, or a highlighted area on the map),
 * then click a unit to build one there at once. The unit buttons are always
 * shown, and enabled once an area is chosen where that unit can be built. Only legal areas and units
 * are offered; an area where nothing more can be built is greyed out.
 */
function BuildPanel({ options, me, submitting, onAction, selected, onSelect }: { options: BuildOptions; me: PlayerId; submitting: boolean; onAction: (a: GameAction) => void; selected: AreaId | null; onSelect: (a: AreaId | null) => void }) {
  const area = options.areas.find((a) => a.id === selected) ?? null
  // Every unit buildable somewhere, always shown; a button works once an area where it's legal is chosen.
  const all: BuildChoice[] = []
  for (const a of options.areas) for (const c of a.choices) if (!all.some((x) => x.kind === c.kind && x.id === c.id)) all.push(c)
  const choose = (c: BuildChoice) => {
    if (!area) return
    if (c.kind === 'unit') onAction({ type: 'BUILD', playerId: me, unitType: c.id, area: area.id, count: 1 })
    else if (c.kind === 'fort') onAction({ type: 'BUILD_FORT', playerId: me, area: area.id })
    else onAction({ type: 'SETUP_LEADER', playerId: me, name: c.id, area: area.id })
  }
  return (
    <fieldset className="rounded border border-amber-800 p-2">
      <legend className="px-1 text-sm font-semibold text-neutral-200">
        {options.inSetup ? 'Build starting units' : 'Build'} · {options.empireName} · treasury <span className="text-amber-300">{options.money}</span>
      </legend>
      <p className="mb-1 text-xs text-neutral-400">Choose where to build (or click a highlighted area on the map), then click a unit to build one there.</p>
      <div className="flex flex-wrap gap-1">
        {options.areas.map((a) => {
          const full = a.choices.length === 0
          const isSel = a.id === area?.id
          return (
            <button
              key={a.id}
              type="button"
              onClick={() => onSelect(isSel ? null : a.id)}
              className={`rounded border px-2 py-1 text-xs ${isSel ? 'border-amber-400 bg-amber-900/50 text-amber-100' : full ? 'border-neutral-800 text-neutral-600 line-through' : 'border-pink-500/70 text-neutral-100 hover:bg-neutral-800'}`}
              title={full ? 'Nothing more can be built here' : `${a.choices.length} option(s)`}
            >
              {a.name} <span className="text-neutral-500">({a.grid})</span>
            </button>
          )
        })}
      </div>
      {selected && !area && <p className="mt-1 text-xs text-neutral-500">You can’t build in the area selected on the map.</p>}
      <div className="mt-2 flex flex-wrap gap-1">
        {all.map((c) => {
          const here = area?.choices.find((x) => x.kind === c.kind && x.id === c.id)
          return (
            <button key={`${c.kind}-${c.id}`} type="button" className={button} disabled={submitting || !here} onClick={() => here && choose(here)} title={!area ? 'Choose an area first' : here ? undefined : `Can’t be built in ${area.name}`}>
              {c.name}
              {c.kind !== 'leader' && <span className="ml-1 font-normal opacity-80">· {(here ?? c).cost}</span>}
            </button>
          )
        })}
        {all.length === 0 && <span className="text-xs text-neutral-500">Nothing more can be built.</span>}
      </div>
      {area && area.choices.length === 0 && <p className="mt-1 text-xs text-neutral-500">Nothing more can be built in {area.name}.</p>}
    </fieldset>
  )
}

function sideLabel(state: GameState, empireId: string): string {
  return empireId === 'kingdom' ? 'The kingdom' : (state.game.empires[empireId]?.name ?? empireId)
}

/**
 * The conflict being resolved: who fights whom, the card you picked from the
 * deck (you look at it before committing units, 06.033; the other side's
 * stays face-down until both have committed). The rounds already fought are
 * listed under the forms, newest first.
 */
function ConflictPanel({ state, me }: { state: GameState; me: PlayerId }) {
  const g = state.game
  const s = g.step
  if (s.kind !== 'conflicts' || !s.conflict) return null
  const c = s.conflict
  const name = (side: { empireId: string }) => (side.empireId === 'kingdom' ? 'the kingdom' : (g.empires[side.empireId]?.name ?? side.empireId))
  const area = g.map.areas.find((a) => a.id === c.area)?.name ?? c.area
  const drawn = c.sub === 'redraw' || c.sub === 'commit'
  const troops = (us: (typeof g.units)[string][]) => us.map((u) => ({ type: u.type, set: u.set, front: statsOf(u).front, support: statsOf(u).support }))
  const cardBox = (side: typeof c.active, label: string) => {
    const mine = side.player === me
    const card = mine && side.card ? cardById(side.card) : null
    return (
      <div className={`flex items-center gap-2 rounded border p-1.5 ${mine ? 'border-amber-600' : 'border-neutral-700'}`}>
        <div className={`flex h-12 w-9 shrink-0 items-center justify-center rounded text-lg font-bold ${card ? 'bg-amber-100 text-neutral-900' : 'bg-neutral-700 text-neutral-400'}`}>{card ? card.value : drawn ? '?' : '–'}</div>
        <div className="min-w-0 text-xs">
          <div className="font-semibold text-neutral-100">
            {label}: {name(side)} {mine && <span className="text-amber-300">(you)</span>}
          </div>
          <div className="text-neutral-400">
            {!drawn ? 'no card yet' : card ? <>Your card: #{card.id} {card.empire.name} <ArtefactBadge id={card.artefact} /> — value {card.value}{side.redrawn ? ' (picked again)' : ''}</> : side.card === null && mine ? 'no card (the deck is empty)' : 'card face-down until both sides commit'}
          </div>
          <div className="text-neutral-500">
            Conflict disorder:{' '}
            {side.conflictDisorder > 0 ? (
              <span className="rounded bg-rose-800 px-1.5 font-semibold text-white" title="Each marker gives the opponent the best front plus best support value among its own committed units (06.044)">
                {side.conflictDisorder} marker{side.conflictDisorder > 1 ? 's' : ''}
              </span>
            ) : (
              'none'
            )}
          </div>
          <TroopsLine label="Already committed" units={troops(side.setAside.map((id) => g.units[id]).filter(Boolean))} />
          <TroopsLine label="Uncommitted" units={troops(Object.values(g.units).filter((u) => u.area === c.area && u.empireId === side.empireId && !side.setAside.includes(u.id)))} />
        </div>
      </div>
    )
  }
  return (
    <fieldset className="rounded border border-rose-800 p-2">
      <legend className="px-1 text-sm font-semibold text-neutral-200">
        Conflict in {area} · round {c.round}
      </legend>
      <div className="grid gap-1 sm:grid-cols-2">
        {cardBox(c.active, 'Attacker')}
        {cardBox(c.defender, 'Defender')}
      </div>
    </fieldset>
  )
}

/** Fields answered by one choice, which the rules can't take empty (a list of units or a path may be). */
const ONE_CHOICE: Field['kind'][] = ['card', 'select', 'empire', 'myEmpire', 'unitType', 'religion', 'face', 'leader', 'area', 'text', 'number']

/** The labels of the fields still to fill in before the form can be sent. */
function missingFields(fields: Field[], values: Values, selected: AreaId | null): string[] {
  return fields.filter((f) => !f.optional && ONE_CHOICE.includes(f.kind) && (values[f.key] === undefined || values[f.key] === '') && !(f.kind === 'area' && selected)).map((f) => f.label)
}

function SpecForm({ spec, state, me, submitting, onAction, selected, onSelect }: { spec: ActionSpec; state: GameState; me: PlayerId; submitting: boolean; onAction: (a: GameAction) => void; selected: AreaId | null; onSelect: (a: AreaId | null) => void }) {
  const [values, setValues] = useState<Values>(() => Object.fromEntries(spec.fields.filter((f) => f.default !== undefined).map((f) => [f.key, f.default])))
  const set = (k: string, v: unknown) => setValues((old) => ({ ...old, [k]: v }))
  if (spec.type === 'PLACE_MARKERS') return <MarkerForm state={state} me={me} prompt={spec.fixed?.prompt as number} submitting={submitting} onAction={onAction} />
  const submit = () => {
    const body: Values = { ...spec.fixed }
    for (const f of spec.fields) {
      let v = values[f.key]
      if (v === undefined || v === '') {
        if (f.kind === 'bool') v = false
        else if (f.kind === 'cards' || f.kind === 'units' || f.kind === 'path') v = []
        else if (f.kind === 'numbers') v = {}
        else if (f.kind === 'area' && selected) v = selected
        else if (f.optional) continue
      }
      if (f.kind === 'card' || f.kind === 'number' || (f.kind === 'select' && ['middle', 'discard'].includes(f.key))) v = v === undefined || v === '' ? undefined : Number(v)
      if (spec.type === 'TRADE_CARD' && f.key === 'cardId' && v !== 'deck' && v !== 'none') v = Number(v)
      if (v !== undefined) body[f.key] = v
    }
    onAction({ ...body, type: spec.type, playerId: me } as GameAction)
  }
  const missing = missingFields(spec.fields, values, selected)
  return (
    <fieldset className="rounded border border-neutral-800 p-2">
      <legend className="px-1 text-sm font-semibold text-neutral-200">{spec.label}</legend>
      {spec.help && <p className="mb-1 text-xs text-neutral-400">{spec.help}</p>}
      <div className="flex flex-wrap items-end gap-2">
        {spec.fields.map((f) => (
          <FieldInput key={f.key} field={f} value={values[f.key]} onChange={(v) => set(f.key, v)} state={state} me={me} selected={selected} onSelect={onSelect} />
        ))}
        <button className={button} disabled={submitting || missing.length > 0} title={missing.length ? `Still to choose: ${missing.join(', ')}` : undefined} onClick={submit}>
          {spec.fields.length ? 'Submit' : spec.label}
        </button>
      </div>
    </fieldset>
  )
}

function FieldInput({ field, value, onChange, state, me, selected, onSelect }: { field: Field; value: unknown; onChange: (v: unknown) => void; state: GameState; me: PlayerId; selected: AreaId | null; onSelect: (a: AreaId | null) => void }) {
  const g = state.game
  const hand = g.players[me]?.hand ?? []
  const label = (child: React.ReactNode) => (
    <div className="flex flex-col gap-1 text-xs text-neutral-400">
      {field.label}
      {child}
    </div>
  )
  // Every choice on screen as a button (no dropdowns); click again to clear.
  const select = (opts: { value: string; label: string }[]) => label(<Chips options={opts} value={value === undefined ? '' : String(value)} onChange={onChange} />)
  const myEmpires = Object.values(g.empires).filter((e) => e.owner === me)
  switch (field.kind) {
    case 'select':
      return select(field.options ?? [])
    case 'face':
      return select(FACE_OPTIONS)
    case 'religion':
      return select(RELIGION_OPTIONS)
    case 'unitType':
      return select(UNIT_TYPE_OPTIONS)
    case 'card':
      return select(hand.map((c) => ({ value: String(c), label: cardLabel(c) })))
    case 'empire':
      return select(Object.values(g.empires).map((e) => ({ value: e.id, label: e.name })))
    case 'myEmpire':
      return select(myEmpires.map((e) => ({ value: e.id, label: e.name })))
    case 'leader':
      return select(Object.values(g.leaders).filter((l) => g.empires[l.empireId]?.owner === me).map((l) => ({ value: l.id, label: `${l.name} (${g.empires[l.empireId]?.name})` })))
    case 'area': {
      // Areas your empires hold, plus whatever is selected on the map.
      const mine = new Set(Object.entries(g.areas).filter(([, a]) => a.heldBy && g.empires[a.heldBy]?.owner === me).map(([id]) => id))
      if (selected) mine.add(selected)
      const opts = g.map.areas.filter((a) => mine.has(a.id)).map((a) => ({ value: a.id, label: a.name }))
      return label(
        <div className="flex flex-col gap-1">
          <Chips options={opts} value={String(value ?? selected ?? '')} onChange={(v) => (onChange(v), onSelect((v as string) || null))} />
          <span className="text-neutral-500">…or click any area on the map.</span>
        </div>,
      )
    }
    case 'number':
      return label(<input type="number" className={`${input} w-20`} value={value === undefined ? '' : String(value)} onChange={(e) => onChange(e.target.value === '' ? undefined : Number(e.target.value))} />)
    case 'bool':
      return (
        <label className="flex items-center gap-1 text-xs text-neutral-300">
          <input type="checkbox" checked={Boolean(value)} onChange={(e) => onChange(e.target.checked)} />
          {field.label}
        </label>
      )
    case 'text':
      return label(<input className={input} value={String(value ?? '')} onChange={(e) => onChange(e.target.value)} />)
    case 'longText':
      return label(<textarea className={`${input} h-24 w-full`} value={String(value ?? '')} onChange={(e) => onChange(e.target.value)} />)
    case 'cards': {
      const chosen = (value as number[] | undefined) ?? []
      return label(
        <div className="flex flex-col gap-0.5">
          {hand.map((c, i) => (
            <label key={`${c}-${i}`} className="flex items-center gap-1 text-neutral-200">
              <input type="checkbox" checked={chosen.includes(c)} onChange={(e) => onChange(e.target.checked ? [...chosen, c] : chosen.filter((x) => x !== c))} />
              {cardLabel(c)}
            </label>
          ))}
        </div>,
      )
    }
    case 'units': {
      const chosen = (value as string[] | undefined) ?? []
      // Committing to a conflict: the units of your side in the conflict area, not yet set aside.
      const c = g.step.kind === 'conflicts' ? g.step.conflict : null
      const side = c ? ([c.active, c.defender].find((x) => x.player === me && !x.ready) ?? null) : null
      const where = c ? c.area : selected
      const units = Object.values(g.units).filter((u) => (!where || u.area === where) && (side ? u.empireId === side.empireId && !side.setAside.includes(u.id) : u.empireId === 'kingdom' || g.empires[u.empireId]?.owner === me))
      return label(
        <div className="flex max-h-60 flex-col gap-0.5 overflow-auto">
          {!where && <span className="text-neutral-500">Select an area on the map to list its units.</span>}
          {/* Identical units are one shield with a count; click it to commit one more of them (past all of them it goes back to none), − to take one back. */}
          <div className="flex flex-wrap gap-2">
            {groupUnits(units.map((u) => ({ type: u.type, set: u.set, front: statsOf(u).front, support: statsOf(u).support, id: u.id, aboard: Boolean(u.aboard) }))).map(({ unit }) => {
              const same = units.filter((u) => u.type === unit.type && u.set === unit.set && statsOf(u).front === unit.front && statsOf(u).support === unit.support)
              const picked = same.filter((u) => chosen.includes(u.id))
              const free = same.filter((u) => !chosen.includes(u.id))
              return (
                <span key={unit.id} className={`inline-flex items-center gap-1 rounded p-0.5 ${picked.length ? 'bg-amber-900/40 ring-2 ring-amber-400' : ''}`}>
                  <span className="text-sm font-bold text-neutral-200">{same.length}×</span>
                  <button type="button" aria-pressed={picked.length > 0} onClick={() => onChange(free.length ? [...chosen, free[0].id] : chosen.filter((x) => !picked.some((u) => u.id === x)))} className="rounded hover:brightness-110" title={free.length ? 'Commit one more' : 'All committed — click to go back to none'}>
                    <UnitShield type={unit.type} set={unit.set} front={unit.front} support={unit.support} tag={picked.length ? `${picked.length}/${same.length}` : undefined} />
                  </button>
                  {picked.length > 0 && (
                    <button type="button" className="rounded border border-neutral-600 px-1.5 text-xs text-neutral-200" onClick={() => onChange(chosen.filter((x) => x !== picked[picked.length - 1].id))} aria-label="Commit one fewer">
                      −
                    </button>
                  )}
                </span>
              )
            })}
          </div>
        </div>,
      )
    }
    case 'path': {
      const path = (value as string[] | undefined) ?? []
      const name = (id: string) => g.map.areas.find((a) => a.id === id)?.name ?? id
      return label(
        <div className="flex items-center gap-1">
          <span className="text-neutral-200">{path.length ? path.map(name).join(' → ') : 'empty'}</span>
          <button className="rounded border border-neutral-600 px-1 text-xs" disabled={!selected} onClick={() => selected && (onChange([...path, selected]), onSelect(null))}>
            + selected area
          </button>
          <button className="rounded border border-neutral-600 px-1 text-xs" onClick={() => onChange([])}>
            clear
          </button>
        </div>,
      )
    }
    case 'numbers': {
      const v = (value as Record<string, number> | undefined) ?? {}
      return label(
        <div className="flex flex-wrap gap-2">
          {myEmpires.map((e) => (
            <label key={e.id} className="flex items-center gap-1 text-neutral-200">
              {e.name}
              <input type="number" min={0} className={`${input} w-16`} value={v[e.id] ?? 0} onChange={(ev) => onChange({ ...v, [e.id]: Number(ev.target.value) })} />
            </label>
          ))}
        </div>,
      )
    }
  }
}

/** A set of options as buttons; the chosen one is highlighted, clicking it again clears it. */
function Chips({ options, value, onChange }: { options: { value: string; label: string }[]; value: string; onChange: (v: unknown) => void }) {
  if (options.length === 0) return <span className="text-neutral-500">nothing to choose</span>
  return (
    <div className="flex max-w-full flex-wrap gap-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(value === o.value ? '' : o.value)}
          className={`rounded border px-2 py-0.5 text-xs ${value === o.value ? 'border-amber-400 bg-amber-900/50 text-amber-100' : 'border-neutral-700 text-neutral-200 hover:bg-neutral-800'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

/** PLACE_MARKERS: one marker per empire plus markers in front of you. */
function MarkerForm({ state, me, prompt, submitting, onAction }: { state: GameState; me: PlayerId; prompt: number; submitting: boolean; onAction: (a: GameAction) => void }) {
  const g = state.game
  const mine = Object.values(g.empires).filter((e) => e.owner === me)
  const [faces, setFaces] = useState<Record<string, MarkerFace>>({})
  // Only as many markers in front of you as the rules allow: none once you hold your maximum of empires (01.003).
  const allowance = nonEmpireAllowance(contextFor(state, null), me)
  const [loose, setLoose] = useState<MarkerFace[]>(allowance > 0 ? ['start'] : [])
  const placements = [...mine.map((e) => ({ empireId: e.id as string | null, face: faces[e.id] ?? 'production' })), ...loose.map((f) => ({ empireId: null, face: f }))]
  return (
    <fieldset className="rounded border border-neutral-800 p-2">
      <legend className="px-1 text-sm font-semibold text-neutral-200">Place your action markers (secret)</legend>
      <div className="flex flex-col gap-1">
        {mine.map((e) => (
          <div key={e.id} className="flex items-center gap-2 text-sm text-neutral-200">
            <span className="w-40">{e.name}</span>
            <Chips options={FACE_OPTIONS} value={faces[e.id] ?? 'production'} onChange={(v) => v && setFaces({ ...faces, [e.id]: v as MarkerFace })} />
          </div>
        ))}
        {loose.map((f, i) => (
          <div key={i} className="flex items-center gap-2 text-sm text-neutral-200">
            <span className="w-40">In front of you</span>
            <Chips options={FACE_OPTIONS} value={f} onChange={(v) => v && setLoose(loose.map((x, j) => (j === i ? (v as MarkerFace) : x)))} />
            <button className="text-xs text-neutral-400" onClick={() => setLoose(loose.filter((_, j) => j !== i))}>
              remove
            </button>
          </div>
        ))}
        <div className="flex gap-2">
          {loose.length < allowance && (
            <button className="rounded border border-neutral-600 px-2 text-xs text-neutral-300" onClick={() => setLoose([...loose, 'destiny'])}>
              + marker in front of you
            </button>
          )}
          <button className={button} disabled={submitting} onClick={() => onAction({ type: 'PLACE_MARKERS', playerId: me, prompt, placements })}>
            Place markers
          </button>
        </div>
      </div>
    </fieldset>
  )
}
