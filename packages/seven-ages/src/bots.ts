// A simple player for tests and solo exploration: for whoever may act, it
// lists candidate actions in order of preference and returns the first the
// rules accept. It isn't clever — it exists so the fuzz test can play whole
// games through every part of the turn — but it does found empires, build,
// trade, march into neighbouring areas, play artefacts, promote leaders and
// urbanise, so games have history.

import { ARTEFACT_BY_ID } from './data/artefacts.ts'
import { cardById } from './data/cards/index.ts'
import { choiceOptions, defaultAnswer } from './engine/artefactChoices.ts'
import { plagueOptions } from './engine/cardEventsMore.ts'
import { MARKER_SET } from './engine/turn.ts'
import { allowedCounterSets, picksStart, setupSpecialChoices, startAge, startOptions } from './engine/start.ts'
import { candidates, markerFaces, nonEmpireAllowance } from './engine/turn.ts'
import { maintenanceCost, moneyForUpkeep } from './engine/production.ts'
import { tradePartners } from './engine/trade.ts'
import { availableColours } from './engine/setup.ts'
import { empiresOf, ix, startsOf, unitType } from './engine/query.ts'
import { contextFor, gameDefinition, pendingOf, type GameState } from './rules.ts'
import type { ActionKind, GameAction, MarkerFace, PlayerId } from './types.ts'
import { createRandom } from '@game-platform/sdk'

const NO_RANDOM = createRandom('bots', 0)

type Body = GameAction extends infer A ? (A extends GameAction ? Omit<A, 'playerId'> : never) : never

function accepted(state: GameState, action: GameAction): boolean {
  // Any Random will do to test acceptance; the real draw happens when it's played.
  return gameDefinition.applyAction(state, action, createRandom('bot-probe', state.actionHistory.length)).ok
}

