// The menus for a history's close looks (chronicleWorlds.ts scenesOf): who is
// there, what each of them wants that day, the thing between them and the
// hour the scene catches. Without them every history stopped at "picture a
// captain" and went on (the first seven, 22 Dec 2026): the brief gave a
// battle's outcome and nobody to be in it.
//
// Works fit any age and place; the writer gives names, dress and gods.
//
// Edit freely: the same game and the same lists give the same rolls.

/** `army`: whoever came; `town`: whoever was there when they came; `field`: either side of a battle in the open; `sea`: a battle on water. */
export type SceneWork = 'army' | 'town' | 'field' | 'sea' | 'faith'

/** People with a reason to be there. A town that falls has `town` on its side and `army` on the other. */
export const SCENE_WORKS: Record<SceneWork, string[]> = {
  army: [
    'the engineer who has to find a way in', 'a commander\'s younger brother, sent along to learn', 'a horse doctor with the baggage', 'a paymaster with too little to pay out', 'a digger from the siege works', 'a captain promoted that morning', 'the ruler\'s cupbearer, who hears everything', 'a prisoner who knows the ground',
    'an old general nobody consults', 'a cook who feeds forty at a time', 'a singer hired for the victory', 'an interpreter married into the other people', 'a clerk who lists what is taken',
  ],
  town: [
    'the officer who counts what is left in the stores', 'the engineer who last repaired the wall', 'the keeper of the treasury\'s keys', 'the woman who runs the house where the officers lodge', 'the gatekeeper on the night watch', 'a judge left in charge of the town', 'a widow whose house stands against the wall',
    'a grain merchant who sold to both', 'a tax collector caught on his rounds', 'a child who carries water to the wall', 'a hostage raised in the town', 'a sister come to bring someone home', 'a veteran who fought here when young', 'a baker with one sack left',
  ],
  field: [
    'a farmer pressed to guide the army', 'a messenger who has read what they carry', 'the drummer who gives the signals', 'a groom who sleeps beside the horses', 'a bowyer short of good wood', 'a guide who turned back once before', 'a smith who knows whose blades these are', 'a washerwoman who sees every wound',
    'a ferryman who has carried both sides', 'a scout who was not believed', 'a shepherd whose hill it is', 'a bearer of the wounded',
  ],
  sea: ['a helmsman who knows these currents', 'a boat builder aboard to keep the hull tight', 'a rower paid by the voyage', 'a fisherman pressed as a pilot', 'a sail mender who counts the ships home', 'a harbour master waiting on the quay'],
  faith: [
    'a midwife who is called to every house', 'a mason who built the old temple and is asked for a new one', 'a trader who learned the prayers abroad', 'the last servant of the older gods', 'a ruler\'s widow with land to give', 'a healer whose patients talk', 'a scribe asked to write down what was only ever said', 'a debtor who sleeps in the temple court',
  ],
}

/** What someone wants that day, which the event will decide. */
export const SCENE_WANTS: string[] = [
  'to get one person out before it begins', 'to be believed, having been wrong once', 'to be paid what is owed', 'to keep a promise made to a stranger', 'to finish the work before the season turns', 'to be the one who is asked', 'to go home', 'to hide a mistake until it no longer matters',
  'to save the lists, whoever ends up reading them', 'to see a rival fail', 'to keep the peace in one street', 'to know what the order really said', 'to have it over', 'to stay on under whoever wins',
  'to be left out of the story', 'to pay back a kindness', 'to find out who gave the advice', 'to be forgiven by one person', 'to sell before the price falls', 'to see the thing with their own eyes', 'to keep the young ones from the front', 'to bury someone properly', 'to be remembered by name', 'to put the blame where it belongs',
]

/** The thing between them. */
export const SCENE_THINGS: string[] = [
  'a grain measure with a false bottom', 'a gate bar that no longer fits', 'a letter opened and sealed again', 'a well with one rope', 'a tally that will not come out right', 'a bronze lamp carried from an older house', 'a borrowed horse', 'a boat with a patched hull', 'a pair of boots bought for the march', 'a bell nobody has permission to ring',
  'a boundary stone built into a wall', 'a seal with the old ruler\'s name', 'a basket of seed kept back from the tax', 'a map with a road that is not there', 'a cloak in the wrong colours', 'a debt scratched on a potsherd',
  'a loaf cut into too many pieces', 'a key to a door already broken', 'a song with a verse left out', 'a mule that will only follow one person',
]

/** When the scene opens. */
export const SCENE_HOURS: string[] = [
  'the evening before, while it could still go the other way', 'the hour in which it was decided', 'the morning after, when the counting began', 'some days earlier, when one person already knew', 'the first market day after it', 'the night between the first day and the last',
  'the hour when the news reached the kitchens', 'the last quiet meal', 'the moment when someone could still have said no', 'a year later, on the same spot',
]
