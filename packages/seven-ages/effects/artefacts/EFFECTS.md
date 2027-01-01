# What artefacts do

Every effect of every artefact, with the artefact effects (option 16) in force, and the test cases that show it. Religions and governments have [a list of their own](../faiths/EFFECTS.md).

The effects are written from the rulebook (7 Ages CE living rules, 13 May 2026: "Playing artefact cards" and option 16) and from Lior's rulings, never from the program, so that a case can catch the program doing something else. Where a ruling settles what the rulebook leaves open, the effect names it. How the list, the cases and the checks hang together is in [../README.md](../README.md).

"In the game" is what the game itself tells the players about the artefact. The tests fail when that text changes: look at the effects and cases below it again, then copy the new text here. The Cases column fills itself in.

## Playing an artefact

| Id | What must be true | Cases |
| --- | --- | --- |
| GEN-1 | A green or blue artefact played on an empire puts its marker in one of the empire’s land areas, or on its card where the artefact says so, and gains the empire’s player 1 glory. The card is discarded. | GEN-1a, GEN-1b |
| GEN-2 | A red artefact goes on the empire’s card and costs its player 1 glory. | GEN-2a |
| GEN-3 | An artefact may be played on another player’s empire. The glory is that player’s. | GEN-2a, GEN-3a |
| GEN-4 | An area that has an artefact can take another green one only if an Artist of the empire is there. | GEN-4a |
| GEN-5 | An area that has an artefact can take a blue one only if a Scientist of the empire is there. | GEN-5a |
| GEN-6 | Each Artist in Range of a green artefact as it is placed on the map gains the Artist’s own empire 1 glory. | GEN-4a |
| GEN-7 | Each Scientist in Range of a blue artefact as it is placed does the same. | GEN-5a |
| GEN-8 | A marker on the map is discarded when its empire loses the area. | GEN-8a |
| GEN-9 | A green artefact is discarded when its empire leaves the artefact’s ages. | GEN-9a, GEN-9b |
| GEN-10 | An artefact can’t be played while all its markers are in play. There is one of each blue and each red artefact (Lior, 24 Dec 2026). | GEN-10a |
| GEN-11 | A blue artefact’s first marker on the Progress track goes ahead of the empire: 7 spaces less the empire’s age. | GEN-11a |
| GEN-12 | Every empire at or past the blue marker has the artefact’s benefits. | GEN-12a |
| GEN-13 | It also counts as having it for the artefacts that need it first. | GEN-13a |
| GEN-14 | The blue marker stays when the marker on the map is lost. | GEN-8a |
| GEN-15 | On an empire in a Dark age a blue artefact can only be put in the area of a Scientist. | GEN-15a |
| GEN-16 | In a game that starts later than a blue artefact’s first age, its blue marker starts on the first space of the next age. | GEN-16a |
| GEN-17 | An empire may have any number of artefacts, and more than one may be played in a Civilise. | GEN-17a |
| GEN-18 | A wonder raises a glory category that already pays 3 to 4 (Lior, 26 Dec 2026). | GEN-18a |

## Wonders that raise a glory category

### Colossus of Rhodes

In the game (`colossus`): “Only on a coastal area”

| Id | What must be true | Cases |
| --- | --- | --- |
| COL-1 | It can only be played on an empire in age 1 or 2. | COL-1a |
| COL-2 | It can only be put in a coastal area. | COL-1a |
| COL-3 | At Harvest its empire’s ships category pays 1 more. | COL-3a, COL-3b |
| COL-4 | An empire whose card has no ships category gets one that pays 1. | COL-4a |

### Hanging gardens

In the game (`hangingGardens`)

| Id | What must be true | Cases |
| --- | --- | --- |
| HAN-1 | It can only be played on an empire in age 1 or 2. | HAN-1a |
| HAN-2 | At Harvest its empire’s artefacts category pays 1 more. | HAN-2a |
| HAN-3 | An empire whose card has no artefacts category gets one that pays 1. | HAN-3a |

### Great Library

In the game (`greatLibrary`)

| Id | What must be true | Cases |
| --- | --- | --- |
| LIB-1 | It can only be played on an empire in age 2 or 3. | LIB-1a |
| LIB-2 | At Harvest its empire’s progress category pays 1 more. | LIB-2a |
| LIB-3 | An empire whose card has no progress category gets one that pays 1. | LIB-3a |

### Great Zimbabwe

In the game (`greatZimbabwe`)

| Id | What must be true | Cases |
| --- | --- | --- |
| ZIM-1 | It can only be played on an empire in ages 2 to 5. | ZIM-1a |
| ZIM-2 | At Harvest its empire’s money category pays 1 more. | ZIM-2a |
| ZIM-3 | An empire whose card has no money category gets one that pays 1. | ZIM-3a |

