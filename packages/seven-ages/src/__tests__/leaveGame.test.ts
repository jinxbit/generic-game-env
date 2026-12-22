// Rules version 24 (GameData.tidyEnds, RULES.md AMBIG-36): nothing is left over
// when a battle, a Great Temple or a player's part in the game ends. Most of it
// is a player conceding while others play on (engine/leave.ts): whatever the
// game was waiting for, it goes on for the others and never waits for the one
// who left.

import { applyAction, registerGame, replayActions, type PlayMode } from '@game-platform/sdk'
import { describe, expect, it } from 'vitest'
import { simplestMove } from '../bots.ts'
import { ambitionExtras } from '../engine/harvest.ts'
import { deck, greatTempleOf } from '../engine/query.ts'
import { contextFor, gameDefinitionV23, type GameState } from '../rules.ts'
import { arrange, newGame, play, scenarioGame, testRandom, withoutTimestamps } from '../testing.ts'
import type { Conflict, GameOptions } from '../types.ts'

function concede(s: GameState, playerId: string, seed = 5): GameState {
  const r = applyAction(s, { type: 'CONCEDE', playerId }, { random: testRandom(seed) })
  if (!r.ok) throw new Error(r.error)
  return r.state as GameState
}

/** What the game is waiting for, in enough detail to try leaving at each once. */
function moment(s: GameState): string {
  const g = s.game
  const st = g.step
  const sub = st.kind === 'conflicts' ? (st.conflict?.sub ?? 'choose') : st.kind === 'trade' ? (st.trade.result ? 'settle' : `round${st.trade.round}`) : st.kind === 'flip' ? st.action : ''
  return [st.kind, sub, g.window?.moment ?? '', g.reaction ? 'reaction' : ''].join(':')
}

function checkGoesOn(s: GameState, left: string, moves: number, seed: number): GameState {
  let x = s
  for (let i = 0; i < moves && x.status === 'active'; i++) {
    expect(x.pendingPlayerIds.length, `someone may act at ${moment(x)}`).toBeGreaterThan(0)
    expect(x.pendingPlayerIds).not.toContain(left)
    expect(Object.values(x.game.empires).some((e) => e.owner === left)).toBe(false)
    x = play(x, simplestMove(x, seed), seed * 7000 + i)
  }
  return x
}

const EVERY_OPTION: Partial<GameOptions> = { totalHistory: true, redemption: true, enhancedStart: true, enhancedPlay: true, pursuit: true, technology: true, takeThat: 'on', cadencedProgress: true, neutralKingdoms: true, deusVult: true, marines: true, hocking: true, artefactEffects: true }

const CONFIGS: [string, { players: number; playMode?: PlayMode; options: Partial<GameOptions>; seed: number; turns: number }][] = [
  ['core rules', { players: 3, options: {}, seed: 3, turns: 4 }],
  ['every option', { players: 4, options: EVERY_OPTION, seed: 4, turns: 3 }],
  ['the CE deck and map, hotseat', { players: 3, playMode: 'hotseat', options: { map: 'ce', cardSets: ['ce'], neutralKingdoms: true, artefactEffects: true, deusVult: true }, seed: 5, turns: 3 }],
  ['a sub-deck draft', { players: 3, options: { notFullDeck: true, subDeckSize: 6 }, seed: 6, turns: 1 }],
]

