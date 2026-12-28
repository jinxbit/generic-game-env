// What each move of a finished game did to the glory: for every empire and
// category, its place and glory at the start and end of each turn, and every
// change between, with what brought it about (the page: ui/GloryScreen.tsx).
//
// The glory is the Harvest's own scoring asked of the board after each move
// ("what would a Harvest pay now"), so it is right by definition. What brought
// a change about is found in three steps, each less certain than the one before:
// the move after which the glory differs, which is certain; what that move did
// to the empires it moved (land taken, a city built), read off the two boards;
// and the line of the chronicle that tells it, sought among that move's own
// lines. Where no line of the move names what changed, the cause is a guess
// (`sure: false`) and the page says so.
//
// It runs in the browser: the game is replayed there anyway, to watch it.
import {
  ambitionContest, ambitionExtras, ambitionOf, ambitionStanding, areasOf, cardById, contextFor, countsAsArea, extraAmbitionOf, gloryCategoriesOf, harvestWhat, inRegion, ix, readingContext, religionsOf, resourceCounts,
  siteReligions, sorted, startAge, unitType, type AreaId, type ChronicleEvent, type Empire, type EmpireId, type GameAction, type GameData, type GameState, type GloryCategory, type HarvestLine,
} from '@game-platform/seven-ages/glory'

type Ctx = ReturnType<typeof readingContext>

/** An empire in one category, as a Harvest now would score it. */
export interface Standing {
  /** The category in words ("Most cities"), and what it is: a category of the card, or something its religion brings beside. */
  label: string
  cat?: GloryCategory
  glory: number
  /** The most it could pay (0 where that says nothing). */
  most: number
  /** Its place, from 1; 0 without one. */
  place: number
  value: number
  /** Every empire with a value above 0, the best first; null where nobody is ranked (a homeland, grain, holy sites). */
  rows: { id: EmpireId; value: number; place: number }[] | null
}
/** By the Harvest's own name of the category (its lines' `what`). */
export type Standings = Record<string, Standing>

/** Whose number in the category moved, from what to what, and what the board shows for it ("lost Assyria"). */
export interface Shift {
  id: EmpireId
  from: number
  to: number
  how: string
}

export interface Cause {
  /** The empire whose action was under way, and which; null between actions. */
  actor: EmpireId | null
  action: string | null
  /** An event card played in that very move, and by whom. */
  card?: { name: string; player: string }
  /** The line of the chronicle that tells it. */
  text?: string
  /** What the boards say where no empire's number moved: a tie decided anew, more or fewer followers, a card on the Harvest. */
  why?: string
  /** The boards or the move's own lines say what did it; otherwise only when it happened is known, and the rest is a guess. */
  sure: boolean
  /** It happened as the turn began: after the last Harvest was scored, before any action. */
  atStart: boolean
}

export interface GloryChange {
  turn: number
  empire: EmpireId
  /** The category (a key of Standings). */
  what: string
  from: number
  to: number
  shifts: Shift[]
  /** What the category pays at most changed: a wonder, an Artist. */
  pays?: [from: number, to: number]
  cause: Cause
}

/** A line of the chronicle, with the turn and the action it belongs to. */
export interface Told {
  turn: number
  actor: EmpireId | null
  kind: string
  text: string
  empires: EmpireId[]
  areas: AreaId[]
  /** An event card: who played it and on what (an empire, an area, a player); its later lines have those of the card. */
  player?: string
  by?: string
  target?: string | null
}

/** A move somebody made, with the position it was made in: enough to ask the AI why. */
export interface Asked {
  /** Its place in the log. */
  at: number
  player: string
  state: GameState
  action: GameAction
}

/** An action chosen for an empire that never came to be, and what became of it. */
export interface Idle {
  /** Null where none was chosen. */
  action: string | null
  fate: 'heresy' | 'passed' | 'fell' | 'none'
  why: string
}

export interface TurnOf {
  turn: number
  /** The board as the turn began and just before its Harvest (or as far as the game goes). */
  start: GameData
  end: GameData
  startGlory: Record<EmpireId, Standings>
  endGlory: Record<EmpireId, Standings>
  /** What the Harvest paid each empire, cards that change a Harvest included; absent until it is scored. */
  harvest?: { lines: HarvestLine[]; paid: Record<EmpireId, number> }
  /** By player: the empires on the cards in hand that could have been started, as the turn's actions were chosen. */
  hands: Record<string, { name: string; glory: string[] }[]>
  /** By player: where they chose the actions of their empires. */
  chose: Record<string, Asked>
  /** By empire: the moves that carried its actions out. */
  moves: Record<EmpireId, Asked[]>
  /** The empires that were there and did nothing, and why. */
  idle: Record<EmpireId, Idle>
  /** Levels won and lost, in order, with the log's own reason. */
  levels: { id: EmpireId; by: number; why: string }[]
}

