import { useState } from 'react'
import type { AssetEditorProps, AssetPreviewProps } from '@game-platform/sdk/ui'
import { normalizeMap } from '../engine/map.ts'
import type { MapData } from '../types.ts'
import { MapSvg } from './Board.tsx'

/**
 * The 'map' asset kind's views (GameDefinition.assetKinds.map): a preview,
 * and an editor that takes the map as JSON (the shape of data/maps/sample.ts,
 * see README "Maps") and shows it as it parses. normalizeMap is the same
 * check the rules run at genesis, so a map that previews here plays.
 */

export function MapPreview({ data }: AssetPreviewProps<MapData>) {
  const map = normalizeMap(data)
  if (!map) return <p className="text-sm text-red-400">Not a valid 7 Ages map.</p>
  return (
    <div className="flex flex-col gap-1">
      <MapSvg map={map} />
      <p className="text-xs text-neutral-400">
        {map.name}: {map.areas.length} areas, {map.borders.length} borders
      </p>
    </div>
  )
}

export function MapEditor({ value, onChange, disabled = false }: AssetEditorProps<MapData>) {
  const [text, setText] = useState(() => (value ? JSON.stringify(value, null, 2) : ''))
  const [error, setError] = useState<string | null>(null)
  const parsed = (() => {
    try {
      return text.trim() ? normalizeMap(JSON.parse(text)) : null
    } catch {
      return null
    }
  })()
  return (
    <div className="flex flex-col gap-2">
      <textarea
        className="h-64 w-full rounded-md border border-neutral-700 bg-neutral-900 p-2 font-mono text-xs text-neutral-100"
        disabled={disabled}
        value={text}
        placeholder='{"name": "...", "areas": [...], "borders": [...], "regions": [...]}'
        onChange={(e) => {
          setText(e.target.value)
          try {
            const map = normalizeMap(JSON.parse(e.target.value))
            setError(map ? null : 'The JSON is not a valid map (see the package README, "Maps").')
            if (map) onChange(map)
          } catch {
            setError('Not valid JSON.')
          }
        }}
      />
      {error && <p className="text-sm text-red-400">{error}</p>}
      {parsed && <MapSvg map={parsed} />}
    </div>
  )
}
