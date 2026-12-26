// The 7 Ages CE deck as engine cards: turns each printed card (./printed.ts)
// into a `Card` (types.ts). Everything the engine models is parsed out of
// the printed text; whatever it doesn't model yet (conditional ages,
// card-specific immediate glory, event effects) stays on the card as text
// (`specialText`, `event.text`) so the view still shows it and a later change
// can implement it without re-reading the cards. Specials are the exception:
// they come from a hand-written table (./specials.ts, `EmpireSide.specials`),
// in force from rules version 2; the text stays on the card too.
//
// Start areas are area ids derived from the printed area names
// (`areaIdOf`, e.g. 'Black Forest' → 'blackForest'). They only resolve on a
// map whose areas use those ids — the CE world map (data/maps/ce.ts), which
// a room picks with the `map` option — so the 'ce' set is not in the default
// deck, which plays on the sample map.

import { ARTEFACTS } from '../../artefacts.ts'
import { namedLeaderTypes } from '../../leaders.ts'
import type { ActionKind, Card, EmpireSide, EventSide, StartExtras, StartRule } from '../../../types.ts'
import { parseGlory } from '../notation.ts'
import { PRINTED_CARDS, type PrintedCard } from './printed.ts'
import { CE_SPECIALS } from './specials.ts'
import { CE_GLORY_BEFORE_V14 } from './gloryBeforeV14.ts'

export const CE_SET = 'ce'

/** CE card N has id 1000 + N, so the set can sit beside the sample cards (ids 1-99) in one registry. */
export const CE_ID_BASE = 1000

/** Printed region abbreviations → map region ids (the world map's regions use these ids). */
export const CE_REGIONS: Record<string, string> = {
  AFR: 'africa',
  AMR: 'americas',
  NTHAMR: 'northAmerica',
  STHAMR: 'southAmerica',
  ASIA: 'asia',
  NEASIA: 'neAsia',
  SEASIA: 'seAsia',
  CHN: 'china',
  EUR: 'europe',
  IND: 'india',
  ITA: 'italy',
  BRIT: 'britain',
  HISP: 'hispania',
  AUST: 'australasia',
  World: 'world',
}

const TIMING: Record<string, ActionKind | 'any' | 'harvest'> = {
  C: 'civilise',
  S: 'start',
  P: 'production',
  T: 'trade',
  M: 'manoeuvre',
  D: 'destiny',
  H: 'harvest',
  E: 'discard',
  B: 'any', // before actions (action marker placement)
  F: 'any', // free progress
  '∞': 'any',
}

/** Card spellings that differ from the map's area ids. */
const AREA_ALIASES: Record<string, string> = {
  eastMediterraneanSeaArea: 'easternMediterranean',
}

/** 'Black Forest' → 'blackForest', 'Rio Grande Do Sul' → 'rioGrandeDoSul'. */
export function areaIdOf(name: string): string {
  const words = name.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z ]/g, ' ').split(/\s+/).filter(Boolean)
  const id = words.map((w, i) => (i === 0 ? w.toLowerCase() : w[0].toUpperCase() + w.slice(1).toLowerCase())).join('')
  return AREA_ALIASES[id] ?? id
}

/** Named start areas: every 'Name (grid)' plus names joined to one by 'or', 'and', '&' or ','. Generic starts ('any steppe area') give none. */
export function parseStarts(printed: string): string[] {
  if (/^any\b/i.test(printed.trim())) return []
  const text = printed.replace(/and\/or/g, 'or').replace(/\s(?:and all|& all|or all|and one|& one|adjacent)\b.*$/, '')
  const out: string[] = []
  for (const m of text.matchAll(/([A-Z][A-Za-z .'’]*?(?:(?:,| or| and| &|\/) [A-Z][A-Za-z .'’]*?)*) \(([A-Z]\d)\)/g)) {
    for (const part of m[1].split(/,| or | and | & |\//)) {
      const name = part.trim()
      if (name && /^[A-Z]/.test(name) && !/^(The|All|Any|Up)$/.test(name)) out.push(areaIdOf(name))
    }
  }
  return [...new Set(out)]
}

/**
 * The bracketed start ages that depend on who holds the start areas (rules
 * version 10, `EmpireSide.startAreaAges`), by printed card number. The other
 * bracketed conditions (another card in play, an area vacant) aren't run yet.
 */
