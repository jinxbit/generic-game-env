/** How long the map rests after a glide before what happened there is shown, in ms. */
export const REST = 200

/** Calls `then` once `el` hasn't scrolled for REST ms; returns how to call it off. */
export function whenStill(el: HTMLElement, then: () => void): () => void {
  let timer = setTimeout(done, REST)
  function stop() {
    clearTimeout(timer)
    el.removeEventListener('scroll', again)
  }
  function again() {
    clearTimeout(timer)
    timer = setTimeout(done, REST)
  }
  function done() {
    stop()
    then()
  }
  el.addEventListener('scroll', again, { passive: true })
  return stop
}

/**
 * Whether a point is far enough from the middle of the view to glide to it:
 * more than a quarter of the view away, across or up and down, so steps
 * between neighbours don't move the map. `to` is the scroll position that
 * would put it in the middle; an edge of the map that keeps `el` from getting
 * any closer doesn't count.
 */
export function offMiddle(el: HTMLElement, to: { left: number; top: number }): boolean {
  const off = (want: number, now: number, view: number, whole: number) => {
    const reached = Math.max(0, Math.min(whole - view, want))
    return Math.abs(want - now) > view / 4 && Math.abs(reached - now) > 16
  }
  return off(to.left, el.scrollLeft, el.clientWidth, el.scrollWidth) || off(to.top, el.scrollTop, el.clientHeight, el.scrollHeight)
}
