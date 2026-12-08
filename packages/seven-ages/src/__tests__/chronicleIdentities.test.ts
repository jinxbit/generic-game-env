import { describe, expect, it } from 'vitest'
import { simplestMove } from '../bots.ts'
import { chronicleExport } from '../chronicle.ts'
import { articleRequest } from '../chronicleAI.ts'
import type { FeedRecord, NarrativeFeed } from '../chronicleFeed.ts'
import { narrativeFeed } from '../chronicleFeed.ts'
import { CHRONICLE_GUIDE } from '../chronicleGuide.ts'
import { IDENTITIES_ROLLED, IDENTITY_GUIDE, originsOf, peopleIdentities, rolledIdentities } from '../chronicleIdentities.ts'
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

describe('how an empire entered play', () => {
  const rec = (i: number, diff: FeedRecord['diff'], takenBack?: true, turn = 1): FeedRecord => ({ i, turn, phase: null, actor: 'p1', action: {}, narration: [], events: [], diff, entities: [], at: '', ...(takenBack ? { takenBack } : {}) })
  const feed = (records: FeedRecord[]): NarrativeFeed => ({ records, leaders: {} as NarrativeFeed['leaders'], empireNames: {}, problem: null })

  it('reads empty land, a living people’s land and a fallen people’s land', () => {
    const origins = originsOf(feed([
      rec(0, { empires: { rose: ['e1'] }, control: [{ area: 'a', from: null, to: 'e1' }, { area: 'b', from: null, to: 'e1' }] }),
      rec(1, { empires: { rose: ['e2'] }, control: [{ area: 'b', from: 'e1', to: 'e2' }, { area: 'c', from: null, to: 'e2' }] }),
      // e1 falls; its area a is left empty, then e3 rises on it.
      rec(2, { empires: { fell: ['e1'] }, control: [{ area: 'a', from: 'e1', to: null }] }),
      rec(3, { empires: { rose: ['e3'] }, control: [{ area: 'a', from: null, to: 'e3' }, { area: 'c', from: 'e2', to: 'e3' }] }),
      // Undone: ignored.
      rec(4, { empires: { rose: ['e4'] }, control: [{ area: 'c', from: 'e3', to: 'e4' }] }, true),
      // Rises with no areas, builds and conquers later that turn; next turn's conquest doesn't count.
      rec(5, { empires: { rose: ['e5'] } }, undefined, 2),
      rec(6, { control: [{ area: 'd', from: null, to: 'e5' }] }, undefined, 2),
      rec(7, { control: [{ area: 'c', from: 'e3', to: 'e5' }] }, undefined, 2),
      rec(8, { control: [{ area: 'b', from: 'e2', to: 'e5' }] }, undefined, 3),
    ]))
    expect(origins.get('e5')).toEqual({ kind: 'taken', from: 'e3', areas: ['c'] })
    expect(origins.get('e1')).toEqual({ kind: 'empty' })
    expect(origins.get('e2')).toEqual({ kind: 'taken', from: 'e1', areas: ['b'] })
    expect(origins.get('e3')).toEqual({ kind: 'fallen', from: 'e1', areas: ['a'] })
    expect(origins.has('e4')).toBe(false)
  })
})

describe('identities in a CE game', () => {
  let s: GameState = newGame({ players: 3, seed: 5, options: { map: 'ce', cardSets: ['ce'] } })
  for (let i = 0; i < 400 && s.status === 'active'; i++) s = play(s, simplestMove(s, 5), 5000 + i)
  const feed = narrativeFeed(s)
  const peoples = peopleIdentities(s, feed)

  it('gives every CE empire two identities and an origin', () => {
    const ids = [...Object.keys(s.game.empires), ...s.game.fallen.map((e) => e.id)]
    expect(peoples.map((p) => p.empireId).sort()).toEqual([...new Set(ids)].sort())
    for (const p of peoples) {
      expect(p.identities).toHaveLength(2)
      expect(p.origin).not.toBeNull()
    }
  })

  it('makes an heir of a fallen people’s land inherit its first identity', () => {
    for (const p of peoples.filter((x) => x.origin?.kind === 'fallen')) {
      const from = peoples.find((x) => x.empireId === (p.origin as { from: string }).from)!
      expect(p.identities[0]).toMatchObject({ id: from.identities[0].id, inheritedFrom: from.empireId })
    }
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
    expect(peopleIdentities(play(off, { type: 'CHRONICLE_SETTINGS', playerId: 'p1', identities: true }), feed)).toEqual(peoples)
    expect(peopleIdentities(off, feed)).toEqual([])
    const brief = chronicleExport(off, { feed })
    expect(brief).not.toContain('Who the peoples are')
    expect(brief).not.toContain(IDENTITY_GUIDE)
    expect(articleRequest(off, `empire:${peoples[0].empireId}`, { feed }).prompt).not.toContain(`## Who the ${peoples[0].name} are`)
  })
})