### Forbidden City

In the game (`forbiddenCity`)

| Id | What must be true | Cases |
| --- | --- | --- |
| FBC-1 | It can only be played on an empire in ages 3 to 7. | FBC-1a |
| FBC-2 | At Harvest its empire’s cities category pays 1 more. | FBC-2a |
| FBC-3 | An empire whose card has no cities category gets one that pays 1. | FBC-3a |

## Other green artefacts on the map

### Forum

In the game (`forum`): “Only on an undisordered area containing a city · May pass an action to bank a +1 go, and spend it on an extra action later. Saved ones are lost with the Forum.”

| Id | What must be true | Cases |
| --- | --- | --- |
| FRM-1 | It can only be put in an area that has a city and is not in disorder; any age will do. | FRM-1a |
| FRM-2 | Its empire may turn any action into a pass as its marker is turned over: it does nothing and saves a +1 go. | FRM-2a |
| FRM-3 | Straight after an action it may spend a saved +1 go on a second action, even one whose place in the turn is past or still to come. | FRM-3a, FRM-3b |
| FRM-4 | The second action must differ from the first. | FRM-3a |
| FRM-5 | Only one +1 go may be spent by an empire each turn. | FRM-3a |
| FRM-6 | A +1 go can’t be spent after a pass. | FRM-2a |
| FRM-7 | A +1 go can’t be spent after a Vote action (Heresy). | FRM-7a |
| FRM-8 | All saved +1 goes are lost when the Forum is. | FRM-8a |
| FRM-9 | Without a Forum an empire can’t pass for a +1 go. | FRM-2a |

### Great Pyramid

In the game (`greatPyramid`): “Once each Civilise, ends the disorder in its area and every adjacent area of the empire.”

| Id | What must be true | Cases |
| --- | --- | --- |
| PYR-1 | It can only be played on an empire in ages 1 to 3. | PYR-1a |
| PYR-2 | In Civilise its empire may remove the disorder from the Pyramid’s area and from every area of its own next to it, for no money. | PYR-2a |
| PYR-3 | It does so once in a Civilise. | PYR-2a |
| PYR-4 | It doesn’t reach areas that aren’t next to it. | PYR-2a |

### Great Shipyard

In the game (`greatShipyard`): “Only on a coastal area with at least as many ships as any other coastal area · Ships built in its area cost 1 less (2 at least), with no placement limit.”

| Id | What must be true | Cases |
| --- | --- | --- |
| SHY-1 | It can only be played on an empire in ages 3 to 7. | SHY-1a |
| SHY-2 | It can only be put in a coastal area with at least as many ships as any other coastal area on the map, whoever they belong to. | SHY-1a |
| SHY-3 | Each ship built in its area costs 1 less, but never less than 2. | SHY-3a, SHY-3b |
| SHY-4 | Any number of ships may be built in its area in one Production. | SHY-3a |
| SHY-5 | Ships built elsewhere, and other units built in its area, keep their price and limit. | SHY-3a |

### Great Temple

In the game (`greatTemple`): “Only on a Religious empire whose religion 2+ empires share, not on a religious site · A religious site of the empire’s religion. Whoever takes the area keeps or destroys it.”

| Id | What must be true | Cases |
| --- | --- | --- |
| TEM-1 | It can only be played on a Religious empire, and only while at least 2 empires have its dominant religion. | TEM-1a |
| TEM-2 | It can’t be put on a religious site. | TEM-1a |
| TEM-3 | Its area is a religious site of that religion while it is there. | TEM-3a |
| TEM-4 | An empire that takes the area chooses to keep it or to destroy it. | TEM-4a, TEM-4b |
| TEM-5 | It is discarded at once when fewer than 2 empires have its religion. | TEM-5a, TEM-5b |
| TEM-6 | There is one Great Temple for each religion. | TEM-6a |
| TEM-7 | Whoever takes its area isn’t asked about it if it is discarded with the empire that lost it. | TEM-5b |

### Great Wall

In the game (`greatWall`): “Its area and the land areas next to it count as fortified for its owner, also when removing disorder.”

| Id | What must be true | Cases |
| --- | --- | --- |
| WAL-1 | It can only be played on an empire in ages 2 to 4. | WAL-1a |
| WAL-2 | Its area counts as having a fort when its empire defends it. | WAL-2a |
| WAL-3 | So does every land area of its empire next to it, but no area further away. | WAL-3a, WAL-3b |
| WAL-4 | A real fort there adds nothing more. | WAL-4a |
| WAL-5 | When its empire removes disorder in a Manoeuvre, the Wall counts as a unit there, as a fort does. | WAL-5a |

### Irrigation

In the game (`irrigation`): “Only on a River area · Every area along its river pays +1 income, whoever holds it (+1 at most).”

