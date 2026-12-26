# What glory and the Harvest do

Every rule about how glory is counted, bought, sold and won, and the test cases that show it.

The effects are written from the rulebook (7 Ages CE living rules, 13 May 2026: "Harvest glory", "Winning the game", the glossary and options 11, 12 and 15) and from Lior’s rulings, never from the program, so that a case can catch the program doing something else. Where a ruling settles what the rulebook leaves open, the effect names it (`AMBIG`, in [../../RULES.md](../../RULES.md)). How the list, the cases and the checks hang together is in [../README.md](../README.md).

What a single card, artefact or religion does to glory is on the list of its own area: the wonders that raise a category, the Temple of Diana, the Great Temple and Renaissance with [the artefacts](../artefacts/EFFECTS.md), Hinduism and Judaism with [the religions](../faiths/EFFECTS.md), and the glory cards’ timing with the event cards. Immediate glory, which some empires earn outside the Harvest, belongs to the empire specials.

"In the game" is what the game itself tells the players about a category, here for one worth 2. The tests fail when that text changes: look at the effects and cases below it again, then copy the new text here. The Cases column fills itself in.

## Harvest glory

| Id | What must be true | Cases |
| --- | --- | --- |
| HRV-1 | At the end of the turn every empire on the map gains glory for its player by the glory icons on its card. | HRV-1a |
| HRV-2 | A category of 1 pays only the empire with the most: 1 glory. | HRV-2a |
| HRV-3 | A category of 2 pays 2 glory for the most and 1 for the second most; the third gets nothing. | HRV-3a |
| HRV-4 | A category of 3 pays 3, 2 and 1 glory for the three with the most; the fourth gets nothing. | HRV-4a |
| HRV-5 | An empire with nothing in a category gains nothing for it, even if nobody has more. | HRV-5a |
| HRV-6 | An empire is compared with every empire on the map, whether or not their cards have the category. | HRV-6a |
| HRV-7 | That includes the other empires of its own player. | HRV-7a |
| HRV-8 | Disordered areas don’t count. | HRV-8a |
| HRV-9 | An empire’s homeland counts even in disorder. | HRV-9a |
| HRV-10 | Units in a disordered area do count for ships, cavalry and land units (Lior 2026-12-26, AMBIG-120). | HRV-10a, HRV-10b, HRV-10c |
| HRV-11 | So do leaders there: a Philosopher breaks a tie, an Artist raises the artefacts category and a Religious leader adds 1 to a religion (Lior 2026-12-26, AMBIG-120). | HRV-11a, HRV-11b, HRV-11c |
| HRV-15 | A Religious leader in a disordered city doesn’t add the city’s value: that city doesn’t count (AMBIG-120). | HRV-11c |
| HRV-12 | Glory never falls below 0. | HRV-12a |
| HRV-13 | Glory has no maximum: past 200 it is counted on. | HRV-13a |
| HRV-14 | The Harvest comes after Free progress and counts the levels empires have then. | HRV-14a |

## Ties

| Id | What must be true | Cases |
| --- | --- | --- |
| TIE-1 | Of empires with equally much, the one with the most Philosophers is higher, whoever is First player. | TIE-1a |
| TIE-2 | With as many Philosophers, the First player’s empire is higher. | TIE-2a |
| TIE-3 | If neither is the First player’s, the one whose player sits nearest to the First player’s left is. | TIE-2a |
| TIE-4 | The other takes the next place, and the glory for it. | TIE-1a, TIE-2a |
| TIE-5 | Two Philosophers in one area count as one. | TIE-5a, TIE-5b |
| TIE-6 | Of two level empires of one player, that player chooses which is higher. The game puts the one whose card pays more for the category first, which is never worse (AMBIG-120). | TIE-6a |
| TIE-7 | Philosophers still come before that. | TIE-7a |

## Buying glory

| Id | What must be true | Cases |
| --- | --- | --- |
| BUY-1 | Before the Harvest is counted an empire may buy glory for 50 money each. Renaissance makes it 30: see REN-5 of the artefacts. | BUY-1a |
| BUY-2 | It may buy as many as it can pay for, and no more. | BUY-1a |
| BUY-3 | The First player buys first, then the others clockwise. | BUY-3a |
| BUY-4 | Each empire of a player may buy, with its own money. | BUY-4a |
| BUY-5 | A player can’t buy with another player’s empire. | BUY-4a |
| BUY-6 | The money spent no longer counts for the money category. | BUY-1a |
| BUY-7 | Nobody has to buy. | BUY-3a |
| BUY-8 | A player whose empires can’t afford any isn’t asked. | BUY-3a |

