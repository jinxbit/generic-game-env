# What happens in battle

Every rule of resolving conflict, from the last move to what the battle leaves behind, and the test cases that show it: what each unit counts, the land, rivers, crossing arrows, landings, forts and cities, conflict disorder, retreats, leaders, Nukes, and the options Pursuit (6), Neutral kingdoms (10), Quick conflict resolution (13) and Marines (14).

The effects are written from the rulebook (7 Ages CE living rules, 13 May 2026: "Resolving conflict with other empires" and the options), from the Terrain Effects Chart and the cost chart printed on the map, and from Lior's rulings, never from the program, so that a case can catch the program doing something else. Where the rules can be read more than one way, the effect says which reading it is (AMBIG numbers are in [the rules notes](../../RULES.md)).

What is not here: cards played in a battle are with the event cards, what one empire's special does is with the empires, artefacts that count in a battle are in [the artefacts' list](../artefacts/EFFECTS.md), and the battles of a new empire's set-up are with starting an empire.

"In the game" is what the counters and the charts say in the game's own data: the front and support of the three shades of counters, and the defence of each kind of land. The tests fail when that changes: look at the effects and cases below it again, then copy the new text here. The Cases column fills itself in.

## The units

"Front+support". An empire's counters are dark, striped or light; its colour says which.

### Spear

In the game (`spear`): “front+support dark 2+2, striped 2+3, light 1+2”

| Id | What must be true | Cases |
| --- | --- | --- |
| CNT-1 | A dark one counts 2+2, a striped one 2+3 and a light one 1+2. | CNT-1a |

### Rifle

In the game (`rifle`): “front+support dark 6+3, striped 6+4, light 5+3”

| Id | What must be true | Cases |
| --- | --- | --- |
| CNT-2 | A dark one counts 6+3, a striped one 6+4 and a light one 5+3. | CNT-2a |

### Sword

In the game (`sword`): “front+support dark 4+1, striped 4+2, light 3+1”

| Id | What must be true | Cases |
| --- | --- | --- |
| CNT-3 | A dark one counts 4+1, a striped one 4+2 and a light one 3+1. | CNT-3a |

### Motorised infantry

In the game (`motorised`): “front+support dark 7+4, striped 7+5, light 6+4”

| Id | What must be true | Cases |
| --- | --- | --- |
| CNT-4 | A dark one counts 7+4, a striped one 7+5 and a light one 6+4. | CNT-4a |

### Archer

In the game (`archer`): “front+support dark 0+4, striped 1+4, light 0+3”

| Id | What must be true | Cases |
| --- | --- | --- |
| CNT-5 | A dark one counts 0+4, a striped one 1+4 and a light one 0+3. | CNT-5a |

### Cannon

In the game (`cannon`): “front+support dark 2+6, striped 3+6, light 2+5 · siege”

| Id | What must be true | Cases |
| --- | --- | --- |
| CNT-6 | A dark one counts 2+6, a striped one 3+6 and a light one 2+5. | CNT-6a |

### Catapult

In the game (`catapult`): “front+support dark 1+5, striped 2+5, light 1+4 · siege”

| Id | What must be true | Cases |
| --- | --- | --- |
| CNT-7 | A dark one counts 1+5, a striped one 2+5 and a light one 1+4. | CNT-7a |

### Artillery

In the game (`artillery`): “front+support dark 3+8, striped 4+8, light 3+7 · siege”

| Id | What must be true | Cases |
| --- | --- | --- |
| CNT-8 | A dark one counts 3+8, a striped one 4+8 and a light one 3+7. | CNT-8a |

### Chariot

In the game (`chariot`): “front+support dark 3+1, striped 3+2, light 2+1”

| Id | What must be true | Cases |
| --- | --- | --- |
| CNT-9 | A dark one counts 3+1, a striped one 3+2 and a light one 2+1. | CNT-9a |

### Knight

In the game (`knight`): “front+support dark 6+4, striped 6+5, light 5+4”

| Id | What must be true | Cases |
| --- | --- | --- |
| CNT-10 | A dark one counts 6+4, a striped one 6+5 and a light one 5+4. | CNT-10a |

### Light horse

