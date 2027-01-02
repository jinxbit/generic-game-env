#!/usr/bin/env node
// Serves round.html from a computer at home, with the disk as its store instead of an artifact's database:
// `node round-server.mjs <folder> [port]`. Nothing to install. In the folder:
//   rounds/<id>.json      a round that waits (write one to add it, `off: true` passes it over): picked up within seconds
//   programs/round-<commit>.js   what build-round.mjs writes
//   games/<round>-<n>.json, logs/<round>-<n>.json   results and moves, as in the artifact's database
//   devices/<id>.json     what each device says it does
// `node round-server.mjs <folder> import <file.jsonl.gz ...>` takes in exported rounds: a line { round, data }, then a line
// { id, game, log } for each game, where `log` is the document of the database, or `moves` the unzipped moves instead.
// What is there already stays as it is.
// `node round-server.mjs <folder> from <http://other-computer:5181>` copies what another such server has: rounds, programs,
// results with their moves. What is there already stays too, and is compared. Safe to repeat; the server of this folder
// shows the copied results after its next start.
// It has no sign-in: only for the home network. Over plain http the browser gives no wake lock, so the silent video alone
// holds the screen.
import { createServer } from 'node:http'
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { gunzipSync, gzipSync } from 'node:zlib'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const folder = resolve(process.argv[2] ?? 'test-games')
const KINDS = ['rounds', 'games', 'logs', 'devices']
for (const k of [...KINDS, 'programs']) mkdirSync(join(folder, k), { recursive: true })
const ID = /^[\w][\w.-]{0,120}$/
const place = (kind, id) => join(folder, kind, `${id}.json`)
const write = (kind, id, text) => { const to = place(kind, id), half = `${to}.half`; writeFileSync(half, text); renameSync(half, to) }

if (process.argv[3] === 'import') {
  let added = 0, there = 0
  for (const file of process.argv.slice(4)) {
    const [head, ...games] = gunzipSync(readFileSync(file)).toString().split('\n').filter(Boolean).map((l) => JSON.parse(l))
    if (!existsSync(place('rounds', head.round))) write('rounds', head.round, JSON.stringify(head.data))
    for (const { id, game, log, moves } of games) {
      if (!ID.test(id)) throw new Error(`odd id ${id}`)
      const kept = moves ? { log: gzipSync(JSON.stringify(moves)).toString('base64') } : log?.data
      if (kept && !existsSync(place('logs', id))) write('logs', id, JSON.stringify(kept))
      if (existsSync(place('games', id))) there++
      else { write('games', id, JSON.stringify(game.data)); added++ }
    }
  }
  console.log(`${added} games added, ${there} were there already`)
  process.exit(0)
}

if (process.argv[3] === 'from') {
  const other = new URL(process.argv[4])
  const get = async (path) => { const r = await fetch(new URL(path, other)); if (!r.ok) throw new Error(`${path}: answer ${r.status}`); return r }
  const list = async (kind) => (await (await get(`api/list/${kind}`)).json()).docs.filter(([id, d]) => ID.test(id) && d)
  // The moves decide a game; which device played it, when and how fast does not.
  const played = ({ at: _at, device: _device, seconds: _seconds, ...rest }) => JSON.stringify(Object.entries(rest).sort(([a], [b]) => (a < b ? -1 : 1)))
  const rounds = await list('rounds'), games = await list('games'), differ = []
  let programs = 0, newRounds = 0, added = 0
  for (const code of new Set(rounds.map(([, r]) => r.code))) {
    if (!/^round-[0-9a-f]{8}\.js$/.test(code) || existsSync(join(folder, 'programs', code))) continue
    const r = await fetch(new URL(code, other))
    if (!r.ok) { console.log(`${code} isn't there either`); continue }
    writeFileSync(join(folder, 'programs', code), await r.text())
    programs++
  }
  for (const [id, data] of rounds) if (!existsSync(place('rounds', id))) { write('rounds', id, JSON.stringify(data)); newRounds++ }
  for (const [id, data] of games) {
    if (!existsSync(place('logs', id))) {
      const { data: log } = await (await get(`api/doc/logs/${id}`)).json()
      if (log) write('logs', id, JSON.stringify(log))
      else console.log(`${id} has no moves there`)
    }
    if (!existsSync(place('games', id))) { write('games', id, JSON.stringify(data)); added++ }
    else if (played(JSON.parse(readFileSync(place('games', id), 'utf8'))) !== played(data)) differ.push(id)
  }
  console.log(`${games.length} games there: ${added} added, ${games.length - added} were here already, ${differ.length} differ ${differ.join(' ')}; ${newRounds} rounds and ${programs} programs added`)
  process.exit(0)
}

// What the page watches is held here, each document with the number of its last change; `logs` stay on the disk.
const born = Date.now().toString(36)
let change = 0
const held = Object.fromEntries(['rounds', 'games', 'devices'].map((k) => [k, new Map()]))
function look(kind) {
  const seen = new Set()
  for (const f of readdirSync(join(folder, kind))) {
    if (!f.endsWith('.json')) continue
    const id = f.slice(0, -5), at = statSync(join(folder, kind, f)).mtimeMs
    seen.add(id)
    if (held[kind].get(id)?.at === at) continue
    try { held[kind].set(id, { at, change: ++change, data: JSON.parse(readFileSync(join(folder, kind, f), 'utf8')) }) } catch { /* being written: next time */ }
  }
  for (const [id, d] of held[kind]) if (!seen.has(id) && d.data) held[kind].set(id, { change: ++change, data: null })
}
for (const k in held) look(k)
let looked = 0
const claims = new Map()

