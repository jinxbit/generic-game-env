// The battle sheet: a contest as the annals may tell it, with nothing of the
// game left in it (Lior, 8 Dec 2026, and his "what to build" notes). The full
// battle record (chronicleFeed.ts renderBattle) carries card values, unit
// names, front and support strengths, rounds and "lost 0 of 3"; read
// literally, it gave annals like "neither side had any notable luck", "each
// round a day", "the Minoans lost no one", spearmen in every age and the same
// round thousands everywhere. The sheet the annals brief sends instead is
// written by the engine, every word from data/chronicleTerms.ts:
//
// - the LENS: what kind of happening the contest was (war, trade or debt,
//   faith, a marriage, succession, ...), rolled per pair of empires per turn
//   (chronicleReadings.ts lensesOf); front and support are roles the lens
//   gives meaning to, never weapons, and no unit is ever named;
// - forces as qualities: in proportion, by effective strength per force
//   (better armed / more lightly armed), the balance of front and support,
//   how much of each side's strength was there, matchups as qualities;
// - the struggle as bouts, its time scale left to the annals;
// - each side's commitment in words (everything, most, a part);
// - a card only when it was well off the middle, as "something outside their
//   control went ... their way": the narrator chooses what it was, fitted to
//   the lens, the people and the place, never luck and never a cause from a
//   shared menu (a fixed menu would repeat across games);
// - losses in words, never none: a side that lost no force still paid.
//
// Narrative only: nothing here touches the rules.

import type { BattleRecord, BattleRoundSide, BattleSide, FeedNames } from './chronicleFeed.ts'
import { ARMS, BOUT_COMMITMENT, CONTEST_BALANCE, DECIDED_BY, LOSSES, MATCHUPS, OUTSIDE_CONTROL } from './data/chronicleTerms.ts'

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

/** What lay outside one side's control in one bout, or null for an ordinary card. */
export function outsideControl(b: BattleRecord, round: number, side: 'active' | 'defender'): string | null {
  const s = b.rounds.find((r) => r.round === round)?.[side]
  if (!s) return null
  const band = cardBand(s, b.deck)
  return band === 'ordinary' ? null : OUTSIDE_CONTROL[band]
}

/** Two sizes as a proportion a chronicle would give. */
export function proportion(x: number, y: number): string {
  if (!x || !y) return x ? 'faced almost no one' : 'had almost no one'
  const r = x / y
  if (r >= 0.85 && r <= 1.18) return 'about as strong as the other side'
  const ratios: [number, string][] = [
    [4 / 3, 'about four for every three of the other side'],
    [3 / 2, 'about three for every two of the other side'],
    [2, 'about twice the other side'],
    [3, 'about three times the other side'],
    [5, 'several times the other side'],
  ]
  if (r > 1) return (ratios.find(([v]) => r <= v * 1.12) ?? [0, 'many times the other side'])[1]
  const inv = y / x
  const fewer: [number, string][] = [
    [4 / 3, 'about three for every four of the other side'],
    [3 / 2, 'about two for every three of the other side'],
    [2, 'about half the other side'],
    [3, 'about a third of the other side'],
    [5, 'a fraction of the other side'],
  ]
  return (fewer.find(([v]) => inv <= v * 1.12) ?? [0, 'a handful against a host'])[1]
}

const countOf = (s: BattleSide) => s.army?.length ?? Object.values(s.forces).reduce((t, n) => t + n, 0)

/** Losses in words, never none. */
export function lossWord(side: BattleSide, wonTheField: boolean): string {
  const total = countOf(side)
  const f = total ? side.lost / total : 0
  if (!side.lost) return wonTheField ? LOSSES.lightWon : LOSSES.lightLost
  if (f >= 1) return LOSSES.all
  if (f >= 0.67) return LOSSES.most
  if (f >= 0.34) return LOSSES.heavy
  return LOSSES.significant
}

/** How much of what it had there a side put into a bout. */
function commitment(s: BattleRoundSide): string {
  const could = s.units.length + (s.reserve?.length ?? 0)
  if (!could) return ''
  const f = s.units.length / could
  return f >= 1 ? BOUT_COMMITMENT.all : f >= 0.6 ? BOUT_COMMITMENT.most : f >= 0.3 ? BOUT_COMMITMENT.part : BOUT_COMMITMENT.small
}

/** Front and support of a side's forces, as a role balance. */
function balanceOf(s: BattleSide): string {
  const front = s.army?.reduce((t, u) => t + u.front, 0) ?? 0
  const support = s.army?.reduce((t, u) => t + u.support, 0) ?? 0
  if (!front && !support) return ''
  const f = front / (front + support)
  return f >= 0.75 ? CONTEST_BALANCE.front : f <= 0.4 ? CONTEST_BALANCE.support : CONTEST_BALANCE.whole
}

/**
 * One contest as the annals' sheet: Markdown list lines, no game words, unit
 * names or numbers. `lens` is the kind of happening rolled for this pair this
 * turn (chronicleReadings.ts lensesOf); without one, it is war.
 */
