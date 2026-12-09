// Every pool of terms the chronicle's engine side draws from, in one place so
// they are easy to update (Lior, 8 Dec 2026). Narrative only: nothing here
// touches the rules, so a change needs no rulesVersion bump (a running game's
// later briefs just read differently).
//
// Read by chronicleReadings.ts (calendar, presence, lenses, origins,
// mechanics that are already a story) and chronicleBattleSheet.ts (battles).
// A pool is a menu the engine rolls inside, seeded by the game, so it varies
// between games; the narrator may still go beyond it where the guide says so.
// Keep entries plain and uneven: every label here shows up in stories.

// ---------------------------------------------------------------- time (point 11)

/** The year the game's first turn begins (astronomical year: -1799 is 1800 BC). */
export const START_YEAR = -1799

/**
 * How long one turn lasts, by the world's age (the highest age any empire has
 * reached as the turn begins): [shortest, longest] in years. Ancient turns can
 * span decades or a century; later ages are shorter and more even (`even`:
 * the roll averages two draws).
 */
export const TURN_SPANS: Record<number, { min: number; max: number; even?: true }> = {
  1: { min: 20, max: 150 },
  2: { min: 15, max: 110 },
  3: { min: 12, max: 80 },
  4: { min: 10, max: 50, even: true },
  5: { min: 6, max: 35, even: true },
  6: { min: 4, max: 20, even: true },
  7: { min: 1, max: 10, even: true },
}

// ---------------------------------------------------------------- places (point 2)

/** Who held an area, when no tracked empire did. */
export const UNTRACKED = {
  nobody: 'lands outside any tracked state',
  kingdom: 'a state outside the tracked empires',
}

// ---------------------------------------------------------------- presence outside contests (point 1)

export const PRESENCE = {
  reach: { sea: 'by sea: ships for crossing and carrying, not warships', land: 'overland' },
  distance: { near: 'next door to its own lands', sea: 'across the sea from its own lands', far: 'well beyond its own lands' },
  spread: { one: 'a single move: a deliberate venture', two: 'two directions at once', many: 'many directions at once: clans scattering' },
  /** What it sent, against its own other forces: its commitment. */
  commitment: { humble: 'its humblest forces: testing the water', ordinary: 'its ordinary strength', best: 'its best: a statement' },
  /** Against its neighbours, from the third turn: the impression it makes. */
  impression: { ahead: 'better equipped than its neighbours: something to be awed by, imitated or envied', behind: 'less advanced than its neighbours' },
  /** Share of the empire's effective strength. `young`: an empire that rose this turn or the last. */
  share: {
    most: 'most of its strength',
    mostYoung: 'most of a young people: a founding gamble, almost an exodus',
    large: 'a large part of its strength',
    part: 'a part of its strength',
    small: 'a small part of its strength',
  },
  /** Front and support in what it sent. */
  balance: {
    whole: 'those who lead and those who sustain them together: a whole community that can last',
    front: 'all spearhead and little behind it: adventurers or a war band',
    support: 'much behind and little spearhead: traders or priests, with nobody settling',
  },
  /** What became of a foothold by now. */
  follows: { rooted: 'took root: it was built up', outpost: 'is still held, an outpost', faded: 'faded: it was lost or abandoned' },
}

// ---------------------------------------------------------------- contests (points 1, 5, 7)

/**
 * What kind of happening a contest between two empires was. One is rolled per
 * pair of empires per turn: all their clashes that turn are one struggle. The
 * weight is the base chance; chronicleReadings.ts lowers kinds used recently
 * and follows mechanics that already name the kind. A game may write its own
 * list in the ledger's "Lenses" section, which then replaces this one.
 */
export const LENSES: { id: string; weight: number }[] = [
  { id: 'war', weight: 3 },
  { id: 'trade or debt', weight: 2 },
  { id: 'faith or prophecy', weight: 1.5 },
  { id: 'a marriage', weight: 1 },
  { id: 'succession', weight: 1 },
  { id: 'migration', weight: 1.5 },
  { id: 'revolt', weight: 1 },
  { id: 'diplomacy', weight: 1.5 },
  { id: 'betrayal', weight: 1 },
]

/** A lens used this recently (in the ledger's Contests, newest last) weighs this much less, unless it is the same pair (an echo). */
export const LENS_RECENT = { lines: 8, factor: 0.25 }

/** In a contest, how much better one side's forces were (effective strength per force). */
export const ARMS = { even: 'about as well armed', better: 'better armed and trained', far: 'far better armed and trained: things the other side had never seen', lighter: 'more lightly armed' }

/**
 * What a side's edge in arms consisted of, rolled per contest (round 3 of the
 * annals loop: "better armed" alone was dropped by every writer). The lens
 * still decides what the edge looks like: in a faith contest an edge in
 * knowledge may be a written rite.
 */
