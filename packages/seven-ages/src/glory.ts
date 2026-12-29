// What a reader of finished games needs to say what each move did to the glory
// (the package's `glory` entry point, used by the lab's "Actions and glory"
// page): the Harvest's own scoring, asked of any position, and the names and
// map shapes the game shows it with. It only asks; nothing here changes a game.
export { cardById } from './data/cards/index.ts'
export { sorted } from './engine/context.ts'
export { ambitionContest, ambitionExtras, ambitionStanding, countsAsArea, gloryCategoriesOf, harvestWhat, ordinal, resourceCounts, type HarvestLine } from './engine/harvest.ts'
export { inRegion, siteReligions } from './engine/map.ts'
export { areasOf, ix, religionsOf, unitType } from './engine/query.ts'
export { startAge } from './engine/start.ts'
export { contextFor, readingContext, type GameState } from './rules.ts'
export type { AreaId, ChronicleEvent, Empire, EmpireId, GameAction, GameData, GloryCategory, PlayerId } from './types.ts'
export { ambitionOf, extraAmbitionOf } from './view/Ambitions.tsx'
export { MAP_SHAPES } from './view/mapShapes.ts'
