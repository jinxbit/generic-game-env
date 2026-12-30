# What event cards do

Every effect of every event of the CE deck, those played in answer to another card or at another player's moment included, and the test cases that show it.

The effects are written from the cards, from the rulebook (7 Ages CE living rules, 13 May 2026: "Playing event cards", "Assassin events", "Event cards and glory") and from the recorded rulings (`../../RULES.md`), never from the program, so that a case can catch the program doing something else. Where a ruling settles what a card leaves open, the effect names it. How the list, the cases and the checks hang together is in [../README.md](../README.md).

An effect's id is the number of its card: C93-1 is the first effect of card 93, Gold Mine. "In the game" is the text on the card. The tests fail when that text changes: look at the effects and cases below it again, then copy the new text here. The Cases column fills itself in.

Two cards do nothing by Lior's choice (11 Dec 2026), and La Belle Alliance only part of what it says; their sections say so.

## Playing an event

| Id | What must be true | Cases |
| --- | --- | --- |
| EV-1 | An event played takes effect, and its card leaves the hand for the discard pile. | EV-1a |
| EV-2 | An event is refused at a moment other than the ones its letters name. | EV-1a |
| EV-3 | Any number of events may be played in one Civilise. | EV-1a |
| EV-4 | A card marked ∞ that nothing more is said about is played in its player's own Civilise, Destiny, Production or set-up (AMBIG-15). | EV-4a |
| EV-5 | A card picked to check an event is discarded afterwards. | C26-1a |
| EV-6 | Each Administrator counts as two leaders when an event counts an empire's leaders (AMBIG-80). | EV-6a |
| EV-7 | A Golden Age is not a leader and isn't counted. | EV-6a |
| EV-8 | A city in the area of a Builder is never reduced by an event; the area is disordered all the same (AMBIG-80). | EV-8a |
| EV-9 | With option 8 (Take that!) an event in Civilise can be played only on an empire within Range; without it, on any empire. | EV-9a, EV-9b |

## Being asked to answer

| Id | What must be true | Cases |
| --- | --- | --- |
| EQ-1 | An event with a target may be answered by the players involved in it: the one acting and the target's owner (AMBIG-21). | EQ-1a, EQ-1b |
| EQ-2 | Only a player who holds a card that could answer is asked. | EQ-2a |
| EQ-3 | A player who isn't involved isn't asked, whatever they hold (AMBIG-21), but for EQ-12 and EQ-14. | EQ-1a |
| EQ-4 | The player who played an event isn't asked to cancel it. | EQ-1a |
| EQ-5 | Those asked answer in turn order from the First player. | EQ-14a |
| EQ-6 | A cancelled event has no effect, and both cards are discarded. | C15-1a, EQ-11a |
| EQ-7 | A cancel can itself be cancelled, and then the event goes on. | C15-2a, EQ-12b |
| EQ-8 | A player who lets it happen isn't asked again about the same play. | EQ-14a |
| EQ-9 | An event is answered before its card is picked: what the pick would be isn't known yet. | EQ-9a |
| EQ-10 | A player may ask not to be asked about a card again; they then aren't (AMBIG-21). | EQ-10a |
| EQ-11 | Playing a card to cancel another uses it up: what it does otherwise doesn't happen. | EQ-11a |
| EQ-12 | An owner of an empire within Range of the acting one may cancel an event with a card that names it, also when it is played on somebody else (AMBIG-80). | EQ-12a, EQ-12b |
| EQ-13 | That isn't so out of Range, nor for Bad Augury (AMBIG-80). | EQ-1a, EQ-12a, EQ-13a |
| EQ-14 | An event played on the whole table, such as Rip Van Winkle or Glory? Humbug!, may be answered by every player (AMBIG-80). | EQ-14a |
| EQ-15 | A player may ask to be asked about a card only on their own turn: then they are asked during their own empires' actions, and not during anybody else's (AMBIG-21). | EQ-15a |

## Being asked to play at another player's moment

| Id | What must be true | Cases |
| --- | --- | --- |
| EW-1 | At the start or end of an empire's action its owner and the owners of empires within its Range may play a card timed for it (AMBIG-22). | EW-1a |
| EW-2 | An empire out of its Range isn't asked. | EW-1a |
| EW-3 | At Harvest, Free progress, the start of a turn and once the markers are placed, every player holding a card for it is asked, in turn order. | EW-3a |
| EW-4 | The same player may play more than one card, and passes when done. | EW-4a |
| EW-5 | A player isn't asked about a card that could only help the empire moving, when that isn't theirs (AMBIG-50). | EW-5a |
| EW-6 | A card set to only on their own turn isn't offered at another player's action, nor at a moment of the whole table (AMBIG-21). | EW-6a |

## Money

### Gold Mine (cards 93 and 156)

In the game (`c93`): “Play on an empire any time for it to gain 15 money. If played during Civilise, it gains twice this amount (30).”

| Id | What must be true | Cases |
| --- | --- | --- |
| C93-1 | Its empire gains 15 money in a Production, Destiny or set-up. | C93-1a |
| C93-2 | Played in Civilise it gains 30. | C93-2a |
| C93-3 | It may be played on another player's empire. | C93-2a |

### Silver Mine (cards 57 and 117)

In the game (`c57`): “Play on an empire any time for it to gain 10 money. If played during Civilise, it gains twice this amount (20).”

| Id | What must be true | Cases |
| --- | --- | --- |
| C57-1 | Its empire gains 10 money outside Civilise. | C57-1a |
| C57-2 | Played in Civilise it gains 20. | C57-2a |

### Copper Mine (cards 94 and 123)

In the game (`c94`): “Play on an empire any time for it to gain 5 money. If played during Civilise, it gains twice this amount (10).”

| Id | What must be true | Cases |
| --- | --- | --- |
| C94-1 | Its empire gains 5 money outside Civilise. | C94-1a |
| C94-2 | Played in Civilise it gains 10. | C94-2a |

### Efficient Mines (card 147)

In the game (`c147`): “Cancel Earthquake or Volcano (C). Alternatively play on an empire during Production to increase its income from each mountain area by 4, or anytime a Gold, Silver or Copper mine is played to double its value (tripled if it’s played during civilise, e.g. a Gold mine is worth 45 money then).”

| Id | What must be true | Cases |
| --- | --- | --- |
| C147-1 | In Production it adds 4 to the income from each mountain area. | C147-1a |
| C147-2 | A mountain area in disorder adds nothing. | C147-1a |
| C147-3 | It is played before anything is built. | C147-3a |
| C147-4 | It goes only on the empire whose Production it is. | C147-4a |
| C147-5 | An empire without an undisordered mountain area can't have it played on it. | C147-4a |
| C147-6 | Played on a Gold, Silver or Copper Mine outside Civilise, the mine pays double (AMBIG-80). | C147-6a |
| C147-7 | Played on a mine in Civilise, the mine pays three times its value: a Gold Mine 45. | C147-7a |
| C147-8 | A player may play it on their own mine too. | C147-6a |
| C147-9 | It can't be played on any other event. | C147-9a |
| C147-10 | It cancels Earthquake. | C147-10a |
| C147-11 | It cancels Volcano. | C147-11a |

### Merchant Fleet (card 14)

In the game (`c14`): “Play anytime on an empire. It gets 3 (5 if played during Civilise) money for each of its ships in a sea or ocean area.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C14-1 | Its empire gains 3 money for each of its ships in a sea or ocean area. | C14-1a |
| C14-2 | Played in Civilise it gains 5 for each. | C14-2a |
| C14-3 | Ships in a land area don't count, nor do other units at sea. | C14-1a, C14-2a |
| C14-4 | An empire without ships at sea can't have it played on it. | C14-2a |

### Inflation (card 21)

In the game (`c21`): “Halve every empires’ saved money (including yours).”

| Id | What must be true | Cases |
| --- | --- | --- |
| C21-1 | Every empire's saved money is halved, the player's own included. | C21-1a |
| C21-2 | Half a coin is rounded up. | C21-1a |

### Top Stocks! (card 144)

In the game (`c144`): “Play on an empire. Double its saved money on the Glory Track.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C144-1 | The empire's saved money is doubled. | C144-1a |
| C144-2 | It may be played on any empire. | C144-1a |

### Rubes Ahoy! (card 89)

In the game (`c89`): “Tourists everywhere, what can you do but take your cut? Play on an empire. It gets 5 money for each undisordered blue and green artefact it has.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C89-1 | The empire gains 5 money for each blue and green artefact it has on the map. | C89-1a |
| C89-2 | An artefact in an area in disorder brings nothing. | C89-1a |
| C89-3 | Its religion, its government and its red artefacts bring nothing. | C89-1a |

### Currency Crisis (card 74)

In the game (`c74`): “Play on an empire. It chooses another and adds up to half its saved money to its own. The losing empire ends up with saved money equal to the money taken (e.g. 0 if none taken).”

| Id | What must be true | Cases |
| --- | --- | --- |
| C74-1 | The empire takes money from another and keeps it with its own. | C74-1a |
| C74-2 | The other empire is left with exactly as much as was taken. | C74-1a, C74-2a |
| C74-3 | It may take any sum up to half, half a coin rounded up (Lior, 23 Dec 2026). | C74-1a, C74-2a |
| C74-4 | It can't take more than half. | C74-4a |
| C74-5 | It may take nothing, and the other empire is left with nothing. | C74-5a |
| C74-6 | Its player plays it on one of their own empires, whose owner makes the choice (AMBIG-20). | C74-4a |

## Glory

### Glorious Pity (card 34)

In the game (`c34`): “Play on a player. That player gets glory equal to half the difference between them and the next higher player (+1 if already top).”

| Id | What must be true | Cases |
| --- | --- | --- |
| C34-1 | The player gains half of what they are behind the next player ahead of them, rounded up at a half. | C34-1a |
| C34-2 | Only the next one ahead counts, not the leader. | C34-1a |
| C34-3 | A player already on top gains 1. | C34-3a |

### The sun never sets (card 96)

In the game (`c96`): “Play on an empire. It gets 1 glory for each region that it controls a land area (e.g. it would get 4 glory controlling a land area in Africa, China, India, and a 3rd Asian land area outside China and India).”

