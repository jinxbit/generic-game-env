// Rules versions 33 to 37 (GameData.boxCounters, greenCounters and oneRedCounter, RULES.md AMBIG-2; spentArtefacts, AMBIG-45; printedTreaty, AMBIG-46): one counter of
// each blue artefact, and governments and religions without a limit,
// and the green artefacts' counters of the VASSAL module.

import { createRandom, registerGame, replayActions } from '@game-platform/sdk'
import { describe, expect, it } from 'vitest'
import { ARTEFACT_BY_ID, ARTEFACTS, GREEN_COUNTERS } from '../data/artefacts.ts'
import { COLOURS, COUNTER_MIX, SHADES } from '../data/units.ts'
import { CE_CARDS, CE_ID_BASE } from '../data/cards/ce/index.ts'
import { cardById } from '../data/cards/index.ts'
import { firstLevelOf, isDark } from '../data/progress.ts'
import { artefactCounters, artefactProblem, playArtefact } from '../engine/civilise.ts'
import { poolSize, setLevel } from '../engine/query.ts'
import { takeOnRules } from '../engine/rulesUpdates.ts'
import { discardEmpire, endOfAction } from '../engine/upkeep.ts'
import { answerReaction, contextFor, gameDefinitionV32, gameDefinitionV33, gameDefinitionV34, gameDefinitionV35, gameDefinitionV36 } from '../rules.ts'
import { newGame, play } from '../testing.ts'
import type { Empire } from '../types.ts'

registerGame(gameDefinitionV32)
registerGame(gameDefinitionV33)
registerGame(gameDefinitionV34)
registerGame(gameDefinitionV35)
registerGame(gameDefinitionV36)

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
    const { ctx } = world(33)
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

describe('the green artefacts’ counters (rules version 34)', () => {
  const why = (ctx: ReturnType<typeof world>['ctx'], id: string, e: Empire, area?: string) => artefactProblem(ctx, ARTEFACT_BY_ID[id], e, { area })

  it('are those of the box, and as before in older games', () => {
    const { ctx } = world()
    const old = world(33).ctx
    for (const [id, n] of Object.entries(GREEN_COUNTERS)) {
      expect(ARTEFACT_BY_ID[id].colour).toBe('green')
      expect(artefactCounters(ctx, ARTEFACT_BY_ID[id])).toBe(n)
      expect(artefactCounters(old, ARTEFACT_BY_ID[id])).toBe(ARTEFACT_BY_ID[id].markers)
    }
  })

  it('allow one Forum', () => {
    const forum = (v?: number) => {
      const { ctx, theirs } = world(v)
      Object.assign(ctx.g.areas.egypt, { city: 1, disordered: false })
      ctx.g.areas.palestine.artefacts = [{ id: 'forum', empireId: 'e1' }]
      return why(ctx, 'forum', theirs, 'egypt')
    }
    expect(forum()).toMatch(/only Forum marker is in play, in Palestine/)
    expect(forum(33)).toBeNull()
  })

  it('allow two Peace treaties in force, whatever markers ended ones left', () => {
    const { ctx, mine } = world()
    const treaty = { a: 'e1', b: 'e2', areaA: 'palestine', areaB: 'egypt' }
    ctx.g.areas.palestine.artefacts = Array.from({ length: 5 }, () => ({ id: 'peaceTreaty', empireId: 'e1' }))
    ctx.g.peaceTreaties = [treaty]
    expect(why(ctx, 'peaceTreaty', mine, 'syria')).toBeNull()
    ctx.g.peaceTreaties = [treaty, treaty]
    expect(why(ctx, 'peaceTreaty', mine, 'syria')).toMatch(/All Peace treaty markers/)
  })

  it('give each religion one Great Temple', () => {
    const temple = (v: number | undefined, there: 'islam' | 'hinduism') => {
      const { ctx, mine, theirs } = world(v)
      mine.cardArtefacts = ['islam']
      theirs.cardArtefacts = ['islam']
      Object.assign(ctx.g.areas.egypt, { greatTemple: there, artefacts: [{ id: 'greatTemple', empireId: 'e2' }] })
      return why(ctx, 'greatTemple', mine, 'syria')
    }
    expect(temple(undefined, 'islam')).toMatch(/Great Temple of Islam is already in Egypt/)
    expect(temple(undefined, 'hinduism')).toBeNull()
    expect(temple(33, 'islam')).toBeNull()
  })

  it('give each canal one Great Canal', () => {
    const canal = (v?: number) => {
      const { ctx, theirs } = world(v)
      theirs.level = firstLevelOf(6)
      ctx.g.blueMarkers.industrialRevolution = 1
      expect(why(ctx, 'greatCanal', theirs, 'egypt')).toBeNull()
      ctx.g.canals = [{ canal: 'suez', area: 'palestine', empireId: 'e1' }]
      expect(why(ctx, 'greatCanal', theirs, 'egypt')).toBeNull() // the canal's marker is gone
      ctx.g.areas.palestine.artefacts = [{ id: 'greatCanal', empireId: 'e1' }]
      return why(ctx, 'greatCanal', theirs, 'egypt')
    }
    expect(canal()).toMatch(/canal is already open/)
    expect(canal(33)).toBeNull()
  })
})

