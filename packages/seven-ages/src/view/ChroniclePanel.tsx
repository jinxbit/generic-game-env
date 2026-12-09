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
// The Annals page (chronicle/AnnalsView.tsx) shows the chronicle's first
// pass, the record told as dated history, and continues it.
// Names in the chapters ([Name](id) links) and scene tags
// open follow pages (view/chronicle/FollowPage.tsx); the index lists and
// searches everyone and everything the chronicle is about; back and forward
// move through them.

import { useMemo, useState } from 'react'
import { chronicleExport, fixRequest, parseChronicleReply, storyExport } from '../chronicle.ts'
import { annalsAction, annalsBrief, annalsEnd, annalsEndAll, annalsFixRequest, annalsReplyThrough, annalsMarkdown, chapterAnnals, parseAnnalsReply, storyAnnals, unwrittenTurns } from '../chronicleAnnals.ts'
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
import { askRequest, autoChronicleOn, autoSourcesOn } from '../chronicleAI.ts'
import { identitiesOn } from '../chronicleIdentities.ts'
import { requestChapter, requestStory, type AskClaude } from './chronicle/autoChapter.ts'
import { AskBox } from './chronicle/AskBox.tsx'
import { WikiWindow, type UploadImage } from './chronicle/WikiWindow.tsx'
import { ConnectBox } from './chronicle/ConnectBox.tsx'
import { AnnalsView, WriteAllAnnals, WriteAllChapters } from './chronicle/AnnalsView.tsx'
import { EmpireAnnalsView } from './chronicle/EmpireAnnalsView.tsx'
import { PodcastView } from './chronicle/PodcastView.tsx'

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
  const [confirmClear, setConfirmClear] = useState<false | 'all' | 'chapters' | 'annals'>(false)
  const [noteText, setNoteText] = useState('')
  const [isPrivate, setIsPrivate] = useState(false)
  const [asEmpire, setAsEmpire] = useState('')
  const [chapterTitle, setChapterTitle] = useState('')
  const [chapterText, setChapterText] = useState('')
  /** Chapters there were when the reply was posted, and whether the post has been seen in flight, until it shows up (or is refused). */
  const [posting, setPosting] = useState<{ count: number; sent: boolean } | null>(null)
  const [postFailed, setPostFailed] = useState(false)
  if (posting && g.chronicleEntries.length > posting.count) {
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
  const [passCopied, setPassCopied] = useState<'no' | 'annals' | 'annalsAll' | 'story' | 'storyFull'>('no')
  const [packCopied, setPackCopied] = useState<'no' | 'full'>('no')
  /** Token estimates, known once something was copied (the reference and the brief need the feed). */
  const [sizes, setSizes] = useState<{ reference?: number; brief?: number }>({})
  const pack = useMemo(() => worldPack(state), [state])
  const notebook = g.chronicleNotebook ?? NOTEBOOK_TEMPLATE
  const [editingNotebook, setEditingNotebook] = useState<string | null>(null)
  const reply = useMemo(() => parseChronicleReply(chapterText, state), [chapterText, state])
  // Two passes (chronicleAnnals.ts): the annals of the next untold round, then the story of the annals the chapters haven't told.
  const annalsNext = annalsEnd(state)
  const story = useMemo(() => storyAnnals(state), [state])
  const storyTurns = new Set(story.entries.map((x) => x.turn)).size
  /** A pasted annals reply (its JSON has `entries`, no `segments`): stored as annals, not as a chapter. */
  const annalsIsReply = annalsNext !== null && /"entries"\s*:/.test(chapterText) && !/"segments"\s*:/.test(chapterText)
  /** Where a pasted annals reply stops: the next round, or further for a reply to the full annals brief (every unwritten turn). */
  const annalsTo = annalsIsReply ? annalsReplyThrough(state, chapterText) : null
  const annalsReply = useMemo(() => (annalsTo !== null ? parseAnnalsReply(chapterText, state, annalsTo, cachedFeed(state)) : null), [chapterText, state, annalsTo])
  const annalsAll = annalsEndAll(state)
  const turnsUnwritten = unwrittenTurns(state)
  const [fixCopied, setFixCopied] = useState(false)
  const last = g.chronicleEntries[g.chronicleEntries.length - 1]
  const since = g.chronicle.filter((e) => e.seq > (last?.coversThroughEvent ?? 0))
  const through = g.chronicle[g.chronicle.length - 1]?.seq ?? 0
  /**
   * What a pasted chapter covers: after the story brief, the annals it was told
   * from (its scenes anchor no event past them, or it has no anchors); a
   * one-pass chapter, everything so far.
   */
  const anchored = (reply.segments ?? []).flatMap((x) => x.anchor.events)
  const chapterThrough = story.entries.length && anchored.every((e) => e <= story.through) ? story.through : through
  const name = (p: PlayerId) => state.players.find((x) => x.id === p)?.displayName ?? p
  const canAct = me !== null && state.status === 'active'
  /** The chapter brief: with the reference new since the last chapter ('delta'), or the whole reference so far, for a new Claude chat ('relevant'). */
  const copy = async (reference: 'delta' | 'relevant') => {
    setCopied('copying')
    const chat = loadChat ? await loadChat().catch(() => null) : []
    const feed = cachedFeed(state)
    const brief = chronicleExport(state, { feed, viewer: me, chat: chat ?? [], worldPack: reference })
    await navigator.clipboard.writeText(brief)
    setSizes((x) => ({ ...x, [reference === 'delta' ? 'brief' : 'reference']: estimateTokens(brief) }))
    setCopied(chat === null ? 'noChat' : reference === 'delta' ? 'yes' : 'whole')
    setTimeout(() => setCopied('no'), 2500)
  }
  /** Pass 1, the annals brief; pass 2, the story brief (`full` for a new Claude chat). */
  const copyPass = async (which: 'annals' | 'annalsAll' | 'story' | 'storyFull') => {
    const text =
      which === 'annals' || which === 'annalsAll'
        ? annalsBrief(state, { feed: cachedFeed(state), ...(which === 'annalsAll' && annalsAll !== null ? { through: annalsAll } : {}) })?.prompt
        : storyExport(state, { full: which === 'storyFull' })
    if (!text) return
    await navigator.clipboard.writeText(text)
    setPassCopied(which)
    setTimeout(() => setPassCopied('no'), 2500)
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
      <button type="button" className={view === 'annals' ? navOn : navButton} onClick={() => open('annals')}>
        Annals
      </button>
      <button type="button" className={view === 'annalsByEmpire' ? navOn : navButton} onClick={() => open('annalsByEmpire')} title="The annals of each empire, person and place, with the sources that came to light about them, and the world graph joining them">
        By subject
      </button>
      <button type="button" className={view === 'podcast' ? navOn : navButton} onClick={() => open('podcast')} title="Podcast episodes made from the annals, on a subject you choose">
        Podcast
      </button>
      <button type="button" className={view === 'index' ? navOn : navButton} onClick={() => open('index')}>
        Index
      </button>
      <button type="button" className={navButton} onClick={() => setWikiOpen(true)} title="The encyclopedia of this world">
        Wiki
      </button>
      {view !== 'chapters' && view !== 'index' && view !== 'annals' && view !== 'annalsByEmpire' && view !== 'podcast' && !view.startsWith('annalsOf:') && <span className="ml-1 text-xs text-neutral-500">{entityName(view)}</span>}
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
  if (view === 'annals') {
    return (
      <div className="flex flex-col gap-3 text-sm text-neutral-200">
        {navBar}
        <AnnalsView state={state} me={me} submitting={submitting} onAction={onAction} onOpen={open} askClaude={askClaude} />
      </div>
    )
  }
  if (view === 'podcast') {
    return (
      <div className="flex flex-col gap-3 text-sm text-neutral-200">
        {navBar}
        <PodcastView state={state} me={me} submitting={submitting} onAction={onAction} askClaude={askClaude} />
      </div>
    )
  }
  if (view === 'annalsByEmpire' || view.startsWith('annalsOf:')) {
    const initial = view.startsWith('annalsOf:') ? view.slice('annalsOf:'.length) : undefined
    return (
      <div className="flex flex-col gap-3 text-sm text-neutral-200">
        {navBar}
        <EmpireAnnalsView key={view} state={state} me={me} submitting={submitting} onAction={onAction} onOpen={open} askClaude={askClaude} initial={initial} />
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
            {chapterAnnals(state, c.seq).length > 0 && (
              <details className="mt-2 text-xs text-neutral-400">
                <summary className="cursor-pointer">The annals this chapter was told from</summary>
                <p className="mt-1 whitespace-pre-wrap">{annalsMarkdown(chapterAnnals(state, c.seq))}</p>
              </details>
            )}
          </article>
        ))}
      </section>
      {canAct && (askClaude || g.chronicleEntries.length > 0 || (g.annals?.length ?? 0) > 0) && (
        <section className="flex flex-wrap items-center gap-2">
          {askClaude && (
            <button
              className={button}
              disabled={asked === 'asking' || asked === 'yes' || since.length === 0}
              title={since.length === 0 ? 'Nothing has happened since the last chapter.' : undefined}
              onClick={() => {
                setAsked('asking')
                // Told from the annals when they are ahead of the chapters (the second pass), else in one pass from the record.
                void (storyAnnals(state, { oneTurn: true }).entries.length ? requestStory(state, askClaude) : requestChapter(state, askClaude, loadChat)).then((r) => {
                  setAskedAt(g.chronicleEntries.length)
                  setAsked(!r ? { error: 'nothing has happened since the last chapter' } : r.ok ? 'yes' : { error: r.error })
                })
              }}
            >
              {asked === 'asking' ? 'Asking…' : asked === 'yes' ? 'Claude is writing…' : 'Write a chapter now'}
            </button>
          )}
          {askClaude && <WriteAllChapters state={state} askClaude={askClaude} />}
          {askClaude && <WriteAllAnnals state={state} askClaude={askClaude} />}
          {asked === 'yes' && <span className="text-xs text-neutral-400">It appears here when it’s done, usually within a few minutes.</span>}
          {typeof asked === 'object' && <span className="text-xs font-medium text-red-400">Couldn’t ask for a chapter: {asked.error}</span>}
          {g.chronicleEntries.length + (g.chronicleRetellings?.length ?? 0) + (g.chronicleArticles?.length ?? 0) + (g.annals?.length ?? 0) > 0 &&
            (confirmClear ? (
              <span className="flex flex-wrap items-center gap-2 text-xs text-neutral-300">
                {confirmClear === 'chapters'
                  ? 'Clear every chapter and retelling, and reset the notebook? The annals, the wiki and the notes stay, and Undo brings it back.'
                  : confirmClear === 'annals'
                  ? 'Clear the annals and their ledger, so they are written again from the start? The chapters, the notebook, the wiki and the notes stay, and Undo brings it back.'
                  : 'Clear every chapter, retelling, article and annal, and reset the notebook? Notes stay, and Undo brings it back.'}
                <button
                  className="rounded bg-red-700 px-2 py-0.5 text-xs font-medium text-white hover:bg-red-600 disabled:opacity-40"
                  disabled={submitting}
                  onClick={() => {
                    onAction({ type: 'CHRONICLE_CLEAR', playerId: me, ...(confirmClear === 'chapters' || confirmClear === 'annals' ? { only: confirmClear } : {}) })
                    setConfirmClear(false)
                  }}
                >
                  {confirmClear === 'chapters' ? 'Yes, clear the chapters' : confirmClear === 'annals' ? 'Yes, clear the annals' : 'Yes, clear all'}
                </button>
                <button className={navButton} onClick={() => setConfirmClear(false)}>
                  Cancel
                </button>
              </span>
            ) : (
              <>
                {g.chronicleEntries.length > 0 && (
                  <button className={navButton} onClick={() => setConfirmClear('chapters')} title="The chapters, their retellings and the notebook; the annals stay, so the chapters can be written again from them.">
                    Clear chapters only
                  </button>
                )}
                {(g.annals?.length ?? 0) > 0 && (
                  <button className={navButton} onClick={() => setConfirmClear('annals')} title="The annals and their ledger; the chapters, the notebook and the wiki stay. The annals are then written again from the first event.">
                    Clear annals only
                  </button>
                )}
                <button className={navButton} onClick={() => setConfirmClear('all')}>
                  Clear all
                </button>
              </>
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
          {state.status === 'active' && autoChronicleOn(state) && (
            <label className="flex items-center gap-1.5 text-xs text-neutral-300" title="After each round, Claude critiques each empire's annals (one turn late) and writes the sources that answer the critique: two calls per empire due. People and places are reinforced only when someone drills into them. Anyone at the table can switch it; Undo takes it back.">
              <input
                type="checkbox"
                checked={autoSourcesOn(state)}
                disabled={submitting}
                onChange={(e) => onAction({ type: 'CHRONICLE_SETTINGS', playerId: me, autoSources: e.target.checked })}
              />
              Reinforce empires’ annals after each round
            </label>
          )}
          {state.status === 'active' && (
            <label className="flex items-center gap-1.5 text-xs text-neutral-300" title="Each people's annals, archive and songs are things in the world with a keeper: carried off, burned, hidden, lost and found again as the board goes. A lost record's sources are known only as once told, and the wiki and podcasts don't see them. Off: every source counts as kept. Story only; Undo takes it back.">
              <input type="checkbox" checked={!state.game.annalRecordsOff} disabled={submitting} onChange={(e) => onAction({ type: 'CHRONICLE_SETTINGS', playerId: me, records: e.target.checked })} />
              Records and their keepers
            </label>
          )}
          {state.status === 'active' && (
            <label className="flex items-center gap-1.5 text-xs text-neutral-300" title="Each people's sources (songs, inscriptions, its version of a rival's deeds) are written in its own voice: a manner modelled on a real record-keeping tradition (clay chronicles, sagas, Sima Qian...), shown by a passage. The annals stay dry; only how sources tell things changes. Story only; Undo takes it back.">
              <input type="checkbox" checked={!state.game.annalVoicesOff} disabled={submitting} onChange={(e) => onAction({ type: 'CHRONICLE_SETTINGS', playerId: me, voices: e.target.checked })} />
              The peoples’ voices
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
        {(annalsNext !== null || story.entries.length > 0) && (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {annalsNext !== null && (
              <button className={button} onClick={() => void copyPass('annals')}>
                {passCopied === 'annals' ? 'Copied' : 'Copy annals brief (1 of 2)'}
              </button>
            )}
            {turnsUnwritten > 1 && (
              <button className={button} onClick={() => void copyPass('annalsAll')} title={`One brief for events to #${annalsAll}: every turn the annals haven’t written yet.`}>
                {passCopied === 'annalsAll' ? 'Copied' : `Copy full annals brief (all ${turnsUnwritten} unwritten turns)`}
              </button>
            )}
            {story.entries.length > 0 && (
              <button className={button} onClick={() => void copyPass('story')}>
                {passCopied === 'story' ? 'Copied' : storyTurns > 1 ? `Copy story brief (2 of 2, all ${storyTurns} untold turns)` : 'Copy story brief (2 of 2)'}
              </button>
            )}
            <span className="text-xs text-neutral-500">
              {annalsNext !== null ? `First the annals: the next round (to event #${annalsNext}) told as plain history. Paste the reply below or on the Annals page. ` : ''}
              {story.entries.length > 0 ? `Then the story: a chapter told from the ${story.entries.length} annal entries not yet in a chapter (to event #${story.through}), with no game record.` : ''}
            </span>
            {story.entries.length > 0 && (
              <button type="button" className="text-xs text-neutral-500 underline hover:text-neutral-300" onClick={() => void copyPass('storyFull')}>
                {passCopied === 'storyFull' ? 'Copied' : 'Starting a new Claude chat? Copy the story brief with the guide and the story so far'}
              </button>
            )}
          </div>
        )}
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <button className={button} disabled={copied === 'copying'} onClick={() => void copy('delta')}>
            {copied === 'copying' ? 'Copying…' : copied === 'yes' ? 'Copied' : copied === 'whole' ? 'Copied, with the whole reference' : copied === 'noChat' ? 'Copied, without the chat (it didn’t load)' : annalsNext !== null || story.entries.length > 0 ? 'Or write the chapter in one pass' : 'Copy chapter brief'}
          </button>
          <span className="text-xs text-neutral-500">
            {sizes.brief ? `About ${sizes.brief.toLocaleString('en')} tokens. ` : ''}It carries the rules, cards and places new since the last chapter (all of them so far, for the first). {loadChat ? 'It includes the table chat.' : 'Chat is off here, so it has no table talk.'}
          </span>
        </div>
        <div className="mt-1 flex flex-wrap gap-3 text-xs text-neutral-500">
          <button type="button" className="underline hover:text-neutral-300" disabled={copied === 'copying'} onClick={() => void copy('relevant')}>
            Starting a new Claude chat? Copy the brief with the whole reference so far{sizes.reference ? ` (about ${sizes.reference.toLocaleString('en')} tokens)` : ''}
          </button>
          <button type="button" className="underline hover:text-neutral-300" onClick={() => void copyPack()}>
            {packCopied === 'full' ? 'Copied the full pack' : `Copy full pack (about ${pack.tokens.toLocaleString('en')} tokens)`}
          </button>
        </div>
      </section>
      {canAct && (
        <section className="flex flex-col gap-1">
          <h3 className="font-semibold">Post the next chapter</h3>
          <input className={input} placeholder={reply.title || 'Title'} value={chapterTitle} onChange={(e) => setChapterTitle(e.target.value)} />
          <textarea className={`${input} h-32`} placeholder="Paste Claude’s whole reply: its JSON chapter, fenced or bare (or the chapter, then its “## Notebook”)" value={chapterText} onChange={(e) => {
            setChapterText(e.target.value)
            setFixCopied(false)
          }} />
          {annalsReply && (
            <>
              <span className="text-xs text-neutral-400">This is an annals reply: {annalsReply.entries.length} entries, to event #{annalsTo}.</span>
              {annalsReply.errors.map((p) => (
                <span key={p} className="text-xs font-medium text-red-400">
                  Can’t add these annals yet: {p}
                </span>
              ))}
              {annalsReply.problems.map((p) => (
                <span key={p} className="text-xs text-amber-300">
                  {p}
                </span>
              ))}
              {(annalsReply.errors.length > 0 || annalsReply.problems.length > 0) && (
                <button className={`${button} self-start`} onClick={() => void navigator.clipboard?.writeText(annalsFixRequest(annalsReply)).then(() => setFixCopied(true))}>
                  {fixCopied ? 'Copied: paste it to Claude, then paste its new reply here' : 'Copy a fix request for Claude'}
                </button>
              )}
              <button
                className={`${button} self-start`}
                disabled={submitting || annalsReply.errors.length > 0 || annalsTo === null}
                onClick={() => {
                  if (annalsTo === null || !me) return
                  const made = annalsAction(chapterText, state, annalsTo, me, cachedFeed(state))
                  if (!made.ok) return
                  onAction(made.action)
                  setChapterText('')
                }}
              >
                Add annals (to event #{annalsTo})
              </button>
            </>
          )}
          {!annalsReply && reply.notebook && <span className="text-xs text-neutral-400">The reply carries an updated notebook; it replaces the current one.</span>}
          {!annalsReply && reply.structured && <span className="text-xs text-neutral-400">{reply.segments?.length ?? 0} scene(s){reply.summary ? ', with a summary' : ''}.</span>}
          {postFailed && (
            <span className="text-xs font-medium text-red-400">
              The chapter wasn’t added{actionError ? `: ${actionError}` : ' (the game refused the post; its message is at the top of the table)'}. Your paste is still here to try again.
            </span>
          )}
          {!annalsReply && (
            <>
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
                coversThroughEvent: chapterThrough,
                ...(reply.notebook ? { notebook: reply.notebook } : {}),
                ...(reply.summary ? { summary: reply.summary } : {}),
                ...(reply.segments ? { segments: reply.segments } : {}),
                ...(reply.imagePrompts ? { imagePrompts: reply.imagePrompts } : {}),
              })
              // The paste is kept until the chapter is in the game: a refused post leaves it for another try.
              setPosting({ count: g.chronicleEntries.length, sent: false })
              setPostFailed(false)
            }}
          >
            {reply.fixes.length ? 'Add anyway' : 'Add chapter'} (covers events to #{chapterThrough})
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