| Id | What must be true | Cases |
| --- | --- | --- |
| IRR-1 | It can only be put in an area beside a river; any age will do. | IRR-1a |
| IRR-2 | In Production every land area along the same river pays 1 more, however far along it is. | IRR-2a |
| IRR-3 | It does so for whichever empire holds the area, not only for the one that has the artefact. | IRR-2a |
| IRR-4 | An area gains 1 at most, however many Irrigations and irrigated rivers it has. | IRR-4a |
| IRR-5 | The Rhine and the Danube are one river (Lior, 26 Dec 2026). | IRR-5a |
| IRR-6 | An area a river only touches with its end is not beside it (Lior, 26 Dec 2026). | IRR-1a |
| IRR-7 | It waters every river its area is beside. | IRR-4a |

### Machu Pichu

In the game (`machuPichu`): “Only on a forest, jungle or mountain area · The empire’s units in its area or next to it may always retreat from a conflict.”

| Id | What must be true | Cases |
| --- | --- | --- |
| MAC-1 | It can only be played on an empire in ages 3 to 5. | MAC-1a |
| MAC-2 | It can only be put in a forest, jungle or mountain area. | MAC-1a |
| MAC-3 | Its empire’s units there may retreat from a conflict at any time, even before the first round. | MAC-3a |
| MAC-4 | So may its units in an area next to it. | MAC-4a |
| MAC-5 | It helps only the units of the empire that has it (Lior, 26 Dec 2026). | MAC-5a |

### Oracle

In the game (`oracle`): “Before an action, may see the plans of a player whose empire is within its Range; if a capital of theirs is in disorder, keeps one of their cards.”

| Id | What must be true | Cases |
| --- | --- | --- |
| ORA-1 | It can only be played on an empire in age 1 or 2. | ORA-1a |
| ORA-2 | Just before its action its empire may look at the cards of one other player who has an empire within Range of the Oracle. | ORA-2a |
| ORA-3 | It can’t look at a player with no empire within its Range. | ORA-2a |
| ORA-4 | If the capital of that player’s empire is in disorder, it keeps one of those cards, picked at random. | ORA-4a |
| ORA-5 | It looks once before each action. | ORA-2a |

### Peace treaty

In the game (`peaceTreaty`): “Signed with another player’s empire within Range: neither may move into the other’s areas while each holds its treaty area. Ends when either enters a new age.”

| Id | What must be true | Cases |
| --- | --- | --- |
| TRE-1 | One marker goes in an area of the empire, the other in an area of another player’s empire; any age will do. | TRE-1a |
| TRE-2 | The second empire must be within Range of the first. | TRE-1a |
| TRE-3 | Neither empire may move a unit into an area the other controls. | TRE-3a, TRE-3b |
| TRE-4 | Both markers are removed when either empire enters another age. | TRE-4a |
| TRE-5 | Both are removed when another empire takes either area. | TRE-5a |
| TRE-6 | There are markers for two treaties at a time. | TRE-6a |

### Pharos lighthouse

In the game (`pharos`): “Only on a coastal area · +1 trade number. The empire’s ships fighting within its Range get +1 front and +1 support.”

| Id | What must be true | Cases |
| --- | --- | --- |
| PHA-1 | It can only be played on an empire in age 1 or 2. | PHA-1a |
| PHA-2 | It can only be put in a coastal area. | PHA-1a |
| PHA-3 | Its empire’s Trade number is 1 higher. | PHA-3a |
| PHA-4 | Its empire’s ships fight with +1 front and +1 support within Range of the Pharos. | PHA-4a |
| PHA-5 | They don’t further away than that. | PHA-5a |

### Summer Palace

In the game (`summerPalace`): “Once each Civilise, ends the disorder in one area of the empire within its Range.”

| Id | What must be true | Cases |
| --- | --- | --- |
| SUM-1 | In Civilise its empire may remove the disorder from one of its areas within Range of the Summer Palace, for no money. | SUM-1a |
| SUM-2 | It does so once in a Civilise. | SUM-1a |
| SUM-3 | It can’t reach an area out of its Range. | SUM-1a |

### Temple of Diana

In the game (`templeOfDiana`): “The empire’s disordered areas within its Range still pay income and count for glory, temples and holy sites included.”

| Id | What must be true | Cases |
| --- | --- | --- |
| DIA-1 | It can only be played on an empire in age 1 or 2. | DIA-1a |
| DIA-2 | In Production its empire’s disordered areas within Range of the temple pay in full. | DIA-2a |
| DIA-3 | At Harvest they count for its glory. | DIA-3a |
| DIA-4 | Disordered areas out of its Range pay nothing. | DIA-2a, DIA-3a |

### Great Canal

