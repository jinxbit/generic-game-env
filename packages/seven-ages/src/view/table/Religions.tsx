// The Religions panel (layout id `religions`, a tab under the Empires by
// default and "Religions" on a phone; Lior, 21 Dec 2026: "add religions
// tabs"): every religion at a glance. For each one on the board — what it
// does, how many of its markers are in play, the empires that follow it with
// how they stand for its glory, its temples and holy sites and who holds them,
// its Defender and its holy war. The religions not on the board come last,
// with what an empire needs to take one.
//
// The Religion map mode (./MapTable.tsx) shows the same thing by land; the
// button on top switches the map to it and back. The figures are the
// engine's own (engine/harvest.ts): `score` is what the followers are ranked
// by, `Harvest now` what the religion itself would pay (its temples under
// option 12, and its holy sites), not the religion icons on empire cards,
// which the Empires cards show. All of it is open information.

import { ARTEFACT_BY_ID, RELIGION_ARTEFACT, templeGlory } from '../../data/artefacts.ts'
import { artefactCounters, markersInPlay } from '../../engine/civilise.ts'
import type { Ctx } from '../../engine/context.ts'
import { ambitionExtras, categoryValue, ordinal } from '../../engine/harvest.ts'
import { siteReligions } from '../../engine/map.ts'
import { greatTempleOf, religionsOf } from '../../engine/query.ts'
import type { AreaId, Empire, EmpireId, Religion } from '../../types.ts'
import { artefactAgesText, artefactTitle } from '../ArtefactBadge.tsx'
import { unitColour } from '../Board.tsx'
import { RELIGION_COLOUR, religionName } from '../MapPieces.tsx'
import { ReligionSign } from '../religionSigns.tsx'
import { areaHover } from './areaHover.ts'
import { HighlightAreas } from './AreaList.tsx'
import { homeArea } from './EmpiresPanel.tsx'
import { empireHover } from './EmpireTip.tsx'
import { defaultMode, type Table } from './context.ts'
import { swatch } from '../counterStripes.tsx'

const RELIGIONS = Object.keys(RELIGION_COLOUR) as Religion[]

interface Follower {
  e: Empire
  /** Its first religion: the one whose effects it has. */
  first: boolean
  score: number
  /** What the religion's temples and holy sites would give it at a Harvest now, and how. */
  glory: number
  how: string[]
  rank?: number
}

/** The empires following a religion, the highest score first. */
function followersOf(ctx: Ctx, r: Religion): Follower[] {
  return Object.values(ctx.g.empires)
    .filter((e) => religionsOf(e).includes(r))
    .map((e): Follower => {
      const extras = ambitionExtras(ctx, e)
      const temples = extras.find((x) => x.what === `temples of ${r}`)
      const sites = extras.find((x) => x.what === `religious sites of ${r}`)
      return {
        e,
        first: religionsOf(e)[0] === r,
        score: categoryValue(ctx, e, { kind: 'religion', religion: r }) ?? 0,
        glory: (temples?.glory ?? 0) + (sites?.glory ?? 0),
        how: [...(temples ? [`temples ${temples.rank ? ordinal(temples.rank) : 'unplaced'}: +${temples.glory}`] : []), ...(sites?.glory ? [`holy sites: +${sites.glory}`] : [])],
        ...(temples?.rank ? { rank: temples.rank } : {}),
      }
    })
    .sort((a, b) => (a.rank ?? Infinity) - (b.rank ?? Infinity) || b.score - a.score || a.e.name.localeCompare(b.e.name))
}

/** A religion's sign on its colour; the Reference (./Reference.tsx) shows it too. */
export function Disc({ religion }: { religion: Religion }) {
  return (
    <svg viewBox="0 0 10 10" className="h-5 w-5 shrink-0" aria-hidden>
      <circle cx={5} cy={5} r={4.6} fill={RELIGION_COLOUR[religion]} stroke="#0b0f17" strokeWidth={0.5} />
      <ReligionSign religion={religion} cx={5} cy={5} size={6.4} back={RELIGION_COLOUR[religion]} />
    </svg>
  )
}

