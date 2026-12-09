```json
{
  "sources": [
    {
      "kind": "inscription",
      "voice": "A clay tally of the storehouse at Dur-Nabium, kept among the fort's tablets by the scribes of the king's household",
      "confidence": "attested",
      "text": "Storehouse of Dur-Nabium. Barley from the fields of the canal called the King's Plenty, dug by the captives of the old cities: received. Barley from the same fields, the year after: received, more than before. Barley and dates from the river towns that swore, as the oath of each town sets it: received. Paid out: rations to the diggers of the canal; rations to the scribes and the translators of the king's house; seed and oxen lent to the steppe families who took up the new fields. Silver from barley sold in the old cities: to the smiths of Babil, for helmets and spear points. Remainder: into the king's stores, which were empty and are not.",
      "attachesTo": ["annal:9", "annal:19"],
      "addresses": ["crit:2"],
      "device": "canal harvests refilling the emptied stores",
      "adds": ["cause", "texture"],
      "entities": ["empire:e14", "char:dur-nabium", "char:babil", "leader:l15", "char:kings-plenty"],
      "newNames": [
        { "id": "char:kings-plenty", "name": "the King's Plenty", "about": "canal dug by captives of the old cities under Hammurabi, whose barley refilled the stores of Babil" }
      ]
    },
    {
      "kind": "historian",
      "voice": "Ilshu-ibni, a scribe of the tablet-house at Babil, in his commentary on the year-names of Hammurabi, written in a later reign",
      "confidence": "probable",
      "text": "I have weighed the year-names and what the old men say. Some hold that the king drove the families out; some that they went of their own will. I hold that both are true. The King's Plenty had filled the land with grain, and the grain had filled it with children, and the sons of the steppe clans, whose grandfathers came down with flocks, sat ill at the furrow. The king had two wants. He wanted water and grazing together, and the springs and terraces of Kirru gave both. He wanted pitch, which his walls and the god's house drank without end, and it welled from the ground at Kalhatu. So he sent herdsmen with farmers to the mountains, and diggers with farmers to the pitch, and counted both lands his. Water decides everything, the scribes say; the king meant to hold the water and the pitch before another clan did.",
      "attachesTo": ["annal:19"],
      "addresses": ["crit:3"],
      "device": "steppe sons unfit for the furrow, sent to springs and pitch",
      "adds": ["motive", "cause"],
      "entities": ["empire:e14", "leader:l15", "char:kirru", "char:kalhatu", "char:kings-plenty", "char:ilshu-ibni"],
      "newNames": [
        { "id": "char:ilshu-ibni", "name": "Ilshu-ibni", "about": "later scribe of the tablet-house at Babil who wrote commentaries on the old year-names" }
      ]
    },
    {
      "kind": "rival",
      "voice": "A boast-song of the clans of Gubla on the Wells of Kalhatu, sung at Gubla by the sons of the men who came down with Hannab",
      "confidence": "disputed",
      "text": "We came down on the black town. / Its walls were mud and pitch, raised in a season, / for the pitch lay at their feet and the old ditches of the plain wanted only a spade. / Who stood on them? Not men of Babil only: / diggers from the old cities, sent upriver to the pits with ropes on their necks; / boatmen who carried the pitch down; / kin who followed the first company, season after season, for the pitch-wages. / A town of strangers, and no one born in it. / They were many, but we were more, / and Hannab's clans drank at the wells.",
      "attachesTo": ["annal:19", "annal:21"],
      "addresses": ["crit:4"],
      "device": "captive diggers and wage-followers swelling Kalhatu",
      "adds": ["cause", "texture"],
      "entities": ["empire:e21", "empire:e14", "char:kalhatu", "char:gubla", "char:hannab", "event:the-wells-of-kalhatu"],
      "newNames": []
    },
    {
      "kind": "oral",
      "voice": "The lament for Nidintu, sung in the boatmen's quarter of Babil by families who trace themselves to those who fled Kalhatu, on the day the river runs lowest",
      "confidence": "probable",
      "text": "Nidintu, your helmet lies in the well. / We came down the river with nothing, to the city of our fathers, / and the city was weeping already: the old king was dead. / Lishir sat in ashes for his father, and heard our word in the same days. / He gave us the boatmen's quarter and the ditches to dig, / but he did not send the spears. / 'Who holds the plain now?' he asked, and no one held it. / 'Gubla is beyond the burned land, at the edge of the sea; / shall I march my levies through fire to reach it?' / The river towns had a new king to swear to, and he held them. / Nidintu, your helmet lies in the well.",
      "attachesTo": ["annal:21", "annal:33"],
      "addresses": ["crit:1"],
      "device": "news of Kalhatu in the king's mourning year",
      "adds": ["motive", "person", "texture"],
      "entities": ["empire:e14", "char:nidintu", "char:lishir", "leader:l15", "char:kalhatu", "char:gubla", "char:babil", "event:the-wells-of-kalhatu"],
      "newNames": []
    },
    {
      "kind": "inscription",
      "voice": "Stamped bricks from the stages of Dimtu-shamê at Babil, each stage laid in bricks bearing the name of the king who raised it",
      "confidence": "attested",
      "text": "Hammurabi, king of Babil, who made the grain country one, laid the footing of the house of the god, in bitumen of Kalhatu. — Lishir, son of Hammurabi, raised a stage in brick baked with the reeds of the marsh, set in bitumen gathered from the seeps of the river, for his own life and for the life of Etel-pi his son, who went to his fate before him. — Lishir, in the days of his age, raised a stage; the levies of the river towns carried the bricks after harvest. — Damqi, son of Etel-pi, son of Lishir, set the highest stage in bitumen brought down the river, and named the house Dimtu-shamê.",
      "attachesTo": ["annal:33", "annal:62"],
      "addresses": ["crit:5", "crit:6"],
      "device": "stamped bricks naming each stage's king",
      "adds": ["person", "cause", "texture"],
      "entities": ["empire:e14", "char:dimtu-shame", "leader:l15", "char:lishir", "char:damqi", "char:kalhatu", "char:babil", "char:etel-pi"],
      "newNames": [
        { "id": "char:etel-pi", "name": "Etel-pi", "about": "son of Lishir and father of Damqi, who died before his father and never ruled at Babil" }
      ]
    },
    {
      "kind": "historian",
      "voice": "Ilshu-ibni, a scribe of the tablet-house at Babil, in his commentary on the year-names of Damqi, written in a later reign",
      "confidence": "probable",
      "text": "It is asked why Babil let the men of Gubla walk into Assyria, when they had burned Kalhatu. I find three reasons in the tablets. The old men still remembered Kalhatu, and no king wished to send a levy where the last one had been lost. The treasury of the king's house was going stage by stage into the Tower, and the river towns were bent to its bricks. And the men of Gubla built no fort and left no governor: nothing stood in Assyria that the homeland need fear. When the gorge of Hazru was cleared, the villages worked their pits again and sent pitch down the river in boats, to buy grain at Babil. So the last stages of the Tower were set in it. Thus the clans who burned Kalhatu caulked the house of the god, and the king paid them in barley.",
      "attachesTo": ["annal:57", "annal:62"],
      "addresses": ["crit:8", "crit:6"],
      "device": "Gubla's reopened pits selling pitch downriver",
      "adds": ["motive", "cause"],
      "entities": ["empire:e14", "empire:e21", "char:gadmon", "char:hazru", "char:dimtu-shame", "char:kalhatu", "char:babil", "char:ilshu-ibni"],
      "newNames": []
    },
    {
      "kind": "oral",
      "voice": "The song of the spring-terraces of Kirru, sung by the women when the water is let into the fields, and set down on clay by the scribes who came up with Nur-Ea",
      "confidence": "probable",
      "text": "Kidin-Sin came up with the oxen and found the springs. / Tarhu of the hill folk came down with his spear and found Kidin-Sin. / They did not fight; they swore by the water: / the upper spring for the hill flocks in summer, the lower for our terraces, / our daughters to their sons, and their sons to our fields. / So the valley held, though Babil was far and sent no word. / Then Nur-Ea came up the road with the rope and the reed. / 'The men of the Oxus keep spears at Baghzan now, within reach of this road,' he said. / He walked the line of the wall with his rope, / measured the granary by the measure of Babil, / and set in the shrine the god he had carried from the Tower.",
      "attachesTo": ["annal:19", "annal:62"],
      "addresses": ["crit:7"],
      "device": "oath of the shared springs; Nur-Ea's wall-line against Baghzan",
      "adds": ["person", "cause", "texture"],
      "entities": ["empire:e14", "char:kirru", "char:kidin-sin", "leader:l120", "char:baghzan", "empire:e50", "char:dimtu-shame", "char:tarhu"],
      "newNames": [
        { "id": "char:tarhu", "name": "Tarhu", "about": "headman of the hill folk of Alamut who swore the oath of the springs with Kidin-Sin at Kirru" }
      ]
    }
  ]
}
```
