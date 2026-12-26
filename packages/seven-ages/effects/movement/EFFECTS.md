# Moving

Every rule of the Manoeuvre's movement, and the test cases that show it: how far each unit goes, what the land costs, leaders, ships and what they carry, coasts, canals, Galleys, aircraft, going past other empires, crossing arrows, and who stays behind.

The effects are written from the rulebook (7 Ages CE living rules, 13 May 2026: "4. Manoeuvre", Movement, and the leader types), from the Terrain Effects Chart and the crossing arrows printed on the map, and from Lior's rulings, never from the program, so that a case can catch the program doing something else. Where the rules can be read more than one way, the effect says which reading it is (AMBIG numbers are in [the rules notes](../../RULES.md)).

What is not here: the battles after the movement, retreats, landing units' effect on a battle and Marines are in [the combat list](../combat/EFFECTS.md); Paved roads, Railways, Rutters, the Great Canal, Peace treaties, the World war's second movement and the United Nations' censure in [the artefacts' list](../artefacts/EFFECTS.md); cards that change a movement are with the event cards, one empire's own rules with the empires, and removing disorder with disorder.

"In the game" is what the counters and the chart say in the game's own data. The tests fail when that changes: look at the effects and cases below it again, then copy the new text here. The Cases column fills itself in.

## How far units go

A counter's movement points, the same in all three shades. An area is entered only with enough points left to pay for it.

### Spear

In the game (`spear`): “movement 2”

| Id | What must be true | Cases |
| --- | --- | --- |
| PTS-1 | It has 2 movement points. | PTS-1a |

### Rifle

In the game (`rifle`): “movement 2”

| Id | What must be true | Cases |
| --- | --- | --- |
| PTS-2 | It has 2 movement points. | PTS-2a |

### Sword

In the game (`sword`): “movement 2”

| Id | What must be true | Cases |
| --- | --- | --- |
| PTS-3 | It has 2 movement points. | PTS-3a |

### Motorised infantry

In the game (`motorised`): “movement 3”

| Id | What must be true | Cases |
| --- | --- | --- |
| PTS-4 | It has 3 movement points. | PTS-4a |

### Archer

In the game (`archer`): “movement 2”

| Id | What must be true | Cases |
| --- | --- | --- |
| PTS-5 | It has 2 movement points. | PTS-5a |

### Cannon

In the game (`cannon`): “movement 2”

| Id | What must be true | Cases |
| --- | --- | --- |
| PTS-6 | It has 2 movement points. | PTS-6a |

### Catapult

In the game (`catapult`): “movement 2”

| Id | What must be true | Cases |
| --- | --- | --- |
| PTS-7 | It has 2 movement points. | PTS-7a |

### Artillery

In the game (`artillery`): “movement 2”

| Id | What must be true | Cases |
| --- | --- | --- |
| PTS-8 | It has 2 movement points. | PTS-8a |

### Chariot

In the game (`chariot`): “movement 3”

| Id | What must be true | Cases |
| --- | --- | --- |
| PTS-9 | It has 3 movement points. | PTS-9a |

### Knight

In the game (`knight`): “movement 3”

| Id | What must be true | Cases |
| --- | --- | --- |
| PTS-10 | It has 3 movement points. | PTS-10a |

### Light horse

In the game (`ltHorse`): “movement 3”

| Id | What must be true | Cases |
| --- | --- | --- |
| PTS-11 | It has 3 movement points. | PTS-11a |

### Tank

In the game (`tank`): “movement 4”

| Id | What must be true | Cases |
| --- | --- | --- |
| PTS-12 | It has 4 movement points. | PTS-12a |

### Horse archer

In the game (`hsArcher`): “movement 3”

| Id | What must be true | Cases |
| --- | --- | --- |
| PTS-13 | It has 3 movement points. | PTS-13a |

### Horse artillery

In the game (`horseArtillery`): “movement 3”

