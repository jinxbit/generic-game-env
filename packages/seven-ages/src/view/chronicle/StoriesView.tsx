// Short stories of single events (chronicleStories.ts; Lior, 9 Dec 2026):
// find the event among the annals, see the roll (a style modelled on a known
// author of historical fiction, and a narrator: an invented participant or a
// person the entry names), reroll or choose another, tick the material in or
// out, then have Claude write it — or copy the prompt and paste the reply.
// Every story keeps its setup, so it can be copied again, regenerated
// (deleted and written again the same way) or deleted.

import { copyText } from '../copyText.ts'
import { useMemo, useState } from 'react'
import { narratorLabel, STORY_STYLES, STORY_VANTAGES, storyAction, storyBrief, storyEvents, storyPeople, storyPick, storyRoll, storyText, styleById, type StorySetup } from '../../chronicleStories.ts'
import { shortStoryRequest } from '../../chronicleAI.ts'
import type { GameState } from '../../rules.ts'
import type { ChronicleStory, GameAction, PlayerId, StoryNarrator } from '../../types.ts'
import type { AskClaude } from './autoChapter.ts'
import { actionStored, useKeepUnsent } from '../keepUnsent.ts'
import { useBackgroundWrite } from './backgroundWrite.ts'

const input = 'rounded border border-neutral-700 bg-neutral-900 px-2 py-1 text-sm text-neutral-100'
const button = 'rounded bg-amber-700 px-3 py-1 text-sm font-medium text-white hover:bg-amber-600 disabled:opacity-40'
const small = 'rounded border border-neutral-700 px-2 py-0.5 text-xs text-neutral-300 hover:border-amber-600 disabled:opacity-40'

const narratorKey = (n: StoryNarrator) => (n.kind === 'named' ? `named:${n.id}` : `invented:${n.vantage ?? STORY_VANTAGES[0].id}`)
const narratorOf = (key: string): StoryNarrator => (key.startsWith('named:') ? { kind: 'named', id: key.slice(6) } : { kind: 'invented', vantage: key.slice(9) })

