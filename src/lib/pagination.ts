// Pure client-side pagination for the landing page's game lists
// (HomePage.tsx) — every list it shows is already fetched in full (small
// scale, same as listPublicRooms/listAllRooms; listMyGames doesn't
// qualify — it bounds its finished-games bucket server-side instead), so paging just slices an already-sorted array
// rather than adding offset/limit params to the query.

export function paginate<T>(items: T[], page: number, pageSize: number): T[] {
  const start = clampPage(page, items.length, pageSize) * pageSize
  return items.slice(start, start + pageSize)
}

export function pageCount(totalItems: number, pageSize: number): number {
  return Math.max(1, Math.ceil(totalItems / pageSize))
}

/** `page`, or the last page there is: a refresh can bring a shorter list than the one the player was paging through, which would otherwise leave them on an empty page. */
export function clampPage(page: number, totalItems: number, pageSize: number): number {
  return Math.min(page, pageCount(totalItems, pageSize) - 1)
}
