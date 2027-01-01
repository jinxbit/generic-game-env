# What religions and governments do

Every effect of the seven religions and four governments, with the artefact effects (option 16) in force, and the test cases that show it. The other artefacts have [a list of their own](../artefacts/EFFECTS.md); so do the red ones about faith (Heresy, Religious strife, the Defender of the faith and its holy war).

The effects are written from the rulebook (7 Ages CE living rules, 13 May 2026: "Playing artefact cards", "Adopting" and "Discarding a religion or government" and option 16) and from Lior’s rulings, never from the program, so that a case can catch the program doing something else. Where a ruling settles what the rulebook leaves open, the effect names it. How the list, the cases and the checks hang together is in [../README.md](../README.md). The glory religions pay at Harvest belongs to the list of the Harvest.

"In the game" is what the game itself tells the players about the religion or government. The tests fail when that text changes: look at the effects and cases below it again, then copy the new text here. The Cases column fills itself in.

## Gaining a religion or government

| Id | What must be true | Cases |
| --- | --- | --- |
| FTH-1 | A religion or government played on an empire puts its marker on the empire’s card and gains it 1 glory. | FTH-1a |
| FTH-2 | It gains 1 more if no other empire has that religion or government now, whoever had it before. | FTH-2a |
| FTH-3 | An Artist in Range gains nothing, as the marker doesn’t go on the map. | FTH-1a |
| FTH-4 | Only one religion may be played in each Civilise, also by an empire with room for two. | FTH-4a |
| FTH-5 | A religion can’t be played on an empire that already has one. | FTH-6a |
| FTH-6 | An empire whose card has two religious glory categories may have two religions, but not three. | FTH-6a |
| FTH-7 | With Deus Vult! (option 12) any empire may have two religions, but not three. | FTH-7a |
| FTH-8 | An empire with a Religious leader may start a religion as if it played its card, with the same glory. | FTH-8a |
| FTH-9 | A Religious leader can’t start a religion whose card couldn’t have been played on the empire. | FTH-8a |
| FTH-10 | Without a Religious leader an empire can’t start one. | FTH-10a |
| FTH-11 | The religion a leader starts is the Civilise’s one religion. | FTH-11a |
| FTH-12 | A government can’t be played on an empire that already has one. | FTH-12a |
| FTH-13 | A religion and a government may both be played in one Civilise. | FTH-13a |
| FTH-14 | Religions and governments don’t run out: their markers may be swapped at any time (Lior, 24 Dec 2026). | FTH-14a |
| FTH-15 | A religion or government counts as an artefact of its empire at Harvest. | FTH-15a |

## Adopting

| Id | What must be true | Cases |
| --- | --- | --- |
| ADO-1 | An empire may adopt a religion or government that an empire within its Range has, for 1 glory. | ADO-1a, ADO-1b |
| ADO-2 | It can’t adopt one from an empire out of its Range. | ADO-1a |
| ADO-3 | It can’t adopt while any of its areas is in disorder. | ADO-3a |
| ADO-4 | It may adopt only one religion or government in each Civilise. | ADO-1a |
| ADO-5 | It can’t adopt a religion after playing one in the same Civilise. | ADO-5a |
| ADO-6 | It may still adopt a government after playing a religion. | ADO-5a |
| ADO-7 | Where the empire is doesn’t matter for adopting: no Range of Mecca for Islam, no Chinese land for Confucianism. | ADO-7a, ADO-7b, ADO-7c |
| ADO-8 | The ages and the artefacts it needs first still count. | ADO-8a, ADO-8b |
| ADO-9 | An empire with no room for another religion or government can’t adopt one. | ADO-9a |
| ADO-10 | After adopting, an empire with two religions may put them in the order it likes. | ADO-10a |
| ADO-11 | Only its dominant religion, the first on its card, has its powers and penalties. | ADO-11a, ADO-11b |

## Discarding

| Id | What must be true | Cases |
| --- | --- | --- |
| DIS-1 | An empire may discard one religion or government in each Civilise, not both. | DIS-1a |
| DIS-2 | Playing the artefact’s own card with it, there is no ill effect; that card is discarded. | DIS-2a |
| DIS-3 | Without the card, each land area with a city but no leader falls into disorder. | DIS-1a, DIS-1b |
| DIS-4 | So does each land area with a leader but no city. | DIS-1a, DIS-1b |
| DIS-5 | An area with both, or with neither, stays calm. | DIS-1a, DIS-1b |
| DIS-6 | With Deus Vult! a religion discarded without its card disorders, instead, each area with its temple and no Religious leader. | DIS-6a |
| DIS-7 | So one without a temple to it is given up in peace, also straight after adopting it: the glory for adopting stays, and the history tells of no unrest. | DIS-7a |