| Id | What must be true | Cases |
| --- | --- | --- |
| PTS-14 | It has 3 movement points. | PTS-14a |

### Galley

In the game (`galley`): “movement 3”

| Id | What must be true | Cases |
| --- | --- | --- |
| PTS-15 | It has 3 movement points. | PTS-15a |

### Cruiser

In the game (`cruiser`): “movement 5”

| Id | What must be true | Cases |
| --- | --- | --- |
| PTS-16 | It has 5 movement points. | PTS-16a |

### Ship-of-the-line

In the game (`shipOfTheLine`): “movement 4”

| Id | What must be true | Cases |
| --- | --- | --- |
| PTS-17 | It has 4 movement points. | PTS-17a |

### Battleship

In the game (`battleship`): “movement 6”

| Id | What must be true | Cases |
| --- | --- | --- |
| PTS-18 | It has 6 movement points. | PTS-18a |

### Fighter

In the game (`fighter`): “movement 5”

| Id | What must be true | Cases |
| --- | --- | --- |
| PTS-19 | It has 5 movement points. | PTS-19a |

### Bomber

In the game (`bomber`): “movement 7”

| Id | What must be true | Cases |
| --- | --- | --- |
| PTS-20 | It has 7 movement points. | PTS-20a |

### Elephant

In the game (`elephant`): “movement 2”

| Id | What must be true | Cases |
| --- | --- | --- |
| PTS-21 | It has 2 movement points. | PTS-21a |

### Nuke

In the game (`nuke`): “movement 9”

| Id | What must be true | Cases |
| --- | --- | --- |
| PTS-22 | It has 9 movement points. | PTS-22a |

### Star Wars

In the game (`starwars`): “movement unlimited”

| Id | What must be true | Cases |
| --- | --- | --- |
| PTS-23 | It goes any distance, anywhere on the map, in one move. | PTS-23a |

## What it costs

### Fertile land

In the game (`fertile`): “movement cost 1”

| Id | What must be true | Cases |
| --- | --- | --- |
| CST-1 | Entering it costs a land unit 1. | CST-1a |

### Forest

In the game (`forest`): “movement cost 1”

| Id | What must be true | Cases |
| --- | --- | --- |
| CST-2 | Entering it costs a land unit 1. | CST-2a |

### Jungle

In the game (`jungle`): “movement cost 2”

| Id | What must be true | Cases |
| --- | --- | --- |
| CST-3 | Entering it costs a land unit 2. | CST-3a |

### Mountain

In the game (`mountain`): “movement cost 2”

| Id | What must be true | Cases |
| --- | --- | --- |
| CST-4 | Entering it costs a land unit 2. | CST-4a |

### Steppe

In the game (`steppe`): “movement cost 1”

| Id | What must be true | Cases |
| --- | --- | --- |
| CST-5 | Entering it costs a land unit 1. | CST-5a |

### Tundra

In the game (`tundra`): “movement cost 2”

| Id | What must be true | Cases |
| --- | --- | --- |
| CST-6 | Entering it costs a land unit 2. | CST-6a |

### Desert

In the game (`desert`): “movement cost 1”

| Id | What must be true | Cases |
| --- | --- | --- |
| CST-7 | Entering it costs a land unit 1. | CST-7a |

### Everywhere

| Id | What must be true | Cases |
| --- | --- | --- |
| CST-8 | Ships and aircraft pay 1 for each area, whatever the land, sea or ocean. | CST-8a |
| CST-9 | A unit with fewer points left than an area costs can’t enter it. | CST-9a |
| CST-10 | Rivers and crossing arrows cost nothing more. | CST-10a |

## Going from area to area

| Id | What must be true | Cases |
| --- | --- | --- |
| WAY-1 | Each area must border the one the unit leaves. | WAY-1a |
| WAY-2 | The map goes round where it has a blue arrow: Galapagos borders the South Pacific. | WAY-2a |
| WAY-3 | A unit with points left may go on later in the same movement. | WAY-3a |
| WAY-4 | Units moving together may drop some off on the way; the others go on. | WAY-4a |
| WAY-5 | A stack goes only as far as its slowest unit. | WAY-4a |
| WAY-6 | There is no limit to the units and leaders in an area. | WAY-6a |
| WAY-7 | Once the empire removes a disorder marker its movement is over. | WAY-7a |