/** Candidate actions for `player`, most preferred first. */
export function candidateMoves(state: GameState, player: PlayerId, seed = 0): GameAction[] {
  const ctx = contextFor(state, NO_RANDOM)
  const g = ctx.g
  const s = g.step
  const hand = g.players[player].hand
  const out: GameAction[] = []
  const add = (a: Body) => out.push({ ...a, playerId: player } as GameAction)
  const mine = empiresOf(ctx, player)
  // A reaction or card window waits on the asked players: bots pass.
  if (g.reaction) {
    add({ type: 'REACT' })
    return out
  }
  if (g.nineLives) {
    add({ type: 'NINE_LIVES', redraw: false })
    return out
  }
  // What an artefact asks: the default, else whatever it allows.
  if (g.choices?.length) {
    const c = g.choices[0]
    for (const pick of [defaultAnswer(ctx, c), ...choiceOptions(ctx, c).map((o) => o.id)]) add({ type: 'ANSWER_ARTEFACT', pick })
    return out
  }
  if (g.plague) {
    for (const area of plagueOptions(ctx, g.plague.last, g.plague.chosen)) add({ type: 'PLAGUE_AREA', area })
    return out
  }
  if (g.window) {
    add({ type: 'PASS_WINDOW' })
    return out
  }
  switch (s.kind) {
    case 'subdeck': {
      const sub = g.subdecks?.[player] ?? []
      if (sub.length >= 2) add({ type: 'SUBDECK_PICK', prompt: s.prompt, middle: sub[0], discard: sub[1], happy: true })
      break
    }
    case 'redemption':
      add({ type: 'REDEEM', discard: [] })
      break
    case 'bid':
      for (const c of hand) add({ type: 'BID', prompt: s.prompt, cardId: c })
      break
    case 'colour':
      for (const c of availableColours(ctx)) add({ type: 'CHOOSE_COLOUR', colour: c })
      break
    case 'enhancedDiscard':
      add({ type: 'DISCARD_TO_LIMIT', discard: hand.slice(6) })
      break
    case 'draft':
      for (const f of s.pool) add({ type: 'DRAFT_MARKER', face: f })
      break
    case 'markers': {
      const faces = [...markerFaces(ctx, player)]
      const take = (prefs: MarkerFace[]): MarkerFace => {
        for (const f of prefs) {
          const i = faces.indexOf(f)
          if (i >= 0) {
            faces.splice(i, 1)
            return f
          }
        }
        return faces.shift()!
      }
      const placements: { empireId: string | null; face: MarkerFace }[] = []
      const loose = nonEmpireAllowance(ctx, player)
      if (loose > 0) placements.push({ empireId: null, face: take(['start']) })
      const rotation: MarkerFace[][] = [
        ['manoeuvre', 'production', 'trade', 'civilise', 'destiny', 'wild'],
        ['production', 'trade', 'manoeuvre', 'civilise', 'destiny', 'wild'],
        ['trade', 'civilise', 'production', 'manoeuvre', 'destiny', 'wild'],
        ['civilise', 'production', 'manoeuvre', 'trade', 'destiny', 'wild'],
      ]
      mine.forEach((e, i) => placements.push({ empireId: e.id, face: take(rotation[(i + seed + g.turn) % rotation.length]) }))
      if (loose > 1 && faces.length) placements.push({ empireId: null, face: take(['destiny']) })
      add({ type: 'PLACE_MARKERS', prompt: s.prompt, placements })
      break
    }
    case 'cadence':
      add({ type: 'PLACE_CADENCE', noProgress: 'start', noProgressIfTradeNeg: 'production', extraIfTradeHigh: 'trade' })
      break
    case 'flip':
      for (const m of candidates(ctx, player, s.action)) add({ type: 'FLIP', markerId: m.id, as: m.face === 'wild' ? s.action : undefined })
      add({ type: 'PASS_ACTION' })
      break
    case 'preAction':
      add({ type: 'PRE_ACTION', power: 'none' })
      break
    case 'heresyVote':
      if (!s.proposal) {
        add({ type: 'HERESY_PROPOSE', removeWithLeader: true })
        const marker = g.markers.find((m) => m.id === s.marker)
        if (marker?.empireId) add({ type: 'HERESY_PROPOSE', removeWithLeader: false, proposal: s.pick ? { [marker.empireId]: s.pick } : {} })
      } else add({ type: 'HERESY_VOTE', prompt: s.prompt, yes: true })
      break
    case 'startEmpire':
      for (const c of [...hand].sort((a, b) => Math.min(...cardById(a).empire.ages) - Math.min(...cardById(b).empire.ages))) {
        if ('problem' in startAge(ctx, cardById(c))) continue
        const card = cardById(c)
        const options = picksStart(ctx, card) ? startOptions(ctx, card).slice(0, 3) : [undefined]
        for (const set of allowedCounterSets(ctx, player)) for (const starts of options) add({ type: 'START_EMPIRE', cardId: c, counterSet: set, ...(starts ? { starts } : {}) })
      }
      add({ type: 'END_ACTION' })
      break
    case 'setup': {
      const e = g.empires[s.empireId]
      if (s.stage === 'capital') {
        for (const a of startsOf(e)) add({ type: 'SETUP_CAPITAL', area: a })
        break
      }
      if (s.stage === 'forts') {
        add({ type: 'END_ACTION' })
        break
      }
      if (s.stage === 'special') {
        const c = setupSpecialChoices(ctx, e)
        for (const a of c.disorder) add({ type: 'SETUP_SPECIAL', disorder: a })
        for (const o of c.adopt) add({ type: 'SETUP_SPECIAL', adopt: o.artefact, fromEmpireId: o.from })
        add({ type: 'END_ACTION' })
        break
      }
      const units = Object.values(g.units).filter((u) => u.empireId === e.id).length
      if (units < 4) for (const a of startsOf(e)) for (const t of ['spear', 'archer', 'sword', 'rifle']) add({ type: 'BUILD', unitType: t, area: a })
      add({ type: 'END_ACTION' })
      break
    }
    case 'maintain': {
      const e = g.empires[s.empireId]
      const units = Object.values(g.units).filter((u) => u.empireId === e.id)
      for (let k = 1; k <= units.length; k++) {
        const ids = units.slice(0, k).map((u) => u.id)
        if (maintenanceCost(ctx, e, new Set(ids)) <= moneyForUpkeep(ctx, e, k)) {
          add({ type: 'DISBAND', unitIds: ids })
          break
        }
      }
      break
    }
    case 'build': {
      const e = g.empires[s.empireId]
      const placed = Object.values(s.placed).reduce((a, b) => a + b, 0)
      if (placed < 2 && e.money > 6) {
        const areas = [e.capital, ...Object.entries(g.areas).filter(([, a]) => a.heldBy === e.id).map(([id]) => id)].filter((a): a is string => Boolean(a))
        for (const a of areas.slice(0, 3)) for (const t of ['rifle', 'sword', 'spear', 'archer']) add({ type: 'BUILD', unitType: t, area: a })
      }
      add({ type: 'END_ACTION' })
      break
    }
    case 'tradePartner': {
      const e = g.empires[s.empireId]
      for (const p of tradePartners(ctx, e)) add({ type: 'TRADE_WITH', partner: p })
      add({ type: 'TRADE_WITH', partner: 'deck' })
      break
    }
    case 'trade': {
      const t = s.trade
      if (t.waiting.includes(player)) {
        for (const c of [...hand].sort((a, b) => cardById(b).value - cardById(a).value)) add({ type: 'TRADE_CARD', prompt: t.prompt, cardId: c })
        add({ type: 'TRADE_CARD', prompt: t.prompt, cardId: 'none' })
        add({ type: 'TRADE_CARD', prompt: t.prompt, cardId: 'deck' })
      } else if (t.settling.includes(player)) {
        add({ type: 'TRADE_SETTLE', gift: 0 })
        if (t.scientistDraw) for (const c of t.scientistDraw) add({ type: 'TRADE_SETTLE', gift: 0, keep: c })
      }
      break
    }
    case 'move': {
      const e = g.empires[s.empireId]
      const m = ix(ctx)
      const units = Object.values(g.units).filter((u) => u.empireId === e.id && unitType(u.type).cls !== 'ship' && u.mp === 0)
      // March one unit from a stack of 2+ into a neighbouring land area (seeded, so games differ).
      const stacks = new Map<string, string[]>()
      for (const u of units) stacks.set(u.area, [...(stacks.get(u.area) ?? []), u.id])
      if (s.pass === 1 && (g.turn + seed) % 2 === 0) {
        for (const [area, ids] of stacks) {
          if (ids.length < 2) continue
          const ns = (m.neighbours.get(area) ?? []).filter((n) => m.area.get(n)?.kind === 'land')
          if (!ns.length) continue
          const to = ns[(g.turn + seed + ids.length) % ns.length]
          add({ type: 'MOVE', unitIds: [ids[0]], path: [to] })
        }
      }
      add({ type: 'END_MOVEMENT' })
      break
    }
    case 'conflicts': {
      const c = s.conflict
      if (!c) {
        for (const a of s.areas) add({ type: 'RESOLVE_CONFLICT', area: a })
        break
      }
      if (c.sub === 'retreat' && c.bribe) {
        add({ type: 'BRIBE', pay: false })
        add({ type: 'BRIBE', pay: true })
      } else if (c.sub === 'retreat') add({ type: 'RETREAT', retreat: false })
      else if (c.sub === 'redraw') add({ type: 'REDRAW', redraw: false })
      else if (c.sub === 'commit') {
        const side = c.active.player === player && !c.active.ready ? c.active : c.defender
        const units = Object.values(g.units).filter((u) => u.area === c.area && u.empireId === side.empireId && !side.setAside.includes(u.id)).map((u) => u.id)
        add({ type: 'COMMIT', prompt: c.prompt, unitIds: units.slice(0, 2), tactician: false })
        add({ type: 'COMMIT', prompt: c.prompt, unitIds: units.slice(0, 1), tactician: false })
        add({ type: 'COMMIT', prompt: c.prompt, unitIds: units, tactician: false })
        add({ type: 'COMMIT', prompt: c.prompt, unitIds: [], tactician: false })
      }
      break
    }
    case 'destiny':
      if (s.kismet) {
        add({ type: 'KISMET', keep: true })
        break
      }
      add({ type: 'DESTINY', discard: hand.length > 4 ? [hand[0]] : [] })
      add({ type: 'DESTINY', discard: [] })
      break
    case 'destinyDiscard':
      add({ type: 'DESTINY_DISCARD', discard: hand.slice(s.limit) })
      break
    case 'civilise': {
      // In the rulebook's order (cards, leaders, ..., urbanise), since the
      // engine never goes back a stage: one good artefact while the hand is
      // large enough to keep bidding, then a leader, then a city.
      const e = s.empireId ? g.empires[s.empireId] : null
      const lands = e ? Object.entries(g.areas).filter(([id, a]) => a.heldBy === e.id && ix(ctx).area.get(id)?.kind === 'land').map(([id]) => id) : []
      if (s.lateral) {
        add({ type: 'KEEP_CARDS', cardIds: s.lateral.cards.slice(0, s.lateral.keep) })
        break
      }
      if (s.assassination) {
        add({ type: 'ASSASSIN_PICK', keep: true })
        add({ type: 'ASSASSIN_PICK', keep: false })
        break
      }
      if (e && s.drawnLeader) {
        for (const a of lands) add({ type: 'KEEP_LEADER', keep: true, area: a })
        add({ type: 'KEEP_LEADER', keep: false })
        break
      }
      if (e && s.stage === 0 && hand.length > 4) {
        for (const c of hand) {
          if (ARTEFACT_BY_ID[cardById(c).artefact]?.colour === 'red') continue
          for (const a of [...new Set([...(e.capital ? [e.capital] : []), ...lands])]) add({ type: 'PLAY_ARTEFACT', cardId: c, empireId: e.id, area: a })
        }
      }
      if (e && !s.used.includes('promote')) add({ type: 'DRAW_LEADER' })
      if (e && !s.used.includes('urbanise')) for (const a of lands) add({ type: 'URBANISE', areas: [a] })
      add({ type: 'END_ACTION' })
      break
    }
    case 'cadenceChoice':
      for (const e of mine) add({ type: 'CADENCE_BONUS', empireId: e.id })
      break
    case 'buyGlory':
      add({ type: 'BUY_GLORY', purchases: {} })
      break
    case 'hocking':
      add({ type: 'HOCK', sales: {} })
      break
    case 'gameOver':
      break
  }
  return out
}

/** The first acceptable candidate for the first player who may act. */
export function simplestMove(state: GameState, seed = 0): GameAction {
  if (state.status !== 'active') throw new Error('The game is over.')
  for (const player of pendingOf(state.game)) {
    for (const a of candidateMoves(state, player, seed)) if (accepted(state, a)) return a
  }
  const tried = pendingOf(state.game).flatMap((p) => candidateMoves(state, p, seed)).map((a) => `${a.type}: ${gameDefinition.applyAction(state, a, createRandom('x')).ok ? 'ok' : (gameDefinition.applyAction(state, a, createRandom('x')) as { error: string }).error}`)
  throw new Error(`No legal move found at ${state.game.step.kind}: ${tried.join(' | ') || 'no candidates'}`)
}

export { MARKER_SET }
export type { ActionKind }
