# What Production and Trade do

Every rule of Production (income, upkeep and building) and of Trade and progress, and the test cases that show it.

The effects are written from the rulebook (7 Ages CE living rules, 13 May 2026: "Production", "Trade and progress", options 10 and 12, and Range and Modifiers in "Terms of play"), from the two charts printed on the map (the Terrain Effects Chart and the unit costs under the Progress track) and from Lior's rulings, never from the program, so that a case can catch the program doing something else. How the list, the cases and the checks hang together is in [../README.md](../README.md).

What changes Production or Trade but belongs to something else is on that thing's list:

- artefacts, religions and governments: [../artefacts](../artefacts/EFFECTS.md) (the Great Shipyard, Irrigation, the climate, Universal suffrage, Revolution, World war, Printing, Renaissance, Computing…) and [../faiths](../faiths/EFFECTS.md) (Autocracy, Democracy, Capitalism, Socialism, Confucianism);
- leaders, empire cards, event cards, disorder and combat: their own areas. An Administrator, a Populist, a Tactician and a Scientist are here only as far as the rules of Production and Trade name them.

"In the game" is what the game works with: what the terrain pays, what the unit costs, the level it comes at and the number of counters. The tests fail when that changes: look at the effects and cases below it again, then copy the new text here. The Cases column fills itself in.

## Income

| Id | What must be true | Cases |
| --- | --- | --- |
| INC-1 | An empire that produces first receives the income of every area it controls. | INC-1a |
| INC-2 | The income is added to the money it has saved. | INC-1a |
| INC-3 | It never has more than 199 money. | INC-3a |
| INC-4 | No other empire receives anything. | INC-1a |
| INC-5 | A city adds its value to what its area pays. | INC-5a |
| INC-6 | A disordered area pays nothing, not for its city, grain or oil either. | INC-6a, INC-15b |
| INC-7 | A capital in disorder is still the capital: the total isn’t halved. | INC-7a |
| INC-8 | Grain adds 2 in a fertile area, in every age. | INC-8a, INC-8b |
| INC-9 | Grain in any other area adds nothing in ages 1 to 4. | INC-8a |
| INC-10 | In ages 5 to 7 it adds 2 there too. | INC-8b, INC-8c, INC-8d |
| INC-11 | Oil adds nothing in ages 1 to 6. | INC-11a |
| INC-12 | In age 7 it adds 4. | INC-12a |
| INC-13 | Also at sea. | INC-12a |
| INC-14 | The rulebook’s Germany, a forest with grain and a city of 3, pays 5 up to age 4, 7 in age 5 and 8 in ages 6 and 7. | INC-14a, INC-14b, INC-14c, INC-14d |
| INC-15 | The rulebook’s Egypt, fertile with grain and a city of 1, pays 6, and nothing in disorder. | INC-15a, INC-15b |
| INC-16 | An elephant symbol and a holy site add nothing. | INC-16a |
| INC-17 | A Populist doubles all his area pays: land, grain and city. | INC-17a |
| INC-18 | So he does at sea. | INC-18a |
| INC-19 | An empire without a capital gets half of its total. | INC-19a, INC-19b |
| INC-20 | Half a money is rounded up. | INC-19a |
| INC-21 | When more than one thing halves the total, it is rounded once, after all of them. | INC-21a |
| INC-22 | With Deus Vult! (option 12) an area with a temple pays half, rounded only in the total. | INC-22a |
| INC-23 | Without option 12 it pays in full. | INC-23a |

## What each terrain pays

The climate can change this for good ([ENV](../artefacts/EFFECTS.md)).

### Fertile

In the game (`fertile`): “income 3”

| Id | What must be true | Cases |
| --- | --- | --- |
| TER-1 | A fertile area pays 3, in every age. | TER-1a, TER-1b, TER-1c, TER-1d, TER-1e, TER-1f, TER-1g |

### Forest

In the game (`forest`): “income 2”