In the game (`ltHorse`): “front+support dark 4+2, striped 4+3, light 3+2”

| Id | What must be true | Cases |
| --- | --- | --- |
| CNT-11 | A dark one counts 4+2, a striped one 4+3 and a light one 3+2. | CNT-11a |

### Tank

In the game (`tank`): “front+support dark 8+5, striped 8+6, light 7+5”

| Id | What must be true | Cases |
| --- | --- | --- |
| CNT-12 | A dark one counts 8+5, a striped one 8+6 and a light one 7+5. | CNT-12a |

### Horse archer

In the game (`hsArcher`): “front+support dark 2+5, striped 3+5, light 2+4”

| Id | What must be true | Cases |
| --- | --- | --- |
| CNT-13 | A dark one counts 2+5, a striped one 3+5 and a light one 2+4. | CNT-13a |

### Horse artillery

In the game (`horseArtillery`): “front+support dark 4+7, striped 5+7, light 4+6”

| Id | What must be true | Cases |
| --- | --- | --- |
| CNT-14 | A dark one counts 4+7, a striped one 5+7 and a light one 4+6. | CNT-14a |

### Galley

In the game (`galley`): “front+support dark 3+1, striped 3+2, light 2+1”

| Id | What must be true | Cases |
| --- | --- | --- |
| CNT-15 | A dark one counts 3+1, a striped one 3+2 and a light one 2+1. | CNT-15a |

### Cruiser

In the game (`cruiser`): “front+support dark 7+5, striped 7+6, light 6+5”

| Id | What must be true | Cases |
| --- | --- | --- |
| CNT-16 | A dark one counts 7+5, a striped one 7+6 and a light one 6+5. | CNT-16a |

### Ship-of-the-line

In the game (`shipOfTheLine`): “front+support dark 5+2, striped 5+3, light 4+2”

| Id | What must be true | Cases |
| --- | --- | --- |
| CNT-17 | A dark one counts 5+2, a striped one 5+3 and a light one 4+2. | CNT-17a |

### Battleship

In the game (`battleship`): “front+support dark 9+6, striped 9+7, light 8+6 · siege”

| Id | What must be true | Cases |
| --- | --- | --- |
| CNT-18 | A dark one counts 9+6, a striped one 9+7 and a light one 8+6. | CNT-18a |

### Fighter

In the game (`fighter`): “front+support dark 9+5, striped 9+6, light 8+5”

| Id | What must be true | Cases |
| --- | --- | --- |
| CNT-19 | A dark one counts 9+5, a striped one 9+6 and a light one 8+5. | CNT-19a |

### Bomber

In the game (`bomber`): “front+support dark 6+9, striped 7+9, light 6+8 · siege”

| Id | What must be true | Cases |
| --- | --- | --- |
| CNT-20 | A dark one counts 6+9, a striped one 7+9 and a light one 6+8. | CNT-20a |

### Elephant

In the game (`elephant`): “front+support 3+2”

| Id | What must be true | Cases |
| --- | --- | --- |
| CNT-21 | It counts 3+2 in every empire's army: these counters are shared. | CNT-21a |

### Nuke

In the game (`nuke`): “front+support 0+0”

| Id | What must be true | Cases |
| --- | --- | --- |
| NUK-1 | A Nuke committed, with no Star Wars committed against it in that round, destroys every unit of both sides in the area, committed or not. | NUK-1a, NUK-4b |
| NUK-2 | The empire that controlled the area then goes back 1 Progress level. | NUK-1a |
| NUK-3 | Each Nuke committed costs its player 7 glory, whether it goes off or is shot down (AMBIG-63). | NUK-1a, NUK-3a, NUK-3b, NUK-4a |
| NUK-4 | Star Wars committed in the same round destroy it before the totals: it is a lost unit, and the round is fought without it. Star Wars held back do nothing. | NUK-4a, NUK-4b |
| NUK-5 | An empire whose only uncommitted unit is a Nuke may destroy it before the round. It gains a conflict disorder marker, its other units are free again, and no glory is lost. | NUK-5a |
| NUK-6 | Units of a third empire in the area aren't touched (AMBIG-63). | NUK-6a |

