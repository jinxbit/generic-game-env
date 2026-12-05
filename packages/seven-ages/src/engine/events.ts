// Event cards (08.002-08.006). Only the sample events with a `hook` do
// anything; the rest are announced and discarded (card effects are to come,
// see the package README, "Adding cards"). An event may be played by the player acting in
// Civilise (08.001), or in Destiny for a Destiny event; other timings (∞,
// during another player's action) are not offered yet (RULES.md AMBIG-15).

import { cardById } from '../data/cards/index.ts'
import { findEventHook, registerCoreEvent } from '../expansions.ts'
import type { PlayerId } from '../types.ts'
import { chronicle, fail, playerName, say, type Ctx } from './context.ts'
import { addMoney, areasOf, disorder, drawCheck, drawInto, inRangeOfEmpire, ix } from './query.ts'

registerCoreEvent('goldMine', (ctx, play) => {
  const e = ctx.g.empires[play.target ?? '']
  if (!e) fail('Gold mine needs a target empire.')
  const value = drawCheck(ctx)
  addMoney(e, value)
  say(ctx, `Gold mine: ${e.name} gain ${value} money.`)
})

registerCoreEvent('kismet', (ctx, play) => {
  const drawn = drawInto(ctx, play.player, 2)
  say(ctx, `Kismet! ${playerName(ctx, play.player)} draw ${drawn.length} cards.`)
})

registerCoreEvent('plague', (ctx, play) => {
  const target = play.target ?? ''
  const owner = Object.values(ctx.g.empires).find((e) => areasOf(ctx, e.id).includes(target))
  if (!owner || !ix(ctx).area.get(target)) fail('Plague needs an area of an empire as its target.')
  disorder(ctx, target, 'plague')
})

export function playEvent(ctx: Ctx, player: PlayerId, cardId: number, target: string | undefined): void {
  const g = ctx.g
  const step = g.step
  const card = cardById(cardId)
  const timing = card.event.timing
  let acting = null
  if (step.kind === 'civilise' && step.player === player) {
    if (!timing.includes('civilise') && !timing.includes('any')) fail(`${card.event.name} can’t be played in Civilise.`)
    acting = step.empireId ? g.empires[step.empireId] ?? null : null
  } else if ((step.kind === 'destiny') && step.player === player) {
    if (!timing.includes('destiny') && !timing.includes('any')) fail(`${card.event.name} can’t be played in Destiny.`)
  } else fail('You may play an event only in your own Civilise (or a Destiny event in your Destiny).')
  if (!g.players[player].hand.includes(cardId)) fail('That card is not in your hand.')
  // Option 8 (08.009): events in Civilise only on empires within Range of the acting empire.
  if (ctx.opts.takeThat !== 'off' && acting && target && g.empires[target] && target !== acting.id && !inRangeOfEmpire(ctx, acting, target)) {
    fail('Take that!: the target empire is out of Range.')
  }
  const hand = g.players[player].hand
  hand.splice(hand.indexOf(cardId), 1)
  g.discard.push(cardId)
  const hook = card.event.hook ? findEventHook(ctx, card.event.hook) : null
  chronicle(ctx, {
    kind: 'event',
    text: `${playerName(ctx, player)} play ${card.event.name}${target ? ` on ${g.empires[target]?.name ?? ix(ctx).area.get(target)?.name ?? playerName(ctx, target)}` : ''}.`,
    players: [player],
    data: { cardId, event: card.event.name, target: target ?? null, implemented: Boolean(hook) },
  })
  if (hook) hook(ctx, { player, cardId, target, acting })
  else say(ctx, `(${card.event.name} has no effect in this version: “${card.event.text}”.)`)
}
