// How the computer player (./player.ts) uses event cards: when to play one of
// its own, on what, and when to answer somebody else's.
//
// It has no list of cards. A card is tried on a copy, by the rules
// themselves, on everything it could be played on, and is worth what the
// position is worth after it less what it was worth before (./evaluate.ts).
// An event that picks cards is tried several times over, with random numbers
// of the computer player's own, and judged by the average.
//
// What a card changes doesn't always show on the map at once, so the position
// is judged where it does (`Table.worth`): a Production card by what would be
// built with it, a Manoeuvre card by the moves it allows, a battle card by what
// the battle comes to when it is thought through as for every other choice in it,
// leaving it included (./combat), a glory card by the Harvest it would change.
//
// A card whose use none of these can see is kept for trading and for the
// empire on it: spying, assassinations, cards about other players' markers.

import { cardById } from '../data/cards/index.ts'
import { terrainRow } from '../data/terrain.ts'
import { playedAt, WRONG_TARGET, type EventChoice } from '../engine/cardEvents.ts'
import { conflictCard, modified, startOver } from '../engine/conflict.ts'
import type { Ctx } from '../engine/context.ts'
import { ceEventEffect, eventChoices, eventMoment, MOMENT_TIMING, NOT_YOUR_MOMENT, WRONG_MOMENT } from '../engine/events.ts'
import { TOO_LATE_FOR_CARDS } from '../engine/civilise.ts'
import { harvestScoring } from '../engine/harvest.ts'
import { actionEffect, ageOfEmpire, areaEntries, empiresOf, fortifiedFor, ix, stackOf, unitType } from '../engine/query.ts'
import { cancellers, modifierOf, modifiers } from '../engine/reactions.ts'
import { maxEmpires } from '../engine/turn.ts'
import { windowCards } from '../engine/windows.ts'
import { contextFor, gameDefinition, readingContext, type GameState } from '../rules.ts'
import type { ActionKind, AreaId, Conflict, ConflictSide, EmpireId, GameAction, PlayerId, Unit } from '../types.ts'
import { sharesOf } from './analysis/potential.ts'
import { foreseen } from './combat/index.ts'
import { worthLost } from './combat/stake.ts'
import { Evaluator, winOdds } from './evaluate.ts'
import { after, cardWorth, guess, pastWindows, planBuilds, planMoves, rankStarts, startable } from './plans.ts'
import { WEIGHTS } from './weights.ts'

type EventPlay = Extract<GameAction, { type: 'PLAY_EVENT' }>

/** How often an event that picks cards is tried before it is played. */
const TRIES = 5
/** How many plays of one card are looked at, and how many areas: a world map has 341. */
const MOST_PLAYS = 90
const MOST_AREAS = 45

/** What only the player (./player.ts) knows how to judge. */
export interface Judges {
  /** Glory an action would bring one of its empires now. */
  outlook: (state: GameState, empireId: EmpireId, action: ActionKind) => number
  /** Glory the best trade open to it promises, or the trade it is making. */
  trade: (state: GameState) => number
}

/** The position after an action, or why the rules refuse it. */
function attempt(state: GameState, action: GameAction, seed: number): GameState | string {
  try {
    const r = gameDefinition.applyAction(state, action, guess(seed))
    return r.ok ? (r.state as GameState) : r.error
  } catch {
    return 'The rules can’t carry on from there.'
  }
}

/** What an event has to bring to be worth its card: less and less as the turns left to use the card run out. */
const price = (state: GameState, me: PlayerId, ev: Evaluator, cardId: number) => (WEIGHTS.sense && toStart(state, me, cardId) ? Infinity : WEIGHTS.playAtLeast + WEIGHTS.keepCard * ev.early() * cardWorth(state, me, cardId))