## Leaving units behind

| Id | What must be true | Cases |
| --- | --- | --- |
| LEV-1 | At least one unit stays in each land area the empire controls. | LEV-1a |
| LEV-2 | Aircraft don’t count as that unit, nor do Nukes and Star Wars, which are aircraft. | LEV-2a |
| LEV-3 | Nor may a stack leave an area empty that it only passes through (rules version 6). | LEV-3a |
| LEV-4 | Seas and oceans may be left empty. | LEV-4a |
| LEV-5 | Aircraft may leave any area, also when nobody else is there (AMBIG-140). | LEV-5a |
| LEV-6 | A ship in the area is enough. | LEV-1a |

## Vacant areas

| Id | What must be true | Cases |
| --- | --- | --- |
| VAC-1 | An area without units at the end of an action loses its leaders, artefacts, fort and disorder. | LEV-5a, VAC-1a |
| VAC-2 | A capital there becomes an ordinary city of the same value. | LEV-5a |
| VAC-3 | A unit that enters a vacant area takes its city down one level (7, 5, 3, 1); a city of 1 is gone. | VAC-3a |
| VAC-4 | So it does when it only passes through. | VAC-3a |
| VAC-5 | Not with a Builder. | VAC-5a |
| VAC-6 | Any unit does this, Star Wars too (AMBIG-140). | VAC-6a |

## Leaders

| Id | What must be true | Cases |
| --- | --- | --- |
| LDM-1 | A leader moves only together with a unit from its own area. | LDM-1a |
| LDM-2 | It goes with one unit for that unit’s whole move: it can’t change to another on the way (AMBIG-140). | LDM-2a |
| LDM-3 | Nor can a unit that has already moved take a leader along from where it has come to. | LDM-3a |
| LDM-4 | It can’t go with a Nuke or Star Wars. | LDM-4a |
| LDM-5 | Any number may go with one unit, over land or by sea. | LDM-5a |
| LDM-6 | A leader without a unit of its empire is lost when the action ends. | VAC-1a |

### Explorer

| Id | What must be true | Cases |
| --- | --- | --- |
| EXP-1 | Units with an Explorer for their whole move have 1 movement point more, ships too. | EXP-1a |
| EXP-2 | A unit that has already moved without it doesn’t. | EXP-2a |
| EXP-3 | Each neutral area they enter costs 1, whatever the land. | EXP-3a |
| EXP-4 | Areas of other empires, and their own, cost what they always cost. | EXP-3a |
| EXP-5 | They needn’t leave a unit in the areas they pass through. | EXP-5a |
| EXP-6 | They must leave one where the Explorer starts. | EXP-5a |
| EXP-7 | Galleys stacked with an Explorer aren’t lost far from home. | EXP-7a |

### Strategist

| Id | What must be true | Cases |
| --- | --- | --- |
| STG-1 | The movement after the battles is only for units that were with the Strategist when it began: others it comes by can’t join (AMBIG-140). The rest is in [the combat list](../combat/EFFECTS.md). | STG-1a |
| STG-2 | They have all their movement points again. | STG-1a |
| STG-3 | Units that landed from ships in the first movement may go too (Lior, 15 Dec 2026, AMBIG-26). | STG-3a |

## Ships and what they carry

