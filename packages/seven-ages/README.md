# 7 Ages

Empires rise and fall across seven ages of history. Each player runs
several empires at once, over a world map of land, sea and ocean areas, and
scores glory for them. A persistent **chronicle** turns the game into a
written history as it goes.

- Rules spec, rule ids and every place the engine had to choose:
  [`RULES.md`](RULES.md).
- Test plan and focus groups: [`TEST_PLAN.md`](TEST_PLAN.md).
- Platform contract (GameDefinition / GameUi): `packages/unique-pick/README.md`.

## Layout

```
src/rules.ts        GameDefinition (id 'seven-ages'): options, dispatch, redaction, describe, chronicle export
src/types.ts        GameData, actions, options
src/engine/         one file per part of the turn: turn, start, setup, production, trade,
                    manoeuvre, conflict, destiny, civilise, harvest, events, upkeep, powers
src/data/           the components as data: units, leaders, artefacts, progress track,
                    terrain chart, cards/, maps/
src/scenarios.ts    focus-group starting positions
src/chronicle.ts    the chronicle export (Markdown for Claude)
src/chronicleGuide.ts the chronicler's standing instructions + the empty notebook
src/expansions.ts   the hook registry for fan expansions
src/bots.ts         the test bot (candidate moves) used by tests and the action panel's quick picks
src/ai/             the computer player (see below)
src/battles/        random battles to fight against the computer player (see below)
src/view/           React: board, action panel, chronicle tab, options editor, map asset editor
```

## Rules versions and empire specials

Version 7 (the current one) puts 41 CE card events in force, played at the
player's own moments only: their Civilise and Destiny as before, and now
also their own Start empire (Time Ripple before choosing a card; Brilliant
Birth, Prodigy, Mercenaries, Mechanica Miraculum in the set-up build) and
Production (income events before building, Patrie en Danger, Mass
Mobilisation, …). `data/cards/ce/events.ts` maps each card to an effect in
`engine/cardEvents.ts` or says why it waits; `GameData.cardEvents` marks the
game. Under earlier versions CE events stay text. Version 6 stays registered
(`gameDefinitionV6`); version 5 was reserved for this and never shipped.

Version 4 adds one change to version 3: a stack that moved
into another empire's units stays there until the conflict is fought — a
later move in the same pass may take it on only as it could have passed
through (06.017, twice as many units there; `GameData.stopAtConflict`). Under
version 3 such a stack could walk on before the battle, which looked like a
second movement before the conflicts; the Strategist's movement (06.074) comes
only after them. Version 3 stays registered (`gameDefinitionV3`).

Version 3 adds one change to version 2: the CE cards whose
'no cities' icon carries no age (c7 Aryans, c59 Cimmerians, c94 Early Finns,
c106 Medes, c116 Thracians) are Barbarian in every age (13.009 — no upkeep, no
cities or forts, no capital; `EmpireSide.barbarianThroughout`, in force when
`GameData.barbarianIcons` is set). Version 2 stays registered
(`gameDefinitionV2`), so games started under it replay with those empires as
non-Barbarians, as they were played.

Version 2 runs the CE empire specials: a hand-kept table,
`src/data/cards/ce/specials.ts`, gives each card's special box typed fields
(costs, elites, Range, income, combat values, convert, vacate, trade…), and the
engine reads them through `specialsOf` (`src/engine/query.ts`) at each rule
point. Version 1 had them as text only; it stays registered
(`gameDefinitionV1`, `src/games/registry.ts`) so games started under it replay
unchanged — they carry no `GameData.specials`. Each empire card marks its
special clause by clause (`src/view/SpecialText.tsx`: ✓ in force, ◐ partly,
plain = text only), from `src/data/cards/ce/specialFamilies.ts`.
`npx tsx scripts/listSpecials.ts` prints the families and what stays text;
RULES.md (AMBIG-17) lists the readings chosen.

## The map table: plan, then submit