export const START_AREA_AGES: Record<number, NonNullable<EmpireSide['startAreaAges']>> = {
  50: { ages: [5], when: 'capitalOutsideNorthAmerica' }, // United States
  135: { ages: [5], when: 'neutralOrWeakCapital' }, // Brazil
  136: { ages: [5], when: 'neutralOrWeakCapital' }, // Argentina
  137: { ages: [5], when: 'neutralOrWeakCapital' }, // Mexico
  138: { ages: [5], when: 'neutralOrWeakCapital' }, // Canada
  139: { ages: [6], when: 'neutralOrWeakCapital' }, // Nigeria
  141: { ages: [6], when: 'neutralOrWeakCapital' }, // Indonesia
  142: { ages: [5], when: 'neutralOrWeakCapital' }, // Chile
  149: { ages: [6], when: 'weakCapital' }, // Israel
  151: { ages: [6], when: 'weakCapital' }, // India: all start areas
  152: { ages: [6], when: 'weakCapital' }, // Pakistan
  153: { ages: [6], when: 'weakCapital' }, // Saudi Arabia
}

/**
 * The printed "& N if <empire> in play" extra start ages, and "only if
 * <empire> not in play" limits, by printed card number (rules version 10,
 * `EmpireSide.startConditions`; RULES.md AMBIG-17). Start-area conditions
 * (United States, Brazil, India…) are `START_AREA_AGES` above.
 */
export const START_CONDITIONS: Record<number, NonNullable<EmpireSide['startConditions']>> = {
  4: { extra: [{ ages: [2], when: { notOnMap: [108, 100] } }] }, // Shang
  8: { extra: [{ ages: [2], when: { areas: { ids: ['cappadocia'], state: 'neutral' } } }] }, // Hittites
  12: { extra: [{ ages: [1], when: { onMap: [52] } }] }, // Romans
  13: { extra: [{ ages: [3], when: { notOnMap: [24, 105] } }] }, // Classical Persia
  15: { extra: [{ ages: [1], when: { onMap: [5] } }] }, // Macedonians
  18: { extra: [{ ages: [7], when: { notOnMap: [151] } }] }, // Marathas
  20: { extra: [{ ages: [3], when: { notOnMap: [124, 125] } }] }, // Goths
  21: { extra: [{ ages: [2], when: { onMap: [12] } }], onlyIf: { notOnMap: [32] } }, // Franks
  22: { extra: [{ ages: [6], when: { notOnMap: [96] } }] }, // Shogunate
  24: { extra: [{ ages: [2], when: { onMap: [12, 13] } }] }, // Umayyad
  31: { extra: [{ ages: [2], when: { areas: { ids: ['mali'], state: 'notNeutral' } } }] }, // Ghana, Mali
  32: { extra: [{ ages: [3], when: { onMap: [21] } }] }, // French
  33: { extra: [{ ages: [2], when: { onMap: [12] } }] }, // Germans
  34: { extra: [{ ages: [3], when: { onMap: [26] } }] }, // Russians
  37: { extra: [{ ages: [3], when: { heldBy: { area: 'england', cards: [23, 36, 30] } } }] }, // English
  38: { extra: [{ ages: [7], when: { notOnMap: [29] } }] }, // Manchu
  40: { extra: [{ ages: [3], when: { onMap: [35] } }] }, // Portuguese
  43: { onlyIf: { notOnMap: [44] } }, // Venetians
  47: { extra: [{ ages: [3], when: { notOnMap: [93] } }] }, // Ottomans
  52: { extra: [{ ages: [1], when: { areas: { ids: ['cisalpine'], state: 'vacant' } } }] }, // Etruscans
  55: { extra: [{ ages: [4], when: { notOnMap: [41] } }] }, // Jurchens
  56: { extra: [{ ages: [1], when: { onMap: [5] } }] }, // Syracusans
  57: { extra: [{ ages: [3], when: { notOnMap: [58] } }] }, // Olmec
  58: { extra: [{ ages: [2], when: { onMap: [57] } }] }, // Mayans
  59: { extra: [{ ages: [1], when: { lands: { region: 'europe', state: 'anyOccupied' } } }] }, // Cimmerians
  62: { extra: [{ ages: [2], when: { notOnMap: [5] } }] }, // Minoans
  70: { extra: [{ ages: [3], when: { onMap: [30] } }] }, // Norwegians
  89: { onlyIf: { notOnMap: [44] } }, // Papal States
  90: { extra: [{ ages: [2], when: { notOnMap: [6] } }] }, // Mitanni
  92: { extra: [{ ages: [1], when: { onMap: [9] } }] }, // Carthaginians
  93: { extra: [{ ages: [4], when: { notOnMap: [47] } }] }, // Seljuks
  96: { extra: [{ ages: [5], when: { notOnMap: [22] } }] }, // Modern Japan
  101: { extra: [{ ages: [3], when: { notOnMap: [102] } }] }, // Han
  102: { extra: [{ ages: [2], when: { notOnMap: [101] } }] }, // Tang
  103: { extra: [{ ages: [4], when: { notOnMap: [104] } }] }, // Song
  104: { extra: [{ ages: [3], when: { onMap: [41] } }] }, // Ming
  105: { extra: [{ ages: [2], when: { onMap: [24] } }] }, // Abbasid
  112: { extra: [{ ages: [1], when: { onMap: [5] } }] }, // Spartans
  116: { extra: [{ ages: [1], when: { areas: { ids: ['dacia', 'thracia'], state: 'vacant' } } }] }, // Thracians
  117: { extra: [{ ages: [1], when: { lands: { terrain: 'steppe', state: 'allVacant' } } }] }, // Scythians
  120: { extra: [{ ages: [2], when: { notOnMap: [13] } }] }, // Elamites
  122: { extra: [{ ages: [6], when: { notOnMap: [50] } }] }, // Iroquois
  123: { extra: [{ ages: [4], when: { notOnMap: [75] } }] }, // Pueblo
  124: { extra: [{ ages: [2], when: { onMap: [20] } }] }, // Ostrogoths
  125: { extra: [{ ages: [2], when: { onMap: [20] } }] }, // Visigoths
  126: { extra: [{ ages: [3], when: { onMap: [41] } }] }, // Timurids
  133: { extra: [{ ages: [6], when: { onMap: [47] } }] }, // Turkey
  134: { extra: [{ ages: [6], when: { onMap: [34] } }] }, // Soviet Union
  150: { extra: [{ ages: [1], when: { onMap: [108] } }] }, // Chu
  155: { onlyIf: { notOnMap: [44] } }, // Naples
  156: { onlyIf: { notOnMap: [35] } }, // Aragonese
  157: { onlyIf: { notOnMap: [35] } }, // Castile & Leon
  158: { extra: [{ ages: [1], when: { onMap: [8] } }] }, // Lydians
}

