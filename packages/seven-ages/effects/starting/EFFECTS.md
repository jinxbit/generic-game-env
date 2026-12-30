# What starting and ending an empire does

Every effect of starting an empire (who may, when, where, with what), of Dark ages and Free progress, and of an empire's end, with the test cases that show it. The general rules come first, then what each of the 165 empire cards prints about its own start.

The effects are written from the rulebook (7 Ages CE living rules, 13 May 2026: "Start empire", "Discard empire", "Free progress" and options 9 and 10), the printed cards and Lior's rulings, never from the program, so that a case can catch the program doing something else. The readings are in [../../RULES.md](../../RULES.md), the newest under AMBIG-200. How the list, the cases and the checks hang together is in [../README.md](../README.md).

What a card's “Special” box adds to its start (units that come over, elite markers, free forts, cheaper initial units, free Manoeuvres, an artefact to start with) is in the list about empire specials. How battles are fought, also those of a set-up, is in the list about combat.

“In the game” is what the card itself prints. The tests fail when that text changes: look at the effects and cases below it again, then copy the new text here. The Cases column fills itself in.

## The Start empire marker

| Id | What must be true | Cases |
| --- | --- | --- |
| MKR-1 | A player with fewer empires than their maximum may place one marker in front of them, not on an empire. | MKR-1a |
| MKR-2 | Not two. | MKR-2a |
| MKR-3 | A player with their maximum of empires places markers only on them. | MKR-3a |
| MKR-4 | A Start empire marker in front of its player starts an empire. | MKR-4a |
| MKR-5 | So does a Wild card there, turned over during Start empire. | MKR-5a |
| MKR-6 | A Start empire marker on an empire does nothing. | MKR-6a |
| MKR-7 | In front of its player a Production, Trade, Manoeuvre or Discard empire marker does nothing. | MKR-7a, MKR-7b, MKR-7c, MKR-7d |
| MKR-8 | The First player starts first, then the others in seat order. | MKR-8a, MKR-8b |
| MKR-9 | A player may turn the marker over and start no empire. | MKR-9a |

## Which empire, and when

| Id | What must be true | Cases |
| --- | --- | --- |
| EMP-1 | An empire is started with a card from its player's hand, which leaves the hand. | EMP-1a |
| EMP-2 | Not with a card they don't hold. | EMP-2a |
| EMP-3 | The game is in the age of the most advanced empire on the map, whoever plays it. | EMP-3a, EMP-3b |
| EMP-4 | With no empire on the map, any age's card may start. | EMP-4a, EMP-4b |
| EMP-5 | It then starts in the lowest age its card gives without a condition. | EMP-4a, S1-7a |
| EMP-6 | A plus in its set-up number then counts from the first space of that age. | S1-7a |
| EMP-7 | A minus doesn't: it stands on that first space (rulebook example: the English on level 22). | EMP-4a |
| EMP-8 | It can't start without the areas its card asks for (rulebook example: the Pirate State on an empty map). | EMP-8a |
| EMP-9 | An empire that has fallen may be started again when its card comes to hand. | EMP-9a |

## Counters

| Id | What must be true | Cases |
| --- | --- | --- |
| CLR-1 | A player starts with counters of their own colour while a set of it is free. | CLR-1a |
| CLR-2 | Any of its free sets, their choice. | CLR-2a, CLR-2b, CLR-2c |
| CLR-3 | Not a set another empire is using. | CLR-3a |
| CLR-4 | When none of their own is free, any free set of a colour that is nobody's, unless CLR-7 or CLR-9 says otherwise. | CLR-4a |
| CLR-5 | Never a set of another player's colour. | CLR-4a |
| CLR-6 | A fallen empire's set is free again. | CLR-6a |
| CLR-7 | A player who has taken a second colour takes its other shades before a third colour (rules version 66, AMBIG-300). | CLR-7a |
| CLR-8 | Once its three sets are in use, they choose a new colour. | CLR-8a |
| CLR-9 | A second colour of another player's is left to them while another colour is free. | CLR-9a |
| CLR-10 | A set of their own colour that comes free still goes first. | CLR-10a |

## Where its progress marker and money go

| Id | What must be true | Cases |
| --- | --- | --- |
| LVL-1 | Its marker goes as far from the most advanced empire as its set-up number says (rulebook example: the Assyrians). | LVL-1a |
| LVL-2 | Never lower than level 1. | LVL-2a |
| LVL-3 | From then on it is in the age of its own space, which may be earlier than the game's. | LVL-3a |
| LVL-4 | Money that goes by its age goes by that age. | LVL-4a |

## Its named leader

| Id | What must be true | Cases |
| --- | --- | --- |
| NAM-1 | A named leader may be set up in the age of the empire's own space, not of the game. | LVL-3a, NAM-1a |
| NAM-2 | Not one who has already appeared in this game. | NAM-2a |
| NAM-3 | Only in a start area. | NAM-3a |
| NAM-4 | An Administrator makes the units set up in his area 1 cheaper, except infantry, as there is no capital yet. | NAM-4a |
| NAM-5 | A leader set up without a unit is gone. | NAM-5a |

## Its first units

| Id | What must be true | Cases |
| --- | --- | --- |
| FST-1 | Units cost what they do in a Production. | FST-1a |
| FST-2 | Any number may go in one start area. | FST-2a |
| FST-3 | They may be spread over the start areas as its player likes, or leave one empty. | FST-3a, FST-3b |
| FST-4 | Not outside the start areas. | FST-3a |
| FST-5 | Not for more money than it has. | FST-5a |
| FST-6 | Only units of its own level. | FST-6a |
| FST-7 | Only as many as its set has counters. | FST-7a |
| FST-8 | Ships only in a coastal area. | FST-8a |
| FST-9 | During a World war the total cost is halved. | FST-9a |
| FST-10 | Elephants only as many as its leaders, an Administrator counting as two, and none without a leader. | FST-10a |
| FST-11 | An empire that sets up no unit is gone at once, and its card goes to the discard pile. | FST-11a |

## When someone is already there

| Id | What must be true | Cases |
| --- | --- | --- |
| OCC-1 | Once the units are set up, units of others that didn't come over must be fought in every start area. | OCC-1a |
| OCC-2 | With battles in several start areas its player chooses the order. | OCC-2a |
| OCC-3 | An empire that loses all its units there is gone, and its card goes to the discard pile. | OCC-3a |
| OCC-4 | Units that come over are replaced by the same types, even beyond the new empire's level. | OCC-4a |
| OCC-5 | The area's fort comes over. | OCC-5a |
| OCC-6 | Its city comes over with its value, even one the new empire couldn't build. | OCC-6a |
| OCC-7 | A Barbarian empire destroys the city and the fort instead. | OCC-7a |
| OCC-8 | The artefacts there come over. | OCC-8a |
| OCC-9 | So does the temple (option 12). | OCC-9a |
| OCC-10 | Unnamed leaders there come over. | OCC-10a |
| OCC-11 | A named leader there goes to the nearest area of its empire. | OCC-11a |
| OCC-12 | An empire whose capital was there has no capital. | OCC-12a |
| OCC-13 | An empire that has no units left after that is gone, and its card goes to the discard pile. | OCC-13a |
| OCC-14 | Units the new empire has no counter left for aren't replaced; they stay their empire's and must be fought (AMBIG-200). | OCC-14a |
| OCC-15 | A start area in disorder stays in disorder. | OCC-15a |

## Its capital and homeland

| Id | What must be true | Cases |
| --- | --- | --- |
| CPL-1 | After any battles, an empire that isn't Barbarian puts its capital in a start area. | CPL-1a |
| CPL-2 | With a value of 1 in age 1, 3 in ages 2 and 3, 5 in ages 4 to 6 and 7 in age 7. | CPL-2a, CPL-2b, CPL-2c, CPL-2d, CPL-2e, CPL-2f, CPL-2g |
| CPL-3 | A higher city there keeps its value. | CPL-3a, OCC-6a |
| CPL-4 | A lower one becomes the capital, with the capital's value. | CPL-4a |
| CPL-5 | Its player chooses if it holds more than one start area. | CPL-5a |
| CPL-6 | Only a start area it holds. | CPL-5a |
| CPL-7 | The capital's area is its homeland. | CPL-5a |
| CPL-8 | A Barbarian empire has no capital; it names a start area as its homeland. | CPL-8a |

## Forts and what comes last

| Id | What must be true | Cases |
| --- | --- | --- |
| FRT-1 | It may fortify any of its start areas for 5 money each. | FRT-1a |
| FRT-2 | Also after the battles, once its capital stands, with the money it has left. | FRT-2a, FRT-2b |
| FRT-3 | Not where someone else still is. | FRT-2a |
| FRT-4 | Not outside the start areas. | FRT-1a |
| FRT-5 | Only one in an area. | FRT-1a |
| FRT-6 | A Barbarian empire can't. | FRT-6a |
| FRT-7 | Free Manoeuvres come after the battles, the capital and the forts. | FRT-7a |
| FRT-8 | It has its Free progress in the turn it starts. | FRT-8a |
| FRT-9 | It takes part in that turn's Harvest. | FRT-8a |

## Free progress and Dark ages

| Id | What must be true | Cases |
| --- | --- | --- |
| DRK-1 | At the end of a turn every empire gains 1 level. | DRK-1a |
| DRK-2 | Not one in a Dark age: levels 7, 13, 15, 18, 19, 21, 33, 37, 41, 43, 45 and 49. | DRK-2a, DRK-2b, DRK-2c, DRK-2d, DRK-2e, DRK-2f, DRK-2g, DRK-2h, DRK-2i, DRK-2j, DRK-2k, DRK-2l |
| DRK-3 | Free progress takes an empire into a Dark age. | DRK-3a |
| DRK-4 | With a Scientist it goes on out of one. | DRK-4a |
| DRK-5 | A trade can take an empire out of a Dark age, and on past it. | DRK-5a |
| DRK-6 | An empire that turned over a Wild card this turn doesn't gain it. | DRK-6a |
| DRK-7 | With an Administrator it does. | DRK-7a |
| DRK-8 | A Wild card its player used to start an empire takes nothing from the new empire. | DRK-8a |

## Cadenced progress (option 9)

| Id | What must be true | Cases |
| --- | --- | --- |
| CDN-1 | Once all action markers are placed, the First player puts three cadence markers on the track. | CDN-1a |
| CDN-2 | Three different ones. | CDN-1a |
| CDN-3 | They stay secret from the others until the End of turn. | none: every player's cards are open on the page; `src/__tests__/cadenceSecret.test.ts` checks what each player is sent |
| CDN-4 | An empire gains 1 level as usual, whatever it did. | CDN-4a |
| CDN-5 | 1 more with a Trade number of +2 or more, if it did the action in the “extra progress” box. | CDN-5a, CDN-5b |
| CDN-6 | Not with a Trade number of +1. | CDN-6a |
| CDN-7 | None if it did the action in the “no progress” box. | CDN-7a, CDN-7b |
| CDN-8 | None with a Trade number below 0, if it did the action in the “no progress if trade <0” box. | CDN-8a |
| CDN-9 | A Trade number of 0 isn't below 0. | CDN-9a |
| CDN-10 | A Wild card counts as the action it was used for, and without an Administrator costs 1 more. | CDN-10a, CDN-10b |
| CDN-11 | If a discarded empire earned the extra progress, one other empire of its player, their choice, gets it. | CDN-11a |
| CDN-12 | If a discarded empire suffered a “no progress”, all its player's other empires lose 1. | CDN-12a, CDN-12b |
| CDN-13 | An empire in a Dark age doesn't go forward without a Scientist. | CDN-13a |
| CDN-14 | But it goes back if it must. | CDN-14a |
| CDN-15 | Two levels don't take an empire through a Dark age: it stops in it. | CDN-15a, CDN-15b |
| CDN-16 | With a Scientist they do. | CDN-16a |
| CDN-17 | An empire with 2 levels coming may take only 1. | none: not in the game yet, it always takes both |