## Glory categories

### Cities

In the game (`cities`): “Most cities: 1st +2 · 2nd +1”

| Id | What must be true | Cases |
| --- | --- | --- |
| CIT-1 | The values of all its cities are added up; the capital is one of them. | CIT-1a |
| CIT-2 | It is the total that counts, not the number of cities. | CIT-1a |
| CIT-3 | A city in a disordered area doesn’t count. | CIT-3a |

### Ships

In the game (`ships`): “Most ships: 1st +2 · 2nd +1”

| Id | What must be true | Cases |
| --- | --- | --- |
| SHP-1 | Each ship counts as one, whatever its type or place. | SHP-1a |
| SHP-2 | Other units don’t count. | SHP-1a |

### Cavalry

In the game (`cavalry`): “Most cavalry: 1st +2 · 2nd +1”

| Id | What must be true | Cases |
| --- | --- | --- |
| CAV-1 | Each cavalry unit counts as one. | CAV-1a |
| CAV-2 | Other land units don’t count. | CAV-1a |
| CAV-3 | An Elephant is cavalry too: the cost chart on the map lists it there (AMBIG-120). | CAV-3a |

### Land units

In the game (`landUnits`): “Most land units: 1st +2 · 2nd +1”

| Id | What must be true | Cases |
| --- | --- | --- |
| LND-1 | Infantry, cavalry and missile units count. | LND-1a |
| LND-2 | Ships and aircraft don’t, nukes and Star Wars units among them. | LND-1a, LND-2a |
| LND-3 | Elephants do, as cavalry. | LND-3a |

### Artefacts

In the game (`artefacts`): “Most artefacts: 1st +2 · 2nd +1”

| Id | What must be true | Cases |
| --- | --- | --- |
| ARF-1 | Each green artefact counts 1, on the map or on the empire’s card. | ARF-1a |
| ARF-2 | So does each blue artefact on the map. | ARF-1a |
| ARF-3 | Each red artefact takes 1 off. | ARF-1a |
| ARF-4 | A blue artefact in an area with a Scientist counts 2. | ARF-4a |
| ARF-5 | Another green artefact in an area with an Artist counts 2. | ARF-5a |
| ARF-6 | An Artist doesn’t double a blue artefact, nor a Scientist another green one. | ARF-4a, ARF-5a |
| ARF-7 | An artefact in a disordered area doesn’t count. | ARF-7a |
| ARF-8 | Each Artist raises what the category pays by 1, not the number of artefacts (AMBIG-49). | ARF-8a |
| ARF-9 | An empire without the category gets one of 1 from an Artist. | ARF-9a |
| ARF-10 | Artists in two areas raise it by 2. | ARF-10a |
| ARF-11 | Two Artists in one area raise it by 1: only one leader of a type works in an area. | ARF-11a |
| ARF-12 | An empire whose red artefacts outweigh the others gains nothing. | ARF-12a |

### Progress

In the game (`progress`): “Highest progress: 1st +2 · 2nd +1”

| Id | What must be true | Cases |
| --- | --- | --- |
| PRG-1 | The highest level on the Progress track counts. | PRG-1a |
| PRG-2 | Empires beyond level 49 are level with each other, whoever got there first. | PRG-2a |

### Money

In the game (`money`): “Most money: 1st +2 · 2nd +1”

| Id | What must be true | Cases |
| --- | --- | --- |
| MNY-1 | The money in its treasury counts, after glory has been bought. | MNY-1a |

### Resources

In the game (`resource`): “Resource areas: +1 each”

| Id | What must be true | Cases |
| --- | --- | --- |
| RSC-1 | An empire gains 1 glory for each area with the resource that it controls; it is not compared with others. | RSC-1a |
| RSC-2 | A resource in a disordered area doesn’t count. | RSC-1a |
| RSC-3 | Grain in a fertile area counts in every age. | RSC-1a |
| RSC-4 | Grain in any other area counts only for an empire in age 5 or later. | RSC-1a, RSC-4a |
| RSC-5 | Oil counts only for an empire in age 7. | RSC-5a |
| RSC-6 | Oil at sea counts too. | RSC-5a |
| RSC-7 | Elephant areas count as long as no empire is in age 7. | RSC-7a |
| RSC-8 | As soon as any empire is in age 7 they don’t, for anyone. | RSC-8a |

