// The annals ledger arrives as changes by section and is merged
// (chronicleAnnals.ts mergeLedger): rewriting the whole ledger every round
// made a long game's annals replies too slow to finish.
import { describe, expect, it } from 'vitest'
import { ANNALS_LEDGER_TEMPLATE, mergeLedger, parseAnnalsReply } from '../chronicleAnnals.ts'
import { fullAnnalsState } from './annalsFixture.ts'

describe('merging the ledger’s changes', () => {
  it('adds lines under their section, replaces a line by its id, and adds unknown sections', () => {
    const base = mergeLedger(ANNALS_LEDGER_TEMPLATE, { Names: ['`char:a` A, a ford', '`char:b` B, a hill'], Calendar: ['Turn 1: c. 1800 BC'] })
    const next = mergeLedger(base, { Names: ['- `char:a` A, a ford town, burnt in 1780 BC', '`char:c` C'], Lenses: ['salt'] })
    const names = next.slice(next.indexOf('### Names'), next.indexOf('### Translations'))
    expect(names).toContain('- `char:a` A, a ford town, burnt in 1780 BC')
    expect(names).not.toContain('A, a ford\n')
    expect(names.indexOf('`char:b`')).toBeLessThan(names.indexOf('`char:c`'))
    expect(next.slice(next.indexOf('### Calendar'), next.indexOf('### Names'))).toContain('- Turn 1: c. 1800 BC')
    expect(next.trimEnd().endsWith('### Lenses\n- salt')).toBe(true)
    expect(mergeLedger(next, { Calendar: ['Turn 1: c. 1800 BC'] })).toBe(next)
  })

  it('reads a reply whose ledger is its changes, keeping the whole ledger on the action', async () => {
    const s = await fullAnnalsState()
    const through = s.game.annalsThroughEvent!
    const old = s.game.annalsLedger!
    const parsed = parseAnnalsReply('```json\n' + JSON.stringify({ entries: [], ledger: { Threads: ['the salt road stays shut'] } }) + '\n```', s, through)
    expect(parsed.ledger!.startsWith(old.trimEnd().slice(0, 200))).toBe(true)
    expect(parsed.ledger).toContain('- the salt road stays shut')
    expect(parsed.ledger!.length).toBeGreaterThan(old.length)
    const whole = parseAnnalsReply('```json\n' + JSON.stringify({ entries: [], ledger: '### Names\n- x' }) + '\n```', s, through)
    expect(whole.ledger).toBe('### Names\n- x')
  })
})
