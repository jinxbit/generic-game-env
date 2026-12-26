# What the empires' specials do

Every effect of the “Special” box of every empire card, and of the gold box with the glory an empire earns at once, with the test cases that show it. The sections are in the order of the cards' numbers; “its” is the card's own empire. The cards without either box (Chavin, Mochica; Melanesians; Tang; Xia) aren't here.

The effects are written from the cards, the rulebook (7 Ages CE living rules, 13 May 2026) and Lior's rulings, never from the program, so that a case can catch the program doing something else. Where the card can be read in more than one way, the reading is in [../../RULES.md](../../RULES.md) under AMBIG-17. How the list, the cases and the checks hang together is in [../README.md](../README.md).

Two readings hold for all cards:

- “Initial” costs hold while the empire sets up and for the rest of the age it started in (rulebook, “Special set-up actions”).
- A cost on a card takes the place of the one on the map. What lowers or raises costs otherwise (an Administrator, an artefact) works on it as usual.

“In the game” is the card's text as the game shows it. The tests fail when that text changes: look at the effects and cases below it again, then copy the new text here. The Cases column fills itself in.

## Pharaonic Egyptians

In the game (`card-1`): “Chariots cost 3”

| Id | What must be true | Cases |
| --- | --- | --- |
| E1-1 | Its Chariots cost 3, not 4. | E1-1a |

## Sumerians

In the game (`card-2`): “1 free fort. Range +1.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E2-1 | It sets up with a free fort in its start area. | E2-1a |
| E2-2 | Its Range is 1 more than its age. | E2-2a |

## Harappans

In the game (`card-3`): “Range +1. 2 income per desert during Production. Count desert in Harvest glory.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E3-1 | Its Range is 1 more than its age. | E3-1a |
| E3-2 | Each desert area pays it 2 in Production, not 0. | E3-2a |
| E3-3 | Its desert areas count at Harvest. | E3-3a |

## Shang (Yin)

In the game (`card-4`): “Convert Xia (c111) in start area”

| Id | What must be true | Cases |
| --- | --- | --- |
| E4-1 | As it starts, the Xia’s units in its start area become its own. | E4-1a |
| E4-2 | Units of any other empire there don’t: they fight. | E4-2a |

## Hellenes

In the game (`card-5`): “Ships cost 4. +1 to Galley’s front value. Age 2: may start with democracy (incl. the glory for playing an artefact).”

| Id | What must be true | Cases |
| --- | --- | --- |
| E5-1 | Its ships cost 4, not 5. | E5-1a |
| E5-2 | Its Galleys have 1 more front. | E5-2a, E5-2b |
| E5-3 | If it starts in age 2, it may start with Democracy, and gains the 1 glory for it. | E5-3a |
| E5-4 | If it starts in age 1, it can’t. | E5-4a |

## Assyrians

In the game (`card-6`): “Chariots cost 3 and may be built from pl 1. May build catapults from pl 8. 1 elite marker. After each conflict you win, replace one lost enemy unit you could build with one of yours.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E6-1 | Its Chariots cost 3, not 4. | E6-1a |
| E6-2 | It can build Chariots from level 1, not 3. | E6-2a |
| E6-3 | It can build Catapults from level 8, not 11, and not before. | E6-3a, E6-3b |
| E6-4 | It sets up with 1 elite marker. | E6-4a |
| E6-5 | After a battle it wins, attacking or defending, one lost enemy unit it could build is replaced by one of its own. | E6-5a, E6-5b |
| E6-6 | If it could build none of the lost units, it gets nothing. | E6-6a |

## Aryans

In the game (`card-7`): “May vacate areas in age 1 / Glory at once: 3 each time you liberate the last area from another player’s empire”

| Id | What must be true | Cases |
| --- | --- | --- |
| E7-1 | In age 1 it may leave its land areas empty when it moves. | E7-1a |
| E7-2 | In age 2 it may not. | E7-2a |
| E7-3 | It gains 3 glory each time it liberates the last area of another player’s empire. | E7-3a, E7-3b |

## Hittites

In the game (`card-8`): “Chariots cost 3. 1 elite marker.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E8-1 | Its Chariots cost 3, not 4. | E8-1a |
| E8-2 | It sets up with 1 elite marker. | E8-2a |

## Phoenicians

In the game (`card-9`): “Ships cost 3. If you give an empire 1 money for each of their units in an area you control, they must retreat before conflict resolution in that area.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E9-1 | Its ships cost 3, not 5. | E9-1a |
| E9-2 | When an empire’s units enter an area it controls, it may give that empire 1 money for each of them: they must retreat before there is a battle. | E9-2a |
| E9-3 | It can’t buy off the defenders of an area it attacks. | E9-3a |
| E9-4 | It may keep its money and fight. | E9-4a |

## Toltecs, Aztecs

In the game (`card-10`): “When you win a conflict, replace one lost enemy unit that you could build, with one of yours.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E10-1 | After a battle it wins, one lost enemy unit it could build is replaced by one of its own. | E10-1a, E10-1b |
| E10-2 | If it could build none of the lost units, it gets nothing. | E10-2a |

## Incas

In the game (`card-11`): “Treat all mountain as fertile during urbanise”

| Id | What must be true | Cases |
| --- | --- | --- |
| E11-1 | Mountain counts as fertile when it urbanises: it can build in 2 mountain areas in one Civilise. | E11-1a |

## Romans

In the game (`card-12`): “1 free Manoeuvre after set up. +1 to swords’ front value. If < 3 elite, gain 1 elite marker at the end of each manoeuvre action that Rome liberates any land area(s) from another player. Lose 1 elite marker each time a leader dies.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E12-1 | After its set-up it has 1 free Manoeuvre. | E12-1a |
| E12-2 | Its Swords have 1 more front. | E12-2a, E12-2b |
| E12-3 | A Manoeuvre in which it liberates land from another player gives it 1 elite marker at its end, however many areas it liberates. | E12-3a |
| E12-4 | That goes for its free Manoeuvre too. | E12-4a, E12-4b |
| E12-5 | It never gets more than 3 this way. | E12-5a |
| E12-6 | It loses 1 elite marker each time one of its leaders dies. | E12-6a |

## Classical Persia

In the game (`card-13`): “1 elite marker. 1 free Manoeuvre after set-up. +1 to horse archers’ support value.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E13-1 | It sets up with 1 elite marker. | E13-1a |
| E13-2 | After its set-up it has 1 free Manoeuvre. | E13-1a |
| E13-3 | Its Hs. archers have 1 more support. | E13-3a, E13-3b |

## Celts, Gauls

In the game (`card-14`): “Each manoeuvre one spear or archer may accompany any chariot it starts the action with, for its entire (land) move. This ends their move. / Glory at once: 1 per land liberated from a more advanced empire”

| Id | What must be true | Cases |
| --- | --- | --- |
| E14-1 | Each Manoeuvre one Spear or Archer may ride along with a Chariot it starts with, for the Chariot’s whole move over land. | E14-1a |
| E14-2 | Only one rides in a Manoeuvre. | E14-2a |
| E14-3 | The ride ends the move of both. | E14-3a |
| E14-4 | It gains 1 glory for each land area it liberates from a more advanced empire. | E14-4a, E14-4b |

## Macedonians

In the game (`card-15`): “+1 lt. horse front, and spear support value. Age 2: 3 elite markers & 2 free Manoeuvres after first set-up.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E15-1 | Its Lt. horse has 1 more front. | E15-1a, E15-1b |
| E15-2 | Its Spears have 1 more support. | E15-2a, E15-2b |
| E15-3 | If it starts in age 2, it sets up with 3 elite markers. | E15-3a |
| E15-4 | If it starts in age 2, it has 2 free Manoeuvres after its set-up. | E15-3a, E15-4b |

## Parthians

In the game (`card-16`): “Initial cavalry cost 3. May build knights from progress level 11.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E16-1 | In its starting age its cavalry costs 3, not 4. | E16-1a, E16-1b |
| E16-2 | After its starting age its cavalry costs 4. | E16-2a |
| E16-3 | It can build Knights from level 11, not 17, and not before. | E16-3a, E16-3b |

## Mauryans, Guptas

In the game (`card-17`): “Elephants cost 3 and +1 to their front value”

| Id | What must be true | Cases |
| --- | --- | --- |
| E17-1 | Its Elephants cost 3, not 4. | E17-1a |
| E17-2 | Its Elephants have 1 more front. | E17-2a, E17-2b |

## Marathas

In the game (`card-18`): “1 income per desert during Production. Count desert in Harvest glory.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E18-1 | Each desert area pays it 1 in Production, not 0. | E18-1a |
| E18-2 | Its desert areas count at Harvest. | E18-2a |

## Steppe Nomads

In the game (`card-19`): “Initial cavalry cost 2. 1 elite marker. 1 free Manoeuvre after set up. Lower empire’s progress by 1 if you liberate one or more land areas from it this turn. May vacate areas during ages 1~3. / Glory at once: 1 per land conflict won against another player”

