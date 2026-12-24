// Which events are a good thing for the empire they are played on, and which
// are a bad one, so the event picker can offer the likely empires first and
// fold the others (table/EmpireSides.tsx): the player's own for a good event,
// other players' for a bad one (Lior, 24 Dec 2026). Artefacts need no such
// list: the harmful ones are red.
//
// By printed event name, and only events that ask for an empire and can go on
// either side. Left out on purpose, so their list stays whole: events that
// cut both ways or depend on the plan (Side Kick, Partner in Crime, La Belle
// Alliance, Blind Alley, Cyberthief, Hidden Treasure, and Slept in and Time
// Wrinkle, which hit every empire with the marker). Events played on an area
// or a player aren't here either. View data only: the rules never read it.

import type { Card } from '../types.ts'

export type EventSide = 'good' | 'bad'

/** What the event does to the empire it is played on. */
export const EVENT_TARGET_SIDE: Record<string, EventSide> = {
  // Money
  'Gold Mine': 'good',
  'Silver Mine': 'good',
  'Copper Mine': 'good',
  'Merchant Fleet': 'good',
  'Top Stocks!': 'good',
  'Rubes Ahoy!': 'good',
  // Glory
  'The sun never sets': 'good',
  'La Gloire pour moi!': 'good',
  'Glory Now!': 'good',
  'Bargain Glory': 'good',
  // Cities, order, leaders and progress
  'Vital Heir': 'good',
  'Land Reforms': 'good',
  'Miracle Cure': 'good',
  'Eureka!': 'good',
  // Trade: on either trading empire
  Grifter: 'good',
  Multilateralism: 'good',
  'Rare Commodity': 'good',
  'Gazumped!': 'good',
  // Harm
  'Urban Riots': 'bad',
  'Barracks Revolt': 'bad',
}

/** What it does to the empire picked as its second choice. */
export const EVENT_CHOICE_SIDE: Record<string, EventSide> = {
  'Currency Crisis': 'bad',
}

export const eventTargetSide = (card: Card): EventSide | undefined => EVENT_TARGET_SIDE[card.event.name]
export const eventChoiceSide = (card: Card): EventSide | undefined => EVENT_CHOICE_SIDE[card.event.name]