| Id | What must be true | Cases |
| --- | --- | --- |
| TER-2 | A forest pays 2 in ages 1 to 5. | TER-1a, TER-1b, TER-1c, TER-1d, TER-1e |
| TER-3 | In ages 6 and 7 it counts as fertile and pays 3. | TER-1f, TER-1g |

### Jungle

In the game (`jungle`): “income 2”

| Id | What must be true | Cases |
| --- | --- | --- |
| TER-4 | A jungle pays 2. | TER-1a, TER-1b, TER-1c, TER-1d, TER-1e, TER-1f, TER-1g |

### Mountain

In the game (`mountain`): “income 2”

| Id | What must be true | Cases |
| --- | --- | --- |
| TER-5 | A mountain area pays 2. | TER-1a, TER-1b, TER-1c, TER-1d, TER-1e, TER-1f, TER-1g |

### Steppe

In the game (`steppe`): “income 2”

| Id | What must be true | Cases |
| --- | --- | --- |
| TER-6 | Steppe pays 2. | TER-1a, TER-1b, TER-1c, TER-1d, TER-1e, TER-1f, TER-1g |

### Tundra

In the game (`tundra`): “income 1”

| Id | What must be true | Cases |
| --- | --- | --- |
| TER-7 | Tundra pays 1. | TER-1a, TER-1b, TER-1c, TER-1d, TER-1e, TER-1f, TER-1g |

### Desert

In the game (`desert`): “income 0”

| Id | What must be true | Cases |
| --- | --- | --- |
| TER-8 | A desert pays nothing. | TER-1a, TER-1b, TER-1c, TER-1d, TER-1e, TER-1f, TER-1g |

### Sea

In the game (`sea`): “income 3”

| Id | What must be true | Cases |
| --- | --- | --- |
| TER-9 | A sea area the empire controls pays 3. | TER-9a |

### Ocean

In the game (`ocean`): “income 2”

| Id | What must be true | Cases |
| --- | --- | --- |
| TER-10 | An ocean area pays 2. | TER-9a |

### Which area has which terrain

| Id | What must be true | Cases |
| --- | --- | --- |
| TER-11 | The Low Countries, Cyprus and the Kurile Islands are forest, Cambodia is fertile and Mindanao mountain, as on the printed map. (Every land area was compared with it on 26 Dec 2026; only these five differed.) | TER-11a |

## Upkeep

| Id | What must be true | Cases |
| --- | --- | --- |
| UPK-1 | After its income the empire pays 1 money for each unit it has. | UPK-1a |
| UPK-2 | Ships and aircraft cost the same as units on land. | UPK-1a |
| UPK-3 | Leaders, forts, cities, artefacts and elite markers cost nothing. | UPK-1a |
| UPK-4 | Barbarian empires pay nothing for their units. | UPK-4a |
| UPK-5 | An empire that can pay for all its units must. | UPK-5a |
| UPK-6 | One that can’t chooses which units it leaves unpaid. | UPK-6a |
| UPK-7 | It must still pay for as many as it can. | UPK-6a |
| UPK-8 | It can’t leave fewer unpaid than that takes. | UPK-6a |
| UPK-9 | The unpaid units go back to its Unit pool. | UPK-6a |
| UPK-10 | Each land area where units went unpaid and others remain falls into disorder; other areas don’t. | UPK-6a |
| UPK-11 | An area left without units isn’t in disorder. The empire can’t build there and loses it, with its fort. | UPK-11a |
| UPK-12 | It is no longer the empire’s once the action ends. | UPK-11a |
| UPK-13 | If it was the capital, the empire has none any more; the city stays. | UPK-13a |
| UPK-14 | A sea area doesn’t fall into disorder. | UPK-14a |
| UPK-15 | An empire that can pay for none of its units loses them all, and is out of the game. | UPK-15a |
| UPK-16 | With Neutral kingdoms (option 10) a land area where no unit was paid for becomes a neutral kingdom, with the same units. | UPK-16a |
| UPK-17 | Its fort, artefacts and disorder are removed. | UPK-16a |
| UPK-18 | If it was the capital, it is only a city now. | UPK-16a |
| UPK-19 | An area where at least one unit was paid for doesn’t: it falls into disorder. | UPK-19a |
| UPK-20 | Without option 10 there is no kingdom: the area is empty. | UPK-20a |