### Star Wars

In the game (`starwars`): “front+support 9+9”

| Id | What must be true | Cases |
| --- | --- | --- |
| CNT-23 | It counts 9+9 in every empire's army: these counters are shared. | CNT-23a |

## Which battles there are

| Id | What must be true | Cases |
| --- | --- | --- |
| BAT-1 | No battle is fought until all the empire's units have finished moving. | BAT-1a |
| BAT-2 | Then there is one in each area that has its units and another empire's. | BAT-1a |
| BAT-3 | The empire that acts picks the order. | BAT-1a |
| BAT-4 | When both empires are the same player's, another player commands the defender: the next one to the left. | BAT-4a |
| BAT-5 | With two other empires in the area, it fights the one that holds it first (AMBIG-63). | BAT-5a |
| BAT-6 | Then the other, with every unit it has left free to commit. | BAT-5a |

## Picking and committing

| Id | What must be true | Cases |
| --- | --- | --- |
| CMT-1 | Each side picks a card from the deck; only its own player sees it. | CMT-1a |
| CMT-2 | Each side commits at least one unit. | CMT-1a |
| CMT-3 | Only units that weren't committed in an earlier round. | CMT-1a |
| CMT-4 | What one side commits is secret until the other has committed too. | CMT-1a |
| CMT-5 | Half the committed units, rounded up, fight in front, the others in support. | CMT-5a |
| CMT-6 | Their owner says which. | CMT-5a |
| CMT-7 | A side with one uncommitted unit and no other choice commits it by itself (Lior, 21 Dec 2026). | CMT-7a |
| CMT-8 | After the round the units that survived are set aside and both cards are discarded. | CMT-1a |

## The conflict total

| Id | What must be true | Cases |
| --- | --- | --- |
| TOT-1 | A side's total is its card, the front values of its units in front and the support values of the others. | CMT-1a |
| TOT-2 | +1 for each elite marker of its empire. | TOT-2a |
| TOT-3 | +1 for each age its empire is ahead of the other's, for the attacker and the defender alike. | TOT-3a, TOT-3b |
| TOT-4 | An empire that is behind loses nothing for it. | TOT-3a |
| TOT-5 | The attacker gets none of the defender's bonuses. | CMT-1a |
| TOT-6 | A side that commits only infantry and missiles against only cavalry and aircraft has its front halved. Its support isn't. | TOT-6a, TOT-10b |
| TOT-7 | The fronts are added up before they are halved, and a half is rounded up (AMBIG-61). | TOT-7a, TOT-7b |
| TOT-8 | Nothing is halved when the side commits any other unit of its own. | TOT-8a |
| TOT-9 | Nor when the enemy commits any unit that is neither cavalry nor aircraft. | TOT-9a |
| TOT-10 | Elephants are cavalry here, and Star Wars aircraft: the cost chart on the map lists them so (AMBIG-63). | TOT-10a, TOT-10b |
| TOT-11 | When the enemy commits an Elephant, a side's Chariots, Light horse and Horse archers have a front of 0. Their support stays. | TOT-11a |
| TOT-12 | Knights, Horse artillery and Tanks keep theirs. | TOT-12a |
| TOT-13 | An Elephant that isn't committed has no such effect. | TOT-13a |

## Winning and losing a round

| Id | What must be true | Cases |
| --- | --- | --- |
| OUT-1 | The side with the lower total loses every unit it committed. | CMT-1a |
| OUT-2 | The other side loses nothing. | CMT-1a |
| OUT-3 | In a tie both lose what they committed. | OUT-3a |
| OUT-4 | The battle goes on in further rounds until one side has no units left in the area. | CMT-1a |
| OUT-5 | When an Elephant is lost, all other units of its side retreat at once. | OUT-5a |
| OUT-6 | When both sides lose one in a tie, both retreat, nobody pursues, and the area is left vacant (AMBIG-63). | OUT-6a |

## Conflict disorder

