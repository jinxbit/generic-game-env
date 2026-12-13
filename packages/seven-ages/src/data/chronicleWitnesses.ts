// The witnesses' menus (chronicleWitnesses.ts): how big each kind of event
// is, what kinds of account it gets, who writes them, and with what bias.
// Lior, 13 Dec 2026: "a person is writing it. The person can have an
// identity and biases. Also, there can be more than one story."
//
// Edit freely: the plan rolls from these lists, seeded by the game, so the
// same game and the same lists give the same plan.

/** What an account is about: the kind of event it grows from. */
export type AccountCategory = 'war' | 'rule' | 'building' | 'trade' | 'diplomacy'

/** Which side of the event the author stands on: the winner's, the loser's, a third people looking on, or (no contest) the people that did it. */
export type WitnessSide = 'winner' | 'loser' | 'bystander' | 'own'

/** How big each kind of told event is, and what it is about. Kinds not here are not planned (the record's bookkeeping). */
export const EVENT_SIZE: Record<string, { category: AccountCategory; weight: number }> = {
  capitalFalls: { category: 'war', weight: 6 },
  empireFalls: { category: 'war', weight: 6 },
  battle: { category: 'war', weight: 5 },
  movement: { category: 'war', weight: 2 },
  unitsDisbanded: { category: 'war', weight: 1 },
  areaLost: { category: 'war', weight: 2 },
  empireRises: { category: 'rule', weight: 4 },
  kingdomRises: { category: 'rule', weight: 3 },
  leaderRises: { category: 'rule', weight: 3 },
  leaderLost: { category: 'rule', weight: 3 },
  disorder: { category: 'rule', weight: 2 },
  newAge: { category: 'rule', weight: 2 },
  cityFounded: { category: 'building', weight: 3 },
  temple: { category: 'building', weight: 3 },
  artefact: { category: 'building', weight: 2 },
  built: { category: 'war', weight: 1 },
  trade: { category: 'trade', weight: 3 },
  eventMoney: { category: 'trade', weight: 1 },
  power: { category: 'diplomacy', weight: 2 },
  event: { category: 'diplomacy', weight: 1.5 },
}

/** A betrayal in the record (chronicleReadings.ts isBetrayal) is this big, whatever its kind. */
export const BETRAYAL_WEIGHT = 5

/** A march with no one to face is a crossing (a traveller's road), this big; by sea, bigger. */
export const CROSSING = { category: 'trade' as AccountCategory, weight: 1.5, bySea: 2.5 }

/** An event this big or bigger is a big event: it may get two accounts from opposite sides (witnessPlan.twoSides). */
export const BIG_EVENT = 5

/** One kind of account: who writes it, from which sides, and whether its author goes on writing in later periods (a series). */
export interface AccountKind {
  kind: string
  roles: string[]
  sides: WitnessSide[]
  series?: boolean
  weight: number
}

export const ACCOUNT_KINDS: Record<AccountCategory, AccountKind[]> = {
  war: [
    { kind: "general's report", roles: ['general of the host', 'captain of a company', 'commander of the chariots'], sides: ['winner', 'loser', 'own'], weight: 3 },
    { kind: 'campaign diary', roles: ['scribe of the host', 'officer of the baggage train'], sides: ['winner', 'loser', 'own'], series: true, weight: 1.5 },
    { kind: "soldier's letter", roles: ['spearman', 'archer', 'wagon driver', 'levy from the villages'], sides: ['winner', 'loser', 'own'], weight: 2.5 },
    { kind: 'victory stele', roles: ["the king's scribe", 'temple scribe'], sides: ['winner'], weight: 2 },
    { kind: 'lament', roles: ['temple singer', 'widow of the town', 'priest of the fallen city'], sides: ['loser', 'bystander'], weight: 2 },
  ],
  rule: [
    { kind: "ruler's memoir", roles: ['ruler'], sides: ['own'], series: true, weight: 2 },
    { kind: 'court diary', roles: ['chamberlain', 'court scribe', 'steward of the palace'], sides: ['own', 'bystander'], series: true, weight: 2.5 },
    { kind: 'decree', roles: ["the ruler's scribe", 'herald'], sides: ['own'], weight: 1.5 },
  ],
  building: [
    { kind: 'dedication inscription', roles: ['priest', "the ruler's scribe"], sides: ['own'], weight: 2.5 },
    { kind: "builder's record", roles: ['master builder', 'overseer of works', 'stone cutter'], sides: ['own', 'bystander'], weight: 2 },
  ],
  trade: [
    { kind: "merchant's letter", roles: ['merchant', 'caravan master', 'ship owner'], sides: ['own', 'bystander'], weight: 2.5 },
    { kind: "traveller's tale", roles: ['traveller', 'pilgrim', 'exile'], sides: ['bystander', 'own'], weight: 2 },
  ],
  diplomacy: [
    { kind: "envoy's report", roles: ['envoy', 'interpreter at court'], sides: ['own', 'winner', 'loser'], weight: 2.5 },
    { kind: 'oath tablet', roles: ['temple scribe', 'keeper of oaths'], sides: ['own'], weight: 1.5 },
    { kind: 'rumour', roles: ['innkeeper', 'market woman', 'boatman', 'soldier home on leave'], sides: ['bystander'], weight: 1.5 },
  ],
}

