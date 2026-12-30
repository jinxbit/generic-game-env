// What the cards played in a battle did, in words, for the battle result and
// the combat log. From the record on the 'battle' event (engine/battleCards.ts);
// a battle fought before that record existed shows its cards from the
// chronicle, without what they changed.

import { cardById } from '../data/cards/index.ts'
import { CE_ID_BASE } from '../data/cards/ce/index.ts'
import { CE_EVENT_FAMILY_V12, CE_EVENT_FAMILY_V13 } from '../data/cards/ce/events.ts'
import { UNIT_TYPES } from '../data/units.ts'
import { CE_EVENT_EFFECTS_V12 } from '../engine/cardEventsReact.ts'
import type { BattleCard, ChronicleEvent, ConflictRound, PlayerId } from '../types.ts'

export interface BattleCardLine {
  cardId: number
  name: string
  player: PlayerId | null
  /** The side it was played on; null for the area or another card. */
  on: string | null
  /** When it was played ("before round 2"); null when not recorded. */
  when: string | null
  lines: string[]
  /** It changed something ('yes'), changed nothing ('no'), or that can't be told. */
  changed: 'yes' | 'no' | 'unknown'
}

interface BattleData {
  rounds?: ConflictRound[]
  sides?: { active: string; defender: string }
  cards?: BattleCard[]
}

const UNIT_CLASS: Record<string, string> = Object.fromEntries(UNIT_TYPES.map((t) => [t.id, t.cls]))
const BONUS_UNITS: Record<string, { cls: string; word: string }> = {
  cataphracts: { cls: 'cavalry', word: 'cavalry' },
  darkeningTheSun: { cls: 'missile', word: 'missile units' },
  crossingTheT: { cls: 'ship', word: 'ships' },
  trainedBands: { cls: 'infantry', word: 'infantry' },
}

/** Why a card in play changed nothing, for the effects whose use is recorded. */
const IDLE: Record<string, string> = {
  backbone: 'the bonus changed no round’s total',
  kamikaze: 'no units fought as kamikazes',
  outflank: 'no held-back units were sent round the flank',
  amphibiousTraining: 'no river, crossing or invasion defence counted',
  sappers: 'no city or fort defence counted',
  wrongHill: 'the terrain gave no defence to double',
  stoutWalls: 'no city or fort defence counted',
  totalerKrieg: 'no round was won by 1 or 2',
  secretValley: 'no mountain, forest or jungle defence counted',
  sauveQuiPeut: 'that side never retreated',
  austerlitz: 'no enemy units were named',
  reinforcements: 'no units came',
  treason: 'that side gained no unit',
}

/** Cards that end the battle at once, and what that did to both sides (their own line tells only who played what). */
const ENDS: Record<string, string> = {
  scorchedEarth: 'It ended the battle: each side lost half its units there, rounded up, and any city, fort or artefact there was destroyed.',
  treachery: 'It ended the battle: the other side had to retreat.',
}

const eventName = (cardId: number) => cardById(cardId).event.name

/** A card's chronicle line without its own name in front. */
function plain(text: string, name: string): string {
  const t = text.startsWith(name) ? text.slice(name.length).replace(/^[:!\s]+/, '') : text
  return t.charAt(0).toUpperCase() + t.slice(1)
}

function result(loser: ConflictRound['loser'], names: { active: string; defender: string }): string {
  return loser === 'active' ? `${names.defender} won the round` : loser === 'defender' ? `${names.active} won the round` : 'the round was a draw'
}

function roundLine(w: NonNullable<BattleCard['without']>[number], r: ConflictRound, names: { active: string; defender: string }): string | null {
  const totals = (['active', 'defender'] as const).filter((k) => r[k].total !== w[k]).map((k) => `${names[k]} total ${r[k].total} instead of ${w[k]}`)
  if (!totals.length && w.loser === r.loser) return null
  const outcome = w.loser === r.loser ? 'The round’s result was the same without it.' : `${result(r.loser, names)}; without the card ${w.loser === 'both' ? 'it would have been a draw' : `${w.loser === 'active' ? names.defender : names.active} would have won it`}.`
  return `Round ${r.round}: ${totals.length ? `${totals.join(', ')}. ` : ''}${totals.length ? outcome.charAt(0).toUpperCase() + outcome.slice(1) : outcome}`
}

function idleReason(p: BattleCard, rounds: ConflictRound[]): string {
  const bonus = p.effect ? BONUS_UNITS[p.effect] : undefined
  if (!bonus) return IDLE[p.effect ?? ''] ?? 'it changed nothing'
  const fought = rounds.some((r) => p.side && p.without?.some((w) => w.round === r.round) && r[p.side].units.some((u) => UNIT_CLASS[u] === bonus.cls))
  return fought ? 'the bonus changed no round’s total' : `no ${bonus.word} fought on that side`
}

/** Reserves Forward! can only follow a round; before `afterRound` was recorded that is certain for the first. */
const afterRound = (p: BattleCard) => p.afterRound || (p.effect === 'reservesForward' && p.round === 1)

