-- Pictures players paste into a game's chronicle encyclopedia (7 Ages' wiki).
--
-- A player makes a picture elsewhere (ChatGPT, from the prompt the article
-- gives), pastes it into the wiki, and the browser uploads it here as
-- `<game id>/<random uuid>.webp`; the game then stores only its public URL,
-- by an ordinary move (CHRONICLE_IMAGE), so the picture never travels inside
-- the game state.
--
-- The bucket is public: a picture is read by its unguessable URL, like any
-- image on the page, with no policy and no signed URL. Only a player seated
-- in that game may upload under its folder (the first path segment is the
-- game id), and nothing may be changed or deleted from a client: no update or
-- delete policy is given. 5 MB a file, images only.
--
-- Re-runnable, like the baseline, for audit-and-fix-migrations.yml.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('chronicle-images', 'chronicle-images', true, 5242880, array['image/webp', 'image/png', 'image/jpeg'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "players upload chronicle images" on storage.objects;
create policy "players upload chronicle images"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'chronicle-images'
    and exists (
      select 1
      from public.players p
      where p.game_id::text = (storage.foldername(name))[1]
        and p.user_id = (select auth.uid())
    )
  );
