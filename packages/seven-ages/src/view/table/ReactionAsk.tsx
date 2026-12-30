// When you are asked about a card that can react (↯): Always, Only on my turn
// (Lior, 29 Dec 2026) or Never, for each part of it the game asks about
// (../../engine/reactions.ts). It stands on the opened hand card
// (./HandTray.tsx) and in the pop-up of a card you hold (./CardTip.tsx; Lior,
// 30 Dec 2026: "Allow arming a reaction card from its pop up"). On a touch
// screen a pop-up stays open and its marked controls can be tapped
// (`data-press-live`, ../longPress.tsx); a mouse's pop-up follows the pointer
// and can't be clicked, so there it only says what is chosen (`readOnly`).

import { cardById } from '../../data/cards/index.ts'
import { cancelText, effectText, hasMyTurn, modifierOf, muted, onlyMyTurn } from '../../engine/reactions.ts'
import type { ReactionPart } from '../../types.ts'
import type { Table } from './context.ts'
import { askedParts } from './muteReaction.ts'

type Ask = boolean | 'myTurn'

function PartAsk({ t, card, part, readOnly }: { t: Table; card: number; part: ReactionPart; readOnly: boolean }) {
  const name = cardById(card).event.name
  const now: Ask = muted(t.g, t.me!, card, part) ? false : onlyMyTurn(t.g, t.me!, card, part) ? 'myTurn' : true
  const choices: [Ask, string][] = [[true, 'Always'], ...(hasMyTurn(card, part) ? [['myTurn', 'Only on my turn'] as [Ask, string]] : []), [false, 'Never']]
  return (
    <div className="text-amber-200">
      <div>↯ Reaction: {part === 'cancel' ? `cancels ${cancelText(card)}` : `played at ${effectText(card)}${modifierOf(card) ? '' : ' of an empire in Range'}`}.</div>
      {readOnly ? (
        <div>
          <span className="text-neutral-400">Ask me:</span> {choices.find(([ask]) => ask === now)![1]}
          <span className="text-neutral-500"> · click the card in your hand to change it</span>
        </div>
      ) : (
        <div data-press-live role="group" aria-label={`Ask me to ${part === 'cancel' ? `cancel with ${name}` : `play ${name}`}`} className="mt-1 flex flex-wrap items-center gap-1.5">
          <span className="text-neutral-400">Ask me:</span>
          {choices.map(([ask, label]) => (
            <button key={label} type="button" aria-pressed={now === ask} disabled={t.submitting || now === ask} className={`rounded border px-2 py-1 ${now === ask ? 'border-amber-300 bg-amber-900/60 text-amber-100' : 'border-neutral-600 text-neutral-200 hover:bg-neutral-800'}`} onClick={() => t.act({ type: 'ASK_REACTION', cardId: card, part, ask })}>
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/** The choices for every part of a card in your hand the game asks about; nothing for any other card, or at a past moment. */
export function ReactionAsk({ t, card, readOnly = false, className = '' }: { t: Table; card: number; readOnly?: boolean; className?: string }) {
  if (!t.me || t.past || !t.g.players[t.me]?.hand.includes(card)) return null
  const parts = askedParts(t, card)
  if (!parts.length) return null
  return (
    <div className={`flex flex-col gap-1 ${className}`}>
      {parts.map((part) => (
        <PartAsk key={part} t={t} card={card} part={part} readOnly={readOnly} />
      ))}
    </div>
  )
}