/** Whether a card is needed to fill a free place: no other in the hand could start in its stead. The Akkadians were once played for a small event with the Start marker already down for them. */
function toStart(state: GameState, me: PlayerId, cardId: number): boolean {
  const ctx = readingContext(state)
  const free = maxEmpires(ctx) - empiresOf(ctx, me).length
  return free > 0 && startable(ctx, cardId) && ctx.g.players[me].hand.filter((id) => startable(ctx, id)).length <= free
}

let glancing = false

/** Thinks with nobody playing an event card, where a turn is only played out in the head (./rehearse.ts): weighing cards takes nearly half of all its time. */
export function glance<T>(quick: boolean, think: () => T): T {
  const before = glancing
  glancing = quick
  try {
    return think()
  } finally {
    glancing = before
  }
}

/** The event most worth playing now, at the player's own moment or in a window they are asked in, with the glory it brings beyond the card's own worth; null for none. `tied`: only among the cards that this kind of action is needed for. */
export function bestEvent(state: GameState, me: PlayerId, ev: Evaluator, judges: Judges, tied = false): { play: EventPlay; gain: number } | null {
  if (glancing) return null
  const ctx = readingContext(state)
  const g = ctx.g
  const at = eventMoment(ctx, me)
  if (!at) return null
  const hand = [...new Set(g.players[me].hand)]
  const cards = g.window
    ? windowCards(ctx, me, g.window.moment, at.acting)
    : hand.filter((id) => {
        const effect = ceEventEffect(g, id)
        const timing = cardById(id).event.timing
        return effect && !(tied && effect.at.length > 2) && playedAt(g, effect, at.moment) && (timing.includes('any') || timing.includes(MOMENT_TIMING[at.moment] as never))
      })
  if (!cards.length) return null
  const table = new Table(state, me, ev, judges)
  let best: { play: EventPlay; gain: number } | null = null
  for (const cardId of new Set(cards)) {
    const found = table.bestPlay(cardId)
    if (!found) continue
    const gain = found.gain - price(state, me, ev, cardId)
    if (gain > 0 && (!best || gain > best.gain)) best = { play: found.play, gain }
  }
  return best
}

/** The answer to an event somebody plays: a card that stops or turns it, if that is worth the card; null to let it stand. */
export function bestReaction(state: GameState, me: PlayerId, ev: Evaluator): GameAction | null {
  if (glancing) return null
  const ctx = readingContext(state)
  const r = ctx.g.reaction
  if (!r) return null
  const top = r.plays[r.plays.length - 1]
  const cards = [...cancellers(ctx, me, top, true), ...(r.plays.length === 1 ? modifiers(ctx, me, top, true) : [])]
  if (!cards.length) return null
  const random = Boolean(ceEventEffect(ctx.g, r.plays[0].cardId)?.random)
  const seeds = random ? Array.from({ length: TRIES }, (_, i) => i + 1) : [1]
  const worth = (action: GameAction): number | null => {
    let sum = 0
    for (const seed of seeds) {
      const next = attempt(state, action, seed)
      if (typeof next === 'string') return null
      sum += valued(ev, state, pastWindows(next) ?? next)
    }
    return sum / seeds.length
  }
  const stands = worth({ type: 'REACT', playerId: me })
  if (stands === null) return null
  let best: { action: GameAction; gain: number } | null = null
  for (const cardId of new Set(cards)) {
    // Blowback turns the event on somebody else: another empire, where it was played on one.
    const targets = modifierOf(cardId) === 'blowback' ? (ctx.g.empires[top.target ?? ''] ? Object.keys(ctx.g.empires).filter((id) => id !== top.target) : []) : [undefined]
    for (const target of targets) {
      const action: GameAction = { type: 'REACT', playerId: me, cardId, ...(target ? { target } : {}) }
      const value = worth(action)
      if (value === null) continue
      const gain = value - stands - price(state, me, ev, cardId)
      if (gain > 0 && (!best || gain > best.gain)) best = { action, gain }
    }
  }
  return best?.action ?? null
}

