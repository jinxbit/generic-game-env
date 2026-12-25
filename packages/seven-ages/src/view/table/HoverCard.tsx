// The area hover card: everything about one area, where the map itself only
// shows a site and stack tokens — terrain and resources, the city (capital,
// fort, disorder), what it pays its controller at Production (the engine's
// own `areaPays`, read from the real state, not the plan), artefacts by name
// with what each does (a Peace treaty with whom it was signed, ./treaties.ts), the regions and continents it counts in, a temple, whose homeland it is, and the stacks there,
// each unit kind shown with its map icon in the stack's counter colour and
// its printed values (front-support | movement, ../UnitValues.tsx).
// Your own stacks are listed in full; anyone else's only as the map shows
// them (top counter, height, leaders), whatever the client happens to hold.
//
// While you plan (a build, a manoeuvre, Civilise…) it shows the area as your
// plan leaves it (`t.view`, the same state the map draws), with what the plan
// changes marked "planned" — read generically as a diff against the real
// state (planDiff.ts), so every planner gets it: units new or arriving from
// an area, and what the plan takes away kept in view, struck through, with
// where it goes (leaving → Persia, unpaid → pool, retiring, artefacts lost);
// a city's new value, a fort, disorder paid off. Only your own plan is ever
// previewed.
//
// On a phone there is no hover: a tap on an area shows this card in the
// bottom sheet instead (`inline`, ./MapTable.tsx MobileTable).

import { ARTEFACT_BY_ID } from '../../data/artefacts.ts'
import { ArtefactIcon, artefactEffect } from '../ArtefactBadge.tsx'
import { areaPays } from '../../engine/production.ts'
import { indexMap, regionsOfArea } from '../../engine/map.ts'
import { greatTempleOf, UNIT_TYPE } from '../../engine/query.ts'
import type { AreaId } from '../../types.ts'
import { ink, stackContents, stacksIn, stackSummary } from '../MapPieces.tsx'
import { UnitIcon } from '../unitIcons.tsx'
import { UnitValues } from '../UnitValues.tsx'
import type { Table } from './context.ts'
import { LeaderChip, LeaderTags, leaderTypesText } from '../LeaderTags.tsx'
import { areaChanges, listDiff } from './planDiff.ts'
import { disorderHelp } from './disorderHelp.ts'
import { treatyOf, unmarkedTreaties, type TreatySide } from './treaties.ts'

const cap = (s: string) => s[0].toUpperCase() + s.slice(1)

/** Money with a half as ½ (an area's share before the one rounding at the end, 04.008). */
const money = (v: number) => {
  const whole = Math.floor(v)
  const half = v % 1 ? '½' : ''
  return `$${whole || !half ? whole : ''}${half}`
}

/**
 * A unit kind as the map draws it, in the stack's counter colour, sized to sit in a line of text;
 * with `count` above 1 the number sits on the icon as a badge (UnitIcon), so it needs a little more room on its right.
 */
const UnitMark = ({ type, fill, count }: { type: string; fill: string; count?: number }) => (
  <svg width={14} height={14} overflow="visible" className={`${count && count > 1 ? 'mr-1.5' : 'mr-0.5'} inline-block shrink-0 align-[-3px]`} aria-hidden>
    <UnitIcon type={type} x={0} y={0} size={14} fill={fill} ink={ink(fill)} count={count} />
  </svg>
)

/** A unit kind's printed values beside its name: "(2-1 | 3)", front-support | movement. */
const Values = ({ type, set }: { type: string; set: string | undefined }) => (
  <span className="text-[10px] text-neutral-400">
    {' ('}
    <UnitValues type={type} set={set} />)
  </span>
)

const Planned = ({ children }: { children: string }) => <span className="ml-0.5 rounded bg-sky-900/70 px-1 text-[10px] text-sky-200">{children}</span>

/**
 * How the area's own empire can remove its disorder by actions, with the
 * exact figures (./disorderHelp.ts): units in a Manoeuvre, money in Civilise.
 * Read from the plan's view, so a manoeuvre being planned counts the units it
 * brings in.
 */
