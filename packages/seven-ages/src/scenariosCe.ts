// The focus-group scenarios again, on the real CE world map with the CE deck
// (card ids 1000 + the printed number): the same situations as
// ./scenarios.ts, rebuilt from CE empires and CE areas so a focus group — or
// the play-test page's cases (../ux/playtestCases.ts) — sees the board the
// game is really played on, with the CE empires' specials running (rules
// version 2). Each switches the map and the deck itself (`options`), so it
// starts the same whatever map the room had picked. Listed in SCENARIOS
// (./scenarios.ts) next to the sample-map ones; TEST_PLAN.md says which
// group plays which.
//
// Adjacencies these rely on (data/maps/ce.ts): Cisalpine–Alps (mountain, no
// river), Alps–Black Forest and Alps–Austria are rivers, Thracia–Asia Minor
// is a crossing arrow, Syria and Egypt touch the Eastern Mediterranean,
// Aragon the Western Mediterranean.

import type { Scenario } from './scenarios.ts'

const CE = { map: 'ce', cardSets: ['ce'] }

export const CE_SCENARIOS: Record<string, Scenario> = {
  'opening-ce': {
    title: 'Opening turns (CE map)',
    focus: 'FG-1 Turn structure & Start empire',
    description: 'No bidding: colours by seat, 6 CE cards each, straight into placing markers for turn 1 on the real map. Sumerians and Babylonians share Mesopotamia; the Celts start as Barbarians.',
    minPlayers: 2,
    options: CE,
    hands: { 0: [1001, 1014], 1: [1002, 1008], 2: [1005, 1009], 3: [1004, 1107] },
    empires: [],
  },
  'production-trade-ce': {
    title: 'Production and trade (CE map)',
    focus: 'FG-2 Production, maintenance & Trade',
    description: 'Established age-1/2 CE empires with cities and units: Egyptians, Sumerians, Phoenicians with a galley, Shang. Test income, maintenance, building and trading.',
    minPlayers: 2,
    options: CE,
    empires: [
      { seat: 0, cardId: 1001, level: 5, money: 12, capital: 'egypt', units: { egypt: ['spear', 'spear', 'archer'], nubia: ['spear'] }, cities: { egypt: 3 } },
      { seat: 1, cardId: 1002, level: 4, money: 10, capital: 'mesopotamia', units: { mesopotamia: ['spear', 'spear'], assyria: ['archer'] }, cities: { mesopotamia: 3 } },
      { seat: 2, cardId: 1009, level: 4, money: 15, capital: 'syria', units: { syria: ['spear'], easternMediterranean: ['galley'] }, cities: { syria: 1 } },
      { seat: 3, cardId: 1004, level: 6, money: 12, capital: 'hopeh', units: { hopeh: ['spear', 'chariot'], shansi: ['spear'] }, cities: { hopeh: 3 } },
    ],
  },
  'conflict-ce': {
    title: 'Border war (CE map)',
    focus: 'FG-3 Manoeuvre & conflict',
    description: 'Romans in Rome and Cisalpine face the Celts across the Alps (rivers behind them), with a Tactician and a Strategist; Macedonians in Thracia eye the Hittites across the Bosporus arrow.',
    minPlayers: 2,
    options: { ...CE, pursuit: true },
    empires: [
      { seat: 0, cardId: 1012, level: 12, money: 20, capital: 'rome', units: { rome: ['sword', 'sword'], cisalpine: ['sword', 'sword', 'archer', 'ltHorse'] }, cities: { rome: 3 }, leaders: [{ area: 'cisalpine', types: ['tactician'] }] },
      { seat: 1, cardId: 1014, level: 10, money: 15, capital: 'blackForest', units: { blackForest: ['sword', 'sword'], alps: ['sword', 'sword', 'archer', 'chariot'], austria: ['spear'] }, cities: { blackForest: 1 }, leaders: [{ area: 'alps', types: ['strategist'] }] },
      { seat: 2, cardId: 1015, level: 11, money: 12, capital: 'epirus', units: { epirus: ['spear'], thracia: ['sword', 'ltHorse', 'ltHorse'] }, cities: { epirus: 1 } },
      { seat: 3, cardId: 1008, level: 10, money: 12, capital: 'cappadocia', units: { cappadocia: ['spear'], asiaMinor: ['spear', 'chariot', 'chariot'] }, cities: { cappadocia: 1 } },
    ],
  },
  'artefacts-ce': {
    title: 'Age of discovery (CE map, Option 16)',
    focus: 'FG-4 Civilise & artefact effects (rule 16)',
    description: 'Age-4 French, Spanish, Ottomans and Ming holding prerequisites (Renaissance, Paved roads) and hands of artefacts: test prerequisites, blue markers, Dark ages, governments and their effects.',
    minPlayers: 2,
    options: { ...CE, artefactEffects: true },
    hands: { 0: [1055, 1036, 1040], 1: [1072, 1062, 1093], 2: [1069, 1065], 3: [1088, 1063] },
    empires: [
      { seat: 0, cardId: 1032, level: 26, money: 40, capital: 'burgundy', units: { burgundy: ['spear', 'spear'], normandy: ['spear', 'knight'] }, cities: { burgundy: 5, normandy: 1 }, leaders: [{ area: 'burgundy', types: ['scientist'] }], mapArtefacts: { normandy: ['renaissance'] }, cardArtefacts: ['christianity'] },
      { seat: 1, cardId: 1035, level: 24, money: 35, capital: 'castile', units: { castile: ['spear', 'spear'], aragon: ['spear'], westernMediterranean: ['shipOfTheLine'] }, cities: { castile: 3, aragon: 3 }, leaders: [{ area: 'castile', types: ['artist'] }], cardArtefacts: ['christianity'] },
      { seat: 2, cardId: 1047, level: 25, money: 30, capital: 'cappadocia', units: { cappadocia: ['spear', 'knight'], asiaMinor: ['spear', 'spear'] }, cities: { cappadocia: 3, asiaMinor: 3 }, mapArtefacts: { asiaMinor: ['pavedRoads'] }, cardArtefacts: ['islam'] },
      { seat: 3, cardId: 1104, level: 27, money: 30, capital: 'kiangsi', units: { kiangsi: ['spear', 'spear'], honan: ['spear'] }, cities: { kiangsi: 5, honan: 3 }, leaders: [{ area: 'kiangsi', types: ['philosopher'] }], cardArtefacts: ['confucianism'] },
    ],
  },
  'deus-vult-ce': {
    title: 'Deus Vult! (CE map, Option 12)',
    focus: 'FG-5 Religion, temples & Deus Vult! (rule 12, with rule 16)',
    description: 'Christian Byzantines (Defender of the faith) and Franks, the Islamic Abbasids around Mecca, the Jewish Khazars holding Palestine, with temples and Religious leaders. Test temples, religious value, temple glory, discarding faith, holy war and heresy.',
    minPlayers: 2,
    options: { ...CE, deusVult: true, artefactEffects: true },
    hands: { 0: [1146, 1058], 1: [1145, 1012], 2: [1148, 1028], 3: [1051, 1006] },
    empires: [
      { seat: 0, cardId: 1054, level: 16, money: 25, capital: 'thracia', units: { thracia: ['spear', 'spear'], asiaMinor: ['spear', 'knight'] }, cities: { thracia: 5, asiaMinor: 1 }, leaders: [{ area: 'thracia', types: ['religious'] }], cardArtefacts: ['christianity', 'defenderOfFaith'], temples: { thracia: 'christianity', asiaMinor: 'christianity' } },
      { seat: 1, cardId: 1105, level: 17, money: 25, capital: 'mesopotamia', units: { mesopotamia: ['spear', 'spear'], arabia: ['spear'], mecca: ['spear'] }, cities: { mesopotamia: 3 }, cardArtefacts: ['islam'], temples: { mesopotamia: 'islam', mecca: 'islam' } },
      { seat: 2, cardId: 1147, level: 15, money: 15, capital: 'caucasus', units: { caucasus: ['spear', 'knight'], palestine: ['spear'] }, cities: { caucasus: 1, palestine: 1 }, leaders: [{ area: 'palestine', types: ['religious'] }], cardArtefacts: ['judaism'], temples: { palestine: 'judaism' } },
      { seat: 3, cardId: 1021, level: 15, money: 20, capital: 'burgundy', units: { burgundy: ['spear', 'knight'], lowCountries: ['spear'] }, cities: { burgundy: 3 }, cardArtefacts: ['christianity'], temples: { burgundy: 'christianity' } },
    ],
  },
  'endgame-ce': {
    title: 'The last age (CE map)',
    focus: 'FG-6 Harvest glory & game end',
    description: 'Age-7 Germans, United States, Soviet Union and Modern Chinese close to level 49 in a close glory race: test Harvest scoring, buying glory, hocking, passing 49 and the end of the game.',
    minPlayers: 2,
    options: { ...CE, hocking: true },
    glory: { 0: 60, 1: 58, 2: 55, 3: 61 },
    empires: [
      { seat: 0, cardId: 1033, level: 47, money: 120, capital: 'blackForest', units: { blackForest: ['tank', 'motorised'], germany: ['rifle'] }, cities: { blackForest: 7, germany: 3 } },
      { seat: 1, cardId: 1050, level: 46, money: 150, capital: 'newEngland', units: { newEngland: ['tank', 'rifle'], midWest: ['rifle'], northAmericanBasin: ['battleship'] }, cities: { newEngland: 7 } },
      { seat: 2, cardId: 1134, level: 45, money: 90, capital: 'muscovy', units: { muscovy: ['tank', 'tank'], ukraine: ['rifle'], westSiberia: ['rifle'] }, cities: { muscovy: 7, ukraine: 3 } },
      { seat: 3, cardId: 1029, level: 48, money: 80, capital: 'hopeh', units: { hopeh: ['rifle', 'rifle'], shansi: ['motorised'] }, cities: { hopeh: 7, shansi: 5 } },
    ],
  },
}