| Id | What must be true | Cases |
| --- | --- | --- |
| DSO-1 | A side that has committed all its units gets a conflict disorder marker, and all its units may be committed again. | DSO-1a |
| DSO-2 | Each side can have markers. | DSO-1a, RET-4a |
| DSO-3 | The other side adds, for the marker, the best front and the best support among the units it commits in that round. | DSO-3a |
| DSO-4 | The two may be of two different units; units held back don't count. | DSO-3a |
| DSO-5 | The values are those after the land's −1. | DSO-5a |
| DSO-6 | A front that is halved is halved here too (Lior, 23 Dec 2026, AMBIG-39). | DSO-6a |
| DSO-7 | One unit alone gives both its values. | DSO-1a |
| DSO-8 | The markers go when the battle ends: the next one starts without. | BAT-5a |
| DSO-9 | Two markers add twice as much. There is no limit. | DSO-9a |

## What the defender adds

### Fertile land

In the game (`fertile`): “defence +0”

| Id | What must be true | Cases |
| --- | --- | --- |
| DFN-2 | The defender adds nothing. | DFN-2a |

### Forest

In the game (`forest`): “defence +1”

| Id | What must be true | Cases |
| --- | --- | --- |
| DFN-3 | The defender adds 1. | DFN-3a, DFN-3b |
| DFN-9 | It counts by the defender's age, not the attacker's: a forest is fertile land to a defender of age 6 or 7. | DFN-3b, DFN-3c |

### Jungle

In the game (`jungle`): “defence +2”

| Id | What must be true | Cases |
| --- | --- | --- |
| DFN-4 | The defender adds 2. | DFN-4a |

### Mountain

In the game (`mountain`): “defence +3”

| Id | What must be true | Cases |
| --- | --- | --- |
| DFN-5 | The defender adds 3. | DFN-5a |

### Steppe

In the game (`steppe`): “defence +0”

| Id | What must be true | Cases |
| --- | --- | --- |
| DFN-6 | The defender adds nothing. | DFN-6a |

### Tundra

In the game (`tundra`): “defence +1”

| Id | What must be true | Cases |
| --- | --- | --- |
| DFN-7 | The defender adds 1. | DFN-7a |

### Desert

In the game (`desert`): “defence +0”

| Id | What must be true | Cases |
| --- | --- | --- |
| DFN-8 | The defender adds nothing. | DFN-8a |

### Rivers, crossings and landings

| Id | What must be true | Cases |
| --- | --- | --- |
| DFN-10 | +1 if any of the attacker's units entered the area directly over a river, committed or not. | DFN-10a, DFN-10b |
| DFN-11 | +1 likewise for a crossing arrow, and +2 in all if some came over a river and some over an arrow (Terrain Effects Chart, note 6). | DFN-11a, DFN-11b |
| DFN-12 | A river crossed earlier on the way counts nothing. | DFN-12a |
| DFN-13 | Without option 16 the Kiel, Panama and Suez canals are rivers while any empire is in ages 5 to 7 (note 7), and not before. With option 16 only a Great Canal is ([its own effects](../artefacts/EFFECTS.md)). | DFN-13a, DFN-13b |
| DFN-17 | +2 if any unit entered the area straight from the sea, whether it was carried, a ship or an aircraft (AMBIG-63). | DFN-17a, DFN-17b, DFN-17c |

### Forts and cities

| Id | What must be true | Cases |
| --- | --- | --- |
| DFN-14 | +2 for a fort. | DFN-14a |
| DFN-16 | + the value of the city. | DFN-14a |
| DFN-15 | The city counts nothing in a round in which the attacker commits an Artillery, Battleship, Bomber, Cannon or Catapult. One held back, or the defender's own, changes nothing. | DFN-15a, DFN-15b, DFN-15c, DFN-15d, DFN-15e, DFN-15f |

### All together

| Id | What must be true | Cases |
| --- | --- | --- |
| DFN-1 | The attacker gets none of these. | CMT-1a, DFN-3a, DFN-4a, DFN-5a, DFN-7a, DFN-10a, DFN-19a |
| DFN-19 | They all add up. | DFN-19a |
| DFN-20 | They count in every round of the battle. | DFN-10a |

## Fast units on rough land