## Governments

### Autocracy

In the game (`autocracy`): “Pays no upkeep for its units, and its infantry and cavalry cost 1 less to build. Its income is halved, and a trade it starts gains 1 level less.”

| Id | What must be true | Cases |
| --- | --- | --- |
| AUT-1 | It can only be played on an empire in age 2 to 7. | AUT-1a |
| AUT-2 | Infantry and cavalry cost the empire 1 less to build. | AUT-2a |
| AUT-3 | Other units cost as much as ever. | AUT-2a |
| AUT-4 | A unit never costs less than 1. | AUT-4a |
| AUT-5 | The empire pays no maintenance. | AUT-5a, AUT-5b |
| AUT-6 | Its income in a Production is halved. | AUT-5a, AUT-5b |
| AUT-7 | That comes on top of the other reasons to halve it, such as having no capital. | AUT-7a |
| AUT-8 | A trade it starts and wins gains 1 level less. | AUT-8a |
| AUT-9 | A trade someone else starts gains it as many levels as ever. | AUT-9a |
| AUT-10 | Universal suffrage doesn’t work for it. | AUT-10a, AUT-10b |

### Democracy

In the game (`democracy`): “+1 leader. −1 glory for taking an area from an empire that didn’t attack it first. Units cost half after it loses an area. Two Democracies trading each get 1 money per card traded.”

| Id | What must be true | Cases |
| --- | --- | --- |
| DCY-1 | It can only be played on an empire in age 2 to 7. | DCY-1a |
| DCY-2 | The empire’s Leader number is 1 higher. | DCY-2a, DCY-2b |
| DCY-3 | When two Democracies trade, each gets 1 money for each card the two of them traded. | DCY-3a, DCY-3b |
| DCY-4 | A Democracy trading with any other empire gets nothing extra. | DCY-4a |
| DCY-5 | Its units cost half in total in a Production if it lost an area to another player’s empire in this turn or the one before. | DCY-5a, DCY-5b, DCY-5c |
| DCY-6 | After that they cost as much as ever. | DCY-6a |
| DCY-7 | Losing an area to an empire of the same player doesn’t count. | DCY-7a |
| DCY-8 | It loses 1 glory for each land area it takes from another empire. | DCY-8a |
| DCY-9 | Not if it defended itself against that empire in this turn or the one before. | DCY-9a |
| DCY-10 | Not for an area no empire holds. | DCY-10a |

### Capitalism

In the game (`capitalism`): “Only on an empire with Industrial Revolution · A city it urbanises grows two steps. +1 glory for each trade it wins; a trade it loses pays it the other side’s lowest card again.”

| Id | What must be true | Cases |
| --- | --- | --- |
| CAP-1 | It can only be played on an empire in age 5 to 7. | CAP-1a |
| CAP-2 | It can only be played on an empire with Industrial Revolution. | CAP-1a |
| CAP-3 | The empire gains 1 glory for each trade it wins, whoever started it. | CAP-3a, CAP-3b |
| CAP-4 | A trade it doesn’t win pays it the lowest card of its partner twice. | CAP-4a, CAP-4b |
| CAP-5 | So does one with the deck. | CAP-5a |
| CAP-6 | So does a tie. | CAP-6a |
| CAP-7 | A trade it wins pays it no money, as ever. | CAP-3a |
| CAP-8 | A new city it urbanises has a value of 3, and one of 1 grows to 5. | CAP-8a |
| CAP-9 | Never past the largest city its age allows. | CAP-9a |

### Socialism

In the game (`socialism`): “Only on an empire with Industrial Revolution · Its cities without a leader are disordered as it arrives. +1 money for each unit it loses. Religious powers and penalties don’t touch it, its own faith’s included. Before an action, each Populist may end the disorder in their area.”