/** Areas by name with who holds each: a click glides the map there. */
function Places({ t, label, areas, of }: { t: Table; label: string; areas: AreaId[]; of: string }) {
  if (!areas.length) return null
  return (
    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5" role="group" aria-label={label}>
      <span className="text-neutral-500">{label}</span>
      <HighlightAreas t={t} areas={areas} of={`${label}, ${of}`} />
      {areas.map((a) => {
        const st = t.g.areas[a]
        const holder = st.heldBy === 'kingdom' ? 'a kingdom' : st.heldBy ? t.empireName(st.heldBy) : null
        return (
          <span key={a}>
            <button type="button" data-key-role="none" className="text-neutral-200 hover:underline" onClick={() => t.goTo(a)} {...areaHover(t, a)}>
              {t.areaName(a)}
            </button>
            <span className="text-neutral-500"> ({holder ?? 'nobody'}</span>
            {st.disordered && <span className="text-rose-400">, disorder</span>}
            <span className="text-neutral-500">)</span>
          </span>
        )
      })}
    </div>
  )
}

function Faith({ t, religion, followers, temples, sites, inPlay }: { t: Table; religion: Religion; followers: Follower[]; temples: AreaId[]; sites: AreaId[]; inPlay: number }) {
  const def = ARTEFACT_BY_ID[RELIGION_ARTEFACT[religion]]
  const counters = artefactCounters(t.ctx, def)
  const war = t.g.holyWars.find((h) => h.religion === religion)
  return (
    <section aria-label={religionName(religion)} className="flex flex-col gap-1 rounded border border-neutral-800 bg-neutral-900/60 px-2 py-1.5">
      <h3 className="flex items-center gap-1.5 text-sm font-semibold text-neutral-100">
        <Disc religion={religion} />
        <span title={artefactTitle(def.id)}>{religionName(religion)}</span>
        <span className="ml-auto text-[11px] font-normal text-neutral-500" title="Each empire that follows it has one of its markers">
          {Number.isFinite(counters) ? `${inPlay} of ${counters}` : inPlay} {inPlay === 1 && !Number.isFinite(counters) ? 'marker' : 'markers'} in play
        </span>
      </h3>
      {t.ctx.opts.artefactEffects && def.effect && <p className="text-neutral-400">{def.effect}</p>}
      {followers.length ? (
        <table className="w-full border-collapse tabular-nums" aria-label={`Followers of ${religionName(religion)}`}>
          <thead>
            <tr className="text-[10px] tracking-wide text-neutral-500 uppercase">
              <th className="py-0.5 text-left font-normal">Empire</th>
              <th className="py-0.5 pl-2 text-right font-normal" title={t.ctx.opts.deusVult ? 'Income of its undisordered areas with a temple of this religion; a Religious leader there doubles it' : 'Its areas that count for glory, +1 for each Religious leader and the value of a city there'}>
                Score
              </th>
              <th className="py-0.5 pl-2 text-right font-normal whitespace-nowrap" title={`Glory the religion’s ${t.ctx.opts.deusVult ? 'temples and ' : ''}holy sites would give at a Harvest now; religion icons on its card come on top`}>
                Harvest now
              </th>
            </tr>
          </thead>
          <tbody>
            {followers.map((f) => (
              <FollowerRow key={f.e.id} t={t} f={f} religion={religion} />
            ))}
          </tbody>
        </table>
      ) : (
        <p className="text-neutral-500">No empire follows it now.</p>
      )}
      <Places t={t} label="Temples" areas={temples} of={religionName(religion)} />
      <Places t={t} label="Holy sites" areas={sites} of={religionName(religion)} />
      {war && <Places t={t} label="Holy war on" areas={[war.area]} of={religionName(religion)} />}
    </section>
  )
}

