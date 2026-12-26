// The Reference panel (layout id `reference`, a tab next to the Religions;
// Lior, 26 Dec 2026: "make a reference with governments, religions and
// artefacts"): every government, religion and other artefact in the game to
// look up, whether or not anyone has it — its ages, what it needs, what it
// does, and the empires that have it now. One section at a time; a search
// looks through all of them, by name and by what an entry says.
//
// The words are the data's (../../data/artefacts.ts `effect` and `condition`,
// what the engine runs) and each section starts with the rules its entries
// share, folded (engine/civilise.ts), as this game's options and rules version have
// them. Without option 16 artefacts only give glory (08.021), so what they do
// and need is left out. The Religions panel (./Religions.tsx) has the religions'
// standings, temples and holy sites.

import { useState } from 'react'
import { ARTEFACT_BY_ID, ARTEFACTS } from '../../data/artefacts.ts'
import { artefactCounters } from '../../engine/civilise.ts'
import type { ArtefactDef, Empire } from '../../types.ts'
import { artefactAgesText, artefactEffect, ArtefactIcon, noCounterLeft } from '../ArtefactBadge.tsx'
import { unitColour } from '../Board.tsx'
import { empireArtefacts } from './ArtefactLine.tsx'
import type { Table } from './context.ts'
import { homeArea } from './EmpiresPanel.tsx'
import { empireHover } from './EmpireTip.tsx'
import { Disc } from './Religions.tsx'
import { swatch } from '../counterStripes.tsx'

type SectionId = 'governments' | 'religions' | 'green' | 'blue' | 'redBlack'

const SECTIONS: { id: SectionId; label: string; title: string; has: (a: ArtefactDef) => boolean }[] = [
  { id: 'governments', label: 'Governments', title: 'Governments', has: (a) => a.kind === 'government' },
  { id: 'religions', label: 'Religions', title: 'Religions', has: (a) => a.kind === 'religion' },
  { id: 'green', label: 'Green', title: 'Green artefacts', has: (a) => a.colour === 'green' && !a.kind },
  { id: 'blue', label: 'Blue', title: 'Blue artefacts', has: (a) => a.colour === 'blue' },
  { id: 'redBlack', label: 'Red, black', title: 'Red and black artefacts', has: (a) => a.colour === 'red' || a.colour === 'black' },
]

/** Artefacts the game has only with option 16 (08.021). */
const onlyWithEffects = (a: ArtefactDef) => a.colour === 'black' || a.id === 'worldWar' || a.id === 'unitedNations'

/** The rules a section's entries share. */
function sharedRules(t: Table, id: SectionId): string[] {
  const { artefactEffects, deusVult } = t.ctx.opts
  const first = t.g.printedArtefacts ? '+1 glory for the empire, and +1 more if no other empire has it then.' : '+1 glory for the empire, and +1 more for the first empire ever to have it.'
  const adopt = 'Played from a card, or adopted in Civilise from an empire in Range that has it: one adoption each Civilise, with none of the empire’s areas in disorder.'
  switch (id) {
    case 'governments':
      return ['An empire has one government at most.', adopt, first, 'Given up in Civilise without its card, it disorders every land area with a city but no leader, or a leader but no city.']
    case 'religions':
      return [
        deusVult ? 'An empire has two religions at most.' : 'An empire has one religion at most, or two if its card says so.',
        ...(artefactEffects ? ['Only its first religion’s effects apply.'] : []),
        `${adopt}${artefactEffects ? ' Adopting skips the “only on” conditions here.' : ''} A Religious leader can also start one in Civilise without its card.`,
        first,
        deusVult ? 'Given up without its card, it disorders the areas with its temple and no Religious leader, and pays the empire no more glory.' : 'Given up without its card, it disorders every land area with a city but no leader, or a leader but no city.',
      ]
    case 'green':
      return ['+1 glory for the empire.', 'One on the map goes in a land area of the empire without an artefact, or with an Artist.']
    case 'blue':
      return [
        '+1 glory for the empire.',
        'Goes in a land area of the empire without an artefact, or with a Scientist.',
        ...(artefactEffects ? ['It also puts a marker on the Progress track: every empire at that level or beyond has the artefact too.', 'In a Dark age it needs a Scientist, in the Scientist’s area.'] : []),
      ]
    case 'redBlack':
      return ['A red one costs its empire 1 glory.', ...(artefactEffects ? ['A black one ends the game.'] : [])]
  }
}

/** The empires that have it: on their card, on the map, or from the Progress track. */
function holders(t: Table): Map<string, Empire[]> {
  const out = new Map<string, Empire[]>()
  for (const e of Object.values(t.g.empires)) {
    for (const id of new Set([...e.cardArtefacts, ...empireArtefacts(t.ctx, e).map((x) => x.id)])) out.set(id, [...(out.get(id) ?? []), e])
  }
  return out
}

const names = (ids: string[]) => ids.map((id) => ARTEFACT_BY_ID[id]?.name ?? id).join(' and ')

