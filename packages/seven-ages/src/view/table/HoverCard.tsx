// The area hover card: everything about one area, where the map itself only
// shows a site and stack tokens — terrain and resources, the city (capital,
// fort, disorder), a temple with its religion's sign as on the map, right under the city, what the area pays its controller at Production (the engine's
// own `areaPays`, read from the real state, not the plan), artefacts by name
// with what each does (a Peace treaty with whom it was signed, ./treaties.ts), the regions and continents it counts in, whose homeland it is, and the stacks there:
// a cell per unit kind and per leader, in two columns (map icon in the
// stack's counter colour, name, and under it the printed values
// front-support | movement from ../UnitValues.tsx), so a stack can be read at
// a glance. The stacks come first, right under the area's name and
// regions, and how to remove a disorder last (Lior, 25 Dec 2026).
// Where your movement or set-up leads to a conflict, its preview comes right
// under the stacks (./PlanConflicts.tsx AreaConflict; Lior, 26 Dec 2026).
// Your own stacks are listed in full; anyone else's only as the map shows
// them (top counter, height, leaders), whatever the client happens to hold; the
// counters under the top one have a cell of their own that says how many
// (Lior, 25 Dec 2026).
//
// While you plan (a build, a manoeuvre, Civilise…) it shows the area as your
// plan leaves it (`t.view`, the same state the map draws), with what the plan
// changes marked "planned" — read generically as a diff against the real
// state (planDiff.ts), so every planner gets it: units new or arriving from
// an area, and what the plan takes away kept in view, struck through, with
// where it goes (leaving → Persia, unpaid → pool, retiring, artefacts lost);
// a city's new value, a fort, a temple built or torn down, disorder paid off. Only your own plan is ever
// previewed.
//
// On a phone there is no hover: a tap on an area shows this card in the
// bottom sheet instead (`inline`, ./MapTable.tsx MobileTable).

import { ARTEFACT_BY_ID } from '../../data/artefacts.ts'
import { ArtefactIcon, artefactEffect, artefactTitle } from '../ArtefactBadge.tsx'
import { areaPays } from '../../engine/production.ts'
import { indexMap, regionsOfArea, siteReligions } from '../../engine/map.ts'
import { ageOfEmpire, greatTempleOf, UNIT_TYPE } from '../../engine/query.ts'
import type { AreaId, Leader, Religion, Unit } from '../../types.ts'
import { Fragment, type ReactNode } from 'react'
import { coastOf } from '../../engine/coasts.ts'
import { AreaBattles } from './battleMap.tsx'
import { BalanceLines, StrengthLine } from './valueModes.tsx'
import { ink, stackContents, stacksIn } from '../MapPieces.tsx'
import { forestViews, holderOf, holderSees, resourceAsleep, terrainNow, turnedFrom } from '../landNow.ts'
import { LandMarkIcon } from '../landMarks.tsx'
import { UnitIcon } from '../unitIcons.tsx'
import { UnitValues } from '../UnitValues.tsx'
import type { Table } from './context.ts'
import { LeaderChip, LeaderTags, leaderTypesText } from '../LeaderTags.tsx'
import { areaHover } from './areaHover.ts'
import { empireHover } from './EmpireTip.tsx'
import { areaChanges, listDiff } from './planDiff.ts'
import { disorderHelp } from './disorderHelp.ts'
import { AreaConflict } from './PlanConflicts.tsx'
import { Disc } from './Religions.tsx'
import { treatyOf, unmarkedTreaties, type TreatySide } from './treaties.ts'
import { Painted, swatch } from '../counterStripes.tsx'

const cap = (s: string) => s[0].toUpperCase() + s.slice(1)

/** Money with a half as ½ (an area's share before the one rounding at the end, 04.008). */
const money = (v: number) => {
  const whole = Math.floor(v)
  const half = v % 1 ? '½' : ''
  return `$${whole || !half ? whole : ''}${half}`
}

/** A unit kind as the map draws it, in the stack's counter colour; with `count` above 1 the number sits on the icon as a badge (UnitIcon). */
const UnitMark = ({ type, fill, count }: { type: string; fill: string; count?: number }) => (
  <svg width={22} height={22} overflow="visible" className="shrink-0" aria-hidden>
    <UnitIcon type={type} x={0} y={0} size={22} fill={fill} ink={ink(fill)} count={count} />
  </svg>
)