/** The position's worth, with the artefacts, religions and leaders of every empire the change touched counted anew. */
function valued(ev: Evaluator, before: GameState, after: GameState): number {
  const things = (s: GameState, id: EmpireId) => {
    const g = s.game
    const markers: string[] = []
    for (const [a, st] of areaEntries(g)) for (const m of st.artefacts) if (m.empireId === id) markers.push(a, m.id)
    return JSON.stringify([g.empires[id]?.cardArtefacts, markers, Object.values(g.leaders).filter((l) => l.empireId === id).map((l) => l.id)])
  }
  const fresh = Object.keys(after.game.empires).filter((id) => things(before, id) !== things(after, id))
  return ev.value(readingContext(after), new Set(fresh))
}

/** One moment a card could be played at, and what the position is worth without one. */
class Table {
  private readonly state: GameState
  private readonly me: PlayerId
  private readonly ev: Evaluator
  private readonly judges: Judges
  private readonly ctx: Ctx
  private readonly still = new Map<string, number>()
  private harvest: number | undefined

  constructor(state: GameState, me: PlayerId, ev: Evaluator, judges: Judges) {
    this.state = state
    this.me = me
    this.ev = ev
    this.judges = judges
    this.ctx = readingContext(state)
  }

  /** The best way to play a card, by the glory it brings, or null when it brings none. */
  bestPlay(cardId: number): { play: EventPlay; gain: number } | null {
    const effect = ceEventEffect(this.state.game, cardId)
    const plays = this.plays(cardId).sort((a, b) => b.gain - a.gain)
    if (!plays.length || plays[0].gain <= 0) return null
    if (!effect?.random) return plays[0]
    // One try chose them; others, which it knew nothing of, judge them.
    return plays
      .slice(0, 3)
      .map(({ play }) => {
        let sum = 0
        for (let seed = 2; seed <= TRIES; seed++) sum += this.gain(play, seed) ?? 0
        return { play, gain: sum / (TRIES - 1) }
      })
      .sort((a, b) => b.gain - a.gain)[0]
  }

  /** What a play brings, or null where the rules refuse it. */
  private gain(play: EventPlay, seed: number): number | null {
    const next = attempt(this.state, play, seed)
    return typeof next === 'string' ? null : this.compare(next, seed)
  }

  /** What the position after a play is worth more than if nothing is played, seen with the same random numbers. */
  private compare(next: GameState, seed: number): number {
    const fought = this.fought(next, seed)
    if (fought !== null) return fought
    // Planning the whole action again takes long: only for a card that touches the empire acting.
    const { step } = this.state.game
    const acting = 'empireId' in step ? step.empireId : null
    const through = !acting || JSON.stringify(this.state.game.empires[acting]) !== JSON.stringify(next.game.empires[acting])
    const key = `${seed}|${through}`
    let known = this.still.get(key)
    if (known === undefined) this.still.set(key, (known = this.worth(this.state, seed, through)))
    return this.worth(next, seed, through) - known
  }

  /**
   * What a card played before a round, or as a side has just lost its last units, changes about the battle, thought through to its end.
   * Null elsewhere, and where the battle is beyond that model: it is judged by its rough odds then (`battle`).
   */
  private fought(next: GameState, seed: number): number | null {
    const { me, ev, state } = this
    const moment = state.game.window?.moment
    const c = battleOf(state)
    if (!WEIGHTS.tactics || !c || (moment !== 'conflict' && moment !== 'lastStand')) return null
    const mine = [c.active, c.defender].filter((s) => s.empireId !== 'kingdom' && state.game.empires[s.empireId]?.owner === me)
    if (mine.length !== 1) return null
    const ended = (s: GameState) => valued(ev, state, pastWindows(s, seed) ?? s)
    // The card does what it does once nobody answers it.
    let then: GameState | null = next
    while (then?.game.reaction) then = after(then, { type: 'REACT', playerId: then.game.reaction.asked[0] }, seed)
    if (!then) return null
    const goesOn = battleOf(then)
    const stands = goesOn?.area === c.area && [goesOn.active, goesOn.defender].every((s) => Object.values(then.game.units).some((u) => u.area === c.area && u.empireId === s.empireId))
    if (moment === 'conflict') {
      const before = foreseen(this.ctx, me, ev)
      const now = stands ? foreseen(readingContext(then), me, ev) : ended(then)
      return before === null || now === null ? null : now - before
    }
    // Without the card the battle is over.
    if (!stands) return ended(then) - ended(state)
    const ctx = contextFor(then, null)
    startOver(ctx, battleOf({ ...then, game: ctx.g })!)
    const now = foreseen(ctx, me, ev)
    return now === null ? null : now - worthLost(this.ctx, c, me, ev)
  }

