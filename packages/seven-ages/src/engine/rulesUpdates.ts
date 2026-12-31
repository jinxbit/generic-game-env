// Newer rules for a game under way (GameDefinition.rulesUpdates; Lior,
// 23 Dec 2026: rules that change in the middle of the game "without breaking
// replay or history").
//
// Which rules apply is kept as flags on the game (GameData.tighterAsks, …),
// set at genesis from the room's version. A running game that moves to newer
// rules gets the flags of the versions in between at once, also in the middle
// of an action or a battle (Lior, 23 Dec 2026: "rules update whenever
// room/site admin updates them - immediately"). What is half done then goes on
// under the new rules, and the switch keeps it playable:
// - kingdom units in the battle being fought are not among those that leave
//   the map (trimKingdoms);
// - a card already played, waiting for the others' answers, still works as it
//   was played (CeEventPlay.answered), and so does an artefact, whatever its
//   counters now (playArtefact's 'stands');
// - a Heresy vote waiting on a card of 0 passes (passZeroHeresy).
// A card window that is open stays open; cards that now have another moment
// can only be passed on in it.
//
// A new rules version adds its line to LATER_RULES. rulesUpdates.test.ts fails
// without it: a game moved to the newest rules must end up with the rules a
// new room starts with. This replaces the `…FromTurn` options (../types.ts),
// which stay for the games that have them.

import { settleCoasts } from './coasts.ts'
import { namedLeaderTypes, TYPED_LATER } from '../data/leaders.ts'
import type { Ctx } from './context.ts'
import { endWorldWar } from './query.ts'
import { withLateBorders } from './map.ts'
import { passZeroHeresy } from './turn.ts'
import { discardSpentArtefacts, trimKingdoms } from './upkeep.ts'

/** Games of older versions stay on them: their rules differ in more than the flags below. */
export const UPDATES_FROM = 14

