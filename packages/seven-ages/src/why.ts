// Why a computer player made a move, for a reader of finished games (the
// package's `why` entry point, used by the lab's page of what each action did
// to the glory): the player asked again in the position it was in, and the
// words the game's own Why tells it with.
export { explain, tuned, type Change, type Choice, type Option, type Thought, type Weights } from './ai/player.ts'
export type { GameAction, PlayerId } from './types.ts'
export { named, sentence, signed } from './view/table/whyWords.ts'
export { askAgain } from './view/table/askAgain.ts'
