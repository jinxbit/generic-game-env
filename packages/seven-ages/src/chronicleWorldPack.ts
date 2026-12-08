// The world pack: everything about a game that never changes while it is
// played, in one Markdown document for the chronicler — the chronicler's
// guide, how to read the feed and the entity ids, every card of the game's
// deck with its full text (empire, start ages, setup, money, trade, Leader
// number, named leaders, glory, special, artefact, event), the unit table,
// the Leader cup, the artefacts, and the map (areas with terrain, resources,
// religious sites, cities, regions and neighbours).
//
// It is keyed by rules version, card sets and map, and built only from those,
// so it is byte-identical for every chapter of a game (and for every game
// sharing them): placed first in a request it is the cached prefix (prompt
// caching), or a file attached once to a Claude Project, after which an
// export can leave it out (chronicleExport's `worldPack: 'omit'`). Any change
// to it, even whitespace, breaks that cache: keep it deterministic.
//
// Pure, no I/O: part of the rules graph through chronicle.ts.

import { CHRONICLE_GUIDE } from './chronicleGuide.ts'
import { gameCardIds } from './chronicleEntities.ts'
import { ARTEFACTS } from './data/artefacts.ts'
import { cardById } from './data/cards/index.ts'
import { LEADER_CUP, LEADER_TYPE_LABEL } from './data/leaders.ts'
import { STATS, UNIT_TYPES } from './data/units.ts'
import type { GameState } from './rules.ts'
import type { Card, GloryCategory, MapData } from './types.ts'

export interface WorldPack {
  /** What the pack depends on: rules version, card sets, map, and a hash of the text (plus a hash of the entry ids, for a part of it). */
  key: string
  markdown: string
  /** Rough size in tokens (characters / 4). */
  tokens: number
  /** The entries it holds, in pack order (`guide`, `card:<id>`, `unit:<id>`, `leaders`, `artefact:<id>`, `region:<id>`, `area:<id>`). */
  ids: string[]
}

/** FNV-1a, 32 bits, as 8 hex digits — a short fingerprint of the text, not security. */
export function fingerprint(text: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h.toString(16).padStart(8, '0')
}

export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4)
}

type Section = 'guide' | 'cards' | 'units' | 'leaders' | 'artefacts' | 'regions' | 'areas'

/** One piece of the pack that can be given on its own: what a chapter brief sends when it first becomes relevant (chronicleRelevance.ts). */
export interface PackEntry {
  id: string
  section: Section
  /** Its lines (a region's is its inline label). */
  lines: string[]
}

interface Built {
  entries: PackEntry[]
  byId: Map<string, PackEntry>
  base: string
  full: WorldPack
  mapName: string
  mapId: string
  specials: boolean
  cardCount: number
}

const cache = new Map<string, Built>()

function built(state: GameState): Built {
  const cards = gameCardIds(state)
  const map = state.game.map
  const base = `seven-ages/rules-v${state.rulesVersion}/cards-${[...(state.options.cardSets ?? [])].sort().join('+') || 'none'}/map-${map.id}`
  const mapPrint = fingerprint(JSON.stringify(map))
  const cacheKey = `${base}|${cards.join(',')}|${mapPrint}|${state.game.specials ? 1 : 0}`
  const hit = cache.get(cacheKey)
  if (hit) return hit
  const specials = !!state.game.specials
  const entries = packEntries(cards.map(cardById), map)
  const b: Built = { entries, byId: new Map(entries.map((e) => [e.id, e])), base, full: null as unknown as WorldPack, mapName: map.name, mapId: map.id, specials, cardCount: cards.length }
  const body = render(b, entries, false)
  const key = `${base}/${fingerprint(body)}`
  const markdown = `# 7 Ages — world pack\n\nPack: \`${key}\`\n\n${body}\n`
  b.full = { key, markdown, tokens: estimateTokens(markdown), ids: entries.map((e) => e.id) }
  cache.set(cacheKey, b)
  return b
}

/**
 * The world pack of `state`'s game. Same rules version, card sets and map →
 * the same bytes. With `only`, just those entries (ids as in `WorldPack.ids`;
 * unknown ones are ignored), still in pack order: the reference so far, or
 * the part of it new since the last chapter (chronicleRelevance.ts).
 */
