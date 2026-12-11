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

# The meta-annal of the Minoans (`empire:e27`)

Every entry of the annals about the Minoans or known to them, in date order, with the sources found so far (some written for other subjects' annals: one graph joins them). **[WINDOW]** entries are the ones this pass looks at. **[EARLIER]** entries were looked at before (their sources are shown). **[AFTER]** entries are what came next: already known, so explain the window by them, but never expand them.

### `annal:12` c. 1780 BC, Utana, on the north coast of Crete [WINDOW]

In the year the beacon on Mount Ida was first lit, a fleet came over the sea from the east, from the islands and the coast beyond them, and put in on the north shore of Crete. Its captain was Rhadamys. The men who came in it took the coastal plains and the harbours from the hill villages, and the villagers withdrew to the uplands or took service with them. At a sheltered bay Rhadamys founded Utana and made it the seat of his house. He kept the ships manned after the landing, so that the harbours could be held from the sea and the island's coasts watched, and paid for crews, rowers and timber with nearly all the wealth the fleet had carried. A fire was set on the shoulder of Mount Ida to warn Utana of ships coming. In the years that followed, the newcomers took up the hill people's knowledge of olives and vines and set up storerooms and accounts at Utana, and their shipwrights learned to build larger hulls. Ships from Utana were soon seen on the eastern sea.

_Known to: empire:e27._

### `annal:25` c. 1740 BC, Dimai, at the mouths of the river, Egypt [WINDOW]

In the year the young men sailed from Utana, Idomas son of Rhadamys took most of the young men of Utana south across the sea to the mouths of the great river of Egypt. They went in broad-bellied cargo ships, built to carry, not to fight, and they carried no families and almost nothing behind them. They put in at Dimai, a river town of the lords of the lower delta, took it, and carried off its grain and linen. The ships went back to Utana laden, and came again; Idomas held the anchorage at Dimai as a camp for the raiders, and the delta villages around it paid grain to be left alone. Rhadamys, old by then, stayed at Utana, which was left to the old men, the women and the shipwrights. In those years the storekeepers of Utana began to mark their tallies with signs on clay.

_Follows from: annal:12. Known to: empire:e27._

### `annal:30` c. 1718 BC, Abrimu, above the rapids of the river, Nubia [WINDOW]

In the year the cattle came down to Abrimu, herding clans who had driven their cattle between the desert wells and the river for as long as anyone remembered came down to the river in Nubia, above the rapids, and stayed there. Their chief was Rennakh. The banks were farmed by villages of millet and date palms that answered to their own headmen and had paid gifts to the boatmen of Egypt when those came south for gold; Rennakh made them pay to him instead. On a granite island above the rapids, where the river could be waded at low water, he founded the town of Abrimu and made it his seat, and the clans that followed him took the name of the land, Kush. Nearly all the cattle and gold dust the clans had brought went to build the town's walls of mud and stone and to arm the young men who kept the crossing. In the years after, the people of Abrimu learned from the villages to lift river water onto their fields with poles and buckets, and their potters made red bowls blackened at the rim. Downriver lay Egypt, where the men of Utana held Dimai.

_Known to: empire:e69, empire:e27._

### `annal:32` c. 1712 BC, Salmenos and the hold of Zorai, Cyprus; Dimai, Egypt; Utana, Crete; Gubla, Syria [WINDOW]

In the year Teuthis kept the ships, Teuthis, a captain among the raiders of Utana at Dimai, did not bring his ships home. With the crews of several ships, men who had raided the delta under Idomas, he sailed north-east to Cyprus, a fertile island of grain, olives and copper between Crete and the coast of Syria, held by farming villages and copper smelters under chiefs of their own. He seized a bay on the south coast and founded the town of Salmenos there, and on a spur above it he built a stone-walled hold, Zorai, under which the ships were drawn up on the beach. The villages of the hills paid him in copper. Nearly all the grain, linen and plunder the crews had carried out of Egypt was spent on the walls of Zorai and on keeping the crews fed and armed. At Dimai it was said that Teuthis and Idomas had quarrelled over shares of the delta grain; at Utana he was called a thief of ships; it was never settled which was true. From Salmenos his ships took toll from those sailing between the coast of Syria and the west, the cedar boats of Gubla among them. In the years after, the smiths of Salmenos learned to cast copper in heavy flat bars for carrying by sea, and the shipwrights there to rig larger sails.

At Dimai in the same years Idomas walled the anchorage with mud brick and stone and built houses for the raiders; the men took wives from the delta villages, and Dimai became a town of the men of Utana. Rhadamys had died at Utana, where the storekeepers' signs on clay were by then set in order and taught. At Gubla, among the families who had stayed by the cove and those who had come back from Assyria, the dyers learned to draw a purple dye from shellfish of the shore. Gubla's cedar boats now went west under the hold of Zorai.

_Follows from: annal:25, annal:21. Known to: empire:e80, empire:e27, empire:e21._

### `annal:59` c. 1662 BC, the gate of Dimai, Egypt; Abrimu, Nubia; Utana, Crete; Atumbe, Cameroon [WINDOW]

Rennakh had died, and his son Isadu ruled at Abrimu. Idomas had died at Dimai, and Urtanos his son was lord there; in these years new ships came down to Dimai from Utana with young men of Crete, the fleet of Utana was manned again, and Dimai grew in houses, storerooms and walls. In the year of the embassy to Dimai, Isadu sent his brother Ilkaru down the river past the rapids into Egypt with nearly all the young men of Kush. They came as an embassy: some three hundred spearmen walked before the envoys, and behind them came herdsmen, bearers and attendants driving cattle and carrying gold dust, ivory and ebony as gifts, about 2,600 people in all. Urtanos had about 1,950 men at Dimai: some seven hundred crewmen of Utana under arms at the gate and on the quay, and behind them the townsmen of Dimai and men of the delta villages on the walls. Both sides bore spears of bronze and shields of hide, and neither was better armed. The Kushites camped on the fields before the gate. On the first morning, before any gift had been handed over, Ilkaru came up to the gate with the envoys and his spearmen; the crews of Utana came out of the gate all together and fell on them, and the men on the walls came out after. The spearmen were cut down before the gate in a single fight that did not last the morning, and Ilkaru was killed among them. The herdsmen and bearers behind them broke and fled into the marshes and the fields, the cattle ran loose, and the gifts were carried into Dimai. Of all who had come down the river, few came back to Abrimu, and none in any order. The men of Utana had some dead and many wounded, and Dimai was not shaken. At Abrimu it was said that Urtanos had received the embassy only to destroy it; at Dimai, that the Kushites had come as an army dressed as an embassy; it was never settled which. In these years the painters of Utana learned to cover plastered walls with sea creatures.

Far to the west, in the same years, the Bantu who traded at Atumbe in the hills of Cameroon built houses there and stayed, and their young men went armed on the paths; the oil and pots carried to Atumbe and Zarabo brought goats, raffia, kola and gold dust back to Tafara, and Tanzeke's stores grew. Zarabo in Ghana was still visited only by those who walked the paths. The people of Tafara learned to hollow logs into drums that carried word from village to village.

At Abrimu the goldsmiths learned in these years to draw gold into wire. The town was left with old men and boys to keep the crossing above the rapids.

_Follows from: annal:30, annal:32, annal:42. Known to: empire:e69, empire:e27, empire:e40._

### `annal:75` c. 1628 BC, the crossing and the island town of Abrimu, Nubia; Dimai, Egypt [AFTER]

In the year the boats came up to Abrimu, Urtanos, lord of Dimai, laid claim to the river villages of Nubia. Before Rennakh's time those villages had given gifts each year to the boatmen of Egypt; since then they had paid to Abrimu. The scribes of Dimai, who kept their accounts in signs on clay, reckoned the years of gifts unpaid since Rennakh came down to the river and set the sum against the villages and against the king of Kush who had taken them, and Dimai sent a great company up the river to collect it and to take the trade of the rapids. They went in river boats and along the towpaths, about 1,700 people: a few score crewmen of Utana under arms in front, and behind them traders, scribes with their tallies, boatmen, porters and hired men of the delta, with bronze tools, oil, wine, painted jars and cloth. The scribes knew the distances and the landing places, kept count of every jar and every debt, and passed word from boat to boat by horn and flag. The company was to have been led by Urtanos himself, and he did not come. Dorias, captain of the boats, would not go up without him, and the company sat at the landing below the rapids through a season of low water with no word from Dimai. At Dimai it was said afterwards that Urtanos had been kept there by a sickness; at Abrimu, that he had never meant to come; it was never settled which.

Isadu, old now, put everything Kush had into holding the villages: about 850 people in all, a guard of spearmen at the crossing and on the granite island of Abrimu, and behind them the herdsmen of the desert wells with the last herds of Kush, and the gold dust of the royal house, which Isadu gave out to the headmen of the villages so that they would pay nothing to Dimai and sell nothing to the boats. Their spears were fewer than the Cretans' and their shields lighter. In the first year the villages held to Abrimu: they turned the traders away from their landings, would not take the oil or the jars, and drove off the scribes who came to count their fields, and Dorias drew the company back below the rapids.

Then the gifts ran out, and Kush split over them. The herdsmen of the wells, whose cattle had bought the villages, said the river people had eaten their herds and given nothing back; their chief, Nabrit, quarrelled with the king's house over what was left of the gold and took his clans back up to the wells for a season. Isadu gathered them again with the last cattle of the royal herd and brought them back to the crossing.

At last Dorias put everything in. He brought the whole company up through the rapids, landed the goods below the walls of Abrimu, and offered the villages a year's grain on credit against the old debt. The villages took grain from the one and cattle from the other and paid neither. The Cretans seized cattle on the bank for what they were owed, the herdsmen fought them for it at the crossing, and in the fighting the boats were burned at the landing and the stores of Abrimu were plundered. The company of Dimai lost its boats, its goods and its tallies; most of its men were killed at the crossing or died on the long walk down the river, and the rest stayed among the villages and never went home. Dorias was not heard of again. The herdsmen lost their last herds, the spearmen at the crossing were killed or scattered, and Isadu died in those months, with no son of his house to take up the town.

Abrimu was left empty. The clans went back to the desert wells from which Rennakh had brought them, the walls on the granite island fell in, and the river villages above the rapids paid no one. Kush was not spoken of again as a kingdom. The debt was never collected, and by the end no one could have said who owed it. Dimai itself stood, its houses and walls grown, but its best boatmen and scribes had gone up the river and did not come back.

_Follows from: annal:59. Known to: empire:e27, empire:e69._

### `annal:76` c. 1625 BC, Dekmeia, the eastern sea lanes; Utana, Crete; Salmenos, Zorai and Orinna, Cyprus [AFTER]

In the year the ships went out to the islands, Haliar, a captain of Utana, took a squadron of the broad carrying ships of Crete into the sea lanes east of the island, where the boatmen of the islands and the coasting traders carried timber, wine and copper from shore to shore. His crews were young men under arms, with no merchants or settlers among them. He made his station at Dekmeia, a roadstead with water and a beach on a small island in the lanes, and from there the ships of Utana carried cargoes for the island traders and took a share of every cargo that passed. The ships were larger than any the islanders had seen, their hulls painted, their captains steering by courses and stars written down on clay; the island boatmen began to copy their hulls and to ask passage in them. The gem-cutters of Utana learned in these years to cut seal stones from hard stone with the bow drill.

East of the lanes, the lordship of Salmenos came to its end. Teuthis had died, and his son Kerdon held the hold of Zorai and the ships beneath it; the copper of the hill towns came down to Salmenos as tribute, and the ships took toll of the cedar boats of Gubla. In the year Salmenos burned, the hill towns rose under Tamaru, lord of the copper town of Orinna: they stopped the copper, gathered the miners and herdsmen of the hills, and came down on the bay. Kerdon's crews came out against them and were beaten in the fields above Salmenos. The hill men took the hold of Zorai, burned the ships on the beach and the town with them, and Kerdon was killed. The crews who got away put to sea in what boats were left and were not heard of again as a people. Tamaru made Orinna the seat of the island, and from then on the copper of Cyprus went out in the hill lords' own boats. The survivors said that men of Utana from the ships at Dekmeia had given the hill lords bronze and promises; at Utana it was denied; it was never settled. At Utana the year was remembered as the one in which the thieves of ships lost their ships. The cedar boats of Gubla now passed Cyprus without paying toll.

_Follows from: annal:57, annal:59. Known to: empire:e27, empire:e80, empire:e69._

# The ledger (what the annals fixed: binding)

### Calendar
  - Syria: the year Gubla's walls were set (c. 1785 BC).
  - Syria: the year the clans left Gubla (c. 1745 BC).
  - Nubia: the year the cattle came down to Abrimu (c. 1718 BC).
  - Cyprus: the year Teuthis kept the ships (c. 1712 BC).
  - Syria: the year Gadmon went into Assyria (c. 1665 BC).
  - Nubia: the year of the embassy to Dimai (c. 1662 BC).
  - Syria: the year the men of Gubla stayed in Assyria (c. 1630 BC).
  - Nubia: the year the boats came up to Abrimu (c. 1628 BC).
  - Cyprus: the year Salmenos burned (c. 1612 BC).
### Names
- `char:gubla` Gubla: headland town with a sheltered cove on the coast of Syria; Phoenician capital.
- `char:utana` Utana: harbour town on a sheltered bay of Crete's north coast; Minoan capital.
- `char:rhadamys` Rhadamys: captain of the eastern fleet, founder of Utana (prominent c. 1780 BC); died at Utana before c. 1712 BC.
- `char:mount-ida-beacon` the beacon on Mount Ida: warning fire on the mountain's shoulder, Crete.
- `char:year-of-the-ida-beacon` the year the beacon on Mount Ida was first lit: year name, Crete, c. 1780 BC.
- `char:tafara` Tafara: clearing where three paths meet by a stream, Benin; Bantu gathering place and seat.
- `char:idomas` Idomas: son of Rhadamys, leader of the raiders of Utana in Egypt, lord of Dimai (prominent c. 1740 BC).
- `char:dimai` Dimai: river town of the lower delta, Egypt; walled anchorage and town of the men of Utana from c. 1712 BC; strengthened with new ships and men from Utana c. 1665 BC.
- `char:year-the-young-men-sailed` the year the young men sailed from Utana: year name, Crete, c. 1740 BC.
- `char:rennakh` Rennakh: chief of the herding clans who became Kush, founder of Abrimu (prominent c. 1718 BC).
- `char:abrimu` Abrimu: walled town on a granite island above the rapids, at a crossing of the river, Nubia; Kushite capital; plundered and abandoned c. 1622 BC, its walls fallen in.
- `char:year-the-cattle-came-to-abrimu` the year the cattle came down to Abrimu: year name, Nubia, c. 1718 BC.
- `char:teuthis` Teuthis: captain of raiders of Utana who broke away and took Cyprus, founder of Salmenos (prominent c. 1712 BC).
- `char:salmenos` Salmenos: town on a bay of Cyprus's south coast; capital of the Pirate State; burned by the hill men c. 1612 BC.
- `char:zorai` Zorai: stone-walled hold on a spur above Salmenos, ships drawn up beneath, Cyprus; taken by the hill men of Tamaru c. 1612 BC.
- `char:year-teuthis-kept-the-ships` the year Teuthis kept the ships: year name, Cyprus, c. 1712 BC.
- `char:tanzeke` Tanzeke: sister's son of Usenga, chief at Tafara (prominent c. 1690 BC).
- `char:zarabo` Zarabo: forest villages trading kola and gold dust, Ghana.
- `char:atumbe` Atumbe: highland villages trading goats and raffia, Cameroon.
- `char:isadu` Isadu: son of Rennakh, king at Abrimu (prominent c. 1665 BC).
- `char:ilkaru` Ilkaru: brother of Isadu, led the embassy of Kush to Dimai; killed at its gate c. 1662 BC.
- `char:urtanos` Urtanos: son of Idomas, lord of Dimai (prominent c. 1665 BC).
- `event:the-gate-of-dimai` the Gate of Dimai: the destruction of the embassy of Kush before Dimai, Egypt, c. 1662 BC.
- `char:year-of-the-embassy` the year of the embassy to Dimai: year name, Nubia, c. 1662 BC.
- `char:dorias` Dorias: captain of the boats of Dimai, led the company of Dimai up the river to Abrimu; lost there c. 1622 BC.
- `char:nabrit` Nabrit: chief of the herding clans of the desert wells of Kush, who quarrelled with the king's house (prominent c. 1626 BC).
- `event:the-debt-of-abrimu` the Debt of Abrimu: the struggle of the company of Dimai and the house of Kush over the gifts of the river villages, Nubia, c. 1628 to c. 1622 BC; both ruined.
- `char:year-boats-came-to-abrimu` the year the boats came up to Abrimu: year name, Nubia, c. 1628 BC.
- `char:haliar` Haliar: captain of Utana who took the carrying ships into the eastern sea lanes (prominent c. 1625 BC).
- `char:dekmeia` Dekmeia: roadstead with water and a beach on a small island in the sea lanes east of Crete; station of the ships of Utana from c. 1625 BC.
- `char:year-ships-went-to-the-islands` the year the ships went out to the islands: year name, Crete, c. 1625 BC.
- `char:kerdon` Kerdon: son of Teuthis, lord at Salmenos and Zorai; killed c. 1612 BC.
- `char:tamaru` Tamaru: lord of the copper town of Orinna, who led the hill towns of Cyprus against Salmenos; master of the island after (prominent c. 1612 BC). Outside any tracked state.
- `char:orinna` Orinna: copper town in the hills of Cyprus; seat of the island's hill lords from c. 1612 BC.
- `event:the-fall-of-salmenos` the Fall of Salmenos: the rising of the hill towns of Cyprus, the taking of Zorai and the burning of Salmenos, c. 1612 BC.
- `char:year-salmenos-burned` the year Salmenos burned: year name, Cyprus, c. 1612 BC.
### Translations
- Minoans' arrival: a fleet from the eastern islands and coast landing on Crete's north shore; their ships kept manned as a standing fleet.
- Advance in learning (all four peoples, turn 1): Finns, tallies of winters and marks of waters; Babylonians, scribes ordering grain reckoning, field measures and judgments; Phoenicians, cedar boats and written sea tallies; Minoans, storerooms, accounts, olives and vines, larger hulls.
- Advance in learning (turn 2): Bantu, yam clearing, palm oil, kiln-fired pots; Hellenes, bronze casting, boundary stones, the potter's wheel; Oxus, irrigation channels, mud brick, grain stores; Babylonians, the king's judgments written on stone; Phoenicians, (folded into the march; no new craft told); Minoans, signs on clay for tallies; Early Finns, skis and birch-bark boats.
- Advance in learning (turn 3): Kush, lifting water with poles and buckets, black-rimmed red pottery; Australians, ground greenstone axes, stream fish traps, a calendar by flowering trees; Pirate State, copper cast in flat bars for shipping, larger sails; Sea People, houses and storerooms cut in soft rock, salt trade; Minoans, the signs on clay set in order and taught; Phoenicians, purple dye from shellfish; Babylonians, lists of omens; Hellenes, stone weights and balances; Oxus, carts on spoked wheels; Bantu, raffia weaving; Early Finns, comb-marked clay pots.
- Minoans strengthening Dimai (turn 4): new ships and young men from Utana; Utana's fleet manned again.
- Advance in learning (turn 4): Australians, possum-skin cloaks and seed ground on flat stones; Sea People, hulls caulked with pitch and oak keels; Hellenes, fired roof tiles; Early Finns, bast nets with stone sinkers; Pirate State, sailing by night by the stars; Kush, gold drawn into wire; Minoans, plaster walls painted with sea creatures; Bantu, log drums carrying word between villages; Babylonians, tables of the rising of the stars.
- Advance in learning (turn 5): Shang, bronze cast in moulds of many pieces and questions to the ancestors by cracked ox bones; Babylonians, contracts sealed in clay envelopes; Oxus, (several, from Babil, as above); Phoenicians, hulls built on keel and ribs; Minoans, seal stones of hard stone cut with the bow drill; Early Finns, clay tempered with crushed stone fibre; Australians, channels and weirs holding eels in ponds; Bantu, dugout canoes for the forest creeks; Hellenes, walls of great unworked stones fitted without mortar; Sea People, wool woven on looms with hanging weights.
### Origins
- Phoenicians (`empire:e21`): invaders, clans from the south coming up the shore road into Syria (engine's roll kept).
- Minoans (`empire:e27`): invaders, a seaborne people from the eastern islands and coast landing on Crete (engine's roll kept).
- Bantu (`empire:e40`): settled nomads, cattle herders of the grassland edge who came into the forest of Benin and stopped wandering (engine's roll kept).
- Kingdom of Kush (`empire:e69`): settled nomads, cattle clans of the desert wells who came down to the river above the rapids in Nubia and stayed (engine's roll kept).
- Pirate State (`empire:e80`): breakaway, crews of the raiders of Utana in Egypt who broke from Idomas under Teuthis and took Cyprus (engine's roll kept; broke from the Minoans).
### Contests
- `event:the-gate-of-dimai` (c. 1662 BC, Egypt, before the walled town of Dimai), Kingdom of Kush against Minoans; lens: diplomacy. Shape: an embassy with a thin escort of spearmen and a great train of herdsmen, bearers and gifts (about 2,600, nearly all the young men of Kush) camped before a walled town held by about 1,950 (some seven hundred armed crewmen at the gate, townsmen and delta men behind); before any gift was given, the crews sallied all together and the escort was cut down at the gate in one fight of less than a morning; the train fled into the marshes and the gifts were taken; Ilkaru killed. Why: the lens makes the pressing side an embassy whose strength was its train, and the holding side a town with its fighting crews in front; arms equal (bronze spears, hide shields on both sides). Outside their control: nothing on the record; none told. Not an echo of Kalhatu: there the settlers struck first and lost; here the holders struck first and won.
- `event:the-debt-of-abrimu` (c. 1628 to c. 1622 BC, Nubia, at the crossing and island town of Abrimu), Minoans against Kingdom of Kush; lens: trade or debt. Shape: a company of Dimai (about 1,700: a few score armed crewmen in front, traders, scribes, boatmen and porters behind) came up the river to collect the old gifts of the river villages as a debt and take the trade of the rapids; Kush (about 850: spearmen at the crossing, herdsmen with the last herds and the royal gold behind) bought the villages' loyalty with everything it had; the villages first turned the traders away and Dimai drew back; Kush spent its gifts, split, rallied with the royal herd; then Dimai put everything in, grain on credit below the walls; the villages took from both and paid neither, the Cretans seized cattle, the herdsmen fought them at the crossing, boats burned and Abrimu plundered; both sides ruined. Why: the lens makes the pressing side a company of creditors whose strength was its goods and tallies (edge in knowledge: writing, reckoning, known landings, horn and flag signals), the holding side a royal house paying for loyalty. Outside their control: against the Minoans, Urtanos, who was to lead them, never came, and the company waited a season below the rapids (at Dimai said a sickness, at Abrimu that he never meant to come); against Kush, the herdsmen of the wells quarrelled with the king's house over the cattle and gold given away, and Nabrit took his clans off for a season. Not an echo of Kalhatu or Dimai: no side struck first; a slow ruin of credit and gifts ending in a brawl.
### Links
- Minoans (`empire:e27`) and Pirate State (`empire:e80`): kin and feud; the Pirate State's crews are men of Utana who broke away from Idomas at Dimai; Utana holds Teuthis a thief of ships.
- Phoenicians (`empire:e21`) and Pirate State (`empire:e80`): the cedar boats of Gubla paid toll to the ships of Salmenos on the way west, until Salmenos burned (c. 1612 BC).
- Kingdom of Kush (`empire:e69`) and Minoans (`empire:e27`): blood feud since the gate of Dimai (c. 1662 BC), ended in the ruin of both at Abrimu (c. 1622 BC); the clans of the desert wells remember it.

# Who the peoples are

_Rolled when each people entered play; they never change. The annals never use them; sources may, for motives and texture._

## Phoenicians (`empire:e21`)
- What it prizes: learning and new ways: being ahead; its homeland: the land it came from, held at any cost; holding europe (sea)
- **The Island-Holders**: Cities sit on rocks and headlands, one wall from the mainland. _They only feel safe with water between them and the world._
- **The Bargainers with Gods**: Even heaven can be negotiated, and the price is always something dear. _Outsiders call them cruel; they call themselves exact._

## Minoans (`empire:e27`)
- What it prizes: holding land and sea everywhere (sea); its ships: the sea as its road and its pride; its homeland: the land it came from, held at any cost
- **The Lady’s People**: Priestesses and goddesses stand at the centre. _Power in ritual, not in kings._
- **The Drowned**: A volcano and waves strike their coasts. _A disaster later remembered as Atlantis._

## Bantu (`empire:e40`)
- What it prizes: holding africa; its homeland: the land it came from, held at any cost
- **The Great Migration**: Over centuries they spread across half of Africa. _The largest movement of peoples in Africa, made by farmers, not conquerors._
- **The Ancestor-Listeners**: The dead guide the living through dreams and diviners. _Ancestors give wisdom, and sometimes demand sacrifice._

## Kingdom of Kush (`empire:e69`)
- What it prizes: its homeland: the land it came from, held at any cost; holding africa (land); its wonders and treasures: things that outlast their makers; wealth: the treasury and what it buys
- **The Black Pharaohs**: They conquer Egypt and rule it as its pharaohs. _They revived Egypt’s old ways better than Egypt did._
- **The Archers of the Bow-Land**: Their bowmen are famous; their land is called the Land of the Bow. _Feared archers who also built pyramids._

## Pirate State (`empire:e80`)
- What it prizes: holding land and sea everywhere (sea)
- **The Licensed**: A letter from a king makes piracy legal. _Outlaws to one crown, heroes to another._
- **The Brotherhood**: Crews sign articles, elect captains and share loot fairly. _More democratic than the navies that hunted them._

# How the peoples fared

_The engine’s reading of each harvest: whether each people got more of what it prizes, and who rose past whom. Sources may explain it; the annals stay as they are._

- At the end of turn 1:
  - the Phoenicians (`empire:e21`): a proud people falling behind: true to what it prizes, and losing ground anyway
  - the Minoans (`empire:e27`): a golden age: doing what it has always wanted, and thriving on it
- At the end of turn 2:
  - the Phoenicians (`empire:e21`): more of what it prizes: progress; a proud people falling behind: true to what it prizes, and losing ground anyway
  - the Minoans (`empire:e27`): a golden age: doing what it has always wanted, and thriving on it
  - the Bantu (`empire:e40`): a golden age: doing what it has always wanted, and thriving on it
- At the end of turn 3:
  - the Phoenicians (`empire:e21`): more of what it prizes: progress; a proud people falling behind: true to what it prizes, and losing ground anyway
  - the Minoans (`empire:e27`): decline: neither true to what it prized nor gaining; eclipsed through no fault of its own: it stayed the same while others rose past it
  - the Bantu (`empire:e40`): more of what it prizes: all areas in africa; a golden age: doing what it has always wanted, and thriving on it
  - the Kingdom of Kush (`empire:e69`): a golden age: doing what it has always wanted, and thriving on it
  - the Pirate State (`empire:e80`): decline: neither true to what it prized nor gaining
- At the end of turn 4:
  - the Phoenicians (`empire:e21`): a proud people falling behind: true to what it prizes, and losing ground anyway
  - the Minoans (`empire:e27`): a golden age: doing what it has always wanted, and thriving on it
  - the Bantu (`empire:e40`): a golden age: doing what it has always wanted, and thriving on it
  - the Kingdom of Kush (`empire:e69`): a proud people falling behind: true to what it prizes, and losing ground anyway
  - the Pirate State (`empire:e80`): decline: neither true to what it prized nor gaining

# The rulers’ notes

_What the rulers wrote down in those years: the first source of their motives. The players behind them are never named._

- turn 3, the ruler of the Phoenicians and the Kingdom of Kush: I wanted to urbanize but didn't realize assyria is under a revolution which prevents me from doing so.

# Story items so far

_None yet._

# Devices this game’s sources already used

_None yet._

# Realism

Judge **internal logic** only: scale, motives, cause and effect, time and distance, what follows from what in these annals. This is an alternate history: never flag a thing for not matching real history (an anachronism, a people in the wrong place, a craft too early).

# The critique

- `crit:1` (missing, severity 3) at annal:25 to annal:59: A foreign raider camp grows into a walled town in the delta and holds it for some eighty years, and the lords of the lower delta, or any power in Egypt, never once answer. Who ruled Egypt in these years, and why did no one try to take Dimai back?
- `crit:2` (missing, severity 3) at annal:32 to annal:59: Rhadamys dies at Utana, Idomas and then Urtanos are lords at Dimai, and nobody is named as ruling Crete itself. Who held Utana and sent the new ships and young men down to Dimai, and does Utana answer to Dimai or Dimai to Utana?
- `crit:3` (believability, severity 2) at annal:12 to annal:25: Rhadamys spent nearly all his wealth keeping a manned fleet to hold Crete's harbours, yet a generation later most of Utana's young men sail off in unarmed cargo ships and leave the town to old men, women and shipwrights. What became of the standing fleet and the coastal watch, and why did the beacon-guarded harbour risk being left this bare?
- `crit:4` (gap, severity 2) at annal:25 to annal:59: In annal:59 'the fleet of Utana was manned again', but nothing says when or why it stopped being manned, or how a town emptied of its young men in annal:25 had men to send again. What happened at Utana between the raid and the new ships?
- `crit:5` (missing, severity 2) at annal:30 to annal:59: Nothing explains why Isadu sent nearly all the young men of Kush, with rich gifts, the whole length of Egypt to a Cretan town in the delta. What did Kush want from Dimai, and how had Abrimu and Dimai come to deal with each other at all?
- `crit:6` (believability, severity 2) at annal:59: A train of 2,600 people with cattle, gold and ivory walks from above the rapids to the delta mouths, a very long road through all of Egypt, without anyone on the river stopping, taxing or even noticing it. Who let them pass, and how long did that march take?
- `crit:7` (missing, severity 1) at annal:32: Teuthis carries off several ships and their crews from Dimai, and all the annals give is that Utana called him a thief. Did Idomas or Utana try to get the ships back or punish him, and how did losing those crews weaken Dimai?
- `crit:8` (interest, severity 1) at annal:12: The founding of Utana gives the newcomers no gods, rites or customs of their own, only harbours, storerooms and hulls. What set these people apart from any other seafaring settlers?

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
