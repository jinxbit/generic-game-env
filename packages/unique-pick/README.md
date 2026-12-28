# @game-platform/unique-pick

The platform's example game, and the template for every other game package.
Every round each player secretly picks a number from 1 to 5 at the same time;
once everyone has picked, the picks are revealed and every player whose number
nobody else picked scores it. First to the target score wins (or the highest
score after the last round). It's deliberately tiny, but it exercises every
platform feature: simultaneous moves, secret information, changing a move
before the reveal, concede mid-round, game end with ties. The platform's own
tests play it as their fixture.

This package is laid out exactly like a standalone game repo, so copying it is
the quickest way to start a new game.

## Entry points

| Entry | File | What it is | Loaded by |
| --- | --- | --- | --- |
| `@game-platform/unique-pick/rules` | `src/rules.ts` | `gameDefinition` (the `GameDefinition` from `@game-platform/sdk`), the game's types, option helpers. Pure: no React, no I/O. | browser **and Edge Functions** |
| `@game-platform/unique-pick/view` | `src/view.ts` | `ui` (a `GameUi`: the game's React view, options editor and tagline). | browser only |
| `@game-platform/unique-pick/testing` | `src/testing.ts` | `newGame`, `pick`, `pickAll` for tests. | tests only |

The rules and view are separate entry points so the Edge Functions never load
React.

## The contract

`GameState` (`@game-platform/sdk`) is an envelope. The framework owns
`players`, `turnOrder`, `actionHistory`, `adminModeActive`, `playMode`,
`hiddenInformationEnabled`, `gameType`, `rulesVersion` and `options`; the game
owns `game`, and keeps these envelope fields accurate:

- `status` — `'active'` once `setup` returns, `'completed'` when the game ends.
- `pendingPlayerIds` — **everyone who may act right now**: `[activePlayerId]`
  in a sequential turn, several ids in a simultaneous phase, `[]` when nobody
  is owed a move. Turn notifications, "your turn" badges, the hotseat hand-off
  and admin mode all read it, so it must never be stale.
- `activePlayerId` — the single player whose turn it is, or null in a
  simultaneous phase.
- `turn` and `phase` — a turn/round counter and a short phase id, projected
  into the database for listing screens and notifications.
- `winnerPlayerIds` — set when the game ends (several on a tie).

`GameDefinition` fields and hooks:

- `id` — stable, lowercase letters/digits/dashes; stored on every room
  (`games.game_type`). Never change it once games exist.
- `rulesVersion` — bump it when a change would make an existing game's
  history replay differently (see "Changing the rules" below).
- `title`, `turnLabel`, `minPlayers`, `maxPlayers` — what the platform shows
  and enforces around the game.
- `defaultOptions`, `normalizeOptions(raw)`, `describeOptions(options)` — the
  game's creation-time options. `normalizeOptions` must accept anything (a
  stored row may be missing or out of range).
- `newRoomOptions` (optional) — what the create-room form starts from, when
  it differs from `defaultOptions`. Change this, never `defaultOptions`, to
  recommend new options: a room that stored none replays from
  `defaultOptions`.
- `setup(lobby)` — build genesis from the seated players (`lobby.options` is
  already normalized).
- `applyAction(state, action)` — validate and apply one game action; reject
  anything illegal, including a player acting out of turn. Don't touch
  `actionHistory`.
- `onPlayerEliminated(state, playerId)` — after a CONCEDE; advance whatever the
  leaver's move was blocking.
- `nextForcedAction(state)` — a move with exactly one legal option, or null.
  The framework folds these into the triggering action's single log entry.
- `redactGame(state, viewerId)` / `isActionSecret(entry, state, viewerId)` —
  what's hidden from whom *right now*. `redactGame` masks the state (a
  player's view of it is all their client ever gets); `isActionSecret` says
  when a log entry's action or narration would reveal something to a viewer,
  and must cover every secret the entry touches, including cards it drew.
  They must agree, or the log leaks what the state hides.
