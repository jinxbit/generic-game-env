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

# The meta-annal of the Pirate State (`empire:e80`)

Every entry of the annals about the Pirate State or known to them, in date order, with the sources found so far (some written for other subjects' annals: one graph joins them). **[WINDOW]** entries are the ones this pass looks at. **[EARLIER]** entries were looked at before (their sources are shown). **[AFTER]** entries are what came next: already known, so explain the window by them, but never expand them.

### `annal:32` c. 1712 BC, Salmenos and the hold of Zorai, Cyprus; Dimai, Egypt; Utana, Crete; Gubla, Syria [WINDOW]

In the year Teuthis kept the ships, Teuthis, a captain among the raiders of Utana at Dimai, did not bring his ships home. With the crews of several ships, men who had raided the delta under Idomas, he sailed north-east to Cyprus, a fertile island of grain, olives and copper between Crete and the coast of Syria, held by farming villages and copper smelters under chiefs of their own. He seized a bay on the south coast and founded the town of Salmenos there, and on a spur above it he built a stone-walled hold, Zorai, under which the ships were drawn up on the beach. The villages of the hills paid him in copper. Nearly all the grain, linen and plunder the crews had carried out of Egypt was spent on the walls of Zorai and on keeping the crews fed and armed. At Dimai it was said that Teuthis and Idomas had quarrelled over shares of the delta grain; at Utana he was called a thief of ships; it was never settled which was true. From Salmenos his ships took toll from those sailing between the coast of Syria and the west, the cedar boats of Gubla among them. In the years after, the smiths of Salmenos learned to cast copper in heavy flat bars for carrying by sea, and the shipwrights there to rig larger sails.

At Dimai in the same years Idomas walled the anchorage with mud brick and stone and built houses for the raiders; the men took wives from the delta villages, and Dimai became a town of the men of Utana. Rhadamys had died at Utana, where the storekeepers' signs on clay were by then set in order and taught. At Gubla, among the families who had stayed by the cove and those who had come back from Assyria, the dyers learned to draw a purple dye from shellfish of the shore. Gubla's cedar boats now went west under the hold of Zorai.

_Follows from: annal:25, annal:21. Known to: empire:e80, empire:e27, empire:e21._

### `annal:57` c. 1665 BC, the gorge of Hazru and the valley villages, Assyria; Gubla, Syria; Salmenos, Cyprus [WINDOW]

Hannab had died, and his son Gadmon was chief at Gubla. In the year Gadmon went into Assyria, Gadmon led the armed men of Gubla east along the road the clans had taken two generations before, past the ruins of Kalhatu, into the bitumen country, which had been held by no one for some fifty years. Hill bands had been taking flocks from the valley villages, and the villages had shut their gates against all comers. Gadmon's men drove the bands off the valley pastures and followed them up into the gorge of Hazru, where the bands turned and fought among the rocks; many men of Gubla were killed there and more were wounded before the bands broke and went back into the hills. After that the villages opened their gates, the canals were cleared and the pitch pits were worked again; but Gadmon built no fort and left no governor, and the villages kept their own headmen. At Gubla some said the men had gone to open the road to the pitch for caulking boats, others that they had gone to clear the way for a settlement that never came; it was never settled which. At Salmenos in these years the ships of Teuthis's people still took toll of the cedar boats of Gubla on the way west, and their captains learned to sail by night, steering by the stars. Assyria lay open again between Gubla, Babil and Lagara, with no one's men in it.

_Follows from: annal:33, annal:32. Known to: empire:e21, empire:e14, empire:e87, empire:e80._

### `annal:76` c. 1625 BC, Dekmeia, the eastern sea lanes; Utana, Crete; Salmenos, Zorai and Orinna, Cyprus [AFTER]

In the year the ships went out to the islands, Haliar, a captain of Utana, took a squadron of the broad carrying ships of Crete into the sea lanes east of the island, where the boatmen of the islands and the coasting traders carried timber, wine and copper from shore to shore. His crews were young men under arms, with no merchants or settlers among them. He made his station at Dekmeia, a roadstead with water and a beach on a small island in the lanes, and from there the ships of Utana carried cargoes for the island traders and took a share of every cargo that passed. The ships were larger than any the islanders had seen, their hulls painted, their captains steering by courses and stars written down on clay; the island boatmen began to copy their hulls and to ask passage in them. The gem-cutters of Utana learned in these years to cut seal stones from hard stone with the bow drill.

East of the lanes, the lordship of Salmenos came to its end. Teuthis had died, and his son Kerdon held the hold of Zorai and the ships beneath it; the copper of the hill towns came down to Salmenos as tribute, and the ships took toll of the cedar boats of Gubla. In the year Salmenos burned, the hill towns rose under Tamaru, lord of the copper town of Orinna: they stopped the copper, gathered the miners and herdsmen of the hills, and came down on the bay. Kerdon's crews came out against them and were beaten in the fields above Salmenos. The hill men took the hold of Zorai, burned the ships on the beach and the town with them, and Kerdon was killed. The crews who got away put to sea in what boats were left and were not heard of again as a people. Tamaru made Orinna the seat of the island, and from then on the copper of Cyprus went out in the hill lords' own boats. The survivors said that men of Utana from the ships at Dekmeia had given the hill lords bronze and promises; at Utana it was denied; it was never settled. At Utana the year was remembered as the one in which the thieves of ships lost their ships. The cedar boats of Gubla now passed Cyprus without paying toll.

_Follows from: annal:57, annal:59. Known to: empire:e27, empire:e80, empire:e69._

# The ledger (what the annals fixed: binding)

### Calendar
  - Syria: the year Gubla's walls were set (c. 1785 BC).
  - Syria: the year the clans left Gubla (c. 1745 BC).
  - Cyprus: the year Teuthis kept the ships (c. 1712 BC).
  - Syria: the year Gadmon went into Assyria (c. 1665 BC).
  - Syria: the year the men of Gubla stayed in Assyria (c. 1630 BC).
  - Cyprus: the year Salmenos burned (c. 1612 BC).
### Names
- `char:gubla` Gubla: headland town with a sheltered cove on the coast of Syria; Phoenician capital.
- `char:utana` Utana: harbour town on a sheltered bay of Crete's north coast; Minoan capital.
- `char:rhadamys` Rhadamys: captain of the eastern fleet, founder of Utana (prominent c. 1780 BC); died at Utana before c. 1712 BC.
- `char:kalhatu` Kalhatu: settlement by the pitch pits and wells, Assyria; destroyed c. 1745 BC.
- `char:hannab` Hannab: son of Pumay, chief at Gubla, led the clans into Assyria (prominent c. 1745 BC).
- `char:idomas` Idomas: son of Rhadamys, leader of the raiders of Utana in Egypt, lord of Dimai (prominent c. 1740 BC).
- `char:dimai` Dimai: river town of the lower delta, Egypt; walled anchorage and town of the men of Utana from c. 1712 BC; strengthened with new ships and men from Utana c. 1665 BC.
- `char:teuthis` Teuthis: captain of raiders of Utana who broke away and took Cyprus, founder of Salmenos (prominent c. 1712 BC).
- `char:salmenos` Salmenos: town on a bay of Cyprus's south coast; capital of the Pirate State; burned by the hill men c. 1612 BC.
- `char:zorai` Zorai: stone-walled hold on a spur above Salmenos, ships drawn up beneath, Cyprus; taken by the hill men of Tamaru c. 1612 BC.
- `char:year-teuthis-kept-the-ships` the year Teuthis kept the ships: year name, Cyprus, c. 1712 BC.
- `char:gadmon` Gadmon: son of Hannab, chief at Gubla, led the men of Gubla into Assyria (prominent c. 1665 BC).
- `char:hazru` the gorge of Hazru: rocky gorge leading up from the valley pastures into the hills, Assyria; where the hill bands turned on the men of Gubla c. 1665 BC.
- `char:year-gadmon-went-into-assyria` the year Gadmon went into Assyria: year name, Syria, c. 1665 BC.
- `char:haliar` Haliar: captain of Utana who took the carrying ships into the eastern sea lanes (prominent c. 1625 BC).
- `char:dekmeia` Dekmeia: roadstead with water and a beach on a small island in the sea lanes east of Crete; station of the ships of Utana from c. 1625 BC.
- `char:year-ships-went-to-the-islands` the year the ships went out to the islands: year name, Crete, c. 1625 BC.
- `char:kerdon` Kerdon: son of Teuthis, lord at Salmenos and Zorai; killed c. 1612 BC.
- `char:tamaru` Tamaru: lord of the copper town of Orinna, who led the hill towns of Cyprus against Salmenos; master of the island after (prominent c. 1612 BC). Outside any tracked state.
- `char:orinna` Orinna: copper town in the hills of Cyprus; seat of the island's hill lords from c. 1612 BC.
- `event:the-fall-of-salmenos` the Fall of Salmenos: the rising of the hill towns of Cyprus, the taking of Zorai and the burning of Salmenos, c. 1612 BC.
- `char:year-salmenos-burned` the year Salmenos burned: year name, Cyprus, c. 1612 BC.
### Translations
- Pirate State arrival (turn 3): crews of the raiders of Utana breaking away under Teuthis and seizing Cyprus; town at Salmenos, stronghold the hold of Zorai; wealth Egyptian plunder, nearly all spent; then copper tribute and sea tolls.
- Advance in learning (turn 3): Kush, lifting water with poles and buckets, black-rimmed red pottery; Australians, ground greenstone axes, stream fish traps, a calendar by flowering trees; Pirate State, copper cast in flat bars for shipping, larger sails; Sea People, houses and storerooms cut in soft rock, salt trade; Minoans, the signs on clay set in order and taught; Phoenicians, purple dye from shellfish; Babylonians, lists of omens; Hellenes, stone weights and balances; Oxus, carts on spoked wheels; Bantu, raffia weaving; Early Finns, comb-marked clay pots.
- Advance in learning (turn 4): Australians, possum-skin cloaks and seed ground on flat stones; Sea People, hulls caulked with pitch and oak keels; Hellenes, fired roof tiles; Early Finns, bast nets with stone sinkers; Pirate State, sailing by night by the stars; Kush, gold drawn into wire; Minoans, plaster walls painted with sea creatures; Bantu, log drums carrying word between villages; Babylonians, tables of the rising of the stars.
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

## Sea People (`empire:e87`)
- What it prizes: its faith (pantheism) and its spread; its homeland: the land it came from, held at any cost
- **The Wave of Ruin**: Great cities burn as they pass: Ugarit, Hattusa, many more. _The end of an age arrives by boat._
- **The Feathered Helmets**: Egyptian walls show them in headdresses of reeds or feathers. _Known to us only through their enemies’ art._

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

- At the end of turn 3:
  - the Babylonians (`empire:e14`): decline: neither true to what it prized nor gaining; eclipsed through no fault of its own: it stayed the same while others rose past it
  - the Phoenicians (`empire:e21`): more of what it prizes: progress; a proud people falling behind: true to what it prizes, and losing ground anyway
  - the Minoans (`empire:e27`): decline: neither true to what it prized nor gaining; eclipsed through no fault of its own: it stayed the same while others rose past it
  - the Kingdom of Kush (`empire:e69`): a golden age: doing what it has always wanted, and thriving on it
  - the Pirate State (`empire:e80`): decline: neither true to what it prized nor gaining
  - the Sea People (`empire:e87`): a golden age: doing what it has always wanted, and thriving on it
- At the end of turn 4:
  - the Babylonians (`empire:e14`): more of what it prizes: artefacts; a golden age: doing what it has always wanted, and thriving on it; renown from a new source: artefacts; no longer renowned for: all areas in asia
  - the Phoenicians (`empire:e21`): a proud people falling behind: true to what it prizes, and losing ground anyway
  - the Minoans (`empire:e27`): a golden age: doing what it has always wanted, and thriving on it
  - the Kingdom of Kush (`empire:e69`): a proud people falling behind: true to what it prizes, and losing ground anyway
  - the Pirate State (`empire:e80`): decline: neither true to what it prized nor gaining
  - the Sea People (`empire:e87`): a proud people falling behind: true to what it prizes, and losing ground anyway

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

- `crit:1` (gap, severity 3) at annal:57 to annal:76: After annal:57 the Pirate State is silent for about fifty years, and then it is overthrown by hill towns that had been paying it tribute quietly since annal:32. Nothing in the window shows the grip of Salmenos weakening or the hill towns' resentment building, so a reader asks what changed between the tribute years and the rising under Tamaru.
- `crit:2` (believability, severity 3) at annal:32: The crews of a few ships, having spent nearly all their plunder on one wall, make the villages and copper smelters of a whole fertile island pay them tribute, and nobody resists for about a century. A reader asks how so small a force made the island's chiefs submit and kept them submitting.
- `crit:3` (missing, severity 2) at annal:32: The founders of Salmenos are raiding crews of men only. Annal:32 says the men at Dimai took wives from the delta villages, but it says nothing like that for Salmenos. A reader asks who the town's people were and how a band of sailors became a settled town that lasted for three generations.
- `crit:4` (missing, severity 2) at annal:32 to annal:57: Utana calls Teuthis a thief of ships and Idomas is said to have quarrelled with him, yet the window never shows Utana or Dimai doing anything about the stolen ships and crews. A reader asks why a sea people as proud as the Minoans let the theft stand for a hundred years.
- `crit:5` (missing, severity 2) at annal:32 to annal:57: We learn nothing about how Salmenos was run beyond Teuthis's own name: who commanded the ships, how plunder and tolls were shared, and whether the captains answered to him or chose among themselves. A reader of this crew-founded state asks who actually held power there.
- `crit:6` (believability, severity 2) at annal:32 to annal:57: Gubla's cedar boats pay toll to Salmenos for generations. In the same years Gubla is strong enough to march its armed men deep into Assyria and fight at Hazru, but it never moves against the tolls on its own sea road, and no other route is mentioned. A reader asks why Gubla put up with this.
- `crit:7` (missing, severity 1) at annal:32: Annal:32 does not say how a toll was actually taken on open water from a single bay: whether ships were stopped at sea, forced to put in at Salmenos, or paid by arrangement. A reader asks what taking toll from passing boats meant in practice.
- `crit:8` (interest, severity 1) at annal:57: In annal:57 the Pirate State gets only one tacked-on sentence that repeats the toll from annal:32 and adds a skill, sailing by night. There is no person, no event and nothing particular to Salmenos in its second generation, so the people fades out between its founding and its fall.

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