export const EDGES: { id: string; weight: number }[] = [
  { id: 'metal and what it makes', weight: 1 },
  { id: 'training and order: how they moved and held together', weight: 1 },
  { id: 'beasts, vehicles or boats', weight: 0.8 },
  { id: 'protection: what they wore, carried or built around them', weight: 1 },
  { id: 'knowledge: writing, reckoning, routes, signals', weight: 0.8 },
  { id: 'supply: how they were fed, paid and kept together', weight: 1 },
]

/**
 * What kind of venture a people's move into new land or sea was, rolled per
 * people per turn (round 3: an unrolled sea venture read as generic). The
 * qualities beside it (reach, share, balance) still bind.
 */
export const VENTURES: { id: string; weight: number }[] = [
  { id: 'trade: a route, a market or a monopoly', weight: 2 },
  { id: 'settlement: families looking for land or water', weight: 1.5 },
  { id: 'conquest: tribute or obedience demanded', weight: 1.5 },
  { id: 'a mission of faith', weight: 1 },
  { id: 'flight or exile from trouble at home', weight: 0.8 },
  { id: 'exploration: a ruler’s curiosity or a search for something named', weight: 0.8 },
  { id: 'raiding: wealth carried home', weight: 1 },
  { id: 'a claim by marriage, kinship or alliance', weight: 0.8 },
]

/**
 * First sounds for the names minted for each people in a stretch, rolled per
 * game (round 3: independent runs all minted the same names). Consonants
 * and vowels, so every language can start a name with one.
 */
export const NAME_SOUNDS = 'B D G H K L M N P R S T Z A E I U'.split(' ')

/** The engine's front and support in a contest, as roles (a spearhead and what stands behind it), never weapons; the lens decides what they are. */
export const CONTEST_BALANCE = {
  whole: 'a strong spearhead with much behind it',
  front: 'all spearhead and little behind it',
  support: 'a thin spearhead with much behind it',
}

/**
 * Something outside a commander's control, by how far the side's card stood
 * from the middle. No menu of causes: the narrator chooses what it was,
 * fitted to the lens, the people and the place, and never reuses one the
 * ledger's Contests already used except as a deliberate echo.
 */
export const OUTSIDE_CONTROL = {
  disaster: 'something outside their control went badly wrong for them',
  setback: 'something outside their control went against them',
  advantage: 'something outside their control went their way',
  windfall: 'something outside their control went remarkably their way',
}

/**
 * Where what lay outside a side's control came from: rolled by the engine per
 * side per contest (never the same for both sides), so the narrator's cause
 * isn't always the first that comes to mind. Only the domain is given; what
 * it was is the narrator's, fitted to the lens, people, place and years.
 */
export const OUTSIDE_DOMAINS: { id: string; weight: number }[] = [
  { id: 'their own ranks: who they were, how they held together', weight: 1 },
  { id: 'the other side: something it did or had that no one foresaw', weight: 1 },
  { id: 'news or people from elsewhere, far from this place', weight: 1 },
  { id: 'the land and the way there', weight: 1 },
  { id: 'what they carried, or failed to: goods, food, gifts, tools', weight: 1 },
  { id: 'those who led them, or one person among them', weight: 1 },
  { id: 'the people of the place, who were neither side', weight: 1 },
  { id: 'the sky and the season', weight: 0.6 },
  { id: 'the gods, as both sides read the signs', weight: 0.4 },
]

/**
 * What form the outside circumstance took, rolled with its domain (round 3
 * of the annals loop: "those who led them" became a fever death in every
 * run, "what they carried" spoiled grain). Sickness and hunger stay possible
 * but rare: they are the first that comes to mind.
 */
export const OUTSIDE_FORMS: { id: string; weight: number }[] = [
  { id: 'a quarrel or a split', weight: 1 },
  { id: 'a mistake of judgement', weight: 1 },
  { id: 'a broken promise', weight: 1 },
  { id: 'an absence or a delay', weight: 1 },
  { id: 'a loss, a theft or a ruin', weight: 1 },
  { id: 'an accident', weight: 0.8 },
  { id: 'a discovery or a revelation', weight: 0.8 },
  { id: 'a death', weight: 0.5 },
  { id: 'sickness or hunger', weight: 0.2 },
]

/** What the winner of a bout could not have done without, as qualities. */
export const DECIDED_BY: Record<string, string> = {
  cards: 'what lay outside the commanders’ control',
  terrain: 'ground that favoured the defender',
  fort: 'the fortifications',
  city: 'the city and its walls',
  'river or crossing': 'a river to cross',
  invasion: 'the disorder of a landing from the sea',
  age: 'being more advanced',
  elites: 'veteran guards',
  'conflict disorder': 'an enemy already spent',
}

