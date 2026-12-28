#!/usr/bin/env node
// A seat at the table for someone who isn't the computer player: a 7 Ages
// game in which one seat is played from outside, a command at a time, and the
// trained computer players have the others (Lior, 27 Dec 2026: Claude against
// the trained AI). See "Playing a seat against it" in this package's README.
//
//   node --experimental-strip-types seat.ts new <dir> --seed 1 --seat 1 --round <id> --title '<title>' [--age-1] [--players 5] [--most-empires 3]
//   … moves <dir> [turn]      what everybody did, with each move's place in the log
//   … why <dir> <place>       what a computer player compared when it made that move
//   … view <dir> [table|faiths|hand|empire <name>|near <area>|to <area>|area <area>|log [n]|do]
//   … try  <dir> '<action or list of actions>'
//   … play <dir> '<action or list of actions>' --why '<reason>'
//   … publish <dir>   (writes the round for the Watch page again)
//
// Fair play: everything it prints is read from the state as the rules redact
// it for that seat (rules.ts `redact`), never from the state itself. `try`
// plays on a copy with random numbers of its own, so it tells nothing about
// the draws to come, and stops where a battle or a draw would begin.
import { gzipSync } from 'node:zlib'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { newGame, play, simplestMove, testRandom } from '@game-platform/seven-ages/testing'
import { chooseWithCare, contextFor, explain, pendingOf, WEIGHTS, type GameState } from '@game-platform/seven-ages/training'
import { registerGame, replayActions } from '@game-platform/sdk'
import { gameDefinition, NEW_ROOM_OPTIONS, redact } from '@game-platform/seven-ages/rules'
import { cardById } from '../../../seven-ages/src/data/cards/index.ts'
import { PRINTED_CARDS } from '../../../seven-ages/src/data/cards/ce/printed.ts'
import { ARTEFACT_BY_ID } from '../../../seven-ages/src/data/artefacts.ts'
import { UNIT_TYPES } from '../../../seven-ages/src/data/units.ts'
import { terrainRow } from '../../../seven-ages/src/data/terrain.ts'
import { ambitionStandings, gloryCategoriesOf, harvestWhat, scoreEmpire } from '../../../seven-ages/src/engine/harvest.ts'
import { areaIncome, buildCheck, eliteCost, fortCheck, incomeOf, maintenanceCost } from '../../../seven-ages/src/engine/production.ts'
import { ageOfEmpire, areasOf, controller, empiresInRange, ix, leaderNumber, leadersIn, leadersOf, poolLeft, rangeOf, stackOf, statsOf, unitsIn, unitsOf } from '../../../seven-ages/src/engine/query.ts'
import { allowedCounterSets, startAge, startBeside, startOptions } from '../../../seven-ages/src/engine/start.ts'
import { rankedTradePartners, tradeValue } from '../../../seven-ages/src/engine/trade.ts'
import { markerFaces, maxEmpires, nonEmpireAllowance } from '../../../seven-ages/src/engine/turn.ts'
import { previewConflict } from '../../../seven-ages/src/engine/conflict.ts'
import { artefactProblem, disorderCost, improvedValue, fertileToUrbanise } from '../../../seven-ages/src/engine/civilise.ts'
import { unitsToCalm } from '../../../seven-ages/src/engine/manoeuvre.ts'
import { destinations } from '../../../seven-ages/src/view/movePlanner.ts'
import type { Ctx } from '../../../seven-ages/src/engine/context.ts'
import type { Empire, GameAction } from '../../../seven-ages/src/types.ts'
import type { GameResult, Round } from './types.ts'

/** What is kept between commands. The generator's place is the count of numbers it has given. */
interface Kept {
  /** The id and title of its round on the training page. */
  round?: { id: string; title: string; created: string; options?: Record<string, boolean | number> }
  seed: number
  seat: number
  turns: number
  cut: number
  drawn: number
  curve: number[][]
  turn: number
  refused: string[]
  /** Why the seat made its moves, by their place in the game's log. */
  reasons: Record<number, string>
  /** When each turn began, to count what it cost whoever sits there. */
  began: Record<number, string>
  /** What each move brought about, by its place in the game's log: for looking for the computer players' mistakes afterwards. */
  told?: Record<number, string[]>
  state: GameState
}

