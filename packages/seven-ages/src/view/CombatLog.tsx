// The combat log: every round of a conflict, newest first, laid out side by side — each
// side's revealed card, the units it committed as counter shields with what
// each was worth (front line, then support), every modifier that counted, and its total —
// with the round's winner and loser marked. Used for the conflict being
// fought (ActionPanel) and for recent battles (the chronicle's 'battle'
// events carry the rounds).

import { cardById } from '../data/cards/index.ts'
import type { ChronicleEvent, ConflictBreakdown, ConflictRound, PlayerId } from '../types.ts'
import { battleAftermath, battleCardLines } from './battleCards.ts'
import { groupUnits } from './groupUnits.ts'
import { UnitStack } from './UnitShield.tsx'
import { ArtefactBadge } from './ArtefactBadge.tsx'


/** Troops not fighting this round, as small shields (or "None"). */
function SmallRow({ label, units }: { label: string; units: NonNullable<ConflictBreakdown['reserve']> }) {
  return (
    <tr>
      <td className="align-middle text-neutral-500">{label}</td>
      <td className="py-0.5" colSpan={2}>
        {units.length === 0 ? (
          <span className="text-neutral-500">None</span>
        ) : (
          <span className="flex flex-wrap items-center gap-1">
            {groupUnits(units).map(({ unit, count }, i) => (
              <UnitStack key={i} count={count} {...unit} small />
            ))}
          </span>
        )}
      </td>
    </tr>
  )
}

/** The same as a line rather than a table row, for the conflict being fought. */
export function TroopsLine({ label, units }: { label: string; units: NonNullable<ConflictBreakdown['reserve']> }) {
  return (
    <div className="flex flex-wrap items-center gap-1">
      <span className="text-neutral-500">{label}:</span>
      {units.length === 0 ? (
        <span className="text-neutral-500">None</span>
      ) : (
        groupUnits(units).map(({ unit, count }, i) => <UnitStack key={i} count={count} {...unit} small />)
      )}
    </div>
  )
}

