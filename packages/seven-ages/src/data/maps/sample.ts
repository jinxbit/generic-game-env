// A SAMPLE map: a schematic Old World (Europe, North Africa, the Middle
// East, India, China) plus a corner of the Americas across the Atlantic, so
// that oceans, Rutters and ships-of-the-line have somewhere to go. The real
// 7 Ages map (~250 areas) exists only as an image in the CE module (RULES.md AMBIG-1).
//
// The map is plain data (`MapData`, types.ts). To change it you can:
//   1. edit this file, or add another map file next to it and list it in
//      ./index.ts — every map listed there can be picked when creating a
//      game; or
//   2. build one in the app: a map is a reusable "asset" (the platform's
//      asset library, GameDefinition.assetKinds) — save it from a game,
//      paste JSON in the asset editor, and pick it for a room.
// Grid references are derived from the drawing coordinates (40 px per
// letter, 60 px per row) when not given, so cards can cite "M6" like the
// printed map.

import type { AreaKind, MapArea, MapBorder, MapData, Religion, Resource, Terrain } from '../../types.ts'

type A = [id: string, name: string, kind: AreaKind, terrain: Terrain | null, x: number, y: number, regions: string[], extra?: { res?: Resource[]; site?: Religion; city?: number }]

const AREAS: A[] = [
  // Europe
  ['ireland', 'Ireland', 'land', 'forest', 300, 150, ['britain', 'europe']],
  ['britannia', 'Britannia', 'land', 'fertile', 350, 160, ['britain', 'europe'], { res: ['grain'], site: 'pantheism' }],
  ['caledonia', 'Caledonia', 'land', 'mountain', 345, 100, ['britain', 'europe']],
  ['castile', 'Castile', 'land', 'steppe', 330, 280, ['hispania', 'europe']],
  ['andalucia', 'Andalucia', 'land', 'fertile', 320, 330, ['hispania', 'europe'], { res: ['grain'] }],
  ['gallia', 'Gallia', 'land', 'fertile', 390, 235, ['europe'], { res: ['grain'] }],
  ['burgundy', 'Burgundy', 'land', 'forest', 415, 285, ['europe']],
  ['germania', 'Germania', 'land', 'forest', 460, 210, ['europe'], { res: ['grain'] }],
  ['schleswig', 'Schleswig', 'land', 'fertile', 450, 160, ['europe']],
  ['scandinavia', 'Scandinavia', 'land', 'tundra', 490, 90, ['europe']],
  ['padania', 'Padania', 'land', 'fertile', 455, 280, ['italy', 'europe'], { res: ['grain'] }],
  ['latium', 'Latium', 'land', 'fertile', 480, 325, ['italy', 'europe']],
  ['polonia', 'Polonia', 'land', 'fertile', 525, 195, ['europe'], { res: ['grain'] }],
  ['dacia', 'Dacia', 'land', 'forest', 535, 265, ['europe']],
  ['epirus', 'Epirus', 'land', 'mountain', 520, 320, ['europe']],
  ['graecia', 'Graecia', 'land', 'mountain', 550, 360, ['europe']],
  ['thracia', 'Thracia', 'land', 'fertile', 585, 315, ['europe']],
  ['ukraine', 'Ukraine', 'land', 'steppe', 595, 225, ['europe'], { res: ['grain', 'horses'] }],
  ['muscovy', 'Muscovy', 'land', 'forest', 620, 150, ['europe']],
  // Africa
  ['mauretania', 'Mauretania', 'land', 'desert', 355, 390, ['africa']],
  ['carthage', 'Carthage', 'land', 'fertile', 440, 385, ['africa'], { res: ['grain'] }],
  ['sahara', 'Sahara', 'land', 'desert', 440, 470, ['africa']],
  ['cyrenaica', 'Cyrenaica', 'land', 'desert', 520, 425, ['africa']],
  ['egypt', 'Egypt', 'land', 'fertile', 590, 420, ['africa'], { res: ['grain'] }],
  ['nubia', 'Nubia', 'land', 'desert', 590, 500, ['africa'], { res: ['gold'] }],
  // Asia
  ['anatolia', 'Anatolia', 'land', 'mountain', 635, 320, ['asia']],
  ['palestine', 'Palestine', 'land', 'fertile', 640, 380, ['asia'], { site: 'christianity' }],
  ['mesopotamia', 'Mesopotamia', 'land', 'fertile', 705, 370, ['asia'], { res: ['grain', 'oil'] }],
  ['arabia', 'Arabia', 'land', 'desert', 700, 450, ['asia'], { res: ['oil'] }],
  ['mecca', 'Mecca', 'land', 'desert', 655, 480, ['asia'], { site: 'islam' }],
  ['caucasus', 'Caucasus', 'land', 'mountain', 690, 285, ['asia'], { res: ['oil'] }],
  ['persia', 'Persia', 'land', 'mountain', 775, 360, ['asia'], { res: ['oil'] }],
  ['bactria', 'Bactria', 'land', 'steppe', 800, 285, ['asia'], { res: ['horses'] }],
  ['siberia', 'Siberia', 'land', 'tundra', 800, 150, ['asia']],
  ['indus', 'Indus', 'land', 'fertile', 845, 390, ['india', 'asia'], { res: ['grain'] }],
  ['ganges', 'Ganges', 'land', 'fertile', 905, 405, ['india', 'asia'], { res: ['grain', 'elephant'], site: 'hinduism' }],
  ['deccan', 'Deccan', 'land', 'jungle', 870, 470, ['india', 'asia'], { res: ['elephant'] }],
  ['tibet', 'Tibet', 'land', 'mountain', 890, 330, ['china', 'asia'], { site: 'buddhism' }],
  ['mongolia', 'Mongolia', 'land', 'steppe', 900, 230, ['asia'], { res: ['horses'] }],
  ['huangHe', 'Huang He', 'land', 'fertile', 955, 295, ['china', 'asia'], { res: ['grain'], site: 'confucianism' }],
  ['yangtze', 'Yangtze', 'land', 'fertile', 965, 365, ['china', 'asia'], { res: ['grain'] }],
  ['siam', 'Siam', 'land', 'jungle', 935, 455, ['seAsia', 'asia'], { res: ['elephant'] }],
  ['malaya', 'Malaya', 'land', 'jungle', 955, 520, ['seAsia', 'asia'], { res: ['spice'] }],
  // America
  ['newEngland', 'New England', 'land', 'forest', 120, 215, ['northAmerica', 'america']],
  ['mexico', 'Mexico', 'land', 'desert', 85, 330, ['northAmerica', 'america'], { res: ['gold'] }],
  ['brazil', 'Brazil', 'land', 'jungle', 175, 470, ['southAmerica', 'america']],
  // Seas and oceans
  ['atlantic', 'Atlantic Ocean', 'ocean', null, 230, 260, []],
  ['caribbean', 'Caribbean Sea', 'sea', null, 150, 340, []],
  ['biscay', 'Bay of Biscay', 'sea', null, 320, 215, []],
  ['northSea', 'North Sea', 'sea', null, 405, 140, []],
  ['baltic', 'Baltic Sea', 'sea', null, 520, 135, []],
  ['westMed', 'Western Mediterranean', 'sea', null, 395, 335, []],
  ['centralMed', 'Central Mediterranean', 'sea', null, 490, 370, []],
  ['eastMed', 'Eastern Mediterranean', 'sea', null, 590, 375, []],
  ['blackSea', 'Black Sea', 'sea', null, 625, 270, []],
  ['redSea', 'Red Sea', 'sea', null, 645, 440, []],
  ['persianGulf', 'Persian Gulf', 'sea', null, 750, 420, []],
  ['arabianSea', 'Arabian Sea', 'sea', null, 800, 470, []],
  ['bayOfBengal', 'Bay of Bengal', 'sea', null, 905, 480, []],
  ['southChinaSea', 'South China Sea', 'sea', null, 990, 440, []],
  ['indianOcean', 'Indian Ocean', 'ocean', null, 820, 560, []],
]

