// Types for 7 Ages. RULES.md is the source of truth; the rule ids in comments
// (`04.016`, `06.041`, ...) are the ids of the designer-supplied rules index,
// which RULES.md mirrors.
//
// Three kinds of thing live here:
//   - static data shapes (cards, the map, unit types, artefacts) — what the
//     `data/` directory and a saved map asset contain;
//   - the game state (`GameData`), which is everything a running game needs,
//     including a copy of the map it started from, so an export is
//     self-contained;
//   - the action union.

export type PlayerId = string
export type AreaId = string
export type EmpireId = string
export type UnitId = string
export type LeaderId = string

// ---------------------------------------------------------------- actions

/** The seven actions, in the order they are carried out each turn (02.001). */
export type ActionKind = 'start' | 'production' | 'trade' | 'manoeuvre' | 'destiny' | 'civilise' | 'discard'
/** What can be printed on an action marker: one of the seven actions or the Wild card (01.005). */
export type MarkerFace = ActionKind | 'wild'

// ---------------------------------------------------------------- map

export type Terrain = 'fertile' | 'forest' | 'jungle' | 'mountain' | 'steppe' | 'tundra' | 'desert'
export type AreaKind = 'land' | 'sea' | 'ocean'
export type Resource = 'grain' | 'oil' | 'elephant' | 'gold' | 'horses' | 'spice'
export type Religion = 'buddhism' | 'christianity' | 'confucianism' | 'hinduism' | 'islam' | 'judaism' | 'pantheism'

export interface MapArea {
  id: AreaId
  name: string
  /** Grid reference as printed on the map ("M6"); card start areas cite it. */
  grid: string
  kind: AreaKind
  /** Land areas only. */
  terrain?: Terrain
  resources?: Resource[]
  /** Printed religious site (11.014) — land areas only. */
  religiousSite?: Religion
  /** Every religion printed on the area, when there is more than one (Palestine: Christianity and Judaism); `religiousSite` is the first. Read both through `siteReligions` (engine/map.ts). */
  religiousSites?: Religion[]
  /** Value of a city printed/standing here at the start of the game (0 or absent = none). */
  city?: number
  /** Regions (and continents — every continent is also a region, 11.012) the area belongs to. */
  regions: string[]
  /** For drawing: position on the map's canvas (`MapData.width` x `height`, 1000 x 600 when absent). */
  x: number
  y: number
}

export interface MapBorder {
  a: AreaId
  b: AreaId
  /** A river runs along this border: +1 terrain defence for units entering across it (06.038). */
  river?: boolean
  /** Areas joined by a crossing arrow (06.001/06.022); `seas` are the sea areas the arrow crosses. */
  arrow?: { seas: AreaId[] }
  /** Canal (Panama/Suez/Kiel style) joining two seas for age 5-7 ships (06.013). */
  canal?: string
  /** The two seas also meet in open water (the Baltic and the North Sea, round Denmark), so ships pass between them in every age; a canal here never closes the way (AMBIG-28). */
  strait?: boolean
  /** The two areas meet round the edge of the map (the Pacific wraps); for drawing only. */
  wrap?: boolean
}

export interface MapRegion {
  id: string
  name: string
  /** Continents are regions too; `continent` is the continent a region belongs to (itself for a continent). */
  continent: string
  isContinent?: boolean
}

export interface MapData {
  id: string
  name: string
  areas: MapArea[]
  borders: MapBorder[]
  regions: MapRegion[]
  /** The continent whose capitals make an empire "European" for non-European glory (11.013). */
  europe?: string
  /** Drawing canvas size (default 1000 x 600). */
  width?: number
  height?: number
}

// ---------------------------------------------------------------- units

export type UnitClass = 'infantry' | 'cavalry' | 'missile' | 'ship' | 'aircraft' | 'elephant' | 'nuke' | 'starwars'
export type Shade = 'light' | 'striped' | 'dark'

export interface UnitType {
  id: string
  name: string
  cls: UnitClass
  /** Upgrade line: units modernise to any type of the same line their empire may build (08.038). */
  line: string
  /** Progress level at which the unit becomes available (the circled number, 04.023). */
  level: number
  /** Siege unit: the defender's city value doesn't count when it is committed (06.037). */
  siege?: boolean
  /** A galley: can't enter oceans; lost away from friendly coasts (06.014). */
  galley?: boolean
  /** Ship-of-the-line: lets an empire count Range into oceans (05.003). */
  shipOfTheLine?: boolean
  /** Tank: 1 pursuit loss (06.047). */
  tank?: boolean
}

export interface UnitStats {
  front: number
  support: number
  move: number
}

// ---------------------------------------------------------------- leaders

export type LeaderType = 'administrator' | 'artist' | 'builder' | 'explorer' | 'philosopher' | 'populist' | 'religious' | 'scientist' | 'strategist' | 'tactician'

export interface LeaderCounter {
  /** Stable counter id. Unnamed leaders are drawn from the Leader cup; 'no leader' markers have no types. */
  id: string
  name: string
  types: LeaderType[]
  named: boolean
}

// ---------------------------------------------------------------- artefacts

export type ArtefactColour = 'green' | 'blue' | 'red' | 'black'
export type ArtefactPlacement = 'card' | 'map'

export interface ArtefactDef {
  id: string
  name: string
  colour: ArtefactColour
  /** Ages the artefact may be played on an empire in (08.010); null = any. */
  ages: number[] | null
  /** Where the marker goes: on the empire's card, or in one of its land areas. */
  placement: ArtefactPlacement
  kind?: 'religion' | 'government'
  religion?: Religion
  /** '*' — needs other artefacts first (option 16). */
  requires?: string[]
  /** How many markers exist; the artefact can't be played once all are in play (08.015). Ask `artefactCounters` (engine/civilise.ts), which knows the game's rules version. */
  markers: number
  /** Option 16 prerequisite description, for the UI. */
  condition?: string
  /** Glory-category bonus (11.020). */
  gloryBonus?: GloryKind
  /** What it does in play (option 16), in a sentence or two, as the engine runs it: shown wherever the artefact shows (view/ArtefactBadge.tsx). */
  effect?: string
}

// ---------------------------------------------------------------- cards

export type GloryKind = 'cities' | 'ships' | 'cavalry' | 'landUnits' | 'artefacts' | 'progress' | 'money' | 'homeland' | 'nonEuropean' | 'religion' | 'resource' | 'areas'

export interface GloryCategory {
  kind: GloryKind
  /** 1, 2 or 3 as printed (11.003); an Artist can raise artefacts past 3 (11.009). Resources ignore it (1 glory per resource, 11.011). Homeland ignores it (+1/-1, 11.015). */
  n?: number
  resource?: Resource
  /** For 'areas': which region (or continent, or 'world'). */
  region?: string
  /** For 'areas' and 'nonEuropean': land (green), sea (blue) or all (both) — 11.012. */
  areaKind?: 'land' | 'sea' | 'all'
  /** For 'religion': which religion's glory (a religion icon). */
  religion?: Religion
}

/**
 * Immediate glory (13.001) — the conditions in a gold box. A small vocabulary
 * the engine understands; cards needing something else can add a hook
 * (expansions.ts).
 */
export interface ImmediateGlory {
  on:
    | 'progress'
    | 'winTrade'
    | 'tieTrade'
    | 'liberateCity'
    | 'takeArea'
    | 'buildCity'
    | 'artefact'
    // CE boxes, scored from rules version 8 (`GameData.moreSpecials`):
    /** Per land area liberated from a more advanced empire. */
    | 'liberateLandAdvanced'
    /** Per land area / city liberated from a more advanced empire of another player (Mongols). */
    | 'liberateLandAdvancedOther'
    | 'liberateCityAdvancedOther'
    /** Each time it liberates the last area of another player's empire. */
    | 'liberateLastArea'
    /** Per land conflict won against another player's empire. */
    | 'landConflictWon'
    /** Per conflict won in a sea or ocean area. */
    | 'seaConflictWon'
    /** Per trade won against a more advanced empire. */
    | 'winTradeAdvanced'
    /** Per progress level gained in a trade. */
    | 'tradeProgress'
    /** The value of each city liberated from another player, doubled if that drops its empire to a lower age (Huns). */
    | 'liberateCityValue'
    /** Per empire adjacent to it that another player discards (Mongols). */
    | 'adjacentDiscard'
    /** Per leader it assassinates (Assassins). */
    | 'assassinate'
  glory: number
}

/**
 * A condition on the map for a CE card's extra start ages (rules version 10).
 * Empires are named by printed card number; "in play" means on the map.
 * Every field given must hold.
 */
export interface StartCondition {
  /** All of these empires are on the map. */
  onMap?: number[]
  /** None of these empires is on the map. */
  notOnMap?: number[]
  /** One of these empires controls `area`. */
  heldBy?: { area: AreaId; cards: number[] }
  /** Every one of these areas is in this state: vacant (no units), neutral (vacant or only kingdom units), or not neutral. */
  areas?: { ids: AreaId[]; state: 'vacant' | 'neutral' | 'notNeutral' }
  /** Land areas of a region (or terrain): all vacant, or at least one occupied. */
  lands?: { region?: string; terrain?: Terrain; state: 'allVacant' | 'anyOccupied' }
}

/** One side of an assassination ("6, Assassin events"): its card so far (secret until both keep one), cards picked, and the most it may pick. */
export interface AssassinPicks {
  player: PlayerId
  card: number | null
  picked: number
  max: number
  done: boolean
}

/** An assassination attempt (Assassins, c109; rules version 10): the assassin picks first, then the target's player; the higher card wins, a tie fails. */
export interface Assassination {
  /** Uprising (c45, c65; rules version 12): the same picks, for disorder instead of a leader. */
  uprising?: boolean
  /** Brought by an assassination card (c9, c19, c116), not the Assassins’ special: its outcome goes on that card’s record. */
  byCard?: true
  empireId: EmpireId
  leaderId: LeaderId
  targetEmpireId: EmpireId
  assassin: AssassinPicks
  target: AssassinPicks
}

export interface EmpireSide {
  name: string
  /** Ages the empire may start in unconditionally (03.004). */
  ages: number[]
  /** Ages it may also start in while another empire is (or isn't) on the map. */
  conditionalAges?: { ages: number[]; ifEmpireOnMap?: string[]; ifEmpireNotOnMap?: string[] }[]
  /** CE: may also start in these ages when its start areas are held as `when` says (rules version 10): by an empire whose capital is outside North America (United States), by empires with no or a disordered capital (India, Pakistan…), or that or neutral (Brazil, Nigeria…). */
  startAreaAges?: { ages: number[]; when: 'capitalOutsideNorthAmerica' | 'weakCapital' | 'neutralOrWeakCapital' }
  /** CE: the printed "& N if <empire> in play" extra ages and "only if <empire> not in play" limits (rules version 10, `GameData.lateSpecials`; RULES.md AMBIG-17). */
  startConditions?: { extra?: { ages: number[]; when: StartCondition }[]; onlyIf?: StartCondition }
  /** Gold name: an unconditional age-1 empire (Option 1). */
  gold?: boolean
  /** Progress offset from the most advanced empire (03.008). */
  setup: number
  /** Start areas, by map area id (03.009). Empty when the card names a rule instead (`startRule`). */
  starts: AreaId[]
  /** A start rule instead of named areas ('any steppe area'): the player picks the start area(s) when starting it (engine/start.ts `startOptions`). */
  startRule?: StartRule
  /** What else the card prints about its start, in force from rules version 61 (engine/start.ts, RULES.md AMBIG-200). */
  startExtras?: StartExtras
  /** Starting money; `perAge` adds that many per starting age (03.010). */
  money: number
  moneyPerAge?: number
  /** Trade number; `byAge` overrides it in particular ages. */
  trade: number
  tradeByAge?: Record<number, number>
  /** Leader number (08.025). */
  leaders: number
  /** Named leaders available by age (03.011, 08.026). */
  namedLeaders?: { age: number; name: string; types: LeaderType[]; /** Not while one of these CE cards is on the map (Alaric for the Goths; rules version 61). */ unlessOnMap?: number[]; /** Printed in a way the game only reads from rules version 61: Orpheus (c116), Theodoric in age 3 (c124). */ late?: true }[]
  glory: GloryCategory[]
  /** The area icons as first transcribed, land and total swapped (data/cards/ce/gloryBeforeV14.ts): what a game started under rules versions 1-13 scores instead of `glory`. Only on cards whose areas changed. */
  gloryBeforeV14?: GloryCategory[]
  immediateGlory?: ImmediateGlory[]
  /** Ages in which the empire is Barbarian (the 'no cities' icon, 13.009). */
  barbarianAges?: number[]
  /** The 'no cities' icon with no age on it: Barbarian in every age — in force from rules version 3 (`GameData.barbarianIcons`). */
  barbarianThroughout?: boolean
  noCavalry?: boolean
  noShips?: boolean
  /** Elite markers placed at set-up (03.013). */
  elites?: number
  freeForts?: number
  /** Convert units of other empires in the start areas (03.014). */
  convert?: boolean
  /** Free Manoeuvre actions straight after set-up (03.021). */
  specialManoeuvres?: number
  /** Galleys may enter oceans (06.014). */
  galleysInOcean?: boolean
  /** Desert and tundra count for area glory (11.012). */
  countDesertTundra?: boolean
  /** Room for two religions, on an invented card without the two religious glory categories that give it (08.014). */
  twoReligions?: boolean
  /** Initial unit cost changes (03.020), by unit class. */
  initialCostModifier?: Partial<Record<UnitClass, number>>
  /** Anything the engine doesn't interpret (yet) — shown on the card. */
  specialText?: string
  /** Optional hook id for a special the engine runs (expansions.ts). */
  specialHook?: string
  /**
   * The special as structured data (data/cards/ce/specials.ts). Only in force
   * in a game whose `GameData.specials` is on (rules version 2); read it
   * through `specialsOf` (engine/query.ts), never directly.
   */
  specials?: EmpireSpecials
}

/** A unit class or unit type id ('cavalry', 'chariot', 'ship', 'galley'...). */
export type UnitRef = UnitClass | string

/** Which units of another empire a converting empire takes over in its start areas (03.014). */
export interface ConvertRule {
  /** Only units of these cards (CE card numbers). */
  cards?: number[]
  /** Only units of an empire of this religion (its first religion). */
  religion?: Religion
  /** Only units whose empire's capital (or homeland) is outside / inside this region. */
  capitalOutside?: string[]
  capitalIn?: string
  /** Only units with no leader of their own empire in the area. */
  leaderless?: boolean
  /** Only units in a disordered start area. */
  disordered?: boolean
}

