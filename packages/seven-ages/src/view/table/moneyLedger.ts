// What every empire earned and spent, turn by turn (Lior, 24 Dec 2026: "to the
// empire's panel, add an income and spendings section"): the book behind the
// Empires cards' section (./IncomeSpending.tsx).
//
// The game keeps only the treasury, so the book is read from the past while
// ./worldHistory.ts walks it: every move that leaves an empire with more or
// less money becomes a line. The amount is always the real change of the
// treasury, so an empire's lines add up to what it holds; only the name of a
// line is worked out here: from the chronicle events that carry a sum, else
// from the step the move was made in.
//
// No React, no I/O.

import { FORT_COST } from '../../data/progress.ts'
import { maintenanceCost } from '../../engine/production.ts'
import { governmentOf } from '../../engine/query.ts'
import { contextFor, type GameState } from '../../rules.ts'
import type { ChronicleEvent, Empire, EmpireId, GameData } from '../../types.ts'

/** What money came from or went to: the sign of the amount says which. */
export const MONEY_LABEL = {
  start: 'Starting money',
  income: 'Income from areas',
  trade: 'Trade',
  events: 'Events',
  tithe: 'Tithes',
  war: 'War',
  special: 'Specials',
  sold: 'Glory sold',
  socialism: 'Socialism',
  upkeep: 'Upkeep',
  units: 'Units',
  forts: 'Forts',
  elite: 'Elite markers',
  order: 'Restoring order',
  glory: 'Glory bought',
  other: 'Other',
} as const
export type MoneyKind = keyof typeof MONEY_LABEL

export interface LedgerTurn {
  turn: number
  /** One line per kind and direction, in the order they first came up; never 0. */
  lines: { kind: MoneyKind; amount: number }[]
  /** The treasury after the last of them. */
  left: number
}

/** Each empire's turns with money in or out, oldest first. */
export type Ledger = Record<EmpireId, LedgerTurn[]>

const num = (x: unknown): number => (typeof x === 'number' ? x : 0)

/** The sums the chronicle names for `id` in one move. */
function named(id: EmpireId, events: ChronicleEvent[]): { kind: MoneyKind; amount: number }[] {
  return events.flatMap((e): { kind: MoneyKind; amount: number }[] => {
    const d = e.data ?? {}
    const first = e.empires?.[0] === id
    const second = e.empires?.[1] === id
    if (!first && !second) return []
    switch (e.kind) {
      case 'income':
        // A Production's (total), or the Koreans' cities at Destiny (money).
        return first ? [d.total === undefined ? { kind: 'special', amount: num(d.money) } : { kind: 'income', amount: num(d.total) }] : []
      case 'tithe':
        return [{ kind: 'tithe', amount: first ? -num(d.money) : num(d.money) }]
      case 'eventMoney':
        if (first) return [{ kind: 'events', amount: num(d.amount) }]
        // Currency Crisis leaves the other empire with what was taken.
        return d.from === id ? [{ kind: 'events', amount: num(d.amount) - num(d.had) }] : []
      case 'gloryBought':
        return first ? [{ kind: 'glory', amount: -num(d.cost) }] : []
      case 'orderRestored':
        return first ? [{ kind: 'order', amount: -num(d.paid) }] : []
      case 'power':
        if (d.power === 'bribe') return [{ kind: 'war', amount: first ? -num(d.money) : num(d.money) }]
        if (!first) return []
        if (d.power === 'prizeMoney') return [{ kind: 'war', amount: num(d.money) }]
        if (d.power === 'winTradeIncome') return [{ kind: 'trade', amount: num(d.money) }]
        if (d.power === 'moneyFromOthersTrades') return [{ kind: 'special', amount: num(d.money) }]
        if (d.power === 'satellites') return [{ kind: 'special', amount: -num(d.cards) }]
        return []
      default:
        return []
    }
  })
}

