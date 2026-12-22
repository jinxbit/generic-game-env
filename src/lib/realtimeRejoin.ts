/**
 * A Realtime `subscribe()` status callback that runs `onRejoin` each time the
 * channel comes back after a drop, but not for its first join. Realtime
 * replays nothing sent while the socket was down (a network change, a laptop's
 * sleep, a server restart), and the tab may never have been hidden, so
 * useRefetchOnVisible alone doesn't notice.
 */
export function onRejoin(rejoined: () => void): (status: string) => void {
  let joined = false
  return (status) => {
    if (status !== 'SUBSCRIBED') return
    if (joined) rejoined()
    joined = true
  }
}