| Id | What must be true | Cases |
| --- | --- | --- |
| E19-1 | In its starting age its cavalry costs 2, not 4. | E19-1a, E19-1b |
| E19-2 | After its starting age its cavalry costs 4. | E19-2a |
| E19-3 | It sets up with 1 elite marker. | E19-1a |
| E19-4 | After its set-up it has 1 free Manoeuvre. | E19-1a |
| E19-5 | Liberating land from an empire lowers that empire’s progress by 1, once a turn, however many areas it is. | E19-5a |
| E19-6 | In ages 1 to 3 it may leave its land areas empty when it moves. | E19-6a, E19-6b, E19-6c |
| E19-7 | In age 4 it may not. | E19-7a |
| E19-8 | It gains 1 glory for each battle on land it wins against another player. | E19-5a, E19-8b, E19-8c |

## Goths

In the game (`card-20`): “+1 to lt. horse front value. Lower more advanced empire’s pl by 1 for each land area you liberate from it. / Glory at once: 1 per land liberated from a more advanced empire”

| Id | What must be true | Cases |
| --- | --- | --- |
| E20-1 | Its Lt. horse has 1 more front. | E20-1a, E20-1b |
| E20-2 | Each land area it liberates from a more advanced empire lowers that empire’s progress by 1. | E20-2a |
| E20-3 | An empire that isn’t more advanced loses nothing. | E20-3a |
| E20-4 | It gains 1 glory for each land area it liberates from a more advanced empire. | E20-2a, E20-3a |

## Franks

In the game (`card-21`): “1 free Manoeuvre after set up. +1 to Knight’s front value.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E21-1 | After its set-up it has 1 free Manoeuvre. | E21-1a |
| E21-2 | Its Knights have 1 more front. | E21-2a, E21-2b |

## The Shogunate

In the game (`card-22`): “1 elite marker. +1 to swords’ front value.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E22-1 | It sets up with 1 elite marker. | E22-1a |
| E22-2 | Its Swords have 1 more front. | E22-2a, E22-2b |

## Saxons

In the game (`card-23`): “In age 2: ships cost 3 and 2 land units may be transported per ship.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E23-1 | In age 2 its ships cost 3, not 5. | E23-1a |
| E23-2 | In age 3 its ships cost 5. | E23-2a |
| E23-3 | In age 2 each of its ships carries 2 land units. | E23-3a |
| E23-4 | In age 3 each carries 1. | E23-4a |

## Umayyad

In the game (`card-24`): “Hs. archers cost 3 & +1 support value. 2 elite markers. 2 free Manoeuvres after set-up. 1 income per desert during Production. Count desert in Harvest glory.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E24-1 | Its Hs. archers cost 3, not 4. | E24-1a |
| E24-2 | Its Hs. archers have 1 more support. | E24-2a, E24-2b |
| E24-3 | It sets up with 2 elite markers. | E24-3a |
| E24-4 | After its set-up it has 2 free Manoeuvres. | E24-3a |
| E24-5 | Each desert area pays it 1 in Production, not 0. | E24-5a |
| E24-6 | Its desert areas count at Harvest. | E24-6a |

## Khmers

In the game (`card-25`): “Elephants cost 3 and +1 to their support value”

| Id | What must be true | Cases |
| --- | --- | --- |
| E25-1 | Its Elephants cost 3, not 4. | E25-1a |
| E25-2 | Its Elephants have 1 more support. | E25-2a, E25-2b |

## Slavs

In the game (`card-26`): “+1 to infantry’s front value in forest.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E26-1 | Its infantry has 1 more front in forest. | E26-1a, E26-1b |
| E26-2 | Not in other terrain. | E26-2a, E26-2b |

## Srivijayans, Majahapit

In the game (`card-27`): “Ships cost 4. May keep all traded cards when you lose (not tie) a trade.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E27-1 | Its ships cost 4, not 5. | E27-1a |
| E27-2 | When it loses a trade it keeps its own card and gets the other’s as well. | E27-2a, E27-2b |
| E27-3 | Not when the trade is tied. | E27-3a |

## Swedes

In the game (`card-28`): “Count tundra in Harvest glory. In ages 4 & 5, 1 elite marker and +1 to rifles’ front value.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E28-1 | Its tundra areas count at Harvest. | E28-1a |
| E28-2 | If it starts in age 4 or 5, it sets up with 1 elite marker. | E28-2a, E28-2b |
| E28-3 | If it starts in another age, it has none. | E28-3a |
| E28-4 | In ages 4 and 5 its Rifles have 1 more front. | E28-4a, E28-4b |
| E28-5 | Not in age 6. | E28-5a |

## Modern Chinese

In the game (`card-29`): “Initial infantry cost 1. 1 free Manoeuvre after set-up.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E29-1 | In its starting age its infantry costs 1, not 2. | E29-1a, E29-1b |
| E29-2 | After its starting age its infantry costs 2. | E29-2a |
| E29-3 | After its set-up it has 1 free Manoeuvre. | E29-1a |

## Vikings, Danes

In the game (`card-30`): “Initial ships cost 3. Galleys may enter oceans (opt. 16: without rutters). Count tundra in Harvest glory. In ages 2 & 3, each land liberated from a more advanced empire lowers its progress level by 1.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E30-1 | In its starting age its ships cost 3, not 5. | E30-1a, E30-1b |
| E30-2 | After its starting age its ships cost 5. | E30-2a |
| E30-3 | Its Galleys may enter oceans; another empire’s may not. | E30-3a |
| E30-4 | Its tundra areas count at Harvest. | E30-4a |
| E30-5 | In ages 2 and 3 each land area it liberates from a more advanced empire lowers that empire’s progress by 1. | E30-5a, E30-5b |
| E30-6 | Not from age 4 on. | E30-6a |

## Ghana, Mali

In the game (`card-31`): “Initial infantry cost 1. 1 income per desert during Production. Count desert in Harvest glory. / Glory at once: 1 per trade you win with a more advanced empire”

| Id | What must be true | Cases |
| --- | --- | --- |
| E31-1 | In its starting age its infantry costs 1, not 2. | E31-1a, E31-1b |
| E31-2 | After its starting age its infantry costs 2. | E31-2a |
| E31-3 | Each desert area pays it 1 in Production, not 0. | E31-3a |
| E31-4 | Its desert areas count at Harvest. | E31-4a |
| E31-5 | It gains 1 glory for each trade it wins with a more advanced empire. | E31-5a, E31-5b |

## French

In the game (`card-32`): “Convert Franks in start areas. 1 free Manoeuvre after set up. Treat forest as fertile while urbanising.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E32-1 | As it starts, the Franks’ units in its start area become its own. | E32-1a |
| E32-2 | Units of any other empire there don’t: they fight. | E32-2a |
| E32-3 | After its set-up it has 1 free Manoeuvre. | E32-3a |
| E32-4 | Forest counts as fertile when it urbanises: it can build in 2 forest areas in one Civilise. | E32-4a |

## Germans

In the game (`card-33`): “Convert Franks in start areas. 1 free Manoeuvre after set up. Add +2 to the front value of active tanks.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E33-1 | As it starts, the Franks’ units in its start area become its own. | E33-1a |
| E33-2 | Units of any other empire there don’t: they fight. | E33-2a |
| E33-3 | After its set-up it has 1 free Manoeuvre. | E33-3a |
| E33-4 | Its Tanks have 2 more front when it attacks. | E33-4a |
| E33-5 | Not when it defends. | E33-5a |

## Russians

In the game (`card-34`): “Convert units in a disordered start area. Lt horse cost 3. Initial infantry cost 1. +1 to front value of defending infantry. Count Tundra in Harvest glory.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E34-1 | As it starts, all units in a start area that is in disorder become its own. | E34-1a |
| E34-2 | Units in a start area that isn’t in disorder don’t: they fight. | E34-2a |
| E34-3 | Its Lt. horse costs 3, not 4. | E34-3a |
| E34-4 | In its starting age its infantry costs 1, not 2. | E34-4a, E34-4b |
| E34-5 | After its starting age its infantry costs 2. | E34-5a |
| E34-6 | Its infantry has 1 more front when it defends. | E34-6a, E34-6b |
| E34-7 | Not when it attacks. | E34-7a |
| E34-8 | Its tundra areas count at Harvest. | E34-8a |

## Spanish

In the game (`card-35`): “Convert Aragonese (c157) or Castilians (c156) in start area. Ships cost 3 in age 4.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E35-1 | As it starts, the units of the Aragonese and of Castile & Leon in its start areas become its own. | E35-1a, E35-1b |
| E35-2 | Units of any other empire there don’t: they fight. | E35-2a |
| E35-3 | In age 4 its ships cost 3, not 5. | E35-3a |
| E35-4 | In age 5 its ships cost 5. | E35-4a |

## Normans

In the game (`card-36`): “Initial cavalry & missiles cost 2, and initial ships cost 3. 1 elite marker. Cavalry front value +1.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E36-1 | In its starting age its cavalry and its missile units cost 2, not 4 and 3. | E36-1a, E36-1b |
| E36-2 | In its starting age its ships cost 3, not 5. | E36-1a, E36-1b |
| E36-3 | After its starting age they cost what they cost others. | E36-3a |
| E36-4 | It sets up with 1 elite marker. | E36-1a |
| E36-5 | Its cavalry has 1 more front. | E36-5a, E36-5b, E36-5c |

