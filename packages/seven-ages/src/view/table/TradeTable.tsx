// The trade table, over the map while a trade is on: the two sides facing
// each other, each with its slot for a face-down card. Pick a card in your
// hand tray and it is laid in your slot — still yours to take back until you
// play it (Play face-down sends TRADE_CARD; the rules make that final). Both
// cards revealed, the result is said in words, and settling is buttons:
// how many levels to take (the ones the rules wouldn't accept are faded), a
// gift in steps of −5 −1 +1 +5, and which Scientist card to keep. Until a
// card is played, "Choose another partner" (TRADE_BACK) returns the trader to
// "Trade with whom?" without an Undo. Under the result, each side's levels
// are listed part by part (won, started it, a more advanced partner,
// Autocracy…) so the total can be checked.

import { useState } from 'react'
import { undone } from '../undone.ts'
import { cardById } from '../../data/cards/index.ts'
import { giftLimit } from '../../engine/trade.ts'
import type { GameAction, TradeResult, UnitId } from '../../types.ts'
import { specialsOf, UNIT_TYPE } from '../../engine/query.ts'
import { problem } from '../probe.ts'
import type { ActionBody, Table } from './context.ts'
import { empireHover } from './EmpireTip.tsx'
import { cardHover } from './CardTip.tsx'
import { ArtefactBadge } from '../ArtefactBadge.tsx'