| Id | What must be true | Cases |
| --- | --- | --- |
| C96-1 | The empire's player gains 1 glory for each region it holds a land area in. | C96-1a |
| C96-2 | Two areas in the same region count once. | C96-2a |
| C96-3 | China, India, South-East Asia and the other regions of Asia count apart from the rest of Asia. | C96-1a |
| C96-4 | Holding only sea in a region counts for nothing. | C96-2a |

### Alms for the Poor (card 151)

In the game (`c151`): “Each player must give 1 (2 if < 6 players) glory to every other player with less. Players can’t give away more glory than they have and, if necessary, you decide who gets what. Opt. 11: players who don’t show their glory are top.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C151-1 | With fewer than 6 players each player gives 2 glory to every player with less. | C151-1a |
| C151-2 | Players with the same glory give each other nothing. | C151-2a |
| C151-3 | Nobody gives more than they have; the poorest is served first (AMBIG-19). | C151-3a |
| C151-4 | With 6 or more players each gives 1. | none: the cases are played with 3 or 4 players; `src/__tests__/cardEvents.test.ts` covers the table size. |

## Disasters

### Equine Fever & Tank Traps (card 26)

In the game (`c26`): “Play on an area, pick a card and subtract the number of leaders that empire has. You remove cavalry units in the area up to the total (minimum 1).”

| Id | What must be true | Cases |
| --- | --- | --- |
| C26-1 | It removes cavalry in one area: as many as the card picked, less the empire's leaders. | C26-1a |
| C26-2 | At least one is removed. | C26-2a |
| C26-3 | Other units there aren't touched, nor is cavalry elsewhere. | C26-1a |
| C26-4 | An area without cavalry can't be its target. | C26-2a |

### Volcano (card 80)

In the game (`c80`): “Cancel a Gold, Silver or Copper mine (∞). Alternatively, play on a mountain area, pick a card and subtract the number of leaders that empire has. You remove units up to the total (min 1).”

| Id | What must be true | Cases |
| --- | --- | --- |
| C80-1 | It removes units of any kind in a mountain area: as many as the card picked, less the empire's leaders. | C80-1a |
| C80-2 | At least one is removed. | C80-2a |
| C80-3 | It can only be played on a mountain area an empire holds. | C80-2a |
| C80-4 | Units in the areas around it aren't touched. | C80-1a |
| C80-5 | It cancels Gold Mine. | C80-5a |
| C80-6 | It cancels Silver Mine. | C80-6a |
| C80-7 | It cancels Copper Mine. | C80-7a |

### Tsunami (card 101)

In the game (`c101`): “Play on a sea or ocean area, pick a card and subtract the number of leaders that empire has. You remove a number of units in that area equal to the total (aircraft first), minimum 1.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C101-1 | It removes units in a sea or ocean area: as many as the card picked, less the empire's leaders. | C101-1a |
| C101-2 | At least one is removed. | C101-2a |
| C101-3 | Aircraft go first. | C101-1a |
| C101-4 | It can't be played on a land area. | C101-1a |

### Earthquake (card 8)

In the game (`c8`): “Cancel a Gold, Silver or Copper mine (∞). Alternatively, play on a non-neutral mountain, pick a card and subtract the no. of that empire’s leaders. If the total > 0 you reduce any city there by 1 level and disorder that area & adjacent controlled mountain areas up to the total. Each empire that has one or more areas disordered goes back 1 pl.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C8-1 | The city in a mountain area falls by one level: 3 becomes 1. | C8-1a |
| C8-2 | The area is disordered, and next to it as many more mountain areas as the card picked, less the empire's leaders, allows; the first area counts as one. | C8-1a, C8-2a |
| C8-3 | Areas next to it that aren't mountains are spared. | C8-1a |
| C8-4 | Mountain areas of other empires next to it are struck too. | C8-1a |
| C8-5 | Each empire with an area disordered goes back one level, however many areas it was. | C8-1a |
| C8-6 | A total of 0 or less does nothing at all. | C8-6a |
| C8-7 | It can only be played on a mountain area an empire holds. | C8-6a |
| C8-8 | It cancels Gold Mine. | C8-8a |
| C8-9 | It cancels Silver Mine. | C8-9a |
| C8-10 | It cancels Copper Mine. | C8-10a |

### Fire (card 110)

In the game (`c110`): “Cancel Bumper harvest (P) or Flood. Alternatively, play on a non-neutral forest or jungle, pick a card and subtract 1 for each leader in that empire. Disorder that area and adjacent non-neutral forest and jungle areas up to the total (min. 1).”

| Id | What must be true | Cases |
| --- | --- | --- |
| C110-1 | A forest or jungle area is disordered, and next to it as many more forest and jungle areas as the card picked, less the empire's leaders, allows. | C110-1a |
| C110-2 | At least the area itself is disordered. | C110-2a |
| C110-3 | Areas next to it with other terrain are spared. | C110-3a |
| C110-4 | It can only be played on a forest or jungle area an empire holds. | C110-3a |
| C110-5 | It cancels Bumper Harvest. | C110-5a |
| C110-6 | It cancels Flood. | C110-6a |

### Flood (card 63)

In the game (`c63`): “Cancel Bumper harvest, Drought (P) or Fire. Alternatively, play on a non-neutral land area adjacent to a river, pick a card and subtract 1 for each leader in the empire. Disorder that area and a chain of non-neutral areas adjacent to either side of that river towards the sea up to the total (min 1).”

| Id | What must be true | Cases |
| --- | --- | --- |
| C63-1 | An area next to a river is disordered, and a chain of areas along that river towards the sea, as many in all as the card picked less the empire's leaders. | C63-1a, C63-1b |
| C63-2 | At least the area itself is disordered. | C63-2a |
| C63-3 | It never goes away from the sea, up the river (AMBIG-20). | C63-3a |
| C63-4 | Areas nobody holds are passed over. | C63-1a |
| C63-5 | It can't be played on an area without a river. | C63-2a |
| C63-6 | It cancels Bumper Harvest. | C63-6a |
| C63-7 | It cancels Drought. | C63-7a |
| C63-8 | It cancels Fire. | C63-8a |

### Hurricane (card 66)

In the game (`c66`): “Cancel Bumper harvest, Drought (P) or Fire. Alternatively, play on a non-neutral sea or ocean area, pick a card and subtract the number of leaders in that empire. If the total is > 0 you remove 1 unit in that, and each adjacent area up to the total, min. 1 (aircraft first in sea & oceans). Disorder each land area affected.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C66-1 | In a sea or ocean area and each area around it with units, one unit is lost, up to as many areas as the card picked less the empire's leaders. | C66-1a |
| C66-2 | At least the area itself is struck. | C66-2a |
| C66-3 | At sea an aircraft goes first. | C66-2a |
| C66-4 | Each land area struck is disordered. | C66-1a |
| C66-5 | It can only be played on a sea or ocean area an empire holds. | C66-2a |
| C66-6 | It cancels Bumper Harvest. | C66-6a |
| C66-7 | It cancels Drought. | C66-7a |
| C66-8 | It cancels Fire. | C66-8a |

### Urban Riots (card 59)

In the game (`c59`): “Play on an empire, pick a card and subtract the number of leaders that empire has. You reduce and disorder level 3, 5 and 7 cities in the empire by one level up to the total (min 1).”

| Id | What must be true | Cases |
| --- | --- | --- |
| C59-1 | The biggest cities of the empire each fall by one level and their areas are disordered: as many as the card picked, less its leaders. | C59-1a |
| C59-2 | At least one is struck. | C59-2a |
| C59-3 | Only cities of 3, 5 and 7 are: one of 1 is spared. | C59-1a, C59-1b, C59-2a |
| C59-4 | It can't be played on an empire without such a city. | C59-1b |
| C59-5 | An empire with Just rule can't have it played on it. | C59-1b |

### Barracks Revolt (card 11)

In the game (`c11`): “Play on an empire. Disorder the area that has its most leaderless units (your choice if more than one), if any. Pick a card and add the no. of leaders in the empire. Disorder each other area in the empire that has more leaderless units than the total.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C11-1 | The land area with the most units and no leader is disordered. | C11-1a |
| C11-2 | An area with a leader in it is never struck, however many units it has. | C11-1a |
| C11-3 | Every other area with more units than the card picked plus the empire's leaders is disordered too. | C11-1a |
| C11-4 | An area with exactly as many as that isn't. | C11-4a |
| C11-5 | Where several areas have the most, the player chooses which one it starts in (AMBIG-80). | C11-5a |

### Plague (card 102)

In the game (`c102`): “Play on a non-neutral area. Pick a card. If its value > the number of leaders that empire has, the owner removes one unit and disorders the area. Then the player to your left chooses any adjacent unchosen non-neutral area and repeats the process. Continue clockwise until there are no adjacent non-neutral areas yet to be chosen, or the card drawn isn’t > the no. of leaders that empire has.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C102-1 | The card picked must be more than the empire's leaders, or nothing happens. | C102-1b |
| C102-2 | If it is, the owner loses one unit there and the area is disordered. | C102-1a |
| C102-3 | Then the player to the left chooses an area next to it that an empire holds, and a new card is picked for that one. | C102-1a |
| C102-4 | An area can't be struck twice. | C102-1a |
| C102-5 | It goes on clockwise and ends with the first area whose card isn't more than its empire's leaders. | C102-1a |
| C102-6 | It ends when no area is left next to the last one. | C102-6a |
| C102-7 | It can't be played on an area nobody holds. | C102-1b |

### Uprising (card 45)

In the game (`c45`): “Play on an empire and draw up to 4 cards discarding each before drawing another. The empire does the same up to its leader number. Reveal cards. If yours is higher, disorder twice as many areas in the empire as the difference. If equal put 1 disorder there.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C45-1 | The player keeps the best of up to 4 cards, picked one at a time; the empire's owner keeps the best of as many as its leader number. | C45-1a, C45-1b |
| C45-2 | If the player's card is higher, twice as many of the empire's areas are disordered as the difference. | C45-1a, C45-2a |
| C45-3 | If the cards are equal, one area is. | C45-1b |
| C45-4 | If the owner's card is higher, nothing happens. | C45-4a |
| C45-5 | It is played on another player's empire within Range (AMBIG-22). | C45-4a |
| C45-6 | An empire with Just rule can't have it played on it. | C45-4a |

### Uprising (card 65)

In the game (`c65`): “Play on an empire and pick up to 3 cards discarding each before picking another. The empire does the same up to its leader number. Reveal cards. If yours is higher, disorder twice as many areas in the empire as the difference. If equal, put 1 disorder there.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C65-1 | It is the same event as card 45, with up to 3 cards for the player instead of 4. | C65-1a |

