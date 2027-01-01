// The battle board: a conflict being fought, over the map. Two columns, the
// attacker's and the defender's; a header with the round and the modifiers
// that count; the last round, with both cards and what each side sent; your card (only yours — the other
// side's stays face-down until both have committed).
//
// Committing: your troops in the area sit in three zones — front line,
// support, held back. Click a shield to move one unit along: held back →
// front → support → held back (past the last it wraps to none committed).
// "Add all units" moves every unit out of held back at once, in the best front
// line, and "Clear all" holds them all back again; neither sends anything:
// Commit does (Lior, 23 Dec 2026).
// At sea the land units aboard are on the board too, on both sides, and a ship and those it carries go in and are held back together,
// as the rules ask (06.049); each may still stand in the front line or in support (Lior, 1 Jan 2027: the board left them out, so a
// laden ship could not be committed at all). Under a shield stands what it carries, or that it is aboard.
// The front line starts as the engine's own best one (bestFront) and follows
// your clicks once you move a unit out of it; COMMIT sends `front` only then.
// Shields show each unit's front and support as it counts here (commitValues:
// a galley in a forest is 1/0, not its printed 2/1), with a note naming
// the terrain penalty. The total is previewed live with every modifier (previewCommit).
// What counts whichever units are sent (elites, a later age, the land, a
// crossing, a fort...) stands under each side's name from the start
// (standingModifiers; Lior, 30 Dec 2026), and until a unit is picked the total is
// your card and those: "Before units". The other side's shields are as big as
// yours, so their values can be read on a phone (Lior, 30 Dec 2026). Losses
// are taken automatically (weakest first), and every round goes to the
// Combat tab. Retreat, when the rules offer it, is a plan too: the areas
// units may fall back to are lit, each kind of unit has its destination
// (the first one by default) as buttons, and Retreat sends them all. Minimise (or Esc) to look at the map; the Orders panel
// brings the board back. When the battle ends, the board stays up with its
// result (BattleResult: winner, losses, an elite marker it earned, the cards played and what each did, every round) until Close or Esc.
// On a phone both stop above the corner button (./MapTable.tsx MobileTable).
//
// Every decision of a battle is made here (Lior, 26 Dec 2026: two windows to
// decide in were annoying). A card asked for first (a window before a round or
// a retreat, a reaction, an artefact's question) is the Orders' own question
// (./Orders.tsx CardQuestion) shown at the foot of the board, and the board's
// other decisions wait for it. Minimised, the question is in the Orders, so an
// event's area can still be picked with the whole map in view.
//
// Keyboard play (../keyHints.tsx): while the board or the result is up it is
// the keyed region (priority over the Orders, even when they mount after it), so its buttons wear the key badges and the Orders' come
// back when it is minimised or closed. Each zone's shields are pinned to a
// keyboard row, so their keys hold as units move between zones: held back on
// the bottom row Z X C, front line on the digits, support on Q W E (the other
// buttons get A S D); each press moves one unit along like a click; their badge sits on the shield's
// corner (data-key-corner) so it doesn't shift the shield. Enter commits (or
// closes the result); Minimise keeps Esc and gets no key of its own.

import { useMemo, useRef, useState, type ReactNode } from 'react'
import { cardById } from '../../data/cards/index.ts'
import { bestFront, commitChoices, commitValues, pendingBribe, pendingRedrawSide, pendingRetreatSide, previewCommit, retreatOptions, standingModifiers, type StandingModifier } from '../../engine/conflict.ts'
import { statsOf } from '../../engine/query.ts'
import type { AreaId, ChronicleEvent, ConflictRound, ConflictSide, Unit, UnitId } from '../../types.ts'
import { BattleAftermath, BattleCards, CombatRounds, LastRound, told } from '../CombatLog.tsx'
import { problem } from '../probe.ts'
import { LeaderChip, LeaderTags } from '../LeaderTags.tsx'
import { UnitShield } from '../UnitShield.tsx'
import { ArtefactBadge } from '../ArtefactBadge.tsx'
import type { ActionBody, Table } from './context.ts'
import { BattleElite } from './EliteComing.tsx'
import { battleEndings } from '../battleCards.ts'
import { areaHover } from './areaHover.ts'
import { cardAsked } from './Orders.tsx'
import { choiceMark } from '../alongside.ts'
import { undone } from '../undone.ts'
import { useKeyHints } from '../keyHints.tsx'

