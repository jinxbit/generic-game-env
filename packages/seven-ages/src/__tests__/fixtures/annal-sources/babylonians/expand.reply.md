{
  "points": [
    { "id": "p1", "kind": "gap", "at": ["annal:19", "annal:21"], "severity": 3, "problem": "Kalhatu was a royal settlement with bronze from Babil, yet when a host twice its size sat in the hills for a whole season, no help came from Babil and Nidintu fought alone. A reader asks where the king was, and why the settlement was left to stand or fall by itself." },
    { "id": "p2", "kind": "missing", "at": ["annal:21"], "severity": 2, "problem": "The families of Kalhatu were scattered south along the river or taken into the clans, and then they vanish. What became of those who reached the grain country, and what did Babil make of losing its first settlement in arms?" },
    { "id": "p3", "kind": "gap", "at": ["annal:21", "annal:33"], "severity": 2, "problem": "Between the fall of Kalhatu and Lishir's levy lies a long silence at Babil, and when the levy finally comes it is called up and then sits idle. Why did the king wait so long, and why was finding the land 'out of anyone's hand' a reason not to take it rather than an invitation?" },
    { "id": "p4", "kind": "missing", "at": ["annal:33", "annal:62"], "severity": 2, "problem": "Lishir is followed by his grandson Damqi with no word of the son between them. Who was Lishir's heir, and how did the throne pass over a generation without a quarrel?" },
    { "id": "p5", "kind": "believability", "at": ["annal:62"], "severity": 2, "problem": "The Tower of Heaven is set in bitumen, but the pitch country of Assyria was burned, lost and held by no one for most of these years. Where did Babil get so much pitch for seven stages?" },
    { "id": "p6", "kind": "missing", "at": ["annal:19"], "severity": 2, "problem": "In his fortieth year Hammurabi sends families to two far places, a mountain valley among kingless hill people and a pitch field on an open road. Why these two, and why then, at the end of his reign?" },
    { "id": "p7", "kind": "interest", "at": ["annal:57"], "severity": 1, "problem": "The men of Gubla clear and reopen the very land where Babil's settlers died, a short march from Babil, and the Babylonians are not so much as mentioned. A reader wonders whether Babil noticed at all." },
    { "id": "p8", "kind": "gap", "at": ["annal:62", "annal:73"], "severity": 2, "problem": "Kirru is suddenly walled under a travelling scribe, and soon after Oxus caravans find their way down the mountain road past Kirru to Babil. Why walls then, and how did traders from Baghzan come to know that road and that market?" }
  ],
  "sources": [
    {
      "kind": "historian",
      "voice": "A scribe of the temple school at Babil in the reign of Damqi, in a commentary written beside the list of year-names",
      "confidence": "probable",
      "text": "Men ask why the king's spears did not go up to Kalhatu. Consider the season. Hammurabi lay sick in his last years, and the elders of the clans watched one another over his bed; Lishir would not send the levies north while the throne stood in doubt, nor strip Dur-Nabium, which was built to shut the steppe road against clans like our own fathers. So the gate of the fort stayed closed and the levy stayed at home, and Nidintu, who had been told to hold the wells, held them with what he had. The old cities say the king chose his throne over his settlers. I say the fort was built for exactly such a year, and that is why it was kept.",
      "attachesTo": ["annal:19", "annal:21"],
      "addresses": ["p1"],
      "device": "dying king's bedside holds the levy behind Dur-Nabium",
      "adds": ["motive", "cause"],
      "entities": ["empire:e14", "leader:l15", "char:lishir", "char:nidintu", "char:dur-nabium", "char:kalhatu"],
      "newNames": []
    },
    {
      "kind": "oral",
      "voice": "The pitch-daubers' lament, sung by the women of the bitumen-workers' quarter by the river gate of Babil, written down generations later",
      "confidence": "probable",
      "text": "We came down the river with the smoke behind us, / the pits burning a whole summer at our backs. / Belessunu carried her mother's pot of pitch, / and that was all of Kalhatu that reached the gate. / They gave us the low ground by the river, / they called us the people who smell of the wells. / Our men daub the boats, our men seal the walls, / no field of our own, no well of our own, / and every flood-time we look north and say: / that was ours, and the coast men had it, and no one has it now.",
      "attachesTo": ["annal:21"],
      "addresses": ["p2"],
      "device": "refugees' quarter of pitch-daubers at the river gate",
      "adds": ["person", "texture"],
      "entities": ["empire:e14", "char:kalhatu", "char:babil", "char:belessunu"],
      "newNames": [{ "id": "char:belessunu", "name": "Belessunu", "about": "Woman of Kalhatu who fled south to Babil after the wells were lost; remembered in the pitch-daubers' lament." }]
    },
    {
      "kind": "inscription",
      "voice": "A clay tablet from the king's storehouse at Babil, a ration list of Lishir's levy with an omen entry pressed below it",
      "confidence": "attested",
      "text": "Barley for the men of the river towns, called to Babil by the king; oil for the same; sandals for the same. The men to sit at Babil until the word of the gods. Omen asked for the founding of a town in the land of pitch: the sheep's liver was cut; the path was effaced; the left side was swollen. Reading: 'The land belongs to no lord; he who builds there builds for the one who comes after.' The king heard the reading. The men stay at Babil. Rations continued. Sealed by the overseer of the granary.",
      "attachesTo": ["annal:33"],
      "addresses": ["p3"],
      "device": "liver omen read against the Assyrian founding",
      "adds": ["cause", "texture"],
      "entities": ["empire:e14", "char:lishir", "char:babil"],
      "newNames": []
    },
    {
      "kind": "historian",
      "voice": "A later scribe of Babil compiling the king list, glossing the line between Lishir and Damqi",
      "confidence": "probable",
      "text": "Between Lishir and Damqi the list names no king, and the careless think a line was lost. It was not. Ibni-Marduk, Lishir's son, went out to judge the river towns in his father's place when Lishir grew old, and died of a fever at one of them before his father. Lishir took the boy Damqi into his own house and set him beside him at the gate on the days of judgment, so that he grew up hearing the words of Hammurabi's stone read aloud. That is why, the old men said, he judged by the stone and not by his own will, and why the throne passed to him without dispute.",
      "attachesTo": ["annal:33", "annal:62"],
      "addresses": ["p4"],
      "device": "heir dies abroad; grandson raised at the judgment gate",
      "adds": ["person", "cause"],
      "entities": ["empire:e14", "char:lishir", "char:damqi", "char:ibni-marduk"],
      "newNames": [{ "id": "char:ibni-marduk", "name": "Ibni-Marduk", "about": "Son of Lishir and father of Damqi; judged the river towns for his ageing father and died before him." }]
    },
    {
      "kind": "inscription",
      "voice": "Receipt tablets of the god's house at Babil, from the works on the stepped tower",
      "confidence": "probable",
      "text": "Pitch received at the quay of Babil, brought down the river in reed boats by the headmen of the valley villages of the land of pitch. Paid: barley from the temple store, woven cloth. Pitch received again at flood-time, same headmen. The quarter of the pitch-daubers to lay it between the baked bricks of the upper stage. The headmen say the pits are worked again since the men from the coast drove off the hill bands; the headmen answer to no king and sell to whoever pays.",
      "attachesTo": ["annal:57", "annal:62"],
      "addresses": ["p5", "p7"],
      "device": "temple buys pitch from the headmen of the reopened pits",
      "adds": ["cause", "texture"],
      "entities": ["empire:e14", "empire:e21", "char:dimtu-shame", "char:babil", "char:gadmon"],
      "newNames": []
    },
    {
      "kind": "oral",
      "voice": "The terrace-song of Kirru, sung by the settlers' descendants at the spring festival in the valley of Kirru",
      "confidence": "probable",
      "text": "The old king said: water for my fields, pitch for my walls. / The old king said: the river towns are emptied for the walls, / find me what the river cannot give. / Kidin-Sin went up where the springs come out of the rock, / where the hill people own no king and the terraces own the water. / Nidintu went north to the black wells. / Hammurabi was old; he wanted his son to have what he had not. / The wells are lost and our springs are kept: / whoever holds the water, holds the valley.",
      "attachesTo": ["annal:19"],
      "addresses": ["p6"],
      "device": "dying king seeks springs and pitch the river lacks",
      "adds": ["motive", "person"],
      "entities": ["empire:e14", "leader:l15", "char:kidin-sin", "char:nidintu", "char:kirru", "char:kalhatu"],
      "newNames": []
    },
    {
      "kind": "rival",
      "voice": "A saying of the boat-caulkers of Gubla, repeated by the coast traders",
      "confidence": "disputed",
      "text": "At Gubla they tell it so: when Gadmon came back from the gorge with his wounded, a man asked him why he had not gone on down the river to the city of the grain kings. Gadmon said, 'The king of Babil is up his tower counting stars; let him count. We bled for the pitch, and he will pay for it.' Whether Gadmon said it no one knows; but the caulkers still say that Babil's tower is held together with pitch the coast won.",
      "attachesTo": ["annal:57"],
      "addresses": ["p7"],
      "device": "Gubla's jibe that Babil buys what Gubla bled for",
      "adds": ["motive", "texture"],
      "entities": ["empire:e21", "empire:e14", "char:gadmon", "char:gubla", "char:hazru"],
      "newNames": []
    },
    {
      "kind": "inscription",
      "voice": "Nur-Ea's itinerary of the road to Alamut, a clay tablet copied in the scribal school of Babil",
      "confidence": "probable",
      "text": "From Babil to the foot of the mountains, so many double-hours; water at the cistern of the herders. Up the pass, water at the springs below Kirru. Kirru: springs, terraces, a granary to be built. East of Kirru the road goes on toward Parthia; the men of the Oxus have houses at Baghzan and keep armed men there, and their traders ask the way to the river. I told the settlers: wall the houses, raise a shrine, and keep a store, for whoever watches the waters of this road will be visited. A copy of this list given to the traders of Baghzan, at their asking.",
      "attachesTo": ["annal:62", "annal:73"],
      "addresses": ["p8"],
      "device": "Nur-Ea's list of waters handed to the Baghzan traders",
      "adds": ["cause", "person", "texture"],
      "entities": ["empire:e14", "empire:e50", "leader:l120", "char:kirru", "char:baghzan", "char:babil"],
      "newNames": []
    }
  ]
}
