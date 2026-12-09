{
  "points": [
    { "id": "p1", "kind": "gap", "at": ["annal:12", "annal:25"], "severity": 3, "problem": "Utana was founded to hold its harbours and coasts from the sea, yet within a generation nearly all its young men sail off to raid Egypt and leave the town to old men and women. What drove a people that had just won a home to empty it, and why grain and linen in particular?" },
    { "id": "p2", "kind": "missing", "at": ["annal:59"], "severity": 3, "problem": "Isadu sends nearly all the young men of Kush, with cattle, gold, ivory and ebony, as an embassy to Dimai. An embassy for what? A reader cannot tell what Kush wanted from the men of Utana that was worth risking the whole kingdom's youth." },
    { "id": "p3", "kind": "believability", "at": ["annal:59"], "severity": 2, "problem": "The crews of Utana fall on an embassy before a single gift is handed over. Even granting the dispute over intent, what made the defenders strike at that moment, at the gate, on the first morning?" },
    { "id": "p4", "kind": "missing", "at": ["annal:25", "annal:32"], "severity": 2, "problem": "Rhadamys stays at Utana old, then dies, while Idomas and later Urtanos rule at Dimai. Who held Utana itself, kept its storerooms and its fleet, and decided to send new ships and young men south again?" },
    { "id": "p5", "kind": "gap", "at": ["annal:25", "annal:32"], "severity": 2, "problem": "Teuthis takes several crews and sails off, and Utana only calls him a thief of ships. How could a captain carry off whole crews of men sworn to Idomas, and why did Utana do nothing but name him?" },
    { "id": "p6", "kind": "gap", "at": ["annal:30", "annal:59"], "severity": 2, "problem": "Kush and Dimai sit on the same river for two generations with nothing between them, then Kush suddenly marches its youth down to Dimai's gate. What contact, rumour or grievance ran between the rapids and the delta in those years?" },
    { "id": "p7", "kind": "gap", "at": ["annal:59", "annal:75"], "severity": 2, "problem": "Later the scribes of Dimai claim the old gifts the Nubian villages once paid to the boatmen of Egypt. How did a town of Cretan raiders come to think it inherited an Egyptian claim, and to know what had been owed?" }
  ],
  "sources": [
    {
      "kind": "oral",
      "voice": "the pressing songs sung by the women of Utana at the olive vats, written into clay by the storekeepers of Utana generations later",
      "confidence": "probable",
      "text": "Sing the year the sea came up the plain, / the Lady's water, salt on the terraces, / the jars in the low storerooms standing in brine. / The grain was spoiled and the flax lay black. / Then the priestess went up to the fire on Ida / and came down and said: the south has bread. / So the young men took the round-bellied ships, / not the long ships, the ships that carry, / and Idomas son of the old captain stood at the steering oar. / We kept the vats and the old men kept the beacon. / They came back low in the water, grain to the gunwale, / linen for the dead and the living, / and went again, and went again.",
      "attachesTo": ["annal:12", "annal:25"],
      "addresses": ["p1"],
      "device": "salt flood on Utana's plains, the Lady's word from Ida",
      "adds": ["motive", "cause", "texture"],
      "entities": ["empire:e27", "char:utana", "char:idomas", "char:mount-ida-beacon", "char:dimai"],
      "newNames": []
    },
    {
      "kind": "inscription",
      "voice": "a clay tally in the new signs, from a storeroom of the Lady's house at Utana, fired when the storeroom burned long after",
      "confidence": "attested",
      "text": "House of the Lady, Utana. Oil: to the watchers of the fire on Ida. Wine: to the hall of the shipwrights. Timber, pitch: to the long ships, for the rowers. Grain come in the ships from Dimai: into the Lady's store. Linen come from Dimai: to the shrine, for the dead. In the year the old captain was laid in the tomb. Sealed by Asasara, keeper of the Lady's door. Taught to the boys of the storerooms: these signs.",
      "attachesTo": ["annal:32"],
      "addresses": ["p4"],
      "device": "storeroom tallies issued in the priestess's name",
      "adds": ["person", "texture"],
      "entities": ["empire:e27", "char:utana", "char:rhadamys", "char:dimai", "char:asasara"],
      "newNames": [{ "id": "char:asasara", "name": "Asasara", "about": "priestess, keeper of the Lady's door at Utana, who held its storerooms and fleet after Rhadamys died" }]
    },
    {
      "kind": "historian",
      "voice": "a scribe of the Lady's house at Utana, writing on clay long after Salmenos burned, weighing the sayings of Utana against those of Dimai",
      "confidence": "probable",
      "text": "Why was Teuthis called a thief and not a rebel? At Utana the hulls were not a captain's to keep: they were built from the Lady's store and given to her at launching, and a captain only held them by her leave. So the men of Utana did not say he had defied Idomas; they said he had stolen from the Lady. As for how he carried the crews: in the delta camps the crews shared out the grain by lots among themselves and named their own captains, and Teuthis had their voices. Some say he was cheated in the shares, some that he cheated. Utana sent no ships after him because it had none to spare and no young men to row them; its youth were at Dimai.",
      "attachesTo": ["annal:25", "annal:32"],
      "addresses": ["p5"],
      "device": "hulls dedicated to the Lady, crews choosing captains by voice",
      "adds": ["cause", "motive", "texture"],
      "entities": ["empire:e27", "empire:e80", "char:teuthis", "char:idomas", "char:utana", "char:salmenos"],
      "newNames": []
    },
    {
      "kind": "rival",
      "voice": "the songs of the herding clans at the desert wells of Kush, sung long after Abrimu emptied, as later travellers heard them",
      "confidence": "disputed",
      "text": "The boats of the sea-men came up to the rapids in Isadu's time, asking at the landings, as the boatmen of Egypt had asked. The villages told Abrimu. Isadu said: they think us herdsmen to be taxed; let them see a king. So he gave Ilkaru the gold of the house and the tusks and the black wood, and every young man who could carry a spear, that the lord of Dimai might count us and bargain for the river as one lord with another, and the gifts would be the price of peace on the water. We walked behind the gifts singing. Urtanos counted us from his walls. He took the gifts, and he took the young men with them.",
      "attachesTo": ["annal:30", "annal:59"],
      "addresses": ["p2", "p6"],
      "device": "Isadu's wish to bargain as a king, not be taxed as herdsmen",
      "adds": ["motive", "cause"],
      "entities": ["empire:e69", "empire:e27", "char:isadu", "char:ilkaru", "char:urtanos", "char:abrimu", "char:dimai", "event:the-gate-of-dimai"],
      "newNames": []
    },
    {
      "kind": "oral",
      "voice": "sayings of the quay at Dimai, kept by the households the crewmen of Utana founded with their delta wives",
      "confidence": "disputed",
      "text": "At Dimai a stranger's gift was taken only at the threshold, after the priestess of the Lady had poured at the gate and named the giver; a gift taken before that bound the taker to the giver. So the crews stood at the gate waiting for the pouring. Ilkaru did not wait. He came up with all his spears before the priestess had come down, and the crews said: he comes to put the Lady under him. Some on the quay said afterwards that the Kushites did not know the rite; the old crewmen said they knew it well enough. Urtanos did not hold the crews back, and some say he had told them not to.",
      "attachesTo": ["annal:59"],
      "addresses": ["p3"],
      "device": "the Lady's threshold pouring before a gift is taken",
      "adds": ["cause", "texture", "motive"],
      "entities": ["empire:e27", "char:dimai", "char:ilkaru", "char:urtanos", "event:the-gate-of-dimai"],
      "newNames": []
    },
    {
      "kind": "inscription",
      "voice": "a clay tablet from the scribes' room at Dimai, copied in the signs of Utana from the old rolls of the delta lords found in the town when Idomas took it",
      "confidence": "probable",
      "text": "Copied from the rolls of the lords of the lower delta, kept at Dimai before the men of Utana. The villages of millet and palms above the rapids: to the boatmen of the lord, when they come south for gold, gifts each year. Dates. Millet. Hides. Gold dust in reeds. Since the herdsmen came down to the river: nothing received. Set down for the lord of Dimai, who holds the house and the rolls of the lords before him. Read to Urtanos.",
      "attachesTo": ["annal:59", "annal:75"],
      "addresses": ["p7", "p6"],
      "device": "the delta lords' gift rolls, taken with the town and recopied",
      "adds": ["cause", "texture"],
      "entities": ["empire:e27", "char:dimai", "char:urtanos", "char:idomas", "char:rennakh", "event:the-debt-of-abrimu"],
      "newNames": []
    }
  ]
}
