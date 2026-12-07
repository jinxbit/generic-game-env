// The chronicle written by the server (GameDefinition.chronicleWriter): after
// every full round, the platform's `write-chronicle` Edge Function asks Claude
// for the next chapter and stores it as an ordinary CHRONICLE action, marked
// `auto`. Lior, 8 Dec 2026: "Let's implement after a game's full round".
//
// It is the same brief a player copies from the Chronicle tab, with the whole
// reference so far ('relevant'), because each request is a fresh
// conversation. The reply is read by the same parser the paste box uses, so a
// chapter written here and one pasted by hand look the same in the game.
//
// Pure, like the rest of the chronicle: no I/O. Never part of the rules.

import type { ChronicleWriter } from '@game-platform/sdk'
import { chronicleExport } from './chronicle.ts'
import { parseChronicleReply } from './chronicleReply.ts'
import type { GameState } from './rules.ts'
import type { GameAction } from './types.ts'

/** What the writer remembers about the state its brief was built from. */
interface BriefContext {
  /** The last chronicle event the brief covers: the chapter's `coversThroughEvent`. */
  through: number
}

export const CHRONICLER_SYSTEM = [
  'You are the chronicler of a game of 7 Ages, writing the next chapter of its chronicle.',
  'The message is the chapter brief: it holds the instructions, the reply shape, the notebook, the story so far and the record of what happened since the last chapter.',
  'Follow the brief. Reply with the chapter exactly in the JSON shape it asks for, in one ```json block, with nothing before or after it.',
].join('\n')

/** Is the chronicle on in this game? Rooms from before the option read as on. */
export function autoChronicleOn(state: GameState): boolean {
  return state.options.autoChronicle !== false
}

/** The last chronicle event, and the last one a chapter covers. */
function progress(state: GameState): { last: number; covered: number } {
  const g = state.game
  return {
    last: g.chronicle[g.chronicle.length - 1]?.seq ?? 0,
    covered: g.chronicleEntries[g.chronicleEntries.length - 1]?.coversThroughEvent ?? 0,
  }
}

export const chronicleWriter: ChronicleWriter<GameState> = {
  // A full round ends when the turn counter moves on; the game's end closes the last one.
  due(before, after) {
    if (!autoChronicleOn(after)) return false
    const roundEnded = after.turn > before.turn
    const gameEnded = after.status === 'completed' && before.status !== 'completed'
    return roundEnded || gameEnded
  },

  request(state, extras) {
    if (!autoChronicleOn(state)) return null
    const { last, covered } = progress(state)
    if (last <= covered) return null
    const brief = chronicleExport(state, { chat: extras.chat, worldPack: 'relevant' })
    const context: BriefContext = { through: last }
    return { system: CHRONICLER_SYSTEM, brief, context }
  },

  toAction(reply, state, context) {
    const through = (context as BriefContext | null)?.through
    if (typeof through !== 'number') return { ok: false, error: 'The brief’s context is missing.' }
    const { last, covered } = progress(state)
    // Someone posted a chapter (or the server did, twice) while this one was being written.
    if (covered >= through) return { ok: false, error: `A chapter through event ${covered} is already in the game.` }
    if (through > last) return { ok: false, error: 'The game record is shorter than the brief (a move was taken back).' }
    const parsed = parseChronicleReply(reply, state)
    if (parsed.errors.length || !parsed.text.trim()) {
      const why = parsed.errors.length ? parsed.errors : ['The reply has no chapter.']
      return {
        ok: false,
        error: why.join(' '),
        fix: `Your reply can't be stored: ${why.join(' ')}\n\nSend the whole chapter again, as one valid JSON object in the shape the brief asks for, with nothing before or after it.`,
      }
    }
    const action: GameAction = {
      type: 'CHRONICLE',
      // Narrative only: the chapter is credited to the first seat, and marked as the server's.
      playerId: state.turnOrder[0],
      title: parsed.title,
      text: parsed.segments ? '' : parsed.text,
      coversThroughEvent: through,
      ...(parsed.notebook ? { notebook: parsed.notebook } : {}),
      ...(parsed.summary ? { summary: parsed.summary } : {}),
      ...(parsed.segments ? { segments: parsed.segments } : {}),
      ...(parsed.imagePrompts ? { imagePrompts: parsed.imagePrompts } : {}),
      auto: true,
    }
    return { ok: true, action }
  },
}
