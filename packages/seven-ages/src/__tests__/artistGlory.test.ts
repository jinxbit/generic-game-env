// An Artist (or Scientist) in Range wins its empire 1 glory when a green (or
// blue) artefact marker is placed on the map (08.016, Artist). A religion or
// government goes on the empire card, not the map, so it pays no leader:
// ULU5V turn 19 gave the Syracusans' Artist-Populist 3 glory for Autocracy,
// Christianity and Buddhism played on other empires' cards.

import { createRandom } from '@game-platform/sdk'
import { describe, expect, it } from 'vitest'
import { CE_CARDS } from '../data/cards/ce/index.ts'
import { firstLevelOf } from '../data/progress.ts'
import { playArtefact } from '../engine/civilise.ts'
import { gloryCategoriesOf, gloryCategorySources, scoreEmpire } from '../engine/harvest.ts'
import { takeOnRules } from '../engine/rulesUpdates.ts'
import type { Ctx } from '../engine/context.ts'
import { contextFor } from '../rules.ts'
import { newGame } from '../testing.ts'
import type { Empire } from '../types.ts'

function world(): Ctx {
  const s = newGame({ players: 3, options: { map: 'ce', cardSets: ['ce'], artefactEffects: true } })
  const ctx = contextFor(s, createRandom('artist-glory', 1))
  for (const p of Object.values(ctx.g.players)) p.hand = []
  return ctx
}

function raise(ctx: Ctx, id: string, owner: string, areas: string[]): Empire {
  const card = CE_CARDS[0]
  const e: Empire = {
    id, cardId: card.id, owner, counterSet: owner === 'p1' ? 'red-dark' : 'blue-dark',
    name: id, level: firstLevelOf(2), money: 10,
    capital: null, homeland: areas[0], elites: 0, cardArtefacts: [], plusGo: 0, plusGoUsedTurn: 0,
    noCavalry: false, noShips: false, usedWildTurn: 0, tradedTurn: 0, startedTurn: 0, startAge: 2, lostAreaTurn: 0,
    defendedAgainst: [], renouncedReligions: [], passed49At: null,
  }
  ctx.g.empires[id] = e
  for (const area of areas) {
    ctx.g.areas[area].heldBy = id
    ctx.g.units[`u-${id}-${area}`] = { id: `u-${id}-${area}`, empireId: id, type: 'spear', set: e.counterSet, area, mp: 0 }
  }
  return e
}

function play(ctx: Ctx, artefact: string, e: Empire, area?: string): void {
  const cardId = CE_CARDS.find((c) => c.artefact === artefact)!.id
  ctx.g.players.p1.hand.push(cardId)
  ctx.g.step = { kind: 'civilise', marker: 'm1', player: 'p1', empireId: e.id, stage: 0, used: [], leaderDraws: 0, drawnLeader: null, urbanised: [] }
  playArtefact(ctx, 'p1', cardId, e.id, area, undefined, undefined)
}

const artistGlory = (ctx: Ctx) => ctx.g.chronicle.filter((ev) => ev.kind === 'glory' && String(ev.data?.why).startsWith('Artist near'))

describe('Artist glory for a placed artefact', () => {
  it('pays nothing for a government played on the empire card', () => {
    const ctx = world()
    const e = raise(ctx, 'e1', 'p1', ['greece'])
    const artistEmpire = raise(ctx, 'e2', 'p2', ['thracia'])
    ctx.g.leaders.l1 = { id: 'l1', counter: 'Ar', name: 'Artist', types: ['artist'], named: false, empireId: artistEmpire.id, area: 'thracia' }
    play(ctx, 'autocracy', e)
    expect(e.cardArtefacts).toContain('autocracy')
    expect(artistGlory(ctx)).toEqual([])
  })

  it('still pays for a green marker placed on the map in Range', () => {
    const ctx = world()
    const e = raise(ctx, 'e1', 'p1', ['greece'])
    const artistEmpire = raise(ctx, 'e2', 'p2', ['thracia'])
    ctx.g.leaders.l1 = { id: 'l1', counter: 'Ar', name: 'Artist', types: ['artist'], named: false, empireId: artistEmpire.id, area: 'thracia' }
    play(ctx, 'greatLibrary', e, 'greece')
    expect(ctx.g.areas.greece.artefacts.map((m) => m.id)).toEqual(['greatLibrary'])
    expect(artistGlory(ctx)).toHaveLength(1)
  })
})

// The rulebook's example (p.12): "the Huns (card 68) would gain 1 glory, while
// the Qin (card 100) would gain 3, if they have 1 artist and the most artefacts".
describe('Artist raises the artefacts glory category (rules version 39)', () => {
  function harvest(no: number, artefacts: string[], opts: { old?: boolean; artists?: number; red?: boolean } = {}) {
    const ctx = world()
    if (opts.old) delete ctx.g.artistCategory
    const e = raise(ctx, 'mine', 'p1', ['thracia', 'greece'])
    e.cardId = CE_CARDS.find((c) => c.id === 1000 + no)!.id
    ctx.g.areas.greece.artefacts = artefacts.map((id) => ({ id, empireId: e.id }))
    if (opts.red) e.cardArtefacts.push('revolution')
    for (let i = 0; i < (opts.artists ?? 1); i++) ctx.g.leaders[`l${i}`] = { id: `l${i}`, counter: 'Ar', name: 'Artist', types: ['artist'], named: false, empireId: e.id, area: 'thracia' }
    return { ctx, e, line: () => scoreEmpire(ctx, e).find((l) => l.contest?.includes('artefact')) }
  }

  it('gives an empire without the icon (Huns, Syracusans) one of 1', () => {
    for (const no of [68, 56]) expect(harvest(no, ['greatLibrary']).line()).toMatchObject({ glory: 1, value: 1, places: 1 })
    expect(harvest(68, ['greatLibrary'], { artists: 0 }).line()).toBeUndefined()
  })

  it('makes the Qin’s 2 a 3, and names the Artist as the reason', () => {
    const { ctx, e, line } = harvest(100, ['greatLibrary'])
    expect(line()).toMatchObject({ glory: 3, value: 1, places: 3 })
    expect(gloryCategorySources(ctx, e)[gloryCategoriesOf(ctx, e).findIndex((c) => c.kind === 'artefacts')]).toEqual(['Artist'])
  })

  it('pays nothing without artefacts, or when red ones cancel them', () => {
    expect(harvest(56, []).line()).toMatchObject({ glory: 0, value: 0 })
    expect(harvest(56, ['greatLibrary'], { red: true }).line()).toMatchObject({ glory: 0, value: 0 })
  })

  it('counted as an artefact before, until a running game takes the new rules on', () => {
    expect(harvest(56, ['greatLibrary'], { old: true }).line()).toBeUndefined()
    const { ctx, line } = harvest(100, ['greatLibrary'], { old: true })
    expect(line()).toMatchObject({ glory: 2, value: 2 })
    takeOnRules(ctx, 38, 39)
    expect(line()).toMatchObject({ glory: 3, value: 1 })
  })
})