/** One unit kind or leader of a stack, a cell of its two columns: icon, name, and its values and notes right under the name. `gone`: leaving in the plan, so faded and struck through. */
const StackCell = ({ icon, name, gone = false, children }: { icon: ReactNode; name: string; gone?: boolean; children?: ReactNode }) => (
  <li className="flex min-w-0 items-start gap-2 leading-tight" data-testid="stack-cell">
    <span className={`mt-0.5 flex w-7 shrink-0 ${gone ? 'opacity-50' : ''}`}>{icon}</span>
    <span className="min-w-0">
      <span className={`block ${gone ? 'text-neutral-500 line-through' : 'text-neutral-100'}`}>{name}</span>
      <span className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">{children}</span>
    </span>
  </li>
)

/** The counters under someone else's top counter: a pile with how many, as the map writes it ("+8"). */
const PileMark = ({ count, fill }: { count: number; fill: string }) => (
  <svg width={28} height={24} viewBox="0 0 28 24" className="shrink-0" aria-hidden>
    <Painted colour={fill} step={10}>{(paint) => [0, 3, 6].map((d) => <rect key={d} x={6.5 - d} y={0.5 + d} width={20} height={16} rx={2.5} fill={paint} stroke="#d4d4d4" />)}</Painted>
    <text x={10.5} y={18.5} textAnchor="middle" fontSize={11} fontWeight={700} fill={ink(fill)}>
      +{count}
    </text>
  </svg>
)

/** On the counter the map shows, the top one of its stack. */
const TopTag = () => <span className="rounded bg-neutral-800 px-1 text-[10px] text-neutral-400">top</span>

const LeaderCell = ({ l, gone, children }: { l: Leader; gone?: boolean; children?: ReactNode }) => (
  <StackCell icon={<LeaderChip named={l.named} types={l.types} name={l.name} />} name={l.named ? l.name : leaderTypesText(l.types)} gone={gone}>
    {l.named && <LeaderTags types={l.types} full />}
    {children}
  </StackCell>
)

const Planned = ({ children }: { children: string }) => <span className="ml-0.5 inline-block rounded bg-sky-900/70 px-1 text-[10px] text-sky-200">{children}</span>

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
    <div className="mt-1.5 border-t border-neutral-800 pt-1 text-[11px] leading-snug" data-testid="restore-order">
      <div className="text-neutral-400">To remove the disorder:</div>
      <div className="pl-2">
        <strong className="text-neutral-200">Manoeuvre:</strong>{' '}
        {h.populist ? (
          <>the Populist here removes it, no unit lost.</>
        ) : (
          <>
            have <strong className="text-neutral-50">{h.need} units</strong> here ({h.parts.join(', ')}). {who} {h.have}
            {short > 0 ? <span className="text-rose-300">, {short} short</span> : <span className="text-emerald-300">, enough</span>}.{' '}
            {h.fort ? 'No unit is lost (fort).' : 'One unit is lost.'}
          </>
        )}
        {h.takenThisManoeuvre ? <span className="text-amber-300"> Not this Manoeuvre: not held when it began.</span> : null}
      </div>
      {/* Named even when the empire has none, so this way isn't missed (Lior, 26 Dec 2026); with one here, the line above says it. */}
      {!h.populist && (
        <div className="pl-2">
          <strong className="text-neutral-200">Populist:</strong> one here during a Manoeuvre removes it, no units needed, none lost. {who}{' '}
          {h.populistsElsewhere.length > 0 ? h.populistsElsewhere.map((l) => `${l.name} in ${t.areaName(l.area)}`).join(' and ') : 'none'}.
        </div>
      )}
      <div className="pl-2">
        <strong className="text-neutral-200">Civilise:</strong> pay <strong className="text-neutral-50">${h.cost}</strong>. {who} ${h.money}
        {h.money < h.cost ? <span className="text-rose-300">, ${h.cost - h.money} short</span> : <span className="text-emerald-300">, enough</span>}.
      </div>
    </div>
  )
}

/** A temple with the disc the map marks it with, so it is found at a glance (Lior, 26 Dec 2026). `gone`: the plan tears it down. */
const TempleLine = ({ religion, gone = false, children }: { religion: Religion; gone?: boolean; children: ReactNode }) => (
  <div className="my-0.5 flex items-center gap-1.5" data-testid="temple">
    <span className={`flex shrink-0 ${gone ? 'opacity-50' : ''}`}>
      <Disc religion={religion} />
    </span>
    <span>{children}</span>
  </div>
)

