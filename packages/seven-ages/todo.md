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