## English

In the game (`card-37`): “Convert units in start area. Ships cost 3 in ages 5 & 6. +1 to ships’ front & support value.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E37-1 | As it starts, all units in its start area become its own. | E37-1a |
| E37-2 | In ages 5 and 6 its ships cost 3, not 5. | E37-2a, E37-2b |
| E37-3 | In age 4 its ships cost 5. | E37-3a |
| E37-4 | Its ships have 1 more front and 1 more support. | E37-4a, E37-4b, E37-4c |

## Manchu (Qing)

In the game (`card-38`): “Knights cost 3”

| Id | What must be true | Cases |
| --- | --- | --- |
| E38-1 | Its Knights cost 3, not 4. | E38-1a |

## Poles

In the game (`card-39`): “Lt. Horse and Knights cost 3. +1 to Knights’ front value.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E39-1 | Its Lt. horse and its Knights cost 3, not 4. | E39-1a |
| E39-2 | Its Knights have 1 more front. | E39-2a, E39-2b |

## Portuguese

In the game (`card-40`): “Ships cost 3 in age 4”

| Id | What must be true | Cases |
| --- | --- | --- |
| E40-1 | In age 4 its ships cost 3, not 5. | E40-1a |
| E40-2 | In age 5 its ships cost 5. | E40-2a |

## Mongols

In the game (`card-41`): “Initial cavalry cost 2. 1 elite marker. 2 free Manoeuvres after set-up. Lower an empire’s pl by 1 per city you liberate from it. May vacate areas during ages 1 to 3. / Glory at once: 1/land & 1/city liberated from a more advanced empire of another player, +2/adjacent empire that another player discards”

| Id | What must be true | Cases |
| --- | --- | --- |
| E41-1 | In its starting age its cavalry costs 2, not 4. | E41-1a, E41-1b |
| E41-2 | After its starting age its cavalry costs 4. | E41-2a |
| E41-3 | It sets up with 1 elite marker. | E41-1a |
| E41-4 | After its set-up it has 2 free Manoeuvres. | E41-1a |
| E41-5 | Each city it liberates lowers that empire’s progress by 1. | E41-5a, E41-9a |
| E41-6 | Land without a city doesn’t. | E41-6a |
| E41-7 | In ages 1 to 3 it may leave its land areas empty when it moves. | E41-7a, E41-7b, E41-7c |
| E41-8 | In age 4 it may not. | E41-8a |
| E41-9 | It gains 1 glory for each land area, and 1 for each city, it liberates from a more advanced empire of another player. | E41-5a, E41-6a, E41-9a |
| E41-10 | It gains 2 glory when another player discards an empire next to it. | E41-10a, E41-10b |

## Zimbabweans

In the game (`card-42`): “Trade number +1 if there is a fort in the homeland / Glory at once: 2/trade won”

| Id | What must be true | Cases |
| --- | --- | --- |
| E42-1 | While its homeland has a fort its trade number is 1 higher. | E42-1a, E42-1b |
| E42-2 | It gains 2 glory for each trade it wins. | E42-2a, E42-2b, E42-2c |

## Venetians

In the game (`card-43`): “Ships cost 3. Range +1. May trade twice each Trade & progress.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E43-1 | Its ships cost 3, not 5. | E43-1a |
| E43-2 | Its Range is 1 more than its age. | E43-2a |
| E43-3 | It may trade twice in one Trade & progress. | E43-3a |

## Italians

In the game (`card-44`): “Convert Romans (c12), Venetians (c43), Papal State (c89) or Genoese (c155) in start area.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E44-1 | As it starts, the units of the Romans, Venetians, Papal States and Genoese in its start area become its own. | E44-1a, E44-1b, E44-1c, E44-1d |
| E44-2 | Units of any other empire there don’t: they fight. | E44-2a |

## Ethiopians

In the game (`card-45`): “1 money per desert in Production. Count desert in Harvest glory. / Glory at once: 1/trade won”

| Id | What must be true | Cases |
| --- | --- | --- |
| E45-1 | Each desert area pays it 1 in Production, not 0. | E45-1a |
| E45-2 | Its desert areas count at Harvest. | E45-2a |
| E45-3 | It gains 1 glory for each trade it wins. | E45-3a, E45-3b, E45-3c |

## Hapsburgs

In the game (`card-46`): “Convert Franks (c21) or Germans (c33) in start area. During each of your actions you may place your marriage marker on an empire’s card. It loses 3 glory if it moves into any Hapsburg area(s) in its next action.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E46-1 | As it starts, the units of the Franks and the Germans in its start area become its own. | E46-1a, E46-1b |
| E46-2 | Units of any other empire there don’t: they fight. | E46-2a |
| E46-3 | During each of its actions it may put its marriage marker on another empire. | E46-3a, E46-5a |
| E46-4 | That empire loses 3 glory if it moves into a Hapsburg area in its next action. | E46-3a |
| E46-5 | It loses nothing if it stays out, and the marker comes off when that action is over. | E46-5a |

## Ottomans

In the game (`card-47`): “Initial cavalry cost 2. May build cannon from pl 24. 1 elite marker. In age 4, 2 free Manoeuvres after set up. Before age 6, put 1 free infantry (that you may build) in each area you liberate from a Christian empire.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E47-1 | In its starting age its cavalry costs 2, not 4. | E47-1a, E47-1b |
| E47-2 | After its starting age its cavalry costs 4. | E47-2a |
| E47-3 | It can build Cannon from level 24, not 25, and not before. | E47-3a, E47-3b |
| E47-4 | It sets up with 1 elite marker. | E47-1a |
| E47-5 | If it starts in age 4, it has 2 free Manoeuvres after its set-up. | E47-1a |
| E47-6 | If it starts in age 5, it has none. | E47-6a |
| E47-7 | Before age 6 each area it liberates from a Christian empire gets it a free infantry there. | E47-7a |
| E47-8 | Not an area of another empire. | E47-8a |
| E47-9 | Not from age 6 on. | E47-9a |

## Mughals

In the game (`card-48`): “Initial cavalry cost 3. 1 elite marker. Convert Timurids (c126) in start area. 1 free Manoeuvre after set up.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E48-1 | In its starting age its cavalry costs 3, not 4. | E48-1a, E48-1b |
| E48-2 | After its starting age its cavalry costs 4. | E48-2a |
| E48-3 | It sets up with 1 elite marker. | E48-1a |
| E48-4 | As it starts, the Timurids’ units in its start area become its own. | E48-4a |
| E48-5 | Units of any other empire there don’t: they fight. | E48-5a |
| E48-6 | After its set-up it has 1 free Manoeuvre. | E48-1a |

## Dutch

In the game (`card-49`): “Ships cost 4. In ages 4 & 5, +1 to ships’ front value.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E49-1 | Its ships cost 4, not 5. | E49-1a |
| E49-2 | In ages 4 and 5 its ships have 1 more front. | E49-2a, E49-2b |
| E49-3 | Not in age 6. | E49-3a |

## United States

In the game (`card-50`): “Convert leaderless units in start area if their empire’s capital is outside Nth. America. Age 7: +1 to ships’ & aircraft front & support values.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E50-1 | As it starts, units without a leader in its start area become its own if their empire’s capital is outside North America. | E50-1a |
| E50-2 | Not if a leader is with them. | E50-2a |
| E50-3 | Not if their capital is in North America. | E50-3a |
| E50-4 | In age 7 its ships and aircraft have 1 more front and 1 more support. | E50-4a, E50-4b, E50-4c |
| E50-5 | Not in age 6. | E50-5a |

## Zulus

In the game (`card-51`): “Initial infantry cost 1. 1 elite marker. 1 free Manoeuvre after set up. Lower a more advanced empire’s pl by 1 per land liberated from it. / Glory at once: 1 per land liberated from a more advanced empire”

| Id | What must be true | Cases |
| --- | --- | --- |
| E51-1 | In its starting age its infantry costs 1, not 2. | E51-1a, E51-1b |
| E51-2 | After its starting age its infantry costs 2. | E51-2a |
| E51-3 | It sets up with 1 elite marker. | E51-1a |
| E51-4 | After its set-up it has 1 free Manoeuvre. | E51-1a |
| E51-5 | Each land area it liberates from a more advanced empire lowers that empire’s progress by 1. | E51-5a |
| E51-6 | An empire that isn’t more advanced loses nothing. | E51-6a |
| E51-7 | It gains 1 glory for each land area it liberates from a more advanced empire. | E51-5a, E51-6a |

## Etruscans

In the game (`card-52`): “No initial cavalry / Glory at once: 1/trade won”

| Id | What must be true | Cases |
| --- | --- | --- |
| E52-1 | In its starting age it can’t build cavalry. | E52-1a, E52-1b |
| E52-2 | After its starting age it can. | E52-2a |
| E52-3 | It gains 1 glory for each trade it wins. | E52-3a, E52-3b, E52-3c |

## Vandals

In the game (`card-53`): “Initial cavalry cost 3. Lower a more advanced empire’s progress level by 1 per land you liberate from it. / Glory at once: 1 per land liberated from a more advanced empire”