## Discarding an empire

| Id | What must be true | Cases |
| --- | --- | --- |
| DCD-1 | A Discard empire action takes the empire it is on off the map: its units and leaders. | DCD-1a |
| DCD-2 | Its capital becomes a city of the same value. | DCD-2a |
| DCD-3 | Its other cities stay. | DCD-2a |
| DCD-4 | Its forts go (Lior, 20 Dec 2026). | DCD-4a |
| DCD-5 | Its artefacts go, on the map and on its card. | DCD-5a |
| DCD-6 | So does the disorder in its areas. | DCD-6a |
| DCD-7 | Its temples stay (Lior, 17 Dec 2026). | DCD-7a |
| DCD-8 | Its areas are nobody's. | DCD-1a |
| DCD-9 | Its card goes to the discard pile. | DCD-1a |
| DCD-10 | Its player keeps the glory it earned. | DCD-10a |
| DCD-11 | It earns nothing at that turn's Harvest. | DCD-10a |
| DCD-12 | Another empire of the same player stays. | DCD-12a |
| DCD-13 | A player can leave the marker face down and keep the empire. | DCD-13a |

## Falling without a Discard empire action

| Id | What must be true | Cases |
| --- | --- | --- |
| FAL-1 | An empire that loses its last unit in a battle is gone at once. | FAL-1a |
| FAL-2 | So is one that loses it at sea. | FAL-2a |
| FAL-3 | So is one that can't pay for its last unit. | FAL-3a |
| FAL-4 | Its card goes to the discard pile. | FAL-1a |
| FAL-5 | Its marker, if not turned over yet, may still be used for Destiny. | FAL-1a |
| FAL-6 | Used for a Manoeuvre it does nothing. | FAL-6a |
| FAL-7 | An empire with a unit left stays, even without its capital. | FAL-7a |
| FAL-8 | Used for a Civilise it can only play cards. | FAL-8a |

## Neutral kingdoms (option 10)

| Id | What must be true | Cases |
| --- | --- | --- |
| KGD-1 | Each unit a discarded empire had on land becomes a kingdom unit of the same type. | KGD-1a |
| KGD-2 | Its units at sea don't, nor do its ships and aircraft on land. | KGD-2a |
| KGD-3 | Each area with kingdom units is a kingdom's, with its city and without fort, artefacts or disorder. | KGD-1a |
| KGD-4 | An area whose units can't be paid for becomes a kingdom's in the same way. | KGD-4a |
| KGD-5 | Kingdom units are limited to the counters in the box; a unit beyond them isn't replaced (Lior, 20 Dec 2026). | KGD-5a |
| KGD-6 | Without option 10 the areas are left empty. | KGD-6a |

## A player who leaves

| Id | What must be true | Cases |
| --- | --- | --- |
| LVE-1 | When a player gives up and two or more others play on, their empires are discarded (AMBIG-36). | LVE-1a |
| LVE-2 | The others play on, without that player's markers. | LVE-1a |

## The cards

### Pharaonic Egyptians