function SideColumn({ name, role, side, outcome }: { name: string; role: string; side: ConflictRound['active']; outcome: 'wins' | 'loses' | 'tie-loses' | 'tie-survives' }) {
  const d: ConflictBreakdown | undefined = side.detail
  const badge =
    outcome === 'wins' ? <span className="rounded bg-emerald-700 px-1.5 text-[10px] font-bold uppercase text-white">Winner</span> : outcome === 'tie-survives' ? <span className="rounded bg-sky-800 px-1.5 text-[10px] font-bold uppercase text-white">Draw · Tactician saves</span> : <span className="rounded bg-rose-800 px-1.5 text-[10px] font-bold uppercase text-white">{outcome === 'tie-loses' ? 'Draw · loses units' : 'Loser'}</span>
  const card = d?.card ? cardById(d.card) : null
  return (
    <div className={`flex flex-col gap-1 rounded border p-2 ${outcome === 'wins' ? 'border-emerald-600' : outcome === 'tie-survives' ? 'border-sky-700' : 'border-rose-800'}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-neutral-200">
          <span className="text-neutral-500">{role}</span> <strong>{name}</strong>
        </span>
        {badge}
      </div>
      <table className="w-full text-[11px]">
        <tbody>
          <tr>
            <td className="text-neutral-400">Card</td>
            <td className="text-neutral-300">{card ? <>{card.empire.name} (#{card.id}) <ArtefactBadge id={card.artefact} /></> : side.card === 0 && !d ? '' : 'none'}</td>
            <td className="text-right font-semibold text-amber-200">{d ? d.cardValue : side.card}</td>
          </tr>
          {d ? (
            (['front', 'support'] as const).map((role) => {
              const us = d.units.filter((u) => u.role === role)
              if (!us.length) return null
              return (
                <tr key={role}>
                  <td className="align-middle text-neutral-400">{role === 'front' ? 'Front' : 'Support'}</td>
                  <td className="py-0.5" colSpan={2}>
                    <span className="flex flex-wrap gap-1">
                      {groupUnits(us).map(({ unit, count }, i) => (
                        <UnitStack key={i} count={count} {...unit} />
                      ))}
                    </span>
                  </td>
                </tr>
              )
            })
          ) : (
            <tr>
              <td className="text-neutral-400">Units</td>
              <td className="py-0.5" colSpan={2}>
                <span className="flex flex-wrap gap-1">
                  {groupUnits(side.units.map((t) => ({ type: t }))).map(({ unit, count }, i) => (
                    <UnitStack key={i} count={count} {...unit} />
                  ))}
                </span>
              </td>
            </tr>
          )}
          {d?.earlier ? (
            <SmallRow label="Already committed" units={d.earlier} />
          ) : (
            d?.reserve && (
              <tr>
                <td className="text-neutral-500">Already committed</td>
                <td className="text-neutral-600" colSpan={2}>not recorded for this battle</td>
              </tr>
            )
          )}
          {d?.reserve && <SmallRow label="Uncommitted" units={d.reserve} />}
          {d && d.units.length > 0 && (
            <tr className="border-t border-neutral-800">
              <td className="text-neutral-400">Units total</td>
              <td className="text-neutral-500">rounded</td>
              <td className="text-right">{d.unitTotal}</td>
            </tr>
          )}
          {d?.modifiers.map((m, i) => (
            <tr key={`m${i}`}>
              <td className="text-neutral-400">{i === 0 ? 'Modifiers' : ''}</td>
              <td className="text-neutral-300">{m.label}</td>
              <td className="text-right">{m.value ? `+${m.value}` : '—'}</td>
            </tr>
          ))}
          {side.tactician && (
            <tr>
              <td className="text-neutral-400" />
              <td className="text-neutral-300">Tactician committed</td>
              <td />
            </tr>
          )}
          <tr className="border-t border-neutral-700 text-sm">
            <td className="font-semibold text-neutral-200">Total</td>
            <td />
            <td className="text-right font-bold text-neutral-100">{side.total}</td>
          </tr>
        </tbody>
      </table>
    </div>
  )
}

/** A modifier's label beside its number, which is the ages here: "+2 later age", not "+2 2 ages ahead". */
export const told = (label: string) => (/^\d+ ages? ahead$/.test(label) ? 'later age' : label)

/**
 * One round in two lines, a side each: its total, the card, the units it sent and what else counted. On the battle board it is
 * the round just fought, so what came of it is seen before the next is decided (Lior, 30 Dec 2026: "in battle, show the last
 * round result"), and in "What happened" a battle's last.
 */
export function LastRound({ round, names, label }: { round: ConflictRound; names: { active: string; defender: string }; label: string }) {
  const outcome = round.loser === 'none' ? 'no losses' : round.loser === 'both' ? 'a draw, both lose units' : `${names[round.loser === 'active' ? 'defender' : 'active']} won`
  return (
    <section aria-label={label} className="rounded border border-neutral-700 bg-neutral-900 px-2 py-1.5 text-xs text-neutral-300">
      <div className="mb-1">
        <strong className="text-neutral-100">{label}</strong>: {outcome}
      </div>
      {(['active', 'defender'] as const).map((which) => {
        const side = round[which]
        const won = round.loser !== 'none' && round.loser !== 'both' && round.loser !== which
        const units = groupUnits(side.detail?.units ?? side.units.map((type) => ({ type })))
        const extra = side.detail?.modifiers.filter((m) => m.value) ?? []
        return (
          <div key={which} className="flex items-center gap-2 border-t border-neutral-800 py-1">
            <span className={`min-w-8 shrink-0 rounded px-1 text-center text-lg leading-7 font-black tabular-nums ${won ? 'bg-emerald-800 text-white' : 'bg-rose-900 text-rose-100'}`}>{side.total}</span>
            <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
              <strong className={won ? 'text-emerald-300' : 'text-rose-300'}>{names[which]}</strong>
              <span>card {side.detail?.cardValue ?? side.card}</span>
              {units.length ? units.map(({ unit, count }, i) => <UnitStack key={i} count={count} {...unit} small />) : <span className="text-neutral-500">no units</span>}
              {extra.map((m) => (
                <span key={m.label} className="text-neutral-400">
                  {m.value > 0 ? `+${m.value}` : `−${-m.value}`} {told(m.label)}
                </span>
              ))}
            </span>
          </div>
        )
      })}
    </section>
  )
}

export function CombatRounds({ rounds, names }: { rounds: ConflictRound[]; names: { active: string; defender: string } }) {
  return (
    <div className="flex flex-col gap-2">
      {[...rounds].reverse().map((r) => {
        const outcome = (which: 'active' | 'defender') => (r.loser === 'both' ? (r[which].tactician ? 'tie-survives' : 'tie-loses') : r.loser === which ? 'loses' : 'wins')
        return (
          <div key={r.round}>
            <div className="mb-1 flex items-center gap-3">
              <span className="text-xs font-semibold text-neutral-300">Round {r.round}</span>
              <span className="flex flex-1 items-center justify-center gap-3 rounded bg-neutral-900 px-3 py-1">
                <span className={`text-right text-sm font-semibold ${outcome('active') === 'wins' ? 'text-emerald-300' : 'text-rose-300'}`}>{names.active}</span>
                <span className={`min-w-9 rounded px-2 text-center text-2xl font-black ${outcome('active') === 'wins' ? 'bg-emerald-800 text-white' : 'bg-rose-900 text-rose-100'}`}>{r.active.total}</span>
                <span className="text-xs font-black tracking-widest text-amber-300">VS</span>
                <span className={`min-w-9 rounded px-2 text-center text-2xl font-black ${outcome('defender') === 'wins' ? 'bg-emerald-800 text-white' : 'bg-rose-900 text-rose-100'}`}>{r.defender.total}</span>
                <span className={`text-sm font-semibold ${outcome('defender') === 'wins' ? 'text-emerald-300' : 'text-rose-300'}`}>{names.defender}</span>
              </span>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <SideColumn name={names.active} role="Attacker" side={r.active} outcome={outcome('active')} />
              <SideColumn name={names.defender} role="Defender" side={r.defender} outcome={outcome('defender')} />
            </div>
          </div>
        )
      })}
    </div>
  )
}

/** The event cards played in a battle: numbered in the order they were played, with who played each and what it did. Nothing when none was. */
export function BattleCards({ event, chronicle, playerName }: { event: ChronicleEvent; chronicle: readonly ChronicleEvent[]; playerName: (id: PlayerId) => string }) {
  const cards = battleCardLines(event, chronicle)
  if (!cards.length) return null
  return (
    <section aria-label="Cards played" className="mb-2 flex flex-col gap-1">
      <h4 className="text-xs font-semibold text-neutral-300">Cards played</h4>
      <ol className="list-decimal space-y-1 pl-5 text-xs marker:text-neutral-400">
        {cards.map((c, i) => (
          <li key={i} className={`rounded border-l-2 bg-neutral-900 px-2 py-1 ${c.changed === 'yes' ? 'border-emerald-600' : c.changed === 'no' ? 'border-neutral-600' : 'border-amber-600'}`}>
            <div className="text-neutral-400">
              <strong className="text-amber-200" title={cardById(c.cardId).event.text}>
                {c.name}
              </strong>
              {c.player && ` · played by ${playerName(c.player)}`}
              {c.on && ` on ${c.on}`}
              {c.when && `, ${c.when}`}
            </div>
            {c.lines.map((l, k) => (
              <div key={k} className="text-neutral-200">
                {l}
              </div>
            ))}
          </li>
        ))}
      </ol>
    </section>
  )
}

/** What the battle changed apart from the units lost: glory, progress levels, the city, disorder… Nothing when it changed nothing else. */
export function BattleAftermath({ event, chronicle }: { event: ChronicleEvent; chronicle: readonly ChronicleEvent[] }) {
  const lines = battleAftermath(event, chronicle)
  if (!lines.length) return null
  return (
    <section aria-label="What it changed" className="mb-2 flex flex-col gap-1">
      <h4 className="text-xs font-semibold text-neutral-300">What it changed</h4>
      <ul className="space-y-1 text-xs">
        {lines.map((l) => (
          <li key={l.seq} className={`rounded border-l-2 bg-neutral-900 px-2 py-1 ${l.glory ? 'border-amber-400 font-semibold text-amber-200' : 'border-sky-600 text-neutral-200'}`}>
            {l.text}
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Recent battles from the chronicle, newest first; the newest is open. `onOpen`: show a battle's result window again. */
export function RecentBattles({ events, areaName, playerName, onOpen }: { events: ChronicleEvent[]; areaName: (id: string) => string; playerName: (id: PlayerId) => string; onOpen?: (seq: number) => void }) {
  const battles = events.filter((e) => e.kind === 'battle').slice(-3).reverse()
  if (battles.length === 0) return null
  return (
    <div className="flex flex-col gap-1 rounded border border-neutral-800 p-2">
      <div className="text-sm font-semibold text-neutral-200">Combat log</div>
      {battles.map((b, i) => {
        const d = (b.data ?? {}) as { rounds?: ConflictRound[]; sides?: { active: string; defender: string }; losses?: { active: number; defender: number }; winner?: 'active' | 'defender' | null }
        return (
          <details key={b.seq} open={i === 0} className="rounded bg-neutral-900 p-1.5">
            <summary className="cursor-pointer text-xs text-neutral-300">
              Turn {b.turn} · Battle of {b.areas?.[0] ? areaName(b.areas[0]) : '?'}
              {d.sides && (
                <span className="text-neutral-400">
                  {' '}
                  — {d.winner === null ? 'both armies destroyed' : `${d.winner === 'active' ? d.sides.active : d.sides.defender} hold the field`}
                  {d.losses ? ` (losses ${d.losses.active} / ${d.losses.defender})` : ''}
                </span>
              )}
            </summary>
            <div className="mt-1">
              {onOpen && (
                <button type="button" className="mb-2 rounded border border-neutral-600 px-2 py-1 text-xs text-neutral-200 hover:bg-neutral-800" onClick={() => onOpen(b.seq)}>
                  Open the result
                </button>
              )}
              <BattleAftermath event={b} chronicle={events} />
              <BattleCards event={b} chronicle={events} playerName={playerName} />
            </div>
            {d.rounds?.length ? <div className="mt-1"><CombatRounds rounds={d.rounds} names={d.sides ?? { active: 'Attacker', defender: 'Defender' }} /></div> : <p className="text-xs text-neutral-500">{b.text}</p>}
          </details>
        )
      })}
    </div>
  )
}
