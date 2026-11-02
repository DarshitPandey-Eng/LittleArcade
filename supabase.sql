-- Little Arcade multiplayer schema · run ONCE in Supabase SQL Editor.
-- Browser clients have read-only room table access; all moves are checked by RPCs.
-- Requires Supabase Auth > Anonymous Sign-Ins enabled.

create table if not exists public.arcade_rooms (
    id uuid primary key default gen_random_uuid(),
    code text unique not null,
    game text not null check (game in ('ttt','wordle','wavelength')),
    host_id uuid not null,
    guest_id uuid,
    host_name text not null,
    guest_name text,
    status text not null default 'waiting' check (status in ('waiting','active')),
    state jsonb not null default '{}'::jsonb,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    constraint arcade_distinct_players check (guest_id is null or guest_id <> host_id),
    constraint arcade_code_format check (code ~ '^[A-F0-9]{8}$')
);

create table if not exists public.arcade_secrets (
    room_id uuid primary key references public.arcade_rooms(id) on delete cascade,
    secret_word text,
    target_number integer
);

alter table public.arcade_rooms enable row level security;
alter table public.arcade_secrets enable row level security;
revoke all on public.arcade_rooms from anon, authenticated;
revoke all on public.arcade_secrets from anon, authenticated;
grant select on public.arcade_rooms to authenticated;

drop policy if exists "Members can read rooms" on public.arcade_rooms;
create policy "Members can read rooms" on public.arcade_rooms
    for select to authenticated using (
        auth.uid() = host_id or auth.uid() = guest_id
    );

-- Secrets have NO client policies and NO client privileges.
-- SECURE functions below access secrets after validating room membership.

create or replace function public.arcade_words()
returns text[] language sql immutable set search_path = '' as $$
  select array[
    'APPLE','BEACH','BREAD','BRAVE','BRICK','BRUSH','CABLE','CANDY','CHAIR','CHARM',
    'CHESS','CLOUD','COAST','CRANE','CREAM','CROWN','DANCE','DREAM','DRIVE','EARTH',
    'EIGHT','FAITH','FIELD','FLAME','FLASH','FLOOR','FOCUS','FRAME','FRUIT','GHOST',
    'GIANT','GLASS','GLOVE','GRAPE','GREEN','GROUP','HEART','HONEY','HORSE','HOUSE',
    'HUMAN','IDEAL','INDEX','JUICE','KNIFE','LASER','LAUGH','LEARN','LEMON','LIGHT',
    'LUNCH','MAGIC','MANGO','MARCH','METAL','MIGHT','MONEY','MOTOR','MOUSE','MUSIC',
    'NIGHT','OCEAN','OLIVE','PAINT','PAPER','PARTY','PEACH','PHONE','PIANO','PILOT',
    'PIZZA','PLANT','PLATE','POINT','POWER','PRIDE','PRIZE','QUEEN','QUICK','RADIO',
    'RANGE','RIVER','ROBOT','ROUND','SCALE','SCORE','SHAPE','SHARE','SHINE','SHIRT',
    'SHORE','SKILL','SMILE','SOLAR','SOUND','SPACE','SPARK','SPEED','SPOON','SPORT',
    'STACK','STAGE','STARS','STONE','STORY','SUGAR','SWEET','TABLE','TEACH','THEME',
    'THINK','THREE','TIGER','TIMER','TOAST','TODAY','TOKEN','TRAIN','TRUST','UNITY',
    'VALUE','VIDEO','VIRUS','VOICE','WATER','WHEEL','WHITE','WORLD','WRITE','YOUNG'
  ]::text[];
$$;

create or replace function public.arcade_new_state(p_game text)
returns jsonb language plpgsql volatile set search_path = '' as $$
declare pairs jsonb := '[["Cold","Hot"],["Boring","Exciting"],["Cheap","Expensive"],["Quiet","Loud"],["Old-fashioned","Modern"],["Simple","Complex"],["Safe","Dangerous"],["Ordinary","Extraordinary"],["Small","Huge"],["Slow","Fast"],["Unhealthy","Healthy"],["Unpopular","Popular"],["Serious","Funny"],["Useless","Useful"]]'::jsonb;
begin
  if p_game = 'ttt' then
    return jsonb_build_object('board', ' ["","","","","","","","",""] '::jsonb,'turn','X','winner',null);
  elsif p_game = 'wordle' then
    return jsonb_build_object('host_guesses','[]'::jsonb,'guest_guesses','[]'::jsonb,'winner',null,'answer',null);
  elsif p_game = 'wavelength' then
    return jsonb_build_object('pair', pairs -> (floor(random() * jsonb_array_length(pairs))::int), 'phase','clue','clue',null,'guess',null,'target',null,'score',null,'round',1);
  end if;
  raise exception 'Unsupported game';
end;
$$;

