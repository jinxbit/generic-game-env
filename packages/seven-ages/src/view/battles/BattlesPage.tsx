// Random battles against the computer (Lior, 29 Dec 2026: "a ux where I can
// play random battles against the computer"): one battle after another, with no
// room, no sign-in and no server. The page opens on a battle. Each is made up
// by ../../battles/make.ts and fought on the game's own battle board
// (../table/CombatBoard.tsx) under the game's own rules; the computer is the
// one that plays whole games (../../ai/player.ts).
//
// What the map and the empire cards would tell stands over the board (where
// they fight) and under each side's name on it: its age, what it comes to with
// everybody in, what adds to that, and its special where it counts in battle.
// When a battle is over its result ends with what to do next: another one, the
// same one again, or the same one from the other side. A battle fought again
// isn't counted, since its armies are known by then.
//
// On a phone the buttons are at the bottom left, for the left thumb.

import { useEffect, useMemo, useState } from 'react'
import { ageOf } from '../../data/progress.ts'
import { ERAS, makeBattle, muster, outcome, owed, resume, SEATS, send, winner, type Era, type Muster, type Recipe, type Side } from '../../battles/make.ts'
import { specialsOf } from '../../engine/query.ts'
import { cardById } from '../../data/cards/index.ts'
import type { GameState } from '../../rules.ts'
import type { GameAction } from '../../types.ts'
import { SpecialText } from '../SpecialText.tsx'
import { CombatBoard, type BattleTable } from '../table/CombatBoard.tsx'
import { makeQueries } from '../table/context.ts'
import { load, NOTHING_YET, save, type Saved, type Wanted } from './saved.ts'

const fresh = () => globalThis.crypto.getRandomValues(new Uint32Array(1))[0]
const nothing = () => {}

interface Fought {
  /** Tells one fight from the next, also over the same battle: a half-made choice must not pass between them. */
  id: number
  recipe: Recipe
  /** The position it began from. */
  start: GameState
  state: GameState
  again: boolean
}

const begin = (recipe: Recipe, again: boolean): Fought => {
  const start = makeBattle(recipe)
  return { id: fresh(), recipe, start, state: start, again }
}
const another = (w: Wanted): Fought => begin({ seed: fresh(), era: w.era, side: w.side === 'either' ? (fresh() % 2 ? 'attack' : 'defend') : w.side }, false)

/** The battle this browser was left in, or a new one. */
function open(saved: Saved): Fought {
  const b = saved.battle
  if (b) {
    try {
      return { id: fresh(), recipe: b.recipe, start: makeBattle(b.recipe), state: resume(b.recipe, b.moves), again: b.again }
    } catch {
      // From before a change of the rules: it can't be told any more.
    }
  }
  return another(saved.wanted)
}

