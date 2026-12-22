// The menus of a thread told as history in motion (chronicleProcess.ts): the
// shape of the telling, and the slow change that runs under its events.
//
// Edit freely: the same game and the same lists give the same rolls.

/** Who can tell a stretch of centuries, and how the telling is built. */
export interface HistoryShape {
  id: 'hands' | 'inquiry' | 'house'
  /** What is kept, or who tells: one is rolled. */
  of: string[]
  /** How it is built, as the brief says it. {of} is the rolled one, {n} the number of steps. */
  how: string
}

export const HISTORY_SHAPES: HistoryShape[] = [
  {
    id: 'hands',
    of: ['the book of a town\'s grain store', 'the repair roll of a city wall', 'the register of a river crossing', 'the tax list of one village', 'the chest of letters of a merchant house', 'the day book of a temple\'s kitchen', 'the boundary book of a district', 'the log of a harbour'],
    how: '{of}, kept over the whole span by {n} hands, one for each step. Head each part with the keeper\'s name, work and year. Each keeper writes from inside their own time and for their own reasons, lives with what the hand before left them, and leaves something undone for the next.',
  },
  {
    id: 'inquiry',
    of: ['a traveller who measures roads for a living', 'a physician who asks where each family came from', 'an old judge sorting out who owns what', 'a teacher with one stubborn pupil', 'a retired quartermaster who trusts numbers over songs'],
    how: 'An inquiry by {of}, living a generation after the last step, who wants to know how things came to be as they are. They go to the places, handle what is left, set one account against another, and work forward from the first step to their own day. They are a person with a reason for asking, and it shows.',
  },
  {
    id: 'house',
    of: ['a family of canal diggers', 'a family that breeds horses', 'a family of scribes', 'a family that keeps an inn on the army road', 'a family of bronze founders, later smiths', 'a family of small farmers', 'a family of boatmen'],
    how: 'The story of {of} across the whole span, told in the third person, with {n} scenes, one for each step, and the years between them told in passing. In each scene someone of the house makes a choice, and the next generation lives in what it made.',
  },
]

/** The slow change under the events: what a lifetime barely notices and a century turns over. */
export const SLOW_CHANGES: string[] = [
  'what people owe, and to whom',
  'whose language is spoken at the market, and whose at home',
  'the river, the soil and what they will still bear',
  'who may judge a quarrel',
  'how war is made, and who has to go',
  'what a marriage is for',
  'who works for whom, and whether they may leave',
  'the roads, and what comes along them',
  'how the dead are buried, and what is asked of the gods',
  'who can read, and what gets written down',
  'what counts as wealth',
  'whom people mean when they say "we"',
]
