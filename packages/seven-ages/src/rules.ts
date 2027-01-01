// Rules for 7 Ages — this package's `rules` entry point, implementing the
// GameDefinition contract from @game-platform/sdk. RULES.md is the source of
// truth; the ids it cites (`04.016`) are the designer's rules index.
//
// How it's organised:
//   - data/      static data: units, terrain, the Progress track, artefacts,
//                leaders, maps (data/maps) and cards (data/cards). Card, map
//                and unit data are SAMPLES — see README.md for adding real ones.
//   - engine/    one module per part of the turn (setup, turn, start,
//                production, trade, manoeuvre, conflict, destiny, civilise,
//                harvest). Each action handler gets a `Ctx` holding a private
//                copy of the game and mutates it; nothing outside the copy is
//                touched, so `applyAction` stays pure.
//   - expansions.ts  hooks for fan expansions and card effects.
//   - chronicle.ts   the narrative digest Claude writes the chronicle from.
//   - scenarios.ts   focus-group starting positions (the `scenario` option).
//
// `GameData.step` says exactly what the game is waiting for; the envelope
// (`phase`, `activePlayerId`, `pendingPlayerIds`) is derived from it in one
// place (`withEnvelope`), so it can't go stale.
//
// Secrets: hands, unflipped action markers, simultaneous secret choices (bids,
// trade cards, conflict commitments — each tied to an open "prompt"), private
// peeks, private journal notes and, with Option 11, glory totals.
//
// Pure and deterministic — imported by the Edge Functions too, so keep the
// `.ts` extensions on relative imports and never import React here.

import type { ActionDescription, ActionResult, GameDefinition, GameState as PlatformGameState, LobbyState, LoggedAction, Random } from '@game-platform/sdk'
import { answerArtefact, dropPointlessChoices } from './engine/artefactChoices.ts'
import { setCanal } from './engine/coasts.ts'
import { askReaction, react } from './engine/reactions.ts'
import { answerNineLives, placeReserve } from './engine/cardEventsReact.ts'
import { passWindow } from './engine/windows.ts'
import { cardById, cardsInSets, CARD_SETS } from './data/cards/index.ts'
import { DEFAULT_MAP, MAPS, NEW_ROOM_MAP } from './data/maps/index.ts'
import { COLOURS } from './data/units.ts'
import { adopt, foundReligion, artefactAfterReaction, builder, reform, buildTemple, civiliseEvent, destroyTemple, discardFaith, drawLeader, endCivilise, freeDisorder, keepLeader, modernise, payDisorder, placeHolyWar, playArtefact, promoteNamed, removeLeader, setHomeland, urbanise, voteDefender } from './engine/civilise.ts'
import { cloneGame, fail, RuleError, type Ctx } from './engine/context.ts'
import { HIDDEN_UNIT, settleStackTops, stackOf } from './engine/query.ts'
import { bribeDecision, resumeConflict, resumeLastStand, resumeRetreat, commit, commitPending, pendingRedrawSide, pendingRetreatSide, redraw, resolveConflict, retreatDecision } from './engine/conflict.ts'
import { destiny, destinyDiscard, kismet } from './engine/destiny.ts'
import { leaveGame } from './engine/leave.ts'
import { playEvent, runEventPlay } from './engine/events.ts'
import { choosePlagueArea, sweepTributes } from './engine/cardEventsMore.ts'
import { chronicleMoves, endMovement, move, removeDisorder } from './engine/manoeuvre.ts'
import { normalizeMap, withLateBorders } from './engine/map.ts'
import { preAction } from './engine/powers.ts'
import { build, buildElite, buildFort, disband, endProduction } from './engine/production.ts'
import { discardEmpire, discardSpentArtefacts } from './engine/upkeep.ts'
import { beginSetup, bid, chooseColour, discardToLimit, redeem, subdeckPick } from './engine/setup.ts'
import { finishSetupStage, setupCapital, setupFort, setupLeader, setupSpecial, startEmpire } from './engine/start.ts'
import { marry } from './engine/marriage.ts'
import { assassinate, assassinPick, pendingAssassinSide } from './engine/assassination.ts'
import { keepLateral } from './engine/cardEventsReact.ts'
import { tradeAfterEvents, tradeBack, tradeCard, tradeSettle, tradeWith } from './engine/trade.ts'
import { advanceFlip, MARKER_SET, buyGlory, cadenceBonus, draftMarker, finishGame, finishMarker, flip, heresyPropose, heresyVote, hock, passAction, placeCadence, placeMarkers, resumeWindow, setWildPlan, takePlusGo, winners } from './engine/turn.ts'
import { chronicleExport } from './chronicle.ts'
import { chronicleAI } from './chronicleAI.ts'
import { claudeSettingsText, cleanClaudeSettings } from './chronicleClaude.ts'
import { MAX_CHAPTER, sanitizeChapterParts, segmentsText } from './chronicleReply.ts'
import { NOTEBOOK_TEMPLATE } from './chronicleGuide.ts'
import { isStance, MAX_BELIEF, nextStanceSeq, STANCE_WORDS } from './stances.ts'
import { MAX_ANNAL_ENTRIES, MAX_ANNAL_TEXT, MAX_LEDGER } from './chronicleAnnals.ts'
import { ANNALS_GUIDE_VERSION, MAX_POINTS_PER_PASS, MAX_SOURCES_PER_PASS, MAX_SOURCE_TEXT } from './chronicleSources.ts'
import { MAX_PODCAST_LINES, PODCAST_GUIDE_VERSION } from './chroniclePodcast.ts'
import { MAX_STORY_TEXT, STORY_GUIDE_VERSION } from './chronicleStories.ts'
import { RULES_NOTES, takeOnRules, UPDATES_FROM } from './engine/rulesUpdates.ts'
import { applyScenario, scenarioOptions, SCENARIOS } from './scenarios.ts'
import { playedText } from './playedCard.ts'
import type { ActionKind, AnnalEntry, AnnalMeta, AreaState, EmpireId, GameAction, GameData, GameOptions, MapData, NotePlan, PlayerData, PlayerId, StanceEntry, Step, StoryNarrator } from './types.ts'
import { CIVILISE_PARTS, BUILD_PLAN_PARTS, type CivilisePart, type BuildPlanPart } from './types.ts'

export type * from './types.ts'

/** This game's GameState. */
export type GameState = PlatformGameState<GameData, GameOptions>

/**
 * The options of a room that stored none, and what stored options fall back
 * to key by key (normalizeGameOptions): the sample map and deck, no optional
 * rules. They must never change — a game's genesis is rebuilt from its room
 * row, so a changed fallback would change an older room's game on replay.
 * New rooms start from NEW_ROOM_OPTIONS instead.
 */
export const DEFAULT_GAME_OPTIONS: GameOptions = {
  colours: 7,
  totalHistory: false,
  notFullDeck: false,
  subDeckSize: 6,
  redemption: false,
  enhancedStart: false,
  enhancedPlay: false,
  pursuit: false,
  technology: false,
  takeThat: 'off',
  cadencedProgress: false,
  neutralKingdoms: false,
  secretVictory: false,
  secretVictoryPool: 400,
  deusVult: false,
  quickConflict: false,
  marines: false,
  hocking: false,
  artefactEffects: false,
  kingdomsUnits: false,
  endAfterTurn: 0,
  endAtGlory: 0,
  endAtAge: 0,
  maxEmpires: 0,
  firstPlayerStarts: false,
  templesStay: false,
  lateBorders: false,
  kingdomPool: false,
  kingdomPoolFromTurn: 0,
  discardForts: false,
  crackTraderFromTurn: 0,
  loneCommitFromTurn: 0,
  tighterAsksFromTurn: 0,
  tidyEndsFromTurn: 0,
  exactCardsFromTurn: 0,
  westMedBorderFromTurn: 0,
  halvedDisorderFromTurn: 0,
  startChoiceFromTurn: 0,
  map: DEFAULT_MAP,
  cardSets: ['core-sample'],
  expansions: [],
  scenario: null,
  privateNotes: true,
  autoChronicle: true,
}

/**
 * A new room's options (the room form starts from these): the CE world map
 * and deck, with optional rules 6 Pursuit, 7 Technology, 10 Neutral
 * kingdoms, 12 Deus Vult!, 14 Marines and 16 Artefact effects, the
 * Kingdoms units, and the first seated player moving first instead of a bid,
 * on (GameDefinition.newRoomOptions). Complete, so a room stores every key
 * and never depends on DEFAULT_GAME_OPTIONS.
 */
export const NEW_ROOM_OPTIONS: GameOptions = {
  ...DEFAULT_GAME_OPTIONS,
  pursuit: true,
  technology: true,
  neutralKingdoms: true,
  deusVult: true,
  marines: true,
  artefactEffects: true,
  kingdomsUnits: true,
  firstPlayerStarts: true,
  map: NEW_ROOM_MAP,
  cardSets: ['ce'],
}

function int(v: unknown, min: number, max: number, fallback: number): number {
  return typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max ? v : fallback
}

export function normalizeGameOptions(raw: unknown): GameOptions {
  const o = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  const d = DEFAULT_GAME_OPTIONS
  const bool = (k: keyof GameOptions) => (typeof o[k] === 'boolean' ? (o[k] as boolean) : (d[k] as boolean))
  const sets = Array.isArray(o.cardSets) ? o.cardSets.filter((s): s is string => typeof s === 'string' && s in CARD_SETS) : d.cardSets
  return {
    colours: int(o.colours, 3, COLOURS.length, d.colours),
    totalHistory: bool('totalHistory'),
    notFullDeck: bool('notFullDeck'),
    subDeckSize: int(o.subDeckSize, 2, 20, d.subDeckSize),
    redemption: bool('redemption'),
    enhancedStart: bool('enhancedStart'),
    enhancedPlay: bool('enhancedPlay'),
    pursuit: bool('pursuit'),
    technology: bool('technology'),
    takeThat: o.takeThat === 'on' || o.takeThat === 'strict' ? o.takeThat : 'off',
    cadencedProgress: bool('cadencedProgress'),
    neutralKingdoms: bool('neutralKingdoms'),
    secretVictory: bool('secretVictory'),
    secretVictoryPool: int(o.secretVictoryPool, 20, 2000, d.secretVictoryPool),
    deusVult: bool('deusVult'),
    quickConflict: bool('quickConflict'),
    marines: bool('marines'),
    hocking: bool('hocking'),
    artefactEffects: bool('artefactEffects'),
    kingdomsUnits: bool('kingdomsUnits'),
    endAfterTurn: int(o.endAfterTurn, 0, 99, 0),
    endAtGlory: int(o.endAtGlory, 0, 999, 0),
    endAtAge: int(o.endAtAge, 0, 7, 0),
    maxEmpires: int(o.maxEmpires, 0, 21, 0),
    firstPlayerStarts: bool('firstPlayerStarts'),
    templesStay: bool('templesStay'),
    lateBorders: bool('lateBorders'),
    kingdomPool: bool('kingdomPool'),
    kingdomPoolFromTurn: int(o.kingdomPoolFromTurn, 0, 99, 0),
    discardForts: bool('discardForts'),
    crackTraderFromTurn: int(o.crackTraderFromTurn, 0, 99, 0),
    loneCommitFromTurn: int(o.loneCommitFromTurn, 0, 99, 0),
    tighterAsksFromTurn: int(o.tighterAsksFromTurn, 0, 99, 0),
    tidyEndsFromTurn: int(o.tidyEndsFromTurn, 0, 99, 0),
    exactCardsFromTurn: int(o.exactCardsFromTurn, 0, 99, 0),
    westMedBorderFromTurn: int(o.westMedBorderFromTurn, 0, 99, 0),
    halvedDisorderFromTurn: int(o.halvedDisorderFromTurn, 0, 99, 0),
    startChoiceFromTurn: int(o.startChoiceFromTurn, 0, 99, 0),
    map: typeof o.map === 'string' && o.map in MAPS ? o.map : d.map,
    cardSets: sets.length ? [...new Set(sets)] : d.cardSets,
    expansions: Array.isArray(o.expansions) ? o.expansions.filter((s): s is string => typeof s === 'string') : [],
    scenario: typeof o.scenario === 'string' && o.scenario in SCENARIOS ? o.scenario : null,
    privateNotes: bool('privateNotes'),
    autoChronicle: bool('autoChronicle'),
  }
}

const OPTION_LABELS: [keyof GameOptions, string][] = [
  ['totalHistory', 'Total history'],
  ['notFullDeck', 'Not the full deck'],
  ['redemption', 'Redemption'],
  ['enhancedStart', 'Enhanced start'],
  ['enhancedPlay', 'Enhanced play'],
  ['pursuit', 'Pursuit'],
  ['technology', 'Technology'],
  ['cadencedProgress', 'Cadenced progress'],
  ['neutralKingdoms', 'Neutral kingdoms'],
  ['secretVictory', 'Secret victory'],
  ['deusVult', 'Deus Vult!'],
  ['quickConflict', 'Quick conflict'],
  ['marines', 'Marines'],
  ['hocking', 'Hocking'],
  ['artefactEffects', 'Artefact effects'],
]

export function describeGameOptions(o: GameOptions): string {
  const parts = [o.colours >= 7 ? 'Deluxe' : `${o.colours} colours`]
  if (o.map !== NEW_ROOM_MAP) parts.push(MAPS[o.map]?.name ?? o.map)
  for (const [k, label] of OPTION_LABELS) if (o[k]) parts.push(label)
  if (o.firstPlayerStarts) parts.push('first player starts')
  if (o.maxEmpires) parts.push(`max ${o.maxEmpires} empire${o.maxEmpires === 1 ? '' : 's'} each`)
  if (o.takeThat !== 'off') parts.push(o.takeThat === 'strict' ? 'Take that! (strict)' : 'Take that!')
  if (o.scenario) parts.push(`scenario: ${SCENARIOS[o.scenario]?.title ?? o.scenario}`)
  return parts.join(' · ')
}

// ---------------------------------------------------------------- envelope

/** Who may act now (invariant 5). */
export function pendingOf(g: GameData): PlayerId[] {
  // A card waiting for someone outside the step: a reaction (hotseat), Plague's next area.
  if (g.reaction) return g.reaction.asked.slice(0, 1)
  if (g.plague) return [g.plague.chooser]
  if (g.nineLives) return [g.nineLives.player]
  // What an artefact asks (rules version 46).
  if (g.choices?.length) return [g.choices[0].player]
  if (g.window) return g.window.asked.slice(0, 1)
  const s = g.step
  switch (s.kind) {
    case 'subdeck':
    case 'markers':
    case 'bid':
    case 'heresyVote':
      return [...s.waiting]
    case 'trade': {
      const t = s.trade
      if (t.waiting.length) return [...t.waiting]
      if (t.settling.length) return [...t.settling]
      return [s.player]
    }
    case 'conflicts': {
      const c = s.conflict
      if (!c) return [s.player]
      if (c.sub === 'pursuit' && c.pursuitOwed) return [c[c.pursuitOwed.side].player]
      if (c.sub === 'retreat' && c.bribe) return [c[c.bribe].player]
      const retreat = pendingRetreatSide(c)
      if (retreat) return [c[retreat].player]
      const red = pendingRedrawSide(c)
      if (red) return [c[red].player]
      const commits = commitPending(c)
      return commits.length ? commits : [s.player]
    }
    case 'civilise': {
      const side = pendingAssassinSide(s.assassination)
      return side ? [s.assassination![side].player] : [s.player]
    }
    case 'gameOver':
      return []
    default:
      return [s.player]
  }
}

