// "Bad move" beside "Why" in "What happened" (./Recap.tsx): a person says that
// a computer player's move was a bad one, with a line on what it should have
// done (Lior, 27 Dec 2026: "what do I need to express to say that a move or
// decision were obviously bad, so that you can update the model?"). The
// platform keeps it with the exact position (PlatformSlots.reportMove); from
// here come the moves meant, the comment and, once worked out, what the
// computer player was thinking, since a later version of it thinks otherwise.
//
// What is written stays while one steps to other moves and back. A move can be
// reported again, to say more.

import type { PlatformSlots } from '@game-platform/sdk/ui'
import { useState } from 'react'
import { useThoughts } from './thinking.ts'

export interface Report {
  text: string
  saved: boolean
}

export function BadMove({ platform, from, to, report, onChange, onClose }: { platform: PlatformSlots; from: number; to: number; report: Report; onChange: (report: Report) => void; onClose: () => void }) {
  const { thoughts } = useThoughts(platform, platform.computerPlayers ?? [], from, to)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  if (report.saved)
    return (
      <p role="alert" className="my-1.5 flex flex-wrap items-center gap-2 border-b border-neutral-800 pb-1.5 text-emerald-300">
        Saved, with the position and the move.
        <button type="button" className="h-9 rounded border border-neutral-600 px-3 text-neutral-200 hover:bg-neutral-800" onClick={() => onChange({ text: '', saved: false })}>
          Say more
        </button>
      </p>
    )
  const save = async () => {
    setSending(true)
    setError(null)
    const kept = await platform.reportMove!({ from, to, comment: report.text.trim(), ...(thoughts ? { notes: { thoughts } } : {}) }).catch((e: unknown) => ({ ok: false as const, error: e instanceof Error ? e.message : String(e) }))
    setSending(false)
    if (kept.ok) onChange({ text: '', saved: true })
    else setError(kept.error)
  }
  return (
    <section aria-label="Bad move" className="my-1.5 flex flex-col gap-1.5 border-b border-neutral-800 pb-1.5">
      <textarea
        aria-label="What should it have done?"
        className="h-14 w-full resize-none rounded border border-neutral-700 bg-neutral-950 px-2 py-1 text-sm text-neutral-100 placeholder:text-neutral-500 focus:border-amber-600 focus:outline-none"
        placeholder="What should it have done, and why? (optional)"
        value={report.text}
        maxLength={4000}
        disabled={sending}
        onChange={(e) => onChange({ text: e.target.value, saved: false })}
      />
      <div className="flex items-center gap-2">
        <button type="button" disabled={sending} className="h-9 rounded border border-amber-500 bg-amber-700 px-4 font-semibold text-white hover:bg-amber-600 disabled:opacity-40" onClick={() => void save()}>
          {sending ? 'Saving…' : 'Save'}
        </button>
        <button type="button" disabled={sending} className="h-9 rounded border border-neutral-700 px-3 text-neutral-300 hover:bg-neutral-800" onClick={onClose}>
          Cancel
        </button>
      </div>
      {error && <p role="alert" className="text-xs text-rose-300">It couldn’t be saved: {error}</p>}
    </section>
  )
}
