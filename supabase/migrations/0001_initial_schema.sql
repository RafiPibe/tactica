-- Tacta Online Multiplayer Schema & Strict RLS
-- Note: player_decks has RLS enabled with NO client policies so hidden deck order
-- is only ever readable/writable by Edge Functions using the service role key.

-- Own schema so this can share a Supabase project with other apps (floww has public.rooms).
-- Must also be listed under Data API -> Settings -> Exposed schemas.
create schema if not exists tactica;
grant usage on schema tactica to anon, authenticated, service_role;

create table if not exists tactica.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 24),
  created_at timestamptz not null default now()
);

create table if not exists tactica.rooms (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  host_id uuid not null references auth.users (id) on delete cascade,
  status text not null check (status in ('lobby', 'playing', 'finished')) default 'lobby',
  settings jsonb not null default '{"maxPlayers":4,"tableMode":"unlimited","deckMode":"standard","showHintsByDefault":true}'::jsonb,
  turn_order jsonb not null default '[]'::jsonb,
  current_turn_index integer not null default 0,
  turn_number integer not null default 0,
  winner_ids jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists rooms_code_idx on tactica.rooms (code);

create table if not exists tactica.room_players (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references tactica.rooms (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  seat_index integer not null check (seat_index >= 0 and seat_index < 6),
  display_name text not null check (char_length(display_name) between 1 and 24),
  color text not null check (color in ('blue', 'green', 'orange', 'pink', 'purple', 'red')),
  is_bot boolean not null default false,
  is_ready boolean not null default false,
  cards_remaining integer not null default 0,
  visible_score integer not null default 0,
  created_at timestamptz not null default now(),
  unique (room_id, seat_index),
  unique (room_id, color)
);

create index if not exists room_players_room_idx on tactica.room_players (room_id, seat_index);
create index if not exists room_players_user_idx on tactica.room_players (user_id);

-- Private deck stack table (zero client RLS policies -> inaccessible from browser)
create table if not exists tactica.player_decks (
  room_id uuid not null references tactica.rooms (id) on delete cascade,
  player_id uuid not null references tactica.room_players (id) on delete cascade,
  card_ids jsonb not null default '[]'::jsonb,
  primary key (room_id, player_id)
);

create table if not exists tactica.board_cards (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references tactica.rooms (id) on delete cascade,
  z_index integer not null,
  owner_player_id uuid references tactica.room_players (id) on delete set null,
  color text not null check (color in ('starter', 'blue', 'green', 'orange', 'pink', 'purple', 'red')),
  card_def_id text not null,
  x double precision not null,
  y double precision not null,
  rotation_deg double precision not null,
  flipped boolean not null default false,
  created_at timestamptz not null default now(),
  unique (room_id, z_index)
);

create index if not exists board_cards_room_z_idx on tactica.board_cards (room_id, z_index);

create table if not exists tactica.game_moves (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references tactica.rooms (id) on delete cascade,
  turn_number integer not null,
  player_id uuid references tactica.room_players (id) on delete set null,
  card_choice text not null check (card_choice in ('top', 'bottom')),
  card_def_id text not null,
  flipped boolean not null,
  placement jsonb not null,
  score_deltas jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists game_moves_room_turn_idx on tactica.game_moves (room_id, turn_number desc);

-- Security-definer membership helper to avoid recursive RLS checks on room_players
create or replace function tactica.is_room_member(p_room_id uuid)
returns boolean
language sql
security definer
set search_path = tactica
stable
as $$
  select exists (
    select 1
    from tactica.room_players rp
    where rp.room_id = p_room_id
      and rp.user_id = auth.uid()
  );
$$;

-- Security-definer RPC exposing ONLY the caller's outermost Top and Bottom cards
create or replace function tactica.get_my_hand(p_room_id uuid)
returns table (
  player_id uuid,
  top_card_id text,
  bottom_card_id text,
  cards_remaining integer
)
language plpgsql
security definer
set search_path = tactica
stable
as $$
declare
  v_player_id uuid;
  v_cards jsonb;
  v_len integer;
begin
  select rp.id into v_player_id
  from tactica.room_players rp
  where rp.room_id = p_room_id
    and rp.user_id = auth.uid()
    and rp.is_bot = false
  limit 1;

  if v_player_id is null then
    return;
  end if;

  select pd.card_ids into v_cards
  from tactica.player_decks pd
  where pd.room_id = p_room_id
    and pd.player_id = v_player_id;

  if v_cards is null then
    return query select v_player_id, null::text, null::text, 0;
    return;
  end if;

  v_len := jsonb_array_length(v_cards);
  if v_len = 0 then
    return query select v_player_id, null::text, null::text, 0;
    return;
  end if;

  return query select
    v_player_id,
    v_cards ->> 0,
    v_cards ->> (v_len - 1),
    v_len;
end;
$$;

-- Enable RLS across all tables
alter table tactica.profiles enable row level security;
alter table tactica.rooms enable row level security;
alter table tactica.room_players enable row level security;
alter table tactica.player_decks enable row level security;
alter table tactica.board_cards enable row level security;
alter table tactica.game_moves enable row level security;

-- Profiles policies
create policy "profiles_select_authenticated"
  on tactica.profiles for select
  to authenticated
  using (true);

create policy "profiles_insert_own"
  on tactica.profiles for insert
  to authenticated
  with check (auth.uid() = id);

create policy "profiles_update_own"
  on tactica.profiles for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- Rooms read policies (all writes handled by authoritative Edge Function)
create policy "rooms_select_member_or_lobby"
  on tactica.rooms for select
  to authenticated
  using (status = 'lobby' or tactica.is_room_member(id));

-- Room players read policy
create policy "room_players_select_member"
  on tactica.room_players for select
  to authenticated
  using (tactica.is_room_member(room_id));

-- Board cards read policy
create policy "board_cards_select_member"
  on tactica.board_cards for select
  to authenticated
  using (tactica.is_room_member(room_id));

-- Game moves read policy
create policy "game_moves_select_member"
  on tactica.game_moves for select
  to authenticated
  using (tactica.is_room_member(room_id));

-- Realtime publication
alter publication supabase_realtime add table
  tactica.rooms,
  tactica.room_players,
  tactica.board_cards,
  tactica.game_moves;

-- Grants (custom schemas get none by default); RLS above still governs client reads
grant select on all tables in schema tactica to anon, authenticated;
grant all on all tables in schema tactica to service_role;
grant execute on all functions in schema tactica to authenticated, service_role;