### New Dynasty (card 1)

In the game (`c1`): “Play on an empire if you have fewer than your maximum. Pick a card. Add 1 for each leader the empire has. If the result is < no. of that empire’s disordered areas, take its card and replace all its units and markers with yours. Disorder its capital.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C1-1 | The empire is taken over if the card picked plus its leaders is less than the number of its areas in disorder. | C1-1a |
| C1-2 | If it is as much or more, nothing happens. | C1-2a |
| C1-3 | The new owner gets everything the empire has, its units in one of their own colours, and its capital is disordered. | C1-1a |
| C1-4 | The new owner also gets its action markers still face down (AMBIG-20). | C1-1a |
| C1-5 | It can't be played by a player who already has the maximum number of empires. | C1-5a |
| C1-6 | It can't be played on one's own empire. | C1-2a |
| C1-7 | An empire with Just rule can't have it played on it. | C1-2a |

## Artefacts, cities and lands

### Chaos (cards 68, 73 and 126)

In the game (`c68`): “Play on an on-map artefact. The artefact is removed and its empire goes back 1 progress level.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C68-1 | One artefact on the map is removed. | C68-1a |
| C68-2 | Its empire goes back 1 level. | C68-1a |
| C68-3 | Where the area has several, the player chooses which. | C68-1a |
| C68-4 | It can't be played on an area without an artefact. | C68-1a |

### Land Reforms (card 91)

In the game (`c91`): “Play on an empire to discard the Revolution or Conc. Ownership artefact. Alternatively play on an empire to remove all disorder in that empire.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C91-1 | It removes all disorder in an empire. | C91-1a |
| C91-2 | Or it discards the empire's Revolution, and leaves its disorder. | C91-2a |
| C91-3 | Or it discards its Concentrated ownership. | C91-3a |

### Vital Heir (card 2)

In the game (`c2`): “Cancel Shooting star (S), Barracks Revolt, New Dynasty, or Uprising. Alternatively, play on an empire. All its cities are improved by 1 level (in addition to urbanise) even if that would improve them to one level (only) higher than the age allows.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C2-1 | Every city of the empire grows by one level. | C2-1a |
| C2-2 | A city may grow one level past what its age allows, and not further. | C2-1a |
| C2-3 | Its areas without a city get none. | C2-1a |
| C2-4 | It cancels Shooting Star. | C2-4a |
| C2-5 | It cancels Barracks Revolt. | C2-5a |
| C2-6 | It cancels New Dynasty. | C2-6a |
| C2-7 | It cancels Uprising. | C2-7a |

### Heimat (card 157)

In the game (`c157`): “Play on an empire. It may place its homeland marker in any land area it controls. This is its new homeland that gains (or loses) glory during each harvest glory even if homeland is not a glory category.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C157-1 | The empire's homeland moves to a land area it holds. | C157-1a |
| C157-2 | Its player gains 1 glory for holding it at Harvest, even if the empire's card has no homeland glory. | C157-1a |
| C157-3 | Its player loses 1 if it doesn't hold it at Harvest. | C157-3a |
| C157-4 | It is played on one of the player's own empires (AMBIG-19). | C157-1a |

### Freikorps (card 155)

In the game (`c155`): “Play on an empire. The owner may place one free land unit of any type that it may build into each of the empire’s undisordered areas containing a city. Add an elite marker to the empire.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C155-1 | One land unit, of a type the empire may build, is placed free in each of its undisordered areas with a city. | C155-1a |
| C155-2 | An area without a city, or in disorder, gets none. | C155-1a |
| C155-3 | The empire gets an elite marker. | C155-1a |
| C155-4 | A type it can't build yet isn't offered. | C155-1a |

### Anschluss! (card 112)

In the game (`c112`): “Play on an empire. The owner may convert one adjacent leaderless disordered non-capital area (opt. 10: or convert one adjacent neutral kingdom).”

| Id | What must be true | Cases |
| --- | --- | --- |
| C112-1 | The empire takes over a neighbouring area of another empire that is in disorder and has no leader, with the units there. | C112-1a |
| C112-2 | An area without disorder can't be taken. | C112-1a |
| C112-3 | An area with a leader can't be taken. | C112-1a, C112-3a |
| C112-4 | A capital can't be taken. | C112-3a |
| C112-5 | Only an area next to its own can be taken. | C112-1a |
| C112-6 | With option 10 it may take a neighbouring neutral kingdom instead. | C112-6a |

### Union (card 154)

In the game (`c154`): “Play on a non-neutral land area. That empire may place one unit from its unit pool that it may build in each adjacent vacant land area (opt. 10: or convert one adjacent neutral kingdom area, or place 1 kingdom unit you may build in each adjacent neutral area, or modernise each adjacent kingdom’s units to your progress level).”

| Id | What must be true | Cases |
| --- | --- | --- |
| C154-1 | A unit of one type is placed in each vacant land area next to the one it is played on, and the empire holds them. | C154-1a |
| C154-2 | An area that has units already gets none. | C154-1a |
| C154-3 | With option 10 it may take over a neighbouring neutral kingdom instead. | C154-3a |
| C154-4 | Placing kingdom units or modernising kingdoms (option 10) isn't offered (AMBIG-20). | none: not in the game, by the reading recorded in AMBIG-20. |

### New World (card 16)

In the game (`c16`): “Play on a land area controlled by an empire whose capital is on another continent. That empire gains control of up to 4 adjacent neutral land areas (opt. 10: converting each neutral kingdom area counts as 2 neutral areas) and may move any 1 of its on-map land units (without leaving any area vacant) to each such area.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C16-1 | An empire takes up to 4 neutral land areas next to one it holds on another continent than its capital's, and moves a land unit into each. | C16-1a |
| C16-2 | No area is left empty by it: an empire with too few units takes fewer. | C16-2a |
| C16-3 | It can't be played on an area on the capital's own continent. | C16-1a |
| C16-4 | With option 10 a neutral kingdom taken over counts as 2 areas. | C16-4a |

### Tribute (card 27)

In the game (`c27`): “Place a tribute marker on the border between a neutral and a controlled land area. If either area changes control the liberator loses 1 glory and the marker is removed. While on map the controlling empire earns income from the neutral area during Production.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C27-1 | A neutral land area next to one the empire holds pays it its income in Production. | C27-1a |
| C27-2 | The marker goes when the neutral area changes hands, and whoever took it loses 1 glory. | C27-2a |
| C27-3 | Once it is gone the area pays no more. | C27-2a |
| C27-4 | It can only be placed between a neutral and a held land area. | C27-4a |

### Defector! (card 103)

In the game (`c103`): “If you have less leaders than your leader number, play on any other empire’s unnamed leader in range. Pick a card. If the value is > no. of abilities that leader has, place that leader in the nearest area controlled by your empire.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C103-1 | Another empire's unnamed leader within Range comes over, to the nearest area with units of the empire whose Civilise it is, if the card picked is more than the leader's abilities. | C103-1a |
| C103-2 | If the card isn't more, the leader stays. | C103-2a |
| C103-3 | An empire that has all the leaders its leader number allows can't play it. | C103-3a |
| C103-4 | A leader out of Range can't be won over. | C103-1a |

## Leaders, armies and cards

### I’m very accident prone Officer (card 9)

In the game (`c9`): “Play on a player. They may take an assassination action with 4 picks (see 6, Assassin events).”

| Id | What must be true | Cases |
| --- | --- | --- |
| C9-1 | The player attempts to assassinate a leader of another empire within Range. | C9-1a |
| C9-2 | They keep the best of up to 4 cards. | C9-2a |
| C9-3 | The leader's owner keeps the best of as many cards as the empire's leader number. | C9-1a |
| C9-4 | The leader dies if the assassin's card is higher. | C9-1a |
| C9-5 | The leader lives if the owner's card is as high or higher. | C9-2a |
| C9-6 | A leader out of Range can't be attacked. | C9-2a |

### Open window? (card 19)

In the game (`c19`): “Play on a player. They may take an assassination action with 3 picks (see 6, Assassin events).”

| Id | What must be true | Cases |
| --- | --- | --- |
| C19-1 | The player attempts an assassination with up to 3 cards. | C19-1a |

### What, this knife? (card 116)

In the game (`c116`): “Play on a player. They may take an assassination action with 3 picks (see 6, Assassin events) consecutively against two leaders.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C116-1 | The player makes two attempts, with up to 3 cards each, one after the other. | C116-1a |
| C116-2 | The second is against another leader than the first. | C116-1a |

### Cabinet Reshuffle (card 148)

In the game (`c148`): “Play on an empire Removing leaders. It may remove any number. This action its leader number is +1 and, while it has fewer leaders than this total, it may carry out this number of promoting leader actions.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C148-1 | In this Civilise the empire may remove any number of its leaders. | C148-1a |
| C148-2 | Its leader number is 1 higher, and it may promote until it has that many. | C148-1a |
| C148-3 | Without the card one leader at most is removed and one promoted. | C148-3a |

### Official Enquiry (card 4)

In the game (`c4`): “Cancel Corrupt Administration (D). Alternatively, play on an empire with a government. They must choose one of their leaders to remove (if any) and then they conduct an immediate leader promotion.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C4-1 | On an empire with a government: the owner removes one of its leaders, and it may promote one more this Civilise. | C4-1a |
| C4-2 | An empire without leaders just promotes one more. | C4-2a |
| C4-3 | It can't be played on an empire without a government. | C4-3a |
| C4-4 | It cancels Corrupt Administration. | C4-4a |

### Maestro (card 53)

In the game (`c53`): “Play during leader promotion on an empire that is eligible to promote a leader. It may either choose an unnamed leader, or promote a named leader one age earlier or later than their age.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C53-1 | The empire promotes an unnamed leader of the player's choice instead of drawing one. | C53-1a |
| C53-2 | Or a named leader of its card, one age early. | C53-2a, C53-2b |
| C53-3 | Or one age late. | C53-2b, C53-3a |
| C53-4 | It can't be used by an empire that already has all its leaders. | C53-4a |

### Reform the Army (card 146)

In the game (`c146`): “Play on an empire. For no cost it may replace up to 5 of its units on the map with any available units in its unit pool that it may build in those locations (e.g. you can’t replace a ship with an infantry in the ocean).”