| Id | What must be true | Cases |
| --- | --- | --- |
| E53-1 | In its starting age its cavalry costs 3, not 4. | E53-1a, E53-1b |
| E53-2 | After its starting age its cavalry costs 4. | E53-2a |
| E53-3 | Each land area it liberates from a more advanced empire lowers that empire’s progress by 1. | E53-3a |
| E53-4 | An empire that isn’t more advanced loses nothing. | E53-4a |
| E53-5 | It gains 1 glory for each land area it liberates from a more advanced empire. | E53-3a, E53-4a |

## Byzantines

In the game (`card-54`): “Convert Hellenes, Macedonian and Romans in start areas. +1 to knights’ front value.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E54-1 | As it starts, the units of the Hellenes, Macedonians and Romans in its start area become its own. | E54-1a, E54-1b, E54-1c |
| E54-2 | Units of any other empire there don’t: they fight. | E54-2a |
| E54-3 | Its Knights have 1 more front. | E54-3a, E54-3b |

## Jurchens

In the game (`card-55`): “Initial cavalry cost 2 in age 3”

| Id | What must be true | Cases |
| --- | --- | --- |
| E55-1 | In its starting age its cavalry costs 2, not 4. | E55-1a, E55-1b |
| E55-2 | After its starting age its cavalry costs 4. | E55-2a |

## Syracusans

In the game (`card-56`): “Ships cost 3. Convert Hellenes in start area.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E56-1 | Its ships cost 3, not 5. | E56-1a |
| E56-2 | As it starts, the Hellenes’ units in its start area become its own. | E56-2a |
| E56-3 | Units of any other empire there don’t: they fight. | E56-3a |

## Teotihuacán, Olmec

In the game (`card-57`): “Capital may be set up and improved one level higher than its age allows (e.g., may set-up a 5-value capital in age 2).”

| Id | What must be true | Cases |
| --- | --- | --- |
| E57-1 | Its capital sets up one step bigger than its age allows: 5 in age 2. | E57-1a |
| E57-2 | In a Civilise its capital can grow one step past what its age allows. | E57-2a |
| E57-3 | Its other cities can’t. | E57-3a |

## Mayans

In the game (`card-58`): “Treat jungle as fertile during urbanise”

| Id | What must be true | Cases |
| --- | --- | --- |
| E58-1 | Jungle counts as fertile when it urbanises: it can build in 2 jungle areas in one Civilise. | E58-1a |

## Cimmerians

In the game (`card-59`): “May vacate areas in age 1 and build Lt. horse from progress level 3”

| Id | What must be true | Cases |
| --- | --- | --- |
| E59-1 | In age 1 it may leave its land areas empty when it moves. | E59-1a |
| E59-2 | In age 2 it may not. | E59-2a |
| E59-3 | It can build Lt. horse from level 3, not 6, and not before. | E59-3a, E59-3b |

## Chimu

In the game (`card-61`): “Convert Chavin, Mochica (c60) in start area”

| Id | What must be true | Cases |
| --- | --- | --- |
| E61-1 | As it starts, the units of the Chavin, Mochica in its start area become its own. | E61-1a |
| E61-2 | Units of any other empire there don’t: they fight. | E61-2a |

## Minoans

In the game (`card-62`): “Ships cost 4. Galleys can be built from progress level 1. Can trade twice each Trade & progress action.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E62-1 | Its ships cost 4, not 5. | E62-1a |
| E62-2 | It can build Galleys from level 1, not 4. | E62-2a |
| E62-3 | It may trade twice in one Trade & progress. | E62-3a |

## Satavahana

In the game (`card-63`): “Range +1”

| Id | What must be true | Cases |
| --- | --- | --- |
| E63-1 | Its Range is 1 more than its age. | E63-1a |

## Tamils

In the game (`card-64`): “Ships cost 4 in ages 2 & 3”

| Id | What must be true | Cases |
| --- | --- | --- |
| E64-1 | In ages 2 and 3 its ships cost 4, not 5. | E64-1a, E64-1b |
| E64-2 | In age 4 its ships cost 5. | E64-2a |

## Sinhalese

In the game (`card-65`): “Range +1”

| Id | What must be true | Cases |
| --- | --- | --- |
| E65-1 | Its Range is 1 more than its age. | E65-1a |

## Armenians

In the game (`card-66`): “+1 to infantry’s front value when defending in mountains”

| Id | What must be true | Cases |
| --- | --- | --- |
| E66-1 | Its infantry has 1 more front when it defends in mountains. | E66-1a |
| E66-2 | Not when it attacks in mountains. | E66-2a |
| E66-3 | Not when it defends elsewhere. | E66-3a |

## Benin

In the game (`card-67`): “Range +1 / Glory at once: 1 per progress gained during trade”

| Id | What must be true | Cases |
| --- | --- | --- |
| E67-1 | Its Range is 1 more than its age. | E67-1a |
| E67-2 | It gains 1 glory for each level it gains in a trade. | E67-2a, E67-2b |

## Huns

In the game (`card-68`): “Initial catapults cost 5 & cavalry 3. 1 elite marker. 1 free Manoeuvre after set up. Lower an empire’s pl by 1 for each city you liberate from it. May vacate areas during ages 1 to 3. / Glory at once: Value of each city liberated from another player, doubled if that liberation forces its empire into a lower age”

| Id | What must be true | Cases |
| --- | --- | --- |
| E68-1 | In its starting age its Catapults cost 5, not 3. | E68-1a, E68-2b |
| E68-2 | In its starting age its cavalry costs 3, not 4. | E68-1a, E68-2b |
| E68-3 | After its starting age they cost what they cost others. | E68-3a |
| E68-4 | It sets up with 1 elite marker. | E68-1a |
| E68-5 | After its set-up it has 1 free Manoeuvre. | E68-1a |
| E68-6 | Each city it liberates lowers that empire’s progress by 1. | E68-6a, E68-11a |
| E68-7 | Land without a city doesn’t. | E68-6a |
| E68-8 | In ages 1 to 3 it may leave its land areas empty when it moves. | E68-8a, E68-8b, E68-8c |
| E68-9 | In age 4 it may not. | E68-9a |
| E68-10 | It gains the value of each city it liberates from another player in glory. | E68-6a |
| E68-11 | It gains twice that if its empire falls into a lower age for it. | E68-11a |

## Fatimids

In the game (`card-69`): “Initial cavalry cost 3. Convert Ummayads in start area.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E69-1 | In its starting age its cavalry costs 3, not 4. | E69-1a, E69-1b |
| E69-2 | After its starting age its cavalry costs 4. | E69-2a |
| E69-3 | As it starts, the Umayyad’s units in its start area become its own. | E69-3a |
| E69-4 | Units of any other empire there don’t: they fight. | E69-4a |

## Norwegians

In the game (`card-70`): “Initial ships cost 3. Convert Vikings, Danes in start area. Tundra counts in Harvest glory and earns 2 income during Production.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E70-1 | In its starting age its ships cost 3, not 5. | E70-1a, E70-1b |
| E70-2 | After its starting age its ships cost 5. | E70-2a |
| E70-3 | As it starts, the Vikings’ units in its start area become its own. | E70-3a |
| E70-4 | Units of any other empire there don’t: they fight. | E70-4a |
| E70-5 | Its tundra areas count at Harvest. | E70-5a |
| E70-6 | Each tundra area pays it 2 in Production, not 1. | E70-6a |

## Koreans

In the game (`card-71`): “During each Korean destiny, receive money equal to half the value of each undisordered Korean city”

| Id | What must be true | Cases |
| --- | --- | --- |
| E71-1 | In each of its Destiny actions it receives half the value of each of its cities. | E71-1a |
| E71-2 | A city in disorder pays nothing. | E71-1a |

## Magyars

In the game (`card-72`): “Initial cavalry cost 3. Catapults cost 5 in ages 1~3. +2 to horse archers’ front value. 1 free Manoeuvre after set up.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E72-1 | In its starting age its cavalry costs 3, not 4. | E72-1a, E72-1b |
| E72-2 | After its starting age its cavalry costs 4. | E72-2a |
| E72-3 | In ages 1 to 3 its Catapults cost 5, not 3. | E72-3a, E72-3b |
| E72-4 | In age 4 its Catapults cost 3. | E72-4a |
| E72-5 | Its Hs. archers have 2 more front. | E72-5a, E72-5b |
| E72-6 | After its set-up it has 1 free Manoeuvre. | E72-1a |

## Polynesians

In the game (`card-73`): “Initial ships cost 4. Galleys may enter oceans (opt. 16: without rutters).”

| Id | What must be true | Cases |
| --- | --- | --- |
| E73-1 | In its starting age its ships cost 4, not 5. | E73-1a, E73-1b |
| E73-2 | After its starting age its ships cost 5. | E73-2a |
| E73-3 | Its Galleys may enter oceans; another empire’s may not. | E73-3a |

## Picts, Scots

In the game (`card-74`): “+2 to infantrys’ front value in the first round of conflict resolution in each area”

| Id | What must be true | Cases |
| --- | --- | --- |
| E74-1 | Its infantry has 2 more front in the first round of each battle. | E74-1a, E74-1b |
| E74-2 | Not in later rounds. | E74-1a, E74-1b |

