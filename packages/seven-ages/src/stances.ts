// Stances: what each empire thinks of every other empire, its own player's
// other empires included (Lior, 11 Dec 2026) — a
// threat, an existential threat, shared interests (alone or with either
// threat), or nothing (Lior, 11 Dec 2026). The player sets them for the
// empire that is acting, before it finishes its action (the Orders' stance
// box, view/table/Stances.tsx). Story only: the rules never read them, so
// they change no outcome and need no rulesVersion bump (the policy for
// chronicle-only changes); an older game simply has none.
//
// Stored as an append-only log (`GameData.stances`, one STANCE action may set
// several). The latest entry per holder and target is the stance; it persists
// from turn to turn and is dropped once either empire is gone (empire ids
// are never reused, so "still in `g.empires`" is enough). Each entry carries
// `at`, the last chronicle event when it was set, so the chronicle reads the
// stance as it stood when an action was told, not as it ended up.
//
// The chronicle's Frame (chronicleFrame.ts) reads an empire's stances as its
// beliefs. Private (when the game allows private
// notes) like the journal's notes: hidden from the others until the game ends.
//
// Pure, no I/O.

import type { EmpireId, GameData, Stance } from './types.ts'

/** Every stance, in the order the number keys set them (0-5). */
export const STANCES: Stance[] = ['none', 'threat', 'existential', 'shared', 'shared-threat', 'shared-existential']

export const STANCE_LABEL: Record<Stance, string> = {
  none: 'No relationship',
  threat: 'Threat',
  existential: 'Existential threat',
  shared: 'Shared interests',
  'shared-threat': 'Shared interests, but a threat',
  'shared-existential': 'Shared interests, but an existential threat',
}

/** How the chronicle words it: "holds the Egyptians <words>". */
export const STANCE_WORDS: Record<Stance, string> = {
  none: 'in no particular regard',
  threat: 'a threat',
  existential: 'an existential threat',
  shared: 'a people with shared interests',
  'shared-threat': 'a people with shared interests, yet a threat',
  'shared-existential': 'a people with shared interests, yet an existential threat',
}

export const MAX_BELIEF = 500

export const isStance = (s: unknown): s is Stance => typeof s === 'string' && (STANCES as string[]).includes(s)

export interface CurrentStance {
  stance: Stance
  belief?: string
  turn: number
}

/**
 * An empire's stances as they stand: target -> its latest entry, for targets
 * still standing (none at all once the holder is gone). `before`: only entries set before that chronicle event (the
 * stance when an action was told; empires fallen since still count). A 'none' is kept (it may carry a belief);
 * callers that only want real stances skip it.
 */
export function stancesOf(g: Pick<GameData, 'stances' | 'empires'>, holder: EmpireId, before?: number): Map<EmpireId, CurrentStance> {
  const out = new Map<EmpireId, CurrentStance>()
  if (before === undefined && !g.empires[holder]) return out
  for (const e of g.stances ?? []) {
    if (e.holder !== holder || (before !== undefined && e.at >= before)) continue
    out.set(e.target, { stance: e.stance, turn: e.turn, ...(e.belief ? { belief: e.belief } : {}) })
  }
  // Now, a stance toward an empire that is gone is dropped; at a past moment (`before`), the empires it names stood then.
  if (before === undefined) for (const target of [...out.keys()]) if (!g.empires[target]) out.delete(target)
  return out
}

/** The empires an empire can hold a stance toward: every other standing empire, the same player's included (two empires of one player can still fear each other in the story). */
export function stanceTargets(g: Pick<GameData, 'empires'>, holder: EmpireId): EmpireId[] {
  return Object.values(g.empires)
    .filter((e) => e.id !== holder)
    .map((e) => e.id)
}

/** A new entry's seq. */
export const nextStanceSeq = (g: Pick<GameData, 'stances'>) => (g.stances?.[g.stances.length - 1]?.seq ?? 0) + 1

