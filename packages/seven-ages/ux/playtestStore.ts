// Where the play-test page keeps results. Against a LOCAL Supabase (the dev
// stack at 127.0.0.1 / localhost) results go to its playtest_results table,
// with every Pass / Fail / Skip also appended to playtest_history — so they
// survive a cleared browser, show on every browser on this machine, and keep
// the code hash each was tested on. Anywhere else (the deployed site) they
// stay in this browser's localStorage, as before. The tables are created by
// ./playtestResults.sql, applied by hand (it is not a migration, so it never
// reaches pre-production). If they're missing, the page says so and falls
// back to the browser.

import { createClient, type SupabaseClient } from '@supabase/supabase-js'

export type Result = 'pass' | 'fail' | 'skip'

export interface TestRecord {
  result: Result
  note: string
  hash: string
  at: string
}

export interface Store {
  /** Where results go, in words for the page. */
  where: string
  /** Why the database can't be used (tables missing, stack down), else null. */
  problem: string | null
  load(): Promise<Record<string, TestRecord>>
  /** A new result: the current row, plus a history row. */
  record(caseId: string, rec: TestRecord): Promise<void>
  /** Only the note changed. */
  note(caseId: string, rec: TestRecord): Promise<void>
  /** Back to "to do": the current result goes (history keeps it). */
  clear(caseId: string): Promise<void>
}

const KEY = 'seven-ages:playtest'
export const readBrowser = (): Record<string, TestRecord> => JSON.parse(localStorage.getItem(KEY) ?? '{}')
const writeBrowser = (id: string, rec: TestRecord) => localStorage.setItem(KEY, JSON.stringify({ ...readBrowser(), [id]: rec }))
const clearBrowser = (id: string) => {
  const all = readBrowser()
  delete all[id]
  localStorage.setItem(KEY, JSON.stringify(all))
}

function browserStore(problem: string | null = null): Store {
  return {
    where: 'this browser',
    problem,
    load: async () => readBrowser(),
    record: async (id, rec) => writeBrowser(id, rec),
    note: async (id, rec) => writeBrowser(id, rec),
    clear: async (id) => clearBrowser(id),
  }
}

function localSupabase(): SupabaseClient | null {
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined
  if (!url || !key) return null
  const host = new URL(url).hostname
  if (host !== '127.0.0.1' && host !== 'localhost' && host !== '[::1]') return null
  // A separate client with no session: the page needs no sign-in.
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
}

interface Row {
  case_id: string
  result: Result
  note: string
  hash: string
  tested_at: string
}

const toRow = (id: string, r: TestRecord): Row => ({ case_id: id, result: r.result, note: r.note, hash: r.hash, tested_at: r.at })

/** The store to use, after checking the local tables answer. */
export async function openStore(): Promise<Store> {
  const db = localSupabase()
  if (!db) return browserStore()
  const probe = await db.from('playtest_results').select('case_id').limit(1)
  if (probe.error) return browserStore(`The local Supabase has no play-test tables yet (${probe.error.message}). Run ux/playtestResults.sql once — results stay in this browser until then.`)
  const fail = (what: string, e: { message: string } | null) => {
    if (e) throw new Error(`Couldn’t save ${what} to the local Supabase: ${e.message}`)
  }
  return {
    where: 'the local Supabase',
    problem: null,
    async load() {
      const { data, error } = await db.from('playtest_results').select('*')
      fail('results', error)
      const rows = (data ?? []) as Row[]
      // First time on the database: bring over what this browser already has.
      const old = readBrowser()
      if (!rows.length && Object.keys(old).length) {
        const up = await db.from('playtest_results').upsert(Object.entries(old).map(([id, r]) => toRow(id, r)))
        fail('the results this browser had', up.error)
        return old
      }
      return Object.fromEntries(rows.map((r) => [r.case_id, { result: r.result, note: r.note, hash: r.hash, at: r.tested_at }]))
    },
    async record(id, rec) {
      writeBrowser(id, rec)
      const up = await db.from('playtest_results').upsert(toRow(id, rec))
      fail('the result', up.error)
      const ins = await db.from('playtest_history').insert(toRow(id, rec))
      fail('the history row', ins.error)
    },
    async note(id, rec) {
      writeBrowser(id, rec)
      const up = await db.from('playtest_results').upsert(toRow(id, rec))
      fail('the note', up.error)
    },
    async clear(id) {
      clearBrowser(id)
      const del = await db.from('playtest_results').delete().eq('case_id', id)
      fail('clearing the result', del.error)
    },
  }
}
