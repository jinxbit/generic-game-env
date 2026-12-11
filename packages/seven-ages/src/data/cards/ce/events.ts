// Which effect each CE card's event runs under rules version 7 (see
// engine/cardEvents.ts for the effects and the own-moments-only scope), by
// printed card number. A card missing here is still played and discarded
// with its text shown, as before; DEFERRED_EVENTS says why each is waiting.

export const CE_EVENT_FAMILY: Record<number, string> = {
  // Money
  14: 'merchantFleet',
  21: 'inflation',
  57: 'mine10',
  89: 'rubesAhoy',
  93: 'mine15',
  94: 'mine5',
  117: 'mine10',
  123: 'mine5',
  144: 'topStocks',
  156: 'mine15',
  // Glory
  34: 'gloriousPity',
  96: 'sunNeverSets',
  151: 'alms',
  // Disasters (pick a card less the empire's leaders)
  8: 'earthquake',
  11: 'barracksRevolt',
  26: 'equineFever',
  59: 'urbanRiots',
  66: 'hurricane',
  80: 'volcano',
  101: 'tsunami',
  110: 'fire',
  // Artefacts and cities
  2: 'vitalHeir',
  68: 'chaos',
  73: 'chaos',
  91: 'landReforms',
  126: 'chaos',
  // The empire's own lands
  155: 'freikorps',
  157: 'heimat',
  // Destiny
  86: 'newAdministrator',
  // Production
  3: 'mercenaries',
  58: 'bumperHarvest',
  61: 'mechanica',
  83: 'militia',
  97: 'massMobilisation',
  107: 'brilliantFinancier',
  122: 'colonialTaxes',
  145: 'patrieEnDanger',
  147: 'efficientMines',
  // Start empire
  24: 'timeRipple',
  95: 'brilliantBirth',
  153: 'prodigy',
}

/**
 * Rules version 9 (`GameData.moreCardEvents`): the own-moment events that
 * needed new engine work (engine/cardEventsMore.ts). Under 7 and 8 they stay
 * text only, so they are kept apart from the table above.
 */
export const CE_EVENT_FAMILY_V9: Record<number, string> = {
  1: 'newDynasty',
  4: 'officialEnquiry',
  6: 'exoticArtefact',
  16: 'newWorld',
  23: 'nearEnough',
  27: 'tribute',
  53: 'maestro',
  63: 'flood',
  74: 'currencyCrisis',
  92: 'vizier',
  102: 'plague',
  103: 'defector',
  108: 'godsFavourite',
  112: 'anschluss',
  133: 'hiddenTreasure',
  143: 'vizier',
  146: 'reformArmy',
  148: 'cabinetReshuffle',
  154: 'union',
  159: 'kingIsDead',
}

/**
 * Rules version 12 (hotseat rooms, GameData.moreReactions): events played
 * by the players involved at another player's moments (engine/windows.ts),
 * effects in engine/cardEventsReact.ts. Kept apart, like the version 9 table.
 */
export const CE_EVENT_FAMILY_V12: Record<number, string> = {
  12: 'gloryHumbug',
  25: 'somethingsFishy',
  29: 'gloriousGlory',
  32: 'gloirePourMoi',
  33: 'gloryPlus',
  31: 'cataphracts',
  51: 'eureka',
  52: 'amphibiousTraining',
  55: 'sappers',
  56: 'wrongHill',
  60: 'totalerKrieg',
  62: 'treachery',
  82: 'darkeningTheSun',
  88: 'crossingTheT',
  106: 'trainedBands',
  111: 'backbone',
  114: 'secondWind',
  115: 'stoutWalls',
  128: 'secretValley',
  163: 'sauveQuiPeut',
  54: 'ripVanWinkle',
  100: 'drought',
  105: 'gloryHalved',
  127: 'bargainGlory',
  134: 'gloryWilt',
  135: 'rideToGlory',
  136: 'gloryNow',
  139: 'enlightenment',
  142: 'fundamentalism',
  158: 'fruitsDeMer',
  20: 'reservesForward',
  48: 'rout',
  64: 'outflank',
  67: 'austerlitz',
  69: 'deserter',
  81: 'spy',
  90: 'reinforcements',
  118: 'treason',
  150: 'kamikaze',
  160: 'scorchedEarth',
  40: 'breakthrough',
  70: 'blitzkrieg',
  75: 'shortcut',
  76: 'forcedMarch',
  109: 'massMigration',
  113: 'godWillProtect',
  120: 'lost',
  129: 'stolenMarch',
  130: 'veniVidiVici',
  149: 'guerillas',
  165: 'shipsInTheNight',
  10: 'cyberthief',
  17: 'blindAlley',
  36: 'grifter',
  42: 'rareCommodity',
  85: 'jointVenture',
  98: 'crackTrader',
  119: 'sweetDeal',
  125: 'multilateralism',
  132: 'gazumped',
  5: 'blessTheMeek',
  30: 'vibrantDynasty',
  39: 'sleptIn',
  49: 'sideKick',
  71: 'timeWrinkle',
  99: 'oyMyGo',
  121: 'partnerInCrime',
  131: 'bribedMinister',
  72: 'corruptAdministration',
  37: 'shootingStar',
  13: 'rareConjunction',
  50: 'vitesse',
  46: 'conservator',
  9: 'accidentProne',
  19: 'openWindow',
  116: 'thisKnife',
  22: 'counterspy',
  45: 'uprising4',
  65: 'uprising3',
  124: 'lateralThought',
  7: 'kismet',
  78: 'phoenix',
  161: 'goldenAge',
  164: 'eavesdropper',
  140: 'loyalSatrap',
  141: 'friendlyNatives',
}

/** Rules version 13 (hotseat, GameData.deepReactions): the deep reaction cards, effects in engine/cardEventsReact.ts (RULES.md AMBIG-23). */
export const CE_EVENT_FAMILY_V13: Record<number, string> = {
  104: 'infiltration',
  28: 'blowback',
  138: 'intervention',
  43: 'nineLives',
  87: 'miracleCure',
  79: 'secretMobilisation',
  77: 'laBelleAlliance',
}

/** Why the other events still have no effect (todo.md "Card events still to do"). */
export const DEFERRED_EVENTS: Record<string, number[]> = {
  /** Timed for another player's action, a shared moment or a reaction — the user chose own moments only for now (2026-12-06). */
  'not at an own moment': [5, 10, 12, 13, 15, 17, 18, 20, 28, 29, 30, 31, 32, 33, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 46, 47, 48, 49, 50, 51, 52, 54, 55, 56, 60, 62, 64, 67, 69, 70, 71, 72, 75, 76, 77, 78, 79, 81, 82, 84, 85, 87, 88, 90, 98, 99, 104, 105, 106, 109, 111, 113, 114, 115, 118, 119, 120, 121, 125, 127, 128, 129, 130, 131, 132, 134, 135, 136, 137, 138, 139, 140, 141, 142, 149, 150, 152, 160, 161, 162, 163, 164, 165],
  /** Hurts only the target, so never worth playing on your own empire at your own moment. */
  'only harms its target, needs another player’s moment': [25, 100, 158],
  /** Needs a secret back-and-forth with another player (assassination picks, Uprising draws, card stealing, card-by-card draws). */
  'needs a secret exchange with another player': [7, 9, 19, 22, 45, 65, 116, 124],
}
