// "Turn by turn" and "Standings now": the brief's digest of what the record
// says about each empire, for the chronicler's standing story prompts
// (chronicleGuide.ts): which action each empire chose and how often it chose
// it before, how far it progressed, how every empire placed in each harvest
// category (non-scorers too), which areas fell into disorder and why, who met
// whom for the first time, and, as the game stands, glory, treasuries,
// levels, who can reach whom, and how long each empire has gone without a
// scene of its own.
//
// Everything comes from the narrative feed (chronicleFeed.ts: the diffs, the
// chronicle events each record produced, and the `reach` snapshot on each
// turn's first record) and the state; taken-back records are left out.
// Deterministic Markdown. Pure — no React, no I/O.

import type { FeedRecord, NarrativeFeed, Reach } from './chronicleFeed.ts'
import { reachOf } from './chronicleFeed.ts'
import { ageOf } from './data/progress.ts'
import type { HarvestContest, HarvestLine } from './engine/harvest.ts'
import { ACTION_LABEL } from './engine/turn.ts'
import type { GameState } from './rules.ts'
import type { ActionKind, ChronicleEntry, ChronicleEvent } from './types.ts'

/** What Range and borders allow, for the reach lines (05.002; trade 09, adoption 08.031). */
export const REACH_EXPLAINED = 'An empire’s **Range** (05.002) is how many areas it can count out from its own lands (its age, plus some artefacts and leaders). Within it, an empire can trade with another player’s empire, adopt a religion or government that empire holds, and aim “Take that!” events at it. **Bordering** empires’ lands touch: they can march on each other directly. Two empires in reach that neither trade nor fight are a story too. Range binds only what states do: people, goods, rumours and ideas travel beyond it, more garbled the further they go.'

const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)
const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : n % 10 === 1 ? 'st' : n % 10 === 2 ? 'nd' : n % 10 === 3 ? 'rd' : 'th'}`
const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`)

function pairs(reach: Reach): Set<string> {
  const out = new Set<string>()
  for (const m of [reach.inRange, reach.borders]) for (const [a, bs] of Object.entries(m)) for (const b of bs) out.add(pairKey(a, b))
  return out
}

interface Names {
  empire: (id: string) => string
  area: (id: string) => string
}

function namesOf(state: GameState, feed: NarrativeFeed): Names {
  const areas = new Map(state.game.map.areas.map((a) => [a.id, a.name]))
  return {
    empire: (id) => (id === 'kingdom' ? 'a neutral kingdom' : `the ${feed.empireNames[id] ?? state.game.empires[id]?.name ?? id}`),
    area: (id) => areas.get(id) ?? id,
  }
}

/** The empires whose own scene a chapter has: each segment's first `empire:` tag is its perspective. */
export function perspectivesOf(chapter: Pick<ChronicleEntry, 'segments'>): Set<string> {
  const out = new Set<string>()
  for (const s of chapter.segments ?? []) {
    const first = s.entities.find((id) => id.startsWith('empire:'))
    if (first) out.add(first.slice('empire:'.length))
  }
  return out
}

/**
 * The "Turn by turn" section for `since` (the records the next chapter
 * covers), with the whole feed for what came before (action streaks, first
 * contacts). Empty when nothing effective was played.
 */
