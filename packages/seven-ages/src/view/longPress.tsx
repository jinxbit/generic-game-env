// A long press is a hover on a touch screen (Lior, 13 Dec 2026: "Long
// pressing buttons is like hovering them"). The table's tooltips open on the
// mouse — React onMouseMove / onMouseEnter, and a button's `title` — and a
// phone sends no such events while a finger rests. So, under the table's
// root: a finger held still for LONG_MS on something sends it the mouse
// events a pointer resting there would (mouseover, then mousemove at the
// finger), and a button's `title`, if nothing else opened, shows as a small
// bubble. Letting go keeps it up to be read; the next touch sends the
// mouseout that closes it. The click the browser would send on release is
// swallowed, so a long press never presses the button, and so are the mouse
// events a phone may make up on release (Safari's mousemove, mousedown… for
// the lifted finger): each of them closes a tooltip, and on Lior's phone the
// popups shut as the finger lifted (25 Dec 2026). The browser's own
// long-press menu (copy, open link…) stays shut; the table is unselectable
// (but its text boxes), so a hold never starts a text selection either
// (./table/MapTable.tsx). The popup opens where the finger doesn't hide it:
// above the bottom panel when the press is in it, else above the finger
// (./tooltip.tsx setTouchPlacement).
//
// Popups nest (Lior, 26 Dec 2026: "When a pop up is open, allow long holding a
// section of it for a nested pop up"). Holding something in a popup a long
// press opened, or in a full-screen preview (./table/PanelPreview.tsx, marked
// `data-press-zone`), opens its popup over it, to any depth: `levels` is the
// stack of what is held open, and a popup carries its place in it
// (`data-press-level`, ./tooltip.tsx). A touch in a popup closes the ones over
// it; a tap on the top one closes just that one, a drag scrolls it. In a
// preview a tap closes the popups first and the preview only when there are
// none. A touch on the table closes them all, and presses what it touches.
// Controls marked `data-press-live` in a popup (./table/ReactionAsk.tsx) are
// pressed by a tap, which leaves the popup open, unless the tap closed one over it.

import { useEffect, useState, type ReactNode, type RefObject } from 'react'
import { setTouchPlacement, Tooltip, type TouchPlacement } from './tooltip.tsx'

const LONG_MS = 450
const SLOP = 10
/** The mouse events a phone may send for a lifted finger (the click is dealt with apart). */
const MADE_UP = ['mouseover', 'mouseout', 'mousemove', 'mousedown', 'mouseup'] as const

/** What a long press holds open: the element hovered, and the popup it is in (null: the table or a preview). */
type Level = { target: Element; from: Element | null; place: TouchPlacement }
type Bubble = { x: number; y: number; text: string; level: number }