/**
 * Start rules for the cards whose printed start is a description, not named
 * areas (03.009), by printed card number. The readings are in RULES.md
 * (AMBIG-18).
 */
export const START_RULES: Record<number, StartRule> = {
  7: { pick: 'one', terrain: 'steppe' }, // Aryans: any steppe area
  19: { pick: 'one', terrain: 'steppe' }, // Steppe Nomads
  68: { pick: 'one', terrain: 'steppe' }, // Huns
  29: { pick: 'one', region: 'china' }, // Modern Chinese: any one area in China
  50: { pick: 'one', region: 'northAmerica' }, // United States: one North American area
  88: { pick: 'one', region: 'northAmerica', terrain: 'tundra' }, // Inuits
  98: { pick: 'one', neutral: true, coastal: true, nearShipBuilder: 3 }, // Pirate State
  99: { pick: 'one', leaderless: true, disordered: true, heldFromAnotherContinent: true }, // Free State
  144: { pick: 'one', coastal: true, adjacentTo: 'easternMediterranean' }, // Sea People
  146: { pick: 'one', leaderless: true, coastal: true, adjacentTo: 'easternMediterranean' }, // Crusaders
  151: { pick: 'upToTwoAdjacent', leaderless: true, notCapital: true }, // India
  162: { pick: 'disorderedOfLeaderlessEmpire' }, // Successor State
}

/**
 * What else the cards print about their start, by printed card number (rules
 * version 61, RULES.md AMBIG-200): another set-up number in some age, "or
 * beside" another empire, money taken from other empires, start areas joined
 * by "or", and areas of other empires.
 */