| Id | What must be true | Cases |
| --- | --- | --- |
| C146-1 | Up to 5 of the empire's units become other units it may build there, at no cost. | C146-1a |
| C146-2 | A sixth can't. | C146-1a |
| C146-3 | A ship at sea can't become a land unit. | C146-1a |

### The king is dead... (card 159)

In the game (`c159`): “Cancel Partner in Crime (B). Alternatively, play on an empire. They may discard one government and/or one religion this civilise action before playing artefacts (opt. 12: and build and/or destroy one additional temple). They suffer no disorder for these actions.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C159-1 | The empire discards its government without any disorder. | C159-1a |
| C159-2 | Its religion too, in the same play. | C159-1a |
| C159-3 | Without the card a discard brings disorder. | C159-3a |
| C159-4 | With option 12 it may build one more temple and destroy one more in this Civilise. | C159-4a |
| C159-5 | It is played before any artefact is. | C159-1a |
| C159-6 | It cancels Partner in Crime. | C159-6a |

### Hidden Treasure (card 133)

In the game (`c133`): “Cancel Chaos. Alternatively, play on an empire. You may play the artefact (if available) stated on that empire’s card as if the card is in your hand, except that their empire’s card is not discarded after its artefact is played.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C133-1 | The player may play the artefact on another empire's card as if it were in hand. | C133-1a |
| C133-2 | That empire keeps its card. | C133-1a |
| C133-3 | It can't be played when all the artefact's markers are in use. | C133-3a |
| C133-4 | It cancels Chaos. | C133-4a |

### Exotic Artefact (card 6)

In the game (`c6`): “Play when a green artefact is played. It may be played one age earlier or later than usual. If later, it is not removed until the empire leaves the age.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C6-1 | In this Civilise a green artefact may be played one age early. | C6-1a |
| C6-2 | Or one age late. | C6-2a |
| C6-3 | Two ages off is still refused. | C6-3a |
| C6-4 | Played late, it stays until its empire leaves the age it is in. | C6-2a |
| C6-5 | It can't be played without a green artefact in hand that it would help. | C6-3a, C6-5a |

### Lateral Thought (card 124)

In the game (`c124`): “Play on a player. They draw 5 cards and keep 1, draw 4 and keep 2 or draw 3 and keep all 3, their choice. The cards kept are added to their hand and playable from now on.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C124-1 | The player draws 5 cards and keeps 1. | C124-1a |
| C124-2 | Or draws 4 and keeps 2. | C124-2a |
| C124-3 | Or draws 3 and keeps all 3. | C124-3a |
| C124-4 | The cards kept are in hand and may be played in the same Civilise. | C124-1a |

### Counterspy (card 22)

In the game (`c22`): “Cancel Cyberthief (T), Guerillas, I Spy! or Treachery (M). Alternatively play on another player. You may look at their cards and steal 1 to add to your hand (opt. 11: and inspect their glory pouch to count their glory).”

| Id | What must be true | Cases |
| --- | --- | --- |
| C22-1 | The player looks at another player's cards and takes one of them. | C22-1a |
| C22-2 | It can't be played on oneself. | C22-1a |
| C22-3 | It cancels Cyberthief. | C22-3a |
| C22-4 | It cancels Guerillas. | C22-4a |
| C22-5 | It cancels I Spy!. | C22-5a |
| C22-6 | It cancels Treachery. | C22-6a |

## Destiny

### New Administrator (card 86)

In the game (`c86`): “Play on an empire at the start of its Destiny action. It increases the number of cards it draws by 3.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C86-1 | The empire draws 3 more cards in this Destiny. | C86-1a |
| C86-2 | It goes only on the empire whose Destiny it is. | C86-1a |

### Gods’ Favourite (card 108)

In the game (`c108`): “Play on an empire starting destiny. They may play event and artefact cards as if Civilising (C), before filling their hand.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C108-1 | Before filling the hand its player plays events and artefacts as if civilising. | C108-1a |
| C108-2 | A Mine then pays what it pays in Civilise. | C108-1a |
| C108-3 | Then the hand is filled as usual. | C108-1a |
| C108-4 | Nothing but cards is done: no leaders, no cities. | C108-1a |

### Kismet! (card 7)

In the game (`c7`): “Cancel Corrupt Administration. Alternatively, play on a player drawing cards during destiny. Until their hand is full they may discard up to 3 drawn cards but must discard or keep each card drawn before drawing the next.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C7-1 | The player draws one card at a time and keeps or discards each before the next. | C7-1a |
| C7-2 | At most 3 are thrown back. | C7-1a |
| C7-3 | It ends when the hand is full. | C7-1a, C7-3a |
| C7-4 | It cancels Corrupt Administration. | C7-4a |

### Corrupt Administration (card 72)

In the game (`c72`): “Cancel Golden age (∞), Prodigy (S), Vital heir (C) or Kismet. Alternatively, play before a player draws cards during Destiny. Reduce the number of cards they draw by 3 (min. 0).”

| Id | What must be true | Cases |
| --- | --- | --- |
| C72-1 | The player draws 3 cards fewer in this Destiny. | C72-1a |
| C72-2 | Never fewer than none. | C72-2a |
| C72-3 | An empire with Just rule can't have it played on it. | C72-3a |
| C72-4 | It isn't played on one's own Destiny (AMBIG-44). | C72-4a |
| C72-5 | It cancels Golden Age. | C72-5a |
| C72-6 | It cancels Prodigy. | C72-6a |
| C72-7 | It cancels Vital Heir. | C72-7a |
| C72-8 | It cancels Kismet!. | C72-8a |

## Production

### Brilliant Financier (card 107)

In the game (`c107`): “Play on an empire during Production. Double its income this action.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C107-1 | The empire's income is doubled. | C107-1a |
| C107-2 | What is halved in its income is halved in the extra too. | C107-2a |
| C107-3 | It goes only on the empire whose Production it is. | C107-1a |
| C107-4 | It is played before anything is built. | C107-1a, C107-4a |

### Bumper Harvest (card 58)

In the game (`c58`): “Cancel Fire, Flood (C) or Drought. Alternatively, play on an empire starting Production. Double all its income earned from land areas (except cities and oil) this action.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C58-1 | The income from land areas is doubled. | C58-1a |
| C58-2 | What cities pay isn't. | C58-1a |
| C58-3 | What oil pays isn't. | C58-1a |
| C58-4 | What sea areas pay isn't (AMBIG-80). | C58-1a |
| C58-5 | It cancels Fire. | C58-5a |
| C58-6 | It cancels Flood. | C58-6a |
| C58-7 | It cancels Drought. | C58-7a |

### Drought (card 100)

In the game (`c100`): “Cancel Flood, Hurricane (C) or Brilliant Financier. Alternatively, play on an empire during Production. Half all its income from land areas (including cities) this action.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C100-1 | The income from land areas is halved, cities included. | C100-1a |
| C100-2 | The income from sea areas isn't. | C100-1a |
| C100-3 | A neighbour may play it on another empire's Production. | C100-1a |
| C100-4 | It cancels Flood. | C100-4a |
| C100-5 | It cancels Hurricane. | C100-5a |
| C100-6 | It cancels Brilliant Financier. | C100-6a |

### Colonial Taxes (card 122)

In the game (`c122`): “Play on an empire with a capital during production. Double its income this action from all continents except the capital’s. Disorder the land area providing the most extra money (owner’s choice if more than one).”

| Id | What must be true | Cases |
| --- | --- | --- |
| C122-1 | The income from other continents than the capital's is doubled. | C122-1a |
| C122-2 | The land area abroad that paid the most is disordered. | C122-1a |
| C122-3 | Where several paid the most, the owner chooses which (AMBIG-80). | C122-3a |
| C122-4 | The sea belongs to no continent and pays no more (AMBIG-80). | C122-1a |
| C122-5 | It can't be played on an empire without a capital. | C122-5a |

### Something’s Fishy (card 25)

In the game (`c25`): “Play at the start of Production. All sea and ocean areas (including oil in those areas) earn half income this action.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C25-1 | Sea and ocean areas pay half in this Production. | C25-1a |
| C25-2 | Their oil is halved too. | C25-1a |
| C25-3 | Land areas pay as usual. | C25-1a |

### Fruits de Mer (card 158)

In the game (`c158`): “Cancel Hurricane (C) or Something’s fishy. Alternatively, play on an empire during Production. Double its income from sea and ocean areas (including oil) this action.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C158-1 | The income from sea and ocean areas is doubled, their oil too. | C158-1a |
| C158-2 | Land areas pay no more. | C158-1a |
| C158-3 | It cancels Hurricane. | C158-3a |
| C158-4 | It cancels Something's Fishy. | C158-4a |

### Militia (card 83)

In the game (`c83`): “Play on an empire starting Production. It pays no maintenance but loses 1 elite marker (if any).”

| Id | What must be true | Cases |
| --- | --- | --- |
| C83-1 | The empire pays no upkeep for its units. | C83-1a |
| C83-2 | It loses 1 elite marker. | C83-1a |
| C83-3 | An empire that couldn't pay for all its units keeps them all. | C83-3a |
| C83-4 | Without an elite marker it loses nothing. | C83-3a |

### Patrie en Danger (card 145)

In the game (`c145`): “Play on an empire during Production and only if World War is not in play. Halve the cost of units it builds this action. Remove 1 elite marker (if any).”

| Id | What must be true | Cases |
| --- | --- | --- |
| C145-1 | Units cost half in this Production. | C145-1a |
| C145-2 | The total is halved, and rounded once. | C145-1a |
| C145-3 | The empire loses 1 elite marker. | C145-1a |
| C145-4 | It can't be played while there is a World war. | C145-4a |

### Mass Mobilisation (card 97)

In the game (`c97`): “Play on an empire during Production. There is no limit to the number of new units the empire may place in each area it controls this action (provided they may set up in that area).”

| Id | What must be true | Cases |
| --- | --- | --- |
| C97-1 | Any number of units may be placed in an area in this Production. | C97-1a |
| C97-2 | Without it, one in an area without a city. | C97-1a |
| C97-3 | A unit still can't be built where it isn't allowed: no ship inland. | C97-1a |

### Mercenaries (card 3)

In the game (`c3`): “Play on an empire during Start empire or Production. That empire may build units any empire in range is allowed to build.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C3-1 | The empire may build units that an empire within Range may build. | C3-1a |
| C3-2 | Not those of an empire out of Range. | C3-1a |
| C3-3 | It works in a set-up too. | C3-3a |