/** The kind a ruler writes in, when the period's biggest decision gets the ruler as its author (RULER_AUTHOR). */
export const RULER_KIND = "ruler's memoir"

/** How often the period's biggest decision (its biggest action with an actor) is told by the ruler who made it. */
export const RULER_AUTHOR = 0.6

/** An author's biases: one or two per author. */
export const BIASES: string[] = [
  'flatters the ruler',
  'hates the enemy and believes the worst of them',
  'pious: sees the hand of the gods in everything',
  'practical: counts the cost in grain, silver and men',
  'longs for the old days and the old ways',
  'ambitious: writes himself into the story',
  'afraid, and hides it badly',
  'scorns foreigners and their customs',
  'belongs to a faction at court that the ruler distrusts',
  'of mixed birth, torn between two peoples',
  'bitter at being passed over',
  'credulous: repeats whatever is said in the market',
  'proud of his home town above all',
  'a loyal servant who will not hear a word against his house',
]

/** Biases a ruler never has: those of a subject. */
export const RULER_NOT: string[] = ['flatters the ruler', 'belongs to a faction at court that the ruler distrusts', 'bitter at being passed over', 'a loyal servant who will not hear a word against his house']

/** How likely an author of a series dies (or stops writing) between one period and the next, besides when their people falls. */
export const AUTHOR_DIES = 0.3

/** How likely a series author's people's biggest event in a later period is told by that author again. */
export const SERIES_GOES_ON = 0.7

/** What becomes of the records kept at a capital that is later taken. */
export const CAPITAL_TAKEN_FATE: { fate: 'lost' | 'once told' | 'kept'; weight: number }[] = [
  { fate: 'lost', weight: 2 },
  { fate: 'once told', weight: 1 },
  { fate: 'kept', weight: 1 },
]

/** What becomes of a fallen people's records whose capital was never taken (scattered with the people). */
export const PEOPLE_FALLS_FATE: { fate: 'lost' | 'once told' | 'kept'; weight: number }[] = [
  { fate: 'lost', weight: 1 },
  { fate: 'once told', weight: 1 },
  { fate: 'kept', weight: 2 },
]

/** A compiler writes this many years after the last event they compile: rolled between. */
export const COMPILER_DISTANCE = { min: 30, max: 90 }

/** Who compiles: the roles a compiler is rolled from. */
export const COMPILER_ROLES: string[] = ['court historian of a later king', 'temple archivist', 'exile writing in a foreign city', 'teacher of rhetoric', 'retired governor', 'priest who keeps the old tablets']

/** A compiler's moral view (one, rolled). */
export const COMPILER_VIEWS: string[] = [
  'power corrupts, and the gods punish pride',
  'peoples fall when their rulers stop listening',
  'luck and the weather decide more than kings admit',
  'the virtue of the old days was lost to wealth',
  'every conqueror becomes what he conquered',
  'the common people pay for the quarrels of the great',
]

/** The accounts a period gets, when the run sets no other number (witnessPlan.accounts). */
export const ACCOUNTS_PER_PERIOD = 10
export const ACCOUNTS_FEWER = 6
export const ACCOUNTS_MORE = 14