export interface GloryStory {
  empires: { id: EmpireId; name: string; /** As the game has it, for a link to its board. */ full: string; player: string; started: number; total: number }[]
  turns: TurnOf[]
  changes: GloryChange[]
  told: Told[]
}

const round1 = (n: number) => Math.round(n * 10) / 10

function standingsOf(ctx: Ctx, e: Empire): Standings {
  const out: Standings = {}
  const religion = e.cardArtefacts.find((id) => /^(judaism|pantheism|hinduism|buddhism|christianity|islam)$/.test(id))
  for (const cat of gloryCategoriesOf(ctx, e)) {
    const ranked = cat.kind !== 'homeland' && cat.kind !== 'resource'
    const { line, rows } = ambitionContest(ctx, e, cat)
    out[harvestWhat(e, cat)] = {
      label: ambitionOf(cat, ctx.g.map, religion as Parameters<typeof ambitionOf>[2]).label,
      cat,
      glory: line?.glory ?? 0,
      most: cat.kind === 'homeland' ? 1 : cat.kind === 'resource' ? ambitionStanding(ctx, e, cat).most : line?.places ?? cat.n ?? 1,
      place: line?.rank ?? 0,
      value: round1(line?.value ?? 0),
      rows: ranked ? rowsOf(rows) : null,
    }
  }
  for (const x of ambitionExtras(ctx, e)) out[x.what] = { label: extraAmbitionOf(x).label, glory: x.glory, most: x.most ?? 0, place: x.rank ?? 0, value: round1(x.value ?? 0), rows: x.what.startsWith('temples') ? rowsOf(x.rows) : null }
  return out
}

const rowsOf = (rows: { empireId: EmpireId; value: number; rank?: number }[]) => rows.filter((r) => r.value > 0).map((r) => ({ id: r.empireId, value: round1(r.value), place: r.rank ?? 0 }))

/** Every empire's standings, on a position nothing is changed through, so what the empires share is worked out once. */
function gloryNow(state: GameState): Record<EmpireId, Standings> {
  const ctx = sorted(readingContext(state))
  return Object.fromEntries(Object.values(ctx.g.empires).map((e) => [e.id, standingsOf(ctx, e)]))
}

/** All of a board that its glory hangs on. */
const stampOf = (g: GameData): string => JSON.stringify([g.turn, g.units, g.areas, g.leaders, g.goldenAge, g.gloryMods, g.climateCollapsed, g.holyWars, g.firstPlayer, Object.values(g.empires).map((e) => [e.id, e.money, e.level, e.cardArtefacts, e.capital, e.homeland, e.renouncedReligions, e.heimat, e.holyWarOnCard])])

/** The standings a Harvest scored that shares its move with what came before and after it: of the boards on either side, the one that says what it paid. */
function scoredAt(before: Record<EmpireId, Standings>, after: Record<EmpireId, Standings>, lines: HarvestLine[], paid: Record<EmpireId, number>): Record<EmpireId, Standings> {
  const of = (id: EmpireId): Standings => {
    const [a, b] = [before[id] ?? {}, after[id] ?? {}]
    const at = (what: string) => {
      const got = lines.filter((l) => l.empireId === id && l.what === what).reduce((n, l) => n + l.glory, 0)
      // Where a card made the Harvest pay otherwise, neither does: the later board has the action in it.
      return (b[what]?.glory ?? 0) !== got && (a[what]?.glory ?? 0) === got ? a[what] : b[what]
    }
    return Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])].map((what) => [what, at(what)] as const).filter((x): x is [string, Standing] => x[1] !== undefined))
  }
  return Object.fromEntries(Object.keys(paid).filter((id) => before[id] || after[id]).map((id) => [id, of(id)]))
}

export const totalOf = (s: Standings | undefined): number => Object.values(s ?? {}).reduce((n, x) => n + x.glory, 0)

/** "Syria, Egypt and 3 more". */
const list = (names: string[]) => (names.length > 3 ? `${names.slice(0, 2).join(', ')} and ${names.length - 2} more` : names.join(', '))

