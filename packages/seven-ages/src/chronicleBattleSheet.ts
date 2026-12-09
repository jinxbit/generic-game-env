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
// - the struggle as ONE ARC (Lior, 8 Dec 2026: step-by-step commitments
//   showed the game through): its phases in order, how each side spent its
//   strength over the whole of it, what decided it; its time scale left to
//   the annals;
// - a card only when it was well off the middle, as "something outside their
//   control went ... their way": the narrator chooses what it was, fitted to
//   the lens, the people and the place, never luck and never a cause from a
//   shared menu (a fixed menu would repeat across games);
// - losses in words, never none: a side that lost no force still paid.
//
// Narrative only: nothing here touches the rules.

import type { BattleRecord, BattleRoundSide, BattleSide, FeedNames } from './chronicleFeed.ts'
import { EDGES, OUTSIDE_DOMAINS, OUTSIDE_FORMS } from './data/chronicleTerms.ts'
import { weightedPick } from './chronicleReadings.ts'
import { ARC, ARMS, CONTEST_BALANCE, DECIDED_BY, LOSSES, MATCHUPS, OUTSIDE_CONTROL } from './data/chronicleTerms.ts'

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
export function renderBattleSheet(b: BattleRecord, names: FeedNames, lens = 'war', aftermath = true, seed = ''): string[] {
  const out: string[] = []
  const attacker = names.empire(b.active.empire)
  const defender = names.empire(b.defender.empire)
  const sideName = (k: 'active' | 'defender') => (k === 'active' ? attacker : defender)
  const leaders = (s: BattleSide) => (s.leaderDetail?.length ? `, led by ${s.leaderDetail.map((l) => `${l.name} [${l.id}]`).join(', ')}` : '')
  const where = [b.terrain, b.city ? 'a city' : '', b.fort ? 'a fortified place' : ''].filter(Boolean).join(', ')
  out.push(`- Contest at ${names.area(b.area)}${where ? ` (${where})` : ''} (event #${b.event}), lens: ${lens}`)
  const quality = (s: BattleSide) => (s.army?.length ? s.army.reduce((t, u) => t + u.front + u.support, 0) / s.army.length : 0)
  const [qa, qd] = [quality(b.active), quality(b.defender)]
  const arms = (mine: number, theirs: number, k: 'active' | 'defender') => {
    if (!mine || !theirs || Math.abs(mine - theirs) / Math.max(mine, theirs) < 0.15) return ARMS.even
    if (mine < theirs) return ARMS.lighter
    // What the edge was, rolled: "better armed" alone never reached the annals.
    const edge = seed ? weightedPick(EDGES.map((d) => ({ item: d.id, weight: d.weight })), `${seed}:edge:${b.event}:${k}`) : null
    return `${mine > theirs * 1.5 ? ARMS.far : ARMS.better}${edge ? ` (the edge lay in ${edge})` : ''}`
  }
  const bal = (s: BattleSide) => (balanceOf(s) ? `, ${balanceOf(s)}` : '')
  out.push(`  - The ${attacker} pressed${leaders(b.active)}: ${proportion(countOf(b.active), countOf(b.defender))}, ${arms(qa, qd, 'active')}${bal(b.active)}.`)
  out.push(`  - The ${defender} held${leaders(b.defender)}: ${arms(qd, qa, 'defender')}${bal(b.defender)}.`)
  const cx = b.context
  if (cx) {
    const shareWords = ([here, all]: [number, number]) => (!all ? '' : here >= all ? 'everything they had' : here / all >= 0.75 ? 'nearly all their strength' : here / all >= 0.4 ? 'a large part of their strength' : here / all >= 0.15 ? 'a detachment' : 'a small part of their strength')
    const parts = [shareWords(cx.share.active) && `the ${attacker} brought ${shareWords(cx.share.active)}`, shareWords(cx.share.defender) && `the ${defender} had ${shareWords(cx.share.defender)} here`].filter(Boolean)
    if (parts.length) out.push(`  - What was at stake: ${parts.join('; ')}.`)
  }
  const matchups = new Set<string>()
  for (const rd of b.rounds) for (const k of ['active', 'defender'] as const) for (const n of rd[k].notes ?? []) for (const [re, q] of MATCHUPS) if (re.test(n)) matchups.add(q)
  if (matchups.size) out.push(`  - Matched against each other: ${[...matchups].join('; ')}.`)
  // The whole contest as one arc (Lior, 8 Dec 2026): its phases in order, how each side spent its strength over all of it, once what lay outside its control, and what decided it, never bout by bout.
  const phase = (rd: BattleRecord['rounds'][number]) =>
    (rd.loser === 'active' ? ARC.attackerThrownBack : rd.loser === 'defender' ? ARC.defenderGaveWay : rd.loser === 'both' ? ARC.bothBroke : ARC.neither).replace('{a}', attacker).replace('{d}', defender)
  const phases = b.rounds.map(phase)
  const arc = phases.length === 1 ? `${ARC.oneClash} ${phases[0]}` : phases.map((x, i) => `${i === 0 ? ARC.first : i === phases.length - 1 ? ARC.last : ARC.then} ${x}`).join(', ')
  const last = b.rounds.at(-1)
  const ending = !last ? '' : last.margin === 0 ? ARC.ending.tie : last.margin <= 2 ? ARC.ending.narrow : last.margin <= 6 ? ARC.ending.clear : ARC.ending.rout
  out.push(`  - How it went, as one arc: ${arc}${ending ? `, ${ending}` : ''}. How long it took is yours to judge from the lens, the place and the forces.`)
  const spent = (k: 'active' | 'defender') => {
    const all = b.rounds.map((rd) => rd[k].units.length > 0 && !(rd[k].reserve?.length))
    if (all.every(Boolean)) return ARC.spent.allAlong
    if (all.some(Boolean)) return all[0] ? ARC.spent.some : ARC.spent.late
    return b.rounds.length > 1 ? ARC.spent.never : ARC.spent.some
  }
  const BAND_ORDER: Exclude<CardBand, 'ordinary'>[] = ['disaster', 'windfall', 'setback', 'advantage']
  const outside = (k: 'active' | 'defender') => {
    const bands = b.rounds.map((rd) => cardBand(rd[k], b.deck)).filter((x) => x !== 'ordinary')
    const band = BAND_ORDER.find((x) => (bands as CardBand[]).includes(x))
    return band ? OUTSIDE_CONTROL[band] : ''
  }
  let firstDomain = ''
  for (const k of ['active', 'defender'] as const) {
    let o = outside(k)
    if (o && seed) {
      const domain = weightedPick(OUTSIDE_DOMAINS.filter((d) => d.id !== firstDomain).map((d) => ({ item: d.id, weight: d.weight })), `${seed}:outside:${b.event}:${k}`)
      if (domain) {
        firstDomain = domain
        const form = weightedPick(OUTSIDE_FORMS.map((f) => ({ item: f.id, weight: f.weight })), `${seed}:form:${b.event}:${k}`)
        o = `${o}, and it lay in ${domain}${form ? `, as ${form}` : ''}`
      }
    }
    out.push(`  - The ${sideName(k)} ${spent(k)}${o ? `; ${o}` : ''}.`)
  }
  // A side that had thrown in everything and began again (conflict disorder): its opponent carries the marker bonus, so the spent side is the other one.
  const rallied = new Set(b.rounds.flatMap((rd) => [rd.active.opponentConflictDisorder ? 'defender' : null, rd.defender.opponentConflictDisorder ? 'active' : null]).filter((x): x is 'active' | 'defender' => !!x))
  for (const k of rallied) out.push(`  - The ${sideName(k)} spent themselves and rallied for another effort before the end.`)
  const decided = [...new Set(b.rounds.flatMap((rd) => rd.decidedBy ?? []).filter((x) => DECIDED_BY[x]).map((x) => DECIDED_BY[x]))]
  if (decided.length) out.push(`  - What decided it: ${decided.join(' and ')}.`)
  const won = (k: 'active' | 'defender') => b.winner === k
  out.push(`  - Losses: the ${attacker}, ${lossWord(b.active, won('active'))}; the ${defender}, ${lossWord(b.defender, won('defender'))}. ${b.winner === null ? 'Neither side came out of it whole.' : `The ${sideName(b.winner)} came out on top.`}`)
  if (aftermath) for (const a of b.aftermath ?? []) out.push(`  - Then (#${a.event}): ${a.text.replace(/\s*\(losses \d+ and \d+\)/, '')}`)
  return out
}
