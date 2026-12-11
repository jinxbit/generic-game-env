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
  Table: [`${P}view/GameView.tsx`, `${P}view/table/MapTable.tsx`, `${P}view/table/layout.ts`, `${P}view/table/Panels.tsx`, `${P}view/table/TopBar.tsx`, `${P}view/table/EmpiresPanel.tsx`, `${P}view/table/HoverCard.tsx`, `${P}view/MapPieces.tsx`, `${P}view/mapShapes.ts`, `${P}view/UnitShield.tsx`, `${P}view/table/HandTray.tsx`, `${P}view/table/useWheelSideways.ts`],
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
  'Empire specials': [`${P}data/cards/ce/specials.ts`, `${P}data/cards/ce/specialFamilies.ts`, `${P}data/cards/ce/index.ts`, `${P}engine/query.ts`, `${P}engine/start.ts`],
  Reactions: [`${P}engine/reactions.ts`, `${P}engine/windows.ts`, `${P}engine/cardEventsReact.ts`, `${P}engine/events.ts`, `${P}view/table/HandTray.tsx`, `${P}view/table/EventPicker.tsx`, ORDERS],
  Stances: [`${P}stances.ts`, `${P}view/table/Stances.tsx`, `${P}view/table/MapTable.tsx`],
  Room: [`${P}engine/turn.ts`, `${P}view/OptionsEditor.tsx`, ORDERS],
  'Notes & ambitions': [`${P}view/table/TurnNote.tsx`, `${P}view/table/PlanNote.tsx`, `${P}notePlan.ts`, `${P}view/table/AmbitionTip.tsx`, `${P}view/table/EmpireTip.tsx`, `${P}view/table/EmpiresPanel.tsx`, `${P}view/table/CardTip.tsx`, `${P}view/table/HarvestReport.tsx`, `${P}engine/harvest.ts`],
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
  N16: [`${P}view/chronicle/autoChapter.ts`, `${P}chronicleAI.ts`, `${P}chronicleAnnals.ts`, `${P}rules.ts`],
  N15: [`${P}view/chronicle/autoChapter.ts`, `${P}view/chronicle/AnnalsView.tsx`, `${P}view/ChroniclePanel.tsx`],
  N17: [`${P}chronicleAI.ts`, `${P}view/chronicle/autoChapter.ts`, `${P}view/chronicle/WikiWindow.tsx`],
  O9: [`${P}engine/cardEventsReact.ts`],
  P1: [`${P}engine/conflict.ts`, `${P}view/table/CombatBoard.tsx`],
  P2: [`${P}engine/conflict.ts`, `${P}view/table/CombatBoard.tsx`],
  P3: [`${P}engine/manoeuvre.ts`],
  P4: [`${P}engine/conflict.ts`],
  P5: [ORDERS],
  P6: [`${P}engine/upkeep.ts`],
  P7: [`${P}engine/manoeuvre.ts`],
  P8: [`${P}engine/trade.ts`, `${P}view/table/TradeTable.tsx`],
  P9: [`${P}engine/civilise.ts`],
  P10: [`${P}engine/conflict.ts`, `${P}view/table/CombatBoard.tsx`],
  P12: [`${P}engine/marriage.ts`, `${P}engine/manoeuvre.ts`, ORDERS],
  P13: [ORDERS],
  P15: [`${P}engine/assassination.ts`, ORDERS],
  P16: [`${P}engine/production.ts`],
  Q1: [`${P}engine/cardEventsMore.ts`],
  Q2: [`${P}engine/cardEventsMore.ts`],
  Q3: [`${P}engine/cardEventsMore.ts`],
  Q4: [`${P}engine/cardEventsMore.ts`, `${P}view/table/CivilisePlanner.tsx`],
  Q5: [`${P}engine/cardEventsMore.ts`],
  Q6: [`${P}engine/cardEventsMore.ts`, `${P}engine/destiny.ts`],
  Q7: [`${P}engine/cardEventsMore.ts`, `${P}engine/start.ts`],
  R2: [`${P}engine/cardEventsMore.ts`],
  R5: [`${P}engine/conflict.ts`, `${P}view/table/CombatBoard.tsx`],
  R6: [`${P}engine/manoeuvre.ts`],
  R7: [`${P}engine/trade.ts`, `${P}view/table/TradeTable.tsx`],
  S3: ['src/site.ts', 'src/pages/CreateGamePage.tsx'],
  S4: ['src/lib/testAccounts.ts', 'src/components/TestAccountSignIn.tsx', 'src/pages/HomePage.tsx'],
  S5: ['src/pages/GamePage.tsx', 'src/lib/gameApi.ts', 'supabase/functions/get-game-state/index.ts'],
  T5: ['src/pages/GamePage.tsx', 'src/lib/gameApi.ts'],
  T6: ['src/lib/gameApi.ts', 'src/lib/viewPush.ts', 'supabase/functions/_shared/gameEnforcement.ts'],
  N7: HIDDEN,
  N8: UNDO,
}

/** Every file a case covers. */
export function coversOf(c: { id: string; section: string }): string[] {
  return [...new Set([...(SECTION_COVERS[c.section] ?? []), ...(CASE_COVERS[c.id] ?? [])])].sort()
}