/** An empire's special (the card's special box), in the families the engine runs. Card numbers in data/cards/ce/specials.ts. */
export interface EmpireSpecials {
  /** Unit costs that replace the printed cost (04.024): `initial` only while in the starting age (03.020), `ages` only in those ages. */
  costs?: { units: UnitRef[]; cost: number; initial?: boolean; ages?: number[] }[]
  /** Unit classes it may not build while in its starting age. */
  noInitial?: UnitClass[]
  /** Unit types buildable from a lower progress level (04.025). */
  buildFrom?: { units: UnitRef[]; level: number }[]
  /** Elite markers at set-up (03.013); `elitesByAge` overrides by starting age. */
  elites?: number
  elitesByAge?: Record<number, number>
  /** Free Manoeuvres after set-up (03.021); `manoeuvresByAge` overrides by starting age. */
  manoeuvres?: number
  manoeuvresByAge?: Record<number, number>
  /** Free forts in start areas (03.019). */
  freeForts?: number
  /** Range bonus (05.002); `rangeThrough`: Range may be traced through other empires' areas. */
  range?: number
  rangeThrough?: boolean
  /** Income of a land area of this terrain during Production (04.003), replacing the chart's. */
  terrainIncome?: Partial<Record<Terrain, number>>
  /** Desert / tundra areas that count for area glory (11.012). */
  harvestTerrains?: Terrain[]
  /** Front / support bonuses (06.036). */
  combat?: { units: UnitRef[]; front?: number; support?: number; defending?: boolean; active?: boolean; terrain?: Terrain[]; firstRound?: boolean; ages?: number[] }[]
  /** Convert other empires' units in the start areas (03.014): all of them (`true`) or those a rule picks. */
  convert?: boolean | ConvertRule
  /** May leave land areas empty when moving (06.021): in these ages, or while not controlling its homeland. */
  vacate?: { ages?: number[]; withoutHomeland?: boolean }
  /** Terrain treated as fertile when urbanising (08.042); 'all' = every land area. */
  urbaniseFertile?: Terrain[] | 'all'
  /** Terrain treated as fertile for movement (06.002). */
  moveFertile?: Terrain[]
  /** Units pay at most 1 movement point to enter a mountain area this empire controls. */
  ownMountainsCostOne?: boolean
  /** Galleys may enter oceans (06.014). */
  galleysInOcean?: boolean
  /** The capital may be set up and improved one level above its age's limit (03.016, 08.044). */
  capitalOneHigher?: boolean
  /** Liberating from another empire lowers its progress level by 1 (06.061): per land, per city, or once per turn / per action; `moreAdvanced` only from a more advanced empire. */
  liberationPenalty?: { per: 'land' | 'city' | 'turn' | 'action'; moreAdvanced?: boolean; ages?: number[] }
  /** Liberating a city of another religion (or, before `beforeAge`, an area of a Christian empire) puts a free infantry from the pool there. */
  liberationInfantry?: { cityOfOtherReligion?: boolean; fromReligion?: Religion; beforeAge?: number }
  /** Gain an elite (to 3) after a Manoeuvre that liberates land from another player; lose one when a leader dies. */
  elitesFromLiberation?: boolean
  /** After winning a conflict, replace one lost enemy unit it could build with one of its own. */
  replaceLostEnemy?: boolean
  /** Ignore the invasion defence modifier when active, in these ages (06.038). */
  ignoreInvasion?: number[]
  /** Trade specials (05.008-05.013). */
  keepTradedCardsOnLoss?: boolean
  winTradeIncome?: 'difference' | 'partnerCards'
  tradeWithHomelandFort?: number
  tradeTwice?: boolean
  /** +N money for every trade within its Range that it isn't part of. */
  moneyFromOthersTrades?: number
  /** Production income extras (04.003). */
  homelandIncome?: number
  cityIncome?: number
  riverCityIncome?: number
  /** Each Destiny of its owner: money equal to half of each undisordered city of the empire. */
  destinyCityMoney?: boolean
  /** Each Christian empire producing within its Range pays it 1 money before maintenance. */
  tithe?: Religion
  /** Artefacts (religion or government) it starts with, with their glory (03.012). */
  startsWith?: string[]
  /** May start with this artefact (incl. its glory) when starting in one of these ages — START_EMPIRE's `startsWith` (Hellenes, Novgorod: c5, c159; rules version 8). */
  mayStartWith?: { artefact: string; ages?: number[] }
  /** Each conflict it wins in a sea or ocean area: one of the loser's lost ships, or this much money (Pirate State, c98; rules version 8). */
  prize?: { money: number }
  /** May pay an empire 1 money per unit it has in an area this empire controls to make it retreat before conflict resolution (Phoenicians, c9; rules version 8). */
  bribe?: boolean
  /** One spear or archer per Manoeuvre may ride with a chariot it starts the action with, for the whole land move, which ends both moves (Celts, c14; rules version 8). */
  chariotRiders?: { riders: UnitRef[]; mounts: UnitRef[] }
  /** Shares the special, restrictions (and these numbers) of the empire it started from (`Empire.inherits`): Free State, Successor State (c99, c162; rules version 8). `replaceOnDiscard`: that empire's discard turns this card into it. */
  inherit?: { setup?: boolean; trade?: boolean; glory?: boolean; replaceOnDiscard?: boolean }
  /** Draws a leader from the cup at set-up (Free State's initial leader promotion, c99; rules version 8). */
  initialPromotion?: boolean
  /** Land units each ship carries (06.010 says one), in these ages (Saxons, c23; rules version 10). */
  shipCapacity?: { units: number; ages?: number[] }
  /** Each trade with an empire: may move this many of its cavalry from the map to the partner's capital as the partner's own units, for this glory (Numidians, c114; rules version 10). */
  cavalrySwap?: { units: number; glory: number }
  /** When defending in a Manoeuvre, its units in one land area per enemy action may retreat before conflict resolution to one adjacent uncontested area it controls (Vietnamese, c84; rules version 10). */
  evade?: boolean
  /** Starts also in this named leader's area; if the leader is at sea, it and the units there go to `fromSea` first (Visigoths and Alaric, c125; rules version 10). */
  startWithLeader?: { name: string; fromSea: AreaId }
  /** At the end of set-up, disorder one non-neutral area next to a start area (India, Pakistan: c151, c152; rules version 10). */
  disorderAdjacent?: boolean
  /** At the end of set-up, may adopt a religion from an empire in Range, as in Civilise (Iran, c154; rules version 10). */
  adoptAfterSetup?: boolean
  /** During each of its actions it may place its marriage marker on an empire's card; that empire loses this much glory if it moves into any of its areas in its next action (Hapsburgs, c46; rules version 10). */
  marriage?: { glory: number }
  /** This named leader may be promoted once per age, though named leaders appear once a game (08.026): Il Papa, the Dalai Lama (c89, c148; rules version 10). */
  repromote?: string
  /** Income from each ocean area it controls (the map pays 2; New Zealand, c140; rules version 10). */
  oceanIncome?: number
  /** May attempt an assassination once each Civilise, picking up to this many cards (Assassins, c109, "see 6, Assassin events"; rules version 10). */
  assassinate?: { picks: number }
}

/** When an event may be played: the player's own moments, and from rules version 12 (hotseat) the windows other players are asked in (engine/windows.ts). */
export type EventMomentName = 'civilise' | 'destiny' | 'production' | 'setup' | 'startEmpire' | WindowMoment

/** A moment at which the players involved may play a card (rules version 12, hotseat; engine/windows.ts). */
/** A START_EMPIRE choice waiting while the cards played on it are (rules version 18, window 'startPicked'). */
export interface StartPick {
  cardId: number
  counterSet: string
  starts?: AreaId[]
  startsWith?: string
  beside?: EmpireId
}

export type WindowMoment = 'productionStart' | 'manoeuvreStart' | 'tradeStart' | 'freeProgress' | 'harvest' | 'conflict' | 'turnStart' | 'markersPlaced' | 'destinyStart' | 'startStart' | 'startPicked' | 'startChosen' | 'actionEnd' | 'discard' | 'retreat' | 'tradeBegun' | 'lastStand'

/** An event played into a reaction window (engine/reactions.ts): the PLAY_EVENT and where it was played. */
export interface ReactionPlay {
  player: PlayerId
  cardId: number
  target?: string
  choice?: string
  moment: EventMomentName
  /** The empire whose action it is, if any. */
  acting: EmpireId | null
  marker: string | null
  /** The play is an artefact being put into play (rules version 12, Strange Omen), not an event: where it goes. */
  artefact?: { empireId: EmpireId; area?: AreaId; secondEmpireId?: EmpireId; secondArea?: AreaId }
  /** How a card played in answer works (rules version 12; absent before): it cancels the play below it, or changes the event at the bottom — Blowback (c28) gives it a new `target`/`choice`, Intervention (c138) puts `choice` (a card id from hand, or its own) in place of the card the event picks, Efficient Mines (c147, rules version 55) raises a mine. */
  kind?: 'cancel' | 'blowback' | 'intervention' | 'efficientMines'
  /** A mine that Efficient Mines raises: double its value, or three times in Civilise (rules version 55). */
  richer?: true
}

export interface EventSide {
  name: string
  /** Quick-guide letters: when the event may be played (08.002). 'any' = ∞. */
  timing: (ActionKind | 'any' | 'harvest')[]
  text: string
  /** Hook id the engine runs when the event resolves; absent = not implemented yet (logged only). */
  hook?: string
}

export interface Card {
  id: number
  /** 0-7 (Terms of play: Card deck). */
  value: number
  empire: EmpireSide
  /** Id of the artefact (data/artefacts.ts) this card can be played as. */
  artefact: string
  event: EventSide
  /** Which card set it belongs to ('core-sample', a fan expansion id, ...). */
  set: string
}

// ---------------------------------------------------------------- options

export type ConflictMode = 'standard' | 'quick'

export interface GameOptions {
  /** Colours in play (each colour is 3 counter sets: light, striped, dark). 7 = Deluxe (21 empires), 5 = Classic (15). */
  colours: number
  /** Optional rules 1-16 (Players' guide). */
  totalHistory: boolean // 1
  notFullDeck: boolean // 2
  subDeckSize: number // 2: cards dealt into sub-decks per player
  redemption: boolean // 3
  enhancedStart: boolean // 4
  enhancedPlay: boolean // 5
  pursuit: boolean // 6
  technology: boolean // 7
  takeThat: 'off' | 'on' | 'strict' // 8
  cadencedProgress: boolean // 9
  neutralKingdoms: boolean // 10
  secretVictory: boolean // 11
  /** Option 11: glory markers available; the game ends when they run out. */
  secretVictoryPool: number
  deusVult: boolean // 12
  quickConflict: boolean // 13
  marines: boolean // 14
  hocking: boolean // 15
  artefactEffects: boolean // 16
  /** Kingdoms expansion units (elephants, nukes, Star Wars). */
  kingdomsUnits: boolean
  /** Alternative game end (12.001): stop after this turn / at this glory / when an empire reaches this age (0 = off). */
  endAfterTurn: number
  endAtGlory: number
  endAtAge: number
  /**
   * The most empires a player may hold at once (01.002), set for the room.
   * 0 = the rulebook's number: empires in the game ÷ players, rounded up.
   * A player at the cap places markers only on their empires (01.003).
   */
  maxEmpires: number
  /**
   * Temples stay on the map until an empire destroys one (`GameData.templesStay`,
   * RULES.md AMBIG-29). Every room from rules version 17 has it; this option
   * gives it to a room started before, set by hand (no room button).
   */
  templesStay: boolean
  /**
   * The map's version 19 late border (engine/map.ts LATE_BORDERS, RULES.md
   * AMBIG-31: the Black Sea to the Eastern Mediterranean on the CE map). Every
   * room from rules version 19 has it; this option gives it to a room started
   * before, set by hand (no room button).
   */
  lateBorders: boolean
  /**
   * Kingdom units come from the box's black kingdom counters
   * (`GameData.kingdomPool`, data/units.ts KINGDOM_MIX). Every room from rules
   * version 20 has it; this option gives it to a room started before, set by
   * hand (no room button).
   */
  kingdomPool: boolean
  /**
   * From this turn on, a room started before rules version 20 has the kingdom
   * limit (`GameData.kingdomPool`): at the start of that turn, kingdom units
   * over their line's counters are removed at random (`trimKingdoms`). Counts
   * from a turn so the turns already played replay as they were. 0 = off. Set
   * by hand (Lior's game, 20 Dec 2026).
   */
  kingdomPoolFromTurn: number
  /**
   * A discarded empire's forts leave the map even where kingdom units stay
   * (`GameData.discardForts`). Every room from rules version 21 has it; this
   * option gives it to a room started before, set by hand (no room button).
   */
  discardForts: boolean
  /**
   * From this turn on, a room started before rules version 22 offers Crack
   * Trader once the partner is chosen (`GameData.crackTraderAtTrade`). Counts
   * from a turn so the turns already played replay as they were. 0 = off. Set
   * by hand (Lior's game, 20 Dec 2026).
   */
  crackTraderFromTurn: number
  /**
   * From this turn on, a room started before rules version 23 commits a
   * side's only unit left for it when that is all it could do
   * (`GameData.loneCommit`). Counts from a turn so the turns already played
   * replay as they were. 0 = off. Set by hand (Lior's game, 21 Dec 2026).
   */
  loneCommitFromTurn: number
  /**
   * From this turn on, a room started before rules version 15 is asked for a
   * battle card only when it could matter (`GameData.tighterAsks`). Counts
   * from a turn so the turns already played replay as they were. 0 = off. Set
   * by hand (Lior's game, 22 Dec 2026).
   */
  tighterAsksFromTurn: number
  /**
   * From this turn on, a room started before rules version 24 leaves nothing
   * over when a battle, a Great Temple or a player's part in the game ends
   * (`GameData.tidyEnds`). Counts from a turn so the turns already played
   * replay as they were. 0 = off. Set by hand (Lior's game, 22 Dec 2026).
   */
  tidyEndsFromTurn: number
  /**
   * From this turn on, a room started before rules version 25 counts battle
   * cards in full in a quick conflict and offers through Infiltration only
   * what can be played (`GameData.exactCards`). Counts from a turn so the
   * turns already played replay as they were. 0 = off. Set by hand.
   */
  exactCardsFromTurn: number
  /**
   * From this turn on, the map of a room started before rules version 26 joins
   * the Pillars of Hercules to the Western Mediterranean (engine/map.ts
   * LATE_BORDERS, RULES.md AMBIG-38). Counts from a turn so the turns already
   * played replay as they were. 0 = off. Set by hand.
   */
  westMedBorderFromTurn: number
  /**
   * From this turn on, a room started before rules version 27 halves the
   * front value in the conflict disorder bonus too, when foot units meet only
   * cavalry and aircraft (`GameData.halvedDisorder`). Counts from a turn so
   * the turns already played replay as they were. 0 = off. Set by hand
   * (Lior's game, 23 Dec 2026).
   */
  halvedDisorderFromTurn: number
  /**
   * From this turn on, the cards played on a player starting an empire wait
   * until the empire is chosen (`GameData.chosenStart` and
   * `GameData.starAfterChoice`, rules versions 16 and 18). Every room from
   * rules version 18 has both from the start; this option gives them to a room
   * started before, set by hand (no room button). It counts from a turn so the
   * turns already played replay as they were. 0 = off.
   */
  startChoiceFromTurn: number
  /**
   * Skip the bid for First player (00.008-00.010): the first seated player
   * moves first, colours are chosen in seat order from them, and each hand
   * is dealt one card short (the card a bid would have spent), so the turn
   * starts with the hands the rulebook gives. A room from before it has no
   * such key and reads as off (the bid); new rooms start with it on.
   */
  firstPlayerStarts: boolean
  /** Built-in map to play on (data/maps); a map asset chosen for the room replaces it. */
  map: string
  /** Card sets in the deck (data/cards). */
  cardSets: string[]
  /** Fan expansions switched on (expansions.ts). */
  expansions: string[]
  /** A focus-group scenario to start from instead of a normal set-up (scenarios.ts). */
  scenario: string | null
  /** Let players write private notes (deliberations) that are revealed when the game ends. */
  privateNotes: boolean
  /**
   * Have Claude write a chapter of the chronicle on the server after every
   * full round (chronicleAI.ts). A room from before it has no such key
   * and reads as on. Only works where the deployment has an API key for it.
   */
  autoChronicle: boolean
}

