// Games the home page starts with one press (QuickGameButtons.tsx): a hotseat
// room with the signed-in person in the first seat and computer players in
// all the others, set up and started without the create-room form or the
// lobby. Each is a choice of this deployment, like ./registry.ts; its game
// must have a computer player (./computerPlayers.ts).

export interface QuickGame {
  /** Which registered game (GameDefinition.id). */
  gameType: string
  label: string
  /** The set-up in a few words, under the label. */
  description: string
  /** How many computer players sit down beside the person. */
  computers: number
  /** What differs from the options a new room starts with (GameDefinition.newRoomOptions). */
  options: Record<string, unknown>
}

export const QUICK_GAMES: QuickGame[] = [
  {
    gameType: 'seven-ages',
    label: 'Play 7 Ages against computers',
    description: '4 computers · Total history · 3 empires each',
    computers: 4,
    options: { totalHistory: true, maxEmpires: 3 },
  },
]
