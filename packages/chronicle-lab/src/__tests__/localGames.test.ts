// The local-games link (localGames.ts): local only, and a run's kept passes read in order.
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { decodeExport, registerSevenAges } from '../game.ts'
import { SAMPLE_GAME } from '../lab.ts'
import { empiresOf, keptPasses, localSupabase, onThisMachine } from '../localGames.ts'

describe('local games', () => {
  const was = { url: process.env.VITE_SUPABASE_URL, key: process.env.LAB_SUPABASE_SERVICE_KEY }
  afterEach(() => {
    process.env.VITE_SUPABASE_URL = was.url
    process.env.LAB_SUPABASE_SERVICE_KEY = was.key
    if (was.url === undefined) delete process.env.VITE_SUPABASE_URL
    if (was.key === undefined) delete process.env.LAB_SUPABASE_SERVICE_KEY
  })

  it('refuses any Supabase that is not on this machine', () => {
    process.env.LAB_SUPABASE_SERVICE_KEY = 'k'
    for (const url of ['https://abcd.supabase.co', 'http://192.168.20.50:54321', '']) {
      process.env.VITE_SUPABASE_URL = url
      const s = localSupabase()
      expect(s.ok).toBe(false)
    }
    process.env.VITE_SUPABASE_URL = 'http://127.0.0.1:54321'
    expect(localSupabase().ok).toBe(true)
  })

  it("accepts the machine's own network addresses, and only those", () => {
    const own = ['127.0.0.1', '192.168.20.50', 'fe80::1']
    expect(onThisMachine('http://192.168.20.50:54321', own)).toBe(true)
    expect(onThisMachine('http://[fe80::1]:54321', own)).toBe(true)
    expect(onThisMachine('http://localhost:54321/', own)).toBe(true)
    expect(onThisMachine('http://192.168.20.51:54321', own)).toBe(false)
    expect(onThisMachine('https://abcd.supabase.co', own)).toBe(false)
    expect(onThisMachine('http://192.168.20.50:54321/rest', own)).toBe(false)
    expect(onThisMachine('', own)).toBe(false)
  })

  it("reads a run's kept passes in order, from each pass's last step with a parsed reply", () => {
    const run = mkdtempSync(join(tmpdir(), 'lab-local-'))
    const pass = (name: string, through: number, entries: unknown[]) => {
      mkdirSync(join(run, '2-annals', name, '9-keep'), { recursive: true })
      writeFileSync(join(run, '2-annals', name, 'pass.json'), JSON.stringify({ through }))
      writeFileSync(join(run, '2-annals', name, '9-keep', 'parsed.json'), JSON.stringify({ entries, ledger: `ledger ${through}` }))
    }
    pass('turn-05-e7', 40, [{ id: 'annal:40' }])
    pass('turn-05-e27', 30, [{ id: 'annal:30' }])
    pass('turn-06-e1', 50, [])
    expect(keptPasses(run).map((p) => [p.pass, p.through, p.ledger])).toEqual([
      ['turn-05-e27', 30, 'ledger 30'],
      ['turn-05-e7', 40, 'ledger 40'],
    ])
  })

  it("lists a game's empires with their codes, each once: those on the map, then the fallen", () => {
    registerSevenAges()
    const state = decodeExport(readFileSync(SAMPLE_GAME, 'utf8'))
    const empires = empiresOf(state)
    expect(empires.length).toBeGreaterThan(0)
    expect(new Set(empires.map((e) => e.id)).size).toBe(empires.length)
    const living = Object.values(state.game.empires)
    expect(empires.slice(0, living.length).map((e) => [e.id, e.name, e.fallen])).toEqual(living.map((e) => [e.id, e.name, false]))
    expect(empires.filter((e) => e.fallen).length).toBe(state.game.fallen.filter((f) => !state.game.empires[f.id]).length)
    for (const e of empires) expect(e.player).toBe(state.players.find((p) => p.id === [...living, ...state.game.fallen].find((x) => x.id === e.id)!.owner)!.displayName)
  })
})