describe('one counter of each red artefact (rules version 35)', () => {
  const heresy = (v?: number) => {
    const { ctx, mine, theirs } = world(v)
    mine.cardArtefacts = ['islam', 'heresy']
    theirs.cardArtefacts = ['islam']
    return { ctx, mine, why: () => artefactProblem(ctx, ARTEFACT_BY_ID.heresy, theirs) }
  }

  it('keeps it from a second empire until the first is rid of it, and says who has it', () => {
    const { mine, why } = heresy()
    expect(why()).toBe(`The only Heresy marker is in play, on the ${mine.name} (08.015).`)
    mine.cardArtefacts = ['islam']
    expect(why()).toBeNull()
    expect(heresy(34).why()).toBeNull()
  })

  it('counts for every red one', () => {
    const { ctx } = world()
    for (const a of ARTEFACTS) if (a.colour === 'red') expect([a.id, artefactCounters(ctx, a)]).toEqual([a.id, 1])
  })
})

describe('artefacts that are over leave the map (rules version 36)', () => {
  const on = (ctx: ReturnType<typeof world>['ctx'], area: string) => ctx.g.areas[area].artefacts.map((m) => m.id)
  const treaty = (v?: number) => {
    const w = world(v)
    w.ctx.g.areas.syria.artefacts = [{ id: 'peaceTreaty', empireId: 'e1' }]
    if (w.ctx.g.printedTreaty) w.ctx.g.areas.egypt.artefacts = [{ id: 'peaceTreaty', empireId: 'e2' }]
    w.ctx.g.peaceTreaties = [{ a: 'e1', b: 'e2', areaA: 'syria', areaB: 'egypt' }]
    return w
  }
  const temple = (v?: number) => {
    const w = world(v)
    w.mine.cardArtefacts = ['islam']
    w.theirs.cardArtefacts = ['islam']
    Object.assign(w.ctx.g.areas.syria, { greatTemple: 'islam', artefacts: [{ id: 'greatTemple', empireId: 'e1' }] })
    return w
  }

  it('takes a Peace treaty off when either empire enters another age', () => {
    const { ctx, theirs } = treaty()
    endOfAction(ctx)
    expect(on(ctx, 'syria')).toEqual(['peaceTreaty'])
    setLevel(ctx, theirs, firstLevelOf(4), 'test')
    endOfAction(ctx)
    expect(ctx.g.peaceTreaties).toEqual([])
    expect(on(ctx, 'syria')).toEqual([])
    expect(on(ctx, 'egypt')).toEqual([])
    expect(on(ctx, 'palestine')).toEqual(['pavedRoads'])
    const old = treaty(35)
    setLevel(old.ctx, old.theirs, firstLevelOf(4), 'test')
    endOfAction(old.ctx)
    expect(on(old.ctx, 'syria')).toEqual(['peaceTreaty'])
  })

  it('takes a Peace treaty off when the second empire is gone', () => {
    const { ctx, theirs } = treaty()
    discardEmpire(ctx, theirs, 'test')
    endOfAction(ctx)
    expect(on(ctx, 'syria')).toEqual([])
  })

  it('takes a Great Temple off when one empire is left with its religion', () => {
    const { ctx, theirs } = temple()
    endOfAction(ctx)
    expect(on(ctx, 'syria')).toEqual(['greatTemple'])
    theirs.cardArtefacts = ['hinduism']
    endOfAction(ctx)
    expect(on(ctx, 'syria')).toEqual([])
    const old = temple(35)
    old.theirs.cardArtefacts = []
    endOfAction(old.ctx)
    expect(on(old.ctx, 'syria')).toEqual(['greatTemple'])
  })

  it('clears what a running game has left over when it takes the rule on', () => {
    const { ctx } = treaty(35)
    ctx.g.areas.egypt.artefacts = [{ id: 'peaceTreaty', empireId: 'e2' }]
    Object.assign(ctx.g.areas.palestine, { greatTemple: 'islam', artefacts: [{ id: 'greatTemple', empireId: 'e1' }] })
    takeOnRules(ctx, 35, 36)
    expect(['syria', 'egypt', 'palestine'].map((a) => on(ctx, a))).toEqual([['peaceTreaty'], [], []])
  })
})