  /** Every way to play a card that the rules take, tried once. */
  private plays(cardId: number): { play: EventPlay; gain: number }[] {
    const g = this.state.game
    const effect = ceEventEffect(g, cardId)
    const out: { play: EventPlay; gain: number }[] = []
    let tried = 0
    const tryOne = (target?: string, choice?: string): string | null => {
      const play: EventPlay = { type: 'PLAY_EVENT', playerId: this.me, cardId, ...(target ? { target } : {}), ...(choice ? { choice } : {}) }
      tried++
      const next = attempt(this.state, play, 1)
      if (typeof next === 'string') return next
      out.push({ play, gain: this.compare(next, 1) })
      return null
    }
    const offered = (target?: string): EventChoice[] => (effect?.choices ? eventChoices(this.ctx, this.me, cardId, target) : [])
    /** Plays it on a target, with each second choice it leaves; the answer is the rules' refusal of all of them. */
    const on = (target?: string): string | null => {
      const choices = offered(target)
      if (!choices.length) return tryOne(target)
      const from = out.length
      let why: string | null = null
      for (const c of choices.slice(0, 12)) why = tryOne(target, c.id) ?? why
      // Several at once (New World's areas): the best of them together.
      const good = out.slice(from).filter((x) => x.gain > 0).sort((a, b) => b.gain - a.gain)
      if (effect?.pick && good.length > 1) tryOne(target, good.slice(0, effect.pick).map((x) => x.play.choice).join('|'))
      return out.length > from ? null : why
    }
    const bare = on()
    if (!bare || [TOO_LATE_FOR_CARDS, NOT_YOUR_MOMENT, WRONG_MOMENT].some((s) => bare.includes(s))) return out
    const kinds: [string[], string][] = [
      [Object.keys(g.empires), WRONG_TARGET.empire],
      [Object.keys(g.players), WRONG_TARGET.player],
      [this.areas(Boolean(effect?.helpsHolder)), WRONG_TARGET.area],
    ]
    // The refusal of one kind of target names the kind it takes (engine/cardEvents.ts WRONG_TARGET).
    const wanted = kinds.find(([, says]) => bare === says)
    for (const [targets] of wanted ? [wanted] : kinds) for (const target of targets) if (tried < MOST_PLAYS) on(target)
    return out
  }

  /** The areas an event is most likely to matter in: the battle's, then other players' and one's own, the largest cities and stacks first. */
  private areas(mineOnly: boolean): AreaId[] {
    const g = this.state.game
    if (g.step.kind === 'conflicts' && g.step.conflict) return [g.step.conflict.area]
    const crowd = new Map<AreaId, number>()
    for (const u of Object.values(g.units)) crowd.set(u.area, (crowd.get(u.area) ?? 0) + 1)
    const weight = (a: AreaId) => 2 * (g.areas[a]?.city ?? 0) + (crowd.get(a) ?? 0)
    const held = Object.keys(g.areas).filter((a) => g.areas[a].heldBy && g.empires[g.areas[a].heldBy as string]).sort((a, b) => weight(b) - weight(a) || a.localeCompare(b))
    const mine = held.filter((a) => g.empires[g.areas[a].heldBy as string].owner === this.me)
    const theirs = held.filter((a) => g.empires[g.areas[a].heldBy as string].owner !== this.me)
    return [...(mineOnly ? [] : theirs.slice(0, MOST_AREAS - 15)), ...mine.slice(0, 15)]
  }