export function worldPack(state: GameState, options: { only?: Iterable<string> } = {}): WorldPack {
  const b = built(state)
  if (!options.only) return b.full
  const wanted = new Set(options.only)
  const entries = b.entries.filter((e) => wanted.has(e.id))
  const ids = entries.map((e) => e.id)
  const key = `${b.full.key}/only-${fingerprint(ids.join(','))}`
  const body = render(b, entries, true)
  const markdown = `# 7 Ages — reference (${entries.length} of ${b.entries.length} entries of the world pack)\n\nReference: \`${key}\`\n\n${body}\n`
  return { key, markdown, tokens: estimateTokens(markdown), ids }
}

/** The pack's entry ids, in pack order. */
export function worldPackIds(state: GameState): string[] {
  return built(state).full.ids
}

/** Just the entries' text (no pack title), for a section of a chapter brief. Empty when there are none. */
export function worldPackEntries(state: GameState, only: Iterable<string>): string {
  const b = built(state)
  const wanted = new Set(only)
  return render(b, b.entries.filter((e) => wanted.has(e.id)), true)
}

export const FEED_GUIDE = `## Reading the game record

Every export refers to the things of the game by **entity ids**:

- \`empire:<id>\` an empire, living or fallen (\`empire:kingdom\`: the neutral kingdoms);
- \`leader:<id>\` a leader on the map (its id stays valid after it is gone);
- \`area:<id>\` a map area and the city in it;
- \`artefact:<id>\` an artefact, religion or government;
- \`card:<id>\` a card of the deck (its full text is in this pack);
- \`player:<id>\` a player at the table;
- \`char:<slug>\` a character, place or object the chronicler invents (\`char:aelia-the-scribe\`): mint it the first time, link it in the text as \`[Name](char:slug)\`, give it a notebook line with its id, and reuse it;
- \`thread:<slug>\` a story thread, motif or world-wide theme running across scenes (\`thread:the-succession\`), minted and registered the same way;
- \`event:<slug>\` a named event: a battle, siege, treaty, plague, council (\`event:battle-of-tel-ashur\`). Give every event that the story names (and that later tellings might refer back to) its own id, minted and registered the same way, under the notebook's "Named events" with its turn, place and who fought or signed; the encyclopedia has an article for each.

The **feed** has one JSON object per logged action, in the order played:
\`i\` (its position in the log), \`turn\`, \`phase\`, \`actor\` (player id),
\`action\` (as submitted), \`narration\` (the engine's own words),
\`events\` (numbers of the chronicle events it produced), \`diff\` (what
changed: units \`built\`/\`lost\`/\`moved\`/\`modernised\`/\`converted\` per
area and type; \`money\`, \`levels\`, \`elites\` per empire and \`glory\`,
\`hands\` per player as [before, after]; \`control\`, \`cities\`,
\`capitals\`, \`forts\`, \`areaDisorder\` (unrest in a map area, with the
engine's reason in \`why\`; not a battle's conflict disorder), \`temples\`, \`artefacts\`,
\`mapArtefacts\`, \`leaders\`, \`empires\`), \`battles\` (forces and the
\`army\` unit by unit, the leaders present with their kinds, each round's
card value and \`cardBetterThan\` (% of the deck below it), the \`line\`
of front and support units with what each counted for, modifiers, \`notes\`,
\`reserve\`, \`earlier\`, units \`lost\`, the total, the \`margin\` and
what it was \`decidedBy\`; the \`deck\`'s card values, losses, the result
and its \`aftermath\`; the brief's "Battles, round by round" tells the same
in words), \`entities\` (the ids it touches) and \`takenBack: true\` for a move
that was made and then undone. Levels run 1–49; an age is 7 levels
(level 1–7 is age 1).`

