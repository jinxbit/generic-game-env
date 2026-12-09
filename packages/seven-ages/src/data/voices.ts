// The voices of the peoples' annals (Lior, 9 Dec 2026: "Perhaps we need an
// in-style voice per empire - each also having an example passage").
//
// Each people's annals are kept by its own keeper (chronicleRecords.ts) and
// written in its own manner: a family of voices modelled on a real,
// public-domain tradition of record-keeping (the Babylonian Chronicles, Sima
// Qian, the sagas, the Irish annals...), each with its manner in a few lines
// and an example passage. The passages are written fresh for this game, in
// that manner, about invented people and places: they show the manner only,
// and their names, events and images are never to be reused (an example in
// an instruction becomes a pattern in every game).
//
// Every CE empire card has a voice (`CE_VOICES`, by printed card number),
// chosen by its people, region and age; any can be changed here without a
// rulesVersion bump, since nothing here touches GameState.

export interface Voice {
  id: string
  name: string
  /** The real tradition it is modelled on. */
  model: string
  /** How it writes: a few lines. */
  manner: string[]
  /** A passage in that manner (invented people and places; manner only). */
  example: string
}

export const VOICES: Record<string, Voice> = {
  clay: {
    id: 'clay',
    name: 'The clay chronicle',
    model: 'the Babylonian Chronicles and the king lists',
    manner: ['Each year opens with the ruler’s year and its number.', 'Short, flat clauses: who went where, what was taken, who died.', 'Says plainly what did not happen (“the god did not come out”).', 'No praise, no blame; the gods act as often as kings.'],
    example: 'The ninth year of Ammi-taram: the king mustered his troops and marched to the land of Hubra. He besieged Kesh. He did not take it. In the month of Abu the river rose and the levee at Tilla broke; the barley of the lower fields was lost. The king returned to his city. The god did not go out to the festival house. That year the merchants of Hubra paid no silver.',
  },
  stela: {
    id: 'stela',
    name: 'The royal stela',
    model: 'the Egyptian royal annals and the victory stelae of Nubia',
    manner: ['Dated by the king’s regnal year, month and day.', 'The king is the subject of every deed; others obey, bring tribute or are struck down.', 'Order against chaos: the enemy is wretched, the land is made right again.', 'Lists of what was brought, counted exactly.'],
    example: 'Year 4, third month of the flood, day 10, under the majesty of the Lord of the Two Banks, Nebka-ra, given life. His majesty sailed south to the land of Wawet, for the wretched of Irem had rebelled. His majesty struck them; their chiefs were brought bound. List of what was brought to the treasury: gold dust, 40 bags; ebony, 120 logs; cattle, 300. His majesty returned rejoicing, the land at peace.',
  },
  boast: {
    id: 'boast',
    name: 'The royal boast',
    model: 'the Assyrian royal annals, the Akkadian victory inscriptions and the Behistun inscription',
    manner: ['First person: “I”, the king, speaking to future rulers.', 'Formulas that repeat: I marched, I besieged, I conquered, I carried off.', 'Numbers of captives, cities and cattle, large and exact.', 'The gods sent him; the enemy trusted in his own strength.'],
    example: 'I am Sharru-dapin, the mighty king, king of the four rims. In my second campaign Ashur my lord encouraged me. Against Ulluba I marched; its king trusted in his mountains and did not submit. I besieged his city, I conquered it, I carried off 2,140 people, horses, oxen without number. His palace I burned. Upon a stela I wrote the might of my hands and set it up in his city. Let the king after me read it.',
  },
  kings: {
    id: 'kings',
    name: 'The book of kings',
    model: 'the books of Kings and Chronicles, and the royal chronicles of Ethiopia',
    manner: ['Each reign framed: when he began to reign, how long, whom he followed.', 'Judges each ruler by one measure (faith, the covenant, the old law) and says so.', 'Points to other records for the rest (“are they not written in…”).', 'Prophets and sayings carry the turning points.'],
    example: 'In the twelfth year of Abdiram king of Sor, Hiram-baal his son began to reign over the coast, and he reigned eight years. He did what was right in the eyes of the Lady of the harbour, but the high places of the hill country he did not take away. In his days the men of Arwad went over to the king of the north. The rest of his acts, and the ships he built, are they not written in the book of the days of the kings of Sor?',
  },
  inquiry: {
    id: 'inquiry',
    name: 'The inquiry',
    model: 'Herodotus',
    manner: ['A first-person inquirer who asks, hears and weighs.', 'Gives more than one version and says which he believes, and why.', 'Digresses into customs, wonders and the lie of the land.', 'Fortune turns: the great are humbled.'],
    example: 'Concerning the Halysians, the men of the coast say that their first king came over the sea from an island; but the Halysians themselves say they have always lived where they live now, and this I think more likely, for their speech is like no other. This is their custom: they bury a king with his boat. When I asked why, the priests said it was so that he might go home. I report what is said; whether it is true I do not know.',
  },
  consular: {
    id: 'consular',
    name: 'The consular annals',
    model: 'Livy and Tacitus',
    manner: ['Years named by the magistrates who held office.', 'Weighty, compressed sentences; the state and its institutions are the subject.', 'Omens and portents reported in a list, without comment.', 'A short, cold judgement where it bites.'],
    example: 'In the consulship of Marcus Velenius and Gaius Arro, the Volturni broke their treaty. The senate voted war; the levy was held with difficulty, for the plebs remembered the debts of the year before. Portents were reported: a calf born with two heads at Caere, blood in the spring at Lavium. Arro marched first, and quickly; he was defeated more quickly. Velenius recovered the camp. So the year was saved by the consul whom no one had trusted.',
  },
  grand: {
    id: 'grand',
    name: 'The grand historian',
    model: 'Sima Qian and the Spring and Autumn Annals',
    manner: ['Terse entries by season and reign year: “In spring, the duke…”.', 'Rulers, ministers and generals by title and name; speeches given as a few exact words.', 'Heaven’s mandate is gained by virtue and lost by its want.', 'Closes a great entry with “The Grand Historian remarks:” and a short moral judgement.'],
    example: 'In the third year of Duke Ling, in spring, the state of Wei attacked Han and took two walled towns. Minister Zhao Ping advised peace; the duke did not listen. In autumn there were locusts. In winter the duke died; his son Cheng was set up. The Grand Historian remarks: Ling heard good counsel and did not follow it, and his towns went to others. Is it not said that a ruler who will not listen loses what he has?',
  },
  dharma: {
    id: 'dharma',
    name: 'The lineage and the edict',
    model: 'the Puranic lineages, the edicts of Ashoka and the Mahavamsa',
    manner: ['Long lineages: who was born of whom, and how long each reigned.', 'Deeds measured by dharma: gifts to the learned, tanks dug, monasteries founded.', 'The king may speak in edicts, in his own voice, about right conduct.', 'Time is vast and turning; a reign is told as an age.'],
    example: 'After Kumaravarman, his son Devapala ruled for twenty-nine years. He dug the great tank at Selagiri and gave three villages to the learned. In the ninth year of his anointing he conquered the Kalvas; and seeing the many slain and carried away, he grieved, and had it written on the rock: “Victory by the sword is no victory. The beloved of the gods desires that all beings be safe.” After him ruled Sivadatta, who was not like him.',
  },
  steppe: {
    id: 'steppe',
    name: 'The khagan’s stone',
    model: 'the Orkhon inscriptions and the Secret History of the Mongols',
    manner: ['A ruler speaks to his people: “Hear me, my people”.', 'Plain words of hunger, horses, grazing, campaigns counted on fingers.', 'Blames the people when they strayed, praises the forefathers.', 'Places by rivers, mountains and pastures.'],
    example: 'Hear my words, you begs and people of the Tolos. My father the khagan, with seventeen men, set out. Those who heard came to him; they became seventy, then seven hundred. We had no horses; we took horses. We had no grazing; we took grazing. Six times we went to the river Selen and fought twelve battles. Because you left your khagan and went to the south, you died there. I have written this on the eternal stone so that you may know.',
  },
  saga: {
    id: 'saga',
    name: 'The saga',
    model: 'the Icelandic sagas and the Kalevala runes',
    manner: ['Begins with a man or woman and their kin: “There was a man named…”.', 'Understatement; deeds told without feeling, feeling shown by deeds.', 'Short dialogue that cuts; a feud passed down the generations.', 'Fate is known and met calmly.'],
    example: 'There was a man named Ulf, son of Asgrim, who lived at Hvalnes. He was a big man and not much given to talk. His neighbour Starri said that Ulf’s sheep grazed on his land. Ulf said, “Then they have good taste.” In the spring Starri was found dead by the ford, and no one said who had done it. Ulf went abroad that summer and was gone three winters. Men said that was the beginning of the trouble in the valley.',
  },
  bardic: {
    id: 'bardic',
    name: 'The annals of the monks and bards',
    model: 'the Irish annals and the bardic praise poems',
    manner: ['Bare entries headed by the year: battles, deaths, slaughters, “the burning of…”.', 'Each death with its epithet and lineage: “Fland son of Ronan, king of the Ui Deda, died”.', 'Weather, plague and portents among the kings.', 'Now and then a quatrain of verse set in the entry.'],
    example: 'Kl. The battle of Mag Lena, in which fell Conall Cerr son of Echu, king of the Ard, and many others. Great snow, so that the cattle died. The burning of Cell Ruis by the men of the islands. Death of Ethne daughter of Faelan, wise woman of the ford. Of whom was said: “Cold the wind on Mag Lena, / Red the ford where Conall lay; / Ethne’s word had warned of it / And no one listened on that day.”',
  },
  isnad: {
    id: 'isnad',
    name: 'The chain of transmitters',
    model: 'al-Tabari, Ibn Khaldun and the court chronicles of the sultanates',
    manner: ['Year by year, each event told with who told it: “It was related to me by…, from…”.', 'Gives the different reports side by side and ends “God knows best”.', 'Names, titles and lineages in full; the ruler’s justice or tyranny weighed.', 'Dynasties rise and decay as the bonds of solidarity grow and weaken.'],
    example: 'In this year, the year four hundred and twelve, the emir Rashid ibn Hamdan marched on Qalbar. It was related to me by Yusuf the scribe, from his father, who was present, that the people of the city opened the gates by night. Another report says they were betrayed by the keeper of the water-gate. Rashid pardoned the elders and taxed the merchants a fifth. And God knows best which of the reports is true.',
  },
  griot: {
    id: 'griot',
    name: 'The griot’s word',
    model: 'the griots’ epic of Sundiata and the praise poetry of southern Africa',
    manner: ['A singer who speaks to the listeners: “Listen, children of…”.', 'Praise names and lineages; the hero’s mother and his hard youth.', 'Power is owed to the ancestors, the hunters and the smiths.', 'Repetition and call; a lesson for those who listen.'],
    example: 'Listen, sons of Kanu, to the word of the singer, for I keep the speech of the kings. Bakari was the son of Sundu, who was the son of the buffalo-woman. When he was a child he could not walk, and the wives laughed. But the smith made him an iron staff, and he stood. He who is laughed at today, listen, may rule tomorrow. Bakari of the Iron Staff! Bakari who drank from the river of his enemies! The land was his.',
  },
  monastic: {
    id: 'monastic',
    name: 'The monastery chronicle',
    model: 'the Anglo-Saxon Chronicle and the Russian Primary Chronicle',
    manner: ['“In this year” and the year of the Lord (or of the world).', 'Kings succeed, bishops are hallowed, raiders come; told side by side.', 'Comets, famine and the deaths of churchmen weigh as much as battles.', 'Sin brings punishment; the chronicler prays more than he judges.'],
    example: 'In this year King Eadric fought against the heathen host at Wylmere, and there was great slaughter on either side, and the heathen had possession of the place of slaughter. And in the same year a star with a tail was seen for seven nights. Abbot Ceolwine died, and Brihtwald succeeded him. And the next year there was a great famine, for our sins, and men ate the bark of trees.',
  },
  stone: {
    id: 'stone',
    name: 'The calendar stone',
    model: 'the Maya stelae and the royal histories kept on Andean knotted cords',
    manner: ['Exact count of days: the date first, then the deed.', 'Seatings in lordship, accessions, captures, star-wars, dedications.', 'The ruler by his full name and titles; captives by theirs.', 'Each event linked to earlier ones by a counted span of time.'],
    example: 'On 9 Ak’bal 6 Yaxk’in he was seated in lordship, Lord Jaguar-Smoke, holy lord of Tz’unun, third in the line. Twelve days, three winals, two tuns after it, it was star-war at Pakal Ha; captured was Ah Chuk, sahal of the river lord. On 4 Kimi 14 Sotz’ the stone was planted at the house of the four skies. It is his monument.',
  },
  ancestor: {
    id: 'ancestor',
    name: 'The ancestor song',
    model: 'the Polynesian genealogical chants and the wampum recitations',
    manner: ['A genealogy chanted: “Born was…, born was…”, ancestor by ancestor.', 'Voyages, migrations and the land itself: islands, rivers, mountains named as kin.', 'Agreements kept by recitation (“this is the belt of…”).', 'Repetition and parallel lines; no dates, only generations.'],
    example: 'Born was Tanoa of the long canoe, born was Hina-of-the-reef his wife; from them came Ruamoko, who sailed toward the setting star and found the island of the two waters. Twelve generations they lived on the island of the two waters. Then came the dry years, and Kaupe took the canoes east again. This is the line of Kaupe; this is the land that is our elder brother; we name it so that it remembers us.',
  },
  ledger: {
    id: 'ledger',
    name: 'The ship’s log',
    model: 'ships’ logs and the articles of the sea-rovers',
    manner: ['Dated entries, wind and position first.', 'What was sighted, chased, taken and shared out, in plain counts.', 'The company decides by vote; the articles are quoted.', 'Deaths and desertions listed without comment.'],
    example: 'Third day after the new moon. Wind fresh from the east. Sighted two sail off the cape at first light; gave chase. Took the lesser by noon, a grain ship out of Merat, no resistance. Shares by the articles: a full share to each man, two to the steersman, one and a half to the cook. Voted to burn her. Drowned: Tasso, fell from the yard. Run off in the night: the two men taken aboard at Fenna.',
  },
  enlightenment: {
    id: 'enlightenment',
    name: 'The learned history',
    model: 'Gibbon and the national historians of the nineteenth century',
    manner: ['Long, balanced periods; irony at the expense of the powerful.', 'Causes weighed: commerce, institutions, the character of the people.', 'The nation as the subject, moving towards (or away from) liberty.', 'Footnote-minded: says what the documents allow and what they do not.'],
    example: 'The republic of the Seven Rivers was founded, as most republics are, by men who had no intention of founding anything. The merchants of the delta wished only to pay less to a distant crown; the crown, with that genius for error which distinguishes declining powers, chose to collect more. Within a generation the merchants had become citizens, and the citizens, having discovered the pleasures of self-government, discovered also its expense.',
  },
  dispatch: {
    id: 'dispatch',
    name: 'The dispatch',
    model: 'telegraphic news dispatches and official communiqués',
    manner: ['Short paragraphs, the most important fact first.', 'Date-lined: place, day.', 'Official statements quoted; numbers given and attributed (“according to the ministry”).', 'Neutral, hurried, sometimes contradicted in the next dispatch.'],
    example: 'NOVA PORTA, 14 MARCH. Government troops entered the northern capital early today after three days of fighting, a ministry statement said. The rebel council, which had held the city since January, could not be reached for comment. According to the Red Crescent, at least 400 people were killed. A spokesman said the president would address the nation tonight. Earlier reports that the council had surrendered were later withdrawn.',
  },
}

