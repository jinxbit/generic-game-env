// The annals explorer by subject (Lior, 9 Dec 2026): each subject's
// meta-annal (chronicleSources.ts) — an empire, a person or a place: every
// entry about it (for an empire, also those known to it), in date order —
// with the sources that came to light about each entry under it, expandable,
// and the critique that asked for them. Every entry and source shows where in
// the process it was made (its metadata). Each entry also opens the engine's
// account of its events: the record the annals were written from, shown for
// reading only (it is never given to the sources' writers).
//
// Reinforcing: "Reinforce" asks the server's Claude in two calls (the
// critique, then the sources; chronicleAI.ts critiqueRequest/sourcesRequest),
// one turn late (the window ends before the latest turn the annals wrote).
// Once a window is reinforced, "Dig deeper" runs the same two calls on it
// again, reading the sources too: new sources may build on, answer or
// dispute earlier ones (layers; Lior, 9 Dec 2026).
// Wherever Claude wrote something there is Copy prompt, Regenerate and
// Delete (Lior, 9 Dec 2026): the prompts can be copied to a Claude chat and
// the replies pasted back (critique first, then sources). "Graph" shows the
// same meta-annal as a graph of entries, critique points and sources
// (SourcesGraph.tsx); "World" shows every subject in one graph, joined by the
// entries and sources they share (WorldGraph.tsx), and picks one.
//
// People and places are first-class like empires (Lior, 9 Dec 2026); only
// how their sources start differs: empires are reinforced after each round
// (autoChapter.ts), a person or a place when someone drills into it here.
// A source written in any subject's pass is read by every subject its
// entries are about, so a person's story enriches the empire's.

import { copyText } from '../copyText.ts'
import { useEffect, useMemo, useState } from 'react'
import { autoSourcesOn, questionAction, questionRequest, sourcesAction } from '../../chronicleAI.ts'
import { entityDirectory } from '../../chronicleIndex.ts'
import { annalSubjects, critiqueBrief, empireName, engineAccount, parseCritiqueReply, passMeta, nextPass, sourceCitation, sourceVoice, sourceLayer, sourcesBrief, questionBrief, subjectAnnals, subjectName, subjectSources, type SubjectKind } from '../../chronicleSources.ts'
import type { GameState } from '../../rules.ts'
import type { AnnalCritiquePoint, AnnalEntry, AnnalMeta, AnnalSource, GameAction, PlayerId } from '../../types.ts'
import { cachedFeed, lastFeed } from '../chronicleFeedCache.ts'
import { reinforce as reinforceNow, type AskClaude } from './autoChapter.ts'
import { actionStored, useKeepUnsent } from '../keepUnsent.ts'
import { ChronicleText, EntityChip } from './ChronicleText.tsx'
import { SourcesGraph } from './SourcesGraph.tsx'
import { WorldGraph } from './WorldGraph.tsx'
import { annalRecords, keeperBias, keeperRecords, sourceFateNote } from '../../chronicleRecords.ts'
import { subjectGameRecord, type GameRecordTurn } from '../../chronicleGameRecord.ts'

const input = 'rounded border border-neutral-700 bg-neutral-900 px-2 py-1 text-sm text-neutral-100'
const button = 'rounded bg-amber-700 px-3 py-1 text-sm font-medium text-white hover:bg-amber-600 disabled:opacity-40'
const small = 'rounded border border-neutral-700 px-2 py-0.5 text-xs text-neutral-300 hover:border-amber-600 disabled:opacity-40'

const KIND: Record<AnnalSource['kind'], string> = { oral: 'Oral tradition', inscription: 'Inscription', historian: 'Later historian', rival: 'Rival version' }
const GROUP: Record<SubjectKind, string> = { empire: 'Empires', person: 'People', place: 'Places', record: 'Records' }

const CONFIDENCE: Record<AnnalSource['confidence'], string> = { attested: 'text-emerald-300 border-emerald-800', probable: 'text-sky-300 border-sky-800', disputed: 'text-rose-300 border-rose-800' }