### Mechanica Miraculum (card 61)

In the game (`c61`): “Play on an empire during Start empire or Production. It is considered 4 progress levels higher when assessing what units it can build this action.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C61-1 | The empire builds as if it were 4 levels further. | C61-1a |
| C61-2 | Not 5. | C61-2a |
| C61-3 | It works in a set-up too. | C61-3a |

### Secret Mobilisation (card 79)

In the game (`c79`): “Play on an empire starting Production. Any units it builds this action may be kept in reserve on its card. Any time during movement (even another empire’s) the owner may place all of them in one area it controls (and move after placement if it’s this empire’s movement).”

| Id | What must be true | Cases |
| --- | --- | --- |
| C79-1 | Units built in this Production go to a reserve on the empire's card instead of the map. | C79-1a |
| C79-2 | Their owner places all of them in one area the empire holds, at the start of any Manoeuvre, another empire's too. | C79-1a |
| C79-3 | Placed in the empire's own movement, they may still move. | C79-3a |
| C79-4 | They can't be placed in an area it doesn't hold. | C79-1a |

## Starting and discarding an empire

### Brilliant Birth (card 95)

In the game (`c95`): “Play on an empire during Start Empire when its progress marker is placed on the Progress Track. Advance it 2 progress levels.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C95-1 | The new empire starts 2 levels further. | C95-1a |

### Prodigy (card 153)

In the game (`c153`): “Play on an empire setting up during Start empire. It sets up its progress marker in the same space as the most advanced empire.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C153-1 | The new empire starts on the space of the most advanced empire. | C153-1a |
| C153-2 | It can't be played by an empire that already is as advanced as any. | C153-2a |

### Time Ripple (card 24)

In the game (`c24`): “Play on a player during Start empire. That player may add or subtract 1 to the starting empire’s age range.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C24-1 | The player may start an empire one age before its ages. | C24-1a |
| C24-2 | Or one age after them. | C24-2a |
| C24-3 | Not two. | C24-2a |

### Near Enough (card 23)

In the game (`c23`): “Play on an empire during Start empire. Instead of setting-up in a named start area, their initial units (and any leader) may set-up in an adjacent land area. You may make this area its homeland (if it has one).”

| Id | What must be true | Cases |
| --- | --- | --- |
| C23-1 | The new empire sets up in a land area next to a start area instead of in it. | C23-1a |
| C23-2 | Its capital, and so its homeland, may be that area. | C23-1a |
| C23-3 | Only a land area next to a start area can be chosen. | C23-1a |

### Shooting Star (card 37)

In the game (`c37`): “Play when a player starts an empire. Pick a card. If its value > the empire’s leader number, the empire doesn’t start. Discard its card.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C37-1 | A card is picked: if it is more than the leader number on the new empire's card, the empire doesn't start. | C37-1a |
| C37-2 | Its card is then discarded. | C37-1a |
| C37-3 | If the card isn't more, it starts as chosen. | C37-3a |
| C37-4 | It is played once the empire is chosen (AMBIG-30). | C37-1a |

### Friendly Natives (card 141)

In the game (`c141`): “Cancel Loyal Satrap. Alternatively, play on a leaderless non-capital start area during Start empire when an empire is setting up there. It may convert all units in the area.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C141-1 | All the units in a start area go over to the new empire. | C141-1a |
| C141-2 | Not in an area with a leader. | C141-2a |
| C141-3 | Not in a capital. | C141-3a |
| C141-4 | It cancels Loyal Satrap. | C141-4a |

### Loyal Satrap (card 140)

In the game (`c140`): “Cancel Friendly natives. Alternatively, play on an area during Start empire. These units cannot be converted this empire’s action.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C140-1 | The units in the area it is played on can't be converted in this set-up. | C140-1a, C140-1b |
| C140-2 | It cancels Friendly Natives. | C140-2a |

### Phoenix (card 78)

In the game (`c78`): “Play during discard empire on an empire being discarded. The owner may immediately start another empire.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C78-1 | The owner of an empire being discarded starts another one at once. | C78-1a |
| C78-2 | Without it the action ends with the discard. | C78-2a |

## Trade

### Sweet Deal (card 119)

In the game (`c119`): “Play on an empire at the start of its Trade & Progress. For its entire action its trade number and range are both +1.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C119-1 | The empire's trade number is 1 higher in this trade. | C119-1a |
| C119-2 | Its Range for finding a partner is 1 longer. | C119-2a |

### Crack Trader (card 98)

In the game (`c98`): “Cancel Grifter or Multilateralism. Alternatively, play at the start of a trade. The winner (if any) doubles its progress this trade (max. +3).”

| Id | What must be true | Cases |
| --- | --- | --- |
| C98-1 | The winner's progress is doubled. | C98-1a, C98-1b |
| C98-2 | But by 3 levels at most. | C98-2a |
| C98-3 | It is played once the partner is chosen, before the cards are put up (AMBIG-34). | C98-1a |
| C98-4 | A trade nobody wins isn't changed. | C98-4a |
| C98-5 | It cancels Grifter. | C98-5a |
| C98-6 | It cancels Multilateralism. | C98-6a |

### Joint Venture (card 85)

In the game (`c85`): “Cancel Grifter or Rare Commodity. Alternatively, play on a trade after cards are played but before they are revealed. Each empire progresses 1 extra level if they progress less than 3 levels in the trade.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C85-1 | Each empire that progresses less than 3 levels in the trade progresses 1 more. | C85-1a |
| C85-2 | An empire that progresses 3 doesn't. | C85-2a |
| C85-3 | It cancels Grifter. | C85-3a |
| C85-4 | It cancels Rare Commodity. | C85-4a |
| C85-5 | It is played once the trade partner is chosen: by the two sides until they put up their card, by others nearby before that (AMBIG-220). | C85-1a |

### Grifter (card 36)

In the game (`c36`): “Play on an empire before trade cards are revealed in a trade. After revealing the cards, that empire may change its trade card before working out who won the trade.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C36-1 | Once both cards are shown, the empire may change its card before the winner is settled. | C36-1a |
| C36-2 | It may also leave it. | C36-2a |
| C36-3 | It is played once the trade partner is chosen: by the two sides until they put up their card, by others nearby before that (AMBIG-220). | C36-1a |

### Multilateralism (card 125)

In the game (`c125`): “Play on an empire trading before trade cards are revealed. That empire may draw a card from the deck and swap it for the card they are trading. The card not used is kept in their hand. If they win the trade they gain 1 glory.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C125-1 | The empire draws a card and may trade that instead; the other stays in hand. | C125-1a |
| C125-2 | If it wins the trade its player gains 1 glory. | C125-1a |
| C125-3 | If it doesn't, no glory. | C125-3a |
| C125-4 | It is played once the trade partner is chosen: by the two sides until they put up their card, by others nearby before that (AMBIG-220). | C125-1a |

### Rare Commodity (card 42)

In the game (`c42`): “Cancel Crack Trader, Gazumped! or Sweet Deal. Alternatively, play on an empire while its trading. That empire decides whether cards are swapped this trade after cards are revealed (which also affects who gets what money).”

| Id | What must be true | Cases |
| --- | --- | --- |
| C42-1 | Its owner decides whether the cards change hands. | C42-1a, C42-1b, C42-1c |
| C42-2 | If they don't, each keeps its own card, and nobody gets money for a card. | C42-1a |
| C42-3 | It cancels Crack Trader. | C42-3a |
| C42-4 | It cancels Gazumped!. | C42-4a |
| C42-5 | It cancels Sweet Deal. | C42-5a |
| C42-6 | It is played once the trade partner is chosen: by the two sides until they put up their card, by others nearby before that (AMBIG-220). | C42-1a |

### Gazumped! (card 132)

In the game (`c132`): “Cancel Rare Commodity or Joint Venture. Alternatively, play on a card being traded during Trade & progress before cards are revealed. Double its value for this trade.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C132-1 | The empire's card counts double in this trade. | C132-1a, C132-5b |
| C132-2 | The card's own value is what the other gets, not double. | none: a card's value as money or glory isn't part of who wins; what each side is paid is in the trade cases of the production and trade area. |
| C132-3 | It cancels Rare Commodity. | C132-3a |
| C132-4 | It cancels Joint Venture. | C132-4a |
| C132-5 | It is played once the trade partner is chosen: by the two sides until they put up their card, by others nearby before that (AMBIG-220). | C132-1a, C132-5a, C132-5b |
| C132-6 | Once such a card is played on a trade, its partner stays, and it counts for this trade alone. | C132-6a |

### Blind Alley (card 17)

In the game (`c17`): “Cancel Crack Trader or Gazumped! Alternatively, play on an empire that wins a trade. Pick a card. If its value is > the no. of its leaders, it goes back 1 pl. If it’s 4 or more > the no. of both trading empires’ leaders, you choose which goes back another level.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C17-1 | If the empire wins and the card picked is more than its leaders, it goes back 1 level. | C17-1a |
| C17-2 | If the card is as much or less, nothing happens. | C17-2a |
| C17-3 | If the card is 4 or more above the leaders of both empires together, one of the two goes back another level: the one its player named. | C17-3a, C17-3b, C17-3c |
| C17-4 | If the empire doesn't win, nothing happens. | C17-4a |
| C17-5 | It cancels Crack Trader. | C17-5a |
| C17-6 | It cancels Gazumped!. | C17-6a |

### Cyberthief (card 10)

In the game (`c10`): “Cancel Counterspy (C), Eavesdropper (∞) or Joint Venture. Alternatively, play on an empire after cards are traded in a Trade and progress. You steal one of the traded cards.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C10-1 | Its player steals a card the empire got in the trade. | C10-1a, C10-2b |
| C10-2 | It is played on another player's empire. | C10-2a, C10-2b |
| C10-3 | It cancels Counterspy. | C10-3a |
| C10-4 | It cancels Eavesdropper. | C10-4a |
| C10-5 | It cancels Joint Venture. | C10-5a |

## Manoeuvre

### Shortcut (card 75)

In the game (`c75`): “Play on an empire during Manoeuvre. All areas cost its units 1 movement point this action.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C75-1 | Every area costs the empire's units 1 movement point in this Manoeuvre. | C75-1a |

### Forced March (card 76)

