// The Empires dock: every player with their empires. Your own empires are
// cards — name in its counter colour, level and age, the treasury (the
// biggest number), religion and government, and the action marker on it
// (its face, or "used as …"); the empire acting right now is lit. Other
// players are folded to one line (glory, cards, empires) and open on a click.
// Collapsed, the dock is a strip of colour chips (EmpireChips).

import { useState } from 'react'
import { ARTEFACT_BY_ID } from '../../data/artefacts.ts'
import { cardById } from '../../data/cards/index.ts'
import { ageOf } from '../../data/progress.ts'
import { governmentOf, religionsOf } from '../../engine/query.ts'
import type { Empire, EmpireId, PlayerId } from '../../types.ts'
import { unitColour } from '../Board.tsx'
import { SpecialText } from '../SpecialText.tsx'
import type { Table } from './context.ts'

/** The empire the step is about (building, moving, trading…), if any. */
export function actingEmpire(t: Table): EmpireId | null {
  const s = t.g.step
  if ('empireId' in s && typeof s.empireId === 'string') return s.empireId
  if (s.kind === 'trade') return s.trade.empireId
  if ('marker' in s && typeof s.marker === 'string') return t.g.markers.find((m) => m.id === s.marker)?.empireId ?? null
  return null
}

const FACE_LETTER: Record<string, string> = { start: 'S', production: 'P', trade: 'T', manoeuvre: 'M', destiny: 'D', civilise: 'C', discard: 'X', wild: 'W' }

function markerText(t: Table, e: Empire): string {
  const m = t.g.markers.find((x) => x.empireId === e.id)
  if (!m) return 'no marker'
  if (m.flipped) return m.usedAs ? `used: ${m.usedAs}` : 'used'
  if (m.hidden) return 'marker placed'
  return `marker ${FACE_LETTER[m.face] ?? m.face} · ${m.face}`
}

function EmpireCard({ t, e, acting }: { t: Table; e: Empire; acting: boolean }) {
  const religions = religionsOf(e)
  const gov = governmentOf(e)
  return (
    <div className={`rounded border p-2 ${acting ? 'border-amber-400 bg-amber-950/40 ring-1 ring-amber-400/50' : 'border-neutral-800 bg-neutral-900'}`}>
      <div className="flex items-center gap-2">
        <span className="h-3 w-3 shrink-0 rounded-sm ring-1 ring-black/40" style={{ background: unitColour(e.counterSet) }} />
        <strong className="truncate text-sm text-neutral-100">{e.name}</strong>
        {acting && <span className="ml-auto rounded bg-amber-600 px-1 text-[10px] font-semibold text-white">acting</span>}
      </div>
      <div className="mt-1 flex items-end justify-between gap-2">
        <div className="text-xs text-neutral-400">
          Level <strong className="text-neutral-200">{e.level}</strong> · Age <strong className="text-neutral-200">{ageOf(e.level)}</strong>
          {e.elites ? ` · ${e.elites} elite` : ''}
        </div>
        <div className="text-right leading-none">
          <span className="text-[10px] text-neutral-500 uppercase">Treasury</span>
          <div className="text-xl font-bold text-amber-300">${e.money}</div>
        </div>
      </div>
      {(religions.length > 0 || gov) && (
        <div className="mt-1 text-xs text-neutral-300">
          {religions.map((r) => r[0].toUpperCase() + r.slice(1)).join(', ')}
          {religions.length > 0 && gov ? ' · ' : ''}
          {gov ? (ARTEFACT_BY_ID[gov]?.name ?? gov) : ''}
        </div>
      )}
      {cardById(e.cardId).empire.specialText && (
        <div className="mt-1 text-[11px] leading-snug">
          <SpecialText card={cardById(e.cardId)} on={Boolean(t.g.specials)} compact />
        </div>
      )}
      <div className="mt-1 text-[11px] text-neutral-500">{markerText(t, e)}</div>
    </div>
  )
}

function PlayerBlock({ t, p, acting }: { t: Table; p: PlayerId; acting: EmpireId | null }) {
  const own = p === t.me
  const [open, setOpen] = useState(own)
  const pd = t.g.players[p]
  const empires = Object.values(t.g.empires).filter((e) => e.owner === p)
  const seat = t.players.find((x) => x.id === p)
  const loose = t.g.markers.filter((m) => m.owner === p && !m.empireId)
  const isActing = empires.some((e) => e.id === acting)
  return (
    <section className={`rounded border ${t.state.pendingPlayerIds.includes(p) ? 'border-amber-500/70' : 'border-neutral-800'}`}>
      <button type="button" className="flex w-full items-center gap-2 px-2 py-1.5 text-left" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: seat?.color ?? '#888' }} />
        <strong className="truncate text-sm">{t.name(p)}{own ? ' (you)' : ''}</strong>
        {t.g.firstPlayer === p && <span title="First player">⚑</span>}
        <span className="ml-auto shrink-0 text-xs text-neutral-400">
          {pd?.glory < 0 ? '?' : pd?.glory} glory · {pd?.hand.length ?? 0} cards · {empires.length} emp.
        </span>
        <span className="text-xs text-neutral-500">{open ? '▾' : '▸'}</span>
      </button>
      {!open && isActing && <div className="px-2 pb-1 text-[11px] text-amber-300">acting: {t.empireName(acting!)}</div>}
      {open && (
        <div className="flex flex-col gap-1.5 px-2 pb-2">
          {empires.map((e) => (
            <EmpireCard key={e.id} t={t} e={e} acting={e.id === acting} />
          ))}
          {empires.length === 0 && <p className="text-xs text-neutral-500">No empire in play.</p>}
          {loose.length > 0 && <p className="text-[11px] text-neutral-500">In front: {loose.map((m) => (m.flipped ? `${m.usedAs ?? m.face} (used)` : m.hidden ? 'hidden' : m.face)).join(', ')}</p>}
        </div>
      )}
    </section>
  )
}

export function EmpiresPanel({ t }: { t: Table }) {
  const acting = actingEmpire(t)
  const order = [...t.state.turnOrder].sort((a, b) => (a === t.me ? -1 : b === t.me ? 1 : 0))
  return (
    <div className="flex flex-col gap-2 text-sm">
      {order.map((p) => (
        <PlayerBlock key={p} t={t} p={p} acting={acting} />
      ))}
      {t.g.fallen.length > 0 && <p className="text-xs text-neutral-500">Fallen: {t.g.fallen.map((e) => e.name).join(', ')}</p>}
    </div>
  )
}

/** The collapsed Empires dock: one chip per empire in its colour, the acting one ringed. */
export function EmpireChips({ t, onOpen }: { t: Table; onOpen: () => void }) {
  const acting = actingEmpire(t)
  return (
    <button type="button" onClick={onOpen} className="flex h-full w-full flex-col items-center gap-1.5 py-2" title="Show the empires">
      {t.state.turnOrder.flatMap((p) =>
        Object.values(t.g.empires)
          .filter((e) => e.owner === p)
          .map((e) => <span key={e.id} title={`${e.name} (${t.name(p)}) · $${e.money}`} className={`h-4 w-4 rounded-sm ${e.id === acting ? 'ring-2 ring-amber-300' : 'ring-1 ring-black/50'}`} style={{ background: unitColour(e.counterSet) }} />),
      )}
      <span className="mt-auto text-xs text-neutral-500 [writing-mode:vertical-rl]">Empires ▸</span>
    </button>
  )
}
