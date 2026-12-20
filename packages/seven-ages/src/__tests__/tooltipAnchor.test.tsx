// A hover popup closes when the button it was shown for goes away: a pressed
// button that disappears sends no mouseleave, so the popup used to stay until
// the whole panel changed (view/tooltip.tsx useAnchorGone).

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { anchorShown, Tooltip } from '../view/tooltip.tsx'

afterEach(cleanup)

function Panel() {
  const [shown, setShown] = useState(true)
  const [at, setAt] = useState<{ x: number; y: number; anchor: Element } | null>(null)
  return (
    <div>
      {shown && (
        <button onMouseMove={(e) => setAt({ x: e.clientX, y: e.clientY, anchor: e.currentTarget })} onMouseLeave={() => setAt(null)} onClick={() => setShown(false)}>
          Press
        </button>
      )}
      {at && (
        <Tooltip x={at.x} y={at.y} anchor={at.anchor} onGone={() => setAt(null)}>
          <div role="tooltip">the popup</div>
        </Tooltip>
      )}
      <span data-testid="state">{at ? 'open' : 'shut'}</span>
    </div>
  )
}

describe('a popup and its button', () => {
  it('closes when the button is pressed and disappears', async () => {
    render(<Panel />)
    fireEvent.mouseMove(screen.getByText('Press'), { clientX: 10, clientY: 10 })
    expect(screen.getByRole('tooltip')).toBeInTheDocument()
    fireEvent.click(screen.getByText('Press'))
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0))
    })
    expect(screen.queryByRole('tooltip')).toBeNull()
    expect(screen.getByTestId('state').textContent).toBe('shut')
  })

  it('stays while the button is there', async () => {
    render(<Panel />)
    fireEvent.mouseMove(screen.getByText('Press'), { clientX: 10, clientY: 10 })
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0))
    })
    expect(screen.getByRole('tooltip')).toBeInTheDocument()
  })

  it('counts a display: contents wrapper by what it holds', () => {
    const wrap = document.createElement('span')
    wrap.style.display = 'contents'
    const inner = document.createElement('button')
    wrap.appendChild(inner)
    document.body.appendChild(wrap)
    expect(anchorShown(wrap)).toBe(true)
    inner.remove()
    expect(anchorShown(wrap)).toBe(false)
    wrap.textContent = 'text'
    expect(anchorShown(wrap)).toBe(true)
    wrap.hidden = true
    expect(anchorShown(wrap)).toBe(false)
    wrap.remove()
  })
})