/** What two boards show for an empire's number in a category: the areas it took, lost, or that fell into disorder, the cities, temples and artefacts. */
function boardShift(a: Ctx, b: Ctx, id: EmpireId, what: string, cat: GloryCategory | undefined): { how: string; areas: AreaId[] } {
  const [p, n] = [a.g.empires[id], b.g.empires[id]]
  if (!p) return { how: 'new on the map', areas: n?.capital ? [n.capital] : [] }
  if (!n) return { how: 'gone from the map', areas: areasOf(a, id) }
  const m = ix(b)
  const name = (x: AreaId) => m.area.get(x)?.name ?? x
  const [had, has] = [new Set(areasOf(a, id)), new Set(areasOf(b, id))]
  const all = [...new Set([...had, ...has])]
  const kind = cat?.kind ?? (what.startsWith('temples') ? 'temples' : what.startsWith('religious sites') ? 'sites' : '')
  const faith = what.split(' ').at(-1)
  const counts = (x: AreaId): boolean => {
    const area = m.area.get(x)!
    switch (kind) {
      case 'areas': return inRegion(m, x, cat!.region ?? 'world') && (cat!.areaKind === 'land' ? area.kind === 'land' : cat!.areaKind === 'sea' ? area.kind !== 'land' : true) && (countsAsArea(a, p, x) || countsAsArea(b, n, x))
      case 'nonEuropean': return !m.map.europe || !inRegion(m, x, m.map.europe)
      case 'religion': return true
      case 'homeland': return x === p.homeland || x === n.homeland
      case 'resource': return resourceCounts(a, p, cat!.resource!, x) || resourceCounts(b, n, cat!.resource!, x)
      case 'cities': return a.g.areas[x].city > 0 || b.g.areas[x].city > 0
      case 'temples': return a.g.areas[x].temple?.religion === faith || b.g.areas[x].temple?.religion === faith
      case 'sites': return siteReligions(area).some((r) => r === faith) || a.g.areas[x].greatTemple === faith || b.g.areas[x].greatTemple === faith
      default: return false
    }
  }
  const mine = all.filter(counts)
  const both = mine.filter((x) => had.has(x) && has.has(x))
  const parts: [string, AreaId[]][] = [
    ['took ', mine.filter((x) => !had.has(x))],
    ['lost ', mine.filter((x) => !has.has(x))],
    ['disorder in ', both.filter((x) => !a.g.areas[x].disordered && b.g.areas[x].disordered)],
    ['order again in ', both.filter((x) => a.g.areas[x].disordered && !b.g.areas[x].disordered)],
  ]
  if (kind === 'cities') {
    parts.push(['city built or grown in ', both.filter((x) => b.g.areas[x].city > a.g.areas[x].city)], ['city lost or smaller in ', both.filter((x) => b.g.areas[x].city < a.g.areas[x].city)])
  }
  if (kind === 'temples') {
    const holds = (c: Ctx, x: AreaId) => c.g.areas[x].temple?.religion === faith
    parts.push(['temple built in ', both.filter((x) => !holds(a, x) && holds(b, x))], ['temple lost in ', both.filter((x) => holds(a, x) && !holds(b, x))])
  }
  if (kind === 'artefacts') {
    const marked = (c: Ctx) => new Set(Object.keys(c.g.areas).flatMap((x) => c.g.areas[x].artefacts.filter((k) => k.empireId === id).map((k) => `${x} ${k.id}`)))
    const [before, after] = [marked(a), marked(b)]
    const where = (from: Set<string>, not: Set<string>) => [...from].filter((k) => !not.has(k)).map((k) => k.split(' ')[0])
    parts.push(['artefact in ', where(after, before)], ['artefact lost in ', where(before, after)])
  }
  const told = parts.filter(([, areas]) => areas.length)
  const areas = told.flatMap(([, x]) => x)
  // Units aren't named one by one, but where they went says which line tells of them.
  if (['landUnits', 'cavalry', 'ships'].includes(kind)) {
    const at = (c: Ctx, x: AreaId) => Object.values(c.g.units).filter((u) => u.empireId === id && u.area === x).length
    areas.push(...all.filter((x) => at(a, x) !== at(b, x)))
  }
  return { how: told.map(([word, x]) => word + list([...new Set(x)].map(name))).join('; '), areas }
}

/** Lines that carry something out, not what it did; or that tell of a whole turn. */
const NOT_A_CAUSE = new Set(['action', 'power', 'turn', 'harvest', 'gameOver', 'colour', 'leaderDeclined', 'movement', 'glory', 'income'])

/** The lines that tell of a category's own matter, before others of the same move. */
const TELLS: Record<string, string[]> = { cities: ['cityFounded', 'cityGrows', 'citiesGrow'], temples: ['temple'], religion: ['adopt'], artefacts: ['artefact', 'artefactLost', 'adopt'], money: ['income', 'built', 'eventMoney', 'trade'], progress: ['trade'] }

