// Which code each manual test case covers, as paths from the repo root.
// Two users: the play-test page (./playtest.tsx) hashes these files and
// marks a case "changed" when they differ from the time it last passed, and
// ./affected.ts lists the cases a git diff touches. A case covers its
// section's files plus its own extras. No imports, so Node can run
// ./affected.ts on it directly.

const P = 'packages/seven-ages/src/'
const ORDERS = `${P}view/table/Orders.tsx`
const UNDO = [`${P}view/undone.ts`, `${P}view/table/Restored.tsx`, 'packages/sdk/src/historyFold.ts', 'packages/sdk/src/undoRedo.ts']
const HIDDEN = [`${P}rules.ts`, 'packages/sdk/src/redaction.ts']
const BUILD = [`${P}view/table/useBuildPlan.ts`, `${P}view/buildOptions.ts`, `${P}engine/production.ts`, ORDERS]

export const SECTION_COVERS: Record<string, string[]> = {
  Table: [`${P}view/GameView.tsx`, `${P}view/table/MapTable.tsx`, `${P}view/table/layout.ts`, `${P}view/table/Panels.tsx`, `${P}view/table/TopBar.tsx`, `${P}view/table/EmpiresPanel.tsx`, `${P}view/table/HoverCard.tsx`, `${P}view/MapPieces.tsx`, `${P}view/mapShapes.ts`, `${P}view/UnitShield.tsx`],
  Markers: [ORDERS, `${P}engine/turn.ts`],
  'Start empire': [`${P}engine/start.ts`, ...BUILD],
  Production: [`${P}engine/upkeep.ts`, ...BUILD],
  Trade: [`${P}engine/trade.ts`, `${P}view/table/TradeTable.tsx`, `${P}view/table/HandTray.tsx`, ORDERS],
  Manoeuvre: [`${P}engine/manoeuvre.ts`, `${P}engine/map.ts`, `${P}view/movePlanner.ts`, `${P}view/useMovePlan.ts`, `${P}view/MovePanel.tsx`, ORDERS],
  Conflict: [`${P}engine/conflict.ts`, `${P}view/table/CombatBoard.tsx`, `${P}view/CombatLog.tsx`, `${P}view/groupUnits.ts`, `${P}view/UnitShield.tsx`],
  Civilise: [`${P}engine/civilise.ts`, `${P}view/table/CivilisePlanner.tsx`, `${P}view/table/useCivilisePlan.ts`, `${P}data/artefacts.ts`],
  Destiny: [`${P}engine/destiny.ts`, `${P}view/table/HandTray.tsx`, ORDERS],
  'Deus Vult': [`${P}engine/civilise.ts`, `${P}engine/powers.ts`, `${P}engine/turn.ts`, `${P}engine/harvest.ts`, `${P}view/table/CivilisePlanner.tsx`, ORDERS],
  'Harvest & end': [`${P}engine/harvest.ts`, `${P}engine/turn.ts`, `${P}view/table/HarvestReport.tsx`, ORDERS],
  'Real room': ['src/pages/GamePage.tsx', 'supabase/functions/_shared/gameEnforcement.ts', `${P}rules.ts`],
  'Card events': [`${P}engine/cardEvents.ts`, `${P}engine/events.ts`, `${P}data/cards/ce/events.ts`, `${P}view/eventTargets.ts`, `${P}view/table/EventPicker.tsx`, ORDERS],
  Chronicle: [`${P}chronicle.ts`, `${P}chronicleFeed.ts`, `${P}chronicleWorldPack.ts`, `${P}chronicleReply.ts`, `${P}chronicleEntities.ts`, `${P}chronicleGuide.ts`, `${P}chronicleRelevance.ts`, `${P}chronicleRegistry.ts`, `${P}view/ChroniclePanel.tsx`, `${P}view/chronicleFeedCache.ts`],
}

export const CASE_COVERS: Record<string, string[]> = {
  A6: HIDDEN,
  A7: [`${P}view/Board.tsx`, `${P}view/table/context.ts`],
  E4: HIDDEN,
  B5: UNDO,
  C7: UNDO,
  D3: UNDO,
  F9: UNDO,
  G4: UNDO,
  H1: UNDO,
  J3: UNDO,
  F4b: [`${P}engine/conflict.ts`],
  F4: [`${P}engine/conflict.ts`],
  D4: [`${P}engine/powers.ts`],
  G7: [`${P}engine/powers.ts`],
  M1: [`${P}data/maps/ce.ts`, `${P}view/mapShapes.ts`],
  M2: [`${P}scenarios.ts`, `${P}view/OptionsEditor.tsx`],
  N1: ['src/pages/GamePage.tsx', 'packages/sdk/src/ui.ts', `${P}view/table/MapTable.tsx`],
  N5: [`${P}chronicleIndex.ts`, `${P}view/chronicle/FollowPage.tsx`, `${P}view/chronicle/ChronicleText.tsx`],
  N9: [`${P}chronicleRegistry.ts`],
  N10: [`${P}view/chronicle/ChronicleIndexView.tsx`],
  N11: [`${P}chronicleRetelling.ts`, `${P}view/chronicle/FollowPage.tsx`],
  N12: [`${P}chronicleRetelling.ts`],
  N13: [`${P}chronicleAnnals.ts`, `${P}view/ChroniclePanel.tsx`, `${P}view/chronicle/AnnalsView.tsx`],
  N14: [`${P}chronicleAnnals.ts`, `${P}view/ChroniclePanel.tsx`, `${P}view/chronicle/AnnalsView.tsx`],
  N15: [`${P}view/chronicle/autoChapter.ts`, `${P}view/chronicle/AnnalsView.tsx`, `${P}view/ChroniclePanel.tsx`],
  N16: [`${P}view/chronicle/autoChapter.ts`, `${P}view/ChroniclePanel.tsx`, `${P}chronicleAI.ts`],
  N17: [`${P}rules.ts`, `${P}view/ChroniclePanel.tsx`],
  N7: HIDDEN,
  N8: UNDO,
}

/** Every file a case covers. */
export function coversOf(c: { id: string; section: string }): string[] {
  return [...new Set([...(SECTION_COVERS[c.section] ?? []), ...(CASE_COVERS[c.id] ?? [])])].sort()
}