export const START_EXTRAS: Record<number, StartExtras> = {
  1: { setupByAge: { 1: 1 } }, // Egyptians: -1 (age 1 +1)
  21: { oneOf: true }, // Franks
  27: { oneOf: true }, // Srivijayans
  32: { plus: { cards: [21], how: 'or', around: 'normandy' } }, // French
  33: { plus: { cards: [21], how: 'or', around: 'germany' } }, // Germans
  34: { oneOf: true }, // Russians
  35: { oneOf: true }, // Spanish
  47: { setupByAge: { 6: -3 } }, // Ottomans
  54: { beside: [12, 5, 15], money: { cards: [5, 15, 12], share: 'half' }, plus: { cards: [5, 15, 12], how: 'all', nextTo: 'easternMediterranean' } }, // Byzantines
  69: { beside: [24] }, // Fatimids
  70: { beside: [30] }, // Norwegians
  73: { oneOf: true }, // Polynesians
  76: { oneOf: true }, // Hopewell
  78: { setupByAge: { 1: -6, 2: -5, 3: -4, 4: -3, 5: -2, 6: -1, 7: 0 } }, // Australians: the most advanced empire's age - 7
  91: { beside: [34, 26, 134] }, // Ukrainians
  101: { oneOf: true }, // Han
  102: { oneOf: true }, // Tang
  103: { oneOf: true }, // Song
  105: { plus: { cards: [24], how: 'one', nextTo: 'parthia' } }, // Abbasid
  114: { oneOf: true }, // Numidians
  116: { oneOf: true }, // Thracians
  121: { beside: [2] }, // Akkadians
  124: { beside: [20], plus: { cards: [20], how: 'one', nextTo: 'alps' } }, // Ostrogoths
  125: { beside: [20] }, // Visigoths
  127: { beside: [41] }, // Golden Horde
  134: { money: { cards: [34], share: 'all' }, plus: { cards: [34], how: 'all', disordered: true } }, // Soviet Union
}

/** Named leaders a card has only while another isn't on the map: Alaric for the Goths, while the Visigoths (c125) aren't. */
const NAMED_UNLESS: Record<number, Record<string, number[]>> = { 20: { Alaric: [125] } }

function ageNumbers(text: string): number[] {
  const out = new Set<number>()
  for (const m of text.matchAll(/(\d)\s*~\s*(\d)|(\d)/g)) {
    if (m[1]) for (let a = Number(m[1]); a <= Number(m[2]); a++) out.add(a)
    else out.add(Number(m[3]))
  }
  return [...out].sort()
}

/** Unconditional ages: the part before any bracket ('any' = 1-7). */
export function parseAges(text: string): number[] {
  const head = text.split('(')[0]
  if (/any/i.test(head)) return [1, 2, 3, 4, 5, 6, 7]
  return ageNumbers(head)
}

function leadingInt(text: string): number | null {
  const m = /^\s*([+-]?\d+)/.exec(text.replace('–', '-'))
  return m ? Number(m[1]) : null
}

export function parseMoney(text: string): { money: number; moneyPerAge?: number } {
  let m = /^(\d+)\s*x\s*age/.exec(text)
  if (m) return { money: 0, moneyPerAge: Number(m[1]) }
  m = /^(\d+)\s*([+-])\s*age/.exec(text)
  if (m) return { money: Number(m[1]), moneyPerAge: m[2] === '+' ? 1 : -1 }
  return { money: leadingInt(text) ?? 0 }
}

/** '+0 (+1 in ages 4, 5)', '-1 (+1 ages 4~6, +2 age 7)', '+2 (+0 from age 5 onwards)'. */
export function parseTrade(text: string): { trade: number; tradeByAge?: Record<number, number> } {
  const trade = leadingInt(text) ?? 0
  const bracket = /\((.*)\)/.exec(text)?.[1]
  if (!bracket) return { trade }
  const byAge: Record<number, number> = {}
  for (const seg of bracket.split(/,\s*(?=[+-]\d)/)) {
    const value = leadingInt(seg)
    if (value === null) continue
    const rest = seg.replace(/^\s*[+-]?\d+/, '')
    const ages = /onwards/.test(rest) ? ageNumbers(rest).flatMap((a) => Array.from({ length: 8 - a }, (_, i) => a + i)) : ageNumbers(rest)
    for (const a of ages) byAge[a] = value
  }
  return Object.keys(byAge).length ? { trade, tradeByAge: byAge } : { trade }
}

