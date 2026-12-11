// Right-click a card to stop being asked about it as a reaction (hotseat,
// rules versions 11+). Lior (2026-12-11): "allow right clicking a card that is
// offered as a reaction to set it not to propose a reaction".
//
// It is a shortcut onto the mute the rules already keep (ASK_REACTION,
// PlayerData.noAsk "<cardId>:<part>", engine/reactions.ts), so no rules change
// and no new rules version: the mute is a logged action like the hand panel's
// "Don’t ask me about this" button, and Undo takes it back.
//
// - On a card in the hand (HandTray): mutes every part of it the game asks
//   about; if they are all muted already, asks about them all again.
// - On a card offered in a question (Orders: "Answer it?" and "Play a
//   card?"): toggles the part that question offers it for. If muting it leaves
//   nothing else offered to you there, the question is answered as well (Let it
//   happen / Pass), sent right after the mute: two log entries, one click.
//   A muted card stays listed in that question, struck through, so a second
//   right-click undoes it.

import type { MouseEvent } from 'react'
import { muted, reactionParts } from '../../engine/reactions.ts'
import type { GameAction, ReactionPart } from '../../types.ts'
import type { ActionBody, Table } from './context.ts'

/** The reaction parts of a card this game asks about: the cancel part from version 11, its own effect from 12. */
export function askedParts(t: Table, cardId: number): ReactionPart[] {
  if (!t.g.reactions) return []
  return reactionParts(cardId).filter((part) => part === 'cancel' || t.g.moreReactions)
}

/** Whether the viewer has muted every part of the card the game asks about. */
export function allMuted(t: Table, cardId: number): boolean {
  const parts = askedParts(t, cardId)
  return Boolean(t.me) && parts.length > 0 && parts.every((part) => muted(t.g, t.me!, cardId, part))
}

const ask = (cardId: number, part: ReactionPart, on: boolean): ActionBody => ({ type: 'ASK_REACTION', cardId, part, ask: on })
const signed = (t: Table, a: ActionBody): GameAction => ({ ...a, playerId: t.me! }) as GameAction

/** Right-click on a hand card: mute all its asked parts, or ask about them all again when all are muted. */
export function toggleCardMute(t: Table, cardId: number): void {
  if (!t.me || t.submitting) return
  const parts = askedParts(t, cardId)
  if (!parts.length) return
  const on = allMuted(t, cardId)
  const sends = parts.filter((part) => muted(t.g, t.me!, cardId, part) === on).map((part) => ask(cardId, part, on))
  const last = sends.pop()!
  t.act(last, sends.map((a) => signed(t, a)))
}

/**
 * Right-click on a card offered for `part` in a question: toggle that part.
 * `others`: the other cards (or anything else, as a count) still offered to the
 * viewer in that question once this one is muted; when there are none, `pass`
 * answers the question too.
 */
export function toggleOfferedMute(t: Table, cardId: number, part: ReactionPart, othersLeft: number, pass: ActionBody): void {
  if (!t.me || t.submitting) return
  const off = muted(t.g, t.me, cardId, part)
  const toggle = ask(cardId, part, off)
  if (!off && othersLeft === 0) t.act(pass, [signed(t, toggle)])
  else t.act(toggle)
}

/** Props for an element that right-click toggles: the handler, and a title saying so. */
export function rightClick(fn: () => void, title: string) {
  return {
    onContextMenu: (e: MouseEvent) => {
      e.preventDefault()
      fn()
    },
    title,
  }
}
