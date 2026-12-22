// The menus for a history's close looks (chronicleWorlds.ts scenesOf): who is
// there, what each of them wants that day, the thing between them and the
// hour the scene catches. Without them every history stopped at "picture a
// captain" and went on (the first seven, 22 Dec 2026): the brief gave a
// battle's outcome and nobody to be in it.
//
// Works fit any age and place; the writer gives names, dress and gods.
//
// Edit freely: the same game and the same lists give the same rolls.

export type SceneKind = 'war' | 'faith'

/** People with a reason to be there, by what the event is. */
export const SCENE_WORKS: Record<SceneKind, string[]> = {
  war: [
    'the officer who counts what is left in the stores', 'a ferryman who has carried both sides', 'the engineer who last repaired the wall', 'an interpreter married into the other people', 'the keeper of the treasury\'s keys', 'a commander\'s younger brother, sent along to learn',
    'a horse doctor with the baggage', 'the woman who runs the house where the officers lodge', 'a veteran who fought at the same place when young', 'a messenger who has read what they carry', 'the gatekeeper on the night watch', 'a farmer pressed to guide the army',
    'the ruler\'s cupbearer, who hears everything', 'a prisoner who knows the ground', 'a paymaster with too little to pay out', 'a judge left in charge of the town',
  ],
  faith: [
    'a midwife who is called to every house', 'a mason who built the old temple and is asked for a new one', 'a trader who learned the prayers abroad', 'the last servant of the older gods', 'a ruler\'s widow with land to give', 'a healer whose patients talk', 'a scribe asked to write down what was only ever said', 'a debtor who sleeps in the temple court',
  ],
}

/** What someone wants that day, which the event will decide. */
export const SCENE_WANTS: string[] = [
  'to get one person out before it begins', 'to be believed, having been wrong once', 'to be paid what is owed', 'to keep a promise made to the other side', 'to finish the work before the season turns', 'to be the one who is asked', 'to go home', 'to hide a mistake until it no longer matters',
  'to save the lists, whoever ends up reading them', 'to see a rival fail', 'to keep the peace in one street', 'to know what the order really said', 'to have it over', 'to stay on under whoever wins',
]

/** The thing between them. */
export const SCENE_THINGS: string[] = [
  'a grain measure with a false bottom', 'a gate bar that no longer fits', 'a letter opened and sealed again', 'a well with one rope', 'a tally that will not come out right', 'a bronze lamp carried from an older house', 'a borrowed horse', 'a boat with a patched hull', 'a pair of boots bought for the march', 'a bell nobody has permission to ring',
  'a boundary stone built into a wall', 'a seal with the old ruler\'s name', 'a basket of seed kept back from the tax', 'a map with a road that is not there', 'a cloak in the wrong colours', 'a debt scratched on a potsherd',
]

/** When the scene opens. */
export const SCENE_HOURS: string[] = [
  'the evening before, while it could still go the other way', 'the hour in which it was decided', 'the morning after, when the counting began', 'some days earlier, when one person already knew', 'the first market day after it', 'the night between the first day and the last',
]
