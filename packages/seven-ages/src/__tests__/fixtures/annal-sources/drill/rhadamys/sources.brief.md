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

# The meta-annal of Rhadamys (`char:rhadamys`)

Every entry of the annals about Rhadamys, in date order, with the sources found so far (some written for other subjects' annals: one graph joins them). **[WINDOW]** entries are the ones this pass looks at. **[EARLIER]** entries were looked at before (their sources are shown). **[AFTER]** entries are what came next: already known, so explain the window by them, but never expand them.

**This pass drills into a person: Rhadamys (of `empire:e27`).** Critique and source the entries as they bear on Rhadamys: who they were, what they wanted, what they did and what became of them, so far as these entries allow. Whatever the sources tell is read by every subject these entries are about: the people, the places, the empires. So a person's story explains the empire's, and must fit everything those annals and sources already say.

### `annal:12` c. 1780 BC, Utana, on the north coast of Crete [WINDOW]

In the year the beacon on Mount Ida was first lit, a fleet came over the sea from the east, from the islands and the coast beyond them, and put in on the north shore of Crete. Its captain was Rhadamys. The men who came in it took the coastal plains and the harbours from the hill villages, and the villagers withdrew to the uplands or took service with them. At a sheltered bay Rhadamys founded Utana and made it the seat of his house. He kept the ships manned after the landing, so that the harbours could be held from the sea and the island's coasts watched, and paid for crews, rowers and timber with nearly all the wealth the fleet had carried. A fire was set on the shoulder of Mount Ida to warn Utana of ships coming. In the years that followed, the newcomers took up the hill people's knowledge of olives and vines and set up storerooms and accounts at Utana, and their shipwrights learned to build larger hulls. Ships from Utana were soon seen on the eastern sea.

_Known to: empire:e27._

> Source `source:17` (oral, probable; the work-songs of the shipwrights' families at Utana, sung in the oar-sheds while hulls are greased, written down by the Lady's scribes long after; written for the empire:e27 annals): Rhadamys' gold went into the oars, / into the timber and the rowers' bread, / until the chests rang hollow. / Then the long ships were drawn up in the sheds / and the old men greased their keels. / No sail came from the east to try us, / for every sail on the eastern sea was ours, / and the hill men who once fought us watched the bays for bread. / So Idomas took the broad ships, not the long ones, / to fetch the grain that would put the rowers back. / The boys who stayed swept the sheds and learned the oar on the slipways, / and when the grain came up from the river / they were men, and the long ships went out again.

> Source `source:18` (oral, probable; the chant of the women who keep the fire on the shoulder of Mount Ida, taught from mother to daughter and sung at each new lighting; written for the empire:e27 annals): We came from the island the sea drank. / The Lady walked on the water before us / and set her foot on the north shore, and there was Utana. / Light the fire, daughters, on the shoulder of Ida: / not for the ships alone, but for the wave. / When the sea draws back from the harbour, light it; / when the ground shakes, light it. / The men keep the oars; the Lady keeps the men. / Her keys hang in the storeroom, her robe is the sea's colour, / her servants are the octopus and the dolphin. / No captain takes the grain she keeps.

### `annal:25` c. 1740 BC, Dimai, at the mouths of the river, Egypt [WINDOW]

In the year the young men sailed from Utana, Idomas son of Rhadamys took most of the young men of Utana south across the sea to the mouths of the great river of Egypt. They went in broad-bellied cargo ships, built to carry, not to fight, and they carried no families and almost nothing behind them. They put in at Dimai, a river town of the lords of the lower delta, took it, and carried off its grain and linen. The ships went back to Utana laden, and came again; Idomas held the anchorage at Dimai as a camp for the raiders, and the delta villages around it paid grain to be left alone. Rhadamys, old by then, stayed at Utana, which was left to the old men, the women and the shipwrights. In those years the storekeepers of Utana began to mark their tallies with signs on clay.

_Follows from: annal:12. Known to: empire:e27._

> Source `source:17` (oral, probable; the work-songs of the shipwrights' families at Utana, sung in the oar-sheds while hulls are greased, written down by the Lady's scribes long after; written for the empire:e27 annals): Rhadamys' gold went into the oars, / into the timber and the rowers' bread, / until the chests rang hollow. / Then the long ships were drawn up in the sheds / and the old men greased their keels. / No sail came from the east to try us, / for every sail on the eastern sea was ours, / and the hill men who once fought us watched the bays for bread. / So Idomas took the broad ships, not the long ones, / to fetch the grain that would put the rowers back. / The boys who stayed swept the sheds and learned the oar on the slipways, / and when the grain came up from the river / they were men, and the long ships went out again.

> Source `source:19` (historian, probable; a temple scribe of the marshes of the lower delta, compiling long after from his temple's list of the lords of the river mouths; written for the empire:e27 annals): In those days the lower delta had no single master. The king of Egypt sat far up the river and asked of the marshes only their tribute in his own season; the mouths of the river were shared among lesser lords, each in his town, each at feud with his neighbour over channels and fields. The lord of Dimai had been among the least of them, and when the strangers took his town his neighbours took his villages and called it gain. Nebsenu, lord of the channel towns, hired the oars of Dimai against his rivals and paid them in grain; others did the same. The villages around Dimai paid the strangers less than their own lords had taken. So every lord found the strangers useful to him and dangerous only to someone else, and none would be the one to pay for a siege.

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

# The ledger (what the annals fixed: binding)

### Calendar
  - Syria: the year Gubla's walls were set (c. 1785 BC).
  - Syria: the year the clans left Gubla (c. 1745 BC).
  - Syria: the year Gadmon went into Assyria (c. 1665 BC).
  - Syria: the year the men of Gubla stayed in Assyria (c. 1630 BC).
### Names
- `char:gubla` Gubla: headland town with a sheltered cove on the coast of Syria; Phoenician capital.
- `char:utana` Utana: harbour town on a sheltered bay of Crete's north coast; Minoan capital.
- `char:rhadamys` Rhadamys: captain of the eastern fleet, founder of Utana (prominent c. 1780 BC); died at Utana before c. 1712 BC.
- `char:mount-ida-beacon` the beacon on Mount Ida: warning fire on the mountain's shoulder, Crete.
- `char:year-of-the-ida-beacon` the year the beacon on Mount Ida was first lit: year name, Crete, c. 1780 BC.
- `char:idomas` Idomas: son of Rhadamys, leader of the raiders of Utana in Egypt, lord of Dimai (prominent c. 1740 BC).
- `char:dimai` Dimai: river town of the lower delta, Egypt; walled anchorage and town of the men of Utana from c. 1712 BC; strengthened with new ships and men from Utana c. 1665 BC.
- `char:year-the-young-men-sailed` the year the young men sailed from Utana: year name, Crete, c. 1740 BC.
- `char:teuthis` Teuthis: captain of raiders of Utana who broke away and took Cyprus, founder of Salmenos (prominent c. 1712 BC).
- `char:salmenos` Salmenos: town on a bay of Cyprus's south coast; capital of the Pirate State; burned by the hill men c. 1612 BC.
- `char:zorai` Zorai: stone-walled hold on a spur above Salmenos, ships drawn up beneath, Cyprus; taken by the hill men of Tamaru c. 1612 BC.
- `char:year-teuthis-kept-the-ships` the year Teuthis kept the ships: year name, Cyprus, c. 1712 BC.
### Origins
- Phoenicians (`empire:e21`): invaders, clans from the south coming up the shore road into Syria (engine's roll kept).
- Minoans (`empire:e27`): invaders, a seaborne people from the eastern islands and coast landing on Crete (engine's roll kept).
- Pirate State (`empire:e80`): breakaway, crews of the raiders of Utana in Egypt who broke from Idomas under Teuthis and took Cyprus (engine's roll kept; broke from the Minoans).
### Links
- Minoans (`empire:e27`) and Pirate State (`empire:e80`): kin and feud; the Pirate State's crews are men of Utana who broke away from Idomas at Dimai; Utana holds Teuthis a thief of ships.
- Phoenicians (`empire:e21`) and Pirate State (`empire:e80`): the cedar boats of Gubla paid toll to the ships of Salmenos on the way west, until Salmenos burned (c. 1612 BC).
- Kingdom of Kush (`empire:e69`) and Minoans (`empire:e27`): blood feud since the gate of Dimai (c. 1662 BC), ended in the ruin of both at Abrimu (c. 1622 BC); the clans of the desert wells remember it.

# Who the peoples are

_Rolled when each people entered play; they never change. The annals never use them; sources may, for motives and texture._

## Phoenicians (`empire:e21`)
- What it prizes: learning and new ways: being ahead; its homeland: the land it came from, held at any cost; holding europe (land)
- **The Island-Holders**: Cities sit on rocks and headlands, one wall from the mainland. _They only feel safe with water between them and the world._
- **The Bargainers with Gods**: Even heaven can be negotiated, and the price is always something dear. _Outsiders call them cruel; they call themselves exact._

## Minoans (`empire:e27`)
- What it prizes: holding land and sea everywhere (sea); its ships: the sea as its road and its pride; its homeland: the land it came from, held at any cost
- **The Lady’s People**: Priestesses and goddesses stand at the centre. _Power in ritual, not in kings._
- **The Drowned**: A volcano and waves strike their coasts. _A disaster later remembered as Atlantis._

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
- At the end of turn 3:
  - the Phoenicians (`empire:e21`): more of what it prizes: progress; a proud people falling behind: true to what it prizes, and losing ground anyway
  - the Minoans (`empire:e27`): decline: neither true to what it prized nor gaining; eclipsed through no fault of its own: it stayed the same while others rose past it
  - the Pirate State (`empire:e80`): decline: neither true to what it prized nor gaining
- At the end of turn 4:
  - the Phoenicians (`empire:e21`): a proud people falling behind: true to what it prizes, and losing ground anyway
  - the Minoans (`empire:e27`): a golden age: doing what it has always wanted, and thriving on it
  - the Pirate State (`empire:e80`): decline: neither true to what it prized nor gaining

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

- `crit:49` (missing, severity 3) at annal:12 to annal:32: The annals call Utana the seat of Rhadamys' house, yet by his death the Lady's house and her keeper of the keys hold the storerooms and no man rules after him. While Rhadamys was alive, what stood between the captain and the Lady's house? Did he rule Utana, share it, or serve it, and how did a captain's seat become the Lady's town?
- `crit:50` (gap, severity 2) at annal:12 to annal:25: Forty years pass between the founding and Idomas's sailing, and Rhadamys does nothing in them. All the annals tell is that his fleet's wealth ran out. A reader would ask what the founder did through those decades, beyond paying for oars until the chests were empty.
- `crit:51` (missing, severity 2) at annal:25: Rhadamys kept the ships manned so the harbours could be held, but in his old age nearly all of Utana's young men leave in cargo ships and the town is left to old men and women. Did Rhadamys order this, agree to it, or watch his son overrule him? The entry only says he stayed behind.
- `crit:52` (gap, severity 2) at annal:32: Rhadamys' death is given in one subordinate clause, with no date, cause or manner. It is not clear whether he died before or after Teuthis took the ships. A reader would ask whether the founder lived to see his crews split, and if he did, what he did about it.
- `crit:53` (believability, severity 2) at annal:12: The crews of a single fleet take every coastal plain and harbour on Crete's north shore, keep the ships manned to watch the whole island's coasts, and soon sail the eastern sea, all on the wealth they brought with them. How many ships and men did Rhadamys have, to hold so much at once?
- `crit:54` (missing, severity 1) at annal:12: Rhadamys appears already a captain, with no origin, rank or reason he led. The women's chant has the newcomers fleeing an island the sea drank. Was he a lord there, a ship-master, or the man who simply got them away? Who was Idomas's mother, and did women and families come in the fleet at all?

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
