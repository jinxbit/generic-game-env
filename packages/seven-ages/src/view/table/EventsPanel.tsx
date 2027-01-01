// The Events panel (layout id `events`, a tab under the Empires by default
// and "Events" on a phone; Lior, 20 Dec 2026: "add a panel that shows the
// played event effects"): the event cards played, a turn at a time and the
// latest first — who played each, on what, at which moment, and what it did —
// and on top, the ones whose effect still holds (the rest of the turn, or one
// action still to come).
//
// The plays are the chronicle's 'event' entries that name a card
// (`data.cardId`: engine/events.ts playEvent, and the answers of
// engine/reactions.ts), so every turn of every game lists them. What a card
// did comes from its PlayedEvent record (GameData.playedEvents: the lines its
// effect wrote, whether it waited for answers or was cancelled, whether it
// lasts), which the engine keeps for this turn and the last only, and only
// from when it started keeping them; for any other play the panel shows the
// card's one-line summary (../eventSummaries.ts) instead, marked as such.
//
// The powers empires used before an action (Christianity's conversion, the
// Oracle…: ./PowerResult.tsx) are listed among them, each with what it did
// (Lior, 26 Dec 2026: a conversion happened, "but there is no way to see what
// happened").
//
// An event a Blowback turned elsewhere names both targets: the one it was
// played on (the play's own chronicle line) and the one it struck (its
// record), and so does the Blowback's own entry (Lior, 23 Dec 2026: "Bob
// played barracks revolt on Magyar. Alice used blowback to play it on Zhou").

import { useState } from 'react'
import { cardById, hasCard } from '../../data/cards/index.ts'
import type { ChronicleEvent, GameData, PlayedEvent } from '../../types.ts'
import { infiltratedEmpire } from '../../engine/cardEventsReact.ts'
import { eventOnCard, playedText } from '../../playedCard.ts'
import { eventSummary } from '../eventSummaries.ts'
import { cardHover } from './CardTip.tsx'
import type { Table } from './context.ts'
import { isPowerUse, PowerOutcome } from './PowerResult.tsx'

const WHEN: Record<string, string> = { setup: 'Set-up', start: 'Start empire', production: 'Production', trade: 'Trade', manoeuvre: 'Manoeuvre', destiny: 'Destiny', civilise: 'Civilise', discard: 'Discard', harvest: 'Harvest', markers: 'Markers' }
const whenLabel = (w: string) => WHEN[w] ?? w.charAt(0).toUpperCase() + w.slice(1)

/** Every card play the chronicle tells, oldest first. */
export function eventPlays(g: GameData): ChronicleEvent[] {
  return g.chronicle.filter((e) => e.kind === 'event' && typeof e.data?.cardId === 'number')
}

/** What the panel lists: the card plays and the powers used, oldest first. */
function told(g: GameData): ChronicleEvent[] {
  return g.chronicle.filter((e) => isPowerUse(e) || (e.kind === 'event' && typeof e.data?.cardId === 'number'))
}

/** The plays and powers of this turn (the phone tab's mark). */
export function playsThisTurn(g: GameData): number {
  let n = 0
  for (let i = g.chronicle.length - 1; i >= 0 && g.chronicle[i].turn === g.turn; i--) if (isPowerUse(g.chronicle[i]) || (g.chronicle[i].kind === 'event' && typeof g.chronicle[i].data?.cardId === 'number')) n++
  return n
}

/** Whether a play's effect still holds now, and for how long. */
export function stillInEffect(g: GameData, r: PlayedEvent): string | null {
  if (r.cancelled || r.waiting || !r.lasts || r.turn !== g.turn) return null
  if (r.lasts === 'turn') return 'until the end of the turn'
  const m = r.marker ? g.markers.find((x) => x.id === r.marker) : undefined
  if (!m) return null
  // Its action is under way: the step is in it, or a window at its start is open.
  const current = ('marker' in g.step && g.step.marker === m.id) || g.window?.marker === m.id
  if (m.flipped && !current) return null
  const whose = m.empireId ? `the ${g.empires[m.empireId]?.name ?? 'empire'}’` : 'that'
  return current ? 'for this action' : `for ${whose} next action`
}

