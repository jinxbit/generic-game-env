import { act, fireEvent, render } from '@testing-library/react'
import { useRef, useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { INFO_KEYS, KEY_ORDER, keyBlocked, keyHintsOn, setKeyHintsOn, useKeyHints } from '../view/keyHints.tsx'

function Keyed({ children, on = true }: { children: React.ReactNode; on?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  useKeyHints(ref, on)
  return <div ref={ref}>{children}</div>
}

const flush = () => act(() => new Promise<void>((r) => requestAnimationFrame(() => r())))
const key = (k: string, target: Element | Window = window, init: KeyboardEventInit = {}) => fireEvent.keyDown(target, { key: k, ...init })

afterEach(() => {
  vi.restoreAllMocks()
  setKeyHintsOn(true)
})

describe('key hints', () => {
  it('badges the enabled buttons in reading order and presses one by its key', async () => {
    const a = vi.fn()
    const c = vi.fn()
    const { getByText } = render(
      <Keyed>
        <button onClick={a}>A</button>
        <button disabled>B</button>
        <button onClick={c}>C</button>
      </Keyed>,
    )
    await flush()
    expect(getByText('A').getAttribute('data-key')).toBe('1')
    expect(getByText('B').hasAttribute('data-key')).toBe(false)
    expect(getByText('C').getAttribute('data-key')).toBe('2')
    key('2')
    expect(c).toHaveBeenCalledTimes(1)
    expect(a).not.toHaveBeenCalled()
  })

  it('goes on to letters after 0, skipping H (the homeland key)', () => {
    expect(KEY_ORDER.slice(0, 11)).toEqual([...'1234567890'].map((d) => `Digit${d}`).concat('KeyQ'))
    expect(KEY_ORDER).not.toContain('KeyH')
    expect(KEY_ORDER).not.toContain('KeyK')
    expect(new Set(KEY_ORDER).size).toBe(KEY_ORDER.length)
  })

  it('gives a button the key it prefers, and the rest the free keys in order', async () => {
    const s = vi.fn()
    const { getByText } = render(
      <Keyed>
        <button>Plain</button>
        <button data-key-prefer="S" onClick={s}>Start</button>
        <button data-key-prefer="s">Second S</button>
        <button data-key-prefer="h">Wants H</button>
      </Keyed>,
    )
    await flush()
    expect(['Plain', 'Start', 'Second S', 'Wants H'].map((x) => getByText(x).getAttribute('data-key'))).toEqual(['1', 'S', '2', '3'])
    key('s')
    expect(s).toHaveBeenCalledTimes(1)
  })

  it('keys a higher priority region even when another mounts after it', async () => {
    function Prio({ children, priority }: { children: React.ReactNode; priority: number }) {
      const ref = useRef<HTMLDivElement>(null)
      useKeyHints(ref, true, priority)
      return <div ref={ref}>{children}</div>
    }
    const board = vi.fn()
    const { getByText, rerender } = render(
      <>
        <Prio priority={1}>
          <button onClick={board}>Board</button>
        </Prio>
      </>,
    )
    rerender(
      <>
        <Prio priority={1}>
          <button onClick={board}>Board</button>
        </Prio>
        <Keyed>
          <button>Orders</button>
        </Keyed>
      </>,
    )
    await flush()
    expect(getByText('Board').getAttribute('data-key')).toBe('1')
    expect(getByText('Orders').hasAttribute('data-key')).toBe(false)
    key('1')
    expect(board).toHaveBeenCalledTimes(1)
  })

  it('pins a section to a keyboard row, whatever sits above it, and the other rows skip that one even while it is empty', async () => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      const y = Number(this.dataset.y ?? 0)
      return { left: 0, right: 40, top: y, bottom: y + 20, x: 0, y, width: 40, height: 20, toJSON: () => ({}) } as DOMRect
    })
    // The battle board's zones: front line on the digits, held back on Z X C, even when the front line is empty.
    const { getByText, rerender } = render(
      <Keyed>
        <div data-key-row="0" />
        <div data-key-row="1" />
        <div data-key-row="3">
          <button data-y="40">Held 1</button>
          <button data-y="40">Held 2</button>
        </div>
        <button data-y="80">Commit</button>
      </Keyed>,
    )
    await flush()
    expect(['Held 1', 'Held 2', 'Commit'].map((x) => getByText(x).getAttribute('data-key'))).toEqual(['Z', 'X', 'A'])
    rerender(
      <Keyed>
        <div data-key-row="0">
          <button data-y="0">Front</button>
        </div>
        <div data-key-row="1" />
        <div data-key-row="3">
          <button data-y="40">Held 1</button>
          <button data-y="40">Held 2</button>
        </div>
        <button data-y="80">Commit</button>
      </Keyed>,
    )
    await flush()
    expect(['Front', 'Held 1', 'Held 2', 'Commit'].map((x) => getByText(x).getAttribute('data-key'))).toEqual(['1', 'Z', 'X', 'A'])
  })

  it('follows the layout on screen: row 1 takes 1 2 3, row 2 Q W E, row 3 A S D', async () => {
    // Three rows of buttons, given as data-x / data-y; the rects are what the browser would report.
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      const x = Number(this.dataset.x ?? 0)
      const y = Number(this.dataset.y ?? 0)
      return { left: x, right: x + 40, top: y, bottom: y + 20, x, y, width: 40, height: 20, toJSON: () => ({}) } as DOMRect
    })
    const press = vi.fn()
    const { getByText } = render(
      <Keyed>
        <button data-x="100" data-y="0">B</button>
        <button data-x="0" data-y="2">A</button>
        <button data-x="0" data-y="40">C</button>
        <button data-x="50" data-y="40" data-key-prefer="w">Wants W</button>
        <button data-x="100" data-y="40" onClick={press}>D</button>
        <button data-x="0" data-y="80">E</button>
        <button data-x="0" data-y="80" data-key-prefer="s">Wants S</button>
      </Keyed>,
    )
    await flush()
    const badge = (x: string) => getByText(x).getAttribute('data-key')
    expect(['A', 'B', 'C', 'Wants W', 'D', 'E', 'Wants S'].map(badge)).toEqual(['1', '2', 'Q', 'W', 'E', 'A', 'S'])
    key('e')
    expect(press).toHaveBeenCalledTimes(1)
  })

  it('Enter presses the button that sends the plan, not while typing', async () => {
    const send = vi.fn()
    const { getByText, getByRole } = render(
      <Keyed>
        <button>Choice</button>
        <textarea aria-label="note" />
        <div data-key-submit>
          <button onClick={send}>Finish building</button>
          <button>Clear</button>
        </div>
      </Keyed>,
    )
    await flush()
    expect(getByText('Finish building').hasAttribute('data-key-enter')).toBe(true)
    expect(getByText('Clear').hasAttribute('data-key-enter')).toBe(false)
    key('Enter', getByRole('textbox'), { code: 'Enter' })
    expect(send).not.toHaveBeenCalled()
    key('Enter', window, { code: 'Enter' })
    expect(send).toHaveBeenCalledTimes(1)
    // Enter on another focused button is that button's own: the plan is not sent.
    key('Enter', getByText('Clear'), { code: 'Enter' })
    key('Enter', getByText('Choice'), { code: 'Enter' })
    expect(send).toHaveBeenCalledTimes(1)
    // On the send button itself it sends, once.
    key('Enter', getByText('Finish building'), { code: 'Enter' })
    expect(send).toHaveBeenCalledTimes(2)
  })

  it('tells the map when a key is not its to take: typing, modifiers, a modal window, already handled', () => {
    const at = (init: KeyboardEventInit, target: EventTarget = document.body) => {
      const e = new KeyboardEvent('keydown', { key: 'ArrowLeft', cancelable: true, ...init })
      Object.defineProperty(e, 'target', { value: target })
      return keyBlocked(e)
    }
    expect(at({})).toBe(false)
    expect(at({ ctrlKey: true })).toBe(true)
    expect(at({}, document.createElement('textarea'))).toBe(true)
    const modal = document.createElement('div')
    modal.setAttribute('aria-modal', 'true')
    document.body.appendChild(modal)
    expect(at({})).toBe(true)
    modal.remove()
    const handled = new KeyboardEvent('keydown', { key: 'ArrowLeft', cancelable: true })
    handled.preventDefault()
    expect(keyBlocked(handled)).toBe(true)
    // No information key is a zoom key on a US keyboard either.
    expect(INFO_KEYS).not.toContain('Equal')
    expect(INFO_KEYS).not.toContain('Minus')
  })

  it('switched off, shows no badges and presses nothing; remembered in this browser', async () => {
    const a = vi.fn()
    const { getByText } = render(
      <Keyed>
        <button onClick={a}>A</button>
      </Keyed>,
    )
    await flush()
    expect(getByText('A').getAttribute('data-key')).toBe('1')
    act(() => setKeyHintsOn(false))
    await flush()
    expect(getByText('A').hasAttribute('data-key')).toBe(false)
    key('1')
    expect(a).not.toHaveBeenCalled()
    expect(localStorage.getItem('seven-ages:keyHints')).toBe('0')
    expect(keyHintsOn()).toBe(false)
    act(() => setKeyHintsOn(true))
    await flush()
    expect(getByText('A').getAttribute('data-key')).toBe('1')
    key('1')
    expect(a).toHaveBeenCalledTimes(1)
  })

  it('ignores keys while typing, with modifiers, and under a modal window', async () => {
    const a = vi.fn()
    const { getByRole, rerender } = render(
      <Keyed>
        <button onClick={a}>A</button>
        <textarea aria-label="note" />
      </Keyed>,
    )
    await flush()
    key('1', getByRole('textbox'))
    key('1', window, { ctrlKey: true })
    expect(a).not.toHaveBeenCalled()
    rerender(
      <>
        <Keyed>
          <button onClick={a}>A</button>
        </Keyed>
        <section role="dialog" aria-modal="true" />
      </>,
    )
    key('1')
    expect(a).not.toHaveBeenCalled()
  })

  it('gives folds no key, and keys what a <details> shows once opened', async () => {
    const inner = vi.fn()
    const { getByText } = render(
      <Keyed>
        <details>
          <summary>More</summary>
          <button onClick={inner}>Inner</button>
        </details>
      </Keyed>,
    )
    await flush()
    expect(getByText('More').hasAttribute('data-key')).toBe(false)
    expect(getByText('Inner').hasAttribute('data-key')).toBe(false)
    ;(getByText('More').parentElement as HTMLDetailsElement).open = true
    await flush()
    await flush()
    expect(getByText('Inner').getAttribute('data-key')).toBe('1')
    key('1')
    expect(inner).toHaveBeenCalledTimes(1)
  })

  it('splits main buttons from information buttons, which take [ ] ; on a dimmer badge, and folds from both', async () => {
    const stats = vi.fn()
    const { getByText } = render(
      <Keyed>
        <section data-key-role="info">
          <button onClick={stats}>Glory stats</button>
          <button role="tab">Tab</button>
        </section>
        <button>Start</button>
        <button aria-expanded="false">Collapse the plan</button>
        <button data-key-role="none">Chrome</button>
        <button>Lock in</button>
      </Keyed>,
    )
    await flush()
    const at = (x: string) => [getByText(x).getAttribute('data-key'), getByText(x).getAttribute('data-key-kind')]
    expect(at('Glory stats')).toEqual(['[', 'info'])
    expect(at('Tab')).toEqual([']', 'info'])
    expect(at('Start')).toEqual(['1', 'main'])
    expect(at('Lock in')).toEqual(['2', 'main'])
    expect(getByText('Collapse the plan').hasAttribute('data-key')).toBe(false)
    expect(getByText('Chrome').hasAttribute('data-key')).toBe(false)
    key('[', window, { code: 'BracketLeft' })
    expect(stats).toHaveBeenCalledTimes(1)
  })

  it('goes by the physical key, whatever the layout types', async () => {
    const q = vi.fn()
    const { getByText } = render(
      <Keyed>
        <button data-x="0" data-y="0">Top</button>
        <button data-x="0" data-y="40" onClick={q}>Second row</button>
      </Keyed>,
    )
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      const y = Number(this.dataset.y ?? 0)
      return { left: 0, right: 40, top: y, bottom: y + 20, x: 0, y, width: 40, height: 20, toJSON: () => ({}) } as DOMRect
    })
    await flush()
    expect(getByText('Second row').getAttribute('data-key')).toBe('Q')
    // A Hebrew layout types ⁄ on the Q key: the key still presses the button.
    key('/', window, { code: 'KeyQ' })
    expect(q).toHaveBeenCalledTimes(1)
  })

  it('Shift + key shows the button’s tooltip instead of pressing it, until Shift is let go', async () => {
    const press = vi.fn()
    const hover = vi.fn()
    const leave = vi.fn()
    const { getByText } = render(
      <Keyed>
        <button title="Start: found an empire (2 left)" onClick={press} onMouseMove={hover} onMouseLeave={leave}>
          S
        </button>
      </Keyed>,
    )
    await flush()
    key('S', window, { code: 'Digit1', shiftKey: true })
    expect(press).not.toHaveBeenCalled()
    expect(hover).toHaveBeenCalledTimes(1)
    expect(document.querySelector('[role="tooltip"]')?.textContent).toBe('Start: found an empire (2 left)')
    fireEvent.keyUp(window, { key: 'Shift', code: 'ShiftLeft' })
    expect(leave).toHaveBeenCalledTimes(1)
    expect(document.querySelector('[role="tooltip"]')).toBeNull()
    expect(getByText('S').getAttribute('data-key')).toBe('1')
  })

  it('re-keys when buttons come and go', async () => {
    function Toggle() {
      const [more, setMore] = useState(false)
      return (
        <Keyed>
          {more && <button>New</button>}
          <button onClick={() => setMore(true)}>Show</button>
        </Keyed>
      )
    }
    const { getByText } = render(<Toggle />)
    await flush()
    key('1')
    await flush()
    await flush()
    expect(getByText('New').getAttribute('data-key')).toBe('1')
    expect(getByText('Show').getAttribute('data-key')).toBe('2')
  })

  it('gives the keys to the region opened last, and back when it closes', async () => {
    const under = vi.fn()
    const over = vi.fn()
    const { getByText, rerender } = render(
      <>
        <Keyed>
          <button onClick={under}>Under</button>
        </Keyed>
        <Keyed>
          <button onClick={over}>Over</button>
        </Keyed>
      </>,
    )
    await flush()
    expect(getByText('Under').hasAttribute('data-key')).toBe(false)
    key('1')
    expect(over).toHaveBeenCalledTimes(1)
    expect(under).not.toHaveBeenCalled()
    rerender(
      <>
        <Keyed>
          <button onClick={under}>Under</button>
        </Keyed>
      </>,
    )
    await flush()
    expect(getByText('Under').getAttribute('data-key')).toBe('1')
    key('1')
    expect(under).toHaveBeenCalledTimes(1)
  })
})