/** Why a place or its pay changed though nobody's number did; undefined where the boards don't say. */
function quietly(a: Ctx, b: Ctx, id: EmpireId, what: string, was: Standing | undefined, now: Standing | undefined, lines: Told[]): string | undefined {
  const name = (x: EmpireId) => (b.g.empires[x] ?? a.g.empires[x]).name.replace(/ \((Hsia|Chou)\)$/, '')
  if (what.startsWith('temples')) {
    const faith = what.split(' ').at(-1)!
    const faithful = (c: Ctx) => new Set(Object.values(c.g.empires).filter((e) => e.cardArtefacts.includes(faith) && !e.renouncedReligions.some((r) => r === faith)).map((e) => e.id))
    const [before, after] = [faithful(a), faithful(b)]
    const [joined, left] = [[...after].filter((x) => !before.has(x)), [...before].filter((x) => !after.has(x))]
    if (joined.length || left.length) return `temples pay by the number of followers: ${[joined.length ? `the ${list(joined.map(name))} joined` : '', left.length ? `the ${list(left.map(name))} left` : ''].filter(Boolean).join(', ')}`
  }
  if (JSON.stringify(a.g.gloryMods ?? null) !== JSON.stringify(b.g.gloryMods ?? null) || (a.g.gloryMods && a.g.turn !== b.g.turn)) {
    if (was && now && was.most !== now.most) return now.most > was.most ? 'a card: every ranked category pays one more place this Harvest' : 'the card on the last Harvest is over'
  }
  const tied = (now?.rows ?? []).filter((r) => r.id !== id && r.value === now!.value).map((r) => r.id)
  if (tied.length) {
    const level = `level with the ${list(tied.map(name))}`
    if (a.g.firstPlayer !== b.g.firstPlayer) return `${level}: the turn order decides, and it changed`
    // Philosophers part level empires first: one that came or went decides the tie anew.
    const leader = lines.find((x) => /^leader(Lost|Rises|Defects)$/.test(x.kind) && /Philosopher/.test(x.text) && x.empires.some((e) => e === id || tied.includes(e)))
    if (leader) return `${level}, where Philosophers decide: ${leader.text.replace(/\.$/, '')}`
    return undefined
  }
  return undefined
}

const cardOf = (told: Told[]): Cause['card'] | undefined => {
  const played = told.find((x) => x.kind === 'event' && x.player && x.target !== undefined)
  const name = played && /^\S+ played (.+?)(?: on .*)?\.$/.exec(played.text)?.[1]
  return name ? { name, player: played.player! } : undefined
}

/** Which of a move's lines tells of a change to these empires in these areas. */
function causeOf(lines: Told[], who: Set<EmpireId>, areas: AreaId[], what: string, kind: string): { line?: Told; sure: boolean } {
  // What it raises is told by lines left out elsewhere: money by its income, land by a march into empty land.
  const useful = lines.filter((x) => !NOT_A_CAUSE.has(x.kind) || (x.kind === 'income' && what === 'money') || (x.kind === 'movement' && areas.length))
  const scored = useful.map((line) => ({ line, names: line.empires.some((e) => who.has(e)), there: line.areas.some((x) => areas.includes(x)) }))
  const best = scored.map((x) => ({ ...x, score: Number(x.names) * 2 + Number(x.there) * 2 + Number(TELLS[kind]?.includes(x.line.kind) || x.line.kind === 'battle') - Number(x.line.kind === 'movement' || x.line.kind === 'leaderLost') - Number(x.line.kind === 'event' && !x.names) })).sort((x, y) => y.score - x.score)[0]
  if (!best || (!best.names && !best.there)) return { line: undefined, sure: false }
  return { line: best.line, sure: best.names && (best.there || !areas.length) }
}