export function parseLeaders(text: string): { leaders: number; namedLeaders?: EmpireSide['namedLeaders'] } {
  const leaders = leadingInt(text) ?? 0
  const named: NonNullable<EmpireSide['namedLeaders']> = []
  // "Orpheus, Spartacus~2": a name without an age has the next one's; "Theodoric~2 or 3": both ages.
  const waiting: string[] = []
  const clean = (/\((.*)\)/.exec(text.replace(/\s*\(c\d+\)/g, ''))?.[1] ?? '').replace(/^([^,~()]+), ([^,~()]+~\d)$/, '$1~, $2')
  for (const m of clean.matchAll(/([^,~()]+?)\s*~\s*(\d(?: or \d)*|all|(?=,))/g)) {
    const name = m[1].replace(/^\s*(?:and|or)\s+/, '').trim()
    if (!m[2]) {
      waiting.push(name)
      continue
    }
    const ages = m[2] === 'all' ? [1, 2, 3, 4, 5, 6, 7] : m[2].split(' or ').map(Number)
    for (const who of [...waiting.splice(0), name]) for (const age of ages) named.push({ age, name: who, types: namedLeaderTypes(who), ...(who !== name || (m[2] !== 'all' && age !== ages[0]) ? { late: true as const } : {}) })
  }
  return named.length ? { leaders, namedLeaders: named } : { leaders }
}

function namedUnless(no: number, x: ReturnType<typeof parseLeaders>): ReturnType<typeof parseLeaders> {
  const unless = NAMED_UNLESS[no]
  return unless && x.namedLeaders ? { ...x, namedLeaders: x.namedLeaders.map((l) => (unless[l.name] ? { ...l, unlessOnMap: unless[l.name] } : l)) } : x
}

/** The printed glory tokens in card notation (./notation.ts). */
export function gloryNotation(text: string): string {
  return text
    .split(/\s+/)
    .filter(Boolean)
    .map((raw) => {
      const token = raw.replace(/\?$/, '')
      let m = /^([A-Za-z]+):(land|sea|all)([123])$/.exec(token)
      if (m && CE_REGIONS[m[1]]) return `area:${CE_REGIONS[m[1]]}:${m[2]}${m[3]}`
      m = /^notEurope([123])$/.exec(token)
      if (m) return `nonEuropean${m[1]}`
      m = /^religion:([a-z]+)([123])$/.exec(token)
      if (m) return token
      m = /^(cities|ships|land|cavalry|money|progress|artefacts) ?([123])$/.exec(token)
      if (m) return `${m[1]}${m[2]}`
      if (token === 'homeland' || token.startsWith('res:')) return token
      return null
    })
    .filter((t): t is string => t !== null)
    .join(' ')
}

const ARTEFACT_ALIASES: Record<string, string> = {
  indrevolution: 'industrialRevolution',
  univsuffrage: 'universalSuffrage',
  concownership: 'concentratedOwnership',
  pharos: 'pharos',
  colossus: 'colossus',
  environment: 'environmentalSustainability',
  defenderofthefaith: 'defenderOfFaith',
}

function squash(s: string): string {
  return s.toLowerCase().replace(/[^a-z]/g, '')
}

const ARTEFACT_BY_NAME = new Map<string, string>(ARTEFACTS.map((a) => [squash(a.name), a.id]))

export function artefactIdOf(printed: string): string {
  const key = squash(printed.replace(/[*†]/g, ''))
  const id = ARTEFACT_ALIASES[key] ?? ARTEFACT_BY_NAME.get(key) ?? [...ARTEFACT_BY_NAME].find(([name]) => name.startsWith(key) || key.startsWith(name))?.[1]
  if (!id) throw new Error(`Card artefact "${printed}" matches no artefact in data/artefacts.ts.`)
  return id
}

/**
 * The CE immediate-glory boxes (13.001) in the engine's notation. "N/trade
 * won" always scored; the rest score from rules version 8
 * (`GameData.moreSpecials`, engine/query.ts `immediateGlory`), where each
 * kind is counted at its rule point (conflict.ts, trade.ts, upkeep.ts).
 */
