// The Chronicle tab: the chapters written so far, the events since the last
// one, the game's chronicle notebook (cast, places, nicknames...), the
// players' journal, and the tools to continue the story — write a note
// (public, private, or in character), copy the chapter brief, which carries
// only the reference (rules, cards, places: chronicleRelevance.ts) new since
// the last chapter — with links for a brief carrying the whole reference so
// far (a new Claude chat) and for the full pack (with the table chat the
// platform hands over, PlatformSlots.chatLines; the
// feed is kept per game, view/chronicleFeedCache.ts, so a copy replays only
// what is new), paste
// Claude's reply back (chapter and updated notebook in one go), or edit the
// notebook by hand. Where the server has Claude (PlatformSlots.askClaude,
// chronicleAI.ts), a chapter is written after every round on its own
// (chronicle/autoChapter.ts), a button asks for one now, players can ask the
// chronicler questions, and the encyclopedia (chronicle/WikiWindow.tsx) has
// Claude write an article on whatever is opened. "Clear all" starts the
// chronicle over.
// Names in the chapters ([Name](id) links) and scene tags
// open follow pages (view/chronicle/FollowPage.tsx); the index lists and
// searches everyone and everything the chronicle is about; back and forward
// move through them.

import { useMemo, useState } from 'react'
import { chronicleExport, fixRequest, parseChronicleReply, storyExport } from '../chronicle.ts'
import { annalsMarkdown, annalsOf, parseAnnalsReply, pendingAnnals } from '../chronicleAnnals.ts'
import { NOTEBOOK_TEMPLATE } from '../chronicleGuide.ts'
import { estimateTokens, worldPack } from '../chronicleWorldPack.ts'
import type { GameState } from '../rules.ts'
import type { GameAction, PlayerId } from '../types.ts'
import type { ChronicleChatLine } from '@game-platform/sdk'
import { entityDirectory } from '../chronicleIndex.ts'
import { cachedFeed, lastFeed } from './chronicleFeedCache.ts'
import { ChronicleIndexView } from './chronicle/ChronicleIndexView.tsx'
import { ChronicleText, EntityChip } from './chronicle/ChronicleText.tsx'
import { FollowPage } from './chronicle/FollowPage.tsx'
import { askRequest, autoChronicleOn } from '../chronicleAI.ts'
import { identitiesOn } from '../chronicleIdentities.ts'
import { requestChapter, type AskClaude } from './chronicle/autoChapter.ts'
import { AskBox } from './chronicle/AskBox.tsx'
import { WikiWindow, type UploadImage } from './chronicle/WikiWindow.tsx'
import { ConnectBox } from './chronicle/ConnectBox.tsx'

const input = 'rounded border border-neutral-700 bg-neutral-900 px-2 py-1 text-sm text-neutral-100'
const navButton = 'rounded border border-neutral-700 px-2 py-0.5 text-xs text-neutral-300 hover:border-neutral-500 disabled:opacity-30'
const navOn = 'rounded bg-amber-700 px-2 py-0.5 text-xs text-white'
const button = 'rounded bg-amber-700 px-3 py-1 text-sm font-medium text-white hover:bg-amber-600 disabled:opacity-40'

/**
 * `loadChat`: the room's chat for the export (PlatformSlots.chatLines), or null when there is none.
 * `actionError`: why the platform's last action was refused (PlatformSlots.actionError), shown here when a post fails.
 * `askClaude`: the server's Claude (PlatformSlots.askClaude), or null when there is none.
 * `connectorLink`: the room's link for a player's own Claude (PlatformSlots.connectorLink).
 */
