import type { GameState, SavedGameLog } from '@game-platform/sdk'

/**
 * A long game's narration log as this browser last read it, in IndexedDB.
 * The log is made by replaying every move (@game-platform/sdk's gameLog.ts),
 * which for a 7 Ages game of 3,000 moves takes many seconds, so opening the
 * page again goes on from here instead (../hooks/useGameLog.ts).
 *
 * Like gameStateCache.ts: only a head start, never needed, and every failure
 * is silently "nothing saved". It has a database of its own, so that adding it
 * didn't mean upgrading that one under a tab still running the old page.
 *
 * What is saved counts only for the build that made it (another may word a
 * move differently, or play it differently) and for the same genesis: room
 * settings changed under a running game change what a replay gives.
 */

const DB_NAME = 'gamePlatformLogs'
const STORE = 'logs'
/** Games kept, the latest read. */
const MAX_GAMES = 5

interface Entry {
  gameId: string
  buildId: string
  genesis: string
  savedAt: number
  log: SavedGameLog
}

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('no IndexedDB'))
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'gameId' })
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

function done<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

export async function saveGameLog(gameId: string, genesis: GameState, log: SavedGameLog): Promise<void> {
  try {
    const db = await open()
    try {
      const store = db.transaction(STORE, 'readwrite').objectStore(STORE)
      await done(store.put({ gameId, buildId: __BUILD_ID__, genesis: JSON.stringify(genesis), savedAt: Date.now(), log } satisfies Entry))
      if ((await done(store.count())) <= MAX_GAMES) return
      const all = (await done(store.getAll())) as Entry[]
      for (const old of all.sort((a, b) => b.savedAt - a.savedAt).slice(MAX_GAMES)) store.delete(old.gameId)
    } finally {
      db.close()
    }
  } catch {
    // Nothing saved: the next visit reads the game from the start.
  }
}

export async function loadGameLog(gameId: string, genesis: GameState): Promise<SavedGameLog | null> {
  try {
    const db = await open()
    try {
      const entry = (await done(db.transaction(STORE, 'readonly').objectStore(STORE).get(gameId))) as Entry | undefined
      return entry && entry.buildId === __BUILD_ID__ && entry.genesis === JSON.stringify(genesis) ? entry.log : null
    } finally {
      db.close()
    }
  } catch {
    return null
  }
}
