// SAMPLE cards — invented, placed on the sample map (RULES.md AMBIG-3). The
// real deck (110 Classic / 165 Deluxe cards) wasn't supplied. Each card has
// three faces: an empire, an artefact and an event (Terms of play: Card deck).
//
// Add cards by adding lines here or, better, a new file in this directory
// listed in ./index.ts (one file per set: 'core', a fan expansion, ...).
// See ./README.md for every field.

import type { Card, EventSide, LeaderType } from '../../types.ts'
import { parseGlory } from './notation.ts'

interface Spec {
  id: number
  value: number
  name: string
  ages: number[]
  setup: number
  starts: string[]
  money: number
  trade: number
  leaders: number
  glory: string
  artefact: string
  event: string
  more?: Partial<Card['empire']>
  named?: [age: number, name: string, types: LeaderType[]][]
}

/** Sample events. `hook` names an implemented effect (engine/events.ts); the rest are logged only for now (card effects come later). */
export const SAMPLE_EVENTS: Record<string, EventSide> = {
  goldMine: { name: 'Gold mine', timing: ['civilise'], text: 'Pick a card: the target empire gains money equal to its value.', hook: 'goldMine' },
  kismet: { name: 'Kismet!', timing: ['destiny'], text: 'Draw 2 cards.', hook: 'kismet' },
  plague: { name: 'Plague', timing: ['civilise'], text: 'Disorder one area of the target empire.', hook: 'plague' },
  bumperHarvest: { name: 'Bumper harvest', timing: ['production'], text: 'Double the target empire’s income this Production.' },
  drought: { name: 'Drought', timing: ['production'], text: 'Halve the target empire’s income this Production.' },
  newDynasty: { name: 'New dynasty', timing: ['civilise'], text: 'Pick a card; on a high value, the target empire changes hands.' },
  badAugury: { name: 'Bad augury', timing: ['any'], text: 'Cancel an event played on one of your empires.' },
  counterspy: { name: 'Counterspy', timing: ['any'], text: 'Cancel I spy.' },
  iSpy: { name: 'I spy', timing: ['civilise'], text: 'Look at another player’s hand.' },
  mercenaries: { name: 'Mercenaries', timing: ['start', 'production'], text: 'Build units at half cost.' },
  vitesse: { name: 'Vitesse!', timing: ['any'], text: 'Units in one stack gain +1 movement.' },
  assassins: { name: 'Assassins', timing: ['civilise'], text: 'Attempt to assassinate a leader (up to 3 picks).' },
  fires: { name: 'Fires', timing: ['civilise'], text: 'Pick a card minus the target’s leaders: that many areas are disordered.' },
  gloryHumbug: { name: 'Glory? Humbug', timing: ['harvest'], text: 'No one gains glory this Harvest.' },
  gloriousPity: { name: 'Glorious pity', timing: ['harvest'], text: 'The target player claims glory up to 100, challenged by others.' },
  uprising: { name: 'Uprising', timing: ['civilise'], text: 'Kingdom units rise in a disordered area.' },
}

const G = (s: string) => parseGlory(s)

