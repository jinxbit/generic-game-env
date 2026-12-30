// How the computer player fights battles (ai/combat): its model of a battle
// held against the rules, what it makes of the battles Lior showed it, and
// that it plays fair.

import { describe, expect, it } from 'vitest'
import { DECK, dice, madeUp } from '../ai/combat/field.ts'
import { HOPELESS, sendIn } from '../ai/combat/index.ts'
import { chased, commitments, facing, follow, strength, total, type Battle, type Commitment, type Fighter, type Kind, type Position } from '../ai/combat/model.ts'
import { readBattle, unitsOf } from '../ai/combat/read.ts'
import { lookAhead, solveRound } from '../ai/combat/solve.ts'
import { aimsOf, pricesOf, type Prices } from '../ai/combat/stake.ts'
import { expected } from '../ai/combat/worth.ts'
import { Evaluator } from '../ai/evaluate.ts'
import { chooseMove, tuned } from '../ai/player.ts'
import { WEIGHTS } from '../ai/weights.ts'
import { simplestMove } from '../bots.ts'
import { cardById } from '../data/cards/index.ts'
import { retreatOptions } from '../engine/conflict.ts'
import { isLand } from '../engine/map.ts'
import { ix } from '../engine/query.ts'
import { contextFor, type GameState } from '../rules.ts'
import { arrange, play, scenarioGame } from '../testing.ts'
import type { Conflict, GameAction } from '../types.ts'

const conflictOf = (s: GameState): Conflict | null => (s.game.step.kind === 'conflicts' ? s.game.step.conflict : null)

/** The first battle of the scenario, where both sides are about to send units in. */
const field = ((): GameState => {
  for (let seed = 1; seed <= 6; seed++) {
    let s = scenarioGame('conflict', { players: 2, options: { pursuit: true } })
    for (let i = 0; i < 400 && s.status === 'active'; i++) {
      s = play(s, simplestMove(s, seed), seed * 1000 + i)
      const c = conflictOf(s)
      if (c?.sub === 'commit' && c.defender.empireId !== 'kingdom' && c.active.player !== c.defender.player) return s
    }
  }
  throw new Error('no battle reached')
})()

/** That battle with other armies and nobody but them, no leaders, and the attackers' and defenders' cards as given. */
function armies(attackers: string[], defenders: string[], cards?: [number, number]): GameState {
  return arrange(field, (g) => {
    const c = g.step.kind === 'conflicts' ? g.step.conflict! : null!
    for (const u of Object.values(g.units)) if (u.area === c.area) delete g.units[u.id]
    for (const [id, l] of Object.entries(g.leaders)) if (l.area === c.area) delete g.leaders[id]
    for (const [side, types] of [[c.active, attackers], [c.defender, defenders]] as const) {
      types.forEach((type, i) => {
        const id = `${side === c.active ? 'a' : 'd'}${i}`
        g.units[id] = { id, empireId: side.empireId, type, set: side === c.active ? 'red-dark' : 'blue-striped', area: c.area, mp: 0 }
      })
    }
    if (cards) {
      const used = new Set<number>()
      for (const [side, value] of [[c.active, cards[0]], [c.defender, cards[1]]] as const) {
        const card = [...g.cardIds].find((id) => cardById(id).value === value && !used.has(id) && !Object.values(g.players).some((p) => p.hand.includes(id)) && !Object.values(g.empires).some((e) => e.cardId === id))!
        used.add(card)
        g.table = g.table.filter((x) => x !== side.card)
        side.card = card
        g.table.push(card)
        g.discard = g.discard.filter((x) => x !== card)
      }
    }
  })
}

const commitOf = (s: GameState, side: 0 | 1, way: Commitment, read = readBattle(contextFor(s, null), conflictOf(s)!.active.player, [3, 3])!): GameAction => {
  const c = conflictOf(s)!
  return { type: 'COMMIT', playerId: side ? c.defender.player : c.active.player, prompt: c.prompt, unitIds: unitsOf(read, side, way), tactician: false }
}

