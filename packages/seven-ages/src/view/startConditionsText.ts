// A card's special starting ages, in words: the printed "& 1 if Cisalpine
// unoccupied", "& 3 if French (c32) in play", "only if Papal States not in
// play" and the start-area ones (United States, India…), as the engine reads
// them (engine/start.ts `startAge`, rules version 10; RULES.md AMBIG-17/18).
//
// The age badge marks the extra ages with a "?" ("2 (1?)") and its hover
// lists these lines; the "Start conditions" block (./StartConditions.tsx) and
// the hand card's details show them as rows. So a player sees why a card whose printed age is 2 may start in
// age 1, and when.

import { CE_ID_BASE } from '../data/cards/ce/index.ts'
import { cardById, hasCard } from '../data/cards/index.ts'
import { CE_MAP } from '../data/maps/ce.ts'
import type { EmpireSide, StartCondition } from '../types.ts'
import { agesText } from './agesText.ts'

export interface ConditionalStart {
  ages: number[]
  /** "if Cisalpine (J4) is vacant", without the ages. */
  when: string
}

type AreaName = (id: string) => string

function ceAreaName(id: string): string {
  const a = CE_MAP.areas.find((x) => x.id === id)
  return a ? `${a.name} (${a.grid})` : id
}

function regionName(id: string): string {
  return CE_MAP.regions.find((r) => r.id === id)?.name ?? id.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase())
}

function empireName(no: number): string {
  const id = CE_ID_BASE + no
  return hasCard(id) ? `${cardById(id).empire.name} (c${no})` : `card ${no}`
}

function list(items: string[], join: 'and' | 'or' = 'and'): string {
  return items.length > 1 ? `${items.slice(0, -1).join(', ')} ${join} ${items[items.length - 1]}` : items[0] ?? ''
}

/** One condition in words, starting with "if". */
export function conditionText(c: StartCondition, areaName: AreaName = ceAreaName): string {
  const parts: string[] = []
  // Empires as the card prints them: "Etruscans (c52) in play", no verb (peoples and states read alike).
  if (c.onMap?.length) parts.push(`${list(c.onMap.map(empireName))} in play`)
  if (c.notOnMap?.length) parts.push(c.notOnMap.length > 1 ? `neither ${c.notOnMap.map(empireName).join(' nor ')} in play` : `${empireName(c.notOnMap[0])} not in play`)
  if (c.heldBy) parts.push(`${areaName(c.heldBy.area)} is held by ${list(c.heldBy.cards.map(empireName), 'or')}`)
  if (c.areas) {
    const names = list(c.areas.ids.map(areaName))
    const are = c.areas.ids.length > 1 ? 'are' : 'is'
    parts.push(c.areas.state === 'vacant' ? `${names} ${are} vacant (no units at all)` : c.areas.state === 'neutral' ? `${names} ${are} neutral (no empire's units)` : `${names} ${are} not neutral (an empire has units there)`)
  }
  if (c.lands) {
    const where = `${c.lands.terrain ?? 'land'} area${c.lands.region ? ` in ${regionName(c.lands.region)}` : ''}`
    parts.push(c.lands.state === 'allVacant' ? `every ${where} is vacant` : `a ${where} is occupied`)
  }
  return `if ${parts.join(' and ')}`
}

const START_AREA_WHEN: Record<NonNullable<EmpireSide['startAreaAges']>['when'], string> = {
  capitalOutsideNorthAmerica: 'if its start area is held by an empire whose capital is outside North America',
  weakCapital: 'if its start areas are held by empires with no capital or a disordered one',
  neutralOrWeakCapital: 'if its start areas are vacant, neutral, or held by empires with no capital or a disordered one',
}

/** The ages a card may start in only on a condition, each with its condition. */
export function conditionalStarts(e: EmpireSide, areaName: AreaName = ceAreaName): ConditionalStart[] {
  const out: ConditionalStart[] = []
  for (const c of e.conditionalAges ?? []) {
    const parts = [c.ifEmpireOnMap?.length ? `${list(c.ifEmpireOnMap)} ${c.ifEmpireOnMap.length > 1 ? 'are' : 'is'} on the map` : '', c.ifEmpireNotOnMap?.length ? `${list(c.ifEmpireNotOnMap, 'or')} ${c.ifEmpireNotOnMap.length > 1 ? 'are' : 'is'} not on the map` : ''].filter(Boolean)
    out.push({ ages: c.ages, when: parts.length ? `if ${parts.join(' and ')}` : 'on a condition' })
  }
  for (const x of e.startConditions?.extra ?? []) out.push({ ages: x.ages, when: conditionText(x.when, areaName) })
  if (e.startAreaAges) out.push({ ages: e.startAreaAges.ages, when: START_AREA_WHEN[e.startAreaAges.when] })
  return out
}