const PHASE_OF: Record<Step['kind'], string> = {
  subdeck: 'setup',
  redemption: 'setup',
  bid: 'setup',
  colour: 'setup',
  enhancedDiscard: 'setup',
  draft: 'markers',
  markers: 'markers',
  cadence: 'markers',
  flip: 'flip',
  preAction: 'flip',
  heresyVote: 'flip',
  startEmpire: 'start',
  setup: 'start',
  maintain: 'production',
  build: 'production',
  tradePartner: 'trade',
  trade: 'trade',
  move: 'manoeuvre',
  conflicts: 'manoeuvre',
  destiny: 'destiny',
  destinyDiscard: 'destiny',
  civilise: 'civilise',
  cadenceChoice: 'harvest',
  buyGlory: 'harvest',
  hocking: 'harvest',
  gameOver: 'over',
}

/** The phase label: the action being flipped/carried out where there is one. */
export function phaseOf(g: GameData): string {
  if (g.step.kind === 'flip' || g.step.kind === 'preAction') return g.step.action
  return PHASE_OF[g.step.kind]
}

export function withEnvelope(state: GameState, game: GameData): GameState {
  if (game.step.kind === 'gameOver') {
    const ctx = contextFor({ ...state, game }, null)
    return { ...state, game, turn: game.turn, status: 'completed', phase: null, activePlayerId: null, pendingPlayerIds: [], winnerPlayerIds: winners(ctx) }
  }
  const pending = pendingOf(game).filter((p) => state.turnOrder.includes(p))
  return { ...state, game, turn: game.turn, phase: phaseOf(game), activePlayerId: pending.length === 1 ? pending[0] : null, pendingPlayerIds: pending }
}

/**
 * A context over the state's OWN game, not a copy: for asking questions only.
 * Whatever changes the game, even to put it back afterwards, needs contextFor.
 * The computer player asks thousands of questions a move, and a copy for each
 * was a good part of its time.
 */
export function readingContext(state: GameState): Ctx {
  return contextOver(state, state.game, null)
}

/** A context over the state's game (a COPY — mutate freely, except the shared map: see cloneGame). For the view and tests too. */
export function contextFor(state: GameState, random: Random | null): Ctx {
  return contextOver(state, cloneGame(state.game), random)
}

function contextOver(state: GameState, g: GameData, random: Random | null): Ctx {
  const noRandom = {
    next: () => fail('No randomness here.'),
    int: () => fail('No randomness here.'),
    pick: () => fail('No randomness here.'),
    shuffle: () => fail('No randomness here.'),
  } as unknown as Random
  return {
    g,
    rng: random ?? noRandom,
    opts: state.options,
    seats: state.turnOrder,
    names: Object.fromEntries(state.players.map((p) => [p.id, p.displayName])),
    hidden: !!state.hiddenInformationEnabled,
  }
}

/** RulesUpdates.adopt: a running game takes on newer rules at once (engine/rulesUpdates.ts). */
function adoptRules(state: GameState, fromVersion: number, random: Random): GameState {
  const ctx = contextFor(state, random)
  ctx.g.lastEvents = []
  takeOnRules(ctx, fromVersion, state.rulesVersion)
  return withEnvelope(state, ctx.g)
}

// ---------------------------------------------------------------- setup

function freshArea(city: number): AreaState {
  return { heldBy: null, city, capitalOf: null, fort: false, disordered: false, artefacts: [], temple: null, greatTemple: null }
}

export function initialGame(map: MapData, options: GameOptions, seats: PlayerId[]): GameData {
  const players: Record<PlayerId, PlayerData> = Object.fromEntries(seats.map((id) => [id, { id, hand: [], glory: 0, colour: null, bids: [], extraMarkers: [] }]))
  return {
    map,
    cardIds: cardsInSets(options.cardSets),
    discard: [],
    removed: [],
    subdecks: null,
    colourOrder: [],
    lastActed: null,
    flipMemory: null,
    cadenceBonus: null,
    boughtGlory: null,
    endGloryPaid: null,
    winnerOverride: null,
    peeks: [],
    disorderRemovedThisPass: false,
    manoeuvred: null,
    moveMemory: null,
    table: [],
    players,
    firstPlayer: seats[0],
    turn: 0,
    empires: {},
    fallen: [],
    units: {},
    leaders: {},
    namedUsed: [],
    areas: Object.fromEntries(map.areas.map((a) => [a.id, freshArea(a.kind === 'land' ? a.city ?? 0 : 0)])),
    markers: [],
    cadence: null,
    blueMarkers: {},
    worldWar: null,
    climateClock: null,
    climateCollapsed: false,
    climateStreak: 0,
    irrigatedRivers: [],
    peaceTreaties: [],
    holyWars: [],
    canals: [],
    unitedNations: null,
    step: { kind: 'gameOver' },
    promptSeq: 0,
    openPrompts: [],
    secrets: {},
    nextId: 1,
    progressSeq: 0,
    chronicle: [],
    chronicleEntries: [],
    chronicleNotebook: NOTEBOOK_TEMPLATE,
    journal: [],
    lastEvents: [],
    lastHarvest: null,
    gloryBank: options.secretVictory ? options.secretVictoryPool : null,
    ended: null,
  }
}

/** The room's map asset if it has one, else the built-in map the `map` option names. */
export function mapFromAssets(assets: Record<string, unknown> | undefined, mapId: string = DEFAULT_MAP): MapData {
  const map = assets?.map ? normalizeMap(assets.map) : null
  return map ?? (MAPS[mapId] ?? MAPS[DEFAULT_MAP]).map
}

// ---------------------------------------------------------------- actions

function apply(state: GameState, action: GameAction, random: Random): GameState {
  const ctx = contextFor(state, random)
  const g = ctx.g
  g.lastEvents = []
  if (!state.turnOrder.includes(action.playerId)) fail('You are not playing in this game.')
  dispatch(ctx, action)
  if (!waitingOnOthers(g)) tradeAfterEvents(ctx)
  sweepTributes(ctx)
  discardSpentArtefacts(ctx)
  dropPointlessChoices(ctx)
  settleStackTops(g)
  return withEnvelope(state, g)
}

/** What may be sent while a card waits for someone (a reaction, Plague's next area): their answer, and the story actions that never touch the rules. */
const WHILE_WAITING = new Set<string>(['REACT', 'PLAGUE_AREA', 'NINE_LIVES', 'ANSWER_ARTEFACT', 'SET_CANAL', 'ASK_REACTION', 'NOTE', 'STANCE', 'NOTEBOOK'])

function dispatch(ctx: Ctx, a: GameAction): void {
  const p = a.playerId
  const g = ctx.g
  // A window (rules version 12): the asked player may play events, or pass.
  if (g.window && !g.choices?.length && !g.reaction && !g.plague && !g.nineLives && !WHILE_WAITING.has(a.type) && a.type !== 'PLAY_EVENT' && a.type !== 'PASS_WINDOW' && a.type !== 'PLACE_RESERVE' && !a.type.startsWith('CHRONICLE')) {
    fail(`Waiting for ${ctx.names[g.window.asked[0]] ?? g.window.asked[0]} to play a card or pass.`)
  }
  if ((g.reaction || g.plague || g.nineLives) && !WHILE_WAITING.has(a.type) && !a.type.startsWith('CHRONICLE')) {
    if (g.nineLives && !g.reaction && !g.plague) fail(`Waiting for ${ctx.names[g.nineLives.player] ?? g.nineLives.player} to keep or throw back their card (Nine Lives).`)
    fail(g.reaction ? `Waiting for ${ctx.names[g.reaction.asked[0]] ?? g.reaction.asked[0]} to answer ${cardById(g.reaction.plays[g.reaction.plays.length - 1].cardId).event.name}.` : `Waiting for ${ctx.names[g.plague!.chooser] ?? g.plague!.chooser} to choose where the plague goes.`)
  }
  if (g.choices?.length && !g.reaction && !g.plague && !g.nineLives && !WHILE_WAITING.has(a.type) && !a.type.startsWith('CHRONICLE')) fail(`Waiting for ${ctx.names[g.choices[0].player] ?? g.choices[0].player} to answer what an artefact asks.`)
  switch (a.type) {
    case 'NOTE':
      return note(ctx, p, a.text, a.private, a.empireId ?? null, a.plan, a.ahead === true)
    case 'STANCE':
      return setStances(ctx, p, a.empireId, a.set, a.private)
    case 'CHRONICLE':
      return writeChronicle(ctx, p, a.title, a.text, a.coversThroughEvent, a.notebook, a)
    case 'CHRONICLE_CLEAR':
      return clearChronicle(ctx, p, a.only === 'chapters' || a.only === 'annals' ? a.only : undefined)
    case 'CHRONICLE_SETTINGS':
      return chronicleSettings(ctx, a)
    case 'CHRONICLE_ARTICLE':
      return writeArticle(ctx, p, a)
    case 'CHRONICLE_IMAGE':
      return setArticleImage(ctx, a)
    case 'NOTEBOOK':
      return writeNotebook(ctx, p, a.text)
    case 'CHRONICLE_ANNALS':
      return writeAnnals(ctx, a)
    case 'CHRONICLE_ARCS':
      return writeArcs(ctx, a)
    case 'CHRONICLE_SOURCES':
      return writeSources(ctx, a)
    case 'CHRONICLE_SOURCES_DELETE':
      return deleteSources(ctx, a)
    case 'CHRONICLE_PODCAST':
      return writePodcast(ctx, p, a)
    case 'CHRONICLE_PODCAST_DELETE':
      return deletePodcast(ctx, a.seq)
    case 'CHRONICLE_STORY':
      return writeStory(ctx, p, a)
    case 'CHRONICLE_STORY_DELETE':
      return deleteStory(ctx, a.seq)
    case 'CHRONICLE_RETELLING':
      return writeRetelling(ctx, p, a.entityId, a.coversSegments, a.title, a.text)
    case 'SUBDECK_PICK':
      return subdeckPick(ctx, p, a.middle, a.discard, a.happy)
    case 'REDEEM':
      return redeem(ctx, p, a.discard)
    case 'BID':
      return bid(ctx, p, a.cardId)
    case 'CHOOSE_COLOUR':
      return chooseColour(ctx, p, a.colour)
    case 'DISCARD_TO_LIMIT':
      return discardToLimit(ctx, p, a.discard)
    case 'DRAFT_MARKER':
      return draftMarker(ctx, p, a.face)
    case 'PLACE_MARKERS':
      return placeMarkers(ctx, p, a.prompt, a.placements)
    case 'PLACE_CADENCE':
      return placeCadence(ctx, p, a.noProgress, a.noProgressIfTradeNeg, a.extraIfTradeHigh)
    case 'WILD_PLAN':
      return setWildPlan(ctx, p, a.markerId, a.plan)
    case 'FLIP':
      return flip(ctx, p, a.markerId, a.as, Boolean(a.forumPass))
    case 'PASS_ACTION':
      return passAction(ctx, p)
    case 'PRE_ACTION':
      return preAction(ctx, p, a.power, { area: a.area, unitId: a.unitId, target: a.target, cards: a.cards, stacks: a.stacks })
    case 'HERESY_PROPOSE':
      return heresyPropose(ctx, p, a.removeWithLeader, a.proposal)
    case 'HERESY_VOTE':
      return heresyVote(ctx, p, a.prompt, a.yes)
    case 'USE_PLUS_GO':
      return takePlusGo(ctx, p, a.as, a.empireId)
    case 'START_EMPIRE':
      return startEmpire(ctx, p, a.cardId, a.counterSet, a.starts, a.startsWith, a.beside)
    case 'SETUP_LEADER':
      return setupLeader(ctx, p, a.name, a.area)
    case 'SETUP_CAPITAL':
      return setupCapital(ctx, p, a.area)
    case 'MARRY':
      return marry(ctx, p, a.empireId)
    case 'SETUP_SPECIAL':
      return setupSpecial(ctx, p, a.disorder, a.adopt, a.fromEmpireId)
    case 'DISBAND':
      return disband(ctx, p, a.unitIds)
    case 'BUILD':
      return build(ctx, p, a.unitType, a.area, a.count ?? 1)
    case 'BUILD_FORT':
      return ctx.g.step.kind === 'setup' && ctx.g.step.stage === 'forts' ? setupFort(ctx, p, a.area) : buildFort(ctx, p, a.area)
    case 'BUILD_ELITE':
      return buildElite(ctx, p)
    case 'TRADE_WITH':
      return tradeWith(ctx, p, a.partner)
    case 'TRADE_BACK':
      return tradeBack(ctx, p)
    case 'TRADE_CARD':
      return tradeCard(ctx, p, a.prompt, a.cardId)
    case 'TRADE_SETTLE':
      return tradeSettle(ctx, p, a.gift, a.keep, a.advance, a.cavalrySwap, a.noSwap)
    case 'MOVE':
      return chronicleMoves(ctx, [move(ctx, p, a.unitIds, a.leaderIds ?? [], a.path)])
    case 'MOVES':
      return movesPlan(ctx, p, a.moves, a.events ?? [])
    case 'REMOVE_DISORDER':
      return removeDisorder(ctx, p, a.area, a.unitId)
    case 'END_MOVEMENT':
      return endMovement(ctx, p)
    case 'RESOLVE_CONFLICT':
      return resolveConflict(ctx, p, a.area)
    case 'RETREAT':
      return retreatDecision(ctx, p, a.retreat, a.to)
    case 'REDRAW':
      return redraw(ctx, p, a.redraw)
    case 'COMMIT':
      return commit(ctx, p, a.prompt, a.unitIds, a.tactician, Boolean(a.destroyNuke), a.front, a.prize, { kamikaze: a.kamikaze, outflank: a.outflank, force: a.force, reinforce: a.reinforce })
    case 'BRIBE':
      return bribeDecision(ctx, p, a.pay)
    case 'PURSUIT_LOSSES':
      return fail('Pursuit losses are taken automatically (weakest units first).')
    case 'CENSURE':
      return fail('A censure is put to the vote when the units or the card would act: answer it then.')
    case 'ANSWER_ARTEFACT':
      return answerArtefact(ctx, p, a.pick)
    case 'SET_CANAL':
      return setCanal(ctx, p, a.canal, a.price)
    case 'DESTINY':
      return destiny(ctx, p, a.discard)
    case 'DESTINY_DISCARD':
      return destinyDiscard(ctx, p, a.discard)
    case 'PLAY_ARTEFACT':
      return playArtefact(ctx, p, a.cardId, a.empireId, a.area, a.secondEmpireId, a.secondArea)
    case 'PLAY_EVENT':
      return g.step.kind === 'civilise' && !g.window ? civiliseEvent(ctx, p, a.cardId, a.target, a.choice) : playEvent(ctx, p, a.cardId, a.target, a.choice)
    case 'REACT':
      return answerReaction(ctx, p, a.cardId ?? undefined, a.target, a.choice)
    case 'PLACE_RESERVE':
      return placeReserve(ctx, p, a.empireId, a.area)
    case 'NINE_LIVES':
      return answerNineLives(ctx, p, a.redraw)
    case 'PLAGUE_AREA':
      return choosePlagueArea(ctx, p, a.area)
    case 'PASS_WINDOW':
      return passOn(ctx, p)
    case 'ASK_REACTION':
      return askReaction(ctx, p, a.cardId, a.part, a.ask === 'myTurn' ? 'myTurn' : Boolean(a.ask))
    case 'REMOVE_LEADER':
      return removeLeader(ctx, p, a.leaderId)
    case 'PROMOTE_NAMED':
      return promoteNamed(ctx, p, a.name, a.area)
    case 'DRAW_LEADER':
      return drawLeader(ctx, p)
    case 'KEEP_LEADER':
      return keepLeader(ctx, p, a.keep, a.area)
    case 'ASSASSINATE':
      return assassinate(ctx, p, a.leaderId)
    case 'ASSASSIN_PICK':
      return assassinPick(ctx, p, a.keep)
    case 'KEEP_CARDS':
      return keepLateral(ctx, p, a.cardIds)
    case 'KISMET':
      return kismet(ctx, p, a.keep)
    case 'ADOPT':
      return adopt(ctx, p, a.artefact, a.fromEmpireId, a.order)
    case 'FOUND_RELIGION':
      return foundReligion(ctx, p, a.artefact)
    case 'PLACE_HOLY_WAR':
      return placeHolyWar(ctx, p, a.area)
    case 'DISCARD_FAITH':
      return discardFaith(ctx, p, a.artefact, a.cardId)
    case 'VOTE_DEFENDER':
      return voteDefender(ctx, p)
    case 'REFORM':
      return reform(ctx, p, a.unitIds, a.toType)
    case 'MODERNISE':
      return modernise(ctx, p, a.unitIds, a.toType)
    case 'PAY_DISORDER':
      return payDisorder(ctx, p, a.areas)
    case 'FREE_DISORDER':
      return freeDisorder(ctx, p, a.via, a.area)
    case 'URBANISE':
      return urbanise(ctx, p, a.areas)
    case 'BUILDER':
      return builder(ctx, p, a.area, a.what)
    case 'BUILD_TEMPLE':
      return buildTemple(ctx, p, a.area, a.religion)
    case 'DESTROY_TEMPLE':
      return destroyTemple(ctx, p, a.area)
    case 'SET_HOMELAND':
      return setHomeland(ctx, p)
    case 'CIVILISE':
      return civilisePlan(ctx, p, a.parts, Boolean(a.end))
    case 'BUILD_PLAN':
      return buildPlan(ctx, p, a.parts, Boolean(a.end))
    case 'END_ACTION':
      return endAction(ctx, p)
    case 'DISCARD_EMPIRE':
      return fail('Discard an empire by flipping its Discard marker.')
    case 'CADENCE_BONUS':
      return cadenceBonus(ctx, p, a.empireId)
    case 'BUY_GLORY':
      return buyGlory(ctx, p, a.purchases)
    case 'HOCK':
      return hock(ctx, p, a.sales)
  }
  fail(`Unknown action ${(a as { type: string }).type}.`)
}

