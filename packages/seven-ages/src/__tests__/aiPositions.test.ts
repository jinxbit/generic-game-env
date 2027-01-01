// Moves of the computer player that somebody found silly, each kept as the
// position it was made in (fixtures/positions, only the moves that lead there)
// with what a sensible player would see to. A cause counts as fixed once its
// position is played well here (Lior, 29 Dec 2026). What is checked is what the
// move comes to, not one exact move: there is often more than one good one.

import { gunzipSync } from 'node:zlib'
import { applyLoggedAction, createNewGame, type LoggedAction } from '@game-platform/sdk'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { potentialOf } from '../ai/analysis/potential.ts'
import { sorted, turnsLeft } from '../ai/evaluate.ts'
import { chooseMove, explain } from '../ai/player.ts'
import { startable, without } from '../ai/plans.ts'
import { deckOdds, progressAhead, tradeOdds } from '../ai/trades.ts'
import { WEIGHTS } from '../ai/weights.ts'
import { tradePartners } from '../engine/trade.ts'
import { gameDefinition, NEW_ROOM_OPTIONS, readingContext, contextFor, type GameState } from '../rules.ts'
import { cardById } from '../data/cards/index.ts'
import { newGame, play } from '../testing.ts'
import type { GameAction } from '../types.ts'
import celts from './fixtures/positions/celts-saving.json' with { type: 'json' }
import kush from './fixtures/positions/kush-disorder.json' with { type: 'json' }
import kushAtHome from './fixtures/positions/kush-homeland.json' with { type: 'json' }
import mitanni from './fixtures/positions/mitanni-homeland.json' with { type: 'json' }
import mitanniKept from './fixtures/positions/mitanni-kept.json' with { type: 'json' }
import mitanniSpread from './fixtures/positions/mitanni-spread.json' with { type: 'json' }
import piratesStart from './fixtures/positions/pirates-start.json' with { type: 'json' }
import finnsOpen from './fixtures/positions/early-finns-open.json' with { type: 'json' }
import fullGame from './fixtures/positions/full-game.json' with { type: 'json' }
import loop2 from './fixtures/positions/loop-7300002.json' with { type: 'json' }
import loop3 from './fixtures/positions/loop-7300003.json' with { type: 'json' }
import loop4 from './fixtures/positions/loop-7300004.json' with { type: 'json' }
import late2 from './fixtures/positions/loop-7300002-late.json' with { type: 'json' }
import loop4c from './fixtures/positions/loop-7300004-01011.json' with { type: 'json' }
import loop4b from './fixtures/positions/loop-7300004-10100.json' with { type: 'json' }
import loop5 from './fixtures/positions/loop-7300005.json' with { type: 'json' }
import loop6 from './fixtures/positions/loop-7300006.json' with { type: 'json' }
import ipad5 from './fixtures/positions/ipad-9000005.json' with { type: 'json' }
import ipad14 from './fixtures/positions/ipad-9000014.json' with { type: 'json' }
import ipad17 from './fixtures/positions/ipad-9000017.json' with { type: 'json' }
import ipad3 from './fixtures/positions/ipad-9220003.json' with { type: 'json' }
import ipad9 from './fixtures/positions/ipad-9240009.json' with { type: 'json' }
import elamites from './fixtures/positions/elamites-desert.json' with { type: 'json' }
import longGame from './fixtures/positions/long-game.json' with { type: 'json' }
import pirates from './fixtures/positions/pirates-one-galley.json' with { type: 'json' }
import duel22 from './fixtures/positions/duel-9500022.json' with { type: 'json' }
import celtsRich from './fixtures/positions/governments-celts.json' with { type: 'json' }
import minoans from './fixtures/positions/review-minoans-sea.json' with { type: 'json' }
import rome from './fixtures/positions/review-rome-fleet.json' with { type: 'json' }
import gift from './fixtures/positions/review-gift.json' with { type: 'json' }
import tradeEvent from './fixtures/positions/review-trade-event.json' with { type: 'json' }
import placeComing from './fixtures/positions/review-place-coming.json' with { type: 'json' }
import nextAge from './fixtures/positions/review-next-age.json' with { type: 'json' }
import darkTrade from './fixtures/positions/review-dark-trade.json' with { type: 'json' }
import zhouLater from './fixtures/positions/review-zhou-later.json' with { type: 'json' }
import duel11 from './fixtures/positions/duel-9500011.json' with { type: 'json' }
import aryans from './fixtures/positions/aryans-guerillas.json' with { type: 'json' }

interface Position { rulesVersion: number; options: object; setupRandom: number[]; players: string[]; actions: object[] }

/** The position a saved list of moves leads to. */
function reached(p: Position): GameState {
  const start = createNewGame({
    gameId: 'position',
    gameType: gameDefinition.id,
    rulesVersion: p.rulesVersion,
    playMode: 'hotseat',
    players: p.players.map((id) => ({ id, authUserId: null, displayName: id, color: '#888888' })),
    options: p.options,
    setupRandom: p.setupRandom,
  }) as GameState
  return p.actions.reduce<GameState>((s, a) => play(s, a as GameAction, 0), start)
}

