// Which card was played. Several cards carry the same event (three Chaos, a
// dozen Bad Augury), so its name alone doesn't tell: after a Bad Augury
// stopped one Chaos, the next one read like the same card still hitting
// (Lior, 1 Jan 2027: "indicate which card was played", "Do this in general").
// What tells two cards apart is the empire on them.
//
// The chronicle's own text stays as the engine writes it, so games under way
// and the annals written from them don't change; this is put in wherever the
// text is shown to the players.

import { ARTEFACT_BY_ID } from './data/artefacts.ts'
import { cardById, hasCard } from './data/cards/index.ts'
import type { ChronicleEvent } from './types.ts'

/** The card by its empire: "Zulu card". Without the article or second name some empires bring: "Shang (Yin)" is "Shang card". */
export const cardOf = (cardId: number): string => `${cardById(cardId).empire.name.replace(/^The /, '').replace(/ \(.*\)$/, '')} card`

/** An event and the card it is on: "Chaos (Zulu card)". */
export const eventOnCard = (cardId: number): string => `${cardById(cardId).event.name} (${cardOf(cardId)})`

/** A chronicle event's text, naming the card of an event played and of what it answered. Any other event's text is as it is. */
export function playedText(e: Pick<ChronicleEvent, 'kind' | 'text' | 'data'>): string {
  const d = (e.data ?? {}) as { cardId?: number; cancels?: number; changes?: number }
  if (e.kind !== 'event' || typeof d.cardId !== 'number' || !hasCard(d.cardId)) return e.text
  const verb = ` played ${cardById(d.cardId).event.name}`
  const at = e.text.indexOf(verb)
  if (at < 0) return e.text
  const head = `${e.text.slice(0, at)} played ${eventOnCard(d.cardId)}`
  const rest = e.text.slice(at + verb.length)
  const answered = d.cancels ?? d.changes
  if (answered === undefined || !hasCard(answered)) return head + rest
  // Strange Omen answers an artefact, which the text names as one (engine/reactions.ts playName).
  const artefact = `${ARTEFACT_BY_ID[cardById(answered).artefact]?.name ?? 'the artefact'} (artefact)`
  if (rest.includes(artefact)) return head + rest.replace(artefact, () => `${artefact.slice(0, -1)}, ${cardOf(answered)})`)
  return head + rest.replace(cardById(answered).event.name, () => eventOnCard(answered))
}