## Plains Americans

In the game (`card-75`): “Cavalry cost 3. 1 income per desert during Production. Count desert in Harvest glory. / Glory at once: 1 per land liberated from a more advanced empire”

| Id | What must be true | Cases |
| --- | --- | --- |
| E75-1 | Its cavalry costs 3, not 4. | E75-1a |
| E75-2 | Each desert area pays it 1 in Production, not 0. | E75-2a |
| E75-3 | Its desert areas count at Harvest. | E75-3a |
| E75-4 | It gains 1 glory for each land area it liberates from a more advanced empire. | E75-4a, E75-4b |

## Hopewell/Algonquin

In the game (`card-76`): “+1 to infantry front value in forest”

| Id | What must be true | Cases |
| --- | --- | --- |
| E76-1 | Its infantry has 1 more front in forest. | E76-1a, E76-1b |
| E76-2 | Not in other terrain. | E76-2a, E76-2b |

## Siamese

In the game (`card-77`): “Jungle is fertile during urbanise”

| Id | What must be true | Cases |
| --- | --- | --- |
| E77-1 | Jungle counts as fertile when it urbanises: it can build in 2 jungle areas in one Civilise. | E77-1a |

## Australians

In the game (`card-78`): “1 income per desert during Production. Count desert in Harvest glory.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E78-1 | Each desert area pays it 1 in Production, not 0. | E78-1a |
| E78-2 | Its desert areas count at Harvest. | E78-2a |

## Sudanese

In the game (`card-80`): “+2 to infantry’s front value in the first round of conflict resolution in each area. 1 income per desert during Production. Count desert in Harvest glory.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E80-1 | Its infantry has 2 more front in the first round of each battle. | E80-1a, E80-1b |
| E80-2 | Not in later rounds. | E80-1a, E80-1b |
| E80-3 | Each desert area pays it 1 in Production, not 0. | E80-3a |
| E80-4 | Its desert areas count at Harvest. | E80-4a |

## Kongo

In the game (`card-81`): “Treat jungle as fertile during urbanise”

| Id | What must be true | Cases |
| --- | --- | --- |
| E81-1 | Jungle counts as fertile when it urbanises: it can build in 2 jungle areas in one Civilise. | E81-1a |

## Hausa States

In the game (`card-82`): “1 income per desert during Production. Count desert in Harvest glory. Earn income each trade you win equal to the difference between total trade values.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E82-1 | Each desert area pays it 1 in Production, not 0. | E82-1a |
| E82-2 | Its desert areas count at Harvest. | E82-2a |
| E82-3 | When it wins a trade it earns the difference between the two trade totals. | E82-3a |

## Kanem, Bornu

In the game (`card-83`): “1 income per desert in Production. Count desert in Harvest glory.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E83-1 | Each desert area pays it 1 in Production, not 0. | E83-1a |
| E83-2 | Its desert areas count at Harvest. | E83-2a |

## Vietnamese

In the game (`card-84`): “1 elite marker. When defending during Manoeuvre, your units in one land area per empire’s action may retreat prior to conflict resolution to one adjacent uncontested controlled area.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E84-1 | It sets up with 1 elite marker. | E84-1a |
| E84-2 | When it is attacked, its units in one land area may retreat before the battle to one area next to it that it controls and nobody contests. | E84-2a |
| E84-3 | Only from one area for each action of an enemy. | E84-2a |
| E84-4 | It may stay and fight. | E84-4a |

## Chams

In the game (`card-85`): “Earn income from each trade you win equal to the difference between total trade values”

| Id | What must be true | Cases |
| --- | --- | --- |
| E85-1 | When it wins a trade it earns the difference between the two trade totals. | E85-1a, E85-1b |
| E85-2 | Not when the trade is tied. | E85-2a |

## Safavids

In the game (`card-86`): “Initial cavalry cost 3. 1 elite marker. 1 free Manoeuvre after set-up.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E86-1 | In its starting age its cavalry costs 3, not 4. | E86-1a, E86-1b |
| E86-2 | After its starting age its cavalry costs 4. | E86-2a |
| E86-3 | It sets up with 1 elite marker. | E86-1a |
| E86-4 | After its set-up it has 1 free Manoeuvre. | E86-1a |

## Irish

In the game (`card-87`): “Ignore the invasion defence modifier when active during ages 2 & 3”

| Id | What must be true | Cases |
| --- | --- | --- |
| E87-1 | In ages 2 and 3 the defenders get nothing for its landing from the sea. | E87-1a, E87-1b |
| E87-2 | In age 4 they get 2, as against others. | E87-2a |

## Inuits

In the game (`card-88`): “Treat tundra as fertile during Manoeuvre and count tundra in Harvest glory”

| Id | What must be true | Cases |
| --- | --- | --- |
| E88-1 | Tundra counts as fertile when it moves: 1 movement point, not 2. | E88-1a |
| E88-2 | Its tundra areas count at Harvest. | E88-2a |

## Papal States

In the game (`card-89`): “Convert Christians in start area. Il Papa may be promoted once per age. Each Christian empire producing within range must pay you 1 money (before maintenance).”

| Id | What must be true | Cases |
| --- | --- | --- |
| E89-1 | As it starts, the units of Christian empires in its start area become its own. | E89-1a |
| E89-2 | Units of any other empire there don’t: they fight. | E89-2a |
| E89-3 | Il Papa may be promoted again in each age. | E89-3a, E89-4a |
| E89-4 | Only once in an age. | E89-4a |
| E89-5 | Each other Christian empire that produces within its Range first pays it 1 money. | E89-5a |
| E89-6 | An empire that isn’t Christian doesn’t. | E89-6a |
| E89-7 | A Christian empire out of its Range doesn’t. | E89-7a |

## Mitanni

In the game (`card-90`): “Chariots cost 3 and may be built from progress level 1”

| Id | What must be true | Cases |
| --- | --- | --- |
| E90-1 | Its Chariots cost 3, not 4. | E90-1a |
| E90-2 | It can build Chariots from level 1, not 3. | E90-2a |

## Ukrainians

In the game (`card-91`): “Convert Russians, Soviets or Slavs in start area”

| Id | What must be true | Cases |
| --- | --- | --- |
| E91-1 | As it starts, the units of the Russians, the Soviet Union and the Slavs in its start area become its own. | E91-1a, E91-1b, E91-1c |
| E91-2 | Units of any other empire there don’t: they fight. | E91-2a |

## Carthaginians

In the game (`card-92`): “Ships cost 3. Range +1. Convert Phoenicians in start area. You earn income equal to your partner’s trade card(s) value when you win (not tie) a trade.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E92-1 | Its ships cost 3, not 5. | E92-1a |
| E92-2 | Its Range is 1 more than its age. | E92-2a |
| E92-3 | As it starts, the Phoenicians’ units in its start area become its own. | E92-3a |
| E92-4 | Units of any other empire there don’t: they fight. | E92-4a |
| E92-5 | When it wins a trade it earns the value of the other’s trade card. | E92-5a |
| E92-6 | Not when the trade is tied. | E92-6a |

## Seljuks

In the game (`card-93`): “Lt. horse & horse archers cost 3. May vacate areas during ages 1 & 2.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E93-1 | Its Lt. horse and Hs. archers cost 3, not 4. | E93-1a |
| E93-2 | In ages 1 and 2 it may leave its land areas empty when it moves. | E93-2a, E93-2b |
| E93-3 | In age 3 it may not. | E93-3a |

## Early Finns

In the game (`card-94`): “Treat tundra as fertile during Manoeuvre and count tundra in Harvest glory”

| Id | What must be true | Cases |
| --- | --- | --- |
| E94-1 | Tundra counts as fertile when it moves: 1 movement point, not 2. | E94-1a |
| E94-2 | Its tundra areas count at Harvest. | E94-2a |

## Kingdom of Kush

In the game (`card-95`): “+2 to archers front value. 1 income per desert in Production. Count desert in Harvest glory.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E95-1 | Its Archers have 2 more front. | E95-1a, E95-1b |
| E95-2 | Each desert area pays it 1 in Production, not 0. | E95-2a |
| E95-3 | Its desert areas count at Harvest. | E95-3a |

## Modern Japan

In the game (`card-96`): “Ships cost 4. 1 elite marker. Treat all land areas as fertile for urbanise.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E96-1 | Its ships cost 4, not 5. | E96-1a |
| E96-2 | It sets up with 1 elite marker. | E96-2a |
| E96-3 | All land counts as fertile when it urbanises: it can build in any 2 areas in one Civilise. | E96-3a |

## Amazons

In the game (`card-97`): “May keep all traded cards when you lose (not tie) a trade”

| Id | What must be true | Cases |
| --- | --- | --- |
| E97-1 | When it loses a trade it keeps its own card and gets the other’s as well. | E97-1a |
| E97-2 | Not when the trade is tied. | E97-2a |

## Pirate State

In the game (`card-98`): “+1 money each trade within range not including you. Each conflict you win in a sea or ocean area, replace one of their lost ships with one of yours, or 3 money (your choice). / Glory at once: 1/conflict won in a sea or ocean area”

