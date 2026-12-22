// The Annals page of the Chronicle tab: the annals so far (chronicleAnnals.ts),
// the chronicle's first pass — the game record told as dated history with
// nothing of the game in it — grouped by year, with what each entry is about,
// who knew of it and what it follows from; the ledger of fixed facts; and the
// tools to continue them: ask the server's Claude for the next round now, or
// copy the annals brief (the next round, or every unwritten turn at once) and
// paste Claude's reply back (CHRONICLE_ANNALS); a reply is read against the
// stretch it tells (annalsReplyThrough).

import { copyText } from '../copyText.ts'
import { useMemo, useRef, useState } from 'react'
import { annalsBrief, annalsEnd, annalsEndAll, annalsFixRequest, annalsLedger, annalsReplyThrough, annalsThrough, arcsAction, arcsBackfillBrief, missingArcs, parseAnnalsReply, unwrittenTurns } from '../../chronicleAnnals.ts'
import { arcsRequest, autoChronicleOn } from '../../chronicleAI.ts'
import { entityDirectory } from '../../chronicleIndex.ts'
import type { GameState } from '../../rules.ts'
import type { GameAction, PlayerId } from '../../types.ts'
import { cachedFeed, lastFeed } from '../chronicleFeedCache.ts'
import type { AskClaude } from './autoChapter.ts'
import { actionStored, useKeepUnsent } from '../keepUnsent.ts'
import { writeAnnals, type PeriodProgress, type WriteScope } from './framedPeriod.ts'
import { ChronicleText, EntityChip } from './ChronicleText.tsx'

const input = 'rounded border border-neutral-700 bg-neutral-900 px-2 py-1 text-sm text-neutral-100'
const button = 'rounded bg-amber-700 px-3 py-1 text-sm font-medium text-white hover:bg-amber-600 disabled:opacity-40'