- `describeAction(action, before, after)` — log narration (`{player}` is
  replaced with the actor's name); give secret actions a `redactedMessage`
  that still says what's public ("played 7 and drew a card"). For a
  hidden-information game the server narrates each entry when it writes it,
  so every player's log is complete; `redactedMessage` is what a player sees
  while the entry is secret from them. A step that cascades into more worth
  its own line (an achievement claimed, a new round) can add `extraLines`,
  each naming its own player; they're shown to everyone, so keep secrets out
  of them.
- `describePhase(phase)` — label for listing screens and notifications.
- `reviewStops(entries)` (optional) — where each "turn" starts, for history
  review's turn-at-a-time stepping (`packages/sdk/src/reviewStops.ts`):
  log positions from 0 (genesis) to `entries.length` (now). Read only each
  entry's action type, player and round, since a redacted viewer's log has
  `HIDDEN_ACTION` placeholders. Omit for one stop per round.
- `assetKinds` (optional) — kinds of reusable **asset** a game can start
  from, such as a saved map. The platform stores them in its asset library
  (the `game_assets` table), lets a room pick one (or have one picked at
  random at Start), and copies the chosen payload into the room; `setup`
  receives it as `lobby.assets[kind]` and it stays on the state as
  `GameState.assets`. Per kind: `label`, `normalize(raw)` (validate a stored
  payload — it comes from a client-writable row, so accept anything),
  `playerRange(data)` (which player counts it suits), and optionally
  `extract(state)` ("save this game's map"). The view's `GameUi.assetKinds`
  supplies a `Preview` and optionally an `Editor` for each kind. Rise & Fall's
  saved maps (`packages/rise-and-fall/src/savedMap.ts`) are the example.
- `GameUi.layout` (optional, view side) — `'page'` (the default) puts the
  game's `View` in the platform's page between its header, log and chat;
  `'fullWindow'` gives the view the whole window and hands it the platform's
  pieces instead as `GameViewProps.platform` (menu, history buttons, review
  banner, notices, chat, log), for the view to place itself. 7 Ages' map
  table (`packages/seven-ages/src/view/table/MapTable.tsx`) is the example;
  keep the view working without `platform` too. `GameUi.ownReview` leaves the
  platform's "Review history" button out, for a game that steps through its
  past itself (`PlatformSlots.stateAfter`).

Every game action must carry `playerId: string`; the framework reserves the
action types `CONCEDE`, `UNDO_ACTION`, `REDO_ACTION`, `SET_ADMIN_MODE`,
`CHANGE_RULES` and `HIDDEN_ACTION`.

The view (`GameUi`, from `@game-platform/sdk/ui`) gets `state`, the seated
`players`, `myPlayerId` (null when read-only), `submitting`, and `onAction` to
submit a move — the platform routes it to the right write path and shows any
rejection.

History review is the platform's: one mode for every game, stepping a turn
(`reviewStops`) or a move at a time, opening right after the viewer's own last
move, with the log panel highlighting the step and jumping on a click. While a
step is shown, `state` is where it ended and the optional `review` prop is
the step itself — `before` (where it started), its log `entries` and its
`granularity` — so the view can explain what happened (highlight what moved,
show what changed) instead of just where it ended. A view that ignores
`review` still works. Don't build a second review mode into a game.

## Rules every game must follow

1. **Deterministic.** Every hook is a pure function of its inputs: no
   `Math.random()`, no `Date.now()`, no module-level mutable state. The whole
   game is replayed from genesis on undo, on every server submission, when a
   client rebuilds state from a delta, and in tests. For randomness, draw
   from the game's own seed with `gameRandom` from `@game-platform/sdk` —
   see "Randomness" below.
2. **Server-safe rules.** Everything reachable from the `rules` entry runs in
   Supabase Edge Functions (Deno): no React, no JSON imports without
   `with { type: 'json' }`, and **every relative import carries an explicit
   `.ts` extension** — a missing one only fails at deploy time.
3. **Never mutate.** Return new objects; the framework keeps the old ones for
   undo, review and the log.
4. **One submitted action, one log entry.** Use `nextForcedAction` for
   follow-ups nobody needs to be asked about.

## A computer player (optional)

A game can offer computer players in hotseat rooms: export a
`chooseMove(state, playerId, seed)` from an entry point of its own (never
from `rules`, which the server loads) and list it in the site's
`src/games/computerPlayers.ts`. It runs in a worker in the owner's browser, must
return an action the rules accept, and must return the same one for the same
state and seed. One that thinks for seconds can also say how to split that into
pieces (`ComputerPlayer.thinking` there), which the site spreads over the
device's cores. `packages/seven-ages/src/ai` is the example.

## Randomness

`setup`, `applyAction` and `onPlayerEliminated` receive a `random` argument
(`Random` from `@game-platform/sdk`: `next()`, `int(min, max)`,
`pick(items)`, `shuffle(items)`). It's the only randomness a rule may use:

```ts
setup(lobby, random) {
  const firstPlayerId = random.pick(lobby.turnOrder)
  // ...
}

applyAction(state, action, random) {
  const roll = random.int(1, 6)
  // ...
}
```

Every number a hook draws is recorded — on the move's log entry
(`LoggedAction.random`), or for `setup` on the state (`setupRandom`) — and
replay feeds the recorded numbers back instead of rolling again. So a replay
never needs the seed, and the rules must draw exactly the same numbers in the
same order every time they're given the same state and action.

Where fresh numbers come from is the platform's business: for a rule-enforced
game, a seed that never leaves the server, keyed by the move's position, so
undoing a move and making it again draws the same numbers. Two things follow
for a game:

- **Setup may deal secrets.** A hidden-information game's players receive
  genesis as their own view, never the numbers setup drew, so shuffling a
  deck or dealing hands in `setup` is fine as long as `redactGame` masks them.
- **Mask what a draw decides.** Recorded numbers never reach a redacted
  player, so a draw leaks only through what your hooks expose: mask the drawn
  card in `redactGame`, and mark its entry secret in `isActionSecret` while
  its narration or action would give it away.

A room can also lock a move against undo once it has revealed something —
including random numbers a player has seen (see the platform README's "Undo
in a shared game"). That's judged with your `isActionSecret`, so keeping it
accurate matters here too.

## Changing the rules

A game in progress is replayed under the `rulesVersion` it started with. A
change that can't alter any existing game's history (new wording, a fix to an
unreachable branch) can ship as-is. A change that can — different scoring,
a new legality check — needs a new `rulesVersion`, and the old definition must
stay registered until no game uses it. The simplest way is to keep the old
version installed under an npm alias and register both in the platform's
`src/games/registry.ts`:

```jsonc
// platform package.json
"@you/my-game": "^2.0.0",
"@you/my-game-v1": "npm:@you/my-game@^1.0.0"
```

A game already under way can move to the newer version from its room: the
platform shows the room's owner a banner when one is out (Apply or Ignore) and
has "Change rules version" in the room menu. The change is an entry of the
game's log (`CHANGE_RULES`, `packages/sdk/src/changeRules.ts`), so the moves
before it still replay under the old rules, the ones after it under the new,
and Undo takes it back (the owner's or an admin's only, like the change). The new definition allows it by setting
`rulesUpdates`: `from` (the oldest version a game can move on from), `notes`
(one plain sentence per version on what changed) and, for a game that keeps on
its state which rules apply, `adopt(state, fromVersion, random)`. The new rules
count at once, also in the middle of a turn, so `adopt` must leave a position
that can be played on. Shark's needs no `adopt`; 7 Ages' is
`packages/seven-ages/src/engine/rulesUpdates.ts`. `adopt` is replayed like any rule, so don't change what it does for a version
that has shipped.

## Making a new game in its own repo

1. Copy this package into a new repo and rename it (`name` in `package.json`,
   `id`/`title` in `rules.ts`, `id` in `view.ts`).
2. Depend on `@game-platform/sdk` as a peer dependency, and publish the
   package (GitHub Packages works for private repos) — or install it straight
   from git.
3. Write the rules, view and options editor. Test the rules against the real
   framework with `@game-platform/sdk/testing` (`seatPlayers`, `act`) — see
   `src/__tests__/` here.
4. In the platform repo, add the package to the platform's `package.json`,
   register its rules in `src/games/registry.ts` and its UI in
   `src/games/ui.ts`, and map its `rules` entry in
   `supabase/functions/deno.json` (for a package in `node_modules`, e.g.
   `"@you/my-game/rules": "../../node_modules/@you/my-game/src/rules.ts"`).
   `src/test/__tests__/edgeFunctionImports.test.ts` fails if that mapping is
   missing.

No database migration is needed: the database stores `GameState` as opaque
JSON and only reads the envelope's `status`, `phase`, `turn`,
`pendingPlayerIds` and `activePlayerId`.
