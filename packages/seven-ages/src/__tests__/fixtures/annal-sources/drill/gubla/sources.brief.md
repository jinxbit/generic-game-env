# Your task: the sources

The annals are **fixed**: they never change. What can grow is what is known about them: more sources come to light. Write sources for this meta-annal's [WINDOW] entries that answer the critique's points.

**A source explains, never changes.**
- Allowed: motives, people (named, with their place in the story), causes, texture (customs, materials, what it looked like).
- Forbidden: changing an outcome, a date, a number, or who controls what. Never contradict an entry or the ledger. Never move the story past the [AFTER] entries. Use no numerals the annals don't already have.
- Use the [AFTER] entries: a gap is bridged so that the later entry follows from the earlier one.
- If the only answer would change the annals, leave the point unanswered.

**Each source has a type, a voice and a confidence.**
- `kind`: `oral` = oral tradition of the people itself (songs, genealogies, sayings, told long after); `inscription` = an inscription, a clay tally, a seal or a boundary stone of the time; `historian` = a later historian’s commentary, weighing what others said; `rival` = a rival people’s version (only a people the entry was known to).
- `voice`: who keeps it, concretely: which singers, which stone or tablet and where, which later scribe and when.
- `confidence`: `attested` (an inscription or tally that fits the annals exactly), `probable` (fits and is likely), `disputed` (a rival version, a rumour, a later guess; it may disagree with other sources, never with the annals).
- The text is in that voice: a song's line, a tally's dry list, a historian's weighing. 40 to 180 words.

**Fixes come from this game's material.** Each source names its bridging `device` in a few words. Never reuse a device from the list of devices this game already used, and don't reach for a stock device: build from this people's identities, its ledger names and threads, and what the [AFTER] entries show.

**Other peoples' voices.** A source may be another people's: a rival version, a foreign scribe, a neighbour's song. Give that people's `empire:` id as `voiceOf`; it must be a people the entry was known to (its "Known to"). Such a source is filed in that people's annals too, and read by their later passes.

**Story items.** When what a source tells earns a people a lasting story item (a famous victory becomes a tradition; a defeat, an insult or a lost place a grudge; a long contest a rivalry; a gift a debt; a thing learned from neighbours a borrowed custom; a tale told of its origin a myth), name it in `items` (kind, a short name, whose it is). Keep the story items this game already has (listed below) alive: carry them on by their names rather than minting near-copies. At most one new item per source.

**Bookkeeping.** `attachesTo`: the entries it reads with (one, or two for a gap; at least one [WINDOW] entry). `addresses`: the critique points it answers. `adds`: which of motive, person, cause, texture it adds. `entities`: ids it is about, from the meta-annal and ledger, or new `char:<slug>` ids you declare in `newNames` (name and one line). At most 8 sources.

# The meta-annal of Gubla (`char:gubla`)

