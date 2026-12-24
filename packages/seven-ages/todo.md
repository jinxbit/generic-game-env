# 7 Ages — deferred features

Things agreed but deliberately left for later. Each item says what it is and
what stands in for it today. Remove an item when it ships.

- **Choose the top counter of a stack.** Let a stack's owner choose which of
  its units is on top (the one counter the other players see). Deferred: for
  now the top is always the last unit to move or be built into the area
  (`GameData.stackTops`, `arrived` / `settleStackTops` in engine/query.ts).
- **Card play: the rest of the events.** Rules version 7 runs 41 CE events
  at the player's own moments (Civilise, Destiny, own Start empire and
  Production; engine/cardEvents.ts). The user chose "own moments only for
  now" (2026-12-06). Still to do, card by card in data/cards/ce/events.ts
  `DEFERRED_EVENTS`:
  - *Not at an own moment* (94 cards): cancels, reactions, ∞ during others'
    actions, Harvest/Free progress/marker/Trade/conflict timings. Needs a
    reaction model — the approved concept's layers (folded into secret steps,
    armed standing orders, live checkpoint windows) or pause-at-trigger.
  - *Only harms its target* (Something's Fishy, Drought, Fruits de Mer): need
    another player's Production; the first and last also need sea income.
  - *Secret exchange* (assassinations c9/c19/c116, Uprising c45/c65,
    Counterspy c22, Kismet! c7, Lateral Thought c124): a prompt for the other
    side or card-by-card draws.
  - *More engine work*: New Dynasty (c1), Official Enquiry (c4), New World
    (c16), Near Enough (c23), Tribute (c27), Maestro (c53), Flood (c63, river
    chain to the sea), Currency Crisis (c74), Vizier (c92/c143), Plague (c102,
    chain with other players choosing), Defector (c103), Gods' Favourite
    (c108), Anschluss (c112), Hidden Treasure (c133), Reform the Army (c146),
    Cabinet Reshuffle (c148), Union (c154), The king is dead (c159).
  - Exotic Artefact (c6) needs a choice on the artefact play itself.
- **Censure.** The engine refuses `CENSURE` (it isn't modelled), so the table
  offers no button for it. Pursuit losses need none: the engine takes them
  automatically, weakest first.
- **Perfectly smooth map zoom.** Today a mouse-wheel notch glides (an eased
  target, ~120 ms) and a trackpad follows 1:1, but every frame still resizes
  the drawing (its width), so the browser lays out and re-rasterises the whole
  SVG, and the level of detail switches at fixed zooms (1.3×, 2.75×) once the
  wheel stops, so tokens and labels pop. The rest, about 1–2 days: zoom by one
  GPU transform (`translate3d` + `scale`) on a wrapper during the gesture and
  commit the width and scroll only when it settles (the scroll maths, hover
  and click hit-testing all have to agree with the transform
  in between); crossfade the detail levels from a `--z` CSS variable instead of
  switching them; non-scaling strokes for borders. If that still stalls on a
  busy map, the next step is drawing the map to a canvas — a much bigger
  change.
- **Minimap (removed for now).** The map table had a minimap of the whole
  world (bottom right) with the visible part outlined, click to pan there. It
  was taken out to keep the table uncluttered; it could come back later —
  e.g. as a layer toggle or tucked into the zoom controls (the old component
  is in git history: `Minimap` in `view/Board.tsx`, with the `view`/`measure`
  tracking of the visible rectangle).
- **Path choice in a Manoeuvre.** Moving "to an area" (and the map's arrows)
  always takes the cheapest path the rules accept (`destinations` in
  view/movePlanner.ts). Choosing another route — around a conflict, or
  through an area on purpose — isn't offered yet.
- **Saxon ships in the planner (c23).** From rules version 10 the Saxons
  carry 2 land units per ship in age 2 and the planner finds that when the
  whole stack moves together, but its split "ship carries …" routes and Load
  buttons still pair one land unit per ship.
- **Other unit moves through the Manoeuvre planner.** Christianity's
  conversion move uses it (useMovePlan source 'christianity'). Retreats
  after a conflict round (06.046) would fit next: each unit picks one
  adjacent area from the rules' own list. Placements (Union, free or
  captured units) add units rather than move them, so they suit the build
  planner better.
- **Card names in the log.** Card names in the game log have no tooltip;
  elsewhere (hand, Orders panel, trade table) hovering a card shows its text
  (view/table/CardTip.tsx).
- **Build reasons in the old ActionPanel layout.** The old ActionPanel
  layout doesn't say why a build is unavailable; the Orders panel does.
- **Joining and leaving a running game.** Approved by Lior 2026-12-24, to be
  one of the last things built. Full design, with the bot trial behind it:
  https://claude.ai/artifact/3ySzcLj3zVG3C5gGfTcY8G. Today a player can only
  concede (`engine/leave.ts`), which discards their empires, and nobody can
  join after the start. In short:
  - *Leaving.* The seat outlasts its player: played, away (its player comes
    back), open (anyone may take it over) or ended (as Concede today). An away
    or open seat is quiet: it takes no actions, can't be a trade partner,
    passes on cards and votes no, and still progresses and scores.
  - *Combat against a quiet seat* uses the existing rules for a defender whose
    player can't decide (Lior's caveat): neutral kingdoms (06.050, the nearest
    other player) or your own empire (06.032, the next player). Both are in
    `sidePlayer`, engine/conflict.ts. Suggested: the kingdom rule, skipping
    quiet seats; the engine picks the units only if nobody but the attacker
    is left.
  - *Joining.* The printed rule (p. 4): 7 cards, a free colour, the last
    player's glory. Added: they arrive at the next turn start, may start as
    many empires as the player with the fewest has, hold at least two cards
    that can start now, and always get a full colour, an extra one if the
    box's 21 sets are used up. Units per set and artefact counts stay limited.
  - *Technical.* Genesis is built from the room's current `players` rows, so
    the starting roster must be frozen first (a migration). Then two logged
    framework entries (`JOIN`, `SEAT`), quiet answers through
    `nextForcedAction`, a `seat` Edge Function, and a new rules version.
  - *Order.* Step away and come back (no migration); new seats, hot seat
    first; joining online and taking over a seat.
  - *Confirm when starting.* Whether empires score while away, how many
    empires a newcomer may start at once, and who lets them in.

## Phone / no-hover

The Orders panel is meant to play the whole game without the map or a mouse
(and so on a phone). What still needs a hover today:

- **Tap to show cards.** Area, empire, player and production cards open on
  hover only; on a phone a long press (or a small ⓘ beside the button) should
  open them, and a tap choose.
- **Visible disabled reasons.** Why a button is greyed (builds, actions) is in
  its tooltip; show it inline when there is no hover.
- **Pinned area card.** A way to keep an area's card open while choosing.
- **Hand-card text.** A card's full text (special, artefact, event) is only in
  its tooltip (view/table/CardTip.tsx) — in the hand tray and in the Orders
  panel's card buttons alike, which open no details panel when picked. On a
  phone it needs tap-to-show.
- **Retire the fallback fields.** Once every action has its own buttons, drop
  the generic typed-id forms (ActionPanel's fallback).

## Empire specials — in progress

The CE cards' specials, as structured data instead of text. Plan:

1. Classify every special's clauses into recurring families
   (`data/cards/ce/specialFamilies.ts`, printed by `scripts/listSpecials.ts`).
2. One hand-written table keyed by card number (`data/cards/ce/specials.ts`)
   gives each card typed fields (`EmpireSpecials`, types.ts).
3. The engine applies each family once, where its rule happens, reading the
   specials through `specialsOf` (engine/query.ts).
4. Rules version 2 turns them on (`GameData.specials`); version 1 stays
   registered, so games started before keep replaying without them.
5. The view marks which parts of each card's special are in force.
6. Specials that need a choice the engine can't make yet, or whose reading is
   unclear, stay as text: listed below and in RULES.md (AMBIG-17).

Status (2026-12-06): steps 1-6 done; tests in
`src/__tests__/empireSpecials.test.ts`. 161 cards, 325 clauses: 142 cards fully
in force, 15 partly, 4 text only. Remaining — text only, each needs a player
choice or a rule the engine doesn't model yet (RULES.md, AMBIG-17):

- c5 Hellenes, c159 Novgorod: may start with democracy (needs a set-up choice).
- c9 Phoenicians: pay 1 per unit to force a retreat before conflict.
- c14 Celts: a spear or archer rides along with a chariot.
- c23 Saxons: 2 land units per ship in age 2 (their ship cost runs).
- c46 Hapsburgs: the marriage marker.
- c84 Vietnamese: retreat before conflict when defending.
- c89 Papal States, c148 Tibet: promote Il Papa / the Dalai Lama once per age.
- c98 Pirate State: a prize ship or 3 money after a sea win.
- c99 Free State, c162 Successor State: inherit the converted empire's special — and its set-up level, trade number and glory categories ("same as the start area empire"); they use the printed values for now (RULES.md AMBIG-18).
- c151 India: may also start in age 6 when all its start areas are held by an empire with no capital or a disordered one.
- c50 United States: may also start in age 5 when the start area's capital is outside North America.
- c109 Assassins: assassination during Civilise.
- c114 Numidians: swap cavalry into a trade partner's capital.
- c125 Visigoths: Alaric at sea goes to Dacia.
- c140 New Zealand: ocean income 3 (sea/ocean income isn't modelled).
- c151 India, c152 Pakistan: disorder an adjacent area at set-up.
- c154 Iran: adopt a religion after set-up.