// ---------------------------------------------------------------- state

export interface Unit {
  id: UnitId
  /** Owning empire, or 'kingdom' for neutral kingdom units (Option 10). */
  empireId: EmpireId | 'kingdom'
  type: string
  /** The counter set it comes from (colour + shade), for stats. Kingdom units use 'kingdom'. */
  set: string
  area: AreaId
  /** Movement points used this action. */
  mp: number
  /** Ship it is aboard (naval transport, Marines). */
  aboard?: UnitId
  /** Moved off a ship this action — can't move again (06.010). */
  /** The movement pass (its marker and number) in which it moved without an Explorer: it gets no extra movement point from one in that pass (rules version 56). */
  unled?: string
  landed?: boolean
  /** A ship in a land area whose seas a canal parts: the sea it came from, whose side it leaves on while the canal is closed (rules version 41, engine/coasts.ts). `area` is the area it holds for. */
  coast?: { area: AreaId; sea: AreaId }
}

export interface Leader {
  id: LeaderId
  counter: string
  name: string
  types: LeaderType[]
  named: boolean
  empireId: EmpireId
  area: AreaId
}

export interface AreaState {
  /** Who controls the area (13.008). Kept explicitly so a contested area keeps its owner until its conflict is resolved. */
  heldBy: EmpireId | 'kingdom' | null
  city: number
  capitalOf: EmpireId | null
  fort: boolean
  disordered: boolean
  /** Green artefact markers in the area (08.016). */
  artefacts: { id: string; empireId: EmpireId }[]
  /** Option 12 temple. */
  temple: { religion: Religion; empireId: EmpireId } | null
  /** Option 16 Great Temple: area becomes a religious site. */
  /** Set when a Great Temple is placed, and never cleared: read it through `greatTempleOf` (engine/query.ts). */
  greatTemple: Religion | null
}

/** Printed start details beyond a fixed set-up number, a sum of money and a list of areas (rules version 61, `GameData.printedStarts`). Empires are named by CE card number. */
export interface StartExtras {
  /** Another set-up number while the game is in this age (Egyptians, Ottomans, Australians). */
  setupByAge?: Record<number, number>
  /** May start level with one of these empires instead ("-2 or Goths"). */
  beside?: number[]
  /** Takes half or all of these empires' money when it starts. */
  money?: { cards: number[]; share: 'half' | 'all' }
  /** Its start areas are printed with "or": it starts in one of them. */
  oneOf?: true
  /** Areas of these empires it starts in instead of its own ('or'), or as well: all of them, or one. */
  plus?: { cards: number[]; how: 'or' | 'all' | 'one'; /** In or next to this area. */ around?: AreaId; /** Next to this area. */ nextTo?: AreaId; disordered?: true }
}

/**
 * A card's start rule (03.009), for cards whose start areas are described
 * rather than named. Every condition listed must hold for each start area,
 * which is always a land area. `pick` says how many: one area, up to two
 * adjacent ones (India), or every disordered area of one leaderless empire
 * (Successor State).
 */
export interface StartRule {
  pick: 'one' | 'upToTwoAdjacent' | 'disorderedOfLeaderlessEmpire'
  terrain?: Terrain
  region?: string
  coastal?: boolean
  /** Next to this area (a sea: "adjacent to the Eastern Mediterranean"). */
  adjacentTo?: AreaId
  /** No empire or kingdom holds it and no units are in it. */
  neutral?: boolean
  leaderless?: boolean
  notCapital?: boolean
  disordered?: boolean
  /** Within this many areas of an area controlled by an empire that may build ships, not counting through ocean areas. */
  nearShipBuilder?: number
  /** Controlled by an empire whose capital is on another continent. */
  heldFromAnotherContinent?: boolean
}

export interface Empire {
  id: EmpireId
  /** Units built under Secret Mobilisation (c79, rules version 13), kept off the map on the empire's card until placed together in one of its areas during a Manoeuvre. */
  reserve?: Unit[]
  cardId: number
  owner: PlayerId
  counterSet: string
  name: string
  level: number
  money: number
  capital: AreaId | null
  homeland: AreaId | null
  /** The start areas picked for a card with a start rule; absent = the card's named start areas (read through `startsOf`). */
  starts?: AreaId[]
  elites: number
  /** Artefacts on the card (red markers, religions, governments, option-16 card artefacts). Religions in dominance order. */
  cardArtefacts: string[]
  /** Artefact ids this empire benefits from but that aren't markers (e.g. blue-track benefits are derived, not stored). */
  plusGo: number
  plusGoUsedTurn: number
  noCavalry: boolean
  noShips: boolean
  /** Elephants in its own Unit pool from trades with empires controlling an elephant area, not yet built (rules version 60). */
  elephants?: number
  usedWildTurn: number
  tradedTurn: number
  startedTurn: number
  startAge: number
  /** Turn it last lost an area to another player's empire (Democracy). */
  lostAreaTurn: number
  /** Empires it defended against, by turn (Democracy penalty exemption). */
  defendedAgainst: { empireId: EmpireId; turn: number }[]
  /** Removed from Opt 12 religion glory after a discard without the card. */
  renouncedReligions: Religion[]
  /** Progressed past level 49 at this sequence number (tie-break, 00.013). */
  passed49At: number | null
  /** Named leaders that appeared for this empire (each named leader appears once per game, 08.026). */
  holyWarOnCard?: Religion
  defenderOfFaith?: Religion
  heresy?: boolean
  religiousStrife?: boolean
  /** Once-per-turn/action special effects already used ('liberation:<turn>:<empire>', ...). */
  specialsUsed?: string[]
  /** Hapsburgs (c46, rules version 10): where its marriage marker is — the empire, and the marker of the action it was placed in. */
  marriage?: { target: EmpireId; placedIn: string }
  /** Free State / Successor State (c99, c162; rules version 8): the card of the empire whose area(s) it started in, whose special, restrictions and (per `EmpireSpecials.inherit`) set-up, trade and glory it shares. */
  inherits?: number
  /** Heimat (c157): its homeland scores in every Harvest glory even if homeland isn't one of its categories. */
  heimat?: boolean
  /** Card events in force for one action (Mercenaries, Patrie en Danger, …): the effect and the marker of the action it lasts for. */
  eventEffects?: { effect: string; marker: string }[]
}

export interface ActionMarker {
  id: string
  owner: PlayerId
  face: MarkerFace
  /** Empire it's on, or null for the non-empire marker (01.003). */
  empireId: EmpireId | null
  flipped: boolean
  /** What it did once flipped (a Wild card's chosen action, or 'pass' for Forum). */
  usedAs: ActionKind | 'pass' | 'vote' | null
  /**
   * A Wild card's owner may say up front what it really is (WILD_PLAN, or a
   * placement's `plan`): it is then offered only at that action, so the
   * owner isn't asked at every other one. Changeable while it is face-down;
   * absent = asked at every action, as before. Secret, like the face.
   */
  plan?: ActionKind
  /** Set on a redacted copy: another player's unflipped marker (its face is not shown). */
  hidden?: boolean
}

export interface PlayerData {
  id: PlayerId
  hand: number[]
  glory: number
  /** Counter colours dedicated to this player (00.011). */
  colour: string | null
  /** Bid in the first-player bid (00.008), revealed. */
  bids: number[]
  /** Extra markers picked in the Enhanced Play draft this turn (Option 5). */
  extraMarkers: MarkerFace[]
  /** Card parts this player asked not to be asked about (rules version 11, engine/reactions.ts): `<cardId>:<part>`, part 'cancel' (its cancel clause, Bad Augury) or 'effect' (its other reaction). */
  noAsk?: string[]
  /** Card parts this player is asked about only during their own actions, keyed as `noAsk`; a part is on one of the two lists at most. */
  myTurnAsk?: string[]
}

/** The parts of a card a reaction can use, each muted on its own (engine/reactions.ts). */
export type ReactionPart = 'cancel' | 'effect'

/** What units cross to enter an area: a river (or a canal that counts as one), or a crossing arrow. */
export type Crossing = 'river' | 'arrow'

export interface ConflictSide {
  empireId: EmpireId | 'kingdom'
  /** Player who decides for this side. */
  player: PlayerId
  card: number | null
  redrawn: boolean
  committed: UnitId[]
  /** Committed this round and survived — set aside (06.042). */
  setAside: UnitId[]
  tactician: boolean
  /** The committed units its owner put in the front line (06.036); absent = the engine's best assignment. Secret until the round resolves. */
  front?: UnitId[]
  conflictDisorder: number
  lost: number
  /** Types of the units it lost (for specials that replace a lost enemy unit). */
  lostTypes?: string[]
  total: number | null
  /** Submitted for this round. */
  ready: boolean
  /** Quick conflict reserves (Option 13) — derived from committed. */
  /** Kamikaze (c150, rules version 12): this round's committed units fight doubled and are lost whatever the result. */
  kamikaze?: boolean
  /** Outflank (c64, rules version 12): uncommitted units sent to outflank this round (secret until it resolves). */
  outflank?: UnitId[]
  /** Units fighting with doubled front and support this round (Outflank survivors). */
  doubled?: UnitId[]
  /** Sun of Austerlitz (c67, rules version 12): opponent units this side named, that must be committed this round. */
  force?: UnitId[]
}

export interface Conflict {
  area: AreaId
  /** The units each side had in the area as the conflict began: the battle event names who fought, fell and lived (unit histories, 11 Dec 2026). */
  startUnits?: { active: string[]; defender: string[] }
  /** The leaders each side began with (rules version 54): an empire without a capital that loses the conflict and one of them loses its treasury. */
  startLeaders?: { active: LeaderId[]; defender: LeaderId[] }
  round: number
  active: ConflictSide
  defender: ConflictSide
  /** Sub-step: 'retreat' (offer), 'redraw' (tactician), 'commit' (secret), 'pursuit' (choose losses). */
  sub: 'retreat' | 'redraw' | 'commit' | 'pursuit'
  /** The prompt id secret commits must quote. */
  prompt: number
  /** Retreat offers made this round. */
  retreatAsked: { active: boolean; defender: boolean }
  /** Phoenicians (c9, rules version 8): the side that may bribe the other out of an area it controls before the conflict is resolved; cleared once it has decided. */
  bribe?: 'active' | 'defender'
  /** Vietnamese (c84, rules version 10): the defender may evade — retreat before the first round, all to one adjacent area, without pursuit. */
  evade?: boolean
  /** Pirate State (c98): what it takes for a won conflict at sea — one of the loser's lost ships, or 3 money (COMMIT's `prize`; absent = a ship when it can). */
  prize?: 'ship' | 'money'
  /** Units the loser of a quick conflict still owes to the winner's reserves, added to the pursuit (Options 6 and 13, rules version 54). */
  reserveLosses?: number
  /** Barbarians took a city here and may destroy it (rules version 54). */
  sack?: boolean
  /** Pursuit losses owed by the retreating side (Option 6). */
  pursuitOwed?: { side: 'active' | 'defender'; losses: number }
  log: ConflictRound[]
  /** Cards played on this conflict (rules version 12, engine/cardEventsReact.ts): each effect, and the side it is for (absent = the area). */
  cards?: { effect: string; side?: 'active' | 'defender' }[]
  /** Every card played during this conflict, with what it did, for the battle's result (engine/battleCards.ts). A record only: no rule reads it. */
  played?: BattleCard[]
  /** What the battle changed that no chronicle event tells (progress levels fallen, Guerillas), for its result (`data.after` of the 'battle' event). A record only: no rule reads it. */
  aftermath?: string[]
  /** Unit types each side lost in the last round (Reserves Forward!, c20, rules version 12). */
  lastLost?: { active: string[]; defender: string[] }
  /** The round a card window was last offered at (rules version 12), so it is offered once a round. */
  offered?: number
  /** A retreat waiting on a card window (rules version 15, `GameData.tighterAsks`): the side retreating, where its units go, and whether it ends the conflict as Treachery's does. Rout is asked here, not before every round. */
  pendingRetreat?: { side: 'active' | 'defender'; to: Record<UnitId, AreaId>; treachery?: boolean }
  duringStart: boolean
  controllerBefore: EmpireId | 'kingdom' | null
}

/** A card played during a battle, and what it did (engine/battleCards.ts): on the 'battle' chronicle event as `data.cards`. */
/**
 * One event card played through PLAY_EVENT (engine/events.ts), kept for the
 * Events panel (view/table/EventsPanel.tsx): what its effect said it did, and
 * whether it lasts. A record only: no rule reads it and it changes no outcome,
 * so it needs no rules version. Only this turn's and the last turn's are kept.
 */
