// A card tapped near the foot of its panel: brings what opened right under it
// (an element marked `data-under-card`) into view. Only for a tap in this
// list: the pick is shared, and scrolling to a card picked in another list
// would turn the phone's tabs to one not on show.

import { useEffect, useRef } from 'react'

export function useShowUnder(picked: number[]) {
  const list = useRef<HTMLDivElement>(null)
  const pending = useRef(false)
  useEffect(() => {
    if (!pending.current) return
    pending.current = false
    list.current?.querySelector('[data-under-card]')?.scrollIntoView?.({ block: 'nearest' }) // absent in jsdom
  }, [picked])
  return { list, tapped: () => void (pending.current = true) }
}
