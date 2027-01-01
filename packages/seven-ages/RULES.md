# 7 Ages — rules spec

The rulebook is the **7 Ages living rules (13 May 2026)** and the designer's
rules index spreadsheet. Rule ids in code comments and tests (`04.016`,
`06.041`, ...) are that spreadsheet's ID column, so `grep -rn 06.041 src/`
finds where a rule is enforced. This file doesn't restate the rules. It says
where each part lives, which optional rules are implemented, and every place
the implementation had to choose (the `AMBIG-n` list — grep for it).

## Where each rule section lives

| Part of the rules | Code |
| --- | --- |
| Components, action markers, Wild card | `types.ts`, `data/` |
| Sequence of play, placing markers, initiative | `engine/turn.ts` |
| Set-up, bidding, colours, dealing | `engine/setup.ts`, `engine/start.ts` |
| Start empire, Rise and fall, Barbarians | `engine/start.ts` |
| Production: income, maintenance, building | `engine/production.ts`, `engine/upkeep.ts` |
| Trade, progress, Dark ages | `engine/trade.ts`, `data/progress.ts` |
| Manoeuvre, movement, ships, crossing | `engine/manoeuvre.ts`, `engine/map.ts` |
| Conflict, retreat, forts, leaders in battle | `engine/conflict.ts` |
| Destiny, leaders | `engine/destiny.ts`, `data/leaders.ts` |
| Civilise, cities, artefacts, wonders | `engine/civilise.ts`, `data/artefacts.ts` |
| Harvest, glory | `engine/harvest.ts` |
| Game end (and the alternative endings) | `engine/harvest.ts`, `rules.ts` |
| Events and card specials | `engine/events.ts`, `engine/powers.ts`, `expansions.ts` |
| CE empire specials (rules version 2) | `data/cards/ce/specials.ts` (the table), `data/cards/ce/specialFamilies.ts` (clauses), read through `specialsOf` in `engine/query.ts` |
| Terrain Effects Chart | `data/terrain.ts` |
| Unit chart and counter mix | `data/units.ts` |

## Optional rules

All 16 optional rules are implemented and switched on per room
(`GameOptions`, `types.ts`; the options form is `view/OptionsEditor.tsx`).

| # | Option | Where |
| --- | --- | --- |
| 1 | Total history | `setup.ts`, `start.ts` |
| 2 | Not the full deck (sub-deck draft) | `setup.ts` |
| 3 | Redemption | `setup.ts` |
| 4 | Enhanced start | `setup.ts` |
| 5 | Enhanced play (extra marker draft) | `turn.ts`, `destiny.ts` |
| 6 | Pursuit | `conflict.ts` |
| 7 | Technology | `destiny.ts` |
| 8 | Take that (off / on / strict) | `events.ts`, `civilise.ts`, `rules.ts` |
| 9 | Cadenced progress | `turn.ts` |
| | Neutral kingdoms | `powers.ts`, `production.ts`, `upkeep.ts` |
| | Secret victory (glory pool) | `rules.ts` |
| | **Deus Vult!** | `civilise.ts`, `production.ts`, `harvest.ts` |
| | Quick conflict | `conflict.ts` |
| | Marines | `upkeep.ts` |
| | Hocking | `turn.ts` |
| | **Artefact prerequisites and effects** | across the engine; `data/artefacts.ts` lists each artefact's prerequisites and effects |

**Option 12** covers:
- temples and their building limits;
- an area's religion and its religious value;
- the religion glory row, including the two-empire case (AMBIG-12);
- discarding a faith and losing religion glory after a discard without the card;
- holy war and heresy;
- Religious leaders and the Defender of the faith.

The Deus Vult! focus group (FG-5) plays it with Option 16 on.

**Option 16** covers:
- prerequisites checked before an artefact is built;
- blue markers;
- Dark ages;
- governments;
- religious sites from Great Temples;
- each artefact's printed effect, applied where its rule takes effect.

## Data provenance

The units, the counter mix, the 165 CE cards and the leaders are real. So are
the Terrain Effects Chart, the progress track and the unit costs. All of them
come from the 7 Ages CE VASSAL module (see `README.md`).

The map is the one gap. The module ships the map only as an image, so the game
plays on a **sample map** (`data/maps/sample.ts`). The `ce` card set needs the
real map, and its start areas are left as text until the map is digitised.
Card events run from rules version 7 for 41 CE cards, at the player's own
moments only (AMBIG-15, AMBIG-19); the rest are kept as text on the card.
Empire specials
are structured data from rules version 2, and more of them run from version 8
(below); the few the engine doesn't run stay text (AMBIG-17).

## AMBIG list — choices the implementation made