export interface PlayedEvent {
  /** The chronicle event of the play ("X play Y on Z."). */
  seq: number
  turn: number
  player: PlayerId
  cardId: number
  target?: string
  /** The action marker it was played in, if any. */
  marker?: string
  /** The lines its effect wrote, once it ran (absent while it waits for answers). */
  did?: string[]
  /** Waiting for the other players' answers (engine/reactions.ts). */
  waiting?: true
  /** Cancelled by an answer: it did nothing. */
  cancelled?: true
  /** What it changed beyond the moment: the rest of the turn (glory, Free progress, Golden Age, alliances…) or its marker's action (Drought, Mercenaries…). */
  lasts?: 'turn' | 'action'
}

export interface BattleCard {
  cardId: number
  player: PlayerId
  /** The round it was played before (with `onRetreat`: in which a side retreated; with `afterRound`: after which it was played). */
  round: number
  onRetreat?: true
  /** Played after that round, as a side had lost its last units (Reserves Forward!). */
  afterRound?: true
  /** The event's effect (data/cards/ce/events.ts) and the side it is on (absent = the area). */
  effect?: string
  side?: 'active' | 'defender'
  /** Its own chronicle line. */
  text?: string
  /** What it brought about, beyond the totals. */
  did?: string[]
  /** Each later round as it would have gone without this card, the same units committed. */
  without?: { round: number; active: number; defender: number; loser: 'active' | 'defender' | 'both' }[]
  /** For a reaction: the card it answered, whether it changed that rather than cancelling it. */
  answers?: number
  changes?: true
  /** Another card cancelled it. */
  cancelled?: true
}

/** One side's conflict total, itemised (06.036-06.040): for the combat log. */
export interface ConflictBreakdown {
  /** The card picked from the deck (id), revealed. */
  card: number | null
  cardValue: number
  /** Committed units in the order counted: front line first, then support. */
  units: { type: string; role: 'front' | 'support'; value: number; set?: string; front?: number; support?: number }[]
  /** Sum of the units' values, rounded. */
  unitTotal: number
  /** Everything else that counted (elites, age, terrain, fort, city...); a 0 is a note. */
  modifiers: { label: string; value: number }[]
  total: number
  /** The side's troops in the area not committed this round (base values). */
  reserve?: { type: string; set: string; front: number; support: number }[]
  /** Its troops committed in earlier rounds and set aside (base values). */
  earlier?: { type: string; set: string; front: number; support: number }[]
}

export interface ConflictRound {
  round: number
  active: { card: number; units: string[]; total: number; tactician: boolean; detail?: ConflictBreakdown }
  defender: { card: number; units: string[]; total: number; tactician: boolean; detail?: ConflictBreakdown }
  loser: 'active' | 'defender' | 'both' | 'none'
}

export interface TradeState {
  empireId: EmpireId
  partner: EmpireId | 'deck'
  /** Both chose trade (05.005). */
  partnerChoseTrade: boolean
  prompt: number
  cards: Record<string, number[]>
  /** Players who still must play a card (both sides play in secret). */
  waiting: PlayerId[]
  /** Renaissance second card round; 3 = a card may be changed (Grifter c36, Multilateralism c125, rules version 12). */
  round: 1 | 2 | 3
  /** Round 3: the cards each waiting player may change theirs for (absent = any in hand). */
  swapFrom?: Record<PlayerId, number[] | null>
  /** Rare Commodity (c42, rules version 12): the cards are not swapped (nobody earns card money). */
  noSwap?: boolean
  /** Scientist draw: cards to choose one from. */
  scientistDraw: number[] | null
  result: TradeResult | null
  /** Players who still may gift/settle. */
  settling: PlayerId[]
  computingDeck: Record<string, boolean>
  /** What each side gifts the other once the trade has paid (rules version 60; before that a gift changed hands at once). */
  gifts?: Record<EmpireId, number>
  /** The second trade of an empire whose special lets it trade twice. */
  second?: boolean
  /** A card was played on this trade (rules version 62): its partner stays. */
  eventPlayed?: boolean
  /** The partner's own Trade marker this trade flipped (05.005), so TRADE_BACK can unflip it. */
  flippedMarker?: string
}

export interface TradeResult {
  values: Record<string, number>
  winner: EmpireId | 'deck' | null
  advanced: Record<string, number>
  income: Record<string, number>
  /** Why each empire in `advanced` gains its levels, part by part (absent in results revealed before 20 Dec 2026). */
  why?: Record<string, LevelPart[]>
}

/** One part of a trade's level count: `n` levels (negative takes off), and why. */
export interface LevelPart {
  n: number
  why: string
}

/** Where in the turn the game is. Every prompt the engine needs is one of these. */
export type Step =
  | { kind: 'subdeck'; prompt: number; round: number; waiting: PlayerId[] }
  | { kind: 'redemption'; player: PlayerId }
  | { kind: 'bid'; prompt: number; waiting: PlayerId[]; contenders: PlayerId[] }
  | { kind: 'colour'; player: PlayerId; order: PlayerId[] }
  | { kind: 'enhancedDiscard'; player: PlayerId }
  | { kind: 'draft'; player: PlayerId; pool: MarkerFace[]; rounds: number }
  | { kind: 'markers'; prompt: number; waiting: PlayerId[] }
  | { kind: 'cadence'; player: PlayerId }
  | { kind: 'flip'; action: ActionKind; player: PlayerId; passed: PlayerId[] }
  | { kind: 'preAction'; marker: string; action: ActionKind; player: PlayerId; used: string[] }
  | { kind: 'heresyVote'; marker: string; player: PlayerId; prompt: number; pick: number; proposal: Record<EmpireId, number> | null; votes: Record<PlayerId, boolean>; waiting: PlayerId[] }
  /** `ripple`: Time Ripple (c24) was played — the starting card's age range is one wider each way this action. `picked`: the empire chosen, waiting while the 'startPicked' window is open (rules version 18). */
  | { kind: 'startEmpire'; marker: string; player: PlayerId; ripple?: boolean; picked?: StartPick }
  | { kind: 'setup'; marker: string; player: PlayerId; empireId: EmpireId; /** 'special': a set-up choice its special offers (Iran, India, Pakistan: c151, c152, c154; rules version 10). */ stage: 'build' | 'capital' | 'forts' | 'special' | 'manoeuvre'; /** Common units bought in this set-up, and what its units would cost without halving (rules version 61). */ commonBuilt?: number; fullCost?: number; /** Its start areas were fought over: forts are offered once more afterwards (rules version 61). */ fought?: boolean }
  | { kind: 'maintain'; marker: string; player: PlayerId; empireId: EmpireId }
  /** `built`/`forts`: what this Production raised so far, told as one chronicle event when it ends (`built`). */
  | { kind: 'build'; marker: string; player: PlayerId; empireId: EmpireId; eliteBuilt: boolean; commonBuilt: number; /** Units built in each area so far. */ placed: Record<AreaId, number>; /** Those of them that were ships at the Great Shipyard, which don’t use up the area’s limit (04.027). */ shipyard?: Record<AreaId, number>; /** What its units would cost without halving, while their total is halved (rules version 52). */ fullCost?: number; built?: { type: string; area: AreaId; count: number; ids?: string[] }[]; forts?: AreaId[] }
  | { kind: 'tradePartner'; marker: string; player: PlayerId; empireId: EmpireId; again?: boolean }
  | { kind: 'trade'; marker: string; player: PlayerId; trade: TradeState }
  | { kind: 'move'; marker: string; player: PlayerId; empireId: EmpireId; pass: number; strategistOnly: boolean; specialLeft: number; startControl: AreaId[]; invaded: AreaId[]; crossed: AreaId[]; /** What was crossed into each of those areas (rules version 54): both give the defender +2. */ crossedBy?: Record<AreaId, Crossing[]>; censured: boolean; /** From rules version 58: the units that have moved in this movement, the units each leader that moved has gone with all the way, and the empires whose fleets were sailed past (engine/passage.ts). */ moved?: UnitId[]; rode?: Record<LeaderId, UnitId[]>; passed?: (EmpireId | 'kingdom')[] }
  | { kind: 'conflicts'; marker: string; player: PlayerId; empireId: EmpireId; areas: AreaId[]; conflict: Conflict | null; after: 'move' | 'setup' }
  | { kind: 'destiny'; marker: string | null; player: PlayerId; limit: number; extra: number; /** Kismet (c7, rules version 12): drawing one by one — the card drawn, cards still to draw, discards left. */ kismet?: { card: number; want: number; left: number } }
  | { kind: 'destinyDiscard'; marker: string | null; player: PlayerId; limit: number }
  /** `favour`: Gods' Favourite (c108) — a Destiny playing cards as if Civilising; ending it goes back to that Destiny. `drawnLeader` may be `named:<name>` (Maestro, c53). */
  | { kind: 'civilise'; marker: string; player: PlayerId; empireId: EmpireId | null; stage: number; used: string[]; leaderDraws: number; drawnLeader: string | null; urbanised: AreaId[]; favour?: { marker: string | null; limit: number; extra: number }; /** An assassination attempt under way (Assassins, c109; rules version 10). */ assassination?: Assassination; /** Assassination cards (c9, c19, c116; rules version 12): attempts left, with this many picks, and the leaders tried (rules version 55: each attempt is on another). */ assassins?: { picks: number; left: number; tried?: LeaderId[] }; /** Lateral Thought (c124, rules version 12): cards drawn, of which the player keeps `keep` (KEEP_CARDS). */ lateral?: { cards: number[]; keep: number } }
  | { kind: 'cadenceChoice'; player: PlayerId }
  | { kind: 'buyGlory'; player: PlayerId }
  | { kind: 'hocking'; player: PlayerId }
  | { kind: 'gameOver' }

/** One glory gain or loss outside Harvest scoring (addGlory), as applied. */
export interface GloryEntry {
  turn: number
  /** The part of the turn, as ChronicleEvent.when. */
  when: string
  player: PlayerId
  /** Glory really gained (+) or lost (−), after the 0 floor and the glory bank. */
  n: number
  why: string
  empireId?: EmpireId
}

export interface ChronicleEvent {
  seq: number
  turn: number
  /** Which part of the turn ('setup', 'start', 'production', ..., 'harvest'). */
  when: string
  kind: string
  /** Free text, written for a historian: "The Romans took Gallia from the Gauls". */
  text: string
  players?: PlayerId[]
  empires?: EmpireId[]
  areas?: AreaId[]
  data?: Record<string, unknown>
}

/**
 * One period of the story between two peoples (chronicleRelations.ts): the
 * politics the annals leave untold, over what they tell. Narrative only.
 */
export interface RelationEntry {
  /** `relation:<turn>:<pair>`. */
  id: string
  turn: number
  /** `e14|e21`: the two empire ids, sorted. */
  pair: string
  empires: [EmpireId, EmpireId]
  phase: 'peace' | 'crisis' | 'war' | 'aftermath'
  year: string
  text: string
  /** What the entry fixed for later periods (a treaty, a marriage, a debt). */
  facts: string[]
  /** The record's events between them that period. */
  events: number[]
  /** The bond (the rolled means to an end) it was told under. */
  bond: string
  /** The period's roll: the bond's step, the crisis's cause or the aftermath's shape. */
  roll?: string
  /** Looking back (chronicleThreads.ts): the periods the thread covers, written once at its end; `phase` is `crisis` when it ends in war, `peace` when the rivalry ends. */
  covers?: number[]
  /** Looking back: the cause the engine gave the war (the annals name it in one line). */
  cause?: string
}

/**
 * One entity's story told as a single account (a "retelling"): Claude re-weaves
 * the scenes tagged with it into one narrative, from a brief the follow page
 * copies (chronicleRetelling.ts). Narrative only: it never affects the rules.
 */
export interface ChronicleRetelling {
  seq: number
  turn: number
  author: PlayerId
  /** The entity it follows (chronicleEntities.ts / chronicleRegistry.ts ids). */
  entityId: string
  title: string
  text: string
  /** The scene ids (ChronicleSegment.id) it was written from: a scene of the entity not in here makes it out of date. */
  coversSegments: string[]
}

/**
 * An encyclopedia article about one entity of the chronicle, written by Claude
 * when a player first opens it in the wiki (chronicleAI.ts) and kept
 * for everyone. Narrative only: it never affects the rules. The latest
 * article of an entity replaces the earlier ones.
 */
/**
 * One entry of the annals (chronicleAnnals.ts): the game record of one or
 * more chronicle events told as plain history, with nothing of the game in it.
 * Written by Claude in its own pass after each round, binding on every later
 * telling. Narrative only: it never affects the rules.
 */
export interface AnnalEntry {
  /** `annal:<seq of its first event>`. */
  id: string
  turn: number
  /** The chronicle events it tells (ChronicleEvent.seq). */
  events: number[]
  /** In-world date, rough ("c. 1790 BC"). */
  year: string
  /** Where, in-world ("the ford of Tell Hadid, Assyria"). */
  place: string
  text: string
  /** Who and what it is about: game ids and ids the annals minted (their ledger). */
  entities: string[]
  /** The empires that would know of it (`empire:` ids). */
  knownTo: string[]
  /** Earlier entries it follows from (`annal:` ids). */
  followsFrom: string[]
  /** The ambitions it served (ambition entries' ids: chronicleArcs.ts). */
  serves?: string[]
  /** Where in the process it was written (absent on entries from before 9 Dec 2026). */
  meta?: AnnalMeta
}

/**
 * Where in the process an annal entry, a critique point or a source was made,
 * and with which features (chronicleSources.ts): so the annals and what grew
 * around them can be browsed and compared. Narrative only.
 */
export interface AnnalMeta {
  pass: 'annals' | 'critique' | 'sources'
  /** The game's turn when it was written. */
  writtenAtTurn: number
  /** The latest turn the annals had written when it was made (one turn late: its window ends before this). */
  knewThroughTurn: number
  /** The last chronicle event the annals had told. */
  throughEvent: number
  /** The guide's version (SOURCES_GUIDE_VERSION). */
  guide: string
  /** The meta-annal it belongs to: its subject (`empire:`, `char:` or `area:` id). */
  subject?: string
  /** Which layer of sources: 1 = from the annals; 2+ = from the annals and the sources before (Lior, 9 Dec 2026). */
  layer?: number
  /** The first turn of the window its pass looked at (a pass covers passFrom..through): regenerating a pass reopens from here. */
  passFrom?: number
  /** One call (critique and sources together) or two (critique, then sources). */
  mode?: 'one-call' | 'two-call' | 'player' | 'backfill'
  /** A player's question or instruction this pass answered (mode 'player'; Lior, 9 Dec 2026), and who asked it. */
  asked?: string
  askedBy?: string
  /** Which realism the critic judged. */
  realism?: 'internal' | 'historical'
  model?: string
}

