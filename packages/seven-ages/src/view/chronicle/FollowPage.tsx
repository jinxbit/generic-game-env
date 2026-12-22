// A follow page: one person, empire, place, thing or thread through the whole
// chronicle. The header (name, kind, what the notebook says, other names),
// its stored retelling (marked out of date when newer scenes exist), then its
// timeline in game order — its scenes with the chapter each came from, and
// greyed between them the events about it nobody has narrated yet — and the
// entities it most often appears with. "Tell it as one story" has Claude
// write it on the server (chronicleAI.ts retellRequest) where the platform
// has Claude, and otherwise copies a brief for Claude (chronicleRetelling.ts)
// whose reply is pasted back; either way CHRONICLE_RETELLING keeps it.

import { copyText } from '../copyText.ts'
import { useMemo, useState } from 'react'
import { appearsWith, entityAliases, entityDirectory, entityTimeline, notebookLines } from '../../chronicleIndex.ts'
import { parseRetellingReply, retellingBrief, retellingStatus } from '../../chronicleRetelling.ts'
import { estimateTokens } from '../../chronicleWorldPack.ts'
import type { GameState } from '../../rules.ts'
import type { GameAction, PlayerId } from '../../types.ts'
import { cachedFeed, lastFeed } from '../chronicleFeedCache.ts'
import { retellRequest } from '../../chronicleAI.ts'
import { subjectAnnals, subjectKind, subjectSources } from '../../chronicleSources.ts'
import { actionStored, useKeepUnsent } from '../keepUnsent.ts'
import { useBackgroundWrite } from './backgroundWrite.ts'
import type { AskClaude } from './autoChapter.ts'
import { ChronicleText, EntityChip } from './ChronicleText.tsx'

const KIND_LABEL: Record<string, string> = { empire: 'Empire', leader: 'Leader', area: 'Place', artefact: 'Artefact, religion or government', card: 'Card', player: 'Player', char: 'Character, place or thing', thread: 'Story thread' }
const button = 'rounded bg-amber-700 px-3 py-1 text-sm font-medium text-white hover:bg-amber-600 disabled:opacity-40'
const input = 'rounded border border-neutral-700 bg-neutral-900 px-2 py-1 text-sm text-neutral-100'

