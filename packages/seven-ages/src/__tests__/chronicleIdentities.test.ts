import { describe, expect, it } from 'vitest'
import { simplestMove } from '../bots.ts'
import { chronicleExport } from '../chronicle.ts'
import { articleRequest } from '../chronicleAI.ts'
import { narrativeFeed } from '../chronicleFeed.ts'
import { CHRONICLE_GUIDE } from '../chronicleGuide.ts'
import { IDENTITIES_ROLLED, IDENTITY_GUIDE, peopleIdentities, rolledIdentities } from '../chronicleIdentities.ts'
import { CE_ID_BASE } from '../data/cards/ce/index.ts'
import { identitiesOf } from '../data/identities/index.ts'
import type { GameState } from '../rules.ts'
import { newGame, play } from '../testing.ts'

const babylon = CE_ID_BASE + 3

describe('rolling identities', () => {
  it('rolls two distinct identities from the card’s menu, the same every time for the same game, card and empire', () => {
    const a = rolledIdentities('game_1', babylon, 'e1')
    expect(a).toHaveLength(IDENTITIES_ROLLED)
    expect(new Set(a.map((x) => x.id)).size).toBe(2)
    const menu = identitiesOf(babylon).map((x) => x.id)
    for (const x of a) expect(menu).toContain(x.id)
    expect(rolledIdentities('game_1', babylon, 'e1')).toEqual(a)
  })

  it('differs between games', () => {
    const rolls = new Set(Array.from({ length: 30 }, (_, i) => rolledIdentities(`game_${i}`, babylon, 'e1').map((x) => x.id).join('+')))
    expect(rolls.size).toBeGreaterThan(5)
  })

  it('rolls nothing for a card without a menu (the sample deck)', () => {
    expect(rolledIdentities('game_1', 3, 'e1')).toEqual([])
  })
})

describe('identities in a CE game', () => {
  let s: GameState = newGame({ players: 3, seed: 5, options: { map: 'ce', cardSets: ['ce'] } })
  for (let i = 0; i < 400 && s.status === 'active'; i++) s = play(s, simplestMove(s, 5), 5000 + i)
  const feed = narrativeFeed(s)
  const peoples = peopleIdentities(s)

  it('gives every CE empire its own two identities, with no inheritance', () => {
    const ids = [...Object.keys(s.game.empires), ...s.game.fallen.map((e) => e.id)]
    expect(peoples.map((p) => p.empireId).sort()).toEqual([...new Set(ids)].sort())
    const all = [...Object.values(s.game.empires), ...s.game.fallen]
    for (const p of peoples) {
      const e = all.find((x) => x.id === p.empireId)!
      expect(p.identities).toEqual(rolledIdentities(s.gameId, e.cardId, e.id))
      expect(p.identities).toHaveLength(2)
    }
    expect(IDENTITY_GUIDE).not.toMatch(/\b(heirs?|inherit\w*)\b/i)
    expect(chronicleExport(s, { feed })).not.toMatch(/inherited from|Rose on the land|Took its land from/)
  })

  it('puts them in the chapter brief and an empire’s article request', () => {
    const brief = chronicleExport(s, { feed })
    expect(brief).toContain('## Who the peoples are')
    for (const p of peoples) expect(brief).toContain(`**${p.identities[0].name}**`)
    const first = peoples[0]
    expect(articleRequest(s, `empire:${first.empireId}`, { feed }).prompt).toContain(`## Who the ${first.name} are`)
  })

  it('tells the chronicler how to use them in the brief, not in the shared guide', () => {
    expect(chronicleExport(s, { feed })).toContain(IDENTITY_GUIDE)
    expect(IDENTITY_GUIDE).toContain('### Story items')
    expect(IDENTITY_GUIDE).toContain('**Identities give a battle its why.**')
    expect(CHRONICLE_GUIDE).not.toContain('story items')
    expect(CHRONICLE_GUIDE).toContain('## People decide, and why')
  })

  it('turns off and on again in-game, completely', () => {
    const off = play(s, { type: 'CHRONICLE_SETTINGS', playerId: 'p2', identities: false })
    expect(() => play(off, { type: 'CHRONICLE_SETTINGS', playerId: 'p1', identities: false })).toThrow(/already off/)
    expect(peopleIdentities(play(off, { type: 'CHRONICLE_SETTINGS', playerId: 'p1', identities: true }))).toEqual(peoples)
    expect(peopleIdentities(off)).toEqual([])
    const brief = chronicleExport(off, { feed })
    expect(brief).not.toContain('Who the peoples are')
    expect(brief).not.toContain(IDENTITY_GUIDE)
    expect(articleRequest(off, `empire:${peoples[0].empireId}`, { feed }).prompt).not.toContain(`## Who the ${peoples[0].name} are`)
  })
})

describe('the identity core', () => {
  it('reads what a people prizes from its harvest glory, weightiest first', async () => {
    const { gloryCore } = await import('../chronicleIdentities.ts')
    const { ALL_CARDS } = await import('../data/cards/index.ts')
    const card = ALL_CARDS.find((c) => c.empire.glory.length >= 2)!
    const core = gloryCore(card.id)
    expect(core.length).toBeGreaterThan(0)
    for (const w of core) expect(w).not.toMatch(/\{|\}/)
    expect(gloryCore(-1)).toEqual([])
  })
})
