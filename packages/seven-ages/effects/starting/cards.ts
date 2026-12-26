// What every empire card prints about its start, copied by hand from the cards
// (never from ../../src/data/cards/ce/index.ts, which is what the cases test):
// the ages, the set-up number, the money and the start areas, with the
// conditions on them as positions to try. ./cards.cases.ts turns each line into
// its cases.

import { cardById } from '../../src/data/cards/index.ts'
import type { EmpireSpec } from '../kit.ts'

export const nameOf = (no: number) => cardById(1000 + no).empire.name

/** A position a condition is tried in. */
export interface Place {
  say: string
  blue?: Partial<EmpireSpec>
  green?: Partial<EmpireSpec>
  /** A neutral kingdom stands here. */
  kingdom?: string
}

/** "& 3 if …": another age it may start in, where the condition holds and where it doesn’t. */
export interface Also {
  age: number
  if: string
  yes: Place[]
  no: Place[]
}

export interface Start {
  /** The card's printed number. */
  no: number
  ages: number[]
  setup: number
  /** Another set-up number while the game is in this age. */
  by?: Record<number, number>
  /** Printed as "the most advanced empire’s age - 7". */
  ageMinus7?: true
  money: number
  perAge?: number
  at: string[]
  /** It starts in one of `at`. */
  oneOf?: true
  /** The card describes its start areas; `at` is one that fits. */
  pick?: string
  /** What must be on the map for it to start there. */
  blue?: Partial<EmpireSpec>
  also?: Also
  /** Never while this empire is in play. */
  notWith?: number
}

const names = (cards: number[], join: string) => cards.map((c) => `the ${nameOf(c)}`).join(` ${join} `)
const plain: Place = { say: 'None of them is in play' }

/** "& n if A (and B) in play". */
function inPlay(age: number, ...cards: number[]): Also {
  const one = (i: number): Place => ({ say: `Only the ${nameOf(cards[i])} are in play`, blue: { card: cards[i] } })
  const all: Place = { say: `${names(cards, 'and').replace('the', 'The')} are in play`, blue: { card: cards[0] }, ...(cards[1] ? { green: { card: cards[1] } } : {}) }
  return { age, if: `${names(cards, 'and')} are in play`, yes: [all], no: [cards.length > 1 ? plain : { say: 'They aren’t in play' }, ...(cards.length > 1 ? cards.map((_, i) => one(i)) : [])] }
}

/** "& n if A (or B) not in play". */
function notInPlay(age: number, ...cards: number[]): Also {
  return { age, if: `${cards.length > 1 ? `neither ${names(cards, 'nor')} are` : `the ${nameOf(cards[0])} aren’t`} in play`, yes: [cards.length > 1 ? plain : { say: 'They aren’t in play' }], no: cards.map((card) => ({ say: `The ${nameOf(card)} are in play`, blue: { card } })) }
}

type Spot = [say: string, blueIn?: string, kingdomIn?: string]
/** A condition on who is in some area. */
function land(age: number, when: string, yes: Spot[], no: Spot[]): Also {
  const place = ([say, blueIn, kingdom]: Spot): Place => ({ say: say[0].toUpperCase() + say.slice(1), ...(blueIn ? { blue: { areas: [blueIn] } } : {}), ...(kingdom ? { kingdom } : {}) })
  return { age, if: when, yes: yes.map(place), no: no.map(place) }
}

/** "& n if start area (neutral or) controlled by an empire with no, or a disordered capital". */
function heldBy(age: number, areas: string[], neutral: boolean): Also {
  const nobody: Place = { say: 'Nobody holds it' }
  const kingdom: Place = { say: 'A neutral kingdom holds it', kingdom: areas[0] }
  return {
    age,
    if: `its start area is ${neutral ? 'neutral, or ' : ''}held by an empire with no capital or with its capital in disorder`,
    yes: [
      ...(neutral ? [nobody, ...(areas.length === 1 ? [kingdom] : [])] : []),
      { say: 'Blue holds it and has no capital', blue: { areas, capital: false } },
      { say: 'Blue holds it, with its capital in Hawaii in disorder', blue: { areas: ['hawaii', ...areas], disordered: ['hawaii'] } },
    ],
    no: [...(neutral ? [] : [nobody]), { say: 'Blue holds it, with its capital in Hawaii in good order', blue: { areas: ['hawaii', ...areas] } }],
  }
}