function targetName(t: Table, target: string | undefined | null): string | null {
  if (!target) return null
  if (t.g.empires[target] || t.g.fallen.some((e) => e.id === target)) return `the ${t.empireName(target)}`
  if (t.g.players[target]) return t.name(target)
  if (t.g.map.areas.some((a) => a.id === target)) return t.areaName(target)
  return null
}

/** The event play an answer changed or cancelled: the last play of that card before it. */
function answeredPlay(g: GameData, answer: ChronicleEvent): ChronicleEvent | undefined {
  const d = answer.data as { cancels?: number; changes?: number }
  const id = d.changes ?? d.cancels
  return id === undefined ? undefined : eventPlays(g).findLast((e) => e.seq < answer.seq && e.data!.cardId === id)
}

/** The Blowback that turned a play on the target its record names, if one did: absent when none was played, or it was cancelled itself. */
export function turnedBy(g: GameData, play: ChronicleEvent, rec: PlayedEvent | undefined): ChronicleEvent | undefined {
  if (!rec?.target || rec.waiting || rec.cancelled || rec.target === play.data?.target) return undefined
  return eventPlays(g).findLast((e) => e.data!.changes === play.data!.cardId && e.data!.event === 'Blowback' && answeredPlay(g, e)?.seq === play.seq)
}

const chip = 'rounded px-1.5 py-px text-[10px] font-medium'

function Play({ t, ev, rec }: { t: Table; ev: ChronicleEvent; rec: PlayedEvent | undefined }) {
  const d = ev.data as { cardId: number; event?: string; target?: string | null; choice?: string; cancels?: number; changes?: number }
  const card = hasCard(d.cardId) ? cardById(d.cardId) : null
  const name = card ? eventOnCard(card.id) : (d.event ?? 'An event')
  const who = ev.players?.[0] ? t.name(ev.players[0]) : null
  const turner = turnedBy(t.g, ev, rec)
  const on = targetName(t, turner ? d.target : (rec?.target ?? d.target))
  const struck = turner ? targetName(t, rec!.target) : null
  // A Blowback's own entry: the event it took over, from whom, and between which targets.
  const base = d.event === 'Blowback' && d.changes !== undefined ? answeredPlay(t.g, ev) : undefined
  const baseRec = base && t.g.playedEvents?.find((r) => r.seq === base.seq)
  const turned = base && turnedBy(t.g, base, baseRec)?.seq === ev.seq ? { from: targetName(t, base.data!.target as string | null), to: targetName(t, baseRec!.target) } : null
  // Infiltration: the event it plays, also while it waits for answers or once cancelled (afterwards its result says so; an empire since gone is not named).
  const source = card ? infiltratedEmpire(t.g, d) : null
  const answer = d.cancels !== undefined || d.changes !== undefined
  const lasting = rec ? stillInEffect(t.g, rec) : null
  const summary = card ? eventSummary(card) : undefined
  return (
    <li className="rounded border border-neutral-800 bg-neutral-900/60 px-2 py-1.5">
      <div className="flex items-baseline gap-2">
        <span className="min-w-0 flex-1 truncate text-sm font-semibold text-amber-100" {...cardHover(t, d.cardId)}>
          {name}
        </span>
        <span className="shrink-0 text-[10px] tracking-wide text-neutral-500 uppercase">{whenLabel(ev.when)}</span>
      </div>
      <div className="text-xs text-neutral-400">
        {who ?? 'Someone'}
        {answer ? ' answered' : ' played it'}
        {on && !answer ? (
          <>
            {' '}
            on <span className="text-neutral-200">{on}</span>
          </>
        ) : null}
      </div>
      {source && !rec?.did?.length && (
        <p className="mt-0.5 text-xs text-neutral-300" {...cardHover(t, source.cardId)}>
          Plays <span className="font-semibold">{cardById(source.cardId).event.name}</span>, on the {source.name}’ card.
        </p>
      )}
      {turner && struck && (
        <p className="mt-0.5 text-xs text-sky-300">
          {turner.players?.[0] ? t.name(turner.players[0]) : 'Someone'} turned it on <span className="font-semibold">{struck}</span> with Blowback.
        </p>
      )}
      {turned?.to ? (
        <p className="mt-0.5 text-xs text-neutral-300">
          Took over {base!.players?.[0] ? `${t.name(base!.players[0])}’s ` : ''}
          {eventOnCard(base!.data!.cardId as number)} and turned it {turned.from ? `from ${turned.from} to` : 'on'} {turned.to}.
        </p>
      ) : answer ? (
        <p className="mt-0.5 text-xs text-neutral-300">{playedText(ev)}</p>
      ) : rec?.cancelled ? (
        <p className="mt-0.5 text-xs text-rose-300">Cancelled: it did nothing.</p>
      ) : rec?.waiting ? (
        <p className="mt-0.5 text-xs text-sky-300">Waiting for the other players’ answers before it takes effect.</p>
      ) : rec?.did?.length ? (
        <ul className="mt-0.5 space-y-0.5 text-xs text-neutral-200">
          {rec.did.map((x, i) => (
            <li key={i} className="flex gap-1.5">
              <span aria-hidden className="mt-[0.45em] h-1 w-1 shrink-0 rounded-full bg-amber-500" />
              <span>{x}</span>
            </li>
          ))}
        </ul>
      ) : summary ? (
        <p className="mt-0.5 text-xs text-neutral-400">
          <span className="text-neutral-500">The card: </span>
          {summary}
        </p>
      ) : rec ? (
        <p className="mt-0.5 text-xs text-neutral-500">No result written down for it.</p>
      ) : null}
      {lasting && <span className={`${chip} mt-1 inline-block bg-emerald-900/60 text-emerald-200`}>In effect {lasting}</span>}
    </li>
  )
}