function metaLine(m: AnnalMeta | undefined): string {
  if (!m) return 'written before metadata was kept'
  const bits = [`${m.pass} pass`, `written in turn ${m.writtenAtTurn}`, `knowing the annals through turn ${m.knewThroughTurn}`, m.guide]
  if (m.mode) bits.push(m.mode === 'player' ? `asked by a player: “${m.asked ?? ''}”` : m.mode)
  if (m.realism) bits.push(`${m.realism} realism`)
  if (m.model) bits.push(m.model)
  return bits.join(' · ')
}

async function copy(text: string, done: () => void) {
  await copyText(text)
  done()
}

export function EmpireAnnalsView({ state, me, submitting, onAction, onOpen, askClaude, initial }: { state: GameState; me: PlayerId | null; submitting: boolean; onAction: (a: GameAction) => void; onOpen: (id: string) => void; askClaude: AskClaude | null; initial?: string }) {
  const subjects = useMemo(() => annalSubjects(state), [state])
  const [subject, setSubject] = useState<string>(() => initial ?? subjects[0]?.id ?? '')
  const current = subjects.some((x) => x.id === subject) ? subject : (subjects[0]?.id ?? '')
  const kind = subjects.find((x) => x.id === current)?.kind ?? 'empire'
  const directory = useMemo(() => entityDirectory(state, lastFeed(state.gameId) ?? undefined), [state])
  const nameOf = (id: string) => (id.startsWith('empire:') ? empireName(state, id) : (directory.get(id)?.name ?? subjectName(state, id)))
  const currentName = kind === 'empire' ? `the ${nameOf(current)}` : nameOf(current)
  const canAct = me !== null && state.status === 'active' && !submitting
  const [status, setStatus] = useState<string | null>(null)
  const [copied, setCopied] = useState('')
  const [paste, setPaste] = useState('')
  const keep = useKeepUnsent(state)
  const [regenerate, setRegenerate] = useState<string | null>(null)
  const [mode, setMode] = useState<'list' | 'graph' | 'world'>('list')
  const [showRecord, setShowRecord] = useState(false)

  const entries = useMemo(() => (current ? subjectAnnals(state, current) : []), [state, current])
  const record = useMemo(() => (current && showRecord ? subjectGameRecord(state, current) : []), [state, current, showRecord])
  const turns = [...new Set([...entries.map((x) => x.entry.turn), ...record.map((r) => r.turn)])].sort((a, b) => a - b)
  const sources = useMemo(() => (current ? subjectSources(state, current) : []), [state, current])
  const points = useMemo(() => (state.game.annalCritiques ?? []).filter((p) => p.subject === current), [state, current])
  const pass = current ? nextPass(state, current) : null
  const deepest = current ? sourceLayer(state, current) : 0
  const passes = [...new Set([...sources, ...points].filter((x) => x.subject === current && x.meta.mode !== 'player').map((x) => x.meta.passFrom ?? 1))].sort((a, b) => a - b)
  const lastPass = passes.at(-1)
  /** Deleting the last pass: a deeper layer by its layer, else the latest window (reopened). */
  const deleteLast = (): GameAction | null => (!me || lastPass === undefined ? null : deepest > 1 ? { type: 'CHRONICLE_SOURCES_DELETE', playerId: me, subject: current, layerFrom: deepest } : { type: 'CHRONICLE_SOURCES_DELETE', playerId: me, subject: current, reopenFrom: lastPass })
  const layerOpt = { layer: pass?.layer ?? 1 }

  /** A node's text for the graph: an entry, a critique point or a source. */
  const describe = (id: string): string => {
    const a = entries.find((x) => x.entry.id === id)?.entry
    if (a) return `${a.id} · ${a.year}, ${a.place}\n\n${a.text}`
    const p = points.find((x) => x.id === id)
    if (p) return `${p.id} · ${p.kind}, severity ${p.severity} · at ${p.at.join(' to ')}\n\n${p.problem}`
    const s = sources.find((x) => x.id === id)
    if (s) return `${s.id} · ${sourceCitation(s)} · reads with ${s.attachesTo.join(', ')}\n\n${s.text}\n\nDevice: ${s.device}. Answers: ${s.addresses.join(', ') || '—'}.`
    return id
  }

  const flash = (what: string) => {
    setCopied(what)
    setTimeout(() => setCopied(''), 2500)
  }

  /** Two calls: the critique now, then the sources in the background (they arrive as a move). */
  const reinforce = async () => {
    if (!askClaude || !current || !me) return
    if (!nextPass(state, current)) return setStatus('Nothing to reinforce until the annals reach the next turn.')
    setStatus('Claude is reading the annals for weak points, then writing the sources…')
    const r = await reinforceNow(state, askClaude, current)
    setStatus(!r ? 'The critique could not be read.' : r.ok ? 'The sources are being written; they appear here when kept.' : `Claude could not reinforce them: ${r.error}`)
  }

  // Regenerate: the pass was deleted (its window reopened); once the state shows it, reinforce again.
  useEffect(() => {
    if (regenerate && regenerate === current && pass !== null && !submitting) {
      setRegenerate(null)
      void reinforce()
    }
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- the pass's place, not each new object for it, is what shows the deletion
  }, [regenerate, pass?.layer, pass?.throughTurn, submitting])

  if (!subjects.length) return <p className="text-neutral-400">No annals have been written yet.</p>

  // A pasted reply: a critique (it has "points" and no "sources") or the sources answering the last critique pasted.
  const pastedCritique = /"points"\s*:/.test(paste) && !/"sources"\s*:/.test(paste) ? parseCritiqueReply(paste, state, current, passMeta(state, current, 'critique', { mode: 'two-call', ...layerOpt })) : null

  return (
    <div className="flex flex-col gap-4 text-sm text-neutral-200">
      <section className="flex flex-wrap items-center gap-2">
        <h3 className="text-base font-semibold">Annals by subject</h3>
        <select className={input} value={current} onChange={(e) => (setSubject(e.target.value), mode === 'world' && setMode('list'))}>
          {(['empire', 'person', 'place', 'record'] as const).map((k) => (
            <optgroup key={k} label={GROUP[k]}>
              {subjects.filter((x) => x.kind === k).map((x) => (
                <option key={x.id} value={x.id}>
                  {x.kind === 'empire' ? nameOf(x.id) : x.name} ({x.entries} {x.entries === 1 ? 'entry' : 'entries'}, {x.sources} sources)
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        <span className="text-xs text-neutral-500">
          The annals never change; sources that came to light explain them, and every subject an entry is about reads its sources. {kind === 'empire' ? (autoSourcesOn(state) ? 'Empires are reinforced after each round.' : 'Empires are reinforced when you ask.') : 'People, places and records are reinforced when you drill into them.'}{' '}
          {pass ? (pass.layer === 1 ? `Ready to reinforce through turn ${pass.throughTurn} (one turn late).` : `Turns through ${pass.throughTurn} are reinforced (${deepest} ${deepest === 1 ? 'layer' : 'layers'}); the next pass reads their sources too and writes layer ${pass.layer}.`) : 'Nothing to reinforce until the annals reach the next turn.'}
        </span>
      </section>

      <div className="flex gap-1">
        <button className={mode === 'list' ? button : small} onClick={() => setMode('list')}>
          List
        </button>
        <button className={mode === 'graph' ? button : small} onClick={() => setMode('graph')}>
          Graph
        </button>
        <button className={mode === 'world' ? button : small} onClick={() => setMode('world')} title="Every empire, person and place, joined by the entries and sources they share">
          World
        </button>
        {mode === 'list' && (
          <label className="ml-2 flex items-center gap-1 text-xs text-neutral-400" title="The engine's events the annals were written from, turn by turn. Shown here only: no critique, source, chapter, article or podcast ever reads them.">
            <input type="checkbox" checked={showRecord} onChange={(e) => setShowRecord(e.target.checked)} /> Game record
          </label>
        )}
      </div>

      {mode === 'graph' && <SourcesGraph state={state} empire={current} nameOf={nameOf} describe={describe} />}
      {mode === 'world' && <WorldGraph state={state} current={current} nameOf={nameOf} onPick={(id) => (setSubject(id), setMode('list'))} />}

      {mode === 'list' && (current.startsWith('record:') || current.startsWith('keeper:')) && <RecordPaths state={state} subject={current} onPick={setSubject} />}

      <section className={mode !== 'list' ? 'hidden' : 'flex flex-col gap-2'}>
        {turns.map((turn) => (
          <div key={turn} className="flex flex-col gap-2">
            {entries
              .filter((x) => x.entry.turn === turn)
              .map(({ entry, about }) => (
                <EntryCard key={entry.id} state={state} owner={current} entry={entry} about={about} sources={sources.filter((s) => s.attachesTo[0] === entry.id)} also={sources.filter((s) => s.attachesTo.slice(1).includes(entry.id))} nameOf={nameOf} onOpen={onOpen} canDelete={canAct} onDelete={(id) => me && onAction({ type: 'CHRONICLE_SOURCES_DELETE', playerId: me, subject: current, ids: [id] })} />
              ))}
            {record
              .filter((r) => r.turn === turn)
              .map((r) => (
                <GameRecordCard key={`record ${turn}`} record={r} />
              ))}
          </div>
        ))}
      </section>

      {mode === 'list' && points.length > 0 && (
        <details className="rounded border border-neutral-800 p-2">
          <summary className="cursor-pointer font-semibold">The critique ({points.length} points)</summary>
          <ul className="mt-1 flex flex-col gap-1 text-xs">
            {points.map((p) => (
              <PointLine key={p.id} point={p} answered={sources.some((s) => s.addresses.includes(p.id))} canDelete={canAct} onDelete={() => me && onAction({ type: 'CHRONICLE_SOURCES_DELETE', playerId: me, subject: current, ids: [p.id] })} />
            ))}
          </ul>
        </details>
      )}

      {me !== null && (
        <section className="flex flex-col gap-2 rounded border border-neutral-800 p-2">
          <h4 className="font-semibold">{kind === 'empire' ? `Reinforce the annals of ${currentName}` : `Drill into ${currentName}`}</h4>
          <div className="flex flex-wrap gap-2">
            {askClaude && (
              <button className={button} disabled={!canAct || !pass} onClick={() => void reinforce()}>
                {pass && pass.layer > 1 ? `Dig deeper (layer ${pass.layer})` : kind === 'empire' ? 'Reinforce now' : `Drill into ${currentName}`}
              </button>
            )}
            <button className={small} disabled={!pass} onClick={() => void copy(critiqueBrief(state, current, layerOpt)?.prompt ?? '', () => flash('critique'))} title="Call 1 of 2: the critique (problems only). Paste its reply below, then copy call 2.">
              {copied === 'critique' ? 'Copied' : 'Copy prompt (1 of 2: critique)'}
            </button>
            {lastPass !== undefined && (
              <>
                <button className={small} disabled={!canAct} onClick={() => { const a = deleteLast(); if (a) { onAction(a); if (askClaude) setRegenerate(current) } }} title="Delete the last pass's critique and sources and write them again">
                  Regenerate the last pass
                </button>
                <button className={small} disabled={!canAct} onClick={() => { const a = deleteLast(); if (a) onAction(a) }} title="Delete the last pass's critique and sources; its turns can be reinforced again">
                  Delete the last pass
                </button>
              </>
            )}
          </div>
          {status && <p className="text-xs text-neutral-400">{status}</p>}
          {pass && (
            <>
              <textarea className={`${input} h-24 font-mono text-xs`} value={paste} onChange={(e) => setPaste(e.target.value)} placeholder="Paste Claude’s reply: first the critique (then copy prompt 2 of 2), then the sources" />
              {pastedCritique && (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span>{pastedCritique.points.length} critique points read.</span>
                  <button className={small} onClick={() => void copy(sourcesBrief(state, current, pastedCritique.points, layerOpt)?.prompt ?? '', () => { flash('sources'); pending.set(state.gameId + current, pastedCritique.points) })}>
                    {copied === 'sources' ? 'Copied' : 'Copy prompt (2 of 2: sources)'}
                  </button>
                </div>
              )}
              {/"sources"\s*:/.test(paste) && <PasteSources state={state} empire={current} reply={paste} me={me} canAct={canAct} onAction={(a) => (keep(onAction(a), actionStored(state, a.type), () => setPaste((now) => now || paste)), setPaste(''))} />}
            </>
          )}
        </section>
      )}

      {me !== null && <AskAbout state={state} subject={current} name={currentName} me={me} canAct={canAct} askClaude={askClaude} onAction={onAction} points={points.filter((p) => p.kind === 'question')} sources={sources} />}
    </div>
  )
}

/**
 * A player's own question or instruction about this meta-annal (Lior,
 * 9 Dec 2026), answered with sources through the same checks; kept tagged
 * with the question. Each question asked shows with Regenerate and Delete.
 */
function AskAbout({ state, subject, name, me, canAct, askClaude, onAction, points, sources }: { state: GameState; subject: string; name: string; me: PlayerId; canAct: boolean; askClaude: AskClaude | null; onAction: (a: GameAction) => void; points: AnnalCritiquePoint[]; sources: AnnalSource[] }) {
  const [question, setQuestion] = useState('')
  const [reply, setReply] = useState('')
  const keep = useKeepUnsent(state)
  const [status, setStatus] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const brief = useMemo(() => (question.trim() ? questionBrief(state, subject, question) : null), [state, subject, question])
  /** Asks; false when it couldn't be asked, so the question stays in its box. */
  const ask = async (q: string): Promise<boolean> => {
    if (!askClaude) return false
    const req = questionRequest(state, subject, q, me)
    if (!req) {
      setStatus('These annals have nothing before their latest turn to answer from yet.')
      return false
    }
    setStatus('Claude is looking for sources that answer it…')
    const r = await askClaude(req)
    setStatus(r.ok ? 'The sources are being written; they appear above when kept.' : `Claude could not answer: ${r.error}`)
    return r.ok
  }
  const forget = (p: AnnalCritiquePoint): GameAction => ({ type: 'CHRONICLE_SOURCES_DELETE', playerId: me, subject, ids: [p.id, ...sources.filter((s) => s.addresses.includes(p.id)).map((s) => s.id)] })
  const pasted = reply.trim() && question.trim() ? questionAction(reply, state, subject, question, me) : null
  return (
    <section className="flex flex-col gap-2 rounded border border-neutral-800 p-2">
      <h4 className="font-semibold">Ask about the annals of {name}</h4>
      <p className="text-xs text-neutral-500">A question (“why did they leave?”) or an instruction (“find the rival’s version of the raid”). The answer comes as sources, checked like any other: they explain the annals, never change them.</p>
      <textarea className={`${input} h-16`} value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Your question or instruction" maxLength={600} />
      <div className="flex flex-wrap gap-2">
        {askClaude && (
          <button className={button} disabled={!canAct || !brief} onClick={() => void ask(question).then((asked) => asked && setQuestion((now) => (now === question ? '' : now)))}>
            Ask Claude
          </button>
        )}
        <button className={small} disabled={!brief} onClick={() => void copy(brief?.prompt ?? '', () => (setCopied(true), setTimeout(() => setCopied(false), 2500)))}>
          {copied ? 'Copied' : 'Copy prompt'}
        </button>
      </div>
      {brief && <textarea className={`${input} h-16 font-mono text-xs`} value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Or paste Claude’s reply to the copied prompt" />}
      {pasted && (pasted.ok ? (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span>{pasted.parsed.sources.length} sources pass the checks{pasted.parsed.rejected.length ? `, ${pasted.parsed.rejected.length} rejected` : ''}.</span>
          <button className={small} disabled={!canAct} onClick={() => (keep(onAction(pasted.action), actionStored(state, pasted.action.type), () => (setReply((now) => now || reply), setQuestion((now) => now || question))), setReply(''), setQuestion(''))}>
            Keep these sources
          </button>
        </div>
      ) : <p className="text-xs text-red-400">{pasted.error}</p>)}
      {status && <p className="text-xs text-neutral-400">{status}</p>}
      {points.length > 0 && (
        <ul className="flex flex-col gap-1 text-xs">
          {points.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-2">
              <span className="flex-1">
                “{p.problem}” <span className="text-neutral-500">· {sources.filter((s) => s.addresses.includes(p.id)).length} sources · {p.id}</span>
              </span>
              {askClaude && (
                <button className={small} disabled={!canAct} onClick={() => { onAction(forget(p)); void ask(p.problem) }} title="Delete this question's sources and ask it again">
                  Regenerate
                </button>
              )}
              <button className={small} disabled={!canAct} onClick={() => onAction(forget(p))} title="Delete this question and its sources">
                Delete
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

/** Per game and empire: the critique points whose sources prompt was copied, so the pasted sources keep them. */
const pending = new Map<string, AnnalCritiquePoint[]>()

function PasteSources({ state, empire, reply, me, canAct, onAction }: { state: GameState; empire: string; reply: string; me: PlayerId; canAct: boolean; onAction: (a: GameAction) => void }) {
  const points = pending.get(state.gameId + empire) ?? []
  const built = sourcesAction(reply, state, empire, points, {}, me)
  if (!built.ok) return <p className="text-xs text-red-400">{built.error}</p>
  const { parsed } = built
  return (
    <div className="flex flex-col gap-1 text-xs">
      <span>
        {parsed.sources.length} sources pass the checks{parsed.rejected.length ? `, ${parsed.rejected.length} rejected` : ''}.
      </span>
      {parsed.rejected.map((r, i) => (
        <span key={i} className="text-red-400">
          Rejected “{r.text}…”: {r.errors.join('; ')}
        </span>
      ))}
      {parsed.problems.map((p, i) => (
        <span key={i} className="text-amber-400">
          {p}
        </span>
      ))}
      <button className={`${button} self-start`} disabled={!canAct || !parsed.sources.length} onClick={() => onAction(built.action)}>
        Keep these sources
      </button>
    </div>
  )
}

function PointLine({ point, answered, canDelete, onDelete }: { point: AnnalCritiquePoint; answered: boolean; canDelete: boolean; onDelete: () => void }) {
  return (
    <li className="flex items-start gap-2">
      <span className="flex-1">
        <b>{point.kind}</b> (severity {point.severity}) at {point.at.join(' to ')}: {point.problem} {!answered && <i className="text-neutral-500">(no source answers it)</i>}
        <span className="block text-neutral-500">{metaLine(point.meta)}</span>
      </span>
      {canDelete && (
        <button className={small} onClick={onDelete}>
          Delete
        </button>
      )}
    </li>
  )
}

function EntryCard({ state, owner, entry, about, sources, also, nameOf, onOpen, canDelete, onDelete }: { state: GameState; owner: string; entry: AnnalEntry; about: boolean; sources: AnnalSource[]; also: AnnalSource[]; nameOf: (id: string) => string; onOpen: (id: string) => void; canDelete: boolean; onDelete: (id: string) => void }) {
  const [account, setAccount] = useState<'no' | 'record' | 'prompt'>('no')
  const [copied, setCopied] = useState(false)
  const engine = useMemo(() => (account === 'no' ? null : engineAccount(state, entry, cachedFeed(state))), [account, state, entry])
  return (
    <article id={`by-empire-${entry.id}`} className="rounded border border-neutral-800 p-2">
      <h4 className="font-semibold text-amber-200">
        {entry.year} <span className="font-normal italic text-neutral-400">{entry.place}</span>
        {!about && <span className="ml-1 text-xs font-normal text-neutral-500">(known to them)</span>}
      </h4>
      <ChronicleText text={entry.text} onOpen={onOpen} />
      <div className="mt-1 flex flex-wrap items-center gap-1 text-xs text-neutral-500">
        {entry.entities.slice(0, 8).map((id) => (
          <EntityChip key={id} id={id} name={nameOf(id)} onOpen={onOpen} />
        ))}
        <span className="ml-auto">
          {entry.id} · turn {entry.turn} · {metaLine(entry.meta)}
        </span>
      </div>
      <div className="mt-1 flex flex-wrap gap-1">
        <button className={small} onClick={() => setAccount(account === 'record' ? 'no' : 'record')} title="What the engine gave the annals' writer for these events. For reading only: sources are never written from it.">
          {account === 'record' ? 'Hide the engine’s account' : 'The engine’s account'}
        </button>
        {account !== 'no' && engine && (
          <>
            <button className={small} onClick={() => setAccount(account === 'prompt' ? 'record' : 'prompt')}>
              {account === 'prompt' ? 'Only the record' : 'The whole prompt'}
            </button>
            <button className={small} onClick={() => void copy(engine.prompt, () => setCopied(true))}>
              {copied ? 'Copied' : 'Copy prompt'}
            </button>
          </>
        )}
      </div>
      {account !== 'no' && <pre className="mt-1 max-h-72 overflow-auto whitespace-pre-wrap rounded bg-neutral-950 p-2 text-xs text-neutral-400">{engine ? (account === 'prompt' ? engine.prompt : engine.record) : 'The engine has no account of these events.'}</pre>}
      {sources.map((s) => (
        <SourceCard key={s.id} source={s} fate={sourceFateNote(state, s)} owner={owner} canDelete={canDelete} onDelete={() => onDelete(s.id)} onOpen={onOpen} nameOf={nameOf} />
      ))}
      {also.length > 0 && <p className="mt-1 text-xs text-neutral-500">Also read with: {also.map((s) => `${sourceCitation(s)} (under ${s.attachesTo[0]})`).join('; ')}.</p>}
    </article>
  )
}

/** One turn of the game record (chronicleGameRecord.ts): the engine's events, each with the entry that tells it. For reading only: never narration input. */
function GameRecordCard({ record }: { record: GameRecordTurn }) {
  const go = (id: string) => document.getElementById(`by-empire-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  return (
    <details className="rounded border border-dashed border-neutral-700 bg-neutral-950 p-2 text-xs text-neutral-400">
      <summary className="cursor-pointer">
        <span className="font-mono uppercase tracking-wide text-neutral-500">Game record</span> · turn {record.turn} · {record.lines.length} {record.lines.length === 1 ? 'event' : 'events'}
        {record.lines.some((l) => !l.toldBy) && <span className="ml-1 text-neutral-500">({record.lines.filter((l) => !l.toldBy).length} not in the annals)</span>}
      </summary>
      <ul className="mt-1 flex flex-col gap-0.5">
        {record.lines.map(({ event: e, toldBy }) => (
          <li key={e.seq} className="flex gap-2">
            <span className="w-10 shrink-0 font-mono text-neutral-600">#{e.seq}</span>
            <span className="w-24 shrink-0 text-neutral-500">{e.when} · {e.kind}</span>
            <span className="text-neutral-300">{e.text}</span>
            {toldBy ? (
              <button className="ml-auto shrink-0 underline decoration-dotted" onClick={() => go(toldBy)}>
                {toldBy}
              </button>
            ) : (
              <span className="ml-auto shrink-0 text-neutral-600">not told</span>
            )}
          </li>
        ))}
      </ul>
    </details>
  )
}

/** A record's path, or the paths of the records a keeper keeps (chronicleRecords.ts). */
function RecordPaths({ state, subject, onPick }: { state: GameState; subject: string; onPick: (id: string) => void }) {
  const recs = subject.startsWith('record:') ? annalRecords(state).filter((r) => r.id === subject) : keeperRecords(state, subject)
  return (
    <section className="flex flex-col gap-2 rounded border border-purple-900 p-2">
      {recs.map((r) => (
        <div key={r.id}>
          <h4 className="font-semibold">
            {r.name} {r.lost && <span className="ml-1 rounded border border-rose-800 px-1 text-xs text-rose-300">lost</span>}
          </h4>
          <p className="text-xs text-neutral-400">
            Kept by{' '}
            <button className="underline decoration-dotted" onClick={() => onPick(r.keeper)}>
              {r.keeperName}
            </button>
            : {keeperBias(r, state)}
          </p>
          {subject.startsWith('keeper:') && (
            <button className="text-xs underline decoration-dotted" onClick={() => onPick(r.id)}>
              Open the record
            </button>
          )}
          <ol className="mt-1 flex flex-col gap-0.5 text-xs">
            {r.steps.map((st) => (
              <li key={`${st.kind} ${st.seq}`}>
                <span className="text-neutral-500">{st.year}</span> <b className={st.kind === 'found' || st.kind === 'relearned' ? 'text-emerald-300' : ['destroyed', 'buried', 'died-out'].includes(st.kind) ? 'text-rose-300' : 'text-purple-300'}>{st.kind}</b>: {st.text}; <span className="text-neutral-400">{st.keeper}</span>.
              </li>
            ))}
          </ol>
          {r.kind !== 'annals' && <p className="mt-1 text-xs text-neutral-500">Holds {r.sources.length} {r.sources.length === 1 ? 'source' : 'sources'}: {r.sources.join(', ') || '—'}.</p>}
        </div>
      ))}
    </section>
  )
}

function SourceCard({ source: s, fate, owner, canDelete, onDelete, onOpen, nameOf }: { source: AnnalSource; fate: string | null; owner: string; canDelete: boolean; onDelete: () => void; onOpen: (id: string) => void; nameOf: (id: string) => string }) {
  const voice = sourceVoice(s)
  return (
    <details className="ml-3 mt-2 border-l-2 border-neutral-700 pl-2">
      <summary className="cursor-pointer text-xs">
        <b>{KIND[s.kind]}</b> <span className={`rounded border px-1 ${CONFIDENCE[s.confidence]}`}>{s.confidence}</span> <span className="text-neutral-400">{s.voice}</span>
        {voice && voice !== owner && <span className="ml-1 rounded border border-neutral-700 px-1 text-neutral-400">{nameOf(voice)} voice</span>}
        {s.subject !== owner && <span className="ml-1 rounded border border-sky-900 px-1 text-sky-300">from the annals of {s.subject.startsWith('empire:') ? 'the ' : ''}{nameOf(s.subject)}</span>}
        {fate && <span className={`ml-1 rounded border px-1 ${fate.startsWith('lost') ? 'border-rose-900 text-rose-300' : 'border-emerald-900 text-emerald-300'}`} title={fate}>{fate.startsWith('lost') ? 'lost: once told only' : fate.startsWith('learned') ? 'learned again' : 'came to light'}</span>}
      </summary>
      {fate && <p className="mt-1 text-xs text-neutral-500">{fate.charAt(0).toUpperCase() + fate.slice(1)}.</p>}
      <ChronicleText text={s.text} onOpen={onOpen} className="mt-1 italic" />
      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-neutral-500">
        <span>Device: {s.device || '—'}</span>
        <span>Adds: {s.adds.join(', ') || '—'}</span>
        {s.attachesTo.length > 1 && <span>Reads with {s.attachesTo.slice(1).join(', ')}</span>}
        {s.addresses.length > 0 && <span>Answers {s.addresses.join(', ')}</span>}
        <span>
          {s.id} · {metaLine(s.meta)}
        </span>
        {canDelete && (
          <button className={small} onClick={onDelete}>
            Delete
          </button>
        )}
      </div>
    </details>
  )
}