describe('the model of a battle', () => {
  it('adds up every round and loses, disorders and ends as the rules do', () => {
    const random = dice(3)
    const pick = <T,>(list: T[]): T => list[Math.floor(random() * list.length)]
    const types = ['spear', 'archer', 'sword', 'chariot', 'ltHorse', 'hsArcher', 'knight', 'elephant', 'catapult']
    const army = () => Array.from({ length: 1 + Math.floor(random() * 4) }, () => pick(types))
    let [rounds, disordered, routs] = [0, 0, 0]
    for (let n = 0; n < 80; n++) {
      let s = armies(army(), army())
      for (let i = 0; i < 12; i++) {
        const c = conflictOf(s)
        if (c?.sub === 'retreat') {
          s = play(s, { type: 'RETREAT', playerId: c.retreatAsked.active ? c.defender.player : c.active.player, retreat: false }, n * 50 + i)
          continue
        }
        if (c?.sub !== 'commit') break
        const read = readBattle(contextFor(s, null), c.active.player, [3, 3])!
        const ways = [pick(commitments(read.battle, read.at, 0)), pick(commitments(read.battle, read.at, 1))] as [Commitment, Commitment]
        const faces = [facing(read.battle.sides[0], ways[0].counts), facing(read.battle.sides[1], ways[1].counts)]
        const [a, d] = read.battle.sides
        const [x, y] = [strength(a, ways[0].counts, faces[1]), strength(d, ways[1].counts, faces[0])]
        const totals = [
          x.units + a.bonus + read.at.disorder[1] * x.best + cardById(c.active.card!).value,
          y.units + d.bonus + (faces[0].siege ? 0 : d.city) + read.at.disorder[0] * y.best + cardById(c.defender.card!).value,
        ]
        const before = s.game.chronicle.length
        const commits = ([0, 1] as const).map((side) => commitOf(s, side, ways[side], read))
        // A side's lone unit goes in by itself (rules version 23).
        for (const [side, action] of commits.entries()) {
          const now = conflictOf(s)
          if (now?.round === c.round && now.sub === 'commit' && !(side ? now.defender : now.active).ready) s = play(s, action, n * 50 + i)
        }
        const after = conflictOf(s)
        const round = after?.log[c.log.length] ?? (s.game.chronicle.slice(before).find((e) => e.kind === 'battle')!.data!.rounds as Conflict['log'])[c.log.length]
        expect([round.active.total, round.defender.total]).toEqual(totals)
        rounds++
        const { next } = follow(read.battle, read.at, ways, totals[0] > totals[1] ? 1 : totals[0] === totals[1] ? 0 : -1)
        const fought = after ? after.log.length : (s.game.chronicle.slice(before).find((e) => e.kind === 'battle')!.data!.rounds as Conflict['log']).length
        // Where each side has one unit left the rules fight the next round at once.
        if (fought > c.log.length + 1) {
          expect(next).not.toBeNull()
          break
        }
        expect(next === null).toBe(after === null)
        if (!next || !after) {
          routs += Number(faces.some((f) => f.elephant))
          break
        }
        const then = readBattle(contextFor(s, null), c.active.player, [3, 3])!
        expect(then.at.disorder).toEqual(next.disorder)
        for (const side of [0, 1] as const) expect([total(then.at.free[side]), total(then.at.set[side])]).toEqual([total(next.free[side]), total(next.set[side])])
        disordered += Number(total(next.disorder) > 0)
      }
    }
    expect(rounds).toBeGreaterThan(100)
    expect(disordered).toBeGreaterThan(20)
    expect(routs).toBeGreaterThan(3)
  })
})

const unit = (front: number, support: number, horse = false): Fighter => ({ front, support, foot: !horse, fast: horse, elephant: false, shy: horse, siege: false, worth: 0.6 + (front + support) / 12 })
const kind = (u: Fighter): Kind => ({ units: [u], worth: u.worth })
const battleOf = (a: Kind[], d: Kind[], bonus: [number, number], city = 0): Battle => ({
  sides: [{ kinds: a, bonus: bonus[0], city: 0, tactician: false, escape: true, stake: 4, cards: DECK }, { kinds: d, bonus: bonus[1], city, tactician: false, escape: true, stake: 4, cards: DECK }],
  pursuit: 'open',
})
const start = (a: number[], d: number[]): Position => ({ free: [a, d], set: [a.map(() => 0), d.map(() => 0)], disorder: [0, 0], tactician: [false, false] })