In the game (`c76`): “Play on an empire at the start of its manoeuvre. All its cavalry, ships and aircraft get 2 extra movement points, and all its other units get 1 extra, this action.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C76-1 | Cavalry, ships and aircraft move 2 further. | C76-1a, C76-1b |
| C76-2 | Infantry and missiles move 1 further. | C76-1a |

### Lost! (card 120)

In the game (`c120`): “Cancel Forced March or Secret Valley. Alternatively play on an empire during manoeuvre. Each area costs its units +1 movement point to enter.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C120-1 | Every area costs the empire 1 movement point more to enter. | C120-1a, C120-1b |
| C120-2 | It cancels Forced March. | C120-2a |
| C120-3 | It cancels Secret Valley. | C120-3a |

### Mass Migration (card 109)

In the game (`c109`): “Play on an empire during Manoeuvre. Its units (and leaders) may vacate any and all areas this action.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C109-1 | The empire's units may leave its areas empty. | C109-1a |
| C109-2 | Without it one unit stays behind. | C109-1a |

### Breakthrough! (card 40)

In the game (`c40`): “Play on an empire during Manoeuvre. Its units may move through areas controlled by one other empire provided they leave at least one unit behind in each such area entered (they must still resolve conflict in each of these areas).”

| Id | What must be true | Cases |
| --- | --- | --- |
| C40-1 | The empire's units may pass through the areas of one other empire, leaving a unit in each, and fight for each. | C40-1a |
| C40-2 | Only that empire's areas. | C40-2a |
| C40-3 | Without it units stop where they meet an enemy. | C40-1a |

### Blitzkrieg (card 70)

In the game (`c70`): “Play on an empire when it starts a Manoeuvre. All its leaders have the ability of both tactical and strategic leaders this action.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C70-1 | All the empire's leaders are Tacticians in this Manoeuvre. | C70-1a, C70-1b |
| C70-2 | And Strategists: there is a second movement. | C70-1a, C70-1b |

### Veni! Vidi! Vici! (card 130)

In the game (`c130`): “Play on an empire during manoeuvre. All cities it liberates this action are neither reduced nor disordered.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C130-1 | A city the empire liberates isn't reduced. | C130-1a |
| C130-2 | Nor is its area disordered. | C130-1a |
| C130-3 | Without it, both happen. | C130-3a |

### Guerillas (card 149)

In the game (`c149`): “Cancel Secret Valley or Shortcut. Alternatively, play on an empire manoeuvring. The owner must remove one of its units in each area it liberates until the end of the action.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C149-1 | The empire loses one unit in each area it liberates from another empire. | C149-1a |
| C149-5 | Vacant areas it takes are liberated too: one unit in each, a single one lost (rules version 63, AMBIG-240). | C149-5a, C149-5b |
| C149-6 | Areas it held when the movement began cost nothing. | C149-5a |
| C149-7 | An area won from a neutral kingdom costs a unit too (rules version 63). | C149-7a |
| C149-2 | It may be played by a neighbour on another empire's Manoeuvre. | C149-1a |
| C149-3 | It cancels Secret Valley. | C149-3a |
| C149-4 | It cancels Shortcut. | C149-4a |

### Conservator (card 46)

In the game (`c46`): “Play on an empire as it liberates an area. It does not need to remove any fort, artefact or Golden age (see card 161) in that area. They are now theirs.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C46-1 | An area the empire liberates keeps its fort, now the empire's. | C46-1a |
| C46-2 | And its artefacts, now the empire's. | C46-1a |
| C46-3 | And its Golden Age, now the empire's (AMBIG-80). | C46-3a |
| C46-4 | Without it they are lost. | C46-4a |

### God will protect (card 113)

In the game (`c113`): “Cancel Bad Augury (∞). Alternatively, play on an empire when its units enter any area of another with the same religion. It immediately ends its move in the adjacent area it moved from, and no other units of that empire may enter an area controlled by this co-religionist for the rest of its manoeuvre.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C113-1 | The empire's units can't enter an area of an empire with the same religion in this Manoeuvre. | C113-1a |
| C113-2 | Areas of other empires stay open. | C113-1a |
| C113-3 | It cancels Bad Augury. | C113-3a |

### Ships in the Night (card 165)

In the game (`c165`): “Play on an empire during manoeuvre. Its ships (and their cargo) may move through any number of ocean and/or sea areas containing other empires’ units (up to their movement allowance) without leaving units behind, and still end their move in other areas containing those empires’ units.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C165-1 | The empire's ships pass through seas other empires hold, without leaving any behind, even to end in an area of theirs. | C165-1a |
| C165-2 | Without it a fleet not half as strong stops them, when they end in its empire's area (06.018). | C165-1a |

### Stolen March (card 129)

In the game (`c129`): “Anytime during movement, play on an area controlled by another empire. Any units in the area, except the last, may interrupt the active empire’s movement to move to an adjacent area that they may enter controlled by either empire. If that area contains the moving stack, it must immediately cease moving.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C129-1 | At the start of another empire's Manoeuvre, units in one of the player's own areas move to a land area next to it, of their own or of the empire moving. | C129-1a, C129-1b, C129-4a |
| C129-2 | The last unit stays. | C129-1a |
| C129-3 | Moving units found in that area can't move in this Manoeuvre. | C129-1a |
| C129-4 | It can't be played on an area with only one unit. | C129-4a |

### La Belle Alliance (card 77)

In the game (`c77`): “Play on 2 empires at the start of manoeuvre. Turn their action markers face-up. If both are manoeuvring they still move in order but only in one player’s go (your choice). They may move through each other’s areas but can’t stop in them. You choose the order of conflict resolution and who of them runs each combined conflict. They control the area if any of their units survive. If so the allied empire must retreat and its units lost if they can’t.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C77-1 | The two empires may pass through each other's areas for the rest of the turn. | C77-1a |
| C77-2 | They can't stop in them. | C77-1a |
| C77-3 | Their action markers are turned face up. | C77-1a |
| C77-4 | Both moving in one go, and fighting one conflict together, isn't in the game (AMBIG-23). | none: not built, by the reading recorded in AMBIG-23. |

## Conflict: for one side

### Cataphracts (card 31)

In the game (`c31`): “Play on an empire in an area during conflict resolution. For the rest of this conflict, all its cavalry units there have +1 front and support values.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C31-1 | All the side's cavalry fight with 1 more front and support. | C31-1a |
| C31-2 | Its other units don't. | C31-1a |
| C31-3 | It lasts for the rest of the conflict. | C31-3a |
| C31-4 | Elephants are cavalry, as the cost chart on the map lists them (AMBIG-80). | C31-4a |

### Darkening the sun (card 82)

In the game (`c82`): “Play on one side resolving conflict in an area. For the rest of this conflict all its missile units have +1 front and support values.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C82-1 | All the side's missile units fight with 1 more front and support. | C82-1a |
| C82-2 | Its other units don't. | C82-1a |

### Crossing the T (card 88)

In the game (`c88`): “Play on one side resolving conflict in an area. For the rest of this conflict, all its ships have +2 front and +1 support values.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C88-1 | All the side's ships fight with 2 more front and 1 more support. | C88-1a |
| C88-2 | Its other units don't. | C88-1a |

### Trained Bands (card 106)

In the game (`c106`): “Play on one side resolving conflict in an area. For the rest of this conflict, all its Infantry units have +1 front and support values.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C106-1 | All the side's infantry fight with 1 more front and support. | C106-1a |
| C106-2 | Its other units don't. | C106-1a |

### Backbone (card 111)

In the game (`c111`): “Play on one side resolving conflict in an area. For the rest of this conflict, add 1 to the front value of all its units.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C111-1 | Every unit of the side fights with 1 more front. | C111-1a |
| C111-2 | Its support stays as it was. | C111-1a |

### Outflank (card 64)

In the game (`c64`): “Play on a side resolving conflict in an area. Each round before units are revealed, they may choose any no. of their uncommitted units there and pick a card. Add 1 to its value if they have a tactician or strategist in the area (+2 if both). Chosen units in excess of the card’s modified value are lost (their choice). The rest are added to this round’s conflict with doubled front and support values.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C64-1 | In each round the side may send units not committed around the flank: a card is picked, and up to its value of them fight with doubled front and support. | C64-1a |
| C64-2 | Those above the card's value are lost. | C64-1a |
| C64-3 | A Tactician or a Strategist in the area adds 1 to the card, both 2. | C64-3a, C64-3b |

### Kamikaze (card 150)

In the game (`c150`): “Cancel God will protect. Alternatively, play on one side resolving conflict in an area. Each round before cards and units are revealed, they may declare their committed units are kamikazes. Double their front and support values but the units are lost regardless of the result.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C150-1 | In each round the side may declare its committed units kamikazes: their front and support are doubled. | C150-1a |
| C150-2 | They are lost whatever the result. | C150-1a |
| C150-3 | It may also not declare it. | C150-1a |
| C150-4 | It cancels God will protect. | C150-4a |

### Sun of Austerlitz (card 67)

In the game (`c67`): “Play on one side resolving conflict in an area. In each round they may examine their opponent’s units and pick 1, 2 or 3 units that must be committed this round (in addition to any others the owner desires).”

| Id | What must be true | Cases |
| --- | --- | --- |
| C67-1 | In each round the side names 1 to 3 of the enemy's units, which must be committed. | C67-1a |
| C67-2 | The enemy may commit others besides. | C67-1a |

### Deserter (card 69)

In the game (`c69`): “Play on one side resolving conflict in an area. In each round, it must reveal its committed units (not card) before the other side commits units.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C69-1 | In each round the side commits first, and its units are seen by the other before that one commits. | C69-1a |

### I Spy! (card 81)

In the game (`c81`): “Cancel Counterspy (C) or Eavesdropper (∞). Alternatively, play on one side resolving conflict in an area. In each round of conflict there, that side may examine their opponent’s conflict card before committing units.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C81-1 | In each round the side sees the enemy's conflict card before it commits its units. | C81-1a |
| C81-2 | It cancels Counterspy. | C81-2a |
| C81-3 | It cancels Eavesdropper. | C81-3a |

### Reinforcements (card 90)

