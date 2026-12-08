// The battle sheet: a battle as the annals may tell it, with nothing of the
// game left in it (Lior, 8 Dec 2026). The full battle record
// (chronicleFeed.ts renderBattle) carries card values, counters, front and
// support strengths, rounds and "lost 0 of 3"; read literally, it gave annals
// like "neither side had any notable luck", "each round a day", "the Minoans
// lost no one" and the same round thousands everywhere. The sheet the annals
// brief sends instead is written by the engine:
//
// - forces in proportion and kind, never counts ("about four for every
//   three, more lightly armed");
// - the fighting as bouts, its time scale left to the annals (an afternoon,
//   a week's siege, a season);
// - each side's commitment in words (everything, most, a part);
// - a card only when it was well off the middle, as a CIRCUMSTANCE outside
//   the commander's control (weather, ground, a tactical or strategic
//   surprise, supply, news), picked by the engine from a menu for that
//   value, seeded by the game and the battle, so it varies from battle to
//   battle and doesn't follow the writer's habits; an ordinary card sends
//   nothing, and the annals never speak of luck;
// - losses in words, never none: a side that lost no force still paid.
//
// Narrative only: nothing here touches the rules, and the seed is the game id
// and the battle's event number, so a replay gives the same sheet.

import type { BattleRecord, BattleRoundSide, BattleSide, FeedNames } from './chronicleFeed.ts'

