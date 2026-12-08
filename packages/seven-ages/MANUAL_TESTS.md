# 7 Ages — manual test scenarios

Hands-on checks for the map table and the rules behind it, written for the
local build (uncommitted work of 2026-12-06: full-window desktop layout,
plan-then-submit building, Production with upkeep folded in, the manoeuvre
radial menu, Civilise planner, battle board, trade table, retreat, heresy,
Undo reopening a plan, stack tokens, map modes and wheel zoom).

Empire **special abilities** run (rules version 2). Card **events** run from
rules version 7, but only at the player's own moments (their Civilise,
Destiny, Start empire and Production) and only for the 41 CE cards listed in
`src/data/cards/ce/events.ts`; section O tests them. Artefacts played from
cards (Civilise) are in.

Each scenario is tagged **R** (representative: what a normal game does all
the time) or **E** (edge case: rare, tricky, or where bugs like to hide).
Rule ids are the rules index ids (`grep -rn 06.036 src/` finds the code).

## How to run them

**Fastest: the play-test page.** With the dev server running, open
http://localhost:5173/packages/seven-ages/ux/playtest.html. Every case below
that can run in one browser is there (`ux/playtestCases.ts`): pick it, and the
board starts on its position (markers placed, the battle already open,
and so on), with its steps and expected results beside it. Pass / Fail /
Skip moves to the next case, and Alt+← / Alt+→ / Alt+R step back, step on
and restart. Undo and Redo work from the start of the case, and *View as*
switches seat (redacted when the case has hidden information on). Results
and notes go to the local Supabase when the page runs against one (run
`ux/playtestResults.sql` once in Studio, http://127.0.0.1:54323; every result
is also kept in a history table with the code hash it was tested on), and
otherwise, as on pre-production, stay in this browser; *Copy report* gives a Markdown table and
*Copy export* the case's actions for a bug report.

**What to retest after a change.** Each case lists the files it covers
(`ux/playtestCovers.ts`). The page marks a passed case **changed** when any of
those files has changed since it passed; the *changed* filter lists them
(`…/playtest.html?filter=changed`). From a terminal,
`node packages/seven-ages/ux/affected.ts [base]` lists the cases a git diff
touches (default: uncommitted changes; `main` for everything since main).

**By hand in a real room** (for the cases the page can't do):

**Start the app.** `powershell -ExecutionPolicy Bypass -File C:\dev\start-7ages.ps1`,
then open http://localhost:5173. The local stack serves the Edge Functions
from this working tree, so rule-enforced games use the new rules.

**One player, all seats (fastest).** Create a 7 Ages room with play mode
**Hotseat**, seat 2–4 players, and tick "Don't show a "pass the device" message every turn".
Hotseat has no hidden information, so everything is visible.

**Two real viewers (hidden information).** Create a **Live** or **Async**
room in your normal browser, then join it as a guest from a private window
(or a second browser). Use this only for the scenarios marked *2 browsers*.

**Shortcuts to a position.**
- *Scenario* (game options): `opening` (FG-1), `production-trade` (FG-2),
  `conflict` (FG-3, Pursuit on), `artefacts` (FG-4, Option 16),
  `deus-vult` (FG-5, Options 12+16), `endgame` (FG-6, Hocking on), on the
  sample map, and each again on the CE map with `-ce` (it switches the map
  and deck itself). Positions are in `src/scenarios.ts`.
- *UX harness* (no server, no undo, one viewer, CE map, bot-made position):
  `http://localhost:5173/packages/seven-ages/ux/harness.html?scene=<name>`,
  scenes `table, markers, build, setup, move, combat, trade, civilise,
  stacks, busy, busy-far`, plus `&seat=<playerId>` to change viewer. Good
  for look-and-feel checks; use a real room for anything involving Undo,
  the log or the server.
- *Game end* options: `endAfterTurn`, `endAtGlory`, `endAtAge` stop a game
  early so Harvest and game end come quickly.

**Recording.** For each failure, note the scenario id, what you clicked,
what you saw, and copy the game export (GamePage menu, "Copy game export").
A rules bug reproducible from an export becomes a fixture in
`src/test/fixtures/productionGames/`.

**Maps.** The play-test page plays every case on the **real CE map** with
the CE deck, from the CE versions of the scenarios (`opening-ce`,
`production-trade-ce`, `conflict-ce`, `artefacts-ce`, `deus-vult-ce`,
`endgame-ce`, in `src/scenariosCe.ts`; also pickable for a room). The
sample-map scenarios below still exist, and the area names in the
sections below are the sample map's. On the CE map the same situations are:
Romans in Rome and Cisalpine against the Celts, Gauls in the Alps (Alps to
Black Forest and Alps to Austria are rivers); Macedonians in Thracia facing
the Hittites in Asia Minor across the Bosporus arrow; Phoenicians in Syria
with a galley in the Eastern Mediterranean; French in Burgundy and Normandy;
Spanish in Castile and Aragon; Byzantines, Abbasid, Khazars and Franks
around the Holy Land; Germans, United States, Soviet Union and Modern
Chinese for the endgame.

---

## A. The table itself

### A1 (R) Layout, docks and presets
- **Setup:** any room, desktop window ≥ 1280 px wide.
- **Steps:** 1) Look at the screen at rest. 2) Drag the dock edges; fold the
  Empires dock. 3) Open *Layout*, switch presets Table → Commander → Two
  screens. 4) Move one panel to *float*, then *pop out*. 5) Reload the page.
  6) *Reset layout*.
- **Expected:** Top bar (turn, age, 7-action track, glory per player, undo /
  redo / history), Empires left, map centre, Orders + tabs (Log, Combat,
  Chat, Chronicle, Cards) right. The map uses all remaining space. Two
  screens opens a second window with the tabs. Layout survives a reload;
  Reset restores the Table preset. The folded Empires dock shows colour chips.

