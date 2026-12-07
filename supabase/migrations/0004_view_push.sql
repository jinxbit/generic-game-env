-- The view push: who may receive a hidden-information game's per-player patches.
--
-- After every write to a game that keeps a view log, the write Edge Function
-- sends each seated player their own view-delta on a private Realtime
-- Broadcast topic, `game-view:<game id>:<user id>`
-- (supabase/functions/_shared/gameEnforcement.ts, viewPushMessages /
-- viewPushTopic). A delta carries that player's hand and other secrets, so
-- the topic must be joinable by that user alone: this policy lets an
-- authenticated user receive broadcasts on a `game-view:` topic only when its
-- third part is their own user id. The server sends with the service role,
-- which bypasses RLS, so no INSERT policy is needed — and none is given, so
-- no client can send on these topics (or forge a push to someone else).
--
-- The game id isn't checked against `players`: the server only ever pushes to
-- seated users, so a user joining their own topic for a game they aren't in
-- just receives nothing. Keeping the check to the topic string also keeps it
-- cheap — Realtime evaluates it on every join.
--
-- Public channels (postgres_changes on game_state_meta, chat, ...) are
-- unaffected: realtime.messages policies only govern private channels.
--
-- Re-runnable, like the baseline, for audit-and-fix-migrations.yml.

drop policy if exists "users receive their own game view pushes" on realtime.messages;
create policy "users receive their own game view pushes"
  on realtime.messages
  for select
  to authenticated
  using (
    realtime.messages.extension = 'broadcast'
    and split_part((select realtime.topic()), ':', 1) = 'game-view'
    and split_part((select realtime.topic()), ':', 3) = (select auth.uid())::text
  );
