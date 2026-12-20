import { describe, expect, it } from 'vitest'
import { sameData } from '../view/useStable.ts'

describe('sameData (keeps the map drawing memoised)', () => {
  it('compares lists, records, sets and maps by content', () => {
    expect(sameData(['a', 'b'], ['a', 'b'])).toBe(true)
    expect(sameData(['a', 'b'], ['b', 'a'])).toBe(false)
    expect(sameData({ x: { text: '2 mp', tone: 'info' } }, { x: { text: '2 mp', tone: 'info' } })).toBe(true)
    expect(sameData({ x: { text: '2 mp' } }, { x: { text: '3 mp' } })).toBe(false)
    expect(sameData({ a: 1 }, { a: 1, b: undefined })).toBe(false)
    expect(sameData(new Set(['a']), new Set(['a']))).toBe(true)
    expect(sameData(new Map([['a', [1]]]), new Map([['a', [1]]]))).toBe(true)
    expect(sameData(new Map([['a', [1]]]), new Map([['a', [2]]]))).toBe(false)
    expect(sameData([], {})).toBe(false)
    expect(sameData(undefined, [])).toBe(false)
    const f = () => 1
    expect(sameData({ f }, { f })).toBe(true)
    expect(sameData({ f }, { f: () => 1 })).toBe(false)
  })
})
