// Rules version 29 (GameData.lastArtefacts, RULES.md AMBIG-41): General AI and
// Internet end the game, Social Media keeps the Internet out. And the line a
// card shows under its event: what the rules do with it in this game.

import { createRandom } from '@game-platform/sdk'
import { describe, expect, it } from 'vitest'
import { CE_CARDS, CE_ID_BASE } from '../data/cards/ce/index.ts'
import { cardById } from '../data/cards/index.ts'
import { firstLevelOf } from '../data/progress.ts'
import { playArtefact } from '../engine/civilise.ts'
import { contextFor, gameDefinitionV28, withEnvelope, type GameState } from '../rules.ts'
import { newGame, play } from '../testing.ts'
import type { Empire } from '../types.ts'
import { eventRulesNote } from '../view/eventTargets.ts'

const card = (no: number) => CE_ID_BASE + no
const GENERAL_AI = card(163)
const INTERNET = card(27)

/** p1 (the first of `players`) civilises with an age 7 empire that has every artefact the two need, both cards in hand. */
function world({ players = 3, glory = [10, 20, 30, 0, 0], rival = 0, artefactEffects = true, last = true, social = false, moon = false }: { players?: number; glory?: number[]; rival?: number; artefactEffects?: boolean; last?: boolean; social?: boolean; moon?: boolean } = {}): GameState {
  const s = newGame({ players, options: { map: 'ce', cardSets: ['ce'], artefactEffects } })
  const ctx = contextFor(s, createRandom('last', 1))
  const g = ctx.g
  if (!last) delete g.lastArtefacts
  Object.values(g.players).forEach((p, i) => Object.assign(p, { hand: [], glory: glory[i] }))
  g.players.p1.hand = [GENERAL_AI, INTERNET]
  const raise = (id: string, no: number, owner: string, area: string, level: number, cardArtefacts: string[]) => {
    g.empires[id] = { id, cardId: card(no), owner, counterSet: owner === 'p2' ? 'blue-dark' : 'red-dark', name: CE_CARDS.find((c) => c.id === card(no))!.empire.name, level, money: 10, capital: null, homeland: area, elites: 0, cardArtefacts, plusGo: 0, plusGoUsedTurn: 0, noCavalry: false, noShips: false, usedWildTurn: 0, tradedTurn: 0, startedTurn: 0, startAge: 7, lostAreaTurn: 0, defendedAgainst: [], renouncedReligions: [], passed49At: null } as Empire
    g.areas[area].heldBy = id
    g.units[`${id}-u`] = { id: `${id}-u`, empireId: id, type: 'rifle', set: g.empires[id].counterSet, area, mp: 0 }
  }
  const level = firstLevelOf(7)
  raise('e1', 40, 'p1', 'palestine', level + 1, ['marsLanding', ...(moon ? ['moonLanding'] : [])])
  raise('e2', 41, 'p2', 'egypt', level + 1 + rival, [])
  g.areas.palestine.artefacts = [{ id: 'computing', empireId: 'e1' }, { id: 'satellites', empireId: 'e1' }]
  g.blueMarkers.computing = level
  g.blueMarkers.satellites = level
  if (social) g.areas.egypt.artefacts = [{ id: 'socialMedia', empireId: 'e2' }]
  g.markers.push({ id: 'mc', owner: 'p1', face: 'civilise', empireId: 'e1', flipped: true, usedAs: 'civilise' })
  g.step = { kind: 'civilise', marker: 'mc', player: 'p1', empireId: 'e1', stage: 0, used: [], leaderDraws: 0, drawnLeader: null, urbanised: [] }
  return withEnvelope(s, g)
}
const civilise = (s: GameState, cardId: number, more: object[] = []) => play(s, { type: 'CIVILISE', playerId: 'p1', parts: [{ type: 'PLAY_ARTEFACT', cardId, empireId: 'e1' }, ...more], end: true } as never)

