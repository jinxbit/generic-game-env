// Empire identities: for every empire card, a menu of who that people can be
// in a given game. The chronicle (not the rules) will roll one or two of them
// as an empire enters play; they then never change. What changes is the
// story around them: traditions, myths, grudges and relics that the
// chronicler records as the game goes on, told through the rulers and
// leaders who made each decision. Later empires inherit an identity, or
// pieces of story, depending on how they entered play.
//
// Nothing is wired up yet: no rolling, no prompt text. Nothing here touches
// GameState, so writing or rewording identities needs no rulesVersion bump.
//
// How an identity is written (agreed with Lior in the chronicle design,
// December 2026):
//   - `name` names the PEOPLE, not a thing: 'The Measurers', not 'a measuring
//     rod'. It is a way of life.
//   - `life` is one rule of daily life that follows from it, in plain words.
//   - `contradiction` is the split that makes it useful for stories: how they
//     see themselves against how others see them, or a fear inside the pride.
//   - Each is built by grouping what the name evokes around one shared value
//     (base-60, scribes and the law code all say "we count things"). Myths
//     and slanders count too; modern and contested peoples are described
//     neutrally, saying how each side sees it.
//   - Plain enough to need no explanation.
//
// Keyed by card id (CE card N is CE_ID_BASE + N), since an empire's own id
// (`e1`, ...) is minted when it starts. Only the CE deck has menus: the
// sample deck's cards are invented placeholders.

import { CE_ID_BASE } from '../cards/ce/index.ts'
import { CE_IDENTITIES_1 } from './ce1.ts'
import { CE_IDENTITIES_2 } from './ce2.ts'
import { CE_IDENTITIES_3 } from './ce3.ts'
import type { IdentitySpec } from './spec.ts'

export type { IdentitySpec } from './spec.ts'

export interface EmpireIdentity {
  /** Stable id within the empire's menu, from the name ('The Measurers' → 'measurers'). */
  id: string
  /** Who the people are, e.g. 'The Measurers'. */
  name: string
  /** One rule of daily life. */
  life: string
  /** The split that drives their stories. */
  contradiction: string
}

/** Fewest and most identities an empire's menu may hold. */
export const IDENTITY_MENU_SIZE = { min: 5, max: 8 } as const

/** 'The Drinkers of Haoma' → 'drinkersOfHaoma'. */
export function identityIdOf(name: string): string {
  const words = name.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean)
  const kept = words[0]?.toLowerCase() === 'the' ? words.slice(1) : words
  return kept.map((w, i) => (i === 0 ? w.toLowerCase() : w[0].toUpperCase() + w.slice(1).toLowerCase())).join('')
}

function toIdentity([name, life, contradiction]: IdentitySpec): EmpireIdentity {
  return { id: identityIdOf(name), name, life, contradiction }
}

/** CE identity specs by printed card number (1-165). */
export const CE_IDENTITY_SPECS: Readonly<Record<number, readonly IdentitySpec[]>> = {
  ...CE_IDENTITIES_1,
  ...CE_IDENTITIES_2,
  ...CE_IDENTITIES_3,
}

/** Identity menus by card id. */
export const EMPIRE_IDENTITIES: ReadonlyMap<number, readonly EmpireIdentity[]> = new Map(
  Object.entries(CE_IDENTITY_SPECS).map(([no, specs]) => [CE_ID_BASE + Number(no), specs.map(toIdentity)]),
)

/** The identity menu of the empire on card `cardId`; empty for a card that has none (the sample deck). */
export function identitiesOf(cardId: number): readonly EmpireIdentity[] {
  return EMPIRE_IDENTITIES.get(cardId) ?? []
}