### A2 (E) Narrow window and phone
- **Setup:** same room; shrink the window below 900 px (or phone DevTools).
- **Expected:** layout switches to map + bottom sheet with tabs (Orders, Hand,
  Empires, Log, Chronicle); raise/lower the sheet works; every flow below is
  still finishable (no button off-screen). Widen again → desktop layout returns
  without losing an unsent plan.

### A3 (R) Map zoom and pan
- **Steps:** wheel-zoom in and out over Europe, then over a map corner; drag to
  pan.
- **Expected:** zoom is smooth and stays centred on the **cursor**, not the map
  centre; no jump at the min/max limit; detail grows with zoom (far: values
  and dots, normal: tokens, close: labelled glyphs and counter values). Zoom
  level is kept after reload.

### A4 (R) Map modes and layers
- **Steps:** switch Terrain → Political → Range → Religion; toggle the layers
  (Artefacts & temples, Homelands, …).
- **Expected:** Political colours areas by controlling empire, with homelands
  hatched; Range lights what the acting empire can reach; Religion colours by
  religion / sites. Markers step switches the map to Political by itself;
  Trade partner step switches to Range.

### A5 (R) Hover card and stack tokens
- **Setup:** UX harness `?scene=stacks`, or any mid-game room.
- **Steps:** hover an area with a city, a fort, an artefact, a temple and a
  stack; hover your own stack; hover an opponent's stack.
- **Expected:** at rest at most two things per area: a site (ring with city
  value; star = capital; square = fort; diamond = artefact; arch = temple;
  dashed grey = disorder) and one stack token per empire (top counter,
  layers, height number from 2, gold pips for leaders). Your own stacks fan
  open on hover ("Keep your own stacks fanned out" toggle keeps them open).

### A6 (E, 2 browsers) Hidden stacks
- **Setup:** Live room, hidden information on, two empires with mixed stacks
  in neighbouring areas.
- **Steps:** as player B, hover A's stack, open the hover card, read the Log and
  the Combat tab; then use *Copy game export* (if offered) and inspect.
- **Expected:** B sees only A's **top counter** and the stack height, never the
  units below (not in hover, log, narration or network response). After A
  moves a unit into the stack, the top counter becomes that unit (top = last
  to arrive). A sees all of their own units.

---

## B. Markers and action order (FG-1)

### B1 (R) Place markers, lock in, flip in order
- **Setup:** `opening`, hotseat, 3 players.
- **Steps:** each player opens Orders → *Place your action markers*; tries to
  lock in before choosing every marker; chooses; locks in.
- **Expected:** S P T M D C X W buttons, each showing how many are left, used
  ones fade at 0. *Lock in markers* stays disabled with a red reason until
  every empire (and every marker in front of you) has a face. The status row
  shows who is still placing. Then the action track lights Start; only players
  with a Start (or Wild) marker are asked *Start: act now?* (02.002).

### B2 (E) Marker in front of you vs. empire limit
- **Setup:** `opening` with 2 players.
- **Steps:** add *+ Marker in front of you* until the button disappears;
  remove one with ✕.
- **Expected:** you can't add more loose markers than allowed (max empires =
  empires in game ÷ players, rounded up, 01.002); with the maximum number of
  empires, no loose marker is allowed (01.003).

### B3 (R) "Not yet" and passing order
- **Steps:** in Start, the first player clicks *Not yet*; the next acts.
- **Expected:** the action passes to the next player with that face; the first
  player is asked again later in the same action; the action ends only when
  everyone has used or passed their markers for it.

### B4 (E) Wild marker
- **Steps:** place a W; when Production comes, flip it.
- **Expected:** Wild acts as the current action; the empire card then shows
  "used as Production". A Wild doesn't count as a Destiny taker for Option 7
  (AMBIG-14).

### B5 (E) Undo markers
- **Steps:** lock in markers, then press Undo in the top bar.
- **Expected:** the marker panel reopens **with the faces you had chosen**;
  change one and lock in again. Other players' locked markers are not touched.

---

## C. Start empire and set-up build (03.xxx)

### C1 (R) Start an ordinary empire
- **Setup:** `opening`, seat 1 holds Egyptians (age 1).
- **Steps:** at Start, pick the Egyptians in the hand tray (age badge is
  the big number); choose a counter set; *Start Egyptians*.
- **Expected:** only cards that can start now are green / offered (03.004-03.006),
  showing "enters at level N". Counter sets offered are free ones, your
  dedicated colour first (03.002, 03.007). The set-up build opens.

### C2 (R) Set-up build as a plan
- **Steps:** click Egypt (pink) → the ring opens with priced units; add 3 units,
  drop one with ✕, add a fort if offered, add the named leader (Imhotep) if
  offered; watch the Treasury; *Finish the set-up build*.
- **Expected:** nothing is sent until Finish; the treasury shows "after"
  and drops per planned part; units beyond what the area may take (or you
  can afford) are not offered, and full areas grey out / are struck through,
  on the map too. Finish produces **one** log entry listing the build. Next:
  capital → *Where is Egyptians' capital?* (click the map or a button).

### C3 (R) Free manoeuvre after set-up (03.021)
- **Steps:** after the capital, the Orders show *Move the starting units*;
  move a unit out, then *Submit*.
- **Expected:** you can't leave a controlled land area empty (06.021); an
  empty submit is *End manoeuvre*. A move into an occupied area goes to
  conflict (after: setup).