export const STARTS: Start[] = [
  { no: 1, ages: [1, 2], setup: -1, money: 15, at: ['egypt'], by: { 1: 1 } }, // Pharaonic Egyptians
  { no: 2, ages: [1], setup: 1, money: 12, at: ['mesopotamia'] }, // Sumerians
  { no: 3, ages: [1], setup: -1, money: 10, at: ['sind'] }, // Harappans
  { no: 4, ages: [1], setup: -4, money: 12, at: ['hopeh'], also: notInPlay(2, 108, 100) }, // Shang (Yin)
  { no: 5, ages: [1, 2], setup: -2, money: 12, at: ['greece'] }, // Hellenes
  { no: 6, ages: [1, 2], setup: -3, money: 0, perAge: 15, at: ['assyria'] }, // Assyrians
  { no: 7, ages: [1, 2], setup: -4, money: 15, at: ['transOxiana'], pick: 'a steppe area' }, // Aryans
  { no: 8, ages: [1], setup: -2, money: 15, at: ['cappadocia'], also: land(2, 'Cappadocia is neutral', [['nobody is there'], ['a neutral kingdom is there', undefined, 'cappadocia']], [['Blue is there', 'cappadocia']]) }, // Hittites
  { no: 9, ages: [1, 2], setup: 0, money: 12, at: ['syria'] }, // Phoenicians
  { no: 10, ages: [3, 4], setup: -5, money: 18, at: ['mexico'] }, // Toltecs, Aztecs
  { no: 11, ages: [4], setup: -5, money: 15, at: ['peru'] }, // Incas
  { no: 12, ages: [2], setup: -2, money: 20, at: ['rome'], also: inPlay(1, 52) }, // Romans
  { no: 13, ages: [2], setup: -3, money: 18, at: ['persia'], also: notInPlay(3, 24, 105) }, // Classical Persia
  { no: 14, ages: [1, 2], setup: -1, money: 17, at: ['blackForest', 'austria'] }, // Celts, Gauls
  { no: 15, ages: [2], setup: -3, money: 18, at: ['epirus'], also: inPlay(1, 5) }, // Macedonians
  { no: 16, ages: [2], setup: -4, money: 20, at: ['parthia'] }, // Parthians
  { no: 17, ages: [2, 3], setup: 0, money: 18, at: ['hyderabad'] }, // Mauryans, Guptas
  { no: 18, ages: [5, 6], setup: -3, money: 20, at: ['maharashtra'], also: notInPlay(7, 151) }, // Marathas
  { no: 19, ages: [2, 3, 4, 5], setup: -5, money: 0, perAge: 5, at: ['westSiberia'], pick: 'a steppe area' }, // Steppe Nomads
  { no: 20, ages: [2], setup: -6, money: 20, at: ['baltic'], also: notInPlay(3, 124, 125) }, // Goths
  { no: 21, ages: [3], setup: -5, money: 25, at: ['burgundy', 'blackForest', 'lowCountries'], oneOf: true, also: inPlay(2, 12), notWith: 32 }, // Franks
  { no: 22, ages: [2, 3, 4, 5], setup: -4, money: 12, at: ['honshu'], also: notInPlay(6, 96) }, // The Shogunate
  { no: 23, ages: [2, 3], setup: -5, money: 20, at: ['germany'] }, // Saxons
  { no: 24, ages: [3], setup: -2, money: 20, at: ['medina'], also: inPlay(2, 12, 13) }, // Umayyad
  { no: 25, ages: [3, 4, 5, 6], setup: -2, money: 15, at: ['cambodia'] }, // Khmers
  { no: 26, ages: [2, 3], setup: -5, money: 0, perAge: 7, at: ['ukraine'] }, // Slavs
  { no: 27, ages: [3, 4, 5], setup: -2, money: 18, at: ['java', 'srivijaya'], oneOf: true }, // Srivijayans, Majahapit
  { no: 28, ages: [3, 4, 5, 6, 7], setup: -5, money: 18, at: ['sweden'] }, // Swedes
  { no: 29, ages: [6, 7], setup: -3, money: 25, at: ['honan'], pick: 'one area in China' }, // Modern Chinese
  { no: 30, ages: [3, 4, 5, 6, 7], setup: -6, money: 15, at: ['denmark'] }, // Vikings, Danes
  { no: 31, ages: [3, 4, 5], setup: -6, money: 12, at: ['mali'], also: land(2, 'an empire has units in Mali', [['Blue is there', 'mali']], [['nobody is there']]) }, // Ghana, Mali
  { no: 32, ages: [4, 5, 6, 7], setup: -3, money: 25, at: ['burgundy'], also: inPlay(3, 21) }, // French
  { no: 33, ages: [3, 4, 5, 6, 7], setup: -5, money: 0, perAge: 5, at: ['blackForest'], also: inPlay(2, 12) }, // Germans
  { no: 34, ages: [4, 5, 6, 7], setup: -5, money: 0, perAge: 5, at: ['muscovy', 'novgorod'], oneOf: true, also: inPlay(3, 26) }, // Russians
  { no: 35, ages: [4, 5, 6, 7], setup: -4, money: 20, at: ['castile', 'aragon'], oneOf: true }, // Spanish
  { no: 36, ages: [3], setup: -2, money: 18, at: ['normandy'] }, // Normans
  { no: 37, ages: [4, 5, 6, 7], setup: -2, money: 25, at: ['england'], also: { age: 3, if: 'the Saxons, the Normans or the Vikings, Danes hold England', yes: [23, 36, 30].map((card) => ({ say: `The ${nameOf(card)} hold England`, blue: { card, areas: ['england'] } })), no: [{ say: 'Another empire holds England', blue: { areas: ['england'] } }, { say: 'The Saxons are elsewhere', blue: { card: 23 } }] } }, // English
  { no: 38, ages: [4, 5, 6], setup: -5, money: 25, at: ['manchuria'], also: notInPlay(7, 29) }, // Manchu (Qing)
  { no: 39, ages: [3, 4, 5, 6, 7], setup: -2, money: 15, at: ['poland'] }, // Poles
  { no: 40, ages: [4, 5, 6, 7], setup: -2, money: 10, at: ['portugal'], also: inPlay(3, 35) }, // Portuguese
  { no: 41, ages: [3, 4], setup: -5, money: 30, at: ['mongolia'] }, // Mongols
  { no: 42, ages: [3, 4, 5, 6, 7], setup: -6, money: 15, at: ['zimbabwe'] }, // Zimbabweans
  { no: 43, ages: [3, 4, 5], setup: 1, money: 0, perAge: 4, at: ['cisalpine'], notWith: 44 }, // Venetians
  { no: 44, ages: [4, 5, 6, 7], setup: 0, money: 15, at: ['cisalpine'] }, // Italians
  { no: 45, ages: [2, 3, 4, 5, 6, 7], setup: -4, money: 0, perAge: 3, at: ['ethiopia'] }, // Ethiopians
  { no: 46, ages: [4, 5, 6], setup: -1, money: 15, perAge: 1, at: ['austria'] }, // Hapsburgs
  { no: 47, ages: [4, 5, 6], setup: -1, money: 25, at: ['cappadocia'], by: { 6: -3 }, also: notInPlay(3, 93) }, // Ottomans
  { no: 48, ages: [4, 5, 6], setup: -5, money: 25, at: ['transOxiana'] }, // Mughals
  { no: 49, ages: [4, 5, 6, 7], setup: 0, money: 15, at: ['lowCountries'] }, // Dutch
  { no: 50, ages: [6, 7], setup: -2, money: 0, perAge: 3, at: ['badlands'], pick: 'one North American area', also: { age: 5, if: 'its start area belongs to an empire whose capital is outside North America', yes: [{ say: 'Blue holds the Badlands, with its capital in Rome', blue: { areas: ['rome', 'badlands'] } }], no: [{ say: 'Nobody is in the Badlands' }, { say: 'Blue holds the Badlands, with its capital in Oregon', blue: { areas: ['oregon', 'badlands'] } }] } }, // United States
  { no: 51, ages: [5, 6, 7], setup: -5, money: 12, at: ['zululand'] }, // Zulus
  { no: 52, ages: [2], setup: -2, money: 15, at: ['cisalpine'], also: land(1, 'Cisalpine is unoccupied', [['nobody is there']], [['Blue is there', 'cisalpine'], ['a neutral kingdom is there', undefined, 'cisalpine']]) }, // Etruscans
  { no: 53, ages: [2, 3], setup: -6, money: 20, at: ['blackForest'] }, // Vandals
  { no: 54, ages: [3, 4], setup: -2, money: 10, at: ['thracia'] }, // Byzantines
  { no: 55, ages: [3], setup: -4, money: 18, at: ['manchuria'], also: notInPlay(4, 41) }, // Jurchens
  { no: 56, ages: [2], setup: 0, money: 15, at: ['sicily'], also: inPlay(1, 5) }, // Syracusans
  { no: 57, ages: [1, 2], setup: -7, money: 10, at: ['mexico'], also: notInPlay(3, 58) }, // Teotihuacán, Olmec
  { no: 58, ages: [3], setup: -5, money: 12, at: ['yucatan'], also: inPlay(2, 57) }, // Mayans
  { no: 59, ages: [2], setup: -6, money: 10, at: ['ukraine'], also: land(1, 'any land area in Europe is occupied', [['Blue is in Rome', 'rome']], [['nobody is in Europe']]) }, // Cimmerians
  { no: 60, ages: [2, 3], setup: -7, money: 10, at: ['peru'] }, // Chavin, Mochica
  { no: 61, ages: [3, 4], setup: -6, money: 12, at: ['ecuador'] }, // Chimu
  { no: 62, ages: [1], setup: 1, money: 10, at: ['crete'], also: notInPlay(2, 5) }, // Minoans
  { no: 63, ages: [2], setup: -5, money: 18, at: ['pallava'] }, // Satavahana
  { no: 64, ages: [2, 3, 4], setup: -4, money: 15, at: ['pandya'] }, // Tamils
  { no: 65, ages: [2, 3, 4, 5], setup: -5, money: 17, at: ['sinhala'] }, // Sinhalese
  { no: 66, ages: [2, 3, 4], setup: -5, money: 15, at: ['armenia'] }, // Armenians
  { no: 67, ages: [3, 4, 5, 6], setup: -5, money: 15, at: ['benin'] }, // Benin
  { no: 68, ages: [2, 3], setup: -2, money: 25, at: ['volga'], pick: 'a steppe area' }, // Huns
  { no: 69, ages: [3], setup: -2, money: 15, at: ['mauretania'] }, // Fatimids
  { no: 70, ages: [4, 5, 6, 7], setup: -4, money: 15, at: ['norway'], also: inPlay(3, 30) }, // Norwegians
  { no: 71, ages: [3, 4, 5, 6, 7], setup: -4, money: 15, at: ['korea'] }, // Koreans
  { no: 72, ages: [3, 4], setup: -5, money: 18, at: ['volga'] }, // Magyars
  { no: 73, ages: [2, 3, 4, 5, 6, 7], setup: -5, money: 12, at: ['luzon', 'mindanao'], oneOf: true }, // Polynesians
  { no: 74, ages: [2, 3, 4, 5], setup: -5, money: 15, at: ['scotland'] }, // Picts, Scots
  { no: 75, ages: [3, 4, 5, 6], setup: -7, money: 10, at: ['greatPlains'] }, // Plains Americans
  { no: 76, ages: [2, 3, 4, 5], setup: -6, money: 12, at: ['appalacians', 'newEngland', 'quebec'], oneOf: true }, // Hopewell/Algonquin
  { no: 77, ages: [2, 3, 4, 5, 6, 7], setup: -5, money: 15, at: ['siam'] }, // Siamese
  { no: 78, ages: [1, 2, 3, 4, 5, 6, 7], setup: -6, money: 10, at: ['blueMountains'], by: { 2: -5, 3: -4, 4: -3, 5: -2, 6: -1, 7: 0 }, ageMinus7: true }, // Australians
  { no: 79, ages: [2, 3, 4, 5, 6, 7], setup: -7, money: 8, at: ['papua'] }, // Melanesians
  { no: 80, ages: [4, 5, 6, 7], setup: -6, money: 16, at: ['sudan'] }, // Sudanese
  { no: 81, ages: [4, 5, 6], setup: -6, money: 12, at: ['gabon'] }, // Kongo
  { no: 82, ages: [3, 4, 5], setup: -5, money: 14, at: ['hausa'] }, // Hausa States
  { no: 83, ages: [3, 4, 5, 6], setup: -6, money: 15, at: ['chad'] }, // Kanem, Bornu
  { no: 84, ages: [3, 4, 5, 6, 7], setup: -3, money: 18, at: ['tongKing'] }, // Vietnamese
  { no: 85, ages: [2, 3, 4, 5], setup: -4, money: 15, at: ['champa'] }, // Chams
  { no: 86, ages: [4, 5], setup: -2, money: 20, at: ['alamut'] }, // Safavids
  { no: 87, ages: [2, 3, 4, 5, 6, 7], setup: -5, money: 12, at: ['ireland'] }, // Irish
  { no: 88, ages: [2, 3, 4], setup: -7, money: 8, at: ['keewatin'], pick: 'one North American tundra area' }, // Inuits
  { no: 89, ages: [3, 4, 5, 6], setup: -5, money: 12, at: ['rome'], notWith: 44 }, // Papal States
  { no: 90, ages: [1], setup: -4, money: 18, at: ['alamut'], also: notInPlay(2, 6) }, // Mitanni
  { no: 91, ages: [5, 6, 7], setup: -3, money: 15, at: ['ukraine'] }, // Ukrainians
  { no: 92, ages: [2], setup: -1, money: 18, at: ['carthage'], also: inPlay(1, 9) }, // Carthaginians
  { no: 93, ages: [3], setup: -4, money: 20, at: ['oxiana'], also: notInPlay(4, 47) }, // Seljuks
  { no: 94, ages: [1, 2], setup: -7, money: 12, at: ['finland'] }, // Early Finns
  { no: 95, ages: [1, 2], setup: -6, money: 11, at: ['nubia'] }, // Kingdom of Kush
  { no: 96, ages: [6, 7], setup: -2, money: 20, at: ['honshu'], also: notInPlay(5, 22) }, // Modern Japan
  { no: 97, ages: [1], setup: -4, money: 12, at: ['caucasus'] }, // Amazons
  { no: 98, ages: [1, 2, 3, 4, 5, 6, 7], setup: -3, money: 20, perAge: -1, at: ['cyprus'], pick: 'one neutral coastal area within 3 areas of an empire that may build ships', blue: { areas: ['greece'] } }, // Pirate State
  { no: 99, ages: [1, 2, 3, 4, 5, 6, 7], setup: -2, money: 10, perAge: 1, at: ['cuba'], pick: 'one leaderless land area in disorder, held by an empire whose capital is on another continent', blue: { card: 5, areas: ['rome', 'cuba'], disordered: ['cuba'] } }, // Free State
  { no: 100, ages: [2], setup: -4, money: 20, at: ['shensi'] }, // Qin (Ch’in)
  { no: 101, ages: [2], setup: -3, money: 20, at: ['shansi', 'shensi'], oneOf: true, also: notInPlay(3, 102) }, // Han
  { no: 102, ages: [3], setup: -2, money: 15, at: ['shansi', 'shensi'], oneOf: true, also: notInPlay(2, 101) }, // Tang (T’ang)
  { no: 103, ages: [3], setup: -1, money: 18, at: ['honan', 'kiangsi'], oneOf: true, also: notInPlay(4, 104) }, // Song (Sung)
  { no: 104, ages: [4, 5], setup: 0, money: 25, at: ['kiangsi'], also: inPlay(3, 41) }, // Ming
  { no: 105, ages: [3, 4], setup: 0, money: 20, at: ['parthia'], also: inPlay(2, 24) }, // Abbasid
  { no: 106, ages: [2], setup: -5, money: 15, at: ['oxiana'] }, // Medes
  { no: 107, ages: [1, 2], setup: -3, money: 15, at: ['mesopotamia'] }, // Babylonians
  { no: 108, ages: [1, 2], setup: -5, money: 15, at: ['shansi'] }, // Zhou (Chou)
  { no: 109, ages: [3], setup: -1, money: 10, at: ['alamut'] }, // Assassins
  { no: 110, ages: [1], setup: -1, money: 8, at: ['peru'] }, // Norte Chico
  { no: 111, ages: [1], setup: -5, money: 10, at: ['turkestan'] }, // Xia (Hsia)
  { no: 112, ages: [2], setup: -3, money: 12, at: ['achaea'], also: inPlay(1, 5) }, // Spartans
  { no: 113, ages: [1, 2], setup: -4, money: 12, at: ['transOxiana'] }, // Andronovo
  { no: 114, ages: [2], setup: -4, money: 12, at: ['mauretania', 'numidia'], oneOf: true }, // Numidians
  { no: 115, ages: [2], setup: -4, money: 15, at: ['mongolia'] }, // Xiongnu
  { no: 116, ages: [2], setup: -4, money: 15, at: ['thracia', 'dacia'], oneOf: true, also: land(1, 'Dacia and Thracia are vacant', [['nobody is there']], [['Blue is in Dacia', 'dacia'], ['Blue is in Thracia', 'thracia']]) }, // Thracians
  { no: 117, ages: [2], setup: -7, money: 15, at: ['volga'], also: land(1, 'all steppe areas are vacant', [['nobody is in the steppe']], [['Blue is in Trans-Oxiana', 'transOxiana']]) }, // Scythian/Sarmatian
  { no: 118, ages: [1, 2, 3], setup: -5, money: 10, at: ['benin'] }, // Bantu
  { no: 119, ages: [1], setup: -2, money: 12, at: ['andalucia'] }, // Beaker People
  { no: 120, ages: [1], setup: -2, money: 14, at: ['persia'], also: notInPlay(2, 13) }, // Elamites
  { no: 121, ages: [1], setup: -2, money: 15, at: ['assyria'] }, // Akkadians
  { no: 122, ages: [4, 5], setup: -5, money: 15, at: ['newEngland'], also: notInPlay(6, 50) }, // Iroquois
  { no: 123, ages: [3], setup: -6, money: 10, at: ['grandCanyon'], also: notInPlay(4, 75) }, // Pueblo People
  { no: 124, ages: [3], setup: -2, money: 15, at: ['alps'], also: inPlay(2, 20) }, // Ostrogoths
  { no: 125, ages: [3], setup: -2, money: 12, at: ['dacia'], also: inPlay(2, 20) }, // Visigoths
  { no: 126, ages: [4], setup: -2, money: 20, at: ['transOxiana'], also: inPlay(3, 41) }, // Timurids
  { no: 127, ages: [3, 4], setup: -3, money: 15, at: ['volga'] }, // Golden Horde
  { no: 128, ages: [3, 4], setup: -4, money: 15, at: ['deccan'] }, // Delhi Sultanate
  { no: 129, ages: [4, 5, 6], setup: -4, money: 12, at: ['chile'] }, // Mapuche
  { no: 130, ages: [4, 5], setup: -5, money: 15, at: ['donBasin'] }, // Don Cossacks
  { no: 131, ages: [3, 4], setup: -6, money: 15, at: ['egypt'] }, // Mamluks
  { no: 132, ages: [3], setup: -4, money: 15, at: ['hungary'] }, // Pannonian Avars
  { no: 133, ages: [7], setup: -2, money: 20, at: ['cappadocia'], also: inPlay(6, 47) }, // Turkey
  { no: 134, ages: [7], setup: -2, money: 20, at: ['muscovy'], also: { ...inPlay(6, 34), yes: [{ say: 'The Russians are in play, without money', blue: { card: 34, money: 0 } }] } }, // Soviet Union
  { no: 135, ages: [6, 7], setup: -3, money: 20, at: ['rioGrandeDoSul'], also: heldBy(5, ['rioGrandeDoSul'], true) }, // Brazil
  { no: 136, ages: [6, 7], setup: -2, money: 17, at: ['argentina'], also: heldBy(5, ['argentina'], true) }, // Argentina
  { no: 137, ages: [6, 7], setup: -3, money: 20, at: ['mexico'], also: heldBy(5, ['mexico'], true) }, // Mexico
  { no: 138, ages: [6, 7], setup: -1, money: 15, at: ['quebec'], also: heldBy(5, ['quebec'], true) }, // Canada
  { no: 139, ages: [7], setup: -3, money: 18, at: ['benin'], also: heldBy(6, ['benin'], true) }, // Nigeria
  { no: 140, ages: [6, 7], setup: -1, money: 15, at: ['newZealand'] }, // New Zealand
  { no: 141, ages: [7], setup: -4, money: 20, at: ['java'], also: heldBy(6, ['java'], true) }, // Indonesia
  { no: 142, ages: [6, 7], setup: -3, money: 15, at: ['chile'], also: heldBy(5, ['chile'], true) }, // Chile
  { no: 143, ages: [6, 7], setup: -3, money: 18, at: ['theCape'] }, // South Africa
  { no: 144, ages: [1, 2], setup: -3, money: 15, at: ['cyprus'], pick: 'one coastal area next to the Eastern Mediterranean' }, // Sea People
  { no: 145, ages: [1, 2], setup: -4, money: 12, at: ['palestine'] }, // Kingdom of Israel & Judah
  { no: 146, ages: [3], setup: -4, money: 18, at: ['syria'], pick: 'one coastal area without leaders next to the Eastern Mediterranean' }, // Crusaders
  { no: 147, ages: [4], setup: -5, money: 15, at: ['caucasus'] }, // Khazars
  { no: 148, ages: [2, 3, 4, 5], setup: -6, money: 12, at: ['tibet'] }, // Tibet
  { no: 149, ages: [7], setup: -1, money: 15, at: ['palestine'], also: heldBy(6, ['palestine'], false) }, // Israel
  { no: 150, ages: [2], setup: -4, money: 18, at: ['honan'], also: inPlay(1, 108) }, // Chu (Jing)
  { no: 151, ages: [7], setup: -2, money: 25, at: ['pallava'], pick: 'one leaderless area that isn’t a capital, or two next to each other', also: heldBy(6, ['pallava'], false) }, // India
  { no: 152, ages: [7], setup: -4, money: 15, at: ['pakistan'], also: heldBy(6, ['pakistan'], false) }, // Pakistan
  { no: 153, ages: [7], setup: -3, money: 18, at: ['arabia'], also: heldBy(6, ['arabia'], false) }, // Saudi Arabia
  { no: 154, ages: [6, 7], setup: -3, money: 20, at: ['persia'] }, // Iran
  { no: 155, ages: [3, 4, 5], setup: -3, money: 15, at: ['apulia'], notWith: 44 }, // Kingdom of Naples
  { no: 156, ages: [3, 4, 5], setup: -3, money: 15, at: ['aragon'], notWith: 35 }, // Aragonese
  { no: 157, ages: [3, 4, 5], setup: -2, money: 18, at: ['castile'], notWith: 35 }, // Castile & Leon
  { no: 158, ages: [2], setup: -3, money: 12, at: ['asiaMinor'], also: inPlay(1, 8) }, // Lydians
  { no: 159, ages: [3, 4], setup: -3, money: 15, at: ['novgorod'] }, // Novgorod
  { no: 160, ages: [3, 4, 5], setup: -5, money: 14, at: ['tonga'] }, // Tongan
  { no: 161, ages: [2, 3], setup: -5, money: 14, at: ['ethiopia'] }, // Aksum
  { no: 162, ages: [1, 2, 3, 4, 5, 6, 7], setup: -2, money: 10, at: ['sicily'], pick: 'all the areas in disorder of one empire without leaders', blue: { card: 5, areas: ['rome', 'sicily'], disordered: ['sicily'] } }, // Successor State
  { no: 163, ages: [1], setup: -3, money: 12, at: ['oxiana'] }, // Oxus
  { no: 164, ages: [7], setup: -3, money: 12, at: ['hormuz'] }, // Gulf States
  { no: 165, ages: [3, 4, 5, 6], setup: -1, money: 12, at: ['schleswig'] }, // Hanseatic League
]
