// The words of the relations pass (chronicleRelations.ts; Lior, 12 Dec 2026):
// what two peoples do to each other while they are not fighting, and what
// breaks it. The simulation tells war in detail and leaves peace out; these
// are the peace-time means a people uses toward its end (what it prizes, its
// card's glory categories), by era, and the crises and aftermaths between.
//
// Each entry is a "means to an end": a bond two peoples make or press, fitted
// to what the one that seeks it prizes and to the age. Every word here is an
// engine roll's option (chronicleRolls.ts shows which); the relations pass
// tells them, never the annals.
//
// Narrative only: nothing here touches the rules.

/** The four eras of the game's seven ages, as the relations pass names them. */
export const ERAS: { ages: number[]; name: string }[] = [
  { ages: [1, 2], name: 'the first kingdoms (bronze, palaces, god-kings)' },
  { ages: [3, 4], name: 'the age of iron and empires (coin, law, the great conquerors)' },
  { ages: [5, 6], name: 'the age of faith and crowns (churches, dynasties, sworn vassals)' },
  { ages: [7], name: 'the age of discovery (charters, envoys, the printed treaty)' },
]

export function eraOf(age: number): number {
  const i = ERAS.findIndex((e) => e.ages.includes(age))
  return i < 0 ? 0 : i
}

/**
 * Peace-time means, by what the seeking people prizes (a glory category's
 * kind) and era (ERAS' index). Each is a bond with another people: what it
 * is, in a line. `crises` are what may break such a bond into war.
 */
