import { afterEach, describe, expect, it } from 'vitest'
import { randomUuid } from '../randomUuid'

const V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

describe('randomUuid', () => {
  afterEach(() => void delete (crypto as { randomUUID?: unknown }).randomUUID)

  it('gives a version 4 UUID', () => {
    expect(randomUuid()).toMatch(V4)
  })

  it('still gives one where crypto.randomUUID is missing (plain http)', () => {
    Object.defineProperty(crypto, 'randomUUID', { value: undefined, configurable: true })
    expect(typeof crypto.randomUUID).toBe('undefined')
    const ids = new Set(Array.from({ length: 50 }, () => randomUuid()))
    expect(ids.size).toBe(50)
    for (const id of ids) expect(id).toMatch(V4)
  })
})
