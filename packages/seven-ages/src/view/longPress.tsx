// A long press is a hover on a touch screen (Lior, 13 Dec 2026: "Long
// pressing buttons is like hovering them"). The table's tooltips open on the
// mouse — React onMouseMove / onMouseEnter, and a button's `title` — and a
// phone sends no such events while a finger rests. So, under the table's
// root: a finger held still for LONG_MS on something sends it the mouse
// events a pointer resting there would (mouseover, then mousemove at the
// finger), and a button's `title`, if nothing else opened, shows as a small
// bubble. Letting go keeps it up to be read; the next touch anywhere sends the
// mouseout that closes it. The click the browser would send on release is
// swallowed, so a long press never presses the button, and the browser's own
// long-press menu (copy, open link…) stays shut; the table is unselectable
// (but its text boxes), so a hold never starts a text selection either
// (./table/MapTable.tsx). The popup opens where the finger doesn't hide it:
// above the bottom panel when the press is in it, else above the finger
// (../tooltip.tsx setTouchPlacement).

import { useEffect, useState, type ReactNode, type RefObject } from 'react'
import { setTouchPlacement, Tooltip } from './tooltip.tsx'

const LONG_MS = 450
const SLOP = 10

/** Long press = hover under `root` (touch only; a mouse is untouched). Returns the title bubble to render. */
export function useLongPressHover(root: RefObject<HTMLElement | null>): ReactNode {
  const [bubble, setBubble] = useState<{ x: number; y: number; text: string } | null>(null)
  useEffect(() => {
    const el = root.current
    if (!el) return
    let timer: ReturnType<typeof setTimeout> | null = null
    let start: { x: number; y: number; target: Element } | null = null
    let hovered: Element | null = null
    let swallow = false
    const mouse = (type: string, target: Element, x: number, y: number) =>
      target.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, view: window }))
    const unhover = () => {
      if (hovered) mouse('mouseout', hovered, 0, 0)
      hovered = null
      setBubble(null)
      setTouchPlacement(null)
    }
    const cancel = () => {
      if (timer) clearTimeout(timer)
      timer = null
      start = null
    }
    const onStart = (e: TouchEvent) => {
      unhover()
      cancel()
      swallow = false
      if (e.touches.length !== 1 || !(e.target instanceof Element)) return
      const p = e.touches[0]
      start = { x: p.clientX, y: p.clientY, target: e.target }
      timer = setTimeout(() => {
        if (!start) return
        const { x, y, target } = start
        timer = null
        swallow = true
        hovered = target
        const panel = target.closest('section[aria-label="Panel"]')
        setTouchPlacement({ x, y, above: panel ? panel.getBoundingClientRect().top : y - 30 })
        const before = document.body.childElementCount
        mouse('mouseover', target, x, y)
        mouse('mousemove', target, x, y)
        // Nothing opened (no portal tooltip appeared): the title, if there is one.
        const titled = target.closest('[title]')
        const text = titled?.getAttribute('title')
        if (text)
          setTimeout(() => {
            if (hovered === target && document.body.childElementCount === before) setBubble({ x, y, text })
          }, 60)
      }, LONG_MS)
    }
    const onMove = (e: TouchEvent) => {
      if (!start || !timer) return
      const p = e.touches[0]
      if (Math.hypot(p.clientX - start.x, p.clientY - start.y) > SLOP) cancel()
    }
    const onEnd = (e: TouchEvent) => {
      if (timer) return cancel()
      // After a long press: no mousedown / click from the browser (a mousedown would shut the tooltip it opened).
      if (swallow && e.cancelable) e.preventDefault()
    }
    const onClick = (e: MouseEvent) => {
      if (!swallow) return
      swallow = false
      e.preventDefault()
      e.stopPropagation()
    }
    const onMenu = (e: Event) => {
      if (swallow || timer) e.preventDefault()
    }
    el.addEventListener('touchstart', onStart, { passive: true })
    el.addEventListener('touchmove', onMove, { passive: true })
    el.addEventListener('touchend', onEnd, { passive: false })
    el.addEventListener('touchcancel', cancel)
    el.addEventListener('click', onClick, true)
    el.addEventListener('contextmenu', onMenu)
    return () => {
      cancel()
      setTouchPlacement(null)
      el.removeEventListener('touchstart', onStart)
      el.removeEventListener('touchmove', onMove)
      el.removeEventListener('touchend', onEnd)
      el.removeEventListener('touchcancel', cancel)
      el.removeEventListener('click', onClick, true)
      el.removeEventListener('contextmenu', onMenu)
    }
  }, [root])
  return bubble ? (
    <Tooltip x={bubble.x} y={bubble.y}>
      <div className="max-w-64 rounded border border-neutral-700 bg-neutral-950/95 px-2 py-1 text-xs text-neutral-200 shadow-xl">{bubble.text}</div>
    </Tooltip>
  ) : null
}