export const MEANS: Record<string, { means: [string, string][]; crises: string[] }> = {
  cities: {
    means: [
      ['a royal marriage binding the two palaces, a princess sent with a dowry of craftsmen', 'a sworn brotherhood of two kings, renewed with gifts at each new reign'],
      ['a colony founded on the other\'s coast with its leave, and the right of its citizens to trade there', 'hostages of good family raised in the other\'s capital'],
      ['a dynastic marriage, the heir of one house wed to the daughter of the other', 'a city granted as a fief, held in the other\'s name'],
      ['a treaty of free ports and resident consuls', 'a marriage between the two crowns, with a disputed province as dowry'],
    ],
    crises: ['a succession dispute: the marriage left an heir both houses claim', 'a slighted bride or a dowry withheld', 'the colony or fief turns its back on its founders', 'a hostage dies, or escapes home'],
  },
  ships: {
    means: [
      ['a pact of the sea: safe harbour for each other\'s ships, and no piracy between them', 'gifts of timber and pitch for the right to beach ships on the other\'s shores'],
      ['a treaty dividing the sea lanes, each fleet keeping to its own waters', 'hired crews and pilots lent to the other\'s fleet'],
      ['a charter of shared harbours, with tolls set by treaty', 'an alliance against the pirates both suffer'],
      ['a charter company with shares held on both sides', 'a treaty fixing the line between their oceans'],
    ],
    crises: ['piracy: ships seized in a harbour that was to be safe', 'a quarrel over the sea lanes, a fleet in the other\'s waters', 'tolls raised beyond the treaty', 'a pilot\'s betrayal of a fleet'],
  },
  cavalry: {
    means: [
      ['horses given as tribute each spring for peace on the plain', 'a pact of pasture: the herds may cross the other\'s lands in winter'],
      ['horsemen hired out to the other\'s king as mercenaries', 'a marriage between a horse-lord\'s son and a settled king\'s daughter'],
      ['a sworn alliance of knights, their lords exchanging oaths', 'a truce of the steppe, kept with yearly gifts of silk and silver'],
      ['remounts sold to the other\'s armies under contract', 'officers trained in each other\'s riding schools'],
    ],
    crises: ['a raid in time of truce, the herds driven off', 'the tribute of horses withheld', 'mercenaries unpaid who turn on their masters', 'an oath-breaker sheltered by the other side'],
  },
  landUnits: {
    means: [
      ['a pact of arms: each sends warriors when the other is attacked', 'a border fixed with stones and oaths before the gods'],
      ['an alliance against a third people, with spoils to be shared', 'levies lent in return for land'],
      ['a vassal\'s oath: one lord swears to bring his host to the other\'s banner', 'a mutual defence sealed at a cathedral'],
      ['a standing alliance with officers posted in each other\'s armies', 'a treaty limiting the troops on a shared frontier'],
    ],
    crises: ['the ally does not come when called', 'the spoils of a shared war unfairly divided', 'a vassal refuses the summons', 'troops massed on the frontier the treaty fixed'],
  },
  artefacts: {
    means: [
      ['gifts of treasure between kings, each outdoing the last', 'master builders lent to raise the other\'s monument'],
      ['a famous treasure pledged as surety for a treaty', 'scholars and artists exchanged between the courts'],
      ['a relic given to seal a friendship, kept in the other\'s great church', 'a shared pilgrimage to a holy wonder'],
      ['an exhibition of treasures sent abroad as a pledge of goodwill', 'a learned society with members from both lands'],
    ],
    crises: ['the treasure pledged is not returned', 'a monument defaced, or a wonder looted', 'a relic claimed as stolen', 'the craftsmen held and not sent home'],
  },
  progress: {
    means: [
      ['scribes and builders taught in each other\'s schools', 'a secret of craft traded for grain or silver'],
      ['a school of the other\'s learning founded in one\'s capital', 'philosophers and physicians welcomed at court'],
      ['books copied and exchanged between the monasteries', 'a master of a new craft lured to the other\'s court'],
      ['an exchange of envoys and scientists, and the sharing of maps', 'a patent of invention granted on both sides'],
    ],
    crises: ['a secret of craft stolen or betrayed', 'a scholar imprisoned as a spy', 'new learning called heresy by the other side', 'maps sold to an enemy'],
  },
  money: {
    means: [
      ['a tribute treaty: gifts of metal and grain in return for safe roads', 'loans of silver to the other\'s court, at interest'],
      ['a trade pact with fixed weights and a shared market', 'a war chest lent to the other king, repaid in harvests'],
      ['a merchant house with branches in both capitals, its debts owed by kings', 'a customs union along the rivers between them'],
      ['loans floated at the other\'s exchange, bonds sold on both sides', 'a commercial treaty with most-favoured terms'],
    ],
    crises: ['a default: the debt is not paid', 'the tribute stops, or is raised', 'merchants seized and their goods confiscated', 'the market closed to the other\'s traders'],
  },
  homeland: {
    means: [
      ['a border sworn at a holy place, each side to keep to its own', 'a marriage that brings the other\'s strength to guard the homeland'],
      ['a buffer kingdom set between them, ruled by a prince both accept', 'hostages given to keep the peace at home'],
      ['a non-aggression oath sworn on relics', 'a regency for a young king, held jointly with the other crown'],
      ['a guarantee of the frontier by treaty, witnessed by third powers', 'exiles of the one sheltered, or expelled, by the other'],
    ],
    crises: ['a dispute over the line of the old border', 'exiles sheltered who plot a return', 'the buffer kingdom falls to one side', 'the regency is seized'],
  },
  nonEuropean: {
    means: [
      ['caravans let through in return for a share of what they carry', 'envoys sent far with gifts, to learn the ways of distant lands'],
      ['a treaty of the far roads, each guarding the other\'s caravans', 'traders settled in the other\'s cities, with their own quarter'],
      ['an embassy to a distant court, a pact against a common foe', 'pilgrims and merchants given safe-conduct across the other\'s lands'],
      ['a trading post granted by charter on the other\'s shore', 'a treaty of friendship with a distant crown'],
    ],
    crises: ['a caravan plundered on the road the treaty guarded', 'the traders\' quarter burned', 'an envoy insulted or killed', 'the trading post fortified against its hosts'],
  },
  religion: {
    means: [
      ['a shared shrine where both peoples sacrifice', 'priests sent to serve the other\'s gods, and to watch'],
      ['a festival in which each honours the other\'s gods', 'missionaries welcomed at the other\'s court'],
      ['a conversion of the other\'s ruler, sealed by baptism or oath', 'a church council with bishops from both lands'],
      ['a concordat on the faith of each other\'s subjects', 'a mission school founded under treaty'],
    ],
    crises: ['a temple desecrated or a priest killed', 'a prophecy that names the other as the enemy', 'heresy: the other\'s faith declared false', 'the converted ruler goes back to the old gods'],
  },
  resource: {
    means: [
      ['a trade in {resource}, given for metal or grain', 'the right to work {resource} in the other\'s land, for a share'],
      ['a monopoly on {resource} granted by treaty', '{resource} given as tribute each year'],
      ['a staple market where all {resource} must be sold', 'a marriage whose dowry is a land rich in {resource}'],
      ['a contract for {resource}, its price fixed for years', 'a concession to mine or grow {resource}'],
    ],
    crises: ['the {resource} stops coming', 'the price of {resource} raised beyond the treaty', 'the workings of {resource} seized', 'smugglers of {resource} sheltered by the other side'],
  },
  areas: {
    means: [
      ['a division of {region} between them, sworn before the gods', 'a land in {region} held in common, its harvest shared'],
      ['a client king set up in {region}, paying both', 'a partition of {region} by treaty'],
      ['a fief in {region} granted by one crown to a lord of the other', 'a sphere of influence over {region}, by oath'],
      ['a line drawn across {region} by treaty and surveyors', 'a protectorate over {region}, shared'],
    ],
    crises: ['a dispute over a land in {region} both claim', 'the client king turns to one side', 'the fief claimed back', 'the line in {region} crossed'],
  },
}

