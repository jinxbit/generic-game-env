// The words of the looking-back relations mode (chronicleThreads.ts; Lior's
// "Chronicle pipeline: implementation notes", 11 Dec 2026, section 3): the
// seeds a peace between two peoples can carry, the steps each can grow by,
// the war each can grow into, and the ways a seed goes nowhere.
//
// A seed is a beat type: a marriage proposal that may bring an heir and then a
// succession crisis; tribute that may be raised until it is withheld. Each
// quiet period the engine rolls one beat for a pair: a new seed, a seed's next
// step, a seed that goes nowhere, or nothing. When war breaks out, the seed
// that grew furthest is the war's cause; the rest went nowhere. Claude only
// tells what the engine rolled, looking back.
//
// Seeds fit the pair: `kinds` are the glory kinds (what a people prizes, from
// its card) a seed suits, `tags` the identity tags (IDENTITY_TAGS, read from
// the words of a people's two rolled identities) that make it likelier, and
// `instead` rewords a step for a people with that tag (the Lady's People give
// a daughter to the shrine rather than wed her). Words are era-neutral: the
// brief names the era, and the telling fits them to it.
//
// Narrative only: nothing here touches the rules.

export interface ThreadSeed {
  id: string
  /** Glory kinds it suits (MEANS' keys); empty: any pair. */
  kinds: string[]
  /** Identity tags that make it likelier. */
  tags: string[]
  /** What happens at each step: the first is how it is planted. */
  steps: string[]
  /** The war it can grow into: the cause the annals name. */
  crisis: string
  /** How it can go nowhere. */
  deadEnds: string[]
  /** For a people with this identity tag, a step told another way (by step index). */
  instead?: Record<string, Record<number, string>>
}