In the game (`greatCanal`): “Only on an area beside its canal, on an empire with Industrial Revolution · Opens its canal to ships. Its owner says what other players’ ships pay to use it, or closes it to them. It counts as a river. Whoever takes the area keeps or destroys it.”

| Id | What must be true | Cases |
| --- | --- | --- |
| CAN-1 | It can only be played on an empire in ages 5 to 7 that has Industrial Revolution. | CAN-1a |
| CAN-2 | It can only be put in one of the two areas its canal runs between: Denmark or Schleswig (Kiel), Central America or Llanos (Panama), Egypt or Palestine (Suez). | CAN-1a |
| CAN-3 | While it is there ships sail straight between the canal’s two seas, at the ordinary price in movement. Without it they can’t. | CAN-3a, CAN-3b |
| CAN-4 | Its owner says what other players’ ships pay to use it, in money, each action (a standing price; Lior, 26 Dec 2026). It is free until a price is asked. | CAN-3a, CAN-4a |
| CAN-5 | Its owner may close it to other players’ ships. | CAN-5a |
| CAN-6 | Its owner’s own ships never pay and always pass. | CAN-3a |
| CAN-7 | With the Kiel canal, ships in Schleswig are on both its coasts. | CAN-7a |
| CAN-8 | It counts as a river in a conflict. | CAN-8a |
| CAN-9 | An empire that takes the area chooses to keep it or to destroy it. | CAN-9a, CAN-9b |
| CAN-10 | Each canal has one marker. | CAN-10a |
| CAN-11 | A player who can’t pay the price can’t pass. | CAN-11a |

### Great University

In the game (`greatUniversity`): “Only on an empire with Renaissance · +1 trade number, and the empire builds units one progress level higher (each).”

| Id | What must be true | Cases |
| --- | --- | --- |
| UNI-1 | It can only be played on an empire in ages 4 to 7 that has Renaissance. | UNI-1a |
| UNI-2 | Its empire’s Trade number is 1 higher. | UNI-2a |
| UNI-3 | Its empire builds units one Progress level ahead of its own. | UNI-3a |
| UNI-4 | Each further university adds as much again. | UNI-2a, UNI-3a |

### Social Media

In the game (`socialMedia`): “While it is on the map, the Internet can’t be played (from rules version 29).”

| Id | What must be true | Cases |
| --- | --- | --- |
| SOC-1 | It can only be played on an empire in age 7 that has Computing and Satellites. | SOC-1a |
| SOC-2 | While it is on the map the Internet can’t be played. | SOC-2a |

### Environmental sustainability

In the game (`environmentalSustainability`): “+1 glory each Production. Starts the climate clock; while it runs, the empire’s income is halved, and any other empire may halve its own. Two in a row hold off climate collapse.”

| Id | What must be true | Cases |
| --- | --- | --- |
| ENV-1 | It can only be played on an empire in age 7 that has Industrial Revolution. | ENV-1a |
| ENV-2 | It can’t be played while the climate clock is on its track. | ENV-2a |
| ENV-3 | The climate clock starts at 5. | ENV-1a |
| ENV-4 | While the clock runs, its empire’s income is halved. | ENV-4a |
| ENV-5 | Its empire gains 1 glory each time it produces, also after the clock is gone. | ENV-4a, ENV-5a |
| ENV-6 | While the clock runs, any other empire may choose to halve its income as it produces (Lior, 26 Dec 2026). | ENV-6a, ENV-7a |
| ENV-7 | Each empire that produces without halving moves the clock down 1. | ENV-7a |
| ENV-8 | Every second empire in a row that halves moves the clock up 1. | ENV-6a, ENV-7a |
| ENV-9 | At 10 the climate is saved: the clock is removed, the artefact stays, and income is whole again. | ENV-5a, ENV-9a |
| ENV-10 | At 0 the climate collapses for good: every empire’s income is halved from then on. | ENV-10a, ENV-11a, ENV-11b |
| ENV-11 | After the collapse fertile and forest are desert, jungle is forest and tundra is fertile. | ENV-11a, ENV-11b |
| ENV-12 | After the collapse grain and oil pay nothing. | ENV-12a |
| ENV-13 | After the collapse grain and oil still count for Harvest glory. | ENV-13a |

## Green artefacts on the empire’s card

### Defender of the faith

In the game (`defenderOfFaith`): “Only on an empire with a leader and a religion that has no defender yet · May declare a holy war on an area of another faith: its faith’s units fighting there or next to it get +1 front and +1 support. +1 glory for freeing its faith’s sites, −1 when the faith loses one. Lost with the last leader or at a new religion or age 7, and its holy war with it.”