function Entry({ t, a, held }: { t: Table; a: ArtefactDef; held: Empire[] }) {
  const effects = t.ctx.opts.artefactEffects
  const counters = a.colour === 'black' ? Infinity : artefactCounters(t.ctx, a)
  const spent = noCounterLeft(t.ctx, a.id)
  const effect = effects ? artefactEffect(a) : null
  // Some conditions already name what it needs ("Only on an empire with Renaissance").
  const unnamed = (a.requires ?? []).filter((id) => !a.condition?.includes(names([id])))
  const needs = effects && unnamed.length ? names(unnamed) : null
  const leadsTo = effects ? ARTEFACTS.filter((x) => x.requires?.includes(a.id)).map((x) => x.name) : []
  const track = effects && a.colour === 'blue' ? t.g.blueMarkers[a.id] : undefined
  return (
    <li aria-label={a.name} className="flex flex-col gap-0.5 rounded border border-neutral-800 bg-neutral-900/60 px-2 py-1.5">
      <div className="flex flex-wrap items-center gap-x-1.5">
        {a.religion ? <Disc religion={a.religion} /> : <ArtefactIcon id={a.id} />}
        <span className="text-sm font-semibold text-neutral-100">{a.name}</span>
        <span className="text-neutral-400">{artefactAgesText(a)}</span>
        {Number.isFinite(counters) && (
          <span className={`ml-auto text-[11px] ${spent ? 'text-rose-300' : 'text-neutral-500'}`} title={spent ?? undefined}>
            {spent ? 'none left' : `${counters} counter${counters === 1 ? '' : 's'}`}
          </span>
        )}
      </div>
      {effect && <p className="text-neutral-200">{effect}</p>}
      {effects && a.condition && <p className="text-neutral-400">{a.condition}.</p>}
      {needs && <p className="text-neutral-400">Needs {needs} first.</p>}
      {leadsTo.length > 0 && <p className="text-neutral-500">Leads to {leadsTo.join(', ')}.</p>}
      {track !== undefined && <p className="text-sky-300">On the Progress track at level {track}.</p>}
      {held.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5" role="group" aria-label={`Empires with ${a.name}`}>
          <span className="text-neutral-500">Now:</span>
          {held.map((e) => {
            const home = homeArea(t, e)
            return (
              <span key={e.id} className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 shrink-0 rounded-sm ring-1 ring-black/40" style={{ background: swatch(unitColour(e.counterSet)) }} />
                <button type="button" data-key-role="none" className="text-neutral-200 hover:underline disabled:hover:no-underline" disabled={!home} onClick={() => home && t.goTo(home)} {...empireHover(t, e.id)}>
                  {e.name}
                </button>
              </span>
            )
          })}
        </div>
      )}
    </li>
  )
}

export function ReferencePanel({ t }: { t: Table }) {
  const [section, setSection] = useState<SectionId>('governments')
  const [query, setQuery] = useState('')
  const effects = t.ctx.opts.artefactEffects
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const matches = (a: ArtefactDef) => {
    const text = [a.name, a.kind, a.colour, ...(effects ? [artefactEffect(a), a.condition, ...(a.requires ?? []).map((r) => ARTEFACT_BY_ID[r]?.name)] : [])].join(' ').toLowerCase()
    return words.every((w) => text.includes(w))
  }
  const all = ARTEFACTS.filter((a) => effects || !onlyWithEffects(a))
  const shown = SECTIONS.filter((s) => words.length > 0 || s.id === section)
    .map((s) => ({ ...s, entries: all.filter((a) => s.has(a) && matches(a)) }))
    .filter((s) => s.entries.length > 0)
  const held = holders(t)
  return (
    <div className="flex flex-col gap-2 text-xs leading-snug">
      <div className="flex flex-wrap gap-1" role="group" aria-label="Reference sections">
        {SECTIONS.map((s) => {
          const on = words.length === 0 && s.id === section
          return (
            <button
              key={s.id}
              type="button"
              data-key-role="none"
              aria-pressed={on}
              onClick={() => {
                setSection(s.id)
                setQuery('')
              }}
              className={`rounded border px-2 py-1 ${on ? 'border-amber-600 bg-amber-950/50 text-amber-200' : 'border-neutral-700 text-neutral-300 hover:bg-neutral-800'}`}
            >
              {s.label}
            </button>
          )
        })}
      </div>
      <input
        type="search"
        value={query}
        onChange={(ev) => setQuery(ev.target.value)}
        placeholder="Search all, by name or effect"
        aria-label="Search the reference"
        // 16 px on a phone: a smaller box makes iOS zoom the page in.
        className="w-full rounded border border-neutral-700 bg-neutral-950 px-2 py-1 text-base text-neutral-100 placeholder:text-neutral-500 md:text-xs"
      />
      {!effects && <p className="text-amber-200/80">This game plays without artefact effects (option 16), so artefacts only give glory.</p>}
      {shown.length === 0 && <p className="text-neutral-500">Nothing matches “{query.trim()}”.</p>}
      {shown.map((s) => (
        <section key={s.id} aria-label={s.title} className="flex flex-col gap-1.5">
          {words.length > 0 ? (
            <h3 className="text-[11px] font-semibold tracking-wide text-neutral-500 uppercase">{s.title}</h3>
          ) : (
            <details className="text-neutral-400">
              <summary className="cursor-pointer text-neutral-300">Rules they share</summary>
              <ul className="list-disc pt-1 pl-4">
                {sharedRules(t, s.id).map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            </details>
          )}
          <ul className="flex flex-col gap-1.5" aria-label={`${s.title} list`}>
            {s.entries.map((a) => (
              <Entry key={a.id} t={t} a={a} held={held.get(a.id) ?? []} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
