// "Ask the chronicler": a player's questions about the history so far,
// answered by Claude from the chronicle brief (chronicleAI.ts askRequest).
// The conversation lives in this box only: nothing is stored in the game.

import type { ChronicleAIResponse } from '@game-platform/sdk'
import { useState } from 'react'
import { ChronicleText } from './ChronicleText.tsx'

const button = 'rounded bg-amber-700 px-3 py-1 text-sm font-medium text-white hover:bg-amber-600 disabled:opacity-40'
const input = 'rounded border border-neutral-700 bg-neutral-900 px-2 py-1 text-sm text-neutral-100'

type Turn = { question: string; answer: string }

export function AskBox({ ask, onOpen }: { ask: (question: string, history: Turn[]) => Promise<ChronicleAIResponse>; onOpen: (id: string) => void }) {
  const [history, setHistory] = useState<Turn[]>([])
  const [question, setQuestion] = useState('')
  const [pending, setPending] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const send = () => {
    const q = question.trim()
    if (!q || pending) return
    setPending(q)
    setError(null)
    void ask(q, history)
      .then((r) => {
        if (r.ok) {
          setHistory((h) => [...h, { question: q, answer: r.text }])
          setQuestion('')
        } else setError(r.error)
      })
      .catch((e: unknown) => setError(String((e as Error)?.message ?? e)))
      .finally(() => setPending(null))
  }
  return (
    <section className="flex flex-col gap-2">
      <h3 className="font-semibold">Ask the chronicler</h3>
      {history.map((t, i) => (
        <div key={i} className="rounded border border-neutral-800 p-2">
          <p className="text-xs font-medium text-amber-200">{t.question}</p>
          <ChronicleText text={t.answer} onOpen={onOpen} className="mt-1 text-neutral-200" />
        </div>
      ))}
      {pending && <p className="text-xs text-neutral-400">“{pending}”: Claude is reading the chronicle…</p>}
      {error && <p className="text-xs font-medium text-red-400">No answer: {error}</p>}
      <div className="flex flex-col gap-1">
        <textarea
          className={`${input} h-16`}
          placeholder="Why does Babylon distrust the Oxus? Who is Ninsun-iddin? What happened to the Minoans?"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) send()
          }}
        />
        <div className="flex flex-wrap items-center gap-2">
          <button className={button} disabled={!!pending || !question.trim()} onClick={send}>
            {pending ? 'Asking…' : 'Ask'}
          </button>
          {history.length > 0 && !pending && (
            <button className="text-xs text-neutral-400 underline hover:text-neutral-200" onClick={() => setHistory([])}>
              Start a new conversation
            </button>
          )}
          <span className="text-xs text-neutral-500">Answers are only shown here, not kept in the game.</span>
        </div>
      </div>
    </section>
  )
}
