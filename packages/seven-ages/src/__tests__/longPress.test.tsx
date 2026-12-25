// A long press's popup stays up when the finger lifts, until the next touch (Lior, 25 Dec 2026).
import { act, fireEvent, render, screen } from '@testing-library/react'
import { useRef, useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useLongPressHover } from '../view/longPress.tsx'

function Page({ onPress }: { onPress: () => void }) {
  const root = useRef<HTMLDivElement>(null)
  const tip = useLongPressHover(root)
  const [open, setOpen] = useState(false)
  return (
    <>
      <div ref={root}>
        <button type="button" onMouseMove={() => setOpen(true)} onMouseLeave={() => setOpen(false)} onMouseDown={() => setOpen(false)} onClick={onPress}>
          Trade
        </button>
        {open && <p>popup</p>}
        {tip}
      </div>
      <p>elsewhere</p>
    </>
  )
}

const touches = [{ clientX: 20, clientY: 20 }]

/** Holds the button, lifts the finger, and sends the mouse events a phone may make up for it. */
function longPress(button: HTMLElement) {
  fireEvent.touchStart(button, { touches })
  act(() => void vi.advanceTimersByTime(500))
  fireEvent.touchEnd(button, { touches: [] })
  fireEvent.mouseMove(button)
  fireEvent.mouseDown(button)
  fireEvent.mouseUp(button)
  fireEvent.click(button)
  fireEvent.mouseOut(button, { relatedTarget: document.body })
}

describe('a long press', () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => void vi.useRealTimers())

  it('keeps its popup when the finger lifts, and never presses the button', () => {
    const onPress = vi.fn()
    render(<Page onPress={onPress} />)
    const button = screen.getByRole('button')
    longPress(button)
    expect(screen.getByText('popup')).toBeInTheDocument()
    expect(onPress).not.toHaveBeenCalled()
  })

  it('closes on the next touch, which presses as usual', () => {
    const onPress = vi.fn()
    render(<Page onPress={onPress} />)
    const button = screen.getByRole('button')
    longPress(button)
    fireEvent.touchStart(button, { touches })
    expect(screen.queryByText('popup')).toBeNull()
    fireEvent.touchEnd(button, { touches: [] })
    fireEvent.mouseDown(button)
    fireEvent.click(button)
    expect(onPress).toHaveBeenCalledTimes(1)
  })

  it('closes on a touch outside the table', () => {
    render(<Page onPress={() => {}} />)
    longPress(screen.getByRole('button'))
    fireEvent.touchStart(screen.getByText('elsewhere'), { touches })
    expect(screen.queryByText('popup')).toBeNull()
  })
})