function RestoreOrder({ t, area }: { t: Table; area: AreaId }) {
  const h = t.past ? null : disorderHelp(t.viewCtx, area)
  if (!h) return null
  const e = t.view.empires[h.empireId]
  const mine = Boolean(t.me && e?.owner === t.me)
  const who = mine ? 'You have' : `The ${t.empireName(h.empireId)} have`
  const short = h.need - h.have
  return (
    <div className="mt-0.5 text-[11px] leading-snug" data-testid="restore-order">
      <div className="text-neutral-400">To remove the disorder:</div>
      <div className="pl-2">
        <strong className="text-neutral-200">Manoeuvre:</strong>{' '}
        {h.populist ? (
          <>the Populist here removes it with no units needed and none lost (see Leaders).</>
        ) : (
          <>
            have <strong className="text-neutral-50">{h.need} units</strong> here ({h.parts.join(', ')}; a fort counts as 1). {who} {h.have}
            {short > 0 ? <span className="text-rose-300">, {short} short</span> : <span className="text-emerald-300">, enough</span>}.{' '}
            {h.fort ? 'The fort keeps the order, so no unit is lost.' : 'One unit, the weakest, is lost to the policing.'}
          </>
        )}
        {h.takenThisManoeuvre ? <span className="text-amber-300"> Not this Manoeuvre: only in areas held when it began.</span> : ' Only in an area held when the Manoeuvre begins.'}
      </div>
      <div className="pl-2">
        <strong className="text-neutral-200">Civilise:</strong> pay <strong className="text-neutral-50">${h.cost}</strong> (its income, at least $5{h.populistIncomeIgnored ? '; the Populist’s doubling is not charged' : ''}). {who} ${h.money}
        {h.money < h.cost ? <span className="text-rose-300">, ${h.cost - h.money} short</span> : <span className="text-emerald-300">, enough</span>}.
      </div>
      <div className="pl-2">
        <strong className="text-neutral-200">Leaders:</strong>{' '}
        {h.populist
          ? 'a Populist here removes it in a Manoeuvre with no units needed and none lost.'
          : h.populistsElsewhere.length
            ? `move ${h.populistsElsewhere.map((l) => `${l.name} (Populist, in ${t.areaName(l.area)})`).join(' or ')} here in a Manoeuvre, then remove it there with no units needed and none lost.`
            : 'a Populist here would remove it in a Manoeuvre with no units needed; the empire has none on the map.'}{' '}
        Leaders don’t count as units.
      </div>
    </div>
  )
}

/** The other side of a Peace treaty, under its name. */
const SignedWith = ({ t, side }: { t: Table; side: TreatySide }) => (
  <div className="text-neutral-200">
    Signed with <strong>{t.empireName(side.other)}</strong>, in {t.areaName(side.otherArea)}
  </div>
)

