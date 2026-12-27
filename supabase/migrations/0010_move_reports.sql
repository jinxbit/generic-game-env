-- move_reports: "that was a bad move", said by a person about a computer player
--
-- Next to "Why" in 7 Ages' "What happened" a person can report a computer
-- player's move with a line of comment (PlatformSlots.reportMove). A report
-- carries all it takes to look at the move again without the room: the state
-- it was made in (`position`, the game_state encoding, without its log), the
-- log entries themselves (`moves`), what the computer player said it was
-- thinking (`notes`, opaque: the game's own) and the build of the page. They
-- are read with the service role: `npm run lab -- reports` writes them to
-- files (packages/chronicle-lab/src/moveReports.ts).
--
-- A report outlives its room and its writer (`on delete set null`), since it
-- becomes a test of the computer player. A position holds every hand, so RLS
-- lets a seated player add a report and nobody read one back: there is
-- deliberately no select, update or delete policy.
--
-- Re-runnable, like the baseline, for audit-and-fix-migrations.yml.

create table if not exists public.move_reports (
  id uuid primary key default gen_random_uuid(),
  game_id uuid references public.games (id) on delete set null,
  reporter_id uuid default auth.uid() references auth.users (id) on delete set null,
  game_type text not null,
  rules_version integer not null,
  from_entry integer not null,
  to_entry integer not null,
  comment text not null default '' constraint move_reports_comment_length check (char_length(comment) <= 4000),
  moves jsonb not null,
  position jsonb not null,
  notes jsonb,
  build text not null default '',
  created_at timestamptz not null default now(),
  constraint move_reports_size check (octet_length(position::text) + octet_length(moves::text) + coalesce(octet_length(notes::text), 0) <= 8000000)
);

create index if not exists move_reports_game_id_idx on public.move_reports (game_id);

comment on table public.move_reports is
  'Computer players'' moves a person called bad, each with the position it was made in, for improving the computer player. Seated players may insert; only the service role reads.';
comment on column public.move_reports.from_entry is
  'Index in the game''s log of the first move reported; the position is the state just before it. to_entry: the last.';
comment on column public.move_reports.position is
  'The GameState just before from_entry with an empty actionHistory, encoded like game_state.state (src/lib/gameStateCompression.ts).';

alter table public.move_reports enable row level security;

drop policy if exists "seated players can report a move" on public.move_reports;
create policy "seated players can report a move"
  on public.move_reports for insert
  to authenticated
  with check (
    reporter_id = (select auth.uid())
    and exists (
      select 1 from public.players p
      where p.game_id = move_reports.game_id and p.user_id = (select auth.uid())
    )
  );
