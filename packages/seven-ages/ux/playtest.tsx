// The play-test page: the manual test cases (../MANUAL_TESTS.md,
// ./playtestCases.ts) one after another, each starting on its own position,
// with its steps and expected results beside the real GameView. Open it from
// the dev server (npm run dev) or the deployed site, no sign-in needed:
//
//   http://localhost:5173/packages/seven-ages/ux/playtest.html
//   https://<the site>/playtest   (vercel.json; a second page in vite.config.ts)
//   …?case=G1            jump to a case
//   …?filter=changed     only cases whose code changed since they passed
//
// Everything runs in this browser, through the real rules, like a hotseat
// game: the view follows whoever must act (or a seat you pick), Undo/Redo
// work from the start of the case, and with hidden information on the view
// is redacted the way the server would send it. Results (pass / fail / skip
// and a note) go to the local Supabase when the page runs against one (with
// a history of every result), otherwise to this browser (./playtestStore.ts). Each pass remembers a hash of the
// files the case covers (./playtestCovers.ts), as this page was served or
// built from; when any of them changes the case is marked "changed" so it
// gets played again. `node
// packages/seven-ages/ux/affected.ts [base]` lists the same from a git diff.
// The effect tests (../effects) are in the list too, after the manual cases:
// each plays itself on the board, step by step (./EffectPlayer.tsx), until you
// make a move of your own. A passed one is marked "changed" when it plays out
// differently from the time it passed, whatever file that comes from.
// In the case list a double-click moves a case's status one step on and a
// triple-click one step back; "Copy id" puts the open case's id and title on
// the clipboard. Not part of the app itself.

import '../../../src/index.css'
import { applyRedoAction, applyUndoAction, buildGameLog, resolveHistory } from '@game-platform/sdk'
import type { PlatformSlots } from '@game-platform/sdk/ui'
import { StrictMode, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { redact, type GameState } from '../src/rules.ts'
import { play } from '../src/testing.ts'
import type { GameAction } from '../src/types.ts'
import { GameView } from '../src/view/GameView.tsx'
import { AREAS } from '../effects/areas.ts'
import { runCase } from '../effects/kit.ts'
import { EffectBar, EffectDetails, story, WATCH_CASES } from './EffectPlayer.tsx'
import { buildCase, CASES as MANUAL_CASES, type Case } from './playtestCases.ts'
import { coversOf } from './playtestCovers.ts'
import SQL from './playtestResults.sql?raw'
import { openStore, readBrowser, type Result, type Store, type TestRecord } from './playtestStore.ts'

type Status = 'pass' | 'changed' | 'fail' | 'skip' | 'todo'
type Filter = 'all' | 'todo' | 'changed' | 'R' | 'E'

const CASES: Case[] = [...MANUAL_CASES, ...WATCH_CASES]

/**
 * The source text of every file a case may cover, loaded on demand — in dev
 * from the working tree, in a build from the text bundled at build time (so
 * the deployed page knows which code it was built from). Keep these patterns
 * wide enough for every path in ./playtestCovers.ts.
 */
const SOURCES = import.meta.glob<string>(
  [
    '/packages/seven-ages/src/*.ts',
    '/packages/seven-ages/src/engine/*.ts',
    '/packages/seven-ages/src/view/**/*.{ts,tsx}',
    '/packages/seven-ages/src/data/artefacts.ts',
    '/packages/seven-ages/src/data/maps/ce.ts',
    '/packages/sdk/src/*.ts',
    '/src/pages/GamePage.tsx',
    '/supabase/functions/_shared/gameEnforcement.ts',
  ],
  { query: '?raw', import: 'default' },
)

/** SHA-256 of the files a case covers. */
async function hashFiles(files: string[], cache: Map<string, Promise<string>>): Promise<string> {
  const one = (f: string) => {
    if (!cache.has(f)) cache.set(f, SOURCES[`/${f}`] ? SOURCES[`/${f}`]() : Promise.resolve(`missing ${f}`))
    return cache.get(f)!
  }
  const texts = await Promise.all(files.map(one))
  const bytes = new TextEncoder().encode(files.map((f, i) => `${f}\n${texts[i]}`).join('\n\u0000'))
  return shortHash(bytes)
}

async function shortHash(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 16)
}