| Id | What must be true | Cases |
| --- | --- | --- |
| E98-1 | Each trade within its Range that it has no part in pays it 1. | E98-1a |
| E98-2 | A trade out of its Range doesn’t. | E98-2a |
| E98-3 | Each battle it wins at sea or on an ocean gets it one of the lost ships. | E98-3a |
| E98-4 | Or 3 money, if it prefers. | E98-4a |
| E98-5 | A battle on land doesn’t. | E98-5a |
| E98-6 | It gains 1 glory for each battle it wins at sea or on an ocean. | E98-3a, E98-5a |

## Free State

In the game (`card-99`): “Convert units in start area. Initial leader promotion. Apart from initial benefits, the same special (and city, ship and cavalry restrictions) as that empire.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E99-1 | As it starts, all units in its start area become its own. | E99-1a |
| E99-2 | A leader is drawn for it as it sets up. | E99-2a |
| E99-3 | It has the special of the empire it broke away from. | E99-3a |
| E99-4 | Not that empire’s set-up benefits. | E99-3a |
| E99-5 | It has that empire’s restrictions on cities, ships and cavalry. | E99-5a |

## Qin (Ch’in)

In the game (`card-100`): “Convert Zhou (c108) in start area. 1 free fort.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E100-1 | As it starts, the Zhou’s units in its start area become its own. | E100-1a |
| E100-2 | Units of any other empire there don’t: they fight. | E100-2a |
| E100-3 | It sets up with a free fort in its start area. | E100-3a |

## Han

In the game (`card-101`): “Your units pay a maximum of 1 movement point to enter each Han controlled mountain area”

| Id | What must be true | Cases |
| --- | --- | --- |
| E101-1 | Its units pay 1 movement point, not 2, to enter a mountain area it controls. | E101-1a |
| E101-2 | A mountain area it doesn’t control costs 2. | E101-2a |

## Song (Sung)

In the game (`card-103`): “Range +1”

| Id | What must be true | Cases |
| --- | --- | --- |
| E103-1 | Its Range is 1 more than its age. | E103-1a |

## Ming

In the game (`card-104`): “May build ship-of-the-line from progress level 20”

| Id | What must be true | Cases |
| --- | --- | --- |
| E104-1 | It can build Ships-of-the-line from level 20, not 23, and not before. | E104-1a, E104-1b |

## Abbasid

In the game (`card-105`): “Convert Ummayad in start areas. Lt Horse and Hs Archers cost 3. 1 free Manoeuvre after set-up. 1 income per desert in Production.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E105-1 | As it starts, the Umayyad’s units in its start area become its own. | E105-1a |
| E105-2 | Units of any other empire there don’t: they fight. | E105-2a |
| E105-3 | Its Lt. horse and Hs. archers cost 3, not 4. | E105-3a |
| E105-4 | After its set-up it has 1 free Manoeuvre. | E105-4a |
| E105-5 | Each desert area pays it 1 in Production, not 0. | E105-5a |
| E105-6 | Its desert areas don’t count at Harvest. | E105-6a |

## Medes

In the game (`card-106`): “Initial cavalry cost 3”

| Id | What must be true | Cases |
| --- | --- | --- |
| E106-1 | In its starting age its cavalry costs 3, not 4. | E106-1a, E106-1b |
| E106-2 | After its starting age its cavalry costs 4. | E106-2a |

## Babylonians

In the game (`card-107`): “Capital may be set-up and improved one level higher than its age allows (e.g., may set-up a 5-value capital in age 2)”

| Id | What must be true | Cases |
| --- | --- | --- |
| E107-1 | Its capital sets up one step bigger than its age allows: 5 in age 2. | E107-1a |
| E107-2 | In a Civilise its capital can grow one step past what its age allows. | E107-2a |
| E107-3 | Its other cities can’t. | E107-3a |

## Zhou (Chou)

In the game (`card-108`): “Convert Shang (c4) in start area”

| Id | What must be true | Cases |
| --- | --- | --- |
| E108-1 | As it starts, the Shang’s units in its start area become its own. | E108-1a |
| E108-2 | Units of any other empire there don’t: they fight. | E108-2a |

## Assassins

In the game (`card-109`): “1 free fort. Range +2 and may trace range through other empires. May attempt assassination during Civilise (see 6, Assassin events). / Glory at once: 2 per leader you assassinate”

| Id | What must be true | Cases |
| --- | --- | --- |
| E109-1 | It sets up with a free fort in its start area. | E109-1a |
| E109-2 | Its Range is 2 more than its age. | E109-2a |
| E109-3 | Its Range goes through other empires’ areas; others’ stops there. | E109-3a, E109-3b |
| E109-4 | In its Civilise it may try to assassinate one leader of an empire in Range: the leader dies if its card is the higher. | E109-4a |
| E109-5 | On a tie or a lower card the leader lives. | E109-5a, E109-5b |
| E109-6 | It picks up to 3 cards and keeps the last; the target picks up to its Leader number. | E109-6a |
| E109-7 | It gains 2 glory for each leader it assassinates. | E109-4a |

## Norte Chico

In the game (`card-110`): “+1 income per mountain during Production”

| Id | What must be true | Cases |
| --- | --- | --- |
| E110-1 | Each mountain area pays it 3 in Production, not 2. | E110-1a |

## Spartans

In the game (`card-112`): “3 elite markers. +1 to spears front value and, when defending, +1 to their support value as well. / Glory at once: 1/land conflict won against another player”

| Id | What must be true | Cases |
| --- | --- | --- |
| E112-1 | It sets up with 3 elite markers. | E112-1a |
| E112-2 | Its Spears have 1 more front. | E112-2a, E112-3a |
| E112-3 | When it defends they have 1 more support too. | E112-3a |
| E112-4 | It gains 1 glory for each battle on land it wins against another player. | E112-4a, E112-4b, E112-4c |

## Andronovo

In the game (`card-113`): “May build chariots from progress level 1 and Lt. Horse from pl 5”

| Id | What must be true | Cases |
| --- | --- | --- |
| E113-1 | It can build Chariots from level 1, not 3. | E113-1a |
| E113-2 | It can build Lt. horse from level 5, not 6, and not before. | E113-2a, E113-2b |

## Numidians

In the game (`card-114`): “Lt. Horse cost 3 & +1 to their front value. Each time you trade with an empire you may remove 2 of your cavalry from the map replacing them in the other empire’s capital with the same unit types from their unit pool (if available). If you do, you get 1 glory.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E114-1 | Its Lt. horse costs 3, not 4. | E114-1a |
| E114-2 | Its Lt. horse has 1 more front. | E114-2a, E114-2b |
| E114-3 | When it trades with an empire it may give 2 of its cavalry: the same units of the partner’s appear in the partner’s capital. It gains 1 glory for it. | E114-3a |
| E114-4 | Not when it trades with the deck. | E114-4a |

## Xiongnu

In the game (`card-115`): “1 income per desert during Production. Count desert in Harvest glory. / Glory at once: 1 per land liberated from a more advanced empire”

| Id | What must be true | Cases |
| --- | --- | --- |
| E115-1 | Each desert area pays it 1 in Production, not 0. | E115-1a |
| E115-2 | Its desert areas count at Harvest. | E115-2a |
| E115-3 | It gains 1 glory for each land area it liberates from a more advanced empire. | E115-3a, E115-3b |

## Thracians

In the game (`card-116`): “Initial infantry cost 1”

| Id | What must be true | Cases |
| --- | --- | --- |
| E116-1 | In its starting age its infantry costs 1, not 2. | E116-1a, E116-1b |
| E116-2 | After its starting age its infantry costs 2. | E116-2a |

## Scythian/Sarmatian

In the game (`card-117`): “May build Lt. horse from pl 3. Lt. horse and Hs. archers cost 3. May vacate areas in ages 1 & 2.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E117-1 | It can build Lt. horse from level 3, not 6, and not before. | E117-1a, E117-1b |
| E117-2 | Its Lt. horse and Hs. archers cost 3, not 4. | E117-2a |
| E117-3 | In ages 1 and 2 it may leave its land areas empty when it moves. | E117-3a, E117-3b |
| E117-4 | In age 3 it may not. | E117-4a |

## Bantu

In the game (`card-118`): “May vacate areas during ages 1 to 3 / Glory at once: 1/trade won”

| Id | What must be true | Cases |
| --- | --- | --- |
| E118-1 | In ages 1 to 3 it may leave its land areas empty when it moves. | E118-1a, E118-1b, E118-1c |
| E118-2 | In age 4 it may not. | E118-2a |
| E118-3 | It gains 1 glory for each trade it wins. | E118-3a, E118-3b, E118-3c |

## Beaker People

In the game (`card-119`): “Initial ships cost 4. May build galleys from progress level 1.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E119-1 | In its starting age its ships cost 4, not 5. | E119-1a, E119-1b |
| E119-2 | After its starting age its ships cost 5. | E119-2a |
| E119-3 | It can build Galleys from level 1, not 4. | E119-3a |

## Elamites

In the game (`card-120`): “Archers cost 2 and their front and support values are +1.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E120-1 | Its Archers cost 2, not 3. | E120-1a |
| E120-2 | Its Archers have 1 more front and 1 more support. | E120-2a, E120-2b |