describe('a player leaves (rules version 24)', () => {
  for (const [label, c] of CONFIGS) {
    it(`the others play on from every moment of the game: ${label}`, () => {
      const tried = new Set<string>()
      let s = newGame(c)
      for (let i = 0; i < 3000 && s.status === 'active' && s.game.turn <= c.turns; i++) {
        for (const p of s.turnOrder) {
          const key = `${moment(s)}|${s.pendingPlayerIds.includes(p) ? 'asked' : 'not asked'}`
          if (tried.has(key)) continue
          tried.add(key)
          const after = concede(s, p)
          expect(after.status, `${key}: ${after.game.ended?.reason ?? ''}`).toBe('active')
          checkGoesOn(after, p, 25, i)
        }
        s = play(s, simplestMove(s, c.seed), c.seed * 1000 + i)
      }
      expect(tried.size).toBeGreaterThan(4)
    })
  }

  it('before bidding: the last bid is revealed among those still in, and the game replays', () => {
    const start = newGame({ players: 3 })
    let s = concede(start, 'p2')
    expect(s.pendingPlayerIds).toEqual(['p1', 'p3'])
    s = checkGoesOn(s, 'p2', 40, 1)
    expect(s.game.turn).toBeGreaterThan(0)
    expect(withoutTimestamps(replayActions(start, s.actionHistory))).toEqual(withoutTimestamps(s))
  })

  it('from a tied bid: the only one left in the tie wins it without another card', () => {
    const s = arrange(newGame({ players: 3 }), (g) => {
      g.step = { kind: 'bid', prompt: 1, waiting: ['p2', 'p3'], contenders: ['p2', 'p3'] }
    })
    const hand = s.game.players.p2.hand
    const after = concede(s, 'p3')
    expect(after.game.firstPlayer).toBe('p2')
    expect(after.game.players.p2.hand).toEqual(hand)
    expect(after.game.step).toMatchObject({ kind: 'colour', player: 'p2', order: ['p2', 'p1'] })
  })

  it('a trade not yet decided: the other side takes its card back and chooses a partner again', () => {
    const s = momentOf({ players: 3, seed: 3 }, (x) => x.game.step.kind === 'trade' && x.game.step.trade.partner !== 'deck' && Object.values(x.game.step.trade.cards).some((c) => c.length > 0) && x.game.step.trade.waiting.length > 0)
    const step = s.game.step
    if (step.kind !== 'trade') throw new Error('no trade')
    const partner = s.game.empires[step.trade.partner].owner
    const mine = step.trade.cards[step.player] ?? []
    const after = concede(s, partner)
    expect(after.game.step).toMatchObject({ kind: 'tradePartner', player: step.player })
    expect(after.game.table).toEqual([])
    for (const c of mine) expect(after.game.players[step.player].hand).toContain(c)
  })

  it('a heresy vote waiting only for them is counted without them', () => {
    const s = momentOf({ players: 3, seed: 3 }, (x) => x.game.step.kind === 'flip' && !x.game.window && x.turnOrder.every((p) => Object.values(x.game.empires).some((e) => e.owner === p)))
    const own = Object.values(s.game.empires).find((e) => e.owner === s.turnOrder[0])!
    const theirs = Object.values(s.game.empires).find((e) => e.owner === s.turnOrder[1])!
    const voting = arrange(s, (g) => {
      g.markers.push({ id: 'vote', owner: own.owner, face: 'civilise', empireId: own.id, flipped: true, usedAs: 'vote' })
      g.openPrompts.push(999)
      g.step = { kind: 'heresyVote', marker: 'vote', player: own.owner, prompt: 999, pick: 2, proposal: { [own.id]: 1, [theirs.id]: 1 }, votes: { [own.owner]: true }, waiting: [theirs.owner] }
    })
    const after = concede(voting, theirs.owner)
    expect(after.game.step.kind).not.toBe('heresyVote')
    expect(after.game.empires[own.id].level).toBe(own.level - 1)
    checkGoesOn(after, theirs.owner, 20, 1)
  })

  describe('while another player civilises (CE cards, hotseat)', () => {
    const s = momentOf({ players: 3, seed: 5, playMode: 'hotseat', options: { map: 'ce', cardSets: ['ce'] } }, (x) => x.game.step.kind === 'flip' && !x.game.window && x.turnOrder.every((p) => Object.values(x.game.empires).some((e) => e.owner === p)))
    const [p1, p2] = s.turnOrder
    const empire = (p: string) => Object.values(s.game.empires).find((e) => e.owner === p)!
    const civilising = arrange(s, (g) => {
      for (const p of Object.values(g.players)) p.hand = []
      g.markers.push({ id: 'civ', owner: p1, face: 'civilise', empireId: empire(p1).id, flipped: true, usedAs: 'civilise' })
      g.step = { kind: 'civilise', marker: 'civ', player: p1, empireId: empire(p1).id, stage: 0, used: [], leaderDraws: 0, drawnLeader: null, urbanised: [] }
    })

    it('an event they were asked to cancel goes ahead, and so does a plague that was theirs to carry on', () => {
      const [plague, badAugury] = [1102, 1015]
      const asked = play(
        arrange(civilising, (g) => {
          g.players[p1].hand = [plague]
          g.players[p2].hand = [badAugury]
        }),
        { type: 'PLAY_EVENT', playerId: p1, cardId: plague, target: Object.values(s.game.units).find((u) => u.empireId === empire(p2).id && s.game.map.areas.some((a) => a.id === u.area && a.kind === 'land'))!.area },
      )
      expect(asked.pendingPlayerIds).toEqual([p2])
      const after = concede(asked, p2)
      expect(after.game.reaction).toBeUndefined()
      expect(after.game.plague).toBeUndefined()
      expect(after.game.chronicle.length).toBeGreaterThan(asked.game.chronicle.length)
      expect(after.game.step.kind).toBe('civilise')
      expect(after.pendingPlayerIds).toEqual([p1])
      checkGoesOn(after, p2, 20, 1)
    })

    it('an assassination of their leader is off, its cards discarded', () => {
      const picking = arrange(civilising, (g) => {
        g.table = [1003]
        if (g.step.kind === 'civilise')
          g.step.assassination = {
            empireId: empire(p1).id,
            leaderId: 'gone',
            targetEmpireId: empire(p2).id,
            assassin: { player: p1, card: 1003, picked: 1, max: 3, done: false },
            target: { player: p2, card: null, picked: 0, max: 1, done: false },
          }
      })
      const after = concede(picking, p2)
      expect(after.game.step).toMatchObject({ kind: 'civilise', player: p1 })
      expect(after.game.step).not.toHaveProperty('assassination')
      expect(after.game.table).toEqual([])
      expect(after.game.discard).toContain(1003)
      checkGoesOn(after, p2, 20, 1)
    })
  })

  it('a game started under version 23 still ends or stops as it did', () => {
    registerGame(gameDefinitionV23)
    const s = newGame({ players: 3, rulesVersion: 23 })
    expect(s.game.tidyEnds).toBeUndefined()
    let x = concede(s, 'p2')
    x = play(x, simplestMove(x, 1))
    expect(() => play(x, simplestMove(x, 1))).toThrow()
  })
})