export function TradeTable({ t }: { t: Table }) {
  const s = t.g.step
  const at = t.state.actionHistory.length
  const [settle, setSettle] = useState<{ at: number; gift: number; advance: number | null; keep: number | null; swap: UnitId[]; noSwap: boolean }>({ at, gift: 0, advance: null, keep: null, swap: [], noSwap: false })
  const [open, setOpen] = useState(true)
  if (s.kind !== 'trade') return null
  const tr = s.trade
  // After an Undo of the settlement, start from it.
  const again = undone(t.state, t.me, 'TRADE_SETTLE')
  const st = settle.at === at ? settle : { at, gift: again?.gift ?? 0, advance: again?.advance ?? null, keep: again?.keep ?? null, swap: again?.cavalrySwap ?? [], noSwap: again?.noSwap ?? false }
  const set = (patch: Partial<typeof st>) => setSettle({ ...st, ...patch })
  const sides = [tr.empireId, tr.partner]
  const me = t.me
  const myEmpire = sides.find((id) => id !== 'deck' && t.g.empires[id]?.owner === me) ?? null
  const waiting = me ? tr.waiting.includes(me) : false
  const settling = me ? tr.settling.includes(me) : false
  const staged = t.handPick.find((id) => me && t.g.players[me]?.hand.includes(id)) ?? null
  const check = (a: ActionBody) => (me ? problem(t.state, { ...a, playerId: me } as GameAction) : 'not seated')
  const r = tr.result
  // Round 3 (Grifter, Multilateralism): the cards are shown before the result.
  const shown = Boolean(r) || tr.round === 3
  if (!open) {
    return (
      <button type="button" className="pointer-events-auto absolute top-4 left-1/2 z-30 -translate-x-1/2 rounded-full bg-emerald-800 px-3 py-1 text-sm text-white shadow" onClick={() => setOpen(true)}>
        ⇄ Show the trade table
      </button>
    )
  }
  const slot = (id: string) => {
    const owner = id === 'deck' ? null : t.g.empires[id]?.owner
    const played = (owner ? tr.cards[owner] : tr.cards.deck) ?? []
    const mine = owner === me
    return (
      <div className={`flex flex-1 flex-col items-center gap-2 rounded-lg border p-3 ${mine ? 'border-amber-500/70' : 'border-neutral-700'}`}>
        <strong {...(id === 'deck' ? {} : empireHover(t, id))}>{id === 'deck' ? 'Distant lands' : t.empireName(id)}</strong>
        {owner && <span className="text-xs text-neutral-400">{t.name(owner)}</span>}
        <div className="flex gap-2">
          {played.map((c, i) => (
            <div key={i} {...(c && (shown || mine) ? cardHover(t, c) : {})} className={`relative flex h-20 w-14 items-center justify-center rounded text-xl font-bold ${c && (shown || mine) ? 'bg-amber-100 text-neutral-900' : 'bg-neutral-700 text-neutral-400'}`}>
              {c && (shown || mine) ? cardById(c).value : '?'}
              {c && (shown || mine) ? <ArtefactBadge card={c} ctx={t.ctx} iconOnly className="absolute top-1 right-1 text-xs" /> : null}
            </div>
          ))}
          {mine && waiting && (
            <div {...cardHover(t, staged)} className={`relative flex h-20 w-14 items-center justify-center rounded border-2 border-dashed text-xs ${staged ? 'border-amber-400 bg-amber-100/90 text-lg font-bold text-neutral-900' : 'border-neutral-600 text-neutral-500'}`}>
              {staged ? cardById(staged).value : 'your card'}
              {staged ? <ArtefactBadge card={staged} ctx={t.ctx} iconOnly className="absolute top-1 right-1 text-xs" /> : null}
            </div>
          )}
          {played.length === 0 && !(mine && waiting) && <div className="flex h-20 w-14 items-center justify-center rounded border border-dashed border-neutral-700 text-xs text-neutral-500">{owner && tr.waiting.includes(owner) ? 'choosing' : '—'}</div>}
        </div>
        {r && <span className="text-xs text-neutral-300">value {r.values[id] ?? '—'}</span>}
      </div>
    )
  }
  const result = r
    ? r.winner === null
      ? 'Neither side came out ahead.'
      : `${r.winner === 'deck' ? 'Distant lands' : t.empireName(r.winner)} won the trade.` +
        Object.entries(r.advanced)
          .filter(([id]) => !r.why?.[id])
          .map(([id, n]) => ` ${t.empireName(id)} may advance ${n} level${n === 1 ? '' : 's'}.`)
          .join('') +
        Object.entries(r.income)
          .filter(([, n]) => n)
          .map(([id, n]) => ` ${t.empireName(id)} gains $${n}.`)
          .join('')
    : null
  const canAdvance = myEmpire && r?.advanced[myEmpire] !== undefined ? r.advanced[myEmpire] : null
  const settleAction: ActionBody = { type: 'TRADE_SETTLE', gift: st.gift, ...(st.advance !== null ? { advance: st.advance } : {}), ...(st.keep !== null ? { keep: st.keep } : {}), ...(st.swap.length ? { cavalrySwap: st.swap } : {}), ...(st.noSwap ? { noSwap: true } : {}) }
  // Rare Commodity (c42): this side may decide the cards don't change hands.
  const rare = myEmpire && !check({ type: 'TRADE_SETTLE', gift: 0, noSwap: true })
  // Numidians (c114): may send 2 cavalry to the partner's capital for 1 glory.
  const swap = myEmpire && tr.partner !== 'deck' ? specialsOf(t.ctx, t.g.empires[myEmpire]).cavalrySwap : undefined
  const cavalry = swap && myEmpire ? Object.values(t.g.units).filter((u) => u.empireId === myEmpire && UNIT_TYPE[u.type]?.cls === 'cavalry') : []
  const settleWhy = settling ? check(settleAction) : null
  const money = myEmpire && t.g.empires[myEmpire] ? giftLimit(t.ctx, t.g.empires[myEmpire], tr, st.noSwap || tr.noSwap) : 0
  return (
    <div className="pointer-events-auto absolute inset-x-4 top-4 z-30 mx-auto max-w-2xl rounded-xl border border-emerald-800 bg-neutral-950/95 shadow-2xl" role="dialog" aria-label="Trade table">
      <div className="flex items-center border-b border-neutral-800 px-3 py-2">
        <strong>⇄ Trade{tr.round === 2 ? ' · second round' : tr.round === 3 ? ' · change your card?' : ''}</strong>
        <button type="button" className="ml-auto rounded px-2 py-0.5 text-xs text-neutral-400 hover:bg-neutral-800" onClick={() => setOpen(false)}>
          ▁ Minimise
        </button>
      </div>
      <div className="flex gap-3 p-3">
        {sides.map((id) => (
          <div key={id} className="contents">
            {slot(id)}
          </div>
        ))}
      </div>
      <div className="border-t border-neutral-800 px-3 py-2 text-sm">
        {waiting && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-neutral-400">{tr.round === 3 ? (staged ? 'Trade this card instead?' : me && tr.swapFrom?.[me] ? 'Trade the card you drew instead?' : 'Change your card?') : staged ? 'Play this card?' : 'Pick a card in your hand.'}</span>
            {staged && (
              <button type="button" className="rounded border border-neutral-600 px-2 py-1 text-xs" onClick={() => t.setHandPick([])}>
                Take back
              </button>
            )}
            {!check({ type: 'TRADE_BACK' }) && (
              <button type="button" className="rounded border border-neutral-600 px-2 py-1 text-xs" disabled={t.submitting} onClick={() => t.act({ type: 'TRADE_BACK' })}>
                Choose another partner
              </button>
            )}
            {!check({ type: 'TRADE_CARD', prompt: tr.prompt, cardId: 'deck' }) && (
              <button type="button" className="rounded border border-neutral-600 px-2 py-1 text-xs" disabled={t.submitting} onClick={() => t.act({ type: 'TRADE_CARD', prompt: tr.prompt, cardId: 'deck' })}>
                Top of the deck (Computing)
              </button>
            )}
            {!check({ type: 'TRADE_CARD', prompt: tr.prompt, cardId: 'none' }) && (
              <button type="button" className="rounded border border-neutral-600 px-2 py-1 text-xs" disabled={t.submitting} onClick={() => t.act({ type: 'TRADE_CARD', prompt: tr.prompt, cardId: 'none' })}>
                {tr.round === 3 ? 'Keep my card' : 'No card'}
              </button>
            )}
            <button type="button" className="rounded bg-emerald-700 min-[900px]:ml-auto px-3 py-1.5 font-semibold text-white disabled:opacity-40" disabled={t.submitting || !staged || Boolean(staged && check({ type: 'TRADE_CARD', prompt: tr.prompt, cardId: staged }))} onClick={() => staged && t.act({ type: 'TRADE_CARD', prompt: tr.prompt, cardId: staged })}>
              {tr.round === 3 ? 'Change to this card' : 'Play face-down'}
            </button>
          </div>
        )}
        {result && <p className="mb-2 text-neutral-200">{result}</p>}
        {r && <LevelBreakdown t={t} r={r} />}
        {settling && (
          <div className="flex flex-col gap-2">
            {canAdvance !== null && (
              <div className="flex flex-wrap items-center gap-1">
                <span className="w-20 text-xs text-neutral-400">Advance</span>
                {Array.from({ length: Math.max(3, canAdvance) }, (_, i) => i + 1).map((n) => {
                  const a: ActionBody = { type: 'TRADE_SETTLE', gift: 0, advance: n }
                  const bad = n > canAdvance || Boolean(check(a))
                  const on = (st.advance ?? canAdvance) === n
                  return (
                    <button key={n} type="button" disabled={bad} onClick={() => set({ advance: n })} className={`h-8 min-w-8 rounded border text-sm ${on ? 'border-amber-300 bg-amber-600 text-white' : 'border-neutral-600'} disabled:opacity-25`}>
                      {n}
                    </button>
                  )
                })}
                <span className="text-xs text-neutral-500">level{canAdvance === 1 ? '' : 's'}</span>
              </div>
            )}
            {tr.partner !== 'deck' && (
              <div className="flex flex-wrap items-center gap-1">
                <span className="w-20 text-xs text-neutral-400">Gift</span>
                {[-5, -1, 1, 5].map((d) => (
                  <button key={d} type="button" className="h-8 min-w-10 rounded border border-neutral-600 text-sm disabled:opacity-25" disabled={st.gift + d < 0 || st.gift + d > money} onClick={() => set({ gift: st.gift + d })}>
                    {d > 0 ? `+${d}` : `−${-d}`}
                  </button>
                ))}
                <strong className="ml-2 text-amber-300">${st.gift}</strong>
                <span className="text-xs text-neutral-500">of ${money}</span>
              </div>
            )}
            {swap && cavalry.length >= swap.units && (
              <div className="flex flex-wrap items-center gap-1" title={`Send ${swap.units} of your cavalry to their capital, as their units, for ${swap.glory} glory`}>
                <span className="w-20 text-xs text-neutral-400">Cavalry swap</span>
                {cavalry.map((u) => (
                  <button key={u.id} type="button" onClick={() => set({ swap: st.swap.includes(u.id) ? st.swap.filter((x) => x !== u.id) : [...st.swap, u.id].slice(-swap.units) })} className={`rounded border px-2 py-1 text-xs ${st.swap.includes(u.id) ? 'border-amber-300 bg-amber-900/60' : 'border-neutral-600'}`}>
                    {UNIT_TYPE[u.type].name} · {t.areaName(u.area)}
                  </button>
                ))}
                <span className="text-xs text-neutral-500">pick {swap.units} for +{swap.glory} glory, or none</span>
              </div>
            )}
            {rare && (
              <div className="flex flex-wrap items-center gap-1" title="Rare Commodity: decide whether the cards change hands (no card money either way if they don't)">
                <span className="w-20 text-xs text-neutral-400">Cards</span>
                <button type="button" onClick={() => set({ noSwap: false })} className={`rounded border px-2 py-1 text-xs ${!st.noSwap ? 'border-amber-300 bg-amber-900/60' : 'border-neutral-600'}`}>
                  Swap them
                </button>
                <button type="button" onClick={() => set({ noSwap: true })} className={`rounded border px-2 py-1 text-xs ${st.noSwap ? 'border-amber-300 bg-amber-900/60' : 'border-neutral-600'}`}>
                  Keep them where they are
                </button>
              </div>
            )}
            {tr.scientistDraw && r?.winner === myEmpire && (
              <div className="flex flex-wrap items-center gap-1">
                <span className="w-20 text-xs text-neutral-400">Scientist</span>
                {tr.scientistDraw.map((id) => (
                  <button key={id} type="button" onClick={() => set({ keep: id })} className={`rounded border px-2 py-1 text-xs ${(st.keep ?? tr.scientistDraw![0]) === id ? 'border-amber-300 bg-amber-900/60' : 'border-neutral-600'}`}>
                    Keep {cardById(id).empire.name} <ArtefactBadge card={id} ctx={t.ctx} />
                  </button>
                ))}
              </div>
            )}
            <div className="flex items-center gap-2">
              <button type="button" className="rounded bg-emerald-700 min-[900px]:ml-auto px-3 py-1.5 font-semibold text-white disabled:opacity-40" disabled={t.submitting || Boolean(settleWhy)} onClick={() => t.act(settleAction)}>
                Settle the trade
              </button>
            </div>
            {settleWhy && <p className="text-xs text-rose-300">{settleWhy}</p>}
          </div>
        )}
        {!waiting && !settling && <p className="text-xs text-neutral-400">Waiting for {t.state.pendingPlayerIds.map(t.name).join(', ')}…</p>}
      </div>
    </div>
  )
}

/** How each side's levels add up (Lior, 20 Dec 2026): one line per gain or loss, then the total. */
function LevelBreakdown({ t, r }: { t: Table; r: TradeResult }) {
  const rows = Object.entries(r.advanced).filter(([id]) => r.why?.[id]?.length)
  if (!rows.length) return null
  return (
    <div className="mb-2 flex flex-col gap-1" aria-label="Levels gained">
      {rows.map(([id, n]) => (
        <div key={id} className="rounded border border-neutral-800 px-2 py-1 text-xs">
          <div className="text-neutral-200">
            {t.empireName(id)} may advance <strong>{n}</strong> level{n === 1 ? '' : 's'}:
          </div>
          <ul className="mt-0.5">
            {r.why![id].map((p, i) => (
              <li key={i} className="flex gap-2 text-neutral-400">
                <span className={`w-6 text-right tabular-nums ${p.n < 0 ? 'text-rose-400' : 'text-emerald-400'}`}>{p.n < 0 ? `−${-p.n}` : `+${p.n}`}</span>
                <span>{p.why}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  )
}