/** A weakness the critic found in an empire's annals (chronicleSources.ts): problems only, never fixes. */
export interface AnnalCritiquePoint {
  /** `crit:<n>`. */
  id: string
  /** The meta-annal: its subject (`empire:`, `char:` or `area:` id). */
  subject: string
  /** `question`: a player's own question or instruction, standing in for the critique. */
  kind: 'gap' | 'missing' | 'believability' | 'interest' | 'question'
  /** The entries it is about (`annal:` ids; for a gap, the two it lies between); in a deeper layer also sources (`source:` ids). */
  at: string[]
  severity: number
  problem: string
  meta: AnnalMeta
}

export type AnnalSourceKind = 'oral' | 'inscription' | 'historian' | 'rival'
export type AnnalSourceConfidence = 'attested' | 'probable' | 'disputed'
export type AnnalSourceAdds = 'motive' | 'person' | 'cause' | 'texture'

/**
 * A source that came to light about the annals (chronicleSources.ts): it
 * explains (motives, people, causes, texture), never changes the annals.
 */
export interface AnnalSource {
  /** `source:<n>`. */
  id: string
  /** The meta-annal it was written for: its subject (`empire:`, `char:` or `area:` id). */
  subject: string
  kind: AnnalSourceKind
  /** Who keeps it ("the praise-singers of the herders' camps"). */
  voice: string
  confidence: AnnalSourceConfidence
  text: string
  /** The entries it reads with (`annal:` ids; the first is where it is shown). */
  attachesTo: string[]
  /** The critique points it answers (`crit:` ids). */
  addresses: string[]
  /** The bridging device it used, so no fix repeats. */
  device: string
  adds: AnnalSourceAdds[]
  entities: string[]
  /** The people whose voice it is, when not the empire whose annals it was written for (`empire:` id, one the entries were known to): it is filed in their annals too. */
  voiceOf?: string
  /** Earlier sources it rests on (a deeper layer). */
  restsOn?: string[]
  /** How it relates to them. */
  stance?: 'builds-on' | 'answers' | 'disputes'
  /** Names it introduced. */
  newNames?: { id: string; name: string; about: string }[]
  /** Story items it founded or carried on (a tradition, a grudge...), of a people: what the chapters' notebook used to keep. */
  items?: StoryItem[]
  meta: AnnalMeta
}

/** Who tells a short story (chronicleStories.ts): an invented participant from a vantage, or a person the entry names. */
export interface StoryNarrator {
  kind: 'invented' | 'named'
  /** For `named`: the person's id (`char:`/`leader:`). */
  id?: string
  /** For `invented`: a STORY_VANTAGES id (data/storyStyles.ts). */
  vantage?: string
}

/** A short story of one event, told by someone who was there, written from the annals and their sources (chronicleStories.ts). */
export interface ChronicleStory {
  seq: number
  turn: number
  author: PlayerId
  /** The annal entry it tells. */
  event: string
  /** Which part of the entry, when the player said. */
  focus?: string
  /** The STORY_STYLES id it was written in. */
  style: string
  narrator: StoryNarrator
  /** The roll it came from (absent = the first). */
  roll?: number
  title: string
  /** Who tells it, as the story has them. */
  teller: { name: string | null; who: string }
  text: string
  /** What the story invented that a reader might take for history. */
  liberties: string[]
  /** The annal entries and sources it was written from. */
  items: string[]
  /** Those it says it drew on. */
  references: string[]
  /** The guide version it was written with. */
  guide: string
}

/** A people's story item, founded by a source (chronicleSources.ts): it outlives the event and later sources build on it. */
export interface StoryItem {
  kind: 'tradition' | 'myth' | 'grudge' | 'rivalry' | 'debt' | 'custom'
  /** A short name ("the grudge of the burned wells"). */
  name: string
  /** Whose it is (`empire:` id). */
  of: string
}

/** A podcast episode written from the annals and their sources (chroniclePodcast.ts). */
export interface ChroniclePodcast {
  seq: number
  turn: number
  author: PlayerId
  /** What the player asked for. */
  request: string
  title: string
  description: string
  lines: { speaker: string; text: string }[]
  /** The annal entries and sources it was written from (`annal:`, `source:` ids), as the player left the list. */
  items: string[]
  /** Those it says it drew on. */
  references: string[]
  /** The guide version it was written with. */
  guide: string
}

export interface ChronicleArticle {
  seq: number
  turn: number
  /** The player whose browsing asked for it. */
  author: PlayerId
  entityId: string
  title: string
  /** The opening paragraph(s). */
  lead: string
  /** The infobox: label and value pairs. */
  infobox: [label: string, value: string][]
  sections: { heading: string; text: string }[]
  /** Ids of related articles. */
  seeAlso: string[]
  /** Illustrations to make elsewhere: a caption and a prompt for an image model (ChatGPT). */
  /** `image`: the public URL of a picture a player pasted in for it (CHRONICLE_IMAGE); none until then. */
  media: { caption: string; prompt: string; image?: string }[]
  /** How many chapters existed when it was written: newer chapters about the entity make it out of date. */
  chapters: number
  /** Its sources, Wikipedia style: footnote [n] in the text is references[n-1]. Absent in older articles. */
  references?: string[]
  /** What the player asked to change when regenerating it, if they said; shown in the revision history. */
  request?: string
}

/** A chapter of the persistent chronicle — written (by Claude or a player) and kept for the rest of the game. */
export interface ChronicleEntry {
  seq: number
  turn: number
  author: PlayerId
  title: string
  text: string
  /** The last chronicle event (ChronicleEvent.seq) this chapter covers; the next chapter starts after it. */
  coversThroughEvent: number
  /**
   * A short summary of the chapter (the "story so far" later exports send
   * instead of the whole text). Optional: only chapters posted from a
   * structured reply (chronicleReply.ts) carry it, and absent keeps older
   * chapters exactly as they were.
   */
  summary?: string
  /** The chapter cut into dated, tagged scenes (chronicleReply.ts) — what the follow views index. Optional, like `summary`. */
  segments?: ChronicleSegment[]
  /** Image prompts written with the chapter, for a player to take to an image model. Optional. */
  imagePrompts?: string[]
  /** Written by the server's chronicler after a round (chronicleAI.ts), not pasted by `author`. Optional. */
  auto?: boolean
}

/**
 * One scene of a chapter, anchored in game time and tagged with the entities
 * it is about (chronicleEntities.ts ids: `empire:e5`, `leader:l23`,
 * `area:latium`, `char:aelia-the-scribe`...). The anchor orders it; the
 * dateline is in-world flavour and never sorts anything.
 */
export interface ChronicleSegment {
  id: string
  anchor: { turn: number; age: number; events: number[] }
  dateline?: string
  entities: string[]
  text: string
}

/** A note a player wrote for the narrative — their deliberations, a speech, an in-character letter. */
export interface JournalNote {
  seq: number
  turn: number
  author: PlayerId
  text: string
  /** Private notes stay hidden from the other players until the game ends. */
  private: boolean
  /** Empire it's written for (in-character), if any. */
  empireId: EmpireId | null
  /**
   * A plan note: written beside this empire's action marker while placing
   * markers, about what the empire means to do with this turn's action (the
   * table shows it again to its author when that action comes up). `action`
   * is the marker's face, kept only on a private note, since a public one
   * would give the secret face away. Absent on every other note, so older
   * journals are unchanged; narrative only, the rules never read it.
   */
  plan?: NotePlan
  /**
   * A note for next turn: written while this empire takes its action, shown
   * to its author at the next action selection. One per empire and turn: a
   * later one takes its place, an empty one takes it back. Absent on every
   * other note; narrative only, the rules never read it.
   */
  ahead?: true
}

/** See JournalNote.plan. */
export interface NotePlan {
  action: MarkerFace | null
}

/**
 * An empire's stance toward another empire (story only: the rules never read
 * it). A threat and an existential threat exclude each other; shared
 * interests can stand alone or go with either.
 */
export type Stance = 'none' | 'threat' | 'existential' | 'shared' | 'shared-threat' | 'shared-existential'

/**
 * One stance a player set for one of their empires (`GameData.stances`,
 * append-only): the latest per empire and target counts, and only while both
 * still stand (stances.ts). Read by the chronicle's Frame as a belief of
 * that empire.
 */
export interface StanceEntry {
  seq: number
  turn: number
  /** The last chronicle event when it was set: a stance counts for actions told after it. */
  at: number
  author: PlayerId
  /** The empire that holds the stance (the author's). */
  holder: EmpireId
  target: EmpireId
  stance: Stance
  /** The player's reason, in their words: what the holder's people believe about the target. */
  belief?: string
  /** Hidden from the other players until the game ends (when the game allows private notes). */
  private: boolean
}

/**
 * A question an artefact asks one player (rules version 46,
 * engine/artefactChoices.ts), with the empire it is about:
 * - `confucianism`: having taken `area` from a Confucian empire, adopt its religion or see the area disordered;
 * - `buddhism`: disorder one area of `against`, which took land from it;
 * - `penance`: which area a Christian empire disorders for a fertile one lost, when it isn't the capital;
 * - `monument`: keep or destroy the canal or Great Temple in the `area` it took;
 * - `sack`: a Barbarian empire took an `area` with a city: keep or destroy it (rules version 54, any options);
 * - `temple`: keep or destroy the temple in the `area` it took (option 12, rules version 59);
 * - `climate`: halve its income for the climate, or not;
 * - `censure`: the United Nations. `ask` goes from its owner (`call`) to the others (`vote`, `waiting`, `voted`) to the empire censured (`accept`).
 *   `event`: the card played, waiting for the outcome; absent when units moved into another empire's area.
 */
export type ArtefactChoice =
  | { kind: 'confucianism'; player: PlayerId; empireId: EmpireId; area: AreaId }
  | { kind: 'buddhism'; player: PlayerId; empireId: EmpireId; against: EmpireId }
  | { kind: 'penance'; player: PlayerId; empireId: EmpireId }
  | { kind: 'monument'; player: PlayerId; empireId: EmpireId; area: AreaId; artefact: 'greatCanal' | 'greatTemple' }
  | { kind: 'sack'; player: PlayerId; empireId: EmpireId; area: AreaId }
  | { kind: 'temple'; player: PlayerId; empireId: EmpireId; area: AreaId }
  | { kind: 'climate'; player: PlayerId; empireId: EmpireId; marker: string }
  | { kind: 'censure'; player: PlayerId; empireId: EmpireId | null; mover: PlayerId; marker: string; ask: 'call' | 'vote' | 'accept'; waiting: PlayerId[]; voted: PlayerId[]; event?: ReactionPlay }

