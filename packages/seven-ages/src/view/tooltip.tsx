// Hover popups (the area card on the map, an empire card's area rows, the
// stack peeks) share two rules:
//  - they open next to the cursor — 14px below and right of it, flipped to
//    the other side and clamped when that would leave the window, so they
//    never cover the pointer or run off-screen (Tooltip);
//  - holding Shift keeps them shut, and hides any that is open (useShiftHeld):
//    for looking at the map without anything in the way — except a tooltip
//    asked for with Shift + a button's key (./keyHints.tsx), which holds them
//    open while it shows (holdTooltipsOpen).
//  - on a touch screen, a popup opened by a long press (./longPress.tsx)
//    goes where the finger doesn't cover it: above the bottom panel when the
//    press was in it (Lior, 13 Dec 2026), else just above the finger (below
//    it when there is no room) — setTouchPlacement. Such a popup takes touches:
//    a drag scrolls one taller than the screen, a tap closes it, and holding
//    something in it opens that thing's popup over it, ringed in amber
//    (Lior, 26 Dec 2026).
//  - a popup shown for a button or row (its `anchor`) closes when that
//    element leaves the page or is hidden: a pressed button that
//    goes away sends no mouseleave, so without this the popup stayed until
//    the whole panel changed (Lior, 20 Dec 2026) — useAnchorGone.
// A popup pinned by a click (an own stack fanned out) is not a tooltip and
// stays.

import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode, type SyntheticEvent } from 'react'
import { createPortal } from 'react-dom'

// ---------------------------------------------------------------- Shift

let shift = false
const listeners = new Set<() => void>()
function setShift(on: boolean) {
  if (on === shift) return
  shift = on
  for (const l of listeners) l()
}
function subscribe(l: () => void): () => void {
  if (listeners.size === 0 && typeof window !== 'undefined') {
    window.addEventListener('keydown', onKey)
    window.addEventListener('keyup', onKey)
    window.addEventListener('pointermove', onPointer, { passive: true })
    window.addEventListener('blur', onBlur)
  }
  listeners.add(l)
  return () => {
    listeners.delete(l)
    if (listeners.size === 0 && typeof window !== 'undefined') {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('keyup', onKey)
      window.removeEventListener('pointermove', onPointer)
      window.removeEventListener('blur', onBlur)
    }
  }
}
function onKey(e: KeyboardEvent) {
  setShift(e.shiftKey)
}
function onPointer(e: PointerEvent) {
  setShift(e.shiftKey)
}
function onBlur() {
  setShift(false)
}

let holds = 0
/** Lets tooltips show while Shift is held (a keyboard peek), until the returned release is called. */
export function holdTooltipsOpen(): () => void {
  holds++
  for (const l of listeners) l()
  let done = false
  return () => {
    if (done) return
    done = true
    holds--
    for (const l of listeners) l()
  }
}

/** True while Shift is held (and no keyboard peek holds tooltips open): tooltips stay shut. */
export function useShiftHeld(): boolean {
  return useSyncExternalStore(subscribe, () => shift && holds === 0, () => false)
}

// ---------------------------------------------------------------- touch placement

/** While a long press shows a popup: the finger, and the line the popup's bottom stays above (the panel's top, or the finger). `level`: how deep it is, 1 for one opened from the table. */
export type TouchPlacement = { x: number; y: number; above: number; level: number }
let touch: TouchPlacement | null = null
export function setTouchPlacement(p: TouchPlacement | null) {
  touch = p
}
/** The long press showing a popup now, if any: tells its hover from a mouse's. */
export const touchPlacementNow = () => touch

// ---------------------------------------------------------------- anchor

/** Whether `el` is still shown: in the page, not hidden, and (a `display: contents` wrapper) with something of its own still shown. */
export function anchorShown(el: Element): boolean {
  if (!el.isConnected || el.closest('[hidden]')) return false
  const display = getComputedStyle(el).display
  if (display === 'none') return false
  if (display === 'contents') return el.children.length ? Array.from(el.children).some(anchorShown) : !!el.textContent?.trim()
  return true
}

