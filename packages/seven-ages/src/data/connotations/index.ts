// Base connotations: for every empire card, the twenty associations its name
// carries, true or untrue. They are the raw material of the chronicle's
// "connotations as cultural genes" idea (design doc, "New notes"): the
// chronicle layer will draw a few at random and the chronicler fuses them
// into a new, world-specific term. Nothing here is wired up yet — the rolling
// and fusing wait on open design calls.
//
// Chronicle-only content: no rule reads it and nothing here touches
// GameState, so adding or rewording entries needs no rulesVersion bump.
//
// How the lists are written (the rules from Lior's notes and test runs):
//   - Exactly 20 per empire (BASE_CONNOTATION_COUNT; a test checks it).
//   - Spread across areas of life (food, death, colour, craft, fear, law,
//     faith, trade, war, everyday custom, ...) so a roll of three doesn't land
//     on one train of thought.
//   - Include what the name evokes whether true or not: popular myths and
//     slanders too, marked as such ("(a myth)", "(a Roman slander)",
//     "(a stereotype)") and phrased neutrally, without taking sides —
//     especially for modern or contested peoples.
//   - Short, like 'Base-60 counting (our hours, minutes and circles)'. No
//     weak near-duplicates within one empire.
//
// Keyed by card id (the empire's card; CE card N is id CE_ID_BASE + N), since
// an empire's own id (`e1`, ...) is minted when it starts. Only the CE deck
// has lists: the sample deck's cards are invented placeholders.

import { CE_ID_BASE } from '../cards/ce/index.ts'
import { CE_CONNOTATIONS_1 } from './ce1.ts'
import { CE_CONNOTATIONS_2 } from './ce2.ts'
import { CE_CONNOTATIONS_3 } from './ce3.ts'
import { CE_CONNOTATIONS_4 } from './ce4.ts'
import { CE_CONNOTATIONS_5 } from './ce5.ts'

/** How many base connotations every empire has. */
export const BASE_CONNOTATION_COUNT = 20

/** CE base connotations by printed card number (1-165). */
export const CE_BASE_CONNOTATIONS: Readonly<Record<number, readonly string[]>> = {
  ...CE_CONNOTATIONS_1,
  ...CE_CONNOTATIONS_2,
  ...CE_CONNOTATIONS_3,
  ...CE_CONNOTATIONS_4,
  ...CE_CONNOTATIONS_5,
}

/** Base connotations by card id. */
export const BASE_CONNOTATIONS: ReadonlyMap<number, readonly string[]> = new Map(
  Object.entries(CE_BASE_CONNOTATIONS).map(([no, list]) => [CE_ID_BASE + Number(no), list]),
)

/** The base connotations of the empire on card `cardId`; empty for a card that has none (the sample deck). */
export function baseConnotationsOf(cardId: number): readonly string[] {
  return BASE_CONNOTATIONS.get(cardId) ?? []
}
