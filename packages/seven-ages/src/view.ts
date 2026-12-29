// This package's `view` entry point: the React half of 7 Ages, kept apart
// from ./rules.ts so the Edge Functions never load React.

import type { GameUi } from '@game-platform/sdk/ui'
import type { GameAction, GameData, GameOptions } from './types.ts'
import { GameView } from './view/GameView.tsx'
import { MapEditor, MapPreview } from './view/MapAsset.tsx'
import { OptionsEditor } from './view/OptionsEditor.tsx'

export { GameView, OptionsEditor }
export { recallWith, tellWith, thinkWith } from './view/table/thinking.ts'

export const ui: GameUi<GameData, GameOptions, GameAction> = {
  id: 'seven-ages',
  tagline: 'Empires rise and fall across seven ages; a chronicle tells their story.',
  View: GameView,
  // The map table wants the whole window (view/table/MapTable.tsx).
  layout: 'fullWindow',
  // "What happened" (view/table/Recap.tsx).
  ownReview: true,
  OptionsEditor,
  assetKinds: { map: { Preview: MapPreview, Editor: MapEditor } },
}
