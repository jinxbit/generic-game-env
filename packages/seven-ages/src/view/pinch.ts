// Two-finger pinch on the map and the grid (./Board.tsx, ./grid/GridMap.tsx).
//
// Resizing the drawing on every touchmove re-lays out a big SVG per event and
// made the zoom jerky on a phone (Lior, 13 Dec 2026). So while two fingers are
// down the drawing is only scaled and moved with a CSS transform (the
// compositor's job, once per frame), round the point between the fingers;
// when they lift, the transform goes and the zoom is applied once for real —
// width and scroll — landing exactly where the transform showed it. One
// finger scrolls natively.
//
// The listeners are passive: a touchmove listener that may cancel makes
// iPhone Safari wait for the page's script on every finger move, so the
// scroll stuttered whenever the page was busy drawing the map (Lior, 17 Dec
// 2026). Nothing needs cancelling: the scroller is `touch-action: pan-x
// pan-y`, which keeps the browser's own page zoom out, and while two fingers
// are down the scroller is `overflow: hidden`, so their native two-finger pan
// doesn't move the map under the transform.

type Pinch = {
  /** Finger distance and midpoint (box coordinates) when the pinch began. */
  d0: number
  m0x: number
  m0y: number
  /** The zoom then, and where the drawing's corner was in the box. */
  z0: number
  ox: number
  oy: number
  /** Now: midpoint and scale. */
  mx: number
  my: number
  scale: number
  frame: number | null
}

export function pinchZoom(o: {
  box: () => HTMLElement | null
  inner: () => HTMLElement | null
  zoom: () => number
  clamp: (z: number) => number
  /** Apply zoom z for real, keeping the drawing point at box point (vx, vy) where it is. */
  apply: (z: number, vx: number, vy: number) => void
  /** The pinch ended (React catches up). */
  done: () => void
}): (e: TouchEvent) => void {
  // Register it with { passive: true } (see the top of this file).
  let p: Pinch | null = null
  const paint = () => {
    const inn = o.inner()
    if (!p || !inn) return
    p.frame = null
    const tx = p.mx - p.ox - p.scale * (p.m0x - p.ox)
    const ty = p.my - p.oy - p.scale * (p.m0y - p.oy)
    inn.style.transform = `translate(${tx}px, ${ty}px) scale(${p.scale})`
  }
  const end = () => {
    const el = o.box()
    const inn = o.inner()
    const was = p
    p = null
    if (!was || !el || !inn) return
    if (was.frame !== null) cancelAnimationFrame(was.frame)
    inn.style.transform = ''
    inn.style.transformOrigin = ''
    inn.style.willChange = ''
    el.style.overflow = ''
    o.apply(was.z0 * was.scale, was.m0x, was.m0y)
    el.scrollLeft -= was.mx - was.m0x
    el.scrollTop -= was.my - was.m0y
    o.done()
  }
  return (e: TouchEvent) => {
    const el = o.box()
    const inn = o.inner()
    if (!el || !inn) return
    if (e.touches.length !== 2) return end()
    const [a, b] = [e.touches[0], e.touches[1]]
    const box = el.getBoundingClientRect()
    const dist = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)
    const mx = (a.clientX + b.clientX) / 2 - box.left
    const my = (a.clientY + b.clientY) / 2 - box.top
    if (!p) {
      if (!dist) return
      const r = inn.getBoundingClientRect()
      p = { d0: dist, m0x: mx, m0y: my, z0: o.zoom(), ox: r.left - box.left, oy: r.top - box.top, mx, my, scale: 1, frame: null }
      inn.style.transformOrigin = '0 0'
      inn.style.willChange = 'transform'
      el.style.overflow = 'hidden'
      return
    }
    p.scale = o.clamp((p.z0 * dist) / p.d0) / p.z0
    p.mx = mx
    p.my = my
    if (p.frame === null) p.frame = requestAnimationFrame(paint)
  }
}
