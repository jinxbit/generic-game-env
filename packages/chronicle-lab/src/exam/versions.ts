// The versions of the computer player the exam can be sat by. A later version
// is added here on the day it becomes the one the game plays with, by what the
// one before it lacks: its parts are switches in ai/weights.ts.
import type { Weights } from '@game-platform/seven-ages/training'

export interface Version {
  name: string
  /** What sets it apart, for a reader. */
  about: string
  numbers: Partial<Weights>
}

export const VERSIONS: Record<string, Version> = {
  '2026-12-29': {
    name: 'Older AI (29 December)',
    about: 'Goes by glory alone, but doesn’t look at who stands next door, takes up religions whoever gains by them, and decides for each empire by itself.',
    numbers: { beside: 0, sense: 0, guard: 0, whole: 0, purpose: 0, pain: 0.5, led: 0, takers: 0, handed: 0, rehearse: 0 },
  },
  '2026-12-30': {
    name: 'Newer AI (30 December)',
    about: 'Counts what its neighbours could take, guards homelands first, weighs what a religion hands to the others, and makes one choice for all its empires.',
    numbers: { beside: 1, sense: 1, guard: 0.25, whole: 1, purpose: 1, pain: 1, led: 0, takers: 0, handed: 0, rehearse: 0 },
  },
  '2026-12-30-2': {
    name: 'Newer AI with fixes (30 December, second)',
    about: 'Also counts what a rival gains by an area left to it, chooses the cards it trades by what the other side can do with them, and lets leaders march with joint attacks.',
    numbers: { beside: 1, sense: 1, guard: 0.25, whole: 1, purpose: 1, pain: 1, led: 1, takers: 1, handed: 1, rehearse: 0 },
  },
  '2026-12-30-3': {
    name: 'Newer AI that plays the turn out (30 December, third)',
    about: 'Before choosing its actions, up to turn 20, it also plays the turn out in its head for its best plans, everybody else choosing and moving as it thinks they would.',
    numbers: { beside: 1, sense: 1, guard: 0.25, whole: 1, purpose: 1, pain: 1, led: 1, takers: 1, handed: 1, rehearse: 2 },
  },
}