function packEntries(cards: Card[], map: MapData): PackEntry[] {
  const out: PackEntry[] = []
  out.push({ id: 'guide', section: 'guide', lines: [CHRONICLE_GUIDE, '', FEED_GUIDE] })
  const areaName = new Map(map.areas.map((a) => [a.id, a.name]))
  for (const c of cards) out.push({ id: `card:${c.id}`, section: 'cards', lines: cardLines(c, areaName) })
  for (const u of UNIT_TYPES) {
    const s = STATS[u.id]
    const flags = [u.siege ? 'siege' : '', u.galley ? 'galley' : '', u.shipOfTheLine ? 'ship-of-the-line' : '', u.tank ? 'tank' : ''].filter(Boolean)
    out.push({ id: `unit:${u.id}`, section: 'units', lines: [`- \`${u.id}\` ${u.name} — ${u.cls}, line ${u.line}, from level ${u.level}${flags.length ? ` (${flags.join(', ')})` : ''}; ${s ? (['light', 'striped', 'dark'] as const).map((sh) => `${s[sh].front}/${s[sh].support}/${s[sh].move}`).join(' · ') : ''}`] })
  }
  out.push({
    id: 'leaders',
    section: 'leaders',
    lines: ['Leader types:', '', ...Object.entries(LEADER_TYPE_LABEL).map(([t, label]) => `- \`${t}\` ${label}`), '', `The Leader cup: ${LEADER_CUP.map((l) => `\`${l.id}\` ${l.name}`).join(', ')}. Named leaders come from the empire cards.`],
  })
  for (const a of ARTEFACTS) {
    out.push({ id: `artefact:${a.id}`, section: 'artefacts', lines: [`- \`artefact:${a.id}\` ${a.name} — ${a.colour}, ages ${a.ages ? a.ages.join(', ') : 'any'}, on the ${a.placement}${a.kind ? `, ${a.kind}` : ''}${a.requires?.length ? `, needs ${a.requires.join(' + ')}` : ''}${a.gloryBonus ? `, glory bonus: ${a.gloryBonus}` : ''}${a.condition ? `. ${a.condition}` : ''}`] })
  }
  for (const r of map.regions) out.push({ id: `region:${r.id}`, section: 'regions', lines: [`\`${r.id}\` ${r.name}${r.isContinent ? ' (continent)' : r.continent !== r.id ? ` (in ${r.continent})` : ''}`] })
  const nb = new Map<string, string[]>()
  const add = (a: string, b: string, tag: string) => {
    const list = nb.get(a) ?? []
    list.push(`${b}${tag}`)
    nb.set(a, list)
  }
  for (const b of map.borders) {
    const tag = b.river ? ' (river)' : b.arrow ? ` (crossing via ${b.arrow.seas.join('+')})` : b.canal ? ` (canal ${b.canal})` : ''
    add(b.a, b.b, tag)
    add(b.b, b.a, tag)
  }
  for (const a of map.areas) {
    const facts = [a.kind === 'land' ? (a.terrain ?? 'land') : a.kind, a.resources?.length ? `resources ${a.resources.join(', ')}` : '', (a.religiousSites ?? (a.religiousSite ? [a.religiousSite] : [])).length ? `holy site of ${(a.religiousSites ?? [a.religiousSite!]).join(' and ')}` : '', a.city ? `city ${a.city}` : '', a.regions.length ? `in ${a.regions.join(', ')}` : ''].filter(Boolean)
    out.push({ id: `area:${a.id}`, section: 'areas', lines: [`- \`area:${a.id}\` ${a.name} [${a.grid}] — ${facts.join('; ')}. Borders: ${(nb.get(a.id) ?? []).join(', ') || 'none'}`] })
  }
  return out
}

