// The hand tray scrolls sideways with a plain mouse wheel (useWheelSideways.ts).

import { render } from '@testing-library/react'
import { useRef } from 'react'
import { describe, expect, it } from 'vitest'
import { useWheelSideways, wheelSideways } from '../view/table/useWheelSideways.ts'

function Row() {
  const ref = useRef<HTMLDivElement>(null)
  useWheelSideways(ref)
  return <div ref={ref} data-testid="row" />
}

const wheel = (init: WheelEventInit) => new WheelEvent('wheel', { cancelable: true, ...init })

describe('wheel scrolls a card row sideways', () => {
  it('turns a vertical wheel into a sideways move, in pixels', () => {
    const base = { deltaX: 0, deltaMode: 0, ctrlKey: false, metaKey: false }
    expect(wheelSideways({ ...base, deltaY: 100 }, 800)).toBe(100)
    expect(wheelSideways({ ...base, deltaY: -3, deltaMode: 1 }, 800)).toBe(-48)
    expect(wheelSideways({ ...base, deltaY: 1, deltaMode: 2 }, 800)).toBe(800)
    // A sideways swipe and Ctrl/⌘ + wheel (zoom) are left to the browser.
    expect(wheelSideways({ ...base, deltaX: 40, deltaY: 10 }, 800)).toBeNull()
    expect(wheelSideways({ ...base, deltaY: 100, ctrlKey: true }, 800)).toBeNull()
  })

  it('scrolls an overflowing row and keeps the wheel from scrolling anything else', () => {
    const { getByTestId } = render(<Row />)
    const el = getByTestId('row')
    Object.defineProperty(el, 'clientWidth', { value: 300 })
    Object.defineProperty(el, 'scrollWidth', { value: 1000 })
    const e = wheel({ deltaY: 120 })
    el.dispatchEvent(e)
    expect(el.scrollLeft).toBe(120)
    expect(e.defaultPrevented).toBe(true)
  })

  it('leaves the wheel alone when the row fits', () => {
    const { getByTestId } = render(<Row />)
    const el = getByTestId('row')
    Object.defineProperty(el, 'clientWidth', { value: 300 })
    Object.defineProperty(el, 'scrollWidth', { value: 300 })
    const e = wheel({ deltaY: 120 })
    el.dispatchEvent(e)
    expect(el.scrollLeft).toBe(0)
    expect(e.defaultPrevented).toBe(false)
  })
})
