// The transcribed CE deck (data/cards/ce): every printed card turns into an
// engine card, and the parsers read the printed conventions the way the
// cards mean them. Card numbers are cited as on the cards (cN).

import { describe, expect, it } from 'vitest'
import { CE_CARDS, CE_ID_BASE, parseAges, parseLeaders, parseMoney, parseStarts, parseTrade } from '../data/cards/ce/index.ts'
import { PRINTED_CARDS } from '../data/cards/ce/printed.ts'
import { ARTEFACT_BY_ID } from '../data/artefacts.ts'
import { cardById } from '../data/cards/index.ts'
import { CE_EVENT_SUMMARIES, eventSummary } from '../view/eventSummaries.ts'

describe('7 Ages CE deck', () => {
  it('has all 165 cards, numbered 1-165, each with a known artefact', () => {
    expect(PRINTED_CARDS.map((c) => c.no)).toEqual(Array.from({ length: 165 }, (_, i) => i + 1))
    for (const card of CE_CARDS) {
      expect(ARTEFACT_BY_ID[card.artefact], `c${card.id - CE_ID_BASE} ${card.artefact}`).toBeDefined()
      expect(card.value).toBeGreaterThanOrEqual(0)
      expect(card.value).toBeLessThanOrEqual(7)
      expect(card.empire.ages.length, `c${card.id - CE_ID_BASE} ages`).toBeGreaterThan(0)
      expect(card.event.timing.length, `c${card.id - CE_ID_BASE} timing`).toBeGreaterThan(0)
    }
  })

  it('is in the card registry under ids 1000 + card number', () => {
    expect(cardById(CE_ID_BASE + 12).empire.name).toBe('Romans')
    expect(cardById(CE_ID_BASE + 12).set).toBe('ce')
  })

  it('reads ages, keeping only the unconditional ones', () => {
    expect(parseAges('1, 2')).toEqual([1, 2])
    expect(parseAges('2~5')).toEqual([2, 3, 4, 5])
    expect(parseAges('2 (& 1 if Etruscans (c52) in play)')).toEqual([2])
    expect(parseAges('any')).toEqual([1, 2, 3, 4, 5, 6, 7])
  })

  it('reads money, trade and leaders', () => {
    expect(parseMoney('15 x age')).toEqual({ money: 0, moneyPerAge: 15 })
    expect(parseMoney('15 + age')).toEqual({ money: 15, moneyPerAge: 1 })
    expect(parseMoney('20 - age')).toEqual({ money: 20, moneyPerAge: -1 })
    expect(parseTrade('+0 (+1 in age 1)')).toEqual({ trade: 0, tradeByAge: { 1: 1 } })
    expect(parseTrade('-1 (+1 ages 4~6, +2 age 7)')).toEqual({ trade: -1, tradeByAge: { 4: 1, 5: 1, 6: 1, 7: 2 } })
    expect(parseTrade('+2 (+0 from age 5 onwards)')).toEqual({ trade: 2, tradeByAge: { 5: 0, 6: 0, 7: 0 } })
    expect(parseLeaders('4 (Caesar~2, Jesus~2)')).toEqual({ leaders: 4, namedLeaders: [{ age: 2, name: 'Caesar', types: ['populist', 'strategist', 'tactician'] }, { age: 2, name: 'Jesus', types: ['philosopher', 'religious'] }] })
  })

  it('reads named start areas and leaves generic ones as text', () => {
    expect(parseStarts('Egypt (L6)')).toEqual(['egypt'])
    expect(parseStarts('Burgundy (I4), Black Forest or Low Countries (J4)')).toEqual(['burgundy', 'blackForest', 'lowCountries'])
    expect(parseStarts('any steppe area')).toEqual([])
    const nomads = CE_CARDS.find((c) => c.empire.name === 'Steppe Nomads')!
    expect(nomads.empire.specialText).toContain('any steppe area')
  })

  it('turns glory icons into glory categories (c1 Pharaonic Egyptians, c30 Vikings)', () => {
    const egypt = cardById(CE_ID_BASE + 1).empire
    expect(egypt.glory.map((g) => g.kind)).toEqual(['homeland', 'areas', 'areas', 'artefacts'])
    expect(egypt.gold).toBe(true)
    const vikings = cardById(CE_ID_BASE + 30).empire
    expect(vikings.barbarianAges).toEqual([1, 2, 3])
    // The 'no cities' icon with no age on it: Barbarian throughout from rules version 3 (c94 Early Finns, c7 Aryans).
    for (const no of [7, 59, 94, 106, 116]) {
      expect(cardById(CE_ID_BASE + no).empire.barbarianThroughout).toBe(true)
      expect(cardById(CE_ID_BASE + no).empire.barbarianAges).toBeUndefined()
    }
    expect(vikings.glory.some((g) => g.kind === 'nonEuropean')).toBe(true)
  })

  it('marks the no-cavalry and no-ships icons (c10 Toltecs, Aztecs)', () => {
    const aztecs = cardById(CE_ID_BASE + 10).empire
    expect(aztecs.noCavalry).toBe(true)
    expect(aztecs.noShips).toBe(true)
  })
})

describe('7 Ages CE leaders', () => {
  it('gives every named leader on a card the abilities on its counter', () => {
    // The module has no counter for these three (data gap, README).
    const noCounter = ['Lincoln', 'Whitlam', 'Zelensky']
    const missing = CE_CARDS.flatMap((c) => (c.empire.namedLeaders ?? []).filter((l) => l.types.length === 0 && !noCounter.includes(l.name)).map((l) => `${c.empire.name}: ${l.name}`))
    expect(missing).toEqual([])
  })

  it('gives every event a terse summary, and no summary is left over', () => {
    const missing = CE_CARDS.filter((c) => !eventSummary(c)).map((c) => `c${c.id - CE_ID_BASE} ${c.event.name}`)
    expect(missing).toEqual([])
    const names = new Set(PRINTED_CARDS.map((c) => c.event.name))
    expect(Object.keys(CE_EVENT_SUMMARIES).filter((n) => !names.has(n))).toEqual([])
    for (const s of Object.values(CE_EVENT_SUMMARIES)) expect(s.length, s).toBeLessThanOrEqual(50)
  })
})