/**
 * True once `anchor` has left the page or been hidden (then `onGone` runs, once). Watches the
 * document while an anchor is given, since a removed element sends no mouseleave.
 */
export function useAnchorGone(anchor: Element | null | undefined, onGone?: () => void): boolean {
  const [gone, setGone] = useState<Element | null>(null)
  const cb = useRef(onGone)
  cb.current = onGone
  useEffect(() => {
    if (!anchor) return
    let done = false
    const check = () => {
      if (done || anchorShown(anchor)) return
      done = true
      obs?.disconnect()
      setGone(anchor)
      cb.current?.()
    }
    const obs = typeof MutationObserver === 'function' ? new MutationObserver(check) : null
    obs?.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style', 'hidden'] })
    check()
    return () => {
      done = true
      obs?.disconnect()
    }
  }, [anchor])
  return !!anchor && gone === anchor
}

// ---------------------------------------------------------------- Tooltip

/** React hands a popup's events on to what it was opened from, as if they happened there: a drag would swipe the panel's tabs, a hover would move the popup. */
const stop = (e: SyntheticEvent) => e.stopPropagation()
const OWN_EVENTS = { onTouchStart: stop, onTouchMove: stop, onTouchEnd: stop, onTouchCancel: stop, onPointerDown: stop, onMouseMove: stop, onMouseOver: stop, onMouseOut: stop, onMouseDown: stop, onClick: stop, onContextMenu: stop }

const GAP = 14
const EDGE = 4

/**
 * A popup at the cursor (viewport coordinates), kept inside the window; nothing while Shift is held.
 * `anchor`: the hovered element; once it leaves the page the popup hides and `onGone` runs (to drop the hover state).
 */
export function Tooltip({ x, y, anchor, onGone, children }: { x: number; y: number; anchor?: Element | null; onGone?: () => void; children: ReactNode }) {
  const held = useShiftHeld()
  const gone = useAnchorGone(anchor, onGone)
  // The long press that opened it: kept, as one inside it has a place of its own.
  const [place] = useState(() => touch)
  const box = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState<{ w: number; h: number } | null>(null)
  // Measured after every render, as its contents can change size; it settles because an unchanged size sets nothing.
  // oxlint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const w = el.offsetWidth
    const h = el.offsetHeight
    if (!size || size.w !== w || size.h !== h) setSize({ w, h })
  })
  if (held || gone || typeof document === 'undefined') return null
  const vw = window.innerWidth
  const vh = window.innerHeight
  const w = size?.w ?? 0
  const h = size?.h ?? 0
  let left = x + GAP
  let top = y + GAP
  if (left + w > vw - EDGE) left = x - GAP - w
  if (top + h > vh - EDGE) top = y - GAP - h
  if (place) {
    // A long press: centred on the finger, its bottom above the line; below the finger when that leaves no room.
    left = place.x - w / 2
    top = place.above - GAP - h
    if (top < EDGE) top = place.y + 3 * GAP
  }
  left = Math.max(EDGE, Math.min(left, vw - w - EDGE))
  top = Math.max(EDGE, Math.min(top, vh - h - EDGE))
  // Above a full-screen panel too (./table/PanelPreview.tsx), whose empire names have tooltips.
  return createPortal(
    <div
      ref={box}
      data-press-level={place?.level}
      {...(place ? OWN_EVENTS : {})}
      className={`fixed z-[70] ${place ? 'touch-pan-y overflow-y-auto overscroll-contain select-none [-webkit-touch-callout:none]' : 'pointer-events-none'} ${place && place.level > 1 ? 'rounded-lg bg-neutral-950 ring-2 ring-amber-400/70' : ''}`}
      style={{ left, top, maxHeight: place ? vh - 2 * EDGE : undefined, visibility: size ? 'visible' : 'hidden' }}
    >
      {children}
    </div>,
    document.body,
  )
}
