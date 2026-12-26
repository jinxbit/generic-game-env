// Events on leaders, armies, governments and the cards themselves, in Civilise.

import { by, check, disordered, endAction, gainsGlory, gainsMoney, has, hasNot, lucky, nextTurn, play, playArtefact, refuse, until, type EffectCase } from '../kit.ts'
import { armyIs, civilising, event, handOf, inHand, leaderAt, leadersAre } from './parts.ts'

const red = { areas: ['rome'] }
const blue = { areas: ['greece'] }
const drop = (leaderId: string) => by('red', { type: 'REMOVE_LEADER', leaderId })
const draw = by('red', { type: 'DRAW_LEADER' })
const keep = (area = 'rome') => by('red', { type: 'KEEP_LEADER', keep: true, area })

export const cases: EffectCase[] = [
  // ------------------------------------------------------------ Defector!
  civilising({
    id: 'E103-1a',
    title: 'Defector!: a leader comes over',
    covers: ['E103-1', 'E103-4'],
    world: { red: { areas: ['rome', 'apulia'] }, blue: { areas: ['epirus', 'greece'], leaders: { greece: ['tactician'] } }, green: { areas: ['honshu'], leaders: { honshu: ['artist'] } }, deck: [2] },
    hand: ['Defector!'],
    script: [
      refuse('Green’s Artist in Honshu is out of Range.', event('red', 'Defector!', 'honshu'), /in Range/),
      play('Red picks a 2, more than the 1 ability of Blue’s Tactician in Greece. It comes to Apulia, Red’s nearest land.', event('red', 'Defector!', 'greece'), leadersAre('blue'), leaderAt('red', 'Tactician', 'apulia')),
    ],
  }),
  civilising({
    id: 'E103-2a',
    title: 'Defector!: as many as the abilities isn’t enough',
    covers: ['E103-2'],
    world: { red, blue: { areas: ['greece'], leaders: { greece: ['tactician'] } }, deck: [1] },
    hand: ['Defector!'],
    script: [play('Red picks a 1 against 1 ability: the Tactician stays loyal.', event('red', 'Defector!', 'greece'), leadersAre('blue', 'Tactician'), leadersAre('red'))],
  }),
  civilising({
    id: 'E103-3a',
    title: 'Defector!: there must be room for another leader',
    covers: ['E103-3'],
    world: { red: { ...red, leaders: { rome: ['artist', 'builder'] } }, blue: { areas: ['greece'], leaders: { greece: ['tactician'] } }, deck: [6] },
    hand: ['Defector!'],
    script: [refuse('Red has 2 leaders already, all its leader number allows.', event('red', 'Defector!', 'greece'), /already have as many leaders/)],
  }),

  // ------------------------------------------------------------ Cabinet Reshuffle
  civilising({
    id: 'E148-1a',
    title: 'Cabinet Reshuffle: everybody out, three new ones in',
    covers: ['E148-1', 'E148-2'],
    world: { red: { ...red, leaders: { rome: ['artist', 'builder'] } }, blue },
    hand: ['Cabinet Reshuffle'],
    script: [
      play('Red reshuffles its cabinet.', event('red', 'Cabinet Reshuffle', 'red')),
      play('Its Artist goes,', drop('red-rome-artist-0')),
      play('and its Builder.', drop('red-rome-builder-1'), leadersAre('red')),
      lucky(1, play('It draws a leader', draw, check('It is a leader, not “no leader”', (s) => s.game.step.kind === 'civilise' && !s.game.step.drawnLeader?.startsWith('no')))),
      play('and keeps it,', keep()),
      lucky(1, play('draws a second', draw, check('It is a leader, not “no leader”', (s) => s.game.step.kind === 'civilise' && !s.game.step.drawnLeader?.startsWith('no')))),
      play('and keeps it,', keep()),
      lucky(1, play('and a third: its leader number, 2, is 3 this action.', draw, check('It is a leader, not “no leader”', (s) => s.game.step.kind === 'civilise' && !s.game.step.drawnLeader?.startsWith('no')))),
      play('It keeps that one too.', keep(), check('Red has 3 leaders', (s) => Object.values(s.game.leaders).filter((l) => l.empireId === 'red').length, 3)),
      refuse('A fourth would be too many.', draw, /may promote 3|already have as many/),
    ],
  }),
  civilising({
    id: 'E148-3a',
    title: 'Without a Cabinet Reshuffle: one out, one in',
    covers: ['E148-3'],
    world: { red: { ...red, leaders: { rome: ['artist', 'builder'] } }, blue },
    hand: ['Cabinet Reshuffle'],
    script: [
      play('Red keeps the card in hand. Its Artist goes.', drop('red-rome-artist-0')),
      refuse('Its Builder can’t go too.', drop('red-rome-builder-1'), /Only one leader may be removed/),
      lucky(1, play('It draws a leader', draw, check('It is a leader, not “no leader”', (s) => s.game.step.kind === 'civilise' && !s.game.step.drawnLeader?.startsWith('no')))),
      play('and keeps it.', keep()),
      refuse('It can’t draw for another.', draw, /Only one leader may be promoted/),
    ],
  }),

  // ------------------------------------------------------------ Official Enquiry
  civilising({
    id: 'E4-1a',
    title: 'Official Enquiry: one leader goes, two may come',
    covers: ['E4-1'],
    world: { red: { ...red, has: ['democracy'], leaders: { rome: ['artist', 'builder'] } }, blue },
    hand: ['Official Enquiry'],
    script: [
      refuse('The enquiry has to name a leader.', event('red', 'Official Enquiry', 'red'), /choose|must/i),
      play('Red’s Builder has to go.', event('red', 'Official Enquiry', 'red', 'red-rome-builder-1'), leadersAre('red', 'Artist')),
      lucky(1, play('It draws a leader', draw, check('It is a leader, not “no leader”', (s) => s.game.step.kind === 'civilise' && !s.game.step.drawnLeader?.startsWith('no')))),
      play('and keeps it,', keep()),
      lucky(1, play('then draws another: 2 promotions in one Civilise.', draw, check('It is a leader, not “no leader”', (s) => s.game.step.kind === 'civilise' && !s.game.step.drawnLeader?.startsWith('no')))),
      play('It keeps that too, up to its leader number of 3 with Democracy.', keep(), check('Red has 3 leaders', (s) => Object.values(s.game.leaders).filter((l) => l.empireId === 'red').length, 3)),
    ],
  }),
  civilising({
    id: 'E4-2a',
    title: 'Official Enquiry: nobody to remove, or no government',
    covers: ['E4-2'],
    world: { red: { ...red, has: ['autocracy'] }, blue },
    hand: ['Official Enquiry'],
    script: [
      play('Red has no leaders: it removes none.', event('red', 'Official Enquiry', 'red')),
      lucky(1, play('It draws a leader', draw, check('It is a leader, not “no leader”', (s) => s.game.step.kind === 'civilise' && !s.game.step.drawnLeader?.startsWith('no')))),
      play('and keeps it,', keep()),
      lucky(1, play('and a second one.', draw, check('It is a leader, not “no leader”', (s) => s.game.step.kind === 'civilise' && !s.game.step.drawnLeader?.startsWith('no')))),
      play('It keeps that too.', keep(), check('Red has 2 leaders', (s) => Object.values(s.game.leaders).filter((l) => l.empireId === 'red').length, 2)),
    ],
  }),
  civilising({
    id: 'E4-3a',
    title: 'Official Enquiry: only under a government',
    covers: ['E4-3'],
    world: { red: { ...red, leaders: { rome: ['artist'] } }, blue },
    hand: ['Official Enquiry'],
    script: [refuse('Red has no government.', event('red', 'Official Enquiry', 'red', 'red-rome-artist-0'), /no government/)],
  }),

  // ------------------------------------------------------------ Maestro
  civilising({
    id: 'E53-1a',
    title: 'Maestro: the leader you want',
    covers: ['E53-1'],
    world: { red, blue },
    hand: ['Maestro'],
    script: [
      play('Red wants a Strategist, and takes one from the cup.', event('red', 'Maestro', 'red', 'cup:st-1')),
      play('It comes to Rome.', keep(), leaderAt('red', 'Strategist', 'rome')),
      refuse('That was its promotion of this Civilise.', draw, /Only one leader may be promoted/),
    ],
  }),
  civilising({
    id: 'E53-2a',
    title: 'Maestro: a named leader one age early',
    covers: ['E53-2'],
    world: { red: { ...red, card: 43 }, blue },
    hand: ['Maestro'],
    script: [
      refuse('Red, the Venetians, is in age 3: Galileo is a leader of age 4.', by('red', { type: 'PROMOTE_NAMED', name: 'Galileo', area: 'rome' }), /isn’t a leader of/),
      play('With Maestro he comes one age early.', event('red', 'Maestro', 'red', 'named:Galileo')),
      play('He is placed in Rome.', keep(), leaderAt('red', 'Galileo', 'rome')),
    ],
  }),
  civilising({
    id: 'E53-3a',
    title: 'Maestro: a named leader one age late',
    covers: ['E53-3'],
    world: { red: { ...red, card: 43, age: 4 }, blue },
    hand: ['Maestro'],
    script: [
      refuse('Red, the Venetians, is in age 4: Polo’s age, the third, is over.', by('red', { type: 'PROMOTE_NAMED', name: 'Polo', area: 'rome' }), /isn’t a leader of/),
      play('With Maestro he comes one age late.', event('red', 'Maestro', 'red', 'named:Polo')),
      play('He is placed in Rome.', keep(), leaderAt('red', 'Polo', 'rome')),
    ],
  }),
  civilising({
    id: 'E53-2b',
    title: 'Maestro: not two ages off, and not without room',
    covers: ['E53-2', 'E53-3'],
    world: { red: { ...red, card: 43, age: 5 }, blue },
    hand: ['Maestro'],
    script: [refuse('Red, the Venetians, is in age 5: Polo belongs to age 3.', event('red', 'Maestro', 'red', 'named:Polo'), /choose/)],
  }),
  civilising({
    id: 'E53-4a',
    title: 'Maestro: only if it may promote',
    covers: ['E53-4'],
    world: { red: { ...red, leaders: { rome: ['artist', 'builder'] } }, blue },
    hand: ['Maestro'],
    script: [refuse('Red has its 2 leaders already.', event('red', 'Maestro', 'red', 'cup:st-1'), /choose/)],
  }),

  // ------------------------------------------------------------ Reform the Army
  civilising({
    id: 'E146-1a',
    title: 'Reform the Army: five units, no more',
    covers: ['E146-1', 'E146-2', 'E146-3'],
    world: { red: { areas: ['rome'], level: 17, units: { rome: [['spear', 6]], centralMediterranean: [['galley', 1]] } }, blue },
    hand: ['Reform the Army'],
    script: [
      play('Red reforms its army.', event('red', 'Reform the Army', 'red')),
      refuse('Its Galley at sea can’t become a Sword.', by('red', { type: 'REFORM', unitIds: ['red-centralMediterranean-galley-1'], toType: 'sword' }), /Central Mediterranean/),
      play('Three Spears in Rome become Swords,', by('red', { type: 'REFORM', unitIds: [1, 2, 3].map((n) => `red-rome-spear-${n}`), toType: 'sword' }), gainsMoney('red', 0)),
      refuse('Three more would make six.', by('red', { type: 'REFORM', unitIds: [4, 5, 6].map((n) => `red-rome-spear-${n}`), toType: 'knight' }), /at most 5/),
      play('and two become Knights, all for nothing.', by('red', { type: 'REFORM', unitIds: [4, 5].map((n) => `red-rome-spear-${n}`), toType: 'knight' }), armyIs('red', 'rome', { sword: 3, knight: 2, spear: 1 }, '3 Swords, 2 Knights and a Spear stand in Rome'), gainsMoney('red', 0)),
    ],
  }),

  // ------------------------------------------------------------ The king is dead…
  civilising({
    id: 'E159-1a',
    title: 'The king is dead: a quiet change',
    covers: ['E159-1', 'E159-2', 'E159-5'],
    world: { red: { areas: ['rome', 'sicily'], cities: { sicily: 1 }, has: ['autocracy', 'hinduism'] }, blue },
    hand: ['The king is dead...', 'democracy'],
    script: [
      play('Red sets Autocracy and Hinduism aside. Rome and Sicily have a city and no leader, and stay calm.', event('red', 'The king is dead...', 'red', 'autocracy|hinduism'), hasNot('red', 'autocracy'), hasNot('red', 'hinduism'), disordered()),
      play('Then it plays Democracy, now that it has no government.', playArtefact('red', 'democracy'), has('red', 'democracy')),
    ],
  }),
  civilising({
    id: 'E159-3a',
    title: 'Without the card: discarding a government brings disorder',
    covers: ['E159-3'],
    world: { red: { areas: ['rome', 'sicily'], cities: { sicily: 1 }, has: ['autocracy'] }, blue },
    hand: ['The king is dead...'],
    script: [play('Red keeps the card in hand and discards Autocracy: Rome and Sicily, with a city and no leader, are disordered.', by('red', { type: 'DISCARD_FAITH', artefact: 'autocracy' }), hasNot('red', 'autocracy'), disordered('rome', 'sicily'))],
  }),
  civilising({
    id: 'E159-4a',
    title: 'The king is dead: one more temple up and one more down, with option 12',
    covers: ['E159-4'],
    world: { red: { areas: ['rome', 'sicily', 'apulia', 'cisalpine'], cities: { sicily: 1, apulia: 1, cisalpine: 1 }, has: ['hinduism'], temples: { apulia: 'islam', cisalpine: 'islam' } }, blue, options: { deusVult: true } },
    hand: ['The king is dead...'],
    script: [
      play('Red discards nothing, for the temples only.', event('red', 'The king is dead...', 'red', 'none'), has('red', 'hinduism')),
      play('It builds a temple in Rome,', by('red', { type: 'BUILD_TEMPLE', area: 'rome', religion: 'hinduism' })),
      play('and a second in Sicily,', by('red', { type: 'BUILD_TEMPLE', area: 'sicily', religion: 'hinduism' }), check('Rome and Sicily have a Hindu temple', (s) => ['rome', 'sicily'].map((a) => s.game.areas[a].temple?.religion), ['hinduism', 'hinduism'])),
      play('tears down the one in Apulia,', by('red', { type: 'DESTROY_TEMPLE', area: 'apulia' })),
      play('and a second in Cisalpine.', by('red', { type: 'DESTROY_TEMPLE', area: 'cisalpine' }), check('Apulia and Cisalpine have none', (s) => ['apulia', 'cisalpine'].map((a) => s.game.areas[a].temple ?? null), [null, null])),
    ],
  }),

  // ------------------------------------------------------------ Hidden Treasure
  civilising({
    id: 'E133-1a',
    title: 'Hidden Treasure: another empire’s artefact',
    covers: ['E133-1', 'E133-2'],
    world: { red, blue: { ...blue, card: 38 } },
    hand: ['Hidden Treasure'],
    script: [
      play('Blue’s card, the Manchu, has the Summer Palace. Red may play it.', event('red', 'Hidden Treasure', 'blue')),
      play('It builds the palace in Rome, for 1 glory. Blue is still in play with its card.', playArtefact('red', 38, 'red', 'rome'), has('red', 'summerPalace'), gainsGlory('red', 1), check('Blue is still there', (s) => s.game.empires.blue.cardId, 1038), check('Its card isn’t on the discard pile', (s) => s.game.discard.includes(1038), false)),
    ],
  }),
  civilising({
    id: 'E133-3a',
    title: 'Hidden Treasure: every marker in use',
    covers: ['E133-3'],
    world: { red, blue: { ...blue, card: 38 }, green: { areas: ['honshu'], onMap: { honshu: ['summerPalace'] } } },
    hand: ['Hidden Treasure'],
    script: [refuse('The only Summer Palace stands in Green’s Honshu.', event('red', 'Hidden Treasure', 'blue'), /in play/)],
  }),

  // ------------------------------------------------------------ Exotic Artefact
  civilising({
    id: 'E6-1a',
    title: 'Exotic Artefact: one age early',
    covers: ['E6-1'],
    world: { red: { ...red, age: 2 }, blue },
    hand: ['Exotic Artefact', 'forbiddenCity'],
    script: [
      refuse('The Forbidden City belongs to ages 3 to 7, and Red is in age 2.', playArtefact('red', 'forbiddenCity', 'red', 'rome'), /age/),
      play('Red plays Exotic Artefact.', event('red', 'Exotic Artefact')),
      play('Now it can build it in Rome.', playArtefact('red', 'forbiddenCity', 'red', 'rome'), has('red', 'forbiddenCity')),
    ],
  }),
  civilising({
    id: 'E6-2a',
    title: 'Exotic Artefact: one age late, until the age is over',
    covers: ['E6-2', 'E6-4'],
    world: { red: { ...red, level: 21, leaders: { rome: ['scientist'] } }, blue: { ...blue, level: 28 }, green: { areas: ['honshu'], level: 28 } },
    later: [['blue', 'discard']],
    hand: ['Exotic Artefact', 'oracle'],
    script: [
      refuse('The Oracle belongs to ages 1 and 2, and Red is in age 3.', playArtefact('red', 'oracle', 'red', 'rome'), /age/),
      play('Red plays Exotic Artefact.', event('red', 'Exotic Artefact')),
      play('Now it can have its Oracle in Rome.', playArtefact('red', 'oracle', 'red', 'rome'), has('red', 'oracle')),
      play('Red ends its action.', endAction('red'), has('red', 'oracle')),
      until('Red’s Scientist takes it out of its Dark age in Free progress. That is age 4, and the Oracle falls silent.', nextTurn, hasNot('red', 'oracle'), check('Red is in age 4', (s) => Math.ceil(s.game.empires.red.level / 7), 4)),
    ],
  }),
  civilising({
    id: 'E6-3a',
    title: 'Exotic Artefact: not two ages off, and not for nothing',
    covers: ['E6-3', 'E6-5'],
    world: { red: { ...red, age: 4 }, blue: { ...blue, age: 4 }, green: { areas: ['honshu'], age: 4 } },
    hand: ['Exotic Artefact', 'greatLibrary', 'oracle'],
    script: [
      play('Red, in age 4, plays Exotic Artefact for its Great Library of ages 2 and 3.', event('red', 'Exotic Artefact')),
      refuse('The Oracle, of ages 1 and 2, is two ages off.', playArtefact('red', 'oracle', 'red', 'rome'), /age/),
      play('The Great Library comes one age late.', playArtefact('red', 'greatLibrary', 'red', 'rome'), has('red', 'greatLibrary')),
    ],
  }),
  civilising({
    id: 'E6-5a',
    title: 'Exotic Artefact: nothing in hand for it',
    covers: ['E6-5'],
    world: { red: { ...red, age: 4 }, blue: { ...blue, age: 4 }, green: { areas: ['honshu'], age: 4 } },
    hand: ['Exotic Artefact', 'oracle'],
    script: [refuse('Every empire is in age 4, two ages after the Oracle’s last.', event('red', 'Exotic Artefact'), /no green artefact/)],
  }),

  // ------------------------------------------------------------ Lateral Thought
  ...([[5, 1], [4, 2], [3, 3]] as const).map(([drawn, kept], i) =>
    civilising({
      id: `E124-${i + 1}a`,
      title: `Lateral Thought: ${drawn} cards, keep ${kept}`,
      covers: [`E124-${i + 1}`, ...(kept === 1 ? ['E124-4'] : [])],
      world: { red, blue, deck: [1] },
      hand: ['Lateral Thought'],
      script: [
        play(`Red draws ${drawn}.`, event('red', 'Lateral Thought', undefined, String(drawn)), handOf('red', kept === drawn ? 3 : 0)),
        ...(kept === drawn
          ? []
          : [
              refuse(`It can’t keep ${kept + 1}.`, by('red', (s) => ({ type: 'KEEP_CARDS', cardIds: lateral(s).slice(0, kept + 1) })), /Keep/),
              kept === 1
                ? play('It keeps Bless the meek; the rest are discarded.', by('red', (s) => ({ type: 'KEEP_CARDS', cardIds: lateral(s).slice(0, 1) })), handOf('red', 1), check('5 cards are on the discard pile, with Lateral Thought', (s) => s.game.discard.length, 5))
                : play('It keeps 2; the other 2 are discarded.', by('red', (s) => ({ type: 'KEEP_CARDS', cardIds: lateral(s).slice(0, kept) })), handOf('red', kept), check('With Lateral Thought 3 cards are on the discard pile', (s) => s.game.discard.length, 3)),
            ]),
      ],
    }),
  ),

  // ------------------------------------------------------------ Counterspy
  civilising({
    id: 'E22-1a',
    title: 'Counterspy: a card taken from a rival',
    covers: ['E22-1', 'E22-2'],
    world: { red, blue, hands: { blue: ['Fire', 'colossus'] } },
    hand: ['Counterspy'],
    script: [
      refuse('Red can’t spy on itself.', event('red', 'Counterspy', 'p1'), /./),
      play('Red looks at Blue’s 2 cards and takes Fire.', event('red', 'Counterspy', 'p2', '1110'), inHand('red', 'Fire'), inHand('blue', 'Fire', false), handOf('blue', 1), handOf('red', 1)),
    ],
  }),
]
function lateral(s: { game: { step: unknown } }): number[] {
  return (s.game.step as { lateral?: { cards: number[] } }).lateral?.cards ?? []
}
