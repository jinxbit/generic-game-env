// The controls for whatever the game is waiting for: one small form per kind
// of action the viewer could submit now (actionForms.ts), plus "quick
// choices" — complete actions the test bot (bots.ts) would consider, checked
// against the rules first — so most decisions are one click.

import { useMemo, useState } from 'react'
import { candidateMoves } from '../bots.ts'
import { gameDefinition, type GameState } from '../rules.ts'
import type { AreaId, GameAction, MarkerFace, PlayerId } from '../types.ts'
import { cardLabel, FACE_OPTIONS, RELIGION_OPTIONS, specsFor, UNIT_TYPE_OPTIONS, type ActionSpec, type Field } from './actionForms.ts'
import { createRandom } from '@game-platform/sdk'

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
    case 'TRADE_WITH':
      return `Trade with ${a.partner === 'deck' ? 'the deck' : g.empires[a.partner]?.name}`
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

export function ActionPanel({ state, me, submitting, onAction, selected, onSelect }: { state: GameState; me: PlayerId; submitting: boolean; onAction: (a: GameAction) => void; selected: AreaId | null; onSelect: (a: AreaId | null) => void }) {
  const g = state.game
  const specs = specsFor(g, me)
  const quick = useMemo(() => {
    try {
      return candidateMoves(state, me)
        .filter((a) => {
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
  }, [state, me])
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
      {specs.map((spec) => (
        <SpecForm key={`${g.step.kind}-${spec.type}-${spec.label}`} spec={spec} state={state} me={me} submitting={submitting} onAction={onAction} selected={selected} onSelect={onSelect} />
      ))}
    </div>
  )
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
  return (
    <fieldset className="rounded border border-neutral-800 p-2">
      <legend className="px-1 text-sm font-semibold text-neutral-200">{spec.label}</legend>
      {spec.help && <p className="mb-1 text-xs text-neutral-400">{spec.help}</p>}
      <div className="flex flex-wrap items-end gap-2">
        {spec.fields.map((f) => (
          <FieldInput key={f.key} field={f} value={values[f.key]} onChange={(v) => set(f.key, v)} state={state} me={me} selected={selected} onSelect={onSelect} />
        ))}
        <button className={button} disabled={submitting} onClick={submit}>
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
    <label className="flex flex-col gap-1 text-xs text-neutral-400">
      {field.label}
      {child}
    </label>
  )
  const select = (opts: { value: string; label: string }[]) =>
    label(
      <select className={input} value={String(value ?? '')} onChange={(e) => onChange(e.target.value)}>
        <option value="">—</option>
        {opts.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>,
    )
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
    case 'area':
      return label(
        <select className={input} value={String(value ?? selected ?? '')} onChange={(e) => onChange(e.target.value)}>
          <option value="">— (click the map)</option>
          {g.map.areas.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>,
      )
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
      const units = Object.values(g.units).filter((u) => (!selected || u.area === selected) && (u.empireId === 'kingdom' || g.empires[u.empireId]?.owner === me))
      return label(
        <div className="flex max-h-40 flex-col gap-0.5 overflow-auto">
          {!selected && <span className="text-neutral-500">Select an area on the map to list its units.</span>}
          {units.map((u) => (
            <label key={u.id} className="flex items-center gap-1 text-neutral-200">
              <input type="checkbox" checked={chosen.includes(u.id)} onChange={(e) => onChange(e.target.checked ? [...chosen, u.id] : chosen.filter((x) => x !== u.id))} />
              {u.type} ({u.empireId === 'kingdom' ? 'kingdom' : g.empires[u.empireId]?.name}) {u.aboard ? '— aboard' : ''}
            </label>
          ))}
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

/** PLACE_MARKERS: one marker per empire plus markers in front of you. */
function MarkerForm({ state, me, prompt, submitting, onAction }: { state: GameState; me: PlayerId; prompt: number; submitting: boolean; onAction: (a: GameAction) => void }) {
  const g = state.game
  const mine = Object.values(g.empires).filter((e) => e.owner === me)
  const [faces, setFaces] = useState<Record<string, MarkerFace>>({})
  const [loose, setLoose] = useState<MarkerFace[]>(['start'])
  const placements = [...mine.map((e) => ({ empireId: e.id as string | null, face: faces[e.id] ?? 'production' })), ...loose.map((f) => ({ empireId: null, face: f }))]
  return (
    <fieldset className="rounded border border-neutral-800 p-2">
      <legend className="px-1 text-sm font-semibold text-neutral-200">Place your action markers (secret)</legend>
      <div className="flex flex-col gap-1">
        {mine.map((e) => (
          <label key={e.id} className="flex items-center gap-2 text-sm text-neutral-200">
            <span className="w-40">{e.name}</span>
            <select className={input} value={faces[e.id] ?? 'production'} onChange={(ev) => setFaces({ ...faces, [e.id]: ev.target.value as MarkerFace })}>
              {FACE_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
        ))}
        {loose.map((f, i) => (
          <label key={i} className="flex items-center gap-2 text-sm text-neutral-200">
            <span className="w-40">In front of you</span>
            <select className={input} value={f} onChange={(ev) => setLoose(loose.map((x, j) => (j === i ? (ev.target.value as MarkerFace) : x)))}>
              {FACE_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
            <button className="text-xs text-neutral-400" onClick={() => setLoose(loose.filter((_, j) => j !== i))}>
              remove
            </button>
          </label>
        ))}
        <div className="flex gap-2">
          <button className="rounded border border-neutral-600 px-2 text-xs text-neutral-300" onClick={() => setLoose([...loose, 'destiny'])}>
            + marker in front of you
          </button>
          <button className={button} disabled={submitting} onClick={() => onAction({ type: 'PLACE_MARKERS', playerId: me, prompt, placements })}>
            Place markers
          </button>
        </div>
      </div>
    </fieldset>
  )
}
