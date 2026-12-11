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

# The meta-annal of the Early Finns (`empire:e7`)

Every entry of the annals about the Early Finns or known to them, in date order, with the sources found so far (some written for other subjects' annals: one graph joins them). **[WINDOW]** entries are the ones this pass looks at. **[EARLIER]** entries were looked at before (their sources are shown). **[AFTER]** entries are what came next: already known, so explain the window by them, but never expand them.

### `annal:8` c. 1795 BC, Kalmavaara, on the lake of Mäntyjärvi, Finland [WINDOW]

In the winter of the long ice on Mäntyjärvi, the hunting and fishing households of the lake country came together at Kalmavaara, a ridge of pine above the narrows where the ice was thickest. They were the people of that land, and had lived along its lakes and rivers since before memory; no stranger led them. Lemmo, an elder of the narrows, was named first among them there. To bind the gathering the households gave up nearly all they had laid by: the stored furs of three seasons, the dried fish, and the lumps of amber traded up the rivers from the southern shore, which were heaped at Kalmavaara and shared out among the men who took up spears and bows. With these men the households cleared the lake country of the bands that had raided their weirs, and from that winter the lakes from the narrows to the northern rapids answered to the gathering at Kalmavaara. In the years after, the elders set marks on the trees to show which waters belonged to which household, and kept a reckoning of winters cut on a post at the narrows. The storehouses at Kalmavaara stood almost empty when the ice went out.

_Known to: empire:e7._

### `annal:27` c. 1735 BC, Karelia, Lapland, Komi and Novgorod, from the lake country of Finland [WINDOW]

Lemmo died in these years, and Ristoi, a man of the northern rapids, was named first among the households at Kalmavaara. In the year the four roads were opened, most of the people of the lake country went out from Mäntyjärvi in every direction at once, household by household, on sledges in winter and in bark boats when the ice went out. Few of them were armed; they carried furs, dried fish and amber to trade. East, in the forests of Karelia, they set up fishing camps at Rantasalo. North, on the fells of Lapland, they met the reindeer folk and traded with them at Rovakka. Farther north and east, on the tundra of Komi, they hunted with the hunters there from a camp at Mustajoki. South, by the rivers of Novgorod, they came to the forest people who had wax and honey, and traded with them at Pajuniemi. They built no villages in any of these lands, but came and went with the seasons, and the camps were held by whoever was there that year. In these years the households learned to make skis and lighter boats of birch bark. Kalmavaara was left to the old and the children.

_Follows from: annal:8. Known to: empire:e7._

### `annal:38` c. 1700 BC, Selinoa, Achaea, and the grove of Ianna, Epirus, from Pyrgessa; Pajuniemi, Novgorod [WINDOW]

Alkanor had died, and his grandson Sarpheus held Pyrgessa. In the year the western passes were opened, most of the people of Pyrgessa went out of the valleys, not to settle but to trade, in two directions at once and by land. South-west into Achaea, Ulmeas led traders with bronze tools, wheel-made pots and hides down to the shore villages of the gulf, and set up a market on the strand at Selinoa, where they bought oil, dried fish and shells for dye. North-west into Epirus, Ianthos, a keeper of the hearth at Zarax, led a company over the mountains to the oak grove of Ianna, where the hill people of Epirus heard their god in the leaves; the Hellenes brought offerings there and traded with the pilgrims who came to it. They built no houses in either land, and went and came with the seasons; in summer Pyrgessa stood half empty. In these years the traders of Pyrgessa took up weights of stone and balances to measure bronze.

Far to the north, in the same years, the Finnish households at Pajuniemi by the rivers of Novgorod raised houses and stayed through the winters, and their young men went armed. The wax, honey and furs that passed through Pajuniemi filled the storehouses of the lake country again. The camps in Karelia, Lapland and Komi were still kept, by a few households each. The Finns learned in these years to make pots of clay marked with combs. Pajuniemi was by then the richest place of the Finns.

_Follows from: annal:16, annal:27. Known to: empire:e46, empire:e7._

### `annal:55` c. 1670 BC, Mennu and Lagara, Cappadocia; Rakessa, Asia Minor; Hessos, Thracia; Pelatha, Ukraine [WINDOW]

Nalmis had died, and Pirhuwa his son held Lagara. In the year the ships left Mennu for three shores, most of the Sea People came down from the uplands of Cappadocia to Mennu with their wives, children, cattle and seed corn, and put out in the broad carrying ships that had been kept there, three fleets at once, to find land. Those who went were fighting men with their families; nobody stayed behind to send more after them, and Lagara and Mennu were left nearly empty. West, Hamru took one fleet along the coast to Asia Minor and landed at the bay of Rakessa, below the hill towns of the farmers of the western plains; his men took the bay and its fields by force, and the families were put ashore after them. North-west, Parzu took another through the straits to Thracia and beached at Hessos, on a shore held by hill tribes who bred horses and washed gold from the rivers; there too the newcomers fought for the fields they ploughed. North, Rawas crossed the Black Sea with the third fleet to the mouth of a great river in Ukraine and built a stockade at Pelatha, among farmers of the black earth who lived in large villages and herders who drove their flocks along the shore; the farmers paid him in grain. Each fleet held its own shore and sent nothing back to Lagara. Before they sailed, the shipwrights of Mennu had learned to caulk hulls with pitch and to lay keels of oak for heavier loads.

West of the Thracian hills, in the same years, the Hellenes built houses by the grove of Ianna in Epirus: Tessandros, keeper of the hearth after Ianthos, settled a company there with armed young men to guard the pilgrims' road, and the grove became a Hellene village; the traders at Selinoa in Achaea still came and went with the seasons. At Pyrgessa men learned to fire tiles of clay for their roofs. Far to the north, by the rivers of Novgorod, the Finns at Pajuniemi under Mielo raised a palisade and kept armed young men behind it; the furs, wax and honey that passed through it filled the storehouses of Kalmavaara to the roof, while the camps in Karelia, Lapland and Komi were still kept by a few households each. The Finns learned in these years to knot nets of bast weighted with stone sinkers. Pajuniemi now had more armed men than any place of the Finns.

_Follows from: annal:33, annal:38. Known to: empire:e87, empire:e21, empire:e46, empire:e7._

### `annal:81` c. 1620 BC, Ilvesniemi, Sweden; Ulpula, Baltic; Pajuniemi, Novgorod; Hullara, Blue Mountains; Tafara, Benin [AFTER]

In the year the tribute was first sung, the Finns went out to demand gifts of their neighbours on two sides at once. From the lake country Unto led a company of traders and sages round the head of the gulf and down into the forests of Sweden, to Ilvesniemi, where the seal hunters of the coast and the elk hunters of the forest met; from Pajuniemi Iitu led another west through the forest to the amber shore of the Baltic, to the villages at Ulpula. Few in either company carried arms. The sages sang the old songs of the waters and the forest at the gatherings and said the spirits of those lands answered to the elders of Kalmavaara; the traders gave nets, pots and furs, and asked in return a yearly gift of sealskins in Sweden and of amber on the shore, to be brought to the Finns' camps. The headmen gave it, and their sons came to the gatherings; but no household of the Finns stayed in either land. Pajuniemi grew, and its palisade was rebuilt larger; the camps in Karelia, Lapland and Komi were still kept by a few households. The potters of the Finns learned in these years to temper their clay with crushed stone fibre, so that their pots did not crack on the fire.

Far to the south, in the year Kirrawin was laid in the rock shelter at Hullara, Garrang his son came back from the Murray to hold the mountain clans. The men of Hullara who had married into the clans of Woomera and Mapleton built camps at Bularri and Dumbalo and stayed, and young spearmen of Hullara kept them; at Dyarra on the Murray the river people were still only visited. The people of Hullara learned to cut channels and weirs in the streams to keep eels in ponds.

Far to the west, Atumbe in Cameroon had grown as large as Tafara, and Zarabo in Ghana was still only a place of trade; the people of Tafara learned in these years to hollow great trees into canoes for the forest creeks. The amber of Ulpula now came each year to Pajuniemi.

_Follows from: annal:55, annal:52, annal:59. Known to: empire:e7, empire:e75, empire:e40._

# The ledger (what the annals fixed: binding)

### Calendar
  - Finland: the winter of the long ice on Mäntyjärvi (c. 1795 BC).
  - Benin: the year the herds were first penned at Tafara (c. 1758 BC).
  - Finland: the year the four roads were opened (c. 1735 BC).
  - Benin: the year the oil jars went out (c. 1690 BC).
  - Finland: the year the tribute was first sung (c. 1620 BC).
### Names
- `char:kalmavaara` Kalmavaara: pine ridge above the narrows of Mäntyjärvi, Finland; gathering place and storehouse of the Early Finns.
- `char:mantyjarvi` Mäntyjärvi: the great lake of the Early Finns' country, Finland.
- `char:lemmo` Lemmo: elder of the narrows, first among the Early Finns (prominent c. 1795 BC); died c. 1740 BC.
- `char:winter-of-the-long-ice` the winter of the long ice on Mäntyjärvi: year name, Finland, c. 1795 BC.
- `event:the-gathering-at-kalmavaara` the Gathering at Kalmavaara: the binding of the lake households, c. 1795 BC.
- `char:tafara` Tafara: clearing where three paths meet by a stream, Benin; Bantu gathering place and seat.
- `char:alkanor` Alkanor: chief of the Hellene herdsmen, founder of Pyrgessa (prominent c. 1755 BC); died before c. 1700 BC.
- `char:pyrgessa` Pyrgessa: town where a valley opens on a plain, Greece; Hellene capital.
- `char:zarax` Zarax: walled hold on a crag above Pyrgessa, Greece; has a hearth with keepers.
- `char:ristoi` Ristoi: man of the northern rapids, first among the households at Kalmavaara after Lemmo (prominent c. 1740 BC).
- `char:rantasalo` Rantasalo: Finnish fishing camp in the forests of Karelia.
- `char:rovakka` Rovakka: trading place with the reindeer folk on the fells of Lapland.
- `char:mustajoki` Mustajoki: hunting camp on the tundra of Komi.
- `char:pajuniemi` Pajuniemi: trading place with the forest people by the rivers of Novgorod; a year-round Finnish village with armed young men from c. 1700 BC, the richest place of the Finns.
- `char:year-the-four-roads-were-opened` the year the four roads were opened: year name, Finland, c. 1735 BC.
- `char:kirrawin` Kirrawin: younger son of the ruling house of the coast people, lord of the mountain clans at Hullara (prominent c. 1715 BC).
- `char:hullara` Hullara: valley with a waterfall and a great rock shelter, Blue Mountains; Kirrawin's seat (no town).
- `char:nalmis` Nalmis: leader of the people from over the sea who took the uplands of Cappadocia, founder of Lagara (prominent c. 1708 BC).
- `char:lagara` Lagara: town among cones of soft rock on the upland river, Cappadocia; Sea People capital.
- `char:mennu` Mennu: beach and anchorage below the mountains of Cappadocia where the Sea People's ships are kept.
- `char:sarpheus` Sarpheus: grandson of Alkanor, chief at Pyrgessa (prominent c. 1700 BC).
- `char:ulmeas` Ulmeas: leader of the Hellene traders into Achaea (prominent c. 1700 BC).
- `char:selinoa` Selinoa: market on the strand of the gulf, Achaea; Hellene traders come seasonally.
- `char:ianthos` Ianthos: keeper of the hearth at Zarax, led the Hellene company to Ianna (prominent c. 1700 BC).
- `char:ianna` Ianna: oak grove of the hill people of Epirus, where their god is heard in the leaves; place of pilgrimage and trade.
- `char:year-the-western-passes-were-opened` the year the western passes were opened: year name, Greece, c. 1700 BC.
- `char:zarabo` Zarabo: forest villages trading kola and gold dust, Ghana.
- `char:atumbe` Atumbe: highland villages trading goats and raffia, Cameroon.
- `char:garrang` Garrang: son of Kirrawin, led the company of Hullara to Dyarra on the Murray (prominent c. 1675 BC).
- `char:dyarra` Dyarra: bend of the great brown river, with the river people's stone and reed fish traps and bark winter huts, Murray.
- `char:bularri` Bularri: soaks beside a white salt lake that holds water only after rain, Woomera; desert families trade ochre and grindstones there.
- `char:dumbalo` Dumbalo: summer camping ground of the forest clans among tall trees, Mapleton.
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
- `char:unto` Unto: leader of the Finnish company of traders and sages into Sweden (prominent c. 1620 BC).
- `char:ilvesniemi` Ilvesniemi: point on the Swedish coast where seal hunters and elk hunters meet; pays sealskins to the Finns from c. 1620 BC.
- `char:iitu` Iitu: leader of the Finnish company from Pajuniemi to the amber shore (prominent c. 1620 BC).
- `char:ulpula` Ulpula: villages on the amber shore, Baltic; pay amber to the Finns from c. 1620 BC.
- `char:year-tribute-was-sung` the year the tribute was first sung: year name, Finland, c. 1620 BC.
- `char:year-kirrawin-laid-in-shelter` the year Kirrawin was laid in the rock shelter: year name, Blue Mountains, c. 1636 BC.
### Translations
- Early Finns' arrival: the households of the lake country binding themselves at Kalmavaara under an elder; their wealth is furs, dried fish and amber.
- Early Finns' spread (turn 2): households going out in four directions as traders and seasonal hunters and fishers, with camps but no villages.
- Advance in learning (turn 2): Bantu, yam clearing, palm oil, kiln-fired pots; Hellenes, bronze casting, boundary stones, the potter's wheel; Oxus, irrigation channels, mud brick, grain stores; Babylonians, the king's judgments written on stone; Phoenicians, (folded into the march; no new craft told); Minoans, signs on clay for tallies; Early Finns, skis and birch-bark boats.
- Early Finns at Novgorod (turn 3): Pajuniemi becoming a year-round village with armed young men; wealth from wax, honey and furs filling the storehouses again.
- Advance in learning (turn 3): Kush, lifting water with poles and buckets, black-rimmed red pottery; Australians, ground greenstone axes, stream fish traps, a calendar by flowering trees; Pirate State, copper cast in flat bars for shipping, larger sails; Sea People, houses and storerooms cut in soft rock, salt trade; Minoans, the signs on clay set in order and taught; Phoenicians, purple dye from shellfish; Babylonians, lists of omens; Hellenes, stone weights and balances; Oxus, carts on spoked wheels; Bantu, raffia weaving; Early Finns, comb-marked clay pots.
- Early Finns at Novgorod (turn 4): Pajuniemi palisaded and garrisoned under Mielo; the storehouses of Kalmavaara full.
- Advance in learning (turn 4): Australians, possum-skin cloaks and seed ground on flat stones; Sea People, hulls caulked with pitch and oak keels; Hellenes, fired roof tiles; Early Finns, bast nets with stone sinkers; Pirate State, sailing by night by the stars; Kush, gold drawn into wire; Minoans, plaster walls painted with sea creatures; Bantu, log drums carrying word between villages; Babylonians, tables of the rising of the stars.
- Early Finns into Sweden and the Baltic (turn 5): traders and sages demanding a yearly gift of sealskins at Ilvesniemi and amber at Ulpula; no one staying.
- Advance in learning (turn 5): Shang, bronze cast in moulds of many pieces and questions to the ancestors by cracked ox bones; Babylonians, contracts sealed in clay envelopes; Oxus, (several, from Babil, as above); Phoenicians, hulls built on keel and ribs; Minoans, seal stones of hard stone cut with the bow drill; Early Finns, clay tempered with crushed stone fibre; Australians, channels and weirs holding eels in ponds; Bantu, dugout canoes for the forest creeks; Hellenes, walls of great unworked stones fitted without mortar; Sea People, wool woven on looms with hanging weights.
### Origins
- Early Finns (`empire:e7`): native, the hunting and fishing households of the Finnish lakes (engine's roll kept).
- Bantu (`empire:e40`): settled nomads, cattle herders of the grassland edge who came into the forest of Benin and stopped wandering (engine's roll kept).
- Hellenes (`empire:e46`): settled nomads, herdsmen of the northern mountains who came down into the valleys of Greece (engine's roll kept).
- Australians (`empire:e75`): a junior branch of a neighbouring dynasty, Kirrawin, younger son of the ruling house of the coast people below the Blue Mountains (a people outside any tracked state), who took the mountain clans (engine's roll kept).
- Sea People (`empire:e87`): invaders, a people of the western coasts and islands who landed by ship at Mennu and fought up into Cappadocia (engine's roll kept).
### Threads
- The Early Finns' storehouses at Kalmavaara stood almost empty after the gathering (c. 1795 BC); by c. 1735 BC Kalmavaara itself was left to the old and the children, the people spread to camps in Karelia, Lapland, Komi and Novgorod. By c. 1700 BC Pajuniemi in Novgorod is a year-round village and the storehouses are filling again; the other camps are kept by a few households.
### Links
- Hellenes (`empire:e46`) and Sea People (`empire:e87`): neighbours across the Thracian hills; Hessos lies a few days from Lusna.

# Who the peoples are

_Rolled when each people entered play; they never change. The annals never use them; sources may, for motives and texture._

## Phoenicians (`empire:e21`)
- What it prizes: learning and new ways: being ahead; its homeland: the land it came from, held at any cost; holding europe (sea)
- **The Island-Holders**: Cities sit on rocks and headlands, one wall from the mainland. _They only feel safe with water between them and the world._
- **The Bargainers with Gods**: Even heaven can be negotiated, and the price is always something dear. _Outsiders call them cruel; they call themselves exact._

## Early Finns (`empire:e7`)
- What it prizes: holding europe (land); holding land and sea everywhere (land); its faith (pantheism) and its spread
- **The Sauna-Folk**: The steam room is for birth, healing and quiet. _Silence and heat shared with strangers._
- **The Forest and Lake People**: Fishing, hunting and trapping in the northern woods. _Isolated by the forest, protected by it._

## Bantu (`empire:e40`)
- What it prizes: holding africa; its homeland: the land it came from, held at any cost
- **The Great Migration**: Over centuries they spread across half of Africa. _The largest movement of peoples in Africa, made by farmers, not conquerors._
- **The Ancestor-Listeners**: The dead guide the living through dreams and diviners. _Ancestors give wisdom, and sometimes demand sacrifice._

## Hellenes (`empire:e46`)
- What it prizes: its wonders and treasures: things that outlast their makers; holding land and sea everywhere (sea); its homeland: the land it came from, held at any cost
- **The Arguers in the Square**: Every question is decided by debate in public. _They speak of freedom, and the slaves who do the work have no voice._
- **The Competitors**: Everything is a contest: games, plays, wars, ideas. _Their rivalry made them great and kept them from ever uniting._

## Australians (`empire:e75`)
- What it prizes: its cities: building, crowding, ruling from walls; holding asia; its faith (pantheism) and its spread; its homeland: the land it came from, held at any cost
- **The Mates**: Loyalty to your mates above all. _Easy-going and egalitarian, with a hard history of exclusion._
- **The Convict Settlers**: A colony built by prisoners and soldiers. _Born in chains, proud of being rebellious._

## Sea People (`empire:e87`)
- What it prizes: its faith (pantheism) and its spread; its homeland: the land it came from, held at any cost
- **The Wave of Ruin**: Great cities burn as they pass: Ugarit, Hattusa, many more. _The end of an age arrives by boat._
- **The Feathered Helmets**: Egyptian walls show them in headdresses of reeds or feathers. _Known to us only through their enemies’ art._

# How the peoples fared

_The engine’s reading of each harvest: whether each people got more of what it prizes, and who rose past whom. Sources may explain it; the annals stay as they are._

- At the end of turn 1:
  - the Phoenicians (`empire:e21`): a proud people falling behind: true to what it prizes, and losing ground anyway
  - the Early Finns (`empire:e7`): a golden age: doing what it has always wanted, and thriving on it
- At the end of turn 2:
  - the Phoenicians (`empire:e21`): more of what it prizes: progress; a proud people falling behind: true to what it prizes, and losing ground anyway
  - the Bantu (`empire:e40`): a golden age: doing what it has always wanted, and thriving on it
  - the Hellenes (`empire:e46`): a proud people falling behind: true to what it prizes, and losing ground anyway
  - the Early Finns (`empire:e7`): more of what it prizes: all areas in europe, all areas in world; a proud people falling behind: true to what it prizes, and losing ground anyway
- At the end of turn 3:
  - the Phoenicians (`empire:e21`): more of what it prizes: progress; a proud people falling behind: true to what it prizes, and losing ground anyway
  - the Bantu (`empire:e40`): more of what it prizes: all areas in africa; a golden age: doing what it has always wanted, and thriving on it
  - the Hellenes (`empire:e46`): a proud people falling behind: true to what it prizes, and losing ground anyway
  - the Early Finns (`empire:e7`): decline: neither true to what it prized nor gaining; no longer renowned for: all areas in world
  - the Australians (`empire:e75`): a golden age: doing what it has always wanted, and thriving on it
  - the Sea People (`empire:e87`): a golden age: doing what it has always wanted, and thriving on it
- At the end of turn 4:
  - the Phoenicians (`empire:e21`): a proud people falling behind: true to what it prizes, and losing ground anyway
  - the Bantu (`empire:e40`): a golden age: doing what it has always wanted, and thriving on it
  - the Hellenes (`empire:e46`): a proud people falling behind: true to what it prizes, and losing ground anyway
  - the Early Finns (`empire:e7`): a proud people falling behind: true to what it prizes, and losing ground anyway
  - the Australians (`empire:e75`): more of what it prizes: land areas in asia; a golden age: doing what it has always wanted, and thriving on it; renown from a new source: land areas in asia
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

- `crit:1` (believability, severity 3) at annal:8 to annal:27: Kalmavaara's storehouses stood almost empty after the gathering, yet the people who went out on the four roads carried furs, dried fish and amber to trade. Where did those goods come from, and why would nearly a whole people leave its lakes in every direction at once, leaving Kalmavaara to the old and the children?
- `crit:2` (gap, severity 2) at annal:8 to annal:27: Some sixty winters pass between the gathering and the four roads with nothing between them except the tree marks and the reckoning post. What did the lake country do in that time, and did the raiding bands ever come back?
- `crit:3` (missing, severity 3) at annal:27 to annal:38: Of four seasonal camps held 'by whoever was there that year', only Pajuniemi becomes a year-round village whose young men go armed. Why that one, who decided it, and who or what were they arming against?
- `crit:4` (gap, severity 2) at annal:27 to annal:38: The lake country was emptied out, but its storehouses are said to fill again. Who went back to Kalmavaara to receive and keep the goods, and how and by whom did the wax, honey and furs travel from Novgorod to the Finnish lakes?
- `crit:5` (missing, severity 2) at annal:38 to annal:55: Ristoi is last seen c. 1735 BC, and afterwards nobody is named first at Kalmavaara. Mielo leads at Pajuniemi, but a reader would ask how he stands with the elders of Kalmavaara and why the richest and best-armed place of the Finns sends its wealth to a ridge of old people instead of keeping it.
- `crit:6` (missing, severity 2) at annal:55: A palisade and armed men now stand among the forest people of Novgorod, who supply the wax and honey. Are those people still trading partners, are they now subjects, or are they the threat the palisade is built against?
- `crit:7` (gap, severity 2) at annal:55 to annal:81: Sages singing the old songs, and spirits that answer to the elders of Kalmavaara, appear from nowhere in the next entry. The window never shows the Finns having any faith, sacred place or singers, so where did that authority come from?
- `crit:8` (interest, severity 1) at annal:38 to annal:55: After their founding, the camps in Karelia, Lapland and Komi are only ever 'still kept by a few households each'. Nothing happens at Rantasalo, Rovakka or Mustajoki, and nothing more is said of the reindeer folk or the tundra hunters, so three of the four roads fade into a repeated line.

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