const { positionals, values: o } = parseArgs({ allowPositionals: true, options: { seed: { type: 'string' }, seat: { type: 'string' }, turns: { type: 'string' }, cut: { type: 'string' }, why: { type: 'string' }, round: { type: 'string' }, title: { type: 'string' }, 'age-1': { type: 'boolean' }, players: { type: 'string' }, 'most-empires': { type: 'string' }, open: { type: 'boolean' }, plain: { type: 'boolean' } } })
const [command, dir, ...rest] = positionals
const file = join(resolve(dir ?? '.'), 'seat.json')

const load = (): Kept => JSON.parse(readFileSync(file, 'utf8')) as Kept
const save = (k: Kept) => writeFileSync(file, JSON.stringify(k))
const idsOf = (s: GameState) => Object.keys(s.game.players).sort()
const meOf = (k: Kept) => idsOf(k.state)[k.seat]

/** The game's numbers, going on from where the last command left them. */
function numbersFrom(k: Kept): () => number {
  const next = testRandom(k.seed)
  for (let i = 0; i < k.drawn; i++) next()
  return () => (k.drawn++, next())
}

/** Lets the computer players move until the seat is asked, or the turns are over. */
function others(k: Kept, random: () => number): string[] {
  const ids = idsOf(k.state)
  const me = ids[k.seat]
  const told: string[] = []
  while (k.state.status === 'active') {
    const g = k.state.game
    if (g.turn !== k.turn && g.step.kind === 'markers') {
      if (g.turn > k.cut) break
      k.turn = g.turn
      k.began[g.turn] = new Date().toISOString()
      k.curve.push(ids.map((p) => g.players[p].glory))
    }
    const who = pendingOf(g).find((p) => p !== me)
    if (!who) break
    const wish = chooseWithCare(k.state, who, k.seed)
    const at = k.state.actionHistory.length
    try {
      k.state = play(k.state, wish, random)
    } catch (error) {
      k.refused.push(`${wish.type}: ${error instanceof Error ? error.message : String(error)}`)
      k.state = play(k.state, simplestMove(k.state, k.seed), random)
    }
    ;(k.told ??= {})[at] = [`${who} ${wish.type}`, ...k.state.game.lastEvents]
    told.push(...said(k, who, wish))
  }
  return told
}

/** What the seat hears of a move: the rules' own narration, or that a secret one was made. */
function said(k: Kept, who: string, a: GameAction): string[] {
  if ('prompt' in a && who !== meOf(k) && k.state.game.openPrompts.includes(a.prompt as number)) return [`${who} makes a secret choice.`]
  return k.state.game.lastEvents.map((x) => `${who}: ${x}`)
}

// ------------------------------------------------------------------ reading

/** What the seat may see; with --open everything, for judging a game rather than playing it. */
const seen = (k: Kept): GameState => o.open ? k.state : ({ ...k.state, game: redact(k.state, meOf(k)) })

