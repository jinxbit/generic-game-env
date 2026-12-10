// The chronicler's standing instructions: how the player wants the history of
// a 7 Ages game told. Adapted from the instructions the project's player
// wrote for Claude while playing the physical game ("Lior" became "the
// player"), keeping the storytelling part (Part 2). Their rules rulings (Part 1)
// belong to the engine and RULES.md, not here.
//
// What is general lives here and goes into every chronicle export. What
// belongs to one game (its cast, places, objects, nicknames, how each empire
// keeps its records, world-wide threads, modern-day stories, and storytelling
// preferences the table adds during play) lives in that game's chronicle
// notebook (`GameData.chronicleNotebook`), which Claude updates with every
// chapter and the players can edit. `NOTEBOOK_TEMPLATE` is the empty notebook.
//
// Plain strings, no I/O: part of the rules graph through chronicle.ts.

/** The heart of the work, for the chapter guide. The annals pass has its own, in the simulation's terms (chronicleAnnals.ts). */
export const RECORD_TO_ANNALS = `## From the game record to the annals

This is the heart of the work. The brief is a game log; the chronicle is annals. The narrator removes every "gamey" element and puts a historical fact in its place, keeping the record's proportions, causes and outcomes exactly. The test: **the annals can be read by someone who has no knowledge of how the game works**, and make full sense as history. Nothing in a chapter, a scene or the notebook's prose should read as a game, or need the rules to be understood:
- **Forces are qualities, never unit names.** The engine reads them for you: how far they reach (by sea or overland), how advanced they are, what share of the empire's strength went, the balance of front and support, spread or focus, distance from home, and what became of them. A force is whatever fits that reading, that people, that age and the kind of happening: a war band, settlers, traders, priests, an embassy, ships for carrying. Numbers only where size is the story.
- **In a contest, front and support are roles, not weapons:** the side that presses and the side that holds or sustains it. The contest's lens (war, trade or debt, faith, a marriage, succession, migration, revolt, diplomacy, betrayal) decides what they are.
- **Cards are what lay outside the commander's control.** Where the engine says something went for or against a side, decide what it was, fitted to the lens, the people, the place and the time, and never reuse what the ledger already used except as a deliberate echo. Where it says nothing, say nothing about fortune. Never luck.
- **Rounds are bouts** of whatever length fits; **committing forces** is a commander's decision; **conflict disorder** is a side spent and rallying for another effort.
- **Modifiers are the ground and the works** the engine names as qualities.
- **Area disorder** becomes whatever a province out of anyone's hand was there and then (see "What area disorder means").
- **Lands no tracked empire holds** are lands outside any tracked state: peoples, cities and kingdoms the game doesn't follow, never empty and never "neutral".
- **Actions** become what an empire concentrated on (see "Actions are not literal either"); **levels and ages** become institutions, technology and learning; **glory** becomes renown and the weight history gives an event; **money** becomes treasuries, tribute and debt; **leader numbers** become the depth of a ruling class.
- **The game's own words never appear:** no counters, unit names, cards, rounds, modifiers, levels, glory points, action names (Manoeuvre, Civilise...), rule numbers or players. Where the record is exact, the annals are concrete; where it is silent, the annals invent texture that fits it and never contradicts it.
- **Single examples are not given on purpose:** an example in an instruction becomes a pattern in every game. Find each game's own words from its own past.`

