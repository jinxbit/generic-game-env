// Every artefact in the Players' guide (pp. 17-22). Ages, colours and
// prerequisites follow the rulebook; marker counts are invented (RULES.md
// AMBIG-2). The effects are implemented where each rule bites — grep the
// engine for the artefact id (`hasArtefact(game, e, 'printing')`), and see
// RULES.md "Option 16" for the full map. With option 16 off, artefacts only
// give glory (08.021).

import type { ArtefactDef } from '../types.ts'

const any = null

export const ARTEFACTS: ArtefactDef[] = [
  // governments (08.013)
  { id: 'autocracy', name: 'Autocracy', colour: 'green', ages: [2, 3, 4, 5, 6, 7], placement: 'card', kind: 'government', markers: 4 },
  { id: 'democracy', name: 'Democracy', colour: 'green', ages: [2, 3, 4, 5, 6, 7], placement: 'card', kind: 'government', markers: 4 },
  { id: 'capitalism', name: 'Capitalism', colour: 'green', ages: [5, 6, 7], placement: 'card', kind: 'government', requires: ['industrialRevolution'], markers: 4, condition: 'Only on an empire with Industrial Revolution' },
  { id: 'socialism', name: 'Socialism', colour: 'green', ages: [5, 6, 7], placement: 'card', kind: 'government', requires: ['industrialRevolution'], markers: 4, condition: 'Only on an empire with Industrial Revolution' },
  // religions (08.011)
  { id: 'buddhism', name: 'Buddhism', colour: 'green', ages: [2, 3, 4, 5, 6, 7], placement: 'card', kind: 'religion', religion: 'buddhism', markers: 4, condition: 'Only on an empire within Range of India' },
  { id: 'christianity', name: 'Christianity', colour: 'green', ages: [2, 3, 4, 5, 6, 7], placement: 'card', kind: 'religion', religion: 'christianity', markers: 4, condition: 'Only on an empire in Range of Palestine' },
  { id: 'confucianism', name: 'Confucianism', colour: 'green', ages: [2, 3, 4, 5, 6, 7], placement: 'card', kind: 'religion', religion: 'confucianism', markers: 4, condition: 'Only on an empire controlling a Chinese or S.E. Asian land area' },
  { id: 'hinduism', name: 'Hinduism', colour: 'green', ages: any, placement: 'card', kind: 'religion', religion: 'hinduism', markers: 4, condition: 'Only on an empire controlling an Indian land area' },
  { id: 'islam', name: 'Islam', colour: 'green', ages: [3, 4, 5, 6, 7], placement: 'card', kind: 'religion', religion: 'islam', markers: 4, condition: 'Only on an empire within Range of Mecca' },
  { id: 'judaism', name: 'Judaism', colour: 'green', ages: any, placement: 'card', kind: 'religion', religion: 'judaism', markers: 3, condition: 'Only on an empire within Range of Palestine' },
  { id: 'pantheism', name: 'Pantheism', colour: 'green', ages: any, placement: 'card', kind: 'religion', religion: 'pantheism', markers: 4 },
  // glory-category wonders (11.020)
  { id: 'colossus', name: 'Colossus of Rhodes', colour: 'green', ages: [1, 2], placement: 'map', markers: 1, condition: 'Only on a coastal area', gloryBonus: 'ships' },
  { id: 'hangingGardens', name: 'Hanging gardens', colour: 'green', ages: [1, 2], placement: 'map', markers: 1, gloryBonus: 'artefacts' },
  { id: 'greatLibrary', name: 'Great Library', colour: 'green', ages: [2, 3], placement: 'map', markers: 1, gloryBonus: 'progress' },
  { id: 'greatZimbabwe', name: 'Great Zimbabwe', colour: 'green', ages: [2, 3, 4, 5], placement: 'map', markers: 1, gloryBonus: 'money' },
  { id: 'forbiddenCity', name: 'Forbidden City', colour: 'green', ages: [3, 4, 5, 6, 7], placement: 'map', markers: 1, gloryBonus: 'cities' },
  // other green (map)
  { id: 'forum', name: 'Forum', colour: 'green', ages: any, placement: 'map', markers: 3, condition: 'Only on an undisordered area containing a city' },
  { id: 'greatPyramid', name: 'Great Pyramid', colour: 'green', ages: [1, 2, 3], placement: 'map', markers: 1 },
  { id: 'greatShipyard', name: 'Great Shipyard', colour: 'green', ages: [3, 4, 5, 6, 7], placement: 'map', markers: 1, condition: 'Only on a coastal area with at least as many ships as any other coastal area' },
  { id: 'greatTemple', name: 'Great Temple', colour: 'green', ages: any, placement: 'map', markers: 7, condition: 'Only on a Religious empire whose religion 2+ empires share, not on a religious site' },
  { id: 'greatWall', name: 'Great Wall', colour: 'green', ages: [2, 3, 4], placement: 'map', markers: 1 },
  { id: 'irrigation', name: 'Irrigation', colour: 'green', ages: any, placement: 'map', markers: 3, condition: 'Only on a River area' },
  { id: 'machuPichu', name: 'Machu Pichu', colour: 'green', ages: [3, 4, 5], placement: 'map', markers: 1, condition: 'Only on a forest, jungle or mountain area' },
  { id: 'oracle', name: 'Oracle', colour: 'green', ages: [1, 2], placement: 'map', markers: 1 },
  { id: 'peaceTreaty', name: 'Peace treaty', colour: 'green', ages: any, placement: 'map', markers: 4 },
  { id: 'pharos', name: 'Pharos lighthouse', colour: 'green', ages: [1, 2], placement: 'map', markers: 1, condition: 'Only on a coastal area' },
  { id: 'summerPalace', name: 'Summer Palace', colour: 'green', ages: any, placement: 'map', markers: 1 },
  { id: 'templeOfDiana', name: 'Temple of Diana', colour: 'green', ages: [1, 2], placement: 'map', markers: 1 },
  { id: 'greatCanal', name: 'Great Canal', colour: 'green', ages: [5, 6, 7], placement: 'map', requires: ['industrialRevolution'], markers: 3, condition: 'Only on an area next to a canal, on an empire with Industrial Revolution' },
  { id: 'greatUniversity', name: 'Great University', colour: 'green', ages: [4, 5, 6, 7], placement: 'map', requires: ['renaissance'], markers: 3, condition: 'Only on an empire with Renaissance' },
  { id: 'socialMedia', name: 'Social Media', colour: 'green', ages: [7], placement: 'map', requires: ['computing', 'satellites'], markers: 1 },
  // green on the card
  { id: 'defenderOfFaith', name: 'Defender of the faith', colour: 'green', ages: [1, 2, 3, 4, 5, 6], placement: 'card', markers: 7, condition: 'Only on an empire with a leader and a religion that has no defender yet' },
  { id: 'justRule', name: 'Just rule', colour: 'green', ages: any, placement: 'card', markers: 3, condition: 'Only on an empire with a leader' },
  { id: 'moonLanding', name: 'Moon landing', colour: 'green', ages: [7], placement: 'card', requires: ['computing', 'satellites'], markers: 1 },
  { id: 'marsLanding', name: 'Mars landing', colour: 'green', ages: [7], placement: 'card', requires: ['moonLanding'], markers: 1 },
  { id: 'environmentalSustainability', name: 'Environmental sustainability', colour: 'green', ages: [7], placement: 'map', requires: ['industrialRevolution'], markers: 1 },
  // blue (a green marker on the map + a blue marker on the Progress track, 08.023)
  { id: 'renaissance', name: 'Renaissance', colour: 'blue', ages: [4, 5, 6, 7], placement: 'map', markers: 3 },
  { id: 'printing', name: 'Printing', colour: 'blue', ages: [4, 5, 6, 7], placement: 'map', requires: ['renaissance'], markers: 3 },
  { id: 'industrialRevolution', name: 'Industrial Revolution', colour: 'blue', ages: [6, 7], placement: 'map', requires: ['renaissance'], markers: 3, condition: 'Ages 6-7 (5 with Printing), on an empire with Renaissance' },
  { id: 'pavedRoads', name: 'Paved roads', colour: 'blue', ages: [2, 3, 4, 5, 6, 7], placement: 'map', markers: 3 },
  { id: 'railways', name: 'Railways', colour: 'blue', ages: [5, 6, 7], placement: 'map', requires: ['pavedRoads', 'industrialRevolution'], markers: 3 },
  { id: 'radio', name: 'Radio', colour: 'blue', ages: [6, 7], placement: 'map', requires: ['industrialRevolution', 'printing'], markers: 3 },
  { id: 'computing', name: 'Computing', colour: 'blue', ages: [6, 7], placement: 'map', requires: ['radio'], markers: 3 },
  { id: 'rutters', name: 'Rutters', colour: 'blue', ages: [3, 4, 5, 6, 7], placement: 'map', markers: 3, condition: 'Only on an empire that may build ships' },
  { id: 'satellites', name: 'Satellites', colour: 'blue', ages: [7], placement: 'map', requires: ['rutters', 'radio'], markers: 3 },
  { id: 'universalSuffrage', name: 'Universal suffrage', colour: 'blue', ages: [5, 6, 7], placement: 'map', requires: ['renaissance'], markers: 3, condition: 'Only on a Capitalist, Democratic or Socialist empire with Renaissance' },
  // red (on the card, -1 glory, 08.017)
  { id: 'concentratedOwnership', name: 'Concentrated ownership', colour: 'red', ages: any, placement: 'card', markers: 4 },
  { id: 'heresy', name: 'Heresy', colour: 'red', ages: any, placement: 'card', markers: 3, condition: 'Only on a Religious empire' },
  { id: 'religiousStrife', name: 'Religious strife', colour: 'red', ages: any, placement: 'card', markers: 3, condition: 'Only on an empire with a religion and no Religious leader' },
  { id: 'revolution', name: 'Revolution', colour: 'red', ages: any, placement: 'card', markers: 3, condition: 'Only on an empire with a disordered area' },
  { id: 'worldWar', name: 'World war', colour: 'red', ages: [7], placement: 'card', markers: 1, condition: 'Age 7 (any with Industrial Revolution), not with the United Nations in play' },
  // black (no marker, 08.018)
  { id: 'generalAI', name: 'General AI', colour: 'black', ages: [7], placement: 'card', requires: ['marsLanding'], markers: 99 },
  { id: 'internet', name: 'Internet', colour: 'black', ages: [7], placement: 'card', requires: ['computing', 'satellites'], markers: 99 },
  { id: 'unitedNations', name: 'United Nations', colour: 'green', ages: any, placement: 'card', markers: 1, condition: 'Only while the World war marker is on the Progress track' },
]

export const ARTEFACT_BY_ID: Record<string, ArtefactDef> = Object.fromEntries(ARTEFACTS.map((a) => [a.id, a]))

export const RELIGION_ARTEFACT: Record<string, string> = Object.fromEntries(ARTEFACTS.filter((a) => a.religion).map((a) => [a.religion!, a.id]))

/**
 * Option 12 temple glory table (p.16): glory for 1st..6th by number of empires
 * with the religion. Read from the PDF's text layer; the 2-empire row reads
 * 1/1 (RULES.md AMBIG-12) — check against the printed table.
 */
export const TEMPLE_GLORY: Record<number, number[]> = {
  1: [2],
  2: [1, 1],
  3: [2, 1],
  4: [2, 1, 1],
  5: [2, 2, 1],
  6: [2, 2, 1, 1],
  7: [3, 2, 2, 1],
  8: [3, 3, 2, 1, 1],
  9: [4, 3, 2, 2, 1],
  10: [4, 3, 3, 2, 1, 1],
}

export function templeGlory(empiresWithReligion: number, rank: number): number {
  const row = TEMPLE_GLORY[Math.min(10, Math.max(1, empiresWithReligion))]
  return row[rank] ?? 0
}
