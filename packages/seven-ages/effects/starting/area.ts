import { cardById } from '../../src/data/cards/index.ts'
import { PRINTED_CARDS } from '../../src/data/cards/ce/printed.ts'
import type { EffectArea } from '../areas.ts'

/** Every empire card, by its printed number, with what it prints about its start. The general rules at the top of the list have no text of their own in the game. */
export const area: EffectArea = {
  title: 'Starting and ending empires',
  order: 20,
  subjects: PRINTED_CARDS.map((p) => ({
    id: `card-${p.no}`,
    name: cardById(1000 + p.no).empire.name,
    text: `Ages: ${p.ages} · Set-up: ${p.setup} · Money: ${p.money} · Starts: ${p.starts}`.replaceAll('\n', ' '),
  })),
}