/** The retreats and nukes that ended a battle, in order: the chronicle tells of them just before it. */
export function battleEndings(event: Pick<ChronicleEvent, 'seq' | 'areas'>, chronicle: readonly ChronicleEvent[]): ChronicleEvent[] {
  const out: ChronicleEvent[] = []
  for (let i = chronicle.findIndex((e) => e.seq === event.seq) - 1; i >= 0; i--) {
    const e = chronicle[i]
    if (!['retreat', 'nuke', 'leaderLost', 'eliteLost', 'event'].includes(e.kind)) break
    // Scorched Earth tells of a retreat even where nobody was left to make it.
    const { to, pursued, stranded } = (e.data ?? {}) as { to?: Record<string, number>; pursued?: number; stranded?: number }
    if (e.kind === 'retreat' && to && !Object.keys(to).length && !pursued && !stranded) continue
    if ((e.kind === 'retreat' || e.kind === 'nuke') && e.areas?.[0] === event.areas?.[0]) out.unshift(e)
  }
  return out
}

/** Every card played in a battle, in the order played. `chronicle` is only read for a battle with no record of its own. */
export function battleCardLines(event: Pick<ChronicleEvent, 'seq' | 'data'>, chronicle: readonly ChronicleEvent[]): BattleCardLine[] {
  const d = (event.data ?? {}) as BattleData
  const names = d.sides ?? { active: 'Attacker', defender: 'Defender' }
  if (!d.cards) return fromChronicle(event.seq, chronicle)
  const rounds = d.rounds ?? []
  return d.cards.map((p, i): BattleCardLine => {
    const name = eventName(p.cardId)
    const line = { cardId: p.cardId, name, player: p.player, on: p.side ? names[p.side] : null, when: p.onRetreat ? 'as a side retreated' : `${afterRound(p) ? 'after' : 'before'} round ${p.round}` }
    if (p.answers !== undefined) {
      const what = eventName(p.answers)
      if (p.cancelled) return { ...line, lines: ['No effect: it was cancelled.'], changed: 'no' }
      return { ...line, lines: [p.changes ? `Changed ${what}.` : `Cancelled ${what}.`], changed: 'yes' }
    }
    if (p.cancelled) {
      const by = d.cards!.slice(i + 1).find((x) => x.answers === p.cardId && !x.changes && !x.cancelled)
      return { ...line, lines: [`No effect: cancelled${by ? ` by ${eventName(by.cardId)}` : ''}.`], changed: 'no' }
    }
    const lines = p.text ? [plain(p.text, name)] : []
    const turned = (p.without ?? []).flatMap((w) => {
      const r = rounds.find((x) => x.round === w.round)
      return (r && roundLine(w, r, names)) ?? []
    })
    const ended = ENDS[p.effect ?? '']
    lines.push(...(ended ? [ended] : []), ...(p.did ?? []), ...turned)
    if (ended || p.did?.length || turned.length) return { ...line, lines, changed: 'yes' }
    const measured = p.effect !== undefined && (p.effect in IDLE || p.effect in BONUS_UNITS)
    if (!measured) return { ...line, lines: lines.length ? lines : ['No effect in this version.'], changed: lines.length ? 'unknown' : 'no' }
    const unused = p.effect! in BONUS_UNITS || p.effect === 'backbone' ? !p.without?.length : false
    return { ...line, lines: [...lines, `No effect: ${unused ? 'no round was fought after it' : idleReason(p, rounds)}.`], changed: 'no' }
  })
}

/** Whether a card's event can be played in a battle (or cancels one that is). */
function battleEvent(cardId: number): boolean {
  const family = CE_EVENT_FAMILY_V12[cardId - CE_ID_BASE] ?? CE_EVENT_FAMILY_V13[cardId - CE_ID_BASE]
  return Boolean(family && CE_EVENT_EFFECTS_V12[family]?.at.some((m) => m === 'conflict' || m === 'retreat'))
}

/** The cards of a battle fought before they were recorded: the event lines just before it in the chronicle. */
function fromChronicle(seq: number, chronicle: readonly ChronicleEvent[]): BattleCardLine[] {
  const end = chronicle.findIndex((e) => e.seq === seq)
  const out: BattleCardLine[] = []
  let text: string | null = null
  for (let i = end - 1; i >= 0; i--) {
    const e = chronicle[i]
    if (e.kind === 'retreat' || e.kind === 'eliteLost') continue
    if (e.kind !== 'event') break
    const data = (e.data ?? {}) as { cardId?: number; cancels?: number; changes?: number }
    if (data.cardId === undefined) {
      text = e.text
      continue
    }
    const played = data.cancels ?? data.changes ?? data.cardId
    if (battleEvent(played)) {
      const name = eventName(data.cardId)
      const cancelled = out.some((x) => x.lines[0] === `Cancelled ${name}.`)
      const did = data.cancels !== undefined ? `Cancelled ${eventName(data.cancels)}.` : data.changes !== undefined ? `Changed ${eventName(data.changes)}.` : cancelled ? 'No effect: cancelled.' : null
      out.unshift({ cardId: data.cardId, name, player: e.players?.[0] ?? null, on: null, when: null, lines: did ? [did] : [...(text ? [plain(text, name)] : []), 'What it changed was not recorded for this battle.'], changed: cancelled ? 'no' : did ? 'yes' : 'unknown' })
    }
    if (data.cancels === undefined && data.changes === undefined) text = null
  }
  return out
}
