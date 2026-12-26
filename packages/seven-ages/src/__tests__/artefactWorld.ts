// Arranged positions for the artefact tests (printedArtefacts.test.ts and
// .test.tsx): three empires of three players on the CE map, the first one
// acting.

import type { PlayMode } from '@game-platform/sdk'
import { CE_CARDS } from '../data/cards/ce/index.ts'
import { firstLevelOf } from '../data/progress.ts'
import type { GameState } from '../rules.ts'
import { arrange, newGame } from '../testing.ts'
import type { Empire, GameData } from '../types.ts'

export type Raise = { areas: string[]; artefacts?: string[]; age?: number; type?: string; units?: number }

const SETS = ['red-dark', 'blue-dark', 'pink-dark']

function raise(g: GameData, n: 1 | 2 | 3, { areas, artefacts = [], age = 3, type = 'spear', units = 1 }: Raise): Empire {
  const id = `e${n}`
  const e: Empire = {
    id, cardId: CE_CARDS[n - 1].id, owner: `p${n}`, counterSet: SETS[n - 1],
    name: `Empire ${n}`, level: firstLevelOf(age), money: 20,
    capital: areas[0], homeland: null, elites: 0, cardArtefacts: artefacts, plusGo: 0, plusGoUsedTurn: 0,
    noCavalry: false, noShips: false, usedWildTurn: 0, tradedTurn: 0, startedTurn: 0, startAge: age, lostAreaTurn: 0,
    defendedAgainst: [], renouncedReligions: [], passed49At: null,
  }
  g.empires[id] = e
  for (const area of areas) {
    g.areas[area].heldBy = id
    for (let i = 0; i < units; i++) g.units[`${id}-${area}-${i}`] = { id: `${id}-${area}-${i}`, empireId: id, type, set: e.counterSet, area, mp: 0 }
  }
  g.areas[areas[0]].capitalOf = id
  return e
}

type Kind = 'manoeuvre' | 'civilise' | 'production'

export function game(kind: Kind, one: Raise, two: Raise, three: Raise = { areas: ['honshu'] }, edit: (g: GameData) => void = () => {}, playMode: PlayMode = 'live'): GameState {
  const s = newGame({ players: 3, playMode, options: { map: 'ce', cardSets: ['ce'], artefactEffects: true, firstPlayerStarts: true } })
  return arrange(s, (g) => {
    for (const p of Object.values(g.players)) Object.assign(p, { hand: [], glory: 20 })
    raise(g, 1, one)
    raise(g, 2, two)
    raise(g, 3, three)
    g.turn = 3
    g.openPrompts = []
    g.secrets = {}
    g.markers = [{ id: 'm1', owner: 'p1', face: kind, empireId: 'e1', flipped: true, usedAs: kind }, { id: 'm2', owner: 'p2', face: 'manoeuvre', empireId: 'e2', flipped: false, usedAs: null }]
    g.flipMemory = { action: kind, passed: [] }
    if (kind === 'manoeuvre') g.step = { kind: 'move', marker: 'm1', player: 'p1', empireId: 'e1', pass: 1, strategistOnly: false, specialLeft: 0, startControl: one.areas, invaded: [], crossed: [], censured: false }
    else if (kind === 'civilise') g.step = { kind: 'civilise', marker: 'm1', player: 'p1', empireId: 'e1', stage: 0, used: [], leaderDraws: 0, drawnLeader: null, urbanised: [] }
    else {
      g.markers[0].flipped = false
      g.markers[0].usedAs = null
      g.step = { kind: 'flip', action: 'production', player: 'p1', passed: [] }
    }
    edit(g)
  })
}