  /** A position's worth, judged where a card played now would show; `through`: with the action it is played in carried out. */
  private worth(next: GameState, seed: number, through: boolean): number {
    const { me, ev, state } = this
    const window = state.game.window?.moment
    const step = state.game.step
    // Past the window and whatever others are asked, unless the card's effect is on the battle about to be fought.
    const on = pastWindows(next, seed) ?? next
    const building = (x: GameState['game']['step']) => (x.kind === 'build' || x.kind === 'maintain' || (x.kind === 'setup' && x.stage === 'build')) && x.player === me
    let value = 0
    if (window === 'conflict') value = valued(ev, state, on) + this.battle(next)
    else if (window === 'actionEnd') value = valued(ev, state, on) + this.again(next)
    // An empire about to be set up is nothing yet without its units.
    else if (building(on.game.step) && (window || through)) value = valued(ev, state, planBuilds(on, me, ev).state)
    else if (window || !through) value = valued(ev, state, on)
    else if (step.kind === 'move') value = valued(ev, state, planMoves(on, me, ev, true).state)
    else if (step.kind === 'tradePartner' || step.kind === 'trade') value = valued(ev, state, on) + this.judges.trade(on)
    else if (step.kind === 'startEmpire') value = Math.max(valued(ev, state, on), rankStarts(on, me, ev, true)[0]?.value ?? -Infinity)
    else value = valued(ev, state, on)
    return value + this.harvestCards(next)
  }

  /** What this turn's glory cards make of the Harvest, as the map stands: glory to the player, less a share of the others'. */
  private harvestCards(next: GameState): number {
    const mods = (s: GameState) => (s.game.gloryMods?.turn === s.game.turn ? s.game.gloryMods : undefined)
    const [now, then] = [mods(this.state), mods(next)]
    if (next.game.turn !== this.state.game.turn || !then || JSON.stringify(now) === JSON.stringify(then)) return 0
    const scored = (gloryMods: typeof then | undefined): number => {
      const ctx = contextFor(this.state, null)
      if (gloryMods) ctx.g.gloryMods = gloryMods
      else delete ctx.g.gloryMods
      if (!WEIGHTS.whole) {
        const before = this.ev.glory(ctx)
        harvestScoring(ctx)
        return this.ev.glory(ctx) - before
      }
      // What it brings the player in front counts in full: in Lior's second game (29 Dec 2026) Glorious Glory! brought the computer that played it 4 glory and the
      // one that went on to lead 8.
      // Set against the average of the others, the leader most of all: with each counted by itself a loss for everybody was a gain, and Glory? Humbug! was
      // played at 10 glory of one's own for 11 of the leader's (review of 29 Dec 2026).
      const shares = sharesOf(this.ctx, this.me)
      const all = Math.max(1, [...shares.values()].reduce((a, b) => a + b, 0))
      const before = Object.fromEntries(Object.entries(ctx.g.players).map(([p, x]) => [p, x.glory]))
      harvestScoring(ctx)
      return Object.entries(ctx.g.players).reduce((n, [p, x]) => n + (p === this.me ? 1 : -(shares.get(p) ?? 0) / all) * (x.glory - before[p]), 0)
    }
    return scored(then) - (this.harvest ??= scored(now))
  }

  /** The battle a card is played in: what is at stake for the player, by how much the card changes the chance of winning it. */
  private battle(next: GameState): number {
    const [before, after] = [this.state.game.step, next.game.step]
    if (before.kind !== 'conflicts' || !before.conflict || after.kind !== 'conflicts' || !after.conflict) return 0
    const { area, active, defender } = before.conflict
    const mine = (id: EmpireId | 'kingdom') => id !== 'kingdom' && next.game.empires[id]?.owner === this.me
    if (mine(active.empireId) === mine(defender.empireId)) return 0
    const change = battleOdds(readingContext(next), after.conflict, this.me) - battleOdds(this.ctx, before.conflict, this.me)
    if (Math.abs(change) < 0.01) return 0
    const without = (side: ConflictSide) => {
      const then = contextFor(next, null)
      for (const u of Object.values(then.g.units)) if (u.area === area && u.empireId === side.empireId) delete then.g.units[u.id]
      return this.ev.value(then)
    }
    return change * (without(defender) - without(active))
  }