| Id | What must be true | Cases |
| --- | --- | --- |
| CAR-1 | Land units enter a sea only aboard a ship. | CAR-1a |
| CAR-2 | Each ship carries one land unit. | CAR-1a |
| CAR-3 | Infantry, cavalry, missiles and Elephants alike. | CAR-1a |
| CAR-4 | The ship and its load start the action in the same area: a unit that has moved can’t board, and a ship that has moved can’t load. | CAR-4a, CAR-4b |
| CAR-5 | The load goes by the ship’s movement and pays nothing itself, not for the land where it goes ashore either. | CAR-1a |
| CAR-6 | A unit put ashore can’t move again in this action. | CAR-6a |
| CAR-7 | Its ship can, with the points it has left. | CAR-6a |
| CAR-8 | A ship may stop at sea with its load and go on later in the same movement. | CAR-8a |
| CAR-9 | From the sea a unit goes ashore only with its ship. | CAR-8a |
| CAR-10 | Land units still at sea when the action ends are lost, Elephants too. (With option 14 Marines may stay: see [combat](../combat/EFFECTS.md).) | CAR-10a |
| CAR-11 | A ship may carry an aircraft instead, further than it can fly; the aircraft can’t move again in this action. | CAR-11a, CAR-11b |
| CAR-12 | An aircraft that can get there by itself flies, and leaves the ship free for a land unit (AMBIG-140). | CAR-11a |

## Coasts

| Id | What must be true | Cases |
| --- | --- | --- |
| COA-1 | Ships go only to seas, oceans and coastal areas. | COA-1a |
| COA-2 | They can’t cross land: a ship that came to Yucatan from the Gulf of Mexico can’t go on to the Gulf of Panama, in one move or in two (AMBIG-51). | COA-2a |
| COA-3 | The same holds where no canal is near: Finland, Karelia and Lapland (Baltic Sea and Arctic Ocean), Quebec (Hudson Bay and North American Basin), the Caucasus and Georgia (Black Sea and Caspian Sea) (AMBIG-140). | COA-3a, COA-3b, COA-3c |
| COA-4 | A ship may go back the way it came. | COA-2a, COA-3a, COA-3b, COA-3c |
| COA-5 | One built there goes to either side with its first move. | COA-5a |
| COA-6 | A ship may go along the coast from one coastal area to the next when both lie on the same sea (Lior, 15 Dec 2026, AMBIG-27). | COA-6a |
| COA-7 | Not when they lie on different seas. | COA-7a |
| COA-8 | Land units going with it there walk: they pay for the land, need no ship and may move on (Lior, 16 Dec 2026, AMBIG-27). | COA-6a |

## Canals without option 16

| Id | What must be true | Cases |
| --- | --- | --- |
| CNL-1 | Ships of an empire in ages 5 to 7 go straight between the seas of the Suez and Panama canals, for 1 point. | CNL-1a |
| CNL-2 | Not before age 5. | CNL-2a |
| CNL-3 | An empire that controls one of the two areas beside the canal may close it to other players’ ships (AMBIG-140: it stays open until they say no). | CNL-3a |
| CNL-4 | Its own player’s ships still pass. | CNL-4a |
| CNL-5 | It may open it again, and it is open again when that empire loses the area. | CNL-3a, CNL-4a |
| CNL-6 | The North Sea and the Baltic Sea meet round Denmark, so ships of any age pass there (Lior, 16 Dec 2026, AMBIG-28). | CNL-6a |

## Galleys and oceans

| Id | What must be true | Cases |
| --- | --- | --- |
| GAL-1 | A Galley can’t enter an ocean, not even with Rutters. | GAL-1a, GAL-2a |
| GAL-2 | Without option 16 other ships can; with it they need [Rutters](../artefacts/EFFECTS.md). | GAL-2a |
| GAL-3 | A Galley in a sea that borders no land its empire controls is lost when the action ends (Lior, 26 Dec 2026, AMBIG-140), and what it carries too. | GAL-3a, GAL-3b |
| GAL-4 | It may sail through such a sea. | GAL-3a |
| GAL-5 | It is safe if its empire takes a coast there in the same action. | GAL-5a |
| GAL-6 | Other ships aren’t lost. | GAL-3a, GAL-3b |
| GAL-7 | It is lost as well when another empire takes the last coast. | GAL-7a |