Every entry of the annals about Gubla, in date order, with the sources found so far (some written for other subjects' annals: one graph joins them). **[WINDOW]** entries are the ones this pass looks at. **[EARLIER]** entries were looked at before (their sources are shown). **[AFTER]** entries are what came next: already known, so explain the window by them, but never expand them.

**This pass drills into a place: Gubla (mostly in the annals of `empire:e21`).** Critique and source the entries as they bear on Gubla: what the place was like, who lived and passed there, what it was for, what was built, kept or lost there, so far as these entries allow. Whatever the sources tell is read by every subject these entries are about: the people, the places, the empires. So a place's story explains the empire's, and must fit everything those annals and sources already say.

### `annal:11` c. 1785 BC, Gubla, on the coast of Syria [WINDOW]

In the year Gubla's walls were set, clans from the south, kin to no one on that coast, came up along the shore road and over the passes into Syria with their flocks and their armed men. Their chief was Pumay. They took the coastal plain and the valleys behind it from the villages that held them, and on a headland with a sheltered cove Pumay founded Gubla and made it his seat. The newcomers had more spearmen than the coast had seen together, and spent nearly all the silver and cattle they had brought with them to keep them under arms and to build the walls of Gubla. Within a generation the people of Gubla had learned from the coast folk to cut cedar in the hills, to build boats for it, and to keep written tallies of what went out by sea and what came in. The first cedar boats left the cove of Gubla before Pumay died.

_Known to: empire:e21._

> Source `source:30` (oral, probable; the adze-songs of the cedar cutters of Gubla, sung on the hill slopes while felling, written down by the temple scribes of the cove long after; written for the empire:e21 annals): Pumay's spears stood thick as cedars, / his silver fed them, his cattle fed them, / and when the walls stood the silver was gone. / Then Pumay said: a spear eats, an adze earns. / The smiths of the cove took the spear points / and beat them into adzes and axes for the slopes. / The spearmen grew grey with cedar dust on their hands; / their sons learned the oar and not the spear. / So when Hannab went east, who carried bronze? / A handful, old men's blades kept over the hearth. / The rest carried staves cut from the cedar their fathers felled.

> Source `source:31` (historian, disputed; Abdi-Milk, a scribe of the temple at Gubla in a later age, weighing the tales told of the going-out; written for the empire:e21 annals): Some say the cedar slopes could no longer feed the clans; I do not find it in the tallies, which show cedar going out by sea in the last years before the going-out as in the first. The singers of the cove tell another thing. A storm took the cedar boats in Hannab's first years, and Hannab went up to the god of the cove to bargain for the sea. The god's price, they say, was the cove itself: that the clans leave it to the god for a span of years, and hold whatever land the god gave them instead. A people who sleep easy only with water at their backs would not walk into the dry country for hunger alone; they would for a price owed. Which tale is true was never settled, and I set both down.

### `annal:21` c. 1745 BC, the wells of Kalhatu, Assyria [WINDOW]

In the year the clans left Gubla, Hannab son of Pumay led nearly all the people of Gubla who could walk east over the hills into Assyria, with their flocks, their families and the few men among them who bore arms. A story spread on the coast that the cedar slopes could no longer feed the clans; it was never settled whether that was why they went. There were about 7,400 of them, men, women and children, against about 3,600 settlers at Kalhatu. The newcomers carried slings, staves and a handful of bronze blades; the men of Kalhatu who stood in front of their families had helmets, axes and spear points cast at Babil, and the families behind them had walls of mud brick plastered with pitch.

For a season Hannab kept the clans in the hills west of the wells and sent only the herdsmen down to water. He let each clan camp and water its flocks apart under its own chief. Nidintu came out against them at once with every man and household of Kalhatu, fell on the westernmost camp, and drove its herdsmen from the wells; the other clans did not come, and that clan lost its flocks and many of its men. The men of Kalhatu, spent, went back behind their walls and gathered themselves to come out again. Before they could, at the end of the dry season, Hannab brought all the clans down together. The settlers broke. Nidintu was killed at the wells, the walls of Kalhatu were pulled down, and its families were scattered south along the river or taken into the clans; of those who had come from Babil none remained there. The people of Gubla took the wells. It was the first time the grain country and the coast met in arms. Sensible people in the old cities said the bitumen country had been taken twice in a generation and kept by neither.

In the years after, the land would not settle. The canals of Kalhatu had been broken in the fighting and the fields lay burned; the pitch pits caught fire and burned for a summer. The villages of the plain, which had served neither the settlers nor the newcomers, shut their gates on both, and hill bands came down to take the flocks. The clans of Gubla could neither feed themselves there nor hold the villages, and by the end of these years they had drawn back toward the hills. No one held Assyria.

_Follows from: annal:19, annal:11, annal:9. Known to: empire:e21, empire:e14._

> Source `source:10` (rival, disputed; A boast-song of the clans of Gubla on the Wells of Kalhatu, sung at Gubla by the sons of the men who came down with Hannab; voice of empire:e21; written for the empire:e14 annals): We came down on the black town. / Its walls were mud and pitch, raised in a season, / for the pitch lay at their feet and the old ditches of the plain wanted only a spade. / Who stood on them? Not men of Babil only: / diggers from the old cities, sent upriver to the pits with ropes on their necks; / boatmen who carried the pitch down; / kin who followed the first company, season after season, for the pitch-wages. / A town of strangers, and no one born in it. / They were many, but we were more, / and Hannab's clans drank at the wells.

> Source `source:11` (oral, probable; The lament for Nidintu, sung in the boatmen's quarter of Babil by families who trace themselves to those who fled Kalhatu, on the day the river runs lowest; written for the empire:e14 annals): Nidintu, your helmet lies in the well. / We came down the river with nothing, to the city of our fathers, / and the city was weeping already: the old king was dead. / Lishir sat in ashes for his father, and heard our word in the same days. / He gave us the boatmen's quarter and the ditches to dig, / but he did not send the spears. / 'Who holds the plain now?' he asked, and no one held it. / 'Gubla is beyond the burned land, at the edge of the sea; / shall I march my levies through fire to reach it?' / The river towns had a new king to swear to, and he held them. / Nidintu, your helmet lies in the well.

> Source `source:30` (oral, probable; the adze-songs of the cedar cutters of Gubla, sung on the hill slopes while felling, written down by the temple scribes of the cove long after; written for the empire:e21 annals): Pumay's spears stood thick as cedars, / his silver fed them, his cattle fed them, / and when the walls stood the silver was gone. / Then Pumay said: a spear eats, an adze earns. / The smiths of the cove took the spear points / and beat them into adzes and axes for the slopes. / The spearmen grew grey with cedar dust on their hands; / their sons learned the oar and not the spear. / So when Hannab went east, who carried bronze? / A handful, old men's blades kept over the hearth. / The rest carried staves cut from the cedar their fathers felled.

> Source `source:31` (historian, disputed; Abdi-Milk, a scribe of the temple at Gubla in a later age, weighing the tales told of the going-out; written for the empire:e21 annals): Some say the cedar slopes could no longer feed the clans; I do not find it in the tallies, which show cedar going out by sea in the last years before the going-out as in the first. The singers of the cove tell another thing. A storm took the cedar boats in Hannab's first years, and Hannab went up to the god of the cove to bargain for the sea. The god's price, they say, was the cove itself: that the clans leave it to the god for a span of years, and hold whatever land the god gave them instead. A people who sleep easy only with water at their backs would not walk into the dry country for hunger alone; they would for a price owed. Which tale is true was never settled, and I set both down.

> Source `source:32` (inscription, attested; a clay tally from the storeroom by the cove of Gubla, kept by the tally-keeper Ittobaal; written for the empire:e21 annals): Tally of the cove, in Ittobaal's hand. Households that stayed by the cove: the old, the sick, the families of the coast folk who first taught the cedar, written here as before. Cedar cut and boats kept by these. Households come back from the east, written in again by name and clan, each beside a household that stayed, to share its fields and its boat until the flocks are made good. Hannab son of Pumay, come back with them, sits by the cove; his share of the cedar as before. No new walls.

> Source `source:33` (oral, probable; the genealogy of the chiefs of Gubla, chanted by the cove singers at the feast of the new boats; written for the empire:e21 annals): Pumay begot Hannab, who went east as a young man and came back grey. / Hannab sat long by the cove, longer than any chief before or after, / and in his old age he took Batnoam, daughter of Ittobaal the tally-keeper, / so that the clans who came back and the cove folk who stayed were one house. / Batnoam bore him Gadmon, the son of his last years, / and the cove said: the old cedar has put out a green shoot. / Hannab died full of days; Gadmon was chief while still young, / and Gadmon begot Pidru in his youth. / No chief stands between them; the singers have counted every name.

> Source `source:34` (rival, disputed; an omen tablet of the scribes of Babil, copied in the reign of Lishir and kept among the lists of omens; voice of empire:e14; written for the empire:e21 annals): If the pitch of the earth burns of itself through a summer, the god has closed that land; who goes into it will not keep it. In the year the men of the coast came down on Kalhatu, the pits of Kalhatu burned through a summer. The king's counsellors weighed the road against the omen and against the grain: the canals of Kalhatu broken, the fields burned, the water gone from the hand of whoever might hold it. The king said: let the coast men eat the burned land. Those of Babil who came back from the river were given fields at home. No army went out.

### `annal:32` c. 1712 BC, Salmenos and the hold of Zorai, Cyprus; Dimai, Egypt; Utana, Crete; Gubla, Syria [WINDOW]

In the year Teuthis kept the ships, Teuthis, a captain among the raiders of Utana at Dimai, did not bring his ships home. With the crews of several ships, men who had raided the delta under Idomas, he sailed north-east to Cyprus, a fertile island of grain, olives and copper between Crete and the coast of Syria, held by farming villages and copper smelters under chiefs of their own. He seized a bay on the south coast and founded the town of Salmenos there, and on a spur above it he built a stone-walled hold, Zorai, under which the ships were drawn up on the beach. The villages of the hills paid him in copper. Nearly all the grain, linen and plunder the crews had carried out of Egypt was spent on the walls of Zorai and on keeping the crews fed and armed. At Dimai it was said that Teuthis and Idomas had quarrelled over shares of the delta grain; at Utana he was called a thief of ships; it was never settled which was true. From Salmenos his ships took toll from those sailing between the coast of Syria and the west, the cedar boats of Gubla among them. In the years after, the smiths of Salmenos learned to cast copper in heavy flat bars for carrying by sea, and the shipwrights there to rig larger sails.

At Dimai in the same years Idomas walled the anchorage with mud brick and stone and built houses for the raiders; the men took wives from the delta villages, and Dimai became a town of the men of Utana. Rhadamys had died at Utana, where the storekeepers' signs on clay were by then set in order and taught. At Gubla, among the families who had stayed by the cove and those who had come back from Assyria, the dyers learned to draw a purple dye from shellfish of the shore. Gubla's cedar boats now went west under the hold of Zorai.

_Follows from: annal:25, annal:21. Known to: empire:e80, empire:e27, empire:e21._

> Source `source:15` (inscription, attested; clay tallies in the signs of Utana, from a burnt storeroom beneath the shrine of the Lady at Utana, the oldest marked in the hand of the keeper of the keys; written for the empire:e27 annals): Grain of Dimai, come in the ships, into the Lady's house: jars, sealed. Linen of Dimai, for the Lady's robes: bales. By the hand of Pasithea, keeper of the Lady's keys. Youths of Utana, grown at the oar-sheds, given to the ships for Dimai: names written. Oars new-cut for the long ships of the harbour: counted. Rowers set to the long ships of the harbour: names written. Oil and wine of the hill villages, for the rowers' bread: jars. Owed to the Lady from the house of Urtanos at Dimai: grain, each year the ships go down. Owed by the Lady to the house of Urtanos: youths, each year the ships go down.

> Source `source:16` (historian, probable; a scribe of the Lady's house at Utana, writing long after on clay copied from the old tallies, weighing what the singers and the men of Dimai each claimed; written for the empire:e27 annals): The men of Dimai said their lords were the heirs of Rhadamys and that Utana was their mother-town, held for them. The singers of Utana say no man ruled Utana after Rhadamys died, for the house of the Lady stood at its centre and the keeper of her keys gave out the grain, the timber and the youths. I judge the singers nearer the truth. Rhadamys was a captain, not a king, and when he died his authority went into the storerooms, not to a son; Idomas his son was already lord at Dimai and never came home. So neither town answered to the other as a servant: Dimai sent grain because the Lady's storerooms fed the yards that built its hulls, and Utana sent youths because Dimai's grain fed the rowers. Each held the other by the belly.

> Source `source:19` (historian, probable; a temple scribe of the marshes of the lower delta, compiling long after from his temple's list of the lords of the river mouths; written for the empire:e27 annals): In those days the lower delta had no single master. The king of Egypt sat far up the river and asked of the marshes only their tribute in his own season; the mouths of the river were shared among lesser lords, each in his town, each at feud with his neighbour over channels and fields. The lord of Dimai had been among the least of them, and when the strangers took his town his neighbours took his villages and called it gain. Nebsenu, lord of the channel towns, hired the oars of Dimai against his rivals and paid them in grain; others did the same. The villages around Dimai paid the strangers less than their own lords had taken. So every lord found the strangers useful to him and dangerous only to someone else, and none would be the one to pay for a siege.

> Source `source:22` (rival, disputed; the articles of the crews of Salmenos, recited at each choosing of a captain under the hold of Zorai and remembered by the survivors' boatmen; voice of empire:e80; written for the empire:e27 annals): We swore on the beach at Dimai: equal shares to every oar, a double share to the captain we choose, and no share to a house across the sea. Idomas took the delta grain for Utana's storerooms and gave the oars the husks. So we chose Teuthis, and we took the long, swift hulls, which were ours by the oath, and left the broad ships to Idomas. He could not follow: his ships were built to carry, not to catch. He walled his camp instead and took wives for the men he had left. At Utana they called us thieves of ships. We called it our shares.

> Source `source:32` (inscription, attested; a clay tally from the storeroom by the cove of Gubla, kept by the tally-keeper Ittobaal; written for the empire:e21 annals): Tally of the cove, in Ittobaal's hand. Households that stayed by the cove: the old, the sick, the families of the coast folk who first taught the cedar, written here as before. Cedar cut and boats kept by these. Households come back from the east, written in again by name and clan, each beside a household that stayed, to share its fields and its boat until the flocks are made good. Hannab son of Pumay, come back with them, sits by the cove; his share of the cedar as before. No new walls.

> Source `source:35` (rival, probable; the articles of the crews of Salmenos, as recited at the election of captains beneath Zorai and remembered by the men of Teuthis's people; voice of empire:e80; written for the empire:e21 annals): Article of the cedar: the boats of Gubla pass under Zorai and pay the share, a fixed share, the same to every captain, taken by vote and not by any one man's greed. No crew burns a Gubla boat nor takes its men; the cedar that pays the share is the cedar our hulls are laid on, and a burned boat brings no cedar next year. The share is weighed in the open, before the men of Gubla, and their tally-keepers write it down as we do. Any crew that takes more than the share loses its own.

> Source `source:38` (historian, probable; a commentator among the later scribes of Utana, weighing what the cedar boatmen of Gubla and the copper traders of Cyprus had told; written for the empire:e80 annals): How did the crews of a few ships bind a whole island? The tellers disagree, but the likeliest answer lies in the copper itself. The smelters of the hills could make metal, but they had no hulls to carry it over the sea. Their chiefs were many, each in his own valley, and none trusted the next. Teuthis did not fight them together. He dealt with each chief in turn: he took the tribute at the beach below Zorai and carried the rest of the chief's copper west with his own cargoes, so that a chief who paid could also sell. A chief who refused found his copper lying unsold in his storeroom while his neighbour's went out to sea. The walls of Zorai frightened no one in the hills; the empty beach did.

> Source `source:39` (oral, probable; the beaching chant of the crews of Salmenos, sung as the ships were hauled up under Zorai, and still sung by their sons' crews long after the founding; written for the empire:e80 annals): Who keeps the ships? The crews say who.
Each hull its captain, chosen at the oar-bench;
each captain a pebble in the keeper's bowl.
Teuthis we chose when we left the river,
Teuthis kept the ships, and so the year was named.
Copper to the wall, grain to the cook-fires,
toll to the beach, and the beach divides it:
a share to the oar, a share to the steering-oar,
a share to the keeper, and no more than a share.
The keeper who takes a double share,
the benches choose again.

> Source `source:40` (rival, disputed; the sayings of the cedar boatmen of Gubla, gathered long after by a scribe of Gubla's harbour shrine; voice of empire:e21; written for the empire:e80 annals): Our boatmen said: Salmenos has the sea's men and the hills' women. They put in there for water and saw it. The crews had brought no wives out of the river, so they took them from the copper villages: a daughter sent down with the copper as surety for her father's word, and married on the beach. Her brothers came down to trade olives and stayed to caulk hulls. Within a lifetime the town spoke the hill tongue in its houses and the sailors' tongue on the beach, and the keepers' children were cousins to the chiefs who paid them. Our boatmen thought it a strange peace: a tribute paid to one's own grandsons.

> Source `source:41` (rival, disputed; the litany of the Lady's shrine at Utana, recited by its priestesses at the turning of the year and kept in the storekeepers' signs on clay; voice of empire:e27; written for the empire:e80 annals): Teuthis, who took the Lady's ships, we give to the sea. No priestess of Utana shall bless a hull of his; no oil of ours shall touch his mast; no son of his shall sit at our feasts. Idomas asked for ships to bring the thieves back. The house of the Lady answered: ships given to the sea, the sea takes back; do not send good hulls after them. Let Dimai keep its walls; let the river keep our men busy. The thief of ships shall lose his ships in the Lady's time, not in ours.

> Source `source:43` (inscription, attested; clay sealings stamped with a spur-and-hull mark, kept with the cedar boats' tallies in the storerooms of Gubla; written for the empire:e80 annals): Tally of the boat of the cedar-cutters, westward. Put in at the beach under Zorai. Water taken. Toll given: cedar planks, cloth of purple. Sealing received, the mark of the hold. Shown to a ship of Salmenos off the cape; passed.
Tally of another boat, westward. Did not put in. Met by a ship of Salmenos at sea; brought to the beach. Toll given, and the purple cloth of the voyage taken besides. Sealing received.

### `annal:57` c. 1665 BC, the gorge of Hazru and the valley villages, Assyria; Gubla, Syria; Salmenos, Cyprus [WINDOW]

Hannab had died, and his son Gadmon was chief at Gubla. In the year Gadmon went into Assyria, Gadmon led the armed men of Gubla east along the road the clans had taken two generations before, past the ruins of Kalhatu, into the bitumen country, which had been held by no one for some fifty years. Hill bands had been taking flocks from the valley villages, and the villages had shut their gates against all comers. Gadmon's men drove the bands off the valley pastures and followed them up into the gorge of Hazru, where the bands turned and fought among the rocks; many men of Gubla were killed there and more were wounded before the bands broke and went back into the hills. After that the villages opened their gates, the canals were cleared and the pitch pits were worked again; but Gadmon built no fort and left no governor, and the villages kept their own headmen. At Gubla some said the men had gone to open the road to the pitch for caulking boats, others that they had gone to clear the way for a settlement that never came; it was never settled which. At Salmenos in these years the ships of Teuthis's people still took toll of the cedar boats of Gubla on the way west, and their captains learned to sail by night, steering by the stars. Assyria lay open again between Gubla, Babil and Lagara, with no one's men in it.

_Follows from: annal:33, annal:32. Known to: empire:e21, empire:e14, empire:e87, empire:e80._

> Source `source:13` (historian, probable; Ilshu-ibni, a scribe of the tablet-house at Babil, in his commentary on the year-names of Damqi, written in a later reign; written for the empire:e14 annals): It is asked why Babil let the men of Gubla walk into Assyria, when they had burned Kalhatu. I find three reasons in the tablets. The old men still remembered Kalhatu, and no king wished to send a levy where the last one had been lost. The treasury of the king's house was going stage by stage into the Tower, and the river towns were bent to its bricks. And the men of Gubla built no fort and left no governor: nothing stood in Assyria that the homeland need fear. When the gorge of Hazru was cleared, the villages worked their pits again and sent pitch down the river in boats, to buy grain at Babil. So the last stages of the Tower were set in it. Thus the clans who burned Kalhatu caulked the house of the god, and the king paid them in barley.

> Source `source:33` (oral, probable; the genealogy of the chiefs of Gubla, chanted by the cove singers at the feast of the new boats; written for the empire:e21 annals): Pumay begot Hannab, who went east as a young man and came back grey. / Hannab sat long by the cove, longer than any chief before or after, / and in his old age he took Batnoam, daughter of Ittobaal the tally-keeper, / so that the clans who came back and the cove folk who stayed were one house. / Batnoam bore him Gadmon, the son of his last years, / and the cove said: the old cedar has put out a green shoot. / Hannab died full of days; Gadmon was chief while still young, / and Gadmon begot Pidru in his youth. / No chief stands between them; the singers have counted every name.

> Source `source:35` (rival, probable; the articles of the crews of Salmenos, as recited at the election of captains beneath Zorai and remembered by the men of Teuthis's people; voice of empire:e80; written for the empire:e21 annals): Article of the cedar: the boats of Gubla pass under Zorai and pay the share, a fixed share, the same to every captain, taken by vote and not by any one man's greed. No crew burns a Gubla boat nor takes its men; the cedar that pays the share is the cedar our hulls are laid on, and a burned boat brings no cedar next year. The share is weighed in the open, before the men of Gubla, and their tally-keepers write it down as we do. Any crew that takes more than the share loses its own.

> Source `source:36` (historian, disputed; Abdi-Milk, scribe of the temple at Gubla in a later age, on the march to Hazru and what came of it; written for the empire:e21 annals): Of why Gadmon went east the tellers never agreed: for the pitch to caulk the boats, or for a settlement that never came. But the men of Gubla reckon with the gods as with merchants, and I read the march so: the dead of Hazru were a price paid, and what is paid for is owed. Gadmon took no tribute and set no governor because the price was paid to the god of the hills, not to the headmen; the valley was owed to Gubla's memory, not to its storeroom. When Pidru heard that horses and tin were coming down the mountain road to Babil, and that the road ran by the valley Gubla had paid for in blood, he would not let a thing bought so dear fall to others. So he sent the men back, and kept them there, and spent the silver.

> Source `source:37` (inscription, probable; a tally of the sea, from the storeroom by the cove of Gubla, of the years of Gadmon; written for the empire:e21 annals): Gone out by sea: cedar beams, cedar planks; wool dyed in the shellfish purple, folded in cedar chests. The share given at Zorai, as written. Come in by sea: silver of the west, by weight; copper in flat bars of Salmenos; oil; linen. Purple cloth sold for silver at the western landings, the cedar for less. Silver put in the chief's store against the needs of the house of Gadmon.

> Source `source:42` (historian, probable; a scribe of Gubla who, long after Gadmon's time, set down the reckonings of the cedar trade from the temple accounts; written for the empire:e80 annals): Why did Gubla, which could send its armed men up the gorge of Hazru, never send them against Zorai? The old reckonings answer as Gubla always answered: by price. A war at sea needed hulls Gubla did not have, against a hold on a spur it could not starve. The toll was known, and it bought more than passage, for the ships of Salmenos let no other raiders work the waters they taxed. Gubla's chiefs swore the toll at the altar as an offering is sworn: a dear price, but exact, and paid. Gadmon's men were for the land, where the pitch lay; the cedar boats were for the sea, and they paid.

> Source `source:44` (historian, probable; a later scribe at Gubla weighing what the cedar boatmen and the hill traders of Cyprus told of Salmenos's second generation; written for the empire:e80 annals): In the second generation of Salmenos the shares grew thin. Boatmen of Gubla had learned to slip past the cape in darkness, and the captain Meneskos, chosen by the benches when the old captains grew grey, answered by taking the ships out by night, steering by the stars. The night crews kept the tolls coming, but the beach saw less of them. Meanwhile the smiths of the hills had watched the bar-moulds of Salmenos for a lifetime and began to cast flat bars at Orinna, so that their copper no longer had to be made fit for the sea in another man's town. The lords of Orinna, cousins to half the town below, asked aloud why their bars should go out in Salmenos hulls at all. No one answered them, and the copper still came down.

### `annal:73` c. 1632 BC, Babil, Mesopotamia; Kirru, Alamut; Baghzan, Parthia; Gubla, Syria, and the valley villages, Assyria [AFTER]

In the year the horses of the east came to Babil, caravans of the Oxus came down from Baghzan in Parthia by the mountain road past Kirru, led by Izavan, a horse-trader of Mazdar's clans, with horses, turquoise, lapis and tin. At Babil, where Damqi was old, they sold horses to the king's stables and tin to the bronze-smiths, and took back grain, oil and woven cloth; Apil-ili, a merchant of Babil, lent against their next coming and kept the tablets. The king's house and the temple stores grew richer by the tin and the horses, and Kirru, where the caravans watered, filled its granary. The Oxus took more home than goods: from the scribes of Babil they learned to keep accounts in signs pressed into clay, to measure fields with a knotted rope, to weigh silver by the shekel of Babil and to count the year in twelve months by the moon, and within a generation Nishava had scribes of its own. The scribes of Babil, in these years, learned to seal a contract inside an envelope of clay bearing the witnesses' seals, so that it could not be altered.

West of Babil, in the year the men of Gubla stayed in Assyria, Pidru, son of Gadmon, sent the armed men of Gubla back into the bitumen country, and this time they stayed: they kept guard in the valley villages and at the pitch pits, and more were kept under arms at Gubla, and nearly all the silver of Gubla went to feed and pay them. The shipwrights of Gubla learned in these years to build hulls on a keel and ribs, larger than before. The caravan road to Babil now ran within sight of Gubla's men.

_Follows from: annal:62, annal:57. Known to: empire:e50, empire:e14, empire:e21, empire:e87._

> Source `source:36` (historian, disputed; Abdi-Milk, scribe of the temple at Gubla in a later age, on the march to Hazru and what came of it; written for the empire:e21 annals): Of why Gadmon went east the tellers never agreed: for the pitch to caulk the boats, or for a settlement that never came. But the men of Gubla reckon with the gods as with merchants, and I read the march so: the dead of Hazru were a price paid, and what is paid for is owed. Gadmon took no tribute and set no governor because the price was paid to the god of the hills, not to the headmen; the valley was owed to Gubla's memory, not to its storeroom. When Pidru heard that horses and tin were coming down the mountain road to Babil, and that the road ran by the valley Gubla had paid for in blood, he would not let a thing bought so dear fall to others. So he sent the men back, and kept them there, and spent the silver.

> Source `source:37` (inscription, probable; a tally of the sea, from the storeroom by the cove of Gubla, of the years of Gadmon; written for the empire:e21 annals): Gone out by sea: cedar beams, cedar planks; wool dyed in the shellfish purple, folded in cedar chests. The share given at Zorai, as written. Come in by sea: silver of the west, by weight; copper in flat bars of Salmenos; oil; linen. Purple cloth sold for silver at the western landings, the cedar for less. Silver put in the chief's store against the needs of the house of Gadmon.

# The ledger (what the annals fixed: binding)

### Calendar
  - Syria: the year Gubla's walls were set (c. 1785 BC).
  - Syria: the year the clans left Gubla (c. 1745 BC).
  - Cyprus: the year Teuthis kept the ships (c. 1712 BC).
  - Syria: the year Gadmon went into Assyria (c. 1665 BC).
  - Syria: the year the men of Gubla stayed in Assyria (c. 1630 BC).
  - Cyprus: the year Salmenos burned (c. 1612 BC).
### Names
- `char:babil` Babil: town on a rise above the Euphrates, Mesopotamia; Hammurabi's seat, Babylonian capital.
- `char:gubla` Gubla: headland town with a sheltered cove on the coast of Syria; Phoenician capital.
- `char:pumay` Pumay: chief of the southern clans, founder of Gubla (prominent c. 1785 BC); died within the generation, before c. 1760 BC.
- `char:year-gublas-walls-were-set` the year Gubla's walls were set: year name, Syria, c. 1785 BC.
- `char:utana` Utana: harbour town on a sheltered bay of Crete's north coast; Minoan capital.
- `char:rhadamys` Rhadamys: captain of the eastern fleet, founder of Utana (prominent c. 1780 BC); died at Utana before c. 1712 BC.
- `char:nishava` Nishava: mud-brick town on the new channel of the river, Oxiana; Oxus capital.
- `char:kirru` Kirru: valley of springs and terraces in the mountains of Alamut; Babylonian settlement, a walled town with granary and shrine from c. 1658 BC.
- `char:nidintu` Nidintu: head of the Babylonian settlers at Kalhatu (prominent c. 1748 BC); killed at the wells of Kalhatu c. 1745 BC.
- `char:kalhatu` Kalhatu: settlement by the pitch pits and wells, Assyria; destroyed c. 1745 BC.
- `char:hannab` Hannab: son of Pumay, chief at Gubla, led the clans into Assyria (prominent c. 1745 BC).
- `char:year-the-clans-left-gubla` the year the clans left Gubla: year name, Syria, c. 1745 BC.
- `event:the-wells-of-kalhatu` the Wells of Kalhatu: the coming of the clans of Gubla against the settlers of Kalhatu, Assyria, c. 1745 BC.
- `char:idomas` Idomas: son of Rhadamys, leader of the raiders of Utana in Egypt, lord of Dimai (prominent c. 1740 BC).
- `char:dimai` Dimai: river town of the lower delta, Egypt; walled anchorage and town of the men of Utana from c. 1712 BC; strengthened with new ships and men from Utana c. 1665 BC.
- `char:teuthis` Teuthis: captain of raiders of Utana who broke away and took Cyprus, founder of Salmenos (prominent c. 1712 BC).
- `char:salmenos` Salmenos: town on a bay of Cyprus's south coast; capital of the Pirate State; burned by the hill men c. 1612 BC.
- `char:zorai` Zorai: stone-walled hold on a spur above Salmenos, ships drawn up beneath, Cyprus; taken by the hill men of Tamaru c. 1612 BC.
- `char:year-teuthis-kept-the-ships` the year Teuthis kept the ships: year name, Cyprus, c. 1712 BC.
- `char:baghzan` Baghzan: turquoise market at the foot of the hills, Parthia.
- `char:gadmon` Gadmon: son of Hannab, chief at Gubla, led the men of Gubla into Assyria (prominent c. 1665 BC).
- `char:hazru` the gorge of Hazru: rocky gorge leading up from the valley pastures into the hills, Assyria; where the hill bands turned on the men of Gubla c. 1665 BC.
- `char:year-gadmon-went-into-assyria` the year Gadmon went into Assyria: year name, Syria, c. 1665 BC.
- `char:damqi` Damqi: grandson of Lishir, king at Babil, called the shepherd who keeps the straight path (prominent c. 1660 BC).
- `char:mazdar` Mazdar: son of Bahrak, leader of the clans at Nishava (prominent c. 1655 BC).
- `char:izavan` Izavan: horse-trader of Mazdar's clans, led the caravans from Baghzan to Babil (prominent c. 1632 BC).
- `char:apil-ili` Apil-ili: merchant of Babil who lent against the caravans of the Oxus and kept the tablets (prominent c. 1632 BC).
- `char:year-horses-came-to-babil` the year the horses of the east came to Babil: year name, Mesopotamia, c. 1632 BC.
- `char:pidru` Pidru: son of Gadmon, chief at Gubla, who kept the men of Gubla in Assyria (prominent c. 1630 BC).
- `char:year-men-of-gubla-stayed` the year the men of Gubla stayed in Assyria: year name, Syria, c. 1630 BC.
### Origins
- Babylonians (`empire:e14`): invaders, herding clans out of the western steppe settling the Euphrates grain country (engine's roll kept).
- Phoenicians (`empire:e21`): invaders, clans from the south coming up the shore road into Syria (engine's roll kept).
- Minoans (`empire:e27`): invaders, a seaborne people from the eastern islands and coast landing on Crete (engine's roll kept).
- Oxus (`empire:e50`): settled nomads, horse clans of the steppe who settled by the new channel of the river in Oxiana (engine's roll kept).
- Pirate State (`empire:e80`): breakaway, crews of the raiders of Utana in Egypt who broke from Idomas under Teuthis and took Cyprus (engine's roll kept; broke from the Minoans).
### Contests
- `event:the-wells-of-kalhatu` (c. 1745 BC, Assyria), Phoenicians against Babylonians; lens: migration. Shape: a people on the move (families and flocks, few armed, twice as many) against a settlement (bronze-armed men before settler families and walls); the settlers struck first with everything, the migrants waited then came down all together, the settlement was destroyed. Why: the lens makes both sides communities rather than armies; Babylonian edge in bronze from Babil. Outside their control: against the Phoenicians, from their own ranks, Hannab's choice to let each clan camp and water apart, so one clan was caught alone. Then the land left out of anyone's hand.
### Links
- Minoans (`empire:e27`) and Pirate State (`empire:e80`): kin and feud; the Pirate State's crews are men of Utana who broke away from Idomas at Dimai; Utana holds Teuthis a thief of ships.
- Phoenicians (`empire:e21`) and Pirate State (`empire:e80`): the cedar boats of Gubla paid toll to the ships of Salmenos on the way west, until Salmenos burned (c. 1612 BC).
- Oxus (`empire:e50`) and Babylonians (`empire:e14`): the caravan road from Baghzan past Kirru to Babil (from c. 1632 BC); debts on tablets at Babil.
- Kingdom of Kush (`empire:e69`) and Minoans (`empire:e27`): blood feud since the gate of Dimai (c. 1662 BC), ended in the ruin of both at Abrimu (c. 1622 BC); the clans of the desert wells remember it.

# Who the peoples are

_Rolled when each people entered play; they never change. The annals never use them; sources may, for motives and texture._

## Babylonians (`empire:e14`)
- What it prizes: holding asia (land); its homeland: the land it came from, held at any cost; its wonders and treasures: things that outlast their makers; wealth: the treasury and what it buys
- **The City of Foreigners**: Built by captives and run by translators. _Nobody born there is in charge, and everyone longs to be elsewhere._
- **The Gardeners**: Plenty is wrung from the desert, terrace by terrace. _Water decides everything, and whoever holds it rules._

## Phoenicians (`empire:e21`)
- What it prizes: learning and new ways: being ahead; its homeland: the land it came from, held at any cost; holding europe (sea)
- **The Island-Holders**: Cities sit on rocks and headlands, one wall from the mainland. _They only feel safe with water between them and the world._
- **The Bargainers with Gods**: Even heaven can be negotiated, and the price is always something dear. _Outsiders call them cruel; they call themselves exact._

## Minoans (`empire:e27`)
- What it prizes: holding land and sea everywhere (sea); its ships: the sea as its road and its pride; its homeland: the land it came from, held at any cost
- **The Lady’s People**: Priestesses and goddesses stand at the centre. _Power in ritual, not in kings._
- **The Drowned**: A volcano and waves strike their coasts. _A disaster later remembered as Atlantis._

## Oxus (`empire:e50`)
- What it prizes: holding asia (land); its homeland: the land it came from, held at any cost
- **The Oasis Farmers**: Canals from the river turn sand into barley fields. _Everything depends on water that keeps shifting._
- **The Bronze Workers**: Fine bronze seals, axes and mirrors are cast in their workshops. _Masterful work, by people without writing._

## Sea People (`empire:e87`)
- What it prizes: its faith (pantheism) and its spread; its homeland: the land it came from, held at any cost
- **The Wave of Ruin**: Great cities burn as they pass: Ugarit, Hattusa, many more. _The end of an age arrives by boat._
- **The Feathered Helmets**: Egyptian walls show them in headdresses of reeds or feathers. _Known to us only through their enemies’ art._

## Pirate State (`empire:e80`)
- What it prizes: holding land and sea everywhere (sea)
- **The Licensed**: A letter from a king makes piracy legal. _Outlaws to one crown, heroes to another._
- **The Brotherhood**: Crews sign articles, elect captains and share loot fairly. _More democratic than the navies that hunted them._

# How the peoples fared

_The engine’s reading of each harvest: whether each people got more of what it prizes, and who rose past whom. Sources may explain it; the annals stay as they are._

- At the end of turn 1:
  - the Babylonians (`empire:e14`): a golden age: doing what it has always wanted, and thriving on it
  - the Phoenicians (`empire:e21`): a proud people falling behind: true to what it prizes, and losing ground anyway
  - the Minoans (`empire:e27`): a golden age: doing what it has always wanted, and thriving on it
- At the end of turn 2:
  - the Babylonians (`empire:e14`): more of what it prizes: all areas in asia; a golden age: doing what it has always wanted, and thriving on it
  - the Phoenicians (`empire:e21`): more of what it prizes: progress; a proud people falling behind: true to what it prizes, and losing ground anyway
  - the Minoans (`empire:e27`): a golden age: doing what it has always wanted, and thriving on it
  - the Oxus (`empire:e50`): a proud people falling behind: true to what it prizes, and losing ground anyway
- At the end of turn 3:
  - the Babylonians (`empire:e14`): decline: neither true to what it prized nor gaining; eclipsed through no fault of its own: it stayed the same while others rose past it
  - the Phoenicians (`empire:e21`): more of what it prizes: progress; a proud people falling behind: true to what it prizes, and losing ground anyway
  - the Minoans (`empire:e27`): decline: neither true to what it prized nor gaining; eclipsed through no fault of its own: it stayed the same while others rose past it
  - the Oxus (`empire:e50`): more of what it prizes: all areas in asia; a golden age: doing what it has always wanted, and thriving on it; renown from a new source: all areas in asia
  - the Pirate State (`empire:e80`): decline: neither true to what it prized nor gaining
  - the Sea People (`empire:e87`): a golden age: doing what it has always wanted, and thriving on it
- At the end of turn 4:
  - the Babylonians (`empire:e14`): more of what it prizes: artefacts; a golden age: doing what it has always wanted, and thriving on it; renown from a new source: artefacts; no longer renowned for: all areas in asia
  - the Phoenicians (`empire:e21`): a proud people falling behind: true to what it prizes, and losing ground anyway
  - the Minoans (`empire:e27`): a golden age: doing what it has always wanted, and thriving on it
  - the Oxus (`empire:e50`): a golden age: doing what it has always wanted, and thriving on it
  - the Pirate State (`empire:e80`): decline: neither true to what it prized nor gaining
  - the Sea People (`empire:e87`): a proud people falling behind: true to what it prizes, and losing ground anyway

# The rulers’ notes

_What the rulers wrote down in those years: the first source of their motives. The players behind them are never named._

- turn 3, the ruler of the Phoenicians: I wanted to urbanize but didn't realize assyria is under a revolution which prevents me from doing so.

# Story items so far

_None yet._

# Devices this game’s sources already used

- boatmen of Egypt kept downriver by the raiders of Utana
- gold dust washed from the herd roads and stored in bull horns
- Dimai's running tally of the villages' unpaid gifts
- a peace walked by a whole age-set behind the gifts
- the gold-wired unstrung bow read as a war sign
- new crews from Utana to be paid, and the claim kept whole
- the royal gold held back as Ilkaru's blood-price
- canal harvests refilling the emptied stores
- steppe sons unfit for the furrow, sent to springs and pitch
- captive diggers and wage-followers swelling Kalhatu
- news of Kalhatu in the king's mourning year
- stamped bricks naming each stage's king
- Gubla's reopened pits selling pitch downriver
- oath of the shared springs; Nur-Ea's wall-line against Baghzan
- the Lady's keeper trading youths for delta grain
- authority passing into the storerooms, not to a son
- the unpaid oars laid up, the raid sent for their bread
- Ida's fire kept by the Lady's women against the wave
- delta lords hiring Dimai's oars against each other
- gold sent to buy the breaking of the villages' tally
- a beast paid at every landing for embassy's passage
- crews' oath of equal shares against the house's share
- tree blazes leaving younger sons waterless
- weir-hook and spear marks on the reckoning post
- bee-tree harvest forcing traders to winter over
- grandchildren hauling for those left on the ridge
- Kalmavaara as the grave-ridge of every household
- grave-keepers' steam vigils becoming the songs of the waters
- steam huts shared with the reindeer folk
- spear bronze beaten into cedar adzes
- Hannab's bargain emptying the cove for its god
- returning households paired by tally with stay-behinds
- Gadmon as son of Hannab's late marriage to the cove folk
- Babil's omen of the burning pitch pits
- Salmenos crews' article fixing the cedar share
- the dead of Hazru reckoned as a price already paid
- purple cloth in cedar chests sold west for silver
- hill copper sold only through Salmenos hulls
- the year-name read as the crews' election of a keeper
- surety-brides sent down with the copper
- the Lady's ban given in place of a war fleet
- the toll sworn at Gubla's altar as an offering-price
- the clay pass-sealing of Zorai
- Orinna's smiths learning the bar-mould

# Realism

Judge **internal logic** only: scale, motives, cause and effect, time and distance, what follows from what in these annals. This is an alternate history: never flag a thing for not matching real history (an anachronism, a people in the wrong place, a craft too early).

# The critique

- `crit:49` (believability, severity 2) at annal:32 to annal:57: Gubla beat its spears into adzes, went east with only a handful of blades, came back with its flocks lost and built 'no new walls'. Yet by annal:57 it fields enough armed men to clear the valley pastures and storm the gorge of Hazru. Where did a town of cedar cutters, dyers and oarsmen get these fighters and their bronze, and who trained them?
- `crit:50` (missing, severity 2) at annal:57: One reason given for the march is pitch to caulk Gubla's boats. But the reopened pits are said to send their pitch down the river to Babil, not over the hills to the cove. Did any pitch ever reach Gubla, and if not, what did Gubla get for its dead at Hazru?
- `crit:51` (missing, severity 2) at annal:32: From this point Gubla's cedar boats go 'west under the hold of Zorai', but the annals never say where they land or who buys the cedar. With Utana feuding with Salmenos and Dimai walled in the delta, a reader would ask which western harbours took Gubla's cedar and purple, and whose silver came back.
- `crit:52` (missing, severity 1) at annal:21 to annal:57: Hill bands raid the valley flocks just after Kalhatu falls and are still doing it eighty years later, and they kill many of Gubla's men at Hazru. Who are they, where do they live, and what became of them after they 'went back into the hills'? Will they come back once Gubla's men leave?
- `crit:53` (missing, severity 1) at annal:11 to annal:32: Gubla is the people's seat, yet the annals never describe it beyond its walls and its cove. The sources lean on a temple, a god of the cove, a tally storeroom and dye works that no entry places in the town. What did Gubla look like, and who lived there besides the clans and the coast folk who taught them the cedar?
- `crit:54` (interest, severity 1) at annal:32: The one thing this entry says about Gubla itself is that 'the dyers learned to draw a purple dye from shellfish'. It is a single generic line, with nothing on who made the dye, where on the shore, or what it meant for a town just rebuilt from its return out of Assyria.

# Reply

Reply with one JSON object only, in this shape:

```json
{
  "sources": [
    {
      "kind": "oral | inscription | historian | rival",
      "voice": "<who keeps it>",
      "confidence": "attested | probable | disputed",
      "text": "<the source, in its voice>",
      "attachesTo": ["annal:<id>"],
      "addresses": ["p1"],
      "device": "<the bridging device, in a few words>",
      "adds": ["motive | person | cause | texture"],
      "entities": ["empire:<id>", "char:<slug>"],
      "newNames": [{ "id": "char:<slug>", "name": "<name>", "about": "<one line>" }],
      "restsOn": ["source:<n> (deeper layers only)"],
      "stance": "builds-on | answers | disputes (deeper layers only)",
      "voiceOf": "empire:<id> (only when it is another people's voice)",
      "items": [{ "kind": "tradition | myth | grudge | rivalry | debt | custom", "name": "<short name>", "of": "empire:<id>" }]
    }
  ]
}
```