### C4 (E) Barbarians
- **Setup:** `opening`; start the Celts (barbarian ages 1-2).
- **Expected:** no capital: the log says "Celts are Barbarians: no capital;
  their homeland is …". Later: Barbarians pay no upkeep (13.020), can't build
  forts (13.009) and can't urbanise (08.042) — none of those options appear.

### C5 (E) Start area already held
- **Setup:** two players hold cards with the same start area (sample:
  Sumerians and Assyrians both start in Mesopotamia; or Persians).
- **Steps:** start the second empire on an area held by the first.
- **Expected:** contested start area goes to conflict; leaders placed where
  no own units stand are lost (03.015).

### C6 (E) Named leader rules at set-up (03.011)
- **Steps:** try to add a second named leader; try to place it outside the
  start areas.
- **Expected:** only one named leader, only in a start area, and not one that
  has already appeared (the second is not offered).

### C7 (E) Undo the set-up build
- **Steps:** finish a set-up build, then Undo.
- **Expected:** the build panel reopens with a "restored" note and the same
  parts planned; *Clear* empties it; finishing again gives one new log entry.

---

## D. Production (04.xxx)

### D1 (R) Income, upkeep, build plan
- **Setup:** `production-trade`, hotseat, 2-4 players; Egyptians take Production.
- **Steps:** flip P; read the Upkeep box; plan builds in two areas; *Finish
  building*.
- **Expected:** "Income this turn +$N from k areas" (and halvings if any),
  "Upkeep of every unit −$M" (1 per unit, 04.016). Builds obey per-area
  placement limits (04.027) and the "n left" badges on the map; ships only
  in own coastal land or sea areas, not oceans (04.026). Log: one entry with
  each purchase's price and the treasury after.

### D2 (R) Elite marker (04.030)
- **Steps:** *Add an elite*; try to add a second one.
- **Expected:** cost = max(3, units on map not with a Tactician); only one per
  Production, max 3 per empire — the button disappears after one.

### D3 (E) Can't pay upkeep → choose units to leave unpaid
- **Setup:** `conflict` scenario, Romans. Turn 1: Production, spend the whole
  treasury on units. Turn 2: Production again (repeat if income still covers
  upkeep — the box says how short you are).
- **Steps:** when the Upkeep box says "$X still short", click unit chips to leave
  them unpaid; try to leave **more** than needed; then *Finish building*.
- **Expected:** *Finish building* is disabled while short. Picked units are
  struck through and vanish from the map preview, and their **land areas
  show disorder** (04.017). Picking more than needed is refused: "You can
  afford to maintain more of those units; you must" (04.016). With Option 10
  on, an area left empty becomes a neutral kingdom (04.018). After settling,
  build options appear with the money left.

### D4 (E) Kingdom units limits (04.033)
- **Setup:** Kingdoms units option on, an empire in an age with elephants.
- **Expected:** no more elephants/nukes/Star Wars per Production than leaders
  (Administrator counts 2).

### D5 (E) Undo a Production
- **Steps:** finish a Production that left units unpaid and built units; Undo.
- **Expected:** panel reopens with the same unpaid units **and** the same
  builds planned; income is not paid twice; Redo restores the exact result.

---

## E. Trade (05.xxx)

### E1 (R) Trade with an empire in range
- **Setup:** `production-trade`; Sumerians take Trade.
- **Steps:** *Trade with whom?* (map in Range mode) → pick an empire; both sides
  pick a card in the hand tray (it lies in your slot, take it back, then
  *Play face-down*); reveal; settle (levels, gift −5 −1 +1 +5).
- **Expected:** you can't trade with the deck while an empire is in range
  (05.001). The other side's card stays face-down until both have played.
  Settling only offers level counts the rules accept; the gift can't exceed
  the treasury. Cards swap afterwards (05.012).

### E2 (E) Distant lands / empty hand / tie
- **Steps:** a) trade with *Distant lands* when no empire is in range;
  b) trade with an empty hand; c) arrange equal values.
- **Expected:** a) allowed; you discard yours and keep the deck's card.
  b) the top card of the deck is played (05.006). c) "Neither side came out
  ahead" — tie rule (05.010).

### E3 (E) Scientist and Renaissance (FG-4)
- **Setup:** `artefacts`; seat 1's French have a Scientist (Gallia) and Renaissance (Burgundy).
- **Expected:** winner with a Scientist draws and chooses which card to
  keep (05.009, *Scientist* buttons); Renaissance lets a second card be played
  from hand (05.027). Computing is needed to trade with a deck card (05.021).

### E4 (E, 2 browsers) Secret trade card
- **Expected:** B never sees A's slotted card before both are played, in the
  table, hover, log or Chronicle export.

---

## F. Manoeuvre (06.001-06.031)

### F1 (R) Plan several moves, submit once
- **Setup:** `conflict`, Romans take Manoeuvre.
- **Steps:** click Padania → pick 2 units in the ring → click a lit area;
  then Latium → 1 unit → Padania; check *What this will do*; drop move 1 with ✕;
  re-add; *Submit 2 moves*.
- **Expected:** arrows for each move; the map previews where units end; costs
  shown while moving; red arrow + "conflict" when a move ends among another
  empire's units. One `MOVES` log entry.

### F2 (R) Redirect and drag an arrow
- **Steps:** click an arrow (its units are picked again) and send them
  elsewhere; drag an arrow head to another area; *Send back*; *Cancel pick*;
  *Clear all*.
- **Expected:** redirecting replaces the old move (no chained double move);
  Send back drops those units from the plan; illegal drops are refused with
  a message, not silently applied.

### F3 (E) Must leave a unit (06.021)
- **Steps:** try to move every unit out of Latium (the capital area).
- **Expected:** "Leave at least one unit in Latium" — the plan won't take it
  (unless an Explorer leads, or the empire may vacate).

