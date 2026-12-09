-- Lets a room's owner turn the hotseat "pass the device" prompt on or off
-- after the game has started (GamePage.tsx's room menu).
--
-- `games.settings.skipHotseatPassGate` is a hotseat-only, client-side
-- presentation choice: it decides whether GamePage shows a confirmation
-- screen between local players' turns. It is never copied onto GameState
-- and no rule, replay or Edge Function reads it. The baseline's
-- `games_bump_config_version` trigger nevertheless froze it with every
-- other setting once the room left the lobby. This re-defines the trigger
-- function so that a write whose only change is that one key is allowed in
-- any status and does not bump config_version (no one needs to re-confirm
-- Ready over it). Any other settings/assets/player-count change keeps the
-- old behaviour: lobby only, bumps config_version.
--
-- The trigger itself (its WHEN clause, from 0003_game_assets.sql) is
-- unchanged. RLS still limits the write to the room owner. Re-runnable.

create or replace function public.bump_config_version_on_settings_change()
returns trigger
language plpgsql
as $$
begin
  if (old.settings - 'skipHotseatPassGate') is not distinct from (new.settings - 'skipHotseatPassGate')
     and old.assets is not distinct from new.assets
     and old.min_players is not distinct from new.min_players
     and old.max_players is not distinct from new.max_players then
    return new;
  end if;

  if old.status <> 'lobby' then
    raise exception 'Configuration can only change while the room is Active - Not Started';
  end if;
  new.config_version = old.config_version + 1;

  return new;
end;
$$;