/** A replayed game, move by move; `states` begins with the position before the first move. `rest` gives the page a breath, with how far it is. */
export async function gloryStory(states: GameState[], rest?: (done: number) => Promise<void>): Promise<GloryStory> {
  const told: Told[] = []
  const changes: GloryChange[] = []
  const turns: TurnOf[] = []
  const names = Object.fromEntries(states[0].players.map((p) => [p.id, p.displayName]))
  const empires = new Map<EmpireId, GloryStory['empires'][number]>()
  /** The turn under way: the next one from the moment a Harvest is scored. */
  let turn = 1
  let actor: EmpireId | null = null
  let action: string | null = null
  let stamp = ''
  let glory: Record<EmpireId, Standings> = {}
  let known = states[0]
  let open: TurnOf | null = null
  /** Who put a Heresy on an empire's card, by that empire. */
  const heresies = new Map<EmpireId, { by: EmpireId | null; turn: number }>()
  /** The Harvest just scored: what it leads to, before anyone acts, belongs to the next turn. */
  let fresh = false
  const close = (state: GameState, scored = glory) => {
    if (!open) return
    idlers(open, state.game, told)
    open.end = state.game
    open.endGlory = scored
    turns.push(open)
    open = null
  }
  for (let i = 1; i < states.length; i++) {
    const [before, state] = [states[i - 1], states[i]]
    const [p, g] = [before.game, state.game]
    if (rest && i % 25 === 0) await rest(i / states.length)
    if (!g.turn) continue
    const lines: Told[] = []
    let own = false
    let last: Told | undefined
    const news = g.chronicle.slice(p.chronicle.length)
    const harvest = news.find((x) => x.kind === 'harvest')
    for (const x of news) {
      // A turn's lines after its Harvest (a new age, the game's end) stay with it; only the board goes on to the next.
      if (x.kind === 'action' || x.kind === 'empireRises') [actor, action, own] = [x.empires?.[0] ?? null, x.kind === 'action' ? String(x.data?.action ?? '') : 'start', true]
      // A Heresy makes a vote of the action before it is told.
      if (x.kind === 'heresy') [actor, action, own] = [x.empires?.[0] ?? null, 'vote', true]
      if (x.kind === 'artefact' && x.data?.artefact === 'heresy' && x.empires?.[0]) heresies.set(x.empires[0], { by: actor, turn: x.turn })
      const line = lineOf(x, actor, last, names)
      if (line.kind === 'event') last = line
      lines.push(line)
    }
    const entry = (state.actionHistory.length > before.actionHistory.length ? state.actionHistory.at(-1)?.action : undefined) as unknown as GameAction | undefined
    const levels = levelsOf(p, g)
    unsaid(before, state, entry, actor, action, levels, lines, turn)
    if (open && entry) {
      const asked: Asked = { at: i - 1, player: entry.playerId, state: before, action: entry }
      if (entry.type === 'PLACE_MARKERS') open.chose[entry.playerId] = asked
      else if (actor && !ROUTINE.has(entry.type) && g.empires[actor]?.owner === entry.playerId) (open.moves[actor] ??= []).push(asked)
      stopped(open, p, g, heresies, lines, names)
    }
    // Back at the table with no action begun: what is played there belongs to nobody's action.
    const idle = !own && p.step.kind === 'flip' && states[i - 2]?.game.step.kind !== 'flip'
    if (idle && !lines.some((x) => x.kind === 'action')) [actor, action] = [null, null]
    if (idle) for (const x of lines) x.actor = null
    told.push(...lines)
    for (const e of Object.values(g.empires)) if (!empires.has(e.id)) empires.set(e.id, { id: e.id, name: e.name.replace(/ \((Hsia|Chou)\)$/, ''), full: e.name, player: e.owner, started: e.startedTurn, total: 0 })
    if (g.step.kind === 'setup' && !open && !turns.length) continue

    if (harvest) {
      const scored = (harvest.data?.lines ?? []) as HarvestLine[]
      const paid: Record<EmpireId, number> = Object.fromEntries((harvest.empires ?? []).map((id) => [id, 0]))
      for (const l of scored) paid[l.empireId] = (paid[l.empireId] ?? 0) + l.glory
      // With nobody to ask in between, the last action, the free progress and the Harvest are one move: what came before the Harvest is still this turn's.
      if (Object.keys(glory).length && g.lastEvents.findIndex((x) => x.startsWith('Harvest of turn')) > 0) {
        const after = gloryNow(state)
        const at = scoredAt(glory, after, scored, paid)
        changes.push(...changesOf(known, state, glory, at, turn, lines.slice(0, news.indexOf(harvest)), { actor, action, atStart: false }))
        close(state, at)
        if (state.status !== 'completed') changes.push(...changesOf(known, state, at, after, harvest.turn + 1, lines.slice(news.indexOf(harvest)), { actor: null, action: null, atStart: true }))
        glory = after
        known = state
        stamp = stampOf(g)
      } else close(before)
      turns.at(-1)?.levels.push(...levels.filter((x) => x.beforeHarvest))
      if (turns.length) turns[turns.length - 1].harvest = { lines: scored, paid }
      for (const [id, n] of Object.entries(paid)) if (empires.has(id)) empires.get(id)!.total += n
      turn = harvest.turn + 1
      fresh = true
    }
    if (state.status === 'completed') break
    if (fresh && g.turn === turn && lines.some((x) => x.kind === 'action' || x.kind === 'empireRises')) fresh = false
    // Asking the Harvest takes a while: only of a board that has changed.
    const now = stampOf(g)
    if (now !== stamp) {
      stamp = now
      const next = gloryNow(state)
      if (Object.keys(glory).length) changes.push(...changesOf(known, state, glory, next, turn, lines, { actor: fresh ? null : actor, action: fresh ? null : action, atStart: fresh }))
      glory = next
      known = state
    }
    if (!open) open = { turn, start: g, end: g, startGlory: glory, endGlory: glory, hands: {}, chose: {}, moves: {}, idle: {}, levels: [] }
    open.levels.push(...levels.filter((x) => !harvest || !x.beforeHarvest))
    if (g.step.kind === 'markers' && !Object.keys(open.hands).length) open.hands = handsOf(state)
  }
  const end = states[states.length - 1]
  if (open && end.status !== 'completed') close(end)
  return { empires: [...empires.values()], turns, changes, told }
}