In a game the view is the map table (`src/view/table/`): the Orders panel
asks one question at a time, and every option is a button — no dropdowns —
offered only when the rules would accept it (each is dry-run through the
rules first, `src/view/probe.ts`). Anything with several parts is a **plan**
the player can change freely and then send with one button, as **one
action and one log entry**; the map shows the game as the plan leaves it:

- a manoeuvre: `MOVES` (`useMovePlan.ts`);
- building — an empire's set-up build and every Production: `BUILD_PLAN`
  (the units left unpaid when upkeep can't cover them all, then units,
  forts, the named leader, an elite; `useBuildPlan.ts`);
- a Civilise: `CIVILISE` (`useCivilisePlan.ts`; drawing a leader, being
  random, sends the plan so far);
- a commit to battle, a retreat, a heresy proposal, the sub-deck
  draft, cadence markers: built up on screen, sent once.

The plan actions run their parts through the same rules as the single
actions, which still work, so games logged before them replay unchanged.

## The computer player

`src/ai/` (the package's `ai` entry) plays a seat by arithmetic only: no
language model, no network. It is an early version, written to be replaced: all
the rest of the site knows is `chooseWithCare(state, playerId, seed)`, which
returns an action the rules accept, and the same choice in pieces (`thinking`,
`thinkPiece`) that several workers can share.

- `evaluate.ts`: what a position is worth, in **glory**: the player's own,
  what their empires would take at the Harvests to come, a little for the means
  of later glory, less a share of what rivals stand to take, and what its goals
  make of it. Each empire is ranked in the categories on its own card against all
  others, who can keep it from scoring whether they score there or not. Coming
  nearer to a place still out of reach counts a little (`nearPlaces`), for its own
  empires and, against it, for rivals'. Units its empires can spare count for the
  free areas they could step into that the empire's card scores (`reach.ts`): a
  ship in port for an empire that wants sea zones (and, with `ferry` 2, one that
  could take a unit over to the land it wants). So does being near the
  religion that card scores. What temples bring counts for
  Harvests of its own number, since they stay. Rivals' glory counts for more when it is
  ahead (`rivalry`).
- `weights.ts`: every judgement that is a number, with what it decides and its
  range; the lab's Computer player page changes them, the game never does.
- `plans.ts`: works out an action step by step on a copy, with the rules
  themselves: builds (units, forts, elites), moves with the leaders who help, attacks
  that only win with several types of unit or from several areas together,
  units carried over the sea with a ship for each (`ferry`, off: with it the
  player took about 5 glory less a game),
  Civilise parts, which empire to start, which cards to give up at a Destiny
  (with room for an empire and none in hand worth starting, all).
- `events.ts`: when to play an event card, on what, and when to answer
  somebody else's. It has no list of cards: each is tried on a copy on all it
  could be played on, several times where it picks cards, and the position
  after it is judged. A card whose use doesn't show that way is kept.
- `combat/`: how it fights. Each round it searches: every way of sending units
  in against each the other side has, with every card the other may hold, until
  neither side would rather have done something else (`solve.ts`, on the battle
  as `model.ts` reduces it and `read.ts` reads it, with only what its player may
  know). What the rounds after are worth it goes by weights it learned by
  fighting made-up battles against itself (`worth.ts`, `learned.ts`, written by
  `scripts/train-combat.ts`; run that again after a change to the combat rules
  or to what `worth.ts` reads). Where the best is a mix of ways it draws one, so
  nobody can count on what it does. `stake.ts` works out from the map what the
  battle is for: what the area, its own units (held or got away) and the enemy's
  are worth to it (`purpose`). Where the area is as good as lost, the enemy's
  losses count for more (`pain`). Both are on by default; in whole
  games they came out level in glory. `tactics` 0 fights as before: everybody
  at once.
- `goals/`: what the player wants beyond the glory it can count, one file per
  goal. A goal asks a question of each of the player's empires and answers with
  a verdict, the glory at stake and the reasons; the same assessment is added to
  what a position is worth, so it steers every choice. To define another, write
  its file and add it to `GOALS` in `goals/index.ts`; `goal.ts` says what a goal
  is. There are six:
  - `security.ts`, "Threat" or "No threat" (`dangers.ts`): a threat takes both
    the capacity to attack and the desire to (`desire.ts`), each judged by
    itself; a force no stronger than the defence (`strike.ts`) is no capacity,
    since the defender wins ties. A danger counts as often as such dangers came
    true in its own games, which is far less than its size suggests;
  - `opportunities.ts`, what would bring the empire more glory, income or
    progress (`chances.ts`): an area to take, a city to build, order to restore,
    a trade to win; also what would keep a rival's empire from scoring;
  - `runaway.ts`, about other players' empires: one that earns far more at each
    Harvest than is usual, what that rests on, and the answers weighed against
    each other: an attack, now or some Manoeuvres ahead, by its chance; a card
    that makes it earn less; an empire more for the player. A plan needn't be
    sure to work;
  - `pressure.ts`: troops at the border of a runaway empire, whoever they belong
    to;
  - `future.ts`: whether an empire is done for, earning next to nothing with no
    place near or in reach that scores and an income that hardly feeds its
    units. Its units and progress then count for nothing, so it takes a Destiny
    or the action nobody else wants, and makes way for a new empire once a card
    can start one. Judged anew at every decision;
  - `standing.ts`: whether an empire earns enough glory, against what empires on
    the board usually do; if not, which of its glory categories to raise first
    and by which actions; and if no such plan would lift it over what a new
    empire is likely to earn, that it is to be replaced. `sources.ts` goes
    through the categories one by one: what each pays now and at most, what
    threatens it, and the likeliest way to raise it, a religion to adopt or a
    temple to build among them. This one only tells so far: it weighs on no move
    (`judge` in `index.ts` leaves it out).

  The first two are weighed over the empire's life (`life.ts`): the glory it would earn
  at the Harvests left to it. An empire is over when it ranks low by glory at a
  Harvest and can't come back, not when its ages end, so each is also told to be
  rising, holding, behind, slipping or finished ("Fading" in the tab). The Goals tab
  (`src/view/table/GoalsPanel.tsx`) shows, for each computer player, its empires'
  lives and its verdicts in the order it puts them, also for past positions.
- `trades.ts`: what a trade is likely to bring, against the best card of the
  other side's whole hand.
- `player.ts`: one choice per step of the turn. For the action markers it tries
  every action for every empire and shares the markers out for the most glory.
  What it doesn't handle falls to the test bot (`bots.ts`).
- `rehearse.ts`: before it places its markers, `chooseWithCare` plays the turn
  out for its best few plans, everybody thinking as it does but for event cards,
  twice, with the cards it can't see dealt anew, and takes the plan that leaves
  it best off. That takes some seconds, so only the game does it: the
  training and most tests go by `chooseMove`, which doesn't.
- `ahead.ts`: for an empire that earns too little it plays orders of actions
  some turns ahead on a copy of the game, by the rules, and goes by what they
  pay it and everybody else (weight `plans`, off). Only the empire itself plays;
  `room.ts` says how much each of the others could grow meanwhile, by its free
  areas, places for a temple, cities to build up and income to spare.
- What a religion gives the others who follow it counts with weight `fed` (off
  until whole games have tried it): one that follows without leading feeds them.
- Leaders: with `plans` on, a drawn leader stays or goes back, and one of several
  by name is chosen, by the empire's best plan with each (`leaderByPlans` in
  `player.ts`). `marshal` (off) takes a Strategist along with units that can
  march on.
