// The world map, drawn from the map data's area positions (MapArea.x/y on a
// 1000×600 canvas): each area is a node, borders are lines (rivers blue,
// crossing arrows dashed, canals gold), seas are blue. Units are coloured
// pips by counter set; cities, capitals, forts, temples, leaders, artefacts
// and disorder are marked on the node. Clicking an area selects it.

import { parseCounterSet, COLOUR_HEX } from '../data/units.ts'
import type { AreaId, GameData, MapData } from '../types.ts'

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
  return (
    <svg viewBox="0 0 1000 600" className="h-auto w-full rounded-lg bg-sky-950" role="img" aria-label={`Map: ${map.name}`}>
      {map.borders.map((b, i) => {
        const a = pos.get(b.a)
        const c = pos.get(b.b)
        if (!a || !c) return null
        const stroke = b.canal ? '#facc15' : b.river ? '#38bdf8' : b.arrow ? '#e5e7eb' : '#475569'
        return <line key={i} x1={a.x} y1={a.y} x2={c.x} y2={c.y} stroke={stroke} strokeWidth={b.river || b.canal ? 3 : 1.5} strokeDasharray={b.arrow ? '6 4' : undefined} opacity={0.8} />
      })}
      {map.areas.map((a) => {
        const st = game?.areas[a.id]
        const units = game ? Object.values(game.units).filter((u) => u.area === a.id) : []
        const leaders = game ? Object.values(game.leaders).filter((l) => l.area === a.id) : []
        const isSel = selected === a.id
        const r = a.kind === 'land' ? 16 : 20
        const fill = a.kind === 'land' ? TERRAIN_FILL[a.terrain ?? 'fertile'] : a.kind === 'ocean' ? '#0c4a6e' : '#0369a1'
        const holder = st?.heldBy && st.heldBy !== 'kingdom' ? game?.empires[st.heldBy] : null
        return (
          <g key={a.id} onClick={() => onSelect?.(a.id)} style={{ cursor: onSelect ? 'pointer' : undefined }}>
            <title>{`${a.name} (${a.grid}) — ${a.kind === 'land' ? a.terrain : a.kind}${a.resources?.length ? `, ${a.resources.join(', ')}` : ''}${a.religiousSite ? `, holy site of ${a.religiousSite}` : ''}${holder ? `\nheld by the ${holder.name}` : ''}${units.length ? `\n${units.length} unit(s)` : ''}`}</title>
            <circle cx={a.x} cy={a.y} r={r} fill={fill} stroke={isSel ? '#fbbf24' : highlight?.includes(a.id) ? '#f472b6' : holder ? unitColour(holder.counterSet) : '#1e293b'} strokeWidth={isSel ? 4 : holder ? 3 : 1.5} opacity={a.kind === 'land' ? 1 : 0.6} />
            {st?.disordered && <circle cx={a.x} cy={a.y} r={r + 4} fill="none" stroke="#ef4444" strokeWidth={2} strokeDasharray="3 3" />}
            {st && st.city > 0 && (
              <text x={a.x} y={a.y + 4} textAnchor="middle" fontSize={11} fontWeight={700} fill={st.capitalOf ? '#fde047' : '#fff'}>
                {st.capitalOf ? `★${st.city}` : st.city}
              </text>
            )}
            {st?.fort && <rect x={a.x - r - 2} y={a.y - r - 2} width={7} height={7} fill="#e5e7eb" />}
            {st?.temple && <text x={a.x + r - 2} y={a.y - r + 4} fontSize={10} fill="#fef3c7">⛪</text>}
            {!!st?.artefacts.length && <text x={a.x - r - 4} y={a.y + r + 2} fontSize={10} fill="#a7f3d0">◆{st.artefacts.length}</text>}
            {a.religiousSite && <text x={a.x + r - 4} y={a.y + r + 2} fontSize={9} fill="#fde68a">✦</text>}
            {leaders.length > 0 && <text x={a.x - 4} y={a.y - r - 3} fontSize={10} fill="#fbbf24">{'♛'.repeat(Math.min(3, leaders.length))}</text>}
            {units.slice(0, 8).map((u, i) => (
              <rect key={u.id} x={a.x - 16 + (i % 4) * 8} y={a.y + r + 4 + Math.floor(i / 4) * 8} width={7} height={7} fill={unitColour(u.set)} stroke="#000" strokeWidth={0.5} />
            ))}
            {units.length > 8 && <text x={a.x + 18} y={a.y + r + 12} fontSize={9} fill="#fff">+{units.length - 8}</text>}
            <text x={a.x} y={a.y - r - (leaders.length ? 13 : 3)} textAnchor="middle" fontSize={9} fill="#e2e8f0">{a.name}</text>
          </g>
        )
      })}
    </svg>
  )
}
