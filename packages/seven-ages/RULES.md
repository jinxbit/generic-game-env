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
Card events and specials beyond the rules are kept as text on the card.

## AMBIG list — choices the implementation made

- **AMBIG-1 (map) — digitised.** The CE world map is now data
  (`data/maps/ce.ts`, 341 areas, 943 borders), traced from the VASSAL module's
  map image by a seeded watershed plus a manual pass. Pick it with the `map`
  option. Scenarios and tests keep the schematic sample map. Areas can hold
  several religious sites (`religiousSites`, read through `siteReligions`).
  Items to check against the printed map:
  - terrain on tiny islands: Kurile Islands and Maldives are jungle, Crete is mountain;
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
  so the counts in `data/artefacts.ts` are invented.
- **AMBIG-3 (sample cards).** The `sample` card set is invented and placed on
  the sample map, so the game is playable without the real map. The real deck
  is the `ce` set.
- **AMBIG-6 (conflict).** The front line is picked automatically, and losses
  fall on the weakest units first. The rulebook leaves both to the owner.
- **AMBIG-12 (temple glory).** The glory table (p.16) was read from the
  PDF's text layer. Its two-empire row reads 1/1, so with two empires of a
  religion each scores 1. Check this against the printed table.
- **AMBIG-14 (Technology, Option 7).** Only markers showing Destiny count as
  "takers" for the technology limit. A Wild card used as Destiny isn't known
  in advance, so it doesn't count.
- **AMBIG-15 (event timing).** Only events timed for Civilise and Destiny are
  offered. Out-of-turn timings, such as during another player's action, aren't
  offered yet.
- **AMBIG-16 (Defender of the faith vote).** Votes are cast automatically:
  every empire of the religion except the defender votes against, the defender
  votes for, and each undisordered religious site adds a vote for its
  controller's side.