/** The voice of every CE empire card, by printed card number. */
export const CE_VOICES: Record<number, keyof typeof VOICES> = {
  // Mesopotamia and Iran, first ages
  2: 'clay', 3: 'clay', 107: 'clay', 120: 'clay', 163: 'clay',
  6: 'boast', 8: 'boast', 13: 'boast', 16: 'boast', 90: 'boast', 106: 'boast', 121: 'boast',
  // Nile and Red Sea
  1: 'stela', 95: 'stela', 161: 'stela',
  // Levant, Ethiopia, Armenia
  9: 'kings', 45: 'kings', 66: 'kings', 92: 'kings', 145: 'kings',
  // The Greek world
  5: 'inquiry', 15: 'inquiry', 56: 'inquiry', 62: 'inquiry', 97: 'inquiry', 112: 'inquiry', 116: 'inquiry', 158: 'inquiry',
  // Rome, Italy, Byzantium
  12: 'consular', 43: 'consular', 44: 'consular', 52: 'consular', 54: 'consular', 89: 'consular', 155: 'consular', 162: 'consular',
  // China, Korea, Japan, Vietnam
  4: 'grand', 22: 'grand', 38: 'grand', 55: 'grand', 71: 'grand', 84: 'grand', 100: 'grand', 101: 'grand', 102: 'grand', 103: 'grand', 104: 'grand', 108: 'grand', 111: 'grand', 150: 'grand',
  // India, Sri Lanka, South-East Asia, Tibet
  7: 'dharma', 17: 'dharma', 18: 'dharma', 25: 'dharma', 27: 'dharma', 63: 'dharma', 64: 'dharma', 65: 'dharma', 77: 'dharma', 85: 'dharma', 148: 'dharma',
  // The steppe
  19: 'steppe', 41: 'steppe', 59: 'steppe', 68: 'steppe', 72: 'steppe', 93: 'steppe', 113: 'steppe', 115: 'steppe', 117: 'steppe', 127: 'steppe', 130: 'steppe', 132: 'steppe', 147: 'steppe',
  // The North and the migrations
  20: 'saga', 23: 'saga', 28: 'saga', 30: 'saga', 36: 'saga', 53: 'saga', 70: 'saga', 94: 'saga', 124: 'saga', 125: 'saga', 144: 'saga',
  // The Celtic world
  14: 'bardic', 74: 'bardic', 87: 'bardic', 119: 'bardic',
  // The Islamic world and the Sahel
  24: 'isnad', 31: 'griot', 47: 'isnad', 48: 'isnad', 69: 'isnad', 80: 'isnad', 82: 'isnad', 83: 'isnad', 86: 'isnad', 105: 'isnad', 109: 'isnad', 126: 'isnad', 128: 'isnad', 131: 'isnad',
  // Africa south of the Sahara
  42: 'griot', 51: 'griot', 67: 'griot', 81: 'griot', 114: 'griot', 118: 'griot',
  // Christian Europe
  21: 'monastic', 26: 'monastic', 32: 'monastic', 33: 'monastic', 34: 'monastic', 35: 'monastic', 37: 'monastic', 39: 'monastic', 40: 'monastic', 46: 'monastic', 49: 'monastic', 91: 'monastic', 146: 'monastic', 156: 'monastic', 157: 'monastic', 159: 'monastic', 165: 'monastic',
  // The Americas, first peoples
  10: 'stone', 11: 'stone', 57: 'stone', 58: 'stone', 60: 'stone', 61: 'stone', 110: 'stone',
  // Peoples of the islands, the plains and the far north
  73: 'ancestor', 75: 'ancestor', 76: 'ancestor', 78: 'ancestor', 79: 'ancestor', 88: 'ancestor', 122: 'ancestor', 123: 'ancestor', 129: 'ancestor', 160: 'ancestor',
  // Sea-rovers
  98: 'ledger',
  // New nations
  50: 'enlightenment', 99: 'enlightenment', 135: 'enlightenment', 136: 'enlightenment', 137: 'enlightenment', 138: 'enlightenment', 140: 'enlightenment', 142: 'enlightenment', 143: 'enlightenment',
  // The twentieth century
  29: 'dispatch', 96: 'dispatch', 133: 'dispatch', 134: 'dispatch', 139: 'dispatch', 141: 'dispatch', 149: 'dispatch', 151: 'dispatch', 152: 'dispatch', 153: 'dispatch', 154: 'dispatch', 164: 'dispatch',
}

/** The voice of an empire card (CE cards only: id 1000 + printed number), or null. */
export function voiceOfCard(cardId: number): Voice | null {
  const id = cardId >= 1000 ? CE_VOICES[cardId - 1000] : undefined
  return id ? VOICES[id] ?? null : null
}
