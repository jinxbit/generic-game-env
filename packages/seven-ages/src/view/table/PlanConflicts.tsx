// The conflicts a planned manoeuvre leads to, in the plan under its moves
// (Lior, 24 Dec 2026): for each area where the moving empire will stand with
// someone else once movement ends — by the plan or by moves already sent —
// both sides next to each other: the units, the leaders there, every modifier
// known now, and what they add up to before the cards.
//
// All of it is the engine's own arithmetic (previewConflict,
// ../../engine/conflict.ts) on the planner's preview. Of another player's
// stack only the top counter shows, as on the map, and the rest as a number;
// nothing here reads more, whatever the client happens to hold (hotseat).

import { statsOf, UNIT_TYPE } from '../../engine/query.ts'
import { previewConflict, type ConflictPreviewSide } from '../../engine/conflict.ts'
import { areasWithConflict } from '../../engine/manoeuvre.ts'
import type { Ctx } from '../../engine/context.ts'
import type { Unit } from '../../types.ts'
import { unitColour } from '../Board.tsx'
import { LeaderChip, LeaderTags } from '../LeaderTags.tsx'
import { ink } from '../MapPieces.tsx'
import type { MovePlan } from '../useMovePlan.ts'
import { UnitIcon } from '../unitIcons.tsx'
import { areaHover } from './areaHover.ts'
import type { Table } from './context.ts'

const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '')

export function PlanConflicts({ t, p }: { t: Table; p: MovePlan }) {
  const ctx: Ctx = { ...t.ctx, g: p.preview }
  const e = p.preview.empires[p.empireId]
  if (p.source !== 'manoeuvre' || !e) return null
  const fights = areasWithConflict(ctx, e).flatMap((area) => {
    const c = previewConflict(ctx, area, t.me)
    return c ? [{ area, ...c }] : []
  })
  if (!fights.length) return null
  return (
    <section className="mt-1.5 border-t border-neutral-800 pt-1.5" aria-label="Combat to come">
      <div className="mb-1 text-[11px] text-neutral-400">
        <strong className="text-rose-200">Combat to come</strong>, first round, if every unit shown is committed. Each side also adds a card.
      </div>
      <div className="flex flex-col gap-1.5">
        {fights.map((f) => (
          <div key={f.area} role="group" aria-label={`Combat in ${t.areaName(f.area)}`} className="rounded border border-rose-900/70 bg-rose-950/20 p-1.5">
            <div className="mb-1 font-semibold text-neutral-100" {...areaHover(t, f.area)}>
              {t.areaName(f.area)}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Side t={t} side={f.active} role="Attacker" />
              <Side t={t} side={f.defender} role="Defender" />
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}

function Side({ t, side, role }: { t: Table; side: ConflictPreviewSide; role: string }) {
  const d = side.detail
  const set = side.who === 'kingdom' ? 'kingdom' : t.g.empires[side.who]?.counterSet
  // Each kind of unit once, at the values it counts here.
  const kinds: { type: string; set?: string; front: number; support: number; count: number }[] = []
  for (const u of d.units) {
    const front = u.front ?? 0
    const support = u.support ?? 0
    const hit = kinds.find((k) => k.type === u.type && k.set === u.set && k.front === front && k.support === support)
    if (hit) hit.count++
    else kinds.push({ type: u.type, set: u.set, front, support, count: 1 })
  }
  return (
    <div className="min-w-0 text-[11px] text-neutral-300" role="group" aria-label={`${role}: ${t.empireName(side.who)}`}>
      <div className="flex items-center gap-1">
        <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: set ? unitColour(set) : undefined }} />
        <strong className="truncate text-neutral-100">{t.empireName(side.who)}</strong>
      </div>
      <div className="text-[10px] text-neutral-500">{role}</div>
      <ul className="my-0.5 flex flex-col gap-0.5">
        {kinds.map((k) => {
          const fill = unitColour(k.set ?? 'kingdom')
          const printed = statsOf({ type: k.type, set: k.set ?? 'kingdom' } as Unit)
          const changed = printed.front !== k.front || printed.support !== k.support
          return (
            <li key={`${k.type}|${k.set}|${k.front}|${k.support}`} className="flex items-center gap-1">
              <svg width={16} height={16} overflow="visible" className={`shrink-0 ${k.count > 1 ? 'mr-1' : ''}`} aria-hidden>
                <UnitIcon type={k.type} x={0} y={0} size={16} fill={fill} ink={ink(fill)} count={k.count} />
              </svg>
              <span className="min-w-0">
                {k.count > 1 && <span className="sr-only">{k.count} × </span>}
                {UNIT_TYPE[k.type]?.name ?? k.type}{' '}
                <span className="whitespace-nowrap tabular-nums" title={`Front ${k.front}, support ${k.support}`}>
                  <strong className={changed ? 'text-amber-300' : 'text-neutral-100'}>
                    {k.front}-{k.support}
                  </strong>
                  {changed && <span className="text-neutral-500"> (printed {printed.front}-{printed.support})</span>}
                </span>
              </span>
            </li>
          )
        })}
        {side.hidden > 0 && (
          <li className="flex items-center gap-1 text-neutral-400">
            <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-sm border border-dashed border-neutral-500 text-[10px]" aria-hidden>
              ?
            </span>
            {side.hidden} hidden unit{side.hidden === 1 ? '' : 's'}
          </li>
        )}
      </ul>
      {side.leaders.map((l) => (
        <div key={l.id} className="flex flex-wrap items-center gap-0.5">
          <LeaderChip named={l.named} types={l.types} name={l.name} /> {l.named ? l.name : 'Leader'} <LeaderTags types={l.types} full />
        </div>
      ))}
      <dl className="mt-0.5 border-t border-neutral-800 pt-0.5">
        <Row label={side.hidden ? 'units seen' : 'units'} value={String(d.unitTotal)} />
        {d.modifiers.map((m) => (
          <Row key={m.label} label={m.label} value={signed(m.value)} />
        ))}
        <div className="flex justify-between gap-2 border-t border-neutral-800 font-semibold text-neutral-50">
          <dt>Before the card</dt>
          <dd className="tabular-nums">
            {d.total}
            {side.hidden > 0 && <span className="text-neutral-400"> + ?</span>}
          </dd>
        </div>
      </dl>
      {side.notes.map((n) => (
        <p key={n} className="mt-0.5 text-[10px] text-amber-200/80">
          {n}
        </p>
      ))}
    </div>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-2">
      <dt className="min-w-0">{label}</dt>
      <dd className="shrink-0 tabular-nums">{value}</dd>
    </div>
  )
}