/** "only if Italians (c44) not in play": a limit on every age, or null. */
export function onlyIfText(e: EmpireSide, areaName: AreaName = ceAreaName): string | null {
  return e.startConditions?.onlyIf ? `only ${conditionText(e.startConditions.onlyIf, areaName)}` : null
}

/** The extra ages a condition can add, beyond the unconditional ones. */
export function extraAges(e: EmpireSide): number[] {
  return [...new Set(conditionalStarts(e).flatMap((c) => c.ages))].filter((a) => !e.ages.includes(a)).sort((a, b) => a - b)
}

/** The badge's hover: every start age and condition, one per line. */
export function startAgesTitle(e: EmpireSide, areaName: AreaName = ceAreaName): string {
  const lines = [`Starts in age${e.ages.length === 1 ? '' : 's'} ${agesText(e.ages)}${onlyIfText(e, areaName) ? `, ${onlyIfText(e, areaName)}` : ''}.`]
  for (const c of conditionalStarts(e, areaName)) lines.push(`Also age${c.ages.length === 1 ? '' : 's'} ${agesText(c.ages)} ${c.when}.`)
  return lines.join('\n')
}

const signed = (n: number) => (n > 0 ? `+${n}` : `${n}`)

/** The set-up number in words, with what the card prints beside it: "-1 level from the most advanced empire (+1 in age 1)", "…, or level with Goths (c20)". */
export function setupSentence(e: EmpireSide): string {
  const x = e.startExtras
  // Free State, Successor State.
  if (e.specials?.inherit?.setup) return 'the same as the empire it starts from'
  const byAge = Object.entries(x?.setupByAge ?? {}).filter(([, n]) => n !== e.setup)
  const beside = x?.beside ? `, or level with ${list(x.beside.map(empireName), 'or')}` : ''
  // Australians: one number for every age.
  if (byAge.length > 3) return `the most advanced empire’s age minus 7, in levels from that empire${beside}`
  const main = e.setup ? `${signed(e.setup)} level${Math.abs(e.setup) === 1 ? '' : 's'} from the most advanced empire` : 'level with the most advanced empire'
  return `${main}${byAge.length ? ` (${byAge.map(([age, n]) => `${signed(n)} in age ${age}`).join(', ')})` : ''}${beside}`
}

/** A start rule as the card prints it ("any steppe area"): toCard (data/cards/ce/index.ts) keeps it last in the special text. */
function printedStartRule(e: EmpireSide): string {
  return /Starts: (.*?)\.+$/.exec(e.specialText ?? '')?.[1] ?? ''
}

/** The start areas in words, with the choice between them and the areas of other empires; for a card with a start rule, the rule as printed. */
export function startAreasText(e: EmpireSide, areaName: AreaName = ceAreaName): string {
  if (!e.starts.length) return printedStartRule(e)
  const x = e.startExtras
  const plus = x?.plus
  const leader = e.specials?.startWithLeader
  const own = list([...e.starts.map(areaName), ...(leader ? [`${leader.name}’s area`] : [])], x?.oneOf ? 'or' : 'and')
  if (!plus) return own
  const whose = list(plus.cards.map(empireName), 'or')
  const where = plus.around ? ` in or next to ${areaName(plus.around)}` : plus.nextTo ? ` next to ${areaName(plus.nextTo)}` : ''
  const areas = `${plus.disordered ? 'disordered ' : ''}${plus.how === 'one' ? 'area' : 'areas'} of ${whose}${where}`
  return `${own} ${plus.how === 'or' ? 'or all' : plus.how === 'all' ? 'and all' : 'and one'} ${areas}`
}

/** The starting money in words: "$15", "$0 +5/age", "$10 and half the money of …". */
export function startMoneyText(e: EmpireSide): string {
  const from = e.startExtras?.money
  return `$${e.money}${e.moneyPerAge ? ` ${signed(e.moneyPerAge)}/age` : ''}${from ? ` and ${from.share} the money of ${list(from.cards.map(empireName))}` : ''}`
}
