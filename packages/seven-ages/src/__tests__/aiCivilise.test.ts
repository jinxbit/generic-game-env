// What the computer player does with a Civilise (ai/plans.ts planCivilise): the
// religion its card scores, disorder in the way of one, its own leaders.

import { beforeAll, describe, expect, it } from 'vitest'
import { autocracyPays } from '../ai/analysis/governments.ts'
import { chooseMove, explain } from '../ai/player.ts'
import { tuned } from '../ai/weights.ts'
import { simplestMove } from '../bots.ts'
import { CARD_SETS } from '../data/cards/index.ts'
import { ageOfEmpire, ix, landAreasOf, religionsOf } from '../engine/query.ts'
import { contextFor, NEW_ROOM_OPTIONS, type GameState } from '../rules.ts'
import { arrange, newGame, play } from '../testing.ts'
import type { CivilisePart, GameData, UnitId } from '../types.ts'

let midGame: GameState
beforeAll(() => {
  let s = newGame({ players: 3, seed: 5, playMode: 'hotseat', options: { ...NEW_ROOM_OPTIONS, endAfterTurn: 14 } })
  for (let i = 0; !(s.game.turn >= 5 && s.game.step.kind === 'civilise' && s.game.step.empireId) && i < 4000; i++) s = play(s, simplestMove(s, 5), i)
  midGame = s
}, 60_000)

/** An empire at its Civilise on two areas side by side, a rival with two religions next door, and what it plans. */
function civilise(edit: (g: GameData, x: { empireId: string; rival: string; areas: string[] }) => void): { parts: CivilisePart[]; s: GameState; empireId: string } {
  const { step } = midGame.game
  if (step.kind !== 'civilise' || !step.empireId) throw new Error('no Civilise reached')
  const { player: me, empireId } = step
  const m = ix(contextFor(midGame, null))
  const land = (a: string) => m.area.get(a)!.kind === 'land'
  const round = (a: string) => (m.neighbours.get(a) ?? []).filter(land)
  const areas = Object.keys(midGame.game.areas).filter(land).flatMap((a) => round(a).flatMap((b) => round(b).filter((c) => c !== a).map((c) => [a, b, c])))[0]
  const rival = Object.values(midGame.game.empires).find((e) => e.owner !== me)!.id
  const s = arrange(midGame, (g) => {
    g.units = {}
    g.leaders = {}
    for (const st of Object.values(g.areas)) Object.assign(st, { heldBy: null, city: 0, fort: false, disordered: false, temple: null, capitalOf: null, artefacts: [] })
    for (const p of Object.values(g.players)) p.hand = []
    for (const e of Object.values(g.empires)) Object.assign(e, { cardArtefacts: [], renouncedReligions: [] })
    for (const [i, area] of areas.entries()) {
      const id = `u${i}` as UnitId
      const e = i < 2 ? empireId : rival
      g.units[id] = { id, empireId: e, type: 'spear', set: g.empires[e].counterSet, area, mp: 0 }
      Object.assign(g.areas[area], { heldBy: e, city: 1 })
    }
    Object.assign(g.empires[empireId], { money: 40, homeland: areas[0], capital: areas[0] })
    g.areas[areas[0]].capitalOf = empireId
    edit(g, { empireId, rival, areas })
  })
  const move = chooseMove(s, me)
  return { parts: move.type === 'CIVILISE' ? move.parts : [], s, empireId }
}

const scoring = (religion: string) => CARD_SETS.ce.cards.find((c) => c.empire.glory.some((x) => x.kind === 'religion' && x.religion === religion) && !c.empire.namedLeaders?.length)!.id
/** The first level of an age. */
const levelOf = (g: GameData, empireId: string, age: number) => Array.from({ length: 50 }, (_, i) => i + 1).find((level) => ageOfEmpire({ ...g.empires[empireId], level }) === age)!
const noDraw = (g: GameData) => {
  if (g.step.kind === 'civilise') g.step.used.push('promote')
}