### F4 (E) Rivers, crossing arrows, terrain cost
- **Setup:** `conflict`. Celts move Burgundy → Gallia (river) and the
  Macedonians move Thracia → Anatolia (arrow).
- **Expected:** movement costs follow the Terrain Effects Chart for the age
  (06.002, 06.023-06.024); the crossing is remembered for combat (river/arrow
  modifiers, 06.030/06.038 noted in the battle header). Another empire's ships
  in the arrow's sea block the crossing (06.022).

### F5 (E) Ships and transport
- **Setup:** `production-trade`, Phoenicians with a galley in Eastern Med;
  build a unit in Palestine first if needed.
- **Steps:** load one land unit onto the galley, sail, land it; try to load
  two; try to move the landed unit again; end a galley away from friendly
  coast; try an ocean area with a galley.
- **Expected:** one land unit per ship (06.010); landed units can't move again
  this action (06.010); galleys can't enter oceans (06.014) and are lost at
  the end of the action away from a friendly coast; land units can't cross sea
  without ships (06.015); only empires with Rutters enter oceans under
  Option 16 (06.025). Landing on an enemy shore counts as an invasion (13.010).

### F6 (E) Leaders move with units only (06.008)
- **Steps:** try to move a leader alone, or with units from another area.
- **Expected:** refused; leaders left alone at the end of an action are lost.

### F7 (R) Remove disorder in Manoeuvre (06.029-06.031)
- **Setup:** an area of yours disordered at the start of the Manoeuvre (e.g.
  after D3).
- **Steps:** select the area with no moves planned → *Remove disorder in X*.
- **Expected:** offered only for areas you controlled when the Manoeuvre began
  and with enough units (06.030); policing removes one unit, the weakest (06.031).

### F8 (E) Strategist second pass (06.074)
- **Setup:** `conflict`, Celts' Strategist in Burgundy.
- **Expected:** after the first pass and its conflicts, a second pass is offered
  in which only units stacked with the Strategist may move.

### F9 (E) Undo a manoeuvre
- **Steps:** submit 3 moves, Undo.
- **Expected:** planner reopens with the 3 arrows; changing one and submitting
  gives one new entry; conflicts from the undone plan are gone.

---

## G. Conflict and the battle board (06.032-06.073)

### G1 (R) A normal battle
- **Setup:** `conflict`; Romans move Padania → Burgundy (no river), submit.
- **Steps:** *Which conflict first?* (if several) → *Open the battle board*;
  each side picks a card face-down; click shields to commit: held back →
  front → support → held back; read the live total; commit. Repeat rounds
  until one side is gone.
- **Expected:** attacker / defender columns, round number and modifiers in
  the header; your own card visible, the other face-down until both commit.
  Front line must be exactly half the committed units rounded up (06.036).
  Losses fall on weakest units first; survivors are set aside until everything
  is committed (06.042). Each round appears in the Combat tab. *Minimise* (Esc)
  shows the map; Orders brings the board back.

### G2 (E) Front line rules
- **Steps:** commit 3 units, put 1 in the front; then 3 in the front; then
  leave the front untouched.
- **Expected:** wrong front sizes are refused with "Put half the committed
  units, rounded up, in the front line: 2 of 3 (06.036)". Untouched, the
  engine's best front is used (AMBIG-6). Committing none is refused (06.034).

### G3 (E) Tactician redraw (06.033) and Strategist
- **Setup:** `conflict` — Romans' Tactician is in Padania; move with it.
- **Expected:** "Your Tactician may pick the card again" appears once per round,
  before committing; the Tactician box is only offered when one is in the area.

### G4 (R) Retreat
- **Steps:** at the retreat offer (06.046) choose destinations per unit kind,
  then *Retreat*; in another battle choose *Stand and fight*.
- **Expected:** lit areas are only adjacent areas you control with no other
  empire's units, enterable without transport. Units with nowhere to go show
  "nowhere to go: lost if you retreat". The retreat is logged with where
  each unit went.

### G5 (E) Fort, capital loss and control change
- **Setup:** attack an area with a fort, then a capital.
- **Expected:** fort bonus to the defender (06.051). Taking the capital: all
  saved money lost, half to the new controller (06.063); artefacts and fort go
  (06.061) — a Great Temple or canal stays under Option 16.

### G6 (E) Pursuit (Option 6) and Quick conflict (Option 13)
- **Setup:** `conflict` (Pursuit on); then a new room with Quick conflict.
- **Expected:** pursuit losses are taken automatically, weakest first (no
  button). Quick conflict is one round, committed vs. reserves (06.048).

### G7 (E) Who runs the defence
- **Setup:** attack a neutral kingdom (Option 10) and, separately, move into an
  area of your own other empire.
- **Expected:** a kingdom is defended by the nearest other player (06.050); a
  battle against your own empire is run by the next player. The battle board
  says who is deciding.

### G8 (E) Several conflicts, chosen order
- **Steps:** submit a plan with two conflicts.
- **Expected:** red-outlined areas; you choose which to fight first; after
  conflicts the Manoeuvre continues (or the Strategist pass).

### G9 (E) Undo a commit / a retreat
- **Steps:** commit, Undo (before the other side commits and after).
- **Expected:** the board reopens with your previous zones; the opponent's
  secret choice is not revealed by the Undo.

---

## H. Civilise (08.xxx)

### H1 (R) A full Civilise plan
- **Setup:** `artefacts` (Option 16).
- **Steps:** in the Civilise planner add parts in mixed order: play an artefact
  (blue Renaissance-type, then green on the map), promote a leader, urbanise,
  modernise; drop one with ✕; *End Civilise* / send.