/** The same for one of its games with itself, kept as the seed and the packed log up to there. */
function replayed(p: { seed: number; rulesVersion: number; log: string; players?: number; maxEmpires?: number }, endAfterTurn = 14, n = Infinity): GameState {
  const start = newGame({ players: p.players ?? 5, seed: p.seed, rulesVersion: p.rulesVersion, playMode: 'hotseat', options: { ...NEW_ROOM_OPTIONS, totalHistory: true, maxEmpires: p.maxEmpires ?? 3, endAfterTurn } })
  return unpacked(p.log).slice(0, n).reduce(entered, start)
}
const unpacked = (log: string) => JSON.parse(gunzipSync(Buffer.from(log, 'base64')).toString()) as LoggedAction[]
const entered = (s: GameState, entry: LoggedAction): GameState => {
  const r = applyLoggedAction(s, entry)
  if (!r.ok) throw new Error(r.error)
  return r.state as GameState
}

/** A game with people in it, kept packed as well, up to its `n`th move. */
function played({ log, ...p }: Omit<Position, 'actions'> & { log: string }, n: number): GameState {
  return unpacked(log).slice(0, n).reduce(entered, reached({ ...p, actions: [] }))
}

/** The computer player carries out the action that is under way, and the position after it. */
function carriedOut(s: GameState, player: string): GameState {
  const { kind } = s.game.step
  for (let i = 0; i < 20 && s.game.step.kind === kind && s.pendingPlayerIds.includes(player); i++) s = play(s, chooseMove(s, player), i)
  return s
}
/** Units of an empire by area. */
const standing = (s: GameState, name: string): Record<string, number> => {
  const out: Record<string, number> = {}
  for (const u of Object.values(s.game.units)) if (u.empireId !== 'kingdom' && s.game.empires[u.empireId]?.name === name) out[u.area] = (out[u.area] ?? 0) + 1
  return out
}

/** The way it is meant to play now, whatever is on by default. */
const PLAYING = { greedy: 1, relay: 1, won: 1, settle: 1, fed: 1, beside: 1, sense: 1, guard: 0.25, whole: 1, policing: 1, led: 1, takers: 1, handed: 1 }
const before = { ...WEIGHTS }
beforeEach(() => void Object.assign(WEIGHTS, PLAYING))
afterEach(() => void Object.assign(WEIGHTS, before))

