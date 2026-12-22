// The encyclopedia of the world: a wiki-style window over the chronicle.
// The articles are the chronicle's entities (people, empires, places, items,
// threads), listed and searchable on the left. Opening one that has no
// article yet has Claude write it on the server (while the automatic
// narrative is on, chronicleAI.ts AUTOMATIC_NARRATIVE; else on a click), in the style of a historical
// Wikipedia article (chronicleAI.ts articleRequest), and the game keeps it
// (CHRONICLE_ARTICLE) so every player reads the same one and it is paid for
// once. An article that later chapters have added to offers an update; nothing
// is rewritten on its own. Illustrations are not generated here: each article
// carries captions with ready-made prompts to take to ChatGPT.
//
// It looks like an encyclopedia site on purpose (Lior, 8 Dec 2026: "make
// the wikipedia section truly look like wikipedia"): a white page, serif
// headings, blue links to entries that have an article and red ones to entries
// that don't yet, an infobox, a contents box, image frames (holding the
// prompts), categories and a last-edited line. Its own name and no logo, so
// it borrows the look and not the brand.

import { copyText } from '../copyText.ts'
import { useEffect, useMemo, useState } from 'react'
import { WikiInline, WikiMarkdown } from './WikiMarkdown.tsx'
import { AUTOMATIC_NARRATIVE, REQUEST_MAX, articleHistory, articleRequest, articleStatus, latestArticles } from '../../chronicleAI.ts'
import { entityDirectory, indexEntries, indexGroup, type IndexEntry, type IndexGroup } from '../../chronicleIndex.ts'
import type { GameState } from '../../rules.ts'
import type { GameAction, PlayerId } from '../../types.ts'
import { cachedFeed, lastFeed } from '../chronicleFeedCache.ts'
import { PictureIcon } from '../icons.tsx'
import type { AskClaude } from './autoChapter.ts'
import { useBackgroundWrite } from './backgroundWrite.ts'

const GROUPS: { id: IndexGroup; label: string; category: string }[] = [
  { id: 'empires', label: 'Empires', category: 'Empires' },
  { id: 'people', label: 'People', category: 'People' },
  { id: 'places', label: 'Places', category: 'Places' },
  { id: 'items', label: 'Items', category: 'Objects and artefacts' },
  { id: 'events', label: 'Events', category: 'Battles and events' },
  { id: 'threads', label: 'Threads', category: 'Stories and threads' },
]

// The encyclopedia's own palette: page, rules, links (blue = has an article, red = not yet), muted text.
const SERIF = "'Linux Libertine', 'Georgia', 'Times', serif"
const SANS = "-apple-system, 'Segoe UI', 'Helvetica Neue', 'Arial', sans-serif"
const BLUE = 'text-[#3366cc] hover:underline visited:text-[#795cb2]'
const RED = 'text-[#d73333] hover:underline'
const RULE = 'border-[#a2a9b1]'
const BOX = 'border border-[#a2a9b1] bg-[#f8f9fa]'
const MUTED = 'text-[#54595d]'

