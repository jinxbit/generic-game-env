// What holds for every artefact: where its marker goes, the glory, the
// leaders who help, when it is lost, and the blue markers on the Progress
// track.

import { battleOver, by, cardId, check, endAction, endMovement, flip, gainsGlory, gainsMoney, harvested, has, hasNot, holds, march, nextTurn, placeName, play, playArtefact, refuse, until, world, type EffectCase, type Seat } from '../kit.ts'
import type { GameData } from '../../src/types.ts'

const markerIn = (artefact: string, area: string, seat: Seat, yes = true) =>
  check(yes ? `Its marker is in ${placeName(area)}` : `Its marker is gone from ${placeName(area)}`, (s) => s.game.areas[area].artefacts.some((m) => m.id === artefact && m.empireId === seat), yes)
const blueMarker = (artefact: string, level: number) => check(`Its blue marker is on level ${level}`, (s) => s.game.blueMarkers[artefact], level)
const discarded = (artefact: string) => check('The card is on the discard pile', (s) => s.game.discard.includes(cardId(artefact)) && !Object.values(s.game.players).some((p) => p.hand.includes(cardId(artefact))))

/** Takes every empire off the map: a game nobody has started an empire in. */
function emptyMap(g: GameData): void {
  g.empires = {}
  g.units = {}
  for (const a of Object.values(g.areas)) Object.assign(a, { heldBy: null, capitalOf: null, city: 0 })
  g.markers = g.markers.map((m) => ({ ...m, empireId: null }))
}