type Zone = 'front' | 'support' | 'held'

/** What is told under a unit's shield in a battle at sea: what it carries, or that it is aboard a ship. */
const lading = (u: Unit, all: Record<UnitId, Unit>): string => {
  if (u.aboard) return 'aboard'
  const n = Object.values(all).filter((x) => x.aboard === u.id).length
  return n ? `carries ${n}` : ''
}

function Lading({ text }: { text: string }) {
  return text ? <span className="block text-center text-[10px] text-neutral-300">{text}</span> : null
}

/** Units in `ids` grouped by what they look like (type, counter set, what `note` tells of them, values — as they count here when `valueOf` is given). */
function groups(units: Unit[], valueOf: (u: Unit) => { front: number; support: number } = statsOf, note: (u: Unit) => string = () => ''): Unit[][] {
  const out: Unit[][] = []
  for (const u of units) {
    const s = valueOf(u)
    const hit = out.find((g) => g[0].type === u.type && note(g[0]) === note(u) && g[0].set === u.set && valueOf(g[0]).front === s.front && valueOf(g[0]).support === s.support)
    if (hit) hit.push(u)
    else out.push([u])
  }
  return out
}

/** What the board asks of the table: little enough that a battle can be fought without one (../battles/BattlesPage.tsx). */
export type BattleTable = Pick<Table, 'state' | 'g' | 'ctx' | 'me' | 'myTurn' | 'submitting' | 'act' | 'setPeek' | 'centre' | 'combatOpen' | 'setCombatOpen' | 'battleResult' | 'setBattleResult' | 'name' | 'areaName' | 'empireName'>

const FRAME = 'flex flex-col overflow-hidden rounded-xl border border-rose-800'
/** Over the map, clear of the phone's corner button. */
const OVER_MAP = `pointer-events-auto absolute inset-x-4 top-4 z-30 mx-auto max-h-[calc(100%-5rem)] max-w-4xl bg-neutral-950/95 shadow-2xl min-[900px]:max-h-[calc(100%-2rem)] ${FRAME}`
/** With no map under it: as high as its page leaves it. */
const ALONE = `max-h-full min-h-0 w-full bg-neutral-950 ${FRAME}`

/**
 * A battle fought for practice, where the board is the whole page: `facts` stand under each side's name (there are no map and
 * empire cards to look at), and a finished battle's result ends with `next`, the buttons for what to fight then.
 */
export interface Practice {
  facts: { active: ReactNode; defender: ReactNode }
  next: ReactNode
}

/**
 * `question`: what a card asks before the battle goes on (./Orders.tsx CardQuestion).
 * With `practice` there is nothing to minimise the board to, or to close its result for.
 */