export function WikiWindow({ state, me, askClaude, onClose, start = null, uploadImage = null, onAction = null }: { state: GameState; me: PlayerId | null; askClaude: AskClaude | null; onClose: () => void; start?: string | null; uploadImage?: UploadImage | null; onAction?: ((a: GameAction) => void) | null }) {
  const feed = lastFeed(state.gameId) ?? undefined
  const names = useMemo(() => entityDirectory(state, feed), [state, feed])
  const articles = latestArticles(state)
  // The index (entities in the chapters' scenes), plus pages asked for by name that have an article now.
  const entries = useMemo(() => {
    const out = indexEntries(state, feed)
    const listed = new Set(Object.values(out).flatMap((l) => l.map((e) => e.id)))
    for (const a of latestArticles(state)) if (!listed.has(a.entityId)) out[indexGroup(a.entityId)].push({ id: a.entityId, name: a.title, scenes: 0 } satisfies IndexEntry)
    return out
  }, [state, feed])
  // Titles of pages asked for by name that have no entity behind them yet ("Battle of Tel Ashur").
  const [asked, setAsked] = useState<Record<string, string>>({})
  const [query, setQuery] = useState('')
  // On a phone the index can't sit beside the article, so it opens in its place (Lior, 13 Dec 2026: it was cut off).
  const [indexOpen, setIndexOpen] = useState(false)
  const [history, setHistory] = useState<string[]>(() => {
    const first = start ?? GROUPS.map((g) => entries[g.id][0]?.id).find(Boolean)
    return first ? [first] : []
  })
  const current = history[history.length - 1] ?? null
  const open = (id: string) => {
    setQuery('')
    setIndexOpen(false)
    setHistory((h) => (h[h.length - 1] === id ? h : [...h, id]))
  }
  const name = (id: string) => names.get(id)?.name ?? articles.find((a) => a.entityId === id)?.title ?? asked[id] ?? id
  const create = (title: string) => {
    const id = `event:${pageSlug(title)}`
    setAsked((m) => ({ ...m, [id]: title.trim() }))
    open(id)
  }
  const results = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return null
    const hits = new Map<string, { id: string; name: string }>()
    for (const e of names.values()) if (e.name.toLowerCase().includes(q) || e.id.toLowerCase().includes(q)) hits.set(e.id, { id: e.id, name: e.name })
    for (const a of latestArticles(state)) if (a.title.toLowerCase().includes(q)) hits.set(a.entityId, { id: a.entityId, name: a.title })
    return [...hits.values()].slice(0, 80)
  }, [query, names, state])
  const withArticle = new Set(articles.map((a) => a.entityId))
  const linkClass = (id: string) => (withArticle.has(id) ? BLUE : RED)
  const groupOf = (id: string) => GROUPS.find((g) => entries[g.id].some((e) => e.id === id)) ?? null
  const random = () => {
    const all = GROUPS.flatMap((g) => entries[g.id])
    if (all.length) open(all[Math.floor(Math.random() * all.length)].id)
  }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Not while writing what a rewrite should change: the window would close on it and lose it.
      if (e.key === 'Escape' && (e.target as HTMLElement | null)?.tagName !== 'TEXTAREA') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  const sideLink = (id: string, label: string) => (
    <li key={id} className="leading-snug">
      <button type="button" className={`text-left text-[13px] ${id === current ? 'font-semibold text-[#202122]' : linkClass(id)}`} onClick={() => open(id)} title={withArticle.has(id) ? label : `${label} (no article yet)`}>
        {label}
      </button>
    </li>
  )
  return (
    <div className="fixed inset-0 z-50 flex items-stretch justify-center bg-black/70 p-0 sm:p-4" data-keys-pause onClick={onClose}>
      <div className="flex w-full max-w-7xl flex-col overflow-hidden bg-white text-[#202122] shadow-2xl sm:rounded" style={{ fontFamily: SANS }} onClick={(e) => e.stopPropagation()}>
        <header className={`flex flex-wrap items-center gap-3 border-b ${RULE} px-4 py-2`}>
          <button type="button" className="text-left" onClick={() => setHistory((h) => (h.length ? [h[0]] : h))} title="Main page">
            <div className="text-xl leading-none tracking-wide" style={{ fontFamily: SERIF }}>
              T<span className="text-base">HE</span> C<span className="text-base">HRONICLE</span>
            </div>
            <div className={`text-[11px] ${MUTED}`}>The Encyclopedia of the World</div>
          </button>
          <form
            className="order-last flex w-full min-w-0 sm:order-none sm:w-auto sm:min-w-[12rem] sm:max-w-md sm:flex-1"
            onSubmit={(e) => {
              e.preventDefault()
              if (results?.length) open(results[0].id)
            }}
          >
            <input className={`min-w-0 flex-1 border ${RULE} px-2 py-1 text-sm outline-none focus:border-[#3366cc]`} placeholder="Search The Chronicle" value={query} onChange={(e) => setQuery(e.target.value)} />
            <button type="submit" className={`border border-l-0 ${RULE} bg-[#f8f9fa] px-3 text-sm hover:bg-white`}>
              Search
            </button>
          </form>
          <div className="ml-auto flex items-center gap-3 text-[13px]">
            <button type="button" className={`md:hidden ${indexOpen ? 'font-semibold text-[#202122]' : BLUE}`} onClick={() => (setQuery(''), setIndexOpen(!indexOpen))}>
              Index
            </button>
            <button type="button" className={`${BLUE} disabled:text-[#a2a9b1] disabled:no-underline`} disabled={history.length < 2} onClick={() => setHistory((h) => h.slice(0, -1))}>
              ← Back
            </button>
            <button type="button" className={BLUE} onClick={onClose}>
              Close
            </button>
          </div>
        </header>
        <div className="flex min-h-0 flex-1">
          <nav className={`${indexOpen && !results ? 'block w-full' : 'hidden'} shrink-0 overflow-auto px-4 py-3 md:block md:w-48`}>
            <ul className="mb-3 space-y-0.5 text-[13px]">
              <li>
                <button type="button" className={BLUE} onClick={random}>
                  Random article
                </button>
              </li>
              <li className={MUTED}>{withArticle.size} article(s) written</li>
            </ul>
            {GROUPS.filter((g) => entries[g.id].length).map((g) => (
              <div key={g.id} className="mb-3">
                <h3 className={`mb-1 border-b ${RULE} pb-0.5 text-[12px] ${MUTED}`}>{g.label}</h3>
                <ul className="space-y-0.5">{entries[g.id].map((e) => sideLink(e.id, e.name))}</ul>
              </div>
            ))}
            {GROUPS.every((g) => !entries[g.id].length) && <p className={`text-[13px] ${MUTED}`}>The encyclopedia fills as chapters are written.</p>}
          </nav>
          <main className={`${indexOpen && !results ? 'hidden md:block' : ''} min-w-0 flex-1 overflow-auto px-4 py-3 sm:px-8`}>
            {results ? (
              <SearchResults query={query} results={results} linkClass={linkClass} onOpen={open} onCreate={create} canCreate={!!askClaude && !!me && state.status === 'active'} />
            ) : current ? (
              <Article key={current} state={state} id={current} title={asked[current] ?? null} name={name} me={me} askClaude={askClaude} uploadImage={uploadImage} onAction={onAction} onOpen={open} linkClass={linkClass} category={groupOf(current)?.category ?? null} />
            ) : (
              <p className={`text-sm ${MUTED}`}>Nothing to read yet.</p>
            )}
          </main>
        </div>
      </div>
    </div>
  )
}

