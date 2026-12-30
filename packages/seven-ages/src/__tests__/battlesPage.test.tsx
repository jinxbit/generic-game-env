// The page for random battles against the computer (view/battles/BattlesPage.tsx).

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { BattlesPage } from '../view/battles/BattlesPage.tsx'
import { load, NOTHING_YET, save } from '../view/battles/saved.ts'

beforeEach(() => {
  localStorage.clear()
  save({ ...NOTHING_YET, battle: { recipe: { seed: 7919 * 5, era: 'ancient', side: 'defend' }, moves: [], again: false } })
})
afterEach(cleanup)

const button = (name: RegExp) => screen.queryByRole('button', { name })
const tally = () => screen.getByLabelText('Your battles so far').textContent

/** Everybody in, stand every time, until the battle is over. */
async function fightOn() {
  for (let i = 0; i < 40 && !button(/Next battle/); i++) {
    const can = await waitFor(() => {
      const b = button(/Next battle/) ?? button(/Stand and fight/) ?? button(/Keep this card/) ?? button(/Add all units/)
      if (!b) throw new Error('nothing to press yet')
      return b
    })
    if (/Next battle/.test(can.textContent!)) return
    fireEvent.click(can)
    if (/Add all/.test(can.textContent!)) fireEvent.click(button(/^\W*(\w\W+)?Commit \d/)!)
  }
}
const counted = () => {
  const { won, lost, nobody } = load().tally
  return won + lost + nobody
}

it('fights a battle to its end and counts it once, though not when fought again', async () => {
  render(<BattlesPage onLeave={() => {}} />)
  expect(screen.getByRole('heading').textContent).toMatch(/^You defend/)
  expect(tally()).toBe('No battles fought yet')
  await fightOn()
  // Saved just after the result shows, when the computer's own move ended it.
  await waitFor(() => expect(counted()).toBe(1))

  const armies = load().battle!.recipe.seed
  fireEvent.click(button(/Take the other side/)!)
  expect(screen.getByRole('heading').textContent).toMatch(/^You attack/)
  expect(load().battle!.recipe.seed).toBe(armies)
  await fightOn()
  await waitFor(() => expect(tally()).toMatch(/won/))
  expect(counted()).toBe(1)

  fireEvent.click(button(/Next battle/)!)
  expect(load().battle!.recipe.seed).not.toBe(armies)
})

it('opens on the battle it was left in', async () => {
  const { unmount } = render(<BattlesPage onLeave={() => {}} />)
  await waitFor(() => expect(button(/Add all units/)).toBeTruthy())
  const left = load().battle!
  expect(left.moves.length).toBeGreaterThan(0)
  unmount()
  render(<BattlesPage onLeave={() => {}} />)
  const now = load().battle!
  expect(now.recipe).toEqual(left.recipe)
  expect(now.moves.map((x) => [x.action, x.random])).toEqual(left.moves.map((x) => [x.action, x.random]))
})

it('deals another battle when an untouched one does not fit the side asked for, also after taking the other side', async () => {
  render(<BattlesPage onLeave={() => {}} />)
  fireEvent.change(screen.getByLabelText('Your side'), { target: { value: 'attack' } })
  expect(load().battle!.recipe.side).toBe('attack')
  // Any battle may come up here, and one with a Tactician of yours asks about the card first.
  await waitFor(() => expect(button(/Add all units|Keep this card|Stand and fight/)).toBeTruthy())
  const seed = load().battle!.recipe.seed
  fireEvent.change(screen.getByLabelText('Which ages'), { target: { value: 'modern' } })
  expect(load().battle!.recipe).toMatchObject({ era: 'modern', side: 'attack' })
  expect(load().battle!.recipe.seed).not.toBe(seed)
})

it('goes back on Home', () => {
  const onLeave = vi.fn()
  render(<BattlesPage onLeave={onLeave} />)
  fireEvent.click(button(/Home/)!)
  expect(onLeave).toHaveBeenCalled()
})