function FollowerRow({ t, f, religion }: { t: Table; f: Follower; religion: Religion }) {
  const home = homeArea(t, f.e)
  return (
    <tr>
      <td className="w-full py-0.5 pr-1">
        <span className="flex min-w-0 flex-wrap items-center gap-x-1.5">
          <span className="h-2.5 w-2.5 shrink-0 rounded-sm ring-1 ring-black/40" style={{ background: swatch(unitColour(f.e.counterSet)) }} />
          <button type="button" data-key-role="none" className="text-left font-semibold whitespace-nowrap text-neutral-100 hover:underline disabled:hover:no-underline" disabled={!home} onClick={() => home && t.goTo(home)} {...empireHover(t, f.e.id)}>
            {f.e.name}
          </button>
          <span className="truncate text-[10px] text-neutral-500">{t.name(f.e.owner)}</span>
          {!f.first && (
            <span className="rounded bg-neutral-800 px-1 text-[10px] text-neutral-300" title="Its other religion comes first: that one’s effects apply, not this one’s">
              second religion
            </span>
          )}
          {f.e.defenderOfFaith === religion && <span className="rounded bg-amber-900/70 px-1 text-[10px] text-amber-200">Defender of the faith</span>}
        </span>
      </td>
      <td className="py-0.5 pl-2 text-right text-neutral-200">{f.score}</td>
      <td className={`py-0.5 pl-2 text-right font-semibold ${f.glory ? 'text-emerald-300' : 'text-neutral-500'}`} title={f.how.join('; ') || undefined}>
        {f.glory ? `+${f.glory}` : '0'}
      </td>
    </tr>
  )
}

/**
 * How the empires stand in one religion, as a pop-up: Civilise's temple section shows it
 * while a religion is held or pointed at (./CivilisePlanner.tsx; Lior, 23 Dec 2026: "show
 * the standings between the different empires"). The same figures as the panel's, as the
 * map shows them, so with what is planned so far; `empire`, the one acting, is lit. First place takes
 * more glory the more empires follow the religion (11.016b), so what each
 * place pays now is said too. What the religion does comes last, in short.
 */