- **Expected:** parts are listed in the rulebook order (cards, leaders, adopt,
  discard, modernise, disorder, urbanise, temples, homeland) whatever order
  you clicked; only legal options are offered, refused ones faded with the
  reason. The map previews the result. One `CIVILISE` log entry.

### H2 (E) Artefact prerequisites and limits
- **Expected:** prerequisites must be held first (08.022); age must fit (08.010);
  only one religion and one government per Civilise (08.011, 08.013); age 1
  religions only Pantheism, Hinduism, Judaism; marker counts limit plays
  (08.015, counts invented: AMBIG-2); Artist/Scientist needed in the area for
  some colours (08.019); in a Dark age a blue artefact needs a Scientist in its
  area (08.023).

### H3 (R) Draw a leader (random)
- **Steps:** plan a few parts, then *Draw a leader*.
- **Expected:** tooltip warns it sends the plan so far; after the draw, keep it
  in an area with your units or return it; "no leader" must be returned
  (08.027). Draws limited by the Leader number. Planning continues afterwards.

### H4 (E) Urbanise
- **Expected:** either 2 fertile areas or 1 other land area (08.042); no city in
  disordered areas; not for Barbarians; can't grow beyond the age's limit
  (08.044). A Builder adds one fort or city in its area (08.046) but not twice
  in the same city this action.

### H5 (E) Adopt, discard, homeland
- **Expected:** adopt only with no disordered area (08.031), only one adoption;
  discarding a faith follows 08.035; *Make the capital the homeland* only when
  the homeland is elsewhere and still controlled (08.049).

### H6 (E) Civilise marker not on an empire
- **Steps:** flip a loose Civilise marker.
- **Expected:** "This marker isn't on an empire: cards only."

### H7 (E) Undo a Civilise
- **Expected:** the planner reopens with the parts (except a leader draw, which
  is random and not restored). Undo after a draw: check you can't redraw for a
  different result in a way that gains an advantage — note what happens.

---

## I. Destiny

### I1 (R) Discard and draw
- **Steps:** pick cards in the hand tray, *Discard 2 and draw* (or *Keep my
  hand and draw*); if over the limit, *Discard down to N*.
- **Expected:** discard count button shows what you picked; you must reach the
  hand limit exactly. Option 7 Technology changes the limit by the number of
  Destiny takers (AMBIG-14).

---

## J. Deus Vult! and Heresy (Option 12 + 16, FG-5)

### J1 (R) Temples and religious value
- **Setup:** `deus-vult`.
- **Steps:** in Civilise, build a temple; try a second without and with a
  Religious leader; destroy a temple.
- **Expected:** one temple per area; one per Civilise, two with a Religious
  leader elsewhere (08.047); temples only in your land areas of a religion you
  follow. The Religion map mode shows them.

### J2 (E) Holy war and Defender vote
- **Expected:** only the Defender of the faith declares a holy war, replacing
  adopting (08.034); calling the vote against the Defender replaces
  discarding (08.037); votes are cast automatically (AMBIG-16). Faithful empires
  that didn't manoeuvre during a holy war lose 2 glory at its end (06.076).

### J3 (E) Heresy vote (02.013)
- **Setup:** play the Heresy artefact on a religious empire in Civilise.
- **Steps:** when that religion's next empire flips a marker, the action becomes
  a Vote: propose how many levels each faithful empire loses (or, with a
  Religious leader, simply remove the Heresy); every affected player votes.
- **Expected:** the proposal must add up to the required levels; only players
  of the religion vote; the result applies and the original action is replaced.
  Undo of the proposal reopens it prefilled.

### J4 (E) Religion powers before an action
- **Expected:** *Use a power first?* lists only powers this empire has
  (Christianity convert / disorder, Buddhism / Populist calm, Oracle,
  Satellites); *Go on to …* skips. Satellites charges $1 per card.

---

## K. Harvest and game end (FG-6)

### K1 (R) Harvest scoring and buying glory
- **Setup:** `endgame`, or any game with `endAfterTurn = 1`.
- **Expected:** each empire scores its glory icons (11.002-11.016), ties by
  Philosophers then seat order (11.005); *Buy glory?* shows the price per empire
  and the total; can't overspend.

### K2 (E) Hocking (11.019)
- **Expected:** sell glory for $5 each, at most one per undisordered city.

### K3 (R) Game end and ranking
- **Steps:** pass level 49 (endgame scenario) or reach the end option.
- **Expected:** *The game is over* with the reason and the ranking; ties broken
  by the most advanced empire (00.013). Private notes become visible.

---

## L. Undo, redo and plans (cross-cutting)

### L1 (R) Undo reopens the plan, Redo restores it
- **Steps:** for each plan type (markers, set-up build, Production, manoeuvre,
  commit, retreat, Civilise, trade settle, heresy proposal, sub-deck,
  cadence): submit, Undo, check the panel shows the same plan with the
  "restored" note, then Redo.
- **Expected:** Redo gives exactly the submitted result; editing the restored
  plan and submitting replaces it.

### L2 (E) Undo across players
- **Setup:** hotseat; player A submits, then player B acts; A presses Undo.
- **Expected:** the platform's undo rules apply (shared undo history); no
  state where A's plan is restored but B's later action is still applied.

### L3 (E) Unsent plan survives what it should, and only that
- **Steps:** plan a manoeuvre without submitting; switch map mode, resize,
  pop out a panel, then let another player's action arrive (2 browsers).
- **Expected:** local plan survives UI changes; it resets when the game moves
  on (new history entry), without a crash.

### L4 (E) Double click / slow server
- **Steps:** click *Finish building* or *Submit* twice quickly.
- **Expected:** buttons are disabled while submitting; one log entry only.

---

