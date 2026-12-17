// The 7 Ages CE world map, digitised from the 7 Ages CE 1.0.8 VASSAL module's
// map image (`7Ages CE Worldmap 21 Jun 2026.jpg`, 8390 x 6280 px). The module
// has no area data, so this file was generated: every area's name was read
// off the image, the image was split into areas from those points (seeded
// watershed along the printed borders), and borders, rivers, terrain,
// resources and regions were taken from what the image shows. The scripts,
// notes and a check image are in /mnt/project-files/seven-ages-map/.
//
// What came from where:
//   - areas, names, land/sea/ocean, crossing arrows, canals: read off the map;
//   - borders: areas whose outlines touch (land-land contacts under 25 px of
//     border are treated as corners and left out); a border is a river when a
//     river runs along most of it;
//   - terrain: read off the map, with a colour classifier for the areas the
//     map is hard to read on (checked by eye for the islands);
//   - grain, oil and elephant icons: found by template matching;
//   - religious sites: the printed symbols (Palestine's cross and menorah,
//     Mecca's crescent, Deccan's Buddha and sage, Kiangsi's Confucius);
//   - regions: the components left after cutting the thick purple (continent)
//     and blue (region) borders, plus each island's bracketed region and the
//     region of whatever a crossing arrow joins it to (the living rules,
//     "Glory from areas"). Seas join the regions of the land they touch at
//     run time (engine/map.ts);
//   - the Pacific wraps round: the arrows on the map's edges join Mendocino,
//     Clarion and Galapagos to the Bering Sea, North Pacific, Hawaiian Islands,
//     Polynesia and South Pacific.
// Things to check against the printed map are listed in RULES.md (AMBIG-1).
//
// Card start areas cite areas by name; `areaIdOf` (data/cards/ce) turns a
// name into the id used here, so ids follow the card spellings (`cisalpine`,
// `donBasin`). Positions are on a 1010 x 752 canvas: the map image's play area
// divided by 8. Outlines for drawing are in view/mapShapes.ts.

import type { AreaKind, MapArea, MapBorder, MapData, Religion, Resource, Terrain } from '../../types.ts'

/** [id, name, grid, kind, terrain, x, y, regions (space separated), extra]. */
type Row = [id: string, name: string, grid: string, kind: AreaKind, terrain: Terrain | null, x: number, y: number, regions: string, extra?: { res?: Resource[]; sites?: Religion[] }]

