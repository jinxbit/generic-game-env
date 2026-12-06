-- Play-test results for the 7 Ages play-test page (./playtest.tsx), for a
-- LOCAL Supabase only. Deliberately not a migration (supabase/migrations/
-- would push it to pre-production): apply it by hand, once, to the local
-- stack —
--   * Supabase Studio, http://127.0.0.1:54323 → SQL editor → paste → Run, or
--   * psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" -f packages/seven-ages/ux/playtestResults.sql
-- `supabase db reset` drops it; run it again after one. Re-running is safe.
--
-- playtest_results: the current result per case (the page upserts it).
-- playtest_history: every Pass / Fail / Skip ever recorded, with the hash of
-- the code it was tested on, so results across versions stay visible.
-- No login: the page uses the anon key, and the local stack is yours alone.

create table if not exists public.playtest_results (
  case_id text primary key,
  result text not null check (result in ('pass', 'fail', 'skip')),
  note text not null default '',
  hash text not null default '',
  tested_at timestamptz not null default now()
);

create table if not exists public.playtest_history (
  id bigserial primary key,
  case_id text not null,
  result text not null check (result in ('pass', 'fail', 'skip')),
  note text not null default '',
  hash text not null default '',
  tested_at timestamptz not null default now()
);

alter table public.playtest_results enable row level security;
alter table public.playtest_history enable row level security;

drop policy if exists "playtest results: anyone" on public.playtest_results;
create policy "playtest results: anyone" on public.playtest_results for all to anon, authenticated using (true) with check (true);
drop policy if exists "playtest history: anyone" on public.playtest_history;
create policy "playtest history: anyone" on public.playtest_history for all to anon, authenticated using (true) with check (true);

grant select, insert, update, delete on public.playtest_results, public.playtest_history to anon, authenticated;
grant usage, select on sequence public.playtest_history_id_seq to anon, authenticated;

-- Let PostgREST see the new tables straight away.
notify pgrst, 'reload schema';