| Id | What must be true | Cases |
| --- | --- | --- |
| DEF-1 | It can only be played on an empire in ages 1 to 6 with a religion and a leader. | DEF-1a, DEF-1b |
| DEF-2 | A religion has one defender at a time. | DEF-1a |
| DEF-3 | The defender gains 1 glory when it takes a religious site of its religion from an empire whose dominant religion is another. | DEF-3a, DEF-3b |
| DEF-4 | The defender gains 1 glory when it takes the last area of an empire whose dominant religion is another. | DEF-4a |
| DEF-5 | The defender loses 1 glory when an empire whose dominant religion is another takes a religious site of its religion, from whomever. | DEF-5a, DEF-25a |
| DEF-6 | The defender loses 1 glory when an empire whose dominant religion is another takes the last area of an empire of its faith. | DEF-6a |
| DEF-7 | The defender can’t change the order of its religions. | DEF-7a |
| DEF-8 | Instead of adopting, the defender may declare a holy war on a land area of a Religious empire that doesn’t have its religion. | DEF-8a |
| DEF-9 | A holy war can’t go to an empire that has the defender’s religion, or to one with no religion. | DEF-8a |
| DEF-10 | Units of the defender’s religion fight with +1 front and +1 support in the holy war’s area and in every area next to it. | DEF-10a, DEF-10b, DEF-10c |
| DEF-11 | An empire of that religion that didn’t manoeuvre loses 2 glory at the end of the Manoeuvre action. | DEF-11a |
| DEF-12 | An empire with Renaissance is not drawn in: no bonus and no loss. | DEF-11a, DEF-12a |
| DEF-13 | An empire of that dominant religion that takes the holy war’s area gains 1 glory, 1 more if a city is still there, and 1 more if it is a site of the religion. | DEF-13a, DEF-13b |
| DEF-14 | It then keeps the holy war on its card. | DEF-13a, DEF-13b |
| DEF-15 | It is discarded from the card when that empire enters another age. | DEF-15a |
| DEF-16 | It is discarded from the card when that empire discards the religion. | DEF-16a |
| DEF-17 | If an empire of another religion takes the area, the holy war stays there. | DEF-17a |
| DEF-18 | The holy war ends when the empire that has it adopts or starts that religion. | DEF-18a |
| DEF-19 | The holy war ends when the empire that has it enters another age. | DEF-19a |
| DEF-20 | The holy war ends when the defender is discarded. | DEF-20a |
| DEF-21 | The holy war counts as an artefact of the empire that has it. | DEF-21a |
| DEF-22 | Instead of discarding a religion, an empire of the faith may call a vote against the defender: 1 vote for each empire of the faith and 1 for each site of the religion it controls. More than half against, and the defender is discarded. | DEF-22a, DEF-22b, DEF-23a |
| DEF-23 | If the vote fails, the player who called it loses 1 glory. | DEF-23a |
| DEF-24 | The defender is discarded at once when its empire has no leader left. | DEF-24a |
| DEF-25 | The defender is discarded at once when its empire loses a site of its religion. | DEF-25a |
| DEF-26 | The defender is discarded at once when its empire discards the religion. | DEF-20a |
| DEF-27 | The defender is discarded when its empire enters age 7. | DEF-27a |

### Just rule

In the game (`justRule`): “Only on an empire with a leader · Ends all disorder in the empire as it arrives. Disorder is avoided when the card picked is no more than its number of leaders. Uprising, New Dynasty, Urban Riots and Corrupt Administration can’t be played on it. Lost with the last leader.”

| Id | What must be true | Cases |
| --- | --- | --- |
| JUS-1 | It can only be played on an empire with a leader; any age will do. | JUS-1a |
| JUS-2 | All disorder in the empire ends as it arrives. | JUS-1a |
| JUS-3 | When an area of the empire would fall into disorder a card is picked: at the number of its leaders or less, nothing happens. | JUS-3a |
| JUS-4 | At more than the number of its leaders the area falls into disorder. | JUS-4a |
| JUS-5 | Uprising, New Dynasty, Urban Riots and Corrupt Administration can’t be played on the empire. | JUS-5a, JUS-5b, JUS-5c, JUS-5d |
| JUS-6 | It is lost at once when the empire has no leader left. | JUS-6a |

### Moon landing

In the game (`moonLanding`): “+1 glory at each Civilise, and +7 glory when the game ends.”

| Id | What must be true | Cases |
| --- | --- | --- |
| MOO-1 | It can only be played on an empire in age 7 that has Computing and Satellites. | MOO-1a |
| MOO-2 | Its empire gains 1 glory each time it takes a Civilise action. | MOO-2a |
| MOO-3 | Its empire gains 7 glory if it ends the game by passing the last Progress level, on top of the glory for that. | MOO-3a, MOO-3b |
| MOO-4 | It gains 7 glory too if it ends the game with the Internet. | MOO-4a |