// The part of an artifact's database that round.html uses, over http.
function client() {
  const ask = async (path, init) => { const r = await fetch(path, { cache: 'no-store', ...init }); if (!r.ok) throw Object.assign(new Error(`answer ${r.status}`), { code: r.status }); return r.json() }
  const send = (method, body) => ({ method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
  const db = {
    doc: (path) => ({
      get: async () => { const d = await ask(`api/doc/${path}`); return { exists: d.data !== null, data: () => d.data } },
      set: (data) => ask(`api/doc/${path}`, send('PUT', data)),
      acquire: (want) => ask(`api/claim/${path.replace('claims/', '')}`, send('POST', want)),
    }),
    collection: (kind) => ({
      onSnapshot(tell) {
        const all = new Map()
        let since = ''
        const turn = async () => {
          try {
            const d = await ask(`api/list/${kind}?since=${since}`)
            if (d.whole) all.clear()
            for (const [id, data] of d.docs) { if (data) all.set(id, data); else all.delete(id) }
            if (!since || d.docs.length) tell({ docs: [...all].map(([id, data]) => ({ id, data: () => data })), metadata: { fromCache: false } })
            since = d.since
          } catch { /* the computer is off or out of reach: asked again */ }
          setTimeout(turn, kind === 'rounds' ? 10000 : 30000)
        }
        turn()
      },
    }),
  }
  window.claude = { use: async () => db }
  window.atHome = true
}

const page = () => readFileSync(join(here, 'round.html'), 'utf8').replace('<script>', () => `<script>(${client})()</script>\n<script>`)
const body = async (req) => { const parts = []; let size = 0; for await (const p of req) { size += p.length; if (size > 4e6) throw new Error('too large'); parts.push(p) } return JSON.parse(Buffer.concat(parts).toString()) }

createServer(async (req, res) => {
  const give = (status, data, type = 'application/json') => {
    const zip = /\bgzip\b/.test(req.headers['accept-encoding'] ?? '')
    const text = typeof data === 'string' ? data : JSON.stringify(data)
    res.writeHead(status, { 'content-type': `${type}; charset=utf-8`, 'cache-control': 'no-store', ...(zip && { 'content-encoding': 'gzip' }) })
    res.end(zip ? gzipSync(text, { level: 4 }) : text)
  }
  try {
    const url = new URL(req.url, 'http://here')
    // A page of another site must not write here.
    if (req.headers.origin && new URL(req.headers.origin).host !== req.headers.host) return give(403, { error: 'another site' })
    const [, api, what, a, b] = url.pathname.split('/')
    if (req.method === 'GET' && url.pathname === '/') return give(200, page(), 'text/html')
    if (req.method === 'GET' && /^\/round-[0-9a-f]{8}\.js$/.test(url.pathname)) {
      const f = join(folder, 'programs', url.pathname.slice(1))
      return existsSync(f) ? give(200, readFileSync(f, 'utf8'), 'text/javascript') : give(404, { error: 'no such program' })
    }
    if (api !== 'api') return give(404, { error: 'nothing here' })
    if (req.method === 'GET' && what === 'list' && held[a]) {
      if (a === 'rounds' && Date.now() - looked > 2000) { looked = Date.now(); look('rounds') }
      const [of, n] = (url.searchParams.get('since') ?? '').split('.')
      const from = of === born ? Number(n) : -1
      return give(200, { whole: from < 0, since: `${born}.${change}`, docs: [...held[a]].filter(([, d]) => d.change > from).map(([id, d]) => [id, d.data]) })
    }
    if (what === 'doc' && KINDS.includes(a) && ID.test(b ?? '')) {
      if (req.method === 'GET') return give(200, { data: existsSync(place(a, b)) ? JSON.parse(readFileSync(place(a, b), 'utf8')) : null })
      if (req.method === 'PUT' && a !== 'rounds') {
        const data = await body(req)
        if (!data || typeof data !== 'object') return give(400, { error: 'no document' })
        write(a, b, JSON.stringify(data))
        held[a]?.set(b, { at: statSync(place(a, b)).mtimeMs, change: ++change, data })
        return give(200, { saved: true })
      }
    }
    if (what === 'doc' && req.method === 'GET') return give(200, { data: null })
    if (req.method === 'POST' && what === 'claim' && ID.test(a ?? '')) {
      const { holder, ttlMs } = await body(req), now = claims.get(a)
      if (now && now.holder !== holder && now.until > Date.now()) return give(200, { acquired: false, expiresAt: new Date(now.until).toISOString() })
      const until = Date.now() + Math.min(Number(ttlMs) || 60000, 3600000)
      claims.set(a, { holder, until })
      return give(200, { acquired: true, expiresAt: new Date(until).toISOString() })
    }
    give(404, { error: 'nothing here' })
  } catch (e) { give(500, { error: String(e.message) }) }
}).listen(Number(process.argv[3]) || 5181, () => console.log(`test games from ${folder}, ${held.games.size} games, port ${Number(process.argv[3]) || 5181}`))