export function BattlesPage({ onLeave }: { onLeave: () => void }) {
  const [opened] = useState(() => {
    const saved = load()
    return { saved, fight: open(saved) }
  })
  const [wanted, setWanted] = useState(opened.saved.wanted)
  const [tally, setTally] = useState(opened.saved.tally)
  const [fight, setFight] = useState(opened.fight)
  const [error, setError] = useState<string | null>(null)
  const { recipe, start, state, again } = fight
  const me = SEATS[recipe.side]
  const over = outcome(state)
  const won = winner(state)

  useEffect(() => save({ wanted, tally, battle: { recipe, moves: state.actionHistory, again } }), [wanted, tally, recipe, state, again])

  const move = (action: GameAction) => {
    const r = send(state, action, fresh)
    if (!r.ok) return setError(r.error)
    setError(null)
    setFight({ ...fight, state: r.state })
    const ended = winner(r.state)
    if (ended && !again) {
      const how = ended === 'nobody' ? 'nobody' : ended === recipe.side ? 'won' : 'lost'
      setTally((x) => ({ ...x, [how]: x[how] + 1 }))
    }
  }

  // The computer answers as soon as it is asked, before the person has chosen.
  useEffect(() => {
    const id = setTimeout(() => {
      try {
        const action = owed(state, recipe)
        if (action) move(action)
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e))
      }
    }, 0)
    return () => clearTimeout(id)
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- once for each position
  }, [state])

  const go = (next: () => Fought) => {
    setError(null)
    setFight(next())
  }
  const next = () => go(() => another(wanted))
  const choose = (w: Wanted) => {
    setWanted(w)
    // A battle nobody has touched yet makes way for one that fits; a battle under way is fought to its end.
    if (!state.actionHistory.some((x) => x.action.playerId === me && x.action.type !== 'RESOLVE_CONFLICT') && !over) go(() => another(w))
  }

  const queries = useMemo(() => makeQueries(state, []), [state])
  const t: BattleTable = {
    ...queries,
    state,
    g: state.game,
    me,
    myTurn: state.pendingPlayerIds.includes(me),
    submitting: false,
    act: (a) => move({ ...a, playerId: me } as GameAction),
    setPeek: nothing,
    centre: nothing,
    combatOpen: true,
    setCombatOpen: nothing,
    battleResult: over?.seq ?? null,
    setBattleResult: nothing,
  }
  const { field, facts } = useMemo(() => brought(start), [start])
  const fought = tally.won + tally.lost + tally.nobody
  const verdict = won === 'nobody' ? 'Both armies are gone.' : won === recipe.side ? 'You hold the field.' : 'You lost the field.'

  return (
    <div className="fixed inset-0 flex h-[100dvh] justify-center overflow-hidden bg-neutral-950 text-neutral-100">
      <main className="flex min-h-0 w-full max-w-4xl flex-col gap-2 p-2 min-[900px]:p-4">
        <header className="flex items-center gap-3">
          <button type="button" className={quiet} onClick={onLeave}>
            Home
          </button>
          <div className="min-w-0">
            <h1 className="truncate text-base font-semibold">
              You {recipe.side === 'attack' ? 'attack' : 'defend'} {field.name} ({field.kind === 'land' ? field.terrain : 'at sea'})
            </h1>
            <p className="text-xs text-neutral-400" aria-label="Your battles so far">
              {fought ? `${tally.won} won, ${tally.lost} lost${tally.nobody ? `, ${tally.nobody} with both armies gone` : ''}` : 'No battles fought yet'}
              {fought > 0 && (
                <button type="button" className="ml-2 underline" onClick={() => setTally(NOTHING_YET.tally)}>
                  Clear
                </button>
              )}
            </p>
          </div>
        </header>
        {error && (
          <p role="alert" className="rounded bg-rose-950 px-2 py-1 text-sm text-rose-200">
            {error}
          </p>
        )}
        <CombatBoard
          key={fight.id}
          t={t}
          practice={{
            facts,
            next: (
              <div className="flex flex-col items-start gap-2">
                <strong className={`text-base ${won === recipe.side ? 'text-emerald-300' : won === 'nobody' ? 'text-neutral-200' : 'text-rose-300'}`}>
                  {verdict}
                  {again && <span className="ml-2 text-xs font-normal text-neutral-400">Fought before, so not counted</span>}
                </strong>
                <div className="flex flex-wrap gap-2">
                  <button type="button" data-key-submit className="rounded bg-rose-700 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-600" onClick={next}>
                    Next battle
                  </button>
                  <button type="button" className={quiet} onClick={() => go(() => begin(recipe, true))} title="The same armies in the same place, with new cards">
                    Fight it again
                  </button>
                  <button type="button" className={quiet} onClick={() => go(() => begin({ ...recipe, side: recipe.side === 'attack' ? 'defend' : 'attack' }, true))} title="The same armies in the same place, with new cards">
                    Take the other side
                  </button>
                </div>
              </div>
            ),
          }}
        />
        <footer className="mt-auto flex flex-wrap items-center gap-2 text-xs text-neutral-400">
          {!over && (
            <button type="button" className={quiet} onClick={next} title="Leave this battle uncounted and get another">
              Skip this battle
            </button>
          )}
          <select aria-label="Your side" className={select} value={wanted.side} onChange={(e) => choose({ ...wanted, side: e.target.value as Wanted['side'] })}>
            <option value="either">Either side</option>
            <option value="attack">I attack</option>
            <option value="defend">I defend</option>
          </select>
          <select aria-label="Which ages" className={select} value={wanted.era} onChange={(e) => choose({ ...wanted, era: e.target.value as Era })}>
            {(Object.keys(ERAS) as Era[]).map((id) => (
              <option key={id} value={id}>
                {ERAS[id].label}
              </option>
            ))}
          </select>
        </footer>
      </main>
    </div>
  )
}

const quiet = 'rounded border border-neutral-600 px-3 py-2 text-sm text-neutral-200 hover:bg-neutral-800'
const select = 'rounded border border-neutral-700 bg-neutral-900 px-2 py-2 text-sm text-neutral-200'

/** Where they fight, and what each side brings: what the map and the empire cards tell in a game. */
function brought(start: GameState) {
  const { ctx } = makeQueries(start, [])
  const { attack, defend, area } = muster(start)
  const side = (role: Side, x: Muster) => {
    const e = start.game.empires[role]
    const plus = x.detail.modifiers.filter((m) => m.value)
    return (
      <>
        <span title="What this side comes to at the start with every unit in, before its card">
          Age {ageOf(e.level)}, all in: <strong className="text-neutral-100">{x.detail.total}</strong> + card
          {plus.length > 0 && ` (${plus.map((m) => `${m.label} +${m.value}`).join(', ')})`}
        </span>
        {specialsOf(ctx, e).combat?.length ? (
          <details>
            <summary className="cursor-pointer">Special in battle</summary>
            <SpecialText card={cardById(e.cardId)} on compact />
          </details>
        ) : null}
      </>
    )
  }
  return { field: start.game.map.areas.find((a) => a.id === area)!, facts: { active: side('attack', attack), defender: side('defend', defend) } }
}
