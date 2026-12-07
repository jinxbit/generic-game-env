// The encyclopedia of the world: a wiki-style window over the chronicle.
// The articles are the chronicle's entities (people, empires, places, items,
// threads), listed and searchable on the left. Opening one that has no
// article yet has Claude write it on the server, in the style of a historical
// Wikipedia article (chronicleAI.ts articleRequest), and the game keeps it
// (CHRONICLE_ARTICLE) so every player reads the same one and it is paid for
// once. An article that later chapters have added to offers an update; nothing
// is rewritten on its own. Illustrations are not generated here: each article
// carries captions with ready-made prompts to take to ChatGPT.

import { useEffect, useMemo, useState } from 'react'
import { articleRequest, articleStatus } from '../../chronicleAI.ts'
import { entityDirectory, indexEntries, type IndexGroup } from '../../chronicleIndex.ts'
import type { GameState } from '../../rules.ts'
import type { PlayerId } from '../../types.ts'
import { cachedFeed, lastFeed } from '../chronicleFeedCache.ts'
import type { AskClaude } from './autoChapter.ts'
import { ChronicleText, EntityChip } from './ChronicleText.tsx'

const GROUPS: { id: IndexGroup; label: string }[] = [
  { id: 'empires', label: 'Empires' },
  { id: 'people', label: 'People' },
  { id: 'places', label: 'Places' },
  { id: 'items', label: 'Items' },
  { id: 'threads', label: 'Threads' },
]

const button = 'rounded bg-amber-700 px-3 py-1 text-sm font-medium text-white hover:bg-amber-600 disabled:opacity-40'

/** Articles being written, per game and entity: shared by every open window, so browsing back and forth asks once. */
const writing = new Map<string, Promise<string | null>>()

export function WikiWindow({ state, me, askClaude, onClose, start = null }: { state: GameState; me: PlayerId | null; askClaude: AskClaude | null; onClose: () => void; start?: string | null }) {
  const feed = lastFeed(state.gameId) ?? undefined
  const names = useMemo(() => entityDirectory(state, feed), [state, feed])
  const entries = useMemo(() => indexEntries(state, feed), [state, feed])
  const [query, setQuery] = useState('')
  const [history, setHistory] = useState<string[]>(() => {
    const first = start ?? GROUPS.map((g) => entries[g.id][0]?.id).find(Boolean)
    return first ? [first] : []
  })
  const current = history[history.length - 1] ?? null
  const open = (id: string) => setHistory((h) => (h[h.length - 1] === id ? h : [...h, id]))
  const name = (id: string) => names.get(id)?.name ?? id
  const results = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return null
    return [...names.values()].filter((e) => e.name.toLowerCase().includes(q) || e.id.toLowerCase().includes(q)).slice(0, 80)
  }, [query, names])
  const withArticle = new Set((state.game.chronicleArticles ?? []).map((a) => a.entityId))
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  const listItem = (id: string, label: string) => (
    <li key={id}>
      <button type="button" className={`w-full truncate rounded px-1 text-left text-xs hover:bg-neutral-800 ${id === current ? 'bg-neutral-800 text-amber-200' : withArticle.has(id) ? 'text-sky-300' : 'text-neutral-400'}`} onClick={() => open(id)} title={withArticle.has(id) ? 'Has an article' : 'No article yet'}>
        {label}
      </button>
    </li>
  )
  return (
    <div className="fixed inset-0 z-50 flex items-stretch justify-center bg-black/70 p-2 sm:p-6" onClick={onClose}>
      <div className="flex w-full max-w-6xl flex-col overflow-hidden rounded-lg border border-neutral-700 bg-neutral-950 text-neutral-200 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <header className="flex items-center gap-2 border-b border-neutral-800 px-3 py-2">
          <button type="button" className="rounded border border-neutral-700 px-2 py-0.5 text-xs disabled:opacity-30" disabled={history.length < 2} onClick={() => setHistory((h) => h.slice(0, -1))} title="Back">
            ←
          </button>
          <h2 className="font-serif text-lg text-amber-100">The Encyclopedia of the World</h2>
          <span className="ml-auto text-xs text-neutral-500">{withArticle.size} article(s)</span>
          <button type="button" className="rounded border border-neutral-700 px-2 py-0.5 text-xs hover:border-neutral-500" onClick={onClose}>
            Close
          </button>
        </header>
        <div className="flex min-h-0 flex-1">
          <nav className="flex w-56 shrink-0 flex-col gap-2 overflow-auto border-r border-neutral-800 p-2">
            <input className="rounded border border-neutral-700 bg-neutral-900 px-2 py-1 text-xs text-neutral-100" placeholder="Search the encyclopedia…" value={query} onChange={(e) => setQuery(e.target.value)} />
            {results ? (
              <ul>{results.map((e) => listItem(e.id, e.name))}</ul>
            ) : (
              GROUPS.filter((g) => entries[g.id].length).map((g) => (
                <div key={g.id}>
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-neutral-500">{g.label}</h3>
                  <ul>{entries[g.id].map((e) => listItem(e.id, e.name))}</ul>
                </div>
              ))
            )}
            {!results && GROUPS.every((g) => !entries[g.id].length) && <p className="text-xs text-neutral-500">The encyclopedia fills as chapters are written.</p>}
          </nav>
          <main className="min-w-0 flex-1 overflow-auto p-4">
            {current ? <Article key={current} state={state} id={current} name={name} me={me} askClaude={askClaude} onOpen={open} /> : <p className="text-sm text-neutral-500">Nothing to read yet.</p>}
          </main>
        </div>
      </div>
    </div>
  )
}