### Areas

In the game (`areas`): “Most areas in the world: 1st +2 · 2nd +1”

| Id | What must be true | Cases |
| --- | --- | --- |
| ARE-1 | The areas an empire controls in the region on the icon count. | ARE-1a |
| ARE-2 | A region belongs to its continent: an area in India counts for Asia. | ARE-1a |
| ARE-3 | An icon for land areas counts land only. | ARE-3a |
| ARE-4 | An icon for sea areas counts seas and oceans only. | ARE-3a |
| ARE-5 | An icon for all areas counts both. | ARE-3a |
| ARE-6 | A sea or ocean counts in every region with land next to it. | ARE-6a |
| ARE-7 | The world counts every area, also those in no region. | ARE-7a |
| ARE-8 | Desert and tundra don’t count. | ARE-8a |
| ARE-9 | They do for an empire whose card says so, and for no other. | ARE-9a |
| ARE-10 | An island joined by a crossing arrow belongs to the region of the mainland. | ARE-10a |
| ARE-11 | An island with a region in brackets belongs to that region. | ARE-10a, ARE-11a |

### Areas outside Europe

In the game (`nonEuropean`): “Most areas outside Europe: 1st +2 · 2nd +1”

| Id | What must be true | Cases |
| --- | --- | --- |
| NEU-1 | Only areas wholly outside Europe count: a sea next to Europe doesn’t. | NEU-1a |
| NEU-2 | The empire is compared only with empires whose capital is in Europe. | NEU-1a |
| NEU-3 | Those count even if their own cards have no glory for it. | NEU-1a |
| NEU-4 | An empire whose capital isn’t in Europe gains nothing for it. | NEU-4a |
| NEU-5 | Desert and tundra count only for an empire whose card says so. | NEU-5a |

### Religion

In the game (`religion`): “Most of its religion: 1st +2 · 2nd +1”

| Id | What must be true | Cases |
| --- | --- | --- |
| RLG-1 | The areas of the empires that have the religion are compared, all over the world. | RLG-1a |
| RLG-2 | Land, sea and ocean areas count (AMBIG-120). | RLG-1a |
| RLG-3 | Desert, tundra and disordered areas don’t, as for other areas. | RLG-3a |
| RLG-4 | Empires without the religion aren’t compared. | RLG-1a |
| RLG-5 | Empires that have it count even if their cards have no glory for it. | RLG-1a, RLG-5a |
| RLG-6 | An empire without the religion on its icon gains nothing for it. | RLG-6a |
| RLG-7 | A Religious leader adds 1. | RLG-7a |
| RLG-8 | In a city that leader adds the city’s value as well. | RLG-8a |
| RLG-9 | Two Religious leaders in one area add as much as one. | RLG-9a |
| RLG-10 | An empire with two religions scores the icon of each, also of the second. | RLG-10a |

### Homeland

In the game (`homeland`): “Hold its homeland: +1 held, −1 lost”

| Id | What must be true | Cases |
| --- | --- | --- |
| HOM-1 | An empire that controls its homeland gains 1 glory. | HOM-1a |
| HOM-2 | Also if the homeland is in disorder. | HRV-9a |
| HOM-3 | An empire that doesn’t control it loses 1. | HOM-1a |
| HOM-4 | The capital’s area is the homeland; an empire that still controls its homeland may, in Civilise, make the area of a new capital its homeland. | HOM-4a |
| HOM-5 | An empire without homeland glory gains and loses nothing for it. | HOM-1a |

## Holy sites

| Id | What must be true | Cases |
| --- | --- | --- |
| SIT-1 | An empire with a religion gains 1 glory for each holy site of it that it controls. | SIT-1a |
| SIT-2 | Also if its card has no glory for religion: the rulebook’s Christian Rome holding Palestine (AMBIG-120). | SIT-1a |
| SIT-3 | A holy site in disorder pays nothing. | SIT-3a |
| SIT-4 | A holy site of another religion pays nothing. | SIT-4a |
| SIT-5 | With the artefact effects (option 16) only the first, dominant religion’s sites pay. | SIT-5a |
| SIT-6 | Without them the sites of both religions do. | SIT-6a |
| SIT-7 | With Deus Vult! a site pays whether or not there is a temple (AMBIG-43). | SIT-7a |
| SIT-8 | Every such site pays; an empire with more of them isn’t compared with others. | SIT-8a |

