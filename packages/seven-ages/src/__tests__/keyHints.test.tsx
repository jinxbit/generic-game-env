import { act, fireEvent, render } from '@testing-library/react'
import { useRef, useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { KEY_ORDER, keyHintsOn, setKeyHintsOn, useKeyHints } from '../view/keyHints.tsx'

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
    expect(KEY_ORDER.slice(0, 11)).toEqual([...'1234567890q'])
    expect(KEY_ORDER).not.toContain('h')
    expect(KEY_ORDER).not.toContain('k')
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

  it('keys only the summary of a closed <details>, and its content once opened', async () => {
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
    expect(getByText('More').getAttribute('data-key')).toBe('1')
    expect(getByText('Inner').hasAttribute('data-key')).toBe(false)
    ;(getByText('More').parentElement as HTMLDetailsElement).open = true
    await flush()
    await flush()
    expect(getByText('Inner').getAttribute('data-key')).toBe('2')
    key('2')
    expect(inner).toHaveBeenCalledTimes(1)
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