export function FollowPage({ state, id, me, submitting, onAction, onOpen, askClaude = null }: { state: GameState; id: string; me: PlayerId | null; submitting: boolean; onAction: (a: GameAction) => void; onOpen: (id: string) => void; askClaude?: AskClaude | null }) {
  const g = state.game
  const feed = lastFeed(state.gameId) ?? undefined
  const names = useMemo(() => entityDirectory(state, feed), [state, feed])
  const name = (x: string) => names.get(x)?.name ?? x
  const kind = id.slice(0, id.indexOf(':'))
  const timeline = useMemo(() => entityTimeline(state, id, feed), [state, id, feed])
  const company = useMemo(() => appearsWith(g.chronicleEntries, id), [g.chronicleEntries, id])
  const mainName = names.get(id)?.name ?? id
  const aliases = useMemo(() => entityAliases(g.chronicleEntries, g.chronicleNotebook, id, mainName), [g.chronicleEntries, g.chronicleNotebook, id, mainName])
  const notes = useMemo(() => notebookLines(state, id), [state, id])
  const status = useMemo(() => retellingStatus(state, id), [state, id])
  const chapterTitle = (seq: number) => g.chronicleEntries.find((c) => c.seq === seq)?.title ?? `Chapter ${seq}`
  const [copied, setCopied] = useState<{ tokens: number; covers: string[] } | null>(null)
  const [reply, setReply] = useState('')
  const keep = useKeepUnsent(state)
  const parsed = parseRetellingReply(reply)
  const canAct = me !== null && state.status === 'active'
  const copy = async (update: boolean) => {
    const brief = retellingBrief(state, id, { feed, update })
    await copyText(brief.text)
    setCopied({ tokens: estimateTokens(brief.text), covers: brief.covers })
  }
  /** Claude writing the retelling on the server, in the background: busy until a newer retelling arrives, or why it failed. */
  const background = useBackgroundWrite(`retell|${state.gameId}|${id}`, status.latest?.seq ?? null)
  const writing: 'no' | 'busy' | { error: string } = background.busy ? 'busy' : background.error ? { error: background.error } : 'no'
  const tell = (update: boolean) => {
    if (!askClaude) return void copy(update)
    if (background.busy) return
    background.start(() => askClaude(retellRequest(state, id, { feed: cachedFeed(state), update })))
  }
  const known = names.has(id) || status.scenes.length > 0
  // The annals and sources about it (chronicleSources.ts): an empire, person or place is a subject, drilled into on its annals page.
  const annalCount = useMemo(() => (subjectKind(state, id) ? subjectAnnals(state, id).filter((x) => x.about).length : 0), [state, id])
  const sourceCount = useMemo(() => (annalCount ? subjectSources(state, id).length : 0), [state, id, annalCount])
  return (
    <div className="flex flex-col gap-3">
      <header>
        <h3 className="text-base font-semibold text-amber-200">{name(id)}</h3>
        <p className="text-xs text-neutral-500">
          {KIND_LABEL[kind] ?? kind} · <code>{id}</code>
          {names.get(id)?.note ? ` · ${names.get(id)!.note}` : ''}
          {!known && ' · not known to this game'}
        </p>
        {aliases.length > 0 && <p className="text-xs text-neutral-400">Also called: {aliases.join(', ')}</p>}
        {annalCount > 0 && (
          <button className="mt-1 rounded border border-neutral-700 px-2 py-0.5 text-xs text-neutral-300 hover:border-amber-600" onClick={() => onOpen(`annalsOf:${id}`)} title="Its meta-annal: every entry about it, with the sources that came to light; drill in to find more">
            Annals and sources ({annalCount} {annalCount === 1 ? 'entry' : 'entries'}, {sourceCount} sources)
          </button>
        )}
        {notes.length > 0 && (
          <div className="mt-1 rounded border border-neutral-800 p-2 text-xs text-neutral-300">
            {notes.map((l, i) => (
              <ChronicleText key={i} text={l} onOpen={onOpen} />
            ))}
          </div>
        )}
      </header>

      <section className="flex flex-col gap-1">
        {status.latest && (
          <article className="rounded border border-neutral-800 p-2">
            <h4 className="font-semibold text-amber-200">
              {status.latest.title}{' '}
              <span className="text-xs font-normal text-neutral-500">retelling, turn {status.latest.turn}</span>
              {status.outOfDate && <span className="ml-2 rounded bg-amber-900 px-1.5 text-xs font-normal text-amber-100">out of date: {status.newer.length} newer scene(s)</span>}
            </h4>
            <ChronicleText text={status.latest.text} onOpen={onOpen} />
          </article>
        )}
        <div className="flex flex-wrap items-center gap-2">
          {status.scenes.length > 0 && (
            <button className={button} disabled={writing === 'busy' || (!!askClaude && !canAct)} onClick={() => tell(false)}>
              {writing === 'busy' ? 'Claude is writing…' : status.latest ? 'Tell it again, whole' : 'Tell it as one story'}
            </button>
          )}
          {status.outOfDate && (
            <button className={button} disabled={writing === 'busy' || (!!askClaude && !canAct)} onClick={() => tell(true)}>
              Update the retelling
            </button>
          )}
          {askClaude && status.scenes.length > 0 && (
            <button type="button" className="text-xs text-neutral-500 underline hover:text-neutral-300" onClick={() => void copy(!!status.outOfDate)}>
              or copy a brief for your own Claude
            </button>
          )}
          {typeof writing === 'object' && <span className="text-xs font-medium text-red-400">Couldn’t write it: {writing.error}</span>}
          {copied && <span className="text-xs text-neutral-500">Copied a brief for Claude (about {copied.tokens.toLocaleString('en')} tokens). Paste its reply below.</span>}
        </div>
        {copied && canAct && (
          <div className="flex flex-col gap-1">
            <textarea className={`${input} h-24`} placeholder="Paste Claude’s retelling: “# Title”, then the account" value={reply} onChange={(e) => setReply(e.target.value)} />
            <button
              className={`${button} self-start`}
              disabled={submitting || !parsed.text.trim()}
              onClick={() => {
                const sent = onAction({ type: 'CHRONICLE_RETELLING', playerId: me!, entityId: id, coversSegments: copied.covers, title: parsed.title, text: parsed.text })
                keep(sent, actionStored(state, 'CHRONICLE_RETELLING'), () => (setCopied((now) => now ?? copied), setReply((now) => now || reply)))
                setReply('')
                setCopied(null)
              }}
            >
              Keep this retelling
            </button>
          </div>
        )}
      </section>

      <section>
        <h4 className="mb-1 font-semibold">Timeline</h4>
        {timeline.length === 0 && <p className="text-xs text-neutral-500">Nothing yet.</p>}
        <ol className="flex flex-col gap-2">
          {timeline.map((it) =>
            it.kind === 'event' ? (
              <li key={`e${it.event.seq}`} className="text-xs text-neutral-500">
                turn {it.event.turn} · #{it.event.seq} · {it.event.text}
              </li>
            ) : (
              <li key={`s${it.chapter}-${it.index}`} className="rounded border border-neutral-800 p-2">
                <p className="text-xs text-neutral-500">
                  turn {it.segment.anchor.turn}, age {it.segment.anchor.age}
                  {it.segment.dateline && <em className="text-neutral-400"> · {it.segment.dateline}</em>} · from “{chapterTitle(it.chapter)}”
                </p>
                <ChronicleText text={it.segment.text} onOpen={onOpen} className="text-neutral-200" />
              </li>
            ),
          )}
        </ol>
      </section>

      {company.length > 0 && (
        <section>
          <h4 className="mb-1 font-semibold">Appears with</h4>
          <div className="flex flex-wrap gap-1">
            {company.map((c) => (
              <EntityChip key={c.id} id={c.id} name={name(c.id)} count={c.scenes} onOpen={onOpen} />
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
