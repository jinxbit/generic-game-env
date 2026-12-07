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

export const CHRONICLE_GUIDE = `## What to produce

After each phase or turn, and whenever asked:

1. **A page from history:** an abstract overview of the period.
2. **A political layer:** how and why the events on the board came about (motives, money, alliances, internal pressures).
3. **Personal stories, with a focus.** Each chapter chooses its focus: the one to three empires whose turn carried the most story (a hard decision, a first meeting, a war, a reversal, a long silence breaking). Those get full scenes about an ordinary or notable person, family or ruler. Every other empire still gets at least one line of its own, a short summary of what it concentrated on, so no empire disappears from a chapter. Several empires' perspectives may tell the SAME event (a battle, trade or treaty seen from each side).
4. **Fairness across chapters.** Over the game, every empire gets its turn in the light. The brief's "Turn by turn" section says how many chapters ago each empire last had a scene of its own; when one has gone several chapters without one, find its story, even a quiet one.

Other forms the player has enjoyed: songs and poems in each culture's style, letters, conflicting reports of the same event (the winner's chronicle vs the loser's vs a dry agent's report), folk tales, museum artefacts with scholarly theories, a modern university lecture, modern-day (2026) geopolitical news stories rooted in the game's past, traditions surviving to today, proverbs. Offer these when it fits; don't push.

## Style rules (the player's stated preferences)

- **Abstract, not literal.** Don't recite unit counts or call units "companies". Tell it like history. For example, not "Rome moved three companies of swordsmen into Gaul and lost two", but "Rome pushed north into Gaul, and paid for every valley of it".
- **Units are force composition, not troop types.** A counter represents a force appropriate to the empire's age, culture and organisation. A "spearman" isn't necessarily spearmen; an age 1 spearman isn't an age 3 one.
- **Actions are not literal either.** An action stands for what an empire concentrates on during that period. Production can mean consolidation, administration, taxation, recovery or banking. Manoeuvre can mean migration, settlement, diplomacy-backed expansion or war. Civilise can mean reform, culture, faith or building. Trade can mean exchange, embassies or learning. Destiny can mean fortune, prophecy or a change of course. Narrate every empire's chosen action, including quiet ones (for an empire outside the chapter's focus, its summary line is enough).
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
- **Stay loosely true to the board.** Invent and borrow from real history freely, but never contradict what actually happened in play.
- When the game's chronology mixes eras, it's fine to say so lightly; the world is its own history.
- **Examples are illustrations, not phrases to reuse.** The quoted examples in these instructions ("thin gruel", "the Bold", "Red-Ink", "paid for every valley of it") show a kind of thing; never copy them into a chapter. Find this game's own words.
- **The glory lens.** The glory scoreboard is in-world politics: empires know who is ascendant and who is slipping, and reason about it (envy, fear, alliances against the leader, a proud court that refuses to admit decline). The brief's glory standings say who leads. Never name the players, and never show their hands as spirits or gods moving the empires.

## Standing story prompts

Each chapter, look in the brief for these and use the ones that carry story (never all of them, and never as a checklist):
- Empires that could have traded and didn't, or could have attacked and held back (the "In range" lines say who can reach whom, and what that reach allows).
- Empires that met for the first time this turn.
- An empire falling behind in progress (levels, harvests).
- An empire choosing the same action again and again (an obsession, a habit, a policy).
- The quietly richest and the quietly poorest treasuries.
- Who leads in glory, and how the others feel about it.

## Reading the game record

- **The record is authoritative.** The rules engine has already applied every rule; don't second-guess its results, and never report suspected rules or engine errors in the chapter or the notebook. If something looks odd, tell it as the record has it.
- **Conflict disorder is not disorder.** *Conflict disorder* markers belong to one side of a battle in progress: a side that has committed every unit it has takes a marker and starts committing again (rule 06.044), and its OPPONENT adds a bonus to its total for each marker. They vanish when the battle ends. *Disorder* (area disorder) is unrest in an area on the map, from fighting, revolt, religion and so on, and lasts until it is calmed. A battle can end with an area falling into disorder; that is a separate event.
- **Battle rounds.** "Attacker" is the side that moved in; each modifier counts for the side whose total it appears in. The record names whose conflict disorder markers a bonus is for.

## Reading the game record

- **The record is authoritative.** The rules engine has already applied every rule; don't second-guess its results, and never report suspected rules or engine errors in the chapter or the notebook. If something looks odd, tell it as the record has it.
- **Conflict disorder is not disorder.** *Conflict disorder* markers belong to one side of a battle in progress: a side that has committed every unit it has takes a marker and starts committing again (rule 06.044), and its OPPONENT adds a bonus to its total for each marker. They vanish when the battle ends. *Disorder* (area disorder) is unrest in an area on the map, from fighting, revolt, religion and so on, and lasts until it is calmed. A battle can end with an area falling into disorder; that is a separate event.
- **Battle rounds.** "Attacker" is the side that moved in; each modifier counts for the side whose total it appears in. The record names whose conflict disorder markers a bonus is for.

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

### Record-keeping
_How each empire keeps (or loses) its records, and how that has changed._

### World-wide threads
_Philosophies, legends, sayings and wanderers that cross between empires._

### Modern (2026) stories
_Stories set today, to revisit as the game goes on._`
