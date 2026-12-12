-- chronicle_batches: requests to Claude waiting in the Message Batches API
--
-- A game's chronicle can ask Claude through the Message Batches API instead
-- of a live call (Lior, 12 Dec 2026): half the price, but the reply comes
-- minutes (at most 24 hours) later, far past an Edge Function's life. So
-- `chronicle-ai` submits the batch and notes it here, and a later
-- `chronicle-ai` call with `{ gameId, collect: true }` (made by any open
-- view of the game, GamePage.tsx) checks the batches still pending, and for
-- each that ended keeps its reply exactly as a live reply is kept (the
-- game's `keep`, then the same compare-and-swap write and view push).
--
-- `request` holds what was sent (system prompt, prompt with any hidden
-- context the server added, model, effort, token limit), so a reply that
-- needs a fix round can be asked again in the same conversation; `context`
-- and `player_id` are what `keep` needs. `claims` counts the times a call
-- took the row to collect it: a collector claims a row by bumping it from
-- the value it read, so two open views never keep the same reply twice.
-- `outcome` is the result a waiting client reads back (the body a live
-- `chronicle-ai` call would have answered).
--
-- Like game_secrets (0002): RLS on, deliberately no policy, grants revoked.
-- Only the Edge Functions' service role reads and writes it; a prompt can
-- carry another player's private notes. Not in the Realtime publication.
--
-- Re-runnable.

create table if not exists public.chronicle_batches (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games (id) on delete cascade,
  caller_user_id uuid not null,
  player_id text not null,
  kind text not null,
  batch_id text not null,
  request jsonb not null,
  context jsonb,
  fixed boolean not null default false,
  status text not null default 'pending' check (status in ('pending', 'collecting', 'done', 'failed')),
  claims integer not null default 0,
  outcome jsonb,
  created_at timestamptz not null default now(),
  claimed_at timestamptz,
  ended_at timestamptz
);

create index if not exists chronicle_batches_open_idx
  on public.chronicle_batches (game_id)
  where status in ('pending', 'collecting');

comment on table public.chronicle_batches is
  'Chronicle requests to Claude sent through the Message Batches API, until their replies are kept (supabase/functions/chronicle-ai). Server-only: RLS on with no policies.';

alter table public.chronicle_batches enable row level security;
revoke all on table public.chronicle_batches from anon, authenticated;