const AREAS: Row[] = [
  ['labrador', 'Labrador', 'F3', 'land', 'forest', 227, 239, 'northAmerica americas'],
  ['newEngland', 'New England', 'E3', 'land', 'forest', 168, 258, 'northAmerica americas'],
  ['newfoundland', 'Newfoundland', 'F3', 'land', 'forest', 224, 270, 'northAmerica americas'],
  ['iceland', 'Iceland', 'H3', 'land', 'tundra', 288, 240, 'britain europe'],
  ['theFaeroes', 'The Faeroes', 'G3', 'sea', null, 273, 276, ''],
  ['northAmericanBasin', 'North American Basin', 'E4', 'sea', null, 173, 300, ''],
  ['northAtlantic', 'North Atlantic', 'F4', 'ocean', null, 223, 356, ''],
  ['bayOfBiscay', 'Bay of Biscay', 'H4', 'sea', null, 283, 345, ''],
  ['northSea', 'North Sea', 'I3', 'sea', null, 335, 286, '', { res: ['oil'] }],
  ['scotland', 'Scotland', 'H3', 'land', 'mountain', 314, 275, 'britain europe'],
  ['ireland', 'Ireland', 'H4', 'land', 'fertile', 288, 303, 'britain europe'],
  ['wales', 'Wales', 'H4', 'land', 'mountain', 305, 306, 'britain europe'],
  ['england', 'England', 'I4', 'land', 'forest', 320, 310, 'britain europe', { res: ['grain'] }],
  ['normandy', 'Normandy', 'H4', 'land', 'forest', 313, 343, 'europe', { res: ['grain'] }],
  ['norway', 'Norway', 'I3', 'land', 'mountain', 354, 255, 'europe'],
  ['sweden', 'Sweden', 'J3', 'land', 'forest', 377, 262, 'europe'],
  ['balticSea', 'Baltic Sea', 'J3', 'sea', null, 389, 268, ''],
  ['denmark', 'Denmark', 'J3', 'land', 'fertile', 358, 286, 'europe'],
  ['lowCountries', 'Low Countries', 'I4', 'land', 'fertile', 339, 308, 'europe', { res: ['grain'] }],
  ['schleswig', 'Schleswig', 'J4', 'land', 'forest', 364, 306, 'europe'],
  ['germany', 'Germany', 'J4', 'land', 'forest', 383, 315, 'europe', { res: ['grain'] }],
  ['blackForest', 'Black Forest', 'J4', 'land', 'forest', 362, 328, 'europe', { res: ['grain'] }],
  ['poland', 'Poland', 'K4', 'land', 'forest', 395, 306, 'europe'],
  ['baltic', 'Baltic', 'K3', 'land', 'forest', 399, 283, 'europe'],
  ['novgorod', 'Novgorod', 'L3', 'land', 'forest', 438, 265, 'europe'],
  ['smolensk', 'Smolensk', 'L3', 'land', 'forest', 468, 256, 'europe'],
  ['muscovy', 'Muscovy', 'M3', 'land', 'forest', 489, 240, 'europe'],
  ['pripetMarshes', 'Pripet Marshes', 'L3', 'land', 'forest', 448, 292, 'europe'],
  ['mordovia', 'Mordovia', 'M3', 'land', 'steppe', 493, 285, 'europe'],
  ['donBasin', 'The Don Basin', 'M4', 'land', 'fertile', 474, 314, 'europe'],
  ['ukraine', 'Ukraine', 'L4', 'land', 'fertile', 462, 329, 'europe', { res: ['grain'] }],
  ['hungary', 'Hungary', 'K4', 'land', 'fertile', 414, 323, 'europe'],
  ['austria', 'Austria', 'K4', 'land', 'forest', 408, 336, 'europe'],
  ['dacia', 'Dacia', 'L4', 'land', 'forest', 437, 343, 'europe', { res: ['oil'] }],
  ['alps', 'Alps', 'J4', 'land', 'mountain', 377, 346, 'europe'],
  ['cisalpine', 'Cis-Alpine', 'J4', 'land', 'fertile', 365, 363, 'italy europe'],
  ['illyria', 'Illyria', 'K4', 'land', 'mountain', 402, 360, 'europe'],
  ['blackSea', 'Black Sea', 'L4', 'sea', null, 462, 363, ''],
  ['caucasus', 'Caucasus', 'M4', 'land', 'mountain', 498, 333, 'europe'],
  ['rome', 'Rome', 'J5', 'land', 'fertile', 370, 379, 'italy europe'],
  ['apulia', 'Apulia', 'J5', 'land', 'mountain', 390, 394, 'italy europe'],
  ['corsicaSardinia', 'Corsica & Sardinia', 'I5', 'land', 'forest', 354, 395, 'italy europe'],
  ['sicily', 'Sicily', 'J5', 'land', 'fertile', 373, 410, 'italy europe'],
  ['epirus', 'Epirus', 'K4', 'land', 'mountain', 407, 373, 'europe'],
  ['thracia', 'Thracia', 'K4', 'land', 'fertile', 430, 372, 'europe'],
  ['greece', 'Greece', 'K5', 'land', 'mountain', 415, 396, 'europe'],
  ['achaea', 'Achaea', 'K5', 'land', 'mountain', 415, 410, 'europe'],
  ['asiaMinor', 'Asia Minor', 'L5', 'land', 'fertile', 448, 395, 'asia'],
  ['cappadocia', 'Cappadocia', 'M5', 'land', 'mountain', 473, 388, 'asia'],
  ['armenia', 'Armenia', 'M5', 'land', 'mountain', 502, 376, 'asia'],
  ['syria', 'Syria', 'M5', 'land', 'fertile', 499, 410, 'asia'],
  ['palestine', 'Palestine', 'M5', 'land', 'fertile', 497, 429, 'asia', { sites: ['christianity', 'judaism'] }],
  ['crete', 'Crete', 'K5', 'land', 'mountain', 432, 422, 'europe'],
  ['cyprus', 'Cyprus', 'M5', 'land', 'fertile', 475, 412, 'asia'],
  ['centralMediterranean', 'Central Mediterranean', 'J5', 'sea', null, 377, 430, ''],
  ['easternMediterranean', 'Eastern Mediterranean', 'L5', 'sea', null, 435, 430, ''],
  ['egypt', 'Egypt', 'L6', 'land', 'fertile', 468, 466, 'africa', { res: ['grain'] }],
  ['cyrenaica', 'Cyrenaica', 'K6', 'land', 'desert', 425, 470, 'africa'],
  ['tripolitania', 'Tripolitania', 'J6', 'land', 'desert', 379, 470, 'africa'],
  ['sahara', 'Sahara', 'I6', 'land', 'desert', 352, 478, 'africa', { res: ['elephant'] }],
  ['carthage', 'Carthage', 'J5', 'land', 'fertile', 363, 445, 'africa'],
  ['theAzores', 'The Azores', 'G5', 'land', 'desert', 247, 386, 'hispania europe'],
  ['portugal', 'Portugal', 'G5', 'land', 'fertile', 264, 392, 'hispania europe'],
  ['castile', 'Castile', 'H5', 'land', 'mountain', 290, 376, 'hispania europe'],
  ['aragon', 'Aragon', 'H5', 'land', 'mountain', 304, 386, 'hispania europe'],
  ['andalucia', 'Andalucia', 'H5', 'land', 'fertile', 285, 406, 'hispania europe'],
  ['baelericIs', 'Baeleric Is.', 'I5', 'land', 'fertile', 323, 396, 'hispania europe'],
  ['pillarsOfHercules', 'Pillars of Hercules', 'G5', 'sea', null, 257, 423, ''],
  ['westernMediterranean', 'Western Mediterranean', 'I5', 'sea', null, 333, 409, ''],
  ['mouthsOfTheAmazon', 'Mouths of the Amazon', 'E5', 'sea', null, 180, 408, ''],
  ['canaryIs', 'Canary Is.', 'G5', 'land', 'desert', 240, 450, 'africa'],
  ['capeVerdeBasin', 'Cape Verde Basin', 'F6', 'sea', null, 233, 488, ''],
  ['mauretania', 'Mauretania', 'H5', 'land', 'mountain', 305, 436, 'africa'],
  ['numidia', 'Numidia', 'I5', 'land', 'mountain', 339, 433, 'africa'],
  ['morocco', 'Morocco', 'H6', 'land', 'mountain', 283, 458, 'africa'],
  ['getulia', 'Getulia', 'I6', 'land', 'desert', 319, 469, 'africa'],
  ['pernambuco', 'Pernambuco', 'E5', 'land', 'jungle', 177, 449, 'southAmerica americas'],
  ['gascony', 'Gascony', 'H4', 'land', 'fertile', 314, 363, 'europe'],
  ['gaul', 'Gaul', 'I4', 'land', 'forest', 333, 363, 'europe'],
  ['lapland', 'Lapland', 'K2', 'land', 'tundra', 395, 203, 'europe'],
  ['komi', 'Komi', 'L2', 'land', 'tundra', 470, 213, 'europe'],
  ['yamal', 'Yamal', 'M2', 'land', 'tundra', 498, 198, 'europe'],
  ['arcticOcean', 'Arctic Ocean', 'L2', 'sea', null, 445, 182, ''],
  ['finland', 'Finland', 'K3', 'land', 'forest', 410, 233, 'europe'],
  ['karelia', 'Karelia', 'L3', 'land', 'forest', 444, 235, 'europe'],
  ['greenland', 'Greenland', 'I2', 'land', 'tundra', 339, 188, 'europe'],
  ['norwegianCoast', 'Norwegian Coast', 'I3', 'sea', null, 327, 232, ''],
  ['hudsonBay', 'Hudson Bay', 'F2', 'sea', null, 225, 169, ''],
  ['baffinBay', 'Baffin Bay', 'G2', 'ocean', null, 270, 219, ''],
  ['baffinIs', 'Baffin Is.', 'H2', 'land', 'tundra', 292, 165, 'northAmerica americas'],
  ['keewatin', 'Keewatin', 'G1', 'land', 'tundra', 268, 128, 'northAmerica americas'],
  ['dungavaPeninsula', 'D\'Ungava Peninsula', 'F2', 'land', 'tundra', 233, 198, 'northAmerica americas'],
  ['rupertsLand', 'Rupert\'s Land', 'F1', 'land', 'forest', 214, 133, 'northAmerica americas'],
  ['alberta', 'Alberta', 'E1', 'land', 'fertile', 173, 135, 'northAmerica americas', { res: ['oil'] }],
  ['manitoba', 'Manitoba', 'E2', 'land', 'forest', 173, 165, 'northAmerica americas'],
  ['ontario', 'Ontario', 'E2', 'land', 'forest', 170, 202, 'northAmerica americas'],
  ['quebec', 'Quebec', 'E3', 'land', 'forest', 195, 233, 'northAmerica americas'],
  ['gulfOfCalifornia', 'Gulf of California', 'A2', 'sea', null, 20, 173, ''],
  ['britishColumbia', 'British Columbia', 'D1', 'land', 'mountain', 138, 115, 'northAmerica americas'],
  ['oregon', 'Oregon', 'C1', 'land', 'mountain', 94, 145, 'northAmerica americas'],
  ['california', 'California', 'B2', 'land', 'mountain', 62, 166, 'northAmerica americas', { res: ['oil'] }],
  ['rockies', 'Rockies', 'B2', 'land', 'mountain', 84, 193, 'northAmerica americas'],
  ['saskatchewan', 'Saskatchewan', 'D2', 'land', 'fertile', 140, 160, 'northAmerica americas'],
  ['badlands', 'Badlands', 'C2', 'land', 'fertile', 122, 190, 'northAmerica americas'],
  ['baja', 'Baja', 'A2', 'land', 'desert', 32, 205, 'northAmerica americas'],
  ['grandCanyon', 'Grand Canyon', 'B2', 'land', 'mountain', 70, 216, 'northAmerica americas'],
  ['greatPlains', 'Great Plains', 'C2', 'land', 'fertile', 107, 218, 'northAmerica americas', { res: ['grain'] }],
  ['sonora', 'Sonora', 'A3', 'land', 'desert', 45, 236, 'northAmerica americas'],
  ['minnesota', 'Minnesota', 'D2', 'land', 'forest', 138, 212, 'northAmerica americas', { res: ['grain'] }],
  ['midWest', 'Mid-West', 'D3', 'land', 'forest', 130, 239, 'northAmerica americas', { res: ['grain'] }],
  ['mendocino', 'Mendocino', 'A0', 'ocean', null, 45, 44, ''],
  ['clarion', 'Clarion', 'A1', 'ocean', null, 18, 100, ''],
  ['northWestCoast', 'North-West Coast', 'C0', 'sea', null, 123, 63, ''],
  ['vancouverIs', 'Vancouver Is.', 'C1', 'land', 'mountain', 118, 89, 'northAmerica americas'],
  ['coastRange', 'Coast Range', 'E1', 'land', 'mountain', 193, 90, 'northAmerica americas'],
  ['gulfOfAlaska', 'Gulf of Alaska', 'G0', 'sea', null, 275, 29, ''],
  ['queenCharlotteIs', 'Queen Charlotte Is.', 'E0', 'land', 'mountain', 185, 64, 'northAmerica americas'],
  ['yukon', 'Yukon', 'G1', 'land', 'mountain', 250, 94, 'northAmerica americas'],
  ['northwestTerritories', 'Northwest Territories', 'H1', 'land', 'tundra', 308, 85, 'northAmerica americas'],
  ['alaska', 'Alaska', 'J0', 'land', 'tundra', 374, 55, 'northAmerica americas', { res: ['oil'] }],
  ['aleutianIs', 'Aleutian Is.', 'K0', 'land', 'tundra', 414, 13, 'northAmerica americas'],
  ['beringSea', 'Bering Sea', 'L0', 'sea', null, 462, 13, ''],
  ['koryakskoye', 'Koryakskoye', 'M0', 'land', 'tundra', 474, 43, 'asia'],
  ['kolymskoye', 'Kolymskoye', 'N0', 'land', 'tundra', 518, 63, 'asia'],
  ['kamchatka', 'Kamchatka', 'N0', 'land', 'tundra', 525, 14, 'asia'],
  ['seaOfOkhotsk', 'Sea of Okhotsk', 'P0', 'sea', null, 608, 2, ''],
  ['kurileIs', 'Kurile Is.', 'O0', 'land', 'jungle', 553, 6, 'neAsia asia'],
  ['sakhalin', 'Sakhalin', 'O0', 'land', 'forest', 580, 23, 'neAsia asia'],
  ['hokaido', 'Hokaido', 'Q0', 'land', 'forest', 657, 30, 'neAsia asia'],
  ['dzhugdzhur', 'Dzhugdzhur', 'O0', 'land', 'mountain', 559, 58, 'neAsia asia'],
  ['sikhote', 'Sikhote', 'P0', 'land', 'mountain', 597, 64, 'neAsia asia'],
  ['vladivostok', 'Vladivostok', 'P1', 'land', 'mountain', 615, 90, 'neAsia asia'],
  ['eastSiberia', 'East Siberia', 'O1', 'land', 'forest', 570, 106, 'neAsia asia'],
  ['korea', 'Korea', 'Q1', 'land', 'mountain', 660, 113, 'neAsia asia'],
  ['seaOfJapan', 'Sea of Japan', 'R1', 'sea', null, 680, 83, ''],
  ['northPacific', 'North Pacific', 'S0', 'ocean', null, 718, 8, ''],
  ['japaneseCoast', 'Japanese Coast', 'S0', 'sea', null, 743, 55, ''],
  ['mtFuji', 'Mt. Fuji', 'R0', 'land', 'mountain', 702, 48, 'neAsia asia'],
  ['honshu', 'Honshu', 'S0', 'land', 'fertile', 709, 63, 'neAsia asia', { res: ['grain'] }],
  ['shikokuKyushu', 'Shikoku & Kyushu', 'S1', 'land', 'fertile', 728, 83, 'neAsia asia'],
  ['bonin', 'Bonin', 'U0', 'land', 'desert', 785, 57, 'neAsia asia'],
  ['marianas', 'Marianas', 'U1', 'land', 'desert', 795, 93, 'neAsia asia'],
  ['shatskyRise', 'Shatsky Rise', 'U1', 'sea', null, 785, 114, ''],
  ['hawaiianIslands', 'Hawaiian Islands', 'V0', 'ocean', null, 848, 6, ''],
  ['centralPacific', 'Central Pacific', 'W0', 'ocean', null, 870, 69, ''],
  ['polynesia', 'Polynesia', 'X0', 'ocean', null, 927, 9, ''],
  ['southPacific', 'South Pacific', 'Z0', 'ocean', null, 985, 64, ''],
  ['hawaii', 'Hawaii', 'W0', 'land', 'jungle', 878, 4, ''],
  ['christmasIs', 'Christmas Is.', 'X0', 'land', 'desert', 937, 37, ''],
  ['tahiti', 'Tahiti', 'Z0', 'land', 'desert', 992, 3, ''],
  ['raratonga', 'Raratonga', 'Z1', 'land', 'desert', 1018, 76, ''],
  ['phoenixIs', 'Phoenix Is.', 'Y1', 'land', 'desert', 960, 86, ''],
  ['marshalls', 'Marshalls', 'X1', 'land', 'desert', 926, 98, ''],
  ['melanesianBasin', 'Melanesian Basin', 'X2', 'ocean', null, 933, 163, ''],
  ['pacificIslands', 'Pacific Islands', 'Z2', 'ocean', null, 995, 189, ''],
  ['theSolomons', 'The Solomons', 'W2', 'sea', null, 883, 208, ''],
  ['gilbertIs', 'Gilbert Is.', 'Y1', 'land', 'desert', 946, 120, ''],
  ['samoa', 'Samoa', 'Z1', 'land', 'jungle', 999, 121, ''],
  ['tonga', 'Tonga', 'Z1', 'land', 'jungle', 1017, 135, ''],
  ['elliceIs', 'Ellice Is.', 'Y1', 'land', 'desert', 966, 140, ''],
  ['carolines', 'Carolines', 'W2', 'land', 'desert', 879, 159, ''],
  ['fiji', 'Fiji', 'Z2', 'land', 'jungle', 1004, 169, ''],
  ['newHebrides', 'New Hebrides', 'Y2', 'land', 'jungle', 974, 205, ''],
  ['solomons', 'Solomons', 'Y2', 'land', 'jungle', 950, 206, 'australasia asia'],
  ['bismarckArchipelago', 'Bismarck Archipelago', 'X2', 'land', 'mountain', 917, 213, 'australasia asia'],
  ['noumea', 'Noumea', 'Z3', 'land', 'jungle', 995, 243, 'australasia asia'],
  ['yellowSea', 'Yellow Sea', 'S1', 'sea', null, 720, 149, ''],
  ['eastChinaSea', 'East China Sea', 'U2', 'sea', null, 812, 184, ''],
  ['ryukus', 'Ryukus', 'T1', 'land', 'forest', 747, 140, 'neAsia asia'],
  ['shantung', 'Shantung', 'R2', 'land', 'fertile', 703, 176, 'china asia', { res: ['grain'] }],
  ['kiangsi', 'Kiangsi', 'S2', 'land', 'forest', 733, 193, 'china asia', { sites: ['confucianism'] }],
  ['honan', 'Honan', 'R2', 'land', 'mountain', 695, 214, 'china asia'],
  ['fukien', 'Fukien', 'T3', 'land', 'forest', 749, 234, 'china asia'],
  ['hunan', 'Hunan', 'S3', 'land', 'mountain', 728, 238, 'china asia'],
  ['formosa', 'Formosa', 'U2', 'land', 'forest', 788, 212, 'china asia'],
  ['yakutsk', 'Yakutsk', 'N1', 'land', 'tundra', 530, 120, 'asia'],
  ['buryat', 'Buryat', 'P1', 'land', 'forest', 608, 125, 'neAsia asia'],
  ['manchuria', 'Manchuria', 'Q1', 'land', 'forest', 650, 139, 'neAsia asia'],
  ['lakeBaikal', 'Lake Baikal', 'O2', 'land', 'forest', 578, 155, 'asia'],
  ['putorana', 'Putorana', 'N2', 'land', 'tundra', 545, 165, 'asia', { res: ['oil'] }],
  ['mongolia', 'Mongolia', 'P2', 'land', 'desert', 627, 175, 'asia'],
  ['hopeh', 'Hopeh', 'R2', 'land', 'fertile', 672, 172, 'china asia', { res: ['grain'] }],
  ['shansi', 'Shansi', 'Q2', 'land', 'mountain', 658, 203, 'china asia'],
  ['khalka', 'Khalka', 'P2', 'land', 'steppe', 605, 205, 'asia'],
  ['urals', 'Urals', 'O2', 'land', 'mountain', 562, 209, 'asia'],
  ['gorky', 'Gorky', 'N3', 'land', 'forest', 523, 234, 'europe'],
  ['shensi', 'Shensi', 'Q3', 'land', 'mountain', 638, 233, 'china asia'],
  ['westSiberia', 'West Siberia', 'O3', 'land', 'steppe', 582, 244, 'asia'],
  ['bashkir', 'Bashkir', 'N3', 'land', 'steppe', 534, 272, 'europe'],
  ['volga', 'Volga', 'N3', 'land', 'steppe', 524, 299, 'europe'],
  ['kalmyk', 'Kalmyk', 'O4', 'land', 'desert', 556, 315, 'asia'],
  ['transOxiana', 'Trans-Oxiana', 'P3', 'land', 'steppe', 590, 290, 'asia'],
  ['oxiana', 'Oxiana', 'P4', 'land', 'steppe', 605, 329, 'asia'],
  ['turkestan', 'Turkestan', 'P3', 'land', 'mountain', 627, 284, 'asia'],
  ['tibet', 'Tibet', 'R3', 'land', 'mountain', 672, 278, 'china asia'],
  ['bihar', 'Bihar', 'Q4', 'land', 'mountain', 659, 314, 'india asia'],
  ['kashmir', 'Kashmir', 'P4', 'land', 'mountain', 627, 353, 'india asia'],
  ['deccan', 'Deccan', 'R4', 'land', 'fertile', 669, 348, 'india asia', { res: ['grain'], sites: ['buddhism', 'hinduism'] }],
  ['parthia', 'Parthia', 'O4', 'land', 'mountain', 585, 366, 'asia'],
  ['georgia', 'Georgia', 'N4', 'land', 'mountain', 515, 348, 'europe', { res: ['oil'] }],
  ['caspianSea', 'Caspian Sea', 'N4', 'sea', null, 540, 342, ''],
  ['kwangsi', 'Kwangsi', 'T3', 'land', 'mountain', 749, 272, 'china asia'],
  ['yunnan', 'Yunnan', 'S3', 'land', 'mountain', 715, 283, 'china asia'],
  ['hainan', 'Hainan', 'T3', 'land', 'fertile', 775, 288, 'china asia'],
  ['southChinaSea', 'South China Sea', 'U3', 'sea', null, 802, 282, ''],
  ['luzon', 'Luzon', 'U3', 'land', 'jungle', 813, 252, 'seAsia asia'],
  ['mindanao', 'Mindanao', 'V3', 'land', 'jungle', 839, 282, 'seAsia asia'],
  ['tongKing', 'Tong King', 'T4', 'land', 'jungle', 758, 306, 'seAsia asia'],
  ['champa', 'Champa', 'U4', 'land', 'jungle', 784, 310, 'seAsia asia'],
  ['bengal', 'Bengal', 'R4', 'land', 'mountain', 702, 316, 'india asia', { res: ['grain'] }],
  ['burma', 'Burma', 'S4', 'land', 'jungle', 737, 322, 'seAsia asia'],
  ['siam', 'Siam', 'T4', 'land', 'jungle', 762, 322, 'seAsia asia', { res: ['elephant'] }],
  ['cambodia', 'Cambodia', 'T4', 'land', 'jungle', 782, 329, 'seAsia asia', { res: ['grain'] }],
  ['malaya', 'Malaya', 'U4', 'land', 'jungle', 789, 360, 'seAsia asia'],
  ['javaSea', 'Java Sea', 'U4', 'sea', null, 803, 345, ''],
  ['sarawak', 'Sarawak', 'V4', 'land', 'mountain', 844, 319, 'seAsia asia'],
  ['borneo', 'Borneo', 'V4', 'land', 'jungle', 835, 344, 'seAsia asia', { res: ['oil'] }],
  ['celebes', 'Celebes', 'W4', 'land', 'jungle', 862, 308, 'seAsia asia'],
  ['hyderabad', 'Hyderabad', 'R4', 'land', 'forest', 699, 358, 'india asia'],
  ['papua', 'Papua', 'X3', 'land', 'mountain', 905, 248, 'australasia asia'],
  ['newGuinea', 'New Guinea', 'W3', 'land', 'mountain', 888, 264, 'australasia asia'],
  ['newZealand', 'New Zealand', 'Z3', 'land', 'mountain', 1014, 253, 'australasia asia'],
  ['coralSea', 'Coral Sea', 'Y3', 'sea', null, 955, 270, ''],
  ['timorSea', 'Timor Sea', 'W4', 'sea', null, 894, 302, ''],
  ['tasmanSea', 'Tasman Sea', 'Z4', 'sea', null, 1008, 324, ''],
  ['capeYork', 'Cape York', 'Y4', 'land', 'jungle', 953, 313, 'australasia asia'],
  ['arnhemLand', 'Arnhem Land', 'X4', 'land', 'jungle', 927, 333, 'australasia asia'],
  ['mapleton', 'Mapleton', 'Z4', 'land', 'forest', 984, 333, 'australasia asia'],
  ['uluru', 'Uluru', 'Y4', 'land', 'desert', 944, 360, 'australasia asia'],
  ['blueMountains', 'Blue Mountains', 'Z4', 'land', 'fertile', 995, 360, 'australasia asia'],
  ['timorBali', 'Timor & Bali', 'W4', 'land', 'jungle', 880, 325, 'seAsia asia'],
  ['kimberley', 'Kimberley', 'X4', 'land', 'desert', 912, 372, 'australasia asia'],
  ['woomera', 'Woomera', 'Y5', 'land', 'desert', 953, 383, 'australasia asia'],
  ['theNullabor', 'The Nullabor', 'X5', 'land', 'desert', 920, 398, 'australasia asia'],
  ['murray', 'Murray', 'Z5', 'land', 'forest', 990, 386, 'australasia asia'],
  ['jarrah', 'Jarrah', 'X5', 'land', 'fertile', 925, 430, 'australasia asia'],
  ['tasmania', 'Tasmania', 'Z5', 'land', 'forest', 1005, 410, 'australasia asia'],
  ['northWestCape', 'North West Cape', 'W5', 'sea', null, 870, 429, ''],
  ['greatAustralianBight', 'Great Australian Bight', 'Z6', 'sea', null, 984, 453, ''],
  ['pallava', 'Pallava', 'R5', 'land', 'fertile', 700, 386, 'india asia', { res: ['grain'] }],
  ['pandya', 'Pandya', 'S5', 'land', 'mountain', 709, 420, 'india asia'],
  ['mysore', 'Mysore', 'R5', 'land', 'fertile', 689, 405, 'india asia'],
  ['sinhala', 'Sinhala', 'S5', 'land', 'jungle', 740, 432, 'india asia'],
  ['bayOfBengal', 'Bay of Bengal', 'T5', 'sea', null, 749, 398, ''],
  ['sumatra', 'Sumatra', 'U5', 'land', 'mountain', 795, 382, 'seAsia asia'],
  ['srivijaya', 'Srivijaya', 'U5', 'land', 'jungle', 820, 382, 'seAsia asia', { res: ['oil'] }],
  ['java', 'Java', 'V5', 'land', 'jungle', 852, 375, 'seAsia asia'],
  ['maldives', 'Maldives', 'R6', 'land', 'jungle', 699, 450, 'india asia'],
  ['indianOcean', 'Indian Ocean', 'T6', 'ocean', null, 753, 485, ''],
  ['alamut', 'Alamut', 'N5', 'land', 'mountain', 549, 382, 'asia'],
  ['assyria', 'Assyria', 'N5', 'land', 'fertile', 525, 407, 'asia', { res: ['oil'] }],
  ['mesopotamia', 'Mesopotamia', 'N5', 'land', 'fertile', 544, 408, 'asia', { res: ['grain'] }],
  ['persia', 'Persia', 'O5', 'land', 'mountain', 570, 407, 'asia', { res: ['oil'] }],
  ['makram', 'Makram', 'P5', 'land', 'desert', 594, 402, 'asia'],
  ['pakistan', 'Pakistan', 'P5', 'land', 'mountain', 620, 386, 'india asia'],
  ['sind', 'Sind', 'Q4', 'land', 'desert', 648, 372, 'india asia', { res: ['elephant'] }],
  ['maharashtra', 'Maharashtra', 'R5', 'land', 'forest', 674, 380, 'india asia'],
  ['arabia', 'Arabia', 'N5', 'land', 'desert', 538, 447, 'asia', { res: ['oil'] }],
  ['hormuz', 'Hormuz', 'O5', 'land', 'desert', 573, 448, 'asia'],
  ['mecca', 'Mecca', 'N6', 'land', 'desert', 538, 466, 'asia', { sites: ['islam'] }],
  ['medina', 'Medina', 'N6', 'land', 'mountain', 515, 457, 'asia'],
  ['yemen', 'Yemen', 'O6', 'land', 'mountain', 560, 482, 'asia'],
  ['persianGulf', 'Persian Gulf', 'Q5', 'sea', null, 633, 425, '', { res: ['oil'] }],
  ['arabianSea', 'Arabian Sea', 'P6', 'sea', null, 627, 482, ''],
  ['redSea', 'Red Sea', 'N6', 'sea', null, 527, 498, ''],
  ['somaliland', 'Somaliland', 'O7', 'land', 'desert', 558, 535, 'africa'],
  ['kenya', 'Kenya', 'N7', 'land', 'fertile', 524, 570, 'africa'],
  ['azanianSea', 'Azanian Sea', 'O7', 'sea', null, 568, 584, ''],
  ['roaringForties', 'Roaring Forties', 'P8', 'ocean', null, 607, 608, ''],
  ['niger', 'Niger', 'I6', 'land', 'desert', 353, 502, 'africa'],
  ['hausa', 'Hausa', 'J6', 'land', 'desert', 387, 503, 'africa'],
  ['chad', 'Chad', 'K6', 'land', 'desert', 424, 510, 'africa'],
  ['sudan', 'Sudan', 'L6', 'land', 'desert', 459, 510, 'africa', { res: ['elephant'] }],
  ['nubia', 'Nubia', 'M6', 'land', 'mountain', 485, 498, 'africa'],
  ['ethiopia', 'Ethiopia', 'M7', 'land', 'mountain', 485, 532, 'africa'],
  ['benin', 'Benin', 'J7', 'land', 'jungle', 368, 550, 'africa', { res: ['oil'] }],
  ['cameroon', 'Cameroon', 'J7', 'land', 'mountain', 389, 573, 'africa'],
  ['congo', 'Congo', 'L7', 'land', 'jungle', 442, 566, 'africa'],
  ['uganda', 'Uganda', 'L7', 'land', 'jungle', 464, 572, 'africa'],
  ['gabon', 'Gabon', 'J8', 'land', 'jungle', 379, 606, 'africa'],
  ['sanga', 'Sanga', 'K8', 'land', 'jungle', 427, 610, 'africa'],
  ['tanzania', 'Tanzania', 'M8', 'land', 'mountain', 485, 610, 'africa'],
  ['centralAtlantic', 'Central Atlantic', 'E7', 'ocean', null, 199, 556, ''],
  ['senegal', 'Senegal', 'G6', 'land', 'fertile', 265, 502, 'africa'],
  ['mali', 'Mali', 'H6', 'land', 'desert', 309, 503, 'africa'],
  ['ivoryCoast', 'Ivory Coast', 'H7', 'land', 'jungle', 289, 549, 'africa'],
  ['ghana', 'Ghana', 'I7', 'land', 'jungle', 330, 546, 'africa'],
  ['gulfOfGuinea', 'Gulf of Guinea', 'I8', 'sea', null, 324, 602, ''],
  ['westAfricanCoast', 'West African Coast', 'J8', 'sea', null, 358, 655, ''],
  ['angola', 'Angola', 'K8', 'land', 'forest', 397, 650, 'africa'],
  ['zimbabwe', 'Zimbabwe', 'L8', 'land', 'forest', 445, 652, 'africa'],
  ['mozambique', 'Mozambique', 'M8', 'land', 'mountain', 500, 639, 'africa'],
  ['namibia', 'Namibia', 'K9', 'land', 'desert', 409, 698, 'africa'],
  ['botswana', 'Botswana', 'L9', 'land', 'desert', 439, 685, 'africa'],
  ['zululand', 'Zululand', 'M9', 'land', 'fertile', 477, 685, 'africa'],
  ['theCape', 'The Cape', 'L9', 'land', 'fertile', 445, 724, 'africa'],
  ['capeBasin', 'Cape Basin', 'L9', 'sea', null, 459, 744, ''],
  ['mozambiqueChannel', 'Mozambique Channel', 'N9', 'sea', null, 515, 700, ''],
  ['madagascar', 'Madagascar', 'O8', 'land', 'jungle', 585, 624, 'africa'],
  ['novaMerina', 'Nova Merina', 'O8', 'land', 'jungle', 582, 647, 'africa'],
  ['greatSouthernOcean', 'Great Southern Ocean', 'X6', 'ocean', null, 903, 520, ''],
  ['texas', 'Texas', 'B3', 'land', 'desert', 70, 250, 'northAmerica americas', { res: ['oil'] }],
  ['mexico', 'Mexico', 'A3', 'land', 'fertile', 35, 275, 'northAmerica americas', { res: ['grain', 'oil'] }],
  ['florida', 'Florida', 'C3', 'land', 'jungle', 102, 269, 'northAmerica americas'],
  ['appalacians', 'Appalacians', 'D3', 'land', 'forest', 134, 272, 'northAmerica americas', { res: ['oil'] }],
  ['gulfOfMexico', 'Gulf of Mexico', 'B3', 'sea', null, 69, 284, ''],
  ['yucatan', 'Yucatan', 'A4', 'land', 'jungle', 43, 309, 'northAmerica americas'],
  ['centralAmerica', 'Central America', 'A4', 'land', 'jungle', 45, 334, 'northAmerica americas'],
  ['cuba', 'Cuba', 'B4', 'land', 'forest', 75, 303, 'northAmerica americas'],
  ['hispaniola', 'Hispaniola', 'C4', 'land', 'forest', 92, 326, 'northAmerica americas'],
  ['lesserAntilles', 'Lesser Antilles', 'C4', 'land', 'forest', 107, 344, 'southAmerica americas'],
  ['carribean', 'Carribean', 'D4', 'sea', null, 125, 359, ''],
  ['galapagos', 'Galapagos', 'A4', 'ocean', null, 8, 353, ''],
  ['llanos', 'Llanos', 'B4', 'land', 'mountain', 74, 368, 'southAmerica americas'],
  ['gulfOfPanama', 'Gulf of Panama', 'A4', 'sea', null, 35, 373, ''],
  ['peruvianCoast', 'Peruvian Coast', 'A6', 'sea', null, 20, 480, ''],
  ['ecuador', 'Ecuador', 'B5', 'land', 'mountain', 55, 409, 'southAmerica americas'],
  ['venezuela', 'Venezuela', 'C5', 'land', 'jungle', 93, 398, 'southAmerica americas', { res: ['oil'] }],
  ['guiana', 'Guiana', 'C5', 'land', 'jungle', 119, 408, 'southAmerica americas'],
  ['theAmazon', 'The Amazon', 'C5', 'land', 'jungle', 87, 432, 'southAmerica americas'],
  ['granChaco', 'Gran Chaco', 'C5', 'land', 'jungle', 110, 444, 'southAmerica americas'],
  ['graoPara', 'Grao Para', 'D5', 'land', 'jungle', 140, 438, 'southAmerica americas'],
  ['peru', 'Peru', 'B6', 'land', 'mountain', 70, 466, 'southAmerica americas'],
  ['bahia', 'Bahia', 'D6', 'land', 'jungle', 153, 473, 'southAmerica americas'],
  ['andes', 'Andes', 'B6', 'land', 'mountain', 68, 502, 'southAmerica americas'],
  ['rioGrandeDoSul', 'Rio Grande do Sul', 'D6', 'land', 'jungle', 132, 498, 'southAmerica americas'],
  ['paraguay', 'Paraguay', 'C6', 'land', 'jungle', 103, 512, 'southAmerica americas'],
  ['argentina', 'Argentina', 'C7', 'land', 'fertile', 104, 536, 'southAmerica americas', { res: ['grain'] }],
  ['chile', 'Chile', 'A7', 'land', 'mountain', 45, 553, 'southAmerica americas'],
  ['pampas', 'Pampas', 'B7', 'land', 'desert', 70, 568, 'southAmerica americas'],
  ['patagonia', 'Patagonia', 'A8', 'land', 'mountain', 32, 612, 'southAmerica americas'],
  ['brazilianCoast', 'Brazilian Coast', 'D7', 'sea', null, 144, 533, ''],
  ['chileRise', 'Chile Rise', 'A7', 'sea', null, 9, 574, ''],
  ['argentineSea', 'Argentine Sea', 'B8', 'sea', null, 82, 605, ''],
  ['falklandIs', 'Falkland Is.', 'B8', 'land', 'tundra', 57, 646, 'southAmerica americas'],
  ['tierroDelFuego', 'Tierro del Fuego', 'A8', 'land', 'tundra', 32, 664, 'southAmerica americas'],
  ['drakePassage', 'Drake Passage', 'A9', 'sea', null, 12, 693, ''],
  ['southAtlantic', 'South Atlantic', 'B9', 'ocean', null, 82, 675, ''],
  ['tristanDeCunha', 'Tristan de Cunha', 'H8', 'ocean', null, 308, 670, ''],
  ['burgundy', 'Burgundy', 'I4', 'land', 'forest', 337, 338, 'europe', { res: ['grain'] }],
  ['szechwan', 'Szechwan', 'R3', 'land', 'fertile', 683, 238, 'china asia', { res: ['grain'] }],
]

