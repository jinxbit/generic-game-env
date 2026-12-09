{
  "points": [
    { "id": "p1", "kind": "gap", "at": ["annal:8", "annal:27"], "severity": 3, "problem": "The gathering wins the lake country and marks out its waters, then two generations later most of the people abandon Kalmavaara and scatter in every direction at once. Why would a people that has just secured its home lakes empty them, and why all four ways in the same year?" },
    { "id": "p2", "kind": "missing", "at": ["annal:8"], "severity": 2, "problem": "The bands that raided the weirs are never named, and nothing says what became of them once the lake country was cleared. Who were they, and were they killed, driven off or taken in?" },
    { "id": "p3", "kind": "missing", "at": ["annal:27"], "severity": 2, "problem": "Ristoi appears only as a name. Why was a man of the northern rapids chosen after an elder of the narrows, and did he have any part in opening the four roads?" },
    { "id": "p4", "kind": "gap", "at": ["annal:27", "annal:38"], "severity": 3, "problem": "The roads were travelled by unarmed seasonal traders who built no villages, yet Pajuniemi alone becomes a year-round village whose young men go armed. Why there and not the other camps, and armed against whom?" },
    { "id": "p5", "kind": "believability", "at": ["annal:38", "annal:55"], "severity": 2, "problem": "Wax, honey and furs from the rivers of Novgorod fill the storehouses of Kalmavaara, a place left to the old and the children. How did the goods cross that distance, and who received and kept them at the ridge?" },
    { "id": "p6", "kind": "missing", "at": ["annal:55"], "severity": 2, "problem": "Mielo is first at Pajuniemi, but nothing says who he was or how he stood to the first man at Kalmavaara. Did the richest and best-armed place still answer to the old gathering, and why?" },
    { "id": "p7", "kind": "gap", "at": ["annal:55", "annal:81"], "severity": 2, "problem": "The next thing the Finns do is send sages who claim the spirits of distant lands answer to the elders of Kalmavaara. Nothing in the window shows sages, songs or any such claim; where did that come from?" },
    { "id": "p8", "kind": "interest", "at": ["annal:38"], "severity": 1, "problem": "The Finns' crafts arrive as a bare list (comb-marked pots, then bast nets), and the camps in Karelia, Lapland and Komi are only 'kept by a few households'. Nothing ties these to this people's own customs." }
  ],
  "sources": [
    {
      "kind": "oral",
      "voice": "The lament-singers of the narrows of Mäntyjärvi, women who sang it at the sauna before a household left, written down long after from their daughters' daughters",
      "confidence": "probable",
      "text": "The spears ate the storehouse, the storehouse ate the winters; / the lake gave fish, but fish do not buy amber. / Lemmo lay in the steam-house, and the steam was thin, / for there was no wood laid by and no fur to sell. / He said: 'The water is ours now, and the water is not enough. / Go out with what the lake gives; come back with what the others have.' / So each house took a stone from the hearth of the Kalmavaara steam-house / and carried it out on the sledge, east and north and south and far north, / that every camp should have a sauna heated with the ridge's stone, / and the ridge should not be forgotten.",
      "attachesTo": ["annal:8", "annal:27"],
      "addresses": ["p1"],
      "device": "Lemmo's counsel in the steam-house and the hearth stones carried out",
      "adds": ["motive", "cause", "texture"],
      "entities": ["empire:e7", "char:lemmo", "char:kalmavaara", "char:mantyjarvi", "event:the-gathering-at-kalmavaara"],
      "newNames": []
    },
    {
      "kind": "inscription",
      "voice": "The reckoning post at the narrows of Mäntyjärvi: notches of winters, with household marks cut beside them, preserved in the bog below Kalmavaara",
      "confidence": "attested",
      "text": "Winter of the long ice: the gathering. Spears given out. Notch of the bog-men, struck through. Weirs at the narrows: retaken. Weirs at the rapids: retaken. Mark of the bog-men cut out of the pines. Their children: given the mark of the narrows, the mark of the reeds, the mark of the rapids. Next winter: storehouse empty. Next winter: storehouse empty.",
      "attachesTo": ["annal:8"],
      "addresses": ["p2"],
      "device": "the bog-men's mark cut out and their children re-marked",
      "adds": ["person", "texture"],
      "entities": ["empire:e7", "char:kalmavaara", "char:mantyjarvi", "char:bog-men"],
      "newNames": [
        { "id": "char:bog-men", "name": "the bog-men", "about": "Raiding bands of the marshes east of Mäntyjärvi who broke the lake households' weirs before the gathering at Kalmavaara; their children were taken into the households." }
      ]
    },
    {
      "kind": "oral",
      "voice": "The genealogy-singers of the northern rapids, who recite the line of Ristoi at the spring breaking of the ice",
      "confidence": "probable",
      "text": "Who knew the carrying-places? Ristoi knew them. / Who had poled past the last rapid to the fells? Ristoi had. / The narrows knew their own lake; the rapids knew the way out of it. / When Lemmo's steam went cold, the elders asked not who was oldest / but who could name the portages. Ristoi named them: / the eastern carry to the Karelian waters, the reindeer path north, / the far road to the Komi tundra, and the south rivers. / He gave each road to a house: the south road to Kaukko of the reeds, / whose sons would winter where the bees were.",
      "attachesTo": ["annal:27"],
      "addresses": ["p3", "p1"],
      "device": "Ristoi chosen for knowing the portages, giving each road to a house",
      "adds": ["person", "motive"],
      "entities": ["empire:e7", "char:ristoi", "char:lemmo", "char:year-the-four-roads-were-opened", "char:kaukko"],
      "newNames": [
        { "id": "char:kaukko", "name": "Kaukko of the reeds", "about": "Head of a lake household given the south road by Ristoi; his house first traded at Pajuniemi." }
      ]
    },
    {
      "kind": "historian",
      "voice": "A later keeper of the Kalmavaara reckonings, writing generations afterwards and weighing the singers of the narrows against those of Pajuniemi",
      "confidence": "probable",
      "text": "Why Pajuniemi, and not Rantasalo or Rovakka? The singers of the narrows say pride; I think it was the bees. The forest people take their honey and wax at summer's end, after the boats must start home and before the ice will bear a sledge. A household that went back with the season came too late or too early; the house of Kaukko stayed one winter to be first at the comb, and then every winter. Fish and reindeer come to whoever waits at the camp; honey comes to whoever lives beside the hives. And a storehouse of wax kept through a winter draws the river men of the south as surely as it draws the forest people, so the young men took up the spears their grandfathers had laid down after the bog-men.",
      "attachesTo": ["annal:27", "annal:38"],
      "addresses": ["p4"],
      "device": "the honey harvest falling between the boat season and the ice road",
      "adds": ["cause", "motive"],
      "entities": ["empire:e7", "char:pajuniemi", "char:rantasalo", "char:rovakka", "char:kaukko", "char:bog-men"],
      "newNames": []
    },
    {
      "kind": "inscription",
      "voice": "Tally sticks of the storehouse keepers of Kalmavaara, the old women of the ridge, found in the storehouse floor",
      "confidence": "attested",
      "text": "Ice road from Pajuniemi: sledges come. Wax, in cakes, sewn in birch bark. Honey, in comb-marked pots, sealed with wax. Marten skins, squirrel skins, in bundles. Received by the mark of the old women. Kept for the gathering. The keepers' mark is the mark of the ridge; the senders' mark is the mark of the reeds. Storehouse: full.",
      "attachesTo": ["annal:55"],
      "addresses": ["p5", "p8"],
      "device": "the old women's tally sticks for the winter ice road",
      "adds": ["texture", "person"],
      "entities": ["empire:e7", "char:kalmavaara", "char:pajuniemi", "char:keepers-of-the-ridge"],
      "newNames": [
        { "id": "char:keepers-of-the-ridge", "name": "the keepers of the ridge", "about": "The old women left at Kalmavaara who received and kept the goods sent to its storehouses." }
      ]
    },
    {
      "kind": "oral",
      "voice": "Songs of the Pajuniemi steam-house, sung by the households of the reeds at the midwinter heating",
      "confidence": "disputed",
      "text": "Mielo, son of the son of Kaukko, / sat the forest headmen in the steam beside him, / and in the heat and the silence the price was set. / Then he sent the best of it north on the ice. / They asked him: why feed the old women on the ridge / when your palisade is higher than their pines? / He said: 'My sauna is heated with a stone from Kalmavaara. / When that stone is cold, my house is a stranger here.' / So the reeds answered to the ridge, though the ridge had no spears.",
      "attachesTo": ["annal:55"],
      "addresses": ["p6", "p5"],
      "device": "Mielo's steam-house bargains and the ridge stone in his hearth",
      "adds": ["person", "motive", "texture"],
      "entities": ["empire:e7", "char:mielo", "char:kaukko", "char:pajuniemi", "char:kalmavaara"],
      "newNames": []
    },
    {
      "kind": "historian",
      "voice": "The same later keeper of the Kalmavaara reckonings, on the singers of the ridge",
      "confidence": "probable",
      "text": "When the storehouses of the ridge were full again, the old there had no need to fish, and they did what the old of the lakes do: they sang. They sang the names of the waters each household had marked, and the spirits of each water, and in the long winters they began to sing the waters of the roads too: the Karelian lakes, the fells, the tundra, the rivers of the bees. A water whose spirit had been sung at Kalmavaara, they held, was a water that listened to Kalmavaara. Their grandsons took those songs out. I do not believe the spirits of the far shores were asked; but the singers were fed by the wax of Pajuniemi, and that is why they could be spared to sing at all.",
      "attachesTo": ["annal:55", "annal:81"],
      "addresses": ["p7"],
      "device": "the fed elders of the ridge singing the spirits of each marked water",
      "adds": ["cause", "motive"],
      "entities": ["empire:e7", "char:kalmavaara", "char:pajuniemi", "char:keepers-of-the-ridge", "char:year-tribute-was-sung"],
      "newNames": []
    },
    {
      "kind": "oral",
      "voice": "Sayings of the potters of the Finnish camps, repeated by the households of Rantasalo and Mustajoki",
      "confidence": "probable",
      "text": "'A pot without a comb is a pot without a house.' The comb that marked the clay was cut like the tree marks of the waters, so that a honey pot at Kalmavaara said which reeds it came from, and a fish pot at Rantasalo said which lake had fed it. The few households that kept the far camps pressed their own home marks into every pot, and the saying went: 'We are few at Mustajoki, but our pots remember Mäntyjärvi.' The nets of bast were knotted the same way, each household with its own knot.",
      "attachesTo": ["annal:38", "annal:55"],
      "addresses": ["p8"],
      "device": "household tree marks pressed into comb-marked pots and net knots",
      "adds": ["texture"],
      "entities": ["empire:e7", "char:rantasalo", "char:mustajoki", "char:mantyjarvi", "char:kalmavaara"],
      "newNames": []
    }
  ]
}