export function EventsPanel({ t }: { t: Table }) {
  const g = t.g
  const plays = told(g)
  const records = new Map((g.playedEvents ?? []).map((r) => [r.seq, r]))
  const turns = [...new Set(plays.map((e) => e.turn))]
  if (!turns.includes(g.turn)) turns.push(g.turn)
  turns.sort((a, b) => a - b)
  const [picked, setPicked] = useState<number | null>(null)
  const turn = picked !== null && turns.includes(picked) ? picked : g.turn
  const i = turns.indexOf(turn)
  const shown = plays.filter((e) => e.turn === turn).reverse()
  const active = (g.playedEvents ?? []).filter((r) => stillInEffect(g, r)).reverse()
  const btn = 'rounded border border-neutral-700 px-2 py-0.5 text-xs text-neutral-200 hover:bg-neutral-800 disabled:opacity-40'
  return (
    <div className="flex flex-col gap-2 text-neutral-200">
      {active.length > 0 && (
        <section aria-label="In effect now" className="rounded border border-emerald-800/60 bg-emerald-950/30 px-2 py-1.5">
          <h3 className="text-[11px] font-semibold tracking-wide text-emerald-300 uppercase">In effect now</h3>
          <ul className="mt-1 space-y-0.5 text-xs">
            {active.map((r) => (
              <li key={r.seq}>
                <span className="font-semibold text-amber-100" {...cardHover(t, r.cardId)}>
                  {hasCard(r.cardId) ? eventOnCard(r.cardId) : 'An event'}
                </span>
                {targetName(t, r.target) ? <span className="text-neutral-300"> on {targetName(t, r.target)}</span> : null}
                <span className="text-neutral-400">, {stillInEffect(g, r)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="flex items-center gap-2">
        <h3 className="flex-1 text-xs font-semibold text-neutral-300">
          Turn {turn}
          {turn === g.turn ? ' (this turn)' : ''}
        </h3>
        {turns.length > 1 && (
          <>
            <button type="button" className={btn} disabled={i <= 0} onClick={() => setPicked(turns[i - 1])} aria-label="Earlier turn">
              ◀
            </button>
            <button type="button" className={btn} disabled={i >= turns.length - 1} onClick={() => setPicked(turns[i + 1])} aria-label="Later turn">
              ▶
            </button>
          </>
        )}
      </div>
      {shown.length ? (
        <ul className="flex flex-col gap-1.5">
          {shown.map((e) =>
            isPowerUse(e) ? (
              <li key={e.seq} className="rounded border border-neutral-800 bg-neutral-900/60 px-2 py-1.5">
                <PowerOutcome t={t} ev={e} when={whenLabel(e.when)} />
              </li>
            ) : (
              <Play key={e.seq} t={t} ev={e} rec={records.get(e.seq)} />
            ),
          )}
        </ul>
      ) : (
        <p className="text-xs text-neutral-500">No event cards or powers played {turn === g.turn ? 'yet this turn' : 'that turn'}.</p>
      )}
    </div>
  )
}