describe('a Civilise of the computer player', () => {
  it('takes up a government next door only with its weight on', () => {
    const adopts = (govern: number) => tuned({ govern }, () => civilise((g, x) => {
      g.empires[x.rival].cardArtefacts = ['democracy']
      g.empires[x.empireId].level = levelOf(g, x.empireId, 2)
      noDraw(g)
    })).parts.flatMap((p) => (p.type === 'ADOPT' ? [p.artefact] : []))
    expect(adopts(0)).toEqual([])
    expect(adopts(1)).toEqual(['democracy'])
  })

  it('counts Autocracy for an empire whose upkeep eats its income, against one with few units', () => {
    const { empireId, s } = civilise((g, x) => {
      g.empires[x.empireId].cardArtefacts = ['autocracy']
      g.empires[x.empireId].level = levelOf(g, x.empireId, 2)
      noDraw(g)
    })
    const pays = (many: number) => autocracyPays(contextFor(arrange(s, (g) => {
      const own = Object.values(g.units).filter((u) => u.empireId === empireId)
      for (const u of own.slice(1)) delete g.units[u.id]
      g.areas[own[0].area].city = 6
      for (let i = 1; i < many; i++) g.units[`more${i}`] = { ...own[0], id: `more${i}` }
    }), null), empireId, 10)
    expect(pays(1)).toBeLessThan(0)
    expect(pays(20)).toBeGreaterThan(0)
  })

  it('adopts the religion its card scores, not the first at hand', () => {
    for (const wanted of ['buddhism', 'islam']) {
      const { parts } = civilise((g, { empireId, rival }) => {
        noDraw(g)
        Object.assign(g.empires[empireId], { cardId: scoring(wanted), level: levelOf(g, empireId, 4) })
        g.empires[rival].cardArtefacts = wanted === 'islam' ? ['buddhism', 'islam'] : ['islam', 'buddhism']
      })
      expect(parts.filter((p) => p.type === 'ADOPT').map((p) => p.artefact)).toEqual([wanted])
    }
  })

  it('gives another religion no credit for a temple of the one it follows', () => {
    tuned({ greedy: 1, relay: 1, won: 1, settle: 1, fed: 1 }, () => {
      const { parts, s } = civilise((g, { empireId, rival }) => {
        noDraw(g)
        Object.assign(g.empires[empireId], { cardId: scoring('pantheism'), level: levelOf(g, empireId, 2), cardArtefacts: ['pantheism'] })
        g.empires[rival].cardArtefacts = ['judaism']
      })
      expect(parts).toContainEqual(expect.objectContaining({ type: 'BUILD_TEMPLE', religion: 'pantheism' }))
      const { options } = explain(s, s.pendingPlayerIds[0]).choices.find((c) => c.about.startsWith('What to do'))!
      const worth = (what: string) => options.find((o) => o.text.startsWith(what))!.worth
      expect(worth('Adopt Judaism')).toBeLessThan(worth('A temple in') / 3)
    })
  })

  it('pays off all its disorder at once where that lets it adopt that religion next', () => {
    const { parts } = civilise((g, { empireId, rival, areas }) => {
      noDraw(g)
      Object.assign(g.empires[empireId], { cardId: scoring('buddhism'), level: levelOf(g, empireId, 4) })
      g.empires[rival].cardArtefacts = ['buddhism']
      for (const a of areas.slice(0, 2)) g.areas[a].disordered = true
    })
    const paid = parts.flatMap((p) => (p.type === 'PAY_DISORDER' ? p.areas : []))
    expect(paid).toHaveLength(2)
  })

  it('promotes a leader of its own by name before drawing from the cup', () => {
    const card = CARD_SETS.ce.cards.find((c) => c.empire.namedLeaders?.length === 1 && !c.empire.namedLeaders[0].late)!
    const { parts, s, empireId } = civilise((g, { empireId: id }) => {
      g.empires[id].cardId = card.id
      g.empires[id].level = levelOf(g, id, card.empire.namedLeaders![0].age)
      g.namedUsed = []
    })
    expect(parts[0]).toMatchObject({ type: 'PROMOTE_NAMED', name: card.empire.namedLeaders![0].name })
    const ctx = contextFor(s, null)
    expect(landAreasOf(ctx, empireId)).toContain((parts[0] as { area: string }).area)
    expect(religionsOf(ctx.g.empires[empireId])).toEqual([])
  })
})