describe('a Peace treaty as printed (rules version 37)', () => {
  const TREATY = CE_CARDS.find((c) => c.artefact === 'peaceTreaty')!.id
  const on = (ctx: ReturnType<typeof world>['ctx'], area: string) => ctx.g.areas[area].artefacts.map((m) => `${m.id} ${m.empireId}`)
  const sign = (v?: number, before: (w: ReturnType<typeof world>) => void = () => {}) => {
    const w = world(v)
    w.ctx.g.players.p1.hand = [TREATY]
    before(w)
    playArtefact(w.ctx, 'p1', TREATY, 'e1', 'syria', 'e2', 'egypt')
    return w
  }

  it('puts a marker in both empires, each an artefact with its glory', () => {
    const { ctx } = sign()
    expect(on(ctx, 'syria')).toEqual(['peaceTreaty e1'])
    expect(on(ctx, 'egypt')).toEqual(['peaceTreaty e2'])
    const old = sign(36).ctx
    expect(on(old, 'egypt')).toEqual([])
    expect(ctx.g.players.p1.glory).toBe(old.g.players.p1.glory)
    expect(ctx.g.players.p2.glory).toBe(old.g.players.p2.glory + 1)
    endOfAction(ctx)
    expect(ctx.g.peaceTreaties).toHaveLength(1)
  })

  it('is signed with another player’s empire, within Range, in an area free for it', () => {
    expect(() => sign(undefined, (w) => (w.theirs.owner = 'p1'))).toThrow(/another player/)
    expect(() => sign(undefined, ({ ctx }) => (ctx.g.areas.egypt.artefacts = [{ id: 'colossus', empireId: 'e2' }]))).toThrow(/Egypt already has an artefact/)
    const far = (w: ReturnType<typeof world>) => {
      w.ctx.g.areas.egypt.heldBy = null
      w.ctx.g.units['e2-egypt'].area = 'mexico'
      w.ctx.g.areas.mexico.heldBy = 'e2'
    }
    expect(() => {
      const w = world()
      w.ctx.g.players.p1.hand = [TREATY]
      far(w)
      playArtefact(w.ctx, 'p1', TREATY, 'e1', 'syria', 'e2', 'mexico')
    }).toThrow(/out of the .* Range/)
    expect(() => sign(36, (w) => (w.theirs.owner = 'p1'))).not.toThrow()
  })

  it('ends when either marker is destroyed', () => {
    const { ctx } = sign()
    ctx.g.areas.egypt.artefacts = []
    endOfAction(ctx)
    expect(ctx.g.peaceTreaties).toEqual([])
    expect(on(ctx, 'syria')).toEqual([])
  })

  it('gives a treaty in force its second marker when a running game takes the rule on', () => {
    const { ctx } = sign(36)
    const glory = ctx.g.players.p2.glory
    takeOnRules(ctx, 36, 37)
    expect(on(ctx, 'egypt')).toEqual(['peaceTreaty e2'])
    expect(ctx.g.peaceTreaties).toHaveLength(1)
    expect(ctx.g.players.p2.glory).toBe(glory)
  })
})

describe('the unit counters of the manifest (rules version 37)', () => {
  it('are the same for every colour', () => {
    const { g } = world().ctx
    for (const shade of SHADES) for (const colour of COLOURS) for (const [line, n] of Object.entries(COUNTER_MIX[shade])) expect([colour, shade, line, poolSize(g, `${colour}-${shade}`, line)]).toEqual([colour, shade, line, n])
    // Countersheets 1 to 5, 9 and 10: 103 units in the three sets of a colour.
    expect(SHADES.flatMap((s) => Object.values(COUNTER_MIX[s])).reduce((a, b) => a + b)).toBe(103)
  })

  it('come to a running game with its rules change', () => {
    const { ctx } = world(36)
    const two = () => [poolSize(ctx.g, 'red-light', 'spear'), poolSize(ctx.g, 'brown-light', 'ltHorse')]
    expect(two()).toEqual([5, 2])
    takeOnRules(ctx, 36, 37)
    expect(two()).toEqual([6, 3])
  })
})
