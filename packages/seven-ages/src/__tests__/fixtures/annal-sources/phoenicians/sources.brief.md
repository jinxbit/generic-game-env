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

# The meta-annal of the Phoenicians (`empire:e21`)

Every entry of the annals about the Phoenicians or known to them, in date order, with the sources found so far (some written for other subjects' annals: one graph joins them). **[WINDOW]** entries are the ones this pass looks at. **[EARLIER]** entries were looked at before (their sources are shown). **[AFTER]** entries are what came next: already known, so explain the window by them, but never expand them.

### `annal:11` c. 1785 BC, Gubla, on the coast of Syria [WINDOW]

In the year Gubla's walls were set, clans from the south, kin to no one on that coast, came up along the shore road and over the passes into Syria with their flocks and their armed men. Their chief was Pumay. They took the coastal plain and the valleys behind it from the villages that held them, and on a headland with a sheltered cove Pumay founded Gubla and made it his seat. The newcomers had more spearmen than the coast had seen together, and spent nearly all the silver and cattle they had brought with them to keep them under arms and to build the walls of Gubla. Within a generation the people of Gubla had learned from the coast folk to cut cedar in the hills, to build boats for it, and to keep written tallies of what went out by sea and what came in. The first cedar boats left the cove of Gubla before Pumay died.

_Known to: empire:e21._

### `annal:21` c. 1745 BC, the wells of Kalhatu, Assyria [WINDOW]

In the year the clans left Gubla, Hannab son of Pumay led nearly all the people of Gubla who could walk east over the hills into Assyria, with their flocks, their families and the few men among them who bore arms. A story spread on the coast that the cedar slopes could no longer feed the clans; it was never settled whether that was why they went. There were about 7,400 of them, men, women and children, against about 3,600 settlers at Kalhatu. The newcomers carried slings, staves and a handful of bronze blades; the men of Kalhatu who stood in front of their families had helmets, axes and spear points cast at Babil, and the families behind them had walls of mud brick plastered with pitch.

For a season Hannab kept the clans in the hills west of the wells and sent only the herdsmen down to water. He let each clan camp and water its flocks apart under its own chief. Nidintu came out against them at once with every man and household of Kalhatu, fell on the westernmost camp, and drove its herdsmen from the wells; the other clans did not come, and that clan lost its flocks and many of its men. The men of Kalhatu, spent, went back behind their walls and gathered themselves to come out again. Before they could, at the end of the dry season, Hannab brought all the clans down together. The settlers broke. Nidintu was killed at the wells, the walls of Kalhatu were pulled down, and its families were scattered south along the river or taken into the clans; of those who had come from Babil none remained there. The people of Gubla took the wells. It was the first time the grain country and the coast met in arms. Sensible people in the old cities said the bitumen country had been taken twice in a generation and kept by neither.

In the years after, the land would not settle. The canals of Kalhatu had been broken in the fighting and the fields lay burned; the pitch pits caught fire and burned for a summer. The villages of the plain, which had served neither the settlers nor the newcomers, shut their gates on both, and hill bands came down to take the flocks. The clans of Gubla could neither feed themselves there nor hold the villages, and by the end of these years they had drawn back toward the hills. No one held Assyria.

_Follows from: annal:19, annal:11, annal:9. Known to: empire:e21, empire:e14._

### `annal:32` c. 1712 BC, Salmenos and the hold of Zorai, Cyprus; Dimai, Egypt; Utana, Crete; Gubla, Syria [WINDOW]

In the year Teuthis kept the ships, Teuthis, a captain among the raiders of Utana at Dimai, did not bring his ships home. With the crews of several ships, men who had raided the delta under Idomas, he sailed north-east to Cyprus, a fertile island of grain, olives and copper between Crete and the coast of Syria, held by farming villages and copper smelters under chiefs of their own. He seized a bay on the south coast and founded the town of Salmenos there, and on a spur above it he built a stone-walled hold, Zorai, under which the ships were drawn up on the beach. The villages of the hills paid him in copper. Nearly all the grain, linen and plunder the crews had carried out of Egypt was spent on the walls of Zorai and on keeping the crews fed and armed. At Dimai it was said that Teuthis and Idomas had quarrelled over shares of the delta grain; at Utana he was called a thief of ships; it was never settled which was true. From Salmenos his ships took toll from those sailing between the coast of Syria and the west, the cedar boats of Gubla among them. In the years after, the smiths of Salmenos learned to cast copper in heavy flat bars for carrying by sea, and the shipwrights there to rig larger sails.

At Dimai in the same years Idomas walled the anchorage with mud brick and stone and built houses for the raiders; the men took wives from the delta villages, and Dimai became a town of the men of Utana. Rhadamys had died at Utana, where the storekeepers' signs on clay were by then set in order and taught. At Gubla, among the families who had stayed by the cove and those who had come back from Assyria, the dyers learned to draw a purple dye from shellfish of the shore. Gubla's cedar boats now went west under the hold of Zorai.

_Follows from: annal:25, annal:21. Known to: empire:e80, empire:e27, empire:e21._

### `annal:55` c. 1670 BC, Mennu and Lagara, Cappadocia; Rakessa, Asia Minor; Hessos, Thracia; Pelatha, Ukraine [WINDOW]

Nalmis had died, and Pirhuwa his son held Lagara. In the year the ships left Mennu for three shores, most of the Sea People came down from the uplands of Cappadocia to Mennu with their wives, children, cattle and seed corn, and put out in the broad carrying ships that had been kept there, three fleets at once, to find land. Those who went were fighting men with their families; nobody stayed behind to send more after them, and Lagara and Mennu were left nearly empty. West, Hamru took one fleet along the coast to Asia Minor and landed at the bay of Rakessa, below the hill towns of the farmers of the western plains; his men took the bay and its fields by force, and the families were put ashore after them. North-west, Parzu took another through the straits to Thracia and beached at Hessos, on a shore held by hill tribes who bred horses and washed gold from the rivers; there too the newcomers fought for the fields they ploughed. North, Rawas crossed the Black Sea with the third fleet to the mouth of a great river in Ukraine and built a stockade at Pelatha, among farmers of the black earth who lived in large villages and herders who drove their flocks along the shore; the farmers paid him in grain. Each fleet held its own shore and sent nothing back to Lagara. Before they sailed, the shipwrights of Mennu had learned to caulk hulls with pitch and to lay keels of oak for heavier loads.

West of the Thracian hills, in the same years, the Hellenes built houses by the grove of Ianna in Epirus: Tessandros, keeper of the hearth after Ianthos, settled a company there with armed young men to guard the pilgrims' road, and the grove became a Hellene village; the traders at Selinoa in Achaea still came and went with the seasons. At Pyrgessa men learned to fire tiles of clay for their roofs. Far to the north, by the rivers of Novgorod, the Finns at Pajuniemi under Mielo raised a palisade and kept armed young men behind it; the furs, wax and honey that passed through it filled the storehouses of Kalmavaara to the roof, while the camps in Karelia, Lapland and Komi were still kept by a few households each. The Finns learned in these years to knot nets of bast weighted with stone sinkers. Pajuniemi now had more armed men than any place of the Finns.

_Follows from: annal:33, annal:38. Known to: empire:e87, empire:e21, empire:e46, empire:e7._

### `annal:57` c. 1665 BC, the gorge of Hazru and the valley villages, Assyria; Gubla, Syria; Salmenos, Cyprus [WINDOW]

Hannab had died, and his son Gadmon was chief at Gubla. In the year Gadmon went into Assyria, Gadmon led the armed men of Gubla east along the road the clans had taken two generations before, past the ruins of Kalhatu, into the bitumen country, which had been held by no one for some fifty years. Hill bands had been taking flocks from the valley villages, and the villages had shut their gates against all comers. Gadmon's men drove the bands off the valley pastures and followed them up into the gorge of Hazru, where the bands turned and fought among the rocks; many men of Gubla were killed there and more were wounded before the bands broke and went back into the hills. After that the villages opened their gates, the canals were cleared and the pitch pits were worked again; but Gadmon built no fort and left no governor, and the villages kept their own headmen. At Gubla some said the men had gone to open the road to the pitch for caulking boats, others that they had gone to clear the way for a settlement that never came; it was never settled which. At Salmenos in these years the ships of Teuthis's people still took toll of the cedar boats of Gubla on the way west, and their captains learned to sail by night, steering by the stars. Assyria lay open again between Gubla, Babil and Lagara, with no one's men in it.

_Follows from: annal:33, annal:32. Known to: empire:e21, empire:e14, empire:e87, empire:e80._

### `annal:62` c. 1655 BC, Babil, Mesopotamia; Kirru, Alamut; Baghzan, Parthia, and Eshmal, Kashmir [WINDOW]

Lishir had died, and Damqi, his grandson, was king at Babil. In the year the Tower of Heaven was finished, Damqi completed at Babil the stepped tower that the kings had raised stage by stage over the god's house: seven stages of baked brick set in bitumen, the highest building in the grain country. It was called Dimtu-shamê, the Tower of Heaven, and the year was named for it. Damqi sat at the gate of Babil himself on the days of judgment and judged by the words written on the stone of Hammurabi, and the river towns called him the shepherd who keeps the straight path. In his years Nur-Ea rose, a scribe of Babil who kept the omens of the sky, who went up to the top of the tower at night to measure the courses of the stars, and who travelled the road to Alamut and back writing down the distances and the waters. Under him the settlers of Kirru in Alamut, who had kept their valley among the hill people for three generations, built walls around their houses, a granary and a shrine, and Kirru became a town. The scribes of Babil learned in these years to reckon the risings of the stars by tables written on clay.

East of Alamut, in the same years, the Oxus clans settled where before they had only traded: in Parthia at Baghzan and in Kashmir at Eshmal they built houses and kept armed men, and the turquoise and wool that passed through them filled the stores of Mazdar, Bahrak's son, at Nishava. The roads to Darzak, Ekhsar and Dolma were still walked only by caravans, and the Oxus men at Baghzan now sat within reach of the road to Alamut.

_Follows from: annal:33, annal:40. Known to: empire:e14, empire:e21, empire:e50._

### `annal:73` c. 1632 BC, Babil, Mesopotamia; Kirru, Alamut; Baghzan, Parthia; Gubla, Syria, and the valley villages, Assyria [AFTER]

In the year the horses of the east came to Babil, caravans of the Oxus came down from Baghzan in Parthia by the mountain road past Kirru, led by Izavan, a horse-trader of Mazdar's clans, with horses, turquoise, lapis and tin. At Babil, where Damqi was old, they sold horses to the king's stables and tin to the bronze-smiths, and took back grain, oil and woven cloth; Apil-ili, a merchant of Babil, lent against their next coming and kept the tablets. The king's house and the temple stores grew richer by the tin and the horses, and Kirru, where the caravans watered, filled its granary. The Oxus took more home than goods: from the scribes of Babil they learned to keep accounts in signs pressed into clay, to measure fields with a knotted rope, to weigh silver by the shekel of Babil and to count the year in twelve months by the moon, and within a generation Nishava had scribes of its own. The scribes of Babil, in these years, learned to seal a contract inside an envelope of clay bearing the witnesses' seals, so that it could not be altered.

West of Babil, in the year the men of Gubla stayed in Assyria, Pidru, son of Gadmon, sent the armed men of Gubla back into the bitumen country, and this time they stayed: they kept guard in the valley villages and at the pitch pits, and more were kept under arms at Gubla, and nearly all the silver of Gubla went to feed and pay them. The shipwrights of Gubla learned in these years to build hulls on a keel and ribs, larger than before. The caravan road to Babil now ran within sight of Gubla's men.

_Follows from: annal:62, annal:57. Known to: empire:e50, empire:e14, empire:e21, empire:e87._

### `annal:84` c. 1615 BC, Lusna, Dacia; Ianna, Epirus; Lagara, Cappadocia; Rakessa, Hessos and Pelatha [AFTER]

In the year of the black springs, the Hellenes of the village by the grove of Ianna went north over the mountains of Epirus into Dacia. Tessandros had died, and the company was led by Kallion, a trader of the village, with priests of the grove and porters carrying bronze pins, axes and painted jars. In the forested hills of Dacia they came to Lusna, where the forest people skimmed black oil from springs in the ground and burned it in their lamps and sealed their baskets and boats with it. The priests set up an oak post at Lusna and said the god of the grove was heard there too; the traders made Lusna their market for the black oil, and the chiefs of the forest people gave their word to sell it to no one else. No Hellene stayed; the company came back over the mountains with the oil each autumn. Selinoa in Achaea was still a market of the seasons. At Pyrgessa men learned in these years to build walls of great unworked stones fitted together without mortar.

East of the Thracian hills, in the same years, the settlements of the Sea People at Rakessa, Hessos and Pelatha had become towns, and each kept armed men of its own; Pirhuwa had died, and Ruwasi his son kept men under arms again at Lagara and manned the ships at Mennu. The women of the Sea People learned to weave wool on upright looms hung with weights of clay. Hessos lay a few days' walk from the road to Lusna.

_Follows from: annal:55. Known to: empire:e46, empire:e87, empire:e21._

# The ledger (what the annals fixed: binding)

### Calendar
  - Syria: the year Gubla's walls were set (c. 1785 BC).
  - Syria: the year the clans left Gubla (c. 1745 BC).
  - Cyprus: the year Teuthis kept the ships (c. 1712 BC).
  - Syria: the year Gadmon went into Assyria (c. 1665 BC).
  - Syria: the year the men of Gubla stayed in Assyria (c. 1630 BC).
  - Cyprus: the year Salmenos burned (c. 1612 BC).
### Names
- `char:kalmavaara` Kalmavaara: pine ridge above the narrows of Mäntyjärvi, Finland; gathering place and storehouse of the Early Finns.
- `char:babil` Babil: town on a rise above the Euphrates, Mesopotamia; Hammurabi's seat, Babylonian capital.
- `char:gubla` Gubla: headland town with a sheltered cove on the coast of Syria; Phoenician capital.
- `char:pumay` Pumay: chief of the southern clans, founder of Gubla (prominent c. 1785 BC); died within the generation, before c. 1760 BC.
- `char:year-gublas-walls-were-set` the year Gubla's walls were set: year name, Syria, c. 1785 BC.
- `char:utana` Utana: harbour town on a sheltered bay of Crete's north coast; Minoan capital.
- `char:rhadamys` Rhadamys: captain of the eastern fleet, founder of Utana (prominent c. 1780 BC); died at Utana before c. 1712 BC.
- `char:pyrgessa` Pyrgessa: town where a valley opens on a plain, Greece; Hellene capital.
- `char:nishava` Nishava: mud-brick town on the new channel of the river, Oxiana; Oxus capital.
- `char:kirru` Kirru: valley of springs and terraces in the mountains of Alamut; Babylonian settlement, a walled town with granary and shrine from c. 1658 BC.
- `char:nidintu` Nidintu: head of the Babylonian settlers at Kalhatu (prominent c. 1748 BC); killed at the wells of Kalhatu c. 1745 BC.
- `char:kalhatu` Kalhatu: settlement by the pitch pits and wells, Assyria; destroyed c. 1745 BC.
- `char:lishir` Lishir: son of Hammurabi, king at Babil after him (prominent c. 1745 BC); old by c. 1708 BC.
- `char:hannab` Hannab: son of Pumay, chief at Gubla, led the clans into Assyria (prominent c. 1745 BC).
- `char:year-the-clans-left-gubla` the year the clans left Gubla: year name, Syria, c. 1745 BC.
- `event:the-wells-of-kalhatu` the Wells of Kalhatu: the coming of the clans of Gubla against the settlers of Kalhatu, Assyria, c. 1745 BC.
- `char:idomas` Idomas: son of Rhadamys, leader of the raiders of Utana in Egypt, lord of Dimai (prominent c. 1740 BC).
- `char:dimai` Dimai: river town of the lower delta, Egypt; walled anchorage and town of the men of Utana from c. 1712 BC; strengthened with new ships and men from Utana c. 1665 BC.
- `char:pajuniemi` Pajuniemi: trading place with the forest people by the rivers of Novgorod; a year-round Finnish village with armed young men from c. 1700 BC, the richest place of the Finns.
- `char:teuthis` Teuthis: captain of raiders of Utana who broke away and took Cyprus, founder of Salmenos (prominent c. 1712 BC).
- `char:salmenos` Salmenos: town on a bay of Cyprus's south coast; capital of the Pirate State; burned by the hill men c. 1612 BC.
- `char:zorai` Zorai: stone-walled hold on a spur above Salmenos, ships drawn up beneath, Cyprus; taken by the hill men of Tamaru c. 1612 BC.
- `char:year-teuthis-kept-the-ships` the year Teuthis kept the ships: year name, Cyprus, c. 1712 BC.
- `char:nalmis` Nalmis: leader of the people from over the sea who took the uplands of Cappadocia, founder of Lagara (prominent c. 1708 BC).
- `char:lagara` Lagara: town among cones of soft rock on the upland river, Cappadocia; Sea People capital.
- `char:mennu` Mennu: beach and anchorage below the mountains of Cappadocia where the Sea People's ships are kept.
- `char:selinoa` Selinoa: market on the strand of the gulf, Achaea; Hellene traders come seasonally.
- `char:ianthos` Ianthos: keeper of the hearth at Zarax, led the Hellene company to Ianna (prominent c. 1700 BC).
- `char:ianna` Ianna: oak grove of the hill people of Epirus, where their god is heard in the leaves; place of pilgrimage and trade.
- `char:bahrak` Bahrak: son of Rausha, leader of the clans at Nishava (prominent c. 1695 BC).
- `char:darzak` Darzak: river crossing and horse market of the herders, Trans-Oxiana.
- `char:ekhsar` Ekhsar: mountain place where hill men dig tin and blue stone, Turkestan.
- `char:baghzan` Baghzan: turquoise market at the foot of the hills, Parthia.
- `char:eshmal` Eshmal: wool-trading place by the lake, Kashmir.
- `char:dolma` Dolma: copper villages, Bihar.
- `char:pirhuwa` Pirhuwa: son of Nalmis, chief at Lagara after him (prominent c. 1670 BC).
- `char:hamru` Hamru: leader of the Sea People fleet that took the bay of Rakessa, Asia Minor (prominent c. 1670 BC).
- `char:rakessa` Rakessa: bay and fields below the hill towns of the western farmers, Asia Minor; settled by force by the Sea People c. 1670 BC.
- `char:parzu` Parzu: leader of the Sea People fleet that beached at Hessos, Thracia (prominent c. 1670 BC).
- `char:hessos` Hessos: shore of the Thracian horse-breeding hill tribes; settled by force by the Sea People c. 1670 BC.
- `char:rawas` Rawas: leader of the Sea People fleet that crossed the Black Sea to Pelatha, Ukraine (prominent c. 1670 BC).
- `char:pelatha` Pelatha: stockade at the mouth of a great river, Ukraine, among the black-earth farmers, who pay it grain.
- `char:year-the-ships-left-mennu` the year the ships left Mennu for three shores: year name, Cappadocia, c. 1670 BC.
- `char:tessandros` Tessandros: keeper of the hearth after Ianthos, settled the Hellene village by the grove of Ianna, Epirus (prominent c. 1668 BC).
- `char:mielo` Mielo: first among the households at Pajuniemi, Novgorod (prominent c. 1668 BC).
- `char:gadmon` Gadmon: son of Hannab, chief at Gubla, led the men of Gubla into Assyria (prominent c. 1665 BC).
- `char:hazru` the gorge of Hazru: rocky gorge leading up from the valley pastures into the hills, Assyria; where the hill bands turned on the men of Gubla c. 1665 BC.
- `char:year-gadmon-went-into-assyria` the year Gadmon went into Assyria: year name, Syria, c. 1665 BC.
- `char:damqi` Damqi: grandson of Lishir, king at Babil, called the shepherd who keeps the straight path (prominent c. 1660 BC).
- `leader:l120` Nur-Ea: scribe of Babil, keeper of the sky omens, measurer of stars and roads, under whom Kirru was walled (prominent c. 1658 BC).
- `char:dimtu-shame` Dimtu-shamê, the Tower of Heaven: stepped tower of seven stages of baked brick over the god's house at Babil, Mesopotamia; finished c. 1655 BC.
- `char:year-the-tower-was-finished` the year the Tower of Heaven was finished: year name, Mesopotamia, c. 1655 BC.
- `char:mazdar` Mazdar: son of Bahrak, leader of the clans at Nishava (prominent c. 1655 BC).
- `char:izavan` Izavan: horse-trader of Mazdar's clans, led the caravans from Baghzan to Babil (prominent c. 1632 BC).
- `char:apil-ili` Apil-ili: merchant of Babil who lent against the caravans of the Oxus and kept the tablets (prominent c. 1632 BC).
- `char:year-horses-came-to-babil` the year the horses of the east came to Babil: year name, Mesopotamia, c. 1632 BC.
- `char:pidru` Pidru: son of Gadmon, chief at Gubla, who kept the men of Gubla in Assyria (prominent c. 1630 BC).
- `char:year-men-of-gubla-stayed` the year the men of Gubla stayed in Assyria: year name, Syria, c. 1630 BC.
- `char:kallion` Kallion: trader of the Hellene village by the grove of Ianna, led the company to Lusna in Dacia (prominent c. 1615 BC).
- `char:lusna` Lusna: black oil springs in the forested hills of Dacia, where the forest people skim rock oil; Hellene market and oak post of the god of Ianna from c. 1615 BC.
- `char:year-of-the-black-springs` the year of the black springs: year name, Greece, c. 1615 BC.
- `char:ruwasi` Ruwasi: son of Pirhuwa, chief at Lagara (prominent c. 1615 BC).
### Translations
- Phoenicians' arrival: southern clans coming up the shore road with flocks and armed men; their wealth is silver and cattle, later cedar.
- Advance in learning (all four peoples, turn 1): Finns, tallies of winters and marks of waters; Babylonians, scribes ordering grain reckoning, field measures and judgments; Phoenicians, cedar boats and written sea tallies; Minoans, storerooms, accounts, olives and vines, larger hulls.
- Advance in learning (turn 2): Bantu, yam clearing, palm oil, kiln-fired pots; Hellenes, bronze casting, boundary stones, the potter's wheel; Oxus, irrigation channels, mud brick, grain stores; Babylonians, the king's judgments written on stone; Phoenicians, (folded into the march; no new craft told); Minoans, signs on clay for tallies; Early Finns, skis and birch-bark boats.
- Advance in learning (turn 3): Kush, lifting water with poles and buckets, black-rimmed red pottery; Australians, ground greenstone axes, stream fish traps, a calendar by flowering trees; Pirate State, copper cast in flat bars for shipping, larger sails; Sea People, houses and storerooms cut in soft rock, salt trade; Minoans, the signs on clay set in order and taught; Phoenicians, purple dye from shellfish; Babylonians, lists of omens; Hellenes, stone weights and balances; Oxus, carts on spoked wheels; Bantu, raffia weaving; Early Finns, comb-marked clay pots.
- The Babylonians' man of travel and learning (`leader:l120`, turn 4): Nur-Ea, scribe of the sky omens who measured stars and roads.
- Advance in learning (turn 5): Shang, bronze cast in moulds of many pieces and questions to the ancestors by cracked ox bones; Babylonians, contracts sealed in clay envelopes; Oxus, (several, from Babil, as above); Phoenicians, hulls built on keel and ribs; Minoans, seal stones of hard stone cut with the bow drill; Early Finns, clay tempered with crushed stone fibre; Australians, channels and weirs holding eels in ponds; Bantu, dugout canoes for the forest creeks; Hellenes, walls of great unworked stones fitted without mortar; Sea People, wool woven on looms with hanging weights.
### Origins
- Early Finns (`empire:e7`): native, the hunting and fishing households of the Finnish lakes (engine's roll kept).
- Babylonians (`empire:e14`): invaders, herding clans out of the western steppe settling the Euphrates grain country (engine's roll kept).
- Phoenicians (`empire:e21`): invaders, clans from the south coming up the shore road into Syria (engine's roll kept).
- Minoans (`empire:e27`): invaders, a seaborne people from the eastern islands and coast landing on Crete (engine's roll kept).
- Hellenes (`empire:e46`): settled nomads, herdsmen of the northern mountains who came down into the valleys of Greece (engine's roll kept).
- Oxus (`empire:e50`): settled nomads, horse clans of the steppe who settled by the new channel of the river in Oxiana (engine's roll kept).
- Australians (`empire:e75`): a junior branch of a neighbouring dynasty, Kirrawin, younger son of the ruling house of the coast people below the Blue Mountains (a people outside any tracked state), who took the mountain clans (engine's roll kept).
- Pirate State (`empire:e80`): breakaway, crews of the raiders of Utana in Egypt who broke from Idomas under Teuthis and took Cyprus (engine's roll kept; broke from the Minoans).
- Sea People (`empire:e87`): invaders, a people of the western coasts and islands who landed by ship at Mennu and fought up into Cappadocia (engine's roll kept).
### Contests
- `event:the-wells-of-kalhatu` (c. 1745 BC, Assyria), Phoenicians against Babylonians; lens: migration. Shape: a people on the move (families and flocks, few armed, twice as many) against a settlement (bronze-armed men before settler families and walls); the settlers struck first with everything, the migrants waited then came down all together, the settlement was destroyed. Why: the lens makes both sides communities rather than armies; Babylonian edge in bronze from Babil. Outside their control: against the Phoenicians, from their own ranks, Hannab's choice to let each clan camp and water apart, so one clan was caught alone. Then the land left out of anyone's hand.
### Links
- Minoans (`empire:e27`) and Pirate State (`empire:e80`): kin and feud; the Pirate State's crews are men of Utana who broke away from Idomas at Dimai; Utana holds Teuthis a thief of ships.
- Phoenicians (`empire:e21`) and Pirate State (`empire:e80`): the cedar boats of Gubla paid toll to the ships of Salmenos on the way west, until Salmenos burned (c. 1612 BC).
- Oxus (`empire:e50`) and Babylonians (`empire:e14`): the caravan road from Baghzan past Kirru to Babil (from c. 1632 BC); debts on tablets at Babil.
- Hellenes (`empire:e46`) and Sea People (`empire:e87`): neighbours across the Thracian hills; Hessos lies a few days from Lusna.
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

## Early Finns (`empire:e7`)
- What it prizes: holding europe (land); holding land and sea everywhere (land); its faith (pantheism) and its spread
- **The Sauna-Folk**: The steam room is for birth, healing and quiet. _Silence and heat shared with strangers._
- **The Forest and Lake People**: Fishing, hunting and trapping in the northern woods. _Isolated by the forest, protected by it._

## Hellenes (`empire:e46`)
- What it prizes: its wonders and treasures: things that outlast their makers; holding land and sea everywhere (sea); its homeland: the land it came from, held at any cost
- **The Arguers in the Square**: Every question is decided by debate in public. _They speak of freedom, and the slaves who do the work have no voice._
- **The Competitors**: Everything is a contest: games, plays, wars, ideas. _Their rivalry made them great and kept them from ever uniting._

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
  - the Early Finns (`empire:e7`): a golden age: doing what it has always wanted, and thriving on it
- At the end of turn 2:
  - the Babylonians (`empire:e14`): more of what it prizes: all areas in asia; a golden age: doing what it has always wanted, and thriving on it
  - the Phoenicians (`empire:e21`): more of what it prizes: progress; a proud people falling behind: true to what it prizes, and losing ground anyway
  - the Minoans (`empire:e27`): a golden age: doing what it has always wanted, and thriving on it
  - the Hellenes (`empire:e46`): a proud people falling behind: true to what it prizes, and losing ground anyway
  - the Oxus (`empire:e50`): a proud people falling behind: true to what it prizes, and losing ground anyway
  - the Early Finns (`empire:e7`): more of what it prizes: all areas in europe, all areas in world; a proud people falling behind: true to what it prizes, and losing ground anyway
- At the end of turn 3:
  - the Babylonians (`empire:e14`): decline: neither true to what it prized nor gaining; eclipsed through no fault of its own: it stayed the same while others rose past it
  - the Phoenicians (`empire:e21`): more of what it prizes: progress; a proud people falling behind: true to what it prizes, and losing ground anyway
  - the Minoans (`empire:e27`): decline: neither true to what it prized nor gaining; eclipsed through no fault of its own: it stayed the same while others rose past it
  - the Hellenes (`empire:e46`): a proud people falling behind: true to what it prizes, and losing ground anyway
  - the Oxus (`empire:e50`): more of what it prizes: all areas in asia; a golden age: doing what it has always wanted, and thriving on it; renown from a new source: all areas in asia
  - the Early Finns (`empire:e7`): decline: neither true to what it prized nor gaining; no longer renowned for: all areas in world
  - the Pirate State (`empire:e80`): decline: neither true to what it prized nor gaining
  - the Sea People (`empire:e87`): a golden age: doing what it has always wanted, and thriving on it
- At the end of turn 4:
  - the Babylonians (`empire:e14`): more of what it prizes: artefacts; a golden age: doing what it has always wanted, and thriving on it; renown from a new source: artefacts; no longer renowned for: all areas in asia
  - the Phoenicians (`empire:e21`): a proud people falling behind: true to what it prizes, and losing ground anyway
  - the Minoans (`empire:e27`): a golden age: doing what it has always wanted, and thriving on it
  - the Hellenes (`empire:e46`): a proud people falling behind: true to what it prizes, and losing ground anyway
  - the Oxus (`empire:e50`): a golden age: doing what it has always wanted, and thriving on it
  - the Early Finns (`empire:e7`): a proud people falling behind: true to what it prizes, and losing ground anyway
  - the Pirate State (`empire:e80`): decline: neither true to what it prized nor gaining
  - the Sea People (`empire:e87`): a proud people falling behind: true to what it prizes, and losing ground anyway

# The rulers’ notes

_What the rulers wrote down in those years: the first source of their motives. The players behind them are never named._

- turn 3, the ruler of the Phoenicians: I wanted to urbanize but didn't realize assyria is under a revolution which prevents me from doing so.

# Story items so far

_None yet._

# Devices this game’s sources already used

_None yet._

# Realism

Judge **internal logic** only: scale, motives, cause and effect, time and distance, what follows from what in these annals. This is an alternate history: never flag a thing for not matching real history (an anachronism, a people in the wrong place, a craft too early).

# The critique

- `crit:1` (believability, severity 3) at annal:11 to annal:21: Gubla is founded by clans with more spearmen than the coast had ever seen, and nearly all its wealth goes to keeping them under arms. Forty years later the same people march out with slings, staves, a handful of bronze blades and only a few armed men. Where did Pumay's spearmen and their weapons go?
- `crit:2` (gap, severity 3) at annal:11 to annal:21: One generation after walling a seat at great cost and starting a cedar trade by sea, nearly everyone in Gubla who can walk leaves it for the dry bitumen country inland. The only reason given is a rumour the entry itself calls unsettled, so a reader asks why a people who prize their homeland and feel safe only by the water would leave both.
- `crit:3` (missing, severity 2) at annal:21 to annal:32: The clans pull back from Assyria 'toward the hills', and the next we hear, some of them are back at Gubla's cove. Nothing tells us what became of Hannab after the failure, who held Gubla while it stood nearly empty, or how the returning clans and those who had stayed lived together again.
- `crit:4` (missing, severity 2) at annal:21: Babil's settlers are killed or scattered and their settlement is pulled down, yet Babil does nothing in this entry or any later one. A reader asks why a king whose people prize holding Asia lets the coast clans destroy his settlement without an answer.
- `crit:5` (missing, severity 2) at annal:32 to annal:57: For more than eighty years Gubla's cedar boats pay toll to Salmenos, and Gubla never answers it: no fight, no bargain, no other route, not even a complaint. Gubla is a people who prize being ahead and live by the sea, yet in this period it sends its armed men inland instead. A reader asks how Gubla saw the toll and why it accepted it.
- `crit:6` (believability, severity 2) at annal:21 to annal:57: Hannab leads the clans as a grown chief in c. 1745 BC, and his own son Gadmon leads the next march eighty years later, in c. 1665 BC. Pidru, Gadmon's son, follows only some thirty-five years after that. The lifespans and generations don't fit: was Gadmon really Hannab's son, or were there chiefs between them?
- `crit:7` (gap, severity 2) at annal:57: Gadmon loses many men at Hazru to clear the valley and then leaves without a fort, a governor or any tribute, and Gubla gains nothing it can point to. The reason is again 'never settled'. A reader asks what the venture was for, and how Gubla's next chief came to think staying was worth all its silver.
- `crit:8` (missing, severity 1) at annal:57 to annal:73: Gubla spends nearly all its silver on armed men twice, at its founding and again under Pidru, but nothing tells us where its wealth comes from in between. The annals never show the cedar, the purple dye or the sea tallies bringing anything back.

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
