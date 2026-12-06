// The engine's working context. Every handler gets a `Ctx` holding a deep
// copy of the game slice (`g`) that it may mutate freely, the framework's
// Random, the options and the seating. `applyAction` (rules.ts) makes the
// copy once per action, so nothing a handler does can reach the previous
// state (GAME_IMPLEMENTATION_LEARNINGS §4, "shallow copies mutate history").

import type { Random } from '@game-platform/sdk'
import type { ChronicleEvent, GameData, GameOptions, PlayerId } from '../types.ts'

export class RuleError extends Error {}

export function fail(message: string): never {
  throw new RuleError(message)
}

export interface Ctx {
  g: GameData
  rng: Random
  opts: GameOptions
  /** Seating of players still in the game, in seat (clockwise) order. */
  seats: PlayerId[]
  names: Record<PlayerId, string>
  /** The game hides stacks from other players (hidden information): public text (the chronicle) names no unit it couldn't see (record.ts). */
  hidden?: boolean
}

export function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

export function newId(ctx: Ctx, prefix: string): string {
  ctx.g.nextId += 1
  return `${prefix}${ctx.g.nextId}`
}

/** Players in turn order starting with the First player (02.002). */
export function playerOrder(ctx: Ctx, from: PlayerId = ctx.g.firstPlayer): PlayerId[] {
  const i = Math.max(0, ctx.seats.indexOf(from))
  return [...ctx.seats.slice(i), ...ctx.seats.slice(0, i)]
}

/** The next player clockwise after `player` (to their left). */
export function nextPlayer(ctx: Ctx, player: PlayerId): PlayerId {
  const i = ctx.seats.indexOf(player)
  return ctx.seats[(i + 1) % ctx.seats.length]
}

/** Halve with the rules' rounding: to nearest, .5 up (04.008). */
export function halve(n: number, times = 1): number {
  let v = n
  for (let i = 0; i < times; i++) v /= 2
  return Math.floor(v + 0.5)
}

/** One line for this action's narration, and (optionally) a chronicle event. */
export function say(ctx: Ctx, text: string): void {
  ctx.g.lastEvents.push(text)
}

export function chronicle(ctx: Ctx, event: Omit<ChronicleEvent, 'seq' | 'turn' | 'when'> & { when?: string }): void {
  const g = ctx.g
  const seq = (g.chronicle[g.chronicle.length - 1]?.seq ?? 0) + 1
  g.chronicle.push({ seq, turn: g.turn, ...event, when: event.when ?? whenOf(ctx) })
  g.lastEvents.push(event.text)
}

/**
 * A power, special, artefact or leader ability put to use: always a chronicle
 * event (kind 'power', `data.power` naming it), so the chronicle tells what
 * was done and by what right — never only a line in the log. Its text is
 * public: secret parts (the cards an Oracle sees) stay out of it.
 */
export function power(ctx: Ctx, id: string, event: Omit<ChronicleEvent, 'seq' | 'turn' | 'when' | 'kind'>): void {
  chronicle(ctx, { kind: 'power', ...event, data: { power: id, ...event.data } })
}

function whenOf(ctx: Ctx): string {
  const step = ctx.g.step
  if ('action' in step && typeof step.action === 'string') return step.action
  switch (step.kind) {
    case 'subdeck':
    case 'redemption':
    case 'bid':
    case 'colour':
    case 'enhancedDiscard':
      return 'setup'
    case 'startEmpire':
    case 'setup':
      return 'start'
    case 'maintain':
    case 'build':
      return 'production'
    case 'tradePartner':
    case 'trade':
      return 'trade'
    case 'move':
    case 'conflicts':
      return 'manoeuvre'
    case 'destiny':
    case 'destinyDiscard':
      return 'destiny'
    case 'civilise':
      return 'civilise'
    case 'buyGlory':
    case 'hocking':
      return 'harvest'
    default:
      return step.kind
  }
}

export function playerName(ctx: Ctx, id: PlayerId): string {
  return ctx.names[id] ?? id
}