describe('what it makes of a battle', () => {
  it('expects three light horse to catch a unit that flees, in the mountains too, as the rules round (04.008)', () => {
    const at = start([3], [2])
    const chase = (pursuit: Battle['pursuit'], horses: number) => chased({ ...battleOf([kind(unit(3, 1, true))], [kind(unit(1, 2))], [0, 0]), pursuit }, { ...at, free: [[horses], [2]] }, 1)
    expect(chase('mountain', 3)).toBeCloseTo(unit(1, 2).worth)
    expect(chase('mountain', 1)).toBe(0)
    expect(chase('forest', 3)).toBe(0)
  })

  // Lior's battle for Hainan (29 Dec 2026): a light horse and an archer against a light horse and a spear in a city across a river.
  const hainan = battleOf([kind(unit(4, 2, true)), kind(unit(0, 4))], [kind(unit(3, 2, true)), kind(unit(1, 2))], [1, 1], 1)
  const at = start([1, 1], [1, 1])

  it('sends the archer alone into Hainan with a poor card, against somebody who always sends everybody', () => {
    const all: Commitment[] = [{ counts: [1, 1], tactician: false }]
    const { ways, mix, outcome } = solveRound(hainan, at, expected, [null, all])
    const archer = ways[0].findIndex((w) => w.counts.join() === '0,1')
    expect(mix[0][1][archer]).toBeGreaterThan(0.9)
    // And that is worth a lot: with everybody at once it would be nearer to one in two.
    const plain = solveRound(hainan, at, () => outcome, [all, all])
    expect(outcome[0]).toBeGreaterThan(plain.outcome[0])
  })

  it('knows what the rounds to come are worth nearly as well as if it played them all', () => {
    const random = dice(21)
    let [off, n] = [0, 0]
    while (n < 60) {
      const { battle, at: from } = madeUp(random)
      if ([...from.free, ...from.set].reduce((t, x) => t + total(x), 0) > 5 || from.tactician.some(Boolean) || from.disorder.some((x) => x > 1)) continue
      const learned = solveRound(battle, from, expected).outcome
      const exact = solveRound(battle, from, lookAhead(battle, expected, 6)).outcome
      off += Math.abs(learned[0] - exact[0]) + Math.abs(learned[1] - exact[1])
      n++
    }
    // The chance to hold the area, on average within 4 points.
    expect(off / n / 2).toBeLessThan(0.04)
  })

  // Lior against the computer, 29 Dec 2026: its last two spears can't hold Palestine.
  it('risks more to hurt the enemy once it goes for its units', () => {
    const both = (pain?: number) => {
      const battle = battleOf([kind(unit(4, 3, true)), kind(unit(3, 2, true))], [kind(unit(1, 2))], [3, 0], 1)
      battle.sides[1].pain = pain
      const { ways, mix, outcome } = solveRound(battle, { ...start([0, 2], [2]), set: [[2, 0], [0]] }, expected)
      expect(outcome[1]).toBeLessThan(HOPELESS)
      return mix[1][5][ways[1].findIndex((w) => w.counts[0] === 2)]
    }
    expect(both(2)).toBeGreaterThan(both() + 0.2)
  })

  it('holds units back against an equal army of spears', () => {
    const { ways, mix } = solveRound(battleOf([kind(unit(2, 3))], [kind(unit(2, 3))], [0, 0]), start([4], [4]), expected)
    const everybody = ways[0].findIndex((w) => w.counts[0] === 4)
    expect(DECK.reduce((n, p, card) => n + p * mix[0][card][everybody], 0)).toBeLessThan(0.3)
  })
})