### Mars landing

In the game (`marsLanding`): “+7 glory as it arrives, and +1 glory each time the empire acts.”

| Id | What must be true | Cases |
| --- | --- | --- |
| MAR-1 | It can only be played on an empire in age 7 that has the Moon landing. | MAR-1a |
| MAR-2 | Its empire gains 7 glory as it arrives. | MAR-1a |
| MAR-3 | Its empire gains 1 glory at the start of each of its actions from then on. | MAR-3a |
| MAR-4 | It gains nothing for a pass. | MAR-4a |
| MAR-5 | It gains nothing for a Vote action (Heresy). | MAR-5a |

### United Nations

In the game (`unitedNations`): “Only while the World war marker is on the Progress track · Ends the World war, and none may be played while it is in play. Once in each action of another player, its owner may call a vote on units ending in another empire’s area, or on New Dynasty, Shooting Star, Uprising or Urban Riots: if all agree, the player takes it back or loses glory; if not, the owner loses 1 glory.”

| Id | What must be true | Cases |
| --- | --- | --- |
| UNO-1 | It can only be played while the World war marker is on the Progress track. | UNO-1a |
| UNO-2 | It ends the World war, and its marker leaves the track. | UNO-2a |
| UNO-3 | While it is in play no World war can be played. | UNO-2a |
| UNO-4 | When an empire ends a unit’s move in an area another empire controls, its owner may call for a vote, once in each player’s action. | UNO-4a, UNO-6a |
| UNO-5 | If every other player agrees, the player may accept: the units go back to the last area of their own they left, and no more may end their move in another empire’s area in this action. | UNO-4a |
| UNO-6 | A player who doesn’t accept loses 1 glory for each voter, 2 with fewer than 4 players, and goes on. | UNO-6a, UNO-6b |
| UNO-7 | If the vote fails, the owner loses 1 glory. | UNO-7a |
| UNO-8 | The owner may let it be: nothing is lost. | UNO-8a |
| UNO-9 | The same goes for playing New Dynasty, Shooting Star, Uprising or Urban Riots: accepted, the card does nothing and is discarded, and none of them may be played in this action. | UNO-9a |

## Blue artefacts

### Renaissance

In the game (`renaissance`): “Trades a second card from hand; glory costs 30 money instead of 50; holy wars don’t draw it in.”

| Id | What must be true | Cases |
| --- | --- | --- |
| REN-1 | It can only be played on an empire in ages 4 to 7. | REN-1a |
| REN-2 | In a Trade its empire may put up a second card from its hand, after both have put up their first. | REN-2a |
| REN-3 | Both cards count for its trade and both are traded. | REN-2a |
| REN-4 | The second card can’t come from the deck. | REN-2a |
| REN-5 | At Harvest it buys glory for 30 money instead of 50. | REN-5a |

### Printing

In the game (`printing`): “+1 trade number; a trade won by 7 or more gains 1 more level. Industrial Revolution may come in age 5.”

| Id | What must be true | Cases |
| --- | --- | --- |
| PRI-1 | It can only be played on an empire in ages 4 to 7 that has Renaissance. | PRI-1a |
| PRI-2 | Its empire’s Trade number is 1 higher. | PRI-2a |
| PRI-3 | A trade it wins by 7 or more takes it 1 level further. | PRI-2a |
| PRI-4 | A trade it wins by less doesn’t. | PRI-4a |

### Industrial Revolution

In the game (`industrialRevolution`): “Ages 6-7 (5 with Printing), on an empire with Renaissance · Its cities pay double income. World war may be played in any age.”

| Id | What must be true | Cases |
| --- | --- | --- |
| IND-1 | It can only be played on an empire in age 6 or 7 that has Renaissance. | IND-1a |
| IND-2 | It can be played in age 5 on an empire that has Printing. | IND-2a |
| IND-3 | In Production its empire’s cities pay double. | IND-3a |

### Paved roads

In the game (`pavedRoads`): “Moving into one of the empire’s city areas costs 1, for anyone.”

| Id | What must be true | Cases |
| --- | --- | --- |
| PAV-1 | It can only be played on an empire in ages 2 to 7. | PAV-1a |
| PAV-2 | An area with a city of its empire costs 1 movement to enter, whatever the terrain. | PAV-2a |
| PAV-3 | It does so for the units of any empire. | PAV-3a |
| PAV-4 | Areas without a city keep their cost. | PAV-2a |

### Railways

In the game (`railways`): “+1 Range, and moving into its own city areas costs nothing.”

