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

# The meta-annal of the Babylonians (`empire:e14`)

Every entry of the annals about the Babylonians or known to them, in date order, with the sources found so far (some written for other subjects' annals: one graph joins them). **[WINDOW]** entries are the ones this pass looks at. **[EARLIER]** entries were looked at before (their sources are shown). **[AFTER]** entries are what came next: already known, so explain the window by them, but never expand them.

### `annal:9` c. 1792 BC, Babil, on the Euphrates, Mesopotamia [WINDOW]

In these years herding clans out of the western steppe came down to the Euphrates and settled among the old cities of the grain country. They took the river towns one after another, by arms where the gates were shut and by oath where they were opened. Among their chiefs the house of Hammurabi gained the upper hand. In the year Hammurabi ascended the throne of his father, he gathered the clan levies and the spearmen of the towns that had sworn to him, and made himself master of the land between the rivers as far as its old kingdoms would let him. On a rise above the river he founded the town of Babil and set his seat there. North of it, where the road from the steppe meets the canals, he raised the walled fort of Dur-Nabium, so that no other clan could come down the way his own had come. The granaries of the conquered towns were emptied to pay for the walls, the levies and the canal works, and little was left in the king's stores when they were done. Scribes from the old cities were taken into his household, and under them the reckoning of grain, the measuring of fields and the writing of judgments were set in order at Babil. Some in the old cities said the scribes served the newcomers only for their bread. The year after Dur-Nabium was finished was named for it.

_Known to: empire:e14._

### `annal:19` c. 1748 BC, the valley of Kirru, Alamut, and Kalhatu, Assyria [WINDOW]

In the fortieth year of Hammurabi, families of the grain country went out from Mesopotamia with their oxen, seed and tools to two lands next to it. One company, under Kidin-Sin, went up into the mountains of Alamut to the valley of Kirru, where there were springs and terraces, among hill people who held to no king; they settled there, herdsmen and farmers together, and Kirru was counted among the king's lands. Another went north up the river into Assyria, where pitch welled out of the ground, and settled at Kalhatu beside the pits, under Nidintu, who had a few men in bronze helmets from the smiths of Babil. Hammurabi died in the years after, and his son Lishir sat in his place at Babil, where the king's judgments were by then written on stone and set up for all to read. The fields of Kalhatu lay open to the west, on the road down from Syria.

_Follows from: annal:9. Known to: empire:e14._

### `annal:21` c. 1745 BC, the wells of Kalhatu, Assyria [WINDOW]

In the year the clans left Gubla, Hannab son of Pumay led nearly all the people of Gubla who could walk east over the hills into Assyria, with their flocks, their families and the few men among them who bore arms. A story spread on the coast that the cedar slopes could no longer feed the clans; it was never settled whether that was why they went. There were about 7,400 of them, men, women and children, against about 3,600 settlers at Kalhatu. The newcomers carried slings, staves and a handful of bronze blades; the men of Kalhatu who stood in front of their families had helmets, axes and spear points cast at Babil, and the families behind them had walls of mud brick plastered with pitch.

For a season Hannab kept the clans in the hills west of the wells and sent only the herdsmen down to water. He let each clan camp and water its flocks apart under its own chief. Nidintu came out against them at once with every man and household of Kalhatu, fell on the westernmost camp, and drove its herdsmen from the wells; the other clans did not come, and that clan lost its flocks and many of its men. The men of Kalhatu, spent, went back behind their walls and gathered themselves to come out again. Before they could, at the end of the dry season, Hannab brought all the clans down together. The settlers broke. Nidintu was killed at the wells, the walls of Kalhatu were pulled down, and its families were scattered south along the river or taken into the clans; of those who had come from Babil none remained there. The people of Gubla took the wells. It was the first time the grain country and the coast met in arms. Sensible people in the old cities said the bitumen country had been taken twice in a generation and kept by neither.

In the years after, the land would not settle. The canals of Kalhatu had been broken in the fighting and the fields lay burned; the pitch pits caught fire and burned for a summer. The villages of the plain, which had served neither the settlers nor the newcomers, shut their gates on both, and hill bands came down to take the flocks. The clans of Gubla could neither feed themselves there nor hold the villages, and by the end of these years they had drawn back toward the hills. No one held Assyria.

_Follows from: annal:19, annal:11, annal:9. Known to: empire:e21, empire:e14._

### `annal:33` c. 1708 BC, Mennu and Lagara, Cappadocia; Babil, Mesopotamia [WINDOW]

In the year of the black ships at Mennu, a people from across the sea, from the coasts and islands to the west, came in a fleet of oared ships to the shore below the mountains of Cappadocia, beached them at Mennu, and went up the river valleys into the uplands. Their leader was Nalmis. The uplands belonged to villages of herdsmen and to small lords who held the passes and the salt pans; the newcomers fought their way up through them and took the plateau where the river ran between cones of soft rock. There Nalmis founded the town of Lagara and made it his seat, and the crews at Mennu were kept manned and armed. Nearly all the bronze, plunder and stores the newcomers had brought over the sea went in the fighting and in keeping both the town and the ships. In the years after, the people of Lagara learned to cut houses and storerooms into the soft rock, and to carry salt down to the shore for trade.

South-east, beyond the mountains, Lishir, old by then, called up men from the river towns to Babil in these years. A note of the king's, kept at Babil, says he had meant to found a town in Assyria and did not, finding the land still out of anyone's hand; the levy stayed at Babil. The scribes there began in these years to set down lists of omens and their meanings. Assyria lay between Lagara and Babil, held by no one; the settlers of Kirru in Alamut still kept their valley.

_Follows from: annal:21, annal:19. Known to: empire:e87, empire:e14._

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

# The ledger (what the annals fixed: binding)

### Calendar
  - Mesopotamia: the year Hammurabi ascended the throne of his father (c. 1792 BC); the year after Dur-Nabium was finished was named the year of Dur-Nabium (c. 1785 BC).
  - Mesopotamia: the fortieth year of Hammurabi (c. 1748 BC).
  - Cyprus: the year Teuthis kept the ships (c. 1712 BC).
  - Mesopotamia: the year the Tower of Heaven was finished (c. 1655 BC).
  - Mesopotamia: the year the horses of the east came to Babil (c. 1632 BC).
  - Cyprus: the year Salmenos burned (c. 1612 BC).
### Names
- `char:babil` Babil: town on a rise above the Euphrates, Mesopotamia; Hammurabi's seat, Babylonian capital.
- `char:dur-nabium` Dur-Nabium: walled fort north of Babil where the steppe road meets the canals, Mesopotamia.
- `char:year-hammurabi-ascended` the year Hammurabi ascended the throne of his father: year name, Mesopotamia, c. 1792 BC.
- `char:year-of-dur-nabium` the year of Dur-Nabium: year name, Mesopotamia, c. 1785 BC.
- `leader:l15` Hammurabi: king of the Babylonians at Babil (prominent c. 1792 BC); died c. 1745 BC.
- `char:gubla` Gubla: headland town with a sheltered cove on the coast of Syria; Phoenician capital.
- `char:nishava` Nishava: mud-brick town on the new channel of the river, Oxiana; Oxus capital.
- `char:fortieth-year-of-hammurabi` the fortieth year of Hammurabi: year name, Mesopotamia, c. 1748 BC.
- `char:kidin-sin` Kidin-Sin: leader of the Babylonian settlers in Alamut (prominent c. 1748 BC).
- `char:kirru` Kirru: valley of springs and terraces in the mountains of Alamut; Babylonian settlement, a walled town with granary and shrine from c. 1658 BC.
- `char:nidintu` Nidintu: head of the Babylonian settlers at Kalhatu (prominent c. 1748 BC); killed at the wells of Kalhatu c. 1745 BC.
- `char:kalhatu` Kalhatu: settlement by the pitch pits and wells, Assyria; destroyed c. 1745 BC.
- `char:lishir` Lishir: son of Hammurabi, king at Babil after him (prominent c. 1745 BC); old by c. 1708 BC.
- `char:hannab` Hannab: son of Pumay, chief at Gubla, led the clans into Assyria (prominent c. 1745 BC).
- `char:year-the-clans-left-gubla` the year the clans left Gubla: year name, Syria, c. 1745 BC.
- `event:the-wells-of-kalhatu` the Wells of Kalhatu: the coming of the clans of Gubla against the settlers of Kalhatu, Assyria, c. 1745 BC.
- `char:teuthis` Teuthis: captain of raiders of Utana who broke away and took Cyprus, founder of Salmenos (prominent c. 1712 BC).
- `char:salmenos` Salmenos: town on a bay of Cyprus's south coast; capital of the Pirate State; burned by the hill men c. 1612 BC.
- `char:nalmis` Nalmis: leader of the people from over the sea who took the uplands of Cappadocia, founder of Lagara (prominent c. 1708 BC).
- `char:lagara` Lagara: town among cones of soft rock on the upland river, Cappadocia; Sea People capital.
- `char:mennu` Mennu: beach and anchorage below the mountains of Cappadocia where the Sea People's ships are kept.
- `char:year-of-the-black-ships-at-mennu` the year of the black ships at Mennu: year name, Cappadocia, c. 1708 BC.
- `char:bahrak` Bahrak: son of Rausha, leader of the clans at Nishava (prominent c. 1695 BC).
- `char:darzak` Darzak: river crossing and horse market of the herders, Trans-Oxiana.
- `char:ekhsar` Ekhsar: mountain place where hill men dig tin and blue stone, Turkestan.
- `char:baghzan` Baghzan: turquoise market at the foot of the hills, Parthia.
- `char:eshmal` Eshmal: wool-trading place by the lake, Kashmir.
- `char:dolma` Dolma: copper villages, Bihar.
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
### Translations
- Babylonians' arrival: herding clans from the western steppe settling the grain country and taking its towns; their wealth is the granaries of the river towns.
- Advance in learning (all four peoples, turn 1): Finns, tallies of winters and marks of waters; Babylonians, scribes ordering grain reckoning, field measures and judgments; Phoenicians, cedar boats and written sea tallies; Minoans, storerooms, accounts, olives and vines, larger hulls.
- Advance in learning (turn 2): Bantu, yam clearing, palm oil, kiln-fired pots; Hellenes, bronze casting, boundary stones, the potter's wheel; Oxus, irrigation channels, mud brick, grain stores; Babylonians, the king's judgments written on stone; Phoenicians, (folded into the march; no new craft told); Minoans, signs on clay for tallies; Early Finns, skis and birch-bark boats.
- Advance in learning (turn 3): Kush, lifting water with poles and buckets, black-rimmed red pottery; Australians, ground greenstone axes, stream fish traps, a calendar by flowering trees; Pirate State, copper cast in flat bars for shipping, larger sails; Sea People, houses and storerooms cut in soft rock, salt trade; Minoans, the signs on clay set in order and taught; Phoenicians, purple dye from shellfish; Babylonians, lists of omens; Hellenes, stone weights and balances; Oxus, carts on spoked wheels; Bantu, raffia weaving; Early Finns, comb-marked clay pots.
- The great monument of the Babylonians (turn 4): Dimtu-shamê, the Tower of Heaven, stepped tower of baked brick at Babil.
- Just rule among the Babylonians (turn 4): Damqi judging in person at the gate of Babil by the words on Hammurabi's stone; called the shepherd who keeps the straight path.
- The Babylonians' man of travel and learning (`leader:l120`, turn 4): Nur-Ea, scribe of the sky omens who measured stars and roads.
- Advance in learning (turn 4): Australians, possum-skin cloaks and seed ground on flat stones; Sea People, hulls caulked with pitch and oak keels; Hellenes, fired roof tiles; Early Finns, bast nets with stone sinkers; Pirate State, sailing by night by the stars; Kush, gold drawn into wire; Minoans, plaster walls painted with sea creatures; Bantu, log drums carrying word between villages; Babylonians, tables of the rising of the stars.
- Advance in learning (turn 5): Shang, bronze cast in moulds of many pieces and questions to the ancestors by cracked ox bones; Babylonians, contracts sealed in clay envelopes; Oxus, (several, from Babil, as above); Phoenicians, hulls built on keel and ribs; Minoans, seal stones of hard stone cut with the bow drill; Early Finns, clay tempered with crushed stone fibre; Australians, channels and weirs holding eels in ponds; Bantu, dugout canoes for the forest creeks; Hellenes, walls of great unworked stones fitted without mortar; Sea People, wool woven on looms with hanging weights.
### Origins
- Babylonians (`empire:e14`): invaders, herding clans out of the western steppe settling the Euphrates grain country (engine's roll kept).
- Phoenicians (`empire:e21`): invaders, clans from the south coming up the shore road into Syria (engine's roll kept).
- Oxus (`empire:e50`): settled nomads, horse clans of the steppe who settled by the new channel of the river in Oxiana (engine's roll kept).
- Pirate State (`empire:e80`): breakaway, crews of the raiders of Utana in Egypt who broke from Idomas under Teuthis and took Cyprus (engine's roll kept; broke from the Minoans).
- Sea People (`empire:e87`): invaders, a people of the western coasts and islands who landed by ship at Mennu and fought up into Cappadocia (engine's roll kept).
### Contests
- `event:the-wells-of-kalhatu` (c. 1745 BC, Assyria), Phoenicians against Babylonians; lens: migration. Shape: a people on the move (families and flocks, few armed, twice as many) against a settlement (bronze-armed men before settler families and walls); the settlers struck first with everything, the migrants waited then came down all together, the settlement was destroyed. Why: the lens makes both sides communities rather than armies; Babylonian edge in bronze from Babil. Outside their control: against the Phoenicians, from their own ranks, Hannab's choice to let each clan camp and water apart, so one clan was caught alone. Then the land left out of anyone's hand.
### Links
- Minoans (`empire:e27`) and Pirate State (`empire:e80`): kin and feud; the Pirate State's crews are men of Utana who broke away from Idomas at Dimai; Utana holds Teuthis a thief of ships.
- Phoenicians (`empire:e21`) and Pirate State (`empire:e80`): the cedar boats of Gubla paid toll to the ships of Salmenos on the way west, until Salmenos burned (c. 1612 BC).
- Oxus (`empire:e50`) and Babylonians (`empire:e14`): the caravan road from Baghzan past Kirru to Babil (from c. 1632 BC); debts on tablets at Babil.
- Hellenes (`empire:e46`) and Sea People (`empire:e87`): neighbours across the Thracian hills; Hessos lies a few days from Lusna.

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
- At the end of turn 2:
  - the Babylonians (`empire:e14`): more of what it prizes: all areas in asia; a golden age: doing what it has always wanted, and thriving on it
  - the Phoenicians (`empire:e21`): more of what it prizes: progress; a proud people falling behind: true to what it prizes, and losing ground anyway
  - the Oxus (`empire:e50`): a proud people falling behind: true to what it prizes, and losing ground anyway
- At the end of turn 3:
  - the Babylonians (`empire:e14`): decline: neither true to what it prized nor gaining; eclipsed through no fault of its own: it stayed the same while others rose past it
  - the Phoenicians (`empire:e21`): more of what it prizes: progress; a proud people falling behind: true to what it prizes, and losing ground anyway
  - the Oxus (`empire:e50`): more of what it prizes: all areas in asia; a golden age: doing what it has always wanted, and thriving on it; renown from a new source: all areas in asia
  - the Pirate State (`empire:e80`): decline: neither true to what it prized nor gaining
  - the Sea People (`empire:e87`): a golden age: doing what it has always wanted, and thriving on it
- At the end of turn 4:
  - the Babylonians (`empire:e14`): more of what it prizes: artefacts; a golden age: doing what it has always wanted, and thriving on it; renown from a new source: artefacts; no longer renowned for: all areas in asia
  - the Phoenicians (`empire:e21`): a proud people falling behind: true to what it prizes, and losing ground anyway
  - the Oxus (`empire:e50`): a golden age: doing what it has always wanted, and thriving on it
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

- `crit:1` (missing, severity 3) at annal:21 to annal:33: Babil's own colony at Kalhatu is destroyed, its leader killed and its families scattered or taken into the clans, and Babil does nothing: no answer, no lament, no word of the survivors who fled south along the river. Lishir only thinks of a town in Assyria almost forty years later. A reader asks how the king took the loss of his settlers and his bronze, and why he never moved against Gubla.
- `crit:2` (gap, severity 2) at annal:9 to annal:19: More than forty years pass between the founding of Babil and Dur-Nabium, with the stores left empty, and the fortieth year of Hammurabi, when the kingdom can suddenly send out two companies of settlers, arm some of them in bronze, and has its judgments written on stone. How did an emptied kingdom recover, and what happened in all those years?
- `crit:3` (missing, severity 2) at annal:19: Families leave the grain country with oxen and seed for a mountain valley among kingless hill people and for an open plain on the road from Syria, and nothing says why: land hunger, the king's order, the clans' herding past? A reader asks what pushed or pulled them, and why two lands at once.
- `crit:4` (believability, severity 1) at annal:19 to annal:21: About 3,600 settlers stand at Kalhatu only some three years after a company went out, already with walls of plastered mud brick and canals worth breaking. That is a large number for one company from a kingdom whose stores had been drained, and a lot of building in a short time.
- `crit:5` (missing, severity 2) at annal:33 to annal:62: Lishir is old by c. 1708 BC, and by c. 1655 BC his grandson Damqi is king. Lishir's son, whether he ruled or died first, is never mentioned, and so are the half century between those dates and how Lishir died. Who held Babil in between, and did the throne pass quietly?
- `crit:6` (gap, severity 2) at annal:9 to annal:62: The Tower of Heaven is said to have been raised by the kings stage by stage, but no earlier entry mentions it being begun or built, and the only word on Babil's wealth is that its stores were emptied. Where did the brick, the bitumen (with Assyria's pitch pits lost and burned) and the labour for the highest building in the land come from?
- `crit:7` (believability, severity 2) at annal:62: Kirru, an unwalled valley of settlers among hill people, survives three generations with no word of contact with Babil, and then becomes a walled town 'under' a scribe who measures stars at Babil and only travels the road. How did Kirru hold out, and how does a sky-watching scribe's journey make a distant valley build walls, a granary and a shrine?
- `crit:8` (missing, severity 2) at annal:57: The armed men of Gubla, who destroyed Babil's settlement, march back into Assyria next door, fight in the hills and reopen the pitch pits, and Babil, which wanted a town there, is not mentioned at all. Did the Babylonians know, fear or welcome it, and why did they let Gubla's men walk in?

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
