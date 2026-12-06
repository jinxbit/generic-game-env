// Hover popups (the area card on the map, an empire card's area rows, the
// stack peeks) share two rules:
//  - they open next to the cursor — 14px below and right of it, flipped to
//    the other side and clamped when that would leave the window, so they
//    never cover the pointer or run off-screen (Tooltip);
//  - holding Shift keeps them shut, and hides any that is open (useShiftHeld):
//    for looking at the map without anything in the way.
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

/** True while Shift is held: tooltips stay shut. */
export function useShiftHeld(): boolean {
  return useSyncExternalStore(subscribe, () => shift, () => false)
}

// ---------------------------------------------------------------- Tooltip

const GAP = 14
const EDGE = 4

/** A popup at the cursor (viewport coordinates), kept inside the window; nothing while Shift is held. */
export function Tooltip({ x, y, children }: { x: number; y: number; children: ReactNode }) {
  const held = useShiftHeld()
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
  left = Math.max(EDGE, Math.min(left, vw - w - EDGE))
  top = Math.max(EDGE, Math.min(top, vh - h - EDGE))
  return createPortal(
    <div ref={box} className="pointer-events-none fixed z-50" style={{ left, top, visibility: size ? 'visible' : 'hidden' }}>
      {children}
    </div>,
    document.body,
  )
}
