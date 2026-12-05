// The Chronicle tab: the chapters written so far, the events since the last
// one, the game's chronicle notebook (cast, places, nicknames...), the
// players' journal, and the tools to continue the story — write a note
// (public, private, or in character), copy the export for Claude, paste
// Claude's reply back (chapter and updated notebook in one go), or edit the
// notebook by hand.

import { useState } from 'react'
import { chronicleExport, splitChronicleReply } from '../chronicle.ts'
import { NOTEBOOK_TEMPLATE } from '../chronicleGuide.ts'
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
  const notebook = g.chronicleNotebook ?? NOTEBOOK_TEMPLATE
  const [editingNotebook, setEditingNotebook] = useState<string | null>(null)
  const reply = splitChronicleReply(chapterText)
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
          <input className={input} placeholder={reply.title || 'Title'} value={chapterTitle} onChange={(e) => setChapterTitle(e.target.value)} />
          <textarea className={`${input} h-32`} placeholder="Paste Claude’s whole reply: the chapter, then its “## Notebook”" value={chapterText} onChange={(e) => setChapterText(e.target.value)} />
          {reply.notebook && <span className="text-xs text-neutral-400">The reply carries an updated notebook; it replaces the current one.</span>}
          <button
            className={`${button} self-start`}
            disabled={submitting || !reply.text.trim()}
            onClick={() => {
              onAction({ type: 'CHRONICLE', playerId: me, title: chapterTitle || reply.title, text: reply.text, coversThroughEvent: through, ...(reply.notebook ? { notebook: reply.notebook } : {}) })
              setChapterText('')
              setChapterTitle('')
            }}
          >
            Add chapter (covers events to #{through})
          </button>
        </section>
      )}
      <section className="flex flex-col gap-1">
        <details>
          <summary className="cursor-pointer font-semibold">Chronicle notebook (cast, places, nicknames, records)</summary>
          {editingNotebook === null ? (
            <>
              <p className="mt-1 max-h-64 overflow-auto whitespace-pre-wrap text-xs text-neutral-300">{notebook}</p>
              {canAct && (
                <button className={`${button} mt-1`} onClick={() => setEditingNotebook(notebook)}>
                  Edit notebook
                </button>
              )}
            </>
          ) : (
            <>
              <textarea className={`${input} mt-1 h-64 w-full`} value={editingNotebook} onChange={(e) => setEditingNotebook(e.target.value)} />
              <div className="mt-1 flex gap-2">
                <button
                  className={button}
                  disabled={submitting || !editingNotebook.trim() || me === null}
                  onClick={() => {
                    if (me === null) return
                    onAction({ type: 'NOTEBOOK', playerId: me, text: editingNotebook })
                    setEditingNotebook(null)
                  }}
                >
                  Save notebook
                </button>
                <button className="text-xs text-neutral-400 underline" onClick={() => setEditingNotebook(null)}>
                  Cancel
                </button>
              </div>
            </>
          )}
        </details>
      </section>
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