| Id | What must be true | Cases |
| --- | --- | --- |
| RAI-1 | It can only be played on an empire in ages 5 to 7 that has Paved roads and Industrial Revolution. | RAI-1a |
| RAI-2 | Its empire’s Range is 1 more. | RAI-2a, RAI-2b |
| RAI-3 | Its empire’s units enter its own city areas for 0 movement. | RAI-3a |
| RAI-4 | Its areas without a city, and other empires’ cities, still cost movement. | RAI-3a |

### Radio

In the game (`radio`): “Range runs through other empires’ areas, and a Tactician also helps in conflicts next to their area.”

| Id | What must be true | Cases |
| --- | --- | --- |
| RAD-1 | It can only be played on an empire in age 6 or 7 that has Industrial Revolution and Printing. | RAD-1a |
| RAD-2 | Its empire’s Range runs through the areas of other empires. | RAD-2a, RAD-2b |
| RAD-3 | A Tactician of its empire also helps in a conflict in an area next to their own. | RAD-3a, RAD-3b |
| RAD-4 | A Tactician further away doesn’t. | RAD-4a |

### Computing

In the game (`computing`): “May trade with a card from the deck.”

| Id | What must be true | Cases |
| --- | --- | --- |
| COM-1 | It can only be played on an empire in age 6 or 7 that has Radio. | COM-1a |
| COM-2 | In a Trade its empire may put up a card picked from the deck instead of one from its hand. | COM-2a |
| COM-3 | An empire without it can’t. | COM-3a |

### Rutters

In the game (`rutters`): “Only on an empire that may build ships · May sail into ocean areas, and build Ships of the line before level 23.”

| Id | What must be true | Cases |
| --- | --- | --- |
| RUT-1 | It can only be played on an empire in ages 3 to 7 that may build ships. | RUT-1a |
| RUT-2 | Its empire may build Ships of the line before level 23. | RUT-2a |
| RUT-3 | Its empire’s units may move into ocean areas. Without it they can’t. | RUT-3a |
| RUT-4 | Its empire’s Range runs over ocean areas. Without it it doesn’t. | RUT-4a, RUT-4b |

### Satellites

In the game (`satellites`): “Unlimited Range. Before an action, may pay 1 money each to see cards of another player and stacks of their units.”

| Id | What must be true | Cases |
| --- | --- | --- |
| SAT-1 | It can only be played on an empire in age 7 that has Rutters and Radio. | SAT-1a |
| SAT-2 | Every area is within its empire’s Range. | SAT-2a |
| SAT-3 | Just before its action its empire may look at cards of one other player, picked at random, and at stacks of their units, for 1 money each. | SAT-3a |
| SAT-4 | The cards go back to their owner’s hand. | SAT-3a |
| SAT-5 | It can’t look at more than it can pay for. | SAT-5a |

### Universal suffrage

In the game (`universalSuffrage`): “Only on a Capitalist, Democratic or Socialist empire with Renaissance · Units in an undisordered city area cost the city’s value less upkeep (1 at least). A trade it loses pays it for both sides’ cards. Works while the empire has that government and Renaissance.”

| Id | What must be true | Cases |
| --- | --- | --- |
| SUF-1 | It can only be played on a Capitalist, Democratic or Socialist empire in ages 5 to 7 that has Renaissance. | SUF-1a |
| SUF-2 | In Production the units in an area with an undisordered city cost the city’s value less, but at least 1. | SUF-2a |
| SUF-3 | A city in disorder saves nothing. | SUF-2a |
| SUF-4 | An empire that doesn’t progress in a Trade receives the money of all the cards traded, both sides’. | SUF-4a |
| SUF-5 | It does nothing for an empire without one of those governments. | SUF-5a, SUF-5b |
| SUF-6 | An Autocratic empire ignores it. | SUF-6a |

## Red artefacts

### Concentrated ownership

In the game (`concentratedOwnership`): “Its units cost 1 more to build. Discarded when the empire enters a new age.”

| Id | What must be true | Cases |
| --- | --- | --- |
| CON-1 | Every unit its empire builds costs 1 more; any age will do. | CON-1a |
| CON-2 | Forts cost the same. | CON-1a |
| CON-3 | It is discarded when its empire enters another age. | CON-3a |
| CON-4 | It is discarded when Revolution is played on its empire. | REV-1a |

### Heresy

In the game (`heresy`): “Only on a Religious empire · The next action of an empire of its faith becomes a vote on how the faithful share a loss of levels; a passed vote ends the heresy.”