## Building

| Id | What must be true | Cases |
| --- | --- | --- |
| BLD-1 | After its upkeep the empire may build units, forts and an elite marker, in any order. | BLD-1a |
| BLD-2 | It can’t spend more money than it has. | BLD-1a |
| BLD-3 | It builds only in areas it controls. | BLD-3a |
| BLD-4 | Ships are built in coastal land areas and in sea areas. | BLD-3a |
| BLD-5 | Not in land areas without a coast. | BLD-3a |
| BLD-6 | Not in ocean areas. | BLD-3a |
| BLD-7 | All other units are built only in land areas. | BLD-3a |
| BLD-8 | Not at sea. | BLD-3a |
| BLD-9 | Disorder in an area doesn’t keep it from building there. | BLD-9a |
| BLD-10 | Units of earlier levels can be built at any later level. | BLD-10a |
| BLD-11 | An empire builds only in its own Production. | BLD-11a |
| BLD-13 | It can’t build a unit when all the counters of its kind are on the map. | BLD-13a, BLD-13b, BLD-13c |
| BLD-14 | The two sides of a counter (Spear and Rifle, Galley and Cruiser…) share the same counters. | BLD-13a, BLD-13b, BLD-13c |
| BLD-15 | A dark set has 5 Spears/Rifles, 5 Swords/Motorised, 3 Archers/Cannons, 2 Catapults/Artillery, 3 Chariots/Knights, 3 Lt. horse/Tanks, 3 Hs. archers/Horse artillery, 4 Galleys/Cruisers, 3 Ships-of-the-line/Battleships and 3 Fighters/Bombers. | BLD-13a |
| BLD-16 | A striped set has 5, 4, 2, 2, 3, 2, 2, 5, 4 and 3 of them. | BLD-13b |
| BLD-17 | A light set has 6, 5, 3, 3, 3, 3, 2, 4, 4 and 4. | BLD-13c |
| BLD-18 | An empire whose card shows no cavalry can’t build cavalry. | BLD-18a |
| BLD-19 | One whose card shows no ships can’t build ships. | BLD-18a |
| BLD-20 | Its first trade with an empire that can build them ends that for good, even a lost trade and whichever of the two began it. | BLD-20a, BLD-20b |
| BLD-21 | A trade with an empire that can’t either doesn’t. | BLD-21a |
| BLD-22 | A trade with the deck doesn’t. | BLD-22a |

## How many units in one area

| Id | What must be true | Cases |
| --- | --- | --- |
| LIM-1 | In an area with a city an empire may build as many units as the city’s value in one Production. | LIM-1a |
| LIM-2 | In an area without a city it may build one, at sea too. | LIM-1a |
| LIM-3 | All kinds of units count together, ships too. | LIM-1a |
| LIM-4 | The limit is for each area by itself. | LIM-1a |
| LIM-5 | Units that were already there don’t count. | LIM-1a |
| LIM-6 | Forts don’t count. | LIM-1a |
| LIM-7 | In an area with an Administrator it may build any number. | LIM-7a |

## What each unit costs

### Spear

In the game (`spear`): “cost 2 · from level 1 · counters: dark 5, striped 5, light 6”

| Id | What must be true | Cases |
| --- | --- | --- |
| UNT-1 | A Spear costs 2 money. | UNT-1a |
| UNT-2 | An empire can build a Spear from Progress level 1. | UNT-1a |

### Archer

In the game (`archer`): “cost 3 · from level 1 · counters: dark 3, striped 2, light 3”

| Id | What must be true | Cases |
| --- | --- | --- |
| UNT-3 | An Archer costs 3 money. | UNT-3a |
| UNT-4 | An empire can build an Archer from Progress level 1. | UNT-3a |

### Chariot

In the game (`chariot`): “cost 4 · from level 3 · counters: dark 3, striped 3, light 3”