function lineOf(x: ChronicleEvent, actor: EmpireId | null, last: Told | undefined, names: Record<string, string>): Told {
  const line: Told = { turn: x.turn, actor, kind: x.kind, text: x.text.replace(/ \((Hsia|Chou)\)/g, '').replace(/\b(faithful|temple) of ([a-z])/g, (_, word, c) => `${word} of ${c.toUpperCase()}`), empires: x.empires ?? [], areas: x.areas ?? [] }
  if (x.kind !== 'event') return line
  if (x.data?.cardId !== undefined) return { ...line, player: names[x.players?.[0] ?? ''] ?? '', by: x.players?.[0], target: (x.data.target as string | null | undefined) ?? null }
  // The card's own later lines ("Plague: …") name neither, but come in the same move.
  return last ? { ...line, target: last.target } : line
}

/** Moves that decide nothing worth telling. */
const ROUTINE = new Set(['PASS_WINDOW', 'FLIP', 'PASS_ACTION', 'END_MOVEMENT', 'END_ACTION', 'KEEP_LEADER', 'HERESY_PROPOSE', 'HERESY_VOTE', 'REDRAW'])

/** The levels a move won and lost, which only its own log tells with the reason: "Thracians fall back 3 levels to 2 (atoning for heresy)." */
function levelsOf(p: GameData, g: GameData): (TurnOf['levels'][number] & { beforeHarvest: boolean })[] {
  const scored = g.lastEvents.findIndex((x) => x.startsWith('Harvest of turn'))
  return g.lastEvents.flatMap((x, i) => {
    const [, name, way, n, why] = /^(.+) (advance|fall back) (\d+) levels? to \S+ \((.+)\)\.$/.exec(x) ?? []
    const e = name && (Object.values(g.empires).find((y) => y.name === name) ?? Object.values(p.empires).find((y) => y.name === name))
    return e ? [{ id: e.id, by: way === 'advance' ? Number(n) : -Number(n), why, beforeHarvest: i < scored }] : []
  })
}

