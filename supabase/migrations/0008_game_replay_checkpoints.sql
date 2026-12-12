-- game_replay_checkpoints: saved states partway through a game, for undo/redo
--
-- Undo and redo re-derive the game by replaying its log from genesis
-- (packages/sdk/src/replay.ts). On a long 7 Ages game that replay alone took
-- ~1.3 s of CPU, and the Edge Runtime's 2 s hard limit killed undo-action with
-- a bare 500 (Lior, 12 Dec 2026). So every write that brings a game's
-- effective history to a multiple of 20 entries also keeps that state here
-- (writeGameStateCAS / keepReplayCheckpoints in
-- supabase/functions/_shared/gameEnforcement.ts), and undo/redo replay from
-- the furthest one that still fits (packages/sdk/src/replayCheckpoints.ts).
--
-- One row per game. `checkpoints` is a JSON array of
-- `{ "position": <effective entries>, "gz": "<gzip+base64 GameState>" }`,
-- the newest few saved. It is a cache: a missing or stale entry just means a
-- longer replay, so nothing else reads it and it may be deleted at any time.
--
-- Like game_secrets (0002): RLS on, deliberately no policy, grants revoked.
-- A checkpoint is the whole state, hidden information included, so only the
-- Edge Functions' service role may read or write it. Not in the Realtime
-- publication.
--
-- Re-runnable.

create table if not exists public.game_replay_checkpoints (
  game_id uuid primary key references public.games (id) on delete cascade,
  checkpoints jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

comment on table public.game_replay_checkpoints is
  'Server-only cache of a few saved game states per game, so undo/redo replay from the nearest one instead of from genesis. RLS on with no policies: only the service role can touch it.';

alter table public.game_replay_checkpoints enable row level security;
revoke all on table public.game_replay_checkpoints from anon, authenticated;