| Id | What must be true | Cases |
| --- | --- | --- |
| SLM-1 | It can only be played on an empire in age 5 to 7. | SLM-1a |
| SLM-2 | It can only be played on an empire with Industrial Revolution. | SLM-1a |
| SLM-3 | As it arrives, every area of the empire with a city and no leader falls into disorder. | SLM-1a |
| SLM-4 | The empire gains 1 money each time one of its units is removed from the map, such as one lost in battle. | SLM-4a |
| SLM-5 | Also for a unit it disbands rather than pay for; that money may pay for another. | SLM-5a |
| SLM-6 | Before each of its actions, each Populist of the empire may end the disorder in their area, for nothing. | SLM-6a |
| SLM-7 | In a Manoeuvre they may do so at the end of movement too. | SLM-7a |
| SLM-8 | A disordered area without a Populist isn’t helped. | SLM-6a |
| SLM-9 | The empire gains 1 glory when another empire within its Range gains Socialism. | SLM-9a |
| SLM-10 | And when one discards another government. | SLM-10a, SLM-10b |
| SLM-11 | Not for an empire out of its Range. | SLM-9a, SLM-10a |
| SLM-12 | The powers of other empires’ religions don’t touch it. | SLM-12a, SLM-12b |
| SLM-13 | Its own religion has no powers or penalties, not even as it arrives. | SLM-13a, SLM-13b, SLM-13c, SLM-13d |
| SLM-14 | A heresy asks nothing of it, nor does it count in the vote. | SLM-14a |
| SLM-15 | A holy war does nothing for it: no stronger units, and no glory lost for sitting it out. | SLM-15a, SLM-15b, SLM-15c |

## Religions

### Buddhism

In the game (`buddhism`): “Only on an empire within Range of India · Before an action, may end the disorder in one of its areas. May disorder a land area within its Range of an empire that took an area from it in a Manoeuvre (not a Hindu one).”

| Id | What must be true | Cases |
| --- | --- | --- |
| BUD-1 | It can only be played on an empire in age 2 to 7. | BUD-1a |
| BUD-2 | It can only be played on an empire within Range of India. | BUD-1a |
| BUD-3 | Before each of its actions the empire may end the disorder in one of its areas. | BUD-3a |
| BUD-4 | When an empire has taken land from it in a Manoeuvre, at the end of that action it may disorder one of that empire’s areas. | BUD-4a |
| BUD-5 | One area only, however many it lost. | BUD-4a |
| BUD-6 | The area must be within the Buddhists’ Range. | BUD-4a |
| BUD-7 | It may leave them in peace. | BUD-7a |

### Christianity

In the game (`christianity`): “Only on an empire in Range of Palestine · Gaining it, in any way, puts the empire’s capital into disorder. Before an action, may move units into an adjacent neutral area to convert it, or put an adjacent area of a non-Christian empire into disorder. Losing a fertile area puts its capital into disorder, or else a city or another area of its owner’s choice.”

| Id | What must be true | Cases |
| --- | --- | --- |
| CHR-1 | It can only be played on an empire in age 2 to 7. | CHR-1a |
| CHR-2 | It can only be played on an empire within Range of Palestine. | CHR-1a |
| CHR-3 | Gaining it puts the empire’s capital into disorder, when its card is played. | CHR-1a |
| CHR-4 | Also when it is adopted (Lior, 25 Dec 2026). | CHR-4a |
| CHR-5 | Also when a Religious leader starts it (Lior, 25 Dec 2026). | CHR-5a |
| CHR-6 | Before each of its actions the empire may convert an adjacent neutral land area, by moving one unit into it. | CHR-6a |
| CHR-7 | It can’t vacate an area to do so. | CHR-6a |
| CHR-8 | Or it may disorder an adjacent land area of an empire that isn’t Christian. | CHR-8a |
| CHR-9 | Not one of a Christian empire, nor one that isn’t adjacent. | CHR-8a |
| CHR-10 | It may do only one of the two. | CHR-6a, CHR-8a |
| CHR-11 | With Neutral Kingdoms (option 10), an area with kingdom units is converted if the card picked is at least their number. Its units are then removed. | CHR-11a |
| CHR-12 | If the card is lower nothing happens. | CHR-12a |
| CHR-13 | Losing a fertile area in a Manoeuvre puts the empire’s capital into disorder. | CHR-13a |
| CHR-14 | If the capital is already in disorder, or there is none, another area with a city, of its player’s choice. | CHR-14a |
| CHR-15 | If there is none, any other area. | CHR-15a |
| CHR-16 | Each fertile area lost costs one disorder (Lior, 25 Dec 2026). | CHR-16a |
| CHR-17 | Losing any other land costs nothing. | CHR-17a |

### Confucianism

