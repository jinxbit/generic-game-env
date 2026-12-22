// The Chronicle tab: the annals and their sources are the chronicle (Lior,
// 9 Dec 2026: "Start with dropping the chapters"). This page holds the table's
// chronicle settings, Ask the chronicler, the connector link, the events not
// yet in the annals with the annals briefs to copy (and a reply to paste), the
// notebook and the players' journal. Chapters are no longer written; a game
// that has some keeps them here to read. Where the server has Claude
// (PlatformSlots.askClaude, chronicleAI.ts), the annals are written after
// every round and the empires' annals reinforced with sources
// (chronicle/autoChapter.ts). The Annals page (chronicle/AnnalsView.tsx), the
// annals by subject (chronicle/EmpireAnnalsView.tsx), the podcast, the index
// and the wiki (chronicle/WikiWindow.tsx) read them. Names ([Name](id) links)
// open follow pages (view/chronicle/FollowPage.tsx); back and forward move
// through them. "Clear all" starts the chronicle over.

import { copyText } from './copyText.ts'
import { noteStored, useKeepUnsent } from './keepUnsent.ts'
import { useMemo, useState } from 'react'
import { annalsAction, annalsBrief, annalsEnd, annalsEndAll, annalsFixRequest, annalsReplyThrough, annalsMarkdown, annalsThrough, chapterAnnals, parseAnnalsReply, unwrittenTurns } from '../chronicleAnnals.ts'
import { NOTEBOOK_TEMPLATE } from '../chronicleGuide.ts'
import { worldPack } from '../chronicleWorldPack.ts'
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
import type { AskClaude } from './chronicle/autoChapter.ts'
import { ClaudeSettings } from './chronicle/ClaudeSettings.tsx'
import { AskBox } from './chronicle/AskBox.tsx'
import { WikiWindow, type UploadImage } from './chronicle/WikiWindow.tsx'
import { ConnectBox } from './chronicle/ConnectBox.tsx'
import { AnnalsView, WriteAnnals } from './chronicle/AnnalsView.tsx'
import { EmpireAnnalsView } from './chronicle/EmpireAnnalsView.tsx'
import { PodcastView } from './chronicle/PodcastView.tsx'
import { StoriesView } from './chronicle/StoriesView.tsx'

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
  const [confirmClear, setConfirmClear] = useState<false | 'all' | 'chapters' | 'annals'>(false)
  const [noteText, setNoteText] = useState('')
  const [isPrivate, setIsPrivate] = useState(false)
  const [asEmpire, setAsEmpire] = useState('')
  const [annalsText, setAnnalsText] = useState('')
  // What was written here comes back into its box when it couldn't be sent.
  const keep = useKeepUnsent(state)
  // Where the tab is: the chapters, the index, or an entity's follow page, with back and forward.
  const [nav, setNav] = useState<{ views: string[]; at: number }>({ views: ['chapters'], at: 0 })
  const view = nav.views[nav.at]
  const open = (to: string) => setNav((n) => (n.views[n.at] === to ? n : { views: [...n.views.slice(0, n.at + 1), to], at: n.at + 1 }))
  const directory = useMemo(() => entityDirectory(state, lastFeed(state.gameId) ?? undefined), [state])
  const entityName = (id: string) => directory.get(id)?.name ?? id
  const [passCopied, setPassCopied] = useState<'no' | 'annals' | 'annalsAll'>('no')
  const [packCopied, setPackCopied] = useState<'no' | 'full'>('no')
  const pack = useMemo(() => worldPack(state), [state])
  const notebook = g.chronicleNotebook ?? NOTEBOOK_TEMPLATE
  const [editingNotebook, setEditingNotebook] = useState<string | null>(null)
  const annalsNext = annalsEnd(state)
  /** A pasted annals reply (its JSON has `entries`): stored as annals. */
  const annalsIsReply = annalsNext !== null && /"entries"\s*:/.test(annalsText)
  /** Where a pasted annals reply stops: the next round, or further for a reply to the full annals brief (every unwritten turn). */
  const annalsTo = annalsIsReply ? annalsReplyThrough(state, annalsText) : null
  const annalsReply = useMemo(() => (annalsTo !== null ? parseAnnalsReply(annalsText, state, annalsTo, cachedFeed(state)) : null), [annalsText, state, annalsTo])
  const annalsAll = annalsEndAll(state)
  const turnsUnwritten = unwrittenTurns(state)
  const [fixCopied, setFixCopied] = useState(false)
  /** The events the annals haven't told yet. */
  const since = g.chronicle.filter((e) => e.seq > annalsThrough(state))
  const name = (p: PlayerId) => state.players.find((x) => x.id === p)?.displayName ?? p
  const canAct = me !== null && state.status === 'active'
  /** The annals brief: the next round, or every unwritten turn. */
  const copyPass = async (which: 'annals' | 'annalsAll') => {
    const text = annalsBrief(state, { feed: cachedFeed(state), ...(which === 'annalsAll' && annalsAll !== null ? { through: annalsAll } : {}) })?.prompt
    if (!text) return
    await copyText(text)
    setPassCopied(which)
    setTimeout(() => setPassCopied('no'), 2500)
  }
  const copyPack = async () => {
    await copyText(pack.markdown)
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
        Chronicle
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
      <button type="button" className={view === 'stories' ? navOn : navButton} onClick={() => open('stories')} title="Short stories of single events, told by someone who was there, each in the manner of a known author of historical fiction">
        Stories
      </button>
      <button type="button" className={view === 'index' ? navOn : navButton} onClick={() => open('index')}>
        Index
      </button>
      <button type="button" className={navButton} onClick={() => setWikiOpen(true)} title="The encyclopedia of this world">
        Wiki
      </button>
      {view !== 'chapters' && view !== 'index' && view !== 'annals' && view !== 'annalsByEmpire' && view !== 'podcast' && view !== 'stories' && !view.startsWith('annalsOf:') && <span className="ml-1 text-xs text-neutral-500">{entityName(view)}</span>}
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
  if (view === 'stories') {
    return (
      <div className="flex flex-col gap-3 text-sm text-neutral-200">
        {navBar}
        <StoriesView state={state} me={me} submitting={submitting} onAction={onAction} askClaude={askClaude} />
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
        <p className="mb-1 text-xs text-neutral-500">
          The chronicle is the annals and the sources found about them: read them on the Annals and By subject pages, or as podcast episodes and wiki articles.{askClaude && autoChronicleOn(state) ? ' Claude writes the annals after every round.' : ''}
        </p>
        {g.chronicleEntries.length > 0 && <h4 className="mt-2 font-semibold">Chapters <span className="text-xs font-normal text-neutral-500">written before the chronicle moved to the annals; kept to read</span></h4>}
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
          {askClaude && <WriteAnnals state={state} askClaude={askClaude} />}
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
            <label className="flex items-center gap-1.5 text-xs text-neutral-300" title="Each empire’s two identities (who that people is), for the sources, the wiki and the podcast (never the dry annals). Switch off to compare stories without them; anyone at the table can switch it, and Undo takes it back.">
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
          {state.status === 'active' && askClaude && <ClaudeSettings state={state} me={me} submitting={submitting} onAction={onAction} />}
        </section>
      )}
      {askClaude && me && <AskBox key={state.gameId} ask={async (question, history) => askClaude(askRequest(state, question, history, { chat: loadChat ? await loadChat().catch(() => []) : [], feed: cachedFeed(state) }))} onOpen={open} />}
      {connectorLink && me && <ConnectBox key={state.gameId} connectorLink={connectorLink} />}
      <section>
        <h3 className="mb-1 font-semibold">Not yet in the annals ({since.length} events)</h3>
        <ul className="max-h-48 list-disc overflow-auto pl-5 text-xs text-neutral-300">
          {since.map((e) => (
            <li key={e.seq}>
              #{e.seq} · turn {e.turn} · {e.text}
            </li>
          ))}
        </ul>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {annalsNext !== null && (
            <button className={button} onClick={() => void copyPass('annals')}>
              {passCopied === 'annals' ? 'Copied' : 'Copy annals brief'}
            </button>
          )}
          {turnsUnwritten > 1 && (
            <button className={button} onClick={() => void copyPass('annalsAll')} title={`One brief for events to #${annalsAll}: every turn the annals haven’t written yet.`}>
              {passCopied === 'annalsAll' ? 'Copied' : `Copy full annals brief (all ${turnsUnwritten} unwritten turns)`}
            </button>
          )}
          {annalsNext !== null && <span className="text-xs text-neutral-500">The next round (to event #{annalsNext}) told as plain history. Paste Claude’s reply below.</span>}
          <button type="button" className="text-xs text-neutral-500 underline hover:text-neutral-300" onClick={() => void copyPack()}>
            {packCopied === 'full' ? 'Copied the full pack' : `Copy full pack (about ${pack.tokens.toLocaleString('en')} tokens)`}
          </button>
        </div>
      </section>
      {canAct && annalsNext !== null && (
        <section className="flex flex-col gap-1">
          <h3 className="font-semibold">Add the annals</h3>
          <textarea className={`${input} h-32`} placeholder="Paste Claude’s whole annals reply: its JSON, fenced or bare" value={annalsText} onChange={(e) => {
            setAnnalsText(e.target.value)
            setFixCopied(false)
          }} />
          {annalsText.trim() && !annalsReply && <span className="text-xs text-amber-300">This isn’t an annals reply (no “entries”).</span>}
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
                <button className={`${button} self-start`} onClick={() => void copyText(annalsFixRequest(annalsReply)).then(() => setFixCopied(true))}>
                  {fixCopied ? 'Copied: paste it to Claude, then paste its new reply here' : 'Copy a fix request for Claude'}
                </button>
              )}
              <button
                className={`${button} self-start`}
                disabled={submitting || annalsReply.errors.length > 0 || annalsTo === null}
                onClick={() => {
                  if (annalsTo === null || !me) return
                  const made = annalsAction(annalsText, state, annalsTo, me, cachedFeed(state))
                  if (!made.ok) return
                  const had = g.annals?.length ?? 0
                  keep(onAction(made.action), (s) => (s.game.annals?.length ?? 0) > had, () => setAnnalsText((now) => now || annalsText))
                  setAnnalsText('')
                }}
              >
                Add annals (to event #{annalsTo})
              </button>
            </>
          )}
          {actionError && <span className="text-xs font-medium text-red-400">{actionError}</span>}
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
                    keep(onAction({ type: 'NOTEBOOK', playerId: me, text: editingNotebook }), (s) => s.game.chronicleNotebook === editingNotebook.trim(), () => setEditingNotebook((now) => now ?? editingNotebook))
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
                  keep(onAction({ type: 'NOTE', playerId: me, text: noteText, private: isPrivate, empireId: asEmpire || null }), noteStored(state, me, noteText), () => setNoteText((now) => now || noteText))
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
