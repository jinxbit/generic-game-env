// Podcasts from the annals (chroniclePodcast.ts; Lior, 9 Dec 2026): ask for
// a subject, see which annals and sources the episode would be made from
// (picked within a budget, the rest left out), tick items in or out, then
// have Claude write the script — or copy the prompt and paste the reply.
// Every episode keeps its request and items, so it can be copied again,
// regenerated (deleted and written again from the same list) or deleted.

import { copyText } from '../copyText.ts'
import { useMemo, useState } from 'react'
import { podcastAction, podcastBrief, podcastPick, podcastText } from '../../chroniclePodcast.ts'
import { podcastRequest } from '../../chronicleAI.ts'
import type { GameState } from '../../rules.ts'
import type { ChroniclePodcast, GameAction, PlayerId } from '../../types.ts'
import type { AskClaude } from './autoChapter.ts'
import { actionStored, useKeepUnsent } from '../keepUnsent.ts'
import { useBackgroundWrite } from './backgroundWrite.ts'

const input = 'rounded border border-neutral-700 bg-neutral-900 px-2 py-1 text-sm text-neutral-100'
const button = 'rounded bg-amber-700 px-3 py-1 text-sm font-medium text-white hover:bg-amber-600 disabled:opacity-40'
const small = 'rounded border border-neutral-700 px-2 py-0.5 text-xs text-neutral-300 hover:border-amber-600 disabled:opacity-40'

