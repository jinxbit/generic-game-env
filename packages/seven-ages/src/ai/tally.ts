// How much the computer player has thought since it was loaded (Lior, 1 Jan
// 2027: "when the ai thinks, how many moves per second can it do? [...] update
// the code to count"). Whoever wants to know what one choice took looks before
// and after it. It changes nothing in what is chosen: nothing here reads it.

export const tally = {
  /** Positions that a move would lead to, weighed: each time one is asked what it is worth, which for a whole plan counts once. */
  positions: 0,
  /** Forecasts of what an empire could earn over the coming turns (./analysis/potential.ts). Each looks at many orders of actions, which aren't counted. */
  forecasts: 0,
}