export const cases: EffectCase[] = [
  {
    id: 'GEN-1a',
    title: 'A green artefact arrives in one of the empire’s areas',
    covers: ['GEN-1'],
    start: () => world({ red: { areas: ['rome', 'apulia'] }, blue: { areas: ['greece'] }, markers: [['red', 'civilise']], hands: { red: ['greatWall', 'justRule'] } }),
    script: [
      play('Red civilises, with the Great Wall in hand.', flip('red', 'civilise')),
      refuse('Red tries to build it in Blue’s Greece.', playArtefact('red', 'greatWall', 'red', 'greece'), /in a land area of the Red/),
      refuse('Red tries to play it without an area.', playArtefact('red', 'greatWall'), /in a land area of the Red/),
      play('Red builds it in Apulia.', playArtefact('red', 'greatWall', 'red', 'apulia'), markerIn('greatWall', 'apulia', 'red'), gainsGlory('red', 1), discarded('greatWall')),
    ],
  },
  {
    id: 'GEN-1b',
    title: 'Just rule goes on the empire’s card',
    covers: ['GEN-1'],
    start: () => world({ red: { areas: ['rome'], leaders: { rome: ['artist'] } }, blue: { areas: ['greece'] }, markers: [['red', 'civilise']], hands: { red: ['justRule'] } }),
    script: [
      play('Red civilises, with Just rule in hand.', flip('red', 'civilise')),
      play('Red plays Just rule: no area is asked for.', playArtefact('red', 'justRule'), check('It is on Red’s card', (s) => s.game.empires.red.cardArtefacts, ['justRule']), gainsGlory('red', 1), discarded('justRule')),
    ],
  },
  {
    id: 'GEN-2a',
    title: 'A red artefact on another player’s empire costs that player glory',
    covers: ['GEN-2', 'GEN-3'],
    start: () => world({ red: { areas: ['rome'] }, blue: { areas: ['greece'] }, markers: [['red', 'civilise']], hands: { red: ['concentratedOwnership'] } }),
    script: [
      play('Red civilises, with Concentrated ownership in hand.', flip('red', 'civilise')),
      play('Red plays it on Blue.', playArtefact('red', 'concentratedOwnership', 'blue'), check('It is on Blue’s card', (s) => s.game.empires.blue.cardArtefacts, ['concentratedOwnership']), gainsGlory('blue', -1), gainsGlory('red', 0), discarded('concentratedOwnership')),
    ],
  },
  {
    id: 'GEN-3a',
    title: 'A green artefact on another player’s empire gives that player the glory',
    covers: ['GEN-3'],
    start: () => world({ red: { areas: ['rome'] }, blue: { areas: ['greece'] }, markers: [['red', 'civilise']], hands: { red: ['greatWall'] } }),
    script: [
      play('Red civilises, with the Great Wall in hand.', flip('red', 'civilise')),
      play('Red builds it for Blue, in Greece.', playArtefact('red', 'greatWall', 'blue', 'greece'), markerIn('greatWall', 'greece', 'blue'), gainsGlory('blue', 1), gainsGlory('red', 0)),
    ],
  },
  {
    id: 'GEN-4a',
    title: 'Artists: a second green artefact in an area, and glory for those in Range',
    covers: ['GEN-4', 'GEN-6'],
    start: () =>
      world({
        red: { areas: ['rome', 'apulia'], onMap: { rome: ['irrigation'], apulia: ['forum'] }, leaders: { apulia: ['artist'], rome: ['scientist'] } },
        blue: { areas: ['greece'], leaders: { greece: ['artist'] } },
        green: { areas: ['honshu'], leaders: { honshu: ['artist'] } },
        markers: [['red', 'civilise']],
        hands: { red: ['greatWall'] },
      }),
    script: [
      play('Red civilises, with the Great Wall in hand. Rome and Apulia have an artefact each.', flip('red', 'civilise')),
      refuse('Rome has only a Scientist: that is the wrong leader for a green artefact.', playArtefact('red', 'greatWall', 'red', 'rome'), /already has an artefact; another green one needs an Artist/),
      play('In Apulia is an Artist, so the Wall can go there. Red’s Artist and Blue’s are in Range of it; Green’s, in Honshu, is not.', playArtefact('red', 'greatWall', 'red', 'apulia'), gainsGlory('red', 2), gainsGlory('blue', 1), gainsGlory('green', 0)),
    ],
  },
  {
    id: 'GEN-5a',
    title: 'Scientists: a blue artefact in an area that has one, and glory for those in Range',
    covers: ['GEN-5', 'GEN-7'],
    start: () =>
      world({
        red: { areas: ['rome', 'apulia'], onMap: { rome: ['irrigation'], apulia: ['forum'] }, leaders: { apulia: ['scientist'], rome: ['artist'] } },
        blue: { areas: ['greece'], leaders: { greece: ['scientist'] } },
        green: { areas: ['honshu'], leaders: { honshu: ['scientist'] } },
        markers: [['red', 'civilise']],
        hands: { red: ['pavedRoads'] },
      }),
    script: [
      play('Red civilises, with Paved roads in hand. Rome and Apulia have an artefact each.', flip('red', 'civilise')),
      refuse('Rome has only an Artist: that is the wrong leader for a blue artefact.', playArtefact('red', 'pavedRoads', 'red', 'rome'), /already has an artefact; another blue one needs a Scientist/),
      play('In Apulia is a Scientist, so Paved roads can go there. Red’s Scientist and Blue’s are in Range of it; Green’s, in Honshu, is not.', playArtefact('red', 'pavedRoads', 'red', 'apulia'), gainsGlory('red', 2), gainsGlory('blue', 1), gainsGlory('green', 0)),
    ],
  },
  {
    id: 'GEN-8a',
    title: 'Artefacts are lost with their area; a blue marker stays on the Progress track',
    covers: ['GEN-8', 'GEN-14'],
    start: () =>
      world({
        red: { areas: ['rome', 'apulia'], onMap: { apulia: ['summerPalace', 'pavedRoads'] } },
        blue: { areas: ['sicily'], units: { sicily: [['spear', 5]] } },
        markers: [['blue', 'manoeuvre']],
        edit: (g) => { g.blueMarkers.pavedRoads = 20 },
      }),
    script: [
      play('Blue manoeuvres.', flip('blue', 'manoeuvre')),
      play('Four of Blue’s units cross into Apulia, where Red has the Summer Palace and Paved roads.', march('blue', 'sicily', ['apulia'], { count: 4 })),
      play('Blue has finished moving: there is a battle.', endMovement('blue')),
      until('The battle is fought out.', battleOver, holds('blue', 'apulia'), hasNot('red', 'summerPalace'), hasNot('blue', 'summerPalace'), hasNot('red', 'pavedRoads'), hasNot('blue', 'pavedRoads'), blueMarker('pavedRoads', 20)),
    ],
  },
  {
    id: 'GEN-9a',
    title: 'The Great Pyramid is lost when its empire enters age 4',
    covers: ['GEN-9'],
    start: () => world({ red: { areas: ['rome', 'apulia'], level: 20, onMap: { rome: ['greatPyramid'], apulia: ['greatWall'] }, leaders: { rome: ['scientist'] } }, blue: { areas: ['greece'] }, markers: [['red', 'civilise']] }),
    script: [
      play('Red, on level 20 in age 3, has the Great Pyramid (ages 1 to 3) and the Great Wall (ages 2 to 4). It ends its turn, and Free progress takes it to level 21, still age 3.', flip('red', 'civilise')),
      until('The turn ends.', nextTurn, check('Red is on level 21', (s) => s.game.empires.red.level, 21), has('red', 'greatPyramid')),
      until('Another turn is played, and Red’s Scientist takes it out of the Dark age to level 22, in age 4.', (s) => s.game.turn === 5, check('Red is on level 22', (s) => s.game.empires.red.level, 22), hasNot('red', 'greatPyramid'), has('red', 'greatWall')),
    ],
  },
  {
    id: 'GEN-9b',
    title: 'Falling back an age loses a green artefact too',
    covers: ['GEN-9'],
    start: () => world({ red: { areas: ['rome', 'apulia'], level: 23, disordered: ['apulia'], onMap: { rome: ['greatUniversity'], apulia: ['greatWall'] } }, blue: { areas: ['greece'] }, markers: [['red', 'civilise']], hands: { red: ['revolution'] } }),
    script: [
      play('Red, on level 23 in age 4, civilises.', flip('red', 'civilise')),
      play('Revolution takes Red back to level 20, in age 3. The Great University is for ages 4 to 7, the Great Wall for ages 2 to 4.', playArtefact('red', 'revolution'), check('Red is on level 20', (s) => s.game.empires.red.level, 20), hasNot('red', 'greatUniversity'), has('red', 'greatWall')),
    ],
  },
  {
    id: 'GEN-10a',
    title: 'The only marker of a blue artefact is in play',
    covers: ['GEN-10'],
    start: () => world({ red: { areas: ['rome'], age: 4 }, blue: { areas: ['greece'], age: 4, onMap: { greece: ['renaissance'] } }, green: { areas: ['egypt'], has: ['concentratedOwnership'] }, markers: [['red', 'civilise']], hands: { red: ['renaissance', 'concentratedOwnership'] } }),
    script: [
      play('Red civilises, with Renaissance and Concentrated ownership in hand. Blue has the marker of the one, Green that of the other.', flip('red', 'civilise')),
      refuse('Red tries to play Renaissance.', playArtefact('red', 'renaissance', 'red', 'rome'), /The only Renaissance marker is in play, in Greece/),
      refuse('Red tries to play Concentrated ownership.', playArtefact('red', 'concentratedOwnership'), /The only Concentrated ownership marker is in play, on the Green/),
    ],
  },
  {
    id: 'GEN-11a',
    title: 'Where a blue marker goes on the Progress track',
    covers: ['GEN-11'],
    start: () => world({ red: { areas: ['rome'], level: 23 }, blue: { areas: ['greece'], level: 9 }, markers: [['red', 'civilise']], hands: { red: ['renaissance', 'pavedRoads'] } }),
    script: [
      play('Red civilises, on level 23, in age 4.', flip('red', 'civilise')),
      play('Red gets Renaissance: 7 less 4 is 3 spaces ahead.', playArtefact('red', 'renaissance', 'red', 'rome'), blueMarker('renaissance', 26)),
      play('Red gives Blue Paved roads. Blue is on level 9, in age 2: 5 spaces ahead.', playArtefact('red', 'pavedRoads', 'blue', 'greece'), blueMarker('pavedRoads', 14)),
    ],
  },
  {
    id: 'GEN-12a',
    title: 'At the blue marker an empire has the artefact without a marker of its own',
    covers: ['GEN-12'],
    start: () =>
      world({
        red: { areas: ['rome'], level: 38, cities: { rome: 3 } },
        blue: { areas: ['illyria'], level: 39, cities: { illyria: 3 } },
        markers: [['red', 'production'], ['blue', 'production']],
        edit: (g) => { g.blueMarkers.industrialRevolution = 39 },
      }),
    script: [
      play('Red, one level short of the marker of Industrial Revolution, produces: 3 for fertile Rome, 3 for its city, less 1 to maintain its unit.', flip('red', 'production'), gainsMoney('red', 5)),
      play('Red builds nothing.', endAction('red')),
      play('Blue, on the marker’s level, produces: 2 for the mountains of Illyria, and its city of 3 pays double; less 1 for its unit.', flip('blue', 'production'), gainsMoney('blue', 7)),
    ],
  },
  {
    id: 'GEN-13a',
    title: 'At the blue marker an empire has what the next artefact needs',
    covers: ['GEN-13'],
    start: () => world({ red: { areas: ['rome'], level: 30 }, blue: { areas: ['greece'], level: 29 }, markers: [['red', 'civilise']], hands: { red: ['printing'] }, edit: (g) => { g.blueMarkers.renaissance = 30 } }),
    script: [
      play('Red civilises, with Printing in hand. It needs Renaissance, whose marker is on level 30.', flip('red', 'civilise')),
      refuse('Blue is on level 29.', playArtefact('red', 'printing', 'blue', 'greece'), /needs Renaissance first/),
      play('Red is on level 30.', playArtefact('red', 'printing', 'red', 'rome'), has('red', 'printing')),
    ],
  },
  {
    id: 'GEN-15a',
    title: 'A blue artefact in a Dark age',
    covers: ['GEN-15'],
    start: () => world({ red: { areas: ['rome', 'apulia'], level: 21, leaders: { apulia: ['scientist'] } }, blue: { areas: ['greece'] }, markers: [['red', 'civilise']], hands: { red: ['pavedRoads', 'greatWall'] } }),
    script: [
      play('Red civilises in a Dark age, level 21. It has a Scientist in Apulia.', flip('red', 'civilise')),
      refuse('Paved roads can’t go to Rome, away from the Scientist.', playArtefact('red', 'pavedRoads', 'red', 'rome'), /In a Dark age a blue artefact needs a Scientist/),
      play('They can go to Apulia.', playArtefact('red', 'pavedRoads', 'red', 'apulia'), has('red', 'pavedRoads')),
      play('A green artefact, the Great Wall, may still go to Rome.', playArtefact('red', 'greatWall', 'red', 'rome'), has('red', 'greatWall')),
    ],
  },
  {
    id: 'GEN-16a',
    title: 'Blue markers in a game that starts in age 6',
    covers: ['GEN-16'],
    start: () => world({ red: { areas: ['rome'] }, blue: { areas: ['greece'] }, markers: [['red', 'start']], hands: { red: [136] }, edit: emptyMap }),
    script: [
      play('Nobody has started an empire yet. Red’s player turns to Start empire.', by('red', { type: 'FLIP', markerId: 'm1' })),
      play('Their first empire is Argentina, whose earliest age is 6: the game begins there.', by('red', { type: 'START_EMPIRE', cardId: cardId(136), counterSet: 'red-dark' }), check('Paved roads (from age 2) are on level 15, the first of age 3', (s) => s.game.blueMarkers.pavedRoads, 15), check('Rutters (from age 3) are on level 22, the first of age 4', (s) => s.game.blueMarkers.rutters, 22), check('Renaissance and Printing (from age 4) are on level 29, the first of age 5', (s) => [s.game.blueMarkers.renaissance, s.game.blueMarkers.printing], [29, 29]), check('Railways and Universal suffrage (from age 5) are on level 36, the first of age 6', (s) => [s.game.blueMarkers.railways, s.game.blueMarkers.universalSuffrage], [36, 36]), check('Industrial Revolution (from age 6) and later artefacts have no marker yet', (s) => Object.keys(s.game.blueMarkers).length, 6)),
    ],
  },
  {
    id: 'GEN-17a',
    title: 'Several artefacts in one Civilise',
    covers: ['GEN-17'],
    start: () => world({ red: { areas: ['rome', 'apulia', 'sicily'], leaders: { rome: ['artist'] }, age: 4 }, blue: { areas: ['greece'] }, markers: [['red', 'civilise']], hands: { red: ['forum', 'renaissance', 'greatWall', 'justRule'] } }),
    script: [
      play('Red civilises, with four artefacts in hand.', flip('red', 'civilise')),
      play('The Forum, in Rome.', playArtefact('red', 'forum', 'red', 'rome')),
      play('Renaissance, in Apulia.', playArtefact('red', 'renaissance', 'red', 'apulia')),
      play('The Great Wall, in Sicily.', playArtefact('red', 'greatWall', 'red', 'sicily')),
      play('Just rule, on the card.', playArtefact('red', 'justRule'), has('red', 'forum'), has('red', 'renaissance'), has('red', 'greatWall'), has('red', 'justRule')),
    ],
  },
  {
    id: 'GEN-18a',
    title: 'A category that pays 3 pays 4 with its wonder',
    covers: ['GEN-18'],
    start: () => world({ red: { areas: ['rome', 'apulia'], card: 44, cities: { rome: 3 }, onMap: { rome: ['forbiddenCity'] } }, blue: { areas: ['greece'] }, markers: [['red', 'destiny']] }),
    script: [until('The turn is played to its Harvest. Red’s card pays 3 for the most cities, and Red has the Forbidden City.', nextTurn, harvested('red', 'cities', 4))],
  },
]