In the game (`c90`): “Play on a side during conflict resolution. Each round after the first it may move any (bar the last) units into the area from one adjacent area solely occupied by its units provided they could enter the area. If playing option 13, units (bar the last) from one adjacent area may reinforce before resolving conflict in the area.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C90-1 | In each round after the first the side may bring units into the conflict from one area next to it. | C90-1a |
| C90-2 | Not in the first round. | C90-1a |
| C90-3 | The last unit there stays. | C90-1a |

### Treason! (card 118)

In the game (`c118`): “Play on one side resolving conflict in an area. For the rest of this conflict, each round it wins, its owner may add 1 unit from their unit pool of the same type as one lost by their opponent that round (even if out of age). The added unit is committed (along with the other winning units).”

| Id | What must be true | Cases |
| --- | --- | --- |
| C118-1 | In each round the side wins it adds a unit of a type the enemy lost in that round. | C118-1a |
| C118-2 | A round it doesn't win adds none. | C118-1a |

### Reserves Forward! (card 20)

In the game (`c20`): “Play on an empire that just lost units in a round of conflict resolution. The units are committed rather than lost.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C20-1 | The units the side lost in the last round are back, committed. | C20-1a, C20-1b, C20-1c |
| C20-2 | It can't be played when the side lost none. | C20-1a |

### Second Wind (card 114)

In the game (`c114`): “Play on one side resolving conflict in an area. Immediately remove all its conflict disorder markers.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C114-1 | All the side's conflict disorder goes. | C114-1a |
| C114-2 | It can't be played on a side that has none. | C114-1a |

### Sauve Qui Peut! (card 163)

In the game (`c163`): “Play on one side resolving conflict in an area. They may retreat anytime with no (further) loss provided there is an available area to retreat to (see 4.).”

| Id | What must be true | Cases |
| --- | --- | --- |
| C163-1 | The side may retreat before any round without losing anything by it. | C163-1a |
| C163-2 | Without it the retreat costs pursuit (option 6). | C163-2a |

### Rout (card 48)

In the game (`c48`): “Play on an empire retreating from conflict (opt 6., after Pursuit). Pick a card, add the no. of leaders the winning empire has, and subtract the no. of leaders the losing empire has, on the map. You remove retreating units up to the total (min. 1). If all are lost, the retreating leaders are lost too.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C48-1 | As a side retreats it loses more units: the card picked, plus the winner's leaders, less its own. | C48-1a, C48-1b |
| C48-2 | At least one. | C48-2c |
| C48-3 | It is played on the side retreating, as it retreats (AMBIG-24). | C48-1a |
| C48-4 | If all are lost, the leaders retreating with them are lost too. | C48-4a |

## Conflict: for the area

### Amphibious Training (card 52)

In the game (`c52`): “Play on an area during conflict resolution. There are no defence modifiers for river, crossing arrow and/or invasion for the rest of the conflict.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C52-1 | The defender gets nothing for a river, a crossing arrow or an invasion from the sea. | C52-1a, C52-1b, C52-1c, C52-1d, C52-1e, C52-1f |
| C52-2 | It still gets what the terrain gives. | C52-1b, C52-1d |

### Sappers (card 55)

In the game (`c55`): “Play on an area during conflict resolution. Any city and/or fort there is ignored for the rest of the conflict.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C55-1 | The city in the area counts for nothing. | C55-1a, C55-1b |
| C55-2 | Nor does the fort. | C55-1a, C55-1b |

### Stout Walls (card 115)

In the game (`c115`): “Cancel Sappers. Alternatively, play on an area during conflict resolution. Double the defensive modifiers of any citiy and/or fort in the area for the rest of the conflict.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C115-1 | What the city and the fort give the defender is doubled. | C115-1a |
| C115-2 | It cancels Sappers. | C115-2a |

### Wrong Hill! (card 56)

In the game (`c56`): “Cancel Secret Valley. Alternatively, play on an area during conflict resolution. Double the Terrain Effects Chart’s defence modifiers for the rest of this conflict.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C56-1 | What the terrain gives the defender is doubled. | C56-1a |
| C56-2 | It cancels Secret Valley. | C56-2a |

### Secret Valley (card 128)

In the game (`c128`): “Cancel Guerillas, Lost or Wrong Hill! Alternatively, play on an empire during conflict resolution. The mountain, forest and jungle defence modifier is 0 for the rest of this manoeuvre action.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C128-1 | Mountains, forests and jungles give no defence against the empire moving. | C128-1a |
| C128-2 | It lasts for its other conflicts of this Manoeuvre too. | C128-2a |
| C128-3 | It goes on the empire moving. | C128-2a |
| C128-4 | It cancels Guerillas. | C128-4a |
| C128-5 | It cancels Lost!. | C128-5a |
| C128-6 | It cancels Wrong Hill!. | C128-6a |

### Totaler Krieg (card 60)

In the game (`c60`): “Play on an area during conflict resolution. For the rest of this conflict each round won or lost by 1 is a tie or if won by 2, the winner must lose 1 unit (their choice).”

| Id | What must be true | Cases |
| --- | --- | --- |
| C60-1 | A round won by 1 is a tie. | C60-1a |
| C60-2 | The winner of a round by 2 loses 1 unit. | C60-2a |
| C60-3 | A round won by 3 or more is as usual. | C60-3a |

### Treachery (card 62)

In the game (`c62`): “Play on an area during conflict resolution there. Choose the side that wins. The other side must immediately retreat (opt. 6: suffering pursuit) and its units lost if retreat is impossible.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C62-1 | The player chooses the side that wins, and the other retreats at once. | C62-1a, C62-1b |
| C62-2 | Units that can't retreat are lost. | C62-2a |

### Scorched Earth (card 160)

In the game (`c160`): “Play on an empire defending an area that can retreat. Instead of resolving conflict there, the defender may lose half their units, and any fort, city and/or artefacts in the area, and then retreat the rest. If they do, the active empire must also lose half their units there (owner’s choice) and disorder the area.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C160-1 | Instead of fighting, the defender loses half its units and retreats with the rest. | C160-1a, C160-4b |
| C160-2 | The city, the fort and the artefacts of the area are destroyed. | C160-1a |
| C160-3 | The attacker loses half its units too, and the area is disordered. | C160-1a |
| C160-4 | It can only be played when the defender can retreat. | C160-4a |

## Around the action markers

### Oy! It’s MY go! (card 99)

In the game (`c99`): “Play at the start of a turn. It is your turn instead (you get the turn marker).”

| Id | What must be true | Cases |
| --- | --- | --- |
| C99-1 | Its player gets the turn marker and is First player this turn. | C99-1a |

### Vibrant Dynasty (card 30)

In the game (`c30`): “Play on a player placing action markers. They may place +1 marker not in front of any empire. It can’t be start empire if that would exceed their maximum.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C30-1 | The player places one more marker, not on an empire. | C30-1a |
| C30-2 | It can't be a Start empire that would take them past their maximum. | C30-2a |

### Slept in (card 39)

In the game (`c39`): “Cancel Rare conjunction (∞) or Time wrinkle. Alternatively, play on an action marker after all markers have been placed. Reveal the marker. All markers with that action convert to a pass this turn. If it’s on a wild card, every wild card is a pass.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C39-1 | A marker is shown, and every marker still face down with that action is a pass this turn. | C39-1a |
| C39-2 | On a Wild card, every Wild card is. | C39-2a |
| C39-3 | Other markers aren't touched. | C39-1a |
| C39-4 | It cancels Rare Conjunction. | C39-4a |
| C39-5 | It cancels Time Wrinkle. | C39-5a |

### Time Wrinkle (card 71)

In the game (`c71`): “Cancel Slept in. Alternatively, play on an action marker after all markers are placed. Reveal the marker. Every empire with that marker may do that action (the action chosen by each empire if played on a wild card) a second time after all empires have carried it out once.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C71-1 | A marker is shown, and every empire with that marker may do the action a second time, once all have done it once. | C71-1a |
| C71-2 | It cancels Slept in. | C71-2a |

### Bribed Minister (card 131)

In the game (`c131`): “Play on a player after all players have placed action markers on their empires. That player may check one other player’s action markers and then change their own before any actions are carried out.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C131-1 | The player sees another player's markers and may then place their own again. | C131-1a |

### Bless the meek (card 5)

In the game (`c5`): “Play on a player after action markers are placed. During Harvest Glory each empire that gets more glory than this player’s best scoring empire, must give that player 1 glory (reducing their total).”

| Id | What must be true | Cases |
| --- | --- | --- |
| C5-1 | At Harvest each empire that takes more glory than the player's best one gives them 1 of it. | C5-1a |
| C5-2 | An empire that takes as much or less gives nothing. | C5-1a |

### Side Kick (card 49)

In the game (`c49`): “Play on two empires after all action markers are placed (see Playing the game). During harvest glory they each get the glory of the other empire, not their own.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C49-1 | At Harvest the two empires each take the other's glory instead of their own. | C49-1a |

### Partner in Crime (card 121)

In the game (`c121`): “Play on an empire after all action markers have been placed. The owner of that empire announces another player’s empire as their Partner in Crime. During this turn’s Harvest glory, in addition to their own glory, they each get half the other empire’s.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C121-1 | At Harvest each of the two empires takes half of what the other takes, besides its own. | C121-1a |
| C121-2 | The partner is another player's empire. | C121-1a |

### Proactive Panic (card 18)

In the game (`c18`): “Before a player turns an action marker face-up, you may play this on an empire whose marker is face-down. It interrupts play to turn over its marker and must do its action now, even if it’s different to the current action. Play then resumes.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C18-1 | It has no effect (Lior, 11 Dec 2026): it isn't offered. | none: left out of the game by Lior's choice. |

### Decisive? Not sure (card 152)

In the game (`c152`): “Play on an empire yet to carry out its action when another empire has turned over its action marker, to interrupt them and allow this empire to carry out that same action first. This uses up their action marker (even if it’s for a different action).”

| Id | What must be true | Cases |
| --- | --- | --- |
| C152-1 | It has no effect (Lior, 11 Dec 2026): it isn't offered. | none: left out of the game by Lior's choice. |

## The end of an action

### Rare Conjunction (card 13)

In the game (`c13`): “Play on an empire finishing its action. It may carry it out again.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C13-1 | The empire carries out the same action again. | C13-1a |
| C13-2 | Only the one action, once. | C13-1a |

### Vitesse! (card 50)

In the game (`c50`): “Play on an empire at the end of its action. It may immediately carry out any other action except that one. Option 9: The extra action does not count for cadenced progress.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C50-1 | The empire carries out another action at once. | C50-1a |
| C50-2 | It can't be the one it has just done. | C50-1a |

