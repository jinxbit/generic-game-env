import { applyUndoAction, replayActions } from '@game-platform/sdk'
import { describe, expect, it } from 'vitest'
import { simplestMove } from '../bots.ts'
import { feedBuilder, feedNames, genesisOf, narrativeFeed, recordsSince, renderBattle, renderFeedJsonl, renderFeedMarkdown } from '../chronicleFeed.ts'
import { listEntities } from '../chronicleEntities.ts'
import type { GameState } from '../rules.ts'
import { newGame, play, withoutTimestamps } from '../testing.ts'

/**
 * The 4-player sample-map bot game whose first battle is log entry 157 (turn 6).
 * Played under rules version 22 so it stays the same game: from version 23 a
 * lone last unit commits itself, which shortens the log and shifts every later
 * random draw, and this game's terrain-decided round is gone.
 */
const FEED_RULES_VERSION = 22
function botGame(actions: number): GameState {
  let s = newGame({ players: 4, rulesVersion: FEED_RULES_VERSION, options: { endAfterTurn: 16 }, seed: 3 })
  for (let i = 0; i < actions && s.status === 'active'; i++) s = play(s, simplestMove(s, 3), 3000 + i)
  return s
}

describe('narrative feed', () => {
  const s = botGame(260)
  const feed = narrativeFeed(s)

  it('rebuilds the game’s genesis from the state itself', () => {
    const fresh = newGame({ players: 4, rulesVersion: FEED_RULES_VERSION, options: { endAfterTurn: 16 }, seed: 3 })
    expect(withoutTimestamps(genesisOf(s))).toEqual(withoutTimestamps(fresh))
  })

  it('has one record per logged action, in order, with the engine’s narration and events', () => {
    expect(feed.problem).toBeNull()
    expect(feed.records.map((r) => r.i)).toEqual(s.actionHistory.map((_, i) => i))
    for (const r of feed.records) {
      expect(r.action.type).toBe(s.actionHistory[r.i].action.type)
      expect(r.actor).toBe((s.actionHistory[r.i].action as { playerId: string }).playerId)
      expect(r.entities).toContain(`player:${r.actor}`)
      expect(r.takenBack).toBeUndefined()
    }
    // Every chronicle event belongs to exactly one record.
    expect(feed.records.flatMap((r) => r.events)).toEqual(s.game.chronicle.map((e) => e.seq))
    expect(feed.records.some((r) => r.narration.length > 0)).toBe(true)
  })

  it('diffs the state: units built and moved, money, control, empires rising', () => {
    const diffs = feed.records.map((r) => r.diff)
    expect(diffs.some((d) => d.built?.length)).toBe(true)
    expect(diffs.some((d) => d.moved?.length)).toBe(true)
    expect(diffs.some((d) => d.money)).toBe(true)
    expect(diffs.some((d) => d.control?.length)).toBe(true)
    expect(diffs.some((d) => d.empires?.rose?.length)).toBe(true)
    const built = feed.records.find((r) => r.diff.built?.length)!
    expect(built.entities).toContain(`empire:${built.diff.built![0].empire}`)
    expect(built.entities).toContain(`area:${built.diff.built![0].area}`)
  })

  it('records battles in detail', () => {
    const battle = feed.records.find((r) => r.battles?.length)
    expect(battle).toBeDefined()
    const b = battle!.battles![0]
    expect(s.game.chronicle.find((e) => e.seq === b.event)?.kind).toBe('battle')
    expect(Object.values(b.active.forces).reduce((x, y) => x + y, 0)).toBeGreaterThan(0)
    expect(b.rounds.length).toBeGreaterThan(0)
    expect(b.rounds[0].active.total).toBeGreaterThanOrEqual(0)
    expect(battle!.entities).toContain(`area:${b.area}`)
  })

  it('records each battle in full: armies, card luck, the line, margins, what decided a round, losses', () => {
    const battles = feed.records.flatMap((r) => r.battles ?? [])
    for (const b of battles) {
      expect(b.deck!.max).toBeGreaterThan(b.deck!.min)
      for (const side of [b.active, b.defender]) {
        if (!side.army) continue
        expect(side.army.length).toBe(Object.values(side.forces).reduce((x, y) => x + y, 0))
        for (const u of side.army) expect(u.front + u.support).toBeGreaterThan(0)
      }
      for (const rd of b.rounds) {
        expect(rd.margin).toBe(Math.abs(rd.active.total - rd.defender.total))
        for (const [s, mine] of [[rd.active, 'active'], [rd.defender, 'defender']] as const) {
          expect(s.cardBetterThan).toBeGreaterThanOrEqual(0)
          expect(s.cardBetterThan).toBeLessThanOrEqual(100)
          const mods = (s.modifiers ?? []).reduce((t, [, v]) => t + v, 0)
          if (s.line) expect(s.card + s.unitTotal! + mods).toBe(s.total)
          const loses = rd.loser === mine || (rd.loser === 'both' && !s.tactician)
          expect(s.lost ?? []).toEqual(loses ? s.units : [])
        }
        if (rd.loser === 'active' || rd.loser === 'defender') {
          const [win, lose] = rd.loser === 'active' ? [rd.defender, rd.active] : [rd.active, rd.defender]
          expect((rd.decidedBy ?? []).includes('cards')).toBe(win.total - win.card <= lose.total - lose.card)
        } else expect(rd.decidedBy).toBeUndefined()
      }
    }
    expect(battles.some((b) => b.rounds.some((r) => r.decidedBy?.includes('cards')))).toBe(true)
    expect(battles.some((b) => b.rounds.some((r) => r.decidedBy?.includes('terrain')))).toBe(true)
  })

  it('tells a battle round by round in words', () => {
    const battles = feed.records.flatMap((r) => r.battles ?? [])
    const text = battles.map((b) => renderBattle(b, feedNames(s, feed)).join('\n')).join('\n')
    expect(text).toMatch(/\(attacker\): \d+ \S+ \((light|striped|dark), \d+\/\d+\)/)
    expect(text).not.toMatch(/card 0 \((?!exceptionally bad: above 0% of the deck\))/)
    expect(text).not.toMatch(/card 7 \((?!exceptionally good)/)
    expect(text).toMatch(/card 7 \(exceptionally good: above \d+% of the deck\)/)
    expect(text).toMatch(/card \d+ \((a (poor|middling|strong) pick|exceptionally (bad|good)): above \d+% of the deck\); committed \d+ of \d+ knowing its card; front .+ = units \d+/)
    expect(text).toMatch(/lose, by \d+ \((close|clear|decisive)\)/)
    expect(text).toMatch(/it turned on the cards|the armies alone decided it/)
    expect(text).toMatch(/Card values in this deck run \d+–\d+, median \d+/)
    expect(text).toMatch(/ {2}- Where: .+, held by the .+/)
    expect(text).toMatch(/ {2}- Scale: \d+ against \d+; the .+ \d+ of \d+ units \((everything they had|nearly all their strength|a large part of their army|a detachment|a small part of their forces)\)/)
    expect(text).toMatch(/ {2}- Strength: \d+ against \d+ \(front \+ support of every counter; (evenly matched|.+ [\d.]+ times as strong)\); losses \d+ of \d+ and \d+ of \d+ counters/)
    expect(text).toMatch(/ {2}- Before it: (their first battle against each other|\d+ earlier battle\(s\) between them)/)
    expect(text).toMatch(/ {2}- It led to: .+ passed from the .+ to the /)
  })

  it('sets each battle in context: the approach, who held the place, how much of each army, the history between them, what it led to', () => {
    const battles = feed.records.flatMap((r) => r.battles ?? [])
    for (const [i, b] of battles.entries()) {
      const c = b.context!
      for (const [side, [here, all]] of [[b.active, c.share.active], [b.defender, c.share.defender]] as const) {
        expect(here).toBe(Object.values(side.forces).reduce((x, y) => x + y, 0))
        expect(all).toBeGreaterThanOrEqual(here)
      }
      const before = battles.slice(0, i)
      expect(c.here).toEqual(before.filter((x) => x.area === b.area).map((x) => x.event))
      const pair = [b.active.empire, b.defender.empire].sort().join()
      expect(c.betweenThem).toEqual(before.filter((x) => [x.active.empire, x.defender.empire].sort().join() === pair).map((x) => x.event))
    }
    expect(battles.some((b) => b.context!.approach?.from.length)).toBe(true)
    expect(battles.some((b) => b.context!.ledTo?.control)).toBe(true)
  })

  it('is deterministic, and renders as JSON lines and Markdown', () => {
    const again = narrativeFeed(s)
    expect(renderFeedJsonl(again.records)).toBe(renderFeedJsonl(feed.records))
    const lines = renderFeedJsonl(feed.records).split('\n')
    expect(lines).toHaveLength(feed.records.length)
    expect(JSON.parse(lines[0]).i).toBe(0)
    expect(lines[0]).not.toContain('"at"')
    const md = renderFeedMarkdown(feed.records, feedNames(s, feed), [{ author: 'Alice', text: 'Watch Carthage.', at: s.actionHistory[20].timestamp }])
    expect(md).toContain('### Turn 1')
    expect(md).toContain('💬 Alice: Watch Carthage.')
    expect(md).toMatch(/Built: \d+ Spear/)
    expect(md).toContain('Battle in')
  })

  it('lists every leader it saw as an entity', () => {
    const ids = listEntities(s, feed.leaders).map((e) => e.id)
    for (const id of Object.keys(feed.leaders)) expect(ids).toContain(`leader:${id}`)
  })

  it('keeps taken-back moves, flagged, with their diff', () => {
    const before = s.actionHistory.length
    const genesis = genesisOf(s)
    const undone = applyUndoAction(genesis, s, null)
    expect(undone.ok).toBe(true)
    const u = (undone as { ok: true; state: GameState }).state
    const f = narrativeFeed(u)
    expect(f.problem).toBeNull()
    const back = f.records.filter((r) => r.takenBack)
    expect(back.map((r) => r.i)).toEqual([before - 1])
    expect(back[0].diff).toEqual(feed.records[before - 1].diff)
    // Playing on from the undone position branches: the taken-back record stays, the new one follows.
    const next = play(replayActions(genesis, u.actionHistory) as GameState, simplestMove(u, 3), 77)
    const g = narrativeFeed(next)
    expect(g.problem).toBeNull()
    expect(g.records.filter((r) => r.takenBack).map((r) => r.i)).toEqual([before - 1])
    expect(g.records[g.records.length - 1].takenBack).toBeUndefined()
  })

  it('picks the records after a chapter’s last event', () => {
    const through = s.game.chronicle[10].seq
    const since = recordsSince(feed, through)
    expect(since[0].i).toBeGreaterThan(feed.records.find((r) => r.events.includes(through))!.i)
    expect(since.every((r) => r.events.every((e) => e > through))).toBe(true)
    expect(recordsSince(feed, 0)).toHaveLength(feed.records.length)
  })

  it('builds incrementally: the same feed as from scratch, through new entries and an undo', () => {
    const b = feedBuilder()
    const part = { ...s, actionHistory: s.actionHistory.slice(0, 200) }
    expect(b.advance(part).records).toHaveLength(200)
    expect(JSON.stringify(b.advance(s))).toBe(JSON.stringify(feed))
    const undone = applyUndoAction(genesisOf(s), s, null)
    if (!undone.ok) throw new Error(undone.error)
    const u = undone.state as GameState
    expect(JSON.stringify(b.advance(u))).toBe(JSON.stringify(narrativeFeed(u)))
    // Another game's log (or a shorter, different one) starts again.
    expect(JSON.stringify(b.advance(part))).toBe(JSON.stringify(narrativeFeed(part)))
  })

  it('shares the static map between states rather than copying it each action', () => {
    const next = play(s, simplestMove(s, 3), 99)
    expect(next.game.map).toBe(s.game.map)
  })

  it('reports, rather than throws, when the log can’t be replayed here', () => {
    const broken = { ...s, setupRandom: undefined, actionHistory: s.actionHistory.map((e) => ({ ...e, random: undefined })) }
    const f = narrativeFeed(broken)
    expect(f.problem).toMatch(/rebuilt|Replay stopped|ends at/)
  })
})

describe('conflict disorder in the record', () => {
  // Seed 3's battle at log entry 279 runs into conflict disorder (06.044).
  const s = botGame(290)
  const feed = narrativeFeed(s)
  const battle = feed.records.flatMap((r) => r.battles ?? []).find((b) => b.rounds.some((x) => x.active.opponentConflictDisorder || x.defender.opponentConflictDisorder))!

  it('names whose markers a conflict disorder bonus is for, never the bare "opponent’s"', () => {
    expect(battle).toBeDefined()
    for (const rd of battle.rounds) {
      for (const [side, other] of [[rd.active, battle.defender.empire], [rd.defender, battle.active.empire]] as const) {
        expect((side.modifiers ?? []).some(([l]) => l === 'opponent’s conflict disorder')).toBe(false)
        if (side.opponentConflictDisorder) {
          expect(side.opponentConflictDisorder.empire).toBe(other)
          expect(side.modifiers).toContainEqual([`conflict disorder markers on ${other} (06.044)`, side.opponentConflictDisorder.bonus])
        }
      }
    }
  })

  it('says in Markdown who took the marker, and keeps it apart from area disorder', () => {
    const md = renderFeedMarkdown(feed.records, feedNames(s, feed))
    expect(md).toMatch(/Before round \d+: the .+ \((attacker|defender)\) had committed every unit, take a conflict disorder marker/)
    expect(md).toMatch(/bonus for the .+' conflict disorder \+\d+/)
    expect(md).not.toMatch(/^\s+- Disorder:/m)
  })
})