## Temples (option 12, Deus Vult!)

| Id | What must be true | Cases |
| --- | --- | --- |
| TPL-1 | A religion’s value in an empire is the income of its areas with a temple of that religion. | TPL-1a |
| TPL-2 | That is the income halved by the temple: 6 for the Ukraine with a city of 7. | TPL-1a |
| TPL-3 | Areas without a temple, or with one of another religion, don’t count. | TPL-1a |
| TPL-4 | A temple in a disordered area doesn’t count. | TPL-4a |
| TPL-5 | A Religious leader doubles the value of the area they are in. | TPL-5a |
| TPL-6 | The empires of the religion share glory by the table of the rulebook, which grows with their number from 1 to 10. | TPL-6a, TPL-6b, TPL-6c, TPL-6d, TPL-6e, TPL-6f, TPL-6g, TPL-6h, TPL-6i, TPL-6j, TPL-6k |
| TPL-7 | Each empire gains glory from each of its religions, not only the dominant one. | TPL-7a |
| TPL-8 | An empire of the religion without a temple is counted in the number of empires, but gains nothing. | TPL-4a |
| TPL-9 | An empire needs no glory for religion on its card. | TPL-5a |
| TPL-10 | An empire whose card has it gains that as well, by the same values. | TPL-10a |
| TPL-11 | Level values are parted like other ties. | TPL-11a |
| TPL-12 | An empire that gave the religion up no longer takes part, whatever temples it has left. | TPL-12a |

## Glory cards on bought glory

| Id | What must be true | Cases |
| --- | --- | --- |
| GLC-1 | Bought glory is added up with the rest before the glory cards work: Glorious Glory! doubles it. | GLC-1a |
| GLC-2 | Glorious Glory! doubles losses too. | GLC-1a |
| GLC-3 | With Glory? Humbug! nobody gets glory, not even what they paid for. | GLC-3a |
| GLC-4 | Glory? halves the total of each player, not of each empire: 3 and 2 make 5, halved and rounded 3. | GLC-4a |
| GLC-5 | The glory bought is part of that total. | GLC-5a |
| GLC-6 | La Gloire pour moi! doubles the glory of its empire, also what that empire bought, and no other’s. | GLC-6a |
| GLC-7 | Ride to Glory doubles the glory of the categories, not what was bought. | GLC-7a |

## Hocking the crown jewels (option 15)

| Id | What must be true | Cases |
| --- | --- | --- |
| HOC-1 | After each Harvest an empire may sell its player’s glory for 5 money each. | HOC-1a |
| HOC-2 | No more than it has undisordered cities. | HOC-1a |
| HOC-3 | No more than the player has. | HOC-3a |
| HOC-4 | The First player sells first, then the others clockwise. | HOC-1a |
| HOC-5 | Nobody has to sell. | HOC-1a |

## Secret victory (option 11)

| Id | What must be true | Cases |
| --- | --- | --- |
| SCV-1 | A player who earns more glory than there are markers left gets only those that are left, and the game ends. | SCV-1a |
| SCV-2 | Taking the very last marker doesn’t end the game yet (AMBIG-120). | SCV-2a |
| SCV-3 | Glory that is lost goes back to the markers. | SCV-3a |

## Winning

| Id | What must be true | Cases |
| --- | --- | --- |
| WIN-1 | The game ends at the end of the turn in which an empire passes level 49; its Harvest is still counted. | WIN-1a |
| WIN-2 | That empire’s player gains 7 glory. | WIN-1a |
| WIN-3 | The player with the most glory wins, whoever ended the game. | WIN-1a |
| WIN-4 | Of players with as much glory, the one with the most advanced empire wins. | WIN-4a |
| WIN-5 | If more than one empire is past level 49, the first to pass it is the more advanced. | WIN-5a |
| WIN-6 | If that is equal too, they win together. | WIN-6a |
| WIN-7 | The game may be agreed to end at a glory total. | WIN-7a |
| WIN-8 | Or at a turn. | WIN-8a |
| WIN-9 | Or when an empire reaches an age. | WIN-9a |