/** A page id from a title: `Battle of Tel Ashur` -> `battle-of-tel-ashur`. */
function pageSlug(title: string): string {
  return (
    title
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 80) || 'page'
  )
}

function SearchResults({ query, results, linkClass, onOpen, onCreate, canCreate }: { query: string; results: { id: string; name: string }[]; linkClass: (id: string) => string; onOpen: (id: string) => void; onCreate: (title: string) => void; canCreate: boolean }) {
  const exact = results.some((r) => r.name.trim().toLowerCase() === query.trim().toLowerCase())
  return (
    <div>
      <h1 className={`mb-3 border-b ${RULE} pb-1 text-[1.8em]`} style={{ fontFamily: SERIF }}>
        Search results
      </h1>
      {canCreate && !exact && query.trim().length >= 3 && (
        <p className="mb-3 text-sm">
          <b>
            Create the page “
            <button type="button" className={RED} onClick={() => onCreate(query)}>
              {query.trim()}
            </button>
            ” on The Chronicle.
          </b>{' '}
          <span className={MUTED}>Claude writes it from what the chapters say about it: a battle, a siege, a treaty, anything the story names.</span>
        </p>
      )}
      {results.length ? (
        <ul className="space-y-2 text-sm">
          {results.map((r) => (
            <li key={r.id}>
              <button type="button" className={`text-base ${linkClass(r.id)}`} onClick={() => onOpen(r.id)}>
                {r.name}
              </button>
              <div className={`text-xs ${MUTED}`}>{r.id}</div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm">
          There were no results matching the query “{query}”.
        </p>
      )}
    </div>
  )
}

/** A section's text (Markdown, WikiMarkdown.tsx), links live. */
function Paragraphs({ text, onOpen, linkClass }: { text: string; onOpen: (id: string) => void; linkClass: (id: string) => string }) {
  return <WikiMarkdown text={text} onOpen={onOpen} linkClass={linkClass} serif={SERIF} />
}

const slug = (heading: string, i: number) => `s${i}-${heading.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`

function Article({ state, id, title, name, me, askClaude, uploadImage, onAction, onOpen, linkClass, category }: { state: GameState; id: string; title: string | null; name: (id: string) => string; me: PlayerId | null; askClaude: AskClaude | null; uploadImage: UploadImage | null; onAction: ((a: GameAction) => void) | null; onOpen: (id: string) => void; linkClass: (id: string) => string; category: string | null }) {
  const { article: latest, outOfDate } = articleStatus(state, id)
  const history = articleHistory(state, id)
  const [view, setView] = useState<'read' | 'history'>('read')
  // An earlier revision being read (its seq), or null for the current one.
  const [revSeq, setRevSeq] = useState<number | null>(null)
  const article = revSeq !== null ? (history.find((a) => a.seq === revSeq) ?? latest) : latest
  const old = !!latest && !!article && article.seq !== latest.seq
  const [copied, setCopied] = useState<number | null>(null)
  const canWrite = !!askClaude && !!me && state.status === 'active'
  // Claude writes in the background: busy until a newer revision arrives (backgroundWrite.ts).
  const { busy, error, start } = useBackgroundWrite(`article|${state.gameId}|${id}`, latest?.seq ?? null)
  // Rewrite: an optional wish for what should change, sent with the current revision.
  const [asking, setAsking] = useState(false)
  const [wish, setWish] = useState('')
  // Copy prompt: the same request Claude would get (minus the other players' private notes, which only the server adds), to paste into any chat.
  const [promptCopied, setPromptCopied] = useState(false)
  const copyPrompt = (request?: string) => {
    const req = articleRequest(state, id, { feed: cachedFeed(state), title: title ?? name(id), request })
    const text = `${req.system}\n\n${req.prompt}`
    void copyText(text).then(
      () => {
        setPromptCopied(true)
        setTimeout(() => setPromptCopied(false), 2500)
      },
      () => copyByHand(text),
    )
  }
  const write = (request?: string) => {
    if (!askClaude || busy) return
    setAsking(false)
    setWish('')
    start(() => askClaude(articleRequest(state, id, { feed: cachedFeed(state), title: title ?? name(id), request })))
  }
  // Opening an entry with no article has Claude write one, while the automatic narrative is on (chronicleAI.ts); else its "Write this article" link does.
  useEffect(() => {
    if (AUTOMATIC_NARRATIVE && !article && canWrite && !busy) write()
  }, [id]) // eslint-disable-line react-hooks/exhaustive-deps
  // Pictures: paste (anywhere in the article: into the chosen frame, else the first empty one), drop or choose a file.
  const canPut = !!uploadImage && !!onAction && !!me && !old
  const [chosen, setChosen] = useState<number | null>(null)
  const [putting, setPutting] = useState<number | null>(null)
  const [putError, setPutError] = useState<string | null>(null)
  const put = (i: number, file: Blob) => {
    if (!uploadImage || !onAction || !me || putting !== null) return
    if (!file.type.startsWith('image/')) return setPutError('That isn’t a picture.')
    setPutting(i)
    setPutError(null)
    void shrinkImage(file)
      .then((small) => uploadImage(small))
      .then((r) => (r.ok ? onAction({ type: 'CHRONICLE_IMAGE', playerId: me, entityId: id, media: i, url: r.url } as GameAction) : setPutError(`Couldn’t store the picture: ${r.error}`)))
      .catch((e: unknown) => setPutError(`Couldn’t store the picture: ${String((e as Error)?.message ?? e)}`))
      .finally(() => setPutting(null))
  }
  const media = article?.media ?? []
  useEffect(() => {
    if (!canPut || !media.length) return
    const onPaste = (e: ClipboardEvent) => {
      const file = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith('image/'))
      if (!file) return
      e.preventDefault()
      const empty = media.findIndex((m) => !m.image)
      put(chosen ?? (empty >= 0 ? empty : 0), file)
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }) // eslint-disable-line react-hooks/exhaustive-deps
  const frame = (i: number, m: { caption: string; prompt: string; image?: string }) => (
    <ImageFrame caption={m.caption} image={m.image ?? null} onCopy={() => copy(i, m.prompt)} copied={copied === i} canPut={canPut} chosen={chosen === i} onChoose={() => setChosen(i)} putting={putting === i} onFile={(f) => put(i, f)} />
  )
  const copy = (i: number, prompt: string) => {
    void copyText(prompt).then(
      () => setCopied(i),
      () => copyByHand(prompt),
    )
  }
  const tabs = (
    <div className={`mb-1 flex items-end justify-between border-b ${RULE} text-[13px]`}>
      <div className="flex gap-4">
        <span className="-mb-px border-b-2 border-[#202122] pb-1">Article</span>
        <span className={`pb-1 ${MUTED}`} title="The players’ table talk is in the chat">
          Talk
        </span>
      </div>
      <div className="flex gap-4">
        <button type="button" className={view === 'read' && !old ? '-mb-px border-b-2 border-[#202122] pb-1' : `pb-1 ${BLUE}`} onClick={() => (setView('read'), setRevSeq(null))}>
          Read
        </button>
        {canWrite && (
          <button type="button" className={asking ? '-mb-px border-b-2 border-[#202122] pb-1' : `pb-1 ${BLUE} disabled:text-[#a2a9b1]`} disabled={busy} onClick={() => (latest ? (setAsking(!asking), setView('read'), setRevSeq(null)) : write())}>
            {busy ? 'Writing…' : latest ? 'Rewrite' : 'Create'}
          </button>
        )}
        <button type="button" className={`pb-1 ${BLUE}`} title="Copy the prompt that writes this article, to paste into Claude or another chat" onClick={() => copyPrompt(asking ? wish : undefined)}>
          {promptCopied ? 'Prompt copied' : 'Copy prompt'}
        </button>
        {history.length > 0 && (
          <button type="button" className={view === 'history' ? '-mb-px border-b-2 border-[#202122] pb-1' : `pb-1 ${BLUE}`} onClick={() => setView('history')}>
            View history
          </button>
        )}
      </div>
    </div>
  )
  if (!article) {
    return (
      <div>
        {tabs}
        <h1 className={`mb-1 border-b ${RULE} pb-1 text-[1.8em] leading-tight`} style={{ fontFamily: SERIF }}>
          {name(id)}
        </h1>
        <div className={`${BOX} my-3 border-l-4 border-l-[#36c] px-3 py-2 text-sm`}>
          {busy ? (
            <p>The Chronicle does not have an article with this exact name yet. Claude is writing it from the chronicle now; it appears here when it is done, usually within a minute or two. You can keep browsing meanwhile.</p>
          ) : canWrite ? (
            <p>
              The Chronicle does not have an article with this exact name.{' '}
              <button type="button" className={RED} onClick={() => write()}>
                Write this article
              </button>
              .
            </p>
          ) : (
            <p>The Chronicle does not have an article with this exact name.</p>
          )}
        </div>
        {error && <p className="text-sm text-[#d73333]">Couldn’t write it: {error}</p>}
      </div>
    )
  }
  if (view === 'history' && latest) {
    const player = (p: string) => state.players.find((x) => x.id === p)?.displayName ?? p
    const summary = (a: (typeof history)[number], i: number) => {
      const prev = history[i - 1]
      if (a.request) return `Rewritten: “${a.request}”`
      if (!prev) return i === 0 && history.length > 1 ? 'Created (earlier revisions not kept)' : 'Created'
      return a.chapters > prev.chapters ? `Updated with chapter${a.chapters - prev.chapters > 1 ? `s ${prev.chapters + 1}–${a.chapters}` : ` ${a.chapters}`}` : 'Rewritten from the same chapters'
    }
    const size = (a: (typeof history)[number]) => [a.lead, ...a.sections.map((x) => x.text)].join('').length
    return (
      <div>
        {tabs}
        <h1 className={`border-b ${RULE} pb-1 text-[1.8em] leading-tight`} style={{ fontFamily: SERIF }}>
          {latest.title}: Revision history
        </h1>
        <p className={`mb-3 mt-1 text-[13px] ${MUTED}`}>Each revision was written by Claude from the chapters of its time, at a player’s request. The newest is first.</p>
        <ul className="space-y-1 text-[13px]">
          {history
            .map((a, i) => ({ a, i }))
            .reverse()
            .map(({ a, i }) => {
              const prev = history[i - 1]
              return (
                <li key={a.seq} className="leading-snug">
                  <span className={MUTED}>(</span>
                  {a.seq === latest.seq ? (
                    <span className={MUTED}>cur</span>
                  ) : (
                    <button type="button" className={BLUE} onClick={() => (setRevSeq(null), setView('read'))}>
                      cur
                    </button>
                  )}
                  <span className={MUTED}> | </span>
                  {prev ? (
                    <button type="button" className={BLUE} onClick={() => (setRevSeq(prev.seq), setView('read'))}>
                      prev
                    </button>
                  ) : (
                    <span className={MUTED}>prev</span>
                  )}
                  <span className={MUTED}>)</span>{' '}
                  <button type="button" className={BLUE} onClick={() => (setRevSeq(a.seq === latest.seq ? null : a.seq), setView('read'))}>
                    Turn {a.turn}, from {a.chapters} chapter{a.chapters === 1 ? '' : 's'}
                  </button>{' '}
                  <span>· requested by {player(a.author)}</span> <span className={MUTED}>· {size(a).toLocaleString('en')} characters</span> <i className={MUTED}>({summary(a, i)})</i>
                </li>
              )
            })}
        </ul>
      </div>
    )
  }
  const [lead, ...figures] = article.media
  return (
    <article>
      {tabs}
      <h1 className={`border-b ${RULE} pb-1 text-[1.8em] leading-tight`} style={{ fontFamily: SERIF }}>
        {article.title}
      </h1>
      <p className={`mb-3 mt-1 text-[13px] ${MUTED}`}>From The Chronicle, the encyclopedia of this world</p>
      {old && (
        <div className={`${BOX} mb-3 px-3 py-2 text-[13px]`}>
          This is an old revision of this page, as written in turn {article.turn} from the first {article.chapters} chapter(s). It may differ significantly from the{' '}
          <button type="button" className={BLUE} onClick={() => setRevSeq(null)}>
            current revision
          </button>
          .
        </div>
      )}
      {outOfDate && !old && (
        <div className={`${BOX} mb-3 flex items-center gap-3 border-l-4 border-l-[#fc3] px-3 py-2 text-[13px]`}>
          <span className="text-xl leading-none">⚠</span>
          <span>
            This article may need to be updated: chapters written since turn {article.turn} add to it.{' '}
            {canWrite && (
              <button type="button" className={BLUE} disabled={busy} onClick={() => write()}>
                {busy ? 'Updating…' : 'Update it now'}
              </button>
            )}
          </span>
        </div>
      )}
      {asking && canWrite && !busy && (
        <form
          className={`${BOX} mb-3 border-l-4 border-l-[#36c] px-3 py-2 text-[13px]`}
          onSubmit={(e) => {
            e.preventDefault()
            write(wish)
          }}
        >
          <label className="mb-1 block font-bold" htmlFor="wiki-regenerate">
            Rewrite this article
          </label>
          <p className={`mb-1 ${MUTED}`}>Claude writes it again from the chronicle. Say what should change, or leave it empty for a fresh draft. The current version stays in the history.</p>
          <textarea
            id="wiki-regenerate"
            className={`w-full rounded-sm border ${RULE} bg-white p-1.5`}
            rows={2}
            maxLength={REQUEST_MAX}
            placeholder="e.g. shorter; more on its rulers; drop the gallery"
            value={wish}
            onChange={(e) => setWish(e.target.value)}
          />
          <div className="mt-1 flex gap-3">
            <button type="submit" className="rounded-sm border border-[#36c] bg-[#36c] px-3 py-0.5 text-white">
              Rewrite
            </button>
            <button type="button" className={BLUE} onClick={() => copyPrompt(wish)}>
              {promptCopied ? 'Prompt copied' : 'Copy prompt instead'}
            </button>
            <button type="button" className={BLUE} onClick={() => setAsking(false)}>
              Cancel
            </button>
          </div>
        </form>
      )}
      {busy && <p className={`mb-2 text-[13px] ${MUTED}`}>Claude is writing a new revision; it replaces this one when it is done, usually within a minute or two.</p>}
      {error && <p className="mb-2 text-sm text-[#d73333]">Couldn’t write it: {error}</p>}
      {putError && <p className="mb-2 text-sm text-[#d73333]">{putError}</p>}
      {(article.infobox.length > 0 || lead) && (
        <table className={`mb-3 w-full border-separate border-spacing-y-1 ${BOX} p-1.5 text-[12.3px] leading-snug sm:float-right sm:ml-4 sm:w-[22em]`}>
          <caption className="pb-1 text-center text-[15px] font-bold">{article.title}</caption>
          <tbody>
            {lead && (
              <tr>
                <td colSpan={2} className="text-center">
                  {frame(0, lead)}
                </td>
              </tr>
            )}
            {article.infobox.map(([k, v], i) => (
              <tr key={i} className="align-top">
                <th className="w-[40%] pr-2 text-left font-bold">{k}</th>
                <td>
                  <WikiInline text={v} onOpen={onOpen} linkClass={linkClass} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {article.lead && <Paragraphs text={article.lead} onOpen={onOpen} linkClass={linkClass} />}
      {article.sections.length >= 3 && (
        <div className={`${BOX} my-3 inline-block px-3 py-2 text-[13px]`}>
          <div className="mb-1 text-center font-bold">Contents</div>
          <ol className="space-y-0.5">
            {article.sections.map((s, i) => (
              <li key={i}>
                <a href={`#${slug(s.heading, i)}`} className={BLUE} onClick={(e) => (e.preventDefault(), document.getElementById(slug(s.heading, i))?.scrollIntoView({ behavior: 'smooth' }))}>
                  <span className="mr-1.5 text-[#202122]">{i + 1}</span>
                  {s.heading}
                </a>
              </li>
            ))}
          </ol>
        </div>
      )}
      {article.sections.map((s, i) => (
        <section key={i}>
          <h2 id={slug(s.heading, i)} className={`mb-2 mt-5 overflow-hidden border-b ${RULE} pb-0.5 text-[1.5em] leading-tight`} style={{ fontFamily: SERIF }}>
            {s.heading}
          </h2>
          {figures[i] && (
            <div className="mb-2 ml-4 w-[220px] sm:float-right">
              {frame(i + 1, figures[i])}
            </div>
          )}
          <Paragraphs text={s.text} onOpen={onOpen} linkClass={linkClass} />
        </section>
      ))}
      {figures.length > article.sections.length && (
        <section className="clear-both">
          <h2 className={`mb-2 mt-5 overflow-hidden border-b ${RULE} pb-0.5 text-[1.5em]`} style={{ fontFamily: SERIF }}>
            Gallery
          </h2>
          <div className="flex flex-wrap gap-3">
            {figures.slice(article.sections.length).map((m, j) => {
              const i = article.sections.length + j + 1
              return (
                <div key={i} className="w-[200px]">
                  {frame(i, m)}
                </div>
              )
            })}
          </div>
        </section>
      )}
      {article.seeAlso.length > 0 && (
        <section className="clear-both">
          <h2 className={`mb-2 mt-5 overflow-hidden border-b ${RULE} pb-0.5 text-[1.5em]`} style={{ fontFamily: SERIF }}>
            See also
          </h2>
          <ul className="list-disc pl-6 text-[14px]">
            {article.seeAlso.map((x) => (
              <li key={x}>
                <button type="button" className={linkClass(x)} onClick={() => onOpen(x)}>
                  {name(x)}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {(article.references?.length ?? 0) > 0 && (
        <section className="clear-both">
          <h2 className={`mb-2 mt-5 overflow-hidden border-b ${RULE} pb-0.5 text-[1.5em]`} style={{ fontFamily: SERIF }}>
            References
          </h2>
          <ol className="list-decimal pl-8 text-[12.6px] leading-snug">
            {article.references!.map((r, i) => (
              <li key={i} id={`cite-note-${i + 1}`} className="mb-0.5">
                <WikiInline text={r} onOpen={onOpen} linkClass={linkClass} />
              </li>
            ))}
          </ol>
        </section>
      )}
      <div className={`clear-both mt-6 ${BOX} px-2 py-1 text-[12.3px]`}>
        <span className="font-semibold">Categories</span>: <span className={BLUE}>{category ?? 'Uncategorised'}</span> | <span className={BLUE}>Written in turn {article.turn}</span>
        {article.media.length > 0 && (
          <>
            {' '}
            | <span className={BLUE}>Articles with image prompts</span>
          </>
        )}
      </div>
      <p className={`mt-3 border-t ${RULE} pt-2 text-[12px] ${MUTED}`}>
        This page was last written in turn {article.turn}, from the first {article.chapters} chapter(s) of the chronicle. Images are not drawn here: each frame holds a prompt to copy into ChatGPT.
      </p>
    </article>
  )
}

/** When the browser won't copy, show the text in a box the player can select and copy themselves. */
function copyByHand(text: string) {
  window.prompt('Copy this text:', text)
}

/** A picture frame: the picture a player put in, or a placeholder offering the ChatGPT prompt; players can paste, drop or choose a picture into it. */
function ImageFrame({ caption, image, onCopy, copied, canPut, chosen, onChoose, putting, onFile }: { caption: string; image: string | null; onCopy: () => void; copied: boolean; canPut: boolean; chosen: boolean; onChoose: () => void; putting: boolean; onFile: (file: File) => void }) {
  const [over, setOver] = useState(false)
  return (
    <figure
      className={`${BOX} p-1 text-left ${chosen ? 'outline outline-2 outline-[#36c]' : ''} ${over ? 'bg-[#eaf3ff]' : ''}`}
      onClick={canPut ? onChoose : undefined}
      onDragOver={canPut ? (e) => (e.preventDefault(), setOver(true)) : undefined}
      onDragLeave={() => setOver(false)}
      onDrop={
        canPut
          ? (e) => {
              e.preventDefault()
              setOver(false)
              const file = [...e.dataTransfer.files].find((f) => f.type.startsWith('image/'))
              if (file) onFile(file)
            }
          : undefined
      }
    >
      {image ? (
        <a href={image} target="_blank" rel="noreferrer" title="Open the picture">
          <img src={image} alt={caption} className="block w-full border border-[#c8ccd1]" loading="lazy" />
        </a>
      ) : (
        <button type="button" onClick={onCopy} className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-1 border border-dashed border-[#c8ccd1] bg-[#eaecf0] px-2 text-center text-[12px] text-[#54595d] hover:bg-[#dfe2e7]" title="Copy this image’s prompt for ChatGPT">
          <PictureIcon className="h-7 w-7" />
          {putting ? 'Storing the picture…' : copied ? 'Copied: paste it into ChatGPT, then paste the picture back here' : 'Copy image prompt for ChatGPT'}
        </button>
      )}
      <figcaption className="px-0.5 pt-1 text-[12px] leading-snug">{caption}</figcaption>
      {canPut && (
        <div className={`flex items-center gap-2 px-0.5 pt-0.5 text-[11px] ${MUTED}`}>
          {image && (
            <button type="button" className={BLUE} onClick={onCopy}>
              {copied ? 'Prompt copied' : 'Prompt'}
            </button>
          )}
          <label className={`cursor-pointer ${BLUE}`}>
            {putting ? 'Storing…' : image ? 'Replace' : 'Choose a picture'}
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (file) onFile(file)
                e.target.value = ''
              }}
            />
          </label>
          <span>{chosen ? '· Ctrl+V pastes here' : '· or paste / drop'}</span>
        </div>
      )}
    </figure>
  )
}

/** A pasted picture made web-sized: at most 1600 px wide or high, as WebP (the original when the browser can't). */
async function shrinkImage(file: Blob): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file)
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(bitmap.width * scale)
    canvas.height = Math.round(bitmap.height * scale)
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    const out = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', 0.85))
    return out && out.type === 'image/webp' ? out : file
  } catch {
    return file
  }
}

/** The platform's picture store (PlatformSlots.uploadImage). */
export type UploadImage = (image: Blob) => Promise<{ ok: true; url: string } | { ok: false; error: string }>