/** The engine's notes on a matchup, read as qualities. */
export const MATCHUPS: [RegExp, string][] = [
  [/horse|cavalry|chariot/i, 'the faster side, which the other had no answer to'],
  [/siege|city ignored/i, 'engines that made the walls count for nothing'],
  [/ship|sea|naval/i, 'one side at home on the water'],
]

/** Losses, never none. */
export const LOSSES = {
  lightWon: 'light losses: dead and wounded, but no part of their strength broken',
  lightLost: 'real losses, though they held together',
  significant: 'significant losses, a part of their strength broken',
  heavy: 'heavy losses, about half their strength',
  most: 'most of their strength lost',
  all: 'everything they brought, destroyed or scattered',
}

// ---------------------------------------------------------------- origins (point 4)

/**
 * How an empire came about, rolled when it starts. `signals` multiply the
 * weight: `converts` (its start won over another people's forces), `taken`
 * (its start lands were another empire's), `neighbours` (per neighbouring
 * empire), `alone` (no neighbouring empire), `coastal` (it starts on a coast).
 * The narrator may invent another when the place and neighbours suggest one.
 */
export const ORIGINS: { id: string; weight: number; converts?: number; taken?: number; neighbours?: number; alone?: number; coastal?: number }[] = [
  { id: 'native: a people of the land rising', weight: 1, alone: 4 },
  { id: 'offshoot of a neighbouring people', weight: 0.5, neighbours: 1.5 },
  { id: 'breakaway', weight: 0.3, taken: 5 },
  { id: 'invaders', weight: 0.6 },
  { id: 'refugees', weight: 0.5 },
  { id: 'successor', weight: 0.2, converts: 8 },
  { id: 'colonists, or a colony broken free', weight: 0.4, coastal: 2.5 },
  { id: 'exiles or a banished faction', weight: 0.5, neighbours: 1.2 },
  { id: 'mercenaries or a war band that seized power', weight: 0.5, taken: 2 },
  { id: 'a confederation of tribes', weight: 0.8, alone: 2 },
  { id: 'a sect that became a state', weight: 0.4 },
  { id: 'a merchant league or city alliance', weight: 0.4, coastal: 2 },
  { id: 'a conquered people rising against its masters', weight: 0.2, taken: 4, converts: 2 },
  { id: 'a junior branch of a neighbouring dynasty', weight: 0.3, neighbours: 1.5 },
  { id: 'settled nomads', weight: 0.7, alone: 2 },
  { id: 'a vassal or frontier province turned sovereign', weight: 0.2, taken: 3 },
  { id: 'heirs of a fallen empire', weight: 0.2, converts: 3 },
]

// ---------------------------------------------------------------- mechanics that are already a story (point 6)

/** Card events whose record is a betrayal: the narrator tells the betrayal that is actually there. */
export const BETRAYAL_EVENTS = ['Treachery', 'Defector!', 'Treason!']
/** Empire powers (ChronicleEvent data.power) that are already a story, with what kind. */
export const STORY_POWERS: Record<string, string> = {}

// ---------------------------------------------------------------- identity core (point 3, PROVISIONAL)

/**
 * What a people prizes, from its harvest glory categories: the core of its
 * identity in the story pass (never the annals). Lior chose on 8 Dec 2026 to
 * keep the rolled identity menus with these as their core, PROVISIONALLY:
 * ask him again whether identities should instead be written once per empire.
 * `{region}`, `{resource}` and `{religion}` are filled in.
 */
export const GLORY_CORE: Record<string, string> = {
  cities: 'its cities: building, crowding, ruling from walls',
  ships: 'its ships: the sea as its road and its pride',
  cavalry: 'its horsemen: speed, raiding, the open plain',
  landUnits: 'its hosts on land: numbers under arms',
  artefacts: 'its wonders and treasures: things that outlast their makers',
  progress: 'learning and new ways: being ahead',
  money: 'wealth: the treasury and what it buys',
  homeland: 'its homeland: the land it came from, held at any cost',
  nonEuropean: 'lands far from the old centres',
  religion: 'its faith ({religion}) and its spread',
  resource: 'a good of the earth: {resource}',
  areas: 'holding {region}',
}

// ---------------------------------------------------------------- how a people fares (point 3, PROVISIONAL with the core)

/** The four stories of fidelity (doing what its ambition wants) and fortune (actually gaining). */
export const FORTUNES = {
  goldenAge: 'a golden age: doing what it has always wanted, and thriving on it',
  fallingBehind: 'a proud people falling behind: true to what it prizes, and losing ground anyway',
  becoming: 'a people becoming something else: its renown now comes from outside what it has prized',
  decline: 'decline: neither true to what it prized nor gaining',
}

