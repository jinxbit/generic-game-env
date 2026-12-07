/**
 * The name a hotseat room's "Add player" field starts with: the next of a
 * fixed list not already seated (case-insensitive), then "Player N". The
 * host can still type any name over it (LobbyPage.tsx). Game-agnostic.
 */
export const LOCAL_PLAYER_NAMES = ['Alice', 'Bob', 'Carol', 'Dave', 'Eve', 'Frank', 'Grace', 'Heidi', 'Ivan', 'Judy']

export function nextLocalPlayerName(taken: string[]): string {
  const used = new Set(taken.map((n) => n.trim().toLowerCase()))
  const name = LOCAL_PLAYER_NAMES.find((n) => !used.has(n.toLowerCase()))
  if (name) return name
  for (let i = taken.length + 1; ; i++) if (!used.has(`player ${i}`)) return `Player ${i}`
}