export function CombatBoard({ t, question, practice }: { t: BattleTable; question?: ReactNode; practice?: Practice }) {
  const s = t.g.step
  const c = s.kind === 'conflicts' ? s.conflict : null
  const at = choiceMark(t.state, t.me)
  // The plan for this commit: units committed, and the front line if you set one.
  const [plan, setPlan] = useState<{ at: string; committed: UnitId[]; front: UnitId[] | null; tactician: boolean }>({ at, committed: [], front: null, tactician: false })
  // Pirate State (c98): take a lost ship or 3 money if this sea battle is won.
  const [prize, setPrize] = useState<'ship' | 'money'>('ship')
  // Conflict cards in play for your side (rules version 12): Kamikaze, Outflank, Sun of Austerlitz, Reinforcements.
  const [cardPlan, setCardPlan] = useState<{ at: string; kamikaze: boolean; outflank: boolean; force: UnitId[]; reinforce: AreaId | null }>({ at, kamikaze: false, outflank: false, force: [], reinforce: null })
  // After an Undo of this commit (or retreat), start from what was undone.
  const again = undone(t.state, t.me, 'COMMIT')
  const againRetreat = undone(t.state, t.me, 'RETREAT')
  const draft = plan.at === at ? plan : again && c && again.prompt === c.prompt ? { at, committed: again.unitIds, front: again.front ?? null, tactician: again.tactician } : { at, committed: [], front: null, tactician: false }
  // Where each retreating unit goes (unset: the first area it may go to).
  const [retreatPlan, setRetreatPlan] = useState<{ at: string; to: Record<UnitId, AreaId> }>({ at, to: {} })
  const retreatTo = retreatPlan.at === at ? retreatPlan.to : (againRetreat?.to ?? {})
  // Esc minimises the board: the table's hotkey registry (TopBar.tsx).
  const mine = c ? ([c.active, c.defender].find((x) => x.player === t.me && !x.ready) ?? null) : null
  const free = useMemo(() => (c && mine ? Object.values(t.g.units).filter((u) => u.area === c.area && u.empireId === mine.empireId && !mine.setAside.includes(u.id)) : []), [c, mine, t.g.units])
  // A battle just fought: its result stays up until closed (before any next battle's board).
  const result = t.battleResult !== null ? t.g.chronicle.find((e) => e.seq === t.battleResult && e.kind === 'battle') : undefined
  // A card asked for first (a window before a round or a retreat, a reaction): the board asks that alone meanwhile.
  const interrupted = cardAsked(t)
  const ref = useRef<HTMLDivElement>(null)
  useKeyHints(ref, Boolean(c && t.combatOpen && !result), 1)
  if (result) return <BattleResult t={t} event={result} practice={practice} />
  if (!c) return null
  const committing = c.sub === 'commit' && mine !== null && !interrupted
  // Your units' values as they count in this conflict (terrain, specials, cards), not as printed.
  const here = committing && t.me ? commitValues(t.ctx, t.me, free.map((u) => u.id)) : null
  const valueOf = (u: Unit) => here?.values[u.id] ?? statsOf(u)
  const autoFront = bestFront(draft.committed.map((id) => ({ id, ...valueOf(t.g.units[id]) })))
  const front = draft.front ?? autoFront
  const zoneOf = (id: UnitId): Zone => (!draft.committed.includes(id) ? 'held' : front.includes(id) ? 'front' : 'support')
  const preview = committing && t.me ? previewCommit(t.ctx, t.me, draft.committed, draft.front ?? undefined) : null
  const choices = committing && t.me ? commitChoices(t.ctx, t.me) : null
  const note = (u: Unit) => lading(u, t.g.units)
  /** The unit and those that are sent in, or held back, with it: a ship and the units it carries (before rules version 54 the ship may go alone). */
  const together = (u: Unit, sending: boolean): UnitId[] => {
    const ship = u.aboard ?? u.id
    const all = free.filter((x) => x.id === ship || x.aboard === ship).map((x) => x.id)
    if (t.g.printedCombat) return all
    return sending ? [...new Set([ship, u.id])].filter((id) => all.includes(id)) : u.aboard ? [u.id] : all
  }
  const step = (u: Unit) => {
    const z = zoneOf(u.id)
    if (z === 'held') {
      const more = together(u, true).filter((id) => !draft.committed.includes(id))
      setPlan({ ...draft, committed: [...draft.committed, ...more], front: draft.front ? [...draft.front, ...more] : null })
    } else if (z === 'front') setPlan({ ...draft, front: front.filter((x) => x !== u.id) })
    else {
      const back = together(u, false)
      setPlan({ ...draft, committed: draft.committed.filter((x) => !back.includes(x)), front: front.filter((x) => !back.includes(x)) })
    }
  }
  const cp = cardPlan.at === at ? cardPlan : { at, kamikaze: false, outflank: false, force: [], reinforce: null }
  const reinforce = cp.reinforce ? (choices?.reinforce.find((r) => r.from === cp.reinforce) ?? null) : null
  const outflank = cp.outflank ? free.filter((u) => !draft.committed.includes(u.id)).map((u) => u.id) : []
  const commit: ActionBody = {
    type: 'COMMIT',
    prompt: c.prompt,
    unitIds: [...draft.committed, ...(reinforce?.unitIds ?? [])],
    tactician: draft.tactician,
    ...(draft.front && !reinforce ? { front: draft.front } : {}),
    ...(choices?.prize ? { prize } : {}),
    ...(cp.kamikaze ? { kamikaze: true } : {}),
    ...(outflank.length ? { outflank } : {}),
    ...(cp.force.length ? { force: cp.force } : {}),
    ...(reinforce ? { reinforce } : {}),
  }
  const commitWhy = t.me && committing ? problem(t.state, { ...commit, playerId: t.me } as never) : null
  const last = c.log[c.log.length - 1]
  const retreatSide = pendingRetreatSide(c)
  const myRetreat = !interrupted && retreatSide && c[retreatSide].player === t.me
  const retreating = myRetreat ? Object.values(t.g.units).filter((u) => u.area === c.area && u.empireId === c[retreatSide].empireId) : []
  const retreatGroups = [...new Set(retreating.map((u) => u.coast?.sea))].flatMap((sea) => groups(retreating.filter((u) => u.coast?.sea === sea))).map((g) => ({ units: g, options: retreatOptions(t.ctx, c.area, g[0]) }))
  const destOf = (g: { units: Unit[]; options: AreaId[] }) => retreatTo[g.units[0].id] ?? g.options[0]
  const to: Record<UnitId, AreaId> = {}
  for (const g of retreatGroups) if (destOf(g)) for (const u of g.units) to[u.id] = destOf(g)
  const bribe = pendingBribe(t.ctx, c)
  const myBribe = !interrupted && bribe && c[bribe.side].player === t.me
  const redrawSide = pendingRedrawSide(c)
  const myRedraw = !interrupted && redrawSide && c[redrawSide].player === t.me
  const name = (side: ConflictSide) => t.empireName(side.empireId)
  const zone = (z: Zone, label: string) => {
    const units = free.filter((u) => zoneOf(u.id) === z)
    return (
      <div data-key-row={z === 'front' ? 0 : z === 'support' ? 1 : 3} className={`min-h-16 rounded border border-dashed p-1.5 ${z === 'front' ? 'border-rose-500/60' : z === 'support' ? 'border-sky-500/60' : 'border-neutral-700'}`}>
        <div className="mb-1 text-[10px] font-semibold tracking-wide text-neutral-400 uppercase">{label}</div>
        <div className="flex flex-wrap items-start gap-1.5">
          {groups(units, valueOf, note).map((g) => {
            const st = valueOf(g[0])
            return (
              <button key={g[0].id} type="button" data-key-corner onClick={() => step(g[0])} className="relative rounded hover:brightness-110" title={z === 'held' ? 'Commit one (to the front line)' : z === 'front' ? 'Move one to support' : 'Hold one back'}>
                <UnitShield type={g[0].type} set={g[0].set} front={st.front} support={st.support} role={z === 'held' ? undefined : z} />
                <Lading text={note(g[0])} />
                {g.length > 1 && <span className="absolute -top-1 -left-1 rounded-full bg-neutral-950 px-1 text-xs font-bold text-white ring-1 ring-neutral-600">{g.length}×</span>}
              </button>
            )
          })}
          {units.length === 0 && <span className="text-xs text-neutral-600">—</span>}
        </div>
      </div>
    )
  }
  const column = (side: ConflictSide, role: string) => {
    const me = side.player === t.me
    // I Spy! (c81): the side holding it sees this card before committing.
    const spied = !me && choices?.spyCard === side.card
    const card = (me || spied) && side.card ? cardById(side.card) : null
    const troops = Object.values(t.g.units).filter((u) => u.area === c.area && u.empireId === side.empireId)
    const leaders = Object.values(t.g.leaders).filter((l) => l.area === c.area && l.empireId === side.empireId)
    return (
      <div className={`flex flex-col gap-2 rounded-lg border p-2 ${practice && me ? 'max-md:order-first' : ''} ${me ? 'border-amber-500/70 bg-amber-950/20' : 'border-neutral-700 bg-neutral-900/60'}`}>
        <div className="flex items-center gap-2">
          <div className={`relative flex h-14 w-10 shrink-0 items-center justify-center rounded text-xl font-bold ${card ? 'bg-amber-100 text-neutral-900' : 'bg-neutral-700 text-neutral-400'}`} title={card ? `#${card.id} ${card.empire.name}` : 'Face-down'}>
            {card ? card.value : '?'}
            {card ? <ArtefactBadge id={card.artefact} iconOnly className="absolute top-0.5 right-0.5 text-[10px]" /> : null}
          </div>
          <div className="min-w-0">
            <div className="text-[10px] text-neutral-500 uppercase">{role}</div>
            <strong className="block truncate">{name(side)}</strong>
            <div className="text-xs text-neutral-400">
              {practice && me ? 'You' : t.name(side.player)}
              {me && !practice ? ' (you)' : ''} · {side.ready ? 'committed ✓' : c.sub === 'commit' ? 'choosing…' : ''}
            </div>
            {practice && <div className="text-xs text-neutral-400">{side === c.active ? practice.facts.active : practice.facts.defender}</div>}
            {side.conflictDisorder > 0 && <div className="text-xs text-rose-300">{side.conflictDisorder} conflict disorder</div>}
            {leaders.length > 0 && (
              <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[11px] text-neutral-300">
                {leaders.map((l) => (
                  <span key={l.id} className="flex items-center gap-0.5">
                    <LeaderChip named={l.named} types={l.types} name={l.name} /> {l.named ? l.name : ''}
                    {l.named && <LeaderTags types={l.types} full />}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
        <Standing modifiers={standingModifiers(t.ctx, c, side === c.active ? 'active' : 'defender')} />
        {me && committing ? (
          <>
            {/* Side by side on a phone, so that it shows both armies at once. */}
            <div className={`grid grid-cols-2 gap-2 ${practice ? '' : 'md:contents'}`}>
              {zone('front', 'Front line')}
              {zone('support', 'Support')}
            </div>
            {zone('held', 'Held back')}
            {here?.notes.map((n) => (
              <div key={n} className="text-xs text-amber-200/80">
                {n}
              </div>
            ))}
          </>
        ) : (
          <div className="flex flex-wrap items-start gap-1">
            {groups(troops.filter((u) => !side.setAside.includes(u.id)), statsOf, note).map((g) => {
              // Sun of Austerlitz (c67): click an enemy unit to name it (up to 3).
              const forcing = !me && choices?.force && committing
              const named = g.filter((u) => cp.force.includes(u.id)).length
              const toggle = () => {
                const next = g.find((u) => !cp.force.includes(u.id))
                const force = next && cp.force.length < 3 ? [...cp.force, next.id] : cp.force.filter((id) => !g.some((u) => u.id === id))
                setCardPlan({ ...cp, force })
              }
              return (
                <span key={g[0].id} className="relative">
                  {forcing ? (
                    <button type="button" data-key-corner onClick={toggle} title="Sun of Austerlitz: they must commit this unit" className={named ? 'relative rounded ring-2 ring-amber-400' : 'relative rounded'}>
                      <UnitShield type={g[0].type} set={g[0].set} front={statsOf(g[0]).front} support={statsOf(g[0]).support} />
                    </button>
                  ) : (
                    <UnitShield type={g[0].type} set={g[0].set} front={statsOf(g[0]).front} support={statsOf(g[0]).support} />
                  )}
                  <Lading text={note(g[0])} />
                  {g.length > 1 && <span className="absolute -top-1 -left-1 rounded-full bg-neutral-950 px-1 text-xs font-bold text-white ring-1 ring-neutral-600">{g.length}×</span>}
                  {named > 0 && <span className="absolute -right-1 -bottom-1 rounded-full bg-amber-500 px-1 text-[10px] font-bold text-neutral-950">{named}</span>}
                </span>
              )
            })}
            {side.setAside.length > 0 && <span className="text-xs text-neutral-500">+{side.setAside.length} set aside</span>}
          </div>
        )}
      </div>
    )
  }
  if (!t.combatOpen) return null
  return (
    <div ref={ref} className={practice ? ALONE : OVER_MAP} role="dialog" aria-label={`Battle in ${t.areaName(c.area)}`}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-neutral-800 px-3 py-2">
        <strong className="text-base">Battle in {t.areaName(c.area)}</strong>
        <span className="rounded bg-neutral-800 px-2 py-0.5 text-xs">Round {c.round}</span>
        {!practice && (
          <button type="button" data-key-role="none" className="ml-auto rounded px-2 py-0.5 text-xs text-neutral-400 hover:bg-neutral-800" onClick={() => t.setCombatOpen(false)} title="Minimise (Esc)">
            ▁ Minimise
          </button>
        )}
      </div>
      <div className="grid min-h-0 flex-1 gap-3 overflow-auto p-3 md:grid-cols-2">
        {last && (
          <div className={`md:col-span-2 ${practice ? 'max-md:order-first' : ''}`}>
            <LastRound round={last} names={{ active: name(c.active), defender: name(c.defender) }} label={`Last round (${last.round})`} />
          </div>
        )}
        {column(c.active, 'Attacker')}
        {column(c.defender, 'Defender')}
      </div>
      <div className={`border-t border-neutral-800 px-3 py-2 ${interrupted ? 'min-h-0 overflow-auto' : ''}`}>
        {committing && (
          <div className="flex flex-wrap items-center gap-3">
            <div className={`text-sm ${practice ? '' : 'max-[899px]:-order-2 max-[899px]:w-full'}`}>
              {draft.committed.length ? 'Total' : 'Before units'}{' '}
              <strong className="text-2xl text-amber-300 tabular-nums">{preview ? preview.total : '—'}</strong>
              {preview && (
                <span className="ml-2 text-xs text-neutral-400">
                  card {preview.cardValue}
                  {draft.committed.length > 0 && ` + units ${preview.unitTotal}`}
                  {!draft.committed.length && preview.total !== preview.cardValue && ` + ${preview.total - preview.cardValue} that count anyway`}
                  {draft.committed.length > 0 && preview.modifiers.filter((m) => m.value).map((m) => ` ${m.value > 0 ? '+' : '−'} ${Math.abs(m.value)} ${told(m.label)}`)}
                </span>
              )}
            </div>
            {draft.committed.length < free.length && (
              <button type="button" className="rounded border border-amber-600 px-2 py-1 text-xs text-amber-200" onClick={() => setPlan({ ...draft, committed: free.map((u) => u.id), front: null })} title="Put every held-back unit in the battle, in the best front line; Commit sends them">
                Add all units
              </button>
            )}
            {draft.committed.length > 0 && (
              <button type="button" className="rounded border border-neutral-600 px-2 py-1 text-xs text-neutral-300" onClick={() => setPlan({ ...draft, committed: [], front: null })} title="Hold every unit back again">
                Clear all
              </button>
            )}
            {draft.front && (
              <button type="button" className="text-xs text-neutral-400 underline" onClick={() => setPlan({ ...draft, front: null })}>
                Best front line
              </button>
            )}
            {choices?.prize && (
              <button type="button" className="rounded border border-neutral-600 px-2 py-1 text-xs" onClick={() => setPrize(prize === 'ship' ? 'money' : 'ship')} title="Pirate State: if you win this battle at sea, take one of their lost ships or 3 money">
                Prize if we win: {prize === 'ship' ? 'a lost ship' : '3 money'}
              </button>
            )}
            {choices?.tactician && (
              <button type="button" className={`rounded border px-2 py-1 text-xs ${draft.tactician ? 'border-amber-400 bg-amber-900/60' : 'border-neutral-600'}`} onClick={() => setPlan({ ...draft, tactician: !draft.tactician })} aria-pressed={draft.tactician}>
                Use Tactician
              </button>
            )}
            {choices?.kamikaze && (
              <button type="button" className={`rounded border px-2 py-1 text-xs ${cp.kamikaze ? 'border-amber-400 bg-amber-900/60' : 'border-neutral-600'}`} onClick={() => setCardPlan({ ...cp, kamikaze: !cp.kamikaze })} aria-pressed={cp.kamikaze} title="Kamikaze: double the committed units’ front and support; they are lost whatever the result">
                Kamikaze
              </button>
            )}
            {choices?.outflank && (
              <button type="button" className={`rounded border px-2 py-1 text-xs ${cp.outflank ? 'border-amber-400 bg-amber-900/60' : 'border-neutral-600'}`} onClick={() => setCardPlan({ ...cp, outflank: !cp.outflank })} aria-pressed={cp.outflank} title="Outflank: send the held-back units round the flank; pick a card (+1 Tactician, +1 Strategist): units beyond it are lost, the rest fight doubled">
                Outflank with held-back units
              </button>
            )}
            {choices?.force && <span className="text-xs text-amber-200">Sun of Austerlitz: click 1-3 enemy units they must commit ({cp.force.length} named).</span>}
            {choices && choices.mustCommit.length > 0 && <span className="text-xs text-rose-300">Sun of Austerlitz: you must commit the {choices.mustCommit.length} named unit{choices.mustCommit.length > 1 ? 's' : ''}.</span>}
            {choices?.reinforce.map((r) => (
              <button key={r.from} type="button" {...areaHover(t, r.from)} className={`rounded border px-2 py-1 text-xs ${cp.reinforce === r.from ? 'border-amber-400 bg-amber-900/60' : 'border-neutral-600'}`} onClick={() => setCardPlan({ ...cp, reinforce: cp.reinforce === r.from ? null : r.from })} title="Reinforcements: these units move in and are committed">
                Reinforce from {t.areaName(r.from)} ({r.unitIds.length})
              </button>
            ))}
            {choices?.destroyNuke && (
              <button type="button" className="rounded border border-neutral-600 px-2 py-1 text-xs" disabled={t.submitting} onClick={() => t.act({ type: 'COMMIT', prompt: c.prompt, unitIds: [], tactician: false, destroyNuke: true })}>
                Destroy the nuke
              </button>
            )}
            {/* Beside the other buttons, first of them on a phone (the left thumb), which leaves it the room to show the other army. */}
            <span className={`flex flex-col items-start min-[900px]:ml-auto min-[900px]:w-auto min-[900px]:items-end ${practice ? '' : 'max-[899px]:-order-1'}`}>
              <button type="button" data-key-submit className="rounded bg-rose-700 px-4 py-1.5 text-sm font-semibold text-white hover:bg-rose-600 disabled:opacity-40" disabled={t.submitting || Boolean(commitWhy)} onClick={() => t.act(commit)}>
                Commit {draft.committed.length || ''}
              </button>
              {commitWhy && draft.committed.length > 0 && <span className="text-xs text-rose-300">{commitWhy}</span>}
            </span>
            {!draft.committed.length && !practice && <span className="w-full text-xs text-neutral-500 min-[900px]:text-right">Click your shields to commit units.</span>}
          </div>
        )}
        {myRetreat && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm">Retreat?</span>
            {retreatGroups.length > 0 && (
              <div className="flex w-full flex-col gap-1">
                {retreatGroups.map((g) => (
                  <div key={g.units[0].id} className="flex flex-wrap items-center gap-1 text-xs">
                    <UnitShield type={g.units[0].type} set={g.units[0].set} front={statsOf(g.units[0]).front} support={statsOf(g.units[0]).support} />
                    <span className="w-6 text-neutral-400">×{g.units.length}</span>
                    {g.options.length ? (
                      g.options.map((a) => (
                        <button key={a} type="button" {...areaHover(t, a)} className={`rounded border px-2 py-0.5 ${destOf(g) === a ? 'border-amber-400 bg-amber-900/60 text-amber-100' : 'border-neutral-600 hover:bg-neutral-800'}`} onClick={() => setRetreatPlan({ at, to: { ...retreatTo, ...Object.fromEntries(g.units.map((u) => [u.id, a])) } })}>
                          → {t.areaName(a)}
                        </button>
                      ))
                    ) : (
                      <span className="text-rose-300">nowhere to go: lost if you retreat</span>
                    )}
                  </div>
                ))}
              </div>
            )}
            <button type="button" className="rounded border border-neutral-600 px-3 py-1 text-sm min-[900px]:ml-auto" disabled={t.submitting} onClick={() => t.act({ type: 'RETREAT', retreat: true, to })}>
              Retreat
            </button>
            <button type="button" className="rounded bg-rose-700 px-3 py-1 text-sm font-semibold text-white" disabled={t.submitting} onClick={() => t.act({ type: 'RETREAT', retreat: false })}>
              Stand and fight
            </button>
          </div>
        )}
        {myBribe && bribe && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm">
              Pay the {name(c[bribe.side === 'active' ? 'defender' : 'active'])} {bribe.price} money (1 per unit) to retreat before the battle?
            </span>
            <button type="button" className="rounded border border-neutral-600 px-3 py-1 text-sm min-[900px]:ml-auto" disabled={t.submitting} onClick={() => t.act({ type: 'BRIBE', pay: true })}>
              Pay {bribe.price}
            </button>
            <button type="button" className="rounded bg-rose-700 px-3 py-1 text-sm font-semibold text-white" disabled={t.submitting} onClick={() => t.act({ type: 'BRIBE', pay: false })}>
              Fight
            </button>
          </div>
        )}
        {myRedraw && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm">Your Tactician may pick the card again.</span>
            <button type="button" className="rounded border border-neutral-600 px-3 py-1 text-sm min-[900px]:ml-auto" disabled={t.submitting} onClick={() => t.act({ type: 'REDRAW', redraw: true })}>
              Pick again
            </button>
            <button type="button" className="rounded bg-amber-600 px-3 py-1 text-sm font-semibold text-white" disabled={t.submitting} onClick={() => t.act({ type: 'REDRAW', redraw: false })}>
              Keep this card
            </button>
          </div>
        )}
        {interrupted &&
          (t.me && t.myTurn ? (
            question
          ) : (
            <p className="text-sm text-amber-200">Cards first: waiting for {t.state.pendingPlayerIds.map(t.name).join(', ') || 'the rules'} to play one or pass.</p>
          ))}
        {!interrupted && !committing && !myRetreat && !myRedraw && !myBribe && <p className="text-xs text-neutral-400">Waiting for {t.state.pendingPlayerIds.map(t.name).join(', ') || 'the rules'}…</p>}
      </div>
      {c.log.length > 0 && (
        // Scrolls by itself: the board cuts off what doesn't fit, and opened these are often taller than a phone.
        <div className="max-h-[50dvh] overflow-auto overscroll-contain border-t border-neutral-800 text-xs">
          <details className="px-3 pb-2">
            <summary className="sticky top-0 z-10 -mx-3 cursor-pointer bg-neutral-950 px-3 py-2 text-neutral-400">Earlier rounds ({c.log.length})</summary>
            <CombatRounds rounds={c.log} names={{ active: name(c.active), defender: name(c.defender) }} />
          </details>
        </div>
      )}
    </div>
  )
}

/** What counts for a side whichever units it sends, in one line under its name. */
function Standing({ modifiers }: { modifiers: StandingModifier[] }) {
  return (
    <div className="flex flex-wrap items-center gap-1 text-xs text-neutral-300" role="group" aria-label="Counts whatever is sent">
      <span className="text-neutral-400">{modifiers.length ? 'Counts anyway:' : 'No modifiers yet'}</span>
      {modifiers.map((m) => (
        <span key={m.label} className="rounded bg-neutral-800 px-1.5 py-0.5">
          {m.value ? <strong className="text-amber-300 tabular-nums">{m.value > 0 ? `+${m.value}` : `−${-m.value}`} </strong> : m.value === null && <strong className="text-amber-300">+ </strong>}
          {told(m.label)}
          {m.siege && <span className="text-neutral-400"> (not against a siege unit)</span>}
        </span>
      ))}
    </div>
  )
}

/** A finished battle, from its 'battle' chronicle event: who holds the field, the losses, and every round. */
function BattleResult({ t, event, practice }: { t: BattleTable; event: ChronicleEvent; practice?: Practice }) {
  const ref = useRef<HTMLDivElement>(null)
  useKeyHints(ref, true, 1)
  const d = (event.data ?? {}) as { rounds?: ConflictRound[]; sides?: { active: string; defender: string }; losses?: { active: number; defender: number }; winner?: 'active' | 'defender' | null }
  const names = d.sides ?? { active: 'Attacker', defender: 'Defender' }
  const area = event.areas?.[0]
  return (
    <div ref={ref} className={practice ? ALONE : OVER_MAP} role="dialog" aria-label={`Result of the battle${area ? ` of ${t.areaName(area)}` : ''}`}>
      <div className="flex flex-wrap items-center gap-3 border-b border-neutral-800 px-3 py-2">
        <strong className="text-base">Battle of {area ? t.areaName(area) : '?'} — over</strong>
        <span className="rounded bg-neutral-800 px-2 py-0.5 text-xs text-neutral-200">
          {d.winner === null ? 'Both armies destroyed' : d.winner ? `${d.winner === 'active' ? names.active : names.defender} hold the field` : event.text}
          {d.losses ? ` · losses ${names.active} ${d.losses.active}, ${names.defender} ${d.losses.defender}` : ''}
        </span>
        {!practice && (
          <button type="button" data-key-submit className="rounded bg-rose-700 min-[900px]:ml-auto px-3 py-1 text-sm font-semibold text-white hover:bg-rose-600" onClick={() => t.setBattleResult(null)} title="Close (Enter or Esc)">
            Close
          </button>
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-auto p-3 text-xs">
        <BattleAftermath event={event} chronicle={t.g.chronicle} />
        <BattleElite g={t.g} event={event} />
        <BattleCards event={event} chronicle={t.g.chronicle} playerName={t.name} />
        {battleEndings(event, t.g.chronicle).map((e) => (
          <p key={e.seq} className="mb-2 rounded border-l-2 border-sky-600 bg-neutral-900 px-2 py-1 text-neutral-200">
            {e.kind === 'retreat' && <strong>{d.rounds?.length ? `After round ${d.rounds.length}: ` : 'Before a round was fought: '}</strong>}
            {e.text}
          </p>
        ))}
        {d.rounds?.length ? <CombatRounds rounds={d.rounds} names={names} /> : <p className="text-neutral-400">{event.text}</p>}
      </div>
      {practice && <div className="border-t border-neutral-800 px-3 py-2">{practice.next}</div>}
    </div>
  )
}
