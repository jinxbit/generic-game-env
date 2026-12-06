# 7 Ages — deferred features

Things agreed but deliberately left for later. Each item says what it is and
what stands in for it today. Remove an item when it ships.

- **Choose the top counter of a stack.** Let a stack's owner choose which of
  its units is on top (the one counter the other players see). Deferred: for
  now the top is always the last unit to move or be built into the area
  (`GameData.stackTops`, `arrived` / `settleStackTops` in engine/query.ts).
- **Card play: events and armed reactions.** From the approved desktop
  concept: buttons for a card's own moment in the Orders panel; cards folded
  into the shared secret steps (trade, conflict) instead of separate prompts;
  armed reactions that the server fires when their trigger happens; checkpoint
  windows in live games so others can react; any-time cards resolving at the
  next safe point. Today events are logged but not resolved (RULES.md).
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
- **Tooltips on touch screens.** Hover cards need a hover; on a phone a long
  press could open them (and a tap choose), or a small ⓘ beside an area
  button. Not built yet.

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
- c99 Free State, c162 Successor State: inherit the converted empire's special.
- c109 Assassins: assassination during Civilise.
- c114 Numidians: swap cavalry into a trade partner's capital.
- c125 Visigoths: Alaric at sea goes to Dacia.
- c140 New Zealand: ocean income 3 (sea/ocean income isn't modelled).
- c151 India, c152 Pakistan: disorder an adjacent area at set-up.
- c154 Iran: adopt a religion after set-up.
