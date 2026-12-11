// A compact notation for writing cards by hand (see ./README.md). Parsing is
// pure and runs at module load, so a typo fails the tests at once
// (cards.test.ts) instead of surfacing mid-game.
//
// Glory string — space-separated tokens:
//   cities2  ships1  cavalry1  land2 (most land units)  artefacts3
//   progress2  money1  homeland  res:grain  res:oil  res:elephant ...
//   area:europe:land2  area:world:all1  area:britain:sea1
//   nonEuropean3  nonEuropean2:land  religion:christianity2
//   !progress1  !winTrade1  !tieTrade2  !liberateCity1  !takeArea1  !buildCity1   (immediate glory, 13.001)
//   CE boxes (rules version 8): !liberateLandAdvanced1 !liberateLastArea3 !landConflictWon1 !seaConflictWon1
//   !winTradeAdvanced1 !tradeProgress1 !liberateCityValue1 !liberateLandAdvancedOther1 !liberateCityAdvancedOther1
//   !adjacentDiscard2 !assassinate2

import type { GloryCategory, ImmediateGlory, Religion, Resource } from '../../types.ts'

const SIMPLE: Record<string, GloryCategory['kind']> = {
  cities: 'cities',
  ships: 'ships',
  cavalry: 'cavalry',
  land: 'landUnits',
  artefacts: 'artefacts',
  progress: 'progress',
  money: 'money',
}

function number(text: string, token: string): 1 | 2 | 3 {
  const n = Number(text)
  if (n !== 1 && n !== 2 && n !== 3) throw new Error(`Glory token "${token}" needs a number 1-3.`)
  return n
}

export function parseGlory(text: string): { glory: GloryCategory[]; immediate: ImmediateGlory[] } {
  const glory: GloryCategory[] = []
  const immediate: ImmediateGlory[] = []
  for (const token of text.split(/\s+/).filter(Boolean)) {
    if (token.startsWith('!')) {
      const m = /^!(progress|winTrade|tieTrade|liberateCity|takeArea|buildCity|artefact|liberateLandAdvanced|liberateLandAdvancedOther|liberateCityAdvancedOther|liberateLastArea|landConflictWon|seaConflictWon|winTradeAdvanced|tradeProgress|liberateCityValue|adjacentDiscard|assassinate)(\d+)$/.exec(token)
      if (!m) throw new Error(`Unknown immediate glory "${token}".`)
      immediate.push({ on: m[1] as ImmediateGlory['on'], glory: Number(m[2]) })
      continue
    }
    if (token === 'homeland') {
      glory.push({ kind: 'homeland' })
      continue
    }
    let m = /^(cities|ships|cavalry|land|artefacts|progress|money)([123])$/.exec(token)
    if (m) {
      glory.push({ kind: SIMPLE[m[1]], n: number(m[2], token) })
      continue
    }
    m = /^res:([a-z]+)$/.exec(token)
    if (m) {
      glory.push({ kind: 'resource', resource: m[1] as Resource })
      continue
    }
    m = /^area:([A-Za-z]+):(land|sea|all)([123])$/.exec(token)
    if (m) {
      glory.push({ kind: 'areas', region: m[1], areaKind: m[2] as 'land' | 'sea' | 'all', n: number(m[3], token) })
      continue
    }
    m = /^nonEuropean([123])(?::(land|sea|all))?$/.exec(token)
    if (m) {
      glory.push({ kind: 'nonEuropean', n: number(m[1], token), areaKind: (m[2] as 'land' | 'sea' | 'all' | undefined) ?? 'all' })
      continue
    }
    m = /^religion:([a-z]+)([123])$/.exec(token)
    if (m) {
      glory.push({ kind: 'religion', religion: m[1] as Religion, n: number(m[2], token) })
      continue
    }
    throw new Error(`Unknown glory token "${token}".`)
  }
  return { glory, immediate }
}