/** The other side of a Peace treaty, under its name. */
const SignedWith = ({ t, side }: { t: Table; side: TreatySide }) => (
  <div className="text-neutral-200">
    Signed with <strong {...empireHover(t, side.other)}>{t.empireName(side.other)}</strong>, in <span {...areaHover(t, side.otherArea)}>{t.areaName(side.otherArea)}</span>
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
  // The stacks' heading already names the holder when its stack is the only one there, so "Held by" would say it twice (Lior, 25 Dec 2026).
  const holderShown = before?.heldBy === st?.heldBy && stacks.length === 1 && stacks[0].empireId === st?.heldBy
  const cityChanged = Boolean(before && st && before.city !== st.city)
  const upkeep = t.g.step.kind === 'maintain'
  // What the area pays now, from the real state (not the plan): the same figure Production adds.
  const pays = areaPays(t.ctx, area)
  // Its temple's halving is already in `value`: shown from the full figure, first among the halvings (Lior, 25 Dec 2026).
  const halvings = pays ? [...(pays.temple ? ['temple'] : []), ...pays.halvings] : []
  // Named only when it isn't the holder, who is named already.
  const payee = pays && pays.empireId !== st?.heldBy ? ` to the ${t.empireName(pays.empireId).replace(/^The /, '')}` : ''
  const full = pays ? pays.value * (pays.temple ? 2 : 1) : 0
  const turned = turnedFrom(g, a)
  const asleep = (r: string) => (r === 'grain' || r === 'oil' ? resourceAsleep(g, a, r) : null)
  // The marks go by the empire acting; when only the holder can't use a resource, say so, as the income below is the holder's.
  const holding = holderOf(g, a)
  const whyNot = (r: string) => asleep(r) ?? (holding && (r === 'grain' || r === 'oil') ? resourceAsleep(g, a, r, holding) : null)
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
    <div className={inline ? 'text-xs text-neutral-200' : 'w-72 rounded-lg border border-neutral-700 bg-neutral-950/95 p-2 text-xs text-neutral-200 shadow-xl'} role={inline ? undefined : 'tooltip'}>
      <div className="flex items-baseline gap-2">
        <strong className="text-sm text-neutral-50">{a.name}</strong>
        <span className="text-neutral-500">{a.grid}</span>
        <span className="ml-auto text-neutral-400">{a.kind === 'land' ? (turned ? <>{cap(turned)} → <span className="text-lime-300">{terrainNow(g, a)}</span></> : cap(a.terrain ?? 'land')) : cap(a.kind)}</span>
      </div>
      {regions.length > 0 && (
        <div className="text-neutral-400">
          {a.kind === 'land' ? 'Region' : 'Counts in'}
          {regions.length > 1 && a.kind === 'land' ? 's' : ''}: {regions.map((r) => r.name).join(', ')}
        </div>
      )}
      {(stacks.length > 0 || stacksBefore.length > 0) && (
        <ul className="my-1 flex flex-col gap-1.5 border-y border-neutral-800 py-1.5">
          {[...stacks, ...stacksBefore.filter((b) => !stacks.some((s) => s.empireId === b.empireId))].map((s) => {
            const gone = !stacks.includes(s)
            const now = gone ? [] : stackContents(s.units)
            const ch = s.mine ? areaChanges(was, g, area, s.empireId) : null
            const arriving = new Map(ch?.leadersArriving.map((x) => [x.leader.id, x.from]) ?? [])
            const unitName = (type: string) => UNIT_TYPE[type]?.name ?? type
            // The counter set a kind is printed in: the counter here, else the empire's own set (a planned build, a unit gone).
            const setOf = (type: string) => [...s.units, ...(stacksBefore.find((b) => b.empireId === s.empireId)?.units ?? [])].find((u) => u.type === type)?.set ?? (s.empireId === 'kingdom' ? 'kingdom' : (g.empires[s.empireId] ?? was.empires[s.empireId])?.counterSet)
            // Which coast the ships here are held to, beside a canal (engine/coasts.ts).
            const coasts = (units: Unit[]) => {
              const seas = units.map((u) => coastOf(u, area))
              return [...new Set(seas)].flatMap((sea) => (sea ? [`${seas.every((x) => x === sea) ? '' : `${seas.filter((x) => x === sea).length} `}on the ${t.areaName(sea)} coast`] : []))
            }
            const coastLine = (units: Unit[]) => coasts(units).map((text) => <div key={text} className="text-sky-300">{text}</div>)
            const values = (type: string) => <UnitValues type={type} set={setOf(type)} />
            // What the plan brings has cells of its own, so the plain ones are the units already here.
            const brought = (type: string) => [...(ch?.added ?? []), ...(ch?.arriving ?? [])].filter((x) => x.type === type).reduce((n, x) => n + x.count, 0)
            const here = now.map((c) => ({ ...c, count: c.count - brought(c.type) })).filter((c) => c.count > 0)
            const top = s.units[0]
            return (
              <li key={s.empireId}>
                <div className="flex items-baseline gap-1.5" {...empireHover(t, s.empireId)}>
                  <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: swatch(s.colour) }} />
                  <strong>{s.name}</strong>
                  <span className="text-neutral-500">{gone ? 'none left' : s.units.length ? `${s.units.length} ${s.mine ? 'unit' : 'counter'}${s.units.length === 1 ? '' : 's'}` : 'no units'}</span>
                </div>
                <ul className="mt-1 grid grid-cols-2 gap-x-2 gap-y-1.5">
                  {s.mine
                    ? here.map((c) => (
                        <StackCell key={c.type} icon={<UnitMark type={c.type} fill={s.colour} count={c.count} />} name={unitName(c.type)}>
                          {values(c.type)}
                          {s.units.length > 1 && c.type === top.type && <TopTag />}
                          {coastLine(s.units.filter((u) => u.type === c.type))}
                        </StackCell>
                      ))
                    : top && (
                        <StackCell icon={<UnitMark type={top.type} fill={s.colour} />} name={unitName(top.type)}>
                          {values(top.type)}
                          {s.units.length > 1 && <TopTag />}
                        </StackCell>
                      )}
                  {!s.mine && s.units.length > 1 && (
                    <StackCell icon={<PileMark count={s.units.length - 1} fill={s.colour} />} name={`${s.units.length - 1} more counter${s.units.length === 2 ? '' : 's'}`}>
                      <span className="text-neutral-400">hidden under the top one</span>
                    </StackCell>
                  )}
                  {ch?.added.map((x) => (
                    <StackCell key={`a${x.type}`} icon={<UnitMark type={x.type} fill={s.colour} count={x.count} />} name={unitName(x.type)}>
                      {values(x.type)}
                      <Planned>new (planned)</Planned>
                    </StackCell>
                  ))}
                  {ch?.arriving.map((x) => (
                    <StackCell key={`i${x.type}${x.other}`} icon={<UnitMark type={x.type} fill={s.colour} count={x.count} />} name={unitName(x.type)}>
                      {values(x.type)}
                      <Planned>{`arriving from ${t.areaName(x.other!)} (planned)`}</Planned>
                    </StackCell>
                  ))}
                  {!gone &&
                    s.leaders.map((l) => (
                      <LeaderCell key={l.id} l={l}>
                        {arriving.has(l.id) && <Planned>{arriving.get(l.id) ? `from ${t.areaName(arriving.get(l.id)!)} (planned)` : 'planned'}</Planned>}
                      </LeaderCell>
                    ))}
                  {ch?.leaving.map((x) => (
                    <StackCell key={`l${x.type}${x.other}`} gone icon={<UnitMark type={x.type} fill={s.colour} count={x.count} />} name={unitName(x.type)}>
                      <Planned>{`leaving → ${t.areaName(x.other!)} (planned)`}</Planned>
                    </StackCell>
                  ))}
                  {ch?.removed.map((x) => (
                    <StackCell key={`r${x.type}`} gone icon={<UnitMark type={x.type} fill={s.colour} count={x.count} />} name={unitName(x.type)}>
                      <Planned>{`${upkeep ? 'unpaid ' : ''}→ pool (planned)`}</Planned>
                    </StackCell>
                  ))}
                  {ch?.leadersLeaving.map(({ leader: l, to }) => (
                    <LeaderCell key={l.id} l={l} gone>
                      <Planned>{to ? `leaving → ${t.areaName(to)} (planned)` : 'retiring (planned)'}</Planned>
                    </LeaderCell>
                  ))}
                </ul>
              </li>
            )
          })}
        </ul>
      )}
      {t.mode === 'strength' && <StrengthLine t={t} area={area} />}
      {t.mode === 'balance' && <BalanceLines t={t} area={area} />}
      {t.mode === 'battles' && <AreaBattles t={t} area={area} inline={inline} />}
      <AreaConflict t={t} area={area} />
      {turned && g.climateCollapsed && <div className="text-lime-300">Counts as {terrainNow(g, a)} since the climate collapsed</div>}
      {forestViews(g, a).map((v) => (
        <div key={v.terrain} className="leading-snug text-neutral-300">
          {holderSees(g, a) === v.terrain && <LandMarkIcon mark={v.terrain === 'forest' ? 'heldForest' : 'heldFertile'} />}
          <strong className={v.terrain === 'fertile' ? 'text-lime-300' : 'text-emerald-400'}>{cap(v.terrain)}</strong> to the {v.empires.map((e) => `${e.name.replace(/^The /, '')} (age ${ageOfEmpire(e)})`).join(' and the ')}: {v.effects}
        </div>
      ))}
      {a.resources?.length ? <div className="text-neutral-400">Resources: {a.resources.map((r, i) => <Fragment key={r}>{i > 0 && ', '}{(r === 'grain' || r === 'oil') && <LandMarkIcon mark={r} asleep={asleep(r) !== null} />}{cap(r)}{whyNot(r) && <span className={asleep(r) ? 'text-red-300' : undefined}> {whyNot(r)}</span>}</Fragment>)}</div> : null}
      {a.religiousSite && <div className="text-neutral-400">Holy site: {siteReligions(a).map((r, i) => <Fragment key={r}>{i > 0 && ', '}<LandMarkIcon mark={r} />{cap(r)}</Fragment>)}</div>}
      {holder && !holderShown && (
        <div>
          Held by <strong {...empireHover(t, st?.heldBy)}>{holder}</strong>
          {before && before.heldBy !== st?.heldBy && <Planned>planned</Planned>}
        </div>
      )}
      {pays && (
        <div>
          {pays.disordered ? (
            <span className="text-rose-300">No income{payee} while disordered</span>
          ) : (
            <>
              {pays.tribute ? 'Pays tribute ' : 'Income '}
              <strong className="text-emerald-300">+{money(full)}</strong>
              {`${payee} at Production`}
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
      {st?.temple && (
        <TempleLine religion={st.temple.religion}>
          Temple of {cap(st.temple.religion)} (<span {...empireHover(t, st.temple.empireId)}>{t.empireName(st.temple.empireId)}</span>){before && before.temple?.religion !== st.temple.religion && <Planned>planned</Planned>}
        </TempleLine>
      )}
      {before?.temple && !st?.temple && (
        <TempleLine religion={before.temple.religion} gone>
          <span className="text-neutral-500 line-through">Temple of {cap(before.temple.religion)}</span> <Planned>torn down (planned)</Planned>
        </TempleLine>
      )}
      {greatTemple && <TempleLine religion={greatTemple}>Great Temple: {cap(greatTemple)}</TempleLine>}
      {artRows.length + unmarked.length > 0 && (
        <ul className="mt-0.5">
          <li className="text-neutral-400">Artefacts:</li>
          {artRows.map(([k, how], i) => {
            const [id, owner] = k.split('|')
            const effect = artefactEffect(ARTEFACT_BY_ID[id])
            const treaty = id === 'peaceTreaty' && how !== 'gone' ? treatyOf(g, area, owner, artRows.slice(0, i).filter(([x]) => x === k).length) : undefined
            return (
              <li key={`${k}-${i}`} className="pl-2">
                <span className="inline-flex items-center gap-1" title={artefactTitle(id)}>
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
              <span className="inline-flex items-center gap-1" title={artefactTitle('peaceTreaty')}>
                <ArtefactIcon id="peaceTreaty" />
                {artName(`peaceTreaty|${x.empire}`)}
              </span>
              <SignedWith t={t} side={x} />
              <div className="text-[11px] leading-snug text-neutral-400">{artefactEffect(ARTEFACT_BY_ID.peaceTreaty)}</div>
            </li>
          ))}
        </ul>
      )}
      {homeOf.length > 0 && <div>Homeland of {homeOf.map((e, i) => <Fragment key={e.id}>{i > 0 && ', '}<span {...empireHover(t, e.id)}>{e.name}</span></Fragment>)}</div>}
      <RestoreOrder t={t} area={area} />
    </div>
  )
}