export interface GameData {
  map: MapData
  /** Empire specials are in force (rules version 2, data/cards/ce/specials.ts). Absent on games started under version 1. */
  specials?: boolean
  /** A 'no cities' icon with no age makes a Barbarian throughout (`EmpireSide.barbarianThroughout`; rules version 3). Absent on games started under 1 or 2. */
  barbarianIcons?: boolean
  /** A stack that moved into another empire's units stays there until the conflict is fought, unless it could pass through (06.017; rules version 4). Absent on games started under 1-3. */
  stopAtConflict?: boolean
  /** A stack may not pass through a land area it would leave empty: each area moved through keeps one of the empire's units unless an Explorer goes along (06.021, 06.007; rules version 6). Absent on games started under 1-4. */
  leaveBehind?: boolean
  /** CE card events take effect when played at the player's own moments (rules version 7, engine/cardEvents.ts). Absent on games started under 1-6: their events stay text only. */
  cardEvents?: boolean
  /** The own-moment CE events that needed new engine work (New Dynasty, Flood, Plague, Union, Vizier, …) take effect too (rules version 9, engine/cardEventsMore.ts). Absent on games started under 1-8. */
  moreCardEvents?: boolean
  /** Card events ask the players the card names (rules version 11, every play mode): Plague's next area is chosen by the player to the left. */
  cardAsks?: boolean
  /** A moment the involved players may play a card at (rules version 12, hotseat; engine/windows.ts): who is still to answer, and what to carry on with once all pass. */
  window?: { moment: WindowMoment; marker: string | null; empireId: EmpireId | null; asked: PlayerId[]; played: number[] }
  /** Card effects on Free progress this turn (rules version 12): none at all (Rip Van Winkle), dark ages ignored (Enlightenment) or everyone dark (Fundamentalism), and the empires that ignore dark ages and wild cards (Eureka!). */
  progressMods?: { turn: number; none?: boolean; light?: boolean; dark?: boolean; eureka?: EmpireId[] }
  /** Card effects on glory this turn (rules version 12, engine/cardEventsReact.ts): Glory? Humbug!, Glorious Glory!, La Gloire pour moi!, Glory Plus / Wilt (+/- per numbered category), Glory?, Bargain Glory, Ride to Glory, Glory Now!. */
  gloryMods?: { turn: number; humbug?: boolean; glorious?: boolean; gloire?: EmpireId[]; plus?: number; halve?: boolean; bargain?: EmpireId[]; ride?: boolean; now?: EmpireId[]; /** Side Kick (c49): pairs that score each other's glory. */ sideKick?: [EmpireId, EmpireId][]; /** Partner in Crime (c121): pairs that each add half the other's glory. */ partners?: [EmpireId, EmpireId][]; /** Bless the meek (c5): players owed 1 glory by every empire scoring more than their best. */ meek?: PlayerId[] }
  /** Cards played around marker placement this turn (rules version 12): Vibrant Dynasty's extra loose markers, Slept in, Time Wrinkle, Bribed Minister. */
  /** Golden Age (c161, rules version 12): its marker's area and empire, for this turn. */
  goldenAge?: { area: AreaId; empireId: EmpireId; turn: number }
  turnCards?: { turn: number; /** Cards on one action marker: Corrupt Administration, Shooting Star (by marker id). */ markerEffects?: { marker: string; effect: string }[]; /** Rare Conjunction / Vitesse!: the marker's empire acts again, with this action. */ again?: { marker: string; action: ActionKind }; vibrant?: PlayerId[]; wrinkle?: { face: string; done: string[] }[]; bribed?: { player: PlayerId; peek: PlayerId; placed?: boolean }; offered?: boolean; /** La Belle Alliance (c77, rules version 13): pairs of empires allied this turn. */ alliances?: [EmpireId, EmpireId][] }
  /** Plague waiting for `chooser` to pick its next area next to `last` (rules version 11, engine/cardEventsMore.ts). */
  plague?: { chosen: AreaId[]; last: AreaId; chooser: PlayerId }
  /** The last card a player drew into their hand this turn (rules version 13: Nine Lives, c43, may send it back for another). */
  drawn?: { player: PlayerId; cardId: number; turn: number }
  /** Nine Lives played on another player: they choose whether to throw that card back and draw another (rules version 13). */
  nineLives?: { player: PlayerId; cardId: number }
  /** Leaders removed this turn (rules version 13): Miracle Cure (c87) may keep one on the map. `elite` = the Romans lost an elite marker with it. */
  lostLeaders?: { leader: Leader; turn: number; elite?: boolean }[]
  /** The event cards played this turn and last turn, and what each did (PlayedEvent; engine/events.ts). Absent until the first. */
  playedEvents?: PlayedEvent[]
  /** Card reactions are asked for: an involved player holding a card that cancels an event is asked before it takes effect (rules version 11, hotseat rooms only; engine/reactions.ts). */
  reactions?: boolean
  /** The reactions beyond event cancels are asked for too (rules version 12, hotseat): Strange Omen on an artefact being played, and the Production, Manoeuvre, conflict, Trade and end-of-turn reactions (engine/reactions.ts). */
  moreReactions?: boolean
  /** The deep reaction cards (rules version 13, hotseat): Blowback, Intervention, Infiltration, Nine Lives, Miracle Cure's leader part, Secret Mobilisation, La Belle Alliance (RULES.md AMBIG-23). */
  deepReactions?: boolean
  /** The cards' area glory icons as printed (rules version 14): green on yellow-green is land areas, green on light blue is total areas, blue is sea. Under 1-13 a card scores its first transcription (`EmpireSide.gloryBeforeV14`), which had land and total swapped. */
  printedAreaIcons?: boolean
  /** Card asks only when the card could matter (rules version 15, or the `tighterAsksFromTurn` game option): Rout is asked when a side retreats (window 'retreat'), not before every round; Reserves Forward!, Second Wind and Scorched Earth are asked only when a side lost units last round, has conflict disorder, or the defender can retreat (RULES.md AMBIG-24). */
  tighterAsks?: boolean
  /** Friendly Natives and Loyal Satrap are played once the empire to start is chosen (rules version 16, window 'startChosen'), on its start areas, rather than before anyone knows which empire it is ('startStart'); the start areas' units convert after that window (RULES.md AMBIG-25). */
  chosenStart?: boolean
  /** Temples stay on the map until an empire destroys one (rules version 17, Lior 17 Dec 2026): a discarded empire's temples stay where they are, and a temple in an area that changes hands passes to its new holder (RULES.md AMBIG-29). Under 1-16 a discarded empire's temples leave the map with it (09.002, "non-city markers"). */
  templesStay?: boolean
  /** Shooting Star is played once the empire to start is chosen, knowing its leader number (rules version 18, window 'startPicked', before the empire is set up), rather than at the start of a Start empire ('startStart'). The choice waits on the step (`picked`) while the window is open (RULES.md AMBIG-30). */
  starAfterChoice?: boolean
  /**
   * Rules version 20 (or the `kingdomPool` game option): a kingdom unit is
   * placed only while the black kingdom counters of its line last
   * (data/units.ts KINGDOM_MIX, RULES.md AMBIG-32). Before, kingdoms had no limit.
   */
  kingdomPool?: boolean
  /**
   * Rules version 21 (or the `discardForts` game option): discarding an empire
   * takes its forts off the map with its other non-city markers (09.002), also
   * where its units become kingdom units. Before, a kingdom kept them (RULES.md AMBIG-33).
   */
  discardForts?: boolean
  /**
   * Rules version 22 (or the `crackTraderFromTurn` game option): Crack Trader
   * (c98) is played once the trade partner is chosen, before any card is put
   * up (window 'tradeBegun'), not before the partner is known ('tradeStart')
   * (RULES.md AMBIG-34).
   */
  crackTraderAtTrade?: boolean
  /**
   * Rules version 23 (or the `loneCommitFromTurn` game option): in a conflict,
   * a side with one unit left to commit and no other choice to make commits it
   * automatically instead of being asked (engine/conflict.ts `autoCommitLone`,
   * RULES.md AMBIG-35).
   */
  loneCommit?: boolean
  /**
   * Rules version 24 (or the `tidyEndsFromTurn` game option): nothing is left over when a battle, a Great Temple or a
   * player's part in the game ends (RULES.md AMBIG-36). The battle cards of a
   * conflict a nuke ends go to the discard pile; an area is a Great Temple's
   * holy site only while the marker is there (engine/query.ts `greatTempleOf`);
   * a player who concedes is taken out of whatever the game was waiting for
   * and it goes on for the others (engine/leave.ts).
   */
  tidyEnds?: boolean
  /**
   * Rules version 25 (or the `exactCardsFromTurn` game option): Totaler Krieg,
   * Kamikaze and Treason! count in a quick conflict (Option 13) as in a full
   * one, and Infiltration plays only an event that could be played now
   * (RULES.md AMBIG-37).
   */
  exactCards?: boolean
  /**
   * Rules version 27 (or the `halvedDisorderFromTurn` game option): when a
   * side's front values are halved (only infantry and missiles against only
   * aircraft and cavalry), so is the best front value it adds for each of its
   * opponent's conflict disorder markers (RULES.md AMBIG-39).
   */
  halvedDisorder?: boolean
  /**
   * Rules version 28: at the start of a Trade only the other players are asked
   * for a card; the trader plays theirs while choosing the partner
   * (RULES.md AMBIG-40).
   */
  tradeCardsAtPartner?: boolean
  /**
   * Rules version 32: a player isn't asked for a card before their own
   * Production, Manoeuvre or Destiny; they play it while planning the action
   * (RULES.md AMBIG-44).
   */
  cardsInPlan?: boolean
  /**
   * Rules version 29: General AI and Internet end the game as they are played,
   * and Social Media keeps the Internet from being played (RULES.md AMBIG-41).
   */
  lastArtefacts?: boolean
  /**
   * Rules version 30: a Heresy vote whose card is a 0 passes at once, with
   * nothing to share out and nobody asked (RULES.md AMBIG-42).
   */
  zeroHeresyPasses?: boolean
  /**
   * Rules version 31: with option 12 an undisordered holy site pays its +1
   * also when the empire has no temple of the religion that counts
   * (11.014, RULES.md AMBIG-43).
   */
  sitesWithoutTemple?: boolean
  /**
   * Rules version 33: there is one counter of each blue artefact, so it can't
   * be played while it is on the map, and governments and religions never run
   * out (RULES.md AMBIG-2).
   */
  boxCounters?: boolean
  /**
   * Rules version 34: the green artefacts have the counters of the box; a
   * Peace treaty takes two, and each religion's Great Temple and each canal
   * has its own (RULES.md AMBIG-2).
   */
  greenCounters?: boolean
  /** Rules version 35: there is one counter of each red artefact (RULES.md AMBIG-2). */
  oneRedCounter?: boolean
  /**
   * Rules version 36: with option 16 a Peace treaty's marker leaves the map
   * when the treaty ends, and a Great Temple's when fewer than two empires
   * have its religion (RULES.md AMBIG-45).
   */
  spentArtefacts?: boolean
  /**
   * Rules version 37: with option 16 a Peace treaty puts a marker in both
   * empires, the second one another player's and within Range of the first
   * (RULES.md AMBIG-46).
   */
  printedTreaty?: boolean
  /** Each Artist raises its empire's artefacts glory category by 1 (one of 1 if its card has none) instead of adding 1 to its count of artefacts (rules version 39, RULES.md AMBIG-49). */
  artistCategory?: boolean
  /**
   * Rules version 40, hotseat: before a Manoeuvre no other player is asked for
   * a card that could only help the empire moving, such as Shortcut or
   * Conservator; its own player plays it while planning (RULES.md AMBIG-50).
   */
  moverCardsInPlan?: boolean
  /**
   * Rules version 41: a ship in a land area between a canal's two seas leaves
   * only on the side it came from while the canal is closed (RULES.md AMBIG-51).
   */
  shipsKeepCoast?: boolean
  /**
   * Rules version 44: an empire that gains Christianity, by its card, by
   * adopting it or by a leader, has its capital disordered (RULES.md AMBIG-53).
   */
  christianityUnrest?: boolean
  /**
   * Rules version 45: a new empire's set-up battles give the defender no river
   * or invasion bonus; before, one remembered from the last Manoeuvre into the
   * same area counted (RULES.md AMBIG-54).
   */
  noStartInvasion?: boolean
  /**
   * Rules version 46: the option 16 artefacts do all that the living rules of
   * 13 May 2026 print for them (RULES.md AMBIG-55). Before, their one-time
   * effects and many of the lasting ones were missing or different.
   */
  printedArtefacts?: boolean
  /**
   * Rules version 48: a conqueror that gives up a religion for Confucianism has
   * the unrest of discarding it, unless it plays that religion's artefact card
   * (RULES.md AMBIG-55). Before, the swap was free.
   */
  swapUnrest?: boolean
  /**
   * Rules version 52: World war, Democracy and Patrie en Danger halve the total
   * cost of the units a Production builds (RULES.md AMBIG-61). Before, each
   * unit's price was halved and rounded by itself.
   */
  halvedTotals?: boolean
  /**
   * Rules version 53 (RULES.md AMBIG-62): an empire whose card has two religious
   * glory categories has room for two religions; a unit a Socialist empire
   * leaves unpaid pays it 1 money towards the others; a kingdom that resists
   * conversion doesn't hold up the action.
   */
  printedFaiths?: boolean
  /**
   * Rules version 54: battles as the living rules and the charts on the map
   * print them (RULES.md AMBIG-63): elephants are cavalry, nukes and Star Wars
   * aircraft; a river and a crossing arrow together give +2; a lost capital's
   * or leader's treasury; Barbarians may destroy a city; nukes, elephants,
   * retreats, pursuit and quick conflicts in full.
   */
  printedCombat?: boolean
  /**
   * Rules version 55 (RULES.md AMBIG-80): an event that counts leaders counts
   * an Administrator as two, a city in a Builder's area is never reduced by an
   * event, Efficient Mines may be played on a mine being played, Bumper
   * Harvest and Colonial Taxes leave the sea's income out, and the player picks
   * where Barracks Revolt starts and Colonial Taxes disorder when areas tie,
   * a Flood keeps to one river, an Uprising disorders land areas only, and the
   * second attempt of What, this knife? is on another leader. Mercenaries work
   * for an empire being started, Reserves Forward! brings back a side's last
   * units, the Golden Age builds like a Builder, goes with its area and is
   * kept by Conservator, an event on the whole table may be answered by
   * everybody, and a card that names an event may cancel it from within Range
   * of the acting empire. Before, every
   * leader counted as one, those cities fell too, Efficient Mines only raised a
   * Production, the sea paid as well, the first area by id was taken, a Flood
   * could pass on to another river, a sea area could take up one of an
   * Uprising's, and both attempts could be on the same leader.
   */
  printedEvents?: boolean
  /**
   * Rules version 56: the empire specials and leaders that still differed from
   * their cards and the rulebook follow them (RULES.md AMBIG-100 lists them).
   */
  printedSpecials?: boolean
  /**
   * Rules version 57 (RULES.md AMBIG-120): Harvest glory as printed. Sea and
   * ocean areas count for religion, every religious empire scores its holy
   * sites, Elephants are cavalry, the glory cards work on bought glory and
   * Glory? on each player's total, and the best paid of a player's own level
   * empires goes first.
   */
  printedGlory?: boolean
  /**
   * Rules version 58: movement as the living rules and the printed map have it
   * (RULES.md AMBIG-140): who boards which ship, leaders and Explorers who stay
   * with one unit all the way, fleets and aircraft passing others, Nukes and
   * Star Wars, coasts that no canal joins.
   */
  printedMovement?: boolean
  /** Without option 16: canals an empire beside them closes to other players' ships (rules version 58). It counts while that empire holds a bank. */
  canalsDenied?: { canal: string; empireId: EmpireId }[]
  /**
   * Rules version 59 (RULES.md AMBIG-160): policing leaves no land to aircraft
   * alone, and an empire that takes land with a temple may destroy it (option
   * 12).
   */
  printedDisorder?: boolean
  /** The areas whose temple the empire of this action marker was already asked about (`printedDisorder`). */
  templesAsked?: { marker: string; areas: AreaId[] }
  /**
   * Rules version 60 (RULES.md AMBIG-180): Production and Trade as printed. A
   * gift may use what the trade pays; Elephants are cavalry, Nukes and Star Wars
   * aircraft, in what they cost and who may build them; a trade with an empire
   * controlling an elephant area can bring an Elephant (Empire.elephants);
   * Elephants stay gone after age 7 (elephantsGone); a Populist at sea doubles
   * that sea's income; a capital that becomes a neutral kingdom is lost.
   */
  printedProduction?: boolean
  /** An empire has entered age 7, so no Elephant may be built again, even if no empire is in age 7 any more (rules version 60). */
  elephantsGone?: boolean
  /**
   * Rules version 61: empires start as their cards and the rulebook print it
   * (`EmpireSide.startExtras`, forts after the battles, counters that run out),
   * and a discarded empire's card goes to the discard pile (RULES.md AMBIG-200).
   */
  printedStarts?: boolean
  /**
   * Rules version 62 (RULES.md AMBIG-220): the trade cards printed "before the
   * cards are revealed" (Gazumped!, Grifter, Multilateralism, Joint Venture,
   * Rare Commodity) are played on the trade itself, once its partner is chosen:
   * by the two sides while they choose the card they put up, by the others
   * involved in the 'tradeBegun' window.
   */
  tradeCardsOnTrade?: boolean
  /**
   * Rules version 63 (RULES.md AMBIG-240): Guerillas costs a unit in every area
   * its target takes control of, vacant ones and neutral kingdoms' too, not
   * only in those won from another empire.
   */
  guerillasEverywhere?: boolean
  /**
   * Rules version 64 (RULES.md AMBIG-260): the two gold cards Total history
   * (Option 1) deals each player are empires that can start on an empty map.
   */
  unconditionalGold?: boolean
  /**
   * Rules version 65 (RULES.md AMBIG-280): Infiltration can play a Vizier on
   * an empire's card, which takes the card under the Infiltration on the
   * discard pile.
   */
  infiltratedVizier?: boolean
  /**
   * Rules version 66 (RULES.md AMBIG-300): a player whose own three counter
   * sets are in use keeps to one second colour until its sets are used too.
   */
  secondColour?: boolean
  /**
   * Rules version 67 (RULES.md AMBIG-320): with Total history (Option 1) an
   * opening hand holds two age 1 cards and no more.
   */
  twoAge1Cards?: boolean
  /**
   * Rules version 68 (RULES.md AMBIG-340): a city takes one step in a Civilise,
   * also when the Builder's comes before the empire's Urbanise.
   */
  oneCityStep?: boolean
  /**
   * Questions an artefact asks (rules version 46, engine/artefactChoices.ts),
   * answered in this order before anything else goes on; `choiceThen` is what
   * waits for them, when something does.
   */
  choices?: ArtefactChoice[]
  choiceThen?: { kind: 'finish'; marker: string } | { kind: 'movementEnds'; marker: string }
  /** The United Nations this action (rules version 46): its marker, once they were asked in it, whom they were asked about, and whether that player took the censure. */
  censure?: { marker: string; player: PlayerId; accepted: boolean }
  /** Where the units and leaders that moved this pass would go back to if censured: the last area of their empire each left (rules version 46, kept only while the United Nations are in play). */
  leftFrom?: Record<UnitId | LeaderId, AreaId>
  /** Buddhist empires that lost land to the empire manoeuvring, who may answer at the end of its action (rules version 46). */
  buddhistsWronged?: { marker: string; empires: EmpireId[] }
  /** The canals whose toll the empire acting has paid this action (rules version 46). */
  canalPaid?: { marker: string; canals: string[] }
  /**
   * Rules version 37: every colour has the unit counters of the CE counter
   * manifest, so Pink has a 6th Spear/Rifle and light Brown a 3rd Light
   * horse/Tank (RULES.md AMBIG-47).
   */
  manifestUnits?: boolean
  /** An event waiting for reactions: the event, then each cancel played on the one below it; `asked` = who is still to answer the top play, in order (engine/reactions.ts). */
  reaction?: { plays: ReactionPlay[]; involved: PlayerId[]; asked: PlayerId[] }
  /** Intervention (c138, rules version 12): while the event below runs, the card its next pick takes instead of one from the deck (from `player`'s hand, or Intervention itself). */
  intervention?: { cardId: number; player: PlayerId }
  /** Tribute markers (c27, rules version 9): on the border of a neutral land area and one an empire holds; that empire earns the neutral area's income in Production while neither changes control. */
  tributes?: { held: AreaId; neutral: AreaId; empireId: EmpireId; neutralBy: 'kingdom' | null }[]
  /** A Vizier (c92, c143) picked up from the discard pile can't be played in the same action (rules version 9): the player, the card and the marker of that action. */
  pickedUp?: { player: PlayerId; cardId: number; marker: string | null }[]
  /** The rest of the CE empire specials and every immediate-glory box (rules version 8, RULES.md AMBIG-17): Pirate State's prize ships, Free / Successor State inheritance, Phoenician bribes, Celtic chariot riders, democracy at start. Absent on games started under 1-7. */
  moreSpecials?: boolean
  /** The age 2-7 specials of the second batch (rules version 10, RULES.md AMBIG-17): Saxon ships, the Numidian cavalry swap, repeat promotions of Il Papa and the Dalai Lama, … Absent on games started under 1-9. */
  lateSpecials?: boolean
  /** Cards in this game's deck (by id). The deck itself is everything not elsewhere (see cards.ts). */
  cardIds: number[]
  discard: number[]
  /** Removed from the game (Option 2 discards). */
  removed: number[]
  /** Option 2: each player's sub-deck during the pre-game draft. */
  subdecks: Record<PlayerId, number[]> | null
  /** Bid order for choosing colours (00.011). */
  colourOrder: PlayerId[]
  /** The last action a player took, for Forum's '+1 go' (02.012). */
  lastActed: { player: PlayerId; empireId: EmpireId; action: ActionKind; turn: number } | null
  /** Where flipping stood when a marker's action began, to resume after it. */
  flipMemory: { action: ActionKind; passed: PlayerId[] } | null
  /** Option 9 (b) bonus choices this turn. */
  cadenceBonus: Record<PlayerId, EmpireId> | null
  /** Glory bought this Harvest, per player (added to the total before events, 11.017). */
  boughtGlory: Record<PlayerId, number> | null
  /** The same by the empire that paid, from rules version 57: the glory cards work on each empire's whole glory (engine/harvest.ts). */
  boughtBy?: Record<EmpireId, number>
  /** Empires whose passing level 49 has been paid its 7 glory. */
  endGloryPaid: EmpireId[] | null
  /** General AI names the winner outright (13.021; engine/civilise.ts `endByArtefact`). */
  winnerOverride: PlayerId[] | null
  /** Private looks at other players' cards (Oracle, Satellites, events), visible only to the looker. */
  peeks: { player: PlayerId; target: PlayerId; cards: number[]; turn: number; source: string; /** Stacks of units looked at by Satellites (rules version 46), as they were then. */ stacks?: { area: AreaId; empireId: EmpireId; types: string[] }[] }[]
  /** Manoeuvre bookkeeping: no more moves once disorder removal starts; who manoeuvred this action (holy war, 06.076); the pass to resume after conflicts. */
  disorderRemovedThisPass: boolean
  manoeuvred: Record<EmpireId, boolean> | null
  moveMemory: { pass: number; strategistOnly: boolean; specialLeft: number; invaded: AreaId[]; crossed: AreaId[]; crossedBy?: Record<AreaId, Crossing[]>; startControl: AreaId[] } | null
  /** Cards face-down on the table for the moment (conflict cards, a scientist's draw) — not in the deck. */
  table: number[]
  players: Record<PlayerId, PlayerData>
  firstPlayer: PlayerId
  turn: number
  empires: Record<EmpireId, Empire>
  /** Retired empires, kept for the chronicle. */
  fallen: Empire[]
  units: Record<UnitId, Unit>
  /**
   * The top counter of each stack, keyed `area|empire` (stackKey in
   * engine/query.ts): the last unit to move or be built into the area, and
   * the one unit of a stack the other players may see. Kept valid after
   * every action (settleStackTops); optional only so states saved before it
   * existed still load.
   */
  stackTops?: Record<string, UnitId>
  leaders: Record<LeaderId, Leader>
  /** Named leaders that have already appeared (08.026). */
  namedUsed: string[]
  areas: Record<AreaId, AreaState>
  markers: ActionMarker[]
  /** Option 9: cadence markers on the track this turn. */
  cadence: { noProgress: MarkerFace; noProgressIfTradeNeg: MarkerFace; extraIfTradeHigh: MarkerFace } | null
  /** Blue artefact markers on the progress track (option 16), by artefact id. */
  blueMarkers: Record<string, number>
  /** World war black marker level (option 16). */
  worldWar: number | null
  /** Option 16 state that isn't per area/empire. */
  climateClock: number | null
  climateCollapsed: boolean
  /** Consecutive halvings counted for the climate clock (04.015). */
  climateStreak: number
  irrigatedRivers: { a: AreaId; b: AreaId }[]
  peaceTreaties: { a: EmpireId; b: EmpireId; areaA: AreaId; areaB: AreaId }[]
  holyWars: { religion: Religion; area: AreaId }[]
  /** `price` (rules version 46): what its owner asks other players' ships for each action; absent = free, null = closed. It is `empireId`'s price: another owner's canal starts free again. */
  canals: { canal: string; area: AreaId; empireId: EmpireId; price?: number | null }[]
  unitedNations: EmpireId | null
  step: Step
  /** Ids for secret prompts (see redaction in rules.ts). */
  promptSeq: number
  /** Prompts whose secrets are still hidden. */
  openPrompts: number[]
  /** Secret submissions for open prompts, by player. */
  secrets: Record<string, Record<PlayerId, unknown>>
  /** Counters for ids. */
  nextId: number
  progressSeq: number
  /** Areas each empire lost this action to another player (Christianity penalty). */
  chronicle: ChronicleEvent[]
  chronicleEntries: ChronicleEntry[]
  /**
   * The game's chronicle notebook (Markdown): its cast, places, objects,
   * nicknames, record-keeping profiles, threads and table preferences, which
   * Claude carries forward with each chapter (chronicleGuide.ts). Optional
   * only so states saved before it existed still load.
   */
  chronicleNotebook?: string
  /** Retellings of one entity's story (ChronicleRetelling), oldest first. Absent until the first, so older states are unchanged. */
  chronicleRetellings?: ChronicleRetelling[]
  /** Encyclopedia articles (ChronicleArticle), one per entity. Optional: absent before the wiki. */
  chronicleArticles?: ChronicleArticle[]
  /** Podcast episodes from the annals (chroniclePodcast.ts). */
  chroniclePodcasts?: ChroniclePodcast[]
  /** Short stories of single events (chronicleStories.ts). */
  chronicleStories?: ChronicleStory[]
  /** Empire identities in the chronicle switched off by the table (CHRONICLE_SETTINGS). Absent = on. */
  chronicleIdentitiesOff?: true
  /** Empires' annals no longer reinforced after each round (CHRONICLE_SETTINGS; chronicleSources.ts). Absent = on. */
  annalSourcesAutoOff?: true
  /** Records and their keepers switched off by the table (CHRONICLE_SETTINGS; chronicleRecords.ts): every source counts as kept. Absent = on. */
  annalRecordsOff?: true
  /** How the chronicle calls Claude, per step (request kind; chronicleClaude.ts), set by the table (CHRONICLE_SETTINGS `claude`). Absent = every step as the game sets it. */
  chronicleClaude?: Partial<Record<string, ClaudeStepSettings>>
  /** The annals (AnnalEntry, chronicleAnnals.ts), oldest first. Absent until the first, so older states are unchanged. */
  annals?: AnnalEntry[]
  /** The last chronicle event the annals have told. */
  annalsThroughEvent?: number
  /** The annals' ledger (Markdown): the facts they fixed (calendar, each empire's scale, names, translations), carried to the next pass. */
  annalsLedger?: string
  /** The relations pass's entries (chronicleRelations.ts): what lay between two peoples, period by period, laid over the annals and never read by them. Only the chronicle lab writes them so far. Absent until the first. */
  relations?: RelationEntry[]
  /** What critics found weak in each empire's annals (chronicleSources.ts), oldest first. */
  annalCritiques?: AnnalCritiquePoint[]
  /** Sources that came to light about the annals (chronicleSources.ts), oldest first. The annals themselves never change. */
  annalSources?: AnnalSource[]
  /** Per meta-annal (its subject's id): the last turn its critique and sources have covered. */
  annalsSourcedThrough?: Record<string, number>
  journal: JournalNote[]
  /** Every stance the players set toward other empires, oldest first (stances.ts). Story only. Absent until the first. */
  stances?: StanceEntry[]
  /** One-shot narration of what the last action did, for describeAction. */
  lastEvents: string[]
  /** Glory scored last Harvest, per player (for the view/chronicle). */
  lastHarvest: Record<PlayerId, number> | null
  /**
   * Every glory gain or loss since the last Harvest (GloryEntry), copied into
   * the next 'harvest' chronicle event for the Harvest report and then
   * cleared. A record only: the rules never read it. Absent until the first
   * gain, so older states are unchanged.
   */
  turnGlory?: GloryEntry[]
  /** Option 11: glory markers left in the bank. */
  gloryBank: number | null
  ended: { reason: string } | null
}