type B = [a: string, b: string, extra?: { river?: boolean; arrow?: string[]; canal?: string }]

const BORDERS: B[] = [
  // Europe land
  ['ireland', 'britannia', { arrow: ['biscay'] }],
  ['britannia', 'caledonia'],
  ['britannia', 'gallia', { arrow: ['northSea'] }],
  ['castile', 'andalucia'],
  ['castile', 'gallia'],
  ['andalucia', 'mauretania', { arrow: ['westMed', 'atlantic'] }],
  ['gallia', 'burgundy', { river: true }],
  ['gallia', 'germania', { river: true }],
  ['burgundy', 'germania', { river: true }],
  ['burgundy', 'padania'],
  ['germania', 'schleswig'],
  ['germania', 'polonia', { river: true }],
  ['germania', 'dacia'],
  ['germania', 'padania'],
  ['schleswig', 'scandinavia', { arrow: ['baltic', 'northSea'] }],
  ['scandinavia', 'muscovy'],
  ['polonia', 'muscovy'],
  ['polonia', 'ukraine'],
  ['polonia', 'dacia'],
  ['padania', 'latium'],
  ['dacia', 'epirus', { river: true }],
  ['dacia', 'thracia', { river: true }],
  ['dacia', 'ukraine'],
  ['epirus', 'graecia'],
  ['epirus', 'thracia'],
  ['graecia', 'thracia'],
  ['thracia', 'anatolia', { arrow: ['blackSea', 'eastMed'] }],
  ['ukraine', 'muscovy'],
  ['ukraine', 'caucasus'],
  ['muscovy', 'siberia'],
  // Africa
  ['mauretania', 'carthage'],
  ['mauretania', 'sahara'],
  ['carthage', 'sahara'],
  ['carthage', 'cyrenaica'],
  ['cyrenaica', 'sahara'],
  ['cyrenaica', 'egypt'],
  ['egypt', 'nubia', { river: true }],
  ['egypt', 'palestine'],
  ['nubia', 'sahara'],
  // Asia
  ['anatolia', 'caucasus'],
  ['anatolia', 'palestine'],
  ['anatolia', 'mesopotamia'],
  ['palestine', 'mesopotamia'],
  ['palestine', 'arabia'],
  ['arabia', 'mecca'],
  ['arabia', 'mesopotamia'],
  ['mesopotamia', 'persia', { river: true }],
  ['mesopotamia', 'caucasus'],
  ['caucasus', 'persia'],
  ['persia', 'bactria'],
  ['persia', 'indus'],
  ['bactria', 'indus'],
  ['bactria', 'siberia'],
  ['bactria', 'mongolia'],
  ['bactria', 'tibet'],
  ['indus', 'ganges', { river: true }],
  ['indus', 'tibet'],
  ['ganges', 'deccan'],
  ['ganges', 'tibet'],
  ['ganges', 'siam'],
  ['tibet', 'huangHe'],
  ['tibet', 'yangtze'],
  ['tibet', 'mongolia'],
  ['mongolia', 'huangHe'],
  ['mongolia', 'siberia'],
  ['huangHe', 'yangtze', { river: true }],
  ['yangtze', 'siam'],
  ['siam', 'malaya'],
  // America
  ['newEngland', 'mexico'],
  ['mexico', 'brazil'],
  // Sea - land
  ...coast('atlantic', ['ireland', 'andalucia', 'mauretania', 'sahara', 'newEngland', 'brazil']),
  ...coast('caribbean', ['mexico', 'brazil', 'newEngland']),
  ...coast('biscay', ['ireland', 'britannia', 'gallia', 'castile']),
  ...coast('northSea', ['britannia', 'caledonia', 'gallia', 'germania', 'schleswig', 'scandinavia']),
  ...coast('baltic', ['schleswig', 'scandinavia', 'polonia', 'muscovy', 'germania']),
  ...coast('westMed', ['andalucia', 'castile', 'burgundy', 'mauretania', 'carthage', 'latium']),
  ...coast('centralMed', ['latium', 'padania', 'carthage', 'cyrenaica', 'epirus', 'graecia']),
  ...coast('eastMed', ['graecia', 'thracia', 'anatolia', 'palestine', 'egypt', 'cyrenaica']),
  ...coast('blackSea', ['thracia', 'anatolia', 'ukraine', 'caucasus', 'dacia']),
  ...coast('redSea', ['egypt', 'nubia', 'arabia', 'mecca']),
  ...coast('persianGulf', ['mesopotamia', 'arabia', 'persia']),
  ...coast('arabianSea', ['arabia', 'persia', 'indus', 'deccan']),
  ...coast('bayOfBengal', ['ganges', 'deccan', 'siam']),
  ...coast('southChinaSea', ['yangtze', 'siam', 'malaya']),
  ...coast('indianOcean', ['nubia', 'malaya']),
  // Sea - sea
  ['atlantic', 'biscay'],
  ['atlantic', 'caribbean'],
  ['atlantic', 'westMed'],
  ['atlantic', 'indianOcean'],
  ['biscay', 'northSea'],
  ['northSea', 'baltic', { canal: 'kiel' }],
  ['westMed', 'centralMed'],
  ['centralMed', 'eastMed'],
  ['eastMed', 'blackSea'],
  ['eastMed', 'redSea', { canal: 'suez' }],
  ['redSea', 'arabianSea'],
  ['persianGulf', 'arabianSea'],
  ['arabianSea', 'indianOcean'],
  ['bayOfBengal', 'indianOcean'],
  ['bayOfBengal', 'southChinaSea'],
  ['southChinaSea', 'indianOcean'],
]