- `thoughts.ts`: why it made a move. Nothing is kept in the game: it makes the
  same move in the same position, so `explain(state, playerId, made)` thinks a
  past move through again, taking notes of what was compared, what each option
  was worth and which parts of a position's worth weighed most. Code that
  chooses among things tells of it with `compared` or `said`, and marks what
  others may not know. "Why" in "What happened" (`src/view/table/Why.tsx`) shows
  it. Each player's choice of actions is a step there, and an action's own step
  begins with why it was the one chosen for its empire; an option passed over
  opens on what it would have changed. The actions chosen stay hidden until the
  turn is over (or they are carried out), and cards in hand
  stay unnamed, unless the Goals tab's "Show the computer's cards and coming
  plans" is on (off at first, kept per device).
- "Bad move" beside "Why" (`src/view/table/BadMove.tsx`) keeps a move with the
  position it was made in and a person's comment (the platform's
  `move_reports`). `npm run lab -- reports` writes them to files, each a
  ready test case for `explain`.
- "Best move" (`src/view/table/BestMove.tsx`), a star in "What happened" on
  anybody's action and on the map during one's own turn, keeps the best action
  there was in the same place: what was played, or the turn played again on the
  side. The platform runs that (`src/hooks/useReplay.ts`): the table on a copy of
  the game, a computer player's cards open when its turn is replayed, the
  computer player answering for everybody else. Then the game goes on from that
  move, or as it was.

