// The Chronicle tab: the chapters written so far, the events since the last
// one, the players' journal, and the tools to continue the story — write a
// note (public, private, or in character), copy the export for Claude, and
// post the chapter Claude wrote back into the game.

import { useState } from 'react'
import { chronicleExport } from '../chronicle.ts'
import type { GameState } from '../rules.ts'
import type { GameAction, PlayerId } from '../types.ts'

const input = 'rounded border border-neutral-700 bg-neutral-900 px-2 py-1 text-sm text-neutral-100'
const button = 'rounded bg-amber-700 px-3 py-1 text-sm font-medium text-white hover:bg-amber-600 disabled:opacity-40'

export function ChroniclePanel({ state, me, submitting, onAction }: { state: GameState; me: PlayerId | null; submitting: boolean; onAction: (a: GameAction) => void }) {
  const g = state.game
  const [noteText, setNoteText] = useState('')
  const [isPrivate, setIsPrivate] = useState(false)
  const [asEmpire, setAsEmpire] = useState('')
  const [chapterTitle, setChapterTitle] = useState('')
  const [chapterText, setChapterText] = useState('')
  const [copied, setCopied] = useState(false)
  const last = g.chronicleEntries[g.chronicleEntries.length - 1]
  const since = g.chronicle.filter((e) => e.seq > (last?.coversThroughEvent ?? 0))
  const through = g.chronicle[g.chronicle.length - 1]?.seq ?? 0
  const name = (p: PlayerId) => state.players.find((x) => x.id === p)?.displayName ?? p
  const canAct = me !== null && state.status === 'active'
  const copy = async () => {
    await navigator.clipboard.writeText(chronicleExport(state))
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }
  return (
    <div className="flex flex-col gap-4 text-sm text-neutral-200">
      <section>
        <h3 className="mb-1 text-base font-semibold">The chronicle</h3>
        {g.chronicleEntries.length === 0 && <p className="text-neutral-400">No chapter has been written yet.</p>}
        {g.chronicleEntries.map((c) => (
          <article key={c.seq} className="mb-3 rounded border border-neutral-800 p-2">
            <h4 className="font-semibold text-amber-200">
              {c.title} <span className="text-xs font-normal text-neutral-500">turn {c.turn}, posted by {name(c.author)}</span>
            </h4>
            <p className="whitespace-pre-wrap">{c.text}</p>
          </article>
        ))}
      </section>
      <section>
        <h3 className="mb-1 font-semibold">Since the last chapter ({since.length} events)</h3>
        <ul className="max-h-48 list-disc overflow-auto pl-5 text-xs text-neutral-300">
          {since.map((e) => (
            <li key={e.seq}>
              #{e.seq} · turn {e.turn} · {e.text}
            </li>
          ))}
        </ul>
        <div className="mt-2 flex gap-2">
          <button className={button} onClick={copy}>
            {copied ? 'Copied' : 'Copy chronicle export for Claude'}
          </button>
          <span className="self-center text-xs text-neutral-500">The room menu’s “Copy chronicle export” also adds the table chat.</span>
        </div>
      </section>
      {canAct && (
        <section className="flex flex-col gap-1">
          <h3 className="font-semibold">Post the next chapter</h3>
          <input className={input} placeholder="Title" value={chapterTitle} onChange={(e) => setChapterTitle(e.target.value)} />
          <textarea className={`${input} h-32`} placeholder="The chapter Claude wrote" value={chapterText} onChange={(e) => setChapterText(e.target.value)} />
          <button
            className={`${button} self-start`}
            disabled={submitting || !chapterText.trim()}
            onClick={() => {
              onAction({ type: 'CHRONICLE', playerId: me, title: chapterTitle, text: chapterText, coversThroughEvent: through })
              setChapterText('')
              setChapterTitle('')
            }}
          >
            Add chapter (covers events to #{through})
          </button>
        </section>
      )}
      <section className="flex flex-col gap-1">
        <h3 className="font-semibold">Journal</h3>
        <ul className="max-h-48 overflow-auto text-xs">
          {g.journal.map((n) => (
            <li key={n.seq} className="mb-1">
              <span className="text-neutral-500">
                turn {n.turn}, {name(n.author)}
                {n.empireId ? ` as the ${g.empires[n.empireId]?.name ?? 'fallen empire'}` : ''}
                {n.private ? ' (private)' : ''}:
              </span>{' '}
              <span className="whitespace-pre-wrap">{n.text}</span>
            </li>
          ))}
        </ul>
        {canAct && (
          <>
            <textarea className={`${input} h-20`} placeholder="Your deliberations, a speech, a letter…" value={noteText} onChange={(e) => setNoteText(e.target.value)} />
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-1 text-xs">
                <input type="checkbox" checked={isPrivate} disabled={!state.options.privateNotes} onChange={(e) => setIsPrivate(e.target.checked)} /> private until the game ends
              </label>
              <select className={input} value={asEmpire} onChange={(e) => setAsEmpire(e.target.value)}>
                <option value="">as yourself</option>
                {Object.values(g.empires)
                  .filter((e) => e.owner === me)
                  .map((e) => (
                    <option key={e.id} value={e.id}>
                      as the {e.name}
                    </option>
                  ))}
              </select>
              <button
                className={button}
                disabled={submitting || !noteText.trim()}
                onClick={() => {
                  onAction({ type: 'NOTE', playerId: me, text: noteText, private: isPrivate, empireId: asEmpire || null })
                  setNoteText('')
                }}
              >
                Add note
              </button>
            </div>
          </>
        )}
      </section>
    </div>
  )
}