export function renderBattleSheet(b: BattleRecord, names: FeedNames, lens = 'war'): string[] {
  const out: string[] = []
  const attacker = names.empire(b.active.empire)
  const defender = names.empire(b.defender.empire)
  const sideName = (k: 'active' | 'defender') => (k === 'active' ? attacker : defender)
  const leaders = (s: BattleSide) => (s.leaderDetail?.length ? `, led by ${s.leaderDetail.map((l) => `${l.name} [${l.id}]`).join(', ')}` : '')
  const where = [b.terrain, b.city ? 'a city' : '', b.fort ? 'a fortified place' : ''].filter(Boolean).join(', ')
  out.push(`- Contest at ${names.area(b.area)}${where ? ` (${where})` : ''} (event #${b.event}), lens: ${lens}`)
  out.push(`  - What kind of happening: ${lens}. Front and support are what ${lens} makes of them (the side that pressed and the side that held, or paid, preached, argued, married, fled); tell it as ${lens}${lens === 'war' ? '' : ', with fighting only if the lens calls for it'}.`)
  const quality = (s: BattleSide) => (s.army?.length ? s.army.reduce((t, u) => t + u.front + u.support, 0) / s.army.length : 0)
  const [qa, qd] = [quality(b.active), quality(b.defender)]
  const arms = (mine: number, theirs: number) => (!mine || !theirs || Math.abs(mine - theirs) / Math.max(mine, theirs) < 0.15 ? ARMS.even : mine > theirs ? ARMS.better : ARMS.lighter)
  const bal = (s: BattleSide) => (balanceOf(s) ? `, ${balanceOf(s)}` : '')
  out.push(`  - The ${attacker} pressed${leaders(b.active)}: ${proportion(countOf(b.active), countOf(b.defender))}, ${arms(qa, qd)}${bal(b.active)}.`)
  out.push(`  - The ${defender} held${leaders(b.defender)}: ${arms(qd, qa)}${bal(b.defender)}.`)
  const cx = b.context
  if (cx) {
    const shareWords = ([here, all]: [number, number]) => (!all ? '' : here >= all ? 'everything it had' : here / all >= 0.75 ? 'nearly all its strength' : here / all >= 0.4 ? 'a large part of its strength' : here / all >= 0.15 ? 'a detachment' : 'a small part of its strength')
    const parts = [shareWords(cx.share.active) && `the ${attacker} brought ${shareWords(cx.share.active)}`, shareWords(cx.share.defender) && `the ${defender} had ${shareWords(cx.share.defender)} here`].filter(Boolean)
    if (parts.length) out.push(`  - What was at stake: ${parts.join('; ')}.`)
  }
  const matchups = new Set<string>()
  for (const rd of b.rounds) for (const k of ['active', 'defender'] as const) for (const n of rd[k].notes ?? []) for (const [re, q] of MATCHUPS) if (re.test(n)) matchups.add(q)
  if (matchups.size) out.push(`  - Matched against each other: ${[...matchups].join('; ')}.`)
  const bouts = b.rounds.length
  out.push(`  - It came in ${bouts === 1 ? 'one clash' : `${bouts} bouts`}. How long it took is yours to judge from the lens, the place and the forces; a bout is no fixed length of time.`)
  for (const rd of b.rounds) {
    const lines: string[] = []
    for (const k of ['active', 'defender'] as const) {
      const c = commitment(rd[k])
      const oc = outsideControl(b, rd.round, k)
      const bits = [c, oc ? `and ${oc}` : ''].filter(Boolean).join(' ')
      if (bits) lines.push(`the ${sideName(k)} ${bits}`)
      if (rd[k === 'active' ? 'defender' : 'active'].opponentConflictDisorder) lines.push(`the ${sideName(k)} had spent themselves and rallied for another effort`)
    }
    const winner = rd.loser === 'active' ? defender : rd.loser === 'defender' ? attacker : null
    const margin = rd.margin === 0 ? '' : rd.margin <= 2 ? 'narrowly' : rd.margin <= 6 ? 'clearly' : 'overwhelmingly'
    const result = rd.loser === 'none' ? 'neither side gave way' : rd.loser === 'both' ? 'both sides broke' : `the ${winner} prevailed ${margin}`
    const decided = rd.decidedBy?.filter((x) => DECIDED_BY[x]).map((x) => DECIDED_BY[x]) ?? []
    const told = `${lines.length ? `${lines.join('; ')}; ` : ''}${result}${decided.length ? `, thanks to ${decided.join(' and ')}` : ''}.`
    out.push(`  - ${bouts > 1 ? `Bout ${rd.round}: ` : ''}${told[0].toUpperCase()}${told.slice(1)}`)
  }
  const won = (k: 'active' | 'defender') => b.winner === k
  out.push(`  - Losses: the ${attacker}, ${lossWord(b.active, won('active'))}; the ${defender}, ${lossWord(b.defender, won('defender'))}. ${b.winner === null ? 'Neither side came out of it whole.' : `The ${sideName(b.winner)} came out on top.`}`)
  for (const a of b.aftermath ?? []) out.push(`  - Then (#${a.event}): ${a.text.replace(/\s*\(losses \d+ and \d+\)/, '')}`)
  return out
}
