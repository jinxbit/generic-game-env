// Rules version 33 (GameData.boxCounters, RULES.md AMBIG-2): one counter of
// each blue artefact, and governments and religions without a limit.

import { createRandom, registerGame, replayActions } from '@game-platform/sdk'
import { describe, expect, it } from 'vitest'
import { ARTEFACT_BY_ID, ARTEFACTS } from '../data/artefacts.ts'
import { CE_CARDS, CE_ID_BASE } from '../data/cards/ce/index.ts'
import { cardById } from '../data/cards/index.ts'
import { firstLevelOf, isDark } from '../data/progress.ts'
import { artefactCounters, artefactProblem, playArtefact } from '../engine/civilise.ts'
import { takeOnRules } from '../engine/rulesUpdates.ts'
import { answerReaction, contextFor, gameDefinitionV32 } from '../rules.ts'
import { newGame, play } from '../testing.ts'
import type { Empire } from '../types.ts'

registerGame(gameDefinitionV32)

const ROADS = ARTEFACT_BY_ID.pavedRoads
const ROADS_CARD = CE_CARDS.find((c) => c.artefact === 'pavedRoads')!.id
const STRANGE_OMEN = CE_ID_BASE + 84
/** A level of age 3 out of the Dark age. */
const LEVEL = Array.from({ length: 50 }, (_, i) => i).find((l) => l >= firstLevelOf(3) && !isDark(l))!

/** p1 civilises with an age 3 empire that has Paved roads in Palestine and the card for another; p2 has an empire in Egypt. */
function world(rulesVersion?: number) {
  const ctx = contextFor(newGame({ players: 3, rulesVersion, playMode: 'hotseat', options: { map: 'ce', cardSets: ['ce'], artefactEffects: true } }), createRandom('blue', 1))
  const g = ctx.g
  Object.values(g.players).forEach((p) => (p.hand = []))
  g.players.p1.hand = [ROADS_CARD]
  const raise = (id: string, no: number, owner: string, areas: string[]) => {
    const set = owner === 'p2' ? 'blue-dark' : 'red-dark'
    g.empires[id] = { id, cardId: CE_ID_BASE + no, owner, counterSet: set, name: cardById(CE_ID_BASE + no).empire.name, level: LEVEL, money: 10, capital: null, homeland: areas[0], elites: 0, cardArtefacts: [], plusGo: 0, plusGoUsedTurn: 0, noCavalry: false, noShips: false, usedWildTurn: 0, tradedTurn: 0, startedTurn: 0, startAge: 3, lostAreaTurn: 0, defendedAgainst: [], renouncedReligions: [], passed49At: null } as Empire
    for (const a of areas) {
      g.areas[a].heldBy = id
      g.units[`${id}-${a}`] = { id: `${id}-${a}`, empireId: id, type: 'spear', set, area: a, mp: 0 }
    }
    return g.empires[id]
  }
  const mine = raise('e1', 40, 'p1', ['palestine', 'syria'])
  const theirs = raise('e2', 41, 'p2', ['egypt'])
  g.areas.palestine.artefacts = [{ id: 'pavedRoads', empireId: 'e1' }]
  g.blueMarkers.pavedRoads = firstLevelOf(3)
  g.markers.push({ id: 'mc', owner: 'p1', face: 'civilise', empireId: 'e1', flipped: true, usedAs: 'civilise' })
  g.step = { kind: 'civilise', marker: 'mc', player: 'p1', empireId: 'e1', stage: 0, used: [], leaderDraws: 0, drawnLeader: null, urbanised: [] }
  return { ctx, mine, theirs }
}
const roads = (ctx: ReturnType<typeof world>['ctx']) => Object.keys(ctx.g.areas).filter((a) => ctx.g.areas[a].artefacts.some((m) => m.id === 'pavedRoads')).sort()

describe('one counter of each blue artefact', () => {
  it('keeps a second one from any empire while the first is on the map, and says where it is', () => {
    const { ctx, theirs } = world()
    expect(() => playArtefact(ctx, 'p1', ROADS_CARD, 'e1', 'syria', undefined, undefined)).toThrow(/only Paved roads marker is in play, in Palestine/)
    expect(artefactProblem(ctx, ROADS, theirs, { area: 'egypt' })).toMatch(/only Paved roads marker/)
    ctx.g.areas.palestine.artefacts = []
    playArtefact(ctx, 'p1', ROADS_CARD, 'e1', 'syria', undefined, undefined)
    expect(roads(ctx)).toEqual(['syria'])
  })

  it('never runs out of governments and religions, and leaves the other counts alone', () => {
    const { ctx } = world()
    for (const a of ARTEFACTS) expect([a.id, artefactCounters(ctx, a)]).toEqual([a.id, a.colour === 'blue' ? 1 : a.kind ? Infinity : a.markers])
    const old = world(32).ctx
    for (const a of ARTEFACTS) expect(artefactCounters(old, a)).toBe(a.markers)
  })

  it('lets a fifth empire take a government that four have', () => {
    const problem = ({ ctx, mine }: ReturnType<typeof world>) => {
      for (let i = 0; i < 4; i++) ctx.g.empires[`x${i}`] = { ...structuredClone(mine), id: `x${i}`, cardArtefacts: ['autocracy'] }
      return artefactProblem(ctx, ARTEFACT_BY_ID.autocracy, mine)
    }
    expect(problem(world())).toBeNull()
    expect(problem(world(32))).toMatch(/All Autocracy markers are in play/)
  })

  it('was three under older rules', () => {
    const { ctx } = world(32)
    playArtefact(ctx, 'p1', ROADS_CARD, 'e1', 'syria', undefined, undefined)
    expect(roads(ctx)).toEqual(['palestine', 'syria'])
  })
})

describe('a running game that takes the rule on', () => {
  it('keeps the copies already on the map, and takes no more', () => {
    const { ctx, theirs } = world(32)
    playArtefact(ctx, 'p1', ROADS_CARD, 'e1', 'syria', undefined, undefined)
    takeOnRules(ctx, 32, 33)
    expect(roads(ctx)).toEqual(['palestine', 'syria'])
    expect(artefactProblem(ctx, ROADS, theirs, { area: 'egypt' })).toMatch(/only Paved roads marker/)
  })

  it('still places one played before the change, when the others let it stand', () => {
    const { ctx } = world(32)
    ctx.g.players.p2.hand = [STRANGE_OMEN]
    playArtefact(ctx, 'p1', ROADS_CARD, 'e2', 'egypt', undefined, undefined)
    expect(ctx.g.reaction?.asked).toEqual(['p2'])
    takeOnRules(ctx, 32, 33)
    answerReaction(ctx, 'p2', undefined)
    expect(roads(ctx)).toEqual(['egypt', 'palestine'])
  })

  it('has it from its rules change on, and replays', () => {
    expect(newGame({}).game.boxCounters).toBe(true)
    const old = newGame({ rulesVersion: 32 })
    expect(old.game.boxCounters).toBeUndefined()
    const after = play(old, { type: 'CHANGE_RULES', playerId: null, rulesVersion: 33 } as never)
    expect(after.game.boxCounters).toBe(true)
    expect(replayActions(old, after.actionHistory).game).toEqual(after.game)
  })
})