## M. Map data (CE map)

### M1 (R) CE map game start
- **Setup:** normal game, map *CE world map* (deck switches to CE cards).
- **Expected:** start areas of CE cards are lit; islands are visible and
  clickable; rivers are drawn along borders.

### M2 (E) Scenario + CE map
- **Setup:** options: choose map *CE* first, **then** a scenario.
- **Expected:** the scenario plays on the sample map with its empires.
  Watch out: the scenario switches the map back to sample but the deck stays
  CE, so the scenario's sample-card empires may be **missing**. If you see no
  empires, that's a bug (the room should also switch the deck).

### M3 (E) Known map judgement calls
- Check AMBIG-1 in RULES.md: island terrain, religious sites, Japan / Ireland /
  Sumatra regions, Clarion–Galapagos borders. Report any area that looks wrong
  with its name and the neighbour.

---

## N. Chronicle (export brief, chapters, entity tags)

The chronicle never affects the rules. The brief is built by
`chronicleExport` (src/chronicle.ts) from the world pack
(src/chronicleWorldPack.ts), the narrative feed rebuilt by replay
(src/chronicleFeed.ts) and the chapters' tagged scenes; a pasted reply is
read by `parseChronicleReply` (src/chronicleReply.ts). Use a real room for
anything that copies the brief: it rebuilds the whole game from its start,
which the play-test page (whose cases start mid-game) can't do. The follow
pages (view/chronicle/: one per person, empire, place, thing or thread, the
index and its search, retellings) read only stored chapters, so their cases
work anywhere once two chapters with tagged scenes are posted (N2).

### N1 (R) One chapter brief that carries the reference as it grows
- **Setup:** hotseat room, 3 players, `endAfterTurn = 4`; play to turn 2 or
  later, write a note, and move a stack then Undo it.
- **Steps:** before the first chapter, Chronicle tab → *Or write the chapter
  in one pass* (it reads *Copy chapter brief* when no annals or story are
  waiting); paste it in an editor. Post a chapter (N2), play on into a new
  area, then copy it again. Then click the links *Starting a new Claude
  chat? Copy the brief with the whole reference so far* and *Copy full pack*.
  (The two-pass buttons above it are N13.)
- **Expected:** there is one main button; its token estimate shows after
  copying. The first brief's *Reference* section is *The reference so far*:
  the chronicler's instructions, *Reading the game record*, and only the
  cards, units, leaders, artefacts and map areas (with neighbours and
  regions) the game has brought into play — no card still in a hand. The
  second brief's is *New reference since the last chapter*: only entries new
  since the chapter (the new area and its neighbours, a newly played card),
  plus a line listing the earlier ones by id as given; it tells Claude to
  ask for anything else by id. The *new Claude chat* link copies the same
  brief with *The reference so far* in full and nothing assumed given; *Copy
  full pack* copies the whole pack (every card and area). The rest of the
  brief, in order: *How to reply* (one JSON object in a ```json block, the
  strict keys, ids, `[Name](id)` links), *The notebook*, *The story so far*,
  *The last chapters, in full*, *Earlier scenes of who and what appears now*
  (once older chapters have scenes), *What happened since*, *The full record
  since the last chapter* (`jsonl`), *The rulers' notes*, *Moves taken back*,
  *Table talk* (the room's chat, oldest first), *The world now*, *Ids in
  play*. Copying twice gives the same text; the second copy is quick. With
  chat off, the tab says there is no table talk.

### N2 (R) Paste a JSON chapter
- **Steps:** give the brief to Claude; paste its whole reply (a ```json
  block with title, summary, segments, notebook) into *Post the next
  chapter*.
- **Expected:** the tab says how many scenes and that there is a summary,
  and that the notebook will be replaced; *Add chapter* posts it; the
  chapter shows its scenes' text (datelines in italics) and the notebook is
  the reply's. The next brief sends this chapter in full and, once two newer
  chapters exist, only its summary.