| Id | What must be true | Cases |
| --- | --- | --- |
| UNT-5 | A Chariot costs 4 money. | UNT-5a |
| UNT-6 | An empire can build a Chariot from Progress level 3, not at the level before. | UNT-5a |

### Galley

In the game (`galley`): “cost 5 · from level 4 · counters: dark 4, striped 5, light 4”

| Id | What must be true | Cases |
| --- | --- | --- |
| UNT-7 | A Galley costs 5 money. | UNT-7a |
| UNT-8 | An empire can build a Galley from Progress level 4, not at the level before. | UNT-7a |

### Lt. horse

In the game (`ltHorse`): “cost 4 · from level 6 · counters: dark 3, striped 2, light 3”

| Id | What must be true | Cases |
| --- | --- | --- |
| UNT-9 | A Lt. horse costs 4 money. | UNT-9a |
| UNT-10 | An empire can build a Lt. horse from Progress level 6, not at the level before. | UNT-9a |

### Hs. archer

In the game (`hsArcher`): “cost 4 · from level 8 · counters: dark 3, striped 2, light 2”

| Id | What must be true | Cases |
| --- | --- | --- |
| UNT-11 | A Hs. archer costs 4 money. | UNT-11a |
| UNT-12 | An empire can build a Hs. archer from Progress level 8, not at the level before. | UNT-11a |

### Elephant

In the game (`elephant`): “cost 4 · from level 10 · 14 for all empires together”

| Id | What must be true | Cases |
| --- | --- | --- |
| UNT-13 | An Elephant costs 4 money. | UNT-13a |
| UNT-14 | An empire can build an Elephant from Progress level 10, not at the level before. | UNT-13a |

### Catapult

In the game (`catapult`): “cost 3 · from level 11 · counters: dark 2, striped 2, light 3”

| Id | What must be true | Cases |
| --- | --- | --- |
| UNT-15 | A Catapult costs 3 money. | UNT-15a |
| UNT-16 | An empire can build a Catapult from Progress level 11, not at the level before. | UNT-15a |

### Sword

In the game (`sword`): “cost 2 · from level 12 · counters: dark 5, striped 4, light 5”

| Id | What must be true | Cases |
| --- | --- | --- |
| UNT-17 | A Sword costs 2 money. | UNT-17a |
| UNT-18 | An empire can build a Sword from Progress level 12, not at the level before. | UNT-17a |

### Knight

In the game (`knight`): “cost 4 · from level 17 · counters: dark 3, striped 3, light 3”

| Id | What must be true | Cases |
| --- | --- | --- |
| UNT-19 | A Knight costs 4 money. | UNT-19a |
| UNT-20 | An empire can build a Knight from Progress level 17, not at the level before. | UNT-19a |

### Ship-of-the-line

In the game (`shipOfTheLine`): “cost 5 · from level 23 · counters: dark 3, striped 4, light 4”

| Id | What must be true | Cases |
| --- | --- | --- |
| UNT-21 | A Ship-of-the-line costs 5 money. | UNT-21a |
| UNT-22 | An empire can build a Ship-of-the-line from Progress level 23, not at the level before. | UNT-21a |

### Cannon

In the game (`cannon`): “cost 3 · from level 25 · counters: dark 3, striped 2, light 3”

| Id | What must be true | Cases |
| --- | --- | --- |
| UNT-23 | A Cannon costs 3 money. | UNT-23a |
| UNT-24 | An empire can build a Cannon from Progress level 25, not at the level before. | UNT-23a |

### Rifle

In the game (`rifle`): “cost 2 · from level 28 · counters: dark 5, striped 5, light 6”

| Id | What must be true | Cases |
| --- | --- | --- |
| UNT-25 | A Rifle costs 2 money. | UNT-25a |
| UNT-26 | An empire can build a Rifle from Progress level 28, not at the level before. | UNT-25a |

### Artillery

In the game (`artillery`): “cost 3 · from level 31 · counters: dark 2, striped 2, light 3”

| Id | What must be true | Cases |
| --- | --- | --- |
| UNT-27 | An Artillery costs 3 money. | UNT-27a |
| UNT-28 | An empire can build an Artillery from Progress level 31, not at the level before. | UNT-27a |