/** Long press = hover under `root`, in the popups it opens and in the previews (touch only; a mouse is untouched). Returns the title bubbles to render. */
export function useLongPressHover(root: RefObject<HTMLElement | null>): ReactNode {
  const [bubbles, setBubbles] = useState<Bubble[]>([])
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null
    let start: { x: number; y: number; target: Element; popup: Element | null } | null = null
    // While any is open, only this hook's own mouse events reach the page (until the touch that closes the last).
    const levels: Level[] = []
    let swallow = false
    let sending = false
    /** The popup a touch began on, to close if it turns out a tap. */
    let tapped: number | null = null
    const popupOf = (el: Element) => el.closest('[data-press-level]')
    const zoneOf = (el: Element) => root.current?.contains(el) || el.closest('[data-press-level], [data-press-zone]')
    const mouse = (type: string, target: Element, x: number, y: number, relatedTarget: Element | null) => {
      sending = true
      target.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, relatedTarget }))
      sending = false
    }
    /** Closes every popup past the first `keep`, the top one first. */
    const closeTo = (keep: number) => {
      if (levels.length <= keep) return
      while (levels.length > keep) {
        const { target, from } = levels.pop()!
        // Out to the popup it is in, not out of the page: React would tell that popup's own anchor the mouse left it too.
        mouse('mouseout', target, 0, 0, from)
      }
      setBubbles((all) => all.filter((b) => b.level <= keep))
      setTouchPlacement(levels.at(-1)?.place ?? null)
    }
    const cancel = () => {
      if (timer) clearTimeout(timer)
      timer = null
      start = null
    }
    const hold = () => {
      timer = null
      if (!start?.target.isConnected) return
      const { x, y, target, popup } = start
      swallow = true
      tapped = null
      const panel = target.closest('section[aria-label="Panel"]')
      const place: TouchPlacement = { x, y, above: panel ? panel.getBoundingClientRect().top : y - 30, level: levels.length + 1 }
      const level = { target, from: popup, place }
      levels.push(level)
      setTouchPlacement(place)
      const before = document.body.childElementCount
      if (popup) mouse('mouseout', popup, x, y, target)
      mouse('mouseover', target, x, y, popup)
      mouse('mousemove', target, x, y, null)
      // Nothing opened (no portal tooltip appeared): the title, if there is one.
      const text = target.closest('[title]')?.getAttribute('title')
      if (text)
        setTimeout(() => {
          if (levels.at(-1) === level && document.body.childElementCount === before) setBubbles((all) => [...all, { x, y, text, level: place.level }])
        }, 60)
    }
    const onStart = (e: TouchEvent) => {
      cancel()
      swallow = false
      tapped = null
      const target = e.target instanceof Element ? e.target : null
      const popup = target && popupOf(target)
      const own = popup ? Number(popup.getAttribute('data-press-level')) : 0
      // Read before closing: React takes them off the page a moment later.
      const over = [...document.querySelectorAll('[data-press-level]')].some((el) => Number(el.getAttribute('data-press-level')) > own)
      closeTo(own)
      if (!target || !zoneOf(target)) return
      if (popup) {
        // Only marked controls in a popup can be pressed; a tap elsewhere closes it, unless this touch closed one over it.
        swallow = over || !target.closest('[data-press-live]')
        if (swallow && !over) tapped = own
      } else if (over && !root.current?.contains(target)) swallow = true
      if (e.touches.length !== 1) return void (tapped = null)
      const p = e.touches[0]
      start = { x: p.clientX, y: p.clientY, target, popup }
      timer = setTimeout(hold, LONG_MS)
    }
    const onMove = (e: TouchEvent) => {
      if (!start || !timer) return
      const p = e.touches[0]
      if (Math.hypot(p.clientX - start.x, p.clientY - start.y) <= SLOP) return
      cancel()
      tapped = null
    }
    const onCancel = () => {
      cancel()
      tapped = null
    }
    const onEnd = (e: TouchEvent) => {
      if (timer) cancel()
      // After a long press: no mousedown / click from the browser (a mousedown would shut the tooltip it opened).
      if (swallow && e.cancelable) e.preventDefault()
      if (tapped !== null) closeTo(tapped - 1)
      tapped = null
    }
    const onClick = (e: MouseEvent) => {
      if (!swallow || !(e.target instanceof Element) || !zoneOf(e.target)) return
      swallow = false
      e.preventDefault()
      e.stopPropagation()
    }
    const onMadeUpMouse = (e: Event) => {
      if (!levels.length || sending) return
      e.preventDefault() // No focus change either: a popup may close on blur.
      e.stopPropagation()
    }
    // A new press is no longer the held finger's; a real mouse on a device that has both takes over.
    const onPointerDown = () => (swallow = false)
    const onAnyPointer = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') closeTo(0)
    }
    const onMenu = (e: Event) => {
      if ((swallow || timer) && e.target instanceof Element && zoneOf(e.target)) e.preventDefault()
    }
    // On the window: popups and previews are drawn outside the table, on the page's body.
    window.addEventListener('touchstart', onStart, { capture: true, passive: true })
    window.addEventListener('touchmove', onMove, { capture: true, passive: true })
    window.addEventListener('touchend', onEnd, { capture: true, passive: false })
    window.addEventListener('touchcancel', onCancel, true)
    window.addEventListener('click', onClick, true)
    window.addEventListener('contextmenu', onMenu, true)
    for (const type of MADE_UP) window.addEventListener(type, onMadeUpMouse, true)
    window.addEventListener('pointerdown', onPointerDown, true)
    window.addEventListener('pointermove', onAnyPointer, { capture: true, passive: true })
    return () => {
      cancel()
      setTouchPlacement(null)
      window.removeEventListener('touchstart', onStart, true)
      window.removeEventListener('touchmove', onMove, true)
      window.removeEventListener('touchend', onEnd, true)
      window.removeEventListener('touchcancel', onCancel, true)
      window.removeEventListener('click', onClick, true)
      window.removeEventListener('contextmenu', onMenu, true)
      for (const type of MADE_UP) window.removeEventListener(type, onMadeUpMouse, true)
      window.removeEventListener('pointerdown', onPointerDown, true)
      window.removeEventListener('pointermove', onAnyPointer, true)
    }
  }, [root])
  return bubbles.map((b) => (
    <Tooltip key={b.level} x={b.x} y={b.y}>
      <div className="max-w-64 rounded border border-neutral-700 bg-neutral-950/95 px-2 py-1 text-xs whitespace-pre-line text-neutral-200 shadow-xl">{b.text}</div>
    </Tooltip>
  ))
}