In the game (`card-1`): “Ages: 1, 2 · Set-up: -1 (age 1 +1) · Money: 15 · Starts: Egypt (L6)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S1-1 | It may start in ages 1 and 2, 1 level behind the most advanced empire (1 level ahead of it in age 1), with 15 money, in Egypt. | S1-1a, S1-1b |
| S1-2 | Not in age 3. | S1-2a |
| S1-7 | On an empty map it starts 1 level ahead of the first space of age 1, on level 2 (the rulebook's example). | S1-7a |

### Sumerians

In the game (`card-2`): “Ages: 1 · Set-up: +1 · Money: 12 · Starts: Mesopotamia (N5)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S2-1 | It may start in age 1, 1 level ahead of the most advanced empire, with 12 money, in Mesopotamia. | S2-1a |
| S2-2 | Not in age 2. | S2-2a |

### Harappans

In the game (`card-3`): “Ages: 1 · Set-up: -1 · Money: 10 · Starts: Sind (Q5)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S3-1 | It may start in age 1, 1 level behind the most advanced empire, with 10 money, in Sind. | S3-1a |
| S3-2 | Not in age 2. | S3-2a |

### Shang (Yin)

In the game (`card-4`): “Ages: 1 (and 2 if Zhou (c108) and Qin (c100) not in play) · Set-up: -4 · Money: 12 · Starts: Hopeh (R2)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S4-1 | It may start in age 1, 4 levels behind the most advanced empire, with 12 money, in Hopeh. | S4-1a |
| S4-3 | Also in age 2, if neither the Zhou (Chou) nor the Qin (Ch’in) are in play. | S4-3a |
| S4-4 | Otherwise not in age 2. | S4-4a, S4-4b |

### Hellenes

In the game (`card-5`): “Ages: 1, 2 · Set-up: -2 · Money: 12 · Starts: Greece (K5)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S5-1 | It may start in ages 1 and 2, 2 levels behind the most advanced empire, with 12 money, in Greece. | S5-1a, S5-1b |
| S5-2 | Not in age 3. | S5-2a |

### Assyrians

In the game (`card-6`): “Ages: 1, 2 · Set-up: -3 · Money: 15 x age · Starts: Assyria (N5)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S6-1 | It may start in ages 1 and 2, 3 levels behind the most advanced empire, with 15 money for each age it is in, in Assyria. | S6-1a, S6-1b |
| S6-2 | Not in age 3. | S6-2a |

### Aryans

In the game (`card-7`): “Ages: 1, 2 · Set-up: -4 · Money: 15 · Starts: any steppe area”

| Id | What must be true | Cases |
| --- | --- | --- |
| S7-1 | It may start in ages 1 and 2, 4 levels behind the most advanced empire, with 15 money, in a steppe area. | S7-1a, S7-1b |
| S7-2 | Not in age 3. | S7-2a |
| S7-7 | Not outside the steppe. | S7-7a |

### Hittites

In the game (`card-8`): “Ages: 1 (& 2 if Cappadocia neutral) · Set-up: -2 · Money: 15 · Starts: Cappadocia (M4)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S8-1 | It may start in age 1, 2 levels behind the most advanced empire, with 15 money, in Cappadocia. | S8-1a |
| S8-3 | Also in age 2, if Cappadocia is neutral. | S8-3a, S8-3b |
| S8-4 | Otherwise not in age 2. | S8-4a |

### Phoenicians

In the game (`card-9`): “Ages: 1, 2 · Set-up: +0 · Money: 12 · Starts: Syria (M5)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S9-1 | It may start in ages 1 and 2, level with the most advanced empire, with 12 money, in Syria. | S9-1a, S9-1b |
| S9-2 | Not in age 3. | S9-2a |

### Toltecs, Aztecs

In the game (`card-10`): “Ages: 3, 4 · Set-up: -5 · Money: 18 · Starts: Mexico (A3)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S10-1 | It may start in ages 3 and 4, 5 levels behind the most advanced empire, with 18 money, in Mexico. | S10-1a, S10-1b |
| S10-2 | Not in age 2 or 5. | S10-2a, S10-2b |

### Incas

In the game (`card-11`): “Ages: 4 · Set-up: -5 · Money: 15 · Starts: Peru (B6)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S11-1 | It may start in age 4, 5 levels behind the most advanced empire, with 15 money, in Peru. | S11-1a |
| S11-2 | Not in age 3 or 5. | S11-2a, S11-2b |

### Romans

In the game (`card-12`): “Ages: 2 (& 1 if Etruscans (c52) in play) · Set-up: -2 · Money: 20 · Starts: Rome (J5)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S12-1 | It may start in age 2, 2 levels behind the most advanced empire, with 20 money, in Rome. | S12-1a |
| S12-2 | Not in age 3. | S12-2a |
| S12-3 | Also in age 1, if the Etruscans are in play. | S12-3a |
| S12-4 | Otherwise not in age 1. | S12-4a |

### Classical Persia

In the game (`card-13`): “Ages: 2 (& 3 if neither Ummayads (c24) nor Abbasids (c105) are in play) · Set-up: -3 · Money: 18 · Starts: Persia (O5)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S13-1 | It may start in age 2, 3 levels behind the most advanced empire, with 18 money, in Persia. | S13-1a |
| S13-2 | Not in age 1. | S13-2a |
| S13-3 | Also in age 3, if neither the Umayyad nor the Abbasid are in play. | S13-3a |
| S13-4 | Otherwise not in age 3. | S13-4a, S13-4b |

### Celts, Gauls

In the game (`card-14`): “Ages: 1, 2 · Set-up: -1 · Money: 17 · Starts: Black Forest and/or Austria (J4)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S14-1 | It may start in ages 1 and 2, 1 level behind the most advanced empire, with 17 money, in Black Forest and Austria. | S14-1a, S14-1b |
| S14-2 | Not in age 3. | S14-2a |

### Macedonians

In the game (`card-15`): “Ages: 2 (& 1 if Hellenes (c5) in play) · Set-up: -3 · Money: 18 · Starts: Epirus (K5)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S15-1 | It may start in age 2, 3 levels behind the most advanced empire, with 18 money, in Epirus. | S15-1a |
| S15-2 | Not in age 3. | S15-2a |
| S15-3 | Also in age 1, if the Hellenes are in play. | S15-3a |
| S15-4 | Otherwise not in age 1. | S15-4a |

### Parthians

In the game (`card-16`): “Ages: 2 · Set-up: -4 · Money: 20 · Starts: Parthia (O4)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S16-1 | It may start in age 2, 4 levels behind the most advanced empire, with 20 money, in Parthia. | S16-1a |
| S16-2 | Not in age 1 or 3. | S16-2a, S16-2b |

### Mauryans, Guptas

In the game (`card-17`): “Ages: 2, 3 · Set-up: +0 · Money: 18 · Starts: Hyderabad (R4)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S17-1 | It may start in ages 2 and 3, level with the most advanced empire, with 18 money, in Hyderabad. | S17-1a, S17-1b |
| S17-2 | Not in age 1 or 4. | S17-2a, S17-2b |

### Marathas

In the game (`card-18`): “Ages: 5~6 (& 7 if India (c151) not in play) · Set-up: -3 · Money: 20 · Starts: Maharashtra (Q5)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S18-1 | It may start in ages 5 and 6, 3 levels behind the most advanced empire, with 20 money, in Maharashtra. | S18-1a, S18-1b |
| S18-2 | Not in age 4. | S18-2a |
| S18-3 | Also in age 7, if the India aren’t in play. | S18-3a |
| S18-4 | Otherwise not in age 7. | S18-4a |

### Steppe Nomads

In the game (`card-19`): “Ages: 2~5 · Set-up: -5 · Money: 5 x age · Starts: any steppe area”

| Id | What must be true | Cases |
| --- | --- | --- |
| S19-1 | It may start in ages 2 to 5, 5 levels behind the most advanced empire, with 5 money for each age it is in, in a steppe area. | S19-1a, S19-1b, S19-1c, S19-1d |
| S19-2 | Not in age 1 or 6. | S19-2a, S19-2b |
| S19-7 | Not outside the steppe. | S19-7a |

### Goths

In the game (`card-20`): “Ages: 2 (& 3 if neither Ostrogoths (c124) nor Visigoths (c125) in play) · Set-up: -6 · Money: 20 · Starts: Baltic (K3)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S20-1 | It may start in age 2, 6 levels behind the most advanced empire, with 20 money, in Baltic. | S20-1a |
| S20-2 | Not in age 1. | S20-2a |
| S20-3 | Also in age 3, if neither the Ostrogoths nor the Visigoths are in play. | S20-3a |
| S20-4 | Otherwise not in age 3. | S20-4a, S20-4b |
| S20-7 | Alaric may lead it from the start in age 2. | S20-7a |
| S20-8 | Not while the Visigoths are in play. | S20-8a |

### Franks

In the game (`card-21`): “Ages: 3 (& 2 if Romans (c12) in play) and only if French (c32) not in play · Set-up: -5 · Money: 25 · Starts: Burgundy (I4), Black Forest or Low Countries (J4)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S21-1 | It may start in age 3, 5 levels behind the most advanced empire, with 25 money, in Burgundy, Black Forest or Low Countries. | S21-1a |
| S21-2 | Not in age 4. | S21-2a |
| S21-3 | Also in age 2, if the Romans are in play. | S21-3a |
| S21-4 | Otherwise not in age 2. | S21-4a |
| S21-5 | Never while the French are in play. | S21-5a |
| S21-6 | In one of its start areas, its player’s choice, not in several (Lior, 26 Dec 2026). | S21-6a |

### The Shogunate

In the game (`card-22`): “Ages: 2~5 (and 6 if Modern Japan (c96) not in play) · Set-up: -4 · Money: 12 · Starts: Honshu (S0)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S22-1 | It may start in ages 2 to 5, 4 levels behind the most advanced empire, with 12 money, in Honshu. | S22-1a, S22-1b, S22-1c, S22-1d |
| S22-2 | Not in age 1. | S22-2a |
| S22-3 | Also in age 6, if the Modern Japan aren’t in play. | S22-3a |
| S22-4 | Otherwise not in age 6. | S22-4a |

### Saxons

In the game (`card-23`): “Ages: 2, 3 · Set-up: -5 · Money: 20 · Starts: Germany (J4)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S23-1 | It may start in ages 2 and 3, 5 levels behind the most advanced empire, with 20 money, in Germany. | S23-1a, S23-1b |
| S23-2 | Not in age 1 or 4. | S23-2a, S23-2b |

### Umayyad

In the game (`card-24`): “Ages: 3 (and 2 if Romans (c12) and Classical Persians (c13) are in play) · Set-up: -2 · Money: 20 · Starts: Medina (N6)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S24-1 | It may start in age 3, 2 levels behind the most advanced empire, with 20 money, in Medina. | S24-1a |
| S24-2 | Not in age 4. | S24-2a |
| S24-3 | Also in age 2, if the Romans and the Classical Persia are in play. | S24-3a |
| S24-4 | Otherwise not in age 2. | S24-4a, S24-4b, S24-4c |

### Khmers

In the game (`card-25`): “Ages: 3~6 · Set-up: -2 · Money: 15 · Starts: Cambodia (U4)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S25-1 | It may start in ages 3 to 6, 2 levels behind the most advanced empire, with 15 money, in Cambodia. | S25-1a, S25-1b, S25-1c, S25-1d |
| S25-2 | Not in age 2 or 7. | S25-2a, S25-2b |

### Slavs

In the game (`card-26`): “Ages: 2, 3 · Set-up: -5 · Money: 7 x age · Starts: Ukraine (L4)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S26-1 | It may start in ages 2 and 3, 5 levels behind the most advanced empire, with 7 money for each age it is in, in Ukraine. | S26-1a, S26-1b |
| S26-2 | Not in age 1 or 4. | S26-2a, S26-2b |

### Srivijayans, Majahapit

In the game (`card-27`): “Ages: 3~5 · Set-up: -2 · Money: 18 · Starts: Java or Srivijaya (V5)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S27-1 | It may start in ages 3 to 5, 2 levels behind the most advanced empire, with 18 money, in Java or Srivijaya. | S27-1a, S27-1b, S27-1c |
| S27-2 | Not in age 2 or 6. | S27-2a, S27-2b |
| S27-6 | In one of its start areas, its player’s choice, not in both (Lior, 26 Dec 2026). | S27-6a |

### Swedes

In the game (`card-28`): “Ages: 3~7 · Set-up: -5 · Money: 18 · Starts: Sweden (J3)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S28-1 | It may start in ages 3 to 7, 5 levels behind the most advanced empire, with 18 money, in Sweden. | S28-1a, S28-1b, S28-1c, S28-1d, S28-1e |
| S28-2 | Not in age 2. | S28-2a |

### Modern Chinese

In the game (`card-29`): “Ages: 6, 7 · Set-up: -3 · Money: 25 · Starts: Any one area in China”

| Id | What must be true | Cases |
| --- | --- | --- |
| S29-1 | It may start in ages 6 and 7, 3 levels behind the most advanced empire, with 25 money, in one area in China. | S29-1a, S29-1b |
| S29-2 | Not in age 5. | S29-2a |
| S29-7 | Not outside China. | S29-7a |

### Vikings, Danes

In the game (`card-30`): “Ages: 3~7 · Set-up: -6 · Money: 15 · Starts: Denmark (I3)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S30-1 | It may start in ages 3 to 7, 6 levels behind the most advanced empire, with 15 money, in Denmark. | S30-1a, S30-1b, S30-1c, S30-1d, S30-1e |
| S30-2 | Not in age 2. | S30-2a |

### Ghana, Mali

In the game (`card-31`): “Ages: 3~5 (and 2 if Mali not neutral) · Set-up: -6 · Money: 12 · Starts: Mali (H6)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S31-1 | It may start in ages 3 to 5, 6 levels behind the most advanced empire, with 12 money, in Mali. | S31-1a, S31-1b, S31-1c |
| S31-2 | Not in age 6. | S31-2a |
| S31-3 | Also in age 2, if an empire has units in Mali. | S31-3a |
| S31-4 | Otherwise not in age 2. | S31-4a |

### French

In the game (`card-32`): “Ages: 4~7 (& 3 if Franks in play) · Set-up: -3 · Money: 25 · Starts: Burgundy (I4) or all Frank (c21) areas in & adjacent to Normandy”

| Id | What must be true | Cases |
| --- | --- | --- |
| S32-1 | It may start in ages 4 to 7, 3 levels behind the most advanced empire, with 25 money, in Burgundy. | S32-1a, S32-1b, S32-1c, S32-1d |
| S32-3 | Also in age 3, if the Franks are in play. | S32-3a |
| S32-4 | Otherwise not in age 3. | S32-4a |
| S32-7 | Instead of in Burgundy it may start in all the Franks’ areas in and next to Normandy: all of them, no others, and not in Burgundy too. | S32-7a, S32-7b |

### Germans

In the game (`card-33`): “Ages: 3~7 (& 2 if Romans (c12) in play) · Set-up: -5 · Money: 5 x age · Starts: Black Forest (J4) or all Frank (c21) areas in & adjacent to Germany”

| Id | What must be true | Cases |
| --- | --- | --- |
| S33-1 | It may start in ages 3 to 7, 5 levels behind the most advanced empire, with 5 money for each age it is in, in Black Forest. | S33-1a, S33-1b, S33-1c, S33-1d, S33-1e |
| S33-3 | Also in age 2, if the Romans are in play. | S33-3a |
| S33-4 | Otherwise not in age 2. | S33-4a |
| S33-7 | Instead of in Black Forest it may start in all the Franks’ areas in and next to Germany: all of them, no others, and not in Black Forest too. | S33-7a |

### Russians

In the game (`card-34`): “Ages: 4~7 (& 3 if Slavs (c26) in play) · Set-up: -5 · Money: 5 x age · Starts: Muscovy (M3) or Novgorod (L3)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S34-1 | It may start in ages 4 to 7, 5 levels behind the most advanced empire, with 5 money for each age it is in, in Muscovy or Novgorod. | S34-1a, S34-1b, S34-1c, S34-1d |
| S34-3 | Also in age 3, if the Slavs are in play. | S34-3a |
| S34-4 | Otherwise not in age 3. | S34-4a |
| S34-6 | In one of its start areas, its player’s choice, not in both (Lior, 26 Dec 2026). | S34-6a |

### Spanish

In the game (`card-35`): “Ages: 4~7 · Set-up: -4 · Money: 20 · Starts: Castile or Aragon (H5)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S35-1 | It may start in ages 4 to 7, 4 levels behind the most advanced empire, with 20 money, in Castile or Aragon. | S35-1a, S35-1b, S35-1c, S35-1d |
| S35-2 | Not in age 3. | S35-2a |
| S35-6 | In one of its start areas, its player’s choice, not in both (Lior, 26 Dec 2026). | S35-6a |

### Normans

In the game (`card-36`): “Ages: 3 · Set-up: -2 · Money: 18 · Starts: Normandy (H4)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S36-1 | It may start in age 3, 2 levels behind the most advanced empire, with 18 money, in Normandy. | S36-1a |
| S36-2 | Not in age 2 or 4. | S36-2a, S36-2b |

### English

In the game (`card-37`): “Ages: 4~7 (& 3 if Saxons (c23), Normans (c36) or Vikings, Danes (c30) in England) · Set-up: -2 · Money: 25 · Starts: England (H4)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S37-1 | It may start in ages 4 to 7, 2 levels behind the most advanced empire, with 25 money, in England. | S37-1a, S37-1b, S37-1c, S37-1d |
| S37-3 | Also in age 3, if the Saxons, the Normans or the Vikings, Danes hold England. | S37-3a, S37-3b, S37-3c |
| S37-4 | Otherwise not in age 3. | S37-4a, S37-4b |

### Manchu (Qing)

In the game (`card-38`): “Ages: 4~6 (& 7 if Modern Chinese (c29) not in play) · Set-up: -5 · Money: 25 · Starts: Manchuria (Q1)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S38-1 | It may start in ages 4 to 6, 5 levels behind the most advanced empire, with 25 money, in Manchuria. | S38-1a, S38-1b, S38-1c |
| S38-2 | Not in age 3. | S38-2a |
| S38-3 | Also in age 7, if the Modern Chinese aren’t in play. | S38-3a |
| S38-4 | Otherwise not in age 7. | S38-4a |

### Poles

In the game (`card-39`): “Ages: 3~7 · Set-up: -2 · Money: 15 · Starts: Poland (K4)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S39-1 | It may start in ages 3 to 7, 2 levels behind the most advanced empire, with 15 money, in Poland. | S39-1a, S39-1b, S39-1c, S39-1d, S39-1e |
| S39-2 | Not in age 2. | S39-2a |

### Portuguese

In the game (`card-40`): “Ages: 4~7 (& 3 if Spanish (c35) in play) · Set-up: -2 · Money: 10 · Starts: Portugal (G5)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S40-1 | It may start in ages 4 to 7, 2 levels behind the most advanced empire, with 10 money, in Portugal. | S40-1a, S40-1b, S40-1c, S40-1d |
| S40-3 | Also in age 3, if the Spanish are in play. | S40-3a |
| S40-4 | Otherwise not in age 3. | S40-4a |

### Mongols

In the game (`card-41`): “Ages: 3, 4 · Set-up: -5 · Money: 30 · Starts: Mongolia (P2)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S41-1 | It may start in ages 3 and 4, 5 levels behind the most advanced empire, with 30 money, in Mongolia. | S41-1a, S41-1b |
| S41-2 | Not in age 2 or 5. | S41-2a, S41-2b |

### Zimbabweans

In the game (`card-42`): “Ages: 3~7 · Set-up: -6 · Money: 15 · Starts: Zimbabwe (L8)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S42-1 | It may start in ages 3 to 7, 6 levels behind the most advanced empire, with 15 money, in Zimbabwe. | S42-1a, S42-1b, S42-1c, S42-1d, S42-1e |
| S42-2 | Not in age 2. | S42-2a |

### Venetians

In the game (`card-43`): “Ages: 3~5 (& only if Italians (c44) are not in play) · Set-up: +1 · Money: 4 x age · Starts: Cisalpine (J4)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S43-1 | It may start in ages 3 to 5, 1 level ahead of the most advanced empire, with 4 money for each age it is in, in Cis-Alpine. | S43-1a, S43-1b, S43-1c |
| S43-2 | Not in age 2 or 6. | S43-2a, S43-2b |
| S43-5 | Never while the Italians are in play. | S43-5a |

### Italians

In the game (`card-44`): “Ages: 4~7 · Set-up: +0 · Money: 15 · Starts: Cisalpine (J4)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S44-1 | It may start in ages 4 to 7, level with the most advanced empire, with 15 money, in Cis-Alpine. | S44-1a, S44-1b, S44-1c, S44-1d |
| S44-2 | Not in age 3. | S44-2a |

### Ethiopians

In the game (`card-45`): “Ages: 2~7 · Set-up: -4 · Money: 3 x age · Starts: Ethiopia (M7)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S45-1 | It may start in ages 2 to 7, 4 levels behind the most advanced empire, with 3 money for each age it is in, in Ethiopia. | S45-1a, S45-1b, S45-1c, S45-1d, S45-1e, S45-1f |
| S45-2 | Not in age 1. | S45-2a |

### Hapsburgs

In the game (`card-46`): “Ages: 4~6 · Set-up: -1 · Money: 15 + age · Starts: Austria (J4)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S46-1 | It may start in ages 4 to 6, 1 level behind the most advanced empire, with 15 plus its age in money, in Austria. | S46-1a, S46-1b, S46-1c |
| S46-2 | Not in age 3 or 7. | S46-2a, S46-2b |

### Ottomans

In the game (`card-47`): “Ages: 4~6 (& 3 if Seljuks (c93) not in play) · Set-up: -1 (-3 in age 6) · Money: 25 · Starts: Cappadocia (M5)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S47-1 | It may start in ages 4 to 6, 1 level behind the most advanced empire (3 levels behind it in age 6), with 25 money, in Cappadocia. | S47-1a, S47-1b, S47-1c |
| S47-2 | Not in age 7. | S47-2a |
| S47-3 | Also in age 3, if the Seljuks aren’t in play. | S47-3a |
| S47-4 | Otherwise not in age 3. | S47-4a |

### Mughals

In the game (`card-48`): “Ages: 4~6 · Set-up: -5 · Money: 25 · Starts: Trans Oxiana (O3)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S48-1 | It may start in ages 4 to 6, 5 levels behind the most advanced empire, with 25 money, in Trans-Oxiana. | S48-1a, S48-1b, S48-1c |
| S48-2 | Not in age 3 or 7. | S48-2a, S48-2b |

### Dutch

In the game (`card-49`): “Ages: 4~7 · Set-up: +0 · Money: 15 · Starts: Low countries (I4)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S49-1 | It may start in ages 4 to 7, level with the most advanced empire, with 15 money, in Low Countries. | S49-1a, S49-1b, S49-1c, S49-1d |
| S49-2 | Not in age 3. | S49-2a |

### United States

In the game (`card-50`): “Ages: 6, 7 (& 5 if the start area’s capital is outside North America) · Set-up: -2 · Money: 3 x age · Starts: One Nth. American area”

| Id | What must be true | Cases |
| --- | --- | --- |
| S50-1 | It may start in ages 6 and 7, 2 levels behind the most advanced empire, with 3 money for each age it is in, in one North American area. | S50-1a, S50-1b |
| S50-3 | Also in age 5, if its start area belongs to an empire whose capital is outside North America. | S50-3a |
| S50-4 | Otherwise not in age 5. | S50-4a, S50-4b |
| S50-7 | Not outside North America. | S50-7a |

### Zulus

In the game (`card-51`): “Ages: 5~7 · Set-up: -5 · Money: 12 · Starts: Zululand (M9)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S51-1 | It may start in ages 5 to 7, 5 levels behind the most advanced empire, with 12 money, in Zululand. | S51-1a, S51-1b, S51-1c |
| S51-2 | Not in age 4. | S51-2a |

### Etruscans

In the game (`card-52`): “Ages: 2 (& 1 if Cisalpine unoccupied) · Set-up: -2 · Money: 15 · Starts: Cisalpine (J4)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S52-1 | It may start in age 2, 2 levels behind the most advanced empire, with 15 money, in Cis-Alpine. | S52-1a |
| S52-2 | Not in age 3. | S52-2a |
| S52-3 | Also in age 1, if Cisalpine is unoccupied. | S52-3a |
| S52-4 | Otherwise not in age 1. | S52-4a, S52-4b |

### Vandals

In the game (`card-53`): “Ages: 2, 3 · Set-up: -6 · Money: 20 · Starts: Black Forest (J4)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S53-1 | It may start in ages 2 and 3, 6 levels behind the most advanced empire, with 20 money, in Black Forest. | S53-1a, S53-1b |
| S53-2 | Not in age 1 or 4. | S53-2a, S53-2b |

### Byzantines

In the game (`card-54`): “Ages: 3, 4 · Set-up: -2 (or Romans, Hellenes or Macedonians if in play) · Money: 10 + transfer half Hellene, Macedonian & Roman money to you · Starts: Thracia (K4) and all Hellenes (c5), Macedonian (c15) & Roman (c12) coastal areas adjacent to the East Mediterranean sea area (L5)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S54-1 | It may start in ages 3 and 4, 2 levels behind the most advanced empire, with 10 money, in Thracia. | S54-1a, S54-1b |
| S54-2 | Not in age 2 or 5. | S54-2a, S54-2b |
| S54-7 | It also starts in every coastal area next to the Eastern Mediterranean that the Hellenes, Macedonians or Romans hold, without a choice (rulebook example), and in none of their other areas. | S54-7a |
| S54-8 | It may start level with the Romans, the Hellenes or the Macedonians instead, its player’s choice (rulebook example). | S54-8a, S54-8b, S54-8c |
| S54-9 | It takes half the money of each of those empires, half a coin counting up (AMBIG-200). | S54-9a |

### Jurchens

In the game (`card-55`): “Ages: 3 (& 4 if Mongols (c41) not in play) · Set-up: -4 · Money: 18 · Starts: Manchuria (Q1)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S55-1 | It may start in age 3, 4 levels behind the most advanced empire, with 18 money, in Manchuria. | S55-1a |
| S55-2 | Not in age 2. | S55-2a |
| S55-3 | Also in age 4, if the Mongols aren’t in play. | S55-3a |
| S55-4 | Otherwise not in age 4. | S55-4a |

### Syracusans

In the game (`card-56`): “Ages: 2 (& 1 if Hellenes (c5) in play) · Set-up: +0 · Money: 15 · Starts: Sicily (J5)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S56-1 | It may start in age 2, level with the most advanced empire, with 15 money, in Sicily. | S56-1a |
| S56-2 | Not in age 3. | S56-2a |
| S56-3 | Also in age 1, if the Hellenes are in play. | S56-3a |
| S56-4 | Otherwise not in age 1. | S56-4a |

### Teotihuacán, Olmec

In the game (`card-57`): “Ages: 1, 2 (& 3 if Mayans (c58) not in play) · Set-up: -7 · Money: 10 · Starts: Mexico (A3)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S57-1 | It may start in ages 1 and 2, 7 levels behind the most advanced empire, with 10 money, in Mexico. | S57-1a, S57-1b |
| S57-3 | Also in age 3, if the Mayans aren’t in play. | S57-3a |
| S57-4 | Otherwise not in age 3. | S57-4a |

### Mayans

In the game (`card-58`): “Ages: 3 (& 2 if Olmecs (c57) in play) · Set-up: -5 · Money: 12 · Starts: Yucatan (A4)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S58-1 | It may start in age 3, 5 levels behind the most advanced empire, with 12 money, in Yucatan. | S58-1a |
| S58-2 | Not in age 4. | S58-2a |
| S58-3 | Also in age 2, if the Teotihuacán, Olmec are in play. | S58-3a |
| S58-4 | Otherwise not in age 2. | S58-4a |

### Cimmerians

In the game (`card-59`): “Ages: 2 (& 1 if any European land area is occupied) · Set-up: -6 · Money: 10 · Starts: Ukraine (L4)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S59-1 | It may start in age 2, 6 levels behind the most advanced empire, with 10 money, in Ukraine. | S59-1a |
| S59-2 | Not in age 3. | S59-2a |
| S59-3 | Also in age 1, if any land area in Europe is occupied. | S59-3a |
| S59-4 | Otherwise not in age 1. | S59-4a |

### Chavin, Mochica

In the game (`card-60`): “Ages: 2, 3 · Set-up: -7 · Money: 10 · Starts: Peru (B6)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S60-1 | It may start in ages 2 and 3, 7 levels behind the most advanced empire, with 10 money, in Peru. | S60-1a, S60-1b |
| S60-2 | Not in age 1 or 4. | S60-2a, S60-2b |

### Chimu

In the game (`card-61`): “Ages: 3, 4 · Set-up: -6 · Money: 12 · Starts: Ecuador (B5)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S61-1 | It may start in ages 3 and 4, 6 levels behind the most advanced empire, with 12 money, in Ecuador. | S61-1a, S61-1b |
| S61-2 | Not in age 2 or 5. | S61-2a, S61-2b |

### Minoans

In the game (`card-62`): “Ages: 1 (& 2 if Hellenes (c5) not in play) · Set-up: +1 · Money: 10 · Starts: Crete (L5)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S62-1 | It may start in age 1, 1 level ahead of the most advanced empire, with 10 money, in Crete. | S62-1a |
| S62-3 | Also in age 2, if the Hellenes aren’t in play. | S62-3a |
| S62-4 | Otherwise not in age 2. | S62-4a |

### Satavahana

In the game (`card-63`): “Ages: 2 · Set-up: -5 · Money: 18 · Starts: Pallava (R5)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S63-1 | It may start in age 2, 5 levels behind the most advanced empire, with 18 money, in Pallava. | S63-1a |
| S63-2 | Not in age 1 or 3. | S63-2a, S63-2b |

### Tamils

In the game (`card-64`): “Ages: 2~4 · Set-up: -4 · Money: 15 · Starts: Pandya (R5)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S64-1 | It may start in ages 2 to 4, 4 levels behind the most advanced empire, with 15 money, in Pandya. | S64-1a, S64-1b, S64-1c |
| S64-2 | Not in age 1 or 5. | S64-2a, S64-2b |

### Sinhalese

In the game (`card-65`): “Ages: 2~5 · Set-up: -5 · Money: 17 · Starts: Sinhala (S5)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S65-1 | It may start in ages 2 to 5, 5 levels behind the most advanced empire, with 17 money, in Sinhala. | S65-1a, S65-1b, S65-1c, S65-1d |
| S65-2 | Not in age 1 or 6. | S65-2a, S65-2b |

### Armenians

In the game (`card-66`): “Ages: 2~4 · Set-up: -5 · Money: 15 · Starts: Armenia (M5)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S66-1 | It may start in ages 2 to 4, 5 levels behind the most advanced empire, with 15 money, in Armenia. | S66-1a, S66-1b, S66-1c |
| S66-2 | Not in age 1 or 5. | S66-2a, S66-2b |

### Benin

In the game (`card-67`): “Ages: 3~6 · Set-up: -5 · Money: 15 · Starts: Benin (J7)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S67-1 | It may start in ages 3 to 6, 5 levels behind the most advanced empire, with 15 money, in Benin. | S67-1a, S67-1b, S67-1c, S67-1d |
| S67-2 | Not in age 2 or 7. | S67-2a, S67-2b |

### Huns

In the game (`card-68`): “Ages: 2, 3 · Set-up: -2 · Money: 25 · Starts: any steppe area”

| Id | What must be true | Cases |
| --- | --- | --- |
| S68-1 | It may start in ages 2 and 3, 2 levels behind the most advanced empire, with 25 money, in a steppe area. | S68-1a, S68-1b |
| S68-2 | Not in age 1 or 4. | S68-2a, S68-2b |
| S68-7 | Not outside the steppe. | S68-7a |

### Fatimids

In the game (`card-69`): “Ages: 3 · Set-up: -2 (or Umayyads (c24)) · Money: 15 · Starts: Mauretania (H5)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S69-1 | It may start in age 3, 2 levels behind the most advanced empire, with 15 money, in Mauretania. | S69-1a |
| S69-2 | Not in age 2 or 4. | S69-2a, S69-2b |
| S69-7 | It may start level with the Umayyads instead. | S69-7a |

### Norwegians

In the game (`card-70`): “Ages: 4~7 (& 3 if Vikings, Danes (c30) in play) · Set-up: -4 (or Vikings, Danes) · Money: 15 · Starts: Norway (I3)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S70-1 | It may start in ages 4 to 7, 4 levels behind the most advanced empire, with 15 money, in Norway. | S70-1a, S70-1b, S70-1c, S70-1d |
| S70-3 | Also in age 3, if the Vikings, Danes are in play. | S70-3a |
| S70-4 | Otherwise not in age 3. | S70-4a |
| S70-7 | It may start level with the Vikings, Danes instead. | S70-7a |

### Koreans

In the game (`card-71`): “Ages: 3~7 · Set-up: -4 · Money: 15 · Starts: Korea (R1)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S71-1 | It may start in ages 3 to 7, 4 levels behind the most advanced empire, with 15 money, in Korea. | S71-1a, S71-1b, S71-1c, S71-1d, S71-1e |
| S71-2 | Not in age 2. | S71-2a |

### Magyars

In the game (`card-72`): “Ages: 3, 4 · Set-up: -5 · Money: 18 · Starts: Volga (N3)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S72-1 | It may start in ages 3 and 4, 5 levels behind the most advanced empire, with 18 money, in Volga. | S72-1a, S72-1b |
| S72-2 | Not in age 2 or 5. | S72-2a, S72-2b |

### Polynesians

In the game (`card-73`): “Ages: 2~7 · Set-up: -5 · Money: 12 · Starts: Luzon (U3) or Mindanao (V3)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S73-1 | It may start in ages 2 to 7, 5 levels behind the most advanced empire, with 12 money, in Luzon or Mindanao. | S73-1a, S73-1b, S73-1c, S73-1d, S73-1e, S73-1f |
| S73-2 | Not in age 1. | S73-2a |
| S73-6 | In one of its start areas, its player’s choice, not in both (Lior, 26 Dec 2026). | S73-6a |

### Picts, Scots

In the game (`card-74`): “Ages: 2~5 · Set-up: -5 · Money: 15 · Starts: Scotland (H3)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S74-1 | It may start in ages 2 to 5, 5 levels behind the most advanced empire, with 15 money, in Scotland. | S74-1a, S74-1b, S74-1c, S74-1d |
| S74-2 | Not in age 1 or 6. | S74-2a, S74-2b |

### Plains Americans

In the game (`card-75`): “Ages: 3~6 · Set-up: -7 · Money: 10 · Starts: Great Plains (C2)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S75-1 | It may start in ages 3 to 6, 7 levels behind the most advanced empire, with 10 money, in Great Plains. | S75-1a, S75-1b, S75-1c, S75-1d |
| S75-2 | Not in age 2 or 7. | S75-2a, S75-2b |

### Hopewell/Algonquin

In the game (`card-76`): “Ages: 2~5 · Set-up: -6 · Money: 12 · Starts: Appalacians (C3), New England (D3), or Quebec (E3)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S76-1 | It may start in ages 2 to 5, 6 levels behind the most advanced empire, with 12 money, in Appalacians, New England or Quebec. | S76-1a, S76-1b, S76-1c, S76-1d |
| S76-2 | Not in age 1 or 6. | S76-2a, S76-2b |
| S76-6 | In one of its start areas, its player’s choice, not in several (Lior, 26 Dec 2026). | S76-6a |

### Siamese

In the game (`card-77`): “Ages: 2~7 · Set-up: -5 · Money: 15 · Starts: Siam (T4)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S77-1 | It may start in ages 2 to 7, 5 levels behind the most advanced empire, with 15 money, in Siam. | S77-1a, S77-1b, S77-1c, S77-1d, S77-1e, S77-1f |
| S77-2 | Not in age 1. | S77-2a |

### Australians

In the game (`card-78`): “Ages: 1~7 · Set-up: Most advanced empire’s age -7 · Money: 10 · Starts: Blue Mountains (Z4)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S78-1 | It may start in ages 1 to 7, behind the most advanced empire by 7 levels less the age of the game, with 10 money, in Blue Mountains. | S78-1a, S78-1b, S78-1c, S78-1d, S78-1e, S78-1f, S78-1g |

### Melanesians

In the game (`card-79`): “Ages: 2~7 · Set-up: -7 · Money: 8 · Starts: Papua (X3)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S79-1 | It may start in ages 2 to 7, 7 levels behind the most advanced empire, with 8 money, in Papua. | S79-1a, S79-1b, S79-1c, S79-1d, S79-1e, S79-1f |
| S79-2 | Not in age 1. | S79-2a |

### Sudanese

In the game (`card-80`): “Ages: 4~7 · Set-up: -6 · Money: 16 · Starts: Sudan (L6)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S80-1 | It may start in ages 4 to 7, 6 levels behind the most advanced empire, with 16 money, in Sudan. | S80-1a, S80-1b, S80-1c, S80-1d |
| S80-2 | Not in age 3. | S80-2a |

### Kongo

In the game (`card-81`): “Ages: 4~6 · Set-up: -6 · Money: 12 · Starts: Gabon (J8)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S81-1 | It may start in ages 4 to 6, 6 levels behind the most advanced empire, with 12 money, in Gabon. | S81-1a, S81-1b, S81-1c |
| S81-2 | Not in age 3 or 7. | S81-2a, S81-2b |

### Hausa States

In the game (`card-82`): “Ages: 3~5 · Set-up: -5 · Money: 14 · Starts: Hausa (J6)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S82-1 | It may start in ages 3 to 5, 5 levels behind the most advanced empire, with 14 money, in Hausa. | S82-1a, S82-1b, S82-1c |
| S82-2 | Not in age 2 or 6. | S82-2a, S82-2b |

### Kanem, Bornu

In the game (`card-83`): “Ages: 3~6 · Set-up: -6 · Money: 15 · Starts: Chad (K6)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S83-1 | It may start in ages 3 to 6, 6 levels behind the most advanced empire, with 15 money, in Chad. | S83-1a, S83-1b, S83-1c, S83-1d |
| S83-2 | Not in age 2 or 7. | S83-2a, S83-2b |

### Vietnamese

In the game (`card-84`): “Ages: 3~7 · Set-up: -3 · Money: 18 · Starts: Tong King (T3)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S84-1 | It may start in ages 3 to 7, 3 levels behind the most advanced empire, with 18 money, in Tong King. | S84-1a, S84-1b, S84-1c, S84-1d, S84-1e |
| S84-2 | Not in age 2. | S84-2a |

### Chams

In the game (`card-85`): “Ages: 2~5 · Set-up: -4 · Money: 15 · Starts: Champa (U4)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S85-1 | It may start in ages 2 to 5, 4 levels behind the most advanced empire, with 15 money, in Champa. | S85-1a, S85-1b, S85-1c, S85-1d |
| S85-2 | Not in age 1 or 6. | S85-2a, S85-2b |

### Safavids

In the game (`card-86`): “Ages: 4, 5 · Set-up: -2 · Money: 20 · Starts: Alamut (N4)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S86-1 | It may start in ages 4 and 5, 2 levels behind the most advanced empire, with 20 money, in Alamut. | S86-1a, S86-1b |
| S86-2 | Not in age 3 or 6. | S86-2a, S86-2b |

### Irish

In the game (`card-87`): “Ages: 2~7 · Set-up: -5 · Money: 12 · Starts: Ireland (H3)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S87-1 | It may start in ages 2 to 7, 5 levels behind the most advanced empire, with 12 money, in Ireland. | S87-1a, S87-1b, S87-1c, S87-1d, S87-1e, S87-1f |
| S87-2 | Not in age 1. | S87-2a |

### Inuits

In the game (`card-88`): “Ages: 2~4 · Set-up: -7 · Money: 8 · Starts: Any North American tundra area”

| Id | What must be true | Cases |
| --- | --- | --- |
| S88-1 | It may start in ages 2 to 4, 7 levels behind the most advanced empire, with 8 money, in one North American tundra area. | S88-1a, S88-1b, S88-1c |
| S88-2 | Not in age 1 or 5. | S88-2a, S88-2b |
| S88-7 | Not outside the tundra. | S88-7a |

### Papal States

In the game (`card-89`): “Ages: 3~6 (but only if Italians (c44) are not in play) · Set-up: -5 · Money: 12 · Starts: Rome (J5)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S89-1 | It may start in ages 3 to 6, 5 levels behind the most advanced empire, with 12 money, in Rome. | S89-1a, S89-1b, S89-1c, S89-1d |
| S89-2 | Not in age 2 or 7. | S89-2a, S89-2b |
| S89-5 | Never while the Italians are in play. | S89-5a |

### Mitanni

In the game (`card-90`): “Ages: 1 (& 2 if Assyrians (c6) not in play) · Set-up: -4 · Money: 18 · Starts: Alamut (N4)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S90-1 | It may start in age 1, 4 levels behind the most advanced empire, with 18 money, in Alamut. | S90-1a |
| S90-3 | Also in age 2, if the Assyrians aren’t in play. | S90-3a |
| S90-4 | Otherwise not in age 2. | S90-4a |

### Ukrainians

In the game (`card-91`): “Ages: 5~7 · Set-up: -3 (or Russians (c34), Slavs (c26) or Soviets (c134) if in play) · Money: 15 · Starts: Ukraine (L4)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S91-1 | It may start in ages 5 to 7, 3 levels behind the most advanced empire, with 15 money, in Ukraine. | S91-1a, S91-1b, S91-1c |
| S91-2 | Not in age 4. | S91-2a |
| S91-7 | It may start level with the Russians, the Slavs or the Soviet Union instead. | S91-7a, S91-7b, S91-7c |

### Carthaginians

In the game (`card-92`): “Ages: 2 (& 1 if Phoenicians (c9) in play) · Set-up: -1 · Money: 18 · Starts: Carthage (I5)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S92-1 | It may start in age 2, 1 level behind the most advanced empire, with 18 money, in Carthage. | S92-1a |
| S92-2 | Not in age 3. | S92-2a |
| S92-3 | Also in age 1, if the Phoenicians are in play. | S92-3a |
| S92-4 | Otherwise not in age 1. | S92-4a |

### Seljuks

In the game (`card-93`): “Ages: 3 (& 4 if Ottomans (c47) not in play) · Set-up: -4 · Money: 20 · Starts: Oxiana (P4)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S93-1 | It may start in age 3, 4 levels behind the most advanced empire, with 20 money, in Oxiana. | S93-1a |
| S93-2 | Not in age 2. | S93-2a |
| S93-3 | Also in age 4, if the Ottomans aren’t in play. | S93-3a |
| S93-4 | Otherwise not in age 4. | S93-4a |

### Early Finns

In the game (`card-94`): “Ages: 1, 2 · Set-up: -7 · Money: 12 · Starts: Finland (K3)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S94-1 | It may start in ages 1 and 2, 7 levels behind the most advanced empire, with 12 money, in Finland. | S94-1a, S94-1b |
| S94-2 | Not in age 3. | S94-2a |

### Kingdom of Kush

In the game (`card-95`): “Ages: 1, 2 · Set-up: -6 · Money: 11 · Starts: Nubia (M6)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S95-1 | It may start in ages 1 and 2, 6 levels behind the most advanced empire, with 11 money, in Nubia. | S95-1a, S95-1b |
| S95-2 | Not in age 3. | S95-2a |

### Modern Japan

In the game (`card-96`): “Ages: 6~7 (and 5 if The Shogunate (c22) is not in play) · Set-up: -2 · Money: 20 · Starts: Honshu (S0)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S96-1 | It may start in ages 6 and 7, 2 levels behind the most advanced empire, with 20 money, in Honshu. | S96-1a, S96-1b |
| S96-3 | Also in age 5, if the The Shogunate aren’t in play. | S96-3a |
| S96-4 | Otherwise not in age 5. | S96-4a |

### Amazons

In the game (`card-97`): “Ages: 1 · Set-up: -4 · Money: 12 · Starts: Caucasus (M4)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S97-1 | It may start in age 1, 4 levels behind the most advanced empire, with 12 money, in Caucasus. | S97-1a |
| S97-2 | Not in age 2. | S97-2a |

### Pirate State

In the game (`card-98`): “Ages: any · Set-up: -3 · Money: 20 - age · Starts: Any neutral coastal area within 3 (non-ocean) areas of an empire that may build ships”

| Id | What must be true | Cases |
| --- | --- | --- |
| S98-1 | It may start in ages 1 to 7, 3 levels behind the most advanced empire, with 20 less its age in money, in one neutral coastal area within 3 areas of an empire that may build ships. | S98-1a, S98-1b, S98-1c, S98-1d, S98-1e, S98-1f, S98-1g |
| S98-7 | Not farther than that from an empire that may build ships. | S98-7a |
| S98-8 | Not where an empire or a kingdom is. | S98-8a |
| S98-9 | Not inland. | S98-9a |

### Free State

In the game (`card-99`): “Ages: any · Set-up: Same as the start area empire · Money: 10 + age · Starts: Any leaderless disordered land area controlled by an empire with its capital on another continent.”

| Id | What must be true | Cases |
| --- | --- | --- |
| S99-1 | It may start in ages 1 to 7, with the set-up number of the empire it rises in, with 10 plus its age in money, in one leaderless land area in disorder, held by an empire whose capital is on another continent. | S99-1a, S99-1b, S99-1c, S99-1d, S99-1e, S99-1f, S99-1g |
| S99-7 | Not in an area with a leader. | S99-7a |
| S99-8 | Not in an area in good order. | S99-8a |
| S99-9 | Not on the continent of that empire’s capital. | S99-9a |

### Qin (Ch’in)

In the game (`card-100`): “Ages: 2 · Set-up: -4 · Money: 20 · Starts: Shensi (Q3)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S100-1 | It may start in age 2, 4 levels behind the most advanced empire, with 20 money, in Shensi. | S100-1a |
| S100-2 | Not in age 1 or 3. | S100-2a, S100-2b |

### Han

In the game (`card-101`): “Ages: 2 (& 3 if Tang (c102) not in play) · Set-up: -3 · Money: 20 · Starts: Shansi (Q2) or Shensi (Q3)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S101-1 | It may start in age 2, 3 levels behind the most advanced empire, with 20 money, in Shansi or Shensi. | S101-1a |
| S101-2 | Not in age 1. | S101-2a |
| S101-3 | Also in age 3, if the Tang (T’ang) aren’t in play. | S101-3a |
| S101-4 | Otherwise not in age 3. | S101-4a |
| S101-6 | In one of its start areas, its player’s choice, not in both (Lior, 26 Dec 2026). | S101-6a |

### Tang (T’ang)

In the game (`card-102`): “Ages: 3 (& 2 if Han (c101) not in play) · Set-up: -2 · Money: 15 · Starts: Shansi (Q2) or Shensi (Q3)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S102-1 | It may start in age 3, 2 levels behind the most advanced empire, with 15 money, in Shansi or Shensi. | S102-1a |
| S102-2 | Not in age 4. | S102-2a |
| S102-3 | Also in age 2, if the Han aren’t in play. | S102-3a |
| S102-4 | Otherwise not in age 2. | S102-4a |
| S102-6 | In one of its start areas, its player’s choice, not in both (Lior, 26 Dec 2026). | S102-6a |

### Song (Sung)

In the game (`card-103`): “Ages: 3 (& 4 if Ming (c104) not in play) · Set-up: -1 · Money: 18 · Starts: Honan (R2) or Kiangsi (S2)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S103-1 | It may start in age 3, 1 level behind the most advanced empire, with 18 money, in Honan or Kiangsi. | S103-1a |
| S103-2 | Not in age 2. | S103-2a |
| S103-3 | Also in age 4, if the Ming aren’t in play. | S103-3a |
| S103-4 | Otherwise not in age 4. | S103-4a |
| S103-6 | In one of its start areas, its player’s choice, not in both (Lior, 26 Dec 2026). | S103-6a |

### Ming

In the game (`card-104`): “Ages: 4, 5 (& 3 if Mongols (c41) in play) · Set-up: +0 · Money: 25 · Starts: Kiangsi (S2)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S104-1 | It may start in ages 4 and 5, level with the most advanced empire, with 25 money, in Kiangsi. | S104-1a, S104-1b |
| S104-2 | Not in age 6. | S104-2a |
| S104-3 | Also in age 3, if the Mongols are in play. | S104-3a |
| S104-4 | Otherwise not in age 3. | S104-4a |

### Abbasid

In the game (`card-105`): “Ages: 3, 4 (and 2 if Ummayad in play) · Set-up: +0 · Money: 20 · Starts: Parthia (O4) & one adjacent Ummayad (c24) controlled area”

| Id | What must be true | Cases |
| --- | --- | --- |
| S105-1 | It may start in ages 3 and 4, level with the most advanced empire, with 20 money, in Parthia. | S105-1a, S105-1b |
| S105-2 | Not in age 5. | S105-2a |
| S105-3 | Also in age 2, if the Umayyad are in play. | S105-3a |
| S105-4 | Otherwise not in age 2. | S105-4a |
| S105-7 | If the Umayyads hold areas next to Parthia, it also starts in one of them, its player’s choice. | S105-7a |
| S105-8 | If they hold none, it starts in Parthia alone (AMBIG-200). | S105-8a |

### Medes

In the game (`card-106`): “Ages: 2 · Set-up: -5 · Money: 15 · Starts: Oxiana (P4)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S106-1 | It may start in age 2, 5 levels behind the most advanced empire, with 15 money, in Oxiana. | S106-1a |
| S106-2 | Not in age 1 or 3. | S106-2a, S106-2b |

### Babylonians

In the game (`card-107`): “Ages: 1, 2 · Set-up: -3 · Money: 15 · Starts: Mesopotamia (N5)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S107-1 | It may start in ages 1 and 2, 3 levels behind the most advanced empire, with 15 money, in Mesopotamia. | S107-1a, S107-1b |
| S107-2 | Not in age 3. | S107-2a |

### Zhou (Chou)

In the game (`card-108`): “Ages: 1, 2 · Set-up: -5 · Money: 15 · Starts: Shansi (Q2)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S108-1 | It may start in ages 1 and 2, 5 levels behind the most advanced empire, with 15 money, in Shansi. | S108-1a, S108-1b |
| S108-2 | Not in age 3. | S108-2a |

### Assassins

In the game (`card-109`): “Ages: 3 · Set-up: -1 · Money: 10 · Starts: Alamut (N4)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S109-1 | It may start in age 3, 1 level behind the most advanced empire, with 10 money, in Alamut. | S109-1a |
| S109-2 | Not in age 2 or 4. | S109-2a, S109-2b |

### Norte Chico

In the game (`card-110`): “Ages: 1 · Set-up: -1 · Money: 8 · Starts: Peru (B6)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S110-1 | It may start in age 1, 1 level behind the most advanced empire, with 8 money, in Peru. | S110-1a |
| S110-2 | Not in age 2. | S110-2a |

### Xia (Hsia)

In the game (`card-111`): “Ages: 1 · Set-up: -5 · Money: 10 · Starts: Turkestan (P3)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S111-1 | It may start in age 1, 5 levels behind the most advanced empire, with 10 money, in Turkestan. | S111-1a |
| S111-2 | Not in age 2. | S111-2a |

### Spartans

In the game (`card-112`): “Ages: 2 (& 1 if Hellenes (c5) in play) · Set-up: -3 · Money: 12 · Starts: Achaea (K5)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S112-1 | It may start in age 2, 3 levels behind the most advanced empire, with 12 money, in Achaea. | S112-1a |
| S112-2 | Not in age 3. | S112-2a |
| S112-3 | Also in age 1, if the Hellenes are in play. | S112-3a |
| S112-4 | Otherwise not in age 1. | S112-4a |

### Andronovo

In the game (`card-113`): “Ages: 1, 2 · Set-up: -4 · Money: 12 · Starts: Trans Oxiana (O3)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S113-1 | It may start in ages 1 and 2, 4 levels behind the most advanced empire, with 12 money, in Trans-Oxiana. | S113-1a, S113-1b |
| S113-2 | Not in age 3. | S113-2a |

### Numidians

In the game (`card-114`): “Ages: 2 · Set-up: -4 · Money: 12 · Starts: Mauretania (H5) or Numidia (I5)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S114-1 | It may start in age 2, 4 levels behind the most advanced empire, with 12 money, in Mauretania or Numidia. | S114-1a |
| S114-2 | Not in age 1 or 3. | S114-2a, S114-2b |
| S114-6 | In one of its start areas, its player’s choice, not in both (Lior, 26 Dec 2026). | S114-6a |

### Xiongnu

In the game (`card-115`): “Ages: 2 · Set-up: -4 · Money: 15 · Starts: Mongolia (P2)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S115-1 | It may start in age 2, 4 levels behind the most advanced empire, with 15 money, in Mongolia. | S115-1a |
| S115-2 | Not in age 1 or 3. | S115-2a, S115-2b |

### Thracians

In the game (`card-116`): “Ages: 2 (& 1 if Dacia and Thracia vacant) · Set-up: -4 · Money: 15 · Starts: Thracia or Dacia (K4)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S116-1 | It may start in age 2, 4 levels behind the most advanced empire, with 15 money, in Thracia or Dacia. | S116-1a |
| S116-2 | Not in age 3. | S116-2a |
| S116-3 | Also in age 1, if Dacia and Thracia are vacant. | S116-3a |
| S116-4 | Otherwise not in age 1. | S116-4a, S116-4b |
| S116-6 | In one of its start areas, its player’s choice, not in both (Lior, 26 Dec 2026). | S116-6a |
| S116-7 | In age 2 Orpheus, an Artist, or Spartacus, a Tactician, may lead it from the start. | S116-7a, S116-7b |

### Scythian/Sarmatian

In the game (`card-117`): “Ages: 2 (& 1 if all Steppe areas are vacant) · Set-up: -7 · Money: 15 · Starts: Volga (N3)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S117-1 | It may start in age 2, 7 levels behind the most advanced empire, with 15 money, in Volga. | S117-1a |
| S117-2 | Not in age 3. | S117-2a |
| S117-3 | Also in age 1, if all steppe areas are vacant. | S117-3a |
| S117-4 | Otherwise not in age 1. | S117-4a |

### Bantu

In the game (`card-118`): “Ages: 1~3 · Set-up: -5 · Money: 10 · Starts: Benin (J7)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S118-1 | It may start in ages 1 to 3, 5 levels behind the most advanced empire, with 10 money, in Benin. | S118-1a, S118-1b, S118-1c |
| S118-2 | Not in age 4. | S118-2a |

### Beaker People

In the game (`card-119`): “Ages: 1 · Set-up: -2 · Money: 12 · Starts: Andalucia (H5)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S119-1 | It may start in age 1, 2 levels behind the most advanced empire, with 12 money, in Andalucia. | S119-1a |
| S119-2 | Not in age 2. | S119-2a |

### Elamites

In the game (`card-120`): “Ages: 1 (& 2 if Classical Persians (c13) not in play) · Set-up: -2 · Money: 14 · Starts: Persia (O5)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S120-1 | It may start in age 1, 2 levels behind the most advanced empire, with 14 money, in Persia. | S120-1a |
| S120-3 | Also in age 2, if the Classical Persia aren’t in play. | S120-3a |
| S120-4 | Otherwise not in age 2. | S120-4a |

### Akkadians

In the game (`card-121`): “Ages: 1 · Set-up: -2 or Sumerian (c2) · Money: 15 · Starts: Assyria (N5)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S121-1 | It may start in age 1, 2 levels behind the most advanced empire, with 15 money, in Assyria. | S121-1a |
| S121-2 | Not in age 2. | S121-2a |
| S121-7 | It may start level with the Sumerians instead. | S121-7a |

### Iroquois

In the game (`card-122`): “Ages: 4, 5 (& 6 if United States (c50) is not in play) · Set-up: -5 · Money: 15 · Starts: New England (D3)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S122-1 | It may start in ages 4 and 5, 5 levels behind the most advanced empire, with 15 money, in New England. | S122-1a, S122-1b |
| S122-2 | Not in age 3. | S122-2a |
| S122-3 | Also in age 6, if the United States aren’t in play. | S122-3a |
| S122-4 | Otherwise not in age 6. | S122-4a |

### Pueblo People

In the game (`card-123`): “Ages: 3 (& 4 if Plains Americans (c75) are not in play) · Set-up: -6 · Money: 10 · Starts: Grand Canyon (B2)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S123-1 | It may start in age 3, 6 levels behind the most advanced empire, with 10 money, in Grand Canyon. | S123-1a |
| S123-2 | Not in age 2. | S123-2a |
| S123-3 | Also in age 4, if the Plains Americans aren’t in play. | S123-3a |
| S123-4 | Otherwise not in age 4. | S123-4a |

### Ostrogoths

In the game (`card-124`): “Ages: 3 (& 2 if Goths in play) · Set-up: -2 or Goths · Money: 15 · Starts: Alps (J4) and one adjacent Goth (c20) controlled area”

| Id | What must be true | Cases |
| --- | --- | --- |
| S124-1 | It may start in age 3, 2 levels behind the most advanced empire, with 15 money, in Alps. | S124-1a |
| S124-2 | Not in age 4. | S124-2a |
| S124-3 | Also in age 2, if the Goths are in play. | S124-3a |
| S124-4 | Otherwise not in age 2. | S124-4a |
| S124-7 | It may start level with the Goths instead. | S124-7a |
| S124-8 | If the Goths hold areas next to the Alps, it also starts in one of them, its player’s choice. | S124-8a |
| S124-9 | If they hold none, it starts in the Alps alone (AMBIG-200). | S124-9a |
| S124-10 | Theodoric may lead it from the start in age 2 and in age 3. | S124-10a, S124-10b |

### Visigoths

In the game (`card-125`): “Ages: 3 (& 2 if Goths (c20) in play) · Set-up: -2 or Goths · Money: 12 · Starts: Dacia (K4) & Alaric’s area”

| Id | What must be true | Cases |
| --- | --- | --- |
| S125-1 | It may start in age 3, 2 levels behind the most advanced empire, with 12 money, in Dacia. | S125-1a |
| S125-2 | Not in age 4. | S125-2a |
| S125-3 | Also in age 2, if the Goths are in play. | S125-3a |
| S125-4 | Otherwise not in age 2. | S125-4a |
| S125-7 | It may start level with the Goths instead. | S125-7a |

### Timurids

In the game (`card-126`): “Ages: 4 (& 3 if Mongols (c41) in play) · Set-up: -2 · Money: 20 · Starts: Trans Oxiana (O3)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S126-1 | It may start in age 4, 2 levels behind the most advanced empire, with 20 money, in Trans-Oxiana. | S126-1a |
| S126-2 | Not in age 5. | S126-2a |
| S126-3 | Also in age 3, if the Mongols are in play. | S126-3a |
| S126-4 | Otherwise not in age 3. | S126-4a |

### Golden Horde

In the game (`card-127`): “Ages: 3, 4 · Set-up: -3 (or Mongol (c41) if in play) · Money: 15 · Starts: Volga (N3)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S127-1 | It may start in ages 3 and 4, 3 levels behind the most advanced empire, with 15 money, in Volga. | S127-1a, S127-1b |
| S127-2 | Not in age 2 or 5. | S127-2a, S127-2b |
| S127-7 | It may start level with the Mongols instead. | S127-7a |

### Delhi Sultanate

In the game (`card-128`): “Ages: 3, 4 · Set-up: -4 · Money: 15 · Starts: Deccan (R4)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S128-1 | It may start in ages 3 and 4, 4 levels behind the most advanced empire, with 15 money, in Deccan. | S128-1a, S128-1b |
| S128-2 | Not in age 2 or 5. | S128-2a, S128-2b |

### Mapuche

In the game (`card-129`): “Ages: 4~6 · Set-up: -4 · Money: 12 · Starts: Chile (A7)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S129-1 | It may start in ages 4 to 6, 4 levels behind the most advanced empire, with 12 money, in Chile. | S129-1a, S129-1b, S129-1c |
| S129-2 | Not in age 3 or 7. | S129-2a, S129-2b |

### Don Cossacks

In the game (`card-130`): “Ages: 4, 5 · Set-up: -5 · Money: 15 · Starts: Don Basin (M4)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S130-1 | It may start in ages 4 and 5, 5 levels behind the most advanced empire, with 15 money, in The Don Basin. | S130-1a, S130-1b |
| S130-2 | Not in age 3 or 6. | S130-2a, S130-2b |

### Mamluks

In the game (`card-131`): “Ages: 3, 4 · Set-up: -6 · Money: 15 · Starts: Egypt (L6)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S131-1 | It may start in ages 3 and 4, 6 levels behind the most advanced empire, with 15 money, in Egypt. | S131-1a, S131-1b |
| S131-2 | Not in age 2 or 5. | S131-2a, S131-2b |

### Pannonian Avars

In the game (`card-132`): “Ages: 3 · Set-up: -4 · Money: 15 · Starts: Hungary (K4)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S132-1 | It may start in age 3, 4 levels behind the most advanced empire, with 15 money, in Hungary. | S132-1a |
| S132-2 | Not in age 2 or 4. | S132-2a, S132-2b |

### Turkey

In the game (`card-133`): “Ages: 7 (& 6 if Ottomans (c47) in play) · Set-up: -2 · Money: 20 · Starts: Cappadocia (M5)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S133-1 | It may start in age 7, 2 levels behind the most advanced empire, with 20 money, in Cappadocia. | S133-1a |
| S133-3 | Also in age 6, if the Ottomans are in play. | S133-3a |
| S133-4 | Otherwise not in age 6. | S133-4a |

### Soviet Union

In the game (`card-134`): “Ages: 7 (& 6 if Russians in play) · Set-up: -2 · Money: 20 + transfer all Russian money · Starts: Muscovy (M3) and all disordered Russian (c34) areas”

| Id | What must be true | Cases |
| --- | --- | --- |
| S134-1 | It may start in age 7, 2 levels behind the most advanced empire, with 20 money, in Muscovy. | S134-1a |
| S134-3 | Also in age 6, if the Russians are in play. | S134-3a |
| S134-4 | Otherwise not in age 6. | S134-4a |
| S134-7 | It takes all the Russians’ money. | S134-7a |
| S134-8 | It also starts in all the Russians’ areas in disorder, and in none of the others. | S134-8a |

### Brazil

In the game (`card-135`): “Ages: 6, 7 (& 5 if start area neutral or controlled by an empire with a disordered, or no capital) · Set-up: -3 · Money: 20 · Starts: Rio Grande Do Sul (D6)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S135-1 | It may start in ages 6 and 7, 3 levels behind the most advanced empire, with 20 money, in Rio Grande do Sul. | S135-1a, S135-1b |
| S135-3 | Also in age 5, if its start area is neutral, or held by an empire with no capital or with its capital in disorder. | S135-3a, S135-3b, S135-3c, S135-3undefined |
| S135-4 | Otherwise not in age 5. | S135-4a |

### Argentina

In the game (`card-136`): “Ages: 6, 7 (& 5 if start area neutral or controlled by an empire with no, or a disordered capital) · Set-up: -2 · Money: 17 · Starts: Argentina (C7)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S136-1 | It may start in ages 6 and 7, 2 levels behind the most advanced empire, with 17 money, in Argentina. | S136-1a, S136-1b |
| S136-3 | Also in age 5, if its start area is neutral, or held by an empire with no capital or with its capital in disorder. | S136-3a, S136-3b, S136-3c, S136-3undefined |
| S136-4 | Otherwise not in age 5. | S136-4a |

### Mexico

In the game (`card-137`): “Ages: 6, 7 (& 5 if start area neutral or controlled by an empire with a disordered, or no capital) · Set-up: -3 · Money: 20 · Starts: Mexico (A3)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S137-1 | It may start in ages 6 and 7, 3 levels behind the most advanced empire, with 20 money, in Mexico. | S137-1a, S137-1b |
| S137-3 | Also in age 5, if its start area is neutral, or held by an empire with no capital or with its capital in disorder. | S137-3a, S137-3b, S137-3c, S137-3undefined |
| S137-4 | Otherwise not in age 5. | S137-4a |

### Canada

In the game (`card-138`): “Ages: 6, 7 (& 5 if start area neutral or controlled by an empire with a disordered, or no capital) · Set-up: -1 · Money: 15 · Starts: Quebec (E3)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S138-1 | It may start in ages 6 and 7, 1 level behind the most advanced empire, with 15 money, in Quebec. | S138-1a, S138-1b |
| S138-3 | Also in age 5, if its start area is neutral, or held by an empire with no capital or with its capital in disorder. | S138-3a, S138-3b, S138-3c, S138-3undefined |
| S138-4 | Otherwise not in age 5. | S138-4a |

### Nigeria

In the game (`card-139`): “Ages: 7 (& 6 if start area neutral or controlled by an empire with no, or a disordered capital) · Set-up: -3 · Money: 18 · Starts: Benin (J7)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S139-1 | It may start in age 7, 3 levels behind the most advanced empire, with 18 money, in Benin. | S139-1a |
| S139-3 | Also in age 6, if its start area is neutral, or held by an empire with no capital or with its capital in disorder. | S139-3a, S139-3b, S139-3c, S139-3undefined |
| S139-4 | Otherwise not in age 6. | S139-4a |

### New Zealand

In the game (`card-140`): “Ages: 6, 7 · Set-up: -1 · Money: 15 · Starts: New Zealand (Z3)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S140-1 | It may start in ages 6 and 7, 1 level behind the most advanced empire, with 15 money, in New Zealand. | S140-1a, S140-1b |
| S140-2 | Not in age 5. | S140-2a |

### Indonesia

In the game (`card-141`): “Ages: 7 (& 6 if start area neutral or controlled by an empire with a disordered, or no capital) · Set-up: -4 · Money: 20 · Starts: Java (V5)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S141-1 | It may start in age 7, 4 levels behind the most advanced empire, with 20 money, in Java. | S141-1a |
| S141-3 | Also in age 6, if its start area is neutral, or held by an empire with no capital or with its capital in disorder. | S141-3a, S141-3b, S141-3c, S141-3undefined |
| S141-4 | Otherwise not in age 6. | S141-4a |

### Chile

In the game (`card-142`): “Ages: 6, 7 (& 5 if start area neutral or controlled by an empire with a disordered, or no capital) · Set-up: -3 · Money: 15 · Starts: Chile (A7)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S142-1 | It may start in ages 6 and 7, 3 levels behind the most advanced empire, with 15 money, in Chile. | S142-1a, S142-1b |
| S142-3 | Also in age 5, if its start area is neutral, or held by an empire with no capital or with its capital in disorder. | S142-3a, S142-3b, S142-3c, S142-3undefined |
| S142-4 | Otherwise not in age 5. | S142-4a |

### South Africa

In the game (`card-143`): “Ages: 6, 7 · Set-up: -3 · Money: 18 · Starts: The Cape (L9)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S143-1 | It may start in ages 6 and 7, 3 levels behind the most advanced empire, with 18 money, in The Cape. | S143-1a, S143-1b |
| S143-2 | Not in age 5. | S143-2a |

### Sea People

In the game (`card-144`): “Ages: 1, 2 · Set-up: -3 · Money: 15 · Starts: any coastal area adjacent to the Eastern Mediterranean (L5)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S144-1 | It may start in ages 1 and 2, 3 levels behind the most advanced empire, with 15 money, in one coastal area next to the Eastern Mediterranean. | S144-1a, S144-1b |
| S144-2 | Not in age 3. | S144-2a |
| S144-7 | Not on another coast. | S144-7a |

### Kingdom of Israel & Judah

In the game (`card-145`): “Ages: 1, 2 · Set-up: -4 · Money: 12 · Starts: Palestine (M5)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S145-1 | It may start in ages 1 and 2, 4 levels behind the most advanced empire, with 12 money, in Palestine. | S145-1a, S145-1b |
| S145-2 | Not in age 3. | S145-2a |

### Crusaders

In the game (`card-146`): “Ages: 3 · Set-up: -4 · Money: 18 · Starts: Any leaderless coastal area adjacent to the E. Mediterranean (L5)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S146-1 | It may start in age 3, 4 levels behind the most advanced empire, with 18 money, in one coastal area without leaders next to the Eastern Mediterranean. | S146-1a |
| S146-2 | Not in age 2 or 4. | S146-2a, S146-2b |
| S146-7 | Not on another coast. | S146-7a |
| S146-8 | Not in an area with a leader. | S146-8a |

### Khazars

In the game (`card-147`): “Ages: 4 · Set-up: -5 · Money: 15 · Starts: Caucasus (M4)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S147-1 | It may start in age 4, 5 levels behind the most advanced empire, with 15 money, in Caucasus. | S147-1a |
| S147-2 | Not in age 3 or 5. | S147-2a, S147-2b |

### Tibet

In the game (`card-148`): “Ages: 2~5 · Set-up: -6 · Money: 12 · Starts: Tibet (R3)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S148-1 | It may start in ages 2 to 5, 6 levels behind the most advanced empire, with 12 money, in Tibet. | S148-1a, S148-1b, S148-1c, S148-1d |
| S148-2 | Not in age 1 or 6. | S148-2a, S148-2b |

### Israel

In the game (`card-149`): “Ages: 7 (& 6 if start area controlled by an empire with no, or a disordered capital) · Set-up: -1 · Money: 15 · Starts: Palestine (M5)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S149-1 | It may start in age 7, 1 level behind the most advanced empire, with 15 money, in Palestine. | S149-1a |
| S149-3 | Also in age 6, if its start area is held by an empire with no capital or with its capital in disorder. | S149-3a, S149-3b |
| S149-4 | Otherwise not in age 6. | S149-4a, S149-4b |

### Chu (Jing)

In the game (`card-150`): “Ages: 2 (& 1 if Zhou (c108) in play) · Set-up: -4 · Money: 18 · Starts: Honan (R2)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S150-1 | It may start in age 2, 4 levels behind the most advanced empire, with 18 money, in Honan. | S150-1a |
| S150-2 | Not in age 3. | S150-2a |
| S150-3 | Also in age 1, if the Zhou (Chou) are in play. | S150-3a |
| S150-4 | Otherwise not in age 1. | S150-4a |

### India

In the game (`card-151`): “Ages: 7 (& 6 if all start areas are controlled by an empire with no, or disordered capital) · Set-up: -2 · Money: 25 · Starts: Up to 2 adjacent leaderless areas that aren’t a capital”

| Id | What must be true | Cases |
| --- | --- | --- |
| S151-1 | It may start in age 7, 2 levels behind the most advanced empire, with 25 money, in one leaderless area that isn’t a capital, or two next to each other. | S151-1a |
| S151-3 | Also in age 6, if its start area is held by an empire with no capital or with its capital in disorder. | S151-3a, S151-3b |
| S151-4 | Otherwise not in age 6. | S151-4a, S151-4b |
| S151-7 | It may start in two areas only if they touch, and never in three. | S151-7a |
| S151-8 | Not in a capital. | S151-8a |
| S151-9 | Not in an area with a leader. | S151-9a |

### Pakistan

In the game (`card-152`): “Ages: 7 (& 6 if start area controlled by an empire with no, or a disordered capital) · Set-up: -4 · Money: 15 · Starts: Pakistan (P5)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S152-1 | It may start in age 7, 4 levels behind the most advanced empire, with 15 money, in Pakistan. | S152-1a |
| S152-3 | Also in age 6, if its start area is held by an empire with no capital or with its capital in disorder. | S152-3a, S152-3b |
| S152-4 | Otherwise not in age 6. | S152-4a, S152-4b |

### Saudi Arabia

In the game (`card-153`): “Ages: 7 (& 6 if start area controlled by an empire with no, or a disordered capital) · Set-up: -3 · Money: 18 · Starts: Arabia (N5)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S153-1 | It may start in age 7, 3 levels behind the most advanced empire, with 18 money, in Arabia. | S153-1a |
| S153-3 | Also in age 6, if its start area is held by an empire with no capital or with its capital in disorder. | S153-3a, S153-3b |
| S153-4 | Otherwise not in age 6. | S153-4a, S153-4b |

### Iran

In the game (`card-154`): “Ages: 6, 7 · Set-up: -3 · Money: 20 · Starts: Persia (O5)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S154-1 | It may start in ages 6 and 7, 3 levels behind the most advanced empire, with 20 money, in Persia. | S154-1a, S154-1b |
| S154-2 | Not in age 5. | S154-2a |

### Kingdom of Naples

In the game (`card-155`): “Ages: 3~5 (& only if Italians (c44) are not in play) · Set-up: -3 · Money: 15 · Starts: Apulia (J5)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S155-1 | It may start in ages 3 to 5, 3 levels behind the most advanced empire, with 15 money, in Apulia. | S155-1a, S155-1b, S155-1c |
| S155-2 | Not in age 2 or 6. | S155-2a, S155-2b |
| S155-5 | Never while the Italians are in play. | S155-5a |

### Aragonese

In the game (`card-156`): “Ages: 3~5 (& only if Spanish (c35) are not in play) · Set-up: -3 · Money: 15 · Starts: Aragon (H5)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S156-1 | It may start in ages 3 to 5, 3 levels behind the most advanced empire, with 15 money, in Aragon. | S156-1a, S156-1b, S156-1c |
| S156-2 | Not in age 2 or 6. | S156-2a, S156-2b |
| S156-5 | Never while the Spanish are in play. | S156-5a |

### Castile & Leon

In the game (`card-157`): “Ages: 3~5 (& only if the Spanish (c35) are not in play) · Set-up: -2 · Money: 18 · Starts: Castile (H4)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S157-1 | It may start in ages 3 to 5, 2 levels behind the most advanced empire, with 18 money, in Castile. | S157-1a, S157-1b, S157-1c |
| S157-2 | Not in age 2 or 6. | S157-2a, S157-2b |
| S157-5 | Never while the Spanish are in play. | S157-5a |

### Lydians

In the game (`card-158`): “Ages: 2 (& 1 if Hittites (C8) in play) · Set-up: -3 · Money: 12 · Starts: Asia Minor (L5)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S158-1 | It may start in age 2, 3 levels behind the most advanced empire, with 12 money, in Asia Minor. | S158-1a |
| S158-2 | Not in age 3. | S158-2a |
| S158-3 | Also in age 1, if the Hittites are in play. | S158-3a |
| S158-4 | Otherwise not in age 1. | S158-4a |

### Novgorod

In the game (`card-159`): “Ages: 3, 4 · Set-up: -3 · Money: 15 · Starts: Novgorod (L3)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S159-1 | It may start in ages 3 and 4, 3 levels behind the most advanced empire, with 15 money, in Novgorod. | S159-1a, S159-1b |
| S159-2 | Not in age 2 or 5. | S159-2a, S159-2b |

### Tongan

In the game (`card-160`): “Ages: 3~5 · Set-up: -5 · Money: 14 · Starts: Tonga (Z1)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S160-1 | It may start in ages 3 to 5, 5 levels behind the most advanced empire, with 14 money, in Tonga. | S160-1a, S160-1b, S160-1c |
| S160-2 | Not in age 2 or 6. | S160-2a, S160-2b |

### Aksum

In the game (`card-161`): “Ages: 2, 3 · Set-up: -5 · Money: 14 · Starts: Ethiopia (M7)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S161-1 | It may start in ages 2 and 3, 5 levels behind the most advanced empire, with 14 money, in Ethiopia. | S161-1a, S161-1b |
| S161-2 | Not in age 1 or 4. | S161-2a, S161-2b |

### Successor State

In the game (`card-162`): “Ages: any · Set-up: same as the start area empire · Money: 10 · Starts: All disordered areas controlled by one leaderless empire”

| Id | What must be true | Cases |
| --- | --- | --- |
| S162-1 | It may start in ages 1 to 7, with the set-up number of the empire it rises in, with 10 money, in all the areas in disorder of one empire without leaders. | S162-1a, S162-1b, S162-1c, S162-1d, S162-1e, S162-1f, S162-1g |
| S162-7 | In all of that empire’s areas in disorder, not some, and in none of the others. | S162-7a |
| S162-8 | Not in an empire with a leader. | S162-8a |

### Oxus

In the game (`card-163`): “Ages: 1 · Set-up: -3 · Money: 12 · Starts: Oxiana (P4)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S163-1 | It may start in age 1, 3 levels behind the most advanced empire, with 12 money, in Oxiana. | S163-1a |
| S163-2 | Not in age 2. | S163-2a |

### Gulf States

In the game (`card-164`): “Ages: 7 · Set-up: -3 · Money: 12 · Starts: Hormuz (O5)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S164-1 | It may start in age 7, 3 levels behind the most advanced empire, with 12 money, in Hormuz. | S164-1a |
| S164-2 | Not in age 6. | S164-2a |

### Hanseatic League

In the game (`card-165`): “Ages: 3~6 · Set-up: -1 · Money: 12 · Starts: Schleswig (J4)”

| Id | What must be true | Cases |
| --- | --- | --- |
| S165-1 | It may start in ages 3 to 6, 1 level behind the most advanced empire, with 12 money, in Schleswig. | S165-1a, S165-1b, S165-1c, S165-1d |
| S165-2 | Not in age 2 or 7. | S165-2a, S165-2b |