### Horse artillery

In the game (`horseArtillery`): “cost 4 · from level 34 · counters: dark 3, striped 2, light 2”

| Id | What must be true | Cases |
| --- | --- | --- |
| UNT-29 | A Horse artillery costs 4 money. | UNT-29a |
| UNT-30 | An empire can build a Horse artillery from Progress level 34, not at the level before. | UNT-29a |

### Cruiser

In the game (`cruiser`): “cost 5 · from level 36 · counters: dark 4, striped 5, light 4”

| Id | What must be true | Cases |
| --- | --- | --- |
| UNT-31 | A Cruiser costs 5 money. | UNT-31a |
| UNT-32 | An empire can build a Cruiser from Progress level 36, not at the level before. | UNT-31a |

### Battleship

In the game (`battleship`): “cost 5 · from level 39 · counters: dark 3, striped 4, light 4”

| Id | What must be true | Cases |
| --- | --- | --- |
| UNT-33 | A Battleship costs 5 money. | UNT-33a |
| UNT-34 | An empire can build a Battleship from Progress level 39, not at the level before. | UNT-33a |

### Motorised infantry

In the game (`motorised`): “cost 2 · from level 40 · counters: dark 5, striped 4, light 5”

| Id | What must be true | Cases |
| --- | --- | --- |
| UNT-35 | A Motorised infantry costs 2 money. | UNT-35a |
| UNT-36 | An empire can build a Motorised infantry from Progress level 40, not at the level before. | UNT-35a |

### Tank

In the game (`tank`): “cost 4 · from level 43 · counters: dark 3, striped 2, light 3”

| Id | What must be true | Cases |
| --- | --- | --- |
| UNT-37 | A Tank costs 4 money. | UNT-37a |
| UNT-38 | An empire can build a Tank from Progress level 43, not at the level before. | UNT-37a |

### Fighter

In the game (`fighter`): “cost 7 · from level 44 · counters: dark 3, striped 3, light 4”

| Id | What must be true | Cases |
| --- | --- | --- |
| UNT-39 | A Fighter costs 7 money. | UNT-39a |
| UNT-40 | An empire can build a Fighter from Progress level 44, not at the level before. | UNT-39a |

### Bomber

In the game (`bomber`): “cost 7 · from level 46 · counters: dark 3, striped 3, light 4”

| Id | What must be true | Cases |
| --- | --- | --- |
| UNT-41 | A Bomber costs 7 money. | UNT-41a |
| UNT-42 | An empire can build a Bomber from Progress level 46, not at the level before. | UNT-41a |

### Nuke

In the game (`nuke`): “cost 7 · from level 47 · 7 for all empires together”

| Id | What must be true | Cases |
| --- | --- | --- |
| UNT-43 | A Nuke costs 7 money. | UNT-43a |
| UNT-44 | An empire can build a Nuke from Progress level 47, not at the level before. | UNT-43a |

### Star Wars

In the game (`starwars`): “cost 7 · from level 49 · 7 for all empires together”

| Id | What must be true | Cases |
| --- | --- | --- |
| UNT-45 | Star Wars costs 7 money. | UNT-45a |
| UNT-46 | An empire can build Star Wars from Progress level 49, not at the level before. | UNT-45a |

## Forts and elite markers

| Id | What must be true | Cases |
| --- | --- | --- |
| MRK-1 | A fort costs 5 money. | MRK-1a |
| MRK-2 | An area can have only one. | MRK-1a |
| MRK-3 | The empire may build one in each of its land areas in the same Production. | MRK-1a |
| MRK-4 | Not at sea, and not in another empire’s area. | MRK-1a |
| MRK-5 | Barbarians can’t build forts. | MRK-5a |
| MRK-6 | An empire with less than 5 money can’t. | MRK-6a |
| MRK-7 | An elite marker costs 1 money for each unit the empire has on the map. | MRK-7a |
| MRK-8 | It costs at least 3. | MRK-8a |
| MRK-9 | Units in an area with a Tactician don’t count. | MRK-8a |
| MRK-10 | An empire can build only one in a Production. | MRK-7a |
| MRK-11 | Units built just before it count. | MRK-11a |
| MRK-12 | It can have 3 elite markers, and no more. | MRK-11a, MRK-12a |