Nearly all of a computer game's time is its looking ahead. What only asks about
a position uses `readingContext` (`rules.ts`), which doesn't copy the game; what
changes one, even to put it back, needs `contextFor`. `copies.test.ts` holds it
to that. Anything that goes through all areas takes them from `areaEntries`
(`engine/query.ts`).

It doesn't look at other players' hands, face-down markers or hidden units. It
doesn't yet make deals, attempt assassinations, play cards about other
players' markers, or settle leaders where they would earn most. A hotseat
room's lobby seats one with "Add computer player"; the home page's "Play 7 Ages
against computers" starts a game with four at once (`src/games/quickGames.ts`).

Single battles against it are at `/battles`, linked from the home page: one
random battle after another on the game's own battle board, in the browser
alone. `battles/make.ts` makes them up from a seed (real empires, places and
army lists of one age, armies near enough in strength that either may win) and
`view/battles/` is the page. Its computer is `chooseMove`, so it fights there
as it does in a whole game.

## Where the data came from

The 7 Ages CE VASSAL module (v1.0.8) supplied:

| Data | File | Notes |
|---|---|---|
| Unit stats, counter pairs, counter mix per colour and shade, kingdom mix | `data/units.ts` | 7 colours × 3 shades; stats repeat per shade across colours |
| All 165 cards | `data/cards/ce/printed.ts` | transcribed as printed; `ce/index.ts` turns them into engine cards |
| Leader cup and named leaders' abilities | `data/leaders.ts` | 33 unnamed + 7 "no leader"; 132 named counters |
| Terrain Effects Chart | `data/terrain.ts` | from the world map |
| Progress track (ages, dark ages), unit costs | `data/progress.ts` | from the world map |

Still missing:

- Lincoln, Whitlam and Zelensky are named on cards but have no counter; their
  types are Lior's.
- Elephants come in several strengths in the module; the engine has one.
- Card events run for 41 CE cards at the player's own moments (version 7);
  the rest, and the few empire specials the engine doesn't run, are kept as
  text (RULES.md AMBIG-15, AMBIG-17, AMBIG-19).

## Adding cards

Each card set is a file (or folder) in `src/data/cards/`, listed in
`data/cards/index.ts`. The deck is the union of the sets named in the
`cardSets` option.

- **Typing cards in as printed** (preferred): copy the shape of
  `data/cards/ce/printed.ts` — one object per card, text fields verbatim.
  `ce/index.ts` shows how a printed card becomes an engine card; reuse its
  `toCard` for a new set.
- **Compact notation**: `data/cards/sample.ts` writes glory as tokens
  (`cities2 area:europe:land1 !winTrade1`), parsed by `notation.ts`.

Card ids must be unique across sets (`ce` uses 1000 + card number).
`ceCards.test.ts` fails if a card doesn't parse.

## Maps