export function StoriesView({ state, me, submitting, onAction, askClaude }: { state: GameState; me: PlayerId | null; submitting: boolean; onAction: (a: GameAction) => void; askClaude: AskClaude | null }) {
  const [request, setRequest] = useState('')
  const [asked, setAsked] = useState('')
  const [event, setEvent] = useState('')
  const [focus, setFocus] = useState('')
  const [roll, setRoll] = useState(0)
  const [style, setStyle] = useState<string | null>(null)
  const [narrator, setNarrator] = useState<string | null>(null)
  const [chosen, setChosen] = useState<Set<string> | null>(null)
  const [reply, setReply] = useState('')
  const keep = useKeepUnsent(state)
  const [copied, setCopied] = useState('')
  const stories = state.game.chronicleStories ?? []
  const canAct = me !== null && state.status === 'active' && !submitting
  const found = useMemo(() => (asked ? storyEvents(state, asked) : []), [state, asked])
  const rolled = useMemo(() => (event ? storyRoll(state, event, roll) : null), [state, event, roll])
  const styleId = style ?? rolled?.style.id ?? ''
  const pick = useMemo(() => (event ? storyPick(state, event, { style: styleId }) : null), [state, event, styleId])
  const ids = chosen ?? new Set(pick?.items.filter((i) => i.picked).map((i) => i.id) ?? [])
  const tokens = pick?.items.filter((i) => ids.has(i.id)).reduce((t, i) => t + i.tokens, 0) ?? 0
  const setup: StorySetup | null = rolled && pick ? { event, ...(focus.trim() ? { focus: focus.trim() } : {}), style: styleId, narrator: narrator ? narratorOf(narrator) : rolled.narrator, ...(roll ? { roll } : {}), items: [...ids] } : null
  const brief = setup ? storyBrief(state, setup) : null
  const background = useBackgroundWrite(`story|${state.gameId}`, stories.at(-1)?.seq ?? null)
  const flash = (what: string) => (setCopied(what), setTimeout(() => setCopied(''), 2500))
  const write = (s: StorySetup) => {
    const r = askClaude && shortStoryRequest(state, s)
    if (r && askClaude) background.start(() => askClaude(r))
  }
  const choose = (id: string) => (setEvent(id), setRoll(0), setStyle(null), setNarrator(null), setChosen(null), setReply(''))
  const pasted = reply.trim() && setup ? storyAction(reply, state, setup, me ?? '') : null
  const people = pick ? storyPeople(state, pick.entry) : []
  const style0 = styleById(styleId)

  return (
    <div className="flex flex-col gap-4 text-sm text-neutral-200">
      <section className="flex flex-col gap-2">
        <h3 className="text-base font-semibold">Stories</h3>
        <p className="text-xs text-neutral-500">A short story of one event of the annals, told by someone who was there: an invented participant who stays anonymous to history, or now and then a person the annals name. Each is written in a manner modelled on a known author of historical fiction, rolled for the story. The annals stay as they are: the story only imagines around them.</p>
        <div className="flex flex-wrap gap-2">
          <input className={`${input} min-w-72 flex-1`} value={request} onChange={(e) => setRequest(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && request.trim() && setAsked(request.trim())} placeholder="Which event? (“the fall of Kush”, “the embassy at Dimai”, c. 1660 BC)" maxLength={600} />
          <button className={button} disabled={!request.trim()} onClick={() => setAsked(request.trim())}>
            Find the event
          </button>
        </div>
        {asked && !found.length && <p className="text-xs text-amber-400">No entry of the annals matches. Name an empire, person, place or year.</p>}
        {found.length > 0 && (
          <ul className="flex max-h-56 flex-col gap-1 overflow-auto text-xs">
            {found.map(({ entry: a }) => (
              <li key={a.id}>
                <button className={`w-full rounded border px-2 py-1 text-left ${a.id === event ? 'border-amber-600 bg-amber-950/40' : 'border-neutral-800 hover:border-neutral-600'}`} onClick={() => choose(a.id)}>
                  <span className="text-amber-200">{a.year}, {a.place}</span> <span className="text-neutral-600">{a.id}</span>
                  <span className="block text-neutral-400">{a.text.slice(0, 200)}…</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {pick && rolled && setup && (
        <section className="flex flex-col gap-2 rounded border border-neutral-800 p-2">
          <p className="text-xs text-neutral-400">
            The story of <b className="text-amber-200">{pick.entry.year}, {pick.entry.place}</b>. Roll {roll + 1}: in the manner of <b>{rolled.style.after}</b>, told by {narratorLabel(state, rolled.narrator)}.
          </p>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button className={small} onClick={() => (setRoll(roll + 1), setStyle(null), setNarrator(null), setChosen(null))} title="Roll another style and narrator">
              Reroll
            </button>
            <label className="flex items-center gap-1">
              Style
              <select className={input} value={styleId} onChange={(e) => (setStyle(e.target.value), setChosen(null))}>
                {STORY_STYLES.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.after}: {x.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-1">
              Narrator
              <select className={input} value={narrator ?? narratorKey(rolled.narrator)} onChange={(e) => setNarrator(e.target.value)}>
                {STORY_VANTAGES.map((v) => (
                  <option key={v.id} value={`invented:${v.id}`}>
                    Invented: {v.label}
                  </option>
                ))}
                {people.map((x) => (
                  <option key={x.id} value={`named:${x.id}`}>
                    {x.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {style0 && <p className="text-xs text-neutral-500">{style0.frame} {style0.voice}</p>}
          <input className={input} value={focus} onChange={(e) => setFocus(e.target.value)} placeholder="Optional: which part of the entry (“the morning at the gate”)" maxLength={400} />
          <p className="text-xs text-neutral-400">
            {ids.size} items, about {tokens.toLocaleString()} tokens (budget {pick.budget.toLocaleString()}). The entry itself is always used; tick the rest in or out.
          </p>
          <ul className="flex max-h-64 flex-col gap-0.5 overflow-auto text-xs">
            {pick.items.map((i) => (
              <li key={i.id} className={i.type === 'source' ? 'ml-4' : ''}>
                <label className="flex items-start gap-1.5">
                  <input type="checkbox" disabled={i.why === 'event' && i.type === 'entry'} checked={ids.has(i.id) || (i.why === 'event' && i.type === 'entry')} onChange={(e) => { const next = new Set(ids); if (e.target.checked) next.add(i.id); else next.delete(i.id); setChosen(next) }} />
                  <span>
                    <span className={i.why === 'event' ? 'text-amber-200' : 'text-neutral-400'}>{i.type === 'entry' ? i.label : `Source: ${i.label}`}</span> <span className="text-neutral-600">{i.id} · {i.why === 'after' ? 'came after' : i.why} · turn {i.turn}</span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
          {me !== null && (
            <div className="flex flex-wrap gap-2">
              {askClaude && (
                <button className={button} disabled={!canAct || background.busy || !brief} onClick={() => write(setup)}>
                  {background.busy ? 'Claude is writing it…' : 'Write the story'}
                </button>
              )}
              <button className={small} disabled={!brief} onClick={() => void copyText(brief?.prompt ?? '').then(() => flash('brief'))}>
                {copied === 'brief' ? 'Copied' : 'Copy prompt'}
              </button>
            </div>
          )}
          {background.error && <p className="text-xs text-red-400">{background.error}</p>}
          {me !== null && <textarea className={`${input} h-16 font-mono text-xs`} value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Or paste Claude’s reply to the copied prompt" />}
          {pasted && (pasted.ok ? (
            <div className="flex flex-col gap-1">
              {pasted.problems.map((p) => <p key={p} className="text-xs text-amber-400">{p}</p>)}
              <button className={`${small} self-start`} disabled={!canAct} onClick={() => (keep(onAction(pasted.action), actionStored(state, pasted.action.type), () => setReply((now) => now || reply)), setReply(''))}>
                Keep this story
              </button>
            </div>
          ) : <p className="text-xs text-red-400">{pasted.error}</p>)}
        </section>
      )}

      <section className="flex flex-col gap-2">
        {stories.length === 0 && <p className="text-xs text-neutral-500">No stories yet.</p>}
        {[...stories].reverse().map((x) => (
          <Story key={x.seq} state={state} story={x} canAct={canAct} canWrite={!!askClaude && !background.busy} onDelete={() => me && onAction({ type: 'CHRONICLE_STORY_DELETE', playerId: me, seq: x.seq })} onRegenerate={() => { if (me) { onAction({ type: 'CHRONICLE_STORY_DELETE', playerId: me, seq: x.seq }); write(setupOf(x)) } }} />
        ))}
      </section>
    </div>
  )
}

const setupOf = (x: ChronicleStory): StorySetup => ({ event: x.event, ...(x.focus ? { focus: x.focus } : {}), style: x.style, narrator: x.narrator, ...(x.roll ? { roll: x.roll } : {}), items: x.items })

function Story({ state, story: x, canAct, canWrite, onDelete, onRegenerate }: { state: GameState; story: ChronicleStory; canAct: boolean; canWrite: boolean; onDelete: () => void; onRegenerate: () => void }) {
  const [copied, setCopied] = useState('')
  const copy = (what: string, text: string) => void copyText(text).then(() => (setCopied(what), setTimeout(() => setCopied(''), 2500)))
  const entry = (state.game.annals ?? []).find((a) => a.id === x.event)
  const style = styleById(x.style)
  return (
    <details className="rounded border border-neutral-800 p-2">
      <summary className="cursor-pointer">
        <b className="text-amber-200">{x.title}</b> <span className="text-xs text-neutral-500">· {entry ? `${entry.year}, ${entry.place}` : x.event} · in the manner of {style?.after ?? x.style}</span>
        <span className="block text-xs italic text-neutral-400">{x.teller.name ? `${x.teller.name}: ` : ''}{x.teller.who}</span>
      </summary>
      <div className="mx-auto mt-3 flex max-w-prose flex-col gap-3 font-serif text-[15px] leading-relaxed text-neutral-100">
        {x.text.split(/\n\s*\n/).map((p, i) => (
          <p key={i} className="whitespace-pre-line">{p.trim()}</p>
        ))}
      </div>
      {x.liberties.length > 0 && (
        <div className="mt-3 text-xs text-neutral-500">
          <b>What the story invented:</b>
          <ul className="ml-4 list-disc">
            {x.liberties.map((l, i) => <li key={i}>{l}</li>)}
          </ul>
        </div>
      )}
      <p className="mt-2 text-xs text-neutral-500">Narrator: {narratorLabel(state, x.narrator)}. Made from {x.items.length} annal entries and sources; draws on {x.references.join(', ') || '—'}. {x.guide}.</p>
      <div className="mt-1 flex flex-wrap gap-1">
        <button className={small} onClick={() => copy('story', storyText(x))}>{copied === 'story' ? 'Copied' : 'Copy story'}</button>
        <button className={small} onClick={() => copy('prompt', storyBrief(state, setupOf(x))?.prompt ?? '')}>{copied === 'prompt' ? 'Copied' : 'Copy prompt'}</button>
        {canWrite && <button className={small} disabled={!canAct} onClick={onRegenerate} title="Delete this story and write it again in the same style, from the same narrator and material">Regenerate</button>}
        <button className={small} disabled={!canAct} onClick={onDelete}>Delete</button>
      </div>
    </details>
  )
}