export function AnnalsView({ state, me, submitting, onAction, onOpen, askClaude }: { state: GameState; me: PlayerId | null; submitting: boolean; onAction: (a: GameAction) => void; onOpen: (id: string) => void; askClaude: AskClaude | null }) {
  const g = state.game
  const annals = useMemo(() => g.annals ?? [], [g.annals])
  const directory = useMemo(() => entityDirectory(state, lastFeed(state.gameId) ?? undefined), [state])
  const nameOf = (id: string) => directory.get(id)?.name ?? id
  const next = annalsEnd(state)
  const canAct = me !== null && state.status === 'active'
  const all = annalsEndAll(state)
  const turnsLeft = unwrittenTurns(state)
  const [copied, setCopied] = useState<'no' | 'next' | 'all'>('no')
  const [paste, setPaste] = useState('')
  const keep = useKeepUnsent(state)
  const [fixCopied, setFixCopied] = useState(false)
  /** Where the pasted reply stops: the next round, or further for a reply to the brief for every unwritten turn. */
  const pasteThrough = useMemo(() => (paste.trim() ? annalsReplyThrough(state, paste) : null), [paste, state])
  const parsed = useMemo(() => (pasteThrough !== null ? parseAnnalsReply(paste, state, pasteThrough, cachedFeed(state)) : null), [paste, state, pasteThrough])
  const byTurn = useMemo(() => {
    const out = new Map<number, typeof annals>()
    for (const a of annals) out.set(a.turn, [...(out.get(a.turn) ?? []), a])
    return [...out]
  }, [annals])

  /** The annals brief for the next round, or (`whole`) for every unwritten turn at once. */
  const copy = async (whole: boolean) => {
    const brief = annalsBrief(state, { feed: cachedFeed(state), ...(whole && all !== null ? { through: all } : {}) })
    if (!brief) return
    await copyText(brief.prompt)
    setCopied(whole ? 'all' : 'next')
    setTimeout(() => setCopied('no'), 2500)
  }

  return (
    <div className="flex flex-col gap-4 text-sm text-neutral-200">
      <section>
        <h3 className="mb-1 text-base font-semibold">The annals</h3>
        <p className="mb-2 text-xs text-neutral-500">What happened, as dated history with nothing of the game in it. Each round is told once and binds every later telling.</p>
        {annals.length === 0 && <p className="text-neutral-400">No annals have been written yet.</p>}
        {byTurn.map(([turn, entries]) => (
          <div key={turn} className="mb-3">
            <h4 className="font-semibold text-amber-200">{entries[0].year || `Turn ${turn}`}</h4>
            <ul className="mt-1 flex flex-col gap-2">
              {entries.map((a) => (
                <li key={a.id} id={a.id} className="rounded border border-neutral-800 p-2">
                  {a.place && <p className="text-xs italic text-neutral-400">{a.place}</p>}
                  <ChronicleText text={a.text} onOpen={onOpen} />
                  <div className="mt-1 flex flex-wrap items-center gap-1 text-xs text-neutral-500">
                    {a.entities.map((id) => (
                      <EntityChip key={id} id={id} name={nameOf(id)} onOpen={onOpen} />
                    ))}
                    {a.knownTo.length > 0 && <span className="ml-1">Known to: {a.knownTo.map(nameOf).join(', ')}.</span>}
                    {a.followsFrom.length > 0 && (
                      <span className="ml-1">
                        Follows from:{' '}
                        {a.followsFrom.map((f, i) => (
                          <span key={f}>
                            {i > 0 && ', '}
                            <a className="underline hover:text-neutral-300" href={`#${f}`}>
                              {annals.find((x) => x.id === f)?.place || f}
                            </a>
                          </span>
                        ))}
                      </span>
                    )}
                    <span className="ml-auto">events {a.events.map((e) => `#${e}`).join(', ')}</span>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>
      <section className="flex flex-col gap-2">
        <h3 className="font-semibold">Continue the annals</h3>
        {next === null ? (
          <p className="text-xs text-neutral-400">The annals are up to date (through event #{annalsThrough(state)}).</p>
        ) : (
          <p className="text-xs text-neutral-400">
            Next: events #{annalsThrough(state) + 1} to #{next}, one round. {askClaude && autoChronicleOn(state) ? 'Claude writes them after every round on its own.' : ''}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2">
          {askClaude && canAct && <WriteAnnals state={state} askClaude={askClaude} />}
          <button className={button} disabled={next === null} onClick={() => void copy(false)}>
            {copied === 'next' ? 'Copied' : 'Copy annals brief'}
          </button>
          {turnsLeft > 1 && (
            <button className={button} onClick={() => void copy(true)} title={`One brief for events #${annalsThrough(state) + 1} to #${all}: every turn the annals haven’t written yet.`}>
              {copied === 'all' ? 'Copied' : `Copy the full annals brief (all ${turnsLeft} unwritten turns)`}
            </button>
          )}
        </div>
        {canAct && <ArcsBackfill state={state} me={me} submitting={submitting} onAction={onAction} askClaude={askClaude} />}
        {canAct && next !== null && (
          <>
            <textarea
              className={`${input} h-28`}
              placeholder="Paste Claude’s whole annals reply (its JSON)"
              value={paste}
              onChange={(e) => {
                setPaste(e.target.value)
                setFixCopied(false)
              }}
            />
            {parsed && <span className="text-xs text-neutral-400">{parsed.entries.length} entries{parsed.ledger ? ', with the ledger' : ''}.</span>}
            {parsed?.errors.map((p) => (
              <span key={p} className="text-xs font-medium text-red-400">
                Can’t add this yet: {p}
              </span>
            ))}
            {parsed?.problems.map((p) => (
              <span key={p} className="text-xs text-amber-300">
                {p}
              </span>
            ))}
            {parsed && parsed.errors.length > 0 && (
              <button className={`${button} self-start`} onClick={() => void copyText(annalsFixRequest(parsed)).then(() => setFixCopied(true))}>
                {fixCopied ? 'Copied: paste it to Claude, then paste its new reply here' : 'Copy a fix request for Claude'}
              </button>
            )}
            <button
              className={`${button} self-start`}
              disabled={submitting || !parsed || parsed.errors.length > 0}
              onClick={() => {
                if (!parsed || me === null || pasteThrough === null) return
                const sent = onAction({ type: 'CHRONICLE_ANNALS', playerId: me, entries: parsed.entries, coversThroughEvent: pasteThrough, ...(parsed.ledger ? { ledger: parsed.ledger } : {}) })
                keep(sent, actionStored(state, 'CHRONICLE_ANNALS'), () => setPaste((now) => now || paste))
                setPaste('')
              }}
            >
              Add annals (through event #{pasteThrough ?? next})
            </button>
          </>
        )}
      </section>
      <section>
        <details>
          <summary className="cursor-pointer font-semibold">The ledger (calendar, scale, names, translations)</summary>
          <p className="mt-1 max-h-64 overflow-auto whitespace-pre-wrap text-xs text-neutral-300">{annalsLedger(state)}</p>
        </details>
      </section>
    </div>
  )
}

/**
 * Ambitions, customs and results for turns already written: annals written
 * before the arc entries existed (chronicleArcs.ts) lack them, and the next
 * rounds only add their own. This adds the missing ones beside the written
 * annals, which stay as they are, so their sources and links keep holding
 * (CHRONICLE_ARCS). Hidden when none are missing.
 */
export function ArcsBackfill({ state, me, submitting, onAction, askClaude }: { state: GameState; me: PlayerId; submitting: boolean; onAction: (a: GameAction) => void; askClaude: AskClaude | null }) {
  const missing = useMemo(() => missingArcs(state), [state])
  const [asked, setAsked] = useState<{ count: number; error?: string } | null>(null)
  const [copied, setCopied] = useState(false)
  const [paste, setPaste] = useState('')
  const keep = useKeepUnsent(state)
  if (!missing.length) return null
  const waiting = asked && !asked.error && missing.length >= asked.count
  const built = paste.trim() ? arcsAction(paste, state, me) : null
  return (
    <div className="flex flex-col gap-2 border-t border-neutral-800 pt-2">
      <p className="text-xs text-neutral-400">
        {missing.length} ambition, custom and result entr{missing.length === 1 ? 'y is' : 'ies are'} missing from turns written before the annals told them. Adding them leaves the written annals as they are.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        {askClaude && (
          <button
            className={button}
            disabled={!!waiting}
            onClick={() => {
              const req = arcsRequest(state)
              if (!req) return
              setAsked({ count: missing.length })
              void askClaude(req).then((r) => setAsked(r && !r.ok ? { count: missing.length, error: r.error } : { count: missing.length }))
            }}
          >
            {waiting ? 'Claude is writing…' : `Add ambitions and results to past turns (${missing.length})`}
          </button>
        )}
        <button className={button} onClick={() => void copyText(arcsBackfillBrief(state)?.prompt ?? '').then(() => setCopied(true))}>
          {copied ? 'Copied' : 'Copy the ambitions brief'}
        </button>
        {asked?.error && <span className="text-xs font-medium text-red-400">Couldn’t ask for them: {asked.error}</span>}
      </div>
      <textarea className={`${input} h-20`} placeholder="Paste Claude’s reply to the ambitions brief here" value={paste} onChange={(e) => setPaste(e.target.value)} />
      {built && !built.ok && <p className="text-xs text-red-400">{built.error}</p>}
      {paste.trim() && (
        <button
          className={`${button} self-start`}
          disabled={submitting || !built?.ok}
          onClick={() => {
            if (built?.ok) {
              keep(onAction(built.action), actionStored(state, built.action.type), () => setPaste((now) => now || paste))
              setPaste('')
            }
          }}
        >
          Add {built?.ok ? built.parsed.entries.length : ''} entries to the annals
        </button>
      )}
    </div>
  )
}

/**
 * Writing the annals (Lior, 11 Dec 2026: "there should be three buttons:
 * write next missing action, write next missing turn, write all missing").
 * Each runs Translate, Scope, Frame, Tell (framedPeriod.ts): one empire
 * action at a time, framed (belief, desire, intention) before it is told, on
 * a click only. Stop ends after the action being written; what was kept
 * stays, and any button goes on from there.
 */
export function WriteAnnals({ state, askClaude }: { state: GameState; askClaude: AskClaude }) {
  const current = useRef(state)
  current.current = state
  const stop = useRef(false)
  const [progress, setProgress] = useState<PeriodProgress | null>(null)
  const [running, setRunning] = useState<WriteScope | null>(null)
  const [error, setError] = useState<string | null>(null)
  const next = annalsEnd(state)
  if (next === null && !running) return null
  const name = (id: string | null) => (id ? `the ${state.game.empires[id]?.name ?? state.game.fallen.find((e) => e.id === id)?.name ?? id}` : 'the world')
  const turns = unwrittenTurns(state)
  const start = (scope: WriteScope) => {
    stop.current = false
    setError(null)
    setProgress(null)
    setRunning(scope)
    void writeAnnals(() => current.current, askClaude, scope, setProgress, () => stop.current)
      .then((r) => {
        if (!r.ok) setError(r.error)
      })
      .catch((e) => setError(String((e as Error)?.message ?? e)))
      .finally(() => setRunning(null))
  }
  return (
    <>
      {running ? (
        <button className={button} onClick={() => (stop.current = true)} title="Stops after the action being written; what was kept stays.">
          {progress ? `Period ${progress.turn}: ${progress.doing === 'framing' ? 'framing' : 'telling'} ${name(progress.actor)}’s action (${progress.step} of ${progress.of})… Stop` : 'Starting… Stop'}
        </button>
      ) : (
        <>
          <button className={button} onClick={() => start('action')} title="Claude frames the next untold empire action (what each people believed, desired and intended), then writes its annals.">
            Write next missing action
          </button>
          <button className={button} onClick={() => start('turn')} title="The same, for every untold action of the next untold period, one after another.">
            Write next missing turn
          </button>
          <button className={button} onClick={() => start('all')} title="The same, for every untold action, period after period, until the annals reach the turn in play.">
            {`Write all missing (${turns} turn${turns === 1 ? '' : 's'})`}
          </button>
        </>
      )}
      {error && <span className="text-xs font-medium text-red-400">Couldn’t write the annals: {error}</span>}
    </>
  )
}
