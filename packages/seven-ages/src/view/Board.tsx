// The world map, drawn from the map data's area positions (MapArea.x/y on the
// map's canvas, 1000×600 unless the map says otherwise). A map with traced
// outlines (view/mapShapes.ts, e.g. the CE world map) is drawn as its areas,
// filled by terrain, with each area's marker at its label point and only
// rivers, crossing arrows and canals drawn as lines; any other map is drawn
// as nodes joined by its borders (rivers blue, crossing arrows dashed, canals
// gold). Seas are blue. Units are coloured
// pips by counter set; cities, capitals, forts, temples, leaders, artefacts
// and disorder are marked on the node. Clicking an area selects it.

import { parseCounterSet, COLOUR_HEX } from '../data/units.ts'
import type { AreaId, GameData, MapData } from '../types.ts'
import { MAP_SHAPES } from './mapShapes.ts'

const TERRAIN_FILL: Record<string, string> = {
  fertile: '#4d7c0f',
  forest: '#166534',
  jungle: '#065f46',
  mountain: '#78716c',
  steppe: '#a3a35a',
  tundra: '#cbd5e1',
  desert: '#d6a85c',
}

export function unitColour(set: string): string {
  if (set === 'kingdom') return COLOUR_HEX.kingdom.striped
  const { colour, shade } = parseCounterSet(set)
  return COLOUR_HEX[colour]?.[shade] ?? '#999'
}

export function MapSvg({ map, game, selected, onSelect, highlight }: { map: MapData; game?: GameData; selected?: AreaId | null; onSelect?: (id: AreaId) => void; highlight?: AreaId[] }) {
  const pos = new Map(map.areas.map((a) => [a.id, a]))
  const shapes = MAP_SHAPES[map.id]
  // Outlined maps are dense: smaller markers and labels.
  const k = shapes ? 0.45 : 1
  return (
    <svg viewBox={`0 0 ${map.width ?? 1000} ${map.height ?? 600}`} className="h-auto w-full rounded-lg bg-sky-950" role="img" aria-label={`Map: ${map.name}`}>
      {shapes &&
        map.areas.map((a) =>
          shapes[a.id] ? (
            <path
              key={`shape-${a.id}`}
              d={shapes[a.id]}
              fill={a.kind === 'land' ? TERRAIN_FILL[a.terrain ?? 'fertile'] : a.kind === 'ocean' ? '#0c4a6e' : '#0369a1'}
              stroke={selected === a.id ? '#fbbf24' : highlight?.includes(a.id) ? '#f472b6' : '#0f172a'}
              strokeWidth={selected === a.id || highlight?.includes(a.id) ? 1.5 : 0.4}
              opacity={a.kind === 'land' ? 0.85 : 0.7}
              onClick={() => onSelect?.(a.id)}
              style={{ cursor: onSelect ? 'pointer' : undefined }}
            />
          ) : null,
        )}
      {map.borders.map((b, i) => {
        const a = pos.get(b.a)
        const c = pos.get(b.b)
        if (!a || !c || b.wrap) return null
        if (shapes && !b.river && !b.arrow && !b.canal) return null
        const stroke = b.canal ? '#facc15' : b.river ? '#38bdf8' : b.arrow ? '#e5e7eb' : '#475569'
        return <line key={i} x1={a.x} y1={a.y} x2={c.x} y2={c.y} stroke={stroke} strokeWidth={b.river || b.canal ? 3 : 1.5} strokeDasharray={b.arrow ? '6 4' : undefined} opacity={0.8} />
      })}
      {map.areas.map((a) => {
        const st = game?.areas[a.id]
        const units = game ? Object.values(game.units).filter((u) => u.area === a.id) : []
        const leaders = game ? Object.values(game.leaders).filter((l) => l.area === a.id) : []
        const isSel = selected === a.id
        const r = (a.kind === 'land' ? 16 : 20) * k
        if (shapes && !st?.city && !units.length && !leaders.length && !st?.heldBy && !isSel && !highlight?.includes(a.id)) {
          return (
            <text key={a.id} x={a.x} y={a.y} textAnchor="middle" fontSize={5} fill="#e2e8f0" pointerEvents="none">
              {a.name}
            </text>
          )
        }
        const fill = a.kind === 'land' ? TERRAIN_FILL[a.terrain ?? 'fertile'] : a.kind === 'ocean' ? '#0c4a6e' : '#0369a1'
        const holder = st?.heldBy && st.heldBy !== 'kingdom' ? game?.empires[st.heldBy] : null
        return (
          <g key={a.id} onClick={() => onSelect?.(a.id)} style={{ cursor: onSelect ? 'pointer' : undefined }}>
            <title>{`${a.name} (${a.grid}) — ${a.kind === 'land' ? a.terrain : a.kind}${a.resources?.length ? `, ${a.resources.join(', ')}` : ''}${a.religiousSite ? `, holy site of ${a.religiousSite}` : ''}${holder ? `\nheld by the ${holder.name}` : ''}${units.length ? `\n${units.length} unit(s)` : ''}`}</title>
            <circle cx={a.x} cy={a.y} r={r} fill={fill} stroke={isSel ? '#fbbf24' : highlight?.includes(a.id) ? '#f472b6' : holder ? unitColour(holder.counterSet) : '#1e293b'} strokeWidth={(isSel ? 4 : holder ? 3 : 1.5) * k} opacity={a.kind === 'land' ? 1 : 0.6} />
            {st?.disordered && <circle cx={a.x} cy={a.y} r={r + 4 * k} fill="none" stroke="#ef4444" strokeWidth={2 * k} strokeDasharray="3 3" />}
            {st && st.city > 0 && (
              <text x={a.x} y={a.y + 4 * k} textAnchor="middle" fontSize={11 * k} fontWeight={700} fill={st.capitalOf ? '#fde047' : '#fff'}>
                {st.capitalOf ? `★${st.city}` : st.city}
              </text>
            )}
            {st?.fort && <rect x={a.x - r - 2 * k} y={a.y - r - 2 * k} width={7 * k} height={7 * k} fill="#e5e7eb" />}
            {st?.temple && <text x={a.x + r - 2 * k} y={a.y - r + 4 * k} fontSize={10 * k} fill="#fef3c7">⛪</text>}
            {!!st?.artefacts.length && <text x={a.x - r - 4 * k} y={a.y + r + 2 * k} fontSize={10 * k} fill="#a7f3d0">◆{st.artefacts.length}</text>}
            {a.religiousSite && <text x={a.x + r - 4 * k} y={a.y + r + 2 * k} fontSize={9 * k} fill="#fde68a">✦</text>}
            {leaders.length > 0 && <text x={a.x - 4 * k} y={a.y - r - 3 * k} fontSize={10 * k} fill="#fbbf24">{'♛'.repeat(Math.min(3, leaders.length))}</text>}
            {units.slice(0, 8).map((u, i) => (
              <rect key={u.id} x={a.x + (-16 + (i % 4) * 8) * k} y={a.y + r + (4 + Math.floor(i / 4) * 8) * k} width={7 * k} height={7 * k} fill={unitColour(u.set)} stroke="#000" strokeWidth={0.5} />
            ))}
            {units.length > 8 && <text x={a.x + 18 * k} y={a.y + r + 12 * k} fontSize={9 * k} fill="#fff">+{units.length - 8}</text>}
            <text x={a.x} y={a.y - r - (leaders.length ? 13 : 3) * k} textAnchor="middle" fontSize={9 * k} fill="#e2e8f0">{a.name}</text>
          </g>
        )
      })}
    </svg>
  )
}
