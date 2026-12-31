// What the event on a card is worth to whoever holds it, as measured, not by any rule for a single card: 8,725 events played in 419 games of the computer player
// with itself (28 to 31 Dec 2026). For each event the glory its player won over the others in the turn it was played and the next, against the two turns
// before, by the chance that a holder plays it within three turns. Seldom played ones are drawn towards the average of all (27 plays' weight, 1.5 glory).
//
// What a card is worth keeping (../plans.ts `cardWorth`) knew only its number and its empire, so Ride to Glory was traded away for its low number and
// brought every rival 6 to 11 glory the same turn. Events that come to less than 0.2 are left out.

import { cardById } from '../../data/cards/index.ts'

const EVENTS: Record<string, number> = {
  'Alms for the Poor': 5.8, 'Glorious Pity': 4.9, 'La Gloire pour moi!': 3.8, 'Side Kick': 3.5, 'Glorious Glory!': 3.5, 'Ride to Glory': 3,
  'Union': 3, 'Golden Age': 2.7, 'Volcano': 2.7, 'Plague': 2.5, 'Lateral Thought': 2.3, 'Gold Mine': 2.1, 'The sun never sets': 2.1,
  'Barracks Revolt': 1.7, 'Equine Fever & Tank Traps': 1.7, 'Freikorps': 1.5, 'Currency Crisis': 1.5, 'Bless the meek': 1.5, 'Silver Mine': 1.4,
  'Anschluss!': 1.2, 'Vital Heir': 1.1, 'Glory Plus': 1.1, 'Rare Conjunction': 1.1, 'Partner in Crime': 1, 'Vitesse!': 1, 'Urban Riots': 0.9,
  'Copper Mine': 0.8, 'Flood': 0.8, 'Tsunami': 0.7, 'Fire': 0.6, 'Near Enough': 0.6, 'Infiltration': 0.6, 'Eureka!': 0.5, 'Brilliant Financier': 0.5,
  'Heimat': 0.5, 'Land Reforms': 0.4, 'Rubes Ahoy!': 0.4, 'Chaos': 0.4, 'Prodigy': 0.4, 'Defector!': 0.4, 'Merchant Fleet': 0.3, 'Earthquake': 0.3,
  'Militia': 0.3, 'Bumper Harvest': 0.3, 'Miracle Cure': 0.2, 'Secret Valley': 0.2, 'Time Ripple': 0.2, 'Mercenaries': 0.2, 'Drought': 0.2,
  'Mass Migration': 0.2, 'Kamikaze': 0.2, 'New World': 0.2, 'The king is dead...': 0.2, 'Stolen March': 0.2, 'Sappers': 0.2, 'Top Stocks!': 0.2,
}

/** Glory the event on a card brings whoever holds it, with so many turns left. */
export const eventWorth = (cardId: number, turns: number): number => (EVENTS[cardById(cardId).event.name] ?? 0) * Math.min(1, turns / 3)