| Id | What must be true | Cases |
| --- | --- | --- |
| HER-1 | It can only be played on a Religious empire. | HER-1a |
| HER-2 | The next action of any empire with that dominant religion becomes a Vote as its marker is turned over: the action itself is lost. | HER-2a |
| HER-3 | An empire of another religion isn’t touched. | HER-2a |
| HER-4 | If the acting empire has a Religious leader, it may simply remove the heresy. | HER-4a, HER-4b |
| HER-5 | Otherwise a card is picked: its value is the levels the faithful lose between them, shared as the acting empire proposes. | HER-2a |
| HER-6 | Each empire has 1 vote for each level it would lose. With more than half in favour the levels are lost and the heresy is discarded. | HER-2a |
| HER-7 | If the vote fails nobody loses a level and the heresy stays. | HER-7a |
| HER-8 | When the card is a 0 the vote passes at once (the rulebook gives only the acting empire a vote). | HER-8a |

### Religious strife

In the game (`religiousStrife`): “Only on an empire with a religion and no Religious leader · Its religion’s powers don’t work. Discarded at the next age, or when a heresy of its faith is settled.”

| Id | What must be true | Cases |
| --- | --- | --- |
| STR-1 | It can only be played on an empire with a religion and no Religious leader. | STR-1a |
| STR-2 | Its empire can’t use its religion’s powers. | STR-2a |
| STR-3 | Its empire still suffers its religion’s penalties. | STR-3a |
| STR-4 | It is discarded when Revolution is played on its empire. | REV-1a |
| STR-5 | It is discarded when a heresy of its faith is settled. | STR-5a |
| STR-6 | It is discarded when its empire enters another age. | STR-6a |

### Revolution

In the game (`revolution`): “Only on an empire with a disordered area · Costs 3 levels and all religions, and disorders the capital, as it arrives. Infantry costs 1 less, ships and aircraft 1 more. Discarded when the empire enters a new age.”

| Id | What must be true | Cases |
| --- | --- | --- |
| REV-1 | It can only be played on an empire with an area in disorder. | REV-1a |
| REV-2 | Its empire goes back 3 levels. | REV-1a |
| REV-3 | Its empire’s capital falls into disorder. | REV-1a |
| REV-4 | Its empire loses all its religions. | REV-1a |
| REV-5 | Its infantry costs 1 less, but at least 1. | REV-5a, REV-5b |
| REV-6 | Its ships and aircraft cost 1 more. | REV-5a |
| REV-7 | It is removed when its empire gains Socialism. | REV-7a |
| REV-8 | It is removed when its empire gains a religion. | REV-8a |
| REV-9 | It is removed when its empire enters another age. | REV-9a |

### World war

In the game (`worldWar`): “Age 7 (any with Industrial Revolution), not with the United Nations in play · While it lasts, units cost half, there are no placement limits, and a trade gains at most 1 level. Ends when an empire enters a later age.”

| Id | What must be true | Cases |
| --- | --- | --- |
| WAR-1 | It can only be played on an empire in age 7, or in any age on one that has Industrial Revolution. | WAR-1a, WAR-1b |
| WAR-2 | The World war marker goes on its empire’s level of the Progress track. | WAR-1a, WAR-1b |
| WAR-3 | While the marker is there, every empire builds units at half their total cost. | WAR-3a |
| WAR-4 | Every empire may build any number of units in an area. | WAR-3a |
| WAR-5 | Every empire that manoeuvres may move and fight a second time. | WAR-5a |
| WAR-6 | Units with a Strategist may then move and fight a third time. | WAR-5a |
| WAR-7 | An empire that wins a trade gains 1 level at most. | WAR-7a |
| WAR-8 | There is no Free progress at the end of the turn, whoever has a Scientist. | WAR-8a |
| WAR-9 | It ends when an empire enters a later age than the marker’s. | WAR-7a |
| WAR-10 | When it ends every empire gains 1 glory for each fertile area it controls, except the one that ended it by entering a later age. | UNO-2a, WAR-7a |

## Black artefacts

### General AI

In the game (`generalAI`): “Only on the empire that is alone the most advanced · Ends the game at once: its owner wins, and glory decides the other places (from rules version 29).”

| Id | What must be true | Cases |
| --- | --- | --- |
| GAI-1 | It can only be played on an empire in age 7 that has the Mars landing and is alone the most advanced. | GAI-1a |
| GAI-2 | The game ends at once and its empire’s player wins, whatever the glory. | GAI-1a |
| GAI-3 | Glory decides the other places. | GAI-1a |

### Internet

In the game (`internet`): “Not while Social Media is on the map · Ends the game at once. First its owner picks 1 card (2 with 4 or fewer players) for each player ahead of them in glory, and gains their total value as glory (from rules version 29).”

| Id | What must be true | Cases |
| --- | --- | --- |
| NET-1 | It can only be played on an empire in age 7 that has Computing and Satellites. | NET-1a |
| NET-2 | Its empire’s player picks 2 cards from the deck for each player ahead of them in glory (1 with 5 or more players) and gains their values as glory. | MOO-4a, NET-2a |
| NET-3 | The game ends at once. | MOO-4a, NET-1a, NET-2a |