/** The first moment of a game played by the bot that passes `test`. */
function momentOf(params: Parameters<typeof newGame>[0] & { seed: number }, test: (s: GameState) => boolean): GameState {
  let s = newGame(params)
  for (let i = 0; i < 2000 && s.status === 'active'; i++) {
    if (test(s)) return s
    s = play(s, simplestMove(s, params.seed), params.seed * 1000 + i)
  }
  throw new Error('the game never came to that moment')
}

describe('a nuke ends a battle (rules version 24)', () => {
  function nuked(tidy: boolean): { cards: number[]; after: GameState } {
    for (let i = 0, s = scenarioGame('conflict', { players: 2 }); i < 400; i++) {
      const c: Conflict | null = s.game.step.kind === 'conflicts' ? s.game.step.conflict : null
      if (c?.sub === 'commit' && !c.active.ready && !c.defender.ready && c.active.card !== null && c.defender.card !== null) {
        const unit = (empireId: string) => Object.values(s.game.units).find((u) => u.area === c.area && u.empireId === empireId && !u.aboard)!.id
        const bomb = unit(c.active.empireId)
        let x = arrange(s, (g) => {
          g.units[bomb].type = 'nuke'
          if (!tidy) delete g.tidyEnds
        })
        x = play(x, { type: 'COMMIT', playerId: c.active.player, prompt: c.prompt, unitIds: [bomb], tactician: false })
        x = play(x, { type: 'COMMIT', playerId: c.defender.player, prompt: c.prompt, unitIds: [unit(c.defender.empireId)], tactician: false })
        expect(x.game.chronicle.some((e) => e.kind === 'nuke')).toBe(true)
        return { cards: [c.active.card, c.defender.card], after: x }
      }
      s = play(s, simplestMove(s, 1), 1000 + i)
    }
    throw new Error('the scenario never reached a commit')
  }

  it('discards both battle cards; before, they never came back', () => {
    const now = nuked(true)
    expect(now.after.game.discard).toEqual(expect.arrayContaining(now.cards))
    expect(now.after.game.table.filter((c) => now.cards.includes(c))).toEqual([])
    const before = nuked(false)
    expect(before.after.game.table).toEqual(expect.arrayContaining(before.cards))
    expect(before.after.game.discard.filter((c) => before.cards.includes(c))).toEqual([])
    // Off the discard pile, they are drawn again once the deck runs out.
    const ctx = contextFor(arrange(now.after, (g) => void (g.discard = [])), null)
    expect(deck(ctx)).toEqual(expect.arrayContaining(now.cards))
  })
})

describe('a Great Temple (rules version 24)', () => {
  it('makes its area a holy site only while the marker is there', () => {
    const s = momentOf({ players: 3, seed: 3, options: { artefactEffects: true, deusVult: true } }, (x) => x.game.step.kind === 'flip' && Object.keys(x.game.empires).length > 0)
    const e = Object.values(s.game.empires)[0]
    const area = Object.values(s.game.units).find((u) => u.empireId === e.id && s.game.map.areas.some((a) => a.id === u.area && a.kind === 'land'))!.area
    const at = (marker: boolean, tidy: boolean) => {
      const ctx = contextFor(s, null)
      if (!tidy) delete ctx.g.tidyEnds
      ctx.g.areas[area].greatTemple = 'islam'
      ctx.g.areas[area].disordered = false
      ctx.g.areas[area].temple = { religion: 'islam', empireId: e.id }
      if (marker) ctx.g.areas[area].artefacts.push({ id: 'greatTemple', empireId: e.id })
      ctx.g.empires[e.id].cardArtefacts = ['islam']
      const sites = ambitionExtras(ctx, ctx.g.empires[e.id]).find((l) => l.what === 'religious sites of islam')
      return { of: greatTempleOf(ctx, area), sites: sites?.glory ?? 0 }
    }
    const without = at(false, true).sites
    expect(at(true, true)).toEqual({ of: 'islam', sites: without + 1 })
    expect(at(false, true).of).toBeNull()
    expect(at(false, false)).toEqual({ of: 'islam', sites: without + 1 })
  })
})
