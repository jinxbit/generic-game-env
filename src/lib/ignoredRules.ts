// The rules update a room's owner chose to ignore, per game, on this device:
// the banner (RulesUpdatePanel) stays away until a version newer than it is out.

const key = (gameId: string) => `ignored-rules:${gameId}`

/** The newest version ignored for this game, or 0. */
export function ignoredRulesVersion(gameId: string): number {
  try {
    return Number(localStorage.getItem(key(gameId))) || 0
  } catch {
    return 0
  }
}

export function ignoreRulesVersion(gameId: string, version: number): void {
  try {
    localStorage.setItem(key(gameId), String(version))
  } catch {
    // No storage (private window): ignored until the page is reloaded.
  }
}
