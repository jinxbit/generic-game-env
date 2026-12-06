// Shared wording for chronicle events that tell of units: who lost what,
// where and why. Every engine outcome that removes units or changes an area
// goes through here (or through `chronicle` directly) so it reaches the
// chronicle — the only record the chronicler reads — and not only a line in
// the log (`say`).
//
// Hidden information: with it on, another player sees only the top counter
// of a stack and nothing aboard a ship (rules.ts `redact`), but the
// chronicle is public. So unit types are named only when the game has no
// hidden information, or when the caller says the units were in plain view
// (a conflict being fought shows both armies); otherwise the text gives
// counts ("3 units").

import { UNIT_TYPES } from '../data/units.ts'
import type { AreaId, EmpireId } from '../types.ts'
import { chronicle, type Ctx } from './context.ts'

const NAME: Record<string, string> = Object.fromEntries(UNIT_TYPES.map((t) => [t.id, t.name]))
const SAME_PLURAL = new Set(['Artillery', 'Horse artillery', 'Motorised infantry', 'Star Wars', 'Lt. horse'])

function plural(name: string): string {
  if (SAME_PLURAL.has(name)) return name
  if (name === 'Ship-of-the-line') return 'Ships-of-the-line'
  return `${name}s`
}

/** "a unit" / "3 units" — a count with its noun. */
export function count(n: number, noun: string): string {
  return n === 1 ? `a ${noun}` : `${n} ${noun}s`
}

/** "and"-joined list: "A", "A and B", "A, B and C". */
export function list(parts: string[]): string {
  if (parts.length <= 1) return parts[0] ?? ''
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`
}

/** Whether unit types may be named in public text (see the header). */
export function typesPublic(ctx: Ctx, inPlainView = false): boolean {
  return inPlainView || !ctx.hidden
}

/** Units by type ("2 Spears and a Galley"), or only their count when their types are secret ("3 units"). */
export function unitWords(ctx: Ctx, types: string[], inPlainView = false): string {
  if (!types.length) return 'no units'
  if (!typesPublic(ctx, inPlainView)) return count(types.length, 'unit')
  const byType = new Map<string, number>()
  for (const t of types) byType.set(t, (byType.get(t) ?? 0) + 1)
  return list([...byType].map(([t, n]) => {
    const name = NAME[t] ?? t
    return n === 1 ? `${/^[AEIOU]/.test(name) ? 'an' : 'a'} ${name}` : `${n} ${plural(name)}`
  }))
}

export function areaName(ctx: Ctx, id: AreaId): string {
  return ctx.g.map.areas.find((a) => a.id === id)?.name ?? id
}

/** Whose units: "the Persians" or "a neutral kingdom". */
export function whose(ctx: Ctx, empireId: EmpireId | 'kingdom'): string {
  if (empireId === 'kingdom') return 'a neutral kingdom'
  const e = ctx.g.empires[empireId] ?? ctx.g.fallen.find((x) => x.id === empireId)
  return `the ${e?.name ?? empireId}`
}

function capital(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1)
}

/**
 * Units removed from the map outside a battle (lost at sea, disbanded,
 * policed, destroyed…): one chronicle event naming who, what, where and why.
 */
export function unitsLost(ctx: Ctx, args: { empireId: EmpireId | 'kingdom'; area: AreaId | AreaId[]; types: string[]; why: string; kind?: string; inPlainView?: boolean; verb?: string }): void {
  if (!args.types.length) return
  const areas = Array.isArray(args.area) ? args.area : [args.area]
  const e = args.empireId === 'kingdom' ? null : (ctx.g.empires[args.empireId] ?? null)
  chronicle(ctx, {
    kind: args.kind ?? 'unitsLost',
    text: `${capital(whose(ctx, args.empireId))} ${args.verb ?? 'lose'} ${unitWords(ctx, args.types, args.inPlainView)} in ${list(areas.map((a) => areaName(ctx, a)))}: ${args.why}.`,
    players: e ? [e.owner] : undefined,
    empires: e ? [e.id] : undefined,
    areas,
    data: { units: args.types.length, why: args.why, ...(typesPublic(ctx, args.inPlainView) ? { types: args.types } : {}) },
  })
}