/** The entries as Markdown, each section with its heading only when it has entries. The whole pack renders as it always has. */
function render(b: Built, entries: PackEntry[], part: boolean): string {
  const of = (s: Section) => entries.filter((e) => e.section === s)
  const out: string[] = []
  if (of('guide').length) out.push('# The chronicler’s instructions', '', ...of('guide')[0].lines, '')
  const cards = of('cards')
  if (cards.length) {
    out.push(`## The cards (${part ? `${cards.length} of ${b.cardCount}` : b.cardCount})`, '')
    out.push(`Each card is an empire (top), an artefact (middle bar) and an event (bottom).${b.specials ? ' Empire specials are in force.' : ' Empire specials are shown as text only.'}`, '')
    for (const c of cards) out.push(...c.lines, '')
  }
  const units = of('units')
  if (units.length) {
    out.push('## Units', '')
    out.push('Front/support/move for light, striped and dark counters. A counter is a force fitting its empire’s age and culture, not literally the troop type.', '')
    for (const u of units) out.push(...u.lines)
    out.push('')
  }
  if (of('leaders').length) out.push('## Leaders', '', ...of('leaders')[0].lines, '')
  const artefacts = of('artefacts')
  if (artefacts.length) {
    out.push('## Artefacts', '')
    for (const a of artefacts) out.push(...a.lines)
    out.push('')
  }
  const regions = of('regions')
  const areas = of('areas')
  if (regions.length || areas.length) {
    out.push(`## The map: ${b.mapName} (\`${b.mapId}\`)`, '')
    if (regions.length) out.push('Regions: ' + regions.map((r) => r.lines[0]).join(', '), '')
    for (const a of areas) out.push(...a.lines)
  }
  while (out.length && out[out.length - 1] === '') out.pop()
  return out.join('\n')
}

function gloryText(g: GloryCategory): string {
  const n = g.n ? ` ${g.n}` : ''
  switch (g.kind) {
    case 'resource':
      return `resource ${g.resource}`
    case 'religion':
      return `religion ${g.religion}${n}`
    case 'areas':
      return `${g.areaKind ?? 'all'} areas in ${g.region}${n}`
    case 'nonEuropean':
      return `non-European ${g.areaKind ?? 'all'} areas${n}`
    default:
      return `${g.kind}${n}`
  }
}

function cardLines(c: Card, areaName: Map<string, string>): string[] {
  const e = c.empire
  const out: string[] = []
  out.push(`### \`card:${c.id}\` ${e.name} (value ${c.value})`)
  const ages = [`starts in age ${e.ages.join(', ') || '—'}`, ...(e.conditionalAges ?? []).map((x) => `also ${x.ages.join(', ')}${x.ifEmpireOnMap ? ` while ${x.ifEmpireOnMap.join('/')} on the map` : ''}${x.ifEmpireNotOnMap ? ` while ${x.ifEmpireNotOnMap.join('/')} not on the map` : ''}`)]
  out.push(`- Empire: ${ages.join('; ')}${e.gold ? ' (gold)' : ''}; set-up ${e.setup >= 0 ? '+' : ''}${e.setup}; start areas ${e.starts.map((a) => `${areaName.get(a) ?? a} (\`area:${a}\`)`).join(', ') || '—'}`)
  out.push(`- Money ${e.money}${e.moneyPerAge ? ` +${e.moneyPerAge} per age` : ''}; trade ${e.trade >= 0 ? '+' : ''}${e.trade}${e.tradeByAge ? ` (${Object.entries(e.tradeByAge).map(([a, v]) => `${v} in age ${a}`).join(', ')})` : ''}; Leader number ${e.leaders}${e.namedLeaders?.length ? `; named leaders ${e.namedLeaders.map((l) => `${l.name} (age ${l.age}, ${l.types.join('/')})`).join(', ')}` : ''}`)
  const flags = [e.barbarianAges?.length ? `barbarian in age ${e.barbarianAges.join(', ')}` : e.barbarianThroughout ? 'barbarian in every age' : '', e.noCavalry ? 'no cavalry' : '', e.noShips ? 'no ships' : ''].filter(Boolean)
  out.push(`- Glory: ${e.glory.map(gloryText).join(', ') || 'none'}${e.immediateGlory?.length ? `; immediate: ${e.immediateGlory.map((x) => `${x.on} +${x.glory}`).join(', ')}` : ''}${flags.length ? `; ${flags.join(', ')}` : ''}`)
  if (e.specialText) out.push(`- Special: ${e.specialText}`)
  out.push(`- Artefact: \`artefact:${c.artefact}\``)
  out.push(`- Event “${c.event.name}” (${c.event.timing.join('/')}): ${c.event.text}`)
  return out
}