const plain = (name: string) => name.replace(/ \((Hsia|Chou)\)$/, '')
const many = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`

/** What the chronicle leaves out of a move or says too little of: what a vote on a Heresy cost whom, a new empire's first units, the cards a Destiny drew, areas left empty. */
function unsaid(before: GameState, state: GameState, entry: GameAction | undefined, actor: EmpireId | null, action: string | null, levels: TurnOf['levels'], lines: Told[], turn: number): void {
  const [p, g] = [before.game, state.game]
  const add = (kind: string, id: EmpireId, text: string, areas: AreaId[] = []) => lines.push({ turn, actor, kind, text, empires: [id], areas })
  const settled = lines.find((x) => x.kind === 'heresyResolved')
  const lost = levels.filter((x) => x.why === 'atoning for heresy')
  if (settled && lost.length) {
    settled.text = `${settled.text.replace(/\.$/, '')}: ${lost.map((x, i) => `the ${plain(g.empires[x.id].name)} ${i ? '' : 'lose '}${many(-x.by, 'level')}`).join(', ')}.`
    settled.empires = [...new Set([...(actor ? [actor] : []), ...settled.empires])]
  }
  if (!entry) return
  if (p.step.kind === 'setup' && actor && g.empires[actor]) {
    const had = Object.values(p.units).some((u) => u.empireId === actor)
    const areas = [...new Set(Object.values(g.units).filter((u) => u.empireId === actor).map((u) => u.area))]
    if (!had && areas.length) add('setOut', actor, `The ${plain(g.empires[actor].name)} set out with ${areas.map((a) => `${unitsText(g, a, actor)} in ${g.map.areas.find((x) => x.id === a)?.name}`).join('; ')}.`, areas)
  }
  if (action === 'destiny' && actor && p.players[entry.playerId]) {
    const [had, has] = [p.players[entry.playerId].hand, g.players[entry.playerId].hand]
    const cards = (from: number[], not: number[]) => from.filter((x) => !not.includes(x)).map((x) => cardById(x).empire.name)
    const [drew, gave] = [cards(has, had), cards(had, has)]
    if (drew.length || gave.length) add('drew', actor, `${[drew.length ? `Drew the cards ${drew.join(', ')}` : '', gave.length ? `${drew.length ? 'gave' : 'Gave'} up ${gave.join(', ')}` : ''].filter(Boolean).join('; ')}.`)
  }
  for (const id of Object.keys(g.empires)) {
    if (lines.some((x) => x.empires.includes(id))) continue
    const left = Object.keys(g.areas).filter((a) => p.areas[a].heldBy === id && !g.areas[a].heldBy)
    if (left.length) add('leftEmpty', id, `Left empty, so no longer its own: ${left.map((a) => g.map.areas.find((x) => x.id === a)?.name).join(', ')}.`, left)
  }
}

/** Chosen actions this move made nothing of: a Heresy among an empire's faithful turns its action into a vote, a card or its own Forum makes it a pass. */
function stopped(open: TurnOf, p: GameData, g: GameData, heresies: Map<EmpireId, { by: EmpireId | null; turn: number }>, lines: Told[], names: Record<string, string>): void {
  for (const m of g.markers) {
    const id = m.empireId
    if (!id || !m.flipped || (m.usedAs !== 'vote' && m.usedAs !== 'pass') || p.markers.find((x) => x.id === m.id)?.flipped) continue
    const action = m.plan ?? (m.face === 'wild' ? p.step.kind === 'flip' ? p.step.action : 'wild' : m.face)
    if (m.usedAs === 'pass') {
      const card = cardOf(lines)
      open.idle[id] = { action, fate: 'passed', why: card ? `The card ${card.name} of ${card.player} made it a pass.` : 'It passed, to do two actions another time (its Forum).' }
      continue
    }
    const faith = religionsOf(p.empires[id])[0]
    const from = Object.values(p.empires).filter((e) => e.heresy && religionsOf(e)[0] === faith).map((e) => {
      const put = heresies.get(e.id)
      const by = put?.by && (p.empires[put.by] ?? g.empires[put.by])
      const on = e.id === id ? 'it' : `the ${plain(e.name)}, who follow the same religion`
      return by ? `${put.turn < open.turn ? `on turn ${put.turn} ` : ''}the ${plain(by.name)} of ${names[by.owner]} had put a Heresy on ${on}` : `a Heresy lay on ${on}`
    })
    open.idle[id] = { action, fate: 'heresy', why: `It became a vote on ${faith ? faith[0].toUpperCase() + faith.slice(1) : 'its religion'} instead: ${from.join(', and ')}.` }
  }
  const end = lines.find((x) => x.kind === 'heresyResolved' || x.kind === 'heresyFails')
  const voter = end && p.step.kind === 'heresyVote' ? g.markers.find((m) => p.step.kind === 'heresyVote' && m.id === p.step.marker)?.empireId : end?.empires[0]
  if (end && voter && open.idle[voter]) open.idle[voter].why += ` ${end.text}`
}

/** As a turn ends: the empires that chose an action it never came to, or chose none. */
function idlers(t: TurnOf, end: GameData, told: Told[]): void {
  const acted = new Set(told.filter((x) => x.turn === t.turn && (x.kind === 'action' || x.kind === 'empireRises')).map((x) => x.empires[0]))
  const placed = Object.values(t.chose).flatMap(({ action }) => (action.type === 'PLACE_MARKERS' ? action.placements : []))
  for (const id of Object.keys(t.start.empires)) {
    if (acted.has(id) || t.idle[id]) continue
    const mark = placed.find((m) => m.empireId === id)
    const action = mark ? mark.plan ?? mark.face : null
    if (!end.empires[id]) t.idle[id] = { action, fate: 'fell', why: mark ? 'It fell before its action came up.' : 'It fell before the actions of the turn were chosen.' }
    else if (mark) t.idle[id] = { action, fate: 'passed', why: 'Its marker was never turned.' }
    else if (Object.keys(t.chose).length) t.idle[id] = { action, fate: 'none', why: 'No action was chosen for it.' }
  }
}

function handsOf(state: GameState): TurnOf['hands'] {
  const ctx = contextFor(state, null)
  const starts = (card: number) => {
    try {
      return !('problem' in startAge(ctx, cardById(card)))
    } catch {
      return false
    }
  }
  return Object.fromEntries(Object.entries(state.game.players).map(([id, p]) => [id, p.hand.filter(starts).map((card) => {
    const e = cardById(card).empire
    return { name: e.name, glory: e.glory.map((c) => ambitionOf(c, state.game.map).label + (c.n ? ` ${c.n}` : '')) }
  })]))
}

function changesOf(before: GameState, state: GameState, was: Record<EmpireId, Standings>, now: Record<EmpireId, Standings>, turn: number, lines: Told[], at: Pick<Cause, 'actor' | 'action' | 'atStart'>): GloryChange[] {
  const out: GloryChange[] = []
  let ctxs: [Ctx, Ctx] | null = null
  for (const id of Object.keys(now)) {
    if (!was[id]) continue
    for (const what of new Set([...Object.keys(was[id]), ...Object.keys(now[id])])) {
      const [a, b] = [was[id][what], now[id][what]]
      if ((a?.glory ?? 0) === (b?.glory ?? 0)) continue
      ctxs ??= [sorted(readingContext(before)), sorted(readingContext(state))]
      const cat = b?.cat ?? a?.cat
      const value = (s: Standing | undefined, x: EmpireId) => (x === id ? s?.value ?? 0 : s?.rows?.find((r) => r.id === x)?.value ?? 0)
      const place = (s: Standing | undefined, x: EmpireId) => s?.rows?.find((r) => r.id === x)?.place || Infinity
      const others = [...new Set([...(a?.rows ?? []), ...(b?.rows ?? [])].map((r) => r.id))].filter((x) => x !== id)
      // Only those that passed it, or that it passed, had a part in its place.
      const passed = others.filter((x) => place(a, x) < place(a, id) !== place(b, x) < place(b, id))
      const moved = [id, ...passed].filter((x) => value(a, x) !== value(b, x))
      const found = moved.map((x) => ({ x, ...boardShift(ctxs![0], ctxs![1], x, what, cat) }))
      const pays = a && b && a.most !== b.most ? ([a.most, b.most] as [number, number]) : undefined
      const why = moved.length ? undefined : quietly(ctxs[0], ctxs[1], id, what, a, b, lines)
      const { line, sure } = why ? { line: undefined, sure: true } : causeOf(lines, new Set(moved.length ? moved : [id]), found.flatMap((f) => f.areas), what, cat?.kind ?? what.split(' ')[0])
      const card = cardOf(lines)
      // Nobody's number but its own moved, in its own action and with no card about: that needs no line to tell it.
      const itself = !card && moved.length > 0 && moved.every((x) => x === at.actor)
      out.push({
        turn,
        empire: id,
        what,
        from: a?.glory ?? 0,
        to: b?.glory ?? 0,
        shifts: found.map(({ x, how }) => ({ id: x, from: value(a, x), to: value(b, x), how })),
        ...(pays ? { pays } : {}),
        cause: { ...at, ...(card ? { card } : {}), ...(line ? { text: line.text } : {}), ...(why ? { why } : {}), sure: sure || itself || at.atStart },
      })
    }
  }
  return out
}

/** How many units of each type an empire has in an area: "2 Spears, 1 Galley". */
export function unitsText(g: GameData, area: AreaId, id: EmpireId): string {
  const n = new Map<string, number>()
  for (const u of Object.values(g.units)) if (u.area === area && u.empireId === id) n.set(u.type, (n.get(u.type) ?? 0) + 1)
  return [...n].map(([type, k]) => `${k} ${unitType(type).name}${k > 1 && !/(s|horse|cavalry|infantry|artillery)$/i.test(unitType(type).name) ? 's' : ''}`).join(', ')
}

/** Skipped where a turn is told: what is said elsewhere on the page, or says nothing. */
const UNTOLD = new Set(['harvest', 'action', 'gameOver', 'firstPlayer', 'newAge', 'income', 'power', 'colour', 'turn'])

/** What the chronicle tells of an empire in a turn: what it did itself, and what others and cards did to it. */
export function toldOf(story: GloryStory, t: TurnOf, id: EmpireId): { own: Told[]; others: Told[] } {
  const player = story.empires.find((e) => e.id === id)?.player
  const lands = new Set([t.start, t.end].flatMap((g) => Object.keys(g.areas).filter((a) => g.areas[a].heldBy === id)))
  const mine = story.told.filter((x) => x.turn === t.turn && !UNTOLD.has(x.kind) && (x.empires.includes(id) || (x.by !== undefined && x.by === player) || (x.target !== undefined && (x.target === null || x.target === id || x.target === player || lands.has(x.target)))))
  const own = (x: Told) => x.actor === id && (x.empires[0] === id || x.kind === 'event')
  return { own: mine.filter(own), others: mine.filter((x) => !own(x)) }
}