const IMMEDIATE: Record<string, string> = {
  '1 per land liberated from a more advanced empire': '!liberateLandAdvanced1',
  '3 each time you liberate the last area from another player’s empire': '!liberateLastArea3',
  '1 per land conflict won against another player': '!landConflictWon1',
  '1/land conflict won against another player': '!landConflictWon1',
  '1/conflict won in a sea or ocean area': '!seaConflictWon1',
  '1 per trade you win with a more advanced empire': '!winTradeAdvanced1',
  '1 per progress gained during trade': '!tradeProgress1',
  'Value of each city liberated from another player, doubled if that liberation forces its empire into a lower age': '!liberateCityValue1',
  '1/land & 1/city liberated from a more advanced empire of another player, +2/adjacent empire that another player discards': '!liberateLandAdvancedOther1 !liberateCityAdvancedOther1 !adjacentDiscard2',
  '2 per leader you assassinate': '!assassinate2',
}

function immediateNotation(text: string | undefined): string {
  const m = text && /^(\d)\/trade won$/.exec(text)
  if (m) return `!winTrade${m[1]}`
  return (text && IMMEDIATE[text]) || ''
}

export function toCard(p: PrintedCard): Card {
  const ages = parseAges(p.ages)
  const { glory, immediate } = parseGlory(`${gloryNotation(p.glory)} ${immediateNotation(p.immediate)}`)
  const prohibits = (p.prohibits ?? []).map((x) => x.replace(/\?$/, ''))
  const barbarianUntil = prohibits.map((x) => /^cities<(\d)$/.exec(x)?.[1]).find(Boolean)
  // The 'no cities' icon makes the empire Barbarian (13.009) before age N. Read as N ≤ 1 (the icon with no
  // age on it: c7 Aryans, c59 Cimmerians, c94 Early Finns, c106 Medes, c116 Thracians), it is Barbarian in
  // every age (`barbarianThroughout`) — from rules version 3; earlier games played them as never Barbarian.
  const throughout = Boolean(barbarianUntil && Number(barbarianUntil) <= 1)
  const barbarianAges = barbarianUntil && !throughout ? Array.from({ length: Number(barbarianUntil) - 1 }, (_, i) => i + 1) : []
  const notes = [
    p.ages.includes('(') ? `Ages: ${p.ages}.` : '',
    !/^[+-]?\d+$/.test(p.setup.trim()) ? `Set-up: ${p.setup}.` : '',
    p.special && p.special !== 'None' ? p.special : '',
    p.immediate && !immediateNotation(p.immediate) ? `Immediate glory: ${p.immediate}.` : '',
    parseStarts(p.starts).length ? '' : `Starts: ${p.starts}.`,
  ].filter(Boolean)
  const empire: EmpireSide = {
    name: p.name,
    ages,
    gold: ages.includes(1) || undefined,
    setup: leadingInt(p.setup) ?? 0,
    starts: parseStarts(p.starts),
    ...(START_RULES[p.no] ? { startRule: START_RULES[p.no] } : {}),
    ...(START_AREA_AGES[p.no] ? { startAreaAges: START_AREA_AGES[p.no] } : {}),
    ...(START_CONDITIONS[p.no] ? { startConditions: START_CONDITIONS[p.no] } : {}),
    ...(START_EXTRAS[p.no] ? { startExtras: START_EXTRAS[p.no] } : {}),
    ...parseMoney(p.money),
    ...parseTrade(p.trade),
    ...namedUnless(p.no, parseLeaders(p.leaders)),
    glory,
    ...(CE_GLORY_BEFORE_V14[p.no] ? { gloryBeforeV14: parseGlory(gloryNotation(CE_GLORY_BEFORE_V14[p.no])).glory } : {}),
    ...(immediate.length ? { immediateGlory: immediate } : {}),
    ...(barbarianAges.length ? { barbarianAges } : {}),
    ...(throughout ? { barbarianThroughout: true } : {}),
    ...(prohibits.includes('cavalry') ? { noCavalry: true } : {}),
    ...(prohibits.includes('ships') ? { noShips: true } : {}),
    ...(notes.length ? { specialText: notes.join(' ') } : {}),
    ...(CE_SPECIALS[p.no] ? { specials: CE_SPECIALS[p.no] } : {}),
  }
  if (!empire.gold) delete empire.gold
  const event: EventSide = {
    name: p.event.name,
    timing: [...new Set([...p.event.when].map((ch) => TIMING[ch]).filter(Boolean))],
    text: p.event.text,
  }
  return { id: CE_ID_BASE + p.no, value: p.value, empire, artefact: artefactIdOf(p.artefact.name), event, set: CE_SET }
}

export const CE_CARDS: Card[] = PRINTED_CARDS.map(toCard)
