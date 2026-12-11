// A sideways card row scrolls with an ordinary mouse wheel. Browsers scroll
// an `overflow-x` row only with a sideways gesture (a trackpad swipe, a
// tilting wheel, Shift + wheel), so a plain wheel over the hand did nothing.
// Here a mostly-vertical wheel turn over a row that is wider than its box
// moves the row sideways instead (down = later cards), and is kept from
// scrolling anything else, even at either end. A sideways gesture and
// Ctrl/⌘ + wheel (the browser's zoom) are left alone.
//
// The listener is added by hand because React's `onWheel` is passive and
// cannot call preventDefault.

import { useEffect, type RefObject } from 'react'

/** How far one wheel turn moves the row sideways, from its WheelEvent. */
export function wheelSideways(e: Pick<WheelEvent, 'deltaX' | 'deltaY' | 'deltaMode' | 'ctrlKey' | 'metaKey'>, pageWidth: number): number | null {
  if (e.ctrlKey || e.metaKey) return null
  if (Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return null
  const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? pageWidth : 1
  return e.deltaY * unit
}

export function useWheelSideways(ref: RefObject<HTMLElement | null>, active = true) {
  useEffect(() => {
    const el = ref.current
    if (!el || !active) return
    const onWheel = (e: WheelEvent) => {
      if (el.scrollWidth <= el.clientWidth + 1) return
      const dx = wheelSideways(e, el.clientWidth)
      if (dx === null) return
      e.preventDefault()
      el.scrollLeft += dx
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [ref, active])
}