const SPECS: Spec[] = [
  { id: 1, value: 3, name: 'Egyptians', ages: [1, 2], setup: 0, starts: ['egypt'], money: 15, trade: 1, leaders: 2, glory: 'cities2 artefacts2 homeland', artefact: 'greatPyramid', event: 'newDynasty', more: { gold: true }, named: [[1, 'Imhotep', ['builder']]] },
  { id: 2, value: 5, name: 'Sumerians', ages: [1], setup: 0, starts: ['mesopotamia'], money: 12, trade: 2, leaders: 1, glory: 'cities3 progress1 !progress1', artefact: 'irrigation', event: 'goldMine', more: { gold: true } },
  { id: 3, value: 2, name: 'Minoans', ages: [1], setup: 0, starts: ['graecia'], money: 10, trade: 2, leaders: 1, glory: 'ships2 area:europe:sea1', artefact: 'colossus', event: 'mercenaries', more: { gold: true, galleysInOcean: false } },
  { id: 4, value: 6, name: 'Hittites', ages: [1, 2], setup: -1, starts: ['anatolia'], money: 14, trade: 0, leaders: 2, glory: 'land2 cavalry1', artefact: 'oracle', event: 'plague', more: { gold: true, elites: 1 } },
  { id: 5, value: 4, name: 'Phoenicians', ages: [1, 2], setup: 0, starts: ['palestine'], money: 15, trade: 3, leaders: 1, glory: 'ships2 money2 !winTrade1', artefact: 'pharos', event: 'iSpy', more: { gold: true, noCavalry: true } },
  { id: 6, value: 1, name: 'Assyrians', ages: [1, 2], setup: -3, starts: ['mesopotamia', 'caucasus'], money: 15, trade: -1, leaders: 2, glory: 'land3 area:asia:land1', artefact: 'hangingGardens', event: 'fires', more: { gold: true, convert: true } },
  { id: 7, value: 0, name: 'Indus Valley', ages: [1], setup: 0, starts: ['indus'], money: 10, trade: 1, leaders: 1, glory: 'cities2 res:grain', artefact: 'hinduism', event: 'kismet', more: { gold: true } },
  { id: 8, value: 7, name: 'Shang', ages: [1, 2], setup: 0, starts: ['huangHe'], money: 12, trade: 0, leaders: 2, glory: 'cities2 area:china:land2 homeland', artefact: 'confucianism', event: 'bumperHarvest', more: { gold: true } },
  { id: 9, value: 3, name: 'Celts', ages: [1, 2, 3], setup: -2, starts: ['gallia', 'britannia'], money: 8, trade: -1, leaders: 2, glory: 'land2 area:europe:land1', artefact: 'pantheism', event: 'uprising', more: { gold: true, barbarianAges: [1, 2] } },
  { id: 10, value: 5, name: 'Scythians', ages: [1, 2], setup: -2, starts: ['ukraine'], money: 6, trade: -1, leaders: 1, glory: 'cavalry2 area:europe:land1', artefact: 'peaceTreaty', event: 'vitesse', more: { gold: true, barbarianAges: [1, 2, 3], noShips: true, elites: 1 } },
  { id: 11, value: 2, name: 'Carthaginians', ages: [2, 3], setup: -1, starts: ['carthage'], money: 15, trade: 2, leaders: 2, glory: 'ships2 money1 area:africa:all1', artefact: 'forum', event: 'counterspy', named: [[2, 'Hannibal', ['tactician', 'strategist']]] },
  { id: 12, value: 6, name: 'Romans', ages: [2, 3], setup: -1, starts: ['latium'], money: 18, trade: 1, leaders: 3, glory: 'land3 cities2 area:italy:land1 homeland', artefact: 'pavedRoads', event: 'assassins', more: { elites: 1 }, named: [[2, 'Caesar', ['tactician', 'administrator']]] },
  { id: 13, value: 4, name: 'Hellenes', ages: [2, 3], setup: 0, starts: ['graecia', 'thracia'], money: 14, trade: 2, leaders: 3, glory: 'artefacts3 progress2', artefact: 'greatLibrary', event: 'badAugury', named: [[2, 'Aristotle', ['philosopher', 'scientist']]] },
  { id: 14, value: 3, name: 'Macedonians', ages: [2], setup: 0, starts: ['thracia'], money: 12, trade: 1, leaders: 2, glory: 'land2 area:asia:land2 !takeArea1', artefact: 'greatWall', event: 'gloryHumbug', more: { elites: 1, specialManoeuvres: 1 }, named: [[2, 'Alexander', ['tactician', 'strategist', 'explorer']]] },
  { id: 15, value: 7, name: 'Persians', ages: [1, 2, 3], setup: -1, starts: ['persia', 'mesopotamia'], money: 20, trade: 1, leaders: 2, glory: 'cities2 land2 area:asia:all1', artefact: 'templeOfDiana', event: 'goldMine', named: [[2, 'Cyrus', ['administrator']]] },
  { id: 16, value: 1, name: 'Mauryans', ages: [2, 3], setup: -1, starts: ['ganges', 'indus'], money: 15, trade: 1, leaders: 2, glory: 'area:india:land3 cities1', artefact: 'buddhism', event: 'kismet', named: [[2, 'Ashoka', ['religious', 'administrator']]] },
  { id: 17, value: 5, name: 'Qin', ages: [2, 3], setup: -2, starts: ['huangHe', 'yangtze'], money: 14, trade: 0, leaders: 2, glory: 'artefacts3 area:china:land2', artefact: 'greatWall', event: 'plague' },
  { id: 18, value: 0, name: 'Huns', ages: [2, 3], setup: -3, starts: ['mongolia', 'bactria'], money: 6, trade: -2, leaders: 1, glory: 'cavalry3 artefacts1 !takeArea1', artefact: 'religiousStrife', event: 'fires', more: { barbarianAges: [2, 3], noShips: true, elites: 2 }, named: [[3, 'Attila', ['tactician', 'strategist']]] },
  { id: 19, value: 2, name: 'Parthians', ages: [2, 3], setup: -2, starts: ['persia'], money: 12, trade: 1, leaders: 2, glory: 'cavalry2 money1', artefact: 'judaism', event: 'mercenaries' },
  { id: 20, value: 6, name: 'Han', ages: [2, 3, 4], setup: -1, starts: ['huangHe', 'yangtze', 'tibet'], money: 18, trade: 1, leaders: 3, glory: 'cities3 area:china:all2 homeland', artefact: 'summerPalace', event: 'bumperHarvest' },
  { id: 21, value: 4, name: 'Franks', ages: [3, 4], setup: -2, starts: ['gallia', 'burgundy'], money: 15, trade: 0, leaders: 2, glory: 'land2 area:europe:land2 religion:christianity2', artefact: 'christianity', event: 'newDynasty', named: [[3, 'Charlemagne', ['administrator', 'religious']]] },
  { id: 22, value: 3, name: 'Byzantines', ages: [3, 4], setup: -2, starts: ['thracia', 'anatolia'], money: 20, trade: 2, leaders: 2, glory: 'cities2 artefacts2 religion:christianity1', artefact: 'greatTemple', event: 'counterspy', more: { convert: true } },
  { id: 23, value: 7, name: 'Umayyads', ages: [3, 4], setup: -1, starts: ['arabia', 'mecca'], money: 15, trade: 1, leaders: 2, glory: 'religion:islam3 area:africa:land1 !takeArea1', artefact: 'islam', event: 'assassins', more: { elites: 1 } },
  { id: 24, value: 5, name: 'Vikings', ages: [3, 4], setup: -2, starts: ['scandinavia'], money: 10, trade: 0, leaders: 2, glory: 'ships3 nonEuropean2:all', artefact: 'rutters', event: 'vitesse', more: { galleysInOcean: true, countDesertTundra: true } },
  { id: 25, value: 1, name: 'Khmer', ages: [3, 4], setup: -2, starts: ['siam'], money: 12, trade: 1, leaders: 2, glory: 'cities2 res:elephant', artefact: 'machuPichu', event: 'drought' },
  { id: 26, value: 6, name: 'Mongols', ages: [3, 4], setup: -1, starts: ['mongolia'], money: 10, trade: -1, leaders: 2, glory: 'cavalry3 area:world:land2 !takeArea1', artefact: 'oracle', event: 'uprising', more: { barbarianAges: [3], noShips: true, elites: 2 }, named: [[3, 'Genghis Khan', ['tactician', 'strategist', 'administrator']]] },
  { id: 27, value: 2, name: 'Song', ages: [3, 4], setup: -1, starts: ['yangtze'], money: 16, trade: 2, leaders: 2, glory: 'progress2 money2', artefact: 'printing', event: 'iSpy' },
  { id: 28, value: 4, name: 'Venetians', ages: [3, 4, 5], setup: -1, starts: ['padania'], money: 16, trade: 3, leaders: 1, glory: 'money3 ships1 !winTrade1', artefact: 'greatShipyard', event: 'goldMine', more: { noCavalry: true } },
  { id: 29, value: 3, name: 'Seljuks', ages: [3], setup: -2, starts: ['anatolia', 'persia'], money: 10, trade: 0, leaders: 2, glory: 'cavalry2 religion:islam1', artefact: 'heresy', event: 'plague', more: { elites: 1 } },
  { id: 30, value: 0, name: 'Normans', ages: [3, 4], setup: -1, starts: ['gallia'], money: 12, trade: 0, leaders: 2, glory: 'land2 area:britain:land2', artefact: 'defenderOfFaith', event: 'badAugury', named: [[3, 'William', ['tactician', 'administrator']]] },
  { id: 31, value: 5, name: 'Ottomans', ages: [4, 5], setup: -2, starts: ['anatolia', 'thracia'], money: 20, trade: 1, leaders: 3, glory: 'land3 area:europe:land1 religion:islam2', artefact: 'autocracy', event: 'mercenaries', more: { elites: 1 }, named: [[4, 'Suleiman', ['administrator', 'builder']]] },
  { id: 32, value: 7, name: 'Spanish', ages: [4, 5], setup: -1, starts: ['castile', 'andalucia'], money: 18, trade: 1, leaders: 2, glory: 'nonEuropean3:all religion:christianity1 money1', artefact: 'renaissance', event: 'kismet', named: [[4, 'Columbus', ['explorer']]] },
  { id: 33, value: 2, name: 'English', ages: [4, 5, 6], setup: -1, starts: ['britannia'], money: 16, trade: 2, leaders: 2, glory: 'ships3 nonEuropean2:all homeland', artefact: 'democracy', event: 'counterspy', named: [[4, 'Elizabeth', ['administrator']], [4, 'Shakespeare', ['artist']]] },
  { id: 34, value: 6, name: 'French', ages: [4, 5, 6], setup: -1, starts: ['gallia', 'burgundy'], money: 18, trade: 1, leaders: 3, glory: 'land2 artefacts2 nonEuropean3:all homeland', artefact: 'forbiddenCity', event: 'newDynasty', named: [[5, 'Napoleon', ['tactician', 'strategist']]] },
  { id: 35, value: 4, name: 'Russians', ages: [4, 5, 6, 7], setup: -2, starts: ['muscovy'], money: 14, trade: 0, leaders: 2, glory: 'land3 area:asia:land2', artefact: 'socialism', event: 'drought', more: { countDesertTundra: true } },
  { id: 36, value: 1, name: 'Mughals', ages: [4, 5], setup: -1, starts: ['indus', 'ganges'], money: 18, trade: 1, leaders: 2, glory: 'cities3 area:india:land2 religion:islam1', artefact: 'greatUniversity', event: 'fires' },
  { id: 37, value: 3, name: 'Ming', ages: [4, 5], setup: -1, starts: ['huangHe', 'yangtze'], money: 20, trade: 0, leaders: 2, glory: 'cities3 artefacts2', artefact: 'forbiddenCity', event: 'bumperHarvest' },
  { id: 38, value: 5, name: 'Dutch', ages: [4, 5, 6], setup: -1, starts: ['schleswig'], money: 16, trade: 3, leaders: 1, glory: 'money3 ships2', artefact: 'concentratedOwnership', event: 'goldMine' },
  { id: 39, value: 2, name: 'Portuguese', ages: [4, 5], setup: -1, starts: ['castile'], money: 14, trade: 2, leaders: 2, glory: 'nonEuropean3:sea ships1', artefact: 'rutters', event: 'vitesse', more: { galleysInOcean: true } },
  { id: 40, value: 0, name: 'Aztecs', ages: [3, 4], setup: -3, starts: ['mexico'], money: 12, trade: -1, leaders: 2, glory: 'cities2 res:gold area:america:land2', artefact: 'pantheism', event: 'plague', more: { noCavalry: true, noShips: true } },
  { id: 41, value: 6, name: 'Germans', ages: [5, 6, 7], setup: -1, starts: ['germania'], money: 18, trade: 1, leaders: 2, glory: 'land3 progress2 homeland', artefact: 'industrialRevolution', event: 'uprising', named: [[6, 'Bismarck', ['administrator']]] },
  { id: 42, value: 3, name: 'Americans', ages: [5, 6, 7], setup: -1, starts: ['newEngland'], money: 20, trade: 2, leaders: 3, glory: 'progress3 money2 area:northAmerica:land2', artefact: 'universalSuffrage', event: 'counterspy', named: [[5, 'Lincoln', ['populist']], [6, 'Edison', ['scientist']]] },
  { id: 43, value: 7, name: 'Brazilians', ages: [5, 6, 7], setup: -2, starts: ['brazil'], money: 14, trade: 1, leaders: 2, glory: 'area:southAmerica:land3 cities1', artefact: 'capitalism', event: 'bumperHarvest' },
  { id: 44, value: 4, name: 'Italians', ages: [5, 6, 7], setup: -2, starts: ['latium', 'padania'], money: 16, trade: 1, leaders: 2, glory: 'artefacts3 homeland', artefact: 'radio', event: 'iSpy', named: [[6, 'Marconi', ['scientist']]] },
  { id: 45, value: 1, name: 'Japanese', ages: [5, 6, 7], setup: -2, starts: ['malaya'], money: 16, trade: 2, leaders: 2, glory: 'ships3 progress1', artefact: 'railways', event: 'assassins', more: { twoReligions: true } },
  { id: 46, value: 5, name: 'Soviets', ages: [6, 7], setup: -1, starts: ['muscovy', 'ukraine'], money: 20, trade: 0, leaders: 3, glory: 'land3 area:world:land2', artefact: 'socialism', event: 'fires', named: [[6, 'Lenin', ['populist']]] },
  { id: 47, value: 2, name: 'Indians', ages: [6, 7], setup: -1, starts: ['ganges', 'indus', 'deccan'], money: 20, trade: 1, leaders: 2, glory: 'cities3 area:india:all2 religion:hinduism1', artefact: 'democracy', event: 'drought', named: [[6, 'Gandhi', ['religious', 'populist']]] },
  { id: 48, value: 6, name: 'Chinese Republic', ages: [6, 7], setup: -1, starts: ['huangHe', 'yangtze'], money: 22, trade: 1, leaders: 2, glory: 'cities3 progress2', artefact: 'computing', event: 'newDynasty' },
  { id: 49, value: 3, name: 'Space Agency', ages: [7], setup: 0, starts: ['newEngland'], money: 25, trade: 2, leaders: 2, glory: 'progress3 artefacts2', artefact: 'satellites', event: 'gloriousPity' },
  { id: 50, value: 0, name: 'Pirate State', ages: [3, 4, 5], setup: -3, starts: ['mauretania'], money: 8, trade: 1, leaders: 1, glory: 'ships2 money2 !winTrade1', artefact: 'justRule', event: 'mercenaries', more: { galleysInOcean: true } },
  { id: 51, value: 4, name: 'Zimbabwe', ages: [3, 4], setup: -2, starts: ['nubia'], money: 12, trade: 1, leaders: 1, glory: 'res:gold money1 !tieTrade1', artefact: 'greatZimbabwe', event: 'goldMine' },
  { id: 52, value: 5, name: 'Polish-Lithuanians', ages: [4, 5], setup: -2, starts: ['polonia'], money: 14, trade: 0, leaders: 2, glory: 'land2 cavalry2', artefact: 'revolution', event: 'uprising' },
  { id: 53, value: 2, name: 'Abbasids', ages: [3, 4], setup: -1, starts: ['mesopotamia'], money: 18, trade: 2, leaders: 2, glory: 'artefacts2 progress2 religion:islam1', artefact: 'greatUniversity', event: 'kismet', named: [[3, 'Harun al-Rashid', ['artist', 'philosopher']]] },
  { id: 54, value: 7, name: 'Khazars', ages: [3], setup: -2, starts: ['caucasus'], money: 10, trade: 1, leaders: 1, glory: 'cavalry2 religion:judaism2', artefact: 'judaism', event: 'vitesse' },
  { id: 55, value: 1, name: 'United Nations League', ages: [7], setup: -1, starts: ['britannia', 'gallia'], money: 20, trade: 2, leaders: 3, glory: 'cities2 area:world:all1', artefact: 'unitedNations', event: 'badAugury' },
  { id: 56, value: 3, name: 'Superpower', ages: [7], setup: 0, starts: ['newEngland', 'mexico'], money: 30, trade: 2, leaders: 2, glory: 'progress3 land2', artefact: 'worldWar', event: 'gloryHumbug' },
  { id: 57, value: 6, name: 'Silicon Republic', ages: [7], setup: 0, starts: ['yangtze'], money: 24, trade: 3, leaders: 2, glory: 'progress2 money3', artefact: 'internet', event: 'iSpy' },
  { id: 58, value: 4, name: 'Green Federation', ages: [7], setup: -1, starts: ['scandinavia', 'schleswig'], money: 20, trade: 2, leaders: 2, glory: 'artefacts3 cities1', artefact: 'environmentalSustainability', event: 'drought', more: { countDesertTundra: true } },
  { id: 59, value: 5, name: 'Mars Colony', ages: [7], setup: 1, starts: ['nubia'], money: 25, trade: 2, leaders: 1, glory: 'progress3', artefact: 'moonLanding', event: 'kismet' },
  { id: 60, value: 2, name: 'Machine Collective', ages: [7], setup: 1, starts: ['siberia'], money: 25, trade: 1, leaders: 1, glory: 'progress2 artefacts1', artefact: 'generalAI', event: 'plague' },
  { id: 61, value: 0, name: 'Social Network', ages: [7], setup: 0, starts: ['mexico'], money: 22, trade: 2, leaders: 2, glory: 'money2 artefacts1', artefact: 'socialMedia', event: 'gloriousPity' },
  { id: 62, value: 7, name: 'Space Explorers', ages: [7], setup: 0, starts: ['brazil'], money: 24, trade: 1, leaders: 2, glory: 'progress2 ships1', artefact: 'marsLanding', event: 'vitesse' },
  { id: 63, value: 3, name: 'Canal Company', ages: [5, 6], setup: -1, starts: ['egypt'], money: 20, trade: 3, leaders: 1, glory: 'money2 ships2', artefact: 'greatCanal', event: 'goldMine' },
  { id: 64, value: 1, name: 'Cathedral Builders', ages: [3, 4, 5], setup: -2, starts: ['burgundy'], money: 14, trade: 1, leaders: 2, glory: 'artefacts2 religion:christianity2', artefact: 'greatTemple', event: 'badAugury' },
]

/** Carthage's conditional start (03.004 example): age 1 while the Phoenicians are on the map. */
const CONDITIONAL: Record<number, Card['empire']['conditionalAges']> = {
  11: [{ ages: [1], ifEmpireOnMap: ['Phoenicians'] }],
}

export const SAMPLE_CARDS: Card[] = SPECS.map((s) => {
  const { glory, immediate } = G(s.glory)
  return {
    id: s.id,
    value: s.value,
    set: 'core-sample',
    artefact: s.artefact,
    event: SAMPLE_EVENTS[s.event],
    empire: {
      name: s.name,
      ages: s.ages,
      ...(CONDITIONAL[s.id] ? { conditionalAges: CONDITIONAL[s.id] } : {}),
      setup: s.setup,
      starts: s.starts,
      money: s.money,
      trade: s.trade,
      leaders: s.leaders,
      glory,
      ...(immediate.length ? { immediateGlory: immediate } : {}),
      ...(s.named ? { namedLeaders: s.named.map(([age, name, types]) => ({ age, name, types })) } : {}),
      ...s.more,
    },
  }
})
