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