describe('the computer player in a battle', () => {
  const four = (type: string) => [type, type, type, type]
  const sentIn = (s: GameState, seed = 0) => {
    const action = chooseMove(s, conflictOf(s)!.active.player, seed)
    if (action.type !== 'COMMIT') throw new Error(action.type)
    return action
  }

  it('keeps units back, and as before sends everybody with the switch off', () => {
    const s = armies(four('spear'), four('spear'), [2, 4])
    expect(tuned({ tactics: 0 }, () => sentIn(s)).unitIds).toHaveLength(4)
    expect(sentIn(s).unitIds.length).toBeLessThan(4)
  })

  it('fights for the area, the enemy’s units or its own by the situation outside', () => {
    const prices: Prices = { area: 3, single: 1, held: 1, saved: 1, enemy: 1 }
    const usual = aimsOf(prices, 0.5)
    // Units it can use elsewhere are worth saving once the area is likely lost, those it can't get away are there to do harm.
    expect(aimsOf({ ...prices, saved: 2 }, 0.1).pain).toBeLessThan(usual.pain)
    expect(aimsOf({ ...prices, saved: 0.2 }, 0.1).pain).toBeGreaterThan(usual.pain)
    expect(aimsOf({ ...prices, area: 8 }, 0.5).stake).toBeGreaterThan(usual.stake)

    // With nobody on the other side left there is nothing to weigh.
    const empty = armies(four('spear'), [])
    expect(pricesOf(contextFor(empty, null), conflictOf(empty)!, conflictOf(empty)!.active.player!)).toBeNull()

    // A unit that can get away counts as a usual one at the least, also where the land next door is full of them.
    const beaten = conflictOf(empty)!
    const fled = arrange(armies(four('spear'), four('spear'), [3, 4]), (g) => {
      const m = ix(contextFor(empty, null))
      for (const a of m.neighbours.get(beaten.area)!.filter((a) => isLand(m, a))) {
        g.areas[a].heldBy = beaten.active.empireId
        for (const u of Object.values(g.units)) if (u.area === a) delete g.units[u.id]
        for (let i = 0; i < 8; i++) g.units[`${a}${i}`] = { ...g.units.a0, id: `${a}${i}`, area: a }
      }
    })
    const judge = new Evaluator(contextFor(fled, null), beaten.active.player!)
    expect(retreatOptions(contextFor(fled, null), beaten.area, fled.game.units.a0).length).toBeGreaterThan(0)
    expect(pricesOf(contextFor(fled, null), conflictOf(fled)!, beaten.active.player!)!.saved).toBeGreaterThanOrEqual(WEIGHTS.unit * judge.early())

    // The units of the player in front are worth more to it than those of the one behind.
    const s = armies(four('spear'), four('spear'), [3, 4])
    const c = conflictOf(s)!
    const [me, enemy] = [c.active.player!, c.defender.player!]
    const against = (glory: number) => {
      const t = arrange(s, (g) => {
        g.players[me].glory = 20
        g.players[enemy].glory = glory
        // In the scenario both empires are the same player's.
        g.empires[c.defender.empireId].owner = enemy
      })
      return pricesOf(contextFor(t, null), conflictOf(t)!, me)!.enemy
    }
    expect(against(60)).toBeGreaterThan(against(0))
  })

  it('says so when it fights a lost battle for the enemy’s units, and counts them for more only then', () => {
    const lost = armies(['spear', 'spear'], ['sword', 'sword', 'sword', 'sword', 'sword', 'sword'], [3, 4])
    const me = conflictOf(lost)!.active.player
    expect(tuned({ pain: 1 }, () => sendIn(contextFor(lost, null), me, 0, 0)!.hopeless)).toBe(true)
    expect(tuned({ pain: 0.5 }, () => sendIn(contextFor(lost, null), me, 0, 0)!.hopeless)).toBe(false)
    const even = armies(four('spear'), four('spear'), [3, 4])
    expect(tuned({ pain: 1 }, () => sendIn(contextFor(even, null), conflictOf(even)!.active.player, 0, 0)!.hopeless)).toBe(false)
  })

  it('makes the same move in the same position, whatever the other side holds', () => {
    const s = armies(four('spear'), ['spear', 'ltHorse', 'archer'], [3, 4])
    const other = arrange(s, (g) => {
      const c = g.step.kind === 'conflicts' ? g.step.conflict! : null!
      // Another card in the other's hand for the round, the one it had back among those nobody has seen.
      const card = g.cardIds.find((id) => cardById(id).value === 7 && !g.table.includes(id) && !g.discard.includes(id) && !Object.values(g.players).some((p) => p.hand.includes(id)) && !Object.values(g.empires).some((e) => e.cardId === id))!
      g.table = g.table.map((x) => (x === c.defender.card ? card : x))
      c.defender.card = card
    })
    expect(sentIn(other)).toEqual(sentIn(s))
    expect(sentIn(s)).toEqual(sentIn(s))
  })

  it('doesn’t always make the same choice', () => {
    let mixed = 0
    for (const [a, d] of [[four('spear'), four('spear')], [['spear', 'spear', 'ltHorse', 'archer'], ['spear', 'spear', 'archer']], [['ltHorse', 'archer'], ['ltHorse', 'spear']]]) {
      for (let card = 0; card < 8; card++) {
        const s = armies(a, d, [card, 4])
        const seen = new Set(Array.from({ length: 8 }, (_, seed) => sentIn(s, seed).unitIds.join()))
        mixed += Number(seen.size > 1)
      }
    }
    expect(mixed).toBeGreaterThan(2)
  })
})
