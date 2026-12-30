/**
 * Sends moves the page has already shown, one after another, in the
 * background: GamePage.tsx's submitShownAhead runs a move's rules locally,
 * shows the result at once (as 18xx.games does) and hands the move here.
 *
 * Each move is sent only once the one before it was answered, so it goes
 * against the state that move led to. If the server refuses one (or the call
 * fails), every move queued after it is dropped unsent, since each was worked
 * out on top of it, and `settled` tells the page to go back to the last state
 * the server confirmed. `pending` counts moves shown but not yet answered;
 * while it is above zero, the page keeps showing its own result rather than a
 * confirmed state that is already behind it.
 *
 * Pure of React and of the network: GamePage supplies `send` and the
 * reactions, and src/lib/__tests__/movesAhead.test.ts drives it directly.
 */
export type SendResult<R> = ({ ok: true } & R) | { ok: false; error: string; quiet?: boolean }

export interface MovesAheadHandlers<A, R> {
  send(action: A): Promise<SendResult<R>>
  /** The server accepted a move; `remaining` is how many are still on their way after it. */
  confirmed(result: { ok: true } & R, remaining: number): void
  /** The server refused a move, or sending it failed; the moves after it are dropped. `quiet`: `send` said nobody needs to hear of it, and no other move was dropped with it. */
  refused(error: string | unknown, quiet: boolean): void
  /** Nothing is on its way any more. `refused`: whether the run ended in a refusal. */
  settled(refused: boolean): void
  /** `pending` changed. */
  pendingChanged?(pending: number): void
}

export interface MovesAhead<A> {
  /** Queues a move the page has already shown; resolves once it was answered (or dropped): whether it was accepted. */
  submit(action: A): Promise<boolean>
  /** Resolves once every queued move was answered or dropped. */
  idle(): Promise<void>
  readonly pending: number
}

export function createMovesAhead<A, R>(handlers: MovesAheadHandlers<A, R>): MovesAhead<A> {
  let pending = 0
  let refused = false
  let chain: Promise<unknown> = Promise.resolve()

  function done() {
    pending -= 1
    handlers.pendingChanged?.(pending)
  }

  return {
    get pending() {
      return pending
    },
    idle: async () => void (await chain),
    submit(action) {
      pending += 1
      handlers.pendingChanged?.(pending)
      const sent = chain.then(async () => {
        let answered = false
        try {
          if (refused) return false
          const result = await handlers.send(action)
          if (!result.ok) {
            refused = true
            handlers.refused(result.error, Boolean(result.quiet) && pending === 1)
            return false
          }
          done()
          answered = true
          handlers.confirmed(result, pending)
          return true
        } catch (error) {
          refused = true
          handlers.refused(error, false)
          return false
        } finally {
          if (!answered) done()
          if (pending === 0) {
            const ended = refused
            refused = false
            handlers.settled(ended)
          }
        }
      })
      chain = sent
      return sent
    },
  }
}