/** Crises any bond can break into, beside its own (MEANS[kind].crises). */
export const CRISES_ANY = [
  'a succession crisis: a king dies and the bond dies with him',
  'an insult at court, an envoy turned away',
  'a faction at court that wants war',
  'a third people who sets the two against each other',
]

/**
 * More sparks any bond can break into (13 Dec 2026), rolled beside CRISES_ANY
 * only with the lead-up option, which never uses one cause twice in a run: kept
 * apart so that with the option off every roll, and so every brief, is as before.
 */
export const CRISES_MORE = [
  'a hostage dies in the other\'s keeping',
  'a shrine of the one desecrated by men of the other',
  'a border marker moved in the night',
  'a refugee prince sheltered at the other\'s court',
  'a trade embargo: the roads and harbours closed to the other\'s merchants',
  'a bride refused, or sent back',
  'a tax collector or envoy killed on the road',
  'a famine, and the other\'s granaries shut',
]

/** A betrayal in the record forces this cause (chronicleReadings.ts isBetrayal). */
export const CRISIS_BETRAYAL = 'betrayal: one side breaks its word, and the record shows how'

/** What follows a war, rolled for the turn after the fighting. */
export const AFTERMATHS: { id: string; weight: number }[] = [
  { id: 'a peace with terms: land, tribute or hostages from the side that lost', weight: 3 },
  { id: 'a marriage to seal the peace', weight: 1.5 },
  { id: 'a truce without terms, and a grudge kept', weight: 2 },
  { id: 'a vow of revenge, sworn at the court of the side that lost', weight: 1.5 },
  { id: 'ransom of captives, and envoys again between the courts', weight: 1.5 },
  { id: 'a new frontier fixed, and fortified', weight: 1.5 },
]

/** A peace-time turn moves the bond one step: what kind of step, rolled. */
export const PEACE_STEPS: { id: string; weight: number }[] = [
  { id: 'it is proposed or sought, by envoys', weight: 1 },
  { id: 'it is agreed, sworn or signed', weight: 1 },
  { id: 'it bears fruit for one side more than the other', weight: 1.5 },
  { id: 'it is tested, and holds', weight: 1.5 },
  { id: 'it strains: one side resents it', weight: 1.5 },
  { id: 'it is renewed, with something added', weight: 1 },
  { id: 'it is quiet: a season with nothing between them worth telling, one line', weight: 1 },
]

/**
 * The lead-up to a crisis (the relations option leadUp, 13 Dec 2026): in
 * peace the bond climbs these rungs in order, one period at a time; it may
 * hold a rung or step back, and climbs faster under pressure
 * (chronicleRelations.ts ladder). A crisis grows out of the last friction or
 * incident.
 */
export const LADDER: { id: string; roll: string }[] = [
  { id: 'sought', roll: 'the bond is sought, by envoys and gifts' },
  { id: 'sworn', roll: 'the bond is agreed, sworn or signed' },
  { id: 'fruit', roll: 'the bond bears fruit, for one side more than the other' },
  { id: 'friction', roll: 'friction: a small grievance between them (name it: a toll raised, a slight at a feast, a stray herd, a payment late)' },
  { id: 'incident', roll: 'an incident: an insult, a raid, a seized caravan or a broken clause (name which, and who did it)' },
]

/** How the ladder moves in a peace period, and its weights without and with pressure. */
export const LADDER_MOVES: { id: 'up' | 'leap' | 'hold' | 'back'; step: number; weight: number; pressed: number }[] = [
  { id: 'up', step: 1, weight: 2.5, pressed: 3 },
  { id: 'leap', step: 2, weight: 0.5, pressed: 2 },
  { id: 'hold', step: 0, weight: 1, pressed: 0.5 },
  { id: 'back', step: -1, weight: 0.4, pressed: 0.1 },
]
