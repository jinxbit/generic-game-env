// Extension points for fan expansions (and for card effects still to come).
//
// An expansion is data plus hooks:
//   - cards: a card set in data/cards (listed in data/cards/index.ts), chosen
//     with the `cardSets` option;
//   - event hooks: `EventSide.hook` names a function registered here, run when
//     the event is played (engine/events.ts has the built-in ones);
//   - empire specials: `EmpireSide.specialHook` names a function run when the
//     empire starts (after set-up), for specials the engine doesn't know.
//
// Hooks get the engine's mutable context (engine/context.ts), so they follow
// the same rules as the engine: draw randomness only from `ctx.rng`, never read
// the clock, and throw `fail(...)` to reject an illegal play. Switch an
// expansion's hooks on per game with the `expansions` option, so a running
// game never changes behaviour when a hook is added.

import type { Ctx } from './engine/context.ts'
import type { Empire, PlayerId } from './types.ts'

export interface EventPlay {
  player: PlayerId
  cardId: number
  /** What the player aimed the event at (an empire id, area id or player id), if anything. */
  target?: string
  /** The empire acting in the current Civilise/Destiny, if any. */
  acting: Empire | null
}

export type EventHook = (ctx: Ctx, play: EventPlay) => void
export type EmpireHook = (ctx: Ctx, e: Empire) => void

export interface Expansion {
  id: string
  name: string
  description: string
  eventHooks?: Record<string, EventHook>
  empireHooks?: Record<string, EmpireHook>
}

const EXPANSIONS = new Map<string, Expansion>()
/** Built-in hooks, always on (registered by engine/events.ts). */
const CORE_EVENTS = new Map<string, EventHook>()

export function registerExpansion(x: Expansion): void {
  EXPANSIONS.set(x.id, x)
}

export function registerCoreEvent(id: string, hook: EventHook): void {
  CORE_EVENTS.set(id, hook)
}

export function listExpansions(): Expansion[] {
  return [...EXPANSIONS.values()]
}

export function findEventHook(ctx: Ctx, id: string): EventHook | null {
  for (const x of ctx.opts.expansions) {
    const hook = EXPANSIONS.get(x)?.eventHooks?.[id]
    if (hook) return hook
  }
  return CORE_EVENTS.get(id) ?? null
}

export function findEmpireHook(ctx: Ctx, id: string): EmpireHook | null {
  for (const x of ctx.opts.expansions) {
    const hook = EXPANSIONS.get(x)?.empireHooks?.[id]
    if (hook) return hook
  }
  return null
}