export const THREAD_SEEDS: ThreadSeed[] = [
  {
    id: 'marriage',
    kinds: ['cities', 'homeland', 'cavalry', 'areas'],
    tags: [],
    steps: ['a marriage proposed between the two ruling houses', 'the marriage made: a bride sent with her household', 'an heir born with the blood of both houses'],
    crisis: 'a succession crisis: the heir of both houses, claimed by both',
    deadEnds: ['the proposal forgotten, the envoys never answered', 'the heir dies in childhood', 'the bride sent home, with no harm done'],
    instead: { faith: { 1: 'instead of a marriage, a daughter of the house given to the other people’s shrine' } },
  },
  {
    id: 'tribute',
    kinds: ['money', 'cavalry', 'landUnits', 'areas'],
    tags: ['war'],
    steps: ['tribute asked as the price of peace', 'the tribute paid, grudgingly', 'the tribute raised'],
    crisis: 'the tribute withheld, or raised past bearing',
    deadEnds: ['the demand dropped when the envoy who made it died', 'the tribute paid once and never asked again'],
  },
  {
    id: 'trade',
    kinds: ['money', 'resource', 'ships', 'nonEuropean'],
    tags: ['trade'],
    steps: ['a trade begun between their merchants', 'a quarrel over weights and prices', 'merchants held in the other’s market'],
    crisis: 'merchants seized and their goods confiscated',
    deadEnds: ['the quarrel settled by a judge both accepted', 'the trade dwindles and is forgotten'],
  },
  {
    id: 'alliance',
    kinds: ['landUnits', 'cavalry', 'areas', 'homeland'],
    tags: ['war'],
    steps: ['envoys speak of a common enemy', 'an alliance sworn against a third people', 'the spoils, or the burden, fall unevenly'],
    crisis: 'the ally does not come when called, or takes the spoils',
    deadEnds: ['the common enemy never comes, and the oath is left unused', 'the alliance quietly lapses'],
  },
  {
    id: 'border',
    kinds: ['areas', 'homeland'],
    tags: [],
    steps: ['a border marked with stones and oaths', 'a herd or a village found on the wrong side', 'the stones moved in the night'],
    crisis: 'a dispute over the line both had sworn to',
    deadEnds: ['the stones set back, with gifts', 'the village left where it was, and no one minds'],
  },
  {
    id: 'shrine',
    kinds: ['religion'],
    tags: ['faith'],
    steps: ['pilgrims of one people at the other’s shrine', 'priests of one serving at the other’s altar', 'a sacrilege rumoured'],
    crisis: 'a temple desecrated, or a priest killed',
    deadEnds: ['the rumour found false', 'the pilgrims stop coming'],
  },
  {
    id: 'hostages',
    kinds: ['cities', 'homeland'],
    tags: [],
    steps: ['sons of good family exchanged as surety', 'the hostages grow up at the foreign court', 'a hostage comes to love the court that keeps him'],
    crisis: 'a hostage dies, or flees home',
    deadEnds: ['the hostages sent home in a quiet year', 'a hostage who never matters'],
  },
  {
    id: 'harbours',
    kinds: ['ships'],
    tags: ['sea'],
    steps: ['a pact of safe harbour for each other’s ships', 'pirates shelter in the other’s coves', 'a ship seized in a harbour that was to be safe'],
    crisis: 'piracy in a harbour that was to be safe',
    deadEnds: ['the pirates hanged by both, together', 'the pact outlives anyone who remembers it'],
  },
  {
    id: 'debt',
    kinds: ['money'],
    tags: ['trade'],
    steps: ['silver lent to the other’s court', 'the interest falls due', 'the debt renegotiated, and resented'],
    crisis: 'a default: the debt not paid',
    deadEnds: ['the debt paid in full, to everyone’s surprise', 'the lender dies and his heirs forget the tablets'],
  },
  {
    id: 'craftsmen',
    kinds: ['progress', 'artefacts'],
    tags: [],
    steps: ['craftsmen lent to the other’s court', 'a secret of their craft learned there', 'the craftsmen kept, not sent home'],
    crisis: 'a secret stolen, or craftsmen held against their lord',
    deadEnds: ['the craftsmen come home with gifts', 'the secret proves worthless'],
  },
  {
    id: 'gifts',
    kinds: ['artefacts', 'cities'],
    tags: [],
    steps: ['a gift of treasure sent', 'a richer gift sent back', 'the gifts become a contest of pride'],
    crisis: 'an insult read in a gift, a slight that could not be let pass',
    deadEnds: ['the contest of gifts ends when one king dies', 'the treasure is lost at sea, and with it the quarrel'],
  },
  {
    id: 'exile',
    kinds: ['homeland'],
    tags: [],
    steps: ['an exile from one court sheltered by the other', 'the exile gathers followers', 'the exile’s return demanded'],
    crisis: 'exiles sheltered who plot a return',
    deadEnds: ['the exile dies a guest, and is buried with honour', 'the exile is pardoned and goes home'],
  },
  {
    id: 'caravans',
    kinds: ['nonEuropean', 'resource'],
    tags: ['trade'],
    steps: ['caravans let through for a share of what they carry', 'the share disputed', 'a caravan plundered on the road'],
    crisis: 'a caravan plundered on a road one side was to guard',
    deadEnds: ['the road moves elsewhere, and the share with it', 'the share settled for good'],
  },
  {
    id: 'herds',
    kinds: ['cavalry'],
    tags: ['horse'],
    steps: ['horses traded for grain', 'a raid on the herds, blamed on bandits', 'the herds driven off'],
    crisis: 'a raid in time of peace, the herds driven off',
    deadEnds: ['the bandits caught and given up', 'the herds come home of themselves'],
  },
  {
    id: 'feast',
    kinds: [],
    tags: [],
    steps: ['an envoy at the other’s feast', 'a slight at the feast, laughed off', 'the slight retold, and grown in the telling'],
    crisis: 'an insult at court, an envoy turned away',
    deadEnds: ['the slight forgotten by the next feast', 'the envoy who took offence recalled'],
  },
  {
    id: 'omen',
    kinds: ['religion'],
    tags: ['faith'],
    steps: ['an omen read about the other people', 'the omen repeated by the priests', 'a prophecy that names the other as the enemy'],
    crisis: 'a prophecy that names the other as the enemy',
    deadEnds: ['the omen read the other way by a new priest', 'the prophecy forgotten'],
  },
]

/** Identity tags: words in a people's two rolled identities that make some seeds likelier and reword others. */
export const IDENTITY_TAGS: Record<string, RegExp> = {
  faith: /\b(priest|priestess|priestesses|goddess|goddesses|god|gods|shrine|temple|ritual|sacred|holy|prayer|oracle)\b/i,
  sea: /\b(sea|seas|ship|ships|sail|sails|harbour|harbor|fleet|island|islands|coast|boats?)\b/i,
  horse: /\b(horse|horses|rider|riders|herd|herds|steppe|saddle|mounted)\b/i,
  trade: /\b(merchant|merchants|trade|traders?|market|silver|caravans?|ledger|count|counting|bargain)\b/i,
  war: /\b(warrior|warriors|raid|raiders?|sword|spear|blood|conquest|conquer|battle)\b/i,
}

/**
 * A quiet period's beat, rolled: plant a new seed, grow one, let one go
 * nowhere, or nothing worth telling. Weights per live seed where it says so.
 */
export const BEAT_WEIGHTS = {
  /** Plant a new seed: while fewer than two are live, else this. */
  plant: 2,
  plantCrowded: 0.5,
  /** Grow a live seed one step (each live seed with a step left). */
  grow: 1.5,
  /** A live seed goes nowhere (each live seed). Lior: "not too neat". */
  deadEnd: 0.6,
  quiet: 1,
}
