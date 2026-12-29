// The finished 55-turn computer game as a room: node sql.mjs <host user id> > room.sql (one transaction, only inserts)
import { readFileSync } from 'node:fs'
import { gunzipSync, gzipSync } from 'node:zlib'
const host = process.argv[2]
if (!/^[0-9a-f-]{36}$/.test(host ?? '')) throw new Error('host user id?')
const { row, players, state } = JSON.parse(gunzipSync(readFileSync(new URL('./full-game.json.gz', import.meta.url))).toString())
state.gameId = row.id
state.players = state.players.map((p) => ({ ...p, authUserId: host }))
const stored = { __gz: gzipSync(JSON.stringify(state)).toString('base64'), status: state.status, phase: state.phase, turn: state.turn, pendingPlayerIds: state.pendingPlayerIds, activePlayerId: state.activePlayerId, turnOrder: state.turnOrder }
const q = (x) => "'" + (typeof x === 'string' ? x : JSON.stringify(x)).replaceAll("'", "''") + "'"
const out = ['begin;']
out.push(`insert into public.games (id, room_code, name, game_type, play_mode, status, visibility, min_players, max_players, settings, assets, created_by) values (${q(row.id)}, ${q(row.room_code)}, ${q(row.name)}, ${q(row.game_type)}, 'hotseat', 'active', 'private', 5, 5, ${q(row.settings)}::jsonb, '{}'::jsonb, ${q(host)});`)
for (const p of players) out.push(`insert into public.players (id, game_id, user_id, display_name, seat_index, color) values (${q(p.id)}, ${q(row.id)}, ${q(host)}, ${q(p.display_name)}, ${p.seat_index}, ${q(p.color)});`)
out.push(`insert into public.game_state (game_id, state, turn, active_player_id) values (${q(row.id)}, ${q(stored)}::jsonb, ${state.turn}, null);`)
out.push('commit;')
console.log(out.join('\n'))