/** What a case's result is remembered with: the code it covers, or for an effect test how it plays out. */
function hashCase(c: Case, cache: Map<string, Promise<string>>): Promise<string> {
  return c.watch ? shortHash(new TextEncoder().encode(story(c.watch.case, runCase(c.watch.case)))) : hashFiles(coversOf(c), cache)
}

function statusOf(rec: TestRecord | undefined, hash: string | undefined): Status {
  if (!rec) return 'todo'
  if (rec.result === 'pass') return hash && rec.hash !== hash ? 'changed' : 'pass'
  return rec.result
}

const BADGE: Record<Status, string> = {
  pass: 'bg-emerald-800 text-emerald-100',
  changed: 'bg-amber-700 text-amber-50',
  fail: 'bg-rose-800 text-rose-100',
  skip: 'bg-neutral-700 text-neutral-300',
  todo: 'bg-neutral-800 text-neutral-400',
}
const LABEL: Record<Status, string> = { pass: '✓', changed: 'changed', fail: '✗', skip: 'skip', todo: '' }

const chip = 'rounded bg-neutral-800 px-2 py-1 text-xs text-neutral-200 hover:bg-neutral-700 disabled:opacity-40'

function PlayTest() {
  const params = new URLSearchParams(location.search)
  const [filter, setFilter] = useState<Filter>((params.get('filter') as Filter) ?? 'all')
  const [caseId, setCaseId] = useState<string>(params.get('case') ?? CASES[0].id)
  const [records, setRecords] = useState(readBrowser)
  const [store, setStore] = useState<Store | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  const noteTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [hashes, setHashes] = useState<Record<string, string>>({})
  /** Which part of the list: '' everything, 'manual', or an area of effect tests. */
  const [part, setPart] = useState(params.get('part') ?? '')
  // On a phone the list covers the board, so it starts closed.
  const [open, setOpen] = useState(() => window.innerWidth >= 700)
  const [viewAs, setViewAs] = useState<string>('follow')
  const [error, setError] = useState<string | null>(null)
  const [run, setRun] = useState(0)
  const c = CASES.find((x) => x.id === caseId) ?? CASES[0]

  // Where results live: the local Supabase if there is one, else this browser.
  useEffect(() => {
    void openStore().then(async (st) => {
      setStore(st)
      try {
        setRecords(await st.load())
      } catch (e) {
        setSaveError((e as Error).message)
      }
    })
  }, [])

  // Hash every case's files once per page load (the dev server serves the working tree).
  useEffect(() => {
    const cache = new Map<string, Promise<string>>()
    void Promise.all(MANUAL_CASES.map(async (x) => [x.id, await hashCase(x, cache)] as const)).then((pairs) => setHashes((h) => ({ ...h, ...Object.fromEntries(pairs) })))
  }, [])
  // An effect test is played to know, so only the passed ones are, a few at a time.
  const passedTests = WATCH_CASES.filter((x) => records[x.id]?.result === 'pass' && !hashes[x.id]).slice(0, 5)
  const passedKey = passedTests.map((x) => x.id).join()
  useEffect(() => {
    if (!passedKey) return
    const t = setTimeout(() => {
      void Promise.all(passedTests.map(async (x) => [x.id, await hashCase(x, new Map())] as const)).then((pairs) => setHashes((h) => ({ ...h, ...Object.fromEntries(pairs) })))
    }, 0)
    return () => clearTimeout(t)
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- the key names the tests
  }, [passedKey])

  // oxlint-disable-next-line react-hooks/exhaustive-deps -- `run` starts the case again from the beginning
  const watched = useMemo(() => (c.watch ? runCase(c.watch.case) : null), [c, run])
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- as above
  const built = useMemo<{ genesis: GameState; problem?: string | null } | null>(() => (c.room ? null : watched ? { genesis: watched.frames[0].state } : buildCase(c)), [c, run])
  const [state, setState] = useState<GameState | null>(built?.genesis ?? null)
  /** The effect test's frame on the board; null once someone has made a move of their own. */
  const [atFrame, setAt] = useState<number | null>(0)
  // Another case may be shorter: until the effect below starts it at 0, this render must not look past its end.
  const at = atFrame !== null && watched ? Math.min(atFrame, watched.frames.length - 1) : atFrame
  const watchFrame = useCallback((n: number) => {
    if (!watched) return
    setAt(n)
    setState(watched.frames[n].state)
    setError(null)
  }, [watched])
  /** A move, an Undo or a Redo made by hand. */
  const byHand = (next: GameState) => {
    setState(next)
    setAt(null)
  }
  useEffect(() => {
    setState(built?.genesis ?? null)
    setAt(0)
    setError(null)
    setViewAs('follow')
    const u = new URL(location.href)
    u.searchParams.set('case', c.id)
    history.replaceState(null, '', u)
  }, [built, c.id])

  // Keep the open case in view in the list, after a reload too.
  const listRef = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    listRef.current?.querySelector(`[data-case="${c.id}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [c.id, filter, open])
  const [copied, setCopied] = useState(false)
  const copyId = () => {
    void navigator.clipboard.writeText(`${c.id} (${c.title})`).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 1200)
    })
  }

  const status = (x: Case) => statusOf(records[x.id], hashes[x.id])
  const inPart = CASES.filter((x) => !part || (part === 'manual' ? !x.watch : x.watch?.area.id === part))
  const shown = inPart.filter((x) => (filter === 'all' ? true : filter === 'R' || filter === 'E' ? x.tag === filter : filter === 'changed' ? status(x) === 'changed' : status(x) !== 'pass'))
  const idx = shown.findIndex((x) => x.id === c.id)
  const go = useCallback((d: number) => {
    const list = shown.length ? shown : CASES
    const i = list.findIndex((x) => x.id === caseId)
    const next = list[(i + d + list.length) % list.length] ?? list[0]
    setCaseId(next.id)
  }, [shown, caseId])

  const saved = (p: Promise<void> | undefined) => void p?.then(() => setSaveError(null)).catch((e: Error) => setSaveError(e.message))
  /** The case's hash, worked out now for an effect test that hadn't passed before. */
  const withHash = async (x: Case) => {
    const hash = hashes[x.id] ?? (await hashCase(x, new Map()))
    setHashes((h) => ({ ...h, [x.id]: hash }))
    return hash
  }
  const mark = (result: Result) => {
    void withHash(c).then((hash) => {
      const rec: TestRecord = { result, note: records[c.id]?.note ?? '', hash, at: new Date().toISOString() }
      setRecords((all) => ({ ...all, [c.id]: rec }))
      saved(store?.record(c.id, rec))
    })
    if (result !== 'fail') go(1)
  }
  // In the list a click opens a case, a double-click moves its status one
  // step on and a triple-click one step back. Each waits a moment for a
  // further click, so a double-click doesn't also open the case and a
  // triple-click doesn't first step forward.
  const clickTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const listClick = (x: Case, clicks: number) => {
    if (clickTimer.current) clearTimeout(clickTimer.current)
    if (clicks >= 3) return cycle(x, -1)
    clickTimer.current = setTimeout(() => (clicks === 2 ? cycle(x, 1) : setCaseId(x.id)), 220)
  }
  /** One step along to do → pass → fail → skip → to do (back with -1), without leaving the case you're on. */
  const cycle = (x: Case, d: 1 | -1) => {
    const order: (Result | null)[] = [null, 'pass', 'fail', 'skip']
    const now = records[x.id]?.result ?? null
    const next = order[(order.indexOf(now) + d + order.length) % order.length]
    if (!next) {
      const rest = { ...records }
      delete rest[x.id]
      setRecords(rest)
      saved(store?.clear(x.id))
      return
    }
    void withHash(x).then((hash) => {
      const rec: TestRecord = { result: next, note: records[x.id]?.note ?? '', hash, at: new Date().toISOString() }
      setRecords((all) => ({ ...all, [x.id]: rec }))
      saved(store?.record(x.id, rec))
    })
  }
  const setNote = (note: string) => {
    const prev = records[c.id]
    const rec: TestRecord = { result: prev?.result ?? 'skip', hash: prev?.hash ?? '', at: prev?.at ?? new Date().toISOString(), note }
    setRecords({ ...records, [c.id]: rec })
    // Typing saves once it pauses.
    if (noteTimer.current) clearTimeout(noteTimer.current)
    const id = c.id
    noteTimer.current = setTimeout(() => saved(store?.note(id, rec)), 700)
  }

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!e.altKey) return
      if (e.key === 'ArrowRight') go(1)
      else if (e.key === 'ArrowLeft') go(-1)
      else if (e.key === 'ArrowDown' && watched) watchFrame(Math.min((at ?? -1) + 1, watched.frames.length - 1))
      else if (e.key === 'ArrowUp' && watched) watchFrame(Math.max((at ?? 0) - 1, 0))
      else if (e.key.toLowerCase() === 'r') setRun((n) => n + 1)
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [go, watched, watchFrame, at])

  const copyReport = () => {
    const lines = CASES.map((x) => {
      const r = records[x.id]
      return `| ${x.id} | ${x.title} | ${status(x)} | ${r?.at?.slice(0, 16).replace('T', ' ') ?? ''} | ${(r?.note ?? '').replace(/\n/g, ' ')} |`
    })
    void navigator.clipboard.writeText(['| Case | Title | Status | When | Note |', '| --- | --- | --- | --- | --- |', ...lines].join('\n'))
  }
  const copyExport = () => {
    if (!built || !state) return
    void navigator.clipboard.writeText(JSON.stringify({ case: c.id, genesis: built.genesis, actionHistory: state.actionHistory }, null, 1))
  }

  // ------------------------------------------------------------ the game
  const viewer = state ? (viewAs === 'follow' ? (state.pendingPlayerIds[0] ?? state.turnOrder[0]) : viewAs) : null
  const viewed: GameState | null = state && viewer ? (state.hiddenInformationEnabled ? { ...state, game: redact(state, viewer) } : state) : state
  const folded = state ? resolveHistory(state.actionHistory) : null
  const undo = () => {
    if (!built || !state) return
    const r = applyUndoAction(built.genesis, state, viewer)
    if (r.ok) byHand(r.state as GameState)
    else setError(r.error)
  }
  const redo = () => {
    if (!built || !state) return
    const r = applyRedoAction(built.genesis, state, viewer)
    if (r.ok) byHand(r.state as GameState)
    else setError(r.error)
  }
  const name = (id: string | null) => state?.players.find((p) => p.id === id)?.displayName ?? ''
  const log = useMemo(() => (built && state ? buildGameLog(built.genesis, state.actionHistory).slice().reverse() : []), [built, state])

  const platform: PlatformSlots | null = state
    ? {
        title: `${c.id} · ${c.title}`,
        menu: (
          <button type="button" className={chip} onClick={() => setOpen(!open)} title="Show or hide the test cases">
            ☰ Cases
          </button>
        ),
        nextGame: null,
        history: (
          <span className="flex gap-1">
            <button type="button" className={chip} disabled={!folded?.canUndo} onClick={undo}>
              ↶ Undo
            </button>
            <button type="button" className={chip} disabled={!folded?.canRedo} onClick={redo}>
              ↷ Redo
            </button>
          </span>
        ),
        reviewBanner: null,
        notices: error ? (
          <button type="button" className="rounded bg-rose-900 px-2 py-1 text-xs text-rose-100" onClick={() => setError(null)}>
            {error} ✕
          </button>
        ) : null,
        chat: null,
        chatUnread: 0,
        log: (
          <ul className="flex flex-col gap-1 text-xs text-neutral-300">
            {log.map((x) => (
              <li key={x.id}>{x.message.replace('{player}', name(x.playerId))}</li>
            ))}
            {!log.length && <li className="text-neutral-500">Nothing yet in this case.</li>}
          </ul>
        ),
        undo: folded?.canUndo ? undo : null,
      }
    : null

  return (
    <div className="fixed inset-0 flex h-[100dvh] overflow-hidden bg-neutral-950 text-neutral-100">
      {open && (
        <aside className="flex w-[22rem] shrink-0 flex-col border-r max-[700px]:absolute max-[700px]:inset-0 max-[700px]:z-50 max-[700px]:w-full border-neutral-800 bg-neutral-900 text-sm">
          <div className="flex flex-wrap items-center gap-1 border-b border-neutral-800 p-2">
            <select aria-label="Which cases" className="rounded bg-neutral-800 px-1 py-1 text-xs" value={part} onChange={(e) => setPart(e.target.value)}>
              <option value="">All cases ({CASES.length})</option>
              <option value="manual">Manual cases ({MANUAL_CASES.length})</option>
              {AREAS.map((a) => (
                <option key={a.id} value={a.id}>
                  Watch: {a.title} ({a.cases.length})
                </option>
              ))}
            </select>
            {(['all', 'todo', 'changed', 'R', 'E'] as Filter[]).map((f) => (
              <button key={f} type="button" className={`${chip} ${filter === f ? 'bg-amber-700 text-white' : ''}`} onClick={() => setFilter(f)}>
                {f === 'todo' ? 'to do' : f === 'R' ? 'everyday' : f === 'E' ? 'edge' : f}
                {f === 'changed' ? ` (${inPart.filter((x) => status(x) === 'changed').length})` : f === 'todo' ? ` (${inPart.filter((x) => status(x) !== 'pass').length})` : ''}
              </button>
            ))}
            <button type="button" className={`${chip} ml-auto`} onClick={copyReport} title="Copy every case's result as a Markdown table">
              Copy report
            </button>
            <button type="button" className={`${chip} min-[700px]:hidden`} onClick={() => setOpen(false)}>
              Show the board
            </button>
          </div>
          <div className="border-b border-neutral-800 px-2 py-1 text-[11px] text-neutral-500">
            Results saved to {store?.where ?? '…'}
            {store?.problem && (
              <div className="mt-1 rounded bg-amber-950 p-1.5 text-amber-200">
                {store.problem}{' '}
                <button type="button" className="underline" onClick={() => void navigator.clipboard.writeText(SQL)}>
                  Copy the SQL
                </button>
              </div>
            )}
            {saveError && <div className="mt-1 rounded bg-rose-950 p-1.5 text-rose-200">{saveError}</div>}
          </div>
          <div ref={listRef} className="max-h-[38%] overflow-y-auto border-b border-neutral-800">
            {shown.map((x, i) => (
              <div key={x.id}>
                {(i === 0 || shown[i - 1].section !== x.section) && <div className="bg-neutral-950/60 px-2 pt-1.5 pb-0.5 text-[10px] tracking-wide text-neutral-500 uppercase">{x.section}</div>}
                <button type="button" data-case={x.id} onClick={(e) => listClick(x, e.detail)} title="Double-click: status one step on (to do → pass → fail → skip). Triple-click: one step back." className={`flex w-full items-center gap-2 px-2 py-0.5 text-left text-xs hover:bg-neutral-800 ${x.id === c.id ? 'bg-neutral-800 text-amber-200' : ''}`}>
                  <span className="min-w-8 shrink-0 font-mono text-neutral-400">{x.id}</span>
                  {!x.watch && <span className={`shrink-0 rounded px-1 text-[10px] ${x.tag === 'E' ? 'bg-violet-900 text-violet-200' : 'bg-sky-900 text-sky-200'}`}>{x.tag}</span>}
                  <span className="truncate">{x.title}</span>
                  {LABEL[status(x)] && <span className={`ml-auto shrink-0 rounded px-1 text-[10px] ${BADGE[status(x)]}`}>{LABEL[status(x)]}</span>}
                </button>
              </div>
            ))}
            {!shown.length && <p className="p-2 text-xs text-neutral-500">No case in this list.</p>}
          </div>
          <div className="flex-1 overflow-y-auto p-3">
            <div className="flex items-center gap-2">
              <span className="font-mono text-neutral-400">{c.id}</span>
              <button type="button" className={chip} onClick={copyId} title="Copy the case id and title, to paste into a message">
                {copied ? 'Copied' : 'Copy id'}
              </button>
              <span className={`rounded px-1 text-[10px] ${c.tag === 'E' ? 'bg-violet-900 text-violet-200' : 'bg-sky-900 text-sky-200'}`}>{c.tag === 'E' ? 'edge case' : c.watch ? 'effect test' : 'everyday'}</span>
              <span className={`ml-auto rounded px-1.5 text-[11px] ${BADGE[status(c)]}`}>{status(c) === 'changed' ? (c.watch ? 'plays out differently since it passed' : 'code changed since it passed') : status(c)}</span>
            </div>
            <h2 className="mt-1 text-base font-semibold">{c.title}</h2>
            {c.rules && <p className="text-xs text-neutral-500">Rules {c.rules}</p>}
            {c.room && <p className="mt-2 rounded bg-amber-950 p-2 text-xs text-amber-200">Play this one in a real room (the options form, two browsers or the server). There is no board for it here.</p>}
            {built?.problem && <p className="mt-2 rounded bg-rose-950 p-2 text-xs text-rose-200">Couldn’t reach the position: {built.problem}</p>}
            {c.watch && watched ? (
              <EffectDetails watch={c.watch} run={watched} at={at} onGo={watchFrame} />
            ) : (
              <>
                <h3 className="mt-3 text-xs font-semibold text-neutral-400 uppercase">Steps</h3>
                <ol className="ml-4 list-decimal text-[13px] leading-snug">
                  {c.steps.map((x, i) => (
                    <li key={i}>{x}</li>
                  ))}
                </ol>
                <h3 className="mt-3 text-xs font-semibold text-neutral-400 uppercase">Expected</h3>
                <ul className="ml-4 list-disc text-[13px] leading-snug text-emerald-100">
                  {c.expected.map((x, i) => (
                    <li key={i}>{x}</li>
                  ))}
                </ul>
              </>
            )}
            <div className="mt-3 flex flex-wrap gap-1">
              <button type="button" className="rounded bg-emerald-700 px-3 py-1 text-xs font-semibold hover:bg-emerald-600" onClick={() => mark('pass')}>
                Pass
              </button>
              <button type="button" className="rounded bg-rose-700 px-3 py-1 text-xs font-semibold hover:bg-rose-600" onClick={() => mark('fail')}>
                Fail
              </button>
              <button type="button" className={chip} onClick={() => mark('skip')}>
                Skip
              </button>
            </div>
            <textarea className="mt-2 h-20 w-full rounded border border-neutral-700 bg-neutral-950 p-1.5 text-xs" placeholder="Note: what you clicked, what you saw" value={records[c.id]?.note ?? ''} onChange={(e) => setNote(e.target.value)} />
            <div className="mt-2 flex flex-wrap gap-1">
              <button type="button" className={chip} onClick={() => go(-1)} title="Alt+←">
                ← Prev
              </button>
              <button type="button" className={chip} onClick={() => go(1)} title="Alt+→">
                Next →
              </button>
              <button type="button" className={chip} onClick={() => setRun((n) => n + 1)} disabled={c.room} title="Alt+R">
                Restart case
              </button>
              <button type="button" className={chip} onClick={copyExport} disabled={!state || c.room} title="The case's start and every action since, for a bug report">
                Copy export
              </button>
            </div>
            {state && (
              <div className="mt-3 text-xs text-neutral-400">
                View as{' '}
                <select className="rounded bg-neutral-800 px-1 py-0.5" value={viewAs} onChange={(e) => setViewAs(e.target.value)}>
                  <option value="follow">whoever must act ({name(viewer)})</option>
                  {state.players.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.displayName}
                    </option>
                  ))}
                </select>
                {state.hiddenInformationEnabled ? <span className="ml-1 text-amber-300">hidden information on</span> : null}
              </div>
            )}
            <p className="mt-3 text-[11px] text-neutral-500">
              {idx >= 0 ? `${idx + 1} of ${shown.length} in this list · ` : ''}{c.watch ? 'checked on every test run' : `files covered: ${coversOf(c).map((f) => f.split('/').pop()).join(', ')}`}
            </p>
          </div>
        </aside>
      )}
      <main className="relative flex min-w-0 flex-1 flex-col">
        {viewed && platform && (
          <GameView
            key={`${c.id}-${run}`}
            state={viewed}
            players={viewed.players.map((p) => ({ id: p.id, display_name: p.displayName, color: p.color }))}
            myPlayerId={viewer}
            submitting={false}
            onAction={(a) => {
              if (!state) return
              try {
                byHand(play(state, a as GameAction, 1000 + state.actionHistory.length))
                setError(null)
              } catch (e) {
                setError((e as Error).message)
              }
            }}
            platform={platform}
          />
        )}
        {watched && <EffectBar run={watched} at={at} onGo={watchFrame} />}
        {!viewed && <p className="m-auto text-neutral-500">{c.room ? 'A real-room case: no board here.' : 'Building the position…'}</p>}
      </main>
    </div>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <PlayTest />
  </StrictMode>,
)