## Akkadians

In the game (`card-121`): “Convert Sumerians in start area. 1 free manoeuvre after set up.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E121-1 | As it starts, the Sumerians’ units in its start area become its own. | E121-1a |
| E121-2 | Units of any other empire there don’t: they fight. | E121-2a |
| E121-3 | After its set-up it has 1 free Manoeuvre. | E121-3a |

## Iroquois

In the game (`card-122`): “Convert leaderless units in the start area if that empire’s capital is in North America”

| Id | What must be true | Cases |
| --- | --- | --- |
| E122-1 | As it starts, units without a leader in its start area become its own if their empire’s capital is in North America. | E122-1a |
| E122-2 | Not if a leader is with them. | E122-2a |
| E122-3 | Not if their capital is elsewhere. | E122-3a |

## Pueblo People

In the game (`card-123`): “1 income per desert during Production. Count desert in Harvest glory.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E123-1 | Each desert area pays it 1 in Production, not 0. | E123-1a |
| E123-2 | Its desert areas count at Harvest. | E123-2a |

## Ostrogoths

In the game (`card-124`): “Convert Goths in start areas. 1 free manoeuvre after set up.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E124-1 | As it starts, the Goths’ units in its start area become its own. | E124-1a |
| E124-2 | Units of any other empire there don’t: they fight. | E124-2a |
| E124-3 | After its set-up it has 1 free Manoeuvre. | E124-3a |

## Visigoths

In the game (`card-125`): “1 elite marker. Convert Goths in start areas. If Alaric is in a sea or ocean area, place him and the units there in Dacia (prior to any conflict resolution).”

| Id | What must be true | Cases |
| --- | --- | --- |
| E125-1 | It sets up with 1 elite marker. | E125-1a |
| E125-2 | As it starts, the Goths’ units in its start area become its own. | E125-2a |
| E125-3 | Units of any other empire there don’t: they fight. | E125-3a |
| E125-4 | If Alaric is at sea, he and the units with him are put in Dacia first, and join it. | E125-4a |

## Timurids

In the game (`card-126`): “1 elite marker. Convert Mongols in start area. 1 free manoeuvre after set-up.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E126-1 | It sets up with 1 elite marker. | E126-1a |
| E126-2 | As it starts, the Mongols’ units in its start area become its own. | E126-2a |
| E126-3 | Units of any other empire there don’t: they fight. | E126-3a |
| E126-4 | After its set-up it has 1 free Manoeuvre. | E126-1a |

## Golden Horde

In the game (`card-127`): “Initial cavalry cost 3. 1 elite marker. Convert Mongols in start area. 1 free Manoeuvre after set-up. May vacate areas during ages 1~3.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E127-1 | In its starting age its cavalry costs 3, not 4. | E127-1a, E127-1b |
| E127-2 | After its starting age its cavalry costs 4. | E127-2a |
| E127-3 | It sets up with 1 elite marker. | E127-1a |
| E127-4 | As it starts, the Mongols’ units in its start area become its own. | E127-4a |
| E127-5 | Units of any other empire there don’t: they fight. | E127-5a |
| E127-6 | After its set-up it has 1 free Manoeuvre. | E127-1a |
| E127-7 | In ages 1 to 3 it may leave its land areas empty when it moves. | E127-7a, E127-7b, E127-7c |
| E127-8 | In age 4 it may not. | E127-8a |

## Delhi Sultanate

In the game (`card-128`): “1 elite marker in age 4”

| Id | What must be true | Cases |
| --- | --- | --- |
| E128-1 | If it starts in age 4, it sets up with 1 elite marker. | E128-1a |
| E128-2 | If it starts in age 3, it has none. | E128-2a |

## Mapuche

In the game (`card-129`): “+1 to Infantry’s front value when defending in a mountain area”

| Id | What must be true | Cases |
| --- | --- | --- |
| E129-1 | Its infantry has 1 more front when it defends in mountains. | E129-1a |
| E129-2 | Not when it attacks in mountains. | E129-2a |
| E129-3 | Not when it defends elsewhere. | E129-3a |

## Don Cossacks

In the game (`card-130`): “Initial cavalry cost 3. 1 free Manoeuvre after set up. Lower an empire’s progress level by 1 if you liberate one or more of its land areas this turn. / Glory at once: 1 per land liberated from a more advanced empire”

| Id | What must be true | Cases |
| --- | --- | --- |
| E130-1 | In its starting age its cavalry costs 3, not 4. | E130-1a, E130-1b |
| E130-2 | After its starting age its cavalry costs 4. | E130-2a |
| E130-3 | After its set-up it has 1 free Manoeuvre. | E130-1a |
| E130-4 | Liberating land from an empire lowers that empire’s progress by 1, once a turn, however many areas it is. | E130-4a, E130-5a |
| E130-5 | It gains 1 glory for each land area it liberates from a more advanced empire. | E130-4a, E130-5a |

## Mamluks

In the game (`card-131`): “When you liberate a city of a different religion, add 1 available infantry from your unit pool (if any) to that area”

| Id | What must be true | Cases |
| --- | --- | --- |
| E131-1 | Each city it liberates from an empire of another religion gets it a free infantry there. | E131-1a |
| E131-2 | Not one of an empire of its own religion. | E131-2a |
| E131-3 | Not land without a city. | E131-1a |

## Pannonian Avars

In the game (`card-132`): “Lt. Horse costs 3 / Glory at once: 1 per land liberated from a more advanced empire”

| Id | What must be true | Cases |
| --- | --- | --- |
| E132-1 | Its Lt. horse costs 3, not 4. | E132-1a |
| E132-2 | It gains 1 glory for each land area it liberates from a more advanced empire. | E132-2a, E132-2b |

## Turkey

In the game (`card-133`): “Convert Ottomans in start area”

| Id | What must be true | Cases |
| --- | --- | --- |
| E133-1 | As it starts, the Ottomans’ units in its start area become its own. | E133-1a |
| E133-2 | Units of any other empire there don’t: they fight. | E133-2a |

## Soviet Union

In the game (`card-134`): “Convert Russians in start areas. Starts with Socialism (incl. glory). Initial infantry cost 1. +1 to tanks front value. Count Tundra in Harvest glory.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E134-1 | As it starts, the Russians’ units in its start area become its own. | E134-1a |
| E134-2 | Units of any other empire there don’t: they fight. | E134-2a |
| E134-3 | It starts with Socialism, and gains the 1 glory for it. | E134-3a |
| E134-4 | In its starting age its infantry costs 1, not 2. | E134-4a, E134-4b |
| E134-5 | Its Tanks have 1 more front. | E134-5a, E134-5b |
| E134-6 | Its tundra areas count at Harvest. | E134-6a |

## Brazil

In the game (`card-135`): “Convert units in the start area if their capital is outside America. Treat jungle as fertile during urbanise.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E135-1 | As it starts, units in its start area become its own if their empire’s capital is outside America. | E135-1a |
| E135-2 | Not if their capital is in America: they fight. | E135-2a |
| E135-3 | Jungle counts as fertile when it urbanises: it can build in 2 jungle areas in one Civilise. | E135-3a |

## Argentina

In the game (`card-136`): “Convert units in the start area if their capital is outside America”

| Id | What must be true | Cases |
| --- | --- | --- |
| E136-1 | As it starts, units in its start area become its own if their empire’s capital is outside America. | E136-1a |
| E136-2 | Not if their capital is in America: they fight. | E136-2a |

## Mexico

In the game (`card-137`): “Convert units in the start area if their capital is outside America”

| Id | What must be true | Cases |
| --- | --- | --- |
| E137-1 | As it starts, units in its start area become its own if their empire’s capital is outside America. | E137-1a |
| E137-2 | Not if their capital is in America: they fight. | E137-2a |

## Canada

In the game (`card-138`): “Convert units in start area if their capital is outside America. Count tundra in Harvest glory.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E138-1 | As it starts, units in its start area become its own if their empire’s capital is outside America. | E138-1a |
| E138-2 | Not if their capital is in America: they fight. | E138-2a |
| E138-3 | Its tundra areas count at Harvest. | E138-3a |

## Nigeria

In the game (`card-139`): “Convert units in the start area if their capital is outside Africa. Treat jungle as fertile during urbanise.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E139-1 | As it starts, units in its start area become its own if their empire’s capital is outside Africa. | E139-1a |
| E139-2 | Not if their capital is in Africa: they fight. | E139-2a |
| E139-3 | Jungle counts as fertile when it urbanises: it can build in 2 jungle areas in one Civilise. | E139-3a |

## New Zealand

In the game (`card-140`): “Initial ships cost 4. Ocean income is 3 (not 2). / Glory at once: 2/trade won”

| Id | What must be true | Cases |
| --- | --- | --- |
| E140-1 | In its starting age its ships cost 4, not 5. | E140-1a, E140-1b |
| E140-2 | After its starting age its ships cost 5. | E140-2a |
| E140-3 | Each ocean area it controls pays it 3 in Production, not 2. | E140-3a |
| E140-4 | It gains 2 glory for each trade it wins. | E140-4a, E140-4b, E140-4c |