### Nine Lives (card 43)

In the game (`c43`): “Play on a player anytime they have looked at a card they have drawn into their hand or picked from the deck. They may discard that card and redraw, or repick, another card.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C43-1 | A player who drew a card this turn throws it back and draws another. | C43-1a |
| C43-2 | Played on another player, that player decides. | C43-2a |
| C43-3 | They may also keep it. | C43-3a |
| C43-4 | It can't be played on a player who hasn't drawn. | C43-1a |

### Miracle Cure (card 87)

In the game (`c87`): “Cancel Plague (C). Alternatively, play anytime a leader is removed. It instead remains on the map. If not stacked with units, place the leader in any area containing that empire’s units.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C87-1 | A leader lost this turn stays on the map after all, where it was, if its empire still has units there. | C87-1a |
| C87-2 | If not, in any area with units of its empire. | C87-2a |
| C87-3 | It can't be played when no leader was lost this turn. | C87-3a |
| C87-4 | It cancels Plague. | C87-4a |

### Eavesdropper (card 164)

In the game (`c164`): “Cancel Cyberthief! (T) or I Spy (M). Alternatively, play any time on a player. They may inspect one empire’s units and its owner’s cards (opt. 11: and inspect their glory pouch to count their glory).”

| Id | What must be true | Cases |
| --- | --- | --- |
| C164-1 | Its player sees the units of an empire and the cards of its owner. | C164-1a |
| C164-2 | It can't be played on one's own empire. | C164-1a |
| C164-3 | It cancels Cyberthief. | C164-3a |
| C164-4 | It cancels I Spy!. | C164-4a |

### Golden Age (card 161)

In the game (`c161`): “If not on-map, at any time you may put the Golden Age marker on a land area of an empire with no disorder. It has all the abilities of an artist, builder, philosopher and scientist leader but doesn’t count against the empire’s leader no., and can’t be assassinated. Discard it at the end of the turn or when the empire loses control of the area, whichever comes first.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C161-1 | The area counts as having an Artist, a Builder, a Philosopher and a Scientist for the rest of the turn. | C161-1a |
| C161-2 | It can only be put on a land area of an empire without any disorder. | C161-1a |
| C161-3 | There is only one: it can't be played while it is on the map. | C161-1a |
| C161-4 | It goes at the end of the turn. | C161-4a |
| C161-5 | It goes when the empire loses the area. | C161-5a |

### Vizier (cards 92 and 143)

In the game (`c92`): “Play anytime to draw the top card on the discard pile or when discarded. It can’t be played in the same player’s action it’s picked up (or during action marker placement or End of turn if drawn then).”

| Id | What must be true | Cases |
| --- | --- | --- |
| C92-1 | Its player takes the card on top of the discard pile. | C92-1a |
| C92-2 | A Vizier taken this way can't be played in the same action. | C92-2a |
| C92-3 | It can't be played when the pile is empty. | C92-1a |
| C92-4 | Being played when it is itself discarded isn't in the game (AMBIG-20). | none: not built, by the reading recorded in AMBIG-20. |

### Infiltration (card 104)

In the game (`c104`): “Play any time on an empire. If (apart from the empire being in play) the event on its card could be played now, you may play the event stated on that empire’s card. The empire’s card is not discarded after its event is played.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C104-1 | Its player plays the event on the card of an empire in play. | C104-1a |
| C104-2 | That empire keeps its card. | C104-1a, C104-4a |
| C104-3 | Only an event that could be played from the hand at that moment (AMBIG-37). | C104-1a |
| C104-4 | A Vizier on an empire's card takes the top card of the discard pile, under the Infiltration (rules version 65, AMBIG-280). | C104-4a |
| C104-5 | It can't when the pile was empty. | C104-4a |

## Free progress

### Rip Van Winkle (card 54)

In the game (`c54`): “Play at the start of Free Progress. There isn’t any this turn, sorry.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C54-1 | There is no Free progress this turn. | C54-1a |

### Eureka! (card 51)

In the game (`c51`): “Play on an empire during Free progress. It ignores dark ages and wild cards (option 9: ignore (f)) this turn.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C51-1 | The empire advances in Free progress though it is in a Dark age. | C51-1a |
| C51-2 | And though a Wild card was used on it. | C51-2a |
| C51-3 | Other empires don't. | C51-1a |

### Enlightenment (card 139)

In the game (`c139`): “Cancel Fundamentalism. Alternatively play during Free progress. All empires ignore dark ages this turn.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C139-1 | Every empire advances though it is in a Dark age. | C139-1a |
| C139-2 | It cancels Fundamentalism. | C139-2a |

### Fundamentalism (card 142)

In the game (`c142`): “Cancel Enlightenment. Alternatively play at the start of Free progress. All empires are in a dark age this turn.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C142-1 | No empire advances: all count as in a Dark age. | C142-1a |
| C142-2 | It cancels Enlightenment. | C142-2a |

## Harvest glory

### Glory? Humbug! (card 12)

In the game (`c12`): “Cancel Ride to Glory (∞). Alternatively, play at the start of harvest glory. No empire gets glory this action.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C12-1 | No empire takes glory at this Harvest. | C12-1a |
| C12-2 | None loses any either. | C12-1a |
| C12-3 | What was bought at this Harvest is lost too. | none: listed and played in effects/glory |
| C12-4 | It cancels Ride to Glory. | C12-4a |

### Glorious Glory! (card 29)

In the game (`c29`): “Cancel Glory? Humbug. Alternatively, play at the start of Harvest glory. Double all empires’ glory (positive and negative) this action.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C29-1 | Every empire's glory is doubled at this Harvest. | C29-1a |
| C29-2 | A loss of glory is doubled too. | C29-1a |
| C29-3 | What was bought is doubled as well. | none: listed and played in effects/glory |
| C29-4 | It cancels Glory? Humbug!. | C29-4a |

### La Gloire pour moi! (card 32)

In the game (`c32`): “Play on an empire at the start of Harvest glory. Double its glory this action (x3 if Glorious Glory also in play).”

| Id | What must be true | Cases |
| --- | --- | --- |
| C32-1 | One empire's glory is doubled at this Harvest. | C32-1a |
| C32-2 | Three times with Glorious Glory! as well. | C32-2a |
| C32-3 | Other empires' isn't. | C32-1a |

### Glory Plus (card 33)

In the game (`c33`): “Play at the start of Harvest Glory. Add 1 to every empire’s numbered glory category this action.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C33-1 | Every numbered glory category pays 1 more, so one place more is paid. | C33-1a |
| C33-2 | A category without a number, such as the homeland, isn't changed. | C33-1a |

### Glory Wilt (card 134)

In the game (`c134`): “Play at the start of Harvest glory. Subtract 1 from every empire’s numbered glory category this action (min. 0).”

| Id | What must be true | Cases |
| --- | --- | --- |
| C134-1 | Every numbered glory category pays 1 less. | C134-1a, C134-1b |
| C134-2 | Never less than nothing. | C134-1a |
| C134-3 | A category without a number, such as the homeland, isn't changed. | C134-1a |

### Glory? (card 105)

In the game (`c105`): “Play at the start of Harvest glory. Halve all players’ glory this action.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C105-1 | Every player's glory of this Harvest is halved, half a point rounded up. | C105-1a |
| C105-2 | The player's sum is halved, not each empire's (AMBIG-120). | none: listed and played in effects/glory |
| C105-3 | What was bought is halved too. | none: listed and played in effects/glory |

### Bargain Glory (card 127)

In the game (`c127`): “Play on an empire at the start of Harvest glory. Half their cost to buy glory this action.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C127-1 | The empire buys glory at half price at this Harvest: 25 money. | C127-1a |
| C127-2 | Other empires pay the full price. | C127-1a |

### Ride to Glory (card 135)

In the game (`c135`): “Cancel Glory? Humbug (H). Alternatively, play anytime. Until the end of the turn all empires’ glory categories (including immediate) are doubled.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C135-1 | Every glory category pays double for the rest of the turn. | C135-1a |
| C135-2 | Immediate glory too. | C135-2a |
| C135-3 | What was bought isn't doubled: it isn't a category. | none: listed and played in effects/glory |
| C135-4 | It cancels Glory? Humbug!. | C135-4a |

### Glory Now! (card 136)

In the game (`c136`): “Play any time on an empire. Until the end of the turn all its immediate glory is doubled (tripled if Ride to Glory is also in play this turn).”

| Id | What must be true | Cases |
| --- | --- | --- |
| C136-1 | One empire's immediate glory is doubled for the rest of the turn. | C136-1a |
| C136-2 | Three times with Ride to Glory as well. | C136-2a |
| C136-3 | Its glory at Harvest isn't changed. | C136-1a |

## In answer to a card

### Bad Augury (cards 15, 35, 38, 41, 44, 47, 137 and 162)

In the game (`c15`): “Play immediately any event card is played. Discard the card, it has no effect.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C15-1 | Any event, played by anyone involved in it, has no effect: it is discarded. | C15-1a |
| C15-2 | It may cancel a card played to cancel another. | C15-2a |

### Strange Omen (card 84)

In the game (`c84`): “Play this immediately any artefact card is played. The artefact card is discarded without the artefact being played.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C84-1 | An artefact as it is played is discarded, and doesn't come into play. | C84-1a |
| C84-2 | Nobody gets glory for it. | C84-1a |

### Blowback (card 28)

In the game (`c28`): “Play any time an event card is played. You control the play of that event (e.g. who the target is etc.) provided a target is available.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C28-1 | Its player turns the event on another target it could have been played on. | C28-1a |
| C28-2 | The first target isn't touched. | C28-1a |
| C28-3 | A target it couldn't have been played on is refused. | C28-1a |
| C28-4 | It can't be played when there is no other target. | C28-4a |

### Intervention (card 138)

In the game (`c138`): “Play whenever an event requires any player to pick a card from the deck. You may instead substitute a card, either from your hand or this one whichever you prefer.”

| Id | What must be true | Cases |
| --- | --- | --- |
| C138-1 | Its player puts a card of their own in place of the one the event picks. | C138-1a |
| C138-2 | Or this card itself, a 5. | C138-2a |
| C138-3 | The card used is discarded. | C138-1a, C138-2a |
| C138-4 | It can't be played on an event that picks no card. | C138-4a |