-- Word hints: G = correct, Y = present elsewhere, X = absent.
create or replace function public.arcade_word_feedback(p_guess text, p_word text)
returns jsonb language plpgsql immutable set search_path = '' as $$
declare marks text[] := array['X','X','X','X','X']; remaining integer[] := array[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]; i int; ix int;
begin
  for i in 1..5 loop
    if substr(p_guess,i,1)=substr(p_word,i,1) then
      marks[i] := 'G';
    else
      ix := ascii(substr(p_word,i,1)) - 64;
      remaining[ix] := remaining[ix] + 1;
    end if;
  end loop;
  for i in 1..5 loop
    if marks[i] = 'G' then continue; end if;
    ix := ascii(substr(p_guess,i,1)) - 64;
    if remaining[ix] > 0 then
      marks[i] := 'Y'; remaining[ix] := remaining[ix]-1;
    end if;
  end loop;
  return to_jsonb(marks);
end;
$$;

create or replace function public.create_arcade_room(p_game text, p_name text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); room_id uuid; room_code text; words text[]; n int; tries int := 0;
begin
  if me is null then raise exception 'Sign in first'; end if;
  if p_game not in ('ttt','wordle','wavelength') then raise exception 'This game has no online mode'; end if;
  if length(trim(coalesce(p_name,''))) not between 1 and 24 then raise exception 'Name must be 1 to 24 characters'; end if;
  loop
    room_code := upper(substr(replace(gen_random_uuid()::text,'-',''),1,8));
    begin
      insert into public.arcade_rooms(code,game,host_id,host_name,state)
      values(room_code,p_game,me,trim(p_name),public.arcade_new_state(p_game))
      returning id into room_id;
      exit;
    exception when unique_violation then
      tries := tries+1;
      if tries >= 5 then raise exception 'Please retry creating a room'; end if;
    end;
  end loop;
  words := public.arcade_words(); n := array_length(words,1);
  insert into public.arcade_secrets(room_id,secret_word,target_number)
  values(room_id,case when p_game='wordle' then words[1+floor(random()*n)::int] end,
    case when p_game='wavelength' then floor(random()*101)::int end);
  return room_id;
end;
$$;

create or replace function public.join_arcade_room(p_code text, p_name text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); r public.arcade_rooms%rowtype;
begin
  if me is null then raise exception 'Sign in first'; end if;
  if length(trim(coalesce(p_name,''))) not between 1 and 24 then raise exception 'Name must be 1 to 24 characters'; end if;
  select * into r from public.arcade_rooms where code = upper(trim(coalesce(p_code,''))) for update;
  if not found then raise exception 'Room not found'; end if;
  if r.host_id = me or r.guest_id = me then return r.id; end if;
  if r.guest_id is not null then raise exception 'This room already has two players'; end if;
  update public.arcade_rooms set guest_id=me, guest_name=trim(p_name), status='active', updated_at=now() where id=r.id;
  return r.id;
end;
$$;

