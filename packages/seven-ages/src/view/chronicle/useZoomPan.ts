// Zoom and pan for the annals' graphs (Lior, 9 Dec 2026: "allow to zoom in
// and out in the graph using the mouse scroll"). The mouse wheel zooms
// around the cursor, a drag pans, a double-click resets. The svg keeps its
// size; only its viewBox moves. A drag never counts as a click on a node.
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type MouseEvent as ReactMouseEvent } from 'react'

interface View {
  x: number
  y: number
  w: number
  h: number
}

/** How far the drag must move (in screen pixels) before it is a pan, not a click. */
const DRAG = 4

export function useZoomPan(width: number, height: number) {
  const ref = useRef<SVGSVGElement>(null)
  const [view, setView] = useState<View>({ x: 0, y: 0, w: width, h: height })
  const drag = useRef<{ cx: number; cy: number; view: View; moved: boolean } | null>(null)
  const dragged = useRef(false)

  useEffect(() => setView({ x: 0, y: 0, w: width, h: height }), [width, height])

  // A native listener: React's wheel handler is passive, so it could not stop the page scrolling.
  useEffect(() => {
    const svg = ref.current
    if (!svg) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const r = svg.getBoundingClientRect()
      setView((v) => {
        const w = Math.min(width * 1.5, Math.max(width / 10, v.w * Math.exp(e.deltaY * 0.0015)))
        const k = w / v.w
        const px = v.x + ((e.clientX - r.left) / r.width) * v.w
        const py = v.y + ((e.clientY - r.top) / r.height) * v.h
        return { x: px - (px - v.x) * k, y: py - (py - v.y) * k, w, h: v.h * k }
      })
    }
    svg.addEventListener('wheel', onWheel, { passive: false })
    return () => svg.removeEventListener('wheel', onWheel)
  }, [width, height])

  useEffect(() => {
    const up = () => {
      if (drag.current?.moved) dragged.current = true
      drag.current = null
    }
    window.addEventListener('pointerup', up)
    return () => window.removeEventListener('pointerup', up)
  }, [])

  const onPointerDown = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return
    dragged.current = false
    drag.current = { cx: e.clientX, cy: e.clientY, view, moved: false }
  }
  const onPointerMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    const d = drag.current
    if (!d || !ref.current) return
    const dx = e.clientX - d.cx
    const dy = e.clientY - d.cy
    if (!d.moved && Math.hypot(dx, dy) < DRAG) return
    d.moved = true
    const r = ref.current.getBoundingClientRect()
    setView({ ...d.view, x: d.view.x - (dx / r.width) * d.view.w, y: d.view.y - (dy / r.height) * d.view.h })
  }
  /** After a pan, the click that ends it picks nothing. */
  const onClickCapture = (e: ReactMouseEvent) => {
    if (!dragged.current) return
    dragged.current = false
    e.stopPropagation()
    e.preventDefault()
  }
  const onDoubleClick = () => setView({ x: 0, y: 0, w: width, h: height })

  return {
    ref,
    viewBox: `${view.x} ${view.y} ${view.w} ${view.h}`,
    zoom: width / view.w,
    handlers: { onPointerDown, onPointerMove, onClickCapture, onDoubleClick },
    style: { cursor: drag.current?.moved ? 'grabbing' : 'grab', touchAction: 'none' } as const,
  }
}

export const ZOOM_HINT = 'Scroll to zoom, drag to move, double-click to reset.'
