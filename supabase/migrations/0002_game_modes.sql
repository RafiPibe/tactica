-- Game modes: Limited Space plays several rounds and banks each round's score;
-- Team Play lets two teammates share one colour (colour limits are enforced by room-action).
alter table tactica.rooms add column if not exists round integer not null default 1;
alter table tactica.room_players add column if not exists banked_score integer not null default 0;
alter table tactica.room_players drop constraint if exists room_players_room_id_color_key;