create or replace function public.arcade_snapshot(p_room uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r public.arcade_rooms%rowtype; target_value integer;
begin
  select * into r from public.arcade_rooms where id=p_room;
  if not found then raise exception 'Room unavailable'; end if;
  if auth.uid() is null or auth.uid() not in (r.host_id,coalesce(r.guest_id,'00000000-0000-0000-0000-000000000000'::uuid)) then
    raise exception 'You are not in this room';
  end if;
  if r.game='wavelength' and auth.uid()=r.host_id and r.state->>'phase'='clue' then
    select target_number into target_value from public.arcade_secrets where room_id=r.id;
  end if;
  return jsonb_build_object(
    'id',r.id,'code',r.code,'game',r.game,'status',r.status,'state',r.state,
    'host_name',r.host_name,'guest_name',r.guest_name,
    'is_host',auth.uid()=r.host_id,'target_for_host',target_value
  );
end;
$$;

create or replace function public.arcade_action(p_room uuid, p_action text, p_value text default null)
returns boolean language plpgsql security definer set search_path = '' as $$
declare r public.arcade_rooms%rowtype; me_host boolean; s jsonb; secret text; secret_target int; b jsonb; index0 int; mark text; winner text; win_lines jsonb := '[[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]]'::jsonb; i int; l int[]; winner_found boolean := false; all_filled boolean; guess text; guesses jsonb; gkey text; words text[]; n int; value_number int; distance int; points int;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  select * into r from public.arcade_rooms where id=p_room for update;
  if not found then raise exception 'Room not found'; end if;
  if auth.uid() not in (r.host_id,coalesce(r.guest_id,'00000000-0000-0000-0000-000000000000'::uuid)) then raise exception 'Not a room member'; end if;
  me_host := auth.uid()=r.host_id;
  s := r.state;
  if p_action='restart' then
    if not me_host then raise exception 'Only the room creator can start a new round'; end if;
    s := public.arcade_new_state(r.game);
    words := public.arcade_words(); n := array_length(words,1);
    update public.arcade_secrets set
      secret_word = case when r.game='wordle' then words[1+floor(random()*n)::int] end,
      target_number = case when r.game='wavelength' then floor(random()*101)::int end
    where room_id=r.id;
  elsif r.status <> 'active' then
    raise exception 'Wait for the other player to join';
  elsif p_action='ttt_move' and r.game='ttt' then
    if s->>'winner' is not null then raise exception 'Round complete'; end if;
    if (me_host and s->>'turn'<>'X') or (not me_host and s->>'turn'<>'O') then raise exception 'Not your turn'; end if;
    if coalesce(p_value,'') !~ '^[0-8]$' then raise exception 'Invalid square'; end if;
    index0 := p_value::int;
    b := s->'board';
    if b->>index0 <> '' then raise exception 'Square is already taken'; end if;
    mark := case when me_host then 'X' else 'O' end;
    b := jsonb_set(b, array[index0::text],to_jsonb(mark),false);
    for i in 0..7 loop
      l := array[(win_lines->i->>0)::int, (win_lines->i->>1)::int, (win_lines->i->>2)::int];
      if (b->>l[1])=mark and (b->>l[2])=mark and (b->>l[3])=mark then
        winner_found := true; exit;
      end if;
    end loop;
    select bool_and(e.v <> '""'::jsonb) into all_filled from jsonb_array_elements(b) as e(v);
    winner := case when winner_found then mark when all_filled then 'draw' else null end;
    s := jsonb_set(s,'{board}',b);
    s := jsonb_set(s,'{turn}',to_jsonb(case when mark='X' then 'O' else 'X' end));
    s := jsonb_set(s,'{winner}',coalesce(to_jsonb(winner),'null'::jsonb));
  elsif p_action='word_guess' and r.game='wordle' then
    if s->>'winner' is not null then raise exception 'Round complete'; end if;
    guess := upper(trim(coalesce(p_value,'')));
    if guess !~ '^[A-Z]{5}$' then raise exception 'Enter five letters'; end if;
    gkey := case when me_host then 'host_guesses' else 'guest_guesses' end;
    guesses := s->gkey;
    if jsonb_array_length(guesses)>=6 then raise exception 'No guesses remaining'; end if;
    select secret_word into secret from public.arcade_secrets where room_id=r.id;
    guesses := guesses || jsonb_build_array(jsonb_build_object('word',guess,'hints',public.arcade_word_feedback(guess,secret)));
    s := jsonb_set(s,array[gkey],guesses);
    if guess=secret then
      s := jsonb_set(s,'{winner}',to_jsonb(case when me_host then 'host' else 'guest' end));
    elsif jsonb_array_length(s->'host_guesses')=6 and jsonb_array_length(s->'guest_guesses')=6 then
      s := jsonb_set(s,'{winner}',to_jsonb('draw'::text));
    end if;
    if s->>'winner' is not null then s:=jsonb_set(s,'{answer}',to_jsonb(secret)); end if;
  elsif p_action='wl_clue' and r.game='wavelength' then
    if not me_host then raise exception 'Only the clue giver can submit a clue'; end if;
    if s->>'phase'<>'clue' then raise exception 'Clue already submitted'; end if;
    if length(trim(coalesce(p_value,''))) not between 1 and 80 then raise exception 'Enter a clue up to 80 characters'; end if;
    s := jsonb_set(s,'{clue}',to_jsonb(trim(p_value)));
    s := jsonb_set(s,'{phase}',to_jsonb('guess'::text));
  elsif p_action='wl_guess' and r.game='wavelength' then
    if me_host then raise exception 'Only the guesser can submit the guess'; end if;
    if s->>'phase'<>'guess' then raise exception 'Wait for the clue'; end if;
    if coalesce(p_value,'') !~ '^(0|[1-9][0-9]?|100)$' then raise exception 'Guess 0 to 100'; end if;
    value_number := p_value::int;
    select target_number into secret_target from public.arcade_secrets where room_id=r.id;
    distance := abs(secret_target-value_number);
    points := case when distance<=5 then 4 when distance<=12 then 3 when distance<=22 then 2 when distance<=35 then 1 else 0 end;
    s := s || jsonb_build_object('guess',value_number,'target',secret_target,'score',points,'phase','result');
  else
    raise exception 'Invalid action for this room';
  end if;
  update public.arcade_rooms set state=s,updated_at=now() where id=r.id;
  return true;
end;
$$;

-- Remove execute access from non-membership roles.
revoke all on function public.arcade_words() from public, anon, authenticated;
revoke all on function public.arcade_new_state(text) from public, anon, authenticated;
revoke all on function public.arcade_word_feedback(text,text) from public, anon, authenticated;
revoke all on function public.create_arcade_room(text,text) from public, anon;
revoke all on function public.join_arcade_room(text,text) from public, anon;
revoke all on function public.arcade_snapshot(uuid) from public, anon;
revoke all on function public.arcade_action(uuid,text,text) from public, anon;
grant execute on function public.create_arcade_room(text,text),public.join_arcade_room(text,text),public.arcade_snapshot(uuid),public.arcade_action(uuid,text,text) to authenticated;

-- Enable one low-volume table for Supabase Realtime Postgres Changes.
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='arcade_rooms') then
    alter publication supabase_realtime add table public.arcade_rooms;
  end if;
end $$;