const LATER_RULES: { version: number; note: string; takeOn: (ctx: Ctx) => void }[] = [
  { version: 15, note: 'Battle cards are asked for only when they could matter (Rout as a side retreats).', takeOn: ({ g }) => void (g.tighterAsks = true) },
  { version: 16, note: 'Friendly Natives and Loyal Satrap are played once the empire to start is chosen.', takeOn: ({ g }) => void (g.chosenStart = true) },
  { version: 17, note: 'A discarded empire’s temples stay on the map, and a temple passes to whoever takes its area.', takeOn: ({ g }) => void (g.templesStay = true) },
  { version: 18, note: 'Shooting Star is played once the empire to start is chosen.', takeOn: ({ g }) => void (g.starAfterChoice = true) },
  { version: 19, note: 'The Black Sea borders the Eastern Mediterranean.', takeOn: ({ g }) => void (g.map = withLateBorders(g.map, 19, 19)) },
  {
    version: 20,
    note: 'Kingdom units are limited to the counters in the box; any over that leave the map.',
    takeOn: (ctx) => {
      if (ctx.g.kingdomPool) return
      ctx.g.kingdomPool = true
      trimKingdoms(ctx)
    },
  },
  { version: 21, note: 'A discarded empire’s forts leave the map, also where a kingdom remains.', takeOn: ({ g }) => void (g.discardForts = true) },
  { version: 22, note: 'Crack Trader is played once the trade partner is chosen.', takeOn: ({ g }) => void (g.crackTraderAtTrade = true) },
  { version: 23, note: 'A side’s last unit commits itself when there is nothing else to choose.', takeOn: ({ g }) => void (g.loneCommit = true) },
  { version: 24, note: 'Nothing is left over when a nuke ends a battle, a Great Temple is lost or a player concedes.', takeOn: ({ g }) => void (g.tidyEnds = true) },
  { version: 25, note: 'Totaler Krieg, Kamikaze and Treason! count in full in a quick conflict, and Infiltration offers only what can be played.', takeOn: ({ g }) => void (g.exactCards = true) },
  { version: 26, note: 'The Pillars of Hercules border the Western Mediterranean.', takeOn: ({ g }) => void (g.map = withLateBorders(g.map, 26, 26)) },
  { version: 27, note: 'When only infantry and missiles fight only cavalry and aircraft, the front value they add for conflict disorder is halved too.', takeOn: ({ g }) => void (g.halvedDisorder = true) },
  { version: 28, note: 'Your own trade cards are played on the screen where you choose the trade partner, with no question before it.', takeOn: ({ g }) => void (g.tradeCardsAtPartner = true) },
  { version: 29, note: 'General AI and Internet end the game when played, and Social Media keeps the Internet from being played.', takeOn: ({ g }) => void (g.lastArtefacts = true) },
  {
    version: 30,
    note: 'A Heresy vote on a card of 0 passes at once: nobody loses a level and nobody is asked.',
    takeOn: (ctx) => {
      ctx.g.zeroHeresyPasses = true
      passZeroHeresy(ctx)
    },
  },
  { version: 31, note: 'With Deus Vult!, an undisordered holy site of an empire’s religion pays its 1 glory without a temple too.', takeOn: ({ g }) => void (g.sitesWithoutTemple = true) },
  { version: 32, note: 'You play your own cards while planning a Production, Manoeuvre or Destiny, with no question before it.', takeOn: ({ g }) => void (g.cardsInPlan = true) },
  { version: 33, note: 'There is one counter of each blue artefact: it can’t be played while it is on the map. Governments and religions never run out.', takeOn: ({ g }) => void (g.boxCounters = true) },
  { version: 34, note: 'Green artefacts are limited to the counters in the box: one Forum, two Peace treaties at a time, one Great Temple for each religion, one Great Canal for each canal.', takeOn: ({ g }) => void (g.greenCounters = true) },
  { version: 35, note: 'There is one counter of each red artefact: it can’t be played while it is on an empire’s card.', takeOn: ({ g }) => void (g.oneRedCounter = true) },
  {
    version: 36,
    note: 'A Peace treaty’s marker leaves the map when the treaty ends, and a Great Temple when fewer than two empires share its religion.',
    // Those left over from before go at once.
    takeOn: (ctx) => {
      ctx.g.spentArtefacts = true
      discardSpentArtefacts(ctx)
    },
  },
  {
    version: 37,
    note: 'A Peace treaty is signed with another player’s empire within Range, and puts a marker in both empires; each counts as an artefact. Pink has a 6th Spear/Rifle counter and light Brown a 3rd Light horse/Tank.',
    // A treaty in force gets its second marker, without the glory of playing one.
    takeOn: (ctx) => {
      ctx.g.printedTreaty = true
      ctx.g.manifestUnits = true
      for (const t of ctx.g.peaceTreaties) ctx.g.areas[t.areaB].artefacts.push({ id: 'peaceTreaty', empireId: t.b })
      discardSpentArtefacts(ctx)
    },
  },
  { version: 38, note: 'The Tasman Sea borders the Great Australian Bight, Murray, Tasmania and New Zealand, and New Zealand borders the Pacific Islands.', takeOn: ({ g }) => void (g.map = withLateBorders(g.map, 38, 38)) },
  { version: 39, note: 'Each Artist adds 1 to its empire’s artefacts glory, also when its card has no artefacts icon, instead of counting as an artefact.', takeOn: ({ g }) => void (g.artistCategory = true) },
  { version: 40, note: 'Before a Manoeuvre, nobody else is asked for a card that only helps the empire moving, such as Shortcut or Conservator: its own player plays it while planning.', takeOn: ({ g }) => void (g.moverCardsInPlan = true) },
  { version: 41, note: 'Ships can’t cross the land at the Suez or Panama canal from sea to sea until a Great Canal opens it.', takeOn: ({ g }) => void (g.shipsKeepCoast = true) },
  { version: 42, note: 'That also holds for ships that were already there: they stay on the side they came from.', takeOn: settleCoasts },
  { version: 43, note: 'The Cape Basin borders the West African Coast, Tristan de Cunha and Namibia; The Cape no longer borders the West African Coast or Tristan de Cunha.', takeOn: ({ g }) => void (g.map = withLateBorders(g.map, 43, 43)) },
  { version: 44, note: 'An empire that gains Christianity has its capital disordered: by its card, by adopting it or by a Religious leader starting it.', takeOn: ({ g }) => void (g.christianityUnrest = true) },
  { version: 45, note: 'In a new empire’s set-up battles the defender no longer gets a river or invasion bonus left over from the last Manoeuvre into that area.', takeOn: ({ g }) => void (g.noStartInvasion = true) },
  {
    version: 46,
    note: 'Artefacts do all that the rulebook prints: among others Just rule ends disorder, Revolution costs 3 levels, Irrigation waters its whole river, the owner of a Great Canal sets its price, any empire may halve its income for the climate, and the United Nations may censure. The wonders raise a glory category up to 4.',
    // Nothing an artefact does as it arrives is made up for; only what the old rules left behind is tidied.
    takeOn: (ctx) => {
      const g = ctx.g
      g.printedArtefacts = true
      g.irrigatedRivers = []
      g.canals = g.canals.filter((c) => g.areas[c.area]?.artefacts.some((mk) => mk.id === 'greatCanal'))
      if (g.unitedNations) endWorldWar(ctx, null)
      discardSpentArtefacts(ctx)
    },
  },
  { version: 47, note: 'The border between the Don Basin and the Caucasus is a river, the lower Don, and Mordovia borders the Caucasus by land.', takeOn: ({ g }) => void (g.map = withLateBorders(g.map, 47, 47)) },
  { version: 48, note: 'An empire that takes Confucian land and swaps a religion for Confucianism has the unrest of giving that religion up, unless its player plays that religion’s artefact card.', takeOn: ({ g }) => void (g.swapUnrest = true) },
  { version: 49, note: 'The Ural runs on as a river between Bashkir and Kalmyk and between Bashkir and Trans-Oxiana, and the Mekong between Tong King and Burma.', takeOn: ({ g }) => void (g.map = withLateBorders(g.map, 49, 49)) },
  { version: 50, note: 'Cis-Alpine borders Illyria by land, at the head of the Adriatic.', takeOn: ({ g }) => void (g.map = withLateBorders(g.map, 50, 50)) },
  { version: 51, note: 'The map’s last wrong borders follow the printed map: England and Wales border the Faeroes and Scotland not the Bay of Biscay; Norway borders the Baltic Sea and Sweden not the North Sea; and nine more, most of them at sea.', takeOn: ({ g }) => void (g.map = withLateBorders(g.map, 51, 51)) },
  { version: 52, note: 'When units cost half (World war, a Democracy that lost an area), the total is halved and rounded once, not each unit’s price.', takeOn: ({ g }) => void (g.halvedTotals = true) },
  { version: 53, note: 'An empire whose card has two religious glory categories has room for two religions. A Socialist empire pays its units with the 1 money each unit it leaves unpaid brings.', takeOn: ({ g }) => void (g.printedFaiths = true) },
  { version: 54, note: 'Battles follow the rulebook and the map’s charts in full: elephants count as cavalry, nukes and Star Wars as aircraft; crossing a river and an arrow gives the defender +2; Barbarians may destroy a city they take; and an empire without a capital that loses a battle and a leader loses its treasury.', takeOn: ({ g }) => void (g.printedCombat = true) },
  { version: 55, note: 'Event cards follow their text more closely. Administrators count as two leaders and Builders keep their cities. A card that names an event (Earthquake: “Cancel Gold Mine”) may cancel it from within Range of the empire acting, and everybody may answer an event played on the whole table, such as Enlightenment or Glory? Humbug!. Efficient Mines double a mine; Reserves Forward! brings back a side’s last units; Mercenaries work for an empire being started; the Golden Age builds, and Conservator keeps it; Bumper Harvest and Colonial Taxes leave the sea out; a Flood keeps to one river.', takeOn: ({ g }) => void (g.printedEvents = true) },
  {
    version: 56,
    note: 'Two leaders of one type in one area bring what one brings. A second temple goes where the empire has a Religious leader. An Explorer’s extra movement is for the units with him all the way. Alexander may build his city in an area next to him. The capitals of Teotihuacán and the Babylonians may be one step bigger than the age allows. Galleys of the Vikings, Polynesians and Tongans cross oceans without Rutters, and an empire’s free Manoeuvres after set-up each have their Strategist’s second move. The Romans’ elite marker also comes for land liberated in their free Manoeuvre, and the Free State draws again after a “no leader”. Lincoln is an Administrator and a Strategist, Whitlam a Builder, Zelensky an Administrator and a Tactician.',
    takeOn: ({ g }) => {
      g.printedSpecials = true
      for (const l of Object.values(g.leaders)) if (l.named && TYPED_LATER.includes(l.name)) l.types = namedLeaderTypes(l.name)
    },
  },
  { version: 57, note: 'Harvest glory follows the rulebook: sea and ocean areas count for a religion, every empire with a religion scores its holy sites, Elephants count as cavalry, and glory that was bought is doubled, halved or lost with the rest when a glory card is played.', takeOn: ({ g }) => void (g.printedGlory = true) },
  {
    version: 58,
    note: 'Units move as the rulebook has it: land units board only a ship they start the action beside; a leader goes with one unit all the way; ships can’t cross Finland, Karelia, Lapland, Quebec, the Caucasus or Georgia from sea to sea; Nukes and Star Wars pass everybody; and the crossings Denmark–Sweden, Formosa–Fukien, Labrador–Newfoundland and New England–Ontario are open.',
    takeOn: (ctx) => {
      ctx.g.printedMovement = true
      ctx.g.map = withLateBorders(ctx.g.map, 58, 58)
      settleCoasts(ctx)
    },
  },
  { version: 59, note: 'Removing disorder in a Manoeuvre never leaves an area to aircraft alone. With Deus Vult!, an empire that takes an area with a temple may destroy it, which disorders the area.', takeOn: ({ g }) => void (g.printedDisorder = true) },
  {
    version: 60,
    note: 'Production and trade follow the rulebook: five areas have the terrain printed on the map (the Low Countries, Cyprus and the Kurile Is forest, Cambodia fertile, Mindanao mountain); a gift in a trade may use the money the trade has just paid; Elephants count as cavalry and Nukes and Star Wars as aircraft in what they cost and who may build them; progressing in a trade with an empire that controls an elephant area brings an Elephant; Elephants stay gone once any empire has entered age 7; a Populist at sea doubles that sea’s income; and a capital lost as a neutral kingdom is no longer a capital.',
    takeOn: ({ g }) => {
      g.map = withLateBorders(g.map, 60, 60)
      g.printedProduction = true
    },
  },
  { version: 61, note: 'Empires start as their cards print it: the Egyptians, Ottomans and Australians with the set-up number of the age; “or Goths” as a choice to start level with them; one area where the card says “or”; the Byzantines, French, Germans, Abbasid, Ostrogoths and Soviet Union also in the areas of the empires they grow out of, and the Byzantines and Soviets with some of their money. Forts can be bought after the battles of a set-up. A discarded empire’s card goes to the discard pile.', takeOn: ({ g }) => void (g.printedStarts = true) },
  { version: 62, note: 'Gazumped!, Grifter, Multilateralism, Joint Venture and Rare Commodity are played once the trade partner is chosen, before the cards are revealed: the two sides find them on the screen where they choose their trade card. Each counts for that one trade.', takeOn: ({ g }) => void (g.tradeCardsOnTrade = true) },
  { version: 63, note: 'Guerillas costs its target a unit in every area it gains, also in empty land and land won from a neutral kingdom, not only in areas taken from another empire.', takeOn: ({ g }) => void (g.guerillasEverywhere = true) },
  { version: 64, note: 'With Total history, the two age 1 empires dealt to each player can always begin a game: the Pirate State, Free State and Successor State, which need others on the map, are no longer among them. Only the deal of a new game changes.', takeOn: ({ g }) => void (g.unconditionalGold = true) },
  { version: 65, note: 'Infiltration can play a Vizier on an empire’s card: it takes the card on top of the discard pile.', takeOn: ({ g }) => void (g.infiltratedVizier = true) },
  { version: 66, note: 'A player whose own three sets of counters are all in use commits to the next colour they take: their next empires get its other two shades before any other colour. The others leave that colour alone while another is free.', takeOn: ({ g }) => void (g.secondColour = true) },
  { version: 67, note: 'With Total history, each opening hand holds two age 1 empires and no more: the other cards are drawn from the later ages. Only the deal of a new game changes.', takeOn: ({ g }) => void (g.twoAge1Cards = true) },
  { version: 68, note: 'A city grows only once in a Civilise, also when a Builder improves it first and the empire urbanises after.', takeOn: ({ g }) => void (g.oneCityStep = true) },
]

export const RULES_NOTES: Record<number, string> = Object.fromEntries(LATER_RULES.map((r) => [r.version, r.note]))

/** The rules of every version after `from` up to `to` begin to count. */
export function takeOnRules(ctx: Ctx, from: number, to: number): void {
  for (const r of LATER_RULES) if (r.version > from && r.version <= to) r.takeOn(ctx)
}