describe('positions the computer player once played badly', { timeout: 60_000 }, () => {
  // Lior's game, turn 2: five Spears in Oxiana, Guerillas in play, five Spears of the Xia across the river. The Aryans score only in India: at first all
  // five marched off one by one and Guerillas took them all, then two and two were left, each too few against the Xia.
  it('the Aryans reach India together', () => {
    const s = reached(aryans)
    expect(standing(s, 'Aryans')).toEqual({ oxiana: 5 })
    const units = standing(carriedOut(s, 'p3'), 'Aryans')
    expect(units.bihar).toBeGreaterThanOrEqual(3)
    expect(Object.values(units).reduce((a, b) => a + b, 0)).toBe(4)
  })

  // Turn 10: Egypt in disorder keeps the Kush from adopting a religion that would lead to 2.8 glory a Harvest. Three times they played Civilise for it and did nothing.
  it('the Kush bring back order before they go for a religion', () => {
    const s = replayed(kush)
    expect(s.game.areas.egypt.disordered).toBe(true)
    expect(carriedOut(s, s.pendingPlayerIds[0]).game.areas.egypt.disordered).toBe(false)
  })

  // Turn 7: scored for seas only, one Galley at sea, $17, and nothing was built.
  it('the Pirate State builds ships for the seas its card scores', () => {
    const s = replayed(pirates)
    const ships = (at: GameState) => Object.values(at.game.units).filter((u) => u.type === 'galley' && u.empireId !== 'kingdom' && at.game.empires[u.empireId]?.name === 'Pirate State').length
    expect(ships(s)).toBe(1)
    expect(ships(carriedOut(s, s.pendingPlayerIds[0]))).toBeGreaterThanOrEqual(3)
  })

  // Turn 7: with $13 and free land next door, nothing was built, to stay level with a rival in Money.
  it('the Celts build units for the land they are scored for', () => {
    const s = replayed(celts)
    const units = (at: GameState) => Object.values(standing(at, 'Celts, Gauls')).reduce((n, x) => n + x, 0)
    expect(units(carriedOut(s, s.pendingPlayerIds[0]))).toBeGreaterThanOrEqual(units(s) + 2)
  })

  // Turn 6 of a game without an end: two empires of the same player took up Pantheism for 1 glory at once. Every follower more pays those with the most
  // temples, here the leading player's Sumerians, and one of them pushed the player's own Mitanni down.
  it('an empire doesn’t follow a religion that pays the leader more than its own player', () => {
    for (const [n, name] of [[289, 'Sea People'], [292, 'Kingdom of Israel & Judah']] as const) {
      const s = played(longGame, n)
      const then = carriedOut(s, 'p5')
      expect(Object.values(then.game.empires).find((e) => e.name === name)?.cardArtefacts).not.toContain('pantheism')
    }
  })

  // The same game, played well: nothing that makes the computer player more careful may keep these at home.
  it('the Shang and the Beaker People spread with single units', () => {
    const areas = (s: GameState, name: string) => Object.keys(standing(s, name)).length
    for (const [n, name, more] of [[212, 'Shang (Yin)', 2], [264, 'Beaker People', 6]] as const) {
      const s = played(longGame, n)
      expect(areas(carriedOut(s, s.pendingPlayerIds[0]), name)).toBeGreaterThanOrEqual(areas(s, name) + more)
    }
  })

  // Turns 2 and 4: four of five Spears marched off beside strong neighbours, and the homeland was lost.
  it('the Mitanni and the Kush keep more than one Spear in their homeland', () => {
    for (const [position, name, home] of [[mitanni, 'Mitanni', 'alamut'], [kushAtHome, 'Kingdom of Kush', 'nubia']] as const) {
      const s = replayed(position)
      const then = standing(carriedOut(s, s.pendingPlayerIds[0]), name)
      expect(then[home]).toBeGreaterThanOrEqual(2)
      expect(Object.keys(then).length).toBeGreaterThan(1)
    }
  })

  // Turn 4: the Pirate State may start anywhere, and filled India the turn before the same player's Mauryans, scored for India, came from the hand.
  it('the Pirate State leaves India to the Mauryans in the same hand', () => {
    const s = replayed(piratesStart)
    const move = chooseMove(s, s.pendingPlayerIds[0])
    if (move.type !== 'START_EMPIRE') throw new Error(move.type)
    expect(['mysore', 'hyderabad', 'pallava', 'maharashtra', 'deccan', 'bengal', 'bihar', 'sind']).not.toContain(move.starts?.[0])
  })

  // Turn 2: four free areas next door and nobody strong beside them, and one Spear of five went out. With three the game was worth 20 glory more.
  it('the Mitanni spread to the free land beside them', () => {
    const s = replayed(mitanniSpread)
    expect(Object.keys(standing(s, 'Mitanni'))).toEqual(['alamut'])
    expect(Object.keys(standing(carriedOut(s, s.pendingPlayerIds[0]), 'Mitanni')).length).toBeGreaterThanOrEqual(4)
  })

  // A game without an end, seed 7300001 (29 Dec 2026), by the moves that lead to each decision.
  const at = (n: number) => replayed(fullGame, 0, n)
  const plan = (s: GameState, player: string, name: string) => {
    const move = chooseMove(s, player)
    if (move.type !== 'PLACE_MARKERS') throw new Error(move.type)
    const own = move.placements.find((p) => p.empireId && s.game.empires[p.empireId].name === name)
    return own?.plan ?? own?.face
  }

  // Turns 8 and 11: on level 7 an empire makes no more progress by itself. 161 of the first 300 empire turns were spent so, and 8 trades were made.
  it('an empire in a Dark age trades to get out of it', () => {
    // Since units hand their places on (29 Dec), four free areas are in the reach of the Babylonians, which is as good.
    expect(['trade', 'manoeuvre']).toContain(plan(at(359), 'p5', 'Babylonians'))
    // A second temple to Judaism in a city of theirs beats it, and pays at once.
    expect(['trade', 'civilise']).toContain(plan(at(555), 'p4', 'Aryans'))
  })

  // Turns 14 to 25: the Zhou on level 7 with nobody in Range, which leaves the deck to trade with, and a 6 in the hand.
  it('an empire with nobody in Range sees what a trade with the deck would bring', () => {
    const s = at(747)
    const ctx = readingContext(s)
    const zhou = Object.values(s.game.empires).find((e) => e.name.startsWith('Zhou'))!
    expect(tradePartners(ctx, zhou)).toEqual([])
    expect(progressAhead(ctx, 20, zhou.id, 'deck', deckOdds(ctx, zhou.id, 6))).toBeGreaterThan(3)
  })

  // Turn 2: the one card that could start was played for a small event with the Start marker already down.
  it('the only empire to start isn’t played as an event', () => {
    expect(chooseMove(at(39), 'p1').type).not.toBe('PLAY_EVENT')
  })

  // Turn 4: two places free, the Andronovo in the hand, and no start until turn 7. Turn 10: a strong blow that earned nothing was judged best, and so none of four was started.
  it('a free place is filled', () => {
    const move = chooseMove(at(135), 'p1')
    expect(move.type === 'PLACE_MARKERS' && move.placements.some((p) => p.face === 'start')).toBe(true)
    expect(chooseMove(at(478), 'p1').type).toBe('START_EMPIRE')
  })

  // Turn 4: a full hand with cards of the third and fourth age, and a Destiny that changed nothing.
  it('a Destiny with a full hand gives up cards of later ages', () => {
    for (const [n, player] of [[171, 'p1'], [173, 'p2']] as const) {
      const move = chooseMove(at(n), player)
      expect(move.type === 'DESTINY' && move.discard.length).toBeGreaterThanOrEqual(2)
    }
  })

  // Turn 12: 3 glory a Harvest, $47 and the first place in Money, given up for an empire that earned 3 in all.
  it('the Andronovo aren’t given up while they earn', () => {
    expect(plan(at(612), 'p1', 'Andronovo')).not.toBe('discard')
  })

  // Turn 23: started the turn before with six units, and given up before any of them had moved.
  it('the Vietnamese aren’t given up the turn after their start', () => {
    expect(plan(at(1326), 'p4', 'Vietnamese')).not.toBe('discard')
  })

  // Turns 18 and 19: the Phoenicians in Syria, then the Crusaders in Palestine, each beside eight units of the Assyrians and gone the same turn.
  it('no empire starts beside an army that would end it at once', () => {
    for (const n of [994, 1074]) {
      const move = chooseMove(at(n), 'p1')
      if (move.type !== 'START_EMPIRE') throw new Error(move.type)
      expect(['syria', 'palestine']).not.toContain(move.starts?.[0] ?? 'syria')
    }
  })

  // Turn 14: five of the six Siamese left their capital beside five Spears of the Chams, and it fell. Burma can be had with three.
  it('the Siamese keep their capital guarded', () => {
    // One guard is a fair risk only for two areas more, which makes them first in South-East Asia.
    const then = standing(carriedOut(at(776), 'p1'), 'Siamese')
    if (Object.keys(then).length < 3) expect(then.siam).toBeGreaterThanOrEqual(2)
    expect(then.siam).toBeGreaterThanOrEqual(1)
  })

  // Three games of the first round of the review loop (seeds 7300002 to 7300004). 18 of 77 religions were taken up without a temple to them: their own
  // players got 33 glory by them and the others 66, while those with a temple brought 516 and 7.
  it('no religion is taken up without a temple to it, unless the player gains most', () => {
    const adopted = (s: GameState, faith: string) => {
      const { step } = s.game
      const id = 'empireId' in step ? step.empireId : null
      const then = carriedOut(s, s.pendingPlayerIds[0])
      return Boolean(id && then.game.empires[id]?.cardArtefacts.includes(faith))
    }
    expect(adopted(replayed(loop2, 0, 722), 'pantheism')).toBe(false)
    expect(adopted(replayed(loop2, 0, 792), 'judaism')).toBe(false)
    expect(adopted(replayed(loop3, 0, 609), 'pantheism')).toBe(false)
    // The Papal States fed the player's other empire, and nobody else as much.
    expect(adopted(replayed(loop3, 0, 802), 'pantheism')).toBe(true)
  })

  // Turn 13: Buddhism taken up without a temple, though there was the money and a place for one in the same action.
  it('a religion taken up gets its temple in the same action', () => {
    const s = replayed(loop3, 0, 804)
    const { step } = s.game
    const id = 'empireId' in step ? step.empireId! : ''
    const then = carriedOut(s, s.pendingPlayerIds[0]).game
    expect(!then.empires[id].cardArtefacts.includes('buddhism') || Object.values(then.areas).some((a) => a.heldBy === id && a.temple?.religion === 'buddhism')).toBe(true)
  })

  // Turn 5: the Hittites two areas away with three Chariots took the capital with its one Chariot two turns later.
  it('the Egyptians don’t leave one unit in the reach of an army two areas away', () => {
    expect(standing(carriedOut(replayed(loop3, 0, 251), 'p4'), 'Pharaonic Egyptians').egypt).toBeGreaterThanOrEqual(2)
  })

  // Turn 4: two Spears and Hammurabi against six Spears, with 8% to win.
  it('the Babylonians don’t throw an attack away', () => {
    const then = carriedOut(replayed(loop4, 0, 175), 'p5')
    expect(standing(then, 'Babylonians').palestine ?? 0).toBe(0)
  })

  // Turns 16 and 17: Judaism, Pantheism and Christianity brought them nothing and the others 2 at every Harvest, kept for temples that never came.
  it('a religion that only feeds the others is given up', () => {
    for (const [n, player, id, faith] of [[1012, 'p2', 'e11', 'judaism'], [1022, 'p4', 'e250', 'pantheism'], [1107, 'p5', 'e129', 'christianity']] as const) {
      expect(carriedOut(replayed(late2, 25, n), player).game.empires[id].cardArtefacts).not.toContain(faith)
    }
  })

  // Turn 14: a temple to Pantheism right between their two temples to Judaism put both in disorder, 3 glory for 5.
  it('a new temple doesn’t put the empire’s own temples in disorder', () => {
    const then = carriedOut(replayed(loop5, 14, 868), 'p5')
    expect(['donBasin', 'hungary'].filter((a) => then.game.areas[a].disordered)).toEqual([])
    expect(Object.values(then.game.areas).filter((a) => a.heldBy === 'e69' && a.temple).length).toBeGreaterThanOrEqual(5)
  })

  // Turn 9: as Pantheism, followed from before, fed others, every Civilise without a temple to it was ruled out. The one built put their temple to
  // Judaism in disorder, for 2 glory instead of 5 at once and 14 less by the end.
  it('the Hittites build for the religion that pays, whatever else they follow', () => {
    const then = carriedOut(replayed(ipad5), 'p3')
    expect(then.game.areas.palestine.disordered).toBeFalsy()
    expect(Object.values(then.game.areas).filter((a) => a.heldBy === then.game.areas.palestine.heldBy && a.temple?.religion === 'judaism').length).toBeGreaterThanOrEqual(2)
  })

  // Turn 9, with $0: order in Mesopotamia had cost them $5 the turn before, and a temple to Hinduism in Persia took it away again for good, 12 glory by the end.
  it('the Elamites keep their homeland in order', () => {
    const then = carriedOut(replayed(ipad14), 'p5')
    expect(['mesopotamia', 'makram'].filter((a) => then.game.areas[a].disordered)).toEqual([])
  })

  // Turn 9: $30, eight areas with a unit each and free land all around, and they traded.
  it('the Amazons build when units to march with are all they lack', () => {
    expect(plan(replayed(loop5, 14, 466), 'p5', 'Amazons')).toBe('production')
  })

  // Turn 10: two spare Archers in Peru, one area behind free land, stood there from turn 8 to 14 with the most land in America tied.
  it('the Norte Chico hand their places on to reach free land', () => {
    expect(plan(replayed(loop6, 14, 518), 'p3', 'Norte Chico')).toBe('manoeuvre')
  })

  // Its areas stayed in the hands of an empire that was no more: each thought about the one to follow broke off there, and the plain bot set that one up.
  it('an empire given up in thought leaves its land', () => {
    const s = at(555)
    const [id] = Object.keys(s.game.empires)
    expect(Object.values(without(s, id).g.areas).some((a) => a.heldBy === id)).toBe(false)
    expect(Object.values(s.game.areas).some((a) => a.heldBy === id)).toBe(true)
  })

  // The last turn of the full game: $61, $61 and $54 were kept for a Production that never came.
  it('on the last turn all the money goes into glory', () => {
    const s = structuredClone(replayed(loop5, 10, 597))
    s.game.empires.e69.money = 78
    const move = chooseMove(s, 'p5')
    expect(move.type === 'BUY_GLORY' && move.purchases.e69).toBe(3)
  })

  // Turn 4: three Spears to empty Gaul, one each to Illyria and the Alps, two units left beside five Roman Spears, and the capital fell on turn 8.
  it('the Etruscans take free land with one unit each', () => {
    const then = standing(carriedOut(replayed(loop4b, 14, 181), 'p1'), 'Etruscans')
    expect(then.cisalpine).toBeGreaterThanOrEqual(2)
    const others = Object.entries(then).filter(([area]) => area !== 'cisalpine')
    expect(others.length).toBeGreaterThanOrEqual(3)
    expect(others.every(([, n]) => n === 1) || then.cisalpine >= 4).toBe(true)
  })

  // Turn 7: three of four Spears against one Chariot, beside five Spartan Spears.
  it('the Hellenes stay in Greece', () => {
    expect(standing(carriedOut(replayed(loop4b, 14, 352), 'p3'), 'Hellenes').greece).toBeGreaterThanOrEqual(3)
  })

  // Turn 5: with $8 they built a Galley and one Archer far off, and Cis-Alpine Gaul fell.
  it('the Etruscans build for their homeland', () => {
    const before = standing(replayed(loop4b, 14, 213), 'Etruscans').cisalpine
    expect(standing(carriedOut(replayed(loop4b, 14, 213), 'p1'), 'Etruscans').cisalpine).toBeGreaterThan(before)
  })

  // Turn 8: their card pays 2 for Pantheism, and they built another temple to Judaism instead. The review counted 5 glory more for their player by turn 14.
  it('the Sea People take up the religion their card pays for, with a temple', () => {
    const then = carriedOut(replayed(loop4c, 14, 417), 'p4')
    expect(Object.values(then.game.empires).find((e) => e.name === 'Sea People')!.cardArtefacts).toContain('pantheism')
    expect(then.game.areas.ukraine.temple?.religion).toBe('pantheism')
  })

  // Turn 38: nine units stood on Sikhote for 20 turns while one Knight held Shansi, the homeland they had lost, three marches away. Played on from here
  // for six turns, taking up the march brought their player 74 glory against 50. Over 91 whole games' deals `campaign` cost 2.4 glory a player, so it stays off.
  it.each(['campaign', 'homes'] as const)('the Zhou set out for their homeland though it takes three marches (%s)', (weight) => {
    WEIGHTS[weight] = 1
    const s = at(2575)
    const zhou = Object.values(s.game.empires).find((e) => e.name.startsWith('Zhou'))!
    const marker = { id: 'zhou-now', owner: zhou.owner, face: 'manoeuvre', empireId: zhou.id, flipped: false, usedAs: null }
    const passed = Object.keys(s.game.players).filter((p) => p !== zhou.owner)
    const flipping = { ...s, pendingPlayerIds: [zhou.owner], game: { ...s.game, window: undefined, markers: [marker], step: { kind: 'flip', action: 'manoeuvre', player: zhou.owner, passed } } } as unknown as GameState
    const start = play(flipping, { type: 'FLIP', playerId: zhou.owner, markerId: marker.id } as GameAction, 0)
    expect(standing(start, zhou.name).sikhote).toBe(9)
    const then = standing(carriedOut(start, zhou.owner), zhou.name)
    expect(then.sikhote).toBe(1)
    expect(then.buryat).toBeGreaterThanOrEqual(8)
  })

  // Turn 9: who stands beside a rival's best land with an army can take it a turn later. Without `prepare` one Horse archer crossed and the Spears stayed in Sicily.
  it('the Syracusans cross to the mainland together', () => {
    const over = (prepare: number) => {
      WEIGHTS.prepare = prepare
      return standing(carriedOut(at(442), 'p1'), 'Syracusans').apulia
    }
    expect(over(0)).toBe(1)
    expect(over(0.5)).toBe(3)
  })

  // Turn 1: scored for India, they started in West Siberia in 28 of 35 games, three turns further off, for 6 glory less a game.
  it('the Aryans start where India is in reach', () => {
    const move = chooseMove(replayed(ipad17), 'p1')
    expect(move.type === 'START_EMPIRE' && move.cardId === 1007 ? move.starts : null).toEqual(['oxiana'])
  })

  // Turn 36: 32 turns old, they had earned 1, 0 and 1 and stayed another ten turns, as 48 glory were expected of them; the Vietnamese waited in the hand.
  // The Chams beside them were to do nothing at all, as only every other action was judged with their capital lost.
  it('the old Amazons make way, and no empire sits the turn out', { timeout: 180_000 }, () => {
    const s = at(2380)
    const move = chooseMove(s, 'p5')
    const faces = Object.fromEntries(move.type === 'PLACE_MARKERS' ? move.placements.map((x) => [x.empireId && s.game.empires[x.empireId].name, x.plan ?? x.face]) : [])
    expect(faces.Amazons).toBe('discard')
    expect(faces.Chams).not.toBe('start')
  })

  // Turn 4: Mesopotamia, upset by a battle, needed three units for its order and had them. The third marched on to Hormuz instead, and it stayed in disorder.
  it('the Sumerians bring order to Mesopotamia before the last unit to spare marches on', () => {
    const s = replayed(ipad3)
    expect(s.game.areas.mesopotamia.disordered).toBe(true)
    expect(carriedOut(s, s.pendingPlayerIds[0]).game.areas.mesopotamia.disordered).toBe(false)
  })

  // Turn 9: a Chariot and four Archers marched on Syria from David's side, and the Tactician stayed at home: attacks by several types of units together were
  // never tried with a leader.
  it('David leads the army that marches from his side', () => {
    const s = replayed(ipad9)
    const david = Object.values(s.game.leaders).find((l) => l.name === 'David')!
    expect(david.types).toContain('tactician')
    const move = chooseMove(s, 'p1')
    const led = move.type === 'MOVES' ? move.moves.find((x) => x.leaderIds?.includes(david.id)) : undefined
    expect(led?.path.at(-1)).toBe('syria')
    // And "Why" tells of the march it makes, whichever of its ways of planning came up with it.
    const told = explain(s, 'p1', move).choices.find((c) => c.about.startsWith('Which march'))!
    expect(told.options[0]).toMatchObject({ chosen: true, text: expect.stringMatching(/ to Syria.* with David/) })
  })

  // Turn 4: four of five Spears went into the desert of Makram one after the other, with Parthia free next door. It was the only march of that plan the glory
  // ahead was asked about, and a second area, even a desert, counted as safety.
  it('the Elamites march to Parthia, not into the desert', () => {
    const { map } = newGame({ players: 2, options: { ...NEW_ROOM_OPTIONS, map: 'ce' } }).game
    const kept = JSON.parse(gunzipSync(Buffer.from(elamites.state, 'base64')).toString()) as GameState
    const s: GameState = { ...kept, game: { ...kept.game, map } }
    expect(standing(s, 'Elamites')).toEqual({ persia: 5 })
    const units = standing(play(s, chooseMove(s, 'p2'), 0), 'Elamites')
    expect(units.parthia).toBeGreaterThanOrEqual(1)
    expect(units.makram ?? 0).toBe(0)
  })

  // Two players, turn 8: the Sea People traded, and handed the Carthaginians to the only opponent, who started them the next turn, in the age the levels won had
  // opened. Played on with 11 dice, a Destiny instead led to 21 glory more against the opponent.
  it('no trade that arms the only opponent', () => {
    const s = replayed(duel22, 14, 169)
    const move = chooseMove(s, 'p2')
    expect(move.type === 'PLACE_MARKERS' && move.placements.map((x) => x.face)).not.toContain('trade')
  })

  // Turn 13: the card offered held Glorious Glory!, which the opponent played at that turn's Harvest, for a level that no longer brought anything.
  it('Glorious Glory! is not offered for a level at the end', () => {
    const s = replayed(duel22, 14, 427)
    expect(chooseMove(s, 'p2')).not.toMatchObject({ cardId: 1029 })
  })

  // Turn 5: no capital, no money and more upkeep than income. The Production gave up all three units of the Sumerians, and the empire with them; upkeep is
  // only paid in a Production, so a marker left face down keeps them (Lior, 30 Dec 2026: "it is better to skip a go").
  it('a Production that would only cost units is skipped', () => {
    const s = replayed(duel11, 14, 90)
    expect(s.game.step).toMatchObject({ kind: 'flip', action: 'production', player: 'p1' })
    expect(Object.values(standing(s, 'Sumerians')).reduce((a, b) => a + b, 0)).toBe(3)
    // Another empire of theirs has a Production that pays.
    let then = s
    for (let i = 0; i < 30 && then.pendingPlayerIds.includes('p1') && then.game.turn === s.game.turn; i++) then = play(then, chooseMove(then, 'p1'), i)
    expect(standing(then, 'Sumerians')).toEqual(standing(s, 'Sumerians'))
  })

  // Turn 15 of 30: the Celts earn 15 and pay no upkeep. They took up Autocracy, half their income gone, as one more artefact put two rivals a place behind for a Harvest or two.
  it('an empire without upkeep leaves Autocracy alone', () => {
    WEIGHTS.govern = 1
    const s = replayed(celtsRich, 30)
    expect(s.game.step).toMatchObject({ kind: 'civilise' })
    const { cardArtefacts } = Object.values(carriedOut(s, s.pendingPlayerIds[0]).game.empires).find((e) => e.name === 'Celts, Gauls')!
    expect(cardArtefacts).not.toContain('autocracy')
  })

  // Turn 8: five Galleys in two places, and a card that pays 2 for the most seas. One sea more alone wins nothing, so none was taken for three turns.
  it('the Minoans spread their Galleys over the seas', () => {
    WEIGHTS.farther = 1
    const move = chooseMove(replayed(minoans), 'p2')
    if (move.type !== 'PLACE_MARKERS') throw new Error(move.type)
    expect(move.placements.find((p) => p.empireId === 'e13')).toMatchObject({ face: 'manoeuvre' })
  })

  // Four of five Spears marched off as nobody stood in danger's way, and three Galleys from Egypt took Rome in the same turn.
  it('Rome sees the Galleys two seas away', () => {
    WEIGHTS.farther = 1
    const s = replayed({ ...rome, players: 2, maxEmpires: 5 })
    expect(standing(s, 'Romans').rome).toBeGreaterThanOrEqual(4)
    expect(standing(play(s, chooseMove(s, 'p1')), 'Romans').rome).toBeGreaterThanOrEqual(2)
  })

  // Vitesse! played on a rival's empire: a second Production for the Egyptians next door.
  it('nobody makes a rival a present of a second action', () => {
    expect(chooseMove(replayed(gift), 'p4')).toMatchObject({ type: 'PASS_WINDOW' })
  })

  // Turn 8: Ride to Glory went for the low number on its card, and whoever got it played it at once, for 6 to 11 glory to every rival.
  it('a card with a strong event isn’t traded away', () => {
    WEIGHTS.thrift = 1
    const move = chooseMove(replayed(tradeEvent), 'p1')
    if (move.type !== 'TRADE_CARD') throw new Error(move.type)
    expect(cardById(Number(move.cardId)).event.name).not.toBe('Ride to Glory')
  })

  // Turn 10, level 7, where nothing rises by itself: Destiny, though nothing else was worth doing, as the trade was charged for what they would go without.
  it('Teotihuacán trades its way out of a Dark age', () => {
    WEIGHTS.thrift = 1
    const move = chooseMove(replayed(darkTrade), 'p3')
    if (move.type !== 'PLACE_MARKERS') throw new Error(move.type)
    expect(move.placements.find((p) => p.empireId === 'e17')).toMatchObject({ face: 'trade' })
  })

  // Turn 4, places free: the Romans went for a small event, and when age 2 came on turn 7 the Inuits had to start in their stead.
  it('an empire of the next age isn’t spent on a small event', () => {
    WEIGHTS.thrift = 1
    expect(chooseMove(replayed(nextAge), 'p1')).toMatchObject({ type: 'PASS_WINDOW' })
  })

  // Turn 11: the Hittites' Discard marker was down, and the Mauryans were thrown away and the Irish spent as an artefact. Their place then stayed empty for two turns.
  it.each([
    [733, 'DESTINY', 1017],
    [742, 'CIVILISE', 1087],
  ])('a card for a place that is about to be free stays in the hand (%i)', (n, type, card) => {
    WEIGHTS.thrift = 1
    const move = chooseMove(replayed(placeComing, 14, n), 'p1')
    expect(move.type).toBe(type)
    expect(JSON.stringify(move)).not.toContain(String(card))
  })

  // Turn 8: two marches from winning their homeland back they were given up, because two sisters marched that turn. Kept, they brought 24 more.
  it('an empire whose best action a sister takes isn’t given up for it', () => {
    WEIGHTS.putOff = 1
    const move = chooseMove(replayed({ ...zhouLater, players: 2, maxEmpires: 5 }), 'p2')
    if (move.type !== 'PLACE_MARKERS') throw new Error(move.type)
    expect(move.placements.map((p) => p.plan ?? p.face)).not.toContain('discard')
  })

  // A test game stood still from turn 51 to 94, as nobody rises by itself in a World war and a trade brings one level: the AI went on counting on both.
  it('a World war is known to stop progress', () => {
    WEIGHTS.lasts = 1
    const s = at(2380)
    const war: GameState = { ...s, game: { ...s.game, worldWar: 30 } }
    const of = (x: GameState) => {
      const ctx = sorted(contextFor(x, null))
      const [e, partner] = Object.values(ctx.g.empires)
      const odds = tradeOdds(ctx, e.id, partner.id, 7)
      return { turns: turnsLeft(ctx), levels: odds.levels, ahead: progressAhead(ctx, 10, e.id, 'deck', { ...odds, win: 1 }) }
    }
    expect(of(war).turns).toBe(of(s).turns + 3)
    expect(of(war).levels).toBe(1)
    expect(of(war).ahead).toBeCloseTo(0.9)
  })

  // Games stood on level 49, a Dark age that only a won trade leads out of, for up to 14 turns: the 7 glory for passing it and the game won counted for nothing.
  it('the leader of a long game makes for its end, a close second doesn’t', { timeout: 180_000 }, () => {
    const s = at(2380)
    const english = Object.values(s.game.empires).find((e) => e.name === 'English')!
    const most = Math.max(...['p1', 'p2', 'p3', 'p4'].map((p) => s.game.players[p].glory))
    const ahead = (by: number): GameState => ({ ...s, game: { ...s.game, empires: { ...s.game.empires, [english.id]: { ...english, level: 49 } }, players: { ...s.game.players, p5: { ...s.game.players.p5, glory: most + by } } } })
    WEIGHTS.lasts = 1
    expect(plan(ahead(20), 'p5', 'English')).not.toBe('trade')
    WEIGHTS.finish = 1
    expect(plan(ahead(20), 'p5', 'English')).toBe('trade')
    expect(plan(ahead(-15), 'p5', 'English')).not.toBe('trade')
  })

  // Turn 9: five turns old, they had earned 0, 0, 0, 0 and 1, and stayed for land in Europe hoped for "within two turns", with two empires waiting in the hand.
  it('a young empire that has earned nothing makes way in a full game', () => {
    WEIGHTS.earned = 1
    expect(plan(replayed(finnsOpen, 0), 'p2', 'Early Finns')).toBe('discard')
  })

  // Turn 19: 3 glory a Harvest, given up as if they stood still while a new empire would grow. In 48 games what followed such empires earned no more than they did.
  it('an old empire that earns well isn’t given up in a full game', () => {
    const s = replayed(mitanniKept, 0)
    WEIGHTS.earned = 0
    expect(plan(s, 'p1', 'Mitanni')).toBe('discard')
    WEIGHTS.earned = 1
    expect(plan(s, 'p1', 'Mitanni')).not.toBe('discard')
  })

  // Ten full games went on for 14 turns on average from level 43, where 7 or 8 were expected, and for up to 14 turns at level 49, where it was one.
  it('a game whose highest level stands still is expected to go on', () => {
    const s = at(2380)
    const levels = (top: number): GameState => ({ ...s, game: { ...s.game, turn: 45, empires: Object.fromEntries(Object.values(s.game.empires).map((e, i) => [e.id, { ...e, level: i ? Math.min(e.level, top) : top }])) } })
    const left = (top: number) => turnsLeft(sorted(contextFor(levels(top), null)))
    WEIGHTS.lasts = 0
    expect([left(43), left(49)]).toEqual([8, 1])
    WEIGHTS.lasts = 1
    expect([left(43), left(49)]).toEqual([12, 5])
  })

  // An old empire went on losing glory at every Harvest, as giving it up with nobody to follow it counted as if it earned nothing.
  it('an old empire that only loses glory is given up with nobody to follow it', { timeout: 180_000 }, () => {
    const s = at(2380)
    const amazons = Object.values(s.game.empires).find((e) => e.name === 'Amazons')!
    const chronicle = s.game.chronicle.map((ev) => (ev.kind === 'harvest' ? { ...ev, data: { ...ev.data, lines: [...(ev.data as { lines: { empireId: string }[] }).lines.filter((l) => l.empireId !== amazons.id), { empireId: amazons.id, glory: -3 }] } } : ev))
    const hand = s.game.players.p5.hand.filter((id) => !startable(sorted(contextFor(s, null)), id))
    const losing = { ...s, game: { ...s.game, chronicle, players: { ...s.game.players, p5: { ...s.game.players.p5, hand } } } } as GameState
    const faceOf = () => {
      const move = chooseMove(losing, 'p5')
      return move.type === 'PLACE_MARKERS' ? move.placements.filter((x) => x.empireId === amazons.id).map((x) => x.plan ?? x.face)[0] : null
    }
    WEIGHTS.lasts = 0
    expect(faceOf()).not.toBe('discard')
    WEIGHTS.lasts = 1
    expect(faceOf()).toBe('discard')
  })

  it('a homeland two marches away counts as one to be won back', () => {
    const ctx = sorted(contextFor(replayed({ ...zhouLater, players: 2, maxEmpires: 5 }), null))
    const goals = () => potentialOf(ctx, 'e36', turnsLeft(ctx), true).aims.map((x) => x.label)
    expect(goals()).not.toContain('Homeland')
    WEIGHTS.homes = 1
    expect(goals()).toContain('Homeland')
  })
})
