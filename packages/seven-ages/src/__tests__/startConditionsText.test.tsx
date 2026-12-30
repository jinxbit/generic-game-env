// The special starting ages on a card (Etruscans "2 (& 1 if Cisalpine
// unoccupied)"): the badge marks them "2 (1?)", and its hover and the card's
// details say on which condition.

import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { CE_CARDS } from '../data/cards/ce/index.ts'
import { cardById } from '../data/cards/index.ts'
import { newGame } from '../testing.ts'
import { AgeBadge } from '../view/HandCard.tsx'
import { StartConditions } from '../view/StartConditions.tsx'
import { extraAges, onlyIfText, setupSentence, startAgesTitle, startAreasText } from '../view/startConditionsText.ts'

const ce = (no: number) => cardById(1000 + no).empire

describe('special starting ages', () => {
  it('words each kind of condition', () => {
    expect(startAgesTitle(ce(52))).toBe('Starts in age 2.\nAlso age 1 if Cis-Alpine (J4) is vacant (no units at all).')
    expect(startAgesTitle(ce(116))).toContain('Also age 1 if Dacia (L4) and Thracia (K4) are vacant')
    expect(startAgesTitle(ce(12))).toContain('Also age 1 if Etruscans (c52) in play.')
    expect(startAgesTitle(ce(4))).toContain('if neither Zhou (Chou) (c108) nor Qin (Ch’in) (c100) in play')
    expect(startAgesTitle(ce(37))).toContain('if England (I4) is held by Saxons (c23), Normans (c36) or Vikings, Danes (c30)')
    expect(startAgesTitle(ce(117))).toContain('if every steppe area is vacant')
    expect(startAgesTitle(ce(50))).toContain('Also age 5 if its start area is held by an empire whose capital is outside North America')
    expect(onlyIfText(ce(43))).toBe('only if Italians (c44) not in play')
  })

  it('lists only the ages a condition adds', () => {
    expect(extraAges(ce(52))).toEqual([1])
    expect(extraAges(ce(4))).toEqual([2])
    expect(extraAges(ce(43))).toEqual([])
    expect(extraAges(ce(1))).toEqual([])
  })

  it('marks them on the age badge with a "?", and explains on hover', () => {
    const { container } = render(<AgeBadge ages={ce(52).ages} empire={ce(52)} />)
    const badge = container.firstElementChild!
    expect(badge.textContent).toBe('ages2(1?)')
    expect(badge.getAttribute('title')).toContain('Cis-Alpine (J4) is vacant')
    const plain = render(<AgeBadge ages={ce(43).ages} empire={ce(43)} />).container.firstElementChild!
    expect(plain.textContent).toBe('ages3–5!')
    expect(plain.getAttribute('title')).toBe('Starts in ages 3–5, only if Italians (c44) not in play.')
  })
})

describe('the start conditions block', () => {
  it('says where every card starts, start rules included', () => {
    for (const c of CE_CARDS) expect(startAreasText(c.empire), c.empire.name).not.toBe('')
    expect(startAreasText(ce(7))).toBe('any steppe area')
    expect(startAreasText(ce(146))).toBe('Any leaderless coastal area adjacent to the E. Mediterranean (L5)')
    expect(startAreasText(ce(99))).toBe('Any leaderless disordered land area controlled by an empire with its capital on another continent')
    expect(startAreasText(ce(125))).toBe('Dacia (L4) and Alaric’s area')
  })

  it('words the set-up number, level ones too', () => {
    expect(setupSentence(ce(9))).toBe('level with the most advanced empire')
    expect(setupSentence(ce(1))).toBe('-1 level from the most advanced empire (+1 in age 1)')
    expect(setupSentence(ce(125))).toBe('-2 levels from the most advanced empire, or level with Goths (c20)')
    expect(setupSentence(ce(78))).toContain('age minus 7')
    expect(setupSentence(ce(162))).toBe('the same as the empire it starts from')
  })

  it('shows ages with their conditions, areas, set-up and money under one heading', () => {
    const g = newGame({ players: 3, options: { map: 'ce', cardSets: ['ce'] } }).game
    const { getByRole } = render(<StartConditions g={g} card={cardById(1052)} />)
    const text = getByRole('region', { name: 'Start conditions of Etruscans' }).textContent
    for (const x of ['Start conditions', 'Ages2', 'also age 1 if Cis-Alpine (J4) is vacant', 'WhereCis-Alpine (J4)', 'Set-up-2 levels', 'Money$15']) expect(text).toContain(x)
  })
})