/** Borders, `a b` plus flags: `~` river, `>s1,s2` crossing arrow over those seas (`>` alone: over a lake or a narrow strait), `=name` canal, `^` the two seas also meet in open water (a canal there never closes the way; for a border added after games started on this map, use STRAITS in engine/map.ts instead, see the CE map test), `@` joined round the edge of the map. */
const BORDERS = `
  achaea centralMediterranean | achaea easternMediterranean | alamut assyria ~ | alamut mesopotamia ~ | alamut persia | alaska aleutianIs >beringSea,gulfOfAlaska
  alaska beringSea | alaska koryakskoye >beringSea | alberta britishColumbia | alberta coastRange | alberta manitoba | alberta oregon
  alberta saskatchewan | aleutianIs beringSea | alps burgundy | alps cisalpine | alps gaul | alps illyria
  andalucia mauretania >pillarsOfHercules,westernMediterranean | andalucia pillarsOfHercules | andalucia westernMediterranean | andes argentina | andes chile | andes pampas
  andes paraguay | angola botswana | angola namibia | angola zimbabwe | appalacians gulfOfMexico | apulia centralMediterranean
  apulia sicily >centralMediterranean | apulia westernMediterranean | arabia hormuz | arabia mecca | arabia medina | arabia persianGulf
  arabianSea azanianSea | arabianSea redSea | arabianSea somaliland | aragon andalucia | aragon gascony | aragon gaul
  aragon westernMediterranean | arcticOcean finland | arcticOcean karelia | arcticOcean norwegianCoast | arcticOcean putorana | arcticOcean yakutsk
  argentina argentineSea | argentina brazilianCoast | argentina pampas | argentineSea drakePassage | argentineSea falklandIs | argentineSea southAtlantic
  armenia alamut | armenia assyria | armenia georgia | armenia syria | arnhemLand kimberley | arnhemLand uluru
  asiaMinor cappadocia | asiaMinor easternMediterranean | asiaMinor thracia >easternMediterranean | assyria arabia | assyria mesopotamia | austria alps ~
  austria dacia | austria illyria ~ | azanianSea madagascar | azanianSea mozambique | azanianSea mozambiqueChannel | azanianSea roaringForties
  azanianSea tanzania | badlands greatPlains | badlands minnesota | baelericIs westernMediterranean | baffinBay baffinIs | baffinBay dungavaPeninsula
  baffinIs keewatin >hudsonBay | bahia brazilianCoast | bahia rioGrandeDoSul | baja grandCanyon ~ | baltic novgorod
  baltic pripetMarshes | balticSea baltic | balticSea denmark | balticSea finland | balticSea germany | balticSea karelia
  balticSea lapland | balticSea northSea =kiel | balticSea novgorod | balticSea poland | balticSea schleswig | bashkir kalmyk
  bashkir transOxiana | bashkir volga | bayOfBengal arabianSea | bayOfBengal indianOcean | bayOfBengal srivijaya | bayOfBengal sumatra
  bayOfBiscay castile | bayOfBiscay england | bayOfBiscay gascony | bayOfBiscay ireland | bayOfBiscay normandy | bayOfBiscay northSea
  bayOfBiscay pillarsOfHercules | bayOfBiscay portugal | bayOfBiscay scotland | bayOfBiscay theAzores | bayOfBiscay wales | bengal bayOfBengal
  bengal burma | bengal hyderabad ~ | benin cameroon | benin ghana ~ | benin gulfOfGuinea | beringSea kamchatka
  beringSea koryakskoye | beringSea northPacific @ | beringSea seaOfOkhotsk | bihar bengal | bihar deccan | bihar kashmir
  bismarckArchipelago coralSea | bismarckArchipelago papua >coralSea,theSolomons | bismarckArchipelago solomons >coralSea,theSolomons | blackForest alps ~ | blackForest austria | blackForest burgundy ~
  blackSea armenia | blackSea asiaMinor | blackSea cappadocia | blackSea caucasus | blackSea georgia | blackSea thracia
  blueMountains murray | blueMountains woomera | bonin centralPacific | bonin shatskyRise | botswana theCape | botswana zululand
  brazilianCoast argentineSea | britishColumbia coastRange | britishColumbia northWestCoast | britishColumbia oregon | britishColumbia vancouverIs >northWestCoast | burma bayOfBengal
  burma siam | buryat manchuria | buryat mongolia | california baja | california grandCanyon ~ | california northWestCoast
  california rockies ~ | cambodia javaSea | cameroon congo ~ | cameroon gabon | cameroon gulfOfGuinea | canaryIs capeVerdeBasin
  capeBasin mozambiqueChannel | capeVerdeBasin centralAtlantic | capeVerdeBasin gulfOfGuinea | capeVerdeBasin ivoryCoast | capeVerdeBasin morocco | capeVerdeBasin senegal
  capeYork arnhemLand | capeYork mapleton | capeYork uluru | cappadocia armenia | cappadocia easternMediterranean | cappadocia syria
  carolines eastChinaSea | carribean guiana | carribean gulfOfPanama =panama | carribean llanos | carribean venezuela | carthage numidia
  carthage westernMediterranean | caspianSea alamut | castile andalucia | castile aragon | castile gascony | caucasus caspianSea
  caucasus georgia | caucasus ukraine >blackSea | caucasus volga ~ | celebes timorSea | centralAmerica carribean | centralAmerica gulfOfPanama
  centralAmerica llanos | centralAtlantic argentineSea | centralAtlantic brazilianCoast | centralAtlantic gulfOfGuinea | centralAtlantic southAtlantic | centralAtlantic tristanDeCunha
  centralMediterranean carthage | centralMediterranean cyrenaica | centralMediterranean easternMediterranean | centralMediterranean tripolitania | centralMediterranean westernMediterranean | centralPacific christmasIs
  centralPacific eastChinaSea | centralPacific hawaii | centralPacific marshalls | centralPacific melanesianBasin | centralPacific polynesia | centralPacific southPacific
  chad benin | chad cameroon | chad congo ~ | chad sudan | champa cambodia ~ | champa javaSea
  champa siam ~ | chile chileRise | chile pampas | chile patagonia | chileRise drakePassage | chileRise tierroDelFuego
  cisalpine centralMediterranean | cisalpine gaul | cisalpine rome | cisalpine westernMediterranean | clarion hawaiianIslands @ | clarion northWestCoast
  clarion polynesia @ | coastRange gulfOfAlaska | coastRange queenCharlotteIs >gulfOfAlaska,northWestCoast | coastRange yukon | congo gabon ~ | congo sanga ~
  congo uganda | coralSea capeYork | coralSea mapleton | coralSea tasmanSea | coralSea timorSea | corsicaSardinia westernMediterranean
  crete centralMediterranean | crete easternMediterranean | cyprus easternMediterranean | cyrenaica chad | cyrenaica sudan | cyrenaica tripolitania
  dacia blackSea | dacia epirus ~ | dacia illyria ~ | dacia thracia ~ | deccan bengal ~ | deccan hyderabad
  deccan maharashtra | deccan sind | denmark schleswig ~ | denmark sweden > | donBasin caucasus | donBasin ukraine
  drakePassage southAtlantic | dungavaPeninsula quebec | dzhugdzhur eastSiberia | dzhugdzhur sakhalin >seaOfOkhotsk | dzhugdzhur sikhote | eastChinaSea formosa
  eastChinaSea fukien | eastChinaSea kiangsi | eastChinaSea luzon | eastChinaSea southChinaSea | eastSiberia buryat | eastSiberia lakeBaikal
  eastSiberia yakutsk | easternMediterranean cyrenaica | easternMediterranean egypt | easternMediterranean redSea =suez | ecuador peru | ecuador theAmazon ~
  ecuador venezuela | egypt cyrenaica ~ | egypt nubia | egypt redSea | egypt sudan ~ | epirus centralMediterranean
  epirus greece | epirus thracia | ethiopia uganda | falklandIs drakePassage | finland karelia | florida appalacians
  florida gulfOfMexico | formosa fukien > | formosa southChinaSea | fukien hunan | fukien kwangsi | fukien southChinaSea
  gabon angola ~ | gabon gulfOfGuinea | gabon sanga ~ | gabon westAfricanCoast | galapagos clarion | galapagos gulfOfPanama | galapagos peruvianCoast
  gascony gaul | gaul burgundy | georgia alamut | georgia caspianSea | germany austria | germany blackForest
  germany poland | getulia mali | ghana gulfOfGuinea | gorky bashkir | gorky westSiberia | granChaco andes ~
  granChaco bahia | granChaco graoPara | granChaco paraguay ~ | granChaco peru | granChaco rioGrandeDoSul | grandCanyon gulfOfCalifornia
  grandCanyon greatPlains | grandCanyon sonora | grandCanyon texas | graoPara bahia | greatAustralianBight greatSouthernOcean | greatPlains florida ~
  greatPlains midWest ~ | greatPlains minnesota ~ | greatPlains texas | greece achaea | greece centralMediterranean | greece easternMediterranean
  greenland baffinBay | greenland norwegianCoast | guiana granChaco ~ | guiana graoPara ~ | guiana theAmazon ~ | gulfOfAlaska alaska
  gulfOfAlaska northwestTerritories | gulfOfAlaska queenCharlotteIs | gulfOfAlaska yukon | gulfOfCalifornia baja | gulfOfCalifornia california | gulfOfCalifornia clarion
  gulfOfCalifornia galapagos | gulfOfCalifornia gulfOfPanama | gulfOfCalifornia northWestCoast | gulfOfGuinea tristanDeCunha | gulfOfGuinea westAfricanCoast | gulfOfMexico carribean | gulfOfMexico centralAmerica
  gulfOfMexico cuba | gulfOfMexico hispaniola | gulfOfMexico lesserAntilles | gulfOfMexico yucatan | gulfOfPanama ecuador | gulfOfPanama peruvianCoast
  hainan kwangsi >southChinaSea | hainan southChinaSea | hausa benin | hausa chad | hawaiianIslands centralPacific | hawaiianIslands hawaii
  hawaiianIslands polynesia | hispaniola carribean | hokaido japaneseCoast | hokaido kurileIs >seaOfOkhotsk | hokaido mtFuji >japaneseCoast,seaOfJapan | hokaido seaOfJapan
  honan hopeh ~ | honan hunan ~ | honan shansi | honan szechwan | honshu shikokuKyushu >seaOfJapan | hopeh shansi ~
  hormuz arabianSea | hormuz mecca | hormuz persianGulf | hormuz yemen | hudsonBay baffinBay | hudsonBay baffinIs
  hudsonBay dungavaPeninsula | hudsonBay keewatin | hudsonBay manitoba | hudsonBay ontario | hudsonBay quebec | hudsonBay rupertsLand
  hunan kwangsi | hunan szechwan ~ | hunan yunnan | hungary austria | hungary dacia | hyderabad bayOfBengal
  hyderabad maharashtra | hyderabad pallava | iceland baffinBay | iceland norwegianCoast | iceland theFaeroes | illyria centralMediterranean
  illyria epirus | indianOcean arabianSea | indianOcean azanianSea | indianOcean greatSouthernOcean | indianOcean roaringForties | ivoryCoast ghana
  ivoryCoast gulfOfGuinea | japaneseCoast bonin | japaneseCoast honshu | japaneseCoast mtFuji | japaneseCoast shatskyRise | japaneseCoast shikokuKyushu
  jarrah greatAustralianBight | jarrah northWestCape | java srivijaya >javaSea,northWestCape | java timorBali >javaSea,timorSea | javaSea borneo | javaSea celebes
  javaSea java | javaSea sarawak | javaSea srivijaya | javaSea timorBali | javaSea timorSea | kalmyk caspianSea
  kalmyk parthia | kalmyk transOxiana | kamchatka seaOfOkhotsk | kashmir deccan ~ | kashmir pakistan | kashmir parthia
  kashmir sind ~ | keewatin northwestTerritories | keewatin rupertsLand | keewatin yukon | kenya azanianSea | kenya ethiopia
  kenya tanzania | kenya uganda | khalka shensi | khalka urals | khalka westSiberia | kiangsi fukien
  kiangsi honan ~ | kiangsi hunan | kimberley northWestCape | kimberley theNullabor | kolymskoye dzhugdzhur | kolymskoye eastSiberia
  kolymskoye seaOfOkhotsk | kolymskoye yakutsk | komi arcticOcean | komi gorky | komi karelia | komi yamal
  korea manchuria | korea seaOfJapan | korea yellowSea | koryakskoye kamchatka | koryakskoye kolymskoye | koryakskoye seaOfOkhotsk
  kwangsi southChinaSea | kwangsi tongKing | kwangsi yunnan | labrador baffinBay | labrador dungavaPeninsula | labrador newfoundland >
  labrador northAmericanBasin | labrador quebec | lakeBaikal khalka ~ | lakeBaikal mongolia ~ | lakeBaikal putorana | lapland arcticOcean
  lapland finland | lapland norwegianCoast | lesserAntilles carribean | llanos ecuador | llanos gulfOfPanama | llanos venezuela
  lowCountries blackForest | lowCountries burgundy ~ | lowCountries schleswig | luzon mindanao >southChinaSea,theSolomons | madagascar novaMerina | maharashtra persianGulf
  makram pakistan | makram persianGulf | malaya bayOfBengal | malaya javaSea | malaya srivijaya >bayOfBengal,javaSea | maldives arabianSea
  maldives indianOcean | mali ghana ~ | mali ivoryCoast ~ | manchuria hopeh | manchuria mongolia | manitoba ontario
  manitoba saskatchewan | mapleton blueMountains | mapleton uluru | marianas centralPacific | marianas eastChinaSea | marianas shatskyRise
  marshalls melanesianBasin | mauretania getulia | mauretania morocco | mauretania numidia | mecca medina | mecca redSea
  mecca yemen | medina redSea | melanesianBasin carolines | melanesianBasin eastChinaSea | melanesianBasin elliceIs | melanesianBasin gilbertIs
  melanesianBasin pacificIslands | melanesianBasin solomons | melanesianBasin theSolomons | mendocino beringSea @ | mendocino clarion | mendocino gulfOfAlaska
  mendocino hawaiianIslands @ | mendocino northPacific @ | mendocino northWestCoast | mesopotamia arabia | mesopotamia persia ~ | mesopotamia persianGulf
  mexico gulfOfCalifornia | mexico gulfOfMexico | mexico gulfOfPanama | mexico yucatan | midWest appalacians ~ | midWest florida ~
  minnesota midWest | mongolia hopeh | mongolia khalka | mongolia shansi ~ | mordovia bashkir ~ | mordovia donBasin ~
  mordovia gorky ~ | mordovia volga ~ | morocco getulia | morocco mali | morocco senegal | mouthsOfTheAmazon bahia
  mouthsOfTheAmazon brazilianCoast | mouthsOfTheAmazon carribean | mouthsOfTheAmazon centralAtlantic | mouthsOfTheAmazon graoPara | mouthsOfTheAmazon guiana | mouthsOfTheAmazon pernambuco
  mozambique mozambiqueChannel | mozambique zululand ~ | mozambiqueChannel madagascar | mozambiqueChannel novaMerina | mtFuji honshu | murray greatAustralianBight
  muscovy gorky ~ | muscovy komi | muscovy mordovia | mysore arabianSea | mysore maharashtra | mysore persianGulf
  namibia botswana | namibia theCape | newEngland appalacians | newEngland midWest | newEngland northAmericanBasin | newEngland ontario >
  newEngland quebec ~ | newGuinea timorSea | newZealand coralSea | newfoundland baffinBay | newfoundland northAmericanBasin | niger benin
  niger ghana ~ | niger hausa | niger mali | normandy burgundy | normandy gascony | normandy gaul
  northAmericanBasin appalacians | northAmericanBasin baffinBay | northAmericanBasin gulfOfMexico | northAmericanBasin northAtlantic | northAmericanBasin quebec | northAtlantic baffinBay
  northAtlantic bayOfBiscay | northAtlantic capeVerdeBasin | northAtlantic carribean | northAtlantic centralAtlantic | northAtlantic gulfOfMexico | northAtlantic mouthsOfTheAmazon
  northAtlantic pillarsOfHercules | northAtlantic theAzores | northPacific bonin | northPacific centralPacific | northPacific hawaiianIslands | northPacific japaneseCoast
  northSea burgundy | northSea denmark | northSea england | northSea lowCountries | northSea normandy | northSea norway
  northSea norwegianCoast | northSea schleswig | northSea scotland | northSea sweden | northWestCape bayOfBengal | northWestCape greatAustralianBight
  northWestCape greatSouthernOcean | northWestCape indianOcean | northWestCape java | northWestCape srivijaya | northWestCoast coastRange | northWestCoast gulfOfAlaska
  northWestCoast queenCharlotteIs | northWestCoast vancouverIs | northwestTerritories alaska | norway lapland | norway norwegianCoast | norway sweden
  norwegianCoast baffinBay | noumea coralSea | novgorod karelia | novgorod pripetMarshes | novgorod smolensk | nubia ethiopia
  numidia getulia | ontario minnesota | ontario quebec | ontario saskatchewan | oregon badlands | oregon california
  oregon northWestCoast | oregon rockies | oregon saskatchewan | oxiana bihar | oxiana kashmir | oxiana parthia ~
  oxiana turkestan ~ | pacificIslands coralSea | pacificIslands elliceIs | pacificIslands fiji | pacificIslands newHebrides | pacificIslands noumea
  pacificIslands samoa | pacificIslands solomons | pacificIslands tonga | pakistan persianGulf | pakistan sind ~ | palestine arabia
  palestine assyria | palestine easternMediterranean | palestine egypt | palestine medina | palestine redSea | pallava bayOfBengal
  pallava maharashtra | pallava mysore | pallava pandya | pampas argentineSea | pampas patagonia | pandya arabianSea
  pandya bayOfBengal | pandya mysore | pandya sinhala >bayOfBengal | papua coralSea | papua newGuinea | papua timorSea
  paraguay argentina | parthia alamut | parthia caspianSea | parthia makram | parthia pakistan | parthia persia
  patagonia argentineSea | patagonia chileRise | patagonia drakePassage | patagonia tierroDelFuego >chileRise,drakePassage | pernambuco bahia | pernambuco graoPara
  persia makram | persia persianGulf | persianGulf arabianSea | peru andes | peruvianCoast andes | peruvianCoast chile
  peruvianCoast chileRise | peruvianCoast ecuador | peruvianCoast peru | pillarsOfHercules canaryIs | pillarsOfHercules capeVerdeBasin | pillarsOfHercules mauretania
  pillarsOfHercules morocco | poland austria | poland baltic | poland hungary | poland pripetMarshes | polynesia christmasIs
  polynesia galapagos @ | polynesia hawaii | polynesia southPacific | polynesia tahiti | portugal andalucia | portugal castile
  portugal pillarsOfHercules | pripetMarshes donBasin | pripetMarshes hungary | pripetMarshes mordovia | pripetMarshes ukraine | putorana khalka
  putorana urals | redSea ethiopia | redSea nubia | redSea somaliland | rioGrandeDoSul argentina ~ | rioGrandeDoSul brazilianCoast
  rioGrandeDoSul paraguay ~ | roaringForties madagascar | roaringForties mozambiqueChannel | roaringForties novaMerina | rockies badlands | rockies grandCanyon
  rockies greatPlains | rome apulia | rome centralMediterranean | rome westernMediterranean | rupertsLand alberta | rupertsLand coastRange
  rupertsLand manitoba | rupertsLand yukon | sahara carthage | sahara getulia | sahara hausa | sahara mali
  sahara niger | sahara numidia | sanga angola | sanga zimbabwe | sarawak borneo | saskatchewan badlands
  saskatchewan minnesota | schleswig blackForest | schleswig germany | scotland england | scotland norwegianCoast | seaOfJapan honshu
  seaOfJapan mtFuji | seaOfJapan yellowSea | seaOfOkhotsk dzhugdzhur | seaOfOkhotsk hokaido | seaOfOkhotsk japaneseCoast | seaOfOkhotsk kurileIs
  seaOfOkhotsk sakhalin | seaOfOkhotsk seaOfJapan | seaOfOkhotsk sikhote | senegal ivoryCoast | senegal mali | shansi khalka ~
  shansi shensi | shansi szechwan | shantung honan | shantung hopeh ~ | shantung kiangsi ~ | shatskyRise centralPacific
  shatskyRise eastChinaSea | shatskyRise ryukus | shatskyRise yellowSea | shensi szechwan | shensi tibet | shensi turkestan
  shensi westSiberia | shikokuKyushu shatskyRise | shikokuKyushu yellowSea | siam bayOfBengal | siam cambodia | siam javaSea
  siam malaya | sicily centralMediterranean | sicily westernMediterranean | sikhote eastSiberia | sikhote seaOfJapan | sikhote vladivostok
  sind maharashtra | sind persianGulf | sinhala bayOfBengal | smolensk karelia | smolensk komi | smolensk mordovia
  smolensk muscovy | smolensk pripetMarshes | solomons coralSea | somaliland azanianSea | somaliland ethiopia | somaliland kenya
  sonora gulfOfCalifornia | sonora mexico | sonora texas | southAtlantic tristanDeCunha | southChinaSea celebes | southChinaSea champa
  southChinaSea javaSea | southChinaSea luzon | southChinaSea mindanao | southChinaSea newGuinea | southChinaSea sarawak | southChinaSea timorSea
  southChinaSea tongKing | southPacific christmasIs | southPacific elliceIs | southPacific galapagos @ | southPacific gilbertIs | southPacific marshalls
  southPacific melanesianBasin | southPacific pacificIslands | southPacific phoenixIs | southPacific raratonga | southPacific samoa | southPacific tahiti
  sudan congo ~ | sudan ethiopia ~ | sudan nubia ~ | sudan uganda | sumatra srivijaya | sweden balticSea
  sweden lapland | syria assyria | syria easternMediterranean | syria palestine | tanzania mozambique | tanzania zimbabwe
  tasmanSea blueMountains | tasmanSea mapleton | tasmania greatAustralianBight | texas florida ~ | texas gulfOfMexico | texas mexico
  theAmazon granChaco ~ | theAmazon peru | theAzores pillarsOfHercules | theCape capeBasin | theCape mozambiqueChannel | theCape tristanDeCunha
  theFaeroes baffinBay | theFaeroes bayOfBiscay | theFaeroes ireland | theFaeroes northAtlantic | theFaeroes norwegianCoast | theFaeroes scotland
  theNullabor greatAustralianBight | theNullabor jarrah | theNullabor northWestCape | theSolomons bismarckArchipelago | theSolomons carolines | theSolomons eastChinaSea
  theSolomons luzon | theSolomons mindanao | theSolomons newGuinea | theSolomons papua | theSolomons solomons | theSolomons southChinaSea
  thracia easternMediterranean | thracia greece | tibet bengal | tibet bihar | tibet szechwan | tibet yunnan
  tierroDelFuego drakePassage | timorSea arnhemLand | timorSea capeYork | timorSea java | timorSea kimberley | timorSea northWestCape
  timorSea timorBali | tongKing burma | tongKing champa | tongKing siam ~ | transOxiana oxiana ~ | transOxiana turkestan
  tripolitania carthage | tripolitania chad | tripolitania hausa | tripolitania sahara | turkestan bihar ~ | turkestan tibet
  uganda sanga | uganda tanzania | ukraine blackSea | ukraine dacia | ukraine hungary | uluru blueMountains
  uluru kimberley | uluru theNullabor | uluru woomera | urals gorky | urals westSiberia | venezuela guiana
  venezuela theAmazon ~ | vladivostok buryat | vladivostok eastSiberia | vladivostok korea | vladivostok manchuria | vladivostok seaOfJapan
  volga caspianSea | volga kalmyk ~ | wales england | westAfricanCoast angola | westAfricanCoast namibia | westAfricanCoast theCape
  westAfricanCoast tristanDeCunha | westSiberia bashkir | westSiberia transOxiana | westSiberia turkestan | westernMediterranean gaul | westernMediterranean mauretania
  westernMediterranean numidia | woomera greatAustralianBight | woomera murray | woomera theNullabor | yakutsk lakeBaikal | yakutsk putorana
  yamal arcticOcean | yamal gorky | yamal putorana | yamal urals | yellowSea eastChinaSea | yellowSea hopeh
  yellowSea kiangsi | yellowSea manchuria | yellowSea ryukus | yellowSea shantung | yemen arabianSea | yemen redSea
  yucatan centralAmerica | yucatan gulfOfPanama | yukon northwestTerritories | yunnan bengal | yunnan burma | yunnan szechwan ~
  yunnan tongKing | zimbabwe botswana ~ | zimbabwe mozambique | zimbabwe zululand ~ | zululand mozambiqueChannel | zululand theCape
`

