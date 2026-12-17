-- game_history_entries: large log entries kept outside game_state
--
-- A rule-enforced game's whole state, its log included, is stored gzipped in
-- one game_state row, and every move reads, unpacks, repacks and rewrites
-- that row. In a long 7 Ages game most of those bytes are a few dozen log
-- entries carrying chronicle text: in Lior's game ULU5V (17 Dec 2026), 36 of
-- 1,083 entries were 79% of the log. Every move paid for them again.
--
-- So the Edge Functions now write each log entry above a size threshold here,
-- once, and keep a small stub in its place in game_state (the stub keeps the
-- entry's action type and small fields, plus this row's id). The stubs are
-- filled back in only where the whole entry is needed: undo and redo (a
-- replay), a read that sends those entries to a browser, and the chronicle
-- functions. See src/lib/historyStubs.ts.
--
-- Rows are written once and never changed. `id` is a fresh random id per
-- entry, so two writers racing on the same position can never overwrite
-- each other's row: the one that loses the game_state compare-and-swap just
-- leaves an unreferenced row behind.
--
-- `entry` is the whole LoggedAction as gzip+base64 JSON: secret details of a
-- hidden-information game included, so like game_secrets (0002) RLS is on
-- with deliberately no policy, grants revoked, and only the Edge Functions'
-- service role reads or writes it. Not in the Realtime publication.
--
-- Re-runnable, like the baseline, for audit-and-fix-migrations.yml.

create table if not exists public.game_history_entries (
  id text primary key,
  game_id uuid not null references public.games (id) on delete cascade,
  entry text not null,
  created_at timestamptz not null default now()
);

create index if not exists game_history_entries_game_id_idx on public.game_history_entries (game_id);

comment on table public.game_history_entries is
  'Server-only: large log entries of rule-enforced games, kept out of game_state (which holds a stub with this row''s id). Written once, never updated. RLS on with no policies: only the service role can touch it.';
comment on column public.game_history_entries.entry is
  'The whole log entry (LoggedAction) as gzip+base64 JSON, hidden information included. Never sent to a client as is.';

alter table public.game_history_entries enable row level security;
revoke all on table public.game_history_entries from anon, authenticated;