## Aircraft

| Id | What must be true | Cases |
| --- | --- | --- |
| AIR-1 | They go anywhere: inland, over seas, and into oceans without Rutters (AMBIG-140). | AIR-1a |
| AIR-2 | At sea at the end of an action, they need a unit of their empire that isn’t an aircraft in that area or one next to it. Otherwise they are lost. | AIR-2a |
| AIR-3 | Other aircraft, Nukes and Star Wars are no such unit. | AIR-2a |
| AIR-4 | It is the same for Nukes. | AIR-2a |
| AIR-5 | Not for Star Wars, which may be anywhere. | AIR-2a |
| AIR-6 | On land they may end alone. | AIR-1a |
| AIR-7 | A Nuke may never enter an area with another empire’s Star Wars, not even to pass. | AIR-7a |
| AIR-8 | A peace treaty and the like keep Star Wars out too (AMBIG-140). | AIR-8a |

## Past other empires on land

| Id | What must be true | Cases |
| --- | --- | --- |
| PAS-1 | Units go on through a land area with units of another empire only if at least twice as many of their own are already there. | PAS-1a |
| PAS-2 | The units that go through don’t count, nor when they stop there first. | PAS-1a, PAS-2a |
| PAS-3 | A stack that leaves enough of its units there may go on with the rest (AMBIG-140). | PAS-2a |
| PAS-4 | With two other empires there, twice as many as each of them is enough (AMBIG-140). | PAS-4a |
| PAS-5 | It holds for Fighters and Bombers too. | PAS-5a |
| PAS-6 | Nukes and Star Wars pass everybody. | PAS-5a |
| PAS-7 | A neutral kingdom’s units count like an empire’s. | PAS-7a |

## Past other empires at sea

| Id | What must be true | Cases |
| --- | --- | --- |
| FLT-1 | Ships go on through a sea with another empire’s units if they already have twice as many ships and aircraft there as it has. | FLT-1a |
| FLT-2 | Without them they may still pass, but not to end in an area that empire controls. | FLT-1a, FLT-2a |
| FLT-3 | That goes for every unit of the empire, for the whole movement: once ships have slipped past, none may end in that empire’s areas. | FLT-2a |
| FLT-4 | And ships can’t slip past while a unit is already in one of them. | FLT-4a |
| FLT-5 | Stopping in that sea first changes nothing. | FLT-5a |
| FLT-6 | Aircraft are stopped only by aircraft, and need twice as many aircraft there. | FLT-6a, FLT-6b |
| FLT-7 | They fly over a fleet without any. | FLT-6a |
| FLT-8 | Land units aboard don’t count. | FLT-8a |

## Crossing arrows

| Id | What must be true | Cases |
| --- | --- | --- |
| ARW-1 | Areas joined by a crossing arrow are neighbours: land units cross without a ship. | ARW-1a, ARW-1b |
| ARW-2 | Not when the sea the arrow crosses has another empire’s unit. | ARW-1a, ARW-8b, ARW-9b |
| ARW-3 | They do if they have twice as many ships and aircraft there. | ARW-3a |
| ARW-4 | Where the arrow lies on the border of two seas, both must be held against them to stop them. | ARW-4a, ARW-4b, ARW-10a, ARW-10b |
| ARW-5 | Twice as many ships in one of the two is enough. | ARW-4b |
| ARW-6 | Aircraft cross anyway, and leaders with them. | ARW-1a |
| ARW-7 | The arrow between New England and Ontario crosses only a lake: nobody can block it. | ARW-7a |
| ARW-8 | Denmark–Sweden crosses the Baltic Sea (AMBIG-140). | ARW-8a, ARW-8b |
| ARW-9 | Labrador–Newfoundland crosses Baffin Bay (AMBIG-140). | ARW-9a, ARW-9b |
| ARW-10 | Formosa–Fukien lies between the East China Sea and the South China Sea (AMBIG-140). | ARW-10a, ARW-10b |