In the game (`confucianism`): “Only on an empire controlling a Chinese or S.E. Asian land area · Disorder is avoided when the card picked is at least its age. An empire that takes one of its areas adopts Confucianism or has the area disordered. Trade number −1.”

| Id | What must be true | Cases |
| --- | --- | --- |
| CFU-1 | It can only be played on an empire in age 2 to 7. | CFU-1a |
| CFU-2 | It can only be played on an empire that holds a Chinese or South East Asian land area. | CFU-1a |
| CFU-3 | Each time one of its areas would fall into disorder a card is picked: at the empire’s age or higher, it doesn’t. | CFU-3a |
| CFU-4 | A lower card and it does. | CFU-4a |
| CFU-5 | An empire that takes land from it may adopt Confucianism at once. | CFU-5a |
| CFU-6 | If it doesn’t, the area falls into disorder. | CFU-6a |
| CFU-7 | An empire that is Confucian already has the area disordered. | CFU-7a |
| CFU-8 | An empire with another religion gives it up for Confucianism, with the unrest of any discard (Lior, 26 Dec 2026). | CFU-8a |
| CFU-9 | Playing the old religion’s card avoids that unrest (Lior, 26 Dec 2026). | CFU-9a |
| CFU-10 | The empire’s Trade number is 1 lower. | CFU-10a |

### Hinduism

In the game (`hinduism`): “Only on an empire controlling an Indian land area · The adverse powers of other religions don’t touch it. At Harvest: +1 glory if it scored 1 or less, −1 if 7 or more.”

| Id | What must be true | Cases |
| --- | --- | --- |
| HIN-1 | It can be played on an empire in any age. | HIN-1a, HIN-1b |
| HIN-2 | It can only be played on an empire that holds an Indian land area. | HIN-1a |
| HIN-3 | Christians can’t disorder its areas. | HIN-3a |
| HIN-4 | Buddhists can’t disorder its areas. | HIN-4a |
| HIN-5 | Land it takes from Confucians stays calm. | HIN-5a |
| HIN-6 | If it scores 1 glory or less at Harvest, it gains 1 more. | HIN-6a |
| HIN-7 | If it scores 7 or more, it loses 1. | HIN-7a |
| HIN-8 | From 2 to 6 nothing changes. | HIN-8a |

### Islam

In the game (`islam`): “Only on an empire within Range of Mecca · Gives an elite marker as it arrives. +1 glory for each area it takes from a non-Muslim empire, −1 from a Muslim one.”

| Id | What must be true | Cases |
| --- | --- | --- |
| ISL-1 | It can only be played on an empire in age 3 to 7. | ISL-1a |
| ISL-2 | It can only be played on an empire within Range of Mecca. | ISL-1a |
| ISL-3 | It gives the empire an elite marker as it arrives, also when adopted. | ISL-1a, ISL-3a |
| ISL-4 | Not if the empire already has 3, the most an empire can have. | ISL-4a |
| ISL-5 | The empire gains 1 glory for each land area it takes from an empire that isn’t Muslim. | ISL-5a |
| ISL-6 | It loses 1 for each it takes from one that is. | ISL-6a |
| ISL-7 | It gains and loses nothing for neutral land. | ISL-7a |

### Judaism

In the game (`judaism`): “Only on an empire within Range of Palestine · +1 Range, and its Religious leaders count as Philosophers.”

| Id | What must be true | Cases |
| --- | --- | --- |
| JUD-1 | It can be played on an empire in any age. | JUD-1a, JUD-1b |
| JUD-2 | It can only be played on an empire within Range of Palestine. | JUD-1a |
| JUD-3 | The empire’s Range is 1 more. | JUD-3a, JUD-3b |
| JUD-4 | Each of its Religious leaders is worth a Philosopher in Destiny: 1 card more. | JUD-4a, JUD-4b |
| JUD-5 | And at Harvest: it wins ties. | JUD-5a, JUD-5b |
| JUD-6 | A leader who is both counts as one Philosopher. | JUD-6a |

### Pantheism

In the game (`pantheism`): “An area with one of its leaders in it never falls into disorder.”

| Id | What must be true | Cases |
| --- | --- | --- |
| PTH-1 | It can be played on any empire, in any age. | PTH-1a, PTH-1b |
| PTH-2 | An area with a leader of the empire never falls into disorder. | PTH-2a |
| PTH-3 | Not by an event card either. | PTH-3a |
| PTH-4 | An area without a leader does. | PTH-4a |