/** FNV-1a: a string to 32 bits (the circumstance pick's seed). */
function hash(text: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

/** How far a card stood from the middle of the deck: what the sheet says about it. */
export type CardBand = 'disaster' | 'setback' | 'ordinary' | 'advantage' | 'windfall'

export function cardBand(s: BattleRoundSide, deck?: BattleRecord['deck']): CardBand {
  if (deck && deck.max > deck.min) {
    if (s.card <= deck.min) return 'disaster'
    if (s.card >= deck.max) return 'windfall'
  }
  const p = s.cardBetterThan
  if (p === undefined) return 'ordinary'
  return p < 20 ? 'setback' : p >= 80 ? 'advantage' : 'ordinary'
}

/** Circumstances outside a commander's control, by band: weather, ground, tactical and strategic surprise, supply, news. */
export const CIRCUMSTANCES: Record<Exclude<CardBand, 'ordinary'>, string[]> = {
  disaster: [
    'fever broke out in their camp on the eve of the fighting',
    'a river in flood cut their army in two',
    'their guides led them onto broken ground where they could not form',
    'their supply train was lost and the men fought hungry',
    'they were surprised on the march, before they could deploy',
    'a contingent they counted on never arrived',
    'a false report sent part of their force the wrong way',
    'a storm scattered their ships or wrecked their camp',
    'a quarrel among their commanders left them without one plan',
    'rains turned the field to mud under their feet',
  ],
  setback: [
    'rain slowed their approach',
    'a contingent arrived late',
    'their scouts misjudged the enemy’s position',
    'the wind was against them',
    'they arrived tired from a forced march',
    'a ford was deeper than they had been told',
    'word of their plans reached the enemy',
  ],
  advantage: [
    'their scouts found the enemy first',
    'they arrived fresh and well supplied',
    'the wind was at their backs',
    'a local guide showed them a better road',
    'they learned the enemy’s plans in time',
    'the weather favoured the way they fought',
  ],
  windfall: [
    'fog hid a column sent round the enemy’s flank',
    'a defector showed them the enemy’s weak point',
    'they caught the enemy unready at dawn',
    'a storm fell on the enemy’s camp or ships',
    'they took the high ground before the enemy could',
    'allies no one expected joined them on the day',
    'the enemy’s commander fell early and their line lost heart',
  ],
}

/** The circumstance for one side in one bout, or null for an ordinary card. Deterministic in (seed, battle, bout, side). */
export function circumstance(seed: string, b: BattleRecord, round: number, side: 'active' | 'defender'): string | null {
  const s = b.rounds.find((r) => r.round === round)?.[side]
  if (!s) return null
  const band = cardBand(s, b.deck)
  if (band === 'ordinary') return null
  const menu = CIRCUMSTANCES[band]
  return menu[hash(`${seed}:${b.event}:${round}:${side}`) % menu.length]
}

/** Two sizes as a proportion a chronicle would give. */
export function proportion(x: number, y: number): string {
  if (!x || !y) return x ? 'faced almost no one' : 'had almost no one'
  const r = x / y
  if (r >= 0.85 && r <= 1.18) return 'about as many men as their enemy'
  const ratios: [number, string][] = [
    [4 / 3, 'about four for every three of the enemy'],
    [3 / 2, 'about three for every two of the enemy'],
    [2, 'about twice as many as the enemy'],
    [3, 'about three times as many as the enemy'],
    [5, 'several times as many as the enemy'],
  ]
  if (r > 1) return (ratios.find(([v]) => r <= v * 1.12) ?? [0, 'many times as many as the enemy'])[1]
  const inv = y / x
  const fewer: [number, string][] = [
    [4 / 3, 'about three for every four of the enemy'],
    [3 / 2, 'about two for every three of the enemy'],
    [2, 'about half as many as the enemy'],
    [3, 'about a third as many as the enemy'],
    [5, 'a fraction of the enemy’s numbers'],
  ]
  return (fewer.find(([v]) => inv <= v * 1.12) ?? [0, 'a handful against a host'])[1]
}

/** Losses in words, never none. */
export function lossWord(side: BattleSide, wonTheField: boolean): string {
  const total = side.army?.length ?? Object.values(side.forces).reduce((t, n) => t + n, 0)
  const f = total ? side.lost / total : 0
  if (!side.lost) return wonTheField ? 'light losses: dead and wounded, but no part of the army broken' : 'real losses, though the army held together'
  if (f >= 1) return 'the whole army destroyed or scattered'
  if (f >= 0.67) return 'most of the army lost'
  if (f >= 0.34) return 'heavy losses, about half the army'
  return 'significant losses, a part of the army broken'
}

/** How much of what it had in the field a side put into a bout. */
function commitment(s: BattleRoundSide): string {
  const could = s.units.length + (s.reserve?.length ?? 0)
  if (!could) return ''
  const f = s.units.length / could
  return f >= 1 ? 'committed everything they had there' : f >= 0.6 ? 'committed most of their strength' : f >= 0.3 ? 'committed a part and kept the rest back' : 'committed only a small part'
}

/** What the winner of a bout could not have done without, in words. */
const DECIDED: Record<string, string> = {
  cards: 'the circumstances of the day',
  terrain: 'the ground',
  fort: 'the fortifications',
  city: 'the city’s walls',
  'river or crossing': 'the river',
  invasion: 'the disorder of a landing from the sea',
  age: 'better arms and training',
  elites: 'veteran guards',
  'conflict disorder': 'an enemy already spent',
}

/**
 * One battle as the annals' sheet: Markdown list lines, no game words or
 * numbers. `seed` is the game id (the circumstance picks).
 */
export function renderBattleSheet(b: BattleRecord, names: FeedNames, seed: string): string[] {
  const out: string[] = []
  const attacker = names.empire(b.active.empire)
  const defender = names.empire(b.defender.empire)
  const sideName = (k: 'active' | 'defender') => (k === 'active' ? attacker : defender)
  const kinds = (s: BattleSide) => {
    const types = s.army?.length ? [...new Set(s.army.map((u) => u.type))] : Object.keys(s.forces)
    return types.map((t) => names.unit(t)).join(', ') || 'no one'
  }
  const leaders = (s: BattleSide) => (s.leaderDetail?.length ? `, led by ${s.leaderDetail.map((l) => `${l.name} [${l.id}]`).join(', ')}` : '')
  const where = [b.terrain, b.city ? 'a city' : '', b.fort ? 'a fortified place' : ''].filter(Boolean).join(', ')
  out.push(`- Battle at ${names.area(b.area)}${where ? ` (${where})` : ''} (event #${b.event})`)
  const count = (s: BattleSide) => s.army?.length ?? Object.values(s.forces).reduce((t, n) => t + n, 0)
  const quality = (s: BattleSide) => (s.army?.length ? s.army.reduce((t, u) => t + u.front + u.support, 0) / s.army.length : 0)
  const [qa, qd] = [quality(b.active), quality(b.defender)]
  const arms = (mine: number, theirs: number) => (!mine || !theirs || Math.abs(mine - theirs) / Math.max(mine, theirs) < 0.15 ? 'about as well armed' : mine > theirs ? 'better armed and trained' : 'more lightly armed')
  out.push(`  - The ${attacker} attacked with ${kinds(b.active)}${leaders(b.active)}: ${proportion(count(b.active), count(b.defender))}, ${arms(qa, qd)}.`)
  out.push(`  - The ${defender} stood against them with ${kinds(b.defender)}${leaders(b.defender)}: ${arms(qd, qa)}.`)
  const cx = b.context
  if (cx) {
    const shareWords = ([here, all]: [number, number]) => (!all ? '' : here >= all ? 'everything it had' : here / all >= 0.75 ? 'nearly all its strength' : here / all >= 0.4 ? 'a large part of its strength' : here / all >= 0.15 ? 'a detachment' : 'a small part of its forces')
    const parts = [shareWords(cx.share.active) && `the ${attacker} brought ${shareWords(cx.share.active)}`, shareWords(cx.share.defender) && `the ${defender} had ${shareWords(cx.share.defender)} here`].filter(Boolean)
    if (parts.length) out.push(`  - What was at stake: ${parts.join('; ')}.`)
  }
  const bouts = b.rounds.length
  out.push(`  - The fighting came in ${bouts === 1 ? 'one clash' : `${bouts} bouts`}. How long it took (an afternoon, days, a siege of weeks, a season's campaign) is yours to judge from the place and the forces; a bout is not a day.`)
  for (const rd of b.rounds) {
    const lines: string[] = []
    for (const k of ['active', 'defender'] as const) {
      const s = rd[k]
      const c = commitment(s)
      const circ = circumstance(seed, b, rd.round, k)
      const bits = [c, circ ? `and ${circ}` : ''].filter(Boolean).join(' ')
      if (bits) lines.push(`the ${sideName(k)} ${bits}`)
      if (rd[k === 'active' ? 'defender' : 'active'].opponentConflictDisorder) lines.push(`the ${sideName(k)} had spent themselves and rallied for another effort`)
    }
    const winner = rd.loser === 'active' ? defender : rd.loser === 'defender' ? attacker : null
    const margin = rd.margin === 0 ? '' : rd.margin <= 2 ? 'narrowly' : rd.margin <= 6 ? 'clearly' : 'overwhelmingly'
    const result = rd.loser === 'none' ? 'neither side gave way' : rd.loser === 'both' ? 'both lines broke' : `the ${winner} prevailed ${margin}`
    const decided = rd.decidedBy?.filter((x) => DECIDED[x]).map((x) => DECIDED[x]) ?? []
    const told = `${lines.length ? `${lines.join('; ')}; ` : ''}${result}${decided.length ? `, thanks to ${decided.join(' and ')}` : ''}.`
    out.push(`  - ${bouts > 1 ? `Bout ${rd.round}: ` : ''}${told[0].toUpperCase()}${told.slice(1)}`)
  }
  const won = (k: 'active' | 'defender') => b.winner === k
  out.push(`  - Losses: the ${attacker}, ${lossWord(b.active, won('active'))}; the ${defender}, ${lossWord(b.defender, won('defender'))}. ${b.winner === null ? 'Neither army survived.' : `The ${sideName(b.winner)} held the field.`}`)
  for (const a of b.aftermath ?? []) out.push(`  - Then (#${a.event}): ${a.text.replace(/\s*\(losses \d+ and \d+\)/, '')}`)
  return out
}
