// The conflicts a planned manoeuvre — or a new empire's set-up build in
// start areas where others stand (03.015) — leads to, in the plan under its list
// (Lior, 24 Dec 2026): for each area where the moving empire will stand with
// someone else once movement (or the build) ends — by the plan or by moves already sent —
// both sides next to each other: the units, the leaders there, every modifier
// known now, and what they add up to before the cards. A rule that hangs on
// what is committed or hidden counts only when it is certain; otherwise it is
// a reminder under the numbers.
//
// The same boxes head each choice of "Which conflict first?" once movement is over
// (./Orders.tsx ConflictOrders), and an area's details show the box of the
// conflict to come there (./HoverCard.tsx, Lior, 26 Dec 2026).
//
// All of it is the engine's own arithmetic (previewConflict,
// ../../engine/conflict.ts) on the planner's preview. Of another player's
// stack only the top counter shows, as on the map, and the rest as a number
// with the range of strength they could add (../../engine/strengthRange.ts);
// nothing here reads more, whatever the client happens to hold (hotseat).

import type { ReactNode } from 'react'
import { statsOf, UNIT_TYPE } from '../../engine/query.ts'
import { previewConflict, type ConflictPreviewSide } from '../../engine/conflict.ts'
import { areasWithConflict } from '../../engine/manoeuvre.ts'
import type { Ctx } from '../../engine/context.ts'
import type { AreaId, EmpireId, GameData, Unit } from '../../types.ts'
import { unitColour } from '../Board.tsx'
import { LeaderChip, LeaderTags } from '../LeaderTags.tsx'
import { ink } from '../MapPieces.tsx'
import { UnitIcon } from '../unitIcons.tsx'
import { areaHover } from './areaHover.ts'
import type { Table } from './context.ts'
import { swatch } from '../counterStripes.tsx'

/** "8 to 18", or one figure when both ends are the same. */
const span = (low: string | number, high: string | number) => (low === high ? String(low) : `${low} to ${high}`)
const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '')

/** `g`: the game as the plan leaves it; `empireId`: whose plan it is. */
export function PlanConflicts({ t, g, empireId }: { t: Table; g: GameData; empireId: EmpireId }) {
  const ctx: Ctx = { ...t.ctx, g }
  const e = g.empires[empireId]
  if (!e) return null
  const fights = areasWithConflict(ctx, e)
  if (!fights.length) return null
  return (
    <section className="mt-1.5 border-t border-neutral-800 pt-1.5" aria-label="Combat to come">
      <div className="mb-1 text-[11px] text-neutral-400">
        <strong className="text-rose-200">Combat to come</strong>, first round, all units committed, before cards
      </div>
      <div className="flex flex-col gap-1.5">
        {fights.map((area) => (
          <ConflictBox key={area} t={t} ctx={ctx} area={area}>
            <span className="font-semibold text-neutral-100" {...areaHover(t, area)}>
              {t.areaName(area)}
            </span>
          </ConflictBox>
        ))}
      </div>
    </section>
  )
}

/**
 * The conflict to come in one area, for its details: the same box as in the
 * plan, on the area as the plan leaves it (`t.viewCtx`). Only for the player
 * whose empire is moving, setting up or choosing which conflict to fight
 * first, and null where that empire meets nobody.
 */
export function AreaConflict({ t, area }: { t: Table; area: AreaId }) {
  const ctx = t.viewCtx
  const s = ctx.g.step
  if (t.past || !t.me || (s.kind !== 'move' && s.kind !== 'setup' && s.kind !== 'conflicts')) return null
  const e = ctx.g.empires[s.empireId]
  if (e?.owner !== t.me) return null
  // Once movement is over, only the conflicts still to be fought.
  if (s.kind === 'conflicts' ? !s.areas.includes(area) : !areasWithConflict(ctx, e).includes(area)) return null
  if (!previewConflict(ctx, area, t.me)) return null
  return (
    <div className="my-1">
      <ConflictBox t={t} ctx={ctx} area={area}>
        <strong className="text-rose-200">Combat to come</strong>
        <span className="text-[11px] text-neutral-400">, first round, all units committed, before cards</span>
      </ConflictBox>
    </div>
  )
}

/** One contested area under its heading (`children`: its name, or the button that fights it first), both sides next to each other. */
export function ConflictBox({ t, ctx, area, children }: { t: Table; ctx: Ctx; area: AreaId; children: ReactNode }) {
  const c = previewConflict(ctx, area, t.me)
  return (
    <div role="group" aria-label={`Combat in ${t.areaName(area)}`} className="rounded border border-rose-900/70 bg-rose-950/20 p-1.5">
      <div className="mb-1 text-xs">{children}</div>
      {c && (
        <div className="grid grid-cols-2 gap-2">
          <Side t={t} side={c.active} role="Attacker" />
          <Side t={t} side={c.defender} role="Defender" />
        </div>
      )}
    </div>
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
        <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: set ? swatch(unitColour(set)) : undefined }} />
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
        {side.range && <Row label={side.hidden === 1 ? 'hidden unit' : 'hidden units'} value={span(signed(side.range.low - d.total) || '0', signed(side.range.high - d.total) || '0')} />}
        <div className="flex justify-between gap-2 border-t border-neutral-800 font-semibold text-neutral-50">
          <dt>Before the card</dt>
          <dd className="tabular-nums">
            {side.range ? span(side.range.low, side.range.high) : d.total}
            {side.hidden > 0 && !side.range && <span className="text-neutral-400"> + ?</span>}
          </dd>
        </div>
      </dl>
      {side.range && <p className="mt-0.5 text-[10px] text-neutral-500">Hidden: weakest to strongest possible.</p>}
      {side.notes.map((n) => (
        <p key={n} className="mt-0.5 text-[10px] text-amber-200/80">
          {n}
        </p>
      ))}
      {side.reminders.length > 0 && (
        <div className="mt-1 border-l-2 border-sky-700 pl-1.5 text-[10px] text-sky-200/90">
          <div className="font-semibold">May apply</div>
          <ul className="flex flex-col gap-0.5" aria-label="May apply">
            {side.reminders.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </div>
      )}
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