### N3 (E) Free text, bare JSON, and a reply that really is broken
- **Steps:** paste `# A Title`, some prose, a line `## Notebook` and a
  notebook; post it. Then paste a JSON chapter with no ``` fence at all
  (bare, as Claude sometimes sends it). Then paste one whose JSON is cut
  short, and one whose `segments` are all empty.
- **Expected:** the first posts as before (title, text, notebook replaced).
  The bare JSON is read like a fenced one (scenes counted, title filled in).
  The cut-short one shows in red "Can't add this yet: The JSON doesn't
  parse … line L, column C, near …", and the empty one "… has no scenes";
  *Add chapter* stays off for both. If the game refuses a post, the tab says
  so in red and keeps the paste.

### N4 (E) Entity tags: game ids checked, invented ids registered by use
- **Steps:** in a JSON reply, tag a scene with an empire, a leader and an
  area from *Ids in play* / the reference, a new `char:<slug>` linked in the
  text as `[Name](char:slug)`, a `thread:<slug>` named only by a notebook
  bullet (`- **The Three Dawns** — …` for `thread:the-three-dawns`), a
  `motif:<slug>`, plus `empire:nope` and a `char:ghost` named nowhere.
- **Expected:** a warning lists *Unknown entity ids: empire:nope*; another
  says *No name anywhere for char:ghost*; the linked and notebook-named ids
  are not reported; `motif:` is stored as `thread:`; the chapter still posts;
  a leader who has left the map is not reported.

### N5 (R) Follow a person, place or thing
- **Setup:** two chapters posted from JSON replies (N2) whose scenes tag the
  same leader, empire and area, and link a name in the text as
  `[Name](leader:l…)`.
- **Steps:** in *The chronicle*, click a linked name in a scene's text; then
  a chip under a scene; use ← and →.
- **Expected:** each opens that entity's follow page: its name, kind and id,
  what the notebook says about it, *Also called* (other link texts), then a
  timeline in game order (turn, age, dateline, "from <chapter>") of its
  scenes, with the events about it no scene narrates shown greyed between
  them; *Appears with* lists the entities most often in its scenes, with
  counts, each opening its own page. ← and → step back and forward through
  the pages; *Chapters* returns to the chapters. Works in the map table's
  Chronicle tab and in the tabbed view.

### N6 (R) A player's notebook edit reaches the next brief
- **Steps:** *Chronicle notebook* → *Edit notebook*, add a table preference,
  save; copy the brief.
- **Expected:** the log says the notebook was updated; the brief's *The
  notebook* is the edited text.

### N7 (E, 2 browsers) Private notes
- **Setup:** Live room, *private notes* on; player A writes a private
  note, player B a public one; each copies the brief.
- **Expected:** during the game B doesn't see A's private note anywhere
  (the log says "made a secret choice"; B's brief has neither its text in
  *The rulers' notes* nor in the record, which shows only that a private
  note was written). A's own brief has it, marked *[private]*. After the end
  (K3) every brief includes all notes.

### N8 (E) Undone moves in the brief
- **Steps:** move a stack, Undo it, move it elsewhere; copy the brief.
- **Expected:** *Moves taken back* names the first move; in the record its
  line carries `"takenBack":true` with what it changed, followed by the move
  that stood.

### N9 (R) Threads as entities
- **Steps:** post a chapter whose scenes tag `thread:<slug>` (one listed in
  the notebook with its id, one only as a notebook bullet `**Name**`, one as
  `motif:<slug>`); open each from a scene chip.
- **Expected:** no warning for any of them; each has a follow page named
  from its link text or notebook line, kind *Story thread*, with its scenes
  in game order; `motif:` ids show as `thread:`. The brief asks Claude to
  give threads and motifs `thread:` ids and link them `[Name](id)`.

### N10 (R) The index and its search
- **Steps:** *Index*; click each group (People, Empires, Places, Items,
  Threads, Players); type part of a name, then part of an id (`area:`), in
  the search box.
- **Expected:** each group shows how many entities it has and lists them by
  number of scenes (most first) as chips with the count; invented characters
  are under People. The search matches any entity of the game by name or id,
  scenes or not, and each result opens its follow page. Back (←) returns to
  the index.

### N11 (R) Tell it as one story
- **Steps:** on the follow page of an entity with scenes in both chapters,
  *Tell it as one story*; paste the brief to Claude; paste its reply (`#
  Title`, then the account) into the box and *Keep this retelling*.
- **Expected:** the brief has the chronicler's guide, the entity's notebook
  entry, all its scenes in game order with chapter and dateline, its events,
  reference for it and those with it, and asks for one Markdown account
  that contradicts nothing. The kept retelling shows above the timeline, with
  its links clickable; the log says a retelling was kept; nothing on the
  board changes, and Undo removes it.

### N12 (R) Out of date, and the update
- **Steps:** after N11, post a chapter with a new scene tagging the same
  entity; open its page; *Update the retelling*; paste Claude's reply; keep it.
- **Expected:** the retelling is marked *out of date: 1 newer scene(s)*.
  The update brief carries the previous retelling and only the new scene
  (not the old ones). Once kept, the mark is gone.

### N13 (R) Two passes: the annals, then the story
- **Setup:** a real room with a round played since the last chapter.
- **Steps:** Chronicle tab → *Copy annals brief (1 of 2)*; give it to
  Claude; paste its JSON reply (`entries`, `ledger`) in the chapter box and
  *Add annals*. Then *Copy story brief (2 of 2)*; give it to Claude; paste
  the chapter and *Add chapter*. Repeat once with *Starting a new Claude
  chat? Copy the story brief with the guide and the story so far*.
- **Expected:** the annals brief carries one round's record and asks only
  for annals, readable without knowing the game; a reply with game words or
  a missed event is refused with *Copy a fix request for Claude*. Once
  added, the annals show on the Annals page and the annals button moves on
  to the next round (or goes away). The story brief carries the annals, their
  ledger, the notebook, identities and the rulers' notes of those turns, and
  no game record, battles, table talk or world. *Add chapter* says it covers
  events to the annals' last event; under the chapter, *The annals this
  chapter was told from* opens them, and *Copy story brief* goes away. Undo
  removes the annals or the chapter.

### N14 (R) The full annals brief, every unwritten turn at once
- **Setup:** a real room with two or more rounds played and no annals yet
  (or annals a few rounds behind).
- **Steps:** Chronicle tab (or the Annals page) → *Copy full annals brief
  (all N unwritten turns)*; give it to Claude; paste its JSON reply and *Add
  annals*.
- **Expected:** the button shows only when more than one turn is unwritten,
  and counts them. The brief covers every event from the annals' end to now,
  with a line asking for each turn in order with its own year. The pasted
  reply is read against that whole stretch: *Add annals* says it goes to the
  last event, and once added the annals buttons go away (nothing left). A
  reply to the ordinary one-round brief still adds just that round.

### N15 (R) Write all missing annals
- **Setup:** a real room with Claude on (the server's key set), two or more
  rounds played and the annals behind.
- **Steps:** Chronicle tab (or the Annals page) → *Write all missing annals
  (N turns)*; stay in the game.
- **Expected:** the button turns into *Writing all missing annals… (N turns
  left)*; the annals arrive one round at a time, the count going down, until
  they are up to date and the button goes away. Leaving the game stops the
  chain after the round in flight; pressing the button again carries on.

### N16 (R) Write all missing chapters, and the full chapter brief
- **Setup:** as N15, with chapters two or more rounds behind.
- **Steps:** Chronicle tab → *Write all missing chapters (N turns)*; stay in
  the game. Separately, with N turns untold, look at the chapter copy
  button.
- **Expected:** chapters arrive one round at a time, the button counting
  down (*Writing all missing chapters… (N turns left)*), until they are up to
  date. The copy button reads *Copy full chapter brief (all N unwritten
  turns)* (or *Or write the chapter in one pass (all N unwritten turns)*
  beside the annals buttons), and the story brief names how many turns of
  annals it tells.

### N17 (R) Clear the chapters, keep the annals
- **Setup:** a room with annals and at least one chapter.
- **Steps:** Chronicle tab → *Clear chapters, keep annals* → *Yes, clear the
  chapters*; then Undo.
- **Expected:** the chapters, retellings and notebook go; the Annals page,
  its ledger, the wiki's articles and the notes stay; *Copy story brief*
  offers every annal again. *Clear all* still clears the annals too. Undo
  brings the chapters back.

---

## O. Card events (rules version 7, own moments only)

Events are played from the Orders panel at your own moment: the Civilise
planner, the Destiny panel, under the Production build plan and in Start
empire. Only legal targets appear as buttons; an event with a second choice
(Land Reforms, Freikorps, Chaos on an area with two artefacts) shows that
row once the target is picked. Checks that "pick a card" (08.004) show the
card's value in the log.

Inside the Civilise planner and the build plan (Production, the set-up
build) an event **joins the plan** like any other part: it shows in the plan
list, can be dropped again, the preview includes it, and the whole plan is
sent as one action with one log entry. In a build plan events always run
after upkeep and before every build. An event that picks a card (the
disasters, Colonial Taxes…) can't be previewed: its button says so and
playing it sends the plan so far with it. Destiny and choosing the empire to
start have no plan, so events there play at once.

### O1 (R) Money events in Civilise
- **Steps:** Egyptians civilise; Gold Mine (c93) on the Egyptians, Top
  Stocks! (c144) on the Phoenicians, Inflation (c21), then look at Merchant
  Fleet (c14)'s targets. Drop Gold Mine from the plan, add it again, then
  send the plan.
- **Expected:** each event appears in the plan list and nothing is sent
  until the plan is; one log entry. Gold Mine +30 (doubled in Civilise); Top Stocks! doubles;
  Inflation halves every treasury (.5 up); Merchant Fleet offers only the
  Phoenicians, 5 per ship at sea.

### O2 (R) Disasters: pick a card less the leaders
- **Steps:** Tsunami (c101) on the Eastern Mediterranean; Urban Riots (c59)
  on the Sumerians; look at Equine Fever (c26) and Volcano (c80) targets.
- **Expected:** Tsunami only on held seas and the galley is lost (min 1);
  Mesopotamia drops to a level-1 city and is disordered; Equine Fever only
  where there is cavalry, Volcano only on held mountains.

### O3 (R) Chaos, Land Reforms, Vital Heir
- **Steps:** French civilise; Chaos (c68) on an artefact's area; Land Reforms
  (c91) on the French (they hold Revolution and Normandy is disordered); Vital
  Heir (c2) on the French.
- **Expected:** the artefact goes and its empire loses a level; Land Reforms
  asks *Discard Revolution* or *Remove all disorder*; cities grow one level,
  to one past the age's limit (Burgundy 5 → 7).

### O4 (R) Glory events
- **Steps:** Germans civilise; Glorious Pity (c34) on the 55-glory player,
  Alms for the Poor (c151), The sun never sets (c96) on the United States.
- **Expected:** 55 → 57; each player gives 2 to everyone below them; 1 glory
  per region with a land area.

### O5 (R) Heimat and Freikorps
- **Steps:** Heimat (c157) on Nubia; Freikorps (c155) on the Egyptians.
- **Expected:** Heimat offers only your own land areas and moves the
  homeland; Freikorps offers the land units the Egyptians may build, places
  one in each calm city area and adds an elite marker.

### O6 (R) Production events
- **Steps:** Egyptians produce; Brilliant Financier (c107), Bumper Harvest
  (c58), Patrie en Danger (c145), Mass Mobilisation (c97), then plan builds.
  Next Production: plan builds first, then add an income event.
- **Expected:** income added again / land income without cities added;
  prices halve; no per-area limit; Gold Mine is offered at 15. An income
  event added after planned builds still counts (the plan puts events before
  builds); once builds were sent, income events are refused ("before
  building anything").

### O7 (R) Start empire events
- **Steps:** Time Ripple (c24) on yourself before choosing; start; in the
  set-up build Brilliant Birth (c95), Prodigy (c153), Mercenaries (c3).
- **Expected:** cards one age outside their range become startable; +2
  levels; Prodigy refused for the first empire of the game.

### O8 (R) New Administrator in Destiny
- **Steps:** New Administrator (c86) on the Egyptians, then draw.
- **Expected:** the hand fills to 9.

### O9 (E) Events not built yet, other players' moments
- **Steps:** look at Plague (c102) and Counterspy (c22); switch seat while the
  Egyptians civilise.
- **Expected:** "no effect in this version yet" (still playable and
  discarded); nobody else gets event buttons.

---

## Suggested 45-minute run

1. B1, C1, C2, C3 (opening, hotseat, 2 players) — 10 min.
2. D1, D2, then E1 (production-trade) — 10 min.
3. F1, F2, F4, G1, G2, G4 (conflict) — 15 min.
4. H1, H3 (artefacts) — 5 min.
5. L1 on whichever plan you just made, then A3 and A4 — 5 min.

The edge cases (E) are for a second session, grouped by scenario so you can
stay in one room per group.
