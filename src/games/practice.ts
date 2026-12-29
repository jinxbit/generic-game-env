// Pages of this deployment's games to practise a part of one on, against the
// computer and outside any room: they run in the browser alone, so nothing is
// kept on the server. Each has a button on the home page (HomePage.tsx) and an
// address of its own (App.tsx). Like ./ui.ts, a page is downloaded when opened.

import type { ComponentType } from 'react'

export interface Practice {
  path: string
  label: string
  /** What it is in a few words, under the label. */
  description: string
  load: () => Promise<ComponentType<{ onLeave: () => void }>>
}

export const PRACTICES: Practice[] = [
  {
    path: '/battles',
    label: 'Fight random 7 Ages battles',
    description: 'One battle after another against the computer',
    load: () => import('@game-platform/seven-ages/battles').then((m) => m.BattlesPage),
  },
]