function borders(text: string): MapBorder[] {
  return text
    .split(/\||\n/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((entry): MapBorder => {
      const [a, b, ...flags] = entry.split(' ')
      const border: MapBorder = { a, b }
      for (const f of flags) {
        if (f === '~') border.river = true
        else if (f.startsWith('>')) border.arrow = { seas: f.slice(1).split(',').filter(Boolean) }
        else if (f.startsWith('=')) border.canal = f.slice(1)
        else if (f === '@') border.wrap = true
        else if (f === '^') border.strait = true
      }
      return border
    })
}

export const CE_MAP: MapData = {
  id: 'ce-world',
  name: '7 Ages CE world map',
  europe: 'europe',
  width: 1010,
  height: 752,
  regions: [
    { id: 'europe', name: 'Europe', continent: 'europe', isContinent: true },
    { id: 'africa', name: 'Africa', continent: 'africa', isContinent: true },
    { id: 'asia', name: 'Asia', continent: 'asia', isContinent: true },
    { id: 'americas', name: 'America', continent: 'americas', isContinent: true },
    { id: 'britain', name: 'Britain', continent: 'europe' },
    { id: 'hispania', name: 'Hispania', continent: 'europe' },
    { id: 'italy', name: 'Italy', continent: 'europe' },
    { id: 'australasia', name: 'Australasia', continent: 'asia' },
    { id: 'china', name: 'China', continent: 'asia' },
    { id: 'india', name: 'India', continent: 'asia' },
    { id: 'neAsia', name: 'North-East Asia', continent: 'asia' },
    { id: 'seAsia', name: 'S.E. Asia', continent: 'asia' },
    { id: 'northAmerica', name: 'North America', continent: 'americas' },
    { id: 'southAmerica', name: 'South America', continent: 'americas' },
  ],
  areas: AREAS.map(([id, name, grid, kind, terrain, x, y, regions, extra]): MapArea => ({
    id,
    name,
    grid,
    kind,
    ...(terrain ? { terrain } : {}),
    ...(extra?.res ? { resources: extra.res } : {}),
    ...(extra?.sites ? { religiousSite: extra.sites[0], ...(extra.sites.length > 1 ? { religiousSites: extra.sites } : {}) } : {}),
    regions: regions ? regions.split(' ') : [],
    x,
    y,
  })),
  borders: borders(BORDERS),
}