describe('General AI', () => {
  it('ends the game at once, won by its owner whatever the glory', () => {
    const after = civilise(world({ rival: -1 }), GENERAL_AI)
    expect(after.status).toBe('completed')
    expect(after.winnerPlayerIds).toEqual(['p1'])
    expect(after.game.players.p1.glory).toBe(10)
    expect(after.game.ended!.reason).toMatch(/General AI/)
  })

  it('needs the empire to be alone the most advanced', () => {
    expect(() => civilise(world({ rival: 0 }), GENERAL_AI)).toThrow(/alone the most advanced/)
    expect(() => civilise(world({ rival: 1 }), GENERAL_AI)).toThrow(/alone the most advanced/)
  })
})

describe('Internet', () => {
  const picked = (s: GameState) => s.game.discard.filter((c) => c !== INTERNET)
  const sum = (ids: number[]) => ids.reduce((n, c) => n + cardById(c).value, 0)

  it('picks two cards for each player ahead with 4 or fewer players, and most glory wins', () => {
    const before = world()
    const after = civilise(before, INTERNET)
    expect(picked(after)).toHaveLength(4)
    expect(after.game.players.p1.glory).toBe(10 + sum(picked(after)))
    expect(after.status).toBe('completed')
    const best = Math.max(...Object.values(after.game.players).map((p) => p.glory))
    expect(after.winnerPlayerIds!.every((p) => after.game.players[p].glory === best)).toBe(true)
  })

  it('picks one each with 5 players, and none for a player level or behind', () => {
    const after = civilise(world({ players: 5, glory: [10, 20, 30, 10, 0] }), INTERNET)
    expect(picked(after)).toHaveLength(2)
    expect(picked(civilise(world({ glory: [30, 30, 0] }), INTERNET))).toHaveLength(0)
  })

  it('pays the Moon landing for ending the game', () => {
    expect(civilise(world({ glory: [30, 0, 0], moon: true }), INTERNET).game.players.p1.glory).toBe(37)
  })

  it('drops the rest of a plan sent with it', () => {
    expect(civilise(world(), INTERNET, [{ type: 'URBANISE', areas: ['palestine'] }]).status).toBe('completed')
  })

  it('can’t be played while Social Media is on the map', () => {
    expect(() => civilise(world({ social: true }), INTERNET)).toThrow(/Social Media/)
  })
})

it('does nothing in a game under older rules, where both could be played freely', () => {
  for (const c of [GENERAL_AI, INTERNET]) {
    const ctx = contextFor(world({ last: false, rival: 1, social: true }), createRandom('old', 1))
    playArtefact(ctx, 'p1', c, 'e1', undefined, undefined, undefined)
    expect(ctx.g.step.kind).toBe('civilise')
    expect(ctx.g.ended).toBeNull()
  }
  expect(newGame({}).game.lastArtefacts).toBe(true)
  expect(newGame({ rulesVersion: gameDefinitionV28.rulesVersion }).game.lastArtefacts).toBeUndefined()
})

describe('what a card says the rules do with its event', () => {
  const notes = (playMode: 'hotseat' | 'live') => {
    const g = newGame({ players: 3, playMode, options: { map: 'ce', cardSets: ['ce'] } }).game
    return new Map(CE_CARDS.map((c) => [c.id - CE_ID_BASE, eventRulesNote(g, c.id)]))
  }

  it('hotseat: only the two events left out have no effect, and La Belle Alliance runs in part', () => {
    const all = notes('hotseat')
    const saying = (re: RegExp) => [...all].filter(([, n]) => re.test(n)).map(([no]) => no)
    expect(saying(/^No effect/)).toEqual([18, 152])
    expect(saying(/in part/)).toEqual([77])
    expect(saying(/^The rules apply this event\.$/)).toHaveLength(162)
  })

  it('online: the reactions say they need a hotseat game', () => {
    const all = notes('live')
    expect(all.get(15)).toMatch(/hotseat/) // Bad Augury
    expect(all.get(84)).toMatch(/hotseat/) // Strange Omen
    expect(all.get(18)).toBe('No effect in this game.')
    expect([...all.values()].filter((n) => n === 'The rules apply this event.')).toHaveLength(61)
  })
})