const unitText = (ctx: Ctx, area: string, x: string, me: string): string => {
  const units = stackOf(ctx.g, area, x)
  const owner = x === 'kingdom' ? 'kingdom' : ctx.g.empires[x]?.owner
  const mine = owner === me || x === 'kingdom'
  const show = (u: (typeof units)[number]) => { const s = statsOf(u); return `${u.type}${owner === me ? `#${u.id}` : ''}(${s.front}+${s.support})` }
  if (mine) return units.map(show).join(' ')
  return `${units.length ? show(units[0]) : ''}${units.length > 1 ? ` +${units.length - 1} hidden` : ''}`
}

function areaText(ctx: Ctx, id: string, me: string, forEmpire?: Empire): string {
  const m = ix(ctx)
  const def = m.area.get(id)!
  const st = ctx.g.areas[id]
  const row = def.terrain ? terrainRow(def.terrain, forEmpire ? ageOfEmpire(forEmpire) : 1, false) : null
  const who = controller(ctx, id)
  const here = [...new Set(unitsIn(ctx, id).map((u) => u.empireId))]
  return [
    `${id}[${def.kind === 'land' ? `${def.terrain} mv${row!.move} def${row!.defence} $${row!.income}` : def.kind}${def.resources?.length ? ` ${def.resources.join('/')}` : ''}${def.religiousSites?.length || def.religiousSite ? ` site:${(def.religiousSites ?? [def.religiousSite]).join('/')}` : ''}]`,
    who ? `held by ${who === 'kingdom' ? 'kingdom' : ctx.g.empires[who].name}` : def.kind === 'land' ? 'empty' : '',
    st?.city ? `city${st.city}${st.capitalOf ? '*capital' : ''}` : '',
    st?.fort ? 'fort' : '',
    st?.disordered ? 'DISORDER' : '',
    st?.temple ? `temple:${st.temple.religion}` : '',
    st?.artefacts.length ? st.artefacts.map((a) => a.id).join(',') : '',
    here.map((x) => `${x === 'kingdom' ? 'kingdom' : ctx.g.empires[x].name}: ${unitText(ctx, id, x, me)}`).join(' / '),
    leadersIn(ctx, id).map((l) => `${l.name}<${l.types.join(',')}>#${l.id}`).join(' '),
  ].filter(Boolean).join(' ')
}

function empireText(ctx: Ctx, e: Empire, me: string, full: boolean): string {
  const income = incomeOf(ctx, e, null)
  const mine = e.owner === me
  const standings = ambitionStandings(ctx, e)
  const cats = gloryCategoriesOf(ctx, e).map((c, i) => { const s = standings[i]; return `${harvestWhat(e, c)}×${c.n ?? 1}=${s.glory}${s.rank ? ` (${s.rank}., has ${s.value})` : ` (has ${s.value ?? 0})`}` })
  const trade = tradeValue(ctx, e)
  const p = PRINTED_CARDS.find((x) => x.no === e.cardId % 1000)
  const lines = [
    `${e.name} [${e.id}] ${e.owner}${mine ? ' (ME)' : ''} level ${e.level} age ${ageOfEmpire(e)} $${e.money} income ${income.total}${income.halvings.length ? `(${income.halvings})` : ''} upkeep ${maintenanceCost(ctx, e)} units ${unitsOf(ctx, e.id).length} elites ${e.elites} trade ${trade.total} range ${rangeOf(ctx, e)} capital ${e.capital} leaders ${leadersOf(ctx, e.id).length}/${leaderNumber(ctx, e)}: ${leadersOf(ctx, e.id).map((l) => `${l.name}<${l.types}>@${l.area}`).join(', ')} card: ${e.cardArtefacts.join(',') || '-'}`,
    `   glory now ${scoreEmpire(ctx, e).reduce((n, l) => n + l.glory, 0)}: ${cats.join('; ')}`,
  ]
  if (full) {
    lines.push(`   special: ${p?.special ?? '-'}; prohibits ${p?.prohibits ?? '-'}; leaders ${p?.leaders}`)
    for (const a of areasOf(ctx, e.id)) lines.push(`   ${areaText(ctx, a, me, e)} pays ${ix(ctx).area.get(a)!.kind === 'land' ? areaIncome(ctx, e, a) : '-'}`)
  } else lines.push(`   ${areasOf(ctx, e.id).map((a) => `${a}${ctx.g.areas[a]?.city ? `(c${ctx.g.areas[a].city})` : ''}${ctx.g.areas[a]?.disordered ? '!' : ''}:${unitsIn(ctx, a, e.id).length}`).join(' ')}`)
  return lines.join('\n')
}

function cardText(ctx: Ctx, id: number): string {
  const c = cardById(id)
  const p = PRINTED_CARDS.find((x) => x.no === id % 1000)
  const start = startAge(ctx, c, false)
  const options = 'problem' in start ? [] : startOptions(ctx, c)
  return `#${id} value ${c.value} | ${p?.name} starts ${p?.starts} ages ${p?.ages} setup ${p?.setup} $${p?.money} leaders ${p?.leaders} trade ${p?.trade} special: ${p?.special ?? '-'} prohibits ${p?.prohibits ?? '-'} glory: ${p?.glory} ${p?.immediate ? `immediate: ${p.immediate}` : ''} => ${'problem' in start ? start.problem : `CAN START level ${start.level} age ${start.age}${options.length ? ` areas ${options.slice(0, 12).map((x) => x.join('+')).join(' | ')}` : ` ids ${c.empire.starts}`}${startBeside(ctx, c).length ? ` beside ${JSON.stringify(startBeside(ctx, c))}` : ''}`}\n     ARTEFACT ${p?.artefact.name} (${p?.artefact.colour}, ages ${p?.artefact.ages}) id ${c.artefact}: ${ARTEFACT_BY_ID[c.artefact]?.effect ?? ARTEFACT_BY_ID[c.artefact]?.gloryBonus ?? ''} ${ARTEFACT_BY_ID[c.artefact]?.condition ?? ''}\n     EVENT ${p?.event.name} (${p?.event.when}): ${p?.event.text}`
}

/** What the step asks, with what the table's own screen would offer. */
function asked(s: GameState, me: string): string {
  const ctx = contextFor(s, null)
  const g = ctx.g
  const step = g.step
  const out: string[] = [`Asked: ${JSON.stringify(step).slice(0, 1500)}`]
  if (g.window) out.push(`WINDOW ${JSON.stringify(g.window)}`)
  if (g.reaction) out.push(`REACTION ${JSON.stringify(g.reaction).slice(0, 900)}`)
  if (g.choices?.length) out.push(`CHOICES ${JSON.stringify(g.choices)}`)
  if (g.plague) out.push(`PLAGUE ${JSON.stringify(g.plague)}`)
  if (step.kind === 'markers') out.push(`Faces ${markerFaces(ctx, me).join(', ')}; loose ${nonEmpireAllowance(ctx, me)}; at most ${maxEmpires(ctx)} empires`)
  if (step.kind === 'flip') out.push(`My markers: ${g.markers.filter((m) => m.owner === me).map((m) => `${m.id}:${m.face}${m.plan ? `(${m.plan})` : ''} on ${m.empireId ? g.empires[m.empireId]?.name : 'nobody'}${m.flipped ? ' done' : ''}`).join('; ')}`)
  if (step.kind === 'startEmpire') out.push(`Counter sets ${allowedCounterSets(ctx, me).join(', ')}`)
  if (step.kind === 'build' || (step.kind === 'setup' && step.stage === 'build')) {
    const e = g.empires[step.empireId]
    for (const a of areasOf(ctx, e.id).concat(step.kind === 'setup' ? (e.starts ?? cardById(e.cardId).empire.starts).filter((x) => !areasOf(ctx, e.id).includes(x)) : [])) {
      const can = UNIT_TYPES.map((t) => ({ t, c: buildCheck(ctx, t.id, a) })).filter(({ t, c }) => !c.never && c.cost !== null && poolLeft(ctx, e, t.line) > 0 && t.cls !== 'elephant')
      out.push(`  ${a}: ${can.map(({ t, c }) => { const st = statsOf({ id: '', empireId: e.id, type: t.id, set: t.cls === 'elephant' ? 'common' : e.counterSet, area: a, mp: 0 }); return `${t.id} $${c.cost} ${st.front}+${st.support}m${st.move} left${poolLeft(ctx, e, t.line)}${c.blocked.length ? ` (${c.blocked.join('; ').slice(0, 40)})` : ''}` }).join(', ')}; fort ${JSON.stringify(fortCheck(ctx, a))}`)
    }
    out.push(`  money ${e.money}, elite ${eliteCost(ctx, e)}`)
  }
  if (step.kind === 'tradePartner') {
    const e = g.empires[step.empireId]
    out.push(`  own value ${JSON.stringify(tradeValue(ctx, e))}`)
    for (const id of rankedTradePartners(ctx, e)) out.push(`  ${g.empires[id].name} [${id}] ${g.empires[id].owner} value ${tradeValue(ctx, g.empires[id]).total} level ${g.empires[id].level}, own ${e.level}; their hand ${g.players[g.empires[id].owner].hand.length}`)
  }
  if (step.kind === 'conflicts' && !step.conflict) for (const a of step.areas) out.push(`  ${a}: ${battle(ctx, a, me)}`)
  if (step.kind === 'conflicts' && step.conflict) out.push(`  ${areaText(ctx, step.conflict.area, me)}\n  ${battle(ctx, step.conflict.area, me)}`)
  if (step.kind === 'move') {
    const e = g.empires[step.empireId]
    for (const a of areasOf(ctx, e.id)) if (g.areas[a]?.disordered) out.push(`  ${a} disordered: needs ${unitsToCalm(ctx, e, a, step.invaded, step.crossed, step.crossedBy)} units, has ${unitsIn(ctx, a, e.id).length}`)
  }
  if (step.kind === 'civilise' && step.empireId) {
    const e = g.empires[step.empireId]
    const lands = areasOf(ctx, e.id).filter((a) => ix(ctx).area.get(a)!.kind === 'land')
    for (const c of g.players[me].hand) {
      const def = ARTEFACT_BY_ID[cardById(c).artefact]
      if (!def) continue
      const fits = def.placement === 'map' ? lands.filter((a) => !artefactProblem(ctx, def, e, { area: a })) : []
      const problem = def.placement === 'map' ? (fits.length ? null : artefactProblem(ctx, def, e, { area: lands[0] })) : artefactProblem(ctx, def, e)
      out.push(`  #${c} ${def.name}: ${problem ?? `may go ${def.placement === 'map' ? `in ${fits.join(', ')}` : 'on the card'}`}`)
    }
    for (const a of lands) out.push(`  ${a}: ${g.areas[a].disordered ? `disordered, ${disorderCost(ctx, e, [a])} to calm` : `city ${g.areas[a].city} -> ${improvedValue(ctx, e, g.areas[a].city, false, a)}${fertileToUrbanise(ctx, e, a) ? ' (counts as fertile: two such at once)' : ''}`}`)
    out.push(`  religions/governments in Range: ${empiresInRange(ctx, e, Object.values(g.empires).filter((x) => x.id !== e.id)).map((x) => `${x.name} [${x.id}]: ${x.cardArtefacts.join(',') || '-'}`).join('; ')}`)
  }
  return out.join('\n')
}

function battle(ctx: Ctx, area: string, me: string): string {
  const p = previewConflict(ctx, area, me)
  if (!p) return areaText(ctx, area, me)
  const side = (x: typeof p.active) => `${x.who === 'kingdom' ? 'kingdom' : ctx.g.empires[x.who].name} ${x.detail.total} before card${x.range ? ` (${x.range.low} to ${x.range.high})` : ''} [units ${x.detail.unitTotal}; ${x.detail.modifiers.map((y) => `${y.label} ${y.value}`).join(', ')}]${x.reminders.join(' ')}`
  return `${side(p.active)} VS ${side(p.defender)}`
}

function tableText(s: GameState, me: string): string {
  const ctx = contextFor(s, null)
  const g = ctx.g
  return [
    `Turn ${g.turn}; first player ${g.firstPlayer}; ${Object.values(g.players).map((p) => `${p.id} glory ${p.glory}, ${p.hand.length} cards`).join('; ')}`,
    ...Object.values(g.empires).sort((a, b) => Number(b.owner === me) - Number(a.owner === me) || a.owner.localeCompare(b.owner)).map((e) => empireText(ctx, e, me, e.owner === me)),
  ].join('\n')
}

function look(k: Kept, what: string[]): string {
  const s = seen(k)
  const me = meOf(k)
  const ctx = contextFor(s, null)
  const m = ix(ctx)
  const [kind = 'do', name = ''] = what
  if (kind === 'do') return asked(s, me)
  if (kind === 'table') return tableText(s, me)
  if (kind === 'faiths') {
    // Temples by faith and empire, and which sites are held: what the religions pay for.
    const temples = Object.entries(ctx.g.areas).flatMap(([id, a]) => (a.temple ? [{ religion: a.temple.religion as string, id, who: controller(ctx, id) }] : []))
    const sites = m.map.areas.filter((a) => a.religiousSites?.length || a.religiousSite)
    return [
      ...[...new Set(temples.map((t) => t.religion))].map((r) => `${r}: ${temples.filter((t) => t.religion === r).map((t) => `${t.id} (${t.who ? (t.who === 'kingdom' ? 'kingdom' : ctx.g.empires[t.who].name) : 'nobody'})`).join(', ')}`),
      `sites: ${sites.map((a) => { const who = controller(ctx, a.id); return `${a.id} ${(a.religiousSites ?? [a.religiousSite]).join('/')} ${who && who !== 'kingdom' ? ctx.g.empires[who].name : '-'}` }).join('; ')}`,
      ...Object.values(ctx.g.empires).filter((e) => e.cardArtefacts.length).map((e) => `${e.name} ${e.owner}: ${e.cardArtefacts.join(',')}`),
    ].join('\n')
  }
  if (kind === 'hand') return ctx.g.players[me].hand.map((c) => cardText(ctx, c)).join('\n')
  if (kind === 'area') return areaText(ctx, name, me)
  if (kind === 'log') return JSON.stringify(ctx.g.lastHarvest ?? null).slice(0, 6000)
  if (kind === 'empire') return Object.values(ctx.g.empires).filter((e) => e.name.toLowerCase().includes(name.toLowerCase())).map((e) => empireText(ctx, e, me, true)).join('\n')
  if (kind === 'near') {
    const steps = Number(what[2] ?? 1)
    let ring = new Set([name])
    for (let i = 0; i < steps; i++) ring = new Set([...ring].flatMap((a) => [a, ...(m.neighbours.get(a) ?? [])]))
    return [...ring].map((a) => `${areaText(ctx, a, me)} -> ${(m.neighbours.get(a) ?? []).map((n) => { const b = m.map.borders.find((x) => (x.a === a && x.b === n) || (x.a === n && x.b === a)); return `${n}${b?.river ? '~' : ''}${b?.arrow ? '^' : ''}` }).join(', ')}`).join('\n')
  }
  if (kind === 'to') {
    // Where each of the moving empire's units in an area may end, one at a time.
    const units = unitsIn(ctx, name).filter((u) => u.empireId !== 'kingdom' && ctx.g.empires[u.empireId].owner === me)
    return units.map((u) => `${u.type}#${u.id}: ${[...destinations(s, ctx.g, me, [u.id], [])].map(([a, path]) => `${a}(${path.join('>')})`).join('  ')}`).join('\n')
  }
  throw new Error(`Nothing to see called "${kind}".`)
}

// ------------------------------------------------------------------ playing

const parse = (k: Kept, text: string): GameAction[] => {
  const list = JSON.parse(text) as GameAction | GameAction[]
  return (Array.isArray(list) ? list : [list]).map((a) => {
    const step = k.state.game.step as { prompt?: number; trade?: { prompt: number }; conflict?: { prompt: number } | null }
    const prompt = step.prompt ?? step.trade?.prompt ?? step.conflict?.prompt
    return { ...a, playerId: meOf(k), ...(['PLACE_MARKERS', 'BID', 'TRADE_CARD', 'COMMIT', 'HERESY_VOTE'].includes(a.type) && !('prompt' in a) ? { prompt } : {}) } as GameAction
  })
}

/** The game as the training page and its board read it: a round of its own with this one game. */
export function published(k: Kept): { round: Round; game: GameResult } {
  const ids = idsOf(k.state)
  const g = k.state.game
  const glory = ids.map((p) => g.players[p].glory)
  const paid = new Map<string, number[]>()
  for (const event of g.chronicle) if (event.kind === 'harvest') {
    const data = event.data as { lines: { empireId: string; glory: number }[]; owners: Record<string, string> }
    for (const id of Object.keys(data.owners)) paid.set(id, [...(paid.get(id) ?? []), data.lines.reduce((n, l) => n + (l.empireId === id ? l.glory : 0), 0)])
  }
  const empires = Object.values(g.empires).map((e) => { const mine = paid.get(e.id) ?? []; return { name: e.name, card: e.cardId, age: e.startAge, seat: ids.indexOf(e.owner), started: e.startedTurn, harvests: mine.length, glory: mine.reduce((a, b) => a + b, 0), paid: mine, alive: true } })
  let ai = 0
  return {
    round: {
      kind: 'test', ...(k.round ?? { id: 'claude-vs-ai', title: 'Claude against the trained AI', created: '2026-12-27T21:00:00.000Z' }),
      note: 'Claude plays one seat itself, seeing only what that seat may see; the trained AI has the others.',
      turns: k.turns, cut: k.cut, carry: 3, players: ids.length, games: 1, seed: k.seed, base: { ...WEIGHTS },
      names: ids.map((_, i) => (i === k.seat ? 'Claude' : `Trained AI ${++ai}`)), outside: [k.seat],
    },
    game: {
      n: 0, seed: k.seed, seats: ids.map(() => ({})), glory, curve: [...k.curve, glory], empires, turns: k.turn, moves: k.state.actionHistory.length,
      finished: g.turn > k.cut || k.state.status === 'completed', seconds: 0, at: new Date().toISOString(), rulesVersion: k.state.rulesVersion,
      log: gzipSync(JSON.stringify(k.state.actionHistory)).toString('base64'), reasons: k.reasons, ...(k.refused.length ? { refused: k.refused } : {}),
    },
  }
}

function publish(k: Kept): void {
  const { round, game } = published(k)
  const out = join(resolve(dir), round.id)
  mkdirSync(out, { recursive: true })
  writeFileSync(join(out, 'round.json'), JSON.stringify(round, null, 2) + '\n')
  writeFileSync(join(out, 'games.jsonl'), JSON.stringify(game) + '\n')
}

function after(k: Kept, told: string[]): void {
  save(k)
  publish(k)
  console.log(told.join('\n'))
  const g = k.state.game
  if (g.turn > k.cut || k.state.status !== 'active') console.log(`\nTHE TURNS ARE OVER: ${idsOf(k.state).map((p) => `${p} ${g.players[p].glory}`).join(', ')}`)
  else console.log(`\n${asked(seen(k), meOf(k))}`)
}

registerGame(gameDefinition)

if (command === 'new') {
  if (existsSync(file)) throw new Error('There is a game in this folder already.')
  mkdirSync(resolve(dir), { recursive: true })
  const seed = Number(o.seed ?? 1)
  const turns = Number(o.turns ?? 14)
  const own = { ...(o['age-1'] ? { totalHistory: true } : {}), ...(o['most-empires'] ? { maxEmpires: Number(o['most-empires']) } : {}) }
  const options = Object.keys(own).length ? own : undefined
  const state = newGame({ players: Number(o.players ?? 3), seed, playMode: 'hotseat', options: { ...NEW_ROOM_OPTIONS, ...options, endAfterTurn: turns } })
  const k: Kept = { round: { id: o.round ?? 'claude-vs-ai', title: o.title ?? 'Claude against the trained AI', created: new Date().toISOString(), ...(options ? { options } : {}) }, seed, seat: Number(o.seat ?? 1) - 1, turns, cut: Number(o.cut ?? 8), drawn: 0, curve: [], turn: 0, refused: [], reasons: {}, began: {}, state }
  after(k, others(k, numbersFrom(k)))
} else if (command === 'view') console.log(look(load(), rest))
else if (command === 'moves') {
  const k = load()
  for (const [at, told] of Object.entries(k.told ?? {})) {
    if (!rest[0] || k.state.actionHistory[Number(at)]?.turn === Number(rest[0])) console.log(`${at} ${told.join(' | ')}`)
  }
} else if (command === 'why') {
  const k = load()
  const at = Number(rest[0])
  const made = k.state.actionHistory[at].action as GameAction
  const start = newGame({ players: idsOf(k.state).length, seed: k.seed, playMode: 'hotseat', options: { ...NEW_ROOM_OPTIONS, ...k.round?.options, endAfterTurn: k.turns } })
  const before = replayActions(start, k.state.actionHistory.slice(0, at)) as GameState
  const thought = explain(before, made.playerId, made, k.seed)
  console.log(JSON.stringify(made))
  for (const c of thought.choices) {
    console.log(`\n${c.about}${c.empireId ? ` [${c.empireId}]` : ''}`)
    for (const x of c.options) console.log(`  ${x.chosen ? '>' : ' '} ${x.worth.toFixed(2)} ${x.text}`)
    if (c.because.length) console.log(`  because ${c.because.map((b) => `${b.part} ${b.glory.toFixed(2)}`).join(', ')}`)
  }
  for (const x of thought.said) console.log(x)
} else if (command === 'try') {
  const k = load()
  const random = testRandom(987654)
  for (const a of parse(k, rest[0])) {
    if (['RESOLVE_CONFLICT', 'DRAW_LEADER', 'DESTINY', 'COMMIT'].includes(a.type)) { console.log(`${a.type} is not tried: it would draw.`); break }
    k.state = play(k.state, a, random)
  }
  console.log(`Accepted.\n${tableText(seen(k), meOf(k)).split('\n').filter((_, i, all) => i === 0 || all.slice(0, i + 1).reverse().find((x) => /\[e?\w+\] p\d/.test(x))?.includes('(ME)')).join('\n')}\n${asked(seen(k), meOf(k))}`)
} else if (command === 'play') {
  if (!o.why && !o.plain) throw new Error('Say why, with --why.')
  const k = load()
  const random = numbersFrom(k)
  const told: string[] = []
  for (const a of parse(k, rest[0])) {
    const at = k.state.actionHistory.length
    k.state = play(k.state, a, random)
    if (o.why && !Object.values(k.reasons).slice(-1).includes(o.why)) k.reasons[at] = o.why
    ;(k.told ??= {})[at] = [`${meOf(k)} ${a.type}`, ...k.state.game.lastEvents]
    told.push(...said(k, meOf(k), a))
    // Another may answer first, say with a card; then on with the list.
    if (!pendingOf(k.state.game).includes(meOf(k))) told.push(...others(k, random))
  }
  after(k, [...told, ...others(k, random)])
} else if (command === 'publish') publish(load())
else console.log('new | view | try | play | publish: see the top of seat.ts')
