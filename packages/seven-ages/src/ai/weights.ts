// Every judgement of the computer player that is a number, in one place: what
// it plays with, and what the lab's Computer player page (packages/chronicle-lab)
// lists, changes and compares (Lior, 27 Dec 2026: "What is also needed is a ux
// to explore improvements", "Perhaps outside of the game").
//
// The game always plays with the values written here. Only the lab and the
// training play with others, through `tuned` or by setting WEIGHTS around a
// call: so read them when they are needed, and never keep one from one decision
// to the next. Limits on how much it looks at (how many cards,
// areas or targets) are not judgements: they stay where they are used.
//
// A number added here appears in the lab by itself.

export interface WeightInfo {
  group: Group
  label: string
  /** What it decides, in a sentence. */
  means: string
  value: number
  /** What is worth trying, and by which steps. */
  min: number
  max: number
  step: number
}

export type Group = 'Glory' | 'Means of later glory' | 'Empires’ lives' | 'Security' | 'Runaway empires' | 'Opportunities' | 'Cards' | 'Battles' | 'Fixes'

const s = (group: Group, label: string, value: number, [min, max, step]: [number, number, number], means: string): WeightInfo => ({ group, label, means, value, min, max, step })

/** The weights by their names in the code. Glory unless it says otherwise. */
export const WEIGHT_INFO = {
  horizon: s('Glory', 'Harvests ahead', 2.4, [0.5, 8, 0.5], 'How many Harvests ahead an empire’s present standing is trusted.'),
  temples: s('Glory', 'Harvests ahead for temples', 6, [1, 10, 0.5], 'The same for what its temples and holy sites bring: they stay when places in the other categories change hands.'),
  rivals: s('Glory', 'Rivals’ glory', 0.81, [0, 2, 0.1], 'What all the other players’ glory together counts against its own: 0 is indifferent to them, more holds them back.'),
  leading: s('Glory', 'Holding rivals back when ahead', 0.25, [0, 1, 0.05], 'How much more that counts for a player well ahead, and less for one well behind: 1 is twice as much, or nothing.'),
  front: s('Glory', 'The leader’s glory', 0, [0, 2, 0.25], 'How much more the glory of the player in front counts among the rivals’, and that of one behind less: 0 counts them all alike.'),
  approach: s('Glory', 'Getting nearer to a place', 2, [0, 4, 0.25], 'What each step towards a scoring place still out of reach counts for, in the categories on the cards of its empires; and, against it, the same for its rivals.'),
  reach: s('Glory', 'Free areas within reach', 0.73, [0, 3, 0.1], 'What a free area counts for that its card scores and a spare unit could step into, such as a sea zone beside a ship: against one Harvest with the area taken. 0 builds no units for it.'),

  land: s('Means of later glory', 'An area held', 0.05, [0, 0.5, 0.01], 'Each land area an empire holds. Like all means of later glory, it fades to nothing towards the end of the game.'),
  city: s('Means of later glory', 'A city’s size', 0.1, [0, 1, 0.05], 'Each point of its cities, beside what they bring in.'),
  income: s('Means of later glory', 'Income', 0.035, [0, 0.3, 0.005], 'Each $1 of income a turn.'),
  unit: s('Means of later glory', 'A unit', 0.96, [0, 4, 0.05], 'Each unit on the map, by its strength and movement.'),
  level: s('Means of later glory', 'A Progress level', 0.18, [0, 1, 0.02], 'Each level on the Progress track.'),
  leader: s('Means of later glory', 'A leader', 0.9, [0, 2, 0.05], 'Each leader an empire has.'),
  artefact: s('Means of later glory', 'An artefact', 0.35, [0, 2, 0.05], 'Each artefact an empire has.'),
  elite: s('Means of later glory', 'An elite marker', 0.2, [0, 2, 0.05], 'Each elite marker: +1 in every battle to come.'),
  capital: s('Means of later glory', 'A capital', 0.6, [0, 3, 0.1], 'Having a capital.'),
  disorder: s('Means of later glory', 'Disorder', 0.15, [0, 1, 0.05], 'What each disordered area takes away.'),
  money: s('Means of later glory', 'Money', 0.015, [0, 0.3, 0.005], 'Each $1 an empire can put to use in its next Production. The rest counts for the glory it buys.'),
  newEmpire: s('Means of later glory', 'Finding an empire', 3.1, [0, 8, 0.5], 'Finding an empire card that could be started next turn, where the hand has none.'),
  foothold: s('Means of later glory', 'An empire’s first areas', 0.22, [0, 1.5, 0.1], 'Each of the first four land areas an empire holds, on top of the rest: an empire that stays in one area has nothing to grow from.'),
  bold: s('Means of later glory', 'Marching and attacking', 0.41, [0, 2, 0.25], 'How much more a Manoeuvre counts against the other actions than what it brings at once: 1 doubles it.'),
  freeSlot: s('Means of later glory', 'Room for an empire', 0.78, [0, 5, 0.2], 'Room for one more empire.'),

  lasting: s('Empires’ lives', 'How long an advantage lasts', 0.85, [0.5, 1, 0.05], 'What each Harvest to come counts against the one before it: 1 never fades.'),
  progress: s('Empires’ lives', 'Glory a level leads to', 0.03, [0, 0.3, 0.01], 'Glory each level brings at every Harvest to come.'),
  slipping: s('Empires’ lives', 'Harvests left when slipping', 3, [1, 8, 1], 'How many Harvests an empire about to rank low has left.'),
  // In seven of its own games, low empires gained about 1.3 in five turns, and one 1.6 or more short of a good rank came back in about a quarter of the cases.
  comeback: s('Empires’ lives', 'Coming back, each turn', 0.3, [0, 1.5, 0.05], 'Glory at a Harvest that a low empire is taken to make up in a turn. Less finishes empires sooner.'),
  comebackTurns: s('Empires’ lives', 'Turns to come back in', 5, [0, 10, 1], 'For how many turns coming back is counted.'),
  soon: s('Empires’ lives', 'Chances and threats counted', 3, [0, 8, 1], 'How many of its best opportunities, and of its worst threats, decide where an empire is heading.'),

  threat: s('Security', 'Weight of threats', 1.4, [0, 3, 0.1], 'What the glory a threat could cost counts for in its moves: 0 ignores threats.'),
  likely: s('Security', 'Desire that makes a threat', 0.25, [0, 1, 0.05], 'How much a rival has to want an area before it is called a threat.'),
  nextTarget: s('Security', 'A rival’s next target', 0.5, [0, 1, 0.1], 'What a rival’s second-best target counts for, its third for that share again, …'),
  tempting: s('Security', 'A tempting prize', 2.5, [0.5, 10, 0.5], 'Glory (with income) a rival would gain at which it wants an area badly. Less sees more desire.'),
  desireIncome: s('Security', 'Income in a rival’s desire', 0.25, [0, 1, 0.05], 'What each $1 of an area’s income adds to a rival’s desire for it.'),
  ordinary: s('Security', 'An ordinary defence', 4, [1, 12, 0.5], 'The defence at which an area is neither inviting nor forbidding (battle strength).'),
  fullHand: s('Security', 'Cards that make a full hand', 5, [1, 10, 1], 'From how many cards on a rival is taken to be stronger than it looks.'),
  surprise: s('Security', 'Strength of a full hand', 1, [0, 4, 0.5], 'How much stronger (battle strength).'),

  counter: s('Runaway empires', 'Weight of holding one back', 1.1, [0, 4, 0.25], 'What the glory a runaway empire would go on earning counts for in its moves, against the same glory of any rival: 0 leaves it alone.'),
  runawayFrom: s('Runaway empires', 'What makes a runaway', 1.75, [1, 3, 0.25], 'How many times the usual glory at a Harvest an empire has to earn to be one; with once more the usual on top it is fully one.'),
  foremost: s('Runaway empires', 'The leader’s best empire', 0.7, [0, 1, 0.1], 'How much the best empire of the player heading for the most glory counts as a runaway, however little it is ahead of the others. 0: only empires far ahead.'),
  later: s('Runaway empires', 'An attack later on', 0.8, [0.2, 1, 0.05], 'What each Manoeuvre an attack on it needs, the last included, leaves of what it promises.'),
  pressure: s('Runaway empires', 'Troops at its borders', 4, [0, 10, 1], 'How much of an area’s glory counts as held back once all the troops beside it, of every player but its own, are together as strong as its defence. 0: only attacks of its own count.'),
  fray: s('Runaway empires', 'Attacks as pressure', 1, [0, 1, 1], '1: troops who marched into a runaway’s area press on it less the more hopeless their attack. 0: as before, as if they still stood at its border.'),
  nearing: s('Runaway empires', 'Troops on their way', 0.5, [0, 1, 0.1], 'What each area further from its border leaves of the pressure troops put on it.'),
  hurry: s('Runaway empires', 'Starting empires sooner', 0, [0, 3, 0.25], 'How much more a new empire counts for while there is a full runaway: 0.5 is half as much again.'),

  opportunity: s('Opportunities', 'Weight of open chances', 0.05, [0, 1, 0.05], 'What the glory an open chance to take land promises counts for until it is taken: 0 doesn’t gather units for it.'),
  worthwhile: s('Opportunities', 'What makes an opportunity', 0.5, [0, 5, 0.25], 'Glory over the empire’s life, by its chance, from which it is called an opportunity.'),
  nextChance: s('Opportunities', 'An empire’s next chance', 0.5, [0, 1, 0.1], 'What an empire’s second-best chance counts for, its third for that share again, …'),

  card: s('Cards', 'A card in hand', 0.4, [0, 1, 0.02], 'Each card in hand, up to eight.'),
  // On an empire without an Administrator it costs the turn's free progress.
  wild: s('Cards', 'Spending a Wild marker', 0.25, [0, 2, 0.05], 'What using a Wild marker costs.'),
  playAtLeast: s('Cards', 'Least gain from an event', 0.05, [0, 2, 0.05], 'What an event has to gain before it is played, whatever the card.'),
  keepCard: s('Cards', 'Keeping a good card', 0.2, [0, 2, 0.05], 'What an event has to gain on top, for each point its card is worth.'),
  averageCard: s('Cards', 'An unknown card', 3, [1, 6, 0.5], 'The value a card it can’t see is taken to have in a trade.'),
  tradeDoubt: s('Cards', 'Doubt about a trade', 1.5, [0.3, 5, 0.1], 'How far apart two trade values have to be before the outcome is fairly sure.'),

  wholeHand: s('Fixes', 'Trades against a whole hand', 1, [0, 1, 1], '1: the other side of a trade is taken to play the best of its cards, and it plays its own to match. 0: as before, an average card.'),
  sinking: s('Fixes', 'Galleys that will sink', 1, [0, 1, 1], '1: a Galley with no coast of its empire’s beside it counts for nothing, since it sinks when the action ends. 0: as before, it counts.'),
  redraw: s('Fixes', 'New cards when it needs an empire', 2, [0, 2, 1], '2: with room for an empire and none in hand worth starting, a Destiny changes the whole hand. 1: only with no empire on the map. 0: only the poor cards.'),
  exposed: s('Fixes', 'What marching away lets in', 0, [0, 1, 0.5], 'Before units leave an area, it asks who could take it from the one that stays, and counts that much of the loss. 0: only dangers there already. In 15 deals 1 saved no leaders and cost two battles a game.'),
  tempted: s('Fixes', 'What stays behind tempts', 1, [0, 1, 1], '1: when units leave an area, or come to it, it asks anew how much a rival would like to attack it. 0: as before, as if they were still there, so an army left its capital beside a strong neighbour.'),
  doneFor: s('Fixes', 'An empire done for', 0.6, [0, 1.5, 0.3], 'An empire that earns less than this at a Harvest, what is near and within its reach counted in, and whose income hardly feeds its units, is done for: its units and progress count for nothing, it gets only the actions no other has a use for, and it makes way for a new one once a card can start it. 0: as before, all counted in full.'),
  alike: s('Fixes', 'Risks measured like gains', 0, [0, 1, 0.5], '1: what a march could lose is judged a few Harvests ahead, as what it wins is. 0: as before, over the empire’s whole life, so young empires stayed at home beside free land.'),
  nearly: s('Fixes', 'Rivals just too weak', 0, [0, 0.3, 0.04], 'The chance that a rival just short of the strength to take an area takes it all the same, by how much it is short: at 0.12 about 5% from an equal force. 0: as before, only stronger ones count, so an army left its capital to four such neighbours.'),
  spareShip: s('Fixes', 'Ships of an island empire', 2, [0, 6, 1], 'What each of its first two ships is worth to an empire that can only leave over the sea, in glory: with one alone it is stuck once that is lost. 0: as before.'),
  shelter: s('Fixes', 'New leaders to safety', 1, [0, 1, 1], '1: a new leader goes where the danger is least. 0: as before, to the largest city.'),
  calm: s('Fixes', 'Fear by what happens', 1, [0, 1, 1], '1: a danger counts as often as such dangers came true in its own games. 0: as before, four to seven times as much.'),
  together: s('Fixes', 'Striking together', 1, [0, 1, 1], '1: units of several types, or from several areas, are judged together when they could attack the same enemy. 0: as before, one type of unit from one area at a time.'),
  ferry: s('Fixes', 'Crossing the sea', 0, [0, 2, 1], '1: it also looks for units to carry over the sea, a ship for each. 2: and a ship in port counts for the free land it could take a unit to. 0: only for what a unit can reach by itself, so it never crosses. 2 cost about 5 glory a seat (227 games, ± 4).'),
  reinforce: s('Fixes', 'Marching to a threatened area', 1, [0, 1, 1], '1: units may march within their own empire to where a threat is. 0: as before, only out of it.'),
  fed: s('Fixes', 'What a religion gives the others', 1, [0, 1, 1], '1: when it adopts, starts or gives up a religion, or builds temples, it counts what that brings or costs the others who follow it too, and it may give a religion up. 0: as before, only what its own empire earns by it. In 60 of its games 27% of the religions adopted earned their empire nothing at a Harvest and its rivals 0.8.'),
  useful: s('Fixes', 'What units are for', 0, [0, 1, 1], '1: a unit is worth what it could still win or keep from rivals from where the empire stands, less its upkeep, so nothing at all to an empire that has all it can get. 0: as before, every unit the same.'),
  marshal: s('Fixes', 'A Strategist’s second march', 0, [0, 1, 0.25], 'How much of what a Strategist’s units could take by marching on from where they come to counts for taking the Strategist along. 0: as before, only the first march, so the Strategist stayed behind: in 60 of its games it marched on in 9 of 303 Manoeuvres.'),
  won: s('Fixes', 'Places already won', 1, [0, 1, 0.5], '1: a scoring place it already has no longer counts as one it is near to as well. 0: as before, counted twice, so an empire that earned 1 glory a Harvest and nothing more looked worth keeping.'),
  settle: s('Fixes', 'The homeland of a new empire', 1, [0, 1, 1], '1: an empire still being set up counts as one that will have its homeland. 0: as before, as one that lost it, so that every start with a homeland on its card looked some 5 glory worse than it was.'),
  replace: s('Fixes', 'Another empire instead', 0, [0, 1, 1], '1: with `plans`, giving up an empire that earns too little for one from the hand is played ahead like its other plans, and goes by what the new one would earn. 0: as before, by what both look worth now.'),
  relay: s('Fixes', 'Units moving up', 1, [0, 1, 1], '1: a unit from the back may take the place of one nearer to free land, which marches on in the same Manoeuvre. 0: as before, each move by itself, so an empire whose spare units had nothing in their own reach stood still.'),
  greedy: s('Fixes', 'Glory alone', 1, [0, 1, 1], '1: what an empire’s Manoeuvre, Production or Civilise is worth is only the glory it leads to over the turns left, by the best orders of actions from there on, with what rivals lose by it (the player in front most) and what it leaves open to them. 0: as before, units, levels, leaders and land each count for themselves.'),
  army: s('Fixes', 'Glory alone: army and income', 0, [0, 1, 0.5], 'With `greedy`: how much of what units and income led to in finished games counts for in choosing an action, beyond the goals in sight.'),
  patience: s('Fixes', 'Glory alone: keeping an empire', 6, [0, 12, 2], 'With `greedy`: how much more glory over the turns left another empire has to promise before one is given up for it.'),
  strike: s('Fixes', 'Glory alone: striking the leader', 1, [0, 1, 1], '1: with `greedy`, a Manoeuvre is also planned as an attack on the player in front.'),
  // The five below answer faults seen in its games, but none is shown to help yet: with them it was 5 to 9 glory a seat behind on 32 games that had gone
  // unusually well without them, and level with its usual play (29 Dec 2026). Off until deals it hasn't seen tell.
  apart: s('Fixes', 'Glory alone: own empires keep apart', 0, [0, 1, 1], '1: with `greedy`, a start counts what the player’s other empires lose or gain by it and keeps off land another card in the hand starts in, and no empire settles in another’s homeland.'),
  guarded: s('Fixes', 'Glory alone: homelands with few guards', 0, [0, 1, 0.5], 'With `greedy`: how much the chance counts that a homeland with few guards beside a big stack falls.'),
  unlocks: s('Fixes', 'Glory alone: units progress unlocks', 0, [0, 1, 1], '1: with `greedy`, an empire with nearly all its counters on the map counts on what it can build at the next levels.'),
  fleeting: s('Fixes', 'Glory alone: free land doesn’t wait', 0, [0, 1, 1], '1: with `greedy`, free land beside rivals is less likely to be there each turn it is put off.'),
  devout: s('Fixes', 'Glory alone: temples for a goal', 0, [0, 1, 1], '1: with `greedy`, a Civilise is also planned with a temple for the religion the empire goes for, though the first one or two of them pay nothing yet.'),
  paces: s('Fixes', 'Glory alone: real marches', 0, [0, 1, 1], '1: with `greedy`, how far an empire can get goes by its movement points and the terrain. 0: every Manoeuvre reaches two areas further, whatever lies between.'),
  beside: s('Fixes', 'Glory alone: who stands next door', 1, [0, 1, 0.5], 'With `greedy`: how much the chance counts that areas fall, by what the strongest rival next door could send against each. 0: an empire is safe with two areas, whoever stands beside them. With it, a march is also tried with more or fewer units going.'),
  sense: s('Fixes', 'Glory alone: faults of the review', 1, [0, 1, 1], '1: with `greedy`, an action that would change nothing isn’t taken for a step towards a goal, and a Civilise is also planned to bring back order, without which an empire can’t adopt a religion; ships reach a free sea next to them as surely as units reach free land; a rival’s place in Money is taken for one Harvest, not for good; and what an action hands to rivals or takes from the player’s other empires is weighed as long as its own gain, so that nobody follows a religion for the players on top; a start keeps off the land another empire in the hand is scored for; and a trade counts for the progress it leads to over the turns ahead, out of a Dark age above all; and a religion is taken up only with a temple to it, or where the player gains more by it than any rival.'),
  guard: s('Fixes', 'Glory alone: guard first', 0.25, [0, 1, 0.25], 'With `greedy`: how much of the loss counts when a plan leaves the capital, the homeland or a paying temple open to an attack of more than 30%, as long as another plan would hold them. 0: the danger is only its usual price.'),
  campaign: s('Fixes', 'Glory alone: marches of several turns', 0, [0, 1, 1], '1: with `greedy`, an area somebody holds is judged by which units can be there after one march, two or more, and a march that brings them nearer is tried as well. 0: every unit to spare counts as standing next door. In 91 deals 1 cost 2.4 glory a player: half an area more, and fewer temples for it.'),
  homes: s('Fixes', 'Glory alone: homelands won back', 0, [0, 1, 1], '1: with `greedy`, a homeland a rival holds is judged by which units can be there after one march, two or more, and by their real odds, and a march on it is tried as well. 0: every fight there is even, and needs units beyond one for each area. It comes before free land where it brings more. In 34 games an army strong enough by its second march won 2 of 16 back within three turns, one that needed a single march 11 of 16.'),
  lasts: s('Fixes', 'Glory alone: how long a game goes on', 1, [0, 1, 1], '1: from turn 8 on the turns left in a game without a last turn go by what ten full games took from the same highest level, three more than one for every 0.85 levels, and an old empire that loses glory can be given up for that alone. A World war is known to stop everybody’s progress. 0: by the levels made a turn so far, which was 5 to 14 turns short from level 33 to 45, and a loss counts as nothing.'),
  earned: s('Fixes', 'Glory alone: what an empire has earned', 1, [0, 1, 1], '1: in a game without a last turn an empire’s own Harvests count from its fourth turn, for 0.7 beside 0.3 for the forecast, an old one that earns well is expected to grow as the young ones do, and a new one to earn less at first. 0: from its eighth turn, old ones stand still and a new one earns the same from the start. With `lasts`, 1 brought 9 glory a player more (give or take 4) in 45 deals of 30 turns.'),
  finish: s('Fixes', 'Glory alone: the end of the game', 0, [0, 1, 1], '1: a trade that leads past level 49 counts the glory paid for it, and the game won or lost as it stands: the leader makes for the end, the others don’t. 0: it counts for nothing.'),
  prepare: s('Fixes', 'Glory alone: attacks prepared', 0, [0, 1, 0.25], 'With `greedy`: how much counts of what the best land of a rival would cost it, by the odds of the army that could come there and the marches it still needs. 0: only land that falls in this very action counts.'),
  putOff: s('Fixes', 'Glory alone: an action put off', 0, [0, 1, 1], '1: with `greedy`, when a sister takes the marker for an empire’s best action, giving that empire up is weighed against taking the action a turn later. 0: as if it could never take it.'),
  whole: s('Fixes', 'Glory alone: one choice for the player', 1, [0, 1, 1], '1: with `greedy`, what the player in front loses counts in full, and in a game without a last turn an old empire is expected to go on as it did, so that it makes way for a better card. 0: 0.6, and by the forecast alone.'),
  takers: s('Fixes', 'Glory alone: what a taker gains', 1, [0, 1, 1], 'With `beside`: how much of what a rival would earn from an area it takes counts as lost with it. 0: only what the empire itself loses.'),
  handed: s('Fixes', 'Trades by what they give away', 1, [0, 1, 1], '1: the card offered in a trade is chosen by its chance to win, what is at stake and what the other side can do with it, instead of the cheapest that surely wins; and what a rival gains counts by how many players share the loss, all of it between two.'),
  order: s('Fixes', 'Glory alone: who moves first next turn', 1, [0, 1, 1], '1: with `beside`, an area counts as more in danger from a rival who moves twice before its owner can march again, and as less from one who doesn’t move at all in between. 0: whoever moves first.'),
  govern: s('Fixes', 'Governments that fit how it plays', 0, [0, 1, 1], '1: a Civilise is thought through once for each government the empire could have, from a card or an empire in Range, against none, each by the turns ahead it would play under it: Autocracy by the upkeep it saves and the income it costs, Democracy by a leader more and the glory its conquests cost, Capitalism by trades and cities, Socialism by the units it loses. 0: a government comes from a card alone, by general prices.'),
  onward: s('Fixes', 'Glory alone: danger from Strategists', 0, [0, 1, 1], '1: with `beside`, units with a Strategist also count as a danger to the areas behind the first one they could take, as they march twice. 0: only the first march counts.'),
  led: s('Fixes', 'Leaders in joint attacks', 1, [0, 1, 1], '1: a leader may march with an attack by several types of units or from several areas. 0: only with units of one type from one area.'),
  policing: s('Fixes', 'Glory alone: order by units', 0, [0, 1, 1], '1: with `greedy`, whether a Manoeuvre brings order to an area, for one of the units there, is judged by the glory it leads to. 0: by the older judgement, which seldom does.'),
  draws: s('Fixes', 'Glory alone: a card drawn', 0, [0, 3, 0.1], 'With `greedy`: glory over the next six Harvests each card drawn by a Destiny brings, where 0.9 was measured. 0: a card in hand by the older judgement, a small part of it only.'),
  // Parts of `beside` and `sense` that can be left out one by one, to see in games which of them helps: they do nothing without those two.
  reworks: s('Fixes', 'Part: plans worked over', 3, [0, 3, 1], 'With `beside`: how often the best plan for an action is changed a little, a unit more or less or another area, and the best of that taken. 0: it stays as first made, which takes a third less time late in a game.'),
  kinship: s('Fixes', 'Part: what its sisters lose', 1, [0, 1, 1], 'With `sense`: what an action takes from the player\'s other empires, such as a lead in a religion, counts over the turns left. An early Civilise often looks poor by it.'),
  fades: s('Fixes', 'Part: a lead that fades', 1, [0, 1, 1], 'With `sense`: what is left of its religions once one is given up shrinks as the others build temples, as it does where none is.'),
  creed: s('Fixes', 'Part: religions given up in time', 1, [0, 1, 1], 'With `whole`: a religion that only feeds others is left in the same Civilise, and the forecast counts the disorder a temple of a second one brings.'),
  marching: s('Fixes', 'Part: build to march', 1, [0, 1, 1], 'With `sense`: a Production counts part of what the units could take with a Manoeuvre the turn after.'),
  afar: s('Fixes', 'Part: danger from further off', 1, [0, 1, 1], 'With `beside`: units two areas away and those with ships count as danger, not only who stands next door.'),
  thrift: s('Fixes', 'Part: what a card or an action could do instead', 1, [0, 1, 1], '1: a card traded away or discarded counts with what its event brings whoever holds it, an empire card needed for a free place isn’t spent as an artefact, nor one of the next age on a small event, and a trade in a Dark age is charged no more than the empire’s best other action is worth.'),
  farther: s('Fixes', 'Part: ships, and riders from three areas away', 1, [0, 1, 1], '1: with `afar`, a capital or homeland is also in some danger from ships and those they carry as far as they can sail, and from land units as far as they can march, and with `sense` spare ships go to free seas the card scores. 0: only ships one sea away and units two areas away, and no such spreading.'),
  hiring: s('Fixes', 'Part: danger still to buy', 1, [0, 1, 1], 'With `beside`: what the neighbours could buy with their money before they march counts as danger too.'),
  capitals: s('Fixes', 'Part: capitals', 1, [0, 1, 1], 'With `beside`: other areas don’t guard a capital, and with it goes the treasury.'),
  godless: s('Fixes', 'Part: no religion for others', 1, [0, 1, 1], 'With `sense`: a religion that brings more to a rival than to its own player isn’t taken up, and is left.'),
  storms: s('Fixes', 'Part: marches with all but a guard', 1, [0, 1, 1], 'With `sense`: attacks on an area next door with everybody but a guard are thought through.'),
  darkness: s('Fixes', 'Part: out of a Dark age', 1, [0, 1, 1], 'With `sense`: a trade is worth the levels it leads to over the turns ahead.'),
  towards: s('Fixes', 'Glory alone: on the way to the goal', 0.5, [0, 1, 0.25], 'With `greedy`: what the first step towards a goal counts for beside what it changes at once.'),
  means: s('Fixes', 'Glory alone: means of later glory', 0.3, [0, 1, 0.1], 'With `greedy`: how much of the older judgement of units, cards and leaders still counts, mostly where no action brings glory nearer.'),
  foresee: s('Fixes', 'Going by the glory potential', 0, [0, 1.5, 0.25], 'How much an empire’s actions, and giving it up for another, go by the glory it could earn over all the turns left: the best orders of Manoeuvre, Production, Civilise and Trade from here on, by category. One cheap move that repairs an empire then keeps it from being done for. 0: as before, by the next few Harvests.'),
  plans: s('Fixes', 'Turns it plays plans ahead', 0, [0, 5, 1], 'For each empire that earns too little it plays orders of actions this many turns ahead, on its own, and goes by what they earn. 0: as before, it looks one action ahead.'),
  solo: s('Fixes', 'Turns it plays its own moves ahead', 0, [0, 6, 1], 'For each empire it plays combinations of its own builds, marches and other actions this many turns ahead while the map stands still, and starts anew at each decision (ai/solo.ts). `planned` is what they count for when markers are placed. 0: as before, it looks one action ahead.'),
  jointly: s('Fixes', 'Plans for all its empires together', 0, [0, 1, 1], '1: with `solo`, the best plans of all of a player’s empires are played out side by side before markers are placed, and an action counts for what it brings beside what the others do. 0: each empire plans as if the others stood still.'),
  planned: s('Fixes', 'Weight of those plans', 0.5, [0, 2, 0.25], 'What the glory a plan would earn less than the best counts for against starting with it, beside the first judgement of its action.'),
  rehearse: s('Fixes', 'Deals it plays the turn out for', 2, [0, 4, 1], 'Before placing markers it plays the turn out in its head for its best plans, the hidden cards dealt anew this many times, the others choosing their actions as it thinks they would. 2 brought 5.6 ± 2.0 glory a player over 40 deals of 14 turns (30 Dec 2026). 0: it goes by its first judgement.'),
  drops: s('Fixes', 'Glory behind at which a plan is played out no more', 3, [1, 100, 1], 'With `rehearse`: a plan this far behind the best is dropped, before the first deal already. Two plans differ by 5 from one deal to the next (30 Dec 2026, 18 choices of 5 players), so 3 often drops the better one; 100 plays all of them out in every deal.'),
  until: s('Fixes', 'Last turn it plays out before its actions', 20, [0, 100, 1], 'With `rehearse`: after this turn it goes by its first judgement, as playing out a turn with many empires takes 15 to 30 seconds a player from turn 30. It was measured up to turn 14.'),
  marches: s('Fixes', 'Deals it plays its marches out for', 0, [0, 6, 1], 'With `greedy`: before a march it plays the rest of the turn out in its head for the best march with each number of units left at the capital, the hidden cards dealt anew this many times. 0: it goes by its first judgement.'),
  ahead: s('Fixes', 'Turns it plays out', 1, [1, 3, 1], 'How many turns it plays out in its head before it judges them. Each takes as long as the first.'),

  tactics: s('Battles', 'Fighting round by round', 1, [0, 1, 1], '1: it thinks each round of a battle through as both sides could play it, with its card, and goes by what it learned of the rounds after: it holds units back, leaves in time, and mixes its choices so that nobody can read it. 0: as before, everybody at once in every round.'),
  pain: s('Battles', 'Hurting the enemy when the area is lost', 1, [0.5, 4, 0.25], 'How much more a unit the enemy loses counts for once its chance to hold the area is under one in ten: 0.5 is no more than before that, 1 twice as much, 2 four times. With the next one, level in glory over 40 deals (-0.3 ± 2.4 a seat). Only with fighting round by round.'),
  purpose: s('Battles', 'What a battle is for', 1, [0, 1, 1], '1: the situation on the map decides how much it is after the area, the enemy’s units or getting its own away: what its units are worth to it if it holds the area or retreats, whether the enemy’s player is in front, and whether that enemy stands next to its own land. 0: every enemy’s unit counts half of one of its own. Only with fighting round by round.'),
  battleTie: s('Battles', 'Lead needed in battle', 0.5, [-2, 4, 0.25], 'How much stronger an attack has to be for an even chance: the defender wins ties.'),
  battleDoubt: s('Battles', 'Doubt about a battle', 1.8, [0.3, 5, 0.1], 'How far apart two strengths have to be before the outcome is fairly sure. More sees more risk and more hope.'),
  retreat: s('Battles', 'When to retreat', 0.2, [0, 0.6, 0.05], 'It retreats from a battle where its chance to win is lower than this.'),
} as const satisfies Record<string, WeightInfo>

export type WeightId = keyof typeof WEIGHT_INFO
export type Weights = Partial<Record<WeightId, number>>

const standard = () => Object.fromEntries(Object.entries(WEIGHT_INFO).map(([id, x]) => [id, x.value])) as Record<WeightId, number>

/** What the computer player goes by now. Read when needed, never kept. */
export const WEIGHTS: Record<WeightId, number> = standard()

/** What `play` says with some of the numbers changed. For the lab; nothing outside `play` sees them, so it mustn't put work off. */
export function tuned<T>(tuning: Weights, play: () => T): T {
  const before = { ...WEIGHTS }
  Object.assign(WEIGHTS, tuning)
  try {
    return play()
  } finally {
    Object.assign(WEIGHTS, before)
  }
}