## Elephants, Nukes and Star Wars

| Id | What must be true | Cases |
| --- | --- | --- |
| ELE-1 | Elephants, Nukes and Star Wars are only built in a game with the Kingdoms units. | ELE-1a |
| ELE-2 | An empire that controls an elephant area can build Elephants, in any of its land areas. | ELE-2a |
| ELE-3 | One that controls none can’t. | ELE-3a |
| ELE-4 | It needs no elephant symbol in the area it builds in. | ELE-2a |
| ELE-5 | There are 14 Elephants for all empires together. | ELE-5a, ELE-5b |
| ELE-6 | There are 7 Nukes and 7 Star Wars for all empires together. | ELE-6a |
| ELE-7 | They need no special area. | ELE-6a |
| ELE-8 | An empire can build at most as many of them in one Production as it has leaders on the map. | ELE-2a, ELE-8a |
| ELE-9 | Elephants, Nukes and Star Wars count together for this. | ELE-8a |
| ELE-10 | Without a leader it can build none. | ELE-9a |
| ELE-11 | An Administrator counts as two leaders. | ELE-11a |
| ELE-12 | An empire at level 10 or higher that progresses in a trade with an empire controlling an elephant area gains an Elephant in its Unit pool, each time. | ELE-12a, ELE-12b |
| ELE-13 | An empire that doesn’t progress gains none. | ELE-13a |
| ELE-14 | One still below level 10 after the trade gains none. | ELE-14a |
| ELE-15 | It can build that Elephant without an elephant area of its own, once. | ELE-12a |
| ELE-16 | When an empire enters age 7, all Elephants leave the game, those in a Unit pool too. | ELE-16a |
| ELE-17 | They stay gone, even when no empire is in age 7 any more. | ELE-17a |
| ELE-18 | An empire that can’t build cavalry can’t build Elephants. | ELE-18a |
| ELE-19 | What makes cavalry cheaper makes Elephants cheaper. | ELE-19a |
| ELE-20 | What changes the price of aircraft changes that of Nukes and Star Wars. | ELE-20a |
| ELE-21 | Elephants of different areas have different strengths, and are picked at random. | none: the game has one kind of Elephant; the counters’ strengths by area aren’t in its data |
| ELE-22 | An empire that takes control of an elephant area takes its elephants from another empire. | none: the game doesn’t tell the elephants of one area from another’s, see ELE-21 |

## Who trades with whom

| Id | What must be true | Cases |
| --- | --- | --- |
| WHO-1 | An empire trades with an empire of another player, never with one of its own player. | WHO-1a |
| WHO-2 | The partner must be in Range: at most as many areas away as the trader’s age, the partner’s own area included. | WHO-2a, WHO-2b |
| WHO-3 | An empire one area further away can’t be chosen. | WHO-3a |
| WHO-4 | Only the trader’s Range counts, not the partner’s. | WHO-3a |
| WHO-5 | The distance is counted from the trader’s nearest area to the partner’s nearest. | WHO-5a |
| WHO-6 | Sea areas count as land areas do. | WHO-2b |
| WHO-7 | Ocean areas can’t be counted into by an empire that can’t build Ships-of-the-line. | WHO-7a |
| WHO-8 | They can from level 23. | WHO-8a |
| WHO-9 | With the artefact effects (option 16) the empire needs Rutters for that too. | WHO-9a, WHO-9b |
| WHO-10 | Range can’t be counted through an area of another empire, even one of the same player. | WHO-10a, WHO-10b |
| WHO-11 | It can be counted into it. | WHO-10a |
| WHO-12 | A neutral kingdom doesn’t block it. | WHO-12a |
| WHO-13 | An empire that has already traded this turn can only be chosen if every other in Range has too. | WHO-13a, WHO-13b |
| WHO-14 | With nobody in Range the empire trades with the deck, and only then. | WHO-3a, WHO-14a |
| WHO-15 | If the partner had also chosen Trade for this turn, its marker is turned over too: the trade was the action of both. | WHO-15a |
| WHO-16 | A partner that chose another action keeps it. | WHO-16a |
| WHO-17 | Range can be counted through another empire’s area with its permission, which may cost cards or money. | none: the game has no way to ask for it yet |