export function PodcastView({ state, me, submitting, onAction, askClaude }: { state: GameState; me: PlayerId | null; submitting: boolean; onAction: (a: GameAction) => void; askClaude: AskClaude | null }) {
  const [request, setRequest] = useState('')
  const [asked, setAsked] = useState('')
  const [chosen, setChosen] = useState<Set<string> | null>(null)
  const [reply, setReply] = useState('')
  const keep = useKeepUnsent(state)
  const [copied, setCopied] = useState('')
  const episodes = state.game.chroniclePodcasts ?? []
  const canAct = me !== null && state.status === 'active' && !submitting
  const pick = useMemo(() => (asked ? podcastPick(state, asked) : null), [state, asked])
  const ids = chosen ?? new Set(pick?.items.filter((i) => i.picked).map((i) => i.id) ?? [])
  const tokens = pick?.items.filter((i) => ids.has(i.id)).reduce((t, i) => t + i.tokens, 0) ?? 0
  const background = useBackgroundWrite(`podcast|${state.gameId}`, episodes.at(-1)?.seq ?? null)
  const flash = (what: string) => (setCopied(what), setTimeout(() => setCopied(''), 2500))
  const write = (req: string, items: string[]) => {
    const r = askClaude && podcastRequest(state, req, items)
    if (r && askClaude) background.start(() => askClaude(r))
  }
  const pasted = reply.trim() && pick ? podcastAction(reply, asked, podcastBrief(state, asked, [...ids])?.items ?? [], me ?? '') : null

  return (
    <div className="flex flex-col gap-4 text-sm text-neutral-200">
      <section className="flex flex-col gap-2">
        <h3 className="text-base font-semibold">Podcast</h3>
        <p className="text-xs text-neutral-500">An episode of a history podcast, made from the annals and the sources found about them, on a subject you choose. Name empires, people, places or years (“the Minoan raids on Egypt”, “Rhadamys and the founding of Utana”).</p>
        <div className="flex flex-wrap gap-2">
          <input className={`${input} min-w-72 flex-1`} value={request} onChange={(e) => setRequest(e.target.value)} placeholder="What should the episode be about?" maxLength={600} />
          <button className={button} disabled={!request.trim()} onClick={() => (setAsked(request.trim()), setChosen(null), setReply(''))}>
            Pick the annals
          </button>
        </div>
      </section>

      {pick && (
        <section className="flex flex-col gap-2 rounded border border-neutral-800 p-2">
          {!pick.subjects.length ? (
            <p className="text-xs text-amber-400">The request names no empire, person or place of the annals.</p>
          ) : (
            <>
              <p className="text-xs text-neutral-400">
                Subjects: {pick.subjects.map((x) => x.name).join(', ')}{pick.turns ? `; turns ${pick.turns[0]}–${pick.turns[1]}` : ''}. {ids.size} items, about {tokens.toLocaleString()} tokens (budget {pick.budget.toLocaleString()}). Tick items in or out before writing.
              </p>
              <ul className="flex max-h-80 flex-col gap-0.5 overflow-auto text-xs">
                {pick.items.map((i) => (
                  <li key={i.id} className={i.type === 'source' ? 'ml-4' : ''}>
                    <label className="flex items-start gap-1.5">
                      <input type="checkbox" checked={ids.has(i.id)} onChange={(e) => { const next = new Set(ids); if (e.target.checked) next.add(i.id); else next.delete(i.id); setChosen(next) }} />
                      <span>
                        <span className={i.why === 'core' ? 'text-amber-200' : 'text-neutral-400'}>{i.type === 'entry' ? i.label : `Source: ${i.label}`}</span> <span className="text-neutral-600">{i.id} · {i.why} · turn {i.turn}</span>
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
              {me !== null && (
                <div className="flex flex-wrap gap-2">
                  {askClaude && (
                    <button className={button} disabled={!canAct || background.busy || !podcastBrief(state, asked, [...ids])} onClick={() => write(asked, [...ids])}>
                      {background.busy ? 'Claude is writing it…' : 'Write the episode'}
                    </button>
                  )}
                  <button className={small} disabled={!podcastBrief(state, asked, [...ids])} onClick={() => void copyText(podcastBrief(state, asked, [...ids])?.prompt ?? '').then(() => flash('brief'))}>
                    {copied === 'brief' ? 'Copied' : 'Copy prompt'}
                  </button>
                </div>
              )}
              {background.error && <p className="text-xs text-red-400">{background.error}</p>}
              {me !== null && <textarea className={`${input} h-16 font-mono text-xs`} value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Or paste Claude’s reply to the copied prompt" />}
              {pasted && (pasted.ok ? (
                <button className={`${small} self-start`} disabled={!canAct} onClick={() => (keep(onAction(pasted.action), actionStored(state, pasted.action.type), () => setReply((now) => now || reply)), setReply(''))}>
                  Keep this episode
                </button>
              ) : <p className="text-xs text-red-400">{pasted.error}</p>)}
            </>
          )}
        </section>
      )}

      <section className="flex flex-col gap-2">
        {episodes.length === 0 && <p className="text-xs text-neutral-500">No episodes yet.</p>}
        {[...episodes].reverse().map((p) => (
          <Episode key={p.seq} state={state} episode={p} canAct={canAct} canWrite={!!askClaude && !background.busy} onDelete={() => me && onAction({ type: 'CHRONICLE_PODCAST_DELETE', playerId: me, seq: p.seq })} onRegenerate={() => { if (me) { onAction({ type: 'CHRONICLE_PODCAST_DELETE', playerId: me, seq: p.seq }); write(p.request, p.items) } }} />
        ))}
      </section>
    </div>
  )
}

function Episode({ state, episode: p, canAct, canWrite, onDelete, onRegenerate }: { state: GameState; episode: ChroniclePodcast; canAct: boolean; canWrite: boolean; onDelete: () => void; onRegenerate: () => void }) {
  const [copied, setCopied] = useState('')
  const copy = (what: string, text: string) => void copyText(text).then(() => (setCopied(what), setTimeout(() => setCopied(''), 2500)))
  return (
    <details className="rounded border border-neutral-800 p-2">
      <summary className="cursor-pointer">
        <b className="text-amber-200">{p.title}</b> <span className="text-xs text-neutral-500">· asked “{p.request}” · turn {p.turn} · {p.lines.length} lines</span>
        {p.description && <span className="block text-xs text-neutral-400">{p.description}</span>}
      </summary>
      <div className="mt-2 flex flex-col gap-1.5">
        {p.lines.map((l, i) => (
          <p key={i}>
            <b className={l.speaker === 'Host' ? 'text-sky-300' : 'text-emerald-300'}>{l.speaker}:</b> {l.text}
          </p>
        ))}
      </div>
      <p className="mt-2 text-xs text-neutral-500">Made from {p.items.length} annal entries and sources; draws on {p.references.join(', ') || '—'}. {p.guide}.</p>
      <div className="mt-1 flex flex-wrap gap-1">
        <button className={small} onClick={() => copy('script', podcastText(p))}>{copied === 'script' ? 'Copied' : 'Copy script'}</button>
        <button className={small} onClick={() => copy('prompt', podcastBrief(state, p.request, p.items)?.prompt ?? '')}>{copied === 'prompt' ? 'Copied' : 'Copy prompt'}</button>
        {canWrite && <button className={small} disabled={!canAct} onClick={onRegenerate} title="Delete this episode and write it again from the same annals">Regenerate</button>}
        <button className={small} disabled={!canAct} onClick={onDelete}>Delete</button>
      </div>
    </details>
  )
}