## Indonesia

In the game (`card-141`): “Convert units in the start area if their capital is outside Asia”

| Id | What must be true | Cases |
| --- | --- | --- |
| E141-1 | As it starts, units in its start area become its own if their empire’s capital is outside Asia. | E141-1a |
| E141-2 | Not if their capital is in Asia: they fight. | E141-2a |

## Chile

In the game (`card-142`): “Convert units in the start area if their capital is outside America.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E142-1 | As it starts, units in its start area become its own if their empire’s capital is outside America. | E142-1a |
| E142-2 | Not if their capital is in America: they fight. | E142-2a |

## South Africa

In the game (`card-143`): “Convert units in the start area if their capital is outside Africa. Homeland area +3 income if you control it during Production.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E143-1 | As it starts, units in its start area become its own if their empire’s capital is outside Africa. | E143-1a |
| E143-2 | Not if their capital is in Africa: they fight. | E143-2a |
| E143-3 | Its homeland pays it 3 more in Production while it controls it. | E143-3a, E143-3b |

## Sea People

In the game (`card-144`): “Initial ships cost 4. May build galleys from progress level 1. Lower an empire’s pl by 1 if you liberate one or more of its areas during manoeuvre. / Glory at once: 1 per land liberated from a more advanced empire”

| Id | What must be true | Cases |
| --- | --- | --- |
| E144-1 | In its starting age its ships cost 4, not 5. | E144-1a, E144-1b |
| E144-2 | After its starting age its ships cost 5. | E144-2a |
| E144-3 | It can build Galleys from level 1, not 4. | E144-3a |
| E144-4 | Liberating areas from an empire lowers that empire’s progress by 1, once a Manoeuvre, however many areas it is. | E144-4a |
| E144-5 | It gains 1 glory for each land area it liberates from a more advanced empire. | E144-4a |

## Kingdom of Israel & Judah

In the game (`card-145`): “May vacate areas when you don’t control your homeland”

| Id | What must be true | Cases |
| --- | --- | --- |
| E145-1 | While it doesn’t control its homeland it may leave its land areas empty when it moves. | E145-1a |
| E145-2 | While it does, it may not. | E145-2a |

## Crusaders

In the game (`card-146`): “Starts with Christianity (incl. the glory). Convert Christians in the start area. +1 to knight’s front value.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E146-1 | It starts with Christianity, and gains the 1 glory for it. | E146-1a |
| E146-2 | As it starts, the units of Christian empires in its start area become its own. | E146-2a |
| E146-3 | Units of any other empire there don’t: they fight. | E146-3a |
| E146-4 | Its Knights have 1 more front. | E146-4a, E146-4b |

## Khazars

In the game (`card-147`): “Lt. Horse cost 3. Range +1.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E147-1 | Its Lt. horse costs 3, not 4. | E147-1a |
| E147-2 | Its Range is 1 more than its age. | E147-2a |

## Tibet

In the game (`card-148`): “The Dalai Lama may be promoted once per age”

| Id | What must be true | Cases |
| --- | --- | --- |
| E148-1 | The Dalai Lama may be promoted again in each age. | E148-1a, E148-2a |
| E148-2 | Only once in an age. | E148-2a |

## Israel

In the game (`card-149`): “Convert units in the start area if controlling empire has Judaism. +1 to armour’s front value.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E149-1 | As it starts, units in its start area become its own if their empire has Judaism. | E149-1a |
| E149-2 | Units of any other empire there don’t: they fight. | E149-2a |
| E149-3 | Its Tanks have 1 more front. | E149-3a, E149-3b |

## Chu (Jing)

In the game (`card-150`): “Convert Zhou in start area”

| Id | What must be true | Cases |
| --- | --- | --- |
| E150-1 | As it starts, the Zhou’s units in its start area become its own. | E150-1a |
| E150-2 | Units of any other empire there don’t: they fight. | E150-2a |

## India

In the game (`card-151`): “Convert units in start areas. Disorder 1 adjacent non-neutral area.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E151-1 | As it starts, all units in its start area become its own. | E151-1a |
| E151-2 | After its set-up it puts one area next to it, held by another empire, into disorder. | E151-2a |

## Pakistan

In the game (`card-152`): “Convert units in start area. Disorder 1 adjacent non-neutral area.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E152-1 | As it starts, all units in its start area become its own. | E152-1a |
| E152-2 | After its set-up it puts one area next to it, held by another empire, into disorder. | E152-2a |

## Saudi Arabia

In the game (`card-153`): “Convert units in start area. 1 income per desert during Production. Count desert in Harvest glory.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E153-1 | As it starts, all units in its start area become its own. | E153-1a |
| E153-2 | Each desert area pays it 1 in Production, not 0. | E153-2a |
| E153-3 | Its desert areas count at Harvest. | E153-3a |

## Iran

In the game (`card-154`): “After set-up, may adopt a religion (if any available, see 6, Civilise)”

| Id | What must be true | Cases |
| --- | --- | --- |
| E154-1 | After its set-up it may adopt the religion of an empire in its Range, and gains the 1 glory for it. | E154-1a |
| E154-2 | It may do without. | E154-2a |

## Kingdom of Naples

In the game (`card-155`): “Range +1”

| Id | What must be true | Cases |
| --- | --- | --- |
| E155-1 | Its Range is 1 more than its age. | E155-1a |

## Aragonese

In the game (`card-156`): “Initial ships cost 4”

| Id | What must be true | Cases |
| --- | --- | --- |
| E156-1 | In its starting age its ships cost 4, not 5. | E156-1a, E156-1b |
| E156-2 | After its starting age its ships cost 5. | E156-2a |

## Castile & Leon

In the game (`card-157`): “Initial ships cost 3”

| Id | What must be true | Cases |
| --- | --- | --- |
| E157-1 | In its starting age its ships cost 3, not 5. | E157-1a, E157-1b |
| E157-2 | After its starting age its ships cost 5. | E157-2a |

## Lydians

In the game (`card-158`): “Convert Hittites in start area. During production, each undisordered Lydian city produces +1 income.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E158-1 | As it starts, the Hittites’ units in its start area become its own. | E158-1a |
| E158-2 | Units of any other empire there don’t: they fight. | E158-2a |
| E158-3 | Each of its cities pays it 1 more in Production. | E158-3a |
| E158-4 | A city in disorder pays nothing. | E158-3a |

## Novgorod

In the game (`card-159`): “May start with democracy (incl. the glory for playing an artefact) / Glory at once: 1/trade won”

| Id | What must be true | Cases |
| --- | --- | --- |
| E159-1 | It may start with Democracy, and gains the 1 glory for it. | E159-1a, E159-1b |
| E159-2 | It gains 1 glory for each trade it wins. | E159-2a, E159-2b, E159-2c |

## Tongan

In the game (`card-160`): “Ships cost 4 in age 3. Galleys may enter oceans (opt. 16: without rutters).”

| Id | What must be true | Cases |
| --- | --- | --- |
| E160-1 | In age 3 its ships cost 4, not 5. | E160-1a |
| E160-2 | In age 4 its ships cost 5. | E160-2a |
| E160-3 | Its Galleys may enter oceans; another empire’s may not. | E160-3a |

## Aksum

In the game (`card-161`): “Range +1”

| Id | What must be true | Cases |
| --- | --- | --- |
| E161-1 | Its Range is 1 more than its age. | E161-1a |

## Successor State

In the game (`card-162`): “Convert units in start areas. Except for initial benefits, the same special (and city, ship and cavalry restrictions) as that empire. If the start area empire is discarded, instead discard this card and replace it with that empire’s card.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E162-1 | As it starts, all units in its start areas become its own. | E162-1a |
| E162-2 | It has the special of the empire it broke away from. | E162-2a |
| E162-3 | Not that empire’s set-up benefits. | E162-2a |
| E162-4 | It has that empire’s glory categories. | E162-4a |
| E162-5 | When that empire is discarded, this card goes instead and the empire plays on as that empire. | E162-5a |

## Oxus

In the game (`card-163`): “During Production, +1 income per undisordered Oxus controlled city adjacent to a river / Glory at once: 1/trade won”

| Id | What must be true | Cases |
| --- | --- | --- |
| E163-1 | Each of its cities next to a river pays it 1 more in Production. | E163-1a |
| E163-2 | A city in disorder pays nothing. | E163-1a |
| E163-3 | A city away from rivers doesn’t pay more. | E163-1a |
| E163-4 | It gains 1 glory for each trade it wins. | E163-4a, E163-4b, E163-4c |

## Gulf States

In the game (`card-164`): “Convert units in start area. 1 income per desert during Production. Count desert in Harvest glory.”

| Id | What must be true | Cases |
| --- | --- | --- |
| E164-1 | As it starts, all units in its start area become its own. | E164-1a |
| E164-2 | Each desert area pays it 1 in Production, not 0. | E164-2a |
| E164-3 | Its desert areas count at Harvest. | E164-3a |

## Hanseatic League

In the game (`card-165`): “Ships cost 4”

| Id | What must be true | Cases |
| --- | --- | --- |
| E165-1 | Its ships cost 4, not 5. | E165-1a |
