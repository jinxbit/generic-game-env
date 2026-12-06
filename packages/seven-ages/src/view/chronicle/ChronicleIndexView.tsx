// The chronicle's index: everyone and everything its scenes are about,
// grouped (people, empires, places, items, threads, players) with how many
// scenes each appears in, and a search over every entity of the game by name
// or id. Each opens its follow page.

import { useMemo, useState } from 'react'
import { entityDirectory, indexEntries, type IndexGroup } from '../../chronicleIndex.ts'
import type { GameState } from '../../rules.ts'
import { lastFeed } from '../chronicleFeedCache.ts'
import { EntityChip } from './ChronicleText.tsx'

const GROUPS: { id: IndexGroup; label: string }[] = [
  { id: 'people', label: 'People' },
  { id: 'empires', label: 'Empires' },
  { id: 'places', label: 'Places' },
  { id: 'items', label: 'Items' },
  { id: 'threads', label: 'Threads' },
  { id: 'players', label: 'Players' },
]

export function ChronicleIndexView({ state, onOpen }: { state: GameState; onOpen: (id: string) => void }) {
  const entries = useMemo(() => indexEntries(state, lastFeed(state.gameId) ?? undefined), [state])
  const firstGroup = GROUPS.find((g) => entries[g.id].length)?.id ?? 'people'
  const [group, setGroup] = useState<IndexGroup | null>(null)
  const [query, setQuery] = useState('')
  const shown = group ?? firstGroup
  const results = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return []
    const scenes = new Map(Object.values(entries).flat().map((e) => [e.id, e.scenes]))
    return [...entityDirectory(state, lastFeed(state.gameId) ?? undefined).values()]
      .filter((e) => e.name.toLowerCase().includes(q) || e.id.toLowerCase().includes(q))
      .sort((a, b) => (scenes.get(b.id) ?? 0) - (scenes.get(a.id) ?? 0) || a.name.localeCompare(b.name))
      .slice(0, 60)
      .map((e) => ({ id: e.id, name: e.name, scenes: scenes.get(e.id) ?? 0 }))
  }, [query, entries, state])
  return (
    <div className="flex flex-col gap-2">
      <input className="rounded border border-neutral-700 bg-neutral-900 px-2 py-1 text-sm text-neutral-100" placeholder="Search people, empires, places, things, threads…" value={query} onChange={(e) => setQuery(e.target.value)} />
      {query.trim() ? (
        <div className="flex flex-wrap gap-1">
          {results.length === 0 && <p className="text-xs text-neutral-500">No match.</p>}
          {results.map((e) => (
            <EntityChip key={e.id} id={e.id} name={e.name} count={e.scenes || undefined} onOpen={onOpen} />
          ))}
        </div>
      ) : (
        <>
          <div className="flex flex-wrap gap-1">
            {GROUPS.map((g) => (
              <button key={g.id} type="button" onClick={() => setGroup(g.id)} className={`rounded px-2 py-0.5 text-xs ${shown === g.id ? 'bg-amber-700 text-white' : 'border border-neutral-700 text-neutral-300 hover:border-neutral-500'}`}>
                {g.label} {entries[g.id].length}
              </button>
            ))}
          </div>
          {entries[shown].length === 0 ? (
            <p className="text-xs text-neutral-500">No scene is about any of these yet.</p>
          ) : (
            <div className="flex flex-wrap gap-1">
              {entries[shown].map((e) => (
                <EntityChip key={e.id} id={e.id} name={e.name} count={e.scenes} onOpen={onOpen} />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  )
}
