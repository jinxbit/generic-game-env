// The voices a short story may be told in (chronicleStories.ts; Lior, 9 Dec
// 2026: "The style and voice should be randomized from known authors who
// write this kind of historical drama prose.").
//
// Each profile is OUR description of a manner, in our own words: the frame
// (who is telling, to whom, from when), the point of view and tense, the
// rhythm of the sentences, what the prose dwells on, and what it avoids. The
// author's name says whose manner it is modelled on; the brief asks for the
// manner only — never the author's sentences, characters, plots, invented
// words or catchphrases — so a story reads as "in the manner of", never as a
// pastiche of a particular book. Data only.

export interface StoryStyle {
  id: string
  /** The author whose manner it is modelled on. */
  after: string
  /** A few words for the picker ("a soldier's blunt memoir"). */
  label: string
  /** Who tells it, to whom, from when. */
  frame: string
  /** Point of view and tense. */
  voice: string
  /** Sentence and paragraph rhythm. */
  rhythm: string
  /** What the prose dwells on. */
  dwells: string
  /** What to stay away from. */
  avoid: string
  /** Whether the frame looks back from years later (the teller may know what came after). */
  looksBack: boolean
}

export const STORY_STYLES: StoryStyle[] = [
  {
    id: 'renault',
    after: 'Mary Renault',
    label: 'a grown man remembering the year that made him',
    frame: 'The narrator, grown and steady now, tells of the season when they were young and this happened to them; told plainly to no one in particular, as one would to a son.',
    voice: 'First person, past tense.',
    rhythm: 'Clear, classical sentences of middling length; paragraphs that move from the body (heat, a wound, the weight of a shield) to a single judgement.',
    dwells: 'Physical sensation and the exact look of things; the gods and customs taken entirely for granted, never explained; honour and shame as felt, not discussed.',
    avoid: 'Modern psychology words, irony, explaining the customs to the reader.',
    looksBack: true,
  },
  {
    id: 'graves',
    after: 'Robert Graves',
    label: 'a wry memoir that cannot stop digressing',
    frame: 'An old, minor, much-underestimated witness sets down what really happened, because the official account is wrong; addresses the reader directly.',
    voice: 'First person, past tense, with present-tense asides to the reader.',
    rhythm: 'Conversational and dry; long sentences that wander into gossip about relatives and officials and come back with a sly turn; short paragraphs of plain fact between them.',
    dwells: 'Pettiness, rumour, who said what to whom, the narrator\'s own foolishness, the gap between what was said publicly and what everyone knew.',
    avoid: 'Lyricism, heroics, solemnity.',
    looksBack: true,
  },
  {
    id: 'mantel',
    after: 'Hilary Mantel',
    label: 'close, sly, present-tense interior',
    frame: 'We are inside the head of one participant as it happens; nothing is framed or explained.',
    voice: 'Close third person, present tense; "he" or "she" is always the point-of-view character, even when that blurs.',
    rhythm: 'Short, sharp lines of dialogue; interior thought slipped in without quotation; paragraphs that end on an unspoken calculation.',
    dwells: 'What people want from each other, small objects and rooms, power seen from just below it, memory surfacing in the middle of action.',
    avoid: 'Summarising the history, battle panoramas, telling the reader what to feel.',
    looksBack: false,
  },
  {
    id: 'sutcliff',
    after: 'Rosemary Sutcliff',
    label: 'landscape, loyalty and light',
    frame: 'A young participant\'s experience told by a narrator who stands close beside them.',
    voice: 'Close third person, past tense.',
    rhythm: 'Flowing, slightly old-fashioned sentences with lists of colours and sounds; quiet scenes before and after the noise.',
    dwells: 'The land itself (river light, smoke, the smell of cattle), comradeship and loyalty, the young person\'s first sight of something that will mark them.',
    avoid: 'Cynicism, gore for its own sake, modern slang.',
    looksBack: false,
  },
  {
    id: 'cornwell',
    after: 'Bernard Cornwell',
    label: 'an old warrior\'s blunt account',
    frame: 'An old fighter tells it in his own hall years later, without apology.',
    voice: 'First person, past tense, with the old man\'s present-tense comments on how things are now.',
    rhythm: 'Short, blunt sentences; one-line paragraphs at the turns of the fight; foreshadowing ("I did not know then that...").',
    dwells: 'The press and noise of the fighting, the shield-wall, fear and the smell of it, the gap between lords\' plans and what happens to men.',
    avoid: 'Lyrical description, the author\'s own coined words and refrains.',
    looksBack: true,
  },
  {
    id: 'waltari',
    after: 'Mika Waltari',
    label: 'an old man\'s bitter confession',
    frame: 'An old exile writes, for no one, the story of his life\'s turning point, having learned that nothing he believed was true.',
    voice: 'First person, past tense, opening with who he is and why he writes.',
    rhythm: 'Long, rolling, melancholy sentences; repeated reflections on the vanity of kings and the greed of men; wry humility.',
    dwells: 'Disillusion, the cost to ordinary people, the narrator\'s own failings and the few kindnesses he received.',
    avoid: 'Triumph, quick action scenes without reflection.',
    looksBack: true,
  },
  {
    id: 'yourcenar',
    after: 'Marguerite Yourcenar',
    label: 'a meditative letter to the young',
    frame: 'A person of rank, near the end of life, writes a letter to a younger one about this event and what it taught them.',
    voice: 'First person, mostly past tense, with present-tense reflection; addresses the reader as "you".',
    rhythm: 'Long, balanced, aphoristic sentences; few scenes, each distilled; no dialogue or almost none.',
    dwells: 'Judgement, character, the nature of power and of time, the body ageing, what the narrator would do differently.',
    avoid: 'Action told blow by blow, colloquial speech.',
    looksBack: true,
  },
  {
    id: 'pressfield',
    after: 'Steven Pressfield',
    label: 'a survivor\'s testimony to a questioner',
    frame: 'The one survivor, or one of very few, is questioned afterwards by a foreign scribe or an official, and answers; the questioner\'s brief framing opens and closes it.',
    voice: 'First person, past tense, inside a short frame.',
    rhythm: 'Plain spoken sentences; soldiers\' practical detail (gear, food, sleep, drill); sudden long passages when the fighting comes.',
    dwells: 'Training and readiness, fear mastered, the bonds between the men, the moment everything breaks.',
    avoid: 'Glory without cost, speeches.',
    looksBack: true,
  },
  {
    id: 'miller',
    after: 'Madeline Miller',
    label: 'intimate and lyrical, from the margins',
    frame: 'Someone near the great people, but not one of them, tells what they saw and felt.',
    voice: 'First person, past tense, with moments in the present.',
    rhythm: 'Clean lyrical sentences; short paragraphs; one striking image per scene; plain dialogue.',
    dwells: 'Love and grief, the senses, the small person\'s view of the great, what was lost.',
    avoid: 'Archaic diction, long battle descriptions, the author\'s own mythological characters.',
    looksBack: false,
  },
  {
    id: 'barker',
    after: 'Pat Barker',
    label: 'the overlooked, unsentimental and angry',
    frame: 'One of those whom history leaves out (a servant, a woman, a captive, a bearer) tells what the great men\'s deed looked like from below.',
    voice: 'First person, past tense, in plain modern-sounding speech.',
    rhythm: 'Direct, unsentimental sentences; dry dark humour; anger held down until one line lets it out.',
    dwells: 'Bodies, work, who cleans up afterwards, how the powerful talk about the weak.',
    avoid: 'Ornament, heroics, softening.',
    looksBack: false,
  },
  {
    id: 'mahfouz',
    after: 'Naguib Mahfouz',
    label: 'a witness\'s formal account to an inquirer',
    frame: 'A young inquirer goes to a witness and asks what happened; the witness answers at length, courteously, with their own bias showing.',
    voice: 'First person, past tense, inside a one-paragraph frame by the inquirer.',
    rhythm: 'Measured, formal, courteous sentences; proverbs; the witness corrects other versions they have heard.',
    dwells: 'Truth and its versions, faith and duty, the witness\'s own interests, what the inquirer is left wondering.',
    avoid: 'Action-movie pacing, inner monologue outside the testimony.',
    looksBack: true,
  },
  {
    id: 'achebe',
    after: 'Chinua Achebe',
    label: 'a village tale of a world coming apart',
    frame: 'The story of one person of the village or the camp, told by a narrator who speaks as that community would.',
    voice: 'Third person, past tense.',
    rhythm: 'Simple, rhythmic sentences; proverbs spoken by the characters; scenes of ordinary life that turn, almost without warning, to catastrophe.',
    dwells: 'Custom, kinship and its obligations, the elders\' speech, pride, the outsider\'s incomprehension.',
    avoid: 'Explaining the customs, modern words, the author\'s own characters or places.',
    looksBack: false,
  },
  {
    id: 'vidal',
    after: 'Gore Vidal',
    label: 'a worldly old envoy dictating',
    frame: 'An old envoy or trader who has seen many courts dictates his account of this affair, to set the record straight.',
    voice: 'First person, past tense, with sardonic present-tense asides.',
    rhythm: 'Urbane, witty, assured sentences; much reported conversation; judgements of the great as men.',
    dwells: 'Politics, motive, vanity, what each side believed of the other, the narrator\'s own small part.',
    avoid: 'Sentiment, battle detail.',
    looksBack: true,
  },
  {
    id: 'obrian',
    after: 'Patrick O\'Brian',
    label: 'boats, craft and dry humour',
    frame: 'Close beside a working person (a boatman, a smith, a scribe) as they do their work through the event.',
    voice: 'Close third person, past tense.',
    rhythm: 'Long, exact sentences full of the names of tools and tasks; brisk dialogue with dry wit; sudden quiet after violence.',
    dwells: 'The craft itself, the weather and water, companionship, the gap between the work and those who order it.',
    avoid: 'Explaining the craft, sentimentality, the author\'s own characters.',
    looksBack: false,
  },
  {
    id: 'kadare',
    after: 'Ismail Kadare',
    label: 'an ironic fable of power and its clerks',
    frame: 'Someone inside a great undertaking (a clerk, an overseer, a messenger) watches it grind on.',
    voice: 'Close third person, past tense, with a fable-like distance.',
    rhythm: 'Calm, ironic sentences; lists, rumours and decrees; the absurd stated plainly.',
    dwells: 'Bureaucracy, rumour, fear of the ruler, the way an undertaking takes on a life of its own.',
    avoid: 'Heroes, sentiment, explaining the irony.',
    looksBack: false,
  },
]

/** The vantages an invented narrator may have, rolled with the style. */
export const STORY_VANTAGES: { id: string; label: string; text: string }[] = [
  { id: 'fighter', label: 'a common fighter', text: 'one of the ordinary fighting men, with no name the annals would keep' },
  { id: 'follower', label: 'someone swept along', text: 'one of the many who were not fighters but went along: a bearer, herdsman, cook, rower or porter' },
  { id: 'household', label: 'a woman of the household', text: 'a woman of a household caught up in it: a wife, daughter, widow, servant or captive' },
  { id: 'child', label: 'a child then', text: 'a child at the time, telling it (or told) as they remember it' },
  { id: 'craft', label: 'a craftsman or trader', text: 'a craftsman, trader or boatman whose work brought them there' },
  { id: 'clerk', label: 'a minor scribe or keeper', text: 'a minor scribe, tally-keeper, singer or servant of a great man, who saw the great from close by' },
  { id: 'other-side', label: 'someone of the other side', text: 'someone of the other side of the event: of the people the annals tell it against' },
  { id: 'stranger', label: 'a stranger caught there', text: 'a foreigner who happened to be there, belonging to neither side' },
]