/** `inline`: drawn in a panel (the phone's area sheet, ./MapTable.tsx) rather than as a tooltip. */
export function HoverCard({ t, area, inline = false }: { t: Table; area: AreaId; inline?: boolean }) {
  const g = t.view
  const was = t.g
  const a = g.map.areas.find((x) => x.id === area)
  const st = g.areas[area]
  const greatTemple = greatTempleOf(t.ctx, area)
  const before = was.areas[area]
  if (!a) return null
  const holder = st?.heldBy ? t.empireName(st.heldBy) : null
  const homeOf = Object.values(g.empires).filter((e) => e.homeland === area)
  const stacks = stacksIn(g, area, t.me)
  const stacksBefore = g === was ? stacks : stacksIn(was, area, t.me)
  const cityChanged = Boolean(before && st && before.city !== st.city)
  const upkeep = t.g.step.kind === 'maintain'
  // What the area pays now, from the real state (not the plan): the same figure Production adds.
  const pays = areaPays(t.ctx, area)
  // Its temple's halving is already in `value`: shown from the full figure, first among the halvings (Lior, 25 Dec 2026).
  const halvings = pays ? [...(pays.temple ? ['temple'] : []), ...pays.halvings] : []
  const full = pays ? pays.value * (pays.temple ? 2 : 1) : 0
  // Regions and continents (a sea counts in those of the land it touches, 11.012): what region-wide cards and glory read.
  const regions = regionsOfArea(indexMap(g.map), area)
  const artefactKey = (x: { id: string; empireId: string }) => `${x.id}|${x.empireId}`
  const arts = listDiff((g === was ? st : before)?.artefacts.map(artefactKey) ?? [], st?.artefacts.map(artefactKey) ?? [])
  const artRows = [...arts.kept.map((k) => [k, 'kept'] as const), ...arts.added.map((k) => [k, 'added'] as const), ...arts.gone.map((k) => [k, 'gone'] as const)]
  const unmarked = unmarkedTreaties(g).filter((x) => x.area === area)
  const artName = (k: string) => {
    const [id, emp] = k.split('|')
    return `${ARTEFACT_BY_ID[id]?.name ?? id} (${t.empireName(emp)})`
  }
  return (
    <div className={inline ? 'text-xs text-neutral-200' : 'pointer-events-none w-72 rounded-lg border border-neutral-700 bg-neutral-950/95 p-2 text-xs text-neutral-200 shadow-xl'} role={inline ? undefined : 'tooltip'}>
      <div className="flex items-baseline gap-2">
        <strong className="text-sm text-neutral-50">{a.name}</strong>
        <span className="text-neutral-500">{a.grid}</span>
        <span className="ml-auto text-neutral-400">{a.kind === 'land' ? cap(a.terrain ?? 'land') : cap(a.kind)}</span>
      </div>
      {regions.length > 0 && (
        <div className="text-neutral-400">
          {a.kind === 'land' ? 'Region' : 'Counts in'}
          {regions.length > 1 && a.kind === 'land' ? 's' : ''}: {regions.map((r) => r.name).join(', ')}
        </div>
      )}
      {a.resources?.length ? <div className="text-neutral-400">Resources: {a.resources.map(cap).join(', ')}</div> : null}
      {a.religiousSite && <div className="text-neutral-400">Religious site: {(a.religiousSites ?? [a.religiousSite]).map(cap).join(', ')}</div>}
      {holder && (
        <div>
          Held by <strong>{holder}</strong>
          {before && before.heldBy !== st?.heldBy && <Planned>planned</Planned>}
        </div>
      )}
      {pays && (
        <div>
          {pays.disordered ? (
            <span className="text-rose-300">No income to the {t.empireName(pays.empireId).replace(/^The /, '')} while disordered</span>
          ) : (
            <>
              {pays.tribute ? 'Pays tribute ' : 'Income '}
              <strong className="text-emerald-300">+{money(full)}</strong>
              {` to the ${t.empireName(pays.empireId).replace(/^The /, '')} at Production`}
              {halvings.length > 0 && full > 0 && (
                <span className="text-amber-300">
                  {/* The empire's total is halved and rounded once (04.008), so an area's halved share is only near what it adds. */}
                  , {halvings.length > 1 ? `halved ${halvings.length} times` : 'halved'} to {money(Math.round((full / 2 ** halvings.length) * 2) / 2)} ({halvings.join(', ')})
                </span>
              )}
            </>
          )}
        </div>
      )}
      {st && (st.city > 0 || st.fort || st.disordered || cityChanged || before?.disordered) && (
        <div>
          {(st.city > 0 || cityChanged) && (
            <span>
              City {cityChanged ? `${before!.city || '—'} → ${st.city || '—'}` : st.city}
              {cityChanged && <Planned>planned</Planned>}
              {st.capitalOf ? ` — capital of ${t.empireName(st.capitalOf)}` : ''}
            </span>
          )}
          {st.fort && (
            <span>
              {st.city > 0 ? ' · ' : ''}Fort{before && !before.fort && <Planned>planned</Planned>}
            </span>
          )}
          {st.disordered && <span className="text-rose-300">{st.city > 0 || st.fort ? ' · ' : ''}Disordered{before && !before.disordered && <Planned>planned</Planned>}</span>}
          {!st.disordered && before?.disordered && (
            <span className="text-emerald-300">
              {st.city > 0 || st.fort ? ' · ' : ''}Disorder paid off<Planned>planned</Planned>
            </span>
          )}
        </div>
      )}
      <RestoreOrder t={t} area={area} />
      {artRows.length + unmarked.length > 0 && (
        <ul className="mt-0.5">
          <li className="text-neutral-400">Artefacts:</li>
          {artRows.map(([k, how], i) => {
            const [id, owner] = k.split('|')
            const effect = artefactEffect(ARTEFACT_BY_ID[id])
            const treaty = id === 'peaceTreaty' && how !== 'gone' ? treatyOf(g, area, owner, artRows.slice(0, i).filter(([x]) => x === k).length) : undefined
            return (
              <li key={`${k}-${i}`} className="pl-2">
                <span className="inline-flex items-center gap-1">
                  <ArtefactIcon id={id} />
                  {how === 'gone' ? <span className="text-neutral-500 line-through">{artName(k)}</span> : artName(k)}
                </span>
                {how === 'added' && <Planned>planned</Planned>}
                {how === 'gone' && <Planned>lost (planned)</Planned>}
                {treaty && <SignedWith t={t} side={treaty} />}
                {effect && how !== 'gone' && <div className="text-[11px] leading-snug text-neutral-400">{effect}</div>}
              </li>
            )
          })}
          {unmarked.map((x, i) => (
            <li key={`unmarked-${i}`} className="pl-2">
              <span className="inline-flex items-center gap-1">
                <ArtefactIcon id="peaceTreaty" />
                {artName(`peaceTreaty|${x.empire}`)}
              </span>
              <SignedWith t={t} side={x} />
              <div className="text-[11px] leading-snug text-neutral-400">{artefactEffect(ARTEFACT_BY_ID.peaceTreaty)}</div>
            </li>
          ))}
        </ul>
      )}
      {st?.temple && <div>Temple of {cap(st.temple.religion)} ({t.empireName(st.temple.empireId)})</div>}
      {greatTemple && <div>Great Temple: {cap(greatTemple)}</div>}
      {homeOf.length > 0 && <div>Homeland of {homeOf.map((e) => e.name).join(', ')}</div>}
      {(stacks.length > 0 || stacksBefore.length > 0) && (
        <ul className="mt-1 flex flex-col gap-0.5 border-t border-neutral-800 pt-1">
          {[...stacks, ...stacksBefore.filter((b) => !stacks.some((s) => s.empireId === b.empireId))].map((s) => {
            const gone = !stacks.includes(s)
            const now = gone ? [] : stackContents(s.units)
            const ch = s.mine ? areaChanges(was, g, area, s.empireId) : null
            const arriving = new Map(ch?.leadersArriving.map((x) => [x.leader.id, x.from]) ?? [])
            const unitName = (type: string) => UNIT_TYPE[type]?.name ?? type
            // The counter set a kind is printed in: the counter here, else the empire's own set (a planned build, a unit gone).
            const setOf = (type: string) => [...s.units, ...(stacksBefore.find((b) => b.empireId === s.empireId)?.units ?? [])].find((u) => u.type === type)?.set ?? (s.empireId === 'kingdom' ? 'kingdom' : (g.empires[s.empireId] ?? was.empires[s.empireId])?.counterSet)
            return (
              <li key={s.empireId} className="flex gap-1.5">
                <span className="mt-0.5 h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: s.colour }} />
                <span className="min-w-0">
                  <strong>{s.name}</strong>
                  {s.mine ? (
                    <>
                      {': '}
                      {now.length === 0 && (gone ? 'none left' : 'no units')}
                      {now.map((c, i) => (
                        <span key={c.type}>
                          {i > 0 ? ', ' : ''}
                          <UnitMark type={c.type} fill={s.colour} count={c.count} />
                          {unitName(c.type)}
                          <Values type={c.type} set={setOf(c.type)} />
                        </span>
                      ))}
                      {!gone && s.units[0] && <span className="text-neutral-500"> (top: <UnitMark type={s.units[0].type} fill={s.colour} />{unitName(s.units[0].type)})</span>}
                      {s.leaders.length > 0 && (
                        <span>
                          {' · leaders: '}
                          {s.leaders.map((l) => (
                            <span key={l.id} className="mr-1 whitespace-nowrap">
                              <LeaderChip named={l.named} types={l.types} name={l.name} /> {l.named ? l.name : leaderTypesText(l.types)}
                              {l.named && (
                                <>
                                  {' '}
                                  <LeaderTags types={l.types} full />
                                </>
                              )}
                              {arriving.has(l.id) && <Planned>{arriving.get(l.id) ? `from ${t.areaName(arriving.get(l.id)!)} (planned)` : 'planned'}</Planned>}
                            </span>
                          ))}
                        </span>
                      )}
                      {ch && (
                        <span className="block">
                          {ch.added.map((x) => (
                            <span key={`a${x.type}`} className="mr-1.5 inline-block text-sky-200">
                              + <UnitMark type={x.type} fill={s.colour} count={x.count} />{unitName(x.type)}<Values type={x.type} set={setOf(x.type)} />{' '}
                              <Planned>new (planned)</Planned>
                            </span>
                          ))}
                          {ch.arriving.map((x) => (
                            <span key={`i${x.type}${x.other}`} className="mr-1.5 inline-block text-sky-200">
                              <UnitMark type={x.type} fill={s.colour} count={x.count} />
                              {unitName(x.type)}
                              <Values type={x.type} set={setOf(x.type)} />
                              <Planned>{`arriving from ${t.areaName(x.other!)} (planned)`}</Planned>
                            </span>
                          ))}
                          {ch.leaving.map((x) => (
                            <span key={`l${x.type}${x.other}`} className="mr-1.5 inline-block">
                              <span className="opacity-50"><UnitMark type={x.type} fill={s.colour} count={x.count} /></span>
                              <span className="text-neutral-500 line-through">{unitName(x.type)}</span>
                              <Planned>{`leaving → ${t.areaName(x.other!)} (planned)`}</Planned>
                            </span>
                          ))}
                          {ch.removed.map((x) => (
                            <span key={`r${x.type}`} className="mr-1.5 inline-block">
                              <span className="opacity-50"><UnitMark type={x.type} fill={s.colour} count={x.count} /></span>
                              <span className="text-neutral-500 line-through">{unitName(x.type)}</span>
                              <Planned>{`${upkeep ? 'unpaid ' : ''}→ pool (planned)`}</Planned>
                            </span>
                          ))}
                          {ch.leadersLeaving.map(({ leader: l, to }) => (
                            <span key={l.id} className="mr-1.5 inline-block whitespace-nowrap">
                              <span className="opacity-50">
                                <LeaderChip named={l.named} types={l.types} name={l.name} />
                              </span>{' '}
                              <span className="text-neutral-500 line-through">{l.named ? `${l.name} (${leaderTypesText(l.types)})` : leaderTypesText(l.types)}</span>
                              <Planned>{to ? `leaving → ${t.areaName(to)} (planned)` : 'retiring (planned)'}</Planned>
                            </span>
                          ))}
                        </span>
                      )}
                    </>
                  ) : (
                    <span className="text-neutral-300">
                      {' — '}
                      {s.units[0] && <UnitMark type={s.units[0].type} fill={s.colour} />}
                      {stackSummary(s) || 'nothing visible'}
                      {s.units[0] && <Values type={s.units[0].type} set={s.units[0].set} />}
                    </span>
                  )}
                </span>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
