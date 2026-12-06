// The area hover card: everything about one area, where the map itself only
// shows a site and stack tokens — terrain and resources, the city (capital,
// fort, disorder), artefacts by name, a temple, whose homeland it is, and
// the stacks there. Your own stacks are listed in full; anyone else's only
// as the map shows them (top counter, height, leaders), whatever the client
// happens to hold.

import { ARTEFACT_BY_ID } from '../../data/artefacts.ts'
import { UNIT_TYPE } from '../../engine/query.ts'
import type { AreaId } from '../../types.ts'
import { stackContents, stacksIn, stackSummary } from '../MapPieces.tsx'
import type { Table } from './context.ts'

const cap = (s: string) => s[0].toUpperCase() + s.slice(1)

export function HoverCard({ t, area }: { t: Table; area: AreaId }) {
  const g = t.moving?.preview ?? t.g
  const a = g.map.areas.find((x) => x.id === area)
  const st = g.areas[area]
  if (!a) return null
  const holder = st?.heldBy ? t.empireName(st.heldBy) : null
  const homeOf = Object.values(g.empires).filter((e) => e.homeland === area)
  const stacks = stacksIn(g, area, t.me)
  return (
    <div className="pointer-events-none w-72 rounded-lg border border-neutral-700 bg-neutral-950/95 p-2 text-xs text-neutral-200 shadow-xl" role="tooltip">
      <div className="flex items-baseline gap-2">
        <strong className="text-sm text-neutral-50">{a.name}</strong>
        <span className="text-neutral-500">{a.grid}</span>
        <span className="ml-auto text-neutral-400">{a.kind === 'land' ? cap(a.terrain ?? 'land') : cap(a.kind)}</span>
      </div>
      {a.resources?.length ? <div className="text-neutral-400">Resources: {a.resources.map(cap).join(', ')}</div> : null}
      {a.religiousSite && <div className="text-neutral-400">Religious site: {(a.religiousSites ?? [a.religiousSite]).map(cap).join(', ')}</div>}
      {holder && <div>Held by <strong>{holder}</strong></div>}
      {st && (st.city > 0 || st.fort || st.disordered) && (
        <div>
          {st.city > 0 && <span>City {st.city}{st.capitalOf ? ` — capital of ${t.empireName(st.capitalOf)}` : ''}</span>}
          {st.fort && <span>{st.city > 0 ? ' · ' : ''}Fort</span>}
          {st.disordered && <span className="text-rose-300">{st.city > 0 || st.fort ? ' · ' : ''}Disordered</span>}
        </div>
      )}
      {st?.artefacts.length ? <div>Artefacts: {st.artefacts.map((x) => `${ARTEFACT_BY_ID[x.id]?.name ?? x.id} (${t.empireName(x.empireId)})`).join(', ')}</div> : null}
      {st?.temple && <div>Temple of {cap(st.temple.religion)} ({t.empireName(st.temple.empireId)})</div>}
      {st?.greatTemple && <div>Great Temple: {cap(st.greatTemple)}</div>}
      {homeOf.length > 0 && <div>Homeland of {homeOf.map((e) => e.name).join(', ')}</div>}
      {stacks.length > 0 && (
        <ul className="mt-1 flex flex-col gap-0.5 border-t border-neutral-800 pt-1">
          {stacks.map((s) => (
            <li key={s.empireId} className="flex gap-1.5">
              <span className="mt-0.5 h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: s.colour }} />
              <span>
                <strong>{s.name}</strong>
                {s.mine ? (
                  <>
                    {': '}
                    {stackContents(s.units).map((c) => `${UNIT_TYPE[c.type]?.name ?? c.type}${c.count > 1 ? ` ×${c.count}` : ''}`).join(', ') || 'no units'}
                    {s.units[0] && <span className="text-neutral-500"> (top: {UNIT_TYPE[s.units[0].type]?.name ?? s.units[0].type})</span>}
                    {s.leaders.length > 0 && <span> · leaders: {s.leaders.map((l) => `${l.name} (${l.types.join('/')})`).join(', ')}</span>}
                  </>
                ) : (
                  <span className="text-neutral-300"> — {stackSummary(s) || 'nothing visible'}</span>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