export function ReligionStandings({ t, religion, empire }: { t: Table; religion: Religion; empire?: EmpireId }) {
  const followers = followersOf(t.viewCtx, religion)
  const effect = t.viewCtx.opts.artefactEffects ? ARTEFACT_BY_ID[RELIGION_ARTEFACT[religion]].effect : undefined
  const sharing = followers.filter((f) => !f.e.renouncedReligions.includes(religion)).length
  const pays = t.viewCtx.opts.deusVult ? followers.map((_, i) => templeGlory(sharing, i)).filter((n) => n > 0) : []
  return (
    <div role="tooltip" aria-label={`${religionName(religion)} standings`} className="flex w-72 flex-col gap-1 rounded-lg border border-neutral-700 bg-neutral-950/95 p-2 text-left text-xs leading-snug font-normal text-neutral-200 shadow-xl">
      <div className="flex items-center gap-1.5 text-sm font-semibold">
        <Disc religion={religion} />
        {religionName(religion)}
      </div>
      {followers.length ? (
        <table className="w-full border-collapse tabular-nums" aria-label={`Standings in ${religionName(religion)}`}>
          <thead>
            <tr className="text-[10px] text-neutral-500">
              <th className="text-left font-normal" colSpan={2}>
                Empire
              </th>
              <th className="pl-2 text-right font-normal">Score</th>
              <th className="pl-2 text-right font-normal whitespace-nowrap">Glory now</th>
            </tr>
          </thead>
          <tbody>
            {followers.map((f) => (
              <tr key={f.e.id} className={f.e.id === empire ? 'font-semibold text-amber-100' : 'text-neutral-300'}>
                <td className="w-8 py-0.5 text-neutral-500">{f.rank ? ordinal(f.rank) : '—'}</td>
                <td className="py-0.5">
                  <span className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-sm ring-1 ring-black/40" style={{ background: swatch(unitColour(f.e.counterSet)) }} />
                    {f.e.name}
                  </span>
                </td>
                <td className="py-0.5 pl-2 text-right">{f.score}</td>
                <td className={`py-0.5 pl-2 text-right ${f.glory ? 'text-emerald-300' : 'text-neutral-500'}`}>{f.glory ? `+${f.glory}` : '0'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="text-neutral-400">No empire follows it now.</div>
      )}
      {pays.length > 0 && (
        <div className="text-neutral-400">
          Temples pay {pays.map((n, i) => `${ordinal(i + 1)} +${n}`).join(', ')} with {sharing} empire{sharing === 1 ? '' : 's'} following it. Holy sites add to that.
        </div>
      )}
      {effect && <div className="border-t border-neutral-800 pt-1 text-[11px] text-neutral-400">{effect}</div>}
    </div>
  )
}

export function ReligionsPanel({ t }: { t: Table }) {
  const temples = new Map<Religion, AreaId[]>(RELIGIONS.map((r) => [r, []]))
  const sites = new Map<Religion, AreaId[]>(RELIGIONS.map((r) => [r, []]))
  for (const a of t.g.map.areas) {
    const st = t.g.areas[a.id]
    if (!st) continue
    if (st.temple) temples.get(st.temple.religion)!.push(a.id)
    // A Great Temple makes its area a holy site too, with option 16 (11.014).
    const great = greatTempleOf(t.ctx, a.id)
    const holy = new Set([...siteReligions(a), ...(great ? [great] : [])])
    for (const r of holy) sites.get(r)!.push(a.id)
  }
  const rows = RELIGIONS.map((religion) => ({ religion, followers: followersOf(t.ctx, religion), temples: temples.get(religion)!, sites: sites.get(religion)!, inPlay: markersInPlay(t.ctx, RELIGION_ARTEFACT[religion]) }))
  const onBoard = rows.filter((x) => x.followers.length || x.temples.length).sort((a, b) => b.followers.length - a.followers.length)
  const absent = rows.filter((x) => !onBoard.includes(x))
  const onMap = t.mode === 'religion'
  return (
    <div className="flex flex-col gap-2 text-xs">
      <button type="button" data-key-role="info" aria-pressed={onMap} onClick={() => t.setMode(onMap ? defaultMode(t.g.map.id) : 'religion')} className={`self-start rounded border px-2 py-0.5 ${onMap ? 'border-amber-600 bg-amber-950/50 text-amber-200' : 'border-neutral-700 text-neutral-300 hover:bg-neutral-800'}`} title="Colour the map by religion">
        Show on the map
      </button>
      {onBoard.length === 0 && <p className="text-neutral-500">No empire follows a religion yet.</p>}
      {onBoard.map((x) => (
        <Faith key={x.religion} t={t} {...x} />
      ))}
      {absent.length > 0 && (
        <section aria-label="Not on the board" className="flex flex-col gap-1.5">
          <h3 className="text-[11px] font-semibold tracking-wide text-neutral-500 uppercase">Not on the board</h3>
          {absent.map(({ religion, sites: holy }) => {
            const def = ARTEFACT_BY_ID[RELIGION_ARTEFACT[religion]]
            return (
              <div key={religion} className="flex items-start gap-1.5">
                <Disc religion={religion} />
                <div className="min-w-0">
                  <span className="font-semibold text-neutral-200" title={artefactTitle(def.id)}>
                    {religionName(religion)}
                  </span>
                  <span className="text-neutral-400">
                    {' '}
                    · {artefactAgesText(def)}
                    {def.condition ? ` · ${def.condition}` : ''}
                  </span>
                  <Places t={t} label="Holy sites" areas={holy} of={religionName(religion)} />
                </div>
              </div>
            )
          })}
        </section>
      )}
    </div>
  )
}