/** PASS_WINDOW: once everyone asked has passed, what the window interrupted carries on. */
function passOn(ctx: Ctx, p: PlayerId): void {
  passWindow(ctx, p, (c, w) => (w.moment === 'conflict' ? resumeConflict(c) : w.moment === 'retreat' ? resumeRetreat(c) : w.moment === 'lastStand' ? resumeLastStand(c) : resumeWindow(c, w)))
}

/** REACT (rules version 11): cancel the play on top of the reaction window, or pass; once it closes, the play at the bottom runs or is dropped (an event, or from version 12 an artefact). */
export function answerReaction(ctx: Ctx, p: PlayerId, cardId: number | undefined, target?: string, choice?: string): void {
  react(ctx, p, cardId, (c, base, stands) => (base.artefact ? artefactAfterReaction(c, base, stands) : runEventPlay(c, base, stands)), target, choice)
}

/** A card waits for another player's answer (a reaction, Plague's next area): the plan stops there. */
function waitingOnOthers(g: GameData): boolean {
  return Boolean(g.reaction || g.plague || g.window || g.nineLives || g.choices?.length)
}

/** A Civilise planned on the table: every part in order, as if each were sent alone, then (optionally) the end of Civilise. */
function civilisePlan(ctx: Ctx, p: PlayerId, parts: CivilisePart[], end: boolean): void {
  const s = ctx.g.step
  if (s.kind !== 'civilise' || s.player !== p) fail('You are not civilising.')
  if (!Array.isArray(parts) || (!parts.length && !end)) fail('Plan something to do first.')
  for (const part of parts) {
    if (!part || !(CIVILISE_PARTS as readonly string[]).includes(part.type)) fail(`${(part as { type?: string })?.type ?? 'That'} can’t be part of a Civilise plan.`)
    // An artefact that ends the game (General AI, Internet): the rest of the plan falls away.
    if (ctx.g.step.kind === 'gameOver') return
    if (ctx.g.step.kind !== 'civilise') fail('Civilise ended before the plan did.')
    if (waitingOnOthers(ctx.g)) fail('An event in this plan waits for another player: send the plan up to it, then plan the rest.')
    dispatch(ctx, { ...part, playerId: p } as GameAction)
  }
  if (end && ctx.g.step.kind === 'civilise' && !waitingOnOthers(ctx.g)) endCivilise(ctx, p)
}

/**
 * A build planned on the table (set-up or Production): every part in order,
 * as if each were sent alone, then (optionally) the end of the build. A
 * Production that can't maintain every unit starts in the maintain step, so
 * its plan starts with the DISBAND of the units not maintained.
 */
function buildPlan(ctx: Ctx, p: PlayerId, parts: BuildPlanPart[], end: boolean): void {
  const s = ctx.g.step
  const building = (s.kind === 'setup' && s.stage === 'build') || s.kind === 'build' || s.kind === 'maintain'
  if (!building || s.player !== p) fail('You are not building now.')
  if (!Array.isArray(parts) || (!parts.length && !end)) fail('Plan something to build first.')
  for (const part of parts) {
    if (!part || !(BUILD_PLAN_PARTS as readonly string[]).includes(part.type)) fail(`${(part as { type?: string })?.type ?? 'That'} can’t be part of a build.`)
    if (waitingOnOthers(ctx.g)) fail('An event in this plan waits for another player: send the plan up to it, then plan the rest.')
    dispatch(ctx, { ...part, playerId: p } as GameAction)
  }
  if (end && !waitingOnOthers(ctx.g)) endAction(ctx, p)
}

/** A Manoeuvre's movement planned on the map: the cards played on it (rules version 32), then every move in order. */
function movesPlan(ctx: Ctx, p: PlayerId, moves: Extract<GameAction, { type: 'MOVES' }>['moves'], events: NonNullable<Extract<GameAction, { type: 'MOVES' }>['events']>): void {
  if (!Array.isArray(moves) || !Array.isArray(events) || (!moves.length && !events.length)) fail('Give at least one move.')
  if (events.length && ctx.g.step.kind !== 'move') fail('Cards are played with the moves of a Manoeuvre only.')
  for (const x of events) {
    playEvent(ctx, p, x.cardId, x.target, x.choice)
    if (waitingOnOthers(ctx.g)) fail('Another player may answer that card: play it on its own first, then send your moves.')
  }
  if (moves.length) chronicleMoves(ctx, moves.map((mv) => move(ctx, p, mv.unitIds, mv.leaderIds ?? [], mv.path)))
}

/** END_ACTION finishes whichever open-ended part of an action the player is in. */
function endAction(ctx: Ctx, p: PlayerId): void {
  const s = ctx.g.step
  switch (s.kind) {
    case 'startEmpire':
      // Starting no empire after all (a Start empire marker may be wasted).
      if (s.player !== p) fail('It is not your action.')
      return finishMarker(ctx, ctx.g.markers.find((m) => m.id === s.marker)!)
    case 'setup':
      return finishSetupStage(ctx, p)
    case 'build':
      return endProduction(ctx, p)
    case 'move':
      return endMovement(ctx, p)
    case 'civilise':
      if (s.assassination) fail('Finish the assassination first.')
      if (s.lateral) fail('Choose the cards to keep first (Lateral Thought).')
      return endCivilise(ctx, p)
    case 'tradePartner':
      // Declining a special's second trade (trade.ts).
      if (s.player !== p || !s.again) fail('Choose whom to trade with.')
      return finishMarker(ctx, ctx.g.markers.find((m) => m.id === s.marker)!)
    default:
      fail('There is nothing to end now.')
  }
}

// ---------------------------------------------------------------- narrative (never affects the rules)

const MAX_TEXT = 20000

function note(ctx: Ctx, player: PlayerId, text: string, isPrivate: boolean, empireId: string | null, plan?: NotePlan, ahead = false): void {
  const g = ctx.g
  const body = String(text ?? '').trim()
  if (!body && !ahead) fail('Write something first.')
  if (body.length > MAX_TEXT) fail(`Notes are limited to ${MAX_TEXT} characters.`)
  if (isPrivate && !ctx.opts.privateNotes) fail('Private notes are switched off in this game.')
  if (empireId && g.empires[empireId]?.owner !== player) fail('Write in character only for your own empires.')
  if (plan !== undefined) {
    if (!empireId) fail('A plan note is written for one of your empires.')
    const face = plan?.action ?? null
    if (face !== null && !MARKER_SET.includes(face)) fail('That is not an action marker.')
    if (face !== null && !isPrivate) fail('A public note can’t name a secret marker.')
  }
  if (ahead && (!empireId || plan !== undefined)) fail('A note for next turn is written for one of your empires.')
  const seq = (g.journal[g.journal.length - 1]?.seq ?? 0) + 1
  // A note for next turn takes the place of the one written for this empire earlier in the turn; empty, it only takes that one back.
  if (ahead) g.journal = g.journal.filter((n) => !(n.ahead && n.author === player && n.empireId === empireId && n.turn === g.turn))
  if (body) g.journal.push({ seq, turn: g.turn, author: player, text: body, private: isPrivate, empireId, ...(plan !== undefined ? { plan: { action: plan?.action ?? null } } : {}), ...(ahead ? { ahead: true as const } : {}) })
  g.lastEvents.push(!body ? `${ctx.names[player] ?? player} take back a note.` : isPrivate ? `${ctx.names[player] ?? player} write a private note.` : `${ctx.names[player] ?? player} add a note to the journal.`)
}

/** Stances toward other empires (stances.ts): story only, never read by the rules. */
function setStances(ctx: Ctx, player: PlayerId, holder: string, set: unknown, isPrivate: boolean): void {
  const g = ctx.g
  const own = g.empires[String(holder ?? '')]
  if (!own || own.owner !== player) fail('Set stances only for your own empires.')
  if (!Array.isArray(set) || !set.length) fail('Set a stance first.')
  if (isPrivate && !ctx.opts.privateNotes) fail('Private notes are switched off in this game.')
  const at = g.chronicle[g.chronicle.length - 1]?.seq ?? 0
  const entries: StanceEntry[] = []
  for (const raw of set as { target?: unknown; stance?: unknown; belief?: unknown }[]) {
    const target = String(raw?.target ?? '')
    const e = g.empires[target]
    if (!e) fail('That empire is not in play.')
    if (target === own.id) fail('An empire holds no stance toward itself.')
    if (entries.some((x) => x.target === target)) fail('One stance per empire at a time.')
    if (!isStance(raw.stance)) fail('That is not a stance.')
    const belief = typeof raw.belief === 'string' ? raw.belief.trim() : ''
    if (belief.length > MAX_BELIEF) fail(`A stance's belief is limited to ${MAX_BELIEF} characters.`)
    entries.push({ seq: 0, turn: g.turn, at, author: player, holder: own.id, target, stance: raw.stance, ...(belief ? { belief } : {}), private: Boolean(isPrivate) })
  }
  g.stances ??= []
  for (const e of entries) g.stances.push({ ...e, seq: nextStanceSeq(g) })
  const who = ctx.names[player] ?? player
  g.lastEvents.push(isPrivate ? `${who} set the ${own.name}' stances in private.` : `The ${own.name} of ${who} regard ${entries.map((e) => `the ${g.empires[e.target].name} as ${STANCE_WORDS[e.stance]}`).join(', ')}.`)
}

function writeChronicle(ctx: Ctx, player: PlayerId, title: string, text: string, through: number, notebook: string | undefined, parts: { summary?: unknown; segments?: unknown; imagePrompts?: unknown; auto?: unknown } = {}): void {
  const g = ctx.g
  const last = g.chronicle[g.chronicle.length - 1]?.seq ?? 0
  const prev = g.chronicleEntries[g.chronicleEntries.length - 1]?.coversThroughEvent ?? 0
  if (!Number.isInteger(through) || through < prev || through > last) fail(`A new chapter covers events up to ${last}, from after ${prev}.`)
  const seq = (g.chronicleEntries[g.chronicleEntries.length - 1]?.seq ?? 0) + 1
  // A structured reply's summary, scenes and image prompts (chronicleReply.ts), only when given, so a plain chapter is stored exactly as before.
  const extra = sanitizeChapterParts(seq, parts)
  // A structured chapter may leave `text` empty: it is its scenes joined, so the log doesn't carry the chapter twice.
  const body = String(text ?? '').trim() || (extra.segments ? segmentsText(extra.segments) : '')
  if (!body) fail('The chapter is empty.')
  if (body.length > MAX_CHAPTER) fail(`That chapter is too long (${body.length} characters; at most ${MAX_CHAPTER}).`)
  g.chronicleEntries.push({ seq, turn: g.turn, author: player, title: String(title ?? '').trim().slice(0, 200) || `Chapter ${seq}`, text: body, coversThroughEvent: through, ...extra, ...(parts.auto === true ? { auto: true } : {}) })
  g.lastEvents.push(`A new chapter of the chronicle: “${g.chronicleEntries[g.chronicleEntries.length - 1].title}”.`)
  if (notebook !== undefined && String(notebook).trim()) writeNotebook(ctx, player, notebook)
}

/**
 * Keep a retelling of one entity's story (ChronicleRetelling, chronicleRetelling.ts):
 * narrative only, shaped and capped here, never read by the rules.
 */
function writeRetelling(ctx: Ctx, player: PlayerId, entityId: string, covers: string[], title: string, text: string): void {
  const body = String(text ?? '').trim()
  if (!body) fail('The retelling is empty.')
  if (body.length > MAX_CHAPTER) fail(`That retelling is too long (${body.length} characters; at most ${MAX_CHAPTER}).`)
  const id = String(entityId ?? '').trim().slice(0, 120)
  if (!/^[a-z]+:\S+$/.test(id)) fail('A retelling follows one entity, by its id.')
  const list = (ctx.g.chronicleRetellings ??= [])
  const seq = (list[list.length - 1]?.seq ?? 0) + 1
  const coversSegments = [...new Set((Array.isArray(covers) ? covers : []).filter((x): x is string => typeof x === 'string').map((x) => x.trim().slice(0, 80)).filter(Boolean))].slice(0, 2000)
  list.push({ seq, turn: ctx.g.turn, author: player, entityId: id, title: String(title ?? '').trim().slice(0, 200) || 'A retelling', text: body, coversSegments })
  ctx.g.lastEvents.push(`${ctx.names[player] ?? player} kept a retelling: “${list[list.length - 1].title}”.`)
}