/** What a build spent beside its units: units left unpaid first (upkeep), forts, and an elite marker, whose price only the log line has. */
function built(before: GameState, after: GameData, e: Empire): { kind: MoneyKind; amount: number }[] {
  const g = before.game
  const out: { kind: MoneyKind; amount: number }[] = []
  if (g.step.kind === 'maintain') {
    const gone = new Set(Object.values(g.units).filter((u) => u.empireId === e.id && !after.units[u.id]).map((u) => u.id))
    out.push({ kind: 'upkeep', amount: -maintenanceCost(contextFor(before, null), g.empires[e.id], gone) })
  }
  const forts = Object.keys(after.areas).filter((a) => after.areas[a].fort && !g.areas[a]?.fort && after.areas[a].heldBy === e.id).length
  if (forts) out.push({ kind: 'forts', amount: -forts * FORT_COST })
  if (e.elites > (g.empires[e.id]?.elites ?? 0)) {
    const cost = after.lastEvents.map((x) => /train an elite \((\d+)\)/.exec(x)?.[1]).find(Boolean)
    if (cost) out.push({ kind: 'elite', amount: -Number(cost) })
  }
  return out
}

/** The name for what the chronicle and the build leave unexplained of a change. */
function rest(g: GameData, e: Empire, amount: number, action: string, events: ChronicleEvent[]): MoneyKind {
  const has = (kind: string) => events.some((x) => x.kind === kind && (!x.empires || x.empires.includes(e.id)))
  if (!g.empires[e.id]) return 'start'
  if (has('capitalFalls')) return 'war'
  if (action === 'PLAY_EVENT' || events.some((x) => x.kind === 'eventMoney' && x.data?.why === 'inflation')) return 'events'
  if (amount < 0 && has('income')) return 'upkeep'
  switch (g.step.kind) {
    case 'maintain':
    case 'build':
    case 'setup':
      return amount < 0 ? 'units' : governmentOf(e) === 'socialism' && g.step.kind === 'maintain' ? 'socialism' : 'events'
    case 'tradePartner':
    case 'trade':
      return 'trade'
    case 'hocking':
      return 'sold'
    case 'move':
    case 'conflicts':
      return amount > 0 && governmentOf(e) === 'socialism' ? 'socialism' : 'other'
    default:
      return 'other'
  }
}

/** The book after one more move: `events` are the chronicle events it added. The same object when no money moved. */
export function ledgerAfter(soFar: Ledger, before: GameState, after: GameData, action: string, events: ChronicleEvent[]): Ledger {
  const g = before.game
  let out = soFar
  for (const e of Object.values(after.empires)) {
    const was = g.empires[e.id]?.money ?? 0
    const parts = named(e.id, events)
    const building = g.step.kind === 'maintain' || g.step.kind === 'build' || g.step.kind === 'setup'
    if (building && 'empireId' in g.step && g.step.empireId === e.id && (action === 'BUILD_PLAN' || action.startsWith('BUILD') || action === 'DISBAND')) parts.push(...built(before, after, e))
    const left = e.money - was - parts.reduce((n, p) => n + p.amount, 0)
    if (left) parts.push({ kind: rest(g, e, left, action, events), amount: left })
    const lines = parts.filter((p) => p.amount)
    if (!lines.length) continue
    const turns = out[e.id] ?? []
    const last = turns.at(-1)
    const row: LedgerTurn = last?.turn === g.turn ? { ...last, lines: last.lines.map((l) => ({ ...l })), left: e.money } : { turn: g.turn, lines: [], left: e.money }
    for (const p of lines) {
      const same = row.lines.find((l) => l.kind === p.kind && l.amount > 0 === p.amount > 0)
      if (same) same.amount += p.amount
      else row.lines.push({ ...p })
    }
    out = { ...out, [e.id]: [...(last?.turn === g.turn ? turns.slice(0, -1) : turns), row] }
  }
  return out
}