  /** At the end of an action: what acting again would bring (Rare Conjunction, Vitesse!). Given to a rival it is a loss: it once made the Egyptians next door a present of a second Production. */
  private again(next: GameState): number {
    const g = next.game
    const again = g.turnCards?.turn === g.turn ? g.turnCards.again : undefined
    const empireId = again && this.state.game.turnCards?.again?.marker !== again.marker ? g.markers.find((m) => m.id === again.marker)?.empireId : null
    const owner = empireId && g.empires[empireId]?.owner
    if (!again || !empireId || !owner) return 0
    if (owner !== this.me) return WEIGHTS.sense ? -GIFT : 0
    const { window: _, ...rest } = g
    return this.judges.outlook({ ...next, game: rest }, empireId, again.action)
  }
}

/** What a second action of a rival's is taken to cost: any loss at all keeps the card in the hand. */
const GIFT = 1

const battleOf = (s: GameState): Conflict | null => (s.game.step.kind === 'conflicts' ? s.game.step.conflict : null)

/** The attacker's chance in a battle being fought, with the cards played on it: units one may see as they count there, the hidden ones like the top counter. */
export function battleOdds(ctx: Ctx, c: Conflict, viewer: PlayerId): number {
  const g = ctx.g
  const empireOf = (side: ConflictSide) => (side.empireId === 'kingdom' ? null : g.empires[side.empireId])
  const strength = (side: ConflictSide, other: ConflictSide): number => {
    const stack = stackOf(g, c.area, side.empireId).filter((u) => !side.setAside.includes(u.id))
    const open = side.empireId === 'kingdom' || empireOf(side)?.owner === viewer
    const values = stack.map((u): Unit => (open ? u : stack[0])).map((u) => modified(ctx, c, side, u, []))
    if (!values.length) return -10
    values.sort((a, b) => b.front - b.support - (a.front - a.support))
    const fronts = Math.ceil(values.length / 2)
    const best = Math.max(...values.map((v) => v.front)) + Math.max(...values.map((v) => v.support))
    const [e, x] = [empireOf(side), empireOf(other)]
    const ages = e && x ? Math.max(0, ageOfEmpire(e) - ageOfEmpire(x)) : 0
    return values.reduce((n, v, i) => n + (i < fronts ? v.front : v.support), 0) + (e?.elites ?? 0) + ages + other.conflictDisorder * best
  }
  const { terrain } = ix(ctx).area.get(c.area)!
  const [a, d] = [empireOf(c.active), empireOf(c.defender)]
  const valley = a && actionEffect(ctx, a, 'secretValley') && ['mountain', 'forest', 'jungle'].includes(terrain ?? '')
  let home = terrain && !valley ? terrainRow(terrain, ageOfEmpire(d ?? a!), g.climateCollapsed).defence * (conflictCard(c, 'wrongHill') ? 2 : 1) : 0
  if (!conflictCard(c, 'sappers')) {
    const siege = stackOf(g, c.area, c.active.empireId).some((u) => a?.owner === viewer && unitType(u.type).siege)
    home += (conflictCard(c, 'stoutWalls') ? 2 : 1) * ((siege ? 0 : (g.areas[c.area]?.city ?? 0)) + (fortifiedFor(ctx, c.area, c.defender.empireId) ? 2 : 0))
  }
  if (!conflictCard(c, 'amphibiousTraining') && g.moveMemory?.invaded.includes(c.area)) home += 2
  return winOdds(strength(c.active, c.defender) - strength(c.defender, c.active) - home)
}