// ---------------------------------------------------------------- actions

interface Base {
  playerId: PlayerId
}

/** One chronicle step's Claude settings (chronicleClaude.ts): its model, effort and reply budget, and whether it goes through the Message Batches API. Left out, as the game sets it. */
export interface ClaudeStepSettings {
  model?: string
  effort?: 'low' | 'medium' | 'high' | 'xhigh' | 'max'
  maxTokens?: number
  batch?: true
}

export type GameAction =
  // set-up
  | (Base & { type: 'SUBDECK_PICK'; prompt: number; middle: number; discard: number; happy: boolean })
  | (Base & { type: 'REDEEM'; discard: number[] })
  | (Base & { type: 'BID'; prompt: number; cardId: number })
  | (Base & { type: 'CHOOSE_COLOUR'; colour: string })
  | (Base & { type: 'DISCARD_TO_LIMIT'; discard: number[] })
  // turn start
  | (Base & { type: 'DRAFT_MARKER'; face: MarkerFace })
  | (Base & { type: 'PLACE_MARKERS'; prompt: number; placements: { empireId: EmpireId | null; face: MarkerFace; plan?: ActionKind }[] })
  /** What a face-down Wild card really is (ActionMarker.plan); null = ask at every action again. */
  | (Base & { type: 'WILD_PLAN'; markerId: string; plan: ActionKind | null })
  | (Base & { type: 'PLACE_CADENCE'; noProgress: MarkerFace; noProgressIfTradeNeg: MarkerFace; extraIfTradeHigh: MarkerFace })
  // every action
  | (Base & { type: 'FLIP'; markerId: string; as?: ActionKind; forumPass?: boolean })
  | (Base & { type: 'PASS_ACTION' })
  | (Base & { type: 'PRE_ACTION'; power: 'christianityConvert' | 'christianityDisorder' | 'buddhismCalm' | 'populistCalm' | 'oracle' | 'satellites' | 'none'; area?: AreaId; unitId?: UnitId; target?: PlayerId; cards?: number; /** Satellites (rules version 46): the target's stacks to look at, 1 money each like a card. */ stacks?: { area: AreaId; empireId: EmpireId }[] })
  | (Base & { type: 'HERESY_PROPOSE'; removeWithLeader: boolean; proposal?: Record<EmpireId, number> })
  | (Base & { type: 'HERESY_VOTE'; prompt: number; yes: boolean })
  | (Base & { type: 'USE_PLUS_GO'; as: ActionKind; empireId: EmpireId })
  // 1 start empire
  | (Base & { type: 'START_EMPIRE'; cardId: number; counterSet: string; homeland?: AreaId; /** Where a card leaves a choice of start areas: those picked, one of `startOptions`. */ starts?: AreaId[]; /** The empire to start level with, where the card allows it instead of its set-up number (rules version 61). */ beside?: EmpireId; /** An artefact the card's special lets it start with (`EmpireSpecials.mayStartWith`: democracy for c5 in age 2, c159). */ startsWith?: string })
  | (Base & { type: 'SETUP_LEADER'; name: string; area: AreaId })
  | (Base & { type: 'SETUP_CAPITAL'; area: AreaId })
  | (Base & { type: 'MARRY'; /** Hapsburgs (c46): the empire whose card gets the marriage marker. */ empireId: EmpireId })
  | (Base & { type: 'SETUP_SPECIAL'; /** India, Pakistan (c151, c152): the adjacent non-neutral area to disorder. */ disorder?: AreaId; /** Iran (c154): the religion to adopt, and from which empire in Range. */ adopt?: string; fromEmpireId?: EmpireId })
  // 2 production
  | (Base & { type: 'DISBAND'; unitIds: UnitId[] })
  | (Base & { type: 'BUILD'; unitType: string; area: AreaId; count?: number })
  | (Base & { type: 'BUILD_FORT'; area: AreaId })
  | (Base & { type: 'BUILD_ELITE' })
  // 3 trade
  | (Base & { type: 'TRADE_WITH'; partner: EmpireId | 'deck' })
  | (Base & { type: 'TRADE_BACK' })
  | (Base & { type: 'TRADE_CARD'; prompt: number; cardId: number | 'deck' | 'none' })
  | (Base & { type: 'TRADE_SETTLE'; gift: number; keep?: number; advance?: number; /** Rare Commodity (c42): this side decides the cards are not swapped. */ noSwap?: boolean; /** Numidians (c114): two of its cavalry to place in the partner's capital as the partner's units. */ cavalrySwap?: UnitId[] })
  // 4 manoeuvre
  | (Base & { type: 'MOVE'; unitIds: UnitId[]; leaderIds?: LeaderId[]; path: AreaId[] })
  /** Several MOVEs submitted together, applied in order (all or none). `events` (rules version 32): the cards planned with them, played before the first move; with any, `moves` may be empty. */
  | (Base & { type: 'MOVES'; moves: { unitIds: UnitId[]; leaderIds?: LeaderId[]; path: AreaId[] }[]; events?: { cardId: number; target?: string; choice?: string }[] })
  | (Base & { type: 'REMOVE_DISORDER'; area: AreaId; /** The unit the policing costs (06.031); without it, the weakest that may go. */ unitId?: UnitId })
  | (Base & { type: 'END_MOVEMENT' })
  | (Base & { type: 'RESOLVE_CONFLICT'; area: AreaId })
  | (Base & { type: 'RETREAT'; retreat: boolean; to?: Record<UnitId, AreaId> })
  | (Base & { type: 'REDRAW'; redraw: boolean })
  /** `front`: which of `unitIds` fight in the front line — half of them, rounded up (06.036); absent = the engine picks the best line. */
  | (Base & { type: 'COMMIT'; prompt: number; unitIds: UnitId[]; tactician: boolean; destroyNuke?: boolean; front?: UnitId[]; /** Pirate State (c98): its prize if it wins this conflict at sea — a lost ship or 3 money. */ prize?: 'ship' | 'money'; /** Kamikaze (c150). */ kamikaze?: boolean; /** Outflank (c64): uncommitted units sent round the flank. */ outflank?: UnitId[]; /** Sun of Austerlitz (c67): 1-3 opponent units that must be committed. */ force?: UnitId[]; /** Reinforcements (c90): units (bar the last) moved in from one adjacent area held only by this side. */ reinforce?: { from: AreaId; unitIds: UnitId[] } })
  | (Base & { type: 'BRIBE'; /** Phoenicians (c9): pay the other side 1 money per unit to make it retreat before the conflict is resolved, or not. */ pay: boolean })
  | (Base & { type: 'PURSUIT_LOSSES'; unitIds: UnitId[] })
  | (Base & { type: 'CENSURE'; call: boolean })
  /** Answer the question an artefact asks you (GameData.choices): the `id` of one of its options (engine/artefactChoices.ts choiceOptions). */
  | (Base & { type: 'ANSWER_ARTEFACT'; pick: string })
  /** What other players' ships pay to use your canal, each action (Great Canal, rules version 46): 0 = free, null = closed. Any time. */
  | (Base & { type: 'SET_CANAL'; canal: string; price: number | null })
  // 5 destiny
  | (Base & { type: 'DESTINY'; discard: number[] })
  | (Base & { type: 'DESTINY_DISCARD'; discard: number[] })
  // 6 civilise
  | (Base & { type: 'PLAY_ARTEFACT'; cardId: number; empireId: EmpireId; area?: AreaId; secondEmpireId?: EmpireId; secondArea?: AreaId })
  /** `choice`: the event's second choice where it has one (engine/cardEvents.ts `choices`), e.g. which artefact Land Reforms discards; for an event that takes several (New World's areas), their ids joined by `|`. */
  | (Base & { type: 'PLAY_EVENT'; cardId: number; target?: string; choice?: string })
  /** Answer an event others played that involves you (rules version 11, hotseat): cancel the play on top of the reaction window with a card from your hand, or pass (no card). */
  | (Base & { type: 'REACT'; cardId?: number; target?: string; choice?: string })
  /** Play nothing (more) at this moment (rules version 12, hotseat: engine/windows.ts). */
  | (Base & { type: 'PASS_WINDOW' })
  | (Base & { type: 'KEEP_CARDS'; cardIds: number[] })
  | (Base & { type: 'KISMET'; keep: boolean })
  /** Be asked, or not, about reacting with a part of a card (rules version 11, hotseat): kept per player and card part. 'myTurn': only while one of the player's own markers acts. */
  | (Base & { type: 'ASK_REACTION'; cardId: number; part: ReactionPart; ask: boolean | 'myTurn' })
  /** Carry Plague on to an area next to the one it last struck (rules version 11). */
  | (Base & { type: 'PLAGUE_AREA'; area: AreaId })
  /** Nine Lives played on you (rules version 13): throw back the card you drew and draw another, or keep it. */
  | (Base & { type: 'NINE_LIVES'; redraw: boolean })
  /** Secret Mobilisation (rules version 13): put all of an empire's reserve units in one area it controls, during a Manoeuvre. */
  | (Base & { type: 'PLACE_RESERVE'; empireId: EmpireId; area: AreaId })
  | (Base & { type: 'REMOVE_LEADER'; leaderId: LeaderId })
  | (Base & { type: 'PROMOTE_NAMED'; name: string; area: AreaId })
  | (Base & { type: 'DRAW_LEADER' })
  | (Base & { type: 'KEEP_LEADER'; keep: boolean; area?: AreaId })
  /** Assassins (c109, rules version 10): attempt to assassinate a leader of an empire in Range, during Civilise. */
  | (Base & { type: 'ASSASSINATE'; leaderId: LeaderId })
  /** Keep the card picked for an assassination, or discard it and pick another ("6, Assassin events"). */
  | (Base & { type: 'ASSASSIN_PICK'; keep: boolean })
  | (Base & { type: 'ADOPT'; artefact: string; fromEmpireId: EmpireId; order?: string[] })
  /** A Religious leader starts a religion as if its artefact card were played (living rules, Leaders: Religious). */
  | (Base & { type: 'FOUND_RELIGION'; artefact: string })
  | (Base & { type: 'PLACE_HOLY_WAR'; area: AreaId })
  | (Base & { type: 'DISCARD_FAITH'; artefact: string; cardId?: number })
  | (Base & { type: 'VOTE_DEFENDER' })
  | (Base & { type: 'MODERNISE'; unitIds: UnitId[]; toType: string })
  /** Reform the Army (c146, rules version 9): replace these units with this type, free. */
  | (Base & { type: 'REFORM'; unitIds: UnitId[]; toType: string })
  | (Base & { type: 'PAY_DISORDER'; areas: AreaId[] })
  | (Base & { type: 'FREE_DISORDER'; via: 'greatPyramid' | 'summerPalace'; area: AreaId })
  | (Base & { type: 'URBANISE'; areas: AreaId[] })
  | (Base & { type: 'BUILDER'; area: AreaId; what: 'fort' | 'city' })
  | (Base & { type: 'BUILD_TEMPLE'; area: AreaId; religion: Religion })
  | (Base & { type: 'DESTROY_TEMPLE'; area: AreaId })
  | (Base & { type: 'SET_HOMELAND' })
  /**
   * A Civilise planned on the table and sent at once: its parts in order (the
   * Civilise actions above and PLAY_EVENT, without playerId), each run as if
   * submitted on its own, then `end` finishes Civilise. One log entry. An
   * event whose effect is random (a card pick) can't be previewed, so the
   * table sends the plan so far with it rather than planning past it.
   */
  | (Base & { type: 'CIVILISE'; parts: CivilisePart[]; end?: boolean })
  /**
   * A build planned on the table and sent at once — an empire's set-up build
   * or a Production: its parts in order (DISBAND — the units not maintained,
   * first, when the treasury can't keep them all — then PLAY_EVENT for the
   * action's own events (rules version 7: income events come before any
   * build), then BUILD, BUILD_FORT, SETUP_LEADER, BUILD_ELITE; without
   * playerId), each run as if submitted
   * on its own, then
   * `end` finishes the build (as END_ACTION does). One log entry. The single
   * actions still work, so games logged before this replay unchanged.
   */
  | (Base & { type: 'BUILD_PLAN'; parts: BuildPlanPart[]; end?: boolean })
  | (Base & { type: 'END_ACTION' })
  // 7 discard
  | (Base & { type: 'DISCARD_EMPIRE' })
  // end of turn
  | (Base & { type: 'CADENCE_BONUS'; empireId: EmpireId })
  | (Base & { type: 'BUY_GLORY'; purchases: Record<EmpireId, number> })
  | (Base & { type: 'HOCK'; sales: Record<EmpireId, number> })
  // narrative (never affects the rules)
  /** `plan`: a per-empire note written with the action markers (JournalNote.plan); needs `empireId`. `ahead`: a note for that empire's next turn (JournalNote.ahead); needs `empireId` too, and an empty text takes it back. */
  | (Base & { type: 'NOTE'; text: string; private: boolean; empireId?: EmpireId | null; plan?: NotePlan; ahead?: boolean })
  /** Set one of your empires' stances toward other empires (story only, stances.ts); several at once, one log entry. */
  | (Base & { type: 'STANCE'; empireId: EmpireId; set: { target: EmpireId; stance: Stance; belief?: string }[]; private: boolean })
  /** `summary`, `segments` and `imagePrompts` are optional (a structured reply, chronicleReply.ts): absent, the chapter is stored exactly as before. */
  | (Base & { type: 'CHRONICLE'; title: string; text: string; coversThroughEvent: number; notebook?: string; summary?: string; segments?: ChronicleSegment[]; imagePrompts?: string[]; auto?: boolean })
  /** Keep an encyclopedia article (ChronicleArticle); it replaces the entity's earlier one. */
  | (Base & { type: 'CHRONICLE_PODCAST'; request: string; title: string; description: string; lines: { speaker: string; text: string }[]; items: string[]; references: string[] })
  | (Base & { type: 'CHRONICLE_PODCAST_DELETE'; seq: number })
  | (Base & { type: 'CHRONICLE_STORY'; event: string; focus?: string; style: string; narrator: StoryNarrator; roll?: number; title: string; teller: { name: string | null; who: string }; text: string; liberties: string[]; items: string[]; references: string[] })
  | (Base & { type: 'CHRONICLE_STORY_DELETE'; seq: number })
  | (Base & { type: 'CHRONICLE_ARTICLE'; entityId: string; title: string; lead: string; infobox: [string, string][]; sections: { heading: string; text: string }[]; seeAlso: string[]; media: { caption: string; prompt: string }[]; references?: string[]; request?: string })
  /** Clear the whole chronicle: every chapter, retelling and article, and the notebook back to its template. Notes stay. */
  | (Base & { type: 'CHRONICLE_CLEAR'; /** 'chapters': only the chapters, their retellings and the notebook; the annals and the wiki stay. 'annals': only the annals and their ledger; the chapters, the notebook and the wiki stay. Default: everything. */ only?: 'chapters' | 'annals' })
  /** Chronicle settings, changeable mid-game and shared by the table: `identities` turns empire identities in the chronicle on or off (chronicleIdentities.ts). */
  | (Base & { type: 'CHRONICLE_SETTINGS'; identities?: boolean; autoSources?: boolean; records?: boolean; /** The chronicle's Claude settings per step, replacing the table's (chronicleClaude.ts); `{}` puts every step back as the game sets it. */ claude?: Partial<Record<string, ClaudeStepSettings>> })
  | (Base & { type: 'NOTEBOOK'; text: string })
  | (Base & { type: 'CHRONICLE_IMAGE'; entityId: string; media: number; url: string })
  | (Base & { type: 'CHRONICLE_RETELLING'; entityId: string; coversSegments: string[]; title: string; text: string })
  /** Keep the annals of one stretch of play (chronicleAnnals.ts): its entries, through event `coversThroughEvent`, and the updated ledger. */
  | (Base & { type: 'CHRONICLE_ANNALS'; entries: AnnalEntry[]; coversThroughEvent: number; ledger?: string; auto?: boolean })
  | (Base & { type: 'CHRONICLE_ARCS'; entries: AnnalEntry[]; serves: { entry: string; ambition: string }[]; auto?: boolean })
  | (Base & { type: 'CHRONICLE_SOURCES_DELETE'; /** The meta-annal's subject (`empire:`, `char:` or `area:` id). */ subject: string; /** Sources and critique points to delete (`source:`/`crit:` ids). */ ids?: string[]; /** Delete everything the subject's passes made from this turn on and reopen its window there (to regenerate). */ reopenFrom?: number; /** Delete everything the subject's passes made in this layer and deeper (to regenerate a deeper layer). */ layerFrom?: number })
  | (Base & { type: 'CHRONICLE_SOURCES'; /** The meta-annal's subject (`empire:`, `char:` or `area:` id). */ subject: string; /** The last turn this pass covered (one before the latest the annals wrote). */ throughTurn: number; /** 1 (default): a new window; 2+: a deeper layer over the turns already reinforced. */ layer?: number; points: AnnalCritiquePoint[]; sources: AnnalSource[]; auto?: boolean; /** A player's question or instruction this pass answers: kept beside the windows, moving none. */ asked?: string })