export function turnByTurn(state: GameState, feed: NarrativeFeed, since: FeedRecord[]): string[] {
  const names = namesOf(state, feed)
  const bySeq = new Map<number, ChronicleEvent>(state.game.chronicle.map((e) => [e.seq, e]))
  const effective = feed.records.filter((r) => !r.takenBack)
  const sinceSet = new Set(since.filter((r) => !r.takenBack).map((r) => r.i))
  const turns = [...new Set(effective.filter((r) => sinceSet.has(r.i)).map((r) => r.turn))].sort((a, b) => a - b)
  if (!turns.length) return []

  // Actions per turn and empire, over the whole game (for streaks).
  const actions = new Map<number, Map<string, ActionKind[]>>()
  for (const r of effective) {
    for (const seq of r.events) {
      const ev = bySeq.get(seq)
      if (ev?.kind !== 'action' || !ev.empires?.[0]) continue
      const t = actions.get(ev.turn) ?? new Map<string, ActionKind[]>()
      actions.set(ev.turn, t)
      const list = t.get(ev.empires[0]) ?? []
      list.push(ev.data?.action as ActionKind)
      t.set(ev.empires[0], list)
    }
  }
  const streak = (empire: string, action: ActionKind, turn: number) => {
    let n = 0
    while (actions.get(turn - n)?.get(empire)?.includes(action)) n += 1
    return n
  }

  // Everyone who had met before each turn.
  const metBefore = new Map<number, Set<string>>()
  const met = new Set<string>()
  const reachAt = new Map<number, Reach>()
  for (const r of effective) {
    if (!r.reach || reachAt.has(r.turn)) continue
    metBefore.set(r.turn, new Set(met))
    reachAt.set(r.turn, r.reach)
    for (const k of pairs(r.reach)) met.add(k)
  }

  const out: string[] = ['## Turn by turn', '', '_What the record above shows per empire, for the standing story prompts: actions chosen, progress, every harvest category as all its competitors stood, area disorder and its causes, first contacts._', '']
  for (const turn of turns) {
    const recs = effective.filter((r) => r.turn === turn && sinceSet.has(r.i))
    const at = out.length
    out.push(`### Turn ${turn}`)
    const acted = actions.get(turn)
    if (acted?.size) {
      const parts = [...acted.entries()].sort(([a], [b]) => cmp(a, b)).map(([e, list]) => {
        const shown = [...new Set(list)].map((a) => {
          const n = streak(e, a, turn)
          return `${ACTION_LABEL[a] ?? a}${n >= 2 ? ` (${ordinal(n)} turn running)` : ''}`
        })
        return `${names.empire(e)} ${shown.join(', ')}`
      })
      out.push(`- Actions: ${parts.join('; ')}`)
    }
    const levels = new Map<string, [number, number]>()
    for (const r of recs) for (const [e, [a, b]] of Object.entries(r.diff.levels ?? {})) levels.set(e, [levels.get(e)?.[0] ?? a, b])
    if (levels.size) {
      out.push(`- Progress: ${[...levels.entries()].sort(([a], [b]) => cmp(a, b)).map(([e, [a, b]]) => `${names.empire(e)} ${a} → ${b} (${b > a ? '+' : ''}${b - a}${ageOf(a) !== ageOf(b) ? `, age ${ageOf(a)} → ${ageOf(b)}` : ''})`).join('; ')}`)
    }
    // An unfinished turn (no harvest yet): who hasn't had their go. Never a choice to do nothing (chronicleGuide.ts).
    const finished = state.status !== 'active' || turn < state.game.turn || state.game.chronicle.some((e) => e.kind === 'harvest' && e.turn === turn)
    if (!finished) {
      const waiting = Object.keys(state.game.empires).filter((e) => !acted?.has(e)).sort(cmp)
      out.push(`- **This turn is not finished.**${waiting.length ? ` Still to act: ${waiting.map(names.empire).join(', ')}. They have simply not had their go yet; it says nothing about what they will do.` : ''}`)
    }
    const still = finished ? [...(acted?.keys() ?? [])].filter((e) => !levels.has(e)).sort(cmp) : []
    if (still.length) out.push(`- No progress: ${still.map(names.empire).join(', ')}`)
    const unrest: string[] = []
    for (const r of recs) for (const x of r.diff.areaDisorder ?? []) unrest.push(`${names.area(x.area)} ${x.now ? `fell into disorder${x.why ? ` (${x.why})` : ''}` : 'calmed'}`)
    if (unrest.length) out.push(`- Area disorder: ${unrest.join('; ')}`)
    const reach = reachAt.get(turn)
    if (reach) {
      const before = metBefore.get(turn) ?? new Set<string>()
      const first = [...pairs(reach)].filter((k) => !before.has(k)).sort(cmp)
      // The first snapshot of the game has nothing before it: every pair would be "first"; say it once, as the opening map.
      if (first.length && before.size) out.push(`- First contact (in range or bordering for the first time as the turn began): ${first.map((k) => k.split('|').map(names.empire).join(' and ')).join('; ')}`)
    }
    for (const r of recs) {
      for (const seq of r.events) {
        const ev = bySeq.get(seq)
        if (ev?.kind === 'harvest') out.push(...harvestLines(ev, names))
      }
    }
    if (out.length === at + 1) out.pop()
    else out.push('')
  }
  return out
}