## What a trade is worth

| Id | What must be true | Cases |
| --- | --- | --- |
| TRV-1 | Each side puts up one card from its hand. | TRV-1a |
| TRV-2 | What it comes to is the card’s value and the Trade number on the empire’s card, which may be negative. | TRV-1a |
| TRV-3 | Each Scientist of the empire adds 1. | TRV-3a |
| TRV-4 | Each disordered area of the empire takes 1 off. | TRV-4a |
| TRV-5 | The deck’s card counts as it is, with nothing added. | TRV-5a |
| TRV-6 | The higher total wins, not the higher card. | TRV-3a, TRV-4a |
| TRV-7 | Equal totals are a tie. | TRV-1a |
| TRV-8 | A player with no card in hand uses the top card of the deck. | TRV-8a |
| TRV-9 | On some cards the Trade number depends on the age the empire is in. | TRV-9a, TRV-9b |

## How far a trade takes an empire

| Id | What must be true | Cases |
| --- | --- | --- |
| TRW-1 | The winner of a trade advances 1 Progress level. | TRW-1a |
| TRW-2 | It may advance 1 more if it had chosen Trade this turn, as the trader or as a partner with its own Trade marker. | TRW-2a, TRW-3b, TRW-5a |
| TRW-3 | A partner that hadn’t doesn’t get that one. | TRW-1a, TRW-3a |
| TRW-4 | It may advance 1 more if the empire it traded with was at a higher level before the trade. | TRW-2a, TRW-3a |
| TRW-5 | It doesn’t if that empire was at the same or a lower level. | TRW-5a, TRW-5b |
| TRW-6 | It may take fewer of these extra levels. | TRW-6a |
| TRW-7 | It can’t do without the first. | TRW-6a |
| TRW-8 | Against the deck a winner advances 2 at most, a loser none. | TRW-8a, TRW-8b |
| TRW-9 | After a tie the trader advances 1 and no more, even if the partner was ahead. | TRW-9a |
| TRW-10 | If both had chosen Trade, the one at the lower level advances 1 instead. | TRW-10a, TRW-10b |
| TRW-11 | If they are at the same level, neither advances. | TRW-11a |
| TRW-12 | The winner draws a card for each of its Scientists, keeps one and discards the others. | TRW-12a |
| TRW-13 | The loser draws none. | TRW-12a |
| TRW-14 | A trade takes an empire out of a Dark age. | TRW-14a |
| TRW-15 | An empire that enters a new age in a trade loses its leaders. | TRW-15a |

## Money, cards and gifts

| Id | What must be true | Cases |
| --- | --- | --- |
| TRM-1 | Each side that doesn’t progress receives money. | TRW-1a, TRW-11a |
| TRM-2 | It is the value of the other side’s card, without its Trade number. | TRW-1a |
| TRM-3 | A side that progresses receives none. | TRW-1a |
| TRM-4 | An empire that loses against the deck receives the value of the deck’s card. | TRW-8b |
| TRM-5 | The two sides swap their cards. | TRW-1a |
| TRM-6 | Against the deck the empire keeps the deck’s card and discards its own. | TRW-8a |
| TRM-7 | After the trade either side may give the other money, whoever won. | TRM-7a, TRM-8a |
| TRM-8 | The money the trade has just paid it can be given too. | TRM-8a |
| TRM-9 | The gift comes on top of what the trade pays the other side. | TRM-7a |
| TRM-10 | Nobody can give more than it has. | TRM-8a, TRM-10a |
| TRM-11 | Both may give. | TRM-10a |
| TRM-12 | The deck can’t be given anything. | TRM-12a |
