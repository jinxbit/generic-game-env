// Why the AI did what it did with an empire in a turn (Lior, 28 Dec 2026: "If
// you can add to the report the decision making data of the empire, that would
// be great!"): its goal where the AI has one, what it valued each possible
// action at, the chosen one against the runner-up, what weighed most, and how it
// then carried the action out. Nothing of it was kept in the game: the AI is
// asked again in the position it was in, with the numbers it played with (the
// same way as the Why in "What happened" on the board), so where today's AI
// would choose otherwise the page says so.
import { useEffect, useState } from 'react'
import { named, sentence, signed, type Change, type Choice, type Option, type Thought } from '@game-platform/seven-ages/why'
import type { Asked } from '../src/training/glory.ts'
import type { WatchData } from '../src/training/view.ts'

let worker: Worker | null = null
let requests = 0
const known = new WeakMap<Asked, Promise<Thought>>()

function ask(asked: Asked, data: WatchData): Promise<Thought> {
  const before = known.get(asked)
  if (before) return before
  const w = (worker ??= new Worker(new URL('./why.worker.ts', import.meta.url), { type: 'module' }))
  const id = ++requests
  const thought = new Promise<Thought>((resolve, reject) => {
    const done = () => {
      w.removeEventListener('message', onMessage)
      w.removeEventListener('error', onError)
    }
    const onMessage = ({ data: answer }: MessageEvent<{ id: number; thought?: Thought; error?: string }>) => {
      if (answer.id !== id) return
      done()
      if (answer.thought) resolve(answer.thought)
      else reject(new Error(answer.error))
    }
    const onError = () => {
      done()
      w.terminate()
      if (worker === w) worker = null
      reject(new Error('The AI could not be asked.'))
    }
    w.addEventListener('message', onMessage)
    w.addEventListener('error', onError)
    w.postMessage({ id, state: asked.state, player: asked.player, action: asked.action, numbers: data.numbers[seatOf(asked)] ?? {} })
  })
  known.set(asked, thought)
  thought.catch(() => known.delete(asked))
  return thought
}

const seatOf = (asked: Asked) => Number(asked.player.slice(1)) - 1
/** What somebody other than the AI said of a move: a reason stands for all the moves made on it. */
const toldBy = (asked: Asked, data: WatchData): string | null => {
  if (!data.outside?.includes(seatOf(asked))) return null
  const from = Object.keys(data.reasons ?? {}).map(Number).filter((i) => i <= asked.at)
  return from.length ? data.reasons![Math.max(...from)] : ''
}

/** `chose`: where its player placed the markers; `moves`: those that carried its actions out. `name` as the game has it. */
export function WhyTurn({ chose, moves, data, empire, name }: { chose?: Asked; moves: Asked[]; data: WatchData; empire: string; name: string }) {
  const [thoughts, setThoughts] = useState<{ chose?: Thought; moves: Thought[] } | null>(null)
  const [error, setError] = useState('')
  const told = chose && toldBy(chose, data)
  useEffect(() => {
    if (told !== undefined && told !== null) return
    let left = false
    void (async () => {
      const first = chose && (await ask(chose, data))
      if (!left) setThoughts({ chose: first, moves: [] })
      const rest: Thought[] = []
      for (const m of moves) {
        if (left) return
        rest.push(await ask(m, data))
      }
      if (!left) setThoughts({ chose: first, moves: rest })
    })().catch((e: Error) => { if (!left) setError(e.message) })
    return () => { left = true }
  }, [chose, moves, data, told])
  if (told !== undefined && told !== null) {
    const reasons = [...new Set([told, ...moves.map((m) => toldBy(m, data) ?? '')])].filter(Boolean)
    return reasons.length ? <>{reasons.map((x) => <p key={x}>{x}</p>)}</> : <p>This seat wasn’t played by the AI, and gave no reason.</p>
  }
  if (error) return <p className="error">Its reasons could not be worked out: {error}</p>
  if (!thoughts) return <p className="muted">Asking the AI again…</p>
  // Its own marker's, or for an empire started this turn the one in front of the player.
  const all = thoughts.chose?.choices ?? []
  const choice = all.find((c) => c.empireId === empire) ?? (moves.some((m) => m.action.type === 'START_EMPIRE') || !chose?.state.game.empires[empire] ? all.find((c) => !c.empireId && c.action === 'start') : undefined)
  const own = (thoughts.chose?.said ?? []).filter((x) => x.startsWith(`${name}: `)).map((x) => x.slice(name.length + 2))
  const how = thoughts.moves.flatMap((x) => x.choices)
  const said = [...new Set(thoughts.moves.flatMap((x) => x.said))]
  const changed = [thoughts.chose, ...thoughts.moves].some((x) => x && !x.same)
  return (
    <div className="why">
      {changed && <p className="small"><span className="tag">another version played</span> The AI that explains isn’t the one that played this game, and would do some of it otherwise. This is how it judges today.</p>}
      {own.map((x) => <p key={x}>{!x.startsWith('done for') && <strong>Goal: </strong>}{x[0].toUpperCase() + x.slice(1)}</p>)}
      {choice ? <Chosen choice={choice} /> : <p>No choice of an action was found for this turn.</p>}
      {how.length > 0 && <><h4>How it carried it out</h4>{how.map((c, i) => <How key={i} choice={c} />)}</>}
      {said.map((x) => <p key={x} className="small">{x}</p>)}
    </div>
  )
}

function Chosen({ choice }: { choice: Choice }) {
  const [own, next] = [choice.options.find((o) => o.chosen), choice.options.find((o) => !o.chosen)]
  return (
    <>
      {own && <p><strong>{own.text}</strong>: {sentence(choice).replace(/^It /, 'it ')}{next && <> Next best: <strong>{next.text}</strong>, {signed(next.worth)}.</>}</p>}
      <Options options={choice.options} because={choice.because} />
    </>
  )
}

/** One decision on the way, folded: what it did, what it weighed. */
function How({ choice }: { choice: Choice }) {
  const chosen = choice.options.filter((o) => o.chosen)
  return (
    <details>
      <summary>{choice.about}: {chosen.slice(0, 3).map((o) => o.text).join(', ')}{chosen.length > 3 && ` and ${chosen.length - 3} more`}</summary>
      <p>{sentence(choice)}</p>
      <Changes changes={choice.because} />
      <Options options={choice.options} />
    </details>
  )
}

function Options({ options, because }: { options: Option[]; because?: Change[] }) {
  const most = Math.max(0.05, ...options.map((o) => o.worth))
  return (
    <ul className="why-options">
      {options.map((o) => {
        const changes = o.chosen ? because : o.because
        const row = <><span className={o.chosen ? 'own' : ''}>{o.text}{o.chosen && ' (chosen)'}</span><i aria-hidden><b className={o.chosen ? 'own' : ''} style={{ width: `${Math.max(0, Math.min(100, (100 * o.worth) / most))}%` }} /></i><span className="num">{signed(o.worth)}</span></>
        return <li key={o.text}>{changes?.length ? <details><summary>{row}</summary><Changes changes={changes} /></details> : <div>{row}</div>}</li>
      })}
    </ul>
  )
}

const Changes = ({ changes }: { changes: Change[] }) => (changes.length ? <p className="small">{changes.slice(0, 6).map((c) => `${named(c.part)[0]} ${signed(c.glory)}`).join(', ')}.</p> : null)