/** Its standing among the peoples moving while it stayed the same. */
export const RELATIVE = {
  eclipsed: 'eclipsed through no fault of its own: it stayed the same while others rose past it',
  raised: 'a quiet power made great by others’ fall: it stayed the same while those above it fell',
}

/** Story points and shifts in where its renown comes from. */
export const GLORY_SHIFTS = {
  storyPoint: 'more of what it prizes',
  lessOf: 'less of what it prizes',
  newSource: 'renown from a new source',
  lostSource: 'no longer renowned for',
}

// ---------------------------------------------------------------- what a happening did, in words (the annals brief)

/** The details under each happening in the annals brief: what the record changed, never counts, prices or unit names. */
export const DETAILS = {
  raised: 'raised forces at',
  manned: 'manned ships at',
  lost: 'lost forces at',
  moved: 'sent forces',
  bySea: 'by sea',
  modernised: 're-equipped its forces at',
  converted: 'forces went over to them at',
  tookControl: 'took hold of',
  lostControl: 'lost hold of',
  town: 'a town was founded at',
  grew: 'the city grew at',
  shrank: 'the city declined at',
  capital: 'made its capital at',
  fortRaised: 'a stronghold was raised at',
  fortLost: 'the stronghold was lost at',
  disorder: 'slipped out of anyone’s hand',
  calmed: 'order returned to',
  temple: 'a temple was raised at',
  templeLost: 'a temple fell at',
  advanced: { one: 'took a step forward in learning and institutions', many: 'took several steps forward in learning and institutions', back: 'fell back in learning and institutions' },
  elites: { gained: 'gained a veteran guard', lost: 'lost a veteran guard' },
  treasury: { all: 'spent nearly all its treasury', much: 'spent much of its treasury', little: 'spent a little of its treasury', grew: 'its treasury grew', filled: 'its treasury filled' },
  gained: 'gained (translate it)',
  gone: 'no longer had (translate it)',
}

// ---------------------------------------------------------------- a contest as one arc (Lior, 8 Dec 2026: no step-by-step commitments)

/** How a contest went, merged by the engine into one arc: its phases joined in order. */
export const ARC = {
  first: 'first',
  then: 'then',
  last: 'and at last',
  attackerThrownBack: 'the {a} were thrown back',
  defenderGaveWay: 'the {d} gave way',
  bothBroke: 'both sides broke',
  neither: 'neither gave way',
  oneClash: 'it was settled in one clash:',
  /** How each side spent its strength over the whole contest. */
  spent: {
    allAlong: 'put everything in from the start',
    late: 'held back at first, then put everything in',
    never: 'never put in more than a part of its strength',
    some: 'put in a part and kept the rest back',
  },
  /** How it ended, from the last phase's margin. */
  ending: { tie: 'with nothing between them', narrow: 'narrowly', clear: 'clearly', rout: 'overwhelmingly' },
}

// ---------------------------------------------------------------- how a story ends (Lior, 8 Dec 2026: every section ended the same way)

/**
 * The closing move of each people's story in a chapter, rolled by the engine
 * per people per chapter, away from the closings the notebook's "Closings"
 * recorded recently. `none` is no closing line at all: stop when the telling
 * stops.
 */
export const CLOSINGS: { id: string; weight: number }[] = [
  { id: 'none: no closing line; stop when the telling stops', weight: 3 },
  { id: 'a grudge born or fed', weight: 1 },
  { id: 'a thread carried forward', weight: 1 },
  { id: 'a lesson someone drew, rightly or wrongly', weight: 1 },
  { id: 'silence: end on the bare fact, no comment', weight: 1.5 },
  { id: 'a look ahead to what was coming', weight: 1 },
  { id: 'an image: one concrete thing left behind', weight: 1 },
  { id: 'a voice: someone’s words, unanswered', weight: 1 },
  { id: 'a question nobody could answer then', weight: 0.7 },
]
/** A closing used in the notebook's last this-many Closings lines weighs this much less. */
export const CLOSING_RECENT = { lines: 8, factor: 0.2 }

// ---------------------------------------------------------------- how much a happening weighs (Lior, 8 Dec 2026: big events were rushed)

/** Event kinds that make an annal entry great, or notable; the rest are minor. A capital lost or taken is great too. */
export const WEIGHT_KINDS = {
  great: ['empireFalls', 'newAge', 'gameOver', 'nuke', 'worldWarEnds', 'holyWar'],
  notable: ['battle', 'empireRises', 'kingdomRises', 'disorder', 'religion', 'heresyResolved', 'templeDestroyed', 'leaderLost', 'artefactLost', 'event', 'power'],
}
/** What each weight asks of the story's length. */
export const WEIGHTS = {
  great: 'GREAT: give it real room, the most of anything in the chapter, told slowly with its people and its aftermath',
  notable: 'notable: a full scene or paragraph',
  minor: 'minor: a sentence or a clause, or folded into something larger',
}