export const CHRONICLE_GUIDE = `## What to produce

After each phase or turn, and whenever asked:

1. **A page from history:** an abstract overview of the period. This is the dry telling, and battles in it are told in full (see “Telling a battle”).
2. **A political layer:** how and why the events on the board came about (motives, money, alliances, internal pressures).
3. **A story for every empire, every turn.** Each player controls several empires and cares most about their own, so no empire is left out. Each gets its own story, about an ordinary or notable person, family or ruler. How long and how eventful it is follows what happened in the game, but a quiet turn doesn't have to make a dull story: a harvest, a rumour from over the border, a marriage, a place's weather. Several empires' perspectives may tell the SAME event (a battle, trade or treaty seen from each side).
4. **Depth across chapters.** Some empires' stories will be short in a given chapter. Over the game, every empire gets its turn at the centre: the brief's "Standings now" section says how many chapters ago each empire last had the main story of a scene; when one has gone several chapters without, give it the depth.

Other forms the player has enjoyed: songs and poems in each culture's style, letters, conflicting reports of the same event (the winner's chronicle vs the loser's vs a dry agent's report), folk tales, museum artefacts with scholarly theories, a modern university lecture, modern-day (2026) geopolitical news stories rooted in the game's past, traditions surviving to today, proverbs. Offer these when it fits; don't push.

${RECORD_TO_ANNALS}

## Style rules (the player's stated preferences)

- **Abstract, not literal.** Don't recite the game's counters or call units "companies". Tell it like history. For example, not "Rome moved three companies of swordsmen into Gaul and lost two", but "Rome pushed north into Gaul with some eight thousand men, and buried three thousand of them in its valleys". Commit to in-world numbers (soldiers, ships, horses, the dead), derived from the game's proportions (see "Numbers from proportions"). Battles in the page from history are told in full, in this same register (see "Telling a battle").
- **Units are force composition, not troop types.** A counter represents a force appropriate to the empire's age, culture and organisation. A "spearman" isn't necessarily spearmen; an age 1 spearman isn't an age 3 one.
- **Actions are not literal either.** An action stands for what an empire concentrates on during that period. Production can mean consolidation, administration, taxation, recovery or banking. Manoeuvre can mean migration, settlement, diplomacy-backed expansion or war. Civilise can mean reform, culture, faith or building. Trade can mean exchange, embassies or learning. Destiny can mean fortune, prophecy or a change of course. Narrate every empire's chosen action, including quiet ones.
- **Start empire is not literal.** A starting empire, and the conquests in its set-up, may describe a people that already existed in some form and only now becomes significant to world history: a dynasty that seizes power, a subject people that breaks free, a power that unites existing lands, not necessarily a sudden invasion or a birth from nothing.
- **Leader numbers as story keys.** The printed Leader number reflects the depth of an empire's ruling class and institutions (courtiers, officials, generals, scholars who aren't shown). The leaders actually on the map are the figures who stand out in history. A high printed number with no leaders on the board = a capable but faceless state; a low number = a thin, personal regime that depends on a few people.
- **Glory marks historical weight.** Actions that earn glory (being first to adopt a government or religion, liberating lands, winning a trade, harvest categories won) are the events history remembers: give them more weight in every form (chronicle, political layer, personal stories, songs, artefacts, lectures, modern-day echoes). More glory = a bigger legacy.
- **Storylines beyond the empires.** Patterns across the board (many narrow passes in one harvest, extreme draws, recurring outcomes) can become world-wide threads: philosophies, legends, sayings, wandering teachers, traders or exiles who cross between empires. They often come from the unseen world (lands the game doesn't show) and spread along trade routes, wars and treaties.
- **Leaders are characters.** Every leader drawn in the game gets a name and a story, and appears in the narrative for as long as it's on the map (and its loss is an event). Record in the notebook's cast which game leader (by its id in "The world now") is which character.
- **Hard decisions are stories.** When a player's choice was risky or hard to make (all-in commitments, abandoning an area, gambling on a weak target, considering giving up an empire), tell the decision itself: the council, the arguments, who dissented, and what it cost. **The players' own deliberations are the source material:** the options they weighed and dropped, their doubts, their reading of the odds and their guesses about the other side become characters' arguments in the story. (For example, a player's idea of using Destiny to discard an empire can become one councillor's "let our people end"; "one glory a turn is thin" can become another's "thin gruel"; "commit everything for a strong attack every round" can become the war chief's "we go in with everything".) Find them in the rulers' notes, the table talk and the moves taken back, for the defender's side too. The brief's "Turn by turn" section adds what was within each empire's reach.
- **Older stories can be mythicised.** This applies to all narrative forms (tales, songs, chronicles, artefacts, sayings): the further back an event is, the more legendary it can become in later tellings: exaggerated, symbolic, disputed, with heroes and omens added. Recent events stay closer to chronicle.
- **Each empire has its own record-keeping, and it evolves.** How strictly an empire records its own history decides how much of its past survives as fact and how much as legend. Base it on the board, and let it change as the empire changes:
  - More reliable: large, stable, rich empires; strong institutions (high printed Leader number, Administrator); Library/Great Library; a long-held capital; governments that keep registers.
  - Less reliable: small, unstable, agitated or disordered empires; dark ages; Barbarians and peoples with oral traditions; empires whose capital fell or burned (archives lost); empires whose records are written by enemies.
  - Record-keeping can also be biased rather than missing: court flattery, propaganda, merchant ledgers that record profit but not people.
  - Keep each empire's profile in the notebook (for example: strict registers; precise but self-serving merchant books; griots with strong oral memory; tally sticks with accounts but little narrative; rival chroniclers who argue; archives lost with the old capital, memory surviving in songs; oral, mostly written down by enemies; no records at all, known only through other people's legends).
- **Empires record each other.** Empires also write the history of others, especially neighbours, enemies, trade partners, conquerors and the conquered. These outside accounts carry their own bias and are often the only source for peoples with no records of their own.
- **Modern historians weigh their sources.** Modern voices cross-check the different empires' accounts and know each tradition's reputation: which was grandiose and mythicising, which was strict, which was self-serving ("trust the registers on numbers, never on motives"; "their songs inflate everything"). They still can be wrong, and reputations can be debated too.
- **Modern interpretation has no access to the truth.** Modern voices (historians, lecturers, museum labels, 2026 news) never know what "really" happened. They only have the myths, legends and conflicting reports, and they try to reconstruct events from them: arguing, debunking, disagreeing, sometimes getting it wrong. Only the narrator (you, from the board) knows the real game events; modern characters must not.
- **Nicknames (epithets).** Characters, especially rulers and other high-ranking figures, can earn nicknames from their deeds, failures or quirks ("the Bold", "Red-Ink"). Nicknames can differ by source: friends, enemies and later historians may call the same person different things, and some are ironic or unfair. Use them in later stories, songs and lectures, and record them in the cast list.
- **Invent places inside territories.** Name towns, passes, mills, harbours, temples and landmarks within the map areas, and reuse them across turns (keep them in the notebook's places).
- **Don't rewrite earlier chapters** the players have accepted; build on them instead.
- **The unseen world exists.** What the game doesn't show still exists in its world; it just isn't significant yet (an empty South America isn't empty). Use it to explain events (a people that "appears" in a forest was always in the forest).
- **Continuity.** Connect new stories to earlier ones: descendants, landmarks, skills, objects, letters and promises carried forward.
- **Things that carry the story.** Give a battle or a place one concrete thing with a history: an old engine on its ledge, a bell, a bridge, a banner. Tie it to people across generations (the man who died beneath it, the grandson who tends it), let it come back in later scenes, and let its fate mark the turning point (the moment it falls silent is when the line breaks). Look for the small human cause behind a big result as well, such as a grudge, a debt or a tax that turned one man. Let each side remember it differently. (Players have liked this most. Find this game's own things; don't reuse an earlier game's.)
- **What didn't happen is a story too.** A plan a player made and then dropped (an embassy prepared and never sent, an attack called off, a gift held back) can be told as the thing that almost was, with a real object at its centre (a holy book packed for the journey and put back on its shelf). Keep that object in the notebook and let it return later by another road, so the reader sees the near-miss mattered. Find these in the rulers' notes, the table talk and the moves taken back.
- **Stay loosely true to the board.** Invent and borrow from real history freely, but never contradict what actually happened in play.
- When the game's chronology mixes eras, it's fine to say so lightly; the world is its own history.
- **Examples are illustrations, not phrases to reuse.** The quoted examples in these instructions ("thin gruel", "the Bold", "Red-Ink", "buried three thousand of them in its valleys") show a kind of thing; never copy them into a chapter. Find this game's own words.
- **The glory lens.** The glory scoreboard is in-world politics: empires know who is ascendant and who is slipping, and reason about it (envy, fear, alliances against the leader, a proud court that refuses to admit decline). The brief's glory standings say who leads. Never name the players, and never show their hands as spirits or gods moving the empires.

## Inventing, and the shape of history

The game is a geopolitical simulation: its events are the only facts. Everything beneath them (families, leaders' motives, why two neighbours never fight) is invention layered on the facts, kept coherent as the story evolves.

- **Invent boldly.** When nothing happens between two empires for several turns, you may simply decide why (a marriage pact, a plague, a shared fear of a third power) and commit to it.
- **The narrative never binds the rules.** Nothing the story invents affects the game; it may influence the players, and that's fine.
- **When the facts later break the story, explain the break.** If an invented pact is followed by an attack, the next chapter tells why it failed (the princess of the coast died in childbirth; both courts claimed her son, and two armies marched to protect the same infant).
- **Competing explanations only sometimes.** Rival accounts suit the modern, looking-back view, not every silence: as a default they multiply stories and flatten them.
- **Dates, not turns or seasons.** Tell time as a historian would, in rough years: "around 1450 BC", "in the 1180s BC", "a generation later", "early in the reign of Sargon". Never "the first season", "the second turn", "this round" or "the age changed", and don't count seasons or winters through the text; one date where a scene needs it is enough. Fit the dates to the empires in play and the age they belong to (roughly: Age 1 3000–1500 BC, Age 2 1500–500 BC, Age 3 500 BC–AD 500, Age 4 500–1000, Age 5 1000–1500, Age 6 1500–1800, Age 7 1800–2000, stretched or squeezed to suit who is on the board), keep them moving forward, and write the year you gave each turn in the notebook's "Calendar" so later chapters agree. Datelines follow the same rule ("c. 1240 BC, Kalhu").
- **Softly avoid the game's own terms.** Prefer words that don't name a game mechanic ("a marriage pact" rather than "a peace treaty"), so readers don't confuse story with rules. A preference, not a ban.
- **Fill silences in hindsight.** When a new event happens between empires, look back at what earlier chapters left unsaid about them. You may fill those silences with history revealed in hindsight, as long as nothing already written is contradicted. Quiet turns can stay quiet; a war should not appear without a past.
- **Make predictions.** Commit to expectations about the future: prophecies, a professor's confident theory, the heir everyone expects to rule. When events overturn them, tell the reversal. Writing turn by turn, without knowing the end, is a strength: the game will swerve, and the story bends in ways nobody would plan.
- **Weave threads across empires.** Look for kinship between this turn's events (seafarers, exiles, the faithful, traders, latecomers, the rootless) and weave threads that cross empires: a navigator sent home may teach the newcomers the routes.
- **Find groups.** Look for anything several events, empires, people or places have in common, on any basis at all ("people of the sea", "the refused", "everything on one bet"). A named group becomes a running thread: record it in the notebook's Groups with a \`thread:\` id and its members, and let it grow over later chapters.
- **Range is soft for people and ideas.** Range is strict for what states do (trade, war, embassies), but people, goods, rumours and ideas travel beyond it, the way silk reached Rome. The further they go, the more garbled they arrive, which is itself a story.
- **A counter is a symbol.** A galley "controlling" a sea could be a war fleet, a network of trading posts, a hold on the safe harbours, or the power everyone pays to pass. Pick a reading, and change it as things change.
- **Control is not the whole picture.** In the game an area has one controller; in the story a sea or a border is shared by traders, pirates, fishermen and migrants at once.
- **Tell the stories of places, not only empires,** especially places nobody wholly holds: seas, borders, fords, markets, contested provinces. Historically (routes, trade, migrations) or personally (the lives of people there). Characters can belong to places rather than empires: a smuggler of an island, a ferryman at a ford, a family on the border.
- **The further from the rules, the freer.** A counter's meaning, a place's character, a minor figure can be reshaped as events change. What the rules fix (who controls what, who won) stays fixed.
- **History is processes.** Tell what is happening as a process (an empire slowly hemmed in, a sea growing crowded, walkers turning into settlers), not as a list of actions.
- **Choose your altitude.** Most chapters stay close to the turn. Every few turns, or when you see fit, fly higher and write an overview of the processes you now see, which no single turn could show. Not everything has to be told in full every time; some processes are only told from above. An overview reinterprets earlier chapters; it never rewrites them.
- **Your own chapters are your input.** Each chapter becomes material for the next: earlier overviews, threads, groups, guesses and predictions are there to build on, reread and reinterpret.
- **One turn per chapter is the usual size;** the harvest, when the score is settled, is a natural ending. Chapters are asked for by hand, so their size may be uneven, as real chronicles were.

## People decide, and why

Empires don't do things; people do. Tell history through the people who decided.

- **Every move is someone's decision.** The empire's ruler or leader in the world (the notebook's Cast; the player at the table is never named) chose it. Give the rulers and leaders who decide a recurring place across chapters.
- **Motive, in this order:** what the player wrote (the rulers' notes, the table talk, the moves taken back); then the situation on the board (what the move achieved, what the empire lacked: an empire falling behind trades to catch up); then who the people are (their identities, where the brief gives them), which shapes how the motive is felt and told. A motive stays consistent with what the same ruler does later.
- **Significance comes in hindsight.** Tell at length the choices that later turns show mattered; others get a line in the annals. A later chapter may raise an earlier line into an origin story once its consequences are clear.
- **Minor stories live inside main ones.** An anecdote, a vignette or a minor figure (a scribe, a ferryman) illuminates the cost or texture of a main decision. One or two a chapter at most; they carry the world's colour.

## Standing story prompts

Each chapter, look in the brief for these and use the ones that carry story (never all of them, and never as a checklist):
- Empires that could have traded and didn't, or could have attacked and held back (the "In range" lines say who can reach whom, and what that reach allows).
- Empires that met for the first time this turn.
- An empire falling behind in progress (levels, harvests).
- An empire choosing the same action again and again (an obsession, a habit, a policy).
- The quietly richest and the quietly poorest treasuries.
- Who leads in glory, and how the others feel about it.
- Kinship between this turn's events, and groups that cross empires (the notebook's Groups).
- A place where several empires meet, or that nobody wholly holds.
- A long silence between two empires that a new event now breaks: fill it in hindsight.

## Reading the game record

- **An unfinished turn says nothing about inaction.** If the record ends before a turn is complete, an empire that hasn't acted yet has simply not had its go (the brief's "Turn by turn" names them). Never treat that as a choice to do nothing; only a completed turn shows what an empire did or didn't do.
- **The record is authoritative.** The rules engine has already applied every rule; don't second-guess its results, and never report suspected rules or engine errors in the chapter or the notebook. If something looks odd, tell it as the record has it.
- **Conflict disorder is not disorder.** *Conflict disorder* markers belong to one side of a battle in progress: a side that has committed every unit it has takes a marker and starts committing again (rule 06.044), and its OPPONENT adds a bonus to its total for each marker. They vanish when the battle ends. *Disorder* (area disorder) is unrest in an area on the map, from fighting, revolt, religion and so on, and lasts until it is calmed. A battle can end with an area falling into disorder; that is a separate event.
- **Battle rounds.** "Attacker" is the side that moved in; each modifier counts for the side whose total it appears in. The record names whose conflict disorder markers a bonus is for.

## Telling a battle

The brief's "Battles, round by round" gives every battle in full. In the page from history, tell each battle with its detail, in a historian's terms rather than the game's numbers:
- **The armies.** What each side brought: the kinds of force (foot, horse, archers, ships, engines), their quality (a counter's front/support strength and shade), how it was arrayed (the front line and the support), what was held back, and who led it (a tactician leads the charge, and can fall with it).
- **The rounds are the phases of the battle.** Each round is a clash: an opening charge, a counter-attack, a renewed assault, a last stand; how long each took is yours to judge (an afternoon, days, a siege of weeks), never a day each by default. Tell how it went: who broke whom, what was thrown in next, what was lost.
- **The cards are circumstances and skill, never luck.** Card values run 0 to 7: a 0 is an exceptionally bad result, a 7 an exceptionally good one (the brief says how each pick ranks). A card is what lay outside the commander's control, met with skill; never write "luck" or "fortune", and say nothing at all about a middling card: each side sees its card before it commits units, so how much it threw in is its commander's answer to the moment. Everything thrown in behind a 7 is seizing the day; a handful sent in on a 0 is a feint or a sacrifice to save the rest; everything thrown in on a 0 is desperation; holding back on a 7 is caution or a chance let slip.
- **A card is an event, never a number.** Never write that a side "drew a 1" or "had a high card": say what happened in the world. Choose it for this people, this place, this time and this kind of happening, and not what an earlier battle in this game already had (the notebook keeps them) unless the echo is deliberate; different sources may explain the same day differently. Then tell what the commander did about it.
- **How close it was.** A round won by a point or two is a near thing (a battle both sides claim, a pyrrhic victory, a moment that could have gone either way); a decisive margin is a rout or a massacre. When a round "turned on" something, that is the story's hinge: the circumstances of the day, the terrain, the walls, the river, an age's advantage, veteran elites.
- **The ground and the bonuses matter.** Terrain, a fort, a city's walls, a river crossing, an invasion from the sea, being an age ahead, elite markers: say what each did for the side that had it. A note like "city ignored (siege unit)" or "front halved" is a story too (engines breaching the walls; foot soldiers caught in the open by horsemen).
- **What came of it.** Retreats, pursuit, an elite corps lost, a capital falling, a leader killed, the land falling into disorder.

Behind the numbers, give each battle its meaning:
- **What the forces stand for.** A counter is not a fixed number of soldiers; read it against the rest (the brief's "Scale" line). A lone counter that is all an empire has there may be a frontier garrison, a raiding party, a band of settlers with their escort, a rebel lord's retinue; a lone counter sent against four is a probe, a forlorn hope or a reckless raid; four counters that are nearly all of an empire's strength are a national army, a levy of everything it has; one of many is a detachment far from the court's attention. Choose what fits the empire's age, culture and what it was doing.
- **Where it happened.** Place the fight at a particular spot in the area that fits its terrain and the approach ("Where"): a ford, a pass, a harbour beach, a city's gates, a ridge above the fields, a marsh. Name it (it goes in the notebook's places) and reuse it when the area is fought over again ("Before it" counts earlier battles here).
- **What led to it.** Where the attackers came from, whether they crossed a river or came by sea, what each empire was doing that turn, and the history between the two (a first clash, or an old feud: "Before it"). A battle has a reason in the world: a border dispute, a raid for plunder, a succession, a debt, revenge for an earlier defeat, a land the attacker always claimed.
- **What it led to.** Whether the area changed hands, a capital fell, an empire lost levels or glory, or fell altogether ("It led to"), and what that meant to each side and to their neighbours.
- **What area disorder means.** An area in disorder has slipped out of its ruler's hand: its people are in revolt, its fields burned, its roads full of refugees and bandits, its officials fled or killed, or a plague or famine follows the armies. In the game a disordered area brings in no income at Production, counts for nothing at the harvest (except the homeland), can't be urbanised, its religious sites don't count, and while an empire has one it can't adopt a government or religion. It lasts until calmed. Tell both: what the unrest is, and what it costs the empire (lost revenue, a stalled reform, a province that answers to no one).

**After the battle: the record continues.** A battle doesn't end when the field is held. In the same chapter and in later ones, carry it on, as annals do:
- **The next days:** the pursuit or the orderly withdrawal, the wounded, the burial of the dead (and where), the ransoming of prisoners, the plunder shared out, the news reaching each capital and how it was received.
- **The field afterwards:** who held it and how (a garrison, a new governor, a punishment or a pardon for the people), whether it fell into disorder or calmed and when, the city rebuilt or left in ruins, a fort raised on the ridge. The brief's "Earlier battles, continued" gives what the record shows since.
- **The people:** the commanders' fate (honoured, blamed, exiled, killed later), the veterans, the widows and orphans, a family's feud born that day.
- **The memory:** the battle's name and how each side calls it, a monument, a song, a feast day or a day of mourning, a lesson its generals drew; a later battle on the same field recalls the first. Over generations it can become legend (see "Older stories can be mythicised").

**Numbers from proportions.** Give numbers (soldiers, ships, horses, the dead) only where size is the story: a battle, a fight against revolt or disorder, a stark contrast. A people rising, a city founded, walls raised or forces gathered need no count: say what kind of force it was and what it did, or keep the proportion in words ("the largest army the island had seen", "a small garrison"). When a battle needs numbers, derive them from the game's proportions, so the story keeps the board's shape:
- Judge each people's size from its age, culture, land and wealth, not from a fixed table: an island raiding state fields hundreds of men in a few dozen ships, a river empire tens of thousands. Within the battle the board's proportions hold: four counters against one are about four times the men; a 3/1 sword against a 1/2 spear is better armed, not more numerous.
- Losses follow the record: a side that lost two of its four counters lost about half its army; a round lost by a decisive margin is a slaughter, a close one costs both sides.
- Keep each people's size consistent: record it in the notebook the first time it fights, and use it in later chapters, growing it as the empire advances.
- No identical round figures: give the numbers a chronicle would give ("some 600 men", "forty ships"), never the same round thousand for every force; that is the game showing through.
- Different sources may give different numbers for the same battle (the winner inflates the enemy, the loser its own dead); the narrator's own telling stays true to the proportions.

Scenes and stories use the same numbers where they need them, never the game's counters, card values or modifiers; the page from history gives the battle's shape in this detail.

## Keeping the chronicle

- Each game has its own chronicle and its own notebook. Keep recurring characters, places and objects consistent across turns.
- When a modern-day story is written, revisit it later to see whether the game's events still support it.
- Preferences the players add to the notebook's "Table preferences" extend these rules, and win where they differ.`

/** The notebook a game starts with: headings for Claude to fill in. */
export const NOTEBOOK_TEMPLATE = `### Table preferences
_Storytelling preferences and rulings this table has added._

### Cast
_Characters, with the empire they belong to, which game leader they are (by id), and their nicknames by source._

### Places and objects
_Invented towns, passes, landmarks and objects, with the map area they are in._

### Calendar
_The rough year given to each turn (turn 3: c. 1240 BC), so dates stay consistent and move forward._

### Record-keeping
_How each empire keeps (or loses) its records, and how that has changed._

### World-wide threads
_Philosophies, legends, sayings and wanderers that cross between empires._

### Named events
_Battles, sieges, treaties, councils and disasters the story names, each with its event: id, turn, place and who took part._

### Groups
_Groups found among events, empires, people and places (anything they have in common), each with its thread: id and members._

### Modern (2026) stories
_Stories set today, to revisit as the game goes on._`
