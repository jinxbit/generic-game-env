// Every artefact in the Players' guide (pp. 17-22). Ages, colours and
// prerequisites follow the rulebook; marker counts are invented (RULES.md
// AMBIG-2). From rules version 33 `artefactCounters` (engine/civilise.ts) gives
// a blue artefact one, and governments and religions no limit (Lior, 24 Dec
// 2026); from version 34 the other green ones have `GREEN_COUNTERS`, and
// from version 35 there is one of each red one. The
// `markers` below are what older versions play with. The effects are implemented where each rule bites — grep the
// engine for the artefact id (`hasArtefact(game, e, 'printing')`), and see
// RULES.md "Option 16" for the full map. With option 16 off, artefacts only
// give glory (08.021). Each `effect` says in a sentence or two what the
// artefact does as the engine runs it (not the Players' guide's wording), for
// the badge and the map's area card to show; keep it in step with the engine.

import type { ArtefactDef } from '../types.ts'

const any = null

export const ARTEFACTS: ArtefactDef[] = [
  // governments (08.013)
  { id: 'autocracy', name: 'Autocracy', colour: 'green', ages: [2, 3, 4, 5, 6, 7], placement: 'card', kind: 'government', markers: 4, effect: 'Pays no upkeep for its units, and its infantry and cavalry cost 1 less to build. Its income is halved, and a trade it starts gains 1 level less.' },
  { id: 'democracy', name: 'Democracy', colour: 'green', ages: [2, 3, 4, 5, 6, 7], placement: 'card', kind: 'government', markers: 4, effect: '+1 leader. −1 glory for taking an area from an empire that didn’t attack it first. Units cost half after it loses an area. Two Democracies trading each get 1 money per card traded.' },
  { id: 'capitalism', name: 'Capitalism', colour: 'green', ages: [5, 6, 7], placement: 'card', kind: 'government', requires: ['industrialRevolution'], markers: 4, condition: 'Only on an empire with Industrial Revolution', effect: 'A city it urbanises grows two steps. +1 glory for each trade it wins; a trade it loses pays it the other side’s lowest card again.' },
  { id: 'socialism', name: 'Socialism', colour: 'green', ages: [5, 6, 7], placement: 'card', kind: 'government', requires: ['industrialRevolution'], markers: 4, condition: 'Only on an empire with Industrial Revolution', effect: 'Its cities without a leader are disordered as it arrives. +1 money for each unit it loses. Religious powers and penalties don’t touch it, its own faith’s included. Before an action, each Populist may end the disorder in their area.' },
  // religions (08.011)
  { id: 'buddhism', name: 'Buddhism', colour: 'green', ages: [2, 3, 4, 5, 6, 7], placement: 'card', kind: 'religion', religion: 'buddhism', markers: 4, condition: 'Only on an empire within Range of India', effect: 'Before an action, may end the disorder in one of its areas. May disorder a land area within its Range of an empire that took an area from it in a Manoeuvre (not a Hindu one).' },
  { id: 'christianity', name: 'Christianity', colour: 'green', ages: [2, 3, 4, 5, 6, 7], placement: 'card', kind: 'religion', religion: 'christianity', markers: 4, condition: 'Only on an empire in Range of Palestine', effect: 'Gaining it, in any way, puts the empire’s capital into disorder. Before an action, may move units into an adjacent neutral area to convert it, or put an adjacent area of a non-Christian empire into disorder. Losing a fertile area puts its capital into disorder, or else a city or another area of its owner’s choice.' },
  { id: 'confucianism', name: 'Confucianism', colour: 'green', ages: [2, 3, 4, 5, 6, 7], placement: 'card', kind: 'religion', religion: 'confucianism', markers: 4, condition: 'Only on an empire controlling a Chinese or S.E. Asian land area', effect: 'Disorder is avoided when the card picked is at least its age. An empire that takes one of its areas adopts Confucianism or has the area disordered. Trade number −1.' },
  { id: 'hinduism', name: 'Hinduism', colour: 'green', ages: any, placement: 'card', kind: 'religion', religion: 'hinduism', markers: 4, condition: 'Only on an empire controlling an Indian land area', effect: 'The adverse powers of other religions don’t touch it. At Harvest: +1 glory if it scored 1 or less, −1 if 7 or more.' },
  { id: 'islam', name: 'Islam', colour: 'green', ages: [3, 4, 5, 6, 7], placement: 'card', kind: 'religion', religion: 'islam', markers: 4, condition: 'Only on an empire within Range of Mecca', effect: 'Gives an elite marker as it arrives. +1 glory for each area it takes from a non-Muslim empire, −1 from a Muslim one.' },
  { id: 'judaism', name: 'Judaism', colour: 'green', ages: any, placement: 'card', kind: 'religion', religion: 'judaism', markers: 3, condition: 'Only on an empire within Range of Palestine', effect: '+1 Range, and its Religious leaders count as Philosophers.' },
  { id: 'pantheism', name: 'Pantheism', colour: 'green', ages: any, placement: 'card', kind: 'religion', religion: 'pantheism', markers: 4, effect: 'An area with one of its leaders in it never falls into disorder.' },
  // glory-category wonders (11.020)
  { id: 'colossus', name: 'Colossus of Rhodes', colour: 'green', ages: [1, 2], placement: 'map', markers: 1, condition: 'Only on a coastal area', gloryBonus: 'ships' },
  { id: 'hangingGardens', name: 'Hanging gardens', colour: 'green', ages: [1, 2], placement: 'map', markers: 1, gloryBonus: 'artefacts' },
  { id: 'greatLibrary', name: 'Great Library', colour: 'green', ages: [2, 3], placement: 'map', markers: 1, gloryBonus: 'progress' },
  { id: 'greatZimbabwe', name: 'Great Zimbabwe', colour: 'green', ages: [2, 3, 4, 5], placement: 'map', markers: 1, gloryBonus: 'money' },
  { id: 'forbiddenCity', name: 'Forbidden City', colour: 'green', ages: [3, 4, 5, 6, 7], placement: 'map', markers: 1, gloryBonus: 'cities' },
  // other green (map)
  { id: 'forum', name: 'Forum', colour: 'green', ages: any, placement: 'map', markers: 3, condition: 'Only on an undisordered area containing a city', effect: 'May pass an action to bank a +1 go, and spend it on an extra action later. Saved ones are lost with the Forum.' },
  { id: 'greatPyramid', name: 'Great Pyramid', colour: 'green', ages: [1, 2, 3], placement: 'map', markers: 1, effect: 'Once each Civilise, ends the disorder in its area and every adjacent area of the empire.' },
  { id: 'greatShipyard', name: 'Great Shipyard', colour: 'green', ages: [3, 4, 5, 6, 7], placement: 'map', markers: 1, condition: 'Only on a coastal area with at least as many ships as any other coastal area', effect: 'Ships built in its area cost 1 less (2 at least), with no placement limit.' },
  { id: 'greatTemple', name: 'Great Temple', colour: 'green', ages: any, placement: 'map', markers: 7, condition: 'Only on a Religious empire whose religion 2+ empires share, not on a religious site', effect: 'A religious site of the empire’s religion. Whoever takes the area keeps or destroys it.' },
  { id: 'greatWall', name: 'Great Wall', colour: 'green', ages: [2, 3, 4], placement: 'map', markers: 1, effect: 'Its area and the land areas next to it count as fortified for its owner, also when removing disorder.' },
  { id: 'irrigation', name: 'Irrigation', colour: 'green', ages: any, placement: 'map', markers: 3, condition: 'Only on a River area', effect: 'Every area along its river pays +1 income, whoever holds it (+1 at most).' },
  { id: 'machuPichu', name: 'Machu Pichu', colour: 'green', ages: [3, 4, 5], placement: 'map', markers: 1, condition: 'Only on a forest, jungle or mountain area', effect: 'The empire’s units in its area or next to it may always retreat from a conflict.' },
  { id: 'oracle', name: 'Oracle', colour: 'green', ages: [1, 2], placement: 'map', markers: 1, effect: 'Before an action, may see the plans of a player whose empire is within its Range; if a capital of theirs is in disorder, keeps one of their cards.' },
  { id: 'peaceTreaty', name: 'Peace treaty', colour: 'green', ages: any, placement: 'map', markers: 4, effect: 'Signed with another player’s empire within Range: neither may move into the other’s areas while each holds its treaty area. Ends when either enters a new age.' },
  { id: 'pharos', name: 'Pharos lighthouse', colour: 'green', ages: [1, 2], placement: 'map', markers: 1, condition: 'Only on a coastal area', effect: '+1 trade number. The empire’s ships fighting within its Range get +1 front and +1 support.' },
  { id: 'summerPalace', name: 'Summer Palace', colour: 'green', ages: any, placement: 'map', markers: 1, effect: 'Once each Civilise, ends the disorder in one area of the empire within its Range.' },
  { id: 'templeOfDiana', name: 'Temple of Diana', colour: 'green', ages: [1, 2], placement: 'map', markers: 1, effect: 'The empire’s disordered areas within its Range still pay income and count for glory, temples and holy sites included.' },
  { id: 'greatCanal', name: 'Great Canal', colour: 'green', ages: [5, 6, 7], placement: 'map', requires: ['industrialRevolution'], markers: 3, condition: 'Only on an area beside its canal, on an empire with Industrial Revolution', effect: 'Opens its canal to ships. Its owner says what other players’ ships pay to use it, or closes it to them. It counts as a river. Whoever takes the area keeps or destroys it.' },
  { id: 'greatUniversity', name: 'Great University', colour: 'green', ages: [4, 5, 6, 7], placement: 'map', requires: ['renaissance'], markers: 3, condition: 'Only on an empire with Renaissance', effect: '+1 trade number, and the empire builds units one progress level higher (each).' },
  { id: 'socialMedia', name: 'Social Media', colour: 'green', ages: [7], placement: 'map', requires: ['computing', 'satellites'], markers: 1, effect: 'While it is on the map, the Internet can’t be played (from rules version 29).' },
  // green on the card
  { id: 'defenderOfFaith', name: 'Defender of the faith', colour: 'green', ages: [1, 2, 3, 4, 5, 6], placement: 'card', markers: 7, condition: 'Only on an empire with a leader and a religion that has no defender yet', effect: 'May declare a holy war on an area of another faith: its faith’s units fighting there or next to it get +1 front and +1 support. +1 glory for freeing its faith’s sites, −1 when the faith loses one. Lost with the last leader or at a new religion or age 7, and its holy war with it.' },
  { id: 'justRule', name: 'Just rule', colour: 'green', ages: any, placement: 'card', markers: 3, condition: 'Only on an empire with a leader', effect: 'Ends all disorder in the empire as it arrives. Disorder is avoided when the card picked is no more than its number of leaders. Uprising, New Dynasty, Urban Riots and Corrupt Administration can’t be played on it. Lost with the last leader.' },
  { id: 'moonLanding', name: 'Moon landing', colour: 'green', ages: [7], placement: 'card', requires: ['computing', 'satellites'], markers: 1, effect: '+1 glory at each Civilise, and +7 glory when the game ends.' },
  { id: 'marsLanding', name: 'Mars landing', colour: 'green', ages: [7], placement: 'card', requires: ['moonLanding'], markers: 1, effect: '+7 glory as it arrives, and +1 glory each time the empire acts.' },
  { id: 'environmentalSustainability', name: 'Environmental sustainability', colour: 'green', ages: [7], placement: 'map', requires: ['industrialRevolution'], markers: 1, effect: '+1 glory each Production. Starts the climate clock; while it runs, the empire’s income is halved, and any other empire may halve its own. Two in a row hold off climate collapse.' },
  // blue (a green marker on the map + a blue marker on the Progress track, 08.023)
  { id: 'renaissance', name: 'Renaissance', colour: 'blue', ages: [4, 5, 6, 7], placement: 'map', markers: 3, effect: 'Trades a second card from hand; glory costs 30 money instead of 50; holy wars don’t draw it in.' },
  { id: 'printing', name: 'Printing', colour: 'blue', ages: [4, 5, 6, 7], placement: 'map', requires: ['renaissance'], markers: 3, effect: '+1 trade number; a trade won by 7 or more gains 1 more level. Industrial Revolution may come in age 5.' },
  { id: 'industrialRevolution', name: 'Industrial Revolution', colour: 'blue', ages: [6, 7], placement: 'map', requires: ['renaissance'], markers: 3, condition: 'Ages 6-7 (5 with Printing), on an empire with Renaissance', effect: 'Its cities pay double income. World war may be played in any age.' },
  { id: 'pavedRoads', name: 'Paved roads', colour: 'blue', ages: [2, 3, 4, 5, 6, 7], placement: 'map', markers: 3, effect: 'Moving into one of the empire’s city areas costs 1, for anyone.' },
  { id: 'railways', name: 'Railways', colour: 'blue', ages: [5, 6, 7], placement: 'map', requires: ['pavedRoads', 'industrialRevolution'], markers: 3, effect: '+1 Range, and moving into its own city areas costs nothing.' },
  { id: 'radio', name: 'Radio', colour: 'blue', ages: [6, 7], placement: 'map', requires: ['industrialRevolution', 'printing'], markers: 3, effect: 'Range runs through other empires’ areas, and a Tactician also helps in conflicts next to their area.' },
  { id: 'computing', name: 'Computing', colour: 'blue', ages: [6, 7], placement: 'map', requires: ['radio'], markers: 3, effect: 'May trade with a card from the deck.' },
  { id: 'rutters', name: 'Rutters', colour: 'blue', ages: [3, 4, 5, 6, 7], placement: 'map', markers: 3, condition: 'Only on an empire that may build ships', effect: 'May sail into ocean areas, and build Ships of the line before level 23.' },
  { id: 'satellites', name: 'Satellites', colour: 'blue', ages: [7], placement: 'map', requires: ['rutters', 'radio'], markers: 3, effect: 'Unlimited Range. Before an action, may pay 1 money each to see cards of another player and stacks of their units.' },
  { id: 'universalSuffrage', name: 'Universal suffrage', colour: 'blue', ages: [5, 6, 7], placement: 'map', requires: ['renaissance'], markers: 3, condition: 'Only on a Capitalist, Democratic or Socialist empire with Renaissance', effect: 'Units in an undisordered city area cost the city’s value less upkeep (1 at least). A trade it loses pays it for both sides’ cards. Works while the empire has that government and Renaissance.' },
  // red (on the card, -1 glory, 08.017)
  { id: 'concentratedOwnership', name: 'Concentrated ownership', colour: 'red', ages: any, placement: 'card', markers: 4, effect: 'Its units cost 1 more to build. Discarded when the empire enters a new age.' },
  { id: 'heresy', name: 'Heresy', colour: 'red', ages: any, placement: 'card', markers: 3, condition: 'Only on a Religious empire', effect: 'The next action of an empire of its faith becomes a vote on how the faithful share a loss of levels; a passed vote ends the heresy.' },
  { id: 'religiousStrife', name: 'Religious strife', colour: 'red', ages: any, placement: 'card', markers: 3, condition: 'Only on an empire with a religion and no Religious leader', effect: 'Its religion’s powers don’t work. Discarded at the next age, or when a heresy of its faith is settled.' },
  { id: 'revolution', name: 'Revolution', colour: 'red', ages: any, placement: 'card', markers: 3, condition: 'Only on an empire with a disordered area', effect: 'Costs 3 levels and all religions, and disorders the capital, as it arrives. Infantry costs 1 less, ships and aircraft 1 more. Discarded when the empire enters a new age.' },
  { id: 'worldWar', name: 'World war', colour: 'red', ages: [7], placement: 'card', markers: 1, condition: 'Age 7 (any with Industrial Revolution), not with the United Nations in play', effect: 'While it lasts, units cost half, there are no placement limits, and a trade gains at most 1 level. Ends when an empire enters a later age.' },
  // black (no marker, 08.018)
  { id: 'generalAI', name: 'General AI', colour: 'black', ages: [7], placement: 'card', requires: ['marsLanding'], markers: 99, condition: 'Only on the empire that is alone the most advanced', effect: 'Ends the game at once: its owner wins, and glory decides the other places (from rules version 29).' },
  { id: 'internet', name: 'Internet', colour: 'black', ages: [7], placement: 'card', requires: ['computing', 'satellites'], markers: 99, condition: 'Not while Social Media is on the map', effect: 'Ends the game at once. First its owner picks 1 card (2 with 4 or fewer players) for each player ahead of them in glory, and gains their total value as glory (from rules version 29).' },
  { id: 'unitedNations', name: 'United Nations', colour: 'green', ages: any, placement: 'card', markers: 1, condition: 'Only while the World war marker is on the Progress track', effect: 'Ends the World war, and none may be played while it is in play. Once in each action of another player, its owner may call a vote on units ending in another empire’s area, or on New Dynasty, Shooting Star, Uprising or Urban Riots: if all agree, the player takes it back or loses glory; if not, the owner loses 1 glory.' },
]

export const ARTEFACT_BY_ID: Record<string, ArtefactDef> = Object.fromEntries(ARTEFACTS.map((a) => [a.id, a]))

/**
 * The green artefacts whose count in the box differs from `markers` (rules
 * version 34): the counters of the 7 Ages CE VASSAL module, v1.0.8, one piece
 * each in its Artifacts window (Lior, 24 Dec 2026).
 */
export const GREEN_COUNTERS: Record<string, number> = { forum: 1, irrigation: 4, greatUniversity: 4, greatShipyard: 4, defenderOfFaith: 4, moonLanding: 5, marsLanding: 3 }

export const RELIGION_ARTEFACT: Record<string, string> = Object.fromEntries(ARTEFACTS.filter((a) => a.religion).map((a) => [a.religion!, a.id]))

/**
 * Option 12 temple glory table (p.16): glory for 1st..6th by number of empires
 * with the religion. Checked against the printed table, the 2-empire row's
 * 1/1 included (RULES.md AMBIG-12).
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