function coast(sea: string, lands: string[]): B[] {
  return lands.map((land) => [sea, land])
}

/** Grid reference from drawing coordinates: a letter per 40 px across, a number per 60 px down. */
export function gridRef(x: number, y: number): string {
  return `${String.fromCharCode(65 + Math.max(0, Math.min(25, Math.floor(x / 40))))}${Math.max(0, Math.min(9, Math.floor(y / 60)))}`
}

export const SAMPLE_MAP: MapData = {
  id: 'sample-old-world',
  name: 'Sample: the Old World',
  europe: 'europe',
  regions: [
    { id: 'europe', name: 'Europe', continent: 'europe', isContinent: true },
    { id: 'africa', name: 'Africa', continent: 'africa', isContinent: true },
    { id: 'asia', name: 'Asia', continent: 'asia', isContinent: true },
    { id: 'america', name: 'America', continent: 'america', isContinent: true },
    { id: 'britain', name: 'Britain', continent: 'europe' },
    { id: 'hispania', name: 'Hispania', continent: 'europe' },
    { id: 'italy', name: 'Italy', continent: 'europe' },
    { id: 'india', name: 'India', continent: 'asia' },
    { id: 'china', name: 'China', continent: 'asia' },
    { id: 'seAsia', name: 'S.E. Asia', continent: 'asia' },
    { id: 'northAmerica', name: 'North America', continent: 'america' },
    { id: 'southAmerica', name: 'South America', continent: 'america' },
  ],
  areas: AREAS.map(([id, name, kind, terrain, x, y, regions, extra]): MapArea => ({
    id,
    name,
    grid: gridRef(x, y),
    kind,
    ...(terrain ? { terrain } : {}),
    ...(extra?.res ? { resources: extra.res } : {}),
    ...(extra?.site ? { religiousSite: extra.site } : {}),
    ...(extra?.city ? { city: extra.city } : {}),
    regions,
    x,
    y,
  })),
  borders: BORDERS.map(([a, b, extra]): MapBorder => ({
    a,
    b,
    ...(extra?.river ? { river: true } : {}),
    ...(extra?.arrow ? { arrow: { seas: extra.arrow } } : {}),
    ...(extra?.canal ? { canal: extra.canal } : {}),
  })),
}
