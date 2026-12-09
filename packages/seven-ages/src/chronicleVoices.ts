// The voices of the peoples in the sources (Lior, 9 Dec 2026: "Perhaps we
// need an in-style voice per empire - each also having an example passage").
//
// The annals stay dry and voiceless: they are the fixed record. A people's
// sources get a voice (data/voices.ts), rolled when it enters play (seeded by
// game, card and empire, like its identities): a manner modelled on a real
// record-keeping tradition, with a passage that shows the manner only. Its
// official record (inscriptions, tallies, its scribes' version of a rival's
// deed) is in that voice; its songs share the people's way of seeing in their
// own oral forms; a later historian keeps a historian's voice. The voice
// shapes how a thing is told, never what happened.
//
// Tried on the recorded game (9 Dec 2026, 4 empires, blind judge against the
// recorded sources without voices): stamping the voice on every source made
// them all sound alike (voices lost 3 of 4, voice score 7.0 vs 7.75); as a
// register with varied forms (VOICES_GUIDE) it won 2 of 4, all slight, voice
// score 8.5 vs 7.5, canon 7.75 vs 8.25 (two small date slips). Runs in
// /mnt/project-files/seven-ages-annals/voices/. (Those runs gave each people
// a fixed fitting voice; the roll replaced that the same day.)
//
// Story only: switchable in-game (CHRONICLE_SETTINGS voices, g.annalVoicesOff)
// to compare. To remove: drop voicesSection from expansionContext
// (chronicleSources.ts), the switch in rules.ts/types.ts/ChroniclePanel.tsx and
// this file with data/voices.ts.

import type { GameState } from './rules.ts'
import { generator, hash } from './chronicleIdentities.ts'
import { VOICES, type Voice } from './data/voices.ts'

/** The voice a people rolled when it entered play: the same for the same game, card and empire, different between games. */
export function rolledVoice(gameId: string, cardId: number, empireId: string): Voice {
  const all = Object.values(VOICES)
  return all[Math.floor(generator(hash(`${gameId}|${cardId}|${empireId}|voice`))() * all.length)]
}

export function voicesOn(state: GameState): boolean {
  return !state.game.annalVoicesOff
}

export const VOICES_GUIDE = `Each people below has a voice: the manner its own record-keepers write in, modelled on a real tradition, with a passage that shows it. Use it as the people's register, not as a template.

- **Its official record** (an inscription, a royal or temple tally, its scribes' version of a rival's deed) is in that people's voice.
- **Its songs and sayings** come from the same people, but from singers, women, herders or crews, not from its scribes: let them share the people's way of seeing things (what it counts, praises or fears), in their own oral forms: a work-song, a lament, a riddle, a boast.
- **Another people's version** is in that people's voice. **A later historian** writes as a historian.
- Vary the forms within a voice: a list, a dedication, a letter, a verdict, a colophon. Never open or close two sources the same way, and never let a formula of the passage recur in every source.
- The voice changes how a thing is told (what is dated, who is the subject, what is praised or left out), never what happened: the annals and the ledger stay binding.
- The passages show manner only: never reuse their names, places, events or images.`

/** The voices of the given peoples (`empire:<id>`), the subject's own first. */
export function voicesSection(state: GameState, peoples: string[], home: string | null): string[] {
  if (!voicesOn(state)) return []
  const wanted = new Set(peoples)
  const rows: { ref: string; name: string; voice: Voice }[] = []
  for (const p of [...Object.values(state.game.empires), ...state.game.fallen]) {
    const ref = `empire:${p.id}`
    if (wanted.has(ref)) rows.push({ ref, name: p.name, voice: rolledVoice(state.gameId, p.cardId, p.id) })
  }
  if (!rows.length) return []
  rows.sort((a, b) => Number(b.ref === home) - Number(a.ref === home))
  const out = ['# The voices of the peoples', '', VOICES_GUIDE, '']
  for (const r of rows) {
    out.push(`## ${r.name} (\`${r.ref}\`): ${r.voice.name}`, `_After ${r.voice.model}._`, ...r.voice.manner.map((m) => `- ${m}`), '', `> ${r.voice.example}`, '')
  }
  return out
}
