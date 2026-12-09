// The one-call vs two-call experiment for annal sources (Lior, 9 Dec 2026:
// "It should be experimented if two calls are required (a critique, and then
// a request to expand if required), or one having both requests is
// enough"). Built on the complete annals of the recorded Ancient Citadel game
// (fixtures/annals-full: turns 1-5, round 5 voice), so the windows are turns
// 1-4 and turn 5 is the known future.
//
// For each empire below it writes, under fixtures/annal-sources/<slug>/:
// - critique.brief.md (two calls, call 1) and, once critique.reply.md is
//   there, sources.brief.md (call 2, carrying that critique);
// - expand.brief.md (one call);
// - for every reply present: the parsed points and sources, checked
//   (two-call.md, one-call.md: the meta-annal with its sources under each
//   entry, the critique, and what the checks rejected);
// - metrics.json: sizes, counts, check results, devices, how much of the
//   critique the sources answered.
// Replies are written by Claude outside the test (the briefs are the
// prompts, sent as they are); a missing reply just leaves its outputs out.
// Run `npx vitest run packages/seven-ages/src/__tests__/annalSourcesExperiment.test.ts -u`
// to rewrite the files. The results are in fixtures/annal-sources/README.md.
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { annalSubjects, critiqueBrief, empireAnnalsMarkdown, expandBrief, parseCritiqueReply, parseSourcesReply, passMeta, sourcesBrief, subjectName, subjectSources } from '../chronicleSources.ts'
import { play } from '../testing.ts'
import { podcastAction, podcastBrief, podcastPick, podcastText } from '../chroniclePodcast.ts'
import type { GameState } from '../rules.ts'
import { FULL_ANNALS_GAME as GAME, fullAnnalsState } from './annalsFixture.ts'
import type { AnnalCritiquePoint, AnnalSource } from '../types.ts'

const FIX = resolve(process.cwd(), 'packages/seven-ages/src/__tests__/fixtures')
const OUT = `${FIX}/annal-sources`

export const EXPERIMENT: { slug: string; empire: string }[] = [
  { slug: 'kush', empire: 'empire:e69' },
  { slug: 'babylonians', empire: 'empire:e14' },
  { slug: 'minoans', empire: 'empire:e27' },
  { slug: 'early-finns', empire: 'empire:e7' },
  // Reinforced once with two calls for Lior (9 Dec 2026), not part of the comparison.
  { slug: 'phoenicians', empire: 'empire:e21' },
  { slug: 'pirate-state', empire: 'empire:e80' },
]

/**
 * The recorded game as the experiments ran it: before records and their
 * keepers (chronicleRecords.ts), switched off so the briefs stay the ones the
 * replies were written from.
 */
async function recordedBriefs(): Promise<GameState> {
  const s = await fullAnnalsState()
  return { ...s, game: { ...s.game, annalRecordsOff: true, annalVoicesOff: true } }
}

const tokens = (t: string) => Math.round(t.length / 4)
const read = (f: string) => (existsSync(f) ? readFileSync(f, 'utf8') : null)

function armMetrics(prompts: string[], replies: string[], points: AnnalCritiquePoint[], sources: AnnalSource[], rejected: { errors: string[] }[], problems: string[]) {
  const answered = points.filter((p) => sources.some((s) => s.addresses.includes(p.id)))
  const severe = points.filter((p) => p.severity >= 3)
  return {
    calls: prompts.length,
    promptTokens: prompts.reduce((t, p) => t + tokens(p), 0),
    replyTokens: replies.reduce((t, p) => t + tokens(p), 0),
    points: points.length,
    pointsByKind: Object.fromEntries(['gap', 'missing', 'believability', 'interest'].map((k) => [k, points.filter((p) => p.kind === k).length])),
    severePoints: severe.length,
    pointsAnsweredPct: points.length ? Math.round((100 * answered.length) / points.length) : 0,
    severeUnanswered: severe.filter((p) => !answered.includes(p)).length,
    sourcesKept: sources.length,
    sourcesRejected: rejected.length,
    rejectReasons: rejected.flatMap((r) => r.errors),
    problems,
    byKind: Object.fromEntries(['oral', 'inscription', 'historian', 'rival'].map((k) => [k, sources.filter((s) => s.kind === k).length])),
    byConfidence: Object.fromEntries(['attested', 'probable', 'disputed'].map((k) => [k, sources.filter((s) => s.confidence === k).length])),
    devices: sources.map((s) => s.device),
    sourceWords: sources.reduce((t, s) => t + s.text.split(/\s+/).length, 0),
  }
}