export function ChroniclePanel({ state, me, submitting, onAction, loadChat = null, actionError = null, askClaude = null, connectorLink = null, uploadImage = null }: { state: GameState; me: PlayerId | null; submitting: boolean; onAction: (a: GameAction) => void; loadChat?: (() => Promise<ChronicleChatLine[]>) | null; actionError?: string | null; askClaude?: AskClaude | null; connectorLink?: (() => Promise<{ ok: true; url: string } | { ok: false; error: string }>) | null; uploadImage?: UploadImage | null }) {
  const g = state.game
  const [wikiOpen, setWikiOpen] = useState(false)
  /** The "Write a chapter now" request: asked (the server took it), or why it failed. */
  const [asked, setAsked] = useState<'no' | 'asking' | 'yes' | { error: string }>('no')
  /** The chapter count when the server took the request: the note goes once a new chapter is in. */
  const [askedAt, setAskedAt] = useState(0)
  if (asked === 'yes' && g.chronicleEntries.length > askedAt) setAsked('no')
  const [confirmClear, setConfirmClear] = useState(false)
  const [noteText, setNoteText] = useState('')
  const [isPrivate, setIsPrivate] = useState(false)
  const [asEmpire, setAsEmpire] = useState('')
  const [chapterTitle, setChapterTitle] = useState('')
  const [chapterText, setChapterText] = useState('')
  /** Chapters there were when the reply was posted, and whether the post has been seen in flight, until it shows up (or is refused). */
  const [posting, setPosting] = useState<{ count: number; sent: boolean } | null>(null)
  const [postFailed, setPostFailed] = useState(false)
  const posted = g.chronicleEntries.length + (g.chronicleAnnals?.length ?? 0)
  if (posting && posted > posting.count) {
    setPosting(null)
    setPostFailed(false)
    setChapterText('')
    setChapterTitle('')
  } else if (posting && submitting && !posting.sent) {
    setPosting({ ...posting, sent: true })
  } else if (posting && posting.sent && !submitting && !postFailed) {
    setPostFailed(true)
  }
  // Where the tab is: the chapters, the index, or an entity's follow page, with back and forward.
  const [nav, setNav] = useState<{ views: string[]; at: number }>({ views: ['chapters'], at: 0 })
  const view = nav.views[nav.at]
  const open = (to: string) => setNav((n) => (n.views[n.at] === to ? n : { views: [...n.views.slice(0, n.at + 1), to], at: n.at + 1 }))
  const directory = useMemo(() => entityDirectory(state, lastFeed(state.gameId) ?? undefined), [state])
  const entityName = (id: string) => directory.get(id)?.name ?? id
  const [copied, setCopied] = useState<'no' | 'copying' | 'yes' | 'whole' | 'noChat'>('no')
  const [packCopied, setPackCopied] = useState<'no' | 'full'>('no')
  /** Token estimates, known once something was copied (the reference and the brief need the feed). */
  const [sizes, setSizes] = useState<{ reference?: number; brief?: number }>({})
  const pack = useMemo(() => worldPack(state), [state])
  const notebook = g.chronicleNotebook ?? NOTEBOOK_TEMPLATE
  const [editingNotebook, setEditingNotebook] = useState<string | null>(null)
  const reply = useMemo(() => parseChronicleReply(chapterText, state), [chapterText, state])
  /** The paste read as annals (the first pass); `isAnnals` false for a chapter. */
  const annalsReply = useMemo(() => parseAnnalsReply(chapterText), [chapterText])
  /** Annals waiting for their story: the next copy is the story brief, and the chapter covers the annals' events. */
  const pending = pendingAnnals(state)
  const [fixCopied, setFixCopied] = useState(false)
  const last = g.chronicleEntries[g.chronicleEntries.length - 1]
  const since = g.chronicle.filter((e) => e.seq > (last?.coversThroughEvent ?? 0))
  const through = g.chronicle[g.chronicle.length - 1]?.seq ?? 0
  const name = (p: PlayerId) => state.players.find((x) => x.id === p)?.displayName ?? p
  const canAct = me !== null && state.status === 'active'
  /**
   * The chronicle is written in two passes (chronicleAnnals.ts): the annals
   * brief carries the game record and asks for annals; once they are in, the
   * story brief carries only the annals and asks for the chapter. 'annals' /
   * 'onePass' take the reference new since the last chapter, or the whole
   * reference so far for a new Claude chat (`whole`); the story brief for a
   * new chat adds the guide and the story so far.
   */
  const copy = async (kind: 'annals' | 'onePass' | 'story', whole = false) => {
    setCopied('copying')
    let brief: string
    let chat: ChronicleChatLine[] | null = []
    if (kind === 'story') {
      brief = storyExport(state, { full: whole }) ?? ''
    } else {
      chat = loadChat ? await loadChat().catch(() => null) : []
      const feed = cachedFeed(state)
      brief = chronicleExport(state, { feed, viewer: me, chat: chat ?? [], worldPack: whole ? 'relevant' : 'delta', ...(kind === 'annals' ? { pass: 'annals' as const } : {}) })
    }
    await navigator.clipboard.writeText(brief)
    setSizes((x) => ({ ...x, [whole ? 'reference' : 'brief']: estimateTokens(brief) }))
    setCopied(chat === null ? 'noChat' : whole ? 'whole' : 'yes')
    setTimeout(() => setCopied('no'), 2500)
  }
  const copyPack = async () => {
    await navigator.clipboard.writeText(pack.markdown)
    setPackCopied('full')
    setTimeout(() => setPackCopied('no'), 2500)
  }
  const navBar = (
    <div className="flex flex-wrap items-center gap-1">
      <button type="button" className={navButton} disabled={nav.at === 0} onClick={() => setNav((n) => ({ ...n, at: n.at - 1 }))} title="Back">
        ←
      </button>
      <button type="button" className={navButton} disabled={nav.at >= nav.views.length - 1} onClick={() => setNav((n) => ({ ...n, at: n.at + 1 }))} title="Forward">
        →
      </button>
      <button type="button" className={view === 'chapters' ? navOn : navButton} onClick={() => open('chapters')}>
        Chapters
      </button>
      <button type="button" className={view === 'index' ? navOn : navButton} onClick={() => open('index')}>
        Index
      </button>
      <button type="button" className={navButton} onClick={() => setWikiOpen(true)} title="The encyclopedia of this world">
        Wiki
      </button>
      {view !== 'chapters' && view !== 'index' && <span className="ml-1 text-xs text-neutral-500">{entityName(view)}</span>}
      {wikiOpen && <WikiWindow state={state} me={me} askClaude={askClaude} uploadImage={uploadImage} onAction={submitting ? null : onAction} onClose={() => setWikiOpen(false)} />}
    </div>
  )
  if (view === 'index') {
    return (
      <div className="flex flex-col gap-3 text-sm text-neutral-200">
        {navBar}
        <ChronicleIndexView state={state} onOpen={open} />
      </div>
    )
  }
  if (view !== 'chapters') {
    return (
      <div className="flex flex-col gap-3 text-sm text-neutral-200">
        {navBar}
        <FollowPage state={state} id={view} me={me} submitting={submitting} onAction={onAction} onOpen={open} askClaude={askClaude} />
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-4 text-sm text-neutral-200">
      {navBar}
      <section>
        <h3 className="mb-1 text-base font-semibold">The chronicle</h3>
        {askClaude && autoChronicleOn(state) && <p className="mb-1 text-xs text-neutral-500">Claude writes a chapter after every round.</p>}
        {g.chronicleEntries.length === 0 && <p className="text-neutral-400">No chapter has been written yet.</p>}
        {g.chronicleEntries.map((c) => (
          <article key={c.seq} className="mb-3 rounded border border-neutral-800 p-2">
            <h4 className="font-semibold text-amber-200">
              {c.title} <span className="text-xs font-normal text-neutral-500">turn {c.turn}, {c.auto ? 'written by Claude' : `posted by ${name(c.author)}`}</span>
            </h4>
            {annalsOf(state, c) && (
              <details className="mt-1 text-xs text-neutral-400">
                <summary className="cursor-pointer">The annals this chapter was told from</summary>
                <ChronicleText text={annalsMarkdown(annalsOf(state, c)!)} onOpen={open} />
              </details>
            )}
            {c.segments?.length ? (
              c.segments.map((seg) => (
                <div key={seg.id} className="mt-2">
                  {seg.dateline && <p className="text-xs italic text-neutral-400">{seg.dateline}</p>}
                  <ChronicleText text={seg.text} onOpen={open} />
                  {seg.entities.length > 0 && (
                    <div className="mt-1 flex flex-wrap gap-1">
                      {seg.entities.map((id) => (
                        <EntityChip key={id} id={id} name={entityName(id)} onOpen={open} />
                      ))}
                    </div>
                  )}
                </div>
              ))
            ) : (
              <ChronicleText text={c.text} onOpen={open} />
            )}
          </article>
        ))}
        {pending && (
          <article className="mb-3 rounded border border-dashed border-neutral-700 p-2">
            <h4 className="font-semibold text-amber-200">
              {pending.title} <span className="text-xs font-normal text-neutral-500">annals to turn {pending.turn}, posted by {name(pending.author)}; the story is not written yet</span>
            </h4>
            <ChronicleText text={annalsMarkdown(pending)} onOpen={open} />
          </article>
        )}
      </section>
      {canAct && (askClaude || g.chronicleEntries.length > 0) && (
        <section className="flex flex-wrap items-center gap-2">
          {askClaude && (
            <button
              className={button}
              disabled={asked === 'asking' || asked === 'yes' || since.length === 0}
              title={since.length === 0 ? 'Nothing has happened since the last chapter.' : undefined}
              onClick={() => {
                setAsked('asking')
                void requestChapter(state, askClaude, loadChat).then((r) => {
                  setAskedAt(g.chronicleEntries.length)
                  setAsked(!r ? { error: 'nothing has happened since the last chapter' } : r.ok ? 'yes' : { error: r.error })
                })
              }}
            >
              {asked === 'asking' ? 'Asking…' : asked === 'yes' ? 'Claude is writing…' : 'Write a chapter now'}
            </button>
          )}
          {asked === 'yes' && <span className="text-xs text-neutral-400">It appears here when it’s done, usually within a few minutes.</span>}
          {typeof asked === 'object' && <span className="text-xs font-medium text-red-400">Couldn’t ask for a chapter: {asked.error}</span>}
          {g.chronicleEntries.length + (g.chronicleRetellings?.length ?? 0) + (g.chronicleArticles?.length ?? 0) > 0 &&
            (confirmClear ? (
              <span className="flex flex-wrap items-center gap-2 text-xs text-neutral-300">
                Clear every chapter, retelling and article, and reset the notebook? Notes stay, and Undo brings it back.
                <button
                  className="rounded bg-red-700 px-2 py-0.5 text-xs font-medium text-white hover:bg-red-600 disabled:opacity-40"
                  disabled={submitting}
                  onClick={() => {
                    onAction({ type: 'CHRONICLE_CLEAR', playerId: me })
                    setConfirmClear(false)
                  }}
                >
                  Yes, clear all
                </button>
                <button className={navButton} onClick={() => setConfirmClear(false)}>
                  Cancel
                </button>
              </span>
            ) : (
              <button className={navButton} onClick={() => setConfirmClear(true)}>
                Clear all
              </button>
            ))}
          {state.status === 'active' && (
            <label className="flex items-center gap-1.5 text-xs text-neutral-300" title="Each empire’s two identities (who that people is) and their story items, in the chapters and the wiki. Switch off to compare stories without them; anyone at the table can switch it, and Undo takes it back.">
              <input
                type="checkbox"
                checked={identitiesOn(state)}
                disabled={submitting}
                onChange={(e) => onAction({ type: 'CHRONICLE_SETTINGS', playerId: me, identities: e.target.checked })}
              />
              Empire identities
            </label>
          )}
        </section>
      )}
      {askClaude && me && <AskBox key={state.gameId} ask={async (question, history) => askClaude(askRequest(state, question, history, { chat: loadChat ? await loadChat().catch(() => []) : [], feed: cachedFeed(state) }))} onOpen={open} />}
      {connectorLink && me && <ConnectBox key={state.gameId} connectorLink={connectorLink} />}
      <section>
        <h3 className="mb-1 font-semibold">Since the last chapter ({since.length} events)</h3>
        <ul className="max-h-48 list-disc overflow-auto pl-5 text-xs text-neutral-300">
          {since.map((e) => (
            <li key={e.seq}>
              #{e.seq} · turn {e.turn} · {e.text}
            </li>
          ))}
        </ul>
        {pending && <p className="mt-2 text-xs text-neutral-400">The annals of these events are in. Next: the story, written from them alone.</p>}
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <button className={button} disabled={copied === 'copying'} onClick={() => void copy(pending ? 'story' : 'annals')}>
            {copied === 'copying' ? 'Copying…' : copied === 'yes' ? 'Copied' : copied === 'whole' ? (pending ? 'Copied, with the guide and the story so far' : 'Copied, with the whole reference') : copied === 'noChat' ? 'Copied, without the chat (it didn’t load)' : pending ? 'Copy story brief (2 of 2)' : 'Copy annals brief (1 of 2)'}
          </button>
          <span className="text-xs text-neutral-500">
            {sizes.brief ? `About ${sizes.brief.toLocaleString('en')} tokens. ` : ''}
            {pending
              ? 'It carries only the annals, the notebook and the identities: no game record, so the chapter can’t read as a game. Paste it in the chat that wrote the annals, then paste the chapter below.'
              : `First the annals: the game record told as plain history. It carries the rules, cards and places new since the last chapter (all of them so far, for the first). ${loadChat ? 'It includes the table chat.' : 'Chat is off here, so it has no table talk.'}`}
          </span>
        </div>
        <div className="mt-1 flex flex-wrap gap-3 text-xs text-neutral-500">
          <button type="button" className="underline hover:text-neutral-300" disabled={copied === 'copying'} onClick={() => void copy(pending ? 'story' : 'annals', true)}>
            {pending ? 'Starting a new Claude chat? Copy the story brief with the guide and the story so far' : 'Starting a new Claude chat? Copy the annals brief with the whole reference so far'}
            {sizes.reference ? ` (about ${sizes.reference.toLocaleString('en')} tokens)` : ''}
          </button>
          {pending ? (
            <button type="button" className="underline hover:text-neutral-300" disabled={copied === 'copying'} onClick={() => void copy('annals')}>
              Write the annals again
            </button>
          ) : (
            <button type="button" className="underline hover:text-neutral-300" disabled={copied === 'copying'} onClick={() => void copy('onePass')}>
              Or write the chapter in one pass
            </button>
          )}
          <button type="button" className="underline hover:text-neutral-300" onClick={() => void copyPack()}>
            {packCopied === 'full' ? 'Copied the full pack' : `Copy full pack (about ${pack.tokens.toLocaleString('en')} tokens)`}
          </button>
        </div>
      </section>
      {canAct && (
        <section className="flex flex-col gap-1">
          <h3 className="font-semibold">{pending ? 'Post the chapter' : 'Post the annals or the next chapter'}</h3>
          <input className={input} placeholder={reply.title || 'Title'} value={chapterTitle} onChange={(e) => setChapterTitle(e.target.value)} />
          <textarea className={`${input} h-32`} placeholder="Paste Claude’s whole reply: its JSON annals or chapter, fenced or bare (or the chapter, then its “## Notebook”)" value={chapterText} onChange={(e) => {
            setChapterText(e.target.value)
            setFixCopied(false)
          }} />
          {annalsReply.isAnnals ? (
            <>
              <span className="text-xs text-neutral-400">
                Annals: {annalsReply.entries.length} turn(s){annalsReply.notebook ? ', with an updated notebook (it replaces the current one)' : ''}.
              </span>
              {postFailed && (
                <span className="text-xs font-medium text-red-400">
                  The annals weren’t added{actionError ? `: ${actionError}` : ' (the game refused the post; its message is at the top of the table)'}. Your paste is still here to try again.
                </span>
              )}
              {annalsReply.errors.map((p) => (
                <span key={p} className="text-xs font-medium text-red-400">
                  Can’t add this yet: {p}
                </span>
              ))}
              {annalsReply.problems.map((p) => (
                <span key={p} className="text-xs text-amber-300">
                  {p}
                </span>
              ))}
              <button
                className={`${button} self-start`}
                disabled={submitting || annalsReply.errors.length > 0 || since.length === 0}
                title={since.length === 0 ? 'Nothing has happened since the last chapter.' : undefined}
                onClick={() => {
                  onAction({
                    type: 'CHRONICLE_ANNALS',
                    playerId: me,
                    title: chapterTitle || annalsReply.title,
                    coversThroughEvent: through,
                    entries: annalsReply.entries,
                    ...(annalsReply.notebook ? { notebook: annalsReply.notebook } : {}),
                  })
                  setPosting({ count: posted, sent: false })
                  setPostFailed(false)
                }}
              >
                Add annals (events to #{through})
              </button>
            </>
          ) : (
            <>
            {reply.notebook && <span className="text-xs text-neutral-400">The reply carries an updated notebook; it replaces the current one.</span>}
            {reply.structured && <span className="text-xs text-neutral-400">{reply.segments?.length ?? 0} scene(s){reply.summary ? ', with a summary' : ''}.</span>}
            {postFailed && (
              <span className="text-xs font-medium text-red-400">
                The chapter wasn’t added{actionError ? `: ${actionError}` : ' (the game refused the post; its message is at the top of the table)'}. Your paste is still here to try again.
              </span>
            )}
            {reply.errors.map((p) => (
              <span key={p} className="text-xs font-medium text-red-400">
                Can’t add this yet: {p}
              </span>
            ))}
            {reply.problems.map((p) => (
              <span key={p} className="text-xs text-amber-300">
                {p}
              </span>
            ))}
            {reply.fixes.map((p) => (
              <span key={p} className="text-xs text-amber-300">
                To fix: {p}
              </span>
            ))}
            {fixRequest(reply) && (
              <button
                className={`${button} self-start`}
                onClick={() => {
                  void navigator.clipboard?.writeText(fixRequest(reply)).then(() => setFixCopied(true))
                }}
              >
                {fixCopied ? 'Copied: paste it to Claude, then paste its new reply here' : 'Copy a fix request for Claude'}
              </button>
            )}
            <button
              className={`${button} self-start`}
              disabled={submitting || !reply.text.trim() || reply.errors.length > 0}
              onClick={() => {
                onAction({
                  type: 'CHRONICLE',
                  playerId: me,
                  title: chapterTitle || reply.title,
                  // A structured chapter's text is its scenes joined: the rules rebuild it, so the log carries it once.
                  text: reply.segments ? '' : reply.text,
                  coversThroughEvent: pending?.coversThroughEvent ?? through,
                  ...(reply.notebook ? { notebook: reply.notebook } : {}),
                  ...(reply.summary ? { summary: reply.summary } : {}),
                  ...(reply.segments ? { segments: reply.segments } : {}),
                  ...(reply.imagePrompts ? { imagePrompts: reply.imagePrompts } : {}),
                })
                // The paste is kept until the chapter is in the game: a refused post leaves it for another try.
                setPosting({ count: posted, sent: false })
                setPostFailed(false)
              }}
            >
              {reply.fixes.length ? 'Add anyway' : 'Add chapter'} (covers events to #{pending?.coversThroughEvent ?? through})
            </button>
            </>
          )}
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
                <input type="checkbox" checked={isPrivate} disabled={!state.options.privateNotes} onChange={(e) => setIsPrivate(e.target.checked)} /> private (hidden from the other players here, but it goes into the chapter brief anyone can copy)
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
