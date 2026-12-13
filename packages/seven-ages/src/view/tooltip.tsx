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
//    it when there is no room) — setTouchPlacement.
// A popup pinned by a click (an own stack fanned out) is not a tooltip and
// stays.

import { useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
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

/** While a long press shows a popup: the finger, and the line the popup's bottom stays above (the panel's top, or the finger). */
export type TouchPlacement = { x: number; y: number; above: number }
let touch: TouchPlacement | null = null
const touchListeners = new Set<() => void>()
export function setTouchPlacement(p: TouchPlacement | null) {
  touch = p
  for (const l of touchListeners) l()
}
function subscribeTouch(l: () => void): () => void {
  touchListeners.add(l)
  return () => touchListeners.delete(l)
}

// ---------------------------------------------------------------- Tooltip

const GAP = 14
const EDGE = 4

/** A popup at the cursor (viewport coordinates), kept inside the window; nothing while Shift is held. */
export function Tooltip({ x, y, children }: { x: number; y: number; children: ReactNode }) {
  const held = useShiftHeld()
  const place = useSyncExternalStore(subscribeTouch, () => touch, () => null)
  const box = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState<{ w: number; h: number } | null>(null)
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const w = el.offsetWidth
    const h = el.offsetHeight
    if (!size || size.w !== w || size.h !== h) setSize({ w, h })
  })
  if (held || typeof document === 'undefined') return null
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
  return createPortal(
    <div ref={box} className="pointer-events-none fixed z-50" style={{ left, top, visibility: size ? 'visible' : 'hidden' }}>
      {children}
    </div>,
    document.body,
  )
}