- **AMBIG-1 (map) — digitised.** The CE world map is now data
  (`data/maps/ce.ts`, 341 areas, 943 borders), traced from the VASSAL module's
  map image by a seeded watershed plus a manual pass. Pick it with the `map`
  option. Scenarios and tests keep the schematic sample map. Areas can hold
  several religious sites (`religiousSites`, read through `siteReligions`).
  Items to check against the printed map:
  - terrain on tiny islands: the Maldives are jungle, Crete is mountain (every land
    area's terrain was compared again on 26 Dec 2026: AMBIG-180);
  - religious sites: Deccan buddhism + hinduism, Palestine christianity + judaism,
    Kiangsi confucianism, Mecca islam; no pantheism site is printed;
  - Japan (Honshu, Mt. Fuji) is placed in North-East Asia; Ireland in Britain;
    Sumatra in South-East Asia;
  - Pacific islands with no bracketed region have none, as the rules say;
  - elephants, grain (22 areas) and oil (18, incl. Persian Gulf and North Sea)
    were detected by icon matching; steppe came out at only 7 areas;
  - grid letters are display only, and about 17 card grid references disagree;
  - fixed after a player's report (2026-12-05): the watershed had split the
    Pacific edge strip wrongly, so Galapagos took the inner Gulf of California.
    Clarion now borders Galapagos down the map's edge; Baja, Sonora, Grand
    Canyon and Mexico border the Gulf of California, not Galapagos; and the
    Gulf of California borders the Gulf of Panama.
- **AMBIG-2 (artefact marker counts).** The Players' guide gives each
  artefact's age, colour and prerequisites but not how many markers there are,
  so the counts in `data/artefacts.ts` are invented. A blue artefact has one
  counter (Lior 2026-12-24, rules version 33, `GameData.boxCounters`): it
  can't be played again while it is on the map, and can once its area is lost
  or an event removes it. Its marker on the Progress track stays either way.
  Copies already on the map when a running game takes this on stay there.
  Governments and religions have many counters each (Lior, same day), so from
  version 33 they never run out. The other green counts are those of the 7 Ages
  CE VASSAL module (v1.0.8, one piece per counter; rules version 34,
  `GameData.greenCounters`): Forum 1, Irrigation 4, Great University 4, Great
  Shipyard 4, Defender of the faith 4, Just rule 3, Moon landing 5, Mars
  landing 3, and 1 of each wonder. With option 16:
  - *Peace treaty*: 4, and a treaty takes two (one in each empire, p.22), so
    two treaties can be in force at once.
  - *Great Temple*: 7, one for each religion (p.21).
  - *Great Canal*: 3, one each for Kiel, Panama and Suez (p.20).
  A red artefact has one counter, as in the module (Lior, same day; rules
  version 35, `GameData.oneRedCounter`): it can't be played on another empire
  while one has it. The module has no counts for governments and religions.
  The printed manifest (153 artefact counters in all, temples apart) leaves
  about 60 for the eleven of them; they are double-sided and may be swapped
  at any time (08.015), so they don't run out.
- **AMBIG-3 (sample cards).** The `sample` card set is invented and placed on
  the sample map, so the game is playable without the real map. The real deck
  is the `ce` set.
- **AMBIG-6 (conflict).** The owner picks the front line when committing
  (COMMIT's `front`, half the committed units rounded up); left out, the
  engine picks the assignment that maximises the total, as it always did.
  Losses still fall on the weakest units first. The rulebook leaves both to
  the owner.
- **AMBIG-12 (temple glory).** The glory table (p.16) was read from the
  PDF's text layer and checked against the printed page (2026-12-23): every
  number matches, also the two-empire row, 1/1. An empire below the last
  paying place scores 0 (the 4th of 4), and one with a value of 0 has no place.
- **AMBIG-14 (Technology, Option 7).** Only markers showing Destiny count as
  "takers" for the technology limit. A Wild card used as Destiny isn't known
  in advance, so it doesn't count.
- **Wild card plan (convenience, no rules change).** A Wild card's owner may
  say what it really is when placing it or later while it is face-down
  (`WILD_PLAN`). While choosing markers, an action whose marker is already on
  another row is placed with the Wild card by itself, and W on a row keeps the
  action it has (`view/table/markerChoice.ts`). It is then offered
  only at that action, so its owner is not asked at every other one; unset,
  it is offered at every action as the rulebook has it. The plan is as secret
  as the face. Old games never set one, so no rules version bump.
- **AMBIG-15 (event timing).** Events are played only at the player's own
  moments (rules version 9 adds the events of AMBIG-20): their Civilise and Destiny, and from rules version 7 their own
  Start empire (before choosing a card, and in the set-up build) and
  Production (in the build step). The user chose this on 2026-12-06. From
  rules version 11, in hotseat rooms, the players involved in an event may
  cancel it (AMBIG-21). Not offered yet: cancels outside hotseat, the other
  reactions to another player's play, ∞ events during another
  player's action, and events timed for Harvest glory, Free progress, marker
  placement, Trade and conflict. `data/cards/ce/events.ts` lists every
  deferred card and why.
- **AMBIG-16 (Defender of the faith vote).** Votes are cast automatically:
  every empire of the religion except the defender votes against, the defender
  votes for, and each undisordered religious site adds a vote for its
  controller's side.
- **AMBIG-18 (start rules, 03.009).** Twelve CE cards describe their start
  areas instead of naming them. Each one has a typed rule, `START_RULES` in
  `data/cards/ce/index.ts`. When the player starts the empire, they pick one of
  the areas the rule allows on the map at that moment (`startOptions`,
  `engine/start.ts`). The picked areas are stored on the empire (`starts`), so
  set-up, the capital, the free forts and the chronicle all use them.
  - Every start area is a land area.
  - A "steppe" or "tundra" area means its printed terrain.
  - China and North America are the map's regions of those names.
  - "Coastal" means a land area next to a sea or ocean area.
  - "Neutral" means no empire or kingdom holds the area and no units are in it.
  - Pirate State: a ship builder is an empire without the no-ships restriction
    whose progress already reaches some ship type. "Within 3 (non-ocean)
    areas" counts up to 3 steps from any area such an empire controls, and a
    step never enters an ocean area.
  - Free State: the controlling empire's capital (not a barbarian homeland)
    shares no continent with the area.
  - India may pick one area, or two adjacent areas that both qualify, anywhere
    on the map.
  - Successor State picks a leaderless empire (one with no leader anywhere)
    and takes every disordered area it controls.
  - Rules that depend on the start area that are not implemented: India's
    extra age-6 condition and United States' age-5 condition. From rules
    version 8 the Free State and Successor State take the start area empire's
    set-up, trade, special and restrictions (and the Successor State its
    glory), AMBIG-17; before it they keep their printed values.
  - No rules-version bump. These cards could never start before, so no
    recorded action changes on replay, and no automatic path in a stored game
    reads start areas.

## Empire specials (rules version 2)

Each CE card's special box is a row of `data/cards/ce/specials.ts`, keyed by
card number, in typed fields (`EmpireSpecials`, `types.ts`). The engine applies
each family where its rule happens: unit costs (04.024, 03.020), units from a
lower level (04.025), elites (03.013), free forts (03.019), free Manoeuvres
(03.021), convert (03.014), Range (05.002), income (04.003), desert/tundra glory
(11.012), front and support (06.036), vacating (06.021), fertile terrain
(08.042, 06.002), galleys in oceans (06.014), capitals (03.016, 08.044),
liberation (06.061), trade (05.008-05.013). Games started under version 1 keep
the specials as text (`GameData.specials` absent), so they replay unchanged.
Rules version 8 (`GameData.moreSpecials`) runs the clauses versions 2-7 left
as text — the fields `V8_FIELDS` in `specials.ts` and the clauses `FROM_V8` in
`specialFamilies.ts` — and scores every immediate-glory box (13.001), not
only "N per trade won" (`IMMEDIATE` in `data/cards/ce/index.ts`).
`npx tsx scripts/listSpecials.ts` prints the families and what stays text.

- **AMBIG-19 (card events, rules version 7).** Readings the engine chose
  (engine/cardEvents.ts):
  - Where a card says "you remove …" without saying which, the engine takes
    the costliest units first (aircraft first at sea for Tsunami and
    Hurricane), the biggest cities first (Urban Riots), and areas by id where
    an adjacent chain has a choice (Earthquake, Fire, Hurricane).
  - Earthquake's "up to the total" counts the target area. Hurricane's "that,
    and each adjacent area" counts only adjacent areas with units.
  - Halving (Inflation) and halves (Glorious Pity) round .5 up, as everywhere
    in the engine. Alms for the Poor gives from the totals before any gift; a
    player short of glory gives to the poorest first.
  - The sun never sets counts each land area's most specific region (Britain,
    China, India, …, else its continent).
  - Vital Heir grows cities to one level past the age's limit (age 2: 3 → 5).
  - Events whose benefit "the owner may" take (Heimat, Freikorps) are played
    only on the player's own empires; Production and Start empire events only
    on the empire taking that action. Freikorps places one unit type, chosen
    once, in every calm city area.
  - Production income events (Brilliant Financier, Bumper Harvest, Efficient
    Mines, Colonial Taxes) come after income is paid, before anything is
    built, and add the extra income through the empire's halvings. Militia
    refunds the maintenance just paid (or skips it if unpaid). Something's
    Fishy and Fruits de Mer don't run yet: sea income only exists from rules version 10 (`waterIncome`).
  - New Administrator raises this Destiny's hand limit by 3.
  - Time Ripple widens the age range only for this Start empire action.
- **AMBIG-20 (more card events, rules version 9).** Nineteen own-moment
  events that needed new engine work, and Exotic Artefact, take effect
  (engine/cardEventsMore.ts). Readings the engine chose:
  - An event whose choice belongs to the target empire's owner is played only
    on your own empires (as AMBIG-19): Currency Crisis (c74), Anschluss!
    (c112), Union (c154), New World (c16), Official Enquiry (c4), Reform the
    Army (c146). Official Enquiry's "immediate leader promotion" is one more
    promotion in the same Civilise's leaders part. Cabinet Reshuffle (c148),
    Maestro (c53), The king is dead… (c159) and Reform the Army apply to the
    empire whose Civilise it is.
  - Currency Crisis takes any sum from nothing up to half the other empire's
    money (rounded up, as everywhere); the other empire is left with exactly
    that sum. (Until 23 Dec 2026 only half or nothing could be picked; games
    of every version may now take the sums between.)
  - Convert (Anschluss!, Union, New World): every unit in the area becomes
    the empire's, with the area, its artefacts, temple and unnamed leaders; an
    empire left with no units passes from history. Union's other Option 10
    alternatives (kingdom units, modernising kingdoms) aren't offered. Union
    places one unit type, chosen once, in every adjacent area with no units.
  - New World: an area isn't held without a unit (vacant areas are cleared
    at the end of each action, 02.014), so each vacant area takes a land unit;
    the engine sends the cheapest land unit from the empire's fullest area,
    never emptying one. A neutral kingdom is converted and counts as 2.
  - Tribute (c27) may be placed for any empire. The tribute area's income is
    counted as if the empire held it. It ends after any action in which either
    area changes control; the empire now controlling the area that changed, if
    any, loses 1 glory.
  - Flood (c63): rivers have no direction on the map, so "towards the sea" is
    along river banks (areas touching a river border, next to each other)
    never moving to a bank farther from the coast, nearest first; neutral
    areas are skipped.
  - Plague (c102): the owner removes its cheapest unit there. Each next
    player's area is picked by the engine for them: an adjacent unchosen
    non-neutral area not of their own empires if there is one, then the one
    with most units, then by id.
  - Defector! (c103): "you" is the empire whose Civilise it is; the leader
    goes to the nearest area of that empire with its units.
  - New Dynasty (c1): the capital is disordered only if the dynasty takes
    over. The player's free counter set replaces the empire's units, and the
    old owner's unflipped action markers on that empire become the new
    owner's.
  - Maestro: the chosen unnamed leader or named leader of the age before or
    after is then placed as a drawn leader is (kept, or let go).
  - The king is dead…: discarding a religion with Option 12 still renounces
    it (only disorder is waived); with Option 12 it also gives one more temple
    built and one more destroyed this Civilise.
  - Hidden Treasure (c133): the artefact is then played as from the hand, on
    any empire the usual rules allow; that empire's card isn't discarded.
  - Exotic Artefact (c6): played first, it lets the next green artefact of
    this Civilise come one age early or late; one played late already passes
    into history when its empire leaves the age (08.020).
  - Gods' Favourite (c108): the Destiny becomes a Civilise of the cards part
    only, then returns to the Destiny to fill the hand.
  - Near Enough (c23): one start area is swapped for an adjacent land area
    before anything is set up there; the capital (so the homeland) goes there
    as usual.
  - Vizier (c92, c143): at any own moment, takes the card under it on the
    discard pile. A Vizier picked up can't be played in the same action. "Or
    when discarded" (a reaction) isn't offered.
- **AMBIG-21 (reactions and Plague, rules version 11).** Lior 2026-12-11:
  start with hotseat rooms; ask only the players involved in the action, and
  only those holding a card that could react now. Readings:
  - "Involved" = the player who played the event, the owner of the acting
    empire, and the owner of its target (the empire, the holder of the area,
    or the player). An event with no target involves only its player, so
    nobody is asked.
  - Cancels: Bad Augury (8 cards) cancels any event, including a cancel; the
    ~40 cards that open "Cancel X, Y or Z" cancel those events whatever their
    own timing letter says (the cancel is played when X is played). A
    cancelled event is discarded with no effect; the cancel card is
    discarded too and its "Alternatively" effect does not happen.
  - Order: the involved players (but not the one who played the top card)
    who hold a cancel for it are asked in seat order from the First player
    (02.002). A cancel starts a new round of asks against it; when everyone
    asked has passed, the chain resolves from the top. A player who passed is
    not asked again about the same play.
  - A card that only answers another (Bad Augury, Strange Omen, Blowback,
    Intervention) is offered only then, not in the lists of events to play
    now; nor are Proactive Panic and Decisive? Not sure, which have no
    effect (Lior 2026-12-24).
  - A player chooses per card and per part when to be asked, kept until
    changed: always, only on their own turn, or never. The cancel part and a
    card's other reaction each have their own choice.
  - "Only on my turn" (Lior 2026-12-29) = only while one of the player's own
    markers acts, whoever plays the event answered. The start of a turn, the
    markers' placement, Free progress and Harvest are nobody's turn, so a card
    played only then has no such choice. It needs no rules version: a game
    without the choice plays as before.
  - A plan (Civilise or build) sends itself up to an event another player
    could cancel, as it does for a random event.
  - Plague (c102), every room: "the player to your left chooses any adjacent
    unchosen non-neutral area" = an area next to the one just struck, held by
    an empire, not chosen before; each next player to the left chooses, until
    the card doesn't beat the leaders or no such area is left. The owner still
    loses its cheapest unit automatically (AMBIG-20). Version 9-10 games keep
    the engine's pick.