/**
 * Keep an encyclopedia article (ChronicleArticle, chronicleAI.ts):
 * narrative only, shaped and capped here, never read by the rules. It is
 * the entity's newest revision; the earlier ones stay as its history (the
 * wiki's "View history"), the last ARTICLE_REVISIONS of them.
 */
/** A picture's URL as the platform stores it: a public object in the `chronicle-images` bucket (migration 0005). */
const IMAGE_URL = /^https?:\/\/[^\s"'<>]+\/storage\/v1\/object\/public\/chronicle-images\/[^\s"'<>]+$/

/**
 * Put a picture a player pasted (uploaded by the platform; only its URL comes
 * here) into a frame of an entity's current article. Narrative only.
 */
function setArticleImage(ctx: Ctx, a: Extract<GameAction, { type: 'CHRONICLE_IMAGE' }>): void {
  const g = ctx.g
  const url = String(a.url ?? '').trim()
  if (url.length > 500 || !IMAGE_URL.test(url)) fail('That is not a picture this site stored.')
  const current = (g.chronicleArticles ?? []).filter((x) => x.entityId === a.entityId).at(-1)
  if (!current) fail('There is no article to put it in.')
  const frame = current.media[Number(a.media)]
  if (!Number.isInteger(Number(a.media)) || !frame) fail('That article has no such picture frame.')
  frame.image = url
  g.lastEvents.push(`The encyclopedia’s article “${current.title}” has a new picture.`)
}

/** How many revisions of one article the game keeps, the newest included. */
const ARTICLE_REVISIONS = 10

function writeArticle(ctx: Ctx, player: PlayerId, a: Extract<GameAction, { type: 'CHRONICLE_ARTICLE' }>): void {
  const g = ctx.g
  const id = String(a.entityId ?? '').trim().slice(0, 120)
  if (!/^[a-z]+:\S+$/.test(id)) fail('An article is about one entity, by its id.')
  const str = (x: unknown, max: number) => String(x ?? '').trim().slice(0, max)
  const list = <T,>(x: unknown, max: number, f: (v: unknown) => T | null): T[] => (Array.isArray(x) ? x : []).slice(0, max).map(f).filter((v): v is T => v !== null)
  const lead = str(a.lead, 4000)
  const sections = list(a.sections, 20, (v) => {
    const o = (v ?? {}) as { heading?: unknown; text?: unknown }
    const text = str(o.text, 12000)
    return text ? { heading: str(o.heading, 120) || 'History', text } : null
  })
  if (!lead && !sections.length) fail('The article is empty.')
  const infobox = list(a.infobox, 16, (v) => (Array.isArray(v) && str(v[0], 60) && str(v[1], 300) ? ([str(v[0], 60), str(v[1], 300)] as [string, string]) : null))
  const seeAlso = [...new Set(list(a.seeAlso, 20, (v) => (typeof v === 'string' && /^[a-z]+:\S+$/.test(v.trim()) ? v.trim().slice(0, 120) : null)))]
  const media = list(a.media, 6, (v) => {
    const o = (v ?? {}) as { caption?: unknown; prompt?: unknown }
    const prompt = str(o.prompt, 3000)
    return prompt ? { caption: str(o.caption, 300), prompt } : null
  })
  const references = list(a.references, 40, (v) => (typeof v === 'string' && v.trim() ? str(v, 500) : null))
  const articles = (g.chronicleArticles ??= [])
  const seq = (articles.reduce((m, x) => Math.max(m, x.seq), 0)) + 1
  const article = { seq, turn: g.turn, author: player, entityId: id, title: str(a.title, 200) || id, lead, infobox, sections, seeAlso, media, chapters: g.chronicleEntries.length, ...(references.length ? { references } : {}), ...(str(a.request, 300) ? { request: str(a.request, 300) } : {}) }
  const earlier = articles.filter((x) => x.entityId === id).slice(-(ARTICLE_REVISIONS - 1))
  // Pictures players put in carry over to the new revision, frame by frame.
  const before = earlier[earlier.length - 1]
  for (const [i, m] of media.entries()) if (before?.media[i]?.image) (m as { image?: string }).image = before.media[i].image
  g.chronicleArticles = [...articles.filter((x) => x.entityId !== id), ...earlier, article]
  g.lastEvents.push(`The encyclopedia has an article on “${article.title}”.`)
}

/**
 * Keep the annals of one stretch of play (chronicleAnnals.ts): narrative
 * only, never read by the rules. Shaped and capped here; the stretch must
 * start where the annals stopped and the entries must tell events in it.
 */
function writeAnnals(ctx: Ctx, a: Extract<GameAction, { type: 'CHRONICLE_ANNALS' }>): void {
  const g = ctx.g
  const from = g.annalsThroughEvent ?? 0
  const through = Number(a.coversThroughEvent)
  const last = g.chronicle[g.chronicle.length - 1]?.seq ?? 0
  if (!Number.isInteger(through) || through <= from) fail(`The annals already reach event ${from}.`)
  if (through > last) fail('The game record is shorter than these annals (a move was taken back).')
  const str = (x: unknown, max: number) => String(x ?? '').trim().slice(0, max)
  const idList = (x: unknown, re: RegExp) => [...new Set((Array.isArray(x) ? x : []).filter((v): v is string => typeof v === 'string' && re.test(v.trim())).map((v) => v.trim().slice(0, 120)))].slice(0, 40)
  const have = new Set((g.annals ?? []).map((e) => e.id))
  const entries = (Array.isArray(a.entries) ? a.entries : []).slice(0, MAX_ANNAL_ENTRIES).map((e) => {
    const events = [...new Set((Array.isArray(e?.events) ? e.events : []).map(Number).filter((n) => Number.isInteger(n) && n > from && n <= through))].sort((x, y) => x - y)
    const text = str(e?.text, MAX_ANNAL_TEXT)
    if (!events.length || !text) fail('Every annal entry tells at least one event of this stretch, in words.')
    // An arc entry (ambition, custom, result: chronicleArcs.ts) keeps its own id, anchored to its event.
    const arc = /^annal:(\d+):(ambition|custom|result):([a-z0-9]+)$/.exec(String(e?.id ?? ''))
    const id = arc && Number(arc[1]) === events[0] ? arc[0] : `annal:${events[0]}`
    if (have.has(id)) fail(`${id} is already in the annals.`)
    have.add(id)
    const turn = g.chronicle.find((x) => x.seq === events[0])?.turn ?? g.turn
    const meta: AnnalMeta = { pass: 'annals', writtenAtTurn: g.turn, knewThroughTurn: g.chronicle.find((x) => x.seq === through)?.turn ?? g.turn, throughEvent: through, guide: ANNALS_GUIDE_VERSION, ...(a.auto ? { mode: 'one-call' } : {}) }
    return { id, turn, events, year: str(e.year, 60), place: str(e.place, 300), text, entities: idList(e.entities, /^[a-z]+:\S+$/), knownTo: idList(e.knownTo, /^empire:\S+$/), followsFrom: idList(e.followsFrom, /^annal:\d+(:(ambition|custom|result):[a-z0-9]+)?$/), ...(idList(e.serves, /^annal:\d+:ambition:[a-z0-9]+$/).length ? { serves: idList(e.serves, /^annal:\d+:ambition:[a-z0-9]+$/) } : {}), meta }
  })
  g.annals = [...(g.annals ?? []), ...entries]
  g.annalsThroughEvent = through
  const ledger = str(a.ledger, MAX_LEDGER)
  if (ledger) g.annalsLedger = ledger
  g.lastEvents.push(`The annals reach event ${through} (${entries.length} ${entries.length === 1 ? 'entry' : 'entries'}).`)
}

/**
 * Add the arc entries (ambitions, customs, results: chronicleArcs.ts) that
 * annals written before them lack, beside the annals, which stay as they are;
 * and tie written deeds to the ambitions they served. Narrative only.
 */
function writeArcs(ctx: Ctx, a: Extract<GameAction, { type: 'CHRONICLE_ARCS' }>): void {
  const g = ctx.g
  const written = g.annalsThroughEvent ?? 0
  const str = (x: unknown, max: number) => String(x ?? '').trim().slice(0, max)
  const idList = (x: unknown, re: RegExp) => [...new Set((Array.isArray(x) ? x : []).filter((v): v is string => typeof v === 'string' && re.test(v.trim())).map((v) => v.trim().slice(0, 120)))].slice(0, 40)
  const have = new Set((g.annals ?? []).map((e) => e.id))
  const arcRe = /^annal:(\d+):(ambition|custom|result):([a-z0-9]+)$/
  const entries = (Array.isArray(a.entries) ? a.entries : []).slice(0, MAX_ANNAL_ENTRIES).map((e) => {
    const m = arcRe.exec(String(e?.id ?? ''))
    const text = str(e?.text, MAX_ANNAL_TEXT)
    const seq = m ? Number(m[1]) : 0
    const event = g.chronicle.find((x) => x.seq === seq)
    if (!m || !event || seq > written || !text) fail('Each entry is an ambition, custom or result for a turn the annals have written, in words.')
    if (have.has(m![0])) fail(`${m![0]} is already in the annals.`)
    have.add(m![0])
    const meta: AnnalMeta = { pass: 'annals', writtenAtTurn: g.turn, knewThroughTurn: g.chronicle.find((x) => x.seq === written)?.turn ?? g.turn, throughEvent: written, guide: ANNALS_GUIDE_VERSION, mode: 'backfill' }
    return { id: m![0], turn: event!.turn, events: [seq], year: str(e.year, 60), place: str(e.place, 300), text, entities: idList(e.entities, /^[a-z]+:\S+$/), knownTo: idList(e.knownTo, /^empire:\S+$/), followsFrom: idList(e.followsFrom, /^annal:\d+(:(ambition|custom|result):[a-z0-9]+)?$/), meta }
  })
  if (!entries.length && !(a.serves ?? []).length) fail('Nothing to add.')
  const all: AnnalEntry[] = [...(g.annals ?? []), ...entries].sort((x, y) => x.events[0] - y.events[0] || Number(arcRe.test(x.id)) - Number(arcRe.test(y.id)))
  const ambitions = new Set(all.filter((x) => /:ambition:/.test(x.id)).map((x) => x.id))
  const served = new Map<string, Set<string>>()
  for (const s of (Array.isArray(a.serves) ? a.serves : []).slice(0, 400)) {
    const entry = String(s?.entry ?? '')
    if (!ambitions.has(String(s?.ambition)) || arcRe.test(entry) || !all.some((x) => x.id === entry)) continue
    served.set(entry, (served.get(entry) ?? new Set()).add(String(s.ambition)))
  }
  // Written entries are copied, never changed in place: only their links grow.
  g.annals = all.map((x) => (served.has(x.id) ? { ...x, serves: [...new Set([...(x.serves ?? []), ...served.get(x.id)!])] } : x))
  g.lastEvents.push(`The annals gain ${entries.length} ${entries.length === 1 ? 'entry' : 'entries'} on the peoples’ ambitions, customs and results.`)
}

/**
 * Keep one expansion pass of an empire's meta-annal (chronicleSources.ts):
 * the critique's points and the sources that came to light. Narrative only;
 * the annals themselves never change. Sources must attach to entries of the
 * annals; the pass must move the empire's window forward.
 */
function writeSources(ctx: Ctx, a: Extract<GameAction, { type: 'CHRONICLE_SOURCES' }>): void {
  const g = ctx.g
  const empire = String(a.subject ?? '')
  if (!/^(empire|char|area|leader):\S+$/.test(empire)) fail('Sources belong to the annals of an empire, a person or a place.')
  const done = g.annalsSourcedThrough?.[empire] ?? 0
  const through = Number(a.throughTurn)
  const layer = a.layer === undefined ? 1 : Number(a.layer)
  const asked = typeof a.asked === 'string' ? a.asked.trim().slice(0, 600) : ''
  const deepest = Math.max(0, ...[...(g.annalSources ?? []), ...(g.annalCritiques ?? [])].filter((x) => x.subject === empire && x.meta?.mode !== 'player').map((x) => x.meta?.layer ?? 1))
  if (a.asked !== undefined) {
    // A player's question (Lior, 9 Dec 2026): answered beside the windows, moving none.
    if (!asked) fail('A question needs its text.')
    if (!Number.isInteger(layer) || layer < 1 || layer > Math.max(1, deepest)) fail('A question’s sources sit in a layer that exists.')
  } else if (layer > 1) {
    // A deeper layer: the turns already reinforced, again, one layer at a time.
    if (!Number.isInteger(layer) || layer !== Math.max(1, deepest) + 1 || deepest < 1) fail(`The next layer of the ${empire} sources is ${Math.max(1, deepest) + 1}.`)
    if (through !== done) fail(`A deeper layer covers the turns already reinforced (through turn ${done}).`)
  } else if (!Number.isInteger(through) || through <= done) fail(`The ${empire} annals are already critiqued through turn ${done}.`)
  const annals = new Set((g.annals ?? []).map((x) => x.id))
  const points = (Array.isArray(a.points) ? a.points : []).slice(0, MAX_POINTS_PER_PASS)
  const sources = (Array.isArray(a.sources) ? a.sources : []).slice(0, MAX_SOURCES_PER_PASS)
  for (const s of sources) if (!s?.text || !Array.isArray(s.attachesTo) || !s.attachesTo.some((x) => annals.has(x))) fail('Every source reads with an entry of the annals.')
  const taken = new Set([...(g.annalSources ?? []).map((x) => x.id), ...(g.annalCritiques ?? []).map((x) => x.id)])
  for (const x of [...points, ...sources]) if (taken.has(x.id)) fail(`${x.id} is already kept.`)
  g.annalCritiques = [...(g.annalCritiques ?? []), ...points.map((p) => ({ ...p, subject: empire, problem: String(p.problem).slice(0, 600) }))]
  g.annalSources = [...(g.annalSources ?? []), ...sources.map((s) => ({ ...s, subject: empire, text: String(s.text).slice(0, MAX_SOURCE_TEXT) }))]
  if (layer === 1 && !asked) g.annalsSourcedThrough = { ...(g.annalsSourcedThrough ?? {}), [empire]: through }
  g.lastEvents.push(`New sources came to light about the annals (${sources.length} ${sources.length === 1 ? 'source' : 'sources'}).`)
}

/**
 * Delete sources or critique points (Lior, 9 Dec 2026: wherever an LLM
 * generates something, it can be deleted or regenerated). With `reopenFrom`,
 * everything the empire's passes made from that turn on goes and its window
 * reopens there, so the pass can be written again. The annals are untouched.
 */
function deleteSources(ctx: Ctx, a: Extract<GameAction, { type: 'CHRONICLE_SOURCES_DELETE' }>): void {
  const g = ctx.g
  const empire = String(a.subject ?? '')
  const ids = new Set(Array.isArray(a.ids) ? a.ids : [])
  const from = a.reopenFrom === undefined ? null : Number(a.reopenFrom)
  if (from !== null && (!Number.isInteger(from) || from < 1)) fail('Reopen from a turn.')
  const layerFrom = a.layerFrom === undefined ? null : Number(a.layerFrom)
  const goes = (x: { id: string; subject: string; meta?: AnnalMeta }) => ids.has(x.id) || (x.subject === empire && x.meta?.mode !== 'player' && ((from !== null && (x.meta?.passFrom ?? 1) >= from) || (layerFrom !== null && (x.meta?.layer ?? 1) >= layerFrom)))
  const before = (g.annalSources?.length ?? 0) + (g.annalCritiques?.length ?? 0)
  g.annalSources = (g.annalSources ?? []).filter((x) => !goes(x))
  g.annalCritiques = (g.annalCritiques ?? []).filter((x) => !goes(x))
  const removed = before - g.annalSources.length - g.annalCritiques.length
  const done = g.annalsSourcedThrough?.[empire] ?? 0
  if (from !== null && done >= from) g.annalsSourcedThrough = { ...(g.annalsSourcedThrough ?? {}), [empire]: from - 1 }
  else if (!removed) fail('There is nothing to delete.')
  g.lastEvents.push(`${removed} ${removed === 1 ? 'source was' : 'sources and critique points were'} set aside.`)
}

/**
 * Keep a short story of one event (chronicleStories.ts; Lior, 9 Dec 2026).
 * Narrative only: it tells an entry of the annals, and is made from entries
 * and sources the game has.
 */
function writeStory(ctx: Ctx, player: PlayerId, a: Extract<GameAction, { type: 'CHRONICLE_STORY' }>): void {
  const g = ctx.g
  const str = (x: unknown, max: number) => String(x ?? '').trim().slice(0, max)
  const annals = new Set((g.annals ?? []).map((x) => x.id))
  if (!annals.has(a.event)) fail('A story tells an entry of the annals.')
  const known = new Set([...annals, ...(g.annalSources ?? []).map((x) => x.id)])
  const items = [...new Set([a.event, ...(Array.isArray(a.items) ? a.items : []).map(String).filter((x) => known.has(x))])].slice(0, 200)
  const text = str(a.text, MAX_STORY_TEXT)
  if (!text) fail('The story is empty.')
  const n = a.narrator ?? { kind: 'invented' }
  const narrator: StoryNarrator = n.kind === 'named' && n.id ? { kind: 'named', id: str(n.id, 80) } : { kind: 'invented', ...(n.vantage ? { vantage: str(n.vantage, 40) } : {}) }
  const stories = (g.chronicleStories ??= [])
  const seq = stories.reduce((m, x) => Math.max(m, x.seq), 0) + 1
  const title = str(a.title, 200) || 'Untitled'
  stories.push({
    seq,
    turn: g.turn,
    author: player,
    event: a.event,
    ...(a.focus ? { focus: str(a.focus, 400) } : {}),
    style: str(a.style, 40),
    narrator,
    ...(typeof a.roll === 'number' && a.roll > 0 ? { roll: Math.floor(a.roll) } : {}),
    title,
    teller: { name: a.teller?.name ? str(a.teller.name, 80) : null, who: str(a.teller?.who, 300) },
    text,
    liberties: (Array.isArray(a.liberties) ? a.liberties : []).map((x) => str(x, 300)).filter(Boolean).slice(0, 30),
    items,
    references: (Array.isArray(a.references) ? a.references : []).map(String).filter((x) => items.includes(x)),
    guide: STORY_GUIDE_VERSION,
  })
  g.lastEvents.push(`A story was told of the annals: “${title}”.`)
}

function deleteStory(ctx: Ctx, seq: number): void {
  const g = ctx.g
  if (!(g.chronicleStories ?? []).some((x) => x.seq === seq)) fail('There is no such story.')
  g.chronicleStories = g.chronicleStories!.filter((x) => x.seq !== seq)
  g.lastEvents.push('A story was deleted.')
}

/**
 * Keep a podcast episode written from the annals (chroniclePodcast.ts;
 * Lior, 9 Dec 2026). Narrative only. It must be made from entries of the
 * annals; its references are among the items it was given.
 */
function writePodcast(ctx: Ctx, player: PlayerId, a: Extract<GameAction, { type: 'CHRONICLE_PODCAST' }>): void {
  const g = ctx.g
  const str = (x: unknown, max: number) => String(x ?? '').trim().slice(0, max)
  const annals = new Set((g.annals ?? []).map((x) => x.id))
  const known = new Set([...annals, ...(g.annalSources ?? []).map((x) => x.id)])
  const items = [...new Set((Array.isArray(a.items) ? a.items : []).map(String).filter((x) => known.has(x)))].slice(0, 400)
  if (!items.some((x) => annals.has(x))) fail('An episode is made from entries of the annals.')
  const lines = (Array.isArray(a.lines) ? a.lines : []).slice(0, MAX_PODCAST_LINES).map((l) => ({ speaker: str(l?.speaker, 40) || 'Host', text: str(l?.text, 3000) })).filter((l) => l.text)
  if (!lines.length) fail('The episode has no lines.')
  const request = str(a.request, 600)
  if (!request) fail('What was the episode asked about?')
  const podcasts = (g.chroniclePodcasts ??= [])
  const seq = podcasts.reduce((m, x) => Math.max(m, x.seq), 0) + 1
  const title = str(a.title, 200) || request.slice(0, 80)
  podcasts.push({ seq, turn: g.turn, author: player, request, title, description: str(a.description, 600), lines, items, references: (Array.isArray(a.references) ? a.references : []).map(String).filter((x) => items.includes(x)), guide: PODCAST_GUIDE_VERSION })
  g.lastEvents.push(`A podcast episode was made from the annals: “${title}”.`)
}

function deletePodcast(ctx: Ctx, seq: number): void {
  const g = ctx.g
  if (!(g.chroniclePodcasts ?? []).some((x) => x.seq === seq)) fail('There is no such episode.')
  g.chroniclePodcasts = g.chroniclePodcasts!.filter((x) => x.seq !== seq)
  g.lastEvents.push('A podcast episode was deleted.')
}

/**
 * The table's chronicle settings: empire identities on or off
 * (chronicleIdentities.ts); empires' annals reinforced with sources after
 * each round, or not (chronicleSources.ts); records and their keepers on or
 * off (chronicleRecords.ts); how each step calls Claude (chronicleClaude.ts).
 * Narrative only.
 */
function chronicleSettings(ctx: Ctx, a: Extract<GameAction, { type: 'CHRONICLE_SETTINGS' }>): void {
  const g = ctx.g
  if (typeof a.identities === 'boolean') {
    const identities = a.identities
    if (identities === !g.chronicleIdentitiesOff) fail(identities ? 'Empire identities are already on.' : 'Empire identities are already off.')
    if (identities) delete g.chronicleIdentitiesOff
    else g.chronicleIdentitiesOff = true
    g.lastEvents.push(identities ? 'Empire identities are on in the chronicle.' : 'Empire identities are off in the chronicle.')
  } else if (typeof a.autoSources === 'boolean') {
    const on = a.autoSources
    if (on === !g.annalSourcesAutoOff) fail(on ? 'Empires’ annals are already reinforced after each round.' : 'Empires’ annals are already left alone after each round.')
    if (on) delete g.annalSourcesAutoOff
    else g.annalSourcesAutoOff = true
    g.lastEvents.push(on ? 'Empires’ annals are reinforced with sources after each round.' : 'Empires’ annals are no longer reinforced after each round.')
  } else if (typeof a.records === 'boolean') {
    const on = a.records
    if (on === !g.annalRecordsOff) fail(on ? 'Records are already on.' : 'Records are already off.')
    if (on) delete g.annalRecordsOff
    else g.annalRecordsOff = true
    g.lastEvents.push(on ? 'Records and their keepers are on in the chronicle: lost records hide their sources.' : 'Records and their keepers are off in the chronicle: every source is kept.')
  } else if (a.claude && typeof a.claude === 'object') {
    const settings = cleanClaudeSettings(a.claude)
    if (JSON.stringify(settings) === JSON.stringify(cleanClaudeSettings(g.chronicleClaude))) fail('The chronicle’s Claude settings are already so.')
    if (Object.keys(settings).length) g.chronicleClaude = settings
    else delete g.chronicleClaude
    g.lastEvents.push(`The chronicle’s Claude settings: ${claudeSettingsText(g.chronicleClaude)}.`)
  } else fail('Which setting?')
}

/**
 * Start the chronicle over: no chapters, retellings or articles, the notebook back to
 * its template. The game record and the players' notes stay, so the next
 * chapter covers the whole game from its first event.
 */
function clearChronicle(ctx: Ctx, player: PlayerId, only?: 'chapters' | 'annals'): void {
  const g = ctx.g
  if (only === 'annals') {
    // The annals only (Lior, 8 Dec 2026): written again from the first event; the chapters already told stay.
    if (!g.annals?.length && g.annalsLedger === undefined && !g.annalsThroughEvent) fail('There are no annals to clear.')
    delete g.annals
    delete g.annalsThroughEvent
    delete g.annalsLedger
    delete g.annalCritiques
    delete g.annalSources
    delete g.chroniclePodcasts
    delete g.chronicleStories
    delete g.annalsSourcedThrough
    g.lastEvents.push(`${ctx.names[player] ?? player} cleared the annals (the chapters stay).`)
    return
  }
  if (only === 'chapters') {
    // The chapters only: the annals stay, so the chapters can be told again from them (chronicleAnnals.ts storyAnnals).
    if (!g.chronicleEntries.length && !g.chronicleRetellings?.length && (g.chronicleNotebook ?? NOTEBOOK_TEMPLATE) === NOTEBOOK_TEMPLATE) fail('There are no chapters to clear.')
    g.chronicleEntries = []
    if (g.chronicleRetellings) g.chronicleRetellings = []
    g.chronicleNotebook = NOTEBOOK_TEMPLATE
    g.lastEvents.push(`${ctx.names[player] ?? player} cleared the chapters (the annals stay).`)
    return
  }
  if (!g.chronicleEntries.length && !g.chronicleRetellings?.length && !g.chronicleArticles?.length && !g.annals?.length && (g.chronicleNotebook ?? NOTEBOOK_TEMPLATE) === NOTEBOOK_TEMPLATE) fail('The chronicle is already empty.')
  g.chronicleEntries = []
  if (g.chronicleRetellings) g.chronicleRetellings = []
  if (g.chronicleArticles) g.chronicleArticles = []
  delete g.annals
  delete g.annalsThroughEvent
  delete g.annalsLedger
  delete g.annalCritiques
  delete g.annalSources
  delete g.chroniclePodcasts
  delete g.chronicleStories
  delete g.annalsSourcedThrough
  g.chronicleNotebook = NOTEBOOK_TEMPLATE
  g.lastEvents.push(`${ctx.names[player] ?? player} cleared the chronicle.`)
}

/** Replace the chronicle notebook (chronicleGuide.ts): Claude's update with a chapter, or a player's edit. */
function writeNotebook(ctx: Ctx, player: PlayerId, text: string): void {
  const body = String(text ?? '').trim()
  if (!body) fail('The notebook is empty.')
  if (body.length > MAX_TEXT * 3) fail('That notebook is too long.')
  ctx.g.chronicleNotebook = body
  ctx.g.lastEvents.push(`${ctx.names[player] ?? player} update the chronicle notebook.`)
}

// ---------------------------------------------------------------- concede

/** A player concedes with two or more others still in: from rules version 24 engine/leave.ts, before it the rest of this function. */
function eliminate(state: GameState, playerId: PlayerId, random: Random): GameState {
  const ctx = contextFor(state, random)
  ctx.seats = state.turnOrder.filter((p) => p !== playerId)
  const g = ctx.g
  g.lastEvents = []
  if (g.tidyEnds) {
    const before = state.players.map((p) => p.id).filter((p) => p === playerId || ctx.seats.includes(p))
    leaveGame(ctx, playerId, before, { passReaction: (c, p) => answerReaction(c, p, undefined), passWindow: passOn })
    sweepTributes(ctx)
    discardSpentArtefacts(ctx)
    dropPointlessChoices(ctx)
    settleStackTops(g)
    return withEnvelope({ ...state, turnOrder: ctx.seats }, g)
  }
  for (const e of Object.values(g.empires)) if (e.owner === playerId) discardEmpire(ctx, e, `${ctx.names[playerId] ?? playerId} left the game`)
  g.markers = g.markers.filter((m) => m.owner !== playerId || m.flipped)
  const s = g.step
  if ('waiting' in s && Array.isArray(s.waiting)) {
    s.waiting = s.waiting.filter((p) => p !== playerId)
  }
  if (g.firstPlayer === playerId) g.firstPlayer = ctx.seats[0]
  const stuck = pendingOf(g).includes(playerId) || (('waiting' in s) && s.waiting.length === 0)
  if (stuck) {
    if (s.kind === 'flip') {
      s.passed = [...s.passed, playerId]
      advanceFlip(ctx)
    } else if ('marker' in s && s.marker) {
      const marker = g.markers.find((m) => m.id === s.marker)
      if (marker) finishMarker(ctx, marker)
      else g.ended = { reason: `${ctx.names[playerId] ?? playerId} left mid-action.` }
    } else {
      g.ended = { reason: `${ctx.names[playerId] ?? playerId} left the game.` }
    }
  }
  if (g.ended && g.step.kind !== 'gameOver') finishGame(ctx)
  return withEnvelope({ ...state, turnOrder: ctx.seats }, g)
}

// ---------------------------------------------------------------- redaction

const HIDDEN_CARD = 0

export function redact(state: GameState, viewer: PlayerId | null): GameData {
  // The map is shared, as in every action's copy (cloneGame): nothing here
  // hides any of it, and it is the biggest part of the game to copy per viewer.
  const g = cloneGame(state.game)
  if (state.status === 'completed') return g
  for (const p of Object.values(g.players)) {
    if (p.id === viewer) continue
    p.hand = p.hand.map(() => HIDDEN_CARD)
    p.extraMarkers = p.extraMarkers.map(() => 'wild')
    if (g.gloryBank !== null) p.glory = -1
  }
  if (g.subdecks) for (const [p, cards] of Object.entries(g.subdecks)) if (p !== viewer) g.subdecks[p] = cards.map(() => HIDDEN_CARD)
  for (const m of g.markers) {
    if (m.owner !== viewer && !m.flipped) {
      m.face = 'wild'
      m.hidden = true
      delete m.plan
    }
  }
  for (const [prompt, byPlayer] of Object.entries(g.secrets)) {
    g.secrets[prompt] = Object.fromEntries(Object.entries(byPlayer).filter(([p]) => p === viewer))
  }
  g.peeks = g.peeks.filter((pk) => pk.player === viewer)
  g.journal = g.journal.filter((n) => !n.private || n.author === viewer)
  if (g.stances) g.stances = g.stances.filter((x) => !x.private || x.author === viewer)
  if (g.gloryBank !== null) g.lastHarvest = null
  const s = g.step
  if (s.kind === 'trade') {
    const t = s.trade
    if (t.waiting.length) for (const [k, cards] of Object.entries(t.cards)) {
      const owner = k === 'deck' ? null : g.empires[k]?.owner
      if (owner !== viewer) t.cards[k] = cards.map(() => HIDDEN_CARD)
    }
    if (t.scientistDraw && g.empires[t.empireId]?.owner !== viewer && t.result?.winner !== null && g.empires[String(t.result?.winner)]?.owner !== viewer) t.scientistDraw = t.scientistDraw.map(() => HIDDEN_CARD)
  }
  if (s.kind === 'conflicts' && s.conflict && (s.conflict.sub === 'redraw' || s.conflict.sub === 'commit')) {
    for (const side of [s.conflict.active, s.conflict.defender]) {
      if (side.player === viewer) continue
      side.card = null
      // What the other side committed, and its front line, stay secret until both have committed (06.034).
      side.committed = []
      delete side.front
      side.tactician = false
    }
  }
  // The cards picked for an assassination stay secret until both are kept (Assassins, c109).
  if (s.kind === 'civilise' && s.assassination) {
    for (const side of [s.assassination.assassin, s.assassination.target]) if (side.player !== viewer && side.card !== null) side.card = HIDDEN_CARD
  }
  // The cadence markers lie face-down until the End of turn: only the First player, who set them, knows them (option 9).
  if (g.cadence && cadenceHidden(g) && g.firstPlayer !== viewer) g.cadence = { noProgress: 'wild', noProgressIfTradeNeg: 'wild', extraIfTradeHigh: 'wild' }
  // Cards on the table are face-down until used.
  g.table = g.table.map(() => HIDDEN_CARD)
  // Only the top counter of another player's stack shows (the rest keep their count, not their type) —
  // except in a conflict being fought, where both armies are on the table.
  const fighting = s.kind === 'conflicts' && s.conflict ? s.conflict.area : null
  for (const u of Object.values(g.units)) {
    if (u.empireId === 'kingdom' || g.empires[u.empireId]?.owner === viewer) continue
    // Which coast a ship lies on is its owner's to know (Lior, 25 Dec 2026).
    delete u.coast
    if (u.area === fighting) continue
    const top = stackOf(g, u.area, u.empireId)[0]
    if (u.aboard || top?.id !== u.id) {
      u.type = HIDDEN_UNIT
      u.mp = 0
    }
  }
  return g
}

function actionPrompt(a: GameAction): number | null {
  return 'prompt' in a && typeof a.prompt === 'number' ? a.prompt : null
}

/** Whether the cadence markers are still face-down: until the End of turn begins. */
function cadenceHidden(g: GameData): boolean {
  if (g.step.kind === 'cadenceChoice' || g.step.kind === 'buyGlory' || g.step.kind === 'gameOver') return false
  return g.window?.moment !== 'freeProgress' && g.window?.moment !== 'harvest'
}

export function actionIsSecret(entry: LoggedAction, state: GameState, viewer: PlayerId | null): boolean {
  if (state.status === 'completed') return false
  const a = entry.action as GameAction
  if (a.playerId === viewer) return false
  if ((a.type === 'NOTE' || a.type === 'STANCE') && a.private) return true
  // What a Wild card really is stays as secret as its face.
  if (a.type === 'WILD_PLAN') return true
  // This turn's cadence markers, face-down until the End of turn: told by the turn, never by the faces, or an older
  // entry with the same three would turn secret again and give them away. One that was undone stays secret too.
  if (a.type === 'PLACE_CADENCE') return entry.turn >= state.game.turn && cadenceHidden(state.game)
  // What a player builds or modernises goes into a stack the others see only the top of.
  if (state.hiddenInformationEnabled && (a.type === 'BUILD' || a.type === 'MODERNISE' || a.type === 'REFORM')) return true
  if (state.hiddenInformationEnabled && a.type === 'CIVILISE' && a.parts.some((x) => x.type === 'MODERNISE' || x.type === 'REFORM')) return true
  if (state.hiddenInformationEnabled && a.type === 'BUILD_PLAN' && a.parts.some((x) => x.type === 'BUILD')) return true
  const prompt = actionPrompt(a)
  return prompt !== null && state.game.openPrompts.includes(prompt)
}

// ---------------------------------------------------------------- description

const PHASE_LABEL: Record<string, string> = {
  setup: 'Setting up',
  markers: 'Placing action markers',
  start: 'Start empire',
  production: 'Production',
  trade: 'Trade',
  manoeuvre: 'Manoeuvre',
  destiny: 'Destiny',
  civilise: 'Civilise',
  discard: 'Discard empire',
  harvest: 'Harvest glory',
  flip: 'Flipping markers',
  over: 'Game over',
}

function describe(action: GameAction, before: GameState, after: GameState): ActionDescription {
  const who = before.players.find((p) => p.id === action.playerId)?.displayName ?? action.playerId
  const since = before.game.chronicle.at(-1)?.seq ?? 0
  const plays = new Map(after.game.chronicle.slice(after.game.chronicle.findLastIndex((e) => e.seq <= since) + 1).filter((e) => e.kind === 'event').map((e) => [e.text, playedText(e)]))
  const events = after.game.lastEvents.map((x) => plays.get(x) ?? x)
  const head = events.length ? events.join(' ') : `${who}: ${action.type.toLowerCase().replace(/_/g, ' ')}.`
  const area = (id: string) => before.game.map.areas.find((x) => x.id === id)?.name ?? id
  const redacted =
    action.type === 'BUILD'
      ? `${who} built ${action.count ?? 1} unit${(action.count ?? 1) === 1 ? '' : 's'} in ${area(action.area)}.`
      : action.type === 'MODERNISE' || action.type === 'REFORM'
        ? `${who} ${action.type === 'REFORM' ? 'reformed' : 'modernised'} ${action.unitIds.length} unit${action.unitIds.length === 1 ? '' : 's'}.`
        : action.type === 'BUILD_PLAN' && action.parts.some((x) => x.type === 'BUILD')
          ? `${who} built ${action.parts.reduce((n, x) => n + (x.type === 'BUILD' ? (x.count ?? 1) : 0), 0)} unit(s) in ${[...new Set(action.parts.filter((x) => x.type === 'BUILD').map((x) => area(x.area)))].join(', ')}.`
        : action.type === 'CIVILISE' && action.parts.some((x) => x.type === 'MODERNISE' || x.type === 'REFORM')
          ? `${who} civilised, modernising or reforming ${action.parts.reduce((n, x) => n + (x.type === 'MODERNISE' || x.type === 'REFORM' ? x.unitIds.length : 0), 0)} unit(s).`
          : action.type === 'WILD_PLAN' || action.type === 'PLACE_CADENCE'
          ? `${who} made a secret choice.`
          : action.type === 'STANCE' && action.private
          ? `${who} set their stances in private.`
          : actionPrompt(action) !== null || (action.type === 'NOTE' && action.private)
          ? `${who} made a secret choice.`
          : undefined
  const data = stepData(action, before.game, after.game)
  return { message: head, redactedMessage: redacted, ...(data ? { data } : {}) }
}

/** What describeAction tells the game log of a step (view/table/gameLog.ts), as ActionDescription.data: nothing secret, only pointers into what everyone sees. */
export interface StepData {
  /** The chronicle events it added, by their numbers: the first and the last. */
  ev?: [number, number]
  /** The empire's action it began: a marker flipped, or a Forum's +1 go. */
  act?: { player: PlayerId; empireId: EmpireId | null; action: ActionKind }
}

function stepData(action: GameAction, before: GameData, after: GameData): StepData | null {
  const was = before.chronicle.at(-1)?.seq ?? 0
  const now = after.chronicle.at(-1)?.seq ?? 0
  const ev = now > was ? { ev: [was + 1, now] as [number, number] } : {}
  if (action.type === 'USE_PLUS_GO') return { ...ev, act: { player: action.playerId, empireId: action.empireId, action: action.as } }
  // Read before the flip: one that ends the turn (the last marker) leaves no marker to read. The step names the action, a Wild card's too.
  const marker = action.type === 'FLIP' ? before.markers.find((m) => m.id === action.markerId) : undefined
  if (marker && before.step.kind === 'flip') return { ...ev, act: { player: marker.owner, empireId: marker.empireId, action: before.step.action } }
  return now > was ? ev : null
}

// ---------------------------------------------------------------- definition

/**
 * Rules versions. Version 2 puts the empire specials in force (the CE table,
 * data/cards/ce/specials.ts): `setup` marks the game (`GameData.specials`)
 * and the engine reads specials through `specialsOf` (engine/query.ts).
 * Version 1 had them as text only. Version 3 makes the CE cards whose 'no
 * cities' icon carries no age (c7 Aryans, c59 Cimmerians, c94 Early Finns,
 * c106 Medes, c116 Thracians) Barbarian in every age (13.009: no upkeep, no
 * cities or forts, no capital) — `GameData.barbarianIcons`; under 1 and 2
 * they were never Barbarian. Version 4 stops a stack that moved into another
 * empire's units where it is until the conflict is fought: a later move in
 * the same pass may take it on only as it could have passed through (06.017,
 * twice as many units) — `GameData.stopAtConflict`; under 1-3 such a stack
 * could walk on before the battle. Version 6 forbids passing through a land
 * area the stack would leave empty — each area moved through keeps one of
 * the empire's units, unless an Explorer goes along (06.021, 06.007) —
 * `GameData.leaveBehind`; under 1-4 only the area a move started from had to
 * keep one. Version 5 was reserved for the card events and never shipped.
 * Version 7 puts the CE card events in force at the player's own moments
 * (engine/cardEvents.ts, data/cards/ce/events.ts) and lets events be played
 * in their own Start empire set-up and Production — `GameData.cardEvents`;
 * under 1-6 CE events are text only. Version 8 puts the rest of the CE
 * empire specials and every immediate-glory box in force — Pirate State's
 * prize ships, Free / Successor State inheritance, Phoenician bribes, Celtic
 * chariot riders, democracy at start (RULES.md AMBIG-17) —
 * `GameData.moreSpecials`; under 1-7 they are text only. Version 9 adds the
 * own-moment events that needed new engine work (New Dynasty, Flood, Plague,
 * Union, Vizier, …; engine/cardEventsMore.ts) — `GameData.moreCardEvents`;
 * under 7-8 those stay text only. Version 10 puts the age 2-7 specials in
 * force — Saxon ships, Numidian cavalry swap, repeat Dalai Lama / Il Papa,
 * Vietnamese evasion, Alaric, Hapsburg marriage, the India / Pakistan / Iran
 * set-up choices, early starts by start area — `GameData.lateSpecials`.
 * Version 11 asks players for what the cards say they choose: Plague's next
 * area is chosen by the player to the left (`GameData.cardAsks`, every play
 * mode), and in a hotseat room the players an event involves may cancel it
 * before it takes effect (`GameData.reactions`, engine/reactions.ts).
 * Version 12 asks the rest of the reactions in hotseat rooms (Strange Omen on
 * an artefact being played, …; `GameData.moreReactions`). Version 13 adds the
 * deep ones (Blowback, Intervention, Infiltration, …; `GameData.deepReactions`).
 * Version 14 scores the cards' area glory icons as printed — the first
 * transcription had land and total areas swapped on most cards
 * (`GameData.printedAreaIcons`, data/cards/ce/gloryBeforeV14.ts). Version 15
 * asks a card only when it could matter: Rout as a side retreats, not before
 * every round (`GameData.tighterAsks`, RULES.md AMBIG-24). Version 16 offers
 * Friendly Natives and Loyal Satrap once the empire to start is chosen, on
 * its start areas (`GameData.chosenStart`, RULES.md AMBIG-25). Version 17
 * leaves temples on the map until an empire destroys one, a discarded
 * empire's included (`GameData.templesStay`, RULES.md AMBIG-29). Version 18
 * offers Shooting Star once the empire to start is chosen, before it sets up
 * (`GameData.starAfterChoice`, RULES.md AMBIG-30). Version 19 gives a
 * new game's map the borders its first digitisation missed, the Black Sea to
 * the Eastern Mediterranean (`LATE_BORDERS`, RULES.md AMBIG-31). Version 20
 * limits neutral kingdoms to the box's black kingdom counters
 * (`GameData.kingdomPool`, RULES.md AMBIG-32). Version 21 takes a
 * discarded empire's forts off the map, kingdom or not
 * (`GameData.discardForts`, RULES.md AMBIG-33). Version 22 offers Crack
 * Trader once the trade partner is chosen (`GameData.crackTraderAtTrade`,
 * RULES.md AMBIG-34). Version 23 commits a side's only unit left in a
 * conflict when that is all it could do (`GameData.loneCommit`, RULES.md
 * AMBIG-35). Version 24 leaves nothing over when a battle, a Great Temple or
 * a player's part in the game ends (`GameData.tidyEnds`, RULES.md AMBIG-36).
 * Version 25 counts Totaler Krieg, Kamikaze and Treason! in a quick conflict
 * and offers through Infiltration only what can be played
 * (`GameData.exactCards`, RULES.md AMBIG-37). Version 26 joins the Pillars of
 * Hercules to the Western Mediterranean on a new game's map (`LATE_BORDERS`,
 * RULES.md AMBIG-38). Version 27 halves the front value in the conflict
 * disorder bonus when the side's front values are halved
 * (`GameData.halvedDisorder`, RULES.md AMBIG-39). Version 28 no longer asks
 * the trader for a card before they choose the partner: they play it there
 * (`GameData.tradeCardsAtPartner`, RULES.md AMBIG-40). Version 29 puts the
 * last three artefacts in force, General AI, Internet and Social Media
 * (`GameData.lastArtefacts`, RULES.md AMBIG-41). Version 30 passes a Heresy
 * vote on a card of 0 without asking (`GameData.zeroHeresyPasses`, RULES.md
 * AMBIG-42). Version 31 pays an undisordered holy site also to an empire
 * without a temple that counts (`GameData.sitesWithoutTemple`, RULES.md
 * AMBIG-43). Version 32 asks nobody for a card before their own Production,
 * Manoeuvre or Destiny: they play it while planning the action
 * (`GameData.cardsInPlan`, RULES.md AMBIG-44). Version 33 has one counter of
 * each blue artefact, and governments and religions that never run out
 * (`GameData.boxCounters`, RULES.md AMBIG-2). Version 34 limits the green
 * artefacts to the box's counters (`GameData.greenCounters`, RULES.md
 * AMBIG-2). Version 35 has one counter of each red artefact
 * (`GameData.oneRedCounter`, RULES.md AMBIG-2). Version 36 takes the markers of
 * an ended Peace treaty and of a Great Temple whose religion fewer than two
 * empires share off the map (`GameData.spentArtefacts`, RULES.md AMBIG-45).
 * Version 37 puts a Peace treaty's marker in both empires, the second another
 * player's and within Range (`GameData.printedTreaty`, RULES.md AMBIG-46), and
 * gives two counter sets the unit counter they were short
 * (`GameData.manifestUnits`, RULES.md AMBIG-47).
 * Version 38 adds the borders of the Tasman Sea and New Zealand the CE map
 * lacked (LATE_BORDERS, engine/map.ts, RULES.md AMBIG-48).
 * Version 39 has an Artist raise its empire's artefacts glory category rather
 * than its count of artefacts (`GameData.artistCategory`, RULES.md AMBIG-49).
 * Version 40 asks no other player, before a Manoeuvre, for a card that could
 * only help the empire moving (`GameData.moverCardsInPlan`, RULES.md AMBIG-50).
 * Version 41 lets no ship cross the land beside a closed canal from sea to sea
 * (`GameData.shipsKeepCoast`, RULES.md AMBIG-51). Version 42 is the same for a
 * new game; a running one that moves to it puts the ships already there on the
 * coast they came from.
 * Version 43 corrects the Cape Basin's borders on the CE map (LATE_BORDERS and
 * FALSE_BORDERS, engine/map.ts, RULES.md AMBIG-52).
 * Version 44 has Christianity disorder the capital of an empire that gains it
 * (`GameData.christianityUnrest`, RULES.md AMBIG-53).
 * Version 45 gives the defender of a set-up battle no river or invasion bonus
 * left over from an earlier Manoeuvre (`GameData.noStartInvasion`, AMBIG-54).
 * Version 46 gives every option 16 artefact the effects the living rules of
 * 13 May 2026 print (`GameData.printedArtefacts`, RULES.md AMBIG-55).
 * Version 47 makes the Don Basin–Caucasus border a river and joins Mordovia to
 * the Caucasus on the CE map (LATE_RIVERS and LATE_BORDERS, engine/map.ts,
 * RULES.md AMBIG-56).
 * Version 48 makes swapping a religion for Confucianism on conquering
 * Confucian land a discard like any other, with its unrest
 * (`GameData.swapUnrest`, AMBIG-55).
 * Version 49 lets the Ural run on beside Bashkir on the CE map, and the Mekong
 * between Tong King and Burma (LATE_RIVERS, engine/map.ts, RULES.md AMBIG-57).
 * Version 50 joins Cis-Alpine to Illyria on the CE map (LATE_BORDERS,
 * engine/map.ts, RULES.md AMBIG-58).
 * Version 51 corrects the last borders and crossing arrows that differed from
 * the printed CE map (LATE_BORDERS, FALSE_BORDERS and LATE_ARROWS, engine/map.ts,
 * RULES.md AMBIG-59).
 * Version 52 halves the total cost of a Production's units, not each unit's
 * (`GameData.halvedTotals`, AMBIG-61).
 * Version 53 gives an empire whose card has two religious glory categories room
 * for two religions, and lets the units Socialists leave unpaid pay for others
 * (`GameData.printedFaiths`, AMBIG-62).
 * Version 54 fights battles as the living rules and the map's charts print them
 * (`GameData.printedCombat`, AMBIG-63).
 * Version 55 lets events count leaders and spare cities as the Leader Types
 * say, lets neighbours and, for an event on everybody, the whole table answer,
 * and plays a dozen event cards closer to their text (`GameData.printedEvents`,
 * AMBIG-80).
 * Version 56 makes the empire specials and the leaders do what is printed where
 * they still differed (`GameData.printedSpecials`, AMBIG-100).
 * Version 57 counts Harvest glory as the rulebook prints it
 * (`GameData.printedGlory`, AMBIG-120).
 * Version 58 moves units as the living rules and the printed map have it
 * (`GameData.printedMovement`, AMBIG-140).
 * Version 59 removes and causes disorder as the rulebook prints it
 * (`GameData.printedDisorder`, AMBIG-160).
 * Version 60 makes Production and Trade follow the rulebook where they still
 * differed (`GameData.printedProduction` and LATE_TERRAIN, engine/map.ts,
 * AMBIG-180).
 * Version 61 starts empires as their cards and the rulebook print it, and puts a
 * discarded empire's card on the discard pile (`GameData.printedStarts`,
 * AMBIG-200).
 * Version 62 plays the trade cards printed "before the cards are revealed" once
 * the partner is chosen (`GameData.tradeCardsOnTrade`, AMBIG-220).
 * Version 63 has Guerillas cost a unit in every area gained, vacant ones too
 * (`GameData.guerillasEverywhere`, AMBIG-240).
 * Version 64 deals Total History's two gold cards from the empires that can
 * begin a game: not the Pirate, Free and Successor States
 * (`GameData.unconditionalGold`, AMBIG-260).
 * Version 65 lets Infiltration play a Vizier (`GameData.infiltratedVizier`,
 * AMBIG-280).
 * Version 66 keeps a player who has run out of their own colour to one second
 * colour until its three sets are used (`GameData.secondColour`, AMBIG-300).
 * Version 67 deals no age 1 cards beside Total History's two
 * (`GameData.twoAge1Cards`, AMBIG-320).
 * Version 68 refuses an Urbanise in an area whose city a Builder built or
 * improved in the same action (`GameData.oneCityStep`, AMBIG-340).
 * All run from this one code path and all stay registered (`gameDefinitionV1`-`V4`,
 * `V6`-`V67`), so a game replays exactly as it was played.
 */
export const gameDefinition: GameDefinition<GameData, GameOptions, GameAction> = {
  id: 'seven-ages',
  rulesVersion: 68,
  rulesUpdates: { from: UPDATES_FROM, notes: RULES_NOTES, adopt: adoptRules },
  title: '7 Ages',
  turnLabel: 'Turn',
  minPlayers: 2,
  maxPlayers: 7,

  defaultOptions: DEFAULT_GAME_OPTIONS,
  newRoomOptions: NEW_ROOM_OPTIONS,
  normalizeOptions: normalizeGameOptions,
  describeOptions: describeGameOptions,

  setup(lobby: LobbyState<GameOptions>, random: Random) {
    const base = normalizeGameOptions(lobby.options)
    const options = { ...base, ...scenarioOptions(base.scenario) }
    const seats = [...lobby.turnOrder]
    const builtIn = mapFromAssets(lobby.assets, options.map)
    // A room started before version 19 can take that version's late border on as an option (Lior's game, 20 Dec 2026).
    const game = initialGame(withLateBorders(builtIn, options.lateBorders ? Math.max(lobby.rulesVersion, 19) : lobby.rulesVersion), options, seats)
    if (lobby.rulesVersion >= 2) game.specials = true
    if (lobby.rulesVersion >= 3) game.barbarianIcons = true
    if (lobby.rulesVersion >= 4) game.stopAtConflict = true
    if (lobby.rulesVersion >= 6) game.leaveBehind = true
    if (lobby.rulesVersion >= 7) game.cardEvents = true
    if (lobby.rulesVersion >= 8) game.moreSpecials = true
    if (lobby.rulesVersion >= 9) game.moreCardEvents = true
    if (lobby.rulesVersion >= 10) game.lateSpecials = true
    if (lobby.rulesVersion >= 11) {
      game.cardAsks = true
      // Reactions are asked for in hotseat rooms only, for now (Lior 2026-12-11).
      if (lobby.playMode === 'hotseat') game.reactions = true
    }
    if (lobby.rulesVersion >= 12 && lobby.playMode === 'hotseat') game.moreReactions = true
    if (lobby.rulesVersion >= 13 && lobby.playMode === 'hotseat') game.deepReactions = true
    if (lobby.rulesVersion >= 14) game.printedAreaIcons = true
    if (lobby.rulesVersion >= 15) game.tighterAsks = true
    if (lobby.rulesVersion >= 16) game.chosenStart = true
    // A room started before version 17 can take it on as an option (Lior's game, 17 Dec 2026).
    if (lobby.rulesVersion >= 17 || options.templesStay) game.templesStay = true
    if (lobby.rulesVersion >= 18) game.starAfterChoice = true
    if (lobby.rulesVersion >= 20 || options.kingdomPool) game.kingdomPool = true
    if (lobby.rulesVersion >= 21 || options.discardForts) game.discardForts = true
    if (lobby.rulesVersion >= 22) game.crackTraderAtTrade = true
    if (lobby.rulesVersion >= 23) game.loneCommit = true
    if (lobby.rulesVersion >= 24) game.tidyEnds = true
    if (lobby.rulesVersion >= 25) game.exactCards = true
    if (lobby.rulesVersion >= 27) game.halvedDisorder = true
    if (lobby.rulesVersion >= 28) game.tradeCardsAtPartner = true
    if (lobby.rulesVersion >= 29) game.lastArtefacts = true
    if (lobby.rulesVersion >= 30) game.zeroHeresyPasses = true
    if (lobby.rulesVersion >= 31) game.sitesWithoutTemple = true
    if (lobby.rulesVersion >= 32) game.cardsInPlan = true
    if (lobby.rulesVersion >= 33) game.boxCounters = true
    if (lobby.rulesVersion >= 34) game.greenCounters = true
    if (lobby.rulesVersion >= 35) game.oneRedCounter = true
    if (lobby.rulesVersion >= 36) game.spentArtefacts = true
    if (lobby.rulesVersion >= 37) {
      game.printedTreaty = true
      game.manifestUnits = true
    }
    if (lobby.rulesVersion >= 39) game.artistCategory = true
    if (lobby.rulesVersion >= 40) game.moverCardsInPlan = true
    if (lobby.rulesVersion >= 41) game.shipsKeepCoast = true
    if (lobby.rulesVersion >= 44) game.christianityUnrest = true
    if (lobby.rulesVersion >= 45) game.noStartInvasion = true
    if (lobby.rulesVersion >= 46) game.printedArtefacts = true
    if (lobby.rulesVersion >= 48) game.swapUnrest = true
    if (lobby.rulesVersion >= 52) game.halvedTotals = true
    if (lobby.rulesVersion >= 53) game.printedFaiths = true
    if (lobby.rulesVersion >= 54) game.printedCombat = true
    if (lobby.rulesVersion >= 55) game.printedEvents = true
    if (lobby.rulesVersion >= 56) game.printedSpecials = true
    if (lobby.rulesVersion >= 57) game.printedGlory = true
    if (lobby.rulesVersion >= 58) game.printedMovement = true
    if (lobby.rulesVersion >= 59) game.printedDisorder = true
    if (lobby.rulesVersion >= 60) game.printedProduction = true
    if (lobby.rulesVersion >= 61) game.printedStarts = true
    if (lobby.rulesVersion >= 62) game.tradeCardsOnTrade = true
    if (lobby.rulesVersion >= 63) game.guerillasEverywhere = true
    if (lobby.rulesVersion >= 64) game.unconditionalGold = true
    if (lobby.rulesVersion >= 65) game.infiltratedVizier = true
    if (lobby.rulesVersion >= 66) game.secondColour = true
    if (lobby.rulesVersion >= 67) game.twoAge1Cards = true
    if (lobby.rulesVersion >= 68) game.oneCityStep = true
    const state = { ...lobby, options, status: 'active', game } as GameState
    const ctx = contextFor(state, random)
    if (options.scenario) applyScenario(ctx, options.scenario)
    else beginSetup(ctx)
    ctx.g.lastEvents = []
    return withEnvelope(state, ctx.g)
  },

  applyAction(state, action, random): ActionResult<GameState> {
    if (state.status !== 'active') return { ok: false, error: 'The game is over.' }
    try {
      return { ok: true, state: apply(state, action, random) }
    } catch (error) {
      if (error instanceof RuleError) return { ok: false, error: error.message }
      throw error
    }
  },

  onPlayerEliminated(state, playerId, random) {
    if (state.status !== 'active') return state
    return eliminate(state, playerId, random)
  },

  nextForcedAction() {
    return null
  },

  redactGame(state, viewerId) {
    return redact(state, viewerId)
  },

  isActionSecret(entry, state, viewerId) {
    return actionIsSecret(entry, state, viewerId)
  },

  describeAction(action, before, after) {
    return describe(action, before, after)
  },

  describePhase(phase) {
    return phase ? PHASE_LABEL[phase] ?? phase : 'In progress'
  },

  chronicle(state, extras) {
    return chronicleExport(state, extras)
  },

  chronicleAI,

  assetKinds: {
    map: {
      label: 'Map',
      description: 'The world map: areas, terrain, borders, regions (replaces the built-in map).',
      normalize: normalizeMap,
      playerRange: () => ({ min: 2, max: 7 }),
      extract: (state) => state.game.map,
    },
  },
}

/** Rules version 1 — empire specials as text only. Kept registered so games started under it still replay. */
export const gameDefinitionV1: GameDefinition<GameData, GameOptions, GameAction> = { ...gameDefinition, rulesVersion: 1 }

/** Rules version 2 — specials in force, but a 'no cities' icon with no age never Barbarian. Kept registered so games started under it still replay. */
export const gameDefinitionV2: GameDefinition<GameData, GameOptions, GameAction> = { ...gameDefinition, rulesVersion: 2 }

/** Rules version 3 — a stack that moved into another empire's units could still move on before the conflict. Kept registered so games started under it still replay. */
export const gameDefinitionV3: GameDefinition<GameData, GameOptions, GameAction> = { ...gameDefinition, rulesVersion: 3 }

/** Rules version 4 — a stack could pass through a land area it left empty (only the area it started from had to keep a unit), and CE card events were text only. Kept registered so games started under it still replay. */
export const gameDefinitionV4: GameDefinition<GameData, GameOptions, GameAction> = { ...gameDefinition, rulesVersion: 4 }

/** Rules version 6 — CE card events were text only, and events could be played only in Civilise and Destiny. Kept registered so games started under it still replay. */
export const gameDefinitionV6: GameDefinition<GameData, GameOptions, GameAction> = { ...gameDefinition, rulesVersion: 6 }

/** Rules version 7 — the specials RULES.md AMBIG-17 listed as text only, and every immediate-glory box but "N per trade won", did nothing. Kept registered so games started under it still replay. */
export const gameDefinitionV7: GameDefinition<GameData, GameOptions, GameAction> = { ...gameDefinition, rulesVersion: 7 }

/** Rules version 8 — the own-moment events that needed more engine work (New Dynasty, Flood, Plague, Union, Vizier…) and the age 2-7 specials (Saxon ships, Hapsburg marriage, India's set-up disorder…) were text only. Kept registered so games started under it still replay. */
export const gameDefinitionV8: GameDefinition<GameData, GameOptions, GameAction> = { ...gameDefinition, rulesVersion: 8 }

/** Rules version 9 — the age 2-7 specials (Saxon ships, Hapsburg marriage, India's set-up disorder…) were text only. Kept registered so games started under it still replay. */
export const gameDefinitionV9: GameDefinition<GameData, GameOptions, GameAction> = { ...gameDefinition, rulesVersion: 9 }

/** Rules version 10 — Plague's next area was picked by the engine, and no card could be played as a reaction. Kept registered so games started under it still replay. */
export const gameDefinitionV10: GameDefinition<GameData, GameOptions, GameAction> = { ...gameDefinition, rulesVersion: 10 }

/** Rules version 11 — only event cancels were asked for as reactions; Strange Omen and the other reactions were text only. Kept registered so games started under it still replay. */
export const gameDefinitionV11: GameDefinition<GameData, GameOptions, GameAction> = { ...gameDefinition, rulesVersion: 11 }

/** Rules version 12 — Blowback, Intervention, Infiltration, Nine Lives, Miracle Cure's leader part, Secret Mobilisation and La Belle Alliance were text only, and the cards' area glory icons were scored as first transcribed. Kept registered so games started under it still replay. */
export const gameDefinitionV12: GameDefinition<GameData, GameOptions, GameAction> = { ...gameDefinition, rulesVersion: 12 }

/** Rules version 13 — the cards' area glory icons were scored as first transcribed (land and total areas swapped). Kept registered so games started under it still replay. */
export const gameDefinitionV13: GameDefinition<GameData, GameOptions, GameAction> = { ...gameDefinition, rulesVersion: 13 }

/** Rules version 14 — Rout was asked before every round of a conflict, and Reserves Forward!, Second Wind and Scorched Earth whenever their holder fought. Kept registered so games started under it still replay. */
export const gameDefinitionV14: GameDefinition<GameData, GameOptions, GameAction> = { ...gameDefinition, rulesVersion: 14 }

/** Rules version 15 — Friendly Natives and Loyal Satrap were played at the start of a Start empire, before the empire to start was chosen. Kept registered so games started under it still replay. */
export const gameDefinitionV15: GameDefinition<GameData, GameOptions, GameAction> = { ...gameDefinition, rulesVersion: 15 }

/** Rules version 16 — a discarded empire's temples left the map with it, and a conquered area's temple stayed its old owner's. Kept registered so games started under it still replay. */
export const gameDefinitionV16: GameDefinition<GameData, GameOptions, GameAction> = { ...gameDefinition, rulesVersion: 16 }

/** Rules version 17 — Shooting Star was played at the start of a Start empire, before the empire to start was chosen. Kept registered so games started under it still replay. */
export const gameDefinitionV17: GameDefinition<GameData, GameOptions, GameAction> = { ...gameDefinition, rulesVersion: 17 }

/** Rules version 18 — the CE map had no border between the Black Sea and the Eastern Mediterranean. Kept registered so games started under it still replay. */
export const gameDefinitionV18: GameDefinition<GameData, GameOptions, GameAction> = { ...gameDefinition, rulesVersion: 18 }

/** Rules version 19 — neutral kingdoms had no limit on their units. Kept registered so games started under it still replay. */
export const gameDefinitionV19: GameDefinition<GameData, GameOptions, GameAction> = { ...gameDefinition, rulesVersion: 19 }

/** Rules version 20 — a neutral kingdom kept the forts of the empire it replaced. Kept registered so games started under it still replay. */
export const gameDefinitionV20: GameDefinition<GameData, GameOptions, GameAction> = { ...gameDefinition, rulesVersion: 20 }

/** Rules version 21 — Crack Trader was offered at the start of a Trade, before the partner was chosen. Kept registered so games started under it still replay. */
export const gameDefinitionV21: GameDefinition<GameData, GameOptions, GameAction> = { ...gameDefinition, rulesVersion: 21 }

/** Rules version 22 — a side with one unit left in a conflict was still asked to commit it. Kept registered so games started under it still replay. */
export const gameDefinitionV22: GameDefinition<GameData, GameOptions, GameAction> = { ...gameDefinition, rulesVersion: 22 }

/** Rules version 23 — a nuked battle's cards were lost, a lost Great Temple still made a holy site, and a player who conceded could stop or end the game. Kept registered so games started under it still replay. */
export const gameDefinitionV23: GameDefinition<GameData, GameOptions, GameAction> = { ...gameDefinition, rulesVersion: 23 }

/** Rules version 24 — a quick conflict ignored Totaler Krieg, Treason! and the loss of kamikazes, and Infiltration offered a Crack Trader that couldn't be played yet. Kept registered so games started under it still replay. */
export const gameDefinitionV24: GameDefinition<GameData, GameOptions, GameAction> = { ...gameDefinition, rulesVersion: 24 }

/** Rules version 25 — the CE map had no border between the Pillars of Hercules and the Western Mediterranean. Kept registered so games started under it still replay. */
export const gameDefinitionV25: GameDefinition<GameData, GameOptions, GameAction> = { ...gameDefinition, rulesVersion: 25 }

/** Rules version 26 — the conflict disorder bonus kept the full front value of foot units whose front was halved against only cavalry and aircraft. Kept registered so games started under it still replay. */
export const gameDefinitionV26: GameDefinition<GameData, GameOptions, GameAction> = { ...gameDefinition, rulesVersion: 26 }

/** Rules version 27 — the trader was asked for a trade card before choosing the partner. Kept registered so games started under it still replay. */
export const gameDefinitionV27: GameDefinition<GameData, GameOptions, GameAction> = { ...gameDefinition, rulesVersion: 27 }

/** Rules version 28 — General AI, Internet and Social Media did nothing. Kept registered so games started under it still replay. */
export const gameDefinitionV28: GameDefinition<GameData, GameOptions, GameAction> = { ...gameDefinition, rulesVersion: 28 }

/** Rules version 29 — a Heresy vote on a card of 0 was still proposed and voted on. Kept registered so games started under it still replay. */
export const gameDefinitionV29: GameDefinition<GameData, GameOptions, GameAction> = { ...gameDefinition, rulesVersion: 29 }

/** Rules version 30 — with Deus Vult! a holy site paid only an empire with a temple that counted. Kept registered so games started under it still replay. */
export const gameDefinitionV30: GameDefinition<GameData, GameOptions, GameAction> = { ...gameDefinition, rulesVersion: 30 }

/** Rules version 31 — a player was asked for a card before their own Production, Manoeuvre and Destiny. Kept registered so games started under it still replay. */
export const gameDefinitionV31: GameDefinition<GameData, GameOptions, GameAction> = { ...gameDefinition, rulesVersion: 31 }

/** Rules version 32 — a blue artefact had three markers, a government or religion three or four. Kept registered so games started under it still replay. */
export const gameDefinitionV32: GameDefinition<GameData, GameOptions, GameAction> = { ...gameDefinition, rulesVersion: 32 }

/** Rules version 33 — the green artefacts' counts were invented. Kept registered so games started under it still replay. */
export const gameDefinitionV33: GameDefinition<GameData, GameOptions, GameAction> = { ...gameDefinition, rulesVersion: 33 }

/** Rules version 34 — a red artefact had three or four markers. Kept registered so games started under it still replay. */
export const gameDefinitionV34: GameDefinition<GameData, GameOptions, GameAction> = { ...gameDefinition, rulesVersion: 34 }

/** Rules version 35 — an ended Peace treaty and a Great Temple without two empires of its religion stayed on the map. Kept registered so games started under it still replay. */
export const gameDefinitionV35: GameDefinition<GameData, GameOptions, GameAction> = { ...gameDefinition, rulesVersion: 35 }

/** Rules version 36 — a Peace treaty put a marker in the first empire only, the second could be any other, and Pink and light Brown were a unit short. Kept registered so games started under it still replay. */
export const gameDefinitionV36: GameDefinition<GameData, GameOptions, GameAction> = { ...gameDefinition, rulesVersion: 36 }

/** Rules version 37 — the CE map lacked some borders of the Tasman Sea and New Zealand. Kept registered so games started under it still replay. */
export const gameDefinitionV37: GameDefinition<GameData, GameOptions, GameAction> = { ...gameDefinition, rulesVersion: 37 }

/** Rules version 38 — an Artist counted as one more artefact instead of raising the artefacts glory category. Kept registered so games started under it still replay. */
export const gameDefinitionV38: GameDefinition<GameData, GameOptions, GameAction> = { ...gameDefinition, rulesVersion: 38 }
export const gameDefinitionV39: GameDefinition<GameData, GameOptions, GameAction> = { ...gameDefinition, rulesVersion: 39 }

/** Rules version 40 — a ship could cross Egypt or Central America from sea to sea without a Great Canal. Kept registered so games started under it still replay. */
export const gameDefinitionV40: GameDefinition<GameData, GameOptions, GameAction> = { ...gameDefinition, rulesVersion: 40 }

/** Rules version 41 — a running game that took it on left the ships already beside a canal free to leave on either side. Kept registered so games started under it still replay. */
export const gameDefinitionV41: GameDefinition<GameData, GameOptions, GameAction> = { ...gameDefinition, rulesVersion: 41 }

/** Rules version 42 — the CE map had The Cape border the West African Coast and Tristan de Cunha, which are the Cape Basin's neighbours. Kept registered so games started under it still replay. */
export const gameDefinitionV42: GameDefinition<GameData, GameOptions, GameAction> = { ...gameDefinition, rulesVersion: 42 }

/** Rules version 43 — an empire that gained Christianity kept its capital in order. Kept registered so games started under it still replay. */
export const gameDefinitionV43: GameDefinition<GameData, GameOptions, GameAction> = { ...gameDefinition, rulesVersion: 43 }

/** Rules version 44 — a set-up battle could give the defender the river or invasion bonus of an earlier Manoeuvre into the same area. Kept registered so games started under it still replay. */
export const gameDefinitionV44: GameDefinition<GameData, GameOptions, GameAction> = { ...gameDefinition, rulesVersion: 44 }

/** Rules version 45 — many option 16 artefacts lacked some of their printed effects (RULES.md AMBIG-55). Kept registered so games started under it still replay. */
export const gameDefinitionV45: GameDefinition<GameData, GameOptions, GameAction> = { ...gameDefinition, rulesVersion: 45 }

/** Rules version 46 — the CE map had no river between the Don Basin and the Caucasus, and no border between Mordovia and the Caucasus. Kept registered so games started under it still replay. */
export const gameDefinitionV46: GameDefinition<GameData, GameOptions, GameAction> = { ...gameDefinition, rulesVersion: 46 }

/** Rules version 47 — an empire that took Confucian land could swap a religion for Confucianism without unrest. Kept registered so games started under it still replay. */
export const gameDefinitionV47: GameDefinition<GameData, GameOptions, GameAction> = { ...gameDefinition, rulesVersion: 47 }

/** Rules version 48 — the CE map's Ural was a river only between Volga and Kalmyk, and its Mekong none between Tong King and Burma. Kept registered so games started under it still replay. */
export const gameDefinitionV48: GameDefinition<GameData, GameOptions, GameAction> = { ...gameDefinition, rulesVersion: 48 }

/** Rules version 49 — the CE map had no border between Cis-Alpine and Illyria. Kept registered so games started under it still replay. */
export const gameDefinitionV49: GameDefinition<GameData, GameOptions, GameAction> = { ...gameDefinition, rulesVersion: 49 }

/** Rules version 50 — some borders of the CE map, most of them at sea, still differed from the printed one. Kept registered so games started under it still replay. */
export const gameDefinitionV50: GameDefinition<GameData, GameOptions, GameAction> = { ...gameDefinition, rulesVersion: 50 }

/** Rules version 51 — a World war and Democracy halved each unit's price, not the total. Kept registered so games started under it still replay. */
export const gameDefinitionV51: GameDefinition<GameData, GameOptions, GameAction> = { ...gameDefinition, rulesVersion: 51 }


/** Rules version 52 — no card gave room for two religions, and the units a Socialist empire left unpaid didn’t pay for others. Kept registered so games started under it still replay. */
export const gameDefinitionV52: GameDefinition<GameData, GameOptions, GameAction> = { ...gameDefinition, rulesVersion: 52 }

/** Rules version 53 — battles differed from the printed rules in a dozen details. Kept registered so games started under it still replay. */
export const gameDefinitionV53: GameDefinition<GameData, GameOptions, GameAction> = { ...gameDefinition, rulesVersion: 53 }

/** Rules version 54 — events counted an Administrator as one leader, reduced a Builder's cities, and could be cancelled only by the players involved. Kept registered so games started under it still replay. */
export const gameDefinitionV54: GameDefinition<GameData, GameOptions, GameAction> = { ...gameDefinition, rulesVersion: 54 }

/** Rules version 55 — some empire specials and leaders still differed from what is printed. Kept registered so games started under it still replay. */
export const gameDefinitionV55: GameDefinition<GameData, GameOptions, GameAction> = { ...gameDefinition, rulesVersion: 55 }

/** Rules version 56 — Harvest glory left out seas for a religion and holy sites without a religion icon, and glory cards left out bought glory. Kept registered so games started under it still replay. */
export const gameDefinitionV56: GameDefinition<GameData, GameOptions, GameAction> = { ...gameDefinition, rulesVersion: 56 }

/** Rules version 57 — movement differed from the printed rules: who may board a ship, how leaders go along, passing fleets, coasts no canal joins. Kept registered so games started under it still replay. */
export const gameDefinitionV57: GameDefinition<GameData, GameOptions, GameAction> = { ...gameDefinition, rulesVersion: 57 }

/** Rules version 58 — removing disorder could leave land to aircraft alone, and nobody could destroy a temple in land they took. Kept registered so games started under it still replay. */
export const gameDefinitionV58: GameDefinition<GameData, GameOptions, GameAction> = { ...gameDefinition, rulesVersion: 58 }

/** Rules version 59 — a gift couldn’t use what the trade paid, Elephants, Nukes and Star Wars were priced apart from cavalry and aircraft, and five areas had the wrong terrain. Kept registered so games started under it still replay. */
export const gameDefinitionV59: GameDefinition<GameData, GameOptions, GameAction> = { ...gameDefinition, rulesVersion: 59 }

/** Rules version 60 — some empires started differently from what their cards print. Kept registered so games started under it still replay. */
export const gameDefinitionV60: GameDefinition<GameData, GameOptions, GameAction> = { ...gameDefinition, rulesVersion: 60 }

/** Rules version 61 — Gazumped! and the other trade cards printed “before the cards are revealed” were played before the partner was chosen. Kept registered so games started under it still replay. */
export const gameDefinitionV61: GameDefinition<GameData, GameOptions, GameAction> = { ...gameDefinition, rulesVersion: 61 }

/** Rules version 62 — Guerillas cost a unit only in areas won from another empire, not in vacant ones. Kept registered so games started under it still replay. */
export const gameDefinitionV62: GameDefinition<GameData, GameOptions, GameAction> = { ...gameDefinition, rulesVersion: 62 }

/** Rules version 63 — Total history could deal the Pirate, Free and Successor States as a player's two age 1 empires. Kept registered so games started under it still replay. */
export const gameDefinitionV63: GameDefinition<GameData, GameOptions, GameAction> = { ...gameDefinition, rulesVersion: 63 }

/** Rules version 64 — Infiltration could not play a Vizier: it found the discard pile empty. Kept registered so games started under it still replay. */
export const gameDefinitionV64: GameDefinition<GameData, GameOptions, GameAction> = { ...gameDefinition, rulesVersion: 64 }

/** Rules version 65 — a player out of their own colour could take any free set of a colour that is nobody's, the strongest shade each time. Kept registered so games started under it still replay. */
export const gameDefinitionV65: GameDefinition<GameData, GameOptions, GameAction> = { ...gameDefinition, rulesVersion: 65 }

/** Rules version 66 — with Total history, the random cards of an opening hand could hold more age 1 empires beside the two. Kept registered so games started under it still replay. */
export const gameDefinitionV66: GameDefinition<GameData, GameOptions, GameAction> = { ...gameDefinition, rulesVersion: 66 }

/** Rules version 67 — an empire could urbanise the area whose city its Builder had just built or improved. Kept registered so games started under it still replay. */
export const gameDefinitionV67: GameDefinition<GameData, GameOptions, GameAction> = { ...gameDefinition, rulesVersion: 67 }