function Article({ state, id, name, me, askClaude, onOpen }: { state: GameState; id: string; name: (id: string) => string; me: PlayerId | null; askClaude: AskClaude | null; onOpen: (id: string) => void }) {
  const { article, outOfDate } = articleStatus(state, id)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState<number | null>(null)
  const canWrite = !!askClaude && !!me && state.status === 'active'
  const write = () => {
    if (!askClaude) return
    const key = `${state.gameId}|${id}`
    let job = writing.get(key)
    if (!job) {
      job = askClaude(articleRequest(state, id, { feed: cachedFeed(state) }))
        .then((r) => (r.ok ? (r.stored ? null : r.note ?? 'it was written but not kept') : r.error))
        .catch((e: unknown) => String((e as Error)?.message ?? e))
        .finally(() => writing.delete(key))
      writing.set(key, job)
    }
    setBusy(true)
    setError(null)
    void job.then((why) => {
      setBusy(false)
      setError(why)
    })
  }
  // Opening an entry with no article has Claude write one.
  useEffect(() => {
    if (!article && canWrite && !writing.has(`${state.gameId}|${id}`)) write()
    else if (writing.has(`${state.gameId}|${id}`)) write()
  }, [id]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!article) {
    return (
      <div className="flex flex-col gap-2">
        <h1 className="font-serif text-2xl text-amber-100">{name(id)}</h1>
        {busy ? (
          <p className="text-sm text-neutral-400">Claude is writing this article from the chronicle… (usually under a minute)</p>
        ) : canWrite ? (
          <button className={`${button} self-start`} onClick={write}>
            Write this article
          </button>
        ) : (
          <p className="text-sm text-neutral-500">No article has been written yet.</p>
        )}
        {error && <p className="text-xs font-medium text-red-400">Couldn’t write it: {error}</p>}
      </div>
    )
  }
  return (
    <article className="flex flex-col gap-3 font-serif">
      <h1 className="border-b border-neutral-700 pb-1 text-2xl text-amber-100">{article.title}</h1>
      <p className="-mt-2 font-sans text-xs text-neutral-500">
        From the Encyclopedia of the World · written turn {article.turn}
        {outOfDate && <span className="ml-2 rounded bg-amber-900 px-1.5 text-amber-100">later chapters add to this</span>}
      </p>
      {article.infobox.length > 0 && (
        <table className="float-right mb-2 ml-4 w-64 border border-neutral-700 bg-neutral-900 font-sans text-xs sm:float-right">
          <caption className="bg-neutral-800 px-2 py-1 text-left font-semibold text-amber-200">{article.title}</caption>
          <tbody>
            {article.infobox.map(([k, v], i) => (
              <tr key={i} className="border-t border-neutral-800 align-top">
                <th className="px-2 py-1 text-left font-medium text-neutral-400">{k}</th>
                <td className="px-2 py-1">
                  <ChronicleText text={v} onOpen={onOpen} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {article.lead && <ChronicleText text={article.lead} onOpen={onOpen} className="text-neutral-200" />}
      {article.sections.map((s, i) => (
        <section key={i}>
          <h2 className="mb-1 border-b border-neutral-800 text-lg text-amber-100">{s.heading}</h2>
          <ChronicleText text={s.text} onOpen={onOpen} className="text-neutral-200" />
        </section>
      ))}
      {article.media.length > 0 && (
        <section className="clear-both font-sans">
          <h2 className="mb-1 border-b border-neutral-800 font-serif text-lg text-amber-100">Illustrations</h2>
          <p className="mb-2 text-xs text-neutral-500">Not drawn here: copy a prompt into ChatGPT to make the image.</p>
          <ul className="flex flex-col gap-2">
            {article.media.map((m, i) => (
              <li key={i} className="rounded border border-neutral-800 p-2 text-xs">
                <p className="italic text-neutral-300">{m.caption || `Illustration ${i + 1}`}</p>
                <p className="mt-1 text-neutral-500">{m.prompt}</p>
                <button
                  type="button"
                  className="mt-1 rounded border border-neutral-700 px-2 py-0.5 hover:border-neutral-500"
                  onClick={() => {
                    void navigator.clipboard?.writeText(m.prompt).then(() => setCopied(i))
                  }}
                >
                  {copied === i ? 'Copied: paste it into ChatGPT' : 'Copy prompt for ChatGPT'}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {article.seeAlso.length > 0 && (
        <section className="clear-both font-sans">
          <h2 className="mb-1 border-b border-neutral-800 font-serif text-lg text-amber-100">See also</h2>
          <div className="flex flex-wrap gap-1">
            {article.seeAlso.map((x) => (
              <EntityChip key={x} id={x} name={name(x)} onOpen={onOpen} />
            ))}
          </div>
        </section>
      )}
      {canWrite && (
        <div className="clear-both flex items-center gap-2 font-sans">
          <button className={outOfDate ? button : 'text-xs text-neutral-500 underline hover:text-neutral-300'} disabled={busy} onClick={write}>
            {busy ? 'Claude is rewriting…' : outOfDate ? 'Update with the later chapters' : 'Rewrite this article'}
          </button>
          {error && <span className="text-xs font-medium text-red-400">Couldn’t write it: {error}</span>}
        </div>
      )}
    </article>
  )
}
