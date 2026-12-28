// The lab is a dev server's page, and Vite's client answers a lost socket with
// location.reload(). A phone drops a backgrounded tab's socket, so every
// return from another app reloaded the page (Lior, 27 Dec 2026). Vite awaits
// this listener before reloading: never settling keeps the page as it was, at
// the cost of hot updates until it is refreshed by hand. As in src/main.tsx.
if (import.meta.hot && window.matchMedia('(any-pointer: coarse)').matches) {
  import.meta.hot.on('vite:ws:disconnect', () => new Promise<void>(() => {}))
}
