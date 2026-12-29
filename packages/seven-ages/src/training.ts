// What the training of the computer player needs from the package (its
// `training` entry point, used by the lab): the AI's one function, the numbers
// it reads as it thinks, and its judge of a position.
import { WEIGHTS } from './ai/weights.ts'

export { chooseMove, chooseWithCare, explain } from './ai/player.ts'
export { holds } from './ai/plans.ts'
export { explainAgain } from './view/table/askAgain.ts'
export { Evaluator } from './ai/evaluate.ts'
export { WEIGHT_INFO, WEIGHTS, type WeightId, type WeightInfo } from './ai/weights.ts'
export { contextFor, pendingOf, type GameState } from './rules.ts'

/** A value for every number. */
export type Weights = typeof WEIGHTS