A map is data (`MapData` in `types.ts`): areas (id, name, grid ref, kind
land/sea/ocean, terrain, resources, religious site, regions, x/y for
drawing), borders (rivers, crossing arrows, canals) and regions. A room
can start from a saved map: the game declares a `map` asset kind, so the
platform's asset library can store maps, and the map editor in the asset
library takes the JSON and previews it. `normalizeMap` (`engine/map.ts`)
validates it, at genesis too.

Two maps are built in (`data/maps/index.ts`), chosen with the `map` option:

- `sample`: a schematic Old World of 60 areas. Scenarios and most tests use it.
- `ce`: the real CE world map, 341 areas and 942 borders (`data/maps/ce.ts`),
  traced from the module's map image. Its area outlines are view-only
  (`view/mapShapes.ts`), so they never enter `GameState`. Choosing it in the
  options editor also switches the deck to the `ce` cards. Points to check
  against the printed map are listed under AMBIG-1 in `RULES.md`.

The `ce` map can also be shown as a globe (`src/view/globe/`, WebGL without a
library, loaded when first picked): its areas on real coastlines, baked into
`globeCe.ts` by the scripts in project files under `globe/`. View-only too. A
new area, or a new border between areas that don't touch there, needs it baked
again; `globe.test.ts` says so.

Card start areas refer to map area ids. The `ce` cards use ids derived
from the printed names (`areaIdOf`: "Black Forest" → `blackForest`), which
the CE map uses too.

The scripts that traced the map (segmentation, adjacency, icons, regions,
the generator of `ce.ts`) live outside the repo, in project files under
`seven-ages-map/`.

## Units

`data/units.ts`: `UNIT_TYPES` (type, class, counter `line`, the progress
level it becomes available), `STAT_ROWS` (front, support and move for
light, striped and dark counters), `COUNTER_MIX` per shade with
`COLOUR_MIX_OVERRIDES` for two sets before rules version 37. Each counter is double-sided (spear
and rifle are one counter); the pool is counted per counter and modernising
flips it.

## The chronicle

The chronicle does not affect the rules. As the game runs, the engine
appends events (empires founded, each empire's chosen action, wars,
artefacts, harvests, undos) to `game.chronicle`. Players write chapters on
top of those events, each building on the earlier chapters:

1. The chronicle tab's **Copy for Claude** button (or the platform's game
   export, via `GameDefinition.chronicle`) produces a Markdown brief: the
   chronicler's standing instructions, the game's notebook, the chapters so
   far, the events since the last chapter, table talk from the chat, undone
   moves, players' public notes (private notes once the game is over) and a
   snapshot of the world (with leader ids and printed Leader numbers).
2. Paste it into Claude and ask for the next chapter.
3. Paste Claude's whole reply back and **Add chapter**. The chapter is stored
   with the range of events it covers, so the next brief starts where it
   ended, and the updated notebook after its `## Notebook` line replaces
   the old one.

The standing instructions (`src/chronicleGuide.ts`) are the storytelling
rules the player wrote for Claude: history page, political layer and one
personal story per empire; abstract rather than literal; leaders as named
characters; hard decisions told from the players' own deliberations;
mythicising older stories; each empire's record-keeping; modern historians
without access to the truth. They hold for every game.

What belongs to one game lives in its **notebook** (`game.chronicleNotebook`):
table preferences, cast (which leader is which character, nicknames by
source), invented places and objects, each empire's record-keeping profile,
world-wide threads and modern-day stories. Claude rewrites it with each
chapter; players can edit it in the tab (`NOTEBOOK` action).

## Fan expansions

`src/expansions.ts` is the extension point. An expansion registers itself
with an id, name and description, and can bring:

- `eventHooks`: card event effects by hook id (a card's `event.hook`);
- `empireHooks`: empire specials by hook id;
- its own card set (add it to `CARD_SETS`, as `data/cards/fan/` shows).

Switch an expansion on per room with the `expansions` option. Rules that
change how existing games replay need a new `rulesVersion`.