| Id | What must be true | Cases |
| --- | --- | --- |
| ROU-1 | Cavalry, ships and aircraft have 1 less front and 1 less support in forest, jungle and mountains (Terrain Effects Chart, note 2). | ROU-1a, ROU-1b, ROU-1c, ROU-7a |
| ROU-2 | So do Elephants and Star Wars, as cavalry and aircraft (AMBIG-63). | ROU-2a, ROU-2b |
| ROU-3 | Infantry and missiles don't. | ROU-1a |
| ROU-4 | Tundra isn't rough. | ROU-4a |
| ROU-5 | A forest isn't either to an empire of age 6 or 7, for its own units. | ROU-5a |
| ROU-6 | It is the same for both sides. | ROU-6a |

## Battles at sea

| Id | What must be true | Cases |
| --- | --- | --- |
| SEA-1 | Ships fight at sea by the same rounds. | SEA-1a |
| SEA-2 | The defender has no bonus from the sea. | SEA-1a |
| SEA-3 | The sea is not disordered, though both sides lost ships. | SEA-1a |

## Retreat

| Id | What must be true | Cases |
| --- | --- | --- |
| RET-1 | At the start of a round, before the cards, a side may retreat if the other has a conflict disorder marker. It doesn't have to. | RET-1a, RET-1b |
| RET-2 | Its own marker is not enough. | RET-1a |
| RET-3 | With a Tactician in the area, a marker on either side is enough. | RET-3a |
| RET-4 | If both may, the empire that acts decides first. | RET-4a |
| RET-5 | The units go to an adjacent area their empire controls, and nobody is lost. | RET-1a |
| RET-6 | They may go to different areas. | RET-6a |
| RET-7 | Not to an area where another empire has units. | RET-7a |
| RET-8 | Units that have nowhere to go are lost, and leaders left without any. | RET-7a |
| RET-9 | Only where they could go in a movement, without naval transport: ships to the sea and coasts, land units over land. | RET-9a |
| RET-10 | Not over a crossing arrow that the enemy's ships block (AMBIG-63). | RET-10a, RET-10b |
| RET-11 | Not into an ocean without Rutters, with option 16 (AMBIG-63). | RET-11a, RET-11b |
| RET-12 | The leaders go with them. | RET-1a, RET-9a |

## Leaders in battle

| Id | What must be true | Cases |
| --- | --- | --- |
| LED-1 | A player with a Tactician in the area may discard the card picked and pick another, once a round, the empire that acts first. | LED-1a |
| LED-2 | The second card must be used. | LED-1a |
| LED-3 | In a tie, a side that committed its Tactician loses nothing. One it only had there doesn't help. | LED-3a, LED-3b |
| LED-4 | A Tactician committed to a round that is lost is lost with the units. | LED-4a |
| LED-5 | One that isn't committed is not. | LED-3b, LED-5a |
| LED-6 | Only a Tactician can be committed. | LED-6a |
| LED-7 | After all the battles of a Manoeuvre, units stacked with a Strategist may move and fight once more. | LED-7a |
| LED-8 | Only they, and only once. | LED-7a |
| LED-9 | The Strategist may drop units off on its way. | LED-9a |

## The end of a battle

| Id | What must be true | Cases |
| --- | --- | --- |
| END-1 | An empire with elite markers that lost 2 or more units picks a card. If its value is lower than the number of units lost, it loses one marker. | END-1a, END-1b |
| END-2 | With one unit lost no card is picked. | END-1c |
| END-3 | If both sides lost units the area is in disorder. If only one did, it isn't. | END-3a, END-3b |
| END-4 | If both armies are destroyed the area is vacant: no fort and no disorder, but its city stays. | END-4a |
| END-5 | When the area changes hands its city goes down one level (7, 5, 3, 1); a city of 1 is gone. | END-5a, END-5b |
| END-6 | Not if the winner has a Builder there. | END-5a, END-5c |
| END-7 | The artefacts and the fort are gone. | END-5a |
| END-8 | A capital becomes an ordinary city, and goes down the same way. | END-8a |
| END-9 | Its empire loses all its money, and half of it, rounded up, goes to the winner. | END-8a |
| END-10 | If nobody is left there, both armies destroyed or both in retreat, the money is lost to nobody (AMBIG-63). | END-10a, END-10b |
| END-11 | An empire without a capital that loses a battle and a leader in it loses its money in the same way, attacker or defender. A leader left there without units is lost too, and counts (AMBIG-63). | END-11a, END-11b, END-11c, END-11d |
| END-12 | A barbarian empire that takes a city may destroy it instead. | END-12a, END-12b |
| END-13 | When the defender wins, its city and fort stay as they are. | END-13a |

