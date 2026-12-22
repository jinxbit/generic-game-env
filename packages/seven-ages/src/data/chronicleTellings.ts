// The menus a storyline is cast from (chronicleTellings.ts): who tells it,
// in what form and to whom, what passes through its events, and what the
// teller stands to lose. Models given the same brief tell the same story
// again and again, whatever the prompt asks (Echoes in AI, 2025), so the
// variety is rolled here, seeded by the game, and the prompt stays short.
//
// Edit freely: the same game and the same lists give the same cast.
import type { StorylineKind } from '../chronicleStorylines.ts'

/** What a storyline is about, for the lists below. */
export type Theme = 'war' | 'land' | 'faith' | 'person' | 'peace'

export const THEME: Record<StorylineKind, Theme> = {
  ring: 'war', conquerorConquered: 'war', struckBack: 'war', emptyCapital: 'war', pileOn: 'war', fearBorneOut: 'war', friendStruck: 'war', fearUnmet: 'peace',
  place: 'land', remnant: 'land', briefLife: 'land',
  faith: 'faith', faithLeft: 'faith', faithWar: 'faith', sameAge: 'faith',
  world: 'land',
  leaderLife: 'person', passedOver: 'peace', peaceful: 'peace',
}

export interface Telling {
  /** The form, as the brief names it. */
  form: string
  role: string
  listener: string
  /** About how many words. */
  words: number
  themes: Theme[]
}

export const TELLINGS: Telling[] = [
  { form: 'a note an archive scribe keeps for himself', role: 'archive scribe who has served more than one house', listener: 'no one; it goes in the box with the lists', words: 350, themes: ['war', 'land', 'person'] },
  { form: 'a letter home', role: 'wagon driver of the baggage train', listener: 'a sister who can read a little', words: 350, themes: ['war', 'land'] },
  { form: 'a conversation at a ferry, set down the same night', role: 'ferryman', listener: 'a passenger from the other side', words: 400, themes: ['war', 'land', 'faith', 'peace'] },
  { form: 'testimony before a judge', role: 'gatekeeper of the town', listener: 'a judge who was not there', words: 350, themes: ['war', 'person'] },
  { form: 'a lesson given to a child of the house', role: 'old tutor', listener: 'the heir, who asks questions', words: 400, themes: ['war', 'person', 'peace'] },
  { form: 'a letter between two rulers\' households', role: 'widow of a ruler', listener: 'the mother of the ruler on the other side', words: 350, themes: ['war', 'person', 'peace'] },
  { form: 'a temple accounts book, its entries growing longer', role: 'keeper of the temple stores', listener: 'the next keeper', words: 350, themes: ['faith', 'land'] },
  { form: 'a confession to a priest of the older gods', role: 'dyer who changed gods with everyone else', listener: 'the last priest of the old temple', words: 400, themes: ['faith'] },
  { form: 'a song\'s story: why the song has the verse it has', role: 'singer at weddings and burials', listener: 'an apprentice learning the verses', words: 400, themes: ['war', 'faith', 'person', 'peace'] },
  { form: 'a surveyor\'s report on a boundary', role: 'surveyor sent by the newest masters', listener: 'an official who wants one line', words: 350, themes: ['land'] },
  { form: 'an envoy\'s private report', role: 'interpreter who heard both sides', listener: 'the envoy\'s successor', words: 400, themes: ['war', 'peace', 'faith'] },
  { form: 'the last page of a household chronicle', role: 'steward of an old family', listener: 'the grandchildren', words: 400, themes: ['land', 'person', 'peace'] },
  { form: 'a petition about a small wrong', role: 'farmer whose field lies on the army road', listener: 'whoever governs now', words: 300, themes: ['war', 'land'] },
  { form: 'a funeral speech', role: 'officer who served under him', listener: 'the mourners, some of them former enemies', words: 350, themes: ['person'] },
]

/** One thing that passes through the events and changes its meaning. */
export const PASSING: Record<Theme, string[]> = {
  war: ['the house the governors live in', 'a bronze gate, taken down and hung again', 'a list of hostages\' names', 'a captured drum', 'the key to the grain store', 'a wagon that has changed armies'],
  land: ['a boundary stone', 'an orchard older than its owners', 'the well everyone uses', 'the name of the place, said three ways', 'a wall, each part built by other hands'],
  faith: ['a temple lamp', 'the barley owed to the gods', 'a prayer whose words no longer fit', 'a household god kept in a chest', 'a bell'],
  person: ['his cloak', 'the seal of his house', 'an order never sent', 'the horse he left behind', 'a promise about a harvest'],
  peace: ['a watchtower', 'a set of weapons oiled every spring', 'a marriage gift not yet sent', 'a road kept in repair', 'an empty chair in the hall'],
}

/** What the teller stands to lose by telling it, and would hide. */
export const AT_STAKE: string[] = [
  'a son serves on the other side',
  'they kept something that was not theirs',
  'they gave the advice that led to it',
  'they were seen talking to the enemy',
  'their post depends on the present masters',
  'they owe their life to someone their own people hate',
  'they ran, and have said they did not',
  'they signed the paper',
  'they still pray the old way',
  'they were glad when it happened',
  'they knew a day before anyone else',
  'they promised a dying man not to tell',
]
