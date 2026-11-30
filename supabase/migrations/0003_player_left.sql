-- A player who leaves mid-match keeps their seat, but a bot plays it from then on.
alter table tactica.room_players add column if not exists has_left boolean not null default false;
