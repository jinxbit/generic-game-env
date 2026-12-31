# What the leaders do

What holds for every leader, what each of the ten types does, and who the named leaders of each card are, with the test cases that show it.

The effects are written from the rulebook (7 Ages CE living rules, 13 May 2026: “Leader Types”, “Promoting leaders”, “Leader movement”), the cards and Lior's rulings, never from the program. How the list, the cases and the checks hang together is in [../README.md](../README.md).

A leader's part in a battle (the Tactician's second card and safe tie, the Strategist's second round of battles) is in the list about combat, and what leaders do when an event is played in the one about event cards. Leaders who come with an empire's special (Il Papa and the Dalai Lama once in each age, the Romans' elite markers, Alaric at sea, assassinations) are in [../specials/EFFECTS.md](../specials/EFFECTS.md).

The types of the named leaders are the letters on their counters in the 7 Ages CE VASSAL module; the cards give only names and ages. “In the game” under a card is its Leader box: its Leader number, and `name~age` for each named leader. The Cases column fills itself in.

## All leaders

In the game (`leaders`)

| Id | What must be true | Cases |
| --- | --- | --- |
| LGE-1 | In its Civilise an empire may promote a leader if it has fewer than its Leader number. | LGE-1a |
| LGE-2 | Not when it has as many. | LGE-2a |
| LGE-3 | Only one in each Civilise. | LGE-1a, LGE-3a |
| LGE-4 | In the same Civilise it may first remove one of its leaders. | LGE-4a |
| LGE-5 | Only one. | LGE-4a |
| LGE-6 | A named leader can be promoted only while the empire is in the age its card gives. | LGE-6a |
| LGE-7 | Each named leader appears only once in a game. | LGE-7a |
| LGE-8 | Instead the empire may pick a leader from the cup, put it back if it doesn't want it, and pick again, as many times as its Leader number. | LGE-8a, LGE-8b |
| LGE-9 | A “no leader” must go back. | LGE-9a |
| LGE-10 | A new leader goes to any area the empire controls, and nowhere else. | LGE-8b, LGE-10a |
| LGE-11 | A named leader who is removed or dies is out of the game; an unnamed one goes back to the cup. | LGE-7a, LGE-11a |
| LGE-12 | When an empire enters another age, forwards or backwards, all its leaders are gone. | LGE-12a, LGE-12b |
| LGE-13 | A leader is gone at once when no unit of its empire is left in its area. | LGE-13a |
| LGE-14 | Leaders move only with a unit, all the way. | LGE-14a |
| LGE-15 | Not with a Nuke or Star Wars. | LGE-15a |
| LGE-16 | Two leaders of one type in one area bring what one does; in two areas each brings its own. | LGE-16a, LGE-16b, LGE-16c, LGE-16d, LGE-16e, LGE-16f, LGE-16g |
| LGE-17 | A leader of several types does what each of them does. | LGE-17a |
| LGE-18 | As it sets up, an empire may put one named leader of the age it starts in in a start area, for nothing. | LGE-18a |
| LGE-19 | Only one. | LGE-18a |

## Administrator

In the game (`administrator`)

| Id | What must be true | Cases |
| --- | --- | --- |
| LAD-1 | In the area of its Administrator an empire builds any number of units in a Production. | LAD-1a |
| LAD-2 | Elsewhere no more than its city's value there, or 1 where there is no city. | LAD-1a |
| LAD-3 | Units built in the Administrator's area cost 1 less, but for infantry. | LAD-1a |
| LAD-4 | In the capital infantry costs 1 less too, and never under 1. | LAD-4a, LAD-4b |
| LAD-5 | Elsewhere units cost what they always do. | LAD-1a |
| LAD-6 | An Administrator counts as 2 leaders for the number of Elephants, Nukes and Star Wars built in a Production. | LAD-6a |
| LAD-7 | Any other leader counts as 1. | LAD-7a |
| LAD-8 | A Wild card doesn't stop the Free progress of an empire with an Administrator. | LAD-8a |
| LAD-9 | It does stop that of any other. | LAD-9a |
| LAD-10 | An Administrator counts as 2 leaders when an event card counts them. | none: it is in the list about event cards |

## Artist

In the game (`artist`)

| Id | What must be true | Cases |
| --- | --- | --- |
| LAR-1 | A green artefact may go to the Artist's area though there is an artefact already. | LAR-1a |
| LAR-2 | When a green artefact is placed on the map, each Artist in Range brings his own player 1 glory. | LAR-2a |
| LAR-3 | Not when a blue one is. | LAR-3a |
| LAR-4 | At Harvest each green artefact in his area counts as 2. | LAR-4a |
| LAR-5 | A blue one there counts as 1. | LAR-4a |
| LAR-6 | Each Artist raises what the empire's card pays for the most artefacts by 1. | LAR-6a |
| LAR-7 | From nothing to 1, if the card doesn't pay for them. | LAR-7a |

## Builder

In the game (`builder`)

| Id | What must be true | Cases |
| --- | --- | --- |
| LBU-1 | In a Civilise the Builder may raise a fort in his area, for nothing. | LBU-1a |
| LBU-2 | Not where there is one. | LBU-2a |
| LBU-3 | Or he builds or improves a city there, besides those the empire builds itself. | LBU-3a |
| LBU-4 | One of the two in each Civilise. | LBU-1a |
| LBU-5 | Also in a Barbarian empire. | LBU-5a |
| LBU-6 | Not in an area in disorder. | LBU-6a |
| LBU-7 | Not on a city built or improved in the same action. | LBU-3a, LBU-7a, LBU-7b |
| LBU-8 | He improves a city as if the empire were an age further. | LBU-8a, LBU-8b |
| LBU-9 | A city his army liberates isn't reduced. | LBU-9a |
| LBU-10 | Nor is one in an empty area he enters. | LBU-10a, LBU-10b |
| LBU-11 | No event reduces a city in his area. | none: it is in the list about event cards |

## Explorer

In the game (`explorer`)

| Id | What must be true | Cases |
| --- | --- | --- |
| LEX-1 | Counted from the Explorer's area, the empire's Range is double. | LEX-1a |
| LEX-2 | Counted from its other areas it isn't. | LEX-1a |
| LEX-3 | Units that move with him have 1 movement point more. | LEX-3a |
| LEX-4 | Only if they are with him all the way. | LEX-4a |
| LEX-5 | A neutral area costs them 1 point, whatever its terrain. | LEX-3a |
| LEX-6 | Galleys with him aren't lost far from the empire's land; others are. | LEX-6a, LEX-6b |
| LEX-7 | They needn't leave a unit in the areas they go through. | LEX-7a |
| LEX-8 | They must in the area they start from. | LEX-7a |

## Philosopher

In the game (`philosopher`)

| Id | What must be true | Cases |
| --- | --- | --- |
| LPH-1 | In a Destiny the empire fills its hand to 1 card more for each Philosopher. | LPH-1a |
| LPH-2 | Then it throws away what is over its hand limit, as it likes. | LPH-1a |
| LPH-3 | At Harvest the empire with more Philosophers wins a tie. | LPH-3a |
| LPH-4 | With as many on both sides they decide nothing. | LPH-4a |

## Populist

In the game (`populist`)

| Id | What must be true | Cases |
| --- | --- | --- |
| LPO-1 | All the income of a Populist's area, city included, is doubled. | LPO-1a |
| LPO-2 | In a Manoeuvre he ends the disorder in the area he is in, however few the units, and none is lost. | LPO-2a |
| LPO-3 | Not in another. | LPO-2a |
| LPO-4 | Nor in an area the empire didn't control as the Manoeuvre began. | LPO-4a |
| LPO-5 | In a Socialist empire he may do so before any of its actions. | none: SLM-6a in the list of religions and governments shows it |

## Religious leader

In the game (`religious`)

| Id | What must be true | Cases |
| --- | --- | --- |
| LRE-1 | In its Civilise an empire with a Religious leader may start a religion as if it played the card. | LRE-1a |
| LRE-2 | Only one whose card it could have played. | LRE-1a |
| LRE-3 | For the glory from its religion a Religious leader counts as 1 area, and as many more as the city he is in. | LRE-3a |
| LRE-4 | Religious strife can't be played on the empire. | LRE-4a |
| LRE-5 | In place of a vote about a heresy it may simply end the heresy. | LRE-5a |
| LRE-6 | With Deus Vult! it may build a second temple in a Civilise, in his area. | LRE-6a |
| LRE-7 | With Deus Vult! the religious value of his area is doubled. | LRE-7a |

## Scientist

In the game (`scientist`)

| Id | What must be true | Cases |
| --- | --- | --- |
| LSC-1 | Each Scientist adds 1 to what the empire trades. | LSC-1a, LSC-1b |
| LSC-2 | If it wins the trade it picks a card from the deck for each Scientist, keeps one and throws the others away. | LSC-1a, LSC-1b, LSC-2a |
| LSC-3 | If it doesn't win it picks none. | LSC-3a |
| LSC-4 | When a blue artefact is placed on the map, each Scientist in Range brings his own player 1 glory. | LSC-4a |
| LSC-5 | Not when a green one is. | LSC-5a |
| LSC-6 | The empire has Free progress in a Dark age. | LSC-6a |
| LSC-7 | One without a Scientist hasn't. | LSC-7a |
| LSC-8 | At Harvest each blue artefact in his area counts as 2. | LSC-8a |
| LSC-9 | A blue artefact may go to his area though there is an artefact already. | LSC-9a |
| LSC-10 | In a Dark age a blue artefact can go only to his area. | LSC-10a |

## Strategist

In the game (`strategist`)

| Id | What must be true | Cases |
| --- | --- | --- |
| LST-1 | After the battles of a Manoeuvre, units with a Strategist may move again. | LST-1a |
| LST-2 | Units without him can't. | LST-1a |
| LST-3 | They must stay with him, but some may be left on the way. | LST-1a |
| LST-4 | They fight again after that, too. | none: it is in the list about combat |

The free Manoeuvres of a new empire: E15-4 in the list of empire specials.

## Tactician

In the game (`tactician`)

| Id | What must be true | Cases |
| --- | --- | --- |
| LTA-1 | Units in a Tactician's area don't count for the price of an elite marker, which is never under 3. | LTA-1a |
| LTA-2 | Those in the area of another leader do. | LTA-2a |
| LTA-3 | In a battle he may change the card picked, saves the units when a round is a tie, and may retreat when either side has a disorder marker. | none: it is in the list about combat |

## Pharaonic Egyptians

In the game (`card-1`): “3 (Tuthmosis III~1, Cleopatra~2)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N1-1 | In age 1 it may promote Tuthmosis III, a Builder and a Strategist. | N1-1a |
| N1-2 | In age 2 it may promote Cleopatra, an Administrator and a Populist. | N1-2a |

## Sumerians

In the game (`card-2`): “2 (Gilgamesh~1)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N2-1 | In age 1 it may promote Gilgamesh, an Explorer and a Religious leader. | N2-1a |

## Hellenes

In the game (`card-5`): “3 (Aristotle~2, Homer~2, Pythagoras~2)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N5-1 | In age 2 it may promote Aristotle, a Philosopher and a Scientist. | N5-1a |
| N5-2 | In age 2 it may promote Homer, an Artist. | N5-2a |
| N5-3 | In age 2 it may promote Pythagoras, a Scientist. | N5-3a |

## Assyrians

In the game (`card-6`): “3 (Ashurbanipal~2)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N6-1 | In age 2 it may promote Ashurbanipal, an Administrator, an Artist and a Strategist. | N6-1a |

## Aryans

In the game (`card-7`): “2 (Buddha~2)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N7-1 | In age 2 it may promote Buddha, a Philosopher and a Religious leader. | N7-1a |

## Toltecs, Aztecs

In the game (`card-10`): “2 (Itzcoatl~4)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N10-1 | In age 4 it may promote Itzcoatl, an Administrator and a Builder. | N10-1a |

## Incas

In the game (`card-11`): “2 (Pachacuti~4)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N11-1 | In age 4 it may promote Pachacuti, an Administrator and a Builder. | N11-1a |

## Romans

In the game (`card-12`): “4 (Caesar~2, Jesus~2)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N12-1 | In age 2 it may promote Caesar, a Populist, a Strategist and a Tactician. | N12-1a |
| N12-2 | In age 2 it may promote Jesus, a Philosopher and a Religious leader. | N12-2a |

## Classical Persia

In the game (`card-13`): “3 (Zoroaster~2, Cyrus~2)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N13-1 | In age 2 it may promote Zoroaster, a Religious leader. | N13-1a |
| N13-2 | In age 2 it may promote Cyrus, a Strategist. | N13-2a |

## Celts, Gauls

In the game (`card-14`): “2 (Boudica~2)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N14-1 | In age 2 it may promote Boudica, a Tactician. | N14-1a |

## Macedonians

In the game (`card-15`): “3 (Alexander~2, may build his city in an adjacent area during urbanise)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N15-1 | In age 2 it may promote Alexander, a Builder, a Strategist and a Tactician. | N15-1a |
| N15-2 | Alexander may build his Builder’s city in an area of the empire next to his own; his fort not. | N15-2a |

## Mauryans, Guptas

In the game (`card-17`): “3 (Asoka~2)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N17-1 | In age 2 it may promote Asoka, an Administrator and a Tactician. | N17-1a |

## Goths

In the game (`card-20`): “3 (Alaric~2 if Visigoths not in play)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N20-1 | In age 2 it may promote Alaric, a Strategist. | N20-1a |

## Franks

In the game (`card-21`): “3 (Charlemagne~3)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N21-1 | In age 3 it may promote Charlemagne, an Administrator and a Strategist. | N21-1a |

## The Shogunate

In the game (`card-22`): “3 (Tokugawa~4, Hokusai~5)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N22-1 | In age 4 it may promote Tokugawa, an Administrator and a Tactician. | N22-1a |
| N22-2 | In age 5 it may promote Hokusai, an Artist. | N22-2a |

## Saxons

In the game (`card-23`): “3 (Alfred~3)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N23-1 | In age 3 it may promote Alfred, an Administrator and a Tactician. | N23-1a |

## Umayyad

In the game (`card-24`): “3 (Muhammad~3)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N24-1 | In age 3 it may promote Muhammad, a Philosopher and a Religious leader. | N24-1a |

## Khmers

In the game (`card-25`): “2 (Indravarman~3)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N25-1 | In age 3 it may promote Indravarman, a Builder. | N25-1a |

## Swedes

In the game (`card-28`): “2 (Gustavus~4, Charles XII~5, Linnaeus~5)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N28-1 | In age 4 it may promote Gustavus, an Administrator and a Tactician. | N28-1a |
| N28-2 | In age 5 it may promote Charles XII, a Strategist. | N28-2a |
| N28-3 | In age 5 it may promote Linnaeus, a Scientist. | N28-3a |

## Modern Chinese

In the game (`card-29`): “3 (Mao~7)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N29-1 | In age 7 it may promote Mao, a Populist and a Strategist. | N29-1a |

## Vikings, Danes

In the game (`card-30`): “2 (Eriksson~3, Ragnar~3)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N30-1 | In age 3 it may promote Eriksson, an Explorer. | N30-1a |
| N30-2 | In age 3 it may promote Ragnar, a Tactician. | N30-2a |

## Ghana, Mali

In the game (`card-31`): “2 (Musa~4)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N31-1 | In age 4 it may promote Musa, a Religious leader. | N31-1a |

## French

In the game (`card-32`): “3 (Jeanne~4, Napoleon~5, Voltaire~5, Curie~6)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N32-1 | In age 4 it may promote Jeanne, a Populist and a Tactician. | N32-1a |
| N32-2 | In age 5 it may promote Napoleon, an Administrator, a Populist, a Strategist and a Tactician. | N32-2a |
| N32-3 | In age 5 it may promote Voltaire, an Artist and a Philosopher. | N32-3a |
| N32-4 | In age 6 it may promote Curie, a Scientist. | N32-4a |

## Germans

In the game (`card-33`): “3 (Luther~4, Beethoven~5, Frederick~5, Einstein~6, Marx~6)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N33-1 | In age 4 it may promote Luther, a Religious leader. | N33-1a |
| N33-2 | In age 5 it may promote Beethoven, an Artist. | N33-2a |
| N33-3 | In age 5 it may promote Frederick, a Strategist and a Tactician. | N33-3a |
| N33-4 | In age 6 it may promote Einstein, a Scientist. | N33-4a |
| N33-5 | In age 6 it may promote Marx, a Philosopher. | N33-5a |

## Russians

In the game (`card-34`): “2 (Peter~5, Catherine~5, Tolstoy~6)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N34-1 | In age 5 it may promote Peter, an Administrator and a Builder. | N34-1a |
| N34-2 | In age 5 it may promote Catherine, a Builder and a Populist. | N34-2a |
| N34-3 | In age 6 it may promote Tolstoy, an Artist. | N34-3a |

## Spanish

In the game (`card-35`): “2 (Columbus~4, Magellan~4, Picasso~6)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N35-1 | In age 4 it may promote Columbus, an Explorer. | N35-1a |
| N35-2 | In age 4 it may promote Magellan, an Explorer. | N35-2a |
| N35-3 | In age 6 it may promote Picasso, an Artist. | N35-3a |

## Normans

In the game (`card-36`): “3 (William~3)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N36-1 | In age 3 it may promote William, an Administrator. | N36-1a |

## English

In the game (`card-37`): “2 (Elizabeth~4, Shakespeare~4, Newton~5, Darwin~6)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N37-1 | In age 4 it may promote Elizabeth, an Administrator and a Strategist. | N37-1a |
| N37-2 | In age 4 it may promote Shakespeare, an Artist. | N37-2a |
| N37-3 | In age 5 it may promote Newton, a Scientist. | N37-3a |
| N37-4 | In age 6 it may promote Darwin, a Scientist. | N37-4a |

## Manchu (Qing)

In the game (`card-38`): “3 (Nurhaci~4, Cixi~6)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N38-1 | In age 4 it may promote Nurhaci, a Tactician. | N38-1a |
| N38-2 | In age 6 it may promote Cixi, an Administrator and a Populist. | N38-2a |

## Poles

In the game (`card-39`): “2 (Casimir~4, Copernicus~4)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N39-1 | In age 4 it may promote Casimir, an Administrator and a Tactician. | N39-1a |
| N39-2 | In age 4 it may promote Copernicus, a Scientist. | N39-2a |

## Portuguese

In the game (`card-40`): “3 (Henry~4, Da Gama~4)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N40-1 | In age 4 it may promote Henry, an Administrator and an Explorer. | N40-1a |
| N40-2 | In age 4 it may promote Da Gama, an Explorer. | N40-2a |

## Mongols

In the game (`card-41`): “3 (Genghis~3, Kublai~3)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N41-1 | In age 3 it may promote Genghis, a Strategist and a Tactician. | N41-1a |
| N41-2 | In age 3 it may promote Kublai, an Administrator and a Strategist. | N41-2a |

## Venetians

In the game (`card-43`): “2 (Polo~3, Galileo~4)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N43-1 | In age 3 it may promote Polo, an Explorer. | N43-1a |
| N43-2 | In age 4 it may promote Galileo, a Scientist. | N43-2a |

## Italians

In the game (`card-44`): “2 (da Vinci~4, Michelangelo~4)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N44-1 | In age 4 it may promote da Vinci, an Artist and a Scientist. | N44-1a |
| N44-2 | In age 4 it may promote Michelangelo, an Artist. | N44-2a |

## Ethiopians

In the game (`card-45`): “2 (Selassie~7)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N45-1 | In age 7 it may promote Selassie, a Populist and a Religious leader. | N45-1a |

## Hapsburgs

In the game (`card-46`): “2 (Charles V~4, Mozart~5)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N46-1 | In age 4 it may promote Charles V, an Administrator. | N46-1a |
| N46-2 | In age 5 it may promote Mozart, an Artist. | N46-2a |

## Ottomans

In the game (`card-47`): “3 (Suleiman~4)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N47-1 | In age 4 it may promote Suleiman, an Administrator, a Builder and a Strategist. | N47-1a |

## Mughals

In the game (`card-48`): “2 (Akbar~4)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N48-1 | In age 4 it may promote Akbar, an Administrator and a Builder. | N48-1a |

## Dutch

In the game (`card-49`): “2 (Rembrandt~4)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N49-1 | In age 4 it may promote Rembrandt, an Artist. | N49-1a |

## United States

In the game (`card-50`): “2 (Jefferson~5, Lincoln~6, Edison~6, Roosevelt~7)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N50-1 | In age 5 it may promote Jefferson, a Philosopher and a Populist. | N50-1a |
| N50-2 | In age 6 it may promote Lincoln, an Administrator and a Strategist (Lior’s ruling: no counter of this leader is known). | N50-2a |
| N50-3 | In age 6 it may promote Edison, a Scientist. | N50-3a |
| N50-4 | In age 7 it may promote Roosevelt, an Administrator and a Populist. | N50-4a |

## Zulus

In the game (`card-51`): “2 (Shaka~6)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N51-1 | In age 6 it may promote Shaka, a Tactician. | N51-1a |

## Vandals

In the game (`card-53`): “3 (Gaiseric~3)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N53-1 | In age 3 it may promote Gaiseric, a Tactician. | N53-1a |

## Byzantines

In the game (`card-54`): “3 (Justinian~3)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N54-1 | In age 3 it may promote Justinian, an Administrator and a Builder. | N54-1a |

## Syracusans

In the game (`card-56`): “2 (Archimedes~2)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N56-1 | In age 2 it may promote Archimedes, a Scientist. | N56-1a |

## Huns

In the game (`card-68`): “2 (Attila~2)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N68-1 | In age 2 it may promote Attila, a Strategist. | N68-1a |

## Koreans

In the game (`card-71`): “2 (Sejong~4)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N71-1 | In age 4 it may promote Sejong, an Administrator. | N71-1a |

## Picts, Scots

In the game (`card-74`): “2 (the Bruce~4)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N74-1 | In age 4 it may promote the Bruce, a Tactician. | N74-1a |

## Plains Americans

In the game (`card-75`): “2 (Sitting Bull~6)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N75-1 | In age 6 it may promote Sitting Bull, a Tactician. | N75-1a |

## Siamese

In the game (`card-77`): “2 (Rama V~6)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N77-1 | In age 6 it may promote Rama V, an Administrator. | N77-1a |

## Australians

In the game (`card-78`): “1 (Whitlam~7)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N78-1 | In age 7 it may promote Whitlam, a Builder (Lior’s ruling: no counter of this leader is known). | N78-1a |

## Sudanese

In the game (`card-80`): “2 (Mahdi~6)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N80-1 | In age 6 it may promote Mahdi, a Populist and a Religious leader. | N80-1a |

## Vietnamese

In the game (`card-84`): “3 (Ho~7)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N84-1 | In age 7 it may promote Ho, a Populist. | N84-1a |

## Safavids

In the game (`card-86`): “2 (Nader Shah~5)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N86-1 | In age 5 it may promote Nader Shah, a Strategist and a Tactician. | N86-1a |

## Irish

In the game (`card-87`): “2 (Joyce~7)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N87-1 | In age 7 it may promote Joyce, an Artist. | N87-1a |

## Papal States

In the game (`card-89`): “1 (Il Papa~all)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N89-1 | In any age it may promote Il Papa, a Religious leader. | N89-1a |

## Ukrainians

In the game (`card-91`): “2 (Zelensky~7)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N91-1 | In age 7 it may promote Zelensky, an Administrator and a Tactician (Lior’s ruling: no counter of this leader is known). | N91-1a |

## Carthaginians

In the game (`card-92`): “3 (Hannibal~2)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N92-1 | In age 2 it may promote Hannibal, a Strategist and a Tactician. | N92-1a |

## Seljuks

In the game (`card-93`): “2 (Omar K~3, Rumi~3)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N93-1 | In age 3 it may promote Omar K, an Artist and a Scientist. | N93-1a |
| N93-2 | In age 3 it may promote Rumi, an Artist and a Philosopher. | N93-2a |

## Amazons

In the game (`card-97`): “2 (Zena~1)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N97-1 | In age 1 it may promote Zena, a Philosopher and a Tactician. | N97-1a |

## Pirate State

In the game (`card-98`): “2 (Blackbeard~5)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N98-1 | In age 5 it may promote Blackbeard, a Populist and a Tactician. | N98-1a |

## Qin (Ch’in)

In the game (`card-100`): “2 (Shi~2)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N100-1 | In age 2 it may promote Shi, an Administrator and a Builder. | N100-1a |

## Han

In the game (`card-101`): “2 (Cai Lun~2)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N101-1 | In age 2 it may promote Cai Lun, a Scientist. | N101-1a |

## Tang (T’ang)

In the game (`card-102`): “2 (Du Fu~3)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N102-1 | In age 3 it may promote Du Fu, an Artist. | N102-1a |

## Song (Sung)

In the game (`card-103`): “2 (Chu Hsi~3)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N103-1 | In age 3 it may promote Chu Hsi, an Artist, a Philosopher and a Religious leader. | N103-1a |

## Ming

In the game (`card-104`): “3 (Yong Le~4, Cheng Ho~4)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N104-1 | In age 4 it may promote Yong Le, an Administrator and a Builder. | N104-1a |
| N104-2 | In age 4 it may promote Cheng Ho, an Explorer. | N104-2a |

## Abbasid

In the game (`card-105`): “2 (Alhazen~3, Saladin~3)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N105-1 | In age 3 it may promote Alhazen, a Scientist. | N105-1a |
| N105-2 | In age 3 it may promote Saladin, an Administrator, a Strategist and a Tactician. | N105-2a |

## Babylonians

In the game (`card-107`): “2 (Hammurabi~1, Nebuchadnezzar~2)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N107-1 | In age 1 it may promote Hammurabi, an Administrator and a Tactician. | N107-1a |
| N107-2 | In age 2 it may promote Nebuchadnezzar, a Builder and a Tactician. | N107-2a |

## Zhou (Chou)

In the game (`card-108`): “2 (Confucius~2, Sun Tzu~2)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N108-1 | In age 2 it may promote Confucius, an Administrator, a Philosopher and a Religious leader. | N108-1a |
| N108-2 | In age 2 it may promote Sun Tzu, a Philosopher and a Strategist. | N108-2a |

## Spartans

In the game (`card-112`): “3 (Cleomenes~2)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N112-1 | In age 2 it may promote Cleomenes, a Tactician. | N112-1a |

## Xiongnu

In the game (`card-115`): “2 (Modu~2)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N115-1 | In age 2 it may promote Modu, a Tactician. | N115-1a |

## Thracians

In the game (`card-116`): “2 (Orpheus, Spartacus~2)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N116-1 | In age 2 it may promote Spartacus, a Tactician. | N116-1a |
| N116-2 | In age 2 it may promote Orpheus, an Artist. | N116-2a |

## Scythian/Sarmatian

In the game (`card-117`): “2 (Tomyris~2)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N117-1 | In age 2 it may promote Tomyris, a Strategist and a Tactician. | N117-1a |

## Akkadians

In the game (`card-121`): “3 (Sargon~1)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N121-1 | In age 1 it may promote Sargon, a Strategist and a Tactician. | N121-1a |

## Iroquois

In the game (`card-122`): “2 (Hiawatha~4)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N122-1 | In age 4 it may promote Hiawatha, a Populist. | N122-1a |

## Ostrogoths

In the game (`card-124`): “2 (Theodoric~2 or 3)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N124-1 | In age 2 it may promote Theodoric, a Populist and a Tactician. | N124-1a |
| N124-2 | In age 3 it may promote Theodoric too, a Populist and a Tactician. | N124-2a |

## Visigoths

In the game (`card-125`): “2 (Alaric (c20)~2)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N125-1 | In age 2 it may promote Alaric, a Strategist. | N125-1a |

## Timurids

In the game (`card-126`): “2 (Timur~4)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N126-1 | In age 4 it may promote Timur, an Administrator and a Strategist. | N126-1a |

## Golden Horde

In the game (`card-127`): “3 (Subutai~3)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N127-1 | In age 3 it may promote Subutai, a Strategist and a Tactician. | N127-1a |

## Mamluks

In the game (`card-131`): “2 (Baibars~3)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N131-1 | In age 3 it may promote Baibars, a Strategist and a Tactician. | N131-1a |

## Turkey

In the game (`card-133`): “2 (Kemal~7)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N133-1 | In age 7 it may promote Kemal, an Administrator and a Tactician. | N133-1a |

## Soviet Union

In the game (`card-134`): “3 (Stalin~7)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N134-1 | In age 7 it may promote Stalin, an Administrator and a Populist. | N134-1a |

## Mexico

In the game (`card-137`): “2 (Zapata~6, Kahlo~7)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N137-1 | In age 6 it may promote Zapata, a Tactician. | N137-1a |
| N137-2 | In age 7 it may promote Kahlo, an Artist. | N137-2a |

## New Zealand

In the game (`card-140`): “1 (Adern~7)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N140-1 | In age 7 it may promote Adern, an Administrator and a Populist. | N140-1a |

## Indonesia

In the game (`card-141`): “2 (Suharto~7)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N141-1 | In age 7 it may promote Suharto, a Populist. | N141-1a |

## South Africa

In the game (`card-143`): “2 (Mandela~7)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N143-1 | In age 7 it may promote Mandela, a Populist. | N143-1a |

## Sea People

In the game (`card-144`): “2 (Goliath~2)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N144-1 | In age 2 it may promote Goliath, a Tactician. | N144-1a |

## Kingdom of Israel & Judah

In the game (`card-145`): “2 (Moses~1, David~2)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N145-1 | In age 1 it may promote Moses, a Religious leader. | N145-1a |
| N145-2 | In age 2 it may promote David, a Tactician. | N145-2a |

## Crusaders

In the game (`card-146`): “1 (Bohemond~3)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N146-1 | In age 3 it may promote Bohemond, a Strategist and a Tactician. | N146-1a |

## Tibet

In the game (`card-148`): “1 (Dalai Lama~all)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N148-1 | In any age it may promote Dalai Lama, a Religious leader. | N148-1a |

## Israel

In the game (`card-149`): “3 (Ben-Gurion~7)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N149-1 | In age 7 it may promote Ben-Gurion, an Administrator. | N149-1a |

## Chu (Jing)

In the game (`card-150`): “2 (Lao Tzu~2)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N150-1 | In age 2 it may promote Lao Tzu, a Philosopher. | N150-1a |

## India

In the game (`card-151`): “2 (Gandhi~7)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N151-1 | In age 7 it may promote Gandhi, a Philosopher and a Populist. | N151-1a |

## Aragonese

In the game (`card-156`): “2 (Isabella~4)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N156-1 | In age 4 it may promote Isabella, a Tactician. | N156-1a |

## Lydians

In the game (`card-158`): “2 (Croesus~2)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N158-1 | In age 2 it may promote Croesus, an Administrator and a Populist. | N158-1a |

## Novgorod

In the game (`card-159`): “2 (Nevsky~3)”

| Id | What must be true | Cases |
| --- | --- | --- |
| N159-1 | In age 3 it may promote Nevsky, a Populist. | N159-1a |