function armReport(state: GameState, empire: string, title: string, points: AnnalCritiquePoint[], sources: AnnalSource[], rejected: { text: string; errors: string[] }[], problems: string[]): string {
  const out = [`# ${title}`, '', '## Critique', '']
  for (const p of points) out.push(`- \`${p.id}\` **${p.kind}**, severity ${p.severity}, at ${p.at.join(' to ')}: ${p.problem}${sources.some((s) => s.addresses.includes(p.id)) ? '' : ' _(no source answers it)_'}`)
  if (!points.length) out.push('_None._')
  out.push('', '## Checks', '', ...(rejected.length ? rejected.map((r) => `- Rejected: “${r.text}…” — ${r.errors.join('; ')}`) : ['- No source rejected.']), ...problems.map((p) => `- Problem: ${p}`), '')
  const shown = { ...state, game: { ...state.game, annalSources: [] } }
  out.push(empireAnnalsMarkdown(shown, empire, sources).replace(/^# /, '## '))
  return out.join('\n') + '\n'
}

describe.skipIf(!existsSync(GAME))('annal sources: one call vs two', async () => {
  const state = existsSync(GAME) ? await recordedBriefs() : (null as unknown as GameState)

  for (const { slug, empire } of EXPERIMENT) {
    it(`${slug}: briefs, replies, checks and metrics`, async () => {
      const dir = `${OUT}/${slug}`
      const metrics: Record<string, unknown> = {}

      // Two calls: critique, then sources.
      const crit = critiqueBrief(state, empire)!
      expect(crit).not.toBeNull()
      await expect(crit.prompt + '\n').toMatchFileSnapshot(`${dir}/critique.brief.md`)
      const critReply = read(`${dir}/critique.reply.md`)
      if (critReply) {
        const c = parseCritiqueReply(critReply, state, empire, passMeta(state, empire, 'critique', { mode: 'two-call' }))
        expect(c.errors).toEqual([])
        const sb = sourcesBrief(state, empire, c.points)!
        await expect(sb.prompt + '\n').toMatchFileSnapshot(`${dir}/sources.brief.md`)
        const srcReply = read(`${dir}/sources.reply.md`)
        if (srcReply) {
          const s = parseSourcesReply(srcReply, state, empire, passMeta(state, empire, 'sources', { mode: 'two-call' }), c.renamed)
          expect(s.errors).toEqual([])
          metrics.twoCall = armMetrics([crit.prompt, sb.prompt], [critReply, srcReply], c.points, s.sources, s.rejected, s.problems)
          await expect(armReport(state, empire, `${slug}: two calls`, c.points, s.sources, s.rejected, s.problems)).toMatchFileSnapshot(`${dir}/two-call.md`)
        }
      }

      // One call: both.
      const exp = expandBrief(state, empire)!
      await expect(exp.prompt + '\n').toMatchFileSnapshot(`${dir}/expand.brief.md`)
      const expReply = read(`${dir}/expand.reply.md`)
      if (expReply) {
        const c = parseCritiqueReply(expReply, state, empire, passMeta(state, empire, 'critique', { mode: 'one-call' }))
        const s = parseSourcesReply(expReply, state, empire, passMeta(state, empire, 'sources', { mode: 'one-call' }), c.renamed)
        expect([...c.errors, ...s.errors]).toEqual([])
        metrics.oneCall = armMetrics([exp.prompt], [expReply], c.points, s.sources, s.rejected, s.problems)
        await expect(armReport(state, empire, `${slug}: one call`, c.points, s.sources, s.rejected, s.problems)).toMatchFileSnapshot(`${dir}/one-call.md`)
      }
      await expect(JSON.stringify(metrics, null, 2) + '\n').toMatchFileSnapshot(`${dir}/metrics.json`)
    })
  }
})

/**
 * Sources from sources (Lior, 9 Dec 2026): after layer 1 is kept, the same
 * two calls run again on the same turns, reading the annals and the layer 1
 * sources; new sources may build on, answer or dispute earlier ones. Files
 * under fixtures/annal-sources/<slug>/layer-2/.
 */
const LAYERED: { slug: string; empire: string }[] = [{ slug: 'pirate-state', empire: 'empire:e80' }]

describe.skipIf(!existsSync(GAME))('annal sources: a second layer', async () => {
  const base = existsSync(GAME) ? await recordedBriefs() : (null as unknown as GameState)
  for (const { slug, empire } of LAYERED) {
    it(`${slug}: layer 2 over the kept layer 1`, async () => {
      const dir = `${OUT}/${slug}`
      const critReply = read(`${dir}/critique.reply.md`)
      const srcReply = read(`${dir}/sources.reply.md`)
      if (!critReply || !srcReply) return
      const c1 = parseCritiqueReply(critReply, base, empire, passMeta(base, empire, 'critique', { mode: 'two-call' }))
      const s1 = parseSourcesReply(srcReply, base, empire, passMeta(base, empire, 'sources', { mode: 'two-call' }), c1.renamed)
      const state = play(base, { type: 'CHRONICLE_SOURCES', playerId: base.players[0].id, subject: empire, throughTurn: 4, points: c1.points, sources: s1.sources })
      const meta = (pass: 'critique' | 'sources') => passMeta(state, empire, pass, { mode: 'two-call', layer: 2 })
      const crit = critiqueBrief(state, empire, { layer: 2 })!
      await expect(crit.prompt + '\n').toMatchFileSnapshot(`${dir}/layer-2/critique.brief.md`)
      const cr = read(`${dir}/layer-2/critique.reply.md`)
      if (!cr) return
      const c2 = parseCritiqueReply(cr, state, empire, meta('critique'))
      expect(c2.errors).toEqual([])
      const sb = sourcesBrief(state, empire, c2.points, { layer: 2 })!
      await expect(sb.prompt + '\n').toMatchFileSnapshot(`${dir}/layer-2/sources.brief.md`)
      const sr = read(`${dir}/layer-2/sources.reply.md`)
      if (!sr) return
      const s2 = parseSourcesReply(sr, state, empire, meta('sources'), c2.renamed)
      expect(s2.errors).toEqual([])
      const after = play(state, { type: 'CHRONICLE_SOURCES', playerId: base.players[0].id, subject: empire, throughTurn: 4, layer: 2, points: c2.points, sources: s2.sources })
      const metrics = { ...armMetrics([crit.prompt, sb.prompt], [cr, sr], c2.points, s2.sources, s2.rejected, s2.problems), restingOnEarlier: s2.sources.filter((x) => x.restsOn?.length).length, disputing: s2.sources.filter((x) => x.stance === 'disputes').length, pointsOnSources: c2.points.filter((p) => p.at.some((a) => a.startsWith('source:'))).length }
      await expect(JSON.stringify(metrics, null, 2) + '\n').toMatchFileSnapshot(`${dir}/layer-2/metrics.json`)
      const report = [`# ${slug}: layer 2 (sources from sources)`, '', '## Critique of the annals and their sources', '', ...c2.points.map((p) => `- \`${p.id}\` **${p.kind}**, severity ${p.severity}, at ${p.at.join(' to ')}: ${p.problem}`), '', '## Checks', '', ...(s2.rejected.length ? s2.rejected.map((r) => `- Rejected: “${r.text}…” — ${r.errors.join('; ')}`) : ['- No source rejected.']), ...s2.problems.map((p) => `- Problem: ${p}`), '', '## New sources', '']
      for (const x of s2.sources) report.push(`### \`${x.id}\` ${x.kind}, ${x.confidence}: ${x.voice}`, `_Reads with ${x.attachesTo.join(', ')}${x.restsOn?.length ? `; ${x.stance} ${x.restsOn.join(', ')}` : ''}; answers ${x.addresses.join(', ') || '—'}; device: ${x.device}_`, '', x.text, '')
      report.push(empireAnnalsMarkdown(after, empire).replace(/^# /, '## All layers: '))
      await expect(report.join('\n') + '\n').toMatchFileSnapshot(`${dir}/layer-2/layer-2.md`)
    })
  }
})

/**
 * People and places as subjects (Lior, 9 Dec 2026: "I want people and
 * locations to be first class citizens, like empires ... People and
 * locations can be drilled into. There is one graph connecting all the
 * entities."). Over the empires' kept layer 1 (Phoenicians, Minoans), a
 * drill-in pass (the same two calls) on one place and one person; then what
 * the empires' meta-annals read of them. Files under
 * fixtures/annal-sources/drill/<slug>/.
 */
const DRILL: { slug: string; subject: string }[] = [
  { slug: 'gubla', subject: 'char:gubla' },
  { slug: 'rhadamys', subject: 'char:rhadamys' },
]

/** The recorded game with the empires' kept layer 1 (the experiment's two-call replies). */
function withEmpireSources(base: GameState): GameState {
  let state = base
  for (const { slug, empire } of EXPERIMENT) {
    const dir = `${OUT}/${slug}`
    const cr = read(`${dir}/critique.reply.md`)
    const sr = read(`${dir}/sources.reply.md`)
    if (!cr || !sr) continue
    const c = parseCritiqueReply(cr, state, empire, passMeta(state, empire, 'critique', { mode: 'two-call' }))
    const s = parseSourcesReply(sr, state, empire, passMeta(state, empire, 'sources', { mode: 'two-call' }), c.renamed)
    state = play(state, { type: 'CHRONICLE_SOURCES', playerId: base.players[0].id, subject: empire, throughTurn: 4, points: c.points, sources: s.sources })
  }
  return state
}

describe.skipIf(!existsSync(GAME))('annal sources: drilling into a person and a place', async () => {
  const base = existsSync(GAME) ? withEmpireSources(await recordedBriefs()) : (null as unknown as GameState)
  for (const { slug, subject } of DRILL) {
    it(`${slug}: drill in, and the empires read it`, async () => {
      const dir = `${OUT}/drill/${slug}`
      const meta = (pass: 'critique' | 'sources') => passMeta(base, subject, pass, { mode: 'two-call' })
      const crit = critiqueBrief(base, subject)!
      expect(crit).not.toBeNull()
      await expect(crit.prompt + '\n').toMatchFileSnapshot(`${dir}/critique.brief.md`)
      const cr = read(`${dir}/critique.reply.md`)
      if (!cr) return
      const c = parseCritiqueReply(cr, base, subject, meta('critique'))
      expect(c.errors).toEqual([])
      const sb = sourcesBrief(base, subject, c.points)!
      await expect(sb.prompt + '\n').toMatchFileSnapshot(`${dir}/sources.brief.md`)
      const sr = read(`${dir}/sources.reply.md`)
      if (!sr) return
      const s = parseSourcesReply(sr, base, subject, meta('sources'), c.renamed)
      expect(s.errors).toEqual([])
      const after = play(base, { type: 'CHRONICLE_SOURCES', playerId: base.players[0].id, subject, throughTurn: crit.throughTurn, points: c.points, sources: s.sources })
      const kept = new Set(s.sources.map((x) => x.id))
      const readers = annalSubjects(after).filter((x) => x.id !== subject && subjectSources(after, x.id).some((y) => kept.has(y.id)))
      const metrics = { ...armMetrics([crit.prompt, sb.prompt], [cr, sr], c.points, s.sources, s.rejected, s.problems), readBy: readers.map((x) => `${x.kind} ${x.id}`) }
      await expect(JSON.stringify(metrics, null, 2) + '\n').toMatchFileSnapshot(`${dir}/metrics.json`)
      const report = [`# Drilling into ${subjectName(after, subject)} (\`${subject}\`)`, '', '## Critique', '', ...c.points.map((p) => `- \`${p.id}\` **${p.kind}**, severity ${p.severity}, at ${p.at.join(' to ')}: ${p.problem}`), '', '## Checks', '', ...(s.rejected.length ? s.rejected.map((r) => `- Rejected: “${r.text}…” — ${r.errors.join('; ')}`) : ['- No source rejected.']), ...s.problems.map((p) => `- Problem: ${p}`), '', '## Read by', '', ...readers.map((x) => `- ${x.kind} ${x.name} (\`${x.id}\`)`), '', empireAnnalsMarkdown(after, subject).replace(/^# /, '## ')]
      await expect(report.join('\n') + '\n').toMatchFileSnapshot(`${dir}/drill.md`)
    })
  }
})

/**
 * A podcast episode (chroniclePodcast.ts; Lior, 9 Dec 2026), over the
 * empires' kept sources: the pick (which annals and sources, within the
 * budget), the brief, and the script once a reply is there. Files under
 * fixtures/annal-sources/podcast/<slug>/.
 */
const PODCASTS: { slug: string; request: string }[] = [{ slug: 'utana-and-egypt', request: 'Rhadamys, Idomas and the raids from Utana on Egypt' }]

describe.skipIf(!existsSync(GAME))('annal sources: a podcast episode', async () => {
  const base = existsSync(GAME) ? withEmpireSources(await recordedBriefs()) : (null as unknown as GameState)
  for (const { slug, request } of PODCASTS) {
    it(`${slug}: pick, brief and script`, async () => {
      const dir = `${OUT}/podcast/${slug}`
      const pick = podcastPick(base, request)
      expect(pick.subjects.length).toBeGreaterThan(0)
      const picked = pick.items.filter((i) => i.picked).map((i) => i.id)
      const list = [`# Pick for “${request}”`, '', `Subjects: ${pick.subjects.map((x) => `${x.name} (${x.id})`).join(', ')}; turns: ${pick.turns ? pick.turns.join('-') : 'all'}; budget ${pick.budget} tokens.`, '', ...pick.items.map((i) => `- ${i.picked ? '[x]' : '[ ]'} ${i.id} ${i.type} ${i.why} score ${i.score} turn ${i.turn} ~${i.tokens}t: ${i.label}`)]
      await expect(list.join('\n') + '\n').toMatchFileSnapshot(`${dir}/pick.md`)
      const brief = podcastBrief(base, request, picked)!
      await expect(brief.prompt + '\n').toMatchFileSnapshot(`${dir}/brief.md`)
      const reply = read(`${dir}/reply.md`)
      if (!reply) return
      const built = podcastAction(reply, request, brief.items, base.players[0].id)
      if (!built.ok) throw new Error(built.error)
      const after = play(base, built.action)
      const episode = after.game.chroniclePodcasts![0]
      await expect(podcastText(episode) + `\n\n---\n\nMade from ${episode.items.length} items; draws on ${episode.references.length}: ${episode.references.join(', ')}.${built.problems.length ? `\n\n${built.problems.join('\n')}` : ''}\n`).toMatchFileSnapshot(`${dir}/episode.md`)
    })
  }
})