function harvestLines(ev: ChronicleEvent, names: Names): string[] {
  const data = (ev.data ?? {}) as { contests?: HarvestContest[]; lines?: HarvestLine[] }
  const out = [`- Harvest (#${ev.seq}), every category as all its competitors stood (place, glory):`]
  const lines = data.lines ?? []
  const empty: string[] = []
  for (const c of data.contests ?? []) {
    const ranked = c.competitors.filter((x) => x.value > 0).sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99) || b.value - a.value || cmp(a.empireId, b.empireId))
    const none = c.competitors.filter((x) => x.value <= 0).map((x) => names.empire(x.empireId)).sort(cmp)
    if (!ranked.length) {
      empty.push(c.what)
      continue
    }
    const parts = ranked.map((x) => {
      const line = lines.find((l) => l.empireId === x.empireId && (l.contest ?? l.what) === c.what)
      return `${names.empire(x.empireId)} ${x.value} (${x.rank ? ordinal(x.rank) : '–'}, ${line && line.glory > 0 ? `+${line.glory}` : 'none'})`
    })
    out.push(`  - ${c.what}: ${parts.join(', ')}${none.length ? `; nothing: ${none.join(', ')}` : ''}`)
  }
  if (empty.length) out.push(`  - Nobody had any: ${empty.join(', ')}`)
  const unranked = lines.filter((l) => !l.contest && !(data.contests ?? []).some((c) => c.what === l.what) && l.glory > 0)
  if (unranked.length) out.push(`  - Other glory: ${unranked.map((l) => `${names.empire(l.empireId)} ${l.what} +${l.glory}`).join('; ')}`)
  return out
}

/**
 * "Standings now": glory (the glory lens), treasuries, levels, who can reach
 * whom now, and how many chapters ago each empire last had a scene of its own
 * (`chapters`, the ones written so far).
 */
export function standingsNow(state: GameState, feed: NarrativeFeed, chapters: ChronicleEntry[]): string[] {
  const g = state.game
  const names = namesOf(state, feed)
  const empires = Object.values(g.empires).sort((a, b) => cmp(a.id, b.id))
  const out: string[] = ['## Standings now', '']
  const glory = state.turnOrder
    .map((p) => ({ p, glory: g.players[p]?.glory ?? 0, empires: empires.filter((e) => e.owner === p).map((e) => e.name) }))
    .sort((a, b) => b.glory - a.glory || cmp(a.p, b.p))
  if (glory.some((x) => x.glory < 0)) out.push('- Glory: secret in this game.')
  else out.push(`- Glory (the scoreboard as the world sees it: whose empires are ascendant): ${glory.map((x) => `${x.empires.length ? x.empires.map((n) => `the ${n}`).join(' and ') : 'no empire'} (player:${x.p}) ${x.glory}`).join('; ')}`)
  if (empires.length) {
    const byMoney = [...empires].sort((a, b) => b.money - a.money || cmp(a.id, b.id))
    out.push(`- Treasuries, richest first: ${byMoney.map((e) => `the ${e.name} ${e.money}`).join(', ')}`)
    const byLevel = [...empires].sort((a, b) => b.level - a.level || cmp(a.id, b.id))
    out.push(`- Levels, most advanced first: ${byLevel.map((e) => `the ${e.name} ${e.level} (age ${ageOf(e.level)})`).join(', ')}`)
    const reach = reachOf(state)
    const lines = empires.map((e) => {
      const r = reach.inRange[e.id] ?? []
      const b = reach.borders[e.id] ?? []
      if (!r.length && !b.length) return `  - the ${e.name}: nobody in reach`
      return `  - the ${e.name}: ${r.length ? `in Range: ${r.map(names.empire).join(', ')}` : 'nobody in Range'}${b.length ? `; bordering: ${b.map(names.empire).join(', ')}` : ''}`
    })
    out.push(`- Reach now. ${REACH_EXPLAINED}`, ...lines)
  }
  if (chapters.length && empires.length) {
    const since = empires.map((e) => {
      let n = -1
      for (let i = chapters.length - 1; i >= 0; i--) {
        if (perspectivesOf(chapters[i]).has(e.id)) {
          n = chapters.length - 1 - i
          break
        }
      }
      return { e, n }
    })
    since.sort((a, b) => (b.n < 0 ? Infinity : b.n) - (a.n < 0 ? Infinity : a.n) || cmp(a.e.id, b.e.id))
    out.push(`- Last scene of its own (a segment whose first empire tag is it), longest wait first: ${since.map(({ e, n }) => `the ${e.name} ${n < 0 ? 'never' : n === 0 ? 'in the last chapter' : `${n} chapter${n === 1 ? '' : 's'} before the last`}`).join('; ')}`)
  }
  out.push('')
  return out
}
