// The Annals page of the Chronicle tab: the annals so far (chronicleAnnals.ts),
// the chronicle's first pass — the game record told as dated history with
// nothing of the game in it — grouped by year, with what each entry is about,
// who knew of it and what it follows from; the ledger of fixed facts; and the
// tools to continue them: ask the server's Claude for the next round now, or
// copy the annals brief and paste Claude's reply back (CHRONICLE_ANNALS).

import { useMemo, useState } from 'react'
import { annalsBrief, annalsEnd, annalsFixRequest, annalsLedger, annalsThrough, parseAnnalsReply } from '../../chronicleAnnals.ts'
import { entityDirectory } from '../../chronicleIndex.ts'
import type { GameState } from '../../rules.ts'
import type { GameAction, PlayerId } from '../../types.ts'
import { cachedFeed, lastFeed } from '../chronicleFeedCache.ts'
import { requestAnnals, type AskClaude } from './autoChapter.ts'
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
  const [asked, setAsked] = useState<{ at: number; error?: string } | null>(null)
  const waiting = asked && !asked.error && annalsThrough(state) <= asked.at
  const [copied, setCopied] = useState(false)
  const [paste, setPaste] = useState('')
  const [fixCopied, setFixCopied] = useState(false)
  const parsed = useMemo(() => (paste.trim() && next !== null ? parseAnnalsReply(paste, state, next, cachedFeed(state)) : null), [paste, state, next])
  const byTurn = useMemo(() => {
    const out = new Map<number, typeof annals>()
    for (const a of annals) out.set(a.turn, [...(out.get(a.turn) ?? []), a])
    return [...out]
  }, [annals])

  const copy = async () => {
    const brief = annalsBrief(state, { feed: cachedFeed(state) })
    if (!brief) return
    await navigator.clipboard.writeText(brief.prompt)
    setCopied(true)
    setTimeout(() => setCopied(false), 2500)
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
            Next: events #{annalsThrough(state) + 1} to #{next}, one round. {askClaude ? 'Claude writes them after every round on its own.' : ''}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2">
          {askClaude && canAct && (
            <button
              className={button}
              disabled={next === null || !!waiting}
              onClick={() => {
                const at = annalsThrough(state)
                setAsked({ at })
                void requestAnnals(state, askClaude).then((r) => setAsked(r && !r.ok ? { at, error: r.error } : { at }))
              }}
            >
              {waiting ? 'Claude is writing…' : 'Write the next annals now'}
            </button>
          )}
          <button className={button} disabled={next === null} onClick={() => void copy()}>
            {copied ? 'Copied' : 'Copy annals brief'}
          </button>
          {asked?.error && <span className="text-xs font-medium text-red-400">Couldn’t ask for the annals: {asked.error}</span>}
        </div>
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
              <button className={`${button} self-start`} onClick={() => void navigator.clipboard?.writeText(annalsFixRequest(parsed)).then(() => setFixCopied(true))}>
                {fixCopied ? 'Copied: paste it to Claude, then paste its new reply here' : 'Copy a fix request for Claude'}
              </button>
            )}
            <button
              className={`${button} self-start`}
              disabled={submitting || !parsed || parsed.errors.length > 0}
              onClick={() => {
                if (!parsed || me === null) return
                onAction({ type: 'CHRONICLE_ANNALS', playerId: me, entries: parsed.entries, coversThroughEvent: next, ...(parsed.ledger ? { ledger: parsed.ledger } : {}) })
                setPaste('')
              }}
            >
              Add annals (through event #{next})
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
