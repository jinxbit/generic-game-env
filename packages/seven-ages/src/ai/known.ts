// What self-play knows of the empires that a look at the board doesn't tell.
//
// Glory at a Harvest that each empire went on to earn over its next five, less
// what the computer player read off the board when it had just started: Israel
// & Judah looks like 1 a Harvest and earns 6. From its second turn on the board
// tells it by itself. Counted from the average empire,
// and drawn towards it where few were seen. From 664 training games (five
// players, three empires each at most, from age 1, eight turns; 27 Dec 2026),
// so only early empires are here: another counts as an average one.

/** By the empire's card. */
const MORE_THAN_IT_LOOKS: Readonly<Record<number, number>> = {
  1001: -0.02, // Pharaonic Egyptians
  1002: 2.25, // Sumerians
  1003: 0.14, // Harappans
  1004: -0.27, // Shang (Yin)
  1005: 0.05, // Hellenes
  1006: -0.61, // Assyrians
  1007: 1.16, // Aryans
  1008: -0.25, // Hittites
  1009: 0.22, // Phoenicians
  1012: -0.11, // Romans
  1014: -0.33, // Celts, Gauls
  1023: 0.26, // Saxons
  1052: -0.54, // Etruscans
  1057: -0.75, // Teotihuacán, Olmec
  1059: 0.21, // Cimmerians
  1062: -0.38, // Minoans
  1068: 0.06, // Huns
  1078: 0.18, // Australians
  1090: -0.21, // Mitanni
  1092: 0.36, // Carthaginians
  1094: -0.18, // Early Finns
  1095: -0.43, // Kingdom of Kush
  1097: 0.27, // Amazons
  1098: -0.13, // Pirate State
  1107: -0.59, // Babylonians
  1108: -0.38, // Zhou (Chou)
  1110: -0.36, // Norte Chico
  1111: 0.17, // Xia (Hsia)
  1113: -0.43, // Andronovo
  1116: 0.37, // Thracians
  1117: 0.46, // Scythian/Sarmatian
  1118: -0.39, // Bantu
  1119: -0.02, // Beaker People
  1120: -0.09, // Elamites
  1121: -0.42, // Akkadians
  1144: -0.02, // Sea People
  1145: 3.39, // Kingdom of Israel & Judah
  1150: -0.19, // Chu (Jing)
  1158: -0.15, // Lydians
  1163: -0.15, // Oxus
}

/** Glory a Harvest that the empire on a card tends to earn beyond what it seems to, against other empires. */
export const knownOf = (cardId: number): number => MORE_THAN_IT_LOOKS[cardId] ?? 0