/** The actions a Civilise plan (CIVILISE) may contain. */
export const CIVILISE_PARTS = ['PLAY_EVENT', 'PLAY_ARTEFACT', 'REFORM', 'REMOVE_LEADER', 'PROMOTE_NAMED', 'DRAW_LEADER', 'KEEP_LEADER', 'ADOPT', 'FOUND_RELIGION', 'PLACE_HOLY_WAR', 'DISCARD_FAITH', 'VOTE_DEFENDER', 'MODERNISE', 'PAY_DISORDER', 'FREE_DISORDER', 'URBANISE', 'BUILDER', 'BUILD_TEMPLE', 'DESTROY_TEMPLE', 'SET_HOMELAND'] as const
type CivilisePartAction = Extract<GameAction, { type: (typeof CIVILISE_PARTS)[number] }>
export type CivilisePart = CivilisePartAction extends infer A ? (A extends unknown ? Omit<A, 'playerId'> : never) : never

/** The actions a build plan (BUILD_PLAN) may contain. */
export const BUILD_PLAN_PARTS = ['PLAY_EVENT', 'DISBAND', 'BUILD', 'BUILD_FORT', 'SETUP_LEADER', 'BUILD_ELITE'] as const
type BuildPlanPartAction = Extract<GameAction, { type: (typeof BUILD_PLAN_PARTS)[number] }>
export type BuildPlanPart = BuildPlanPartAction extends infer A ? (A extends unknown ? Omit<A, 'playerId'> : never) : never