## Option 6: Pursuit

| Id | What must be true | Cases |
| --- | --- | --- |
| PUR-1 | An empire that retreats loses units to the enemy units still in the area. | PUR-1a |
| PUR-2 | 2 for each aircraft. | PUR-1a |
| PUR-3 | 1 for each Tank. | PUR-1b |
| PUR-4 | 1 for every full 2 other cavalry units. | PUR-1c, PUR-1d |
| PUR-5 | Elephants pursue as cavalry, Star Wars as aircraft (AMBIG-63). | PUR-1d, PUR-1e |
| PUR-6 | Infantry, missiles and ships don't pursue. | PUR-2a |
| PUR-7 | Half as many in the mountains; a half is rounded up. | PUR-3a, PUR-3b |
| PUR-8 | One less in a forest, never less than none. | PUR-4a, PUR-4b |
| PUR-9 | A forest is fertile land when the empire that retreats is of age 6 or 7 (AMBIG-63). | PUR-4c |
| PUR-10 | A cavalry or aircraft unit lost satisfies 2. | PUR-5a |
| PUR-11 | A unit from a higher level than the pursuers' best satisfies 2, or 3 if it is cavalry or aircraft. | PUR-6a, PUR-6b |
| PUR-12 | Without the option nobody pursues. | PUR-7a |

## Option 10: Neutral kingdoms

Where kingdoms come from is with ending an empire and with Production.

| Id | What must be true | Cases |
| --- | --- | --- |
| KIN-1 | A kingdom's units defend their area like an empire's, with the values of its own (black) counters. | KIN-1a |
| KIN-2 | They are of the same age as the empire that acts. | KIN-1a, KIN-2a |
| KIN-3 | The player with the empire nearest to them commands them, never the one who acts; of two equally near, the next to the left. | KIN-1a, KIN-3a |
| KIN-4 | They can't retreat. | KIN-4a |
| KIN-5 | The empire that beats them takes the area. | KIN-5a |
| KIN-6 | Their cavalry and aircraft pursue an empire that retreats (AMBIG-63). | KIN-6a |

## Option 13: Quick conflict resolution

| Id | What must be true | Cases |
| --- | --- | --- |
| QUI-1 | There is one round only. The units that aren't committed are the reserves. | QUI-1a |
| QUI-2 | The totals are worked out as ever. | QUI-1a |
| QUI-3 | A side with at least three times the other's total loses nobody, and the other loses all its units there. | QUI-3a |
| QUI-4 | Otherwise the loser loses every unit it committed. | QUI-1a, QUI-2a |
| QUI-5 | The winner loses half the number committed by itself or by the loser, whichever is fewer; a half is rounded up. | QUI-1a |
| QUI-6 | The loser also loses half as many of its reserves as the winner has reserves, and the rest retreat. | QUI-1a, QUI-2a |
| QUI-7 | In a tie both lose what they committed, unless they committed a Tactician, and if the defender has units left the attacker retreats. | QUI-7a, QUI-7b, QUI-8a |
| QUI-8 | A Tactician committed by the loser is lost (AMBIG-63). | QUI-8b |
| QUI-9 | With option 6 only reserves pursue, and those losses are added to the ones from the reserves before any unit is taken. | QUI-9a, QUI-9b |

## Option 14: Marines

| Id | What must be true | Cases |
| --- | --- | --- |
| MRN-1 | Infantry and missiles may end their move on their ships in a sea area next to land their empire controls. Other land units may not. | MRN-1a |
| MRN-2 | Without such land they are lost when the action ends. | MRN-2a |
| MRN-3 | In a battle at sea they are committed with the ship that carries them, never without it, nor the ship without them. | MRN-3a |
| MRN-4 | Each has half its front and half its support there, a half rounded up. | MRN-3a |