- **AMBIG-22 (the rest of the reactions, rules version 12).** Hotseat rooms
  only (`GameData.moreReactions`), as for version 11. Effects are in
  `engine/cardEventsReact.ts`; the windows in `engine/windows.ts`. Readings:
  - Windows. A card timed for another player's moment is played at a
    window: the start of Production, Manoeuvre, Trade, Destiny and Start
    empire, the end of an action, before each round of conflict, Free
    progress, Harvest glory, the start of a turn, and once all action
    markers are placed. Asked: the players involved who hold such a card and
    haven't muted its effect part. At an action's start or end that is the
    acting empire's owner and the owners of empires within its Range (Lior:
    "those cards can be played by one player on another player's turn").
    Turn start, marker placement, Free progress, Harvest and a Start empire
    with no empire ask every player; a conflict asks both sides.
  - Cards timed "during" a phase are played at its start and last for the
    whole action: Drought, Something's Fishy, Lost!, Shortcut, Forced March,
    Blitzkrieg, Mass Migration, Breakthrough! (on one other empire, chosen),
    Veni! Vidi! Vici!, Guerillas, Ships in the Night, Conservator, the Trade
    cards. "This trade" cards hold for both trades of an empire that trades
    twice.
  - Cards timed for a later moment are armed at the window before it: Rout
    (before a round, used if that side retreats later in the conflict; from
    version 15 played as the side retreats, AMBIG-24), God
    will protect (closes co-religionists' areas for the Manoeuvre instead of
    stopping the first stack that enters one), Grifter and Multilateralism
    (the change is offered once the cards are down, before the result),
    Rare Commodity (decided when settling; no card money if not swapped),
    Blind Alley (its player chooses at play who goes back the extra level),
    Cyberthief (steals the highest card that empire took), Reserves Forward!
    (played before the next round, restores the units lost in the last one;
    a conflict that has ended can't be helped).
  - Stolen March: played at the start of the Manoeuvre on an area of the
    holder's own empire; its units but one move to an adjacent land area of
    either empire, and the manoeuvring empire's units there can't move this
    Manoeuvre.
  - Conflict: Outflank, Kamikaze, Sun of Austerlitz and Reinforcements are
    choices on the commit (battle board). Deserter and Sun of Austerlitz make
    that side commit first. I Spy! shows the other side's card on the board.
    Treason! adds the first lost type the pool still has. Scorched Earth is
    played on the defender (the defender's player need not agree), halves
    both sides (weakest first) and ends the conflict.
  - Marker phase: Slept in and Time Wrinkle name a face-down marker (an
    empire's or a player's loose one). Bribed Minister shows the other
    player's markers on the placement panel, then the player places all
    theirs again. Partner in Crime: the card's player names the partner (not
    the target's owner). Bless the meek, Side Kick, Partner in Crime apply
    after the other Harvest glory modifiers, in that order.
  - Assassination cards (c9, c19, c116) are played in the player's own
    Civilise, on themselves; c116's two attempts are made one after another.
    Counterspy takes a card the player chooses from the target's hand.
  - Uprising (c45, c65): in the player's own Civilise, on another player's
    empire within Range, with the assassination picks; the disordered areas
    are the empire's richest (highest city) first. Lateral Thought: on
    yourself in your Civilise; the cards are drawn, then kept (KEEP_CARDS).
  - Kismet: played at the start of the Destiny on its player; cards come one
    at a time (KISMET keep/discard) until the hand is full, up to 3 thrown
    back. Phoenix: at the Discard empire action; its owner goes straight to a
    Start empire with the same marker. Golden Age: an artist, builder,
    philosopher and scientist in its area (not a leader) for the rest of the
    turn, while the empire holds the area; playable at any window or own
    moment. Eavesdropper shows the owner's cards in its choice list.
  - Friendly Natives and Loyal Satrap: played at the start of a Start empire
    on an area; if it is one of the new empire's start areas, its units all
    convert (or none do). From version 16 played once the empire is chosen
    (AMBIG-25).
  - Text only in version 12, done in version 13 (AMBIG-23): La Belle
    Alliance (c77), Secret Mobilisation (c79), Miracle Cure's leader part
    (c87), Infiltration (c104), Intervention (c138), Blowback (c28), Nine
    Lives (c43). Proactive Panic (c18) and Decisive? Not sure (c152) are out
    by Lior's choice.
- **AMBIG-23 (the deep reaction cards, rules version 13).** Hotseat rooms
  only (`GameData.deepReactions`). Readings:
  - Blowback (c28) answers an event when it is played, like a cancel, by the
    involved players: its player names a new target of the same kind (and
    choice), tried on a copy first. The event's player stays its player.
    Only the event itself can be answered so (not a cancel, not an
    artefact), and only before anyone cancels it. Blowback can itself be
    cancelled (Bad Augury); a cancelled Blowback leaves the first target.
  - Intervention (c138) answers an event that picks from the deck (the
    effects marked random) the same way: the card it names — one from its
    player's hand, or Intervention itself — is used for the event's next
    pick and discarded. An event that turns out not to pick uses nothing
    (the hand card stays).
  - Infiltration (c104): any time an event could be played (own moments and
    every window), on the event's own target; the choice names the empire
    whose card it plays (and that event's own choice). The empire's event
    must have an effect at this moment and its quick-guide timing must
    allow it. Events that take several choices at once (New World) can't be
    infiltrated. A cancel naming the empire card's event does not cancel
    Infiltration (only Bad Augury does).
  - Nine Lives (c43): on a player holding the last card they drew into
    their hand this turn (Destiny and other draws; picks for a check are not
    "looked at" cards). On yourself it is swapped at once; on another player
    they choose (NINE_LIVES). Playable at the end of an action, or in your
    own Civilise, Destiny or Production.
  - Miracle Cure's other part (c87): a leader removed this turn (any way)
    comes back, in its own area if its empire still has units there, else in
    any area holding that empire's units. Played at the next window (end of
    the action, the next round of conflict, Harvest) or own moment. A Roman
    elite lost with it comes back; Just rule and Defender of the faith lost
    with an empire's last leader do not.
  - Secret Mobilisation (c79): played at the start of an empire's
    Production; everything it builds in that action goes into reserve on its
    card (counted for the per-area build limits, not on the map, no upkeep).
    The owner places all of them in one area the empire controls at the
    start of any Manoeuvre (every player with a reserve is asked then) or
    during its own movement (PLACE_RESERVE); placed in its own movement, they
    may still move.
  - La Belle Alliance (c77): at the start of a Manoeuvre, on two empires.
    Their face-down markers are named in the log (face-up). For the rest of
    the turn each may pass through the other's areas (its units don't count
    for 06.017's two-to-one) but not end a move in an area the other
    controls or has units in, so they never fight each other. Not done: the
    two moving in one go, and combined conflicts (who runs them, control
    when both survive); each still manoeuvres on its own marker.
- **AMBIG-24 (asked only when the card could matter, rules version 15).**
  Lior 2026-12-11: Rout was offered when a battle started though nobody
  was retreating. From version 15 (`GameData.tighterAsks`; a room started
  earlier can take it on from a given turn with `tighterAsksFromTurn`, no
  room button, set by hand):
  - Rout (c48) is played as a side retreats with pursuit (a retreat chosen
    before a round, the loser of a quick conflict, an elephant lost,
    Treachery's loser): the retreat waits while both sides' players holding
    a card for that moment are asked (window 'retreat'), then goes ahead
    with the Rout losses. It is not offered, and can't be played, before a
    round. Retreats without pursuit (bribe, evasion, Scorched Earth) open no
    window.
  - Before a round, Reserves Forward! (c20) is asked only when a side lost
    units in the last round, Second Wind (c114) only when a side has
    conflict disorder, Scorched Earth (c160) only when the defender could
    retreat. Treachery and the cards that last the whole conflict are asked
    as before.
  - Games started under versions 12-14 keep the old asks; a player there can
    still mute Rout (right-click, "don't ask me").
- **AMBIG-25 (Friendly Natives once the empire is chosen, rules version 16).**
  Lior 2026-12-15: Friendly Natives should be played after the empire to
  start is chosen, and shown when choosing it. From version 16
  (`GameData.chosenStart`):
  - Friendly Natives (c141) and Loyal Satrap (c140) are no longer asked at
    the start of a Start empire, before anyone knows which empire it is.
    Once the card is chosen (START_EMPIRE), a window 'startChosen' opens for
    the players of the new empire's Range and the owners of units in its
    start areas, holding either card where it could do something: Friendly
    Natives on a land start area with no capital and no leader that holds
    someone else's units, Loyal Satrap on a start area with someone else's
    units. Each is played on such a start area only.
  - The start areas convert (03.014, the special's rule or Friendly
    Natives') once that window closes, after the empire's progress marker,
    money and start-with artefacts are set; then set-up goes on as before.
  - The start choice shows, for each card that could start, the start areas
    Friendly Natives could win over and how many units, when the player
    holds it.
  - Shooting Star stayed at the start of the Start empire until version 18
    (AMBIG-30). Games started under versions 12-15 keep the old timing.
- **AMBIG-26 (landed units in the Strategist's movement, every rules version).**
  Naval transport (06.010) says carried units "may not move further this
  action", and the Strategist's movement (06.074) comes in the same
  Manoeuvre action. Lior 2026-12-15, following the players' consensus: the
  Strategist's movement counts as a new Manoeuvre, so units that landed from
  ships in the first movement may move again with the Strategist. No version
  bump: it only allows moves that were refused, so every logged game still
  replays.
- **AMBIG-27 (ships hugging the coast, every rules version).** "Ships can't
  move across land" (06.012, the Yucatan example) was read as: never from a
  land area straight to another. Lior 2026-12-15: allow moving from coast to
  coast without crossing a land mass. A ship may step from a coastal land
  area to a neighbouring coastal land area when both border the same sea or
  ocean area that ship could enter (galleys: not an ocean, unless their
  special allows it), e.g. Greece to Epirus on the Central Mediterranean. It
  costs the ships 1 like any ship step. It is a move of its own, a single
  step, so the ship never passes through a land area. Land units moving with
  them aren't loaded (Lior 2026-12-16: no transport where none is needed):
  they walk across the land border, paying its land cost, with no
  one-per-ship limit, and don't count as landed (06.010). No version bump.
- **AMBIG-28 (the Baltic and the North Sea, every rules version).** The map
  digitised the Baltic Sea to North Sea border only as the Kiel Canal
  (06.013: ages 5-7), so before age 5 no ship could pass between them. Lior
  2026-12-16, from the printed map: the two seas are connected (round
  Denmark), and the Kiel Canal's effect is that ships in Schleswig are on
  both the Baltic and the North Sea coast, which Schleswig's borders with
  both seas already give. The border keeps its `kiel` canal (so a Great
  Canal may still go next to it) and the engine treats it as open water too,
  so ships cross it in every age. The map data itself is unchanged: a game
  keeps the copy of the map it started with, and a game's genesis is rebuilt
  from the built-in map, so editing it would break every running game's
  sync. The engine lays the strait over each game's copy instead (`STRAITS`,
  engine/map.ts), which gives it to games already under way too. No version bump: it only allows
  moves that were refused, so every logged game still replays.
- **AMBIG-29 (temples stay until destroyed, rules version 17).** Discard
  empire (09.002) removes the empire's "non-city markers", which read
  literally takes its temples (Option 12) with it; versions 1-16 did so. Lior
  2026-12-17: the intention is that temples stay on the map unless an empire
  takes an action to destroy them. From version 17 (`GameData.templesStay`):
  - A discarded empire's temples stay. One in an area someone else now holds
    is theirs; otherwise it stays marked as the fallen empire's.
  - A temple in an area that changes hands in conflict stays and becomes the
    liberator's. Destroying it on liberation (06.065) is not offered yet.
  - A room started earlier can take it on with the `templesStay` game option
    (no room button; set by hand, like Lior's Restless Wilds).
- **AMBIG-30 (Shooting Star once the empire is chosen, rules version 18).**
  Lior 2026-12-19: Loyal Satrap "should be played in reaction to someone
  actually starting an empire (after the choice)", and the same for similar
  cards. Friendly Natives and Loyal Satrap already were (AMBIG-25); the one
  left was Shooting Star (c37, "Play when a player starts an empire. Pick a
  card. If its value > the empire's leader number, the empire doesn't
  start"), whose test needs the empire's leader number. From version 18
  (`GameData.starAfterChoice`):
  - Shooting Star is no longer asked at the start of a Start empire. Once
    the card is chosen (START_EMPIRE), and before the empire is set up, a
    window 'startPicked' opens for every player holding it; the choice
    (card, colours, start areas, start-with artefact) waits on the step.
  - When it closes the empire starts as chosen, Shooting Star's pick first:
    above the leader number, the card is discarded and the action ends.
    Then the 'startChosen' window (Friendly Natives, Loyal Satrap) as in
    version 16. If the card can no longer start as chosen when the window
    closes, the player chooses again.
  - Near Enough, Brilliant Birth and Prodigy were already played once the
    empire exists (in its set-up); Time Ripple stays before the choice,
    since it changes which cards can start.
  - A room started earlier can take on both timings (versions 16 and 18)
    from a given turn with the `startChoiceFromTurn` game option (no room
    button; set by hand, like Lior's Restless Wilds). It counts from a turn
    so the turns already played replay as they were.
- **AMBIG-31 (the Black Sea and the Eastern Mediterranean, rules version 19).**
  The map digitised no border between the Black Sea and the Eastern
  Mediterranean. Lior 2026-12-20, from the printed map: the two seas are
  connected. Unlike AMBIG-28 this is a new neighbour, not a way that was
  closed, and a neighbour counts for more than moves (a hurricane's reach,
  reinforcements, aircraft range), so an old log could replay differently.
  From version 19 setup adds the border to a new game's copy of the map
  (`LATE_BORDERS`, engine/map.ts); the built-in map data stays as it was. A
  room started earlier can take it on with the `lateBorders` game option (no
  room button; set by hand, like Lior's Restless Wilds).
- **AMBIG-32 (kingdom units are limited, rules version 20).** Option 10
  places kingdom units when an empire is discarded (09.003) or leaves an area
  over unpaid upkeep (04.018), and the engine placed them without limit.
  Lior 2026-12-20: there should be a limit. As with the empires' own pools
  (03.007), the counters in the box are the limit: the black kingdom
  counters of countersheet 8 in the CE counter manifest, per line
  (`KINGDOM_MIX`, data/units.ts: 16 spear/rifle, 12 sword/motorised, 8
  archer/cannon, 8 ballista/artillery, 8 chariot/knight, 7 light horse/tank,
  7 horse archer/horse artillery; galleys, ships of the line and aircraft
  never become kingdom units). A unit whose line has run
  out isn't replaced; there is no kingdom elephant, nuke or Star Wars
  counter, so those aren't either. An area left by unpaid troops becomes a
  kingdom only if at least one counter can be placed there; otherwise it is
  treated as with Option 10 off. A destroyed or converted kingdom unit goes
  back to the box. A room started earlier can take it on with the
  `kingdomPool` game option, or from a given turn with `kingdomPoolFromTurn`:
  at the start of that turn, kingdom units over their line's counters are
  removed at random, and an area left with none is no longer a kingdom's
  (Lior's game, 20 Dec 2026; no room button, set by hand).
- **AMBIG-33 (a discarded empire's forts go, rules version 21).** Discard
  empire (09.002) removes the empire's non-city markers, and a fort is one.
  Versions 1-20 kept the fort in an area whose units became kingdom units
  (Option 10, 09.003), so a free start fort could outlive its empire as a
  kingdom's (the Qin's in Shensi, Lior's game). Lior 2026-12-20 agreed it
  should go: from version 21 (`GameData.discardForts`) every fort in an area
  the discarded empire held leaves the map, kingdom or not. Temples still stay
  (AMBIG-29). A room started earlier can take it on with the `discardForts`
  game option (no room button; set by hand).
- **AMBIG-34 (Crack Trader once the partner is chosen, rules version 22).**
  Crack Trader (c98) says "play at the start of a trade. The winner (if any)
  doubles its progress this trade". From version 12 the engine offered it
  with the other trade cards, at the start of the Trade action, before the
  trader chose whom to trade with, so a neighbour was asked before knowing
  whether they would be the partner, and nobody was asked again. Lior
  2026-12-20: it should be offered at the right time. Read as: the trade
  starts once the partner is chosen. From version 22 a window ('tradeBegun')
  opens after TRADE_WITH and before any card is put up, for the trader's
  owner and the owners of empires in its Range who hold it; it is no longer
  playable at the start of the action. It counts for that one trade, so a
  second trade (Venetians, Minoans) isn't doubled too. The other trade cards
  keep their timing (Sweet Deal changes the Range, so it has to come before
  the choice). A room started earlier can take it on from a given turn with
  `crackTraderFromTurn` (Lior's game, 20 Dec 2026; no room button, set by
  hand).
- **AMBIG-35 (a lone last unit commits itself, rules version 23).** 06.034
  has each side commit at least one unit in secret. When a side has only one
  unit left to commit, that is no choice, but the engine still asked for it.
  Lior 2026-12-21: commit it automatically. From version 23 a side whose only
  uncommitted unit is the one it must commit commits it as soon as it may
  (when the commit step opens, or once the side that commits first has), and
  the log says so. It is still asked when it has another choice to make: a
  Tactician in the area, a lone nuke Star Wars could destroy (06.045), a
  Pirate State prize, Kamikaze, Sun of Austerlitz or Reinforcements, or a
  marine at sea (06.049). A room started earlier can take it on from a given
  turn with `loneCommitFromTurn` (no room button, set by hand).
- **AMBIG-36 (nothing left over, rules version 24).** Three fixes agreed by
  Lior 2026-12-22 (`GameData.tidyEnds`), each about what an ending leaves
  behind:
  - *Nuke (06.045).* It destroys everything before the round's cards are
    compared. Both cards picked for the round (06.033) now go to the discard
    pile; before, they stayed out of the deck for the rest of the game.
  - *Great Temple (11.014).* An area is its religion's holy site while the
    marker is there. Before, it stayed one after the marker was lost (its
    area left empty, its empire discarded, its age over).
  - *A player who concedes with two or more others still playing.* The rules
    don't cover it. Their empires are discarded (09.002) and the game goes on:
    their own action is broken off and the next player takes the go; a trade
    not yet decided is called off and the trader chooses again (a decided one
    is completed, without gifts); a conflict against them is over without a
    battle and the other side holds the area; they drop out of a bid, a vote
    or a draft; the First player's marker passes to the next seat. Their hand
    stays out of the game. Before, the game could stop for good (left before
    bidding) or end for everyone (left while asked something outside an
    action).

  A room started earlier can take this on from a given turn with
  `tidyEndsFromTurn` (no room button, set by hand).
- **AMBIG-37 (battle cards in a quick conflict, Infiltration's offer, rules
  version 25).** Two fixes agreed by Lior 2026-12-22 (`GameData.exactCards`):
  - *Quick conflict (Option 13, 06.048).* Its one round counts as a round for
    the cards that name one. Totaler Krieg: won or lost by 1 is a tie; won by
    2, the winner loses one more committed unit (the weakest) after the
    option's own losses, if it has one left. Kamikaze: every committed
    kamikaze is lost, also after a win or a tie. Treason!: the winner adds one
    unit of a type the loser lost in the battle, its reserves' losses
    included, also after winning by three times. If the cards take the
    winner's last unit, the loser doesn't retreat: it holds the area with what
    it has left. Before, these cards changed at most the totals.
  - *Infiltration (c104).* "If the event on its card could be played now": an
    empire's event is offered only when it could be played from the hand at
    this moment. Before, a Crack Trader was offered at the start of a Trade
    (it is played once the partner is chosen, AMBIG-34) and then refused.

  A room started earlier can take this on from a given turn with
  `exactCardsFromTurn` (no room button, set by hand).
- **AMBIG-38 (the Pillars of Hercules and the Western Mediterranean, rules
  version 26).** The map digitised no border between them either. Lior
  2026-12-22: they are adjacent, through the strait between Andalucia and
  Mauretania. A new neighbour like AMBIG-31's, so again only a new game's copy
  of the map has it, from version 26 (`LATE_BORDERS`, engine/map.ts). A room
  started earlier can take it on from a given turn with
  `westMedBorderFromTurn` (no room button, set by hand).
- **AMBIG-39 (the conflict disorder bonus, rules version 27).** For each
  conflict disorder marker of its opponent a side adds the best modified front
  and the best modified support value of the units it commits this round, which
  may come from two units (the rulebook's France against Russia battle).
  - *Halved front values.* "Halve your units' front value this round" (only
    infantry and missiles against only aircraft and cavalry) covers this bonus
    too, rounded as usual (Lior 2026-12-23, `GameData.halvedDisorder`): two
    rifles of 6-3 add 3 + 3, not 6 + 3. Before, the bonus kept the full front.
  - *One unit committed.* It gives both its values, as the rule is worded. The
    example gives a lone Lt. horse +2 where that makes 3; Lior 2026-12-23 kept
    it as it was.

  A room started earlier can take the halving on from a given turn with
  `halvedDisorderFromTurn` (no room button, set by hand).
- **AMBIG-40 (the trader's own trade cards, rules version 28).** The cards
  played at the start of a Trade (Sweet Deal, Gazumped!, Blind Alley…) are
  offered to the trader on the screen where they choose the partner, not in a
  question of their own before it (Lior 2026-12-23,
  `GameData.tradeCardsAtPartner`). The other players involved are still asked
  first. Crack Trader keeps its moment, once the partner is chosen (AMBIG-34);
  Gazumped! and four others follow it from version 62 (AMBIG-220).
- **AMBIG-41 (General AI, Internet and Social Media, rules version 29).** With
  option 16, as the CE living rules print them (`GameData.lastArtefacts`):
  - *General AI*: only on an empire more advanced than every other, with Mars
    landing. The game ends at once and the empire's owner wins, whatever the
    glory; glory decides the other places.
  - *Internet*: not while Social Media is on the map. The empire's owner picks
    a card from the deck for each player ahead of them in glory (two each with
    4 or fewer players, counted before the first pick), gains the cards' values
    as glory, and the game ends at once.
  - *Social Media*: does nothing but keep the Internet out.
  - "Game over" is taken at its word: the turn isn't finished and there is no
    last Harvest. The Moon landing's 7 glory for ending the game is paid for
    either artefact when its empire has it.
- **AMBIG-42 (Heresy on a card of 0, rules version 30).** With no levels to
  lose there is nothing to propose or vote on: the vote passes at once (Lior
  2026-12-23, `GameData.zeroHeresyPasses`). The action is still spent on it,
  and the heresy ends as after any passed vote. Before, the active player had
  to propose nothing and then vote for it.
- **AMBIG-43 (holy sites without a temple, rules version 31).** With option 12
  an undisordered holy site pays its +1 (11.014, p.13) whether or not the
  empire has a temple of that religion (Lior 2026-12-23,
  `GameData.sitesWithoutTemple`). Before, an empire whose religious value was
  0 (no undisordered temple area with an income) got nothing for its sites.
  Temple glory and the card's religion icon still need a value above 0.
- **AMBIG-44 (your own cards while planning, rules version 32).** In a hotseat
  room a player isn't asked "Play a card?" before their own Production,
  Manoeuvre or Destiny: they play the card while planning the action (Lior
  2026-12-24, `GameData.cardsInPlan`). The other players involved are still
  asked first, as for a Trade (AMBIG-40).
  - *Manoeuvre*: every card of the start of a Manoeuvre, until the first unit
    has moved or disorder is removed. Cards sent with the moves (`MOVES`
    `events`) are played before them. One another player could answer is
    played on its own. Later movements of the same action (Strategist, World
    war) and the free Manoeuvres after set-up take none.
  - *Production*: Ride to Glory, Glory Now! and Secret Mobilisation, before
    anything is built. The income is already in by then, so glory from the
    income itself (Environmental sustainability) isn't doubled, and Drought
    and Something's Fishy can't be played on your own Production.
  - *Destiny*: Kismet, before drawing. Corrupt Administration can't be played
    on your own Destiny.
- **AMBIG-45 (artefacts that are over, rules version 36).** With option 16
  (`GameData.spentArtefacts`, Lior 2026-12-24) a marker leaves the map when
  its artefact is over; before, it stayed and still counted as an artefact:
  - *Peace treaty* (p.22): when the treaty ends, because either empire leaves
    its age or loses its treaty area.
  - *Great Temple* (p.21): when fewer than two empires have its religion,
    dominant or not, as when it is played.

  Markers left over from before go when a running game takes this on.
- **AMBIG-46 (a Peace treaty's second marker, rules version 37).** With option
  16 a treaty is played as printed (p.22, Lior 2026-12-24,
  `GameData.printedTreaty`): the second empire is another player's than the
  first one's, within the first empire's Range, and gets a marker of its own.
  Before, any other empire could sign and only the first got a marker.
  - The second marker is an artefact arriving on that empire like any other:
    +1 glory, an Artist in Range is paid (08.016), it needs an area without
    an artefact or with an Artist (08.019), and it counts for the artefacts
    glory category.
  - The treaty lasts while both markers are on the map: an event that destroys
    one ends it, and the other goes too.
  - A treaty in force when a running game takes this on gets its second marker,
    without the glory; one whose first marker was destroyed ends.
- **AMBIG-47 (two unit counters, rules version 37).** The CE counter manifest
  (3 March 2026) gives every colour the unit counts of Pink/Red. The game had
  Pink (light red) at 5 Spear/Rifle counters and light Brown at 2 Light
  horse/Tank; they now have 6 and 3 (Lior 2026-12-24,
  `GameData.manifestUnits`).
- **AMBIG-48 (the edges of the map, rules version 38).** Areas join round the
  edge only where the printed map has a blue arrow, all in the north and west:
  Mendocino, Clarion and Galapagos with the seas along the top edge, as
  digitised. The southern seas have none, so nothing crosses from the Tasman
  Sea or the Great Southern Ocean to South America (Lior 2026-12-24: "Follow
  the map"); the grid map shows a barrier line there. The printed map does show
  borders the digitising missed, which a new game has from version 38
  (`LATE_BORDERS`) and a running one when it moves to these rules: Tasman
  Sea-Great Australian Bight, -Murray, -Tasmania and -New Zealand, and New
  Zealand-Pacific Islands.
- **AMBIG-49 (an Artist's artefact glory, rules version 39).** Each Artist
  "increases its empire's artefact glory category by 1" (p.12, 11.009): the
  number on the icon, not the count of artefacts, as the rulebook's example
  shows (the Huns, whose card has no artefacts icon, score 1 with one Artist
  and the most artefacts; the Qin, with a 2, score 3). An empire without the
  icon gets one of 1 (`GameData.artistCategory`). It still needs more than 0
  artefacts, red ones subtracted, to score. No maximum is printed, so a 3 can
  become a 4, which pays 4, 3, 2 and 1. A Golden Age (c161) is an Artist here
  too. Before, an Artist added 1 to the count.
- **AMBIG-50 (cards for the empire moving, rules version 40).** In a hotseat
  room no other player is asked "Play a card?" before a Manoeuvre because of a
  card that could only help the empire moving: Shortcut, Forced March, Mass
  Migration, Breakthrough!, Blitzkrieg, Veni! Vidi! Vici!, Ships in the Night
  and Conservator, or Infiltration for one of them (Lior 2026-12-25,
  `GameData.moverCardsInPlan`). Its own player plays them while planning the
  moves (AMBIG-44). Cards against the mover (Lost!, God will protect,
  Guerillas), Stolen March, La Belle Alliance and the cards for any time still
  ask first, as they change what the plan can do. A player asked for one of
  those may play a helpful card in the same question.
- **AMBIG-51 (canals and the land between, rules version 41).** Ships can't
  go from one sea of the Suez or Panama canal to the other until its Great
  Canal is built (06.013, p.20). The land between borders both seas, so a ship
  could sail into Egypt from the Mediterranean and out into the Red Sea, in
  one move, in two, or a turn later. Lior 2026-12-25: forbidden until the
  artefact is built, at every canal. A ship in such an area now stays on the
  coast it came from (`GameData.shipsKeepCoast`, `Unit.coast`,
  engine/coasts.ts): it leaves by sea, hugs the coast (AMBIG-27), retreats and
  reinforces only on that side. A ship built there picks its side with its
  first move. One already there when a running game takes on these rules lies on
  the coast its last move brought it to (Lior, same day; rules version 42,
  `settleCoasts`). The Contents map draws such a ship off its coast,
  for its own player only.
  The land beside the canal is closed the same way (Mexico and Yucatan, the
  rulebook's example), also once Panama is open: ships go by the canal. The
  Kiel canal stays open water (AMBIG-28). With option 16 off canals open at age
  5, as before.
- **AMBIG-52 (the Cape Basin, rules version 43).** On the printed map the line
  between the West African Coast and the Cape Basin meets the coast in
  Namibia, north of The Cape. The digitising gave the sea south of that line
  to the West African Coast and Tristan de Cunha. From version 43 (Lior
  2026-12-25; a running game when it moves to these rules) the Cape Basin
  borders the West African Coast, Tristan de Cunha and Namibia
  (`LATE_BORDERS`), and The Cape no longer borders the first two
  (`FALSE_BORDERS`): of the seas it touches only the Cape Basin and the
  Mozambique Channel. Tristan de Cunha then touches no land, so it no longer
  counts as in Africa (11.012).
- **AMBIG-53 (gaining Christianity, rules version 44).** Playing Christianity
  "disorders its capital" (Players' guide, Christianity). Lior 2026-12-25: the
  capital is disordered whenever an empire gains it, no matter which way: by
  the card, by adopting it (Iran's adoption after its set-up included) or by a
  Religious leader starting it (`GameData.christianityUnrest`). The Crusaders
  (c146) start with it before they have a capital, so nothing is disordered.
  Pantheism, Just rule and Confucianism may spare the capital as from any
  disorder, and a Socialist empire takes no religious penalty (13.015). Part
  of option 16, like the religion's other effects.
- **AMBIG-54 (set-up battles, rules version 45).** The river and invasion
  bonuses are for an attacker who crosses or lands. A new empire's units start
  in the area they fight for (03.015), so its set-up battles give the defender
  neither (`GameData.noStartInvasion`). Until version 44 the
  engine still counted the crossings and landings of the last Manoeuvre there,
  whoever made it.
- **AMBIG-55 (artefacts as printed, rules version 46).** Every artefact was
  checked against the 13 May 2026 living rules, and what was missing or
  different was made to match (`GameData.printedArtefacts`, option 16; Lior
  2026-12-26). What an artefact asks of a player outside its own action is in
  `GameData.choices`, answered with ANSWER_ARTEFACT
  (`engine/artefactChoices.ts`). Where the print leaves room:
  - *Climate.* While the climate clock is on its track any empire may choose to
    halve its income at each of its Productions (Lior). The holder of
    Environmental sustainability always does. Two halved in a row move the
    clock back up; an Autocracy's own halving doesn't count.
  - *Wonders.* The five +1 categories (11.020) raise a 3 to 4 (Lior).
  - *Just rule, the landings, the United Nations* stay on the empire's card,
    and *Machu Pichu* helps only its owner's units (Lior).
  - *Great Canal.* It is played only on one of the two areas its canal runs
    between (Egypt or Palestine; Central America or Llanos; Denmark or
    Schleswig), and is open only while its marker is on the map. Its owner sets
    a standing price for other players' empires, or closes it (SET_CANAL, any
    time); a price is paid once an action, by moving through, and not by
    retreating, which takes a free or paid canal. A new owner starts with it
    free. The border along the canal counts as a river in conflicts.
  - *Irrigation* waters every land area along its river. Which borders are one
    river is read off the printed map (`data/rivers.ts`): the Rhine and the
    Danube, drawn as one line, are one.
  - *Confucianism.* The conqueror adopts it at once, whatever its Range or
    disorder, or has the area disordered; one with no room for another
    religion gives one up, with the unrest of discarding it unless its player
    plays that religion's artefact card (Lior, from rules version 48; before,
    without unrest). One that can't have it (its age,
    Confucian already) has the area disordered.
  - *Buddhism.* Each Buddhist empire that lost land in a Manoeuvre may disorder
    one area of the empire that took it, when the action ends.
  - *Christianity.* The penance for a lost fertile area falls on the capital,
    else on a city, else on any area, of its player's choice; one for each
    area lost.
  - *United Nations.* The censure is asked for once in each action of another
    player: when movement ends with units in another empire's area, before any
    battle, or when New Dynasty, Shooting Star, Uprising or Urban Riots is
    played. Units sent back go to the last area of their empire they left.
  - *Universal suffrage* works only for an empire with Renaissance and
    Capitalism, Democracy or Socialism.
  - Penalties of a religion hold under Religious strife (Islam's and
    Hinduism's −1 too); its powers don't.
  A running game that takes on these rules isn't given what its artefacts would
  have brought as they arrived.
- **AMBIG-56 (the lower Don, rules version 47).** On the printed map the Don
  runs on between the Don Basin and the Caucasus to the Black Sea, partly
  behind the word "EUROPE", and a short red line between the Don and the Volga
  joins Mordovia to the Caucasus. The digitising had the first as plain land
  and missed the second. From version 47 (Lior 2026-12-26; a running game when
  it moves to these rules) the Don Basin–Caucasus border is a river
  (`LATE_RIVERS`), of the same river as Mordovia–Don Basin for Irrigation, and
  Mordovia borders the Caucasus by land, with no river (`LATE_BORDERS`).
- **AMBIG-57 (the Ural and the Mekong, rules version 49).** Compared with the
  printed map (Lior 2026-12-26), two more rivers stopped short in the
  digitising. The Ural runs from the Caspian Sea beside Kalmyk and Trans-Oxiana
  up to West Siberia, along the purple edge of Europe, so Bashkir–Kalmyk and
  Bashkir–Trans-Oxiana are river borders too. The Mekong runs on between Tong
  King and Burma up to Yunnan. An area that a river only touches with its end
  (West Siberia, Yunnan, Peru at the Amazon …) is not a River area: Irrigation
  neither goes on it nor waters it (Lior). Every other border's river was
  compared with the print and agrees. A running game gets the new rivers when it
  moves to these rules (`LATE_RIVERS`).
- **AMBIG-58 (Cis-Alpine and Illyria, rules version 50).** On the printed map a
  short red line at the head of the Adriatic parts Cis-Alpine from Illyria, so
  the Alps don't reach the sea there. The digitising missed that border; from
  version 50 the two are neighbours by land (`LATE_BORDERS`; Lior 2026-12-26), in
  a running game when it moves to these rules.
- **AMBIG-59 (the last wrong borders, rules version 51).** Every border of the CE
  map was compared with the printed one (Lior 2026-12-26). From version 51, and in
  a running game when it moves to these rules, these follow it (`LATE_BORDERS`,
  `FALSE_BORDERS`, `LATE_ARROWS`):
  - The line from Ireland to north-west Wales puts the Irish Sea in The Faeroes:
    England and Wales border The Faeroes, and Scotland not the Bay of Biscay.
  - The line from Norway to Denmark puts the Skagerrak in the Baltic Sea: Norway
    borders it, and Sweden not the North Sea.
  - The Don Basin has a coast on the Sea of Azov, so it borders the Black Sea.
  - The water south of the Aleutians is Bering Sea (its arrow "To Mendocino &
    North Pacific" is there), which so borders the Gulf of Alaska.
  - The Sea of Japan borders the Japanese Coast (the line from Hokaido to Mt.
    Fuji) and Shikoku & Kyushu.
  - The Java Sea borders the Bay of Bengal and the North West Cape: the sea lines
    run behind the crossing arrows of Srivijaya.
- **AMBIG-60 (what the Great Shipyard's ships count toward, every rules
  version).** Any number of ships may be built in the Shipyard's area, but they
  still used up that area's limit for other units, so a unit could be built
  before the ships and not after them. They no longer do (`placedToLimit`). No
  version bump: it only allows builds that were refused.
- **AMBIG-61 (half the total cost, rules version 52).** World war and a
  Democracy that lost an area halve "the total cost" of a Production's units,
  and Modifiers say that the total is halved and rounded, not each value. The
  engine halved and rounded each unit's price, so two Fighters cost 8 instead
  of 7. From version 52 one more unit costs what it adds to the halved total
  (`GameData.halvedTotals`, `fullCost` on the build step).
  - The Solomons border the Coral Sea, along the line from Papua to the Solomons;
    the Bismarck Archipelago lies north of it and doesn't border the Coral Sea.
  - The Roaring Forties border the Great Southern Ocean, beside the Glory Track.
  - The arrow from Alaska to the Aleutians crosses only the Bering Sea, those of
    the Bismarck Archipelago only The Solomons.

  Where Denmark, Schleswig and the Low Countries meet can't be read: the Kiel
  Canal's label covers it.
- **AMBIG-60 (what the Great Shipyard's ships count toward, every rules
  version).** Any number of ships may be built in the Shipyard's area, but they
  still used up that area's limit for other units, so a unit could be built
  before the ships and not after them. They no longer do (`placedToLimit`). No
  version bump: it only allows builds that were refused.
- **AMBIG-61 (half the total cost, rules version 52).** World war and a
  Democracy that lost an area halve "the total cost" of a Production's units,
  and Modifiers say that the total is halved and rounded, not each value. The
  engine halved and rounded each unit's price, so two Fighters cost 8 instead
  of 7. From version 52 one more unit costs what it adds to the halved total
  (`GameData.halvedTotals`, `fullCost` on the build step).
- **AMBIG-62 (religions and governments as printed, rules version 53).** Their
  effect tests (`effects/faiths/`) found three things missing
  (`GameData.printedFaiths`): the Shogunate, Khmers, Srivijayans, Nigeria and
  Khazars have two religious glory categories and so room for two religions; a
  Socialist empire that can't pay its units gains 1 money for each it leaves
  unpaid, which may pay for others; and after a kingdom resisted conversion
  the Christians were asked once more about a power they had used.
- **AMBIG-63 (battles as printed, rules version 54).** The effect tests of
  combat (`effects/combat/`) compared battles with the living rules and with the
  charts printed on the map (`GameData.printedCombat`). What changed:
  - The cost chart lists Elephants under cavalry, and Nukes and Star Wars under
    aircraft. In battle they now are: −1 in rough land, foot units' front
    halved against them, pursuit.
  - Some units over a river and some over a crossing arrow give the defender +2
    (Terrain Effects Chart, note 6), also when removing disorder. Without option
    16 the canals are rivers while any empire is in ages 5-7 (note 7).
  - Any unit that enters land from the sea invades, a ship or an aircraft alone
    too ("Invade: Enter a Land area directly from an adjacent sea"), not only
    units landed from ships.
  - A Nuke that is shot down, or destroyed by its owner, is a lost unit; each
    Nuke committed costs 7 glory, whichever goes off; a third empire's units in
    the area are spared ("all units in the area from both sides"). After its
    owner destroys it, that side commits its other units in the same round.
  - Both sides losing an Elephant in a tie both retreat, without pursuit, and
    the area is vacant.
  - Units retreat only where they could go in a movement: not into an ocean
    without Rutters (option 16), nor over a crossing arrow the enemy's ships
    block. Leaders leave with those who can, before the others are lost.
  - Kingdom units are of the active empire's age for the land too, and pursue.
  - In a pursuit the forest is fertile land when the empire that retreats is of
    age 6 or 7. The rules don't say whose age counts; terrain modifiers "are
    based on the age of the defender", here the one that is chased.
  - A quick conflict's loser loses the Tactician it committed, and with Pursuit
    the losses to the reserves and to the pursuers are added up first.
  - Half a treasury is rounded up at .5 like every half. A capital left
    empty by a battle costs its empire its money, to nobody's gain, whether both
    armies were destroyed or both had to retreat (a tie that kills an Elephant on
    each side): its empire "loses its capital in a conflict" either way, as it
    does when it retreats and the enemy takes it. An empire without a capital that loses a battle and a leader in it
    loses its treasury, half to the winner. A leader left in the area without
    units is lost, and counts as that leader.
  - A Barbarian empire is asked whether it destroys a city it takes; it keeps
    it, reduced, unless it says so.
  - Marines (option 14): a ship can't be committed without the land units aboard.

  Not changed: with two other empires in the area the one that holds it is
  fought first (the rules only say in any order by area); a forced retreat picks
  the first area open to each unit (AMBIG-6); and Elephants have one strength
  (the data gap in `data/units.ts`).
- **AMBIG-80 (event cards as printed, rules version 55).** Their effect tests
  (`effects/events/`) found these differences from the cards and the rulebook
  (`GameData.printedEvents`):
  - *Who may answer an event.* A card that names it (Earthquake: "Cancel a
    Gold, Silver or Copper mine") may also be played by an owner of an empire
    within Range of the acting one, even if the event is played on somebody
    else; before, a player's card on their own empire could be cancelled by
    nobody. Bad Augury stays with the players involved (AMBIG-21). Lior,
    2026-12-26. An event on the whole table (one with no target at the start
    of a turn, in Free progress or at Harvest; Slept in and Time Wrinkle,
    played on a kind of marker; Ride to Glory) involves every player. Side Kick
    and Partner in Crime involve the owner of the second empire too.
  - *Leaders.* An event that counts an empire's leaders counts an Administrator
    as two (Leader Types); Defector!, which moves one leader, doesn't. A city
    in a Builder's area is never reduced by an event.
  - *Efficient Mines* may be played on a Gold, Silver or Copper Mine as it is
    played, by anybody involved and by its own player: outside Civilise the
    mine pays double; in Civilise, where it is doubled already, three times.
  - *Bumper Harvest* and *Colonial Taxes* are about land: income from sea areas
    isn't doubled, nor taken.
  - *Where areas tie* for Barracks Revolt or Colonial Taxes the player the card
    leaves the pick to chooses.
  - *Flood* follows one river; where the area lies on two, its player chooses.
  - *Uprising* disorders land areas only.
  - *What, this knife?* is against two leaders: the second try isn't on the one
    that got away.
  - *Mercenaries* on an empire being started count its Range from its start
    areas, as it has no area of its own yet.
  - *Reserves Forward!* may be played when a side has just lost its last
    committed units: they are put back in time to go on.
  - *Cataphracts* raises elephants too: the cost chart lists them as cavalry.
  - *Golden Age* is a Builder in Civilise too. Its marker goes for good when the
    empire loses the area, unless Conservator keeps it for the liberator.
- **AMBIG-100 (empire specials and leaders as printed, rules version 56).**
  Their effect tests (`effects/specials/`, `effects/leaders/`) found these
  rules missing or different (`GameData.printedSpecials`):
  - The capital of Teotihuacán (c57) and the Babylonians (c107) may be one city
    level above what the age allows (5 in age 2), not only what a Builder allows.
  - The Galleys of the Vikings, Polynesians and Tongans enter oceans by their
    own special, without Rutters.
  - The card of the empire being started is out of the hand, so it isn't
    offered as an event.
  - Where an empire has several free Manoeuvres after set-up, a Strategist
    moves again after each, and units that landed may move in the next.
  - The Romans' elite marker (c12) also comes for land liberated in the free
    Manoeuvre and in the Strategist's second move.
  - The Free State draws again after a "no leader", up to its Leader number.
    In every version its draw could stop the game with an error, which is fixed.
  - Two leaders of one type in one area bring what one brings: glory for
    placing an artefact, an Artist's raised category, a Religious leader's
    doubled area, a Builder's work. Administrators still count for the Trade
    number and the Elephants each on their own.
  - Alexander (c15) may build his city in an area next to his.
  - An Explorer's extra movement point is for units he is with for the whole
    pass.
  - The second temple of a Civilise goes where the empire has a Religious
    leader, whichever temple is built first. The engine let any two be built,
    or refused the second in the leader's own area.
  - Lincoln (c50) is an Administrator and a Strategist, Whitlam (c78) a
    Builder, Zelensky (c91) an Administrator and a Tactician (Lior, 2026-12-26).
    The module has no counter for them, so they had no type before.
- **AMBIG-120 (glory and the Harvest as printed, rules version 57).** Their
  effect tests (`effects/glory/`) found these differences from the rulebook
  (`GameData.printedGlory`):
  - *Religion* counts land, sea and ocean areas (p.13), not land only.
  - *Holy sites* pay every religious empire, also one whose card has no
    religion icon, without option 12 too (the rulebook's Christian Rome with
    Palestine).
  - *Elephants* are cavalry, as the cost chart on the map lists them, and count
    for that category. They counted as Land units already.
  - *Ties between a player's own empires* are the player's choice (11.005). The
    game chooses for them: the empire whose card pays most for the category goes
    first, which never brings less glory.
  - *Bought glory* is included when glory cards act (p.13): Glorious Glory!, La
    Gloire pour moi!, Glory? and Glory? Humbug! work on it; Ride to Glory, which
    doubles categories, doesn't. Glory? halves each player's total once, rounded.
  - *The secret victory* ends the game when more glory is earned than there are
    markers left, not when the last one is taken.
  - *Disorder:* "Disordered areas provide no income or glory" (glossary) is
    about the area, its city, artefacts, holy site and temple. Units there count
    for ships, cavalry and land units, and leaders there raise artefacts and
    religion and break ties (Lior 2026-12-26), as before. A Religious leader in a
    disordered city adds 1 but no longer the city's value, as that city doesn't
    count.

  Kept as they were: a disordered homeland counts for every category, and
  Hinduism's 1 glory doesn't look at bought glory.
- **AMBIG-140 (movement as printed, rules version 58).** The effect tests of
  movement (`effects/movement/`) compared movement with the living rules, the
  cost chart and the printed map (`GameData.printedMovement`). What changed:
  - Ships and what they carry (06.010): both start the action in the same area
    and go together, so a unit that walked to the harbour, or a ship that has
    already sailed, is too late. A unit at sea goes ashore only with its ship. A
    ship also carries an aircraft, which counts as its load, when the aircraft
    couldn't fly there by itself. Land units and Nukes left at sea without their
    ship or a base are lost, Elephants too.
  - A leader goes with one unit for its whole move (06.008). It can't change
    to another halfway, and an Explorer's or a Strategist's extra movement is only
    for the units it was with from the start.
  - Passing other empires (06.017-06.019): on land the units that *stay* must be
    twice as many as those of *each* empire there, and units that stopped there
    first are no exception. At sea ships and aircraft count, for a Fighter only
    aircraft. An empire that slips past a stronger fleet may end the action in no
    area of its owner's, with any unit.
  - Nukes and Star Wars pass everybody and every crossing arrow. Nukes and
    Fighters need no Rutters. Star Wars keep treaties and other bans on entering
    an area, and reduce a vacant city.
  - Aircraft hold no area, so an area with only aircraft may be left empty.
  - Ships don't cross land between two seas no canal joins (AMBIG-51 did this
    for Suez and Panama only): Finland, Karelia, Lapland, Quebec, the Caucasus
    and Georgia.
  - Without option 16 whoever holds land beside a canal may close it to other
    players' ships. It is open until they say so (`SET_CANAL`).
  - Four crossing arrows had no sea in the data and could never be used:
    Denmark-Sweden crosses the Baltic Sea, Formosa-Fukien the East and South
    China Seas, Labrador-Newfoundland Baffin Bay (read off the printed map).
    New England-Ontario crosses a lake, so no ship ever blocks it.

  Not changed: a Galley with no coast of its own beside it is lost at the end of
  the action, not on the way (Lior, 26 Dec 2026), though it may sail through.
- **AMBIG-160 (disorder as printed, rules version 59).** The effect tests of
  disorder (`effects/disorder/`) found two things to change
  (`GameData.printedDisorder`). Removing disorder in a Manoeuvre costs a unit
  (06.031), and that could be the last one on the ground, leaving land to
  aircraft alone, which a Manoeuvre may not do (06.021): now an aircraft goes
  instead. And with Deus Vult! an empire that takes an area with a temple may
  destroy it (06.065), in a battle or vacant (choice kind `temple`): the area
  falls into disorder, and so do its areas next to it with a temple of that
  religion. In every version the player may pick the unit that is lost
  (`REMOVE_DISORDER.unitId`); without a pick it is the weakest. What stays as
  it was:
  - The extra movement of a Strategist counts as a new Manoeuvre for disorder
    too (Lior 2026-12-26, as in AMBIG-26): land taken in the first movement can
    be put in order in it, and what landed or crossed before no longer counts.
    The second movement of a World war is treated the same way.
  - The price in Civilise (08.039) is what the area itself pays: its land,
    grain, oil, city and temple, with the Industrial Revolution. An Autocracy's
    halving, a Populist and what a card's special pays "during Production"
    don't change it.
- **AMBIG-180 (Production and Trade as printed, rules version 60).** Their effect
  tests (`effects/production/`) and a comparison of every land area with the
  printed map found these differences (`GameData.printedProduction`, and
  `LATE_TERRAIN` in `engine/map.ts`, laid over a new game's map like the late
  borders; a running game gets both when it moves to these rules):
  - Terrain: the Low Countries, Cyprus and the Kurile Islands are forest, Cambodia
    is fertile, Mindanao mountain. The Maldives are too small on the printed map
    to tell, and stay jungle. Grain and oil were right.
  - "Either trading empire may now gift money" comes after the trade has paid, so a
    gift may use what the trade pays. A gift chosen before the other side has
    settled changes hands once both have.
  - Elephants are cavalry and Nukes and Star Wars aircraft on the unit chart: an
    empire that can't build cavalry can't build Elephants, and what makes cavalry
    or aircraft cheaper or dearer (Autocracy, Revolution, a card's special) does so
    for them.
  - An empire at level 10 or higher that progresses in a trade with an empire
    controlling an elephant area gains an Elephant in its own Unit pool
    (`Empire.elephants`). The rulebook says "may"; the game always takes it.
  - Elephants stay gone once any empire has been in age 7.
  - A Populist doubles "every area", also one at sea.
  - A capital whose units all go unpaid and become a neutral kingdom's (option 10)
    is no longer a capital.

  Not in the game: tracing Range through another empire's area with its permission
  (and paying for it), and the elephants of each area with their own strengths,
  which can be taken from another empire's Unit pool.
- **AMBIG-200 (empires start as printed, rules version 61).** The effect tests
  of starting and ending empires (`effects/starting/`) compared every card's
  start and the general rules with the game (`GameData.printedStarts`). What
  changed:
  - A set-up number a card gives for an age is used in that age: the Egyptians'
    +1 in age 1, the Ottomans' −3 in age 6, the Australians' by the game's age.
  - "−2 or Goths": the player may start level with that empire instead, whether
    that is better or worse (rulebook example: the Byzantines).
  - Start areas joined by "or" are a choice of one of them (Lior, 26 Dec 2026).
    "And/or" and "and" (the Celts) stay all of them.
  - Areas of another empire a card names: the French and Germans start in
    Burgundy or Black Forest, or instead in all the Franks' areas in and next to
    Normandy or Germany; the Byzantines also in every coastal area by the Eastern
    Mediterranean the Hellenes, Macedonians and Romans hold; the Soviet Union
    also in all Russian areas in disorder; the Abbasid and Ostrogoths also in one
    adjacent area, which they must take if there is one and do without if not.
  - The Byzantines take half the money of each of the three empires, .5 rounded
    up; the Soviet Union all the Russians'.
  - Alaric isn't the Goths' while the Visigoths are on the map. Orpheus,
    Spartacus and Theodoric may lead their empires at the start.
  - Units that come over keep their types. One whose type the new counter set has
    no counter left for isn't replaced ("if available"): it stays its empire's
    and is fought like any other.
  - After battles in its start areas an empire may still pay for forts, once its
    capital stands. Without a battle it builds them with its units.
  - The set-up's costs are added up before a World war halves them, and Elephants
    are limited by its leaders over the whole set-up.
  - A discarded or fallen empire's card goes to the discard pile, so it can come
    back when the deck is shuffled again. A Successor State that takes over its
    card keeps it out.
  - Cadenced progress (option 9): without a Scientist, two or three levels
    don't pass through a Dark age. An empire with two levels coming always takes both; the
    choice to take only one isn't in the game yet.
  - The card being started can't be played as an event on that same start (the
    English carry Shooting Star).

  Not changed: a named leader whose area comes over goes to the nearest area of
  its empire; if several are as near, the game picks one, not its player.

  In every rules version, as nothing about a game's course changes: the cadence
  markers are shown only to the First player until the End of turn, and the Free
  State's first leader no longer stops the game when the draw didn't match.
- **AMBIG-220 (trade cards before the reveal, rules version 62).** Gazumped!
  says "play on a card being traded ... before cards are revealed"; Grifter,
  Multilateralism, Rare Commodity ("while its trading") and Joint Venture
  ("after cards are played but before they are revealed") say much the same.
  The game offered them only before the trade partner was chosen, so Lior
  couldn't play Gazumped! with the trade on the table (27 Dec 2026). From
  version 62 (`GameData.tradeCardsOnTrade`, hotseat rooms as all reactions):
  - The two sides play them on the screen where they choose the card they put
    up, until it lies on the table. No question comes before that.
  - The others involved are asked once the partner is chosen, before any card
    is put up (the window of AMBIG-34). Joint Venture counts the same: nobody
    is asked again between the last card and the reveal.
  - Only the two empires trading can be named, and the partner can't be changed
    any more. A card counts for that trade, not for a second one (Venetians,
    Minoans).
  - A side that plays its last card as an event trades with the top of the
    deck, as with any empty hand (05.006).

  Sweet Deal, Blind Alley and Cyberthief keep the start of the action.
- **AMBIG-240 (Guerillas in vacant land, rules version 63).** Guerillas: "The
  owner must remove one of its units in each area it liberates". The glossary:
  "Liberate: Take control of an area (and any city there)" and "Control: An
  empire controls all areas occupied by 1 or more of its units". So vacant
  areas, and those of neutral kingdoms, count (Lior, 29 Dec 2026, whose Aryans
  marched into empty land and lost nothing). Up to version 62 only areas won
  from another empire did. From version 63 (`GameData.guerillasEverywhere`):
  - Areas taken without a battle cost their unit when the movement ends, before
    the battles; an area fought over when its battle is won. A Strategist's
    second movement counts again, for what it gains.
  - An area only passed through, with nobody left there, costs nothing.
  - Seas and oceans are areas as well.
  - A single unit that takes an area is lost, with its leaders, and the area is
    vacant again. The game removes the weakest unit there.
- **AMBIG-260 (Total history's gold cards, rules version 64).** Option 1 deals
  each player 2 of "all unconditional age 1 empire cards (their names are in
  Gold)", so that everyone has an age 1 empire. Up to version 63 the engine
  dealt from every CE empire that can start in age 1, the Pirate State (c98),
  Free State (c99) and Successor State (c162) among them. Those start in any
  age, but only where a neutral kingdom or another empire already is, so a
  player dealt two of them could have nothing to begin with (Lior, 29 Dec 2026).
  From version 64 (`GameData.unconditionalGold`) they stay in the deck for the
  rest of the deal. Empires with an extra age under a condition ("1 (& 2 if …)")
  are unconditional in age 1 and stay among the gold cards.
- **AMBIG-280 (Infiltration of a Vizier, rules version 65).** Infiltration plays
  "the event stated on that empire's card" if it "could be played now", and a
  Vizier can be played at any time. Up to version 64 the engine looked for the
  Vizier's own card on the discard pile, but an infiltrated card stays with its
  empire, so it always found the pile empty. From version 65
  (`GameData.infiltratedVizier`) it takes the card that was on top before the
  Infiltration was discarded (Lior, 30 Dec 2026). A Vizier picked up that way
  can't be played in the same action either (AMBIG-20).
- **AMBIG-300 (a second colour, rules version 66).** 03.007 lets a player whose
  own colour has no free set take any free set of a colour that is nobody's, so
  they could take the dark, strongest shade of one colour after another. Lior,
  30 Dec 2026: the new colour commits them, and their next two empires get its
  other shades. From version 66 (`GameData.secondColour`):
  - The commitment is read from the map: a player is committed to a spare colour
    while an empire of theirs wears it. If all of those have fallen, they choose
    a colour again.
  - A set of their own colour that comes free still goes first (03.007).
  - The other players leave that colour alone while another one is free, so
    that its other shades are still there. With no other colour left, they share.
  - New Dynasty's new counters follow the same choice.
- **AMBIG-320 (only two age 1 cards, rules version 67).** Option 1 deals each
  player 2 gold cards and the rest of the hand at random, so up to version 66 a
  hand could hold more empires to begin with than another. Lior, 31 Dec 2026:
  "force only 2 age 1 cards". From version 67 (`GameData.twoAge1Cards`):
  - Once a hand holds two cards with age 1 among their printed ages, the rest of
    it is drawn from the other cards. That leaves out the "any age" cards too,
    the Pirate, Free and Successor States (AMBIG-260) among them.
  - Cards of age 2 that may start in age 1 under a condition ("2 (& 1 if …)",
    as the Romans) are not age 1 cards, and can be dealt.
  - A redemption (Option 3) keeps to the same limit when it refills the hand.
  - Cards drawn after the set-up are not limited. Without Option 1 nothing
    changes.
- **AMBIG-340 (one step for each city, rules version 68).** The printed Builder
  "can't be a city that was built or improved in the same action". Up to version
  67 that was checked only when the Builder came after the empire's Urbanise, so
  a Builder's city could grow a second time by an Urbanise after it. From
  version 68 (`GameData.oneCityStep`; Lior, 31 Dec 2026) the order no longer
  matters. A fort by the Builder and an Urbanise in the same area still go
  together.
- **AMBIG-17 (empire specials).** Readings the engine chose:
  - *Initial* costs and "no initial cavalry" apply while the empire is in its
    starting age (as `initialCostModifier` already did). Elites and free
    Manoeuvres "in age N" are given when the empire starts in that age.
  - "Replace one lost enemy unit you could build" (c6, c10): the engine
    takes the costliest such unit, then the most advanced; the rules leave
    the pick to the winner.
  - Romans (c12): the elite is gained at the end of the Manoeuvre action; a
    leader "dies" whenever it is lost, except leaving at an age change or
    being retired.
  - "Lower … progress by 1 if you liberate one or more land areas from it this
    turn" (c19, c130) counts once per empire per turn; the Sea People (c144)
    once per empire per Manoeuvre action, any area.
  - Free infantry (c47, c131) is the most advanced infantry the empire may
    build from its pool. A city "of a different religion" is one whose loser
    has a first religion other than the winner's.
  - Korean Destiny money (c71) halves each city with the usual rounding.
  - Papal tithe (c89): the producing Christian empire must be within the
    Papal States' Range, and pays only if it has money.
  - "May keep all traded cards when you lose" (c27, c97): the loser keeps its
    own cards and takes the winner's; the winner gets none.
  - Rules version 8 (`GameData.moreSpecials`):
    - *Democracy at start* (c5 in age 2, c159): an option on Start empire
      (`START_EMPIRE`'s `startsWith`), placed as if played, with its glory.
    - *Phoenician bribe* (c9): offered once, before the first round, to the
      Phoenician side of a conflict in an area it controlled, when it can pay
      1 money per unit of the other empire there (`BRIBE`). Never to a
      kingdom. The other side retreats as after a round (units with nowhere
      to go are lost, 06.046), but without pursuit: no conflict was fought.
    - *Celtic riders* (c14): used only when the move needs it — when exactly
      one spear or archer couldn't make the land move alone and a chariot in
      the stack could. "Starts the action with" reads as neither has moved yet
      this action. Both then have no movement left.
    - *Pirate State prize* (c98): a conflict is won when the winner holds the
      area and the loser has no units left there. The prize is one of the
      loser's lost ship types the Pirate State could build (the costliest),
      or 3 money; COMMIT's `prize` picks, the last commit standing; by default
      a ship when there is one.
    - *Free State, Successor State* (c99, c162): "that empire" is the one
      controlling the (first) start area when the card starts; a chain of
      Free States leads back to the first one's card. Initial benefits not
      inherited: set-up elites and Manoeuvres, free forts, conversion,
      starting artefacts, initial costs and "no initial" units. The
      restrictions inherited are no cavalry, no ships and the Barbarian 'no
      cities' icon. The set-up number sets the starting level as for any
      empire (most advanced level + set-up). The Free State's initial
      promotion draws one leader from the cup at the end of set-up, placed in
      its capital (or a held start area with units); a "no leader" draw is
      returned. When the Successor State's start area empire is discarded,
      the Successor State's card goes to the discard pile and the empire
      carries on under that empire's card and name.
    - *Immediate glory*: "more advanced" compares progress levels as they
      were before the liberation or trade changed them. "Liberated" counts
      any empire's area, the player's own other empires too, unless the box
      says "another player". A land conflict "won against another player"
      needs the loser to be another player's empire with no units left in the
      area. The Huns' "forces its empire into a lower age" counts the age
      drop their own liberation penalty causes. The Mongols' "adjacent empire
      another player discards" is a Discard action by a player other than
      the Mongols' owner, of an empire with an area in or next to a Mongol
      area.
  - Rules version 10 (`GameData.lateSpecials`):
    - *Saxon ships* (c23): each ship carries 2 land units while the Saxons
      are in age 2 (`shipCapacity`); the Manoeuvre planner finds such moves
      when the whole stack moves together.
    - *Numidian cavalry swap* (c114): chosen when settling a trade with an
      empire (`TRADE_SETTLE`'s `cavalrySwap`, exactly 2 of their cavalry
      anywhere on the map). The partner needs a capital. Each unit removed is
      replaced by the same type from the partner's pool; a type the pool has
      run out of isn't placed, and the glory is still scored.
    - *Il Papa, the Dalai Lama* (c89, c148): once per age of the empire, and
      only while that leader isn't on the map.
    - *Vietnamese evasion* (c84): offered as the retreat decision before the
      first round, when defending a land area in another empire's Manoeuvre
      (not in a start-empire conflict), once per enemy action. All the units
      go to one adjacent area they could each retreat to (the first one
      picked), without pursuit.
    - *Alaric* (c125): Alaric's area is a start area of the Visigoths
      besides Dacia. If he is at sea, he and his empire's units there are put
      in Dacia before anything else of the set-up; converted with the Goths
      there, he joins the Visigoths.
    - *Hapsburg marriage* (c46): `MARRY` during any action of the
      Hapsburgs, once per action (placing it on another empire moves it). It
      stays until the target's next action ends. In that action, a stack
      moving into or through an area the Hapsburgs controlled before the move
      costs the target 3 glory, once, and the marker comes off. "Hapsburg
      area" means one they control (06.001: units present).
    - *India, Pakistan* (c151, c152): at the end of set-up (after the
      capital, before free Manoeuvres) they must disorder one area next to a
      start area that another empire or a kingdom controls (`SETUP_SPECIAL`);
      if there is none, nothing happens. *Iran* (c154) may adopt, at the same
      point, a religion an empire in Range has, under the usual adoption
      rules (08.031) but outside Civilise; declining is `END_ACTION`.
    - *Early starts by start area* (03.003 conditional ages written as a
      start-area condition): United States age 5 if its start area is held
      by an empire whose capital is outside North America; Brazil, Argentina,
      Mexico, Canada, Chile (age 5), Nigeria, Indonesia (age 6) if the start
      areas are neutral or held by an empire with no capital or a disordered
      one; Israel, India, Pakistan, Saudi Arabia (age 6) the same without
      "neutral". Neutral means no one's units are there; a kingdom counts as
      having no capital. Only start areas that qualify are offered then.
    - *"& N if <empire> in play"* (56 cards, `START_CONDITIONS` in
      data/cards/ce/index.ts): "in play" means on the map (03.004). "Only if
      <empire> not in play" (Franks, Venetians, Papal States, Naples,
      Aragonese, Castile & Leon) bars the card in every age. Area
      conditions: neutral = vacant or only kingdom units; "unoccupied" and
      "vacant" = no units; "any European land area occupied" (Cimmerians) =
      at least one has units; "all Steppe areas" (Scythians) = every steppe
      land area on the map; "in England" (English) = one of those empires
      controls England.
    - *Assassins* (c109) and "6, Assassin events": `ASSASSINATE` once each
      Civilise, in its cards stage, at a leader on the map of another empire
      in Range. The assassin picks from the deck up to 3 cards, keeping one
      (`ASSASSIN_PICK`); then the target's player picks up to that empire's
      Leader number (at least 1). Values stay hidden from the other player
      until both have kept one. A higher assassin card kills the leader (2
      immediate glory); a tie fails. Both kept cards, and every card put back,
      go to the discard pile.
    - *Sea and ocean income*: from the map's Terrain Effects Chart, a sea
      area pays 3 and an ocean area 2 to the empire controlling it (units
      there), plus oil in age 7, halved with the rest; New Zealand (c140)
      gets 3 per ocean. Earlier versions paid nothing at sea. Colonial Taxes
      counts sea areas as outside every continent.
  - Nothing of the CE specials is text only any more in rules version 10.

