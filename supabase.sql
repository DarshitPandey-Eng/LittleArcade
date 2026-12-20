-- Install or upgrade the supplied Little Arcade schema. Enable anonymous sign-ins.
begin;
-- 2) Tables --------------------------------------------------------------------
-- Topics and their accepted answers live ONLY on the server. Each answer is a
-- JSON array: the first text is the name shown to players, the rest are
-- alternative spellings that are also accepted, e.g. ["Eggplant","Aubergine"].
create table if not exists public.arcade_topics (
    id      integer generated always as identity primary key,
    title   text  not null,
    prompt  text  not null,
    answers jsonb not null check (jsonb_typeof(answers) = 'array' and jsonb_array_length(answers) >= 5)
);

-- One row per room. member_ids = who may read it (host first, 8 players max).
-- state = everything the players see: phase, topic, found answers, scores.
create table if not exists public.arcade_rooms (
    id         uuid primary key default gen_random_uuid(),
    code       text not null unique check (code ~ '^[A-F0-9]{8}$'),
    host_id    uuid not null,
    member_ids uuid[] not null check (cardinality(member_ids) between 1 and 8),
    state      jsonb not null,
    ends_at    timestamptz,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);
create index if not exists arcade_rooms_updated_idx on public.arcade_rooms (updated_at);

-- 3) Security: browsers can only READ rooms they belong to ----------------------
alter table public.arcade_topics enable row level security;
alter table public.arcade_rooms  enable row level security;
revoke all on public.arcade_topics from anon, authenticated;
revoke all on public.arcade_rooms  from anon, authenticated;
grant select on public.arcade_rooms to authenticated;

drop policy if exists "Members can read their rooms" on public.arcade_rooms;
create policy "Members can read their rooms" on public.arcade_rooms
    for select to authenticated
    using (auth.uid() = any (member_ids));
-- arcade_topics has RLS on and NO policy: the answer lists can never be read by a browser.
-- Every change to a room goes through the functions below, which check the rules.

-- 4) Helper: turn typed text into a comparable key (case, accents, spaces, punctuation ignored)
create or replace function public.arcade_norm(t text)
returns text language sql immutable set search_path = '' as $$
    select regexp_replace(
        translate(lower(coalesce(t, '')),
                  'áàâäãåçéèêëíìîïñóòôöõúùûüýÿšž',
                  'aaaaaaceeeeiiiinooooouuuuyysz'),
        '[^a-z0-9+#]', '', 'g');
$$;

create table if not exists public.race_words(word text primary key, solution boolean not null);
create table if not exists public.race_private(
 room_id uuid primary key references public.arcade_rooms(id) on delete cascade,
 answer text not null, boards jsonb not null default '{}'
);
alter table public.race_private enable row level security;
alter table public.race_words enable row level security;
revoke all on public.race_private,public.race_words from public,anon,authenticated;

-- A single insertion, deletion, substitution or adjacent swap.
create or replace function public.arcade_near(a text,b text)
returns boolean language plpgsql immutable strict set search_path='' as $$
declare i int:=1; x int:=length(a); y int:=length(b);
begin
 if least(x,y)<4 or greatest(x,y)<5 or abs(x-y)>1 then return false; end if;
 while i<=least(x,y) and substr(a,i,1)=substr(b,i,1) loop i:=i+1; end loop;
 if x<y then return substr(a,i)=substr(b,i+1); end if;
 if x>y then return substr(b,i)=substr(a,i+1); end if;
 return substr(a,i+1)=substr(b,i+1) or
 (substr(a,i,2)=reverse(substr(b,i,2)) and substr(a,i+2)=substr(b,i+2));
end $$;
revoke all on function public.arcade_near(text,text) from public,anon,authenticated;

create or replace function public.create_word_race(p_name text)
returns uuid language plpgsql security definer set search_path='' as $$
declare rid uuid;
begin
 rid:=public.create_arcade_room(p_name);
 update public.arcade_rooms set state=state||'{"game":"wordle","round_seconds":180}'::jsonb where id=rid;
 return rid;
end $$;

create or replace function public.race_guess(p_room uuid,p_round int,p_text text)
returns void language plpgsql security definer set search_path='' as $$
declare
 r public.arcade_rooms%rowtype;
 secret public.race_private%rowtype;
 me text:=auth.uid()::text;
 guess text:=upper(trim(p_text));
 board jsonb;
 hints text[]:=array_fill('absent'::text,array[5]);
 remaining text;
 pos int;
 won boolean;
 players_next jsonb;
 exhausted boolean;
begin
 select * into r from public.arcade_rooms where id=p_room for update;
 if not found or me is null or not(auth.uid()=any(r.member_ids)) then raise exception 'Join the room first.'; end if;
 if r.state->>'game' is distinct from 'wordle' or r.state->>'phase'<>'playing'
    or (r.state->>'round')::int is distinct from p_round or r.ends_at<=clock_timestamp()
 then raise exception 'Round has ended.'; end if;
 if not exists(select 1 from public.race_words where word=guess) then raise exception 'Unknown word.'; end if;
 select * into strict secret from public.race_private where room_id=p_room;
 board:=coalesce(secret.boards->me,'[]');
 if jsonb_array_length(board)>=6 then raise exception 'No guesses left.'; end if;
 if exists(select from jsonb_array_elements(board) g where g->>'word'=guess) then raise exception 'Already guessed.'; end if;
 remaining:=secret.answer;
 for i in 1..5 loop
  if substr(guess,i,1)=substr(remaining,i,1) then
   hints[i]:='correct'; remaining:=overlay(remaining placing '-' from i for 1);
  end if;
 end loop;
 for i in 1..5 loop
  pos:=strpos(remaining,substr(guess,i,1));
  if hints[i]='absent' and pos>0 then
   hints[i]:='present'; remaining:=overlay(remaining placing '-' from pos for 1);
  end if;
 end loop;
 board:=board||jsonb_build_array(jsonb_build_object('word',guess,'hints',hints));
 update public.race_private set boards=jsonb_set(boards,array[me],board) where room_id=p_room;
 won:=guess=secret.answer;
 select jsonb_agg(case when p->>'id'=me then p||jsonb_build_object(
 'tries',jsonb_array_length(board),'score',(p->>'score')::int+won::int,'round_score',won::int)
 else p end order by n) into players_next
 from jsonb_array_elements(r.state->'players') with ordinality as t(p,n);
 select bool_and(coalesce((p->>'tries')::int,0)>=6) into exhausted from jsonb_array_elements(players_next) p;
 update public.arcade_rooms set state=r.state||jsonb_build_object('players',players_next),
 ends_at=case when won or exhausted then now() else ends_at end, updated_at=now() where id=p_room;
 if won or exhausted then perform public.arcade_close_if_due(p_room); end if;
end $$;
revoke all on function public.race_guess(uuid,int,text),public.create_word_race(text) from public,anon;
grant execute on function public.race_guess(uuid,int,text),public.create_word_race(text) to authenticated;

-- Party games keep private words and ballots outside the Realtime table.
create table if not exists public.party_secret(
 room_id uuid primary key references public.arcade_rooms(id) on delete cascade,
 word text not null, actor uuid not null, votes jsonb not null default '{}'
);
alter table public.party_secret enable row level security;
revoke all on public.party_secret from public,anon,authenticated;

create or replace function public.party_switch(p_room uuid,p_game text)
returns void language plpgsql security definer set search_path='' as $$
declare r public.arcade_rooms%rowtype; roster jsonb;
begin
 select * into r from public.arcade_rooms where id=p_room for update;
 if not found or r.host_id is distinct from auth.uid() then raise exception 'Only the host can change games.'; end if;
 if p_game is null or p_game not in ('wordle','nta','draw','spy') or r.state->>'phase'='playing' then raise exception 'Choose another game between rounds.'; end if;
 select jsonb_agg(p||'{"round_score":0,"tries":0}'::jsonb order by n) into roster
 from jsonb_array_elements(r.state->'players') with ordinality t(p,n);
 delete from public.party_secret where room_id=p_room;
 delete from public.race_private where room_id=p_room;
 update public.arcade_rooms set state=jsonb_build_object('game',p_game,'phase','lobby',
 'round', (r.state->>'round')::int+1,'players',roster,'used',r.state->'used','round_seconds',60,
 'found','[]'::jsonb,'total',0,'turn',coalesce((r.state->>'turn')::int,0)),
 ends_at=null,updated_at=now() where id=p_room;
end $$;

create or replace function public.party_start(r public.arcade_rooms)
returns void language plpgsql security definer set search_path='' as $$
declare
 spy boolean:=r.state->>'game'='spy';
 turn_no int:=coalesce((r.state->>'turn')::int,0);
 actor_id uuid;
 secret_word text;
 roster jsonb;
begin
 if spy and cardinality(r.member_ids)<3 then raise exception 'Imposter needs at least three players.'; end if;
 actor_id:=r.member_ids[1+case when spy then floor(random()*cardinality(r.member_ids))::int else turn_no%cardinality(r.member_ids) end];
 select w into secret_word from unnest(string_to_array('pizza guitar camel candle apple pineapple cake penguin mountain butterfly backpack moon robot elephant flower train volcano clock chair ladder rainbow octopus bicycle airplane helicopter lighthouse watermelon castle tree mushroom star car bus snowman umbrella banana fish dolphin snake turtle giraffe rocket crown key mirror spider boat balloon sun camera scissors cloud hammer bridge house cookie tiger whale pencil book cat dog carrot clock watch shoe shirt tent microphone glasses frog kangaroo leaf strawberry television diamond island astronaut dragon cactus popcorn football horse snail bed spoon coconut beach drum dinosaur cheese shark kite feather violin park library supermarket airport school hospital bakery restaurant garden museum jungle desert ocean winter summer cricket tennis swimming basketball dance chess camping',' ')) x(w)
 where w<>coalesce(r.state->>'answer','') and (spy or w not in ('winter','summer','camping','swimming','supermarket','dance','library','museum','basketball','cricket','tennis','jungle','desert','restaurant','airport','bakery','park','hospital','school','garden','ocean')) order by random() limit 1;
 insert into public.party_secret(room_id,word,actor) values(r.id,secret_word,actor_id)
 on conflict(room_id) do update set word=excluded.word,actor=excluded.actor,votes='{}';
 select jsonb_agg(p||'{"round_score":0}'::jsonb order by n) into roster from jsonb_array_elements(r.state->'players') with ordinality t(p,n);
 update public.arcade_rooms set state=jsonb_build_object('game',r.state->>'game','round',(r.state->>'round')::int+1,
 'phase','playing','players',roster,'turn',turn_no+(not spy)::int,'used',r.state->'used',
 'artist',case when not spy then actor_id end,'strokes','[]'::jsonb,'clues','{}'::jsonb,'voted',0),
 ends_at=now()+interval '90 seconds',updated_at=now() where id=r.id;
end $$;

create or replace function public.party_finish(r public.arcade_rooms)
returns void language plpgsql security definer set search_path='' as $$
declare
 secret public.party_secret%rowtype;
 winners text[]:='{}';
 leaders text[];
 roster jsonb;
begin
 select * into strict secret from public.party_secret where room_id=r.id;
 if r.state->>'game'='spy' then
  with counts as (select value, count(*) as n from jsonb_each_text(secret.votes) group by value)
  select array_agg(value) into leaders from counts where n=(select max(n) from counts);
  if leaders=array[secret.actor::text] then
   winners:=array_remove(r.member_ids,secret.actor)::text[];
  elsif secret.votes<>'{}'::jsonb then winners:=array[secret.actor::text]; end if;
 elsif r.state ? 'solver' then winners:=array[secret.actor::text,r.state->>'solver']; end if;
 select jsonb_agg(case when p->>'id'=any(winners) then p||jsonb_build_object('score',(p->>'score')::int+1,'round_score',1)
 else p end order by n) into roster from jsonb_array_elements(r.state->'players') with ordinality t(p,n);
 update public.arcade_rooms set state=r.state||jsonb_build_object('phase','finished','players',roster,
 'answer',secret.word,'actor',secret.actor,'votes',secret.votes),updated_at=now() where id=r.id;
end $$;

create or replace function public.party_move(p_room uuid,p_round int,p_action text,p_value text)
returns text language plpgsql security definer set search_path='' as $$
declare
 r public.arcade_rooms%rowtype;
 secret public.party_secret%rowtype;
 me text:=auth.uid()::text;
 v text:=trim(p_value);
 s jsonb;
 done boolean:=false;
begin
 select * into r from public.arcade_rooms where id=p_room for update;
 if not found or me is null or not(auth.uid()=any(r.member_ids)) then raise exception 'Join this party first.'; end if;
 s:=r.state;
 if (s->>'round')::int is distinct from p_round or s->>'phase'<>'playing' or r.ends_at<=clock_timestamp() then raise exception 'Round over.'; end if;
 select * into strict secret from public.party_secret where room_id=p_room;
 if v is null or length(v)>4800 then raise exception 'Invalid move.'; end if;
 if s->>'game'='draw' and me=secret.actor::text then
  if p_action='undo' and jsonb_array_length(s->'strokes')>0 then s:=jsonb_set(s,'{strokes}',(s->'strokes')- -1);
  elsif p_action='clear' then s:=s||'{"strokes":[]}'::jsonb;
  elsif p_action='ink' and jsonb_array_length(s->'strokes')<160 and v~'^[0-5] [1-3]( [0-9]{1,3} [0-9]{1,3})+$' then
    s:=jsonb_set(s,'{strokes}',(s->'strokes')||jsonb_build_array(v));
  else raise exception 'Undo or clear before drawing more.'; end if;
 elsif s->>'game'='draw' and p_action='guess' then
  if public.arcade_norm(v)<>secret.word and not public.arcade_near(public.arcade_norm(v),secret.word) then return 'Try another guess'; end if;
  s:=s||jsonb_build_object('solver',me); done:=true;
 elsif s->>'game'='spy' and p_action='clue' then
  if length(v) not between 1 and 32 or public.arcade_norm(v)='' or (s->'clues')?me or position(secret.word in public.arcade_norm(v))>0 then raise exception 'Try a short clue without naming the word.'; end if;
  s:=jsonb_set(s,array['clues',me],to_jsonb(v));
 elsif s->>'game'='spy' and p_action='vote' then
  if v=me or not(v=any(r.member_ids::text[])) or secret.votes?me or
    ((select count(*) from jsonb_object_keys(s->'clues'))<cardinality(r.member_ids) and r.ends_at>now()+interval '30 seconds')
    then raise exception 'Voting is unavailable.'; end if;
  update public.party_secret set votes=votes||jsonb_build_object(me,v) where room_id=p_room;
  s:=jsonb_set(s,'{voted}',to_jsonb((s->>'voted')::int+1));
  done:=(s->>'voted')::int=cardinality(r.member_ids);
 else raise exception 'Invalid action.'; end if;
 update public.arcade_rooms set state=s,ends_at=case when done then now() else ends_at end,updated_at=now() where id=r.id;
 if done then r.state:=s; perform public.party_finish(r); end if;
 return 'ok';
end $$;
revoke all on function public.party_start(public.arcade_rooms),public.party_finish(public.arcade_rooms),
 public.party_switch(uuid,text),public.party_move(uuid,int,text,text) from public,anon,authenticated;
grant execute on function public.party_switch(uuid,text),public.party_move(uuid,int,text,text) to authenticated;

-- Explicit handoff keeps the departing host's seat available for reconnects.
create or replace function public.party_host(p_room uuid,p_player uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 update public.arcade_rooms set host_id=p_player,updated_at=clock_timestamp()
 where id=p_room and host_id=auth.uid() and p_player=any(member_ids)
 and p_player<>host_id and state->>'phase'<>'playing';
 if not found then raise exception 'Choose another room member between rounds.'; end if;
end $$;
revoke all on function public.party_host(uuid,uuid) from public,anon;
grant execute on function public.party_host(uuid,uuid) to authenticated;

-- 5) Helper: if a round's time has run out, close it and store the unfound answers
create or replace function public.arcade_close_if_due(p_room uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
    r        public.arcade_rooms%rowtype;
    v_answers jsonb;
    v_missed  jsonb;
begin
    select * into r from public.arcade_rooms where id = p_room for update;
    if not found or r.state->>'phase' <> 'playing' or r.ends_at is null or r.ends_at > now() then
        return;
    end if;
    if r.state->>'game' in ('spy','draw') then perform public.party_finish(r); return; end if;
    if r.state->>'game'='wordle' then
        update public.arcade_rooms set state=r.state||jsonb_build_object('phase','finished',
          'answer',(select answer from public.race_private where room_id=r.id)),updated_at=now() where id=r.id;
        return;
    end if;
    select t.answers into v_answers from public.arcade_topics t where t.id = (r.state->'topic'->>'id')::int;
    select coalesce(jsonb_agg(e.a->>0 order by e.n), '[]'::jsonb) into v_missed
    from jsonb_array_elements(coalesce(v_answers, '[]'::jsonb)) with ordinality as e(a, n)
    where not exists (
        select 1 from jsonb_array_elements(r.state->'found') as f where (f->>'i')::int = e.n - 1
    );
    update public.arcade_rooms
       set state = jsonb_set(jsonb_set(r.state, '{phase}', '"finished"'::jsonb), '{missed}', v_missed),
           updated_at = now()
     where id = r.id;
end;
$$;

-- 6) Create a room (the caller becomes the host) ----------------------------------
create or replace function public.create_arcade_room(p_name text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
    me      uuid := auth.uid();
    v_name  text := btrim(coalesce(p_name, ''));
    v_id    uuid;
    v_code  text;
    v_tries int := 0;
begin
    if me is null then raise exception 'Sign in first'; end if;
    if char_length(v_name) not between 1 and 24 then raise exception 'Name must be 1 to 24 characters'; end if;

    -- Housekeeping: rooms nobody has touched for two days are removed.
    delete from public.arcade_rooms where updated_at < now() - interval '2 days';

    loop
        v_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
        begin
            insert into public.arcade_rooms (code, host_id, member_ids, state)
            values (
                v_code, me, array[me],
                jsonb_build_object(
                    'phase', 'lobby',
                    'round', 0,
                    'round_seconds', 60,
                    'players', jsonb_build_array(
                        jsonb_build_object('id', me, 'name', v_name, 'score', 0, 'round_score', 0)),
                    'topic', null,
                    'total', 0,
                    'found', '[]'::jsonb,
                    'missed', null,
                    'used', '[]'::jsonb)
            )
            returning id into v_id;
            exit;
        exception when unique_violation then
            v_tries := v_tries + 1;
            if v_tries >= 5 then raise exception 'Please try creating the room again'; end if;
        end;
    end loop;
    return v_id;
end;
$$;

-- 7) Join a room with its 8-character code -----------------------------------------
create or replace function public.join_arcade_room(p_code text, p_name text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
    me     uuid := auth.uid();
    v_name text := btrim(coalesce(p_name, ''));
    r      public.arcade_rooms%rowtype;
begin
    if me is null then raise exception 'Sign in first'; end if;
    if char_length(v_name) not between 1 and 24 then raise exception 'Name must be 1 to 24 characters'; end if;

    select * into r from public.arcade_rooms where code = upper(btrim(coalesce(p_code, ''))) for update;
    if not found then raise exception 'Room not found. Check the code.'; end if;
    if me = any (r.member_ids) then return r.id; end if;          -- already in: just reconnect
    if r.state->>'game' in ('spy','draw') and r.state->>'phase'='playing' then raise exception 'Join when this round finishes.'; end if;
    if cardinality(r.member_ids) >= 8 then raise exception 'This room is full (8 players)'; end if;

    -- Two players with the same name would be confusing; number the newcomer.
    if exists (select 1 from jsonb_array_elements(r.state->'players') as p where lower(p->>'name') = lower(v_name)) then
        v_name := left(v_name, 20) || ' ' || (cardinality(r.member_ids) + 1);
    end if;

    update public.arcade_rooms
       set member_ids = array_append(member_ids, me),
           state = jsonb_set(state, '{players}',
                     (state->'players') || jsonb_build_array(
                         jsonb_build_object('id', me, 'name', v_name, 'score', 0, 'round_score', 0))),
           updated_at = now()
     where id = r.id;
    return r.id;
end;
$$;

-- 8) Read the current room (also closes the round if its time ran out) -------------
create or replace function public.arcade_snapshot(p_room uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
    r public.arcade_rooms%rowtype;
begin
    if auth.uid() is null then raise exception 'Sign in first'; end if;
    select * into r from public.arcade_rooms where id = p_room for update;
    if not found or not (auth.uid() = any (r.member_ids)) then raise exception 'You are not in this room'; end if;

    if r.state->>'phase' = 'playing' and r.ends_at <= now() then
        perform public.arcade_close_if_due(r.id);
        select * into r from public.arcade_rooms where id = p_room;
    end if;

    return jsonb_build_object(
        'id', r.id,
        'code', r.code,
        'host_id', r.host_id,
        'me', auth.uid(),
        'is_host', auth.uid() = r.host_id,
        'state', r.state,
        'private', (select jsonb_build_object('word',case when (r.state->>'game'='draw')=(actor=auth.uid()) then word end,
          'vote',votes->>(auth.uid()::text)) from public.party_secret where room_id=r.id),
        'version',extract(epoch from r.updated_at),
        'board', (select boards->(auth.uid()::text) from public.race_private where room_id=r.id),
        'ms_left', case when r.state->>'phase' = 'playing'
                        then greatest(0, floor(extract(epoch from (r.ends_at - now())) * 1000))::bigint
                        else 0 end
    );
end;
$$;

-- 9) Host starts a round: picks a topic that has not been used yet in this room ------
create or replace function public.arcade_start(p_room uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
    me        uuid := auth.uid();
    r         public.arcade_rooms%rowtype;
    v_used    int[];
    v_topic   public.arcade_topics%rowtype;
    v_secs    int;
    v_players jsonb;
begin
    if me is null then raise exception 'Sign in first'; end if;
    perform public.arcade_close_if_due(p_room);

    select * into r from public.arcade_rooms where id = p_room for update;
    if not found or not (me = any (r.member_ids)) then raise exception 'You are not in this room'; end if;
    if me <> r.host_id then raise exception 'Only the room creator can start a round'; end if;
    if r.state->>'phase' = 'playing' then raise exception 'A round is already in progress'; end if;
    if cardinality(r.member_ids) < 2 then raise exception 'Wait for at least one friend to join'; end if;

    if r.state->>'game' in ('spy','draw') then perform public.party_start(r); return true; end if;
    if r.state->>'game'='wordle' then
        insert into public.race_private(room_id,answer)
        select r.id, word from public.race_words where solution and word<>coalesce(r.state->>'answer','')
        order by random() limit 1
        on conflict(room_id) do update set answer=excluded.answer,boards='{}';
        if not found then raise exception 'Install the word list first.'; end if;
        select jsonb_agg(p||'{"tries":0,"round_score":0}'::jsonb order by n) into v_players
        from jsonb_array_elements(r.state->'players') with ordinality as t(p,n);
        update public.arcade_rooms set ends_at=now()+interval '180 seconds',updated_at=now(),
          state=(r.state-'answer')||jsonb_build_object('phase','playing','round',(r.state->>'round')::int+1,
            'players',v_players) where id=r.id;
        return true;
    end if;
    select coalesce(array_agg(x::int), '{}'::int[]) into v_used from jsonb_array_elements_text(r.state->'used') as x;
    select * into v_topic from public.arcade_topics where id <> all (v_used) order by random() limit 1;
    if not found then                                   -- every topic was used: start the cycle again
        v_used := '{}'::int[];
        select * into v_topic from public.arcade_topics order by random() limit 1;
        if not found then raise exception 'No topics installed. Run supabase.sql again.'; end if;
    end if;

    v_secs := coalesce((r.state->>'round_seconds')::int, 60);
    select jsonb_agg(jsonb_set(p, '{round_score}', '0'::jsonb) order by n) into v_players
    from jsonb_array_elements(r.state->'players') with ordinality as t(p, n);

    update public.arcade_rooms
       set ends_at = now() + make_interval(secs => v_secs),
           state = r.state || jsonb_build_object(
               'phase', 'playing',
               'round', (r.state->>'round')::int + 1,
               'topic', jsonb_build_object('id', v_topic.id, 'title', v_topic.title, 'prompt', v_topic.prompt),
               'total', jsonb_array_length(v_topic.answers),
               'found', '[]'::jsonb,
               'missed', null,
               'players', v_players,
               'used', to_jsonb(v_used || v_topic.id)),
           updated_at = now()
     where id = r.id;
    return true;
end;
$$;

-- 10) A player types an answer ------------------------------------------------------
-- Returns {"result": "correct" | "duplicate" | "wrong" | "invalid" | "late", ...}
create or replace function public.arcade_submit(p_room uuid, p_text text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
    me        uuid := auth.uid();
    r         public.arcade_rooms%rowtype;
    v_answers jsonb;
    v_norm    text;
    v_cands   text[];
    v_idx     int;
    v_label   text;
    v_prior   jsonb;
    v_found   jsonb;
    v_players jsonb;
    v_done    boolean;
begin
    if me is null then raise exception 'Sign in first'; end if;
    select * into r from public.arcade_rooms where id = p_room for update;
    if not found or not (me = any (r.member_ids)) then raise exception 'You are not in this room'; end if;

    if r.state->>'phase' <> 'playing' then return jsonb_build_object('result', 'late'); end if;
    if r.ends_at <= now() then
        perform public.arcade_close_if_due(r.id);
        return jsonb_build_object('result', 'late');
    end if;

    if r.state->>'game' in ('wordle','spy','draw') then raise exception 'Use the race board.'; end if;
    v_norm := public.arcade_norm(p_text);
    if v_norm = '' or char_length(p_text) > 60 then return jsonb_build_object('result', 'invalid'); end if;

    select t.answers into v_answers from public.arcade_topics t where t.id = (r.state->'topic'->>'id')::int;

    -- The exact text first, then simple plural forms (apples -> apple, boxes -> box, berries -> berry).
    v_cands := array[v_norm];
    if char_length(v_norm) > 3 then
        if v_norm like '%ies' then v_cands := v_cands || (left(v_norm, -3) || 'y'); end if;
        if v_norm like '%es'  then v_cands := v_cands || left(v_norm, -2); end if;
        if v_norm like '%s'   then v_cands := v_cands || left(v_norm, -1); end if;
    end if;

    select e.n - 1, e.a->>0 into v_idx, v_label
    from jsonb_array_elements(coalesce(v_answers, '[]'::jsonb)) with ordinality as e(a, n)
    cross join lateral jsonb_array_elements_text(e.a) as al(v)
    where public.arcade_norm(al.v) = any (v_cands)
    order by array_position(v_cands, public.arcade_norm(al.v))
    limit 1;
    if not found then
        select min(e.n)-1,min(e.a->>0) into v_idx,v_label
        from jsonb_array_elements(v_answers) with ordinality as e(a,n)
        where exists (select from jsonb_array_elements_text(e.a) as al(v)
          where public.arcade_near(v_norm,public.arcade_norm(al.v)))
        having count(*)=1;
        if not found then return jsonb_build_object('result','wrong'); end if;
    end if;

    select f into v_prior from jsonb_array_elements(r.state->'found') as f where (f->>'i')::int = v_idx limit 1;
    if v_prior is not null then
        return jsonb_build_object(
            'result', 'duplicate',
            'label', v_label,
            'mine', (v_prior->>'by') = me::text,
            'by', (select p->>'name' from jsonb_array_elements(r.state->'players') as p where p->>'id' = v_prior->>'by' limit 1));
    end if;

    v_found := (r.state->'found') || jsonb_build_array(jsonb_build_object('i', v_idx, 'label', v_label, 'by', me));
    select jsonb_agg(
               case when p->>'id' = me::text
                    then jsonb_set(jsonb_set(p, '{score}', to_jsonb((p->>'score')::int + 1)),
                                   '{round_score}', to_jsonb((p->>'round_score')::int + 1))
                    else p end
               order by n) into v_players
    from jsonb_array_elements(r.state->'players') with ordinality as t(p, n);

    v_done := jsonb_array_length(v_found) >= (r.state->>'total')::int;     -- everything found: end the round early

    update public.arcade_rooms
       set state = jsonb_set(jsonb_set(r.state, '{found}', v_found), '{players}', v_players),
           ends_at = case when v_done then now() else ends_at end,
           updated_at = now()
     where id = r.id;
    if v_done then perform public.arcade_close_if_due(r.id); end if;

    return jsonb_build_object('result', 'correct', 'label', v_label);
end;
$$;

-- 11) Who may call what ------------------------------------------------------------
revoke all on function public.arcade_norm(text)                from public, anon, authenticated;
revoke all on function public.arcade_close_if_due(uuid)        from public, anon, authenticated;
revoke all on function public.create_arcade_room(text)         from public, anon, authenticated;
revoke all on function public.join_arcade_room(text, text)     from public, anon, authenticated;
revoke all on function public.arcade_snapshot(uuid)            from public, anon, authenticated;
revoke all on function public.arcade_start(uuid)               from public, anon, authenticated;
revoke all on function public.arcade_submit(uuid, text)        from public, anon, authenticated;
grant execute on function
    public.create_arcade_room(text),
    public.join_arcade_room(text, text),
    public.arcade_snapshot(uuid),
    public.arcade_start(uuid),
    public.arcade_submit(uuid, text)
to authenticated;

-- 12) Realtime: let browsers hear when a room changes -------------------------------
do $$
begin
    if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
       and not exists (select 1 from pg_publication_tables
                       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'arcade_rooms') then
        alter publication supabase_realtime add table public.arcade_rooms;
    end if;
end
$$;

create unique index if not exists arcade_topic_title on public.arcade_topics(title);
insert into public.arcade_topics(title,prompt,answers)
values ($t$Fruits$t$,$p$Name every fruit you can think of$p$,$a$[["Apple"], ["Banana"], ["Orange"], ["Strawberry"], ["Blueberry"], ["Raspberry"], ["Blackberry"], ["Grape"], ["Mango"], ["Pineapple"], ["Watermelon"], ["Cantaloupe"], ["Honeydew"], ["Peach"], ["Pear"], ["Plum"], ["Cherry"], ["Lemon"], ["Lime"], ["Grapefruit"], ["Kiwi"], ["Papaya"], ["Guava"], ["Pomegranate"], ["Fig"], ["Apricot"], ["Coconut"], ["Avocado"], ["Lychee"], ["Dragon fruit", "Pitaya", "Dragonfruit"], ["Passion fruit", "Passionfruit"], ["Nectarine"], ["Tangerine", "Mandarin", "Clementine", "Satsuma"], ["Cranberry"], ["Date"], ["Persimmon"], ["Jackfruit"], ["Starfruit", "Star fruit", "Carambola"], ["Tamarind"], ["Gooseberry"], ["Mulberry"], ["Currant"], ["Melon"], ["Custard apple", "Sitaphal", "Sugar apple"], ["Chikoo", "Sapota", "Sapodilla"], ["Jamun", "Java plum"], ["Rambutan"], ["Durian"], ["Mangosteen"], ["Quince"], ["Elderberry"], ["Boysenberry"], ["Pomelo", "Shaddock"], ["Plantain"], ["Kumquat"], ["Amla", "Indian gooseberry"], ["Soursop"], ["Longan"], ["Breadfruit"], ["Ugli fruit"], ["Cloudberry"], ["Kinnow"], ["Bael", "Wood apple"], ["Ber", "Jujube"], ["Water apple"], ["Ice apple"], ["Loquat"], ["Redcurrant"], ["Blackcurrant"], ["Acai"], ["Salak"], ["Medlar"], ["Miracle fruit"], ["Feijoa"], ["Cape gooseberry"], ["Prickly pear"], ["Peach palm"], ["Langsat"], ["Cherimoya"], ["Black sapote"], ["White sapote"], ["Tangelo"], ["Yuzu"], ["Calamansi"], ["Blood orange"], ["Loganberry"], ["Damson"], ["Huckleberry"]]$a$::jsonb)
on conflict(title) do update set prompt=excluded.prompt, answers=excluded.answers;
insert into public.arcade_topics(title,prompt,answers)
values ($t$Animals$t$,$p$Name as many animals as you can$p$,$a$[["Dog"], ["Cat"], ["Horse"], ["Cow"], ["Pig"], ["Sheep"], ["Goat"], ["Chicken"], ["Duck"], ["Goose"], ["Rabbit"], ["Elephant"], ["Lion"], ["Tiger"], ["Bear"], ["Wolf"], ["Fox"], ["Deer"], ["Monkey"], ["Gorilla"], ["Giraffe"], ["Zebra"], ["Hippopotamus", "Hippo"], ["Rhinoceros", "Rhino"], ["Kangaroo"], ["Koala"], ["Panda"], ["Camel"], ["Leopard"], ["Cheetah"], ["Crocodile"], ["Alligator"], ["Snake"], ["Lizard"], ["Turtle"], ["Tortoise"], ["Frog"], ["Toad"], ["Dolphin"], ["Whale"], ["Shark"], ["Octopus"], ["Penguin"], ["Eagle"], ["Owl"], ["Parrot"], ["Squirrel"], ["Mouse"], ["Rat"], ["Bat"], ["Hedgehog"], ["Otter"], ["Seal"], ["Walrus"], ["Jaguar"], ["Buffalo"], ["Donkey"], ["Peacock"], ["Crow"], ["Pigeon"], ["Swan"], ["Bee"], ["Ant"], ["Butterfly"], ["Spider"], ["Fish"], ["Hawk"], ["Falcon"], ["Flamingo"], ["Ostrich"], ["Lynx"], ["Moose"], ["Reindeer"], ["Bison"], ["Hyena"], ["Meerkat"], ["Sloth"], ["Armadillo"], ["Raccoon"], ["Skunk"], ["Beaver"], ["Chameleon"], ["Cobra"], ["Python"], ["Jellyfish"], ["Crab"], ["Lobster"], ["Starfish"], ["Seahorse"], ["Squid"], ["Hamster"], ["Ferret"], ["Chimpanzee"], ["Orangutan"], ["Baboon"], ["Antelope"], ["Gazelle"], ["Warthog"], ["Platypus"], ["Wombat"], ["Dingo"], ["Llama"], ["Alpaca"], ["Yak"], ["Mule"], ["Turkey"], ["Parakeet"], ["Sparrow"], ["Woodpecker"], ["Pelican"], ["Vulture"], ["Cockroach"], ["Mosquito"], ["Fly"], ["Scorpion"], ["Snail"], ["Worm"], ["Wasp"], ["Dragonfly"], ["Grasshopper"], ["Ladybug"], ["Salmon"], ["Tuna"], ["Goldfish"], ["Stingray"], ["Manatee"], ["Narwhal"], ["Orca"], ["Puma"], ["Cougar"], ["Panther"], ["Mongoose"], ["Tapir"], ["Porcupine"], ["Weasel"], ["Okapi"], ["Ocelot"], ["Capybara"], ["Quokka"], ["Quoll"], ["Tasmanian devil"], ["Aardvark"], ["Echidna"], ["Axolotl"], ["Badger"], ["Hare"], ["Jackal"], ["Coyote"], ["Emerald dove"], ["Puffin"], ["Kiwi"], ["Heron"], ["Stork"], ["Crane"], ["Kingfisher"], ["Robin"], ["Canary"], ["Toucan"], ["Macaw"], ["Emu"], ["Cassowary"], ["Condor"], ["Kite"], ["Hornbill"], ["Cuckoo"], ["Finch"], ["Hummingbird"], ["Raven"], ["Magpie"], ["Seagull"], ["Gander"], ["Guinea pig"], ["Chinchilla"], ["Marmot"], ["Chipmunk"], ["Gerbil"], ["Mole"], ["Shrew"], ["Vole"], ["Newt"], ["Salamander"], ["Gecko"], ["Iguana"], ["Komodo dragon"], ["Anaconda"], ["Viper"], ["Rattlesnake"], ["Boa"], ["Scallop"], ["Clam"], ["Mussel"], ["Oyster"], ["Shrimp", "Prawn"], ["Eel"], ["Cod"], ["Catfish"], ["Trout"], ["Carp"], ["Piranha"], ["Swordfish"], ["Marlin"], ["Sardine"], ["Anchovy"], ["Sealion"], ["Sea otter"], ["Dugong"], ["Blue whale"], ["Humpback whale"], ["Coral"], ["Sea urchin"], ["Sea cucumber"], ["Leech"], ["Slug"], ["Centipede"], ["Millipede"], ["Tick"], ["Termite"], ["Mantis"], ["Moth"], ["Beetle"], ["Cricket"], ["Locust"], ["Flea"], ["Firefly"], ["Pangolin"], ["Red panda"], ["Snow leopard"], ["Lemur"], ["Gibbon"], ["Bonobo"], ["Impala"], ["Ibex"], ["Elk"], ["Caribou"], ["Wildebeest"], ["Water buffalo"], ["Boar"], ["Wild boar"], ["Ox"], ["Bull"], ["Calf"], ["Lamb"], ["Pony"], ["Kitten"], ["Puppy"]]$a$::jsonb)
on conflict(title) do update set prompt=excluded.prompt, answers=excluded.answers;
insert into public.arcade_topics(title,prompt,answers)
values ($t$European countries$t$,$p$Name every country in Europe$p$,$a$[["Albania"], ["Andorra"], ["Austria"], ["Belarus"], ["Belgium"], ["Bosnia and Herzegovina", "Bosnia"], ["Bulgaria"], ["Croatia"], ["Cyprus"], ["Czech Republic", "Czechia"], ["Denmark"], ["Estonia"], ["Finland"], ["France"], ["Germany"], ["Greece"], ["Hungary"], ["Iceland"], ["Ireland"], ["Italy"], ["Kosovo"], ["Latvia"], ["Liechtenstein"], ["Lithuania"], ["Luxembourg"], ["Malta"], ["Moldova"], ["Monaco"], ["Montenegro"], ["Netherlands", "The Netherlands", "Holland"], ["North Macedonia", "Macedonia"], ["Norway"], ["Poland"], ["Portugal"], ["Romania"], ["Russia"], ["San Marino"], ["Serbia"], ["Slovakia"], ["Slovenia"], ["Spain"], ["Sweden"], ["Switzerland"], ["Ukraine"], ["United Kingdom", "UK", "Great Britain", "Britain", "England"], ["Vatican City", "Vatican", "Holy See"]]$a$::jsonb)
on conflict(title) do update set prompt=excluded.prompt, answers=excluded.answers;
insert into public.arcade_topics(title,prompt,answers)
values ($t$Asian countries$t$,$p$Name every country in Asia$p$,$a$[["Afghanistan"], ["Armenia"], ["Azerbaijan"], ["Bahrain"], ["Bangladesh"], ["Bhutan"], ["Brunei"], ["Cambodia"], ["China"], ["Georgia"], ["India"], ["Indonesia"], ["Iran"], ["Iraq"], ["Israel"], ["Japan"], ["Jordan"], ["Kazakhstan"], ["Kuwait"], ["Kyrgyzstan"], ["Laos"], ["Lebanon"], ["Malaysia"], ["Maldives"], ["Mongolia"], ["Myanmar", "Burma"], ["Nepal"], ["North Korea"], ["Oman"], ["Pakistan"], ["Palestine"], ["Philippines"], ["Qatar"], ["Saudi Arabia"], ["Singapore"], ["South Korea"], ["Sri Lanka"], ["Syria"], ["Taiwan"], ["Tajikistan"], ["Thailand"], ["Timor-Leste", "East Timor", "Timor Leste"], ["Turkey", "Turkiye"], ["Turkmenistan"], ["United Arab Emirates", "UAE", "Emirates"], ["Uzbekistan"], ["Vietnam"], ["Yemen"]]$a$::jsonb)
on conflict(title) do update set prompt=excluded.prompt, answers=excluded.answers;
insert into public.arcade_topics(title,prompt,answers)
values ($t$Vegetables$t$,$p$Name every vegetable you can think of$p$,$a$[["Potato"], ["Tomato"], ["Onion"], ["Garlic"], ["Carrot"], ["Cabbage"], ["Cauliflower"], ["Broccoli"], ["Spinach"], ["Lettuce"], ["Cucumber"], ["Pumpkin"], ["Zucchini", "Courgette"], ["Eggplant", "Aubergine", "Brinjal"], ["Bell pepper", "Capsicum", "Sweet pepper"], ["Chili", "Chilli", "Chili pepper", "Green chilli", "Chilli pepper"], ["Pea"], ["Green beans", "French beans", "String beans"], ["Bean"], ["Corn", "Maize", "Sweetcorn"], ["Beetroot", "Beet"], ["Radish"], ["Turnip"], ["Celery"], ["Asparagus"], ["Mushroom"], ["Okra", "Lady finger", "Ladyfinger", "Bhindi"], ["Bottle gourd", "Lauki", "Dudhi"], ["Bitter gourd", "Karela", "Bitter melon"], ["Ginger"], ["Sweet potato", "Yam"], ["Kale"], ["Leek"], ["Spring onion", "Scallion", "Green onion"], ["Artichoke"], ["Brussels sprouts", "Brussels sprout"], ["Parsnip"], ["Squash"], ["Cassava"], ["Fenugreek"], ["Drumstick"], ["Arugula"], ["Bok choy", "Pak choi"], ["Fennel"], ["Kohlrabi"], ["Rhubarb"], ["Watercress"], ["Endive"], ["Collard greens"], ["Taro", "Arbi"], ["Ridge gourd", "Turai"], ["Snake gourd", "Padwal"], ["Swiss chard"], ["Rutabaga"], ["Mustard greens", "Sarson"], ["Pointed gourd", "Parwal"], ["Ivy gourd", "Tindora"], ["Ash gourd"], ["Cluster beans"], ["Lotus root"], ["Water chestnut"], ["Bamboo shoots"], ["Chayote"], ["Radicchio"], ["Celeriac"], ["Edamame"], ["Shallot"], ["Beet greens"]]$a$::jsonb)
on conflict(title) do update set prompt=excluded.prompt, answers=excluded.answers;
insert into public.arcade_topics(title,prompt,answers)
values ($t$Sports$t$,$p$Name every sport you can think of$p$,$a$[["Soccer", "Football"], ["American football", "Gridiron", "NFL"], ["Basketball"], ["Cricket"], ["Tennis"], ["Baseball"], ["Rugby"], ["Golf"], ["Field hockey", "Hockey"], ["Ice hockey"], ["Volleyball"], ["Badminton"], ["Table tennis", "Ping pong", "Pingpong"], ["Swimming"], ["Athletics", "Track and field", "Running"], ["Boxing"], ["Wrestling"], ["Judo"], ["Karate"], ["Taekwondo"], ["Archery"], ["Cycling"], ["Gymnastics"], ["Skiing"], ["Snowboarding"], ["Surfing"], ["Skateboarding"], ["Rowing"], ["Sailing"], ["Fencing"], ["Weightlifting", "Powerlifting"], ["Handball"], ["Polo"], ["Squash"], ["Kabaddi"], ["Kho kho", "Kho-kho"], ["Netball"], ["Lacrosse"], ["Diving"], ["Triathlon"], ["Marathon"], ["Climbing", "Rock climbing"], ["Bowling", "Ten-pin bowling"], ["Darts"], ["Snooker", "Pool", "Billiards"], ["Horse racing"], ["Formula 1", "F1", "Motor racing", "Formula one"], ["Mixed martial arts", "MMA"], ["Sumo"], ["Curling"], ["Water polo"], ["Canoeing", "Kayaking"], ["Equestrian", "Horse riding", "Show jumping"], ["Skating"], ["Figure skating"], ["Bobsled"], ["Biathlon"], ["Pentathlon"], ["Decathlon"], ["Javelin"], ["Shot put"], ["High jump"], ["Long jump"], ["Hurdles"], ["Pickleball"], ["Ultimate frisbee"], ["Parkour"], ["Bodybuilding"], ["Paragliding"], ["Hiking"], ["Kickboxing"], ["Sepak takraw"], ["Gaelic football"], ["Hurling"], ["Softball"], ["Padel"], ["Floorball"], ["Racquetball"], ["Beach volleyball"], ["Speed skating"], ["Bobsleigh"], ["Luge"], ["Pole vault"], ["Discus"], ["Sprinting"], ["Muay Thai"], ["Futsal"], ["Carrom"]]$a$::jsonb)
on conflict(title) do update set prompt=excluded.prompt, answers=excluded.answers;
insert into public.arcade_topics(title,prompt,answers)
values ($t$Colors$t$,$p$Name every color you can think of$p$,$a$[["Red"], ["Orange"], ["Yellow"], ["Green"], ["Blue"], ["Purple"], ["Pink"], ["Brown"], ["Black"], ["White"], ["Gray", "Grey"], ["Violet"], ["Indigo"], ["Turquoise"], ["Teal"], ["Cyan"], ["Magenta"], ["Maroon"], ["Navy", "Navy blue"], ["Beige"], ["Gold"], ["Silver"], ["Lavender"], ["Lilac"], ["Mint"], ["Olive"], ["Coral"], ["Peach"], ["Salmon"], ["Crimson"], ["Scarlet"], ["Amber"], ["Ivory"], ["Cream"], ["Khaki"], ["Tan"], ["Burgundy"], ["Fuchsia"], ["Aqua"], ["Lime"], ["Mustard"], ["Rose"], ["Bronze"], ["Copper"], ["Charcoal"], ["Azure"], ["Cobalt"], ["Emerald"], ["Ruby"], ["Sapphire"], ["Rust"], ["Lemon"], ["Plum"], ["Mauve"], ["Periwinkle"], ["Chartreuse"], ["Taupe"], ["Sienna"], ["Vermilion"], ["Saffron"], ["Sky blue"], ["Royal blue"], ["Forest green"], ["Hot pink"], ["Ochre"], ["Sepia"], ["Ebony"], ["Jade"]]$a$::jsonb)
on conflict(title) do update set prompt=excluded.prompt, answers=excluded.answers;
insert into public.arcade_topics(title,prompt,answers)
values ($t$Car brands$t$,$p$Name every car brand you can think of$p$,$a$[["Toyota"], ["Honda"], ["Ford"], ["Chevrolet", "Chevy"], ["BMW"], ["Mercedes-Benz", "Mercedes", "Benz", "Mercedes Benz"], ["Audi"], ["Volkswagen", "VW"], ["Porsche"], ["Ferrari"], ["Lamborghini"], ["Maserati"], ["Bentley"], ["Rolls-Royce", "Rolls Royce"], ["Jaguar"], ["Land Rover", "Landrover"], ["Mini"], ["Aston Martin"], ["McLaren"], ["Tesla"], ["Nissan"], ["Mazda"], ["Subaru"], ["Suzuki"], ["Mitsubishi"], ["Lexus"], ["Hyundai"], ["Kia"], ["Volvo"], ["Peugeot"], ["Renault"], ["Citroën", "Citroen"], ["Fiat"], ["Alfa Romeo"], ["Skoda", "Škoda"], ["Seat"], ["Dodge"], ["Jeep"], ["Chrysler"], ["Cadillac"], ["Buick"], ["GMC"], ["Lincoln"], ["Tata"], ["Mahindra"], ["Bugatti"], ["Genesis"], ["Opel"], ["Dacia"], ["Lotus"], ["Pagani"], ["MG"], ["BYD"], ["Rivian"], ["Lucid"], ["Infiniti"], ["Acura"], ["Ram"], ["Saab"], ["Datsun"], ["Isuzu"], ["Daihatsu"], ["Maruti Suzuki", "Maruti"], ["Polestar"], ["Koenigsegg"], ["Hummer"], ["Pontiac"], ["Oldsmobile"], ["Plymouth"], ["Mercury"], ["Daewoo"], ["SsangYong"], ["Proton"], ["Perodua"], ["Geely"], ["Chery"], ["Great Wall"], ["Haval"], ["NIO"]]$a$::jsonb)
on conflict(title) do update set prompt=excluded.prompt, answers=excluded.answers;
insert into public.arcade_topics(title,prompt,answers)
values ($t$Body parts$t$,$p$Name every part of the body$p$,$a$[["Head"], ["Hair"], ["Face"], ["Eye"], ["Ear"], ["Nose"], ["Mouth"], ["Lip"], ["Tongue"], ["Tooth", "Teeth"], ["Neck"], ["Shoulder"], ["Arm"], ["Elbow"], ["Wrist"], ["Hand"], ["Finger"], ["Thumb"], ["Palm"], ["Nail", "Fingernail", "Toenail"], ["Chest"], ["Back"], ["Stomach", "Belly", "Tummy", "Abdomen"], ["Waist"], ["Hip"], ["Leg"], ["Thigh"], ["Knee"], ["Shin"], ["Calf"], ["Ankle"], ["Foot", "Feet"], ["Toe"], ["Heel"], ["Heart"], ["Brain"], ["Lung"], ["Liver"], ["Kidney"], ["Skin"], ["Bone"], ["Muscle"], ["Spine"], ["Rib"], ["Skull"], ["Chin"], ["Cheek"], ["Forehead"], ["Eyebrow"], ["Eyelash"], ["Jaw"], ["Throat"], ["Navel", "Belly button", "Bellybutton"], ["Armpit"], ["Knuckle"], ["Nostril"], ["Eyelid"], ["Pupil"], ["Gum"], ["Tonsil"], ["Spleen"], ["Pancreas"], ["Bladder"], ["Intestine"], ["Colon"], ["Appendix"], ["Esophagus"], ["Windpipe"], ["Artery"], ["Vein"], ["Tendon"], ["Ligament"], ["Cartilage"], ["Pelvis"], ["Collarbone"], ["Shoulder blade"], ["Temple"], ["Earlobe"], ["Sole"], ["Instep"], ["Fist"], ["Bicep"], ["Tricep"], ["Abs"], ["Buttocks"], ["Groin"], ["Scalp"]]$a$::jsonb)
on conflict(title) do update set prompt=excluded.prompt, answers=excluded.answers;
insert into public.arcade_topics(title,prompt,answers)
values ($t$Musical instruments$t$,$p$Name every musical instrument$p$,$a$[["Piano"], ["Guitar", "Acoustic guitar", "Electric guitar"], ["Violin"], ["Drums"], ["Flute"], ["Trumpet"], ["Saxophone", "Sax"], ["Clarinet"], ["Cello"], ["Harp"], ["Trombone"], ["Tuba"], ["Oboe"], ["Bassoon"], ["Viola"], ["Double bass", "Contrabass", "Upright bass"], ["Bass guitar", "Bass"], ["Synthesizer", "Synth", "Keyboard"], ["Accordion"], ["Harmonica"], ["Banjo"], ["Ukulele"], ["Mandolin"], ["Xylophone"], ["Tambourine"], ["Triangle"], ["Cymbals"], ["Organ"], ["Harpsichord"], ["Bagpipes", "Bagpipe"], ["Sitar"], ["Tabla"], ["Harmonium"], ["Sarod"], ["Santoor"], ["Veena"], ["Dholak"], ["Mridangam"], ["Bansuri"], ["Shehnai"], ["Maracas"], ["Bongo"], ["Congas", "Conga"], ["Didgeridoo"], ["Recorder"], ["Piccolo"], ["French horn", "Horn"], ["Cornet"], ["Kazoo"], ["Marimba"], ["Glockenspiel"], ["Bugle"], ["Cowbell"], ["Castanets"], ["Zither"], ["Lute"], ["Lyre"], ["Pan flute", "Panpipes", "Pan pipes"], ["Timpani"], ["Steel drum", "Steelpan"], ["Theremin"], ["Dhol"], ["Ektara"], ["Tanpura"], ["Sarangi"], ["Oud"], ["Balalaika"], ["Bongos"], ["Celesta"], ["Fiddle"], ["Gong"], ["Flugelhorn"], ["Euphonium"], ["Sousaphone"], ["Melodica"], ["Ocarina"], ["Djembe"], ["Cajon"], ["Koto"], ["Shamisen"], ["Erhu"], ["Pipa"], ["Kalimba"], ["Hurdy-gurdy"]]$a$::jsonb)
on conflict(title) do update set prompt=excluded.prompt, answers=excluded.answers;
insert into public.arcade_topics(title,prompt,answers)
values ($t$Kitchen items$t$,$p$Name everything you'd find in a kitchen$p$,$a$[["Spoon"], ["Fork"], ["Knife"], ["Plate"], ["Bowl"], ["Cup"], ["Mug"], ["Glass"], ["Pot"], ["Pan", "Frying pan"], ["Kettle"], ["Toaster"], ["Blender"], ["Microwave"], ["Oven"], ["Stove", "Cooker", "Hob", "Cooktop"], ["Fridge", "Refrigerator"], ["Freezer"], ["Dishwasher"], ["Sink"], ["Cutting board", "Chopping board"], ["Rolling pin", "Belan"], ["Whisk"], ["Ladle"], ["Spatula"], ["Tongs"], ["Colander", "Strainer"], ["Grater"], ["Peeler"], ["Can opener", "Tin opener"], ["Bottle opener"], ["Corkscrew"], ["Measuring cup"], ["Measuring spoon"], ["Mixing bowl"], ["Baking tray", "Baking sheet"], ["Casserole"], ["Teapot"], ["Coffee maker", "Coffee machine"], ["Pressure cooker"], ["Wok"], ["Skillet"], ["Saucepan"], ["Sieve"], ["Mortar and pestle", "Mortar", "Pestle"], ["Apron"], ["Oven mitt", "Oven glove"], ["Tea towel", "Dish towel"], ["Napkin"], ["Chopsticks"], ["Pitcher", "Jug"], ["Lid"], ["Food processor"], ["Stand mixer", "Mixer"], ["Rice cooker"], ["Air fryer"], ["Tawa"], ["Kadai"], ["Thermos"], ["Tupperware"], ["Paper towel", "Kitchen roll"], ["Trash can", "Bin", "Dustbin", "Garbage can"], ["Dish rack"], ["Sponge"], ["Scale"], ["Kitchen scissors"], ["Funnel"], ["Ramekin"], ["Tray"], ["Basket"], ["Cookbook"], ["Timer"], ["Salt shaker"], ["Pepper mill"], ["Cake pan"], ["Muffin tin"], ["Pizza cutter"], ["Ice tray"], ["Cleaver"], ["Skewer"], ["Steamer"], ["Tiffin"], ["Juicer"]]$a$::jsonb)
on conflict(title) do update set prompt=excluded.prompt, answers=excluded.answers;
insert into public.arcade_topics(title,prompt,answers)
values ($t$Programming languages$t$,$p$Name every programming language$p$,$a$[["Python"], ["JavaScript", "JS"], ["Java"], ["C"], ["C++", "Cpp", "C plus plus"], ["C#", "C sharp", "Csharp"], ["Go", "Golang"], ["Rust"], ["Ruby"], ["PHP"], ["Swift"], ["Kotlin"], ["TypeScript", "TS"], ["Perl"], ["R"], ["MATLAB"], ["Scala"], ["Haskell"], ["Lua"], ["Dart"], ["Objective-C", "Objective C", "ObjC"], ["SQL"], ["Bash", "Shell", "Shell script"], ["Assembly", "Assembler", "ASM"], ["COBOL"], ["Fortran"], ["Pascal"], ["Lisp", "Common Lisp"], ["Scheme"], ["Prolog"], ["Erlang"], ["Elixir"], ["Clojure"], ["F#", "F sharp", "Fsharp"], ["Visual Basic", "VB", "VBA", "VB.NET"], ["Julia"], ["Groovy"], ["Ada"], ["Delphi"], ["Scratch"], ["Zig"], ["OCaml"], ["Racket"], ["Smalltalk"], ["Solidity"], ["VHDL"], ["Verilog"], ["Basic"], ["Apex"], ["ABAP"], ["PowerShell"], ["Awk"], ["Tcl"], ["Crystal"], ["Nim"], ["Elm"], ["Dylan"], ["D"], ["Forth"], ["APL"], ["Brainfuck"], ["LabVIEW"], ["Logo"], ["Eiffel"], ["Haxe"], ["Hack"], ["Raku"], ["Q#"], ["Lean"], ["Coq"], ["Idris"], ["Fish"], ["Vala"]]$a$::jsonb)
on conflict(title) do update set prompt=excluded.prompt, answers=excluded.answers;
insert into public.arcade_topics(title,prompt,answers)
values ($t$Indian states and union territories$t$,$p$Name every Indian state and union territory$p$,$a$[["Andhra Pradesh"], ["Arunachal Pradesh"], ["Assam"], ["Bihar"], ["Chhattisgarh"], ["Goa"], ["Gujarat"], ["Haryana"], ["Himachal Pradesh"], ["Jharkhand"], ["Karnataka"], ["Kerala"], ["Madhya Pradesh"], ["Maharashtra"], ["Manipur"], ["Meghalaya"], ["Mizoram"], ["Nagaland"], ["Odisha", "Orissa"], ["Punjab"], ["Rajasthan"], ["Sikkim"], ["Tamil Nadu"], ["Telangana"], ["Tripura"], ["Uttar Pradesh"], ["Uttarakhand", "Uttaranchal"], ["West Bengal"], ["Andaman and Nicobar Islands", "Andaman and Nicobar", "Andaman", "Nicobar"], ["Chandigarh"], ["Dadra and Nagar Haveli and Daman and Diu", "Dadra and Nagar Haveli", "Daman and Diu", "Daman", "Diu", "Dadra"], ["Delhi", "New Delhi", "NCT of Delhi"], ["Jammu and Kashmir", "J&K", "Kashmir", "Jammu"], ["Ladakh"], ["Lakshadweep"], ["Puducherry", "Pondicherry"]]$a$::jsonb)
on conflict(title) do update set prompt=excluded.prompt, answers=excluded.answers;
insert into public.arcade_topics(title,prompt,answers)
values ($t$Indian cities$t$,$p$Name as many as you can in one minute.$p$,$a$[["Mumbai", "Bombay"], ["Delhi"], ["New Delhi"], ["Bengaluru", "Bangalore"], ["Chennai", "Madras"], ["Kolkata", "Calcutta"], ["Hyderabad"], ["Pune"], ["Nashik", "Nasik"], ["Nagpur"], ["Ahmedabad"], ["Surat"], ["Vadodara", "Baroda"], ["Rajkot"], ["Jaipur"], ["Udaipur"], ["Jodhpur"], ["Ajmer"], ["Kota"], ["Bhopal"], ["Indore"], ["Gwalior"], ["Jabalpur"], ["Patna"], ["Gaya"], ["Ranchi"], ["Jamshedpur"], ["Lucknow"], ["Kanpur"], ["Agra"], ["Varanasi", "Banaras", "Kashi"], ["Prayagraj", "Allahabad"], ["Gorakhpur"], ["Meerut"], ["Noida"], ["Ghaziabad"], ["Mathura"], ["Ayodhya"], ["Chandigarh"], ["Amritsar"], ["Ludhiana"], ["Jalandhar"], ["Gurugram", "Gurgaon"], ["Faridabad"], ["Shimla"], ["Dehradun"], ["Haridwar"], ["Rishikesh"], ["Srinagar"], ["Jammu"], ["Leh"], ["Guwahati"], ["Shillong"], ["Imphal"], ["Itanagar"], ["Kohima"], ["Gangtok"], ["Agartala"], ["Aizawl"], ["Bhubaneswar"], ["Cuttack"], ["Puri"], ["Raipur"], ["Panaji", "Panjim"], ["Kochi", "Cochin"], ["Thiruvananthapuram", "Trivandrum"], ["Kozhikode", "Calicut"], ["Thrissur"], ["Coimbatore"], ["Madurai"], ["Vellore"], ["Salem"], ["Tiruchirappalli", "Trichy"], ["Puducherry", "Pondicherry"], ["Mysuru", "Mysore"], ["Mangaluru", "Mangalore"], ["Hubballi", "Hubli"], ["Visakhapatnam", "Vizag"], ["Vijayawada"], ["Tirupati"], ["Warangal"], ["Thane"], ["Navi Mumbai"], ["Solapur"], ["Kolhapur"], ["Chhatrapati Sambhajinagar", "Aurangabad"]]$a$::jsonb)
on conflict(title) do update set prompt=excluded.prompt, answers=excluded.answers;
insert into public.arcade_topics(title,prompt,answers)
values ($t$Indian food$t$,$p$Name as many as you can in one minute.$p$,$a$[["Idli"], ["Dosa"], ["Masala dosa"], ["Uttapam"], ["Vada"], ["Medu vada"], ["Sambar"], ["Rasam"], ["Upma"], ["Poha"], ["Appam"], ["Puttu"], ["Paratha"], ["Chapati", "Roti"], ["Naan"], ["Kulcha"], ["Puri"], ["Bhatura"], ["Chole"], ["Chole bhature"], ["Rajma"], ["Dal"], ["Dal makhani"], ["Dal tadka"], ["Khichdi"], ["Pulao"], ["Biryani"], ["Lemon rice"], ["Curd rice"], ["Fried rice"], ["Butter chicken"], ["Tandoori chicken"], ["Chicken tikka"], ["Chicken tikka masala"], ["Palak paneer"], ["Shahi paneer"], ["Paneer tikka"], ["Paneer butter masala"], ["Aloo gobi"], ["Aloo paratha"], ["Malai kofta"], ["Kadhi"], ["Dhokla"], ["Khandvi"], ["Thepla"], ["Misal pav"], ["Vada pav"], ["Pav bhaji"], ["Bhel puri"], ["Pani puri", "Golgappa", "Puchka"], ["Sev puri"], ["Dahi puri"], ["Chaat"], ["Samosa"], ["Kachori"], ["Pakora", "Pakoda"], ["Chutney"], ["Raita"], ["Lassi"], ["Kheer"], ["Halwa"], ["Jalebi"], ["Gulab jamun"], ["Rasgulla"], ["Rasmalai"], ["Barfi"], ["Ladoo", "Laddu"], ["Modak"], ["Kulfi"], ["Peda"]]$a$::jsonb)
on conflict(title) do update set prompt=excluded.prompt, answers=excluded.answers;
insert into public.arcade_topics(title,prompt,answers)
values ($t$Birds$t$,$p$Name as many as you can in one minute.$p$,$a$[["Sparrow"], ["Peacock"], ["Parrot"], ["Pigeon"], ["Dove"], ["Robin"], ["Crow"], ["Raven"], ["Hawk"], ["Eagle"], ["Falcon"], ["Owl"], ["Kingfisher"], ["Penguin"], ["Ostrich"], ["Emu"], ["Flamingo"], ["Heron"], ["Stork"], ["Crane"], ["Duck"], ["Goose"], ["Swan"], ["Chicken"], ["Hen"], ["Rooster"], ["Turkey"], ["Quail"], ["Vulture"], ["Kite"], ["Macaw"], ["Toucan"], ["Woodpecker"], ["Seagull"], ["Gull"], ["Pelican"], ["Canary"], ["Finch"], ["Cuckoo"], ["Nightingale"], ["Magpie"], ["Kiwi"], ["Hummingbird"], ["Puffin"], ["Swift"], ["Swallow"], ["Starling"], ["Myna"], ["Hornbill"], ["Albatross"], ["Cockatoo"], ["Budgie"], ["Parakeet"], ["Condor"], ["Cormorant"]]$a$::jsonb)
on conflict(title) do update set prompt=excluded.prompt, answers=excluded.answers;
insert into public.arcade_topics(title,prompt,answers)
values ($t$Transport$t$,$p$Name as many as you can in one minute.$p$,$a$[["Car"], ["Bus"], ["Train"], ["Truck", "Lorry"], ["Bicycle", "Bike"], ["Motorcycle", "Motorbike"], ["Scooter"], ["Auto rickshaw", "Auto"], ["Rickshaw"], ["Taxi", "Cab"], ["Van"], ["Tram"], ["Metro", "Subway"], ["Monorail"], ["Bullet train"], ["Airplane", "Aeroplane", "Plane"], ["Jet"], ["Helicopter"], ["Glider"], ["Hot air balloon"], ["Rocket"], ["Spaceship"], ["Boat"], ["Ship"], ["Ferry"], ["Yacht"], ["Canoe"], ["Kayak"], ["Raft"], ["Submarine"], ["Sailboat"], ["Speedboat"], ["Cruise ship"], ["Ambulance"], ["Fire engine", "Fire truck"], ["Tractor"], ["Skateboard"], ["Hovercraft"], ["Cable car"], ["Cart"], ["Carriage"], ["Sled"], ["Pickup truck"], ["Minibus"], ["Jeep"], ["Tricycle"]]$a$::jsonb)
on conflict(title) do update set prompt=excluded.prompt, answers=excluded.answers;
insert into public.arcade_topics(title,prompt,answers)
values ($t$School supplies$t$,$p$Name as many as you can in one minute.$p$,$a$[["Pen"], ["Pencil"], ["Eraser", "Rubber"], ["Sharpener"], ["Ruler", "Scale"], ["Compass"], ["Protractor"], ["Divider"], ["Geometry box"], ["Calculator"], ["Notebook"], ["Textbook"], ["Book"], ["Paper"], ["Graph paper"], ["Folder"], ["File"], ["Binder"], ["Stapler"], ["Staple"], ["Paper clip"], ["Glue"], ["Tape"], ["Scissors"], ["Marker"], ["Highlighter"], ["Chalk"], ["Crayon"], ["Paint"], ["Paintbrush"], ["Palette"], ["Watercolor", "Watercolour"], ["Sketchbook"], ["Pencil case", "Pencil box"], ["Backpack", "School bag"], ["Lunch box"], ["Water bottle"], ["Whiteboard"], ["Blackboard"], ["Duster"], ["Map"], ["Globe"], ["Dictionary"], ["Atlas"], ["Sticky note"], ["Index card"], ["Clipboard"], ["Correction fluid"], ["Sketch pen"]]$a$::jsonb)
on conflict(title) do update set prompt=excluded.prompt, answers=excluded.answers;
insert into public.arcade_topics(title,prompt,answers)
values ($t$Clothing$t$,$p$Name as many as you can in one minute.$p$,$a$[["Shirt"], ["T-shirt"], ["Trousers", "Pants"], ["Jeans"], ["Shorts"], ["Skirt"], ["Dress"], ["Gown"], ["Blouse"], ["Top"], ["Jacket"], ["Coat"], ["Hoodie"], ["Sweater"], ["Jumper"], ["Cardigan"], ["Sweatshirt"], ["Tracksuit"], ["Suit"], ["Blazer"], ["Tie"], ["Bow tie"], ["Socks"], ["Shoes"], ["Boots"], ["Sneakers", "Trainers"], ["Sandals"], ["Slippers"], ["Hat"], ["Cap"], ["Beanie"], ["Scarf"], ["Gloves"], ["Mittens"], ["Belt"], ["Sari", "Saree"], ["Kurta"], ["Kurti"], ["Lehenga"], ["Salwar"], ["Kameez"], ["Dupatta"], ["Dhoti"], ["Sherwani"], ["Pyjamas", "Pajamas"], ["Leggings"], ["Raincoat"], ["Uniform"], ["Vest"], ["Shawl"]]$a$::jsonb)
on conflict(title) do update set prompt=excluded.prompt, answers=excluded.answers;
insert into public.arcade_topics(title,prompt,answers)
values ($t$Flowers$t$,$p$Name as many as you can in one minute.$p$,$a$[["Rose"], ["Lotus"], ["Jasmine"], ["Marigold"], ["Lily"], ["Tulip"], ["Daisy"], ["Sunflower"], ["Orchid"], ["Hibiscus"], ["Lavender"], ["Daffodil"], ["Dahlia"], ["Chrysanthemum"], ["Cherry blossom"], ["Bluebell"], ["Poppy"], ["Peony"], ["Iris"], ["Carnation"], ["Hydrangea"], ["Petunia"], ["Geranium"], ["Violet"], ["Pansy"], ["Magnolia"], ["Water lily"], ["Buttercup"], ["Dandelion"], ["Plumeria", "Frangipani"], ["Bougainvillea"], ["Oleander"], ["Periwinkle"], ["Tuberose"], ["Champa"], ["Zinnia"], ["Cosmos"], ["Hyacinth"], ["Azalea"], ["Freesia"]]$a$::jsonb)
on conflict(title) do update set prompt=excluded.prompt, answers=excluded.answers;
insert into public.arcade_topics(title,prompt,answers)
values ($t$Jobs$t$,$p$Name as many as you can in one minute.$p$,$a$[["Doctor"], ["Nurse"], ["Teacher"], ["Professor"], ["Engineer"], ["Software engineer"], ["Developer"], ["Programmer"], ["Scientist"], ["Researcher"], ["Lawyer"], ["Judge"], ["Pilot"], ["Driver"], ["Farmer"], ["Chef"], ["Cook"], ["Baker"], ["Artist"], ["Painter"], ["Designer"], ["Writer"], ["Author"], ["Poet"], ["Actor"], ["Singer"], ["Musician"], ["Dancer"], ["Director"], ["Photographer"], ["Journalist"], ["Reporter"], ["Editor"], ["Architect"], ["Carpenter"], ["Plumber"], ["Electrician"], ["Mechanic"], ["Barber"], ["Tailor"], ["Shopkeeper"], ["Manager"], ["Accountant"], ["Banker"], ["Dentist"], ["Veterinarian", "Vet"], ["Pharmacist"], ["Surgeon"], ["Firefighter"], ["Police officer", "Policeman"], ["Soldier"], ["Astronaut"], ["Waiter"], ["Receptionist"], ["Coach"], ["Athlete"], ["Librarian"], ["Translator"], ["Postman"], ["Florist"], ["Gardener"], ["Cleaner"], ["Cashier"], ["Security guard"]]$a$::jsonb)
on conflict(title) do update set prompt=excluded.prompt, answers=excluded.answers;
insert into public.arcade_topics(title,prompt,answers)
values ($t$Things in space$t$,$p$Name as many as you can in one minute.$p$,$a$[["Sun"], ["Moon"], ["Earth"], ["Mercury"], ["Venus"], ["Mars"], ["Jupiter"], ["Saturn"], ["Uranus"], ["Neptune"], ["Pluto"], ["Ceres"], ["Eris"], ["Haumea"], ["Makemake"], ["Planet"], ["Dwarf planet"], ["Star"], ["Asteroid"], ["Comet"], ["Meteor"], ["Meteoroid"], ["Galaxy"], ["Milky Way"], ["Andromeda"], ["Nebula"], ["Black hole"], ["Supernova"], ["Pulsar"], ["Quasar"], ["Neutron star"], ["White dwarf"], ["Red giant"], ["Satellite"], ["Space station"], ["ISS", "International space station"], ["Rocket"], ["Spacecraft"], ["Space telescope"], ["Hubble"], ["James Webb Space Telescope", "JWST"], ["Europa"], ["Titan"], ["Io"], ["Ganymede"], ["Callisto"], ["Phobos"], ["Deimos"], ["Triton"], ["Kuiper belt"], ["Asteroid belt"]]$a$::jsonb)
on conflict(title) do update set prompt=excluded.prompt, answers=excluded.answers;
insert into public.race_words(word,solution)
select w,w=any(string_to_array('ABOUT ABOVE ABUSE ACTOR ACUTE ADAPT ADMIT ADOPT ADULT AFTER AGAIN AGENT AGILE AGREE AHEAD AISLE ALARM ALBUM ALERT ALIEN ALIKE ALIVE ALLOW ALONE ALONG ALTER AMBER AMONG ANGEL ANGER ANGLE ANGRY ANIME ANKLE ANNOY APART APPLE ARENA ARGUE ARISE ARROW ASIDE ASSET AUDIO AVOID AWAKE AWARD AWARE BADGE BAKER BASIC BASIS BATCH BATON BEACH BEGIN BEING BELLY BELOW BENCH BERRY BIRTH BLACK BLADE BLAME BLANK BLAST BLEND BLESS BLIND BLOCK BLOOM BLOWN BLUES BLUFF BLUNT BOARD BONUS BOOST BOOTH BOUND BRAIN BRAND BRAVE BREAD BREAK BREED BRICK BRIEF BRING BROAD BROKE BROWN BRUSH BUILD BUILT BUNCH BURST BUYER CABIN CABLE CAMEL CANAL CANDY CAPER CARGO CARRY CATCH CAUSE CHAIN CHAIR CHALK CHAMP CHARM CHART CHASE CHEAP CHEER CHESS CHEST CHIEF CHILD CHILL CHIPS CHOIR CHOSE CHUNK CIVIC CLAIM CLASS CLEAN CLEAR CLERK CLICK CLIMB CLOSE CLOTH CLOUD CLOWN COACH COAST COLOR COMET COMIC CORAL COUNT COURT COVER CRACK CRAFT CRANE CRASH CRAZY CREAM CREEK CRIME CRISP CROSS CROWD CROWN CRUSH CURVE CYCLE DAILY DAIRY DANCE DEBUT DECAY DELAY DEPTH DEVIL DIARY DIGIT DINER DIVER DOING DOUBT DOZEN DRAFT DRAIN DRAMA DRAWN DREAM DRESS DRIFT DRINK DRIVE DROWN DRUMS DRUNK DUSTY EAGER EARLY EARTH EASEL EATEN EERIE EIGHT ELBOW ELDER ELECT ELITE EMPTY ENEMY ENJOY ENTER ENTRY EQUAL ERROR ESSAY EVENT EVERY EXACT EXIST EXTRA FABLE FACED FACTS FAIRY FAITH FALSE FANCY FATAL FAVOR FEAST FENCE FEVER FIBER FIELD FIERY FIFTH FIGHT FILES FINAL FINCH FIRST FIXED FLAIR FLAKE FLAME FLASH FLEET FLESH FLOAT FLOOD FLOOR FLOUR FLUID FOCUS FORCE FORGE FORTH FOUND FRAME FRESH FRONT FROST FROZE FRUIT FULLY FUNNY GAMES GATES GAUGE GEESE GENIE GENRE GHOST GIANT GIVEN GLARE GLASS GLEAM GLIDE GLOBE GLORY GLOVE GOOSE GRACE GRADE GRAIN GRAND GRANT GRAPE GRAPH GRASS GRAVY GREAT GREEN GRIEF GRILL GRIND GRINS GROUP GROVE GUARD GUESS GUEST GUIDE GUILD GUILT HABIT HANDS HANDY HAPPY HARDY HARSH HASTE HATCH HATED HAVEN HAZEL HEARD HEART HEAVY HELLO HENCE HERBS HIKER HILLS HINGE HINTS HIRED HOBBY HOLLY HOMES HONEY HONOR HOOKS HOPES HORSE HOTEL HOUSE HOVER HUMAN HUMOR HURRY HURTS ICONS IDEAL IMAGE IMPLY INBOX INDEX INFER INNER INPUT ISSUE ITEMS IVORY JELLY JEWEL JOINT JOKER JOLLY JUDGE JUICE JUMPS KAYAK KEEPS KICKS KINDS KINGS KITES KNEEL KNIFE KNOCK KNOWN LABEL LABOR LACKS LADEN LAKES LARGE LASER LATER LAUGH LAYER LEADS LEAFY LEAKS LEAPS LEARN LEAST LEAVE LEDGE LEMON LEVEL LEVER LIGHT LILAC LIMIT LINEN LINKS LIONS LITER LIVED LIVER LOCAL LOGIC LOOSE LOVED LOVER LUCKY LUNAR LUNCH LYRIC MAGIC MAJOR MAKER MAKES MANGO MAPLE MARCH MATCH MAYBE MEALS MEANT MEDIA MERGE MERIT MERRY METAL METER MICRO MIDST MIGHT MILES MINDS MINER MINUS MIXED MODEL MOIST MOLAR MONEY MONTH MOODY MORAL MOTOR MOUNT MOUSE MOVER MOVIE MUDDY MURAL MUSIC NAKED NAMES NAVAL NEEDS NERVE NEVER NEWER NICHE NIGHT NOBLE NOISE NORTH NOTED NOTES NOVEL NURSE OCCUR OCEAN OFFER OFTEN OLIVE ONION OPERA ORBIT ORDER ORGAN OTHER OUGHT OUTER OWNER OZONE PACED PAGES PAINT PALER PANEL PANIC PAPER PARKS PARTS PARTY PATCH PAUSE PEACH PEARL PEDAL PENNY PERCH PHASE PHONE PIANO PIECE PILOT PITCH PIXEL PIZZA PLACE PLAIN PLANE PLANT PLATE PLAZA PLEAD PLEAS PLIED PLUCK PLUMB PLUME POEMS POETS POINT POLAR PONDS PORCH POSED POUND POWER PRESS PRICE PRIDE PRIME PRINT PRIOR PRIZE PROBE PROOF PROUD PROVE PULSE PUNCH PUPIL PURSE QUART QUEEN QUEST QUEUE QUICK QUIET QUITE QUOTA RACES RACKS RADIO RAINY RAISE RALLY RANCH RANGE RAPID RATIO REACH REACT READY REALM REBEL REFER RELAX RELAY RENTS REPLY RERUN RESET RIDER RIDGE RIGHT RINGS RIPEN RISEN RISES RISKY RIVAL RIVER ROADS ROAST ROBOT ROCKS ROLES ROMAN ROOMS ROOTS ROUGH ROUND ROYAL RUGBY RULER RURAL SADLY SAINT SALAD SALES SALON SALTY SANDY SATIN SAUCE SAVED SCALE SCARY SCENE SCENT SCOOP SCOPE SCORE SCOUT SCRAP SCREW SEATS SEEDS SEEMS SENSE SERVE SETUP SEVEN SHADE SHAKE SHAPE SHARE SHARP SHEEP SHEET SHELL SHIFT SHINE SHIRT SHOCK SHOES SHOOT SHORE SHORT SHOWN SIGHT SIGNS SILLY SINCE SIREN SITES SIXTH SIZED SIZES SKATE SKIES SKILL SLATE SLEEP SLICE SLIDE SLOPE SMALL SMART SMELL SMILE SMOKE SNACK SNAKE SNEAK SNOOP SOCKS SOLAR SOLID SOLVE SONGS SORRY SOUND SOUTH SPACE SPARE SPARK SPEAK SPEED SPELL SPEND SPICE SPICY SPIKE SPILL SPINE SPLIT SPOIL SPOKE SPOON SPORT SPRAY SQUAD SQUAT STACK STAGE STAIR STAKE STAND STARK STARS START STATE STEAK STEAL STEAM STEEL STEEP STICK STIFF STILL STOCK STOLE STOMP STONE STOOD STORE STORM STORY STRAP STRAW STRIP STUCK STUFF STYLE SUGAR SUNNY SUPER SURGE SWAMP SWARM SWEAR SWEET SWEPT SWIFT SWING SWIRL SWORD TABLE TAKEN TALKS TANGO TASTE TAXES TEACH TEAMS TEARS TEMPO TENDS TENSE THANK THEME THICK THIEF THING THINK THORN THOSE THREE THROW THUMB TIDAL TIGER TIGHT TILES TIMER TIMES TIRED TITLE TOAST TODAY TOKEN TOOLS TOOTH TOPIC TOTAL TOUCH TOUGH TOWER TOWNS TRACE TRACK TRADE TRAIL TRAIN TRIAL TRIBE TRICK TRIED TRIPS TRUCK TRULY TRUNK TRUST TULIP TUNED TWICE TWINS TWIST UNCLE UNDER UNFIT UNION UNITE UNITY UNTIL UPPER UPSET URBAN USAGE USUAL VALID VALUE VALVE VAPOR VAULT VENOM VENUE VERGE VERSE VESTS VIDEO VIEWS VIGOR VINYL VIRUS VITAL VIVID VOICE VOTER VOWEL WAGES WAIST WAITS WALKS WALLS WANTS WASTE WATCH WATER WAVES WEARY WEIGH WEIRD WHEAT WHEEL WHERE WHILE WHIRL WHITE WHOLE WHOSE WIDER WIDTH WIELD WINDS WINES WINGS WIPER WIRED WISER WITCH WOMAN WOMEN WOODS WORLD WORRY WORSE WORTH WOUND WRAPS WRIST WRITE WRONG YACHT YARDS YEARS YEAST YIELD YOUNG YOUTH ZEBRA ZESTY ZONAL ZONES',' ')) from unnest(string_to_array('AALII ABACA ABACK ABAFT ABAMP ABASE ABASH ABATE ABBES ABBEY ABBOT ABEAM ABELE ABETS ABHOR ABIDE ABIES ABLER ABMHO ABODE ABOHM ABORT ABOUT ABOVE ABUSE ABUTS ABUZZ ABYSM ABYSS ACARI ACCEL ACERB ACHED ACHES ACHOO ACIDS ACING ACINI ACMES ACNED ACORN ACRED ACRES ACRID ACTED ACTIN ACTOR ACUTE ADAGE ADAPT ADDAX ADDED ADDER ADDLE ADEPT ADIEU ADIOS ADITS ADMAN ADMEN ADMIN ADMIT ADMIX ADOBE ADOPT ADORE ADORN ADOWN ADULT ADUST ADZES AECIA AEDES AEGIS AERIE AERON AFFIX AFIRE AFOOT AFORE AFOUL AFRIT AFTER AGAIN AGAMA AGAPE AGATE AGAVE AGENT AGGER AGGIE AGGRO AGILE AGING AGIOS AGIST AGITA AGLET AGLEY AGLOW AGONE AGONY AGORA AGREE AGRIC AGRON AHEAD AIDED AIDER AIDES AILED AIMED AIOLI AIRED AIRTS AISLE AITCH AKEES AKENE ALACK ALARM ALARY ALATE ALBUM ALDER ALDOL ALEPH ALERT ALGAE ALGAL ALGID ALGIN ALGOR ALIAS ALIBI ALIEN ALIGN ALIKE ALIVE ALKYD ALKYL ALLAY ALLEE ALLEY ALLOT ALLOW ALLOY ALLYL ALOES ALOFT ALOHA ALOIN ALONE ALONG ALOOF ALOUD ALPHA ALTAR ALTER ALTOS ALULA ALUMS AMAHS AMAIN AMASS AMAZE AMBER AMBIT AMBLE AMBOS AMBRY AMEND AMENT AMICE AMIDE AMIGO AMINE AMINO AMISS AMITY AMNIO AMONG AMOUR AMPLE AMPLY AMUSE ANCON ANEAR ANELE ANENT ANGEL ANGER ANGLE ANGRY ANGST ANILE ANILS ANIMA ANIME ANION ANISE ANKHS ANKLE ANKUS ANNAL ANNAS ANNEX ANNOY ANNUL ANOAS ANODE ANOLE ANONS ANTED ANTES ANTIC ANTIQ ANTIS ANTRE ANTSY ANVIL AORTA APACE APART APEAK APERY APHID APHIS APIAN APING APISH APNEA APORT APPEL APPLE APPLY APRON APSES APSIS APTER APTLY AQUAS ARAKS ARBOR ARCED ARCHT ARDEB ARDOR AREAL AREAS ARECA ARENA ARETE ARGAL ARGIL ARGOL ARGON ARGOT ARGUE ARIAS ARIEL ARILS ARISE ARMED ARMET ARMOR AROID AROMA AROSE ARRAS ARRAY ARRIS ARROW ARSED ARSIS ARSON ARTEL ARTSY ARUMS ASCOT ASCUS ASDIC ASHED ASHEN ASHES ASIDE ASKED ASKER ASKEW ASPEN ASPER ASPIC ASSAI ASSAY ASSES ASSET ASSOC ASTER ASTIR ATILT ATLAS ATMAN ATOLL ATOMS ATOMY ATONE ATONY ATRIA ATRIP ATTAR ATTIC AUDIO AUDIT AUGER AUGHT AUGUR AULIC AULOS AUNTS AURAL AURAR AURAS AURIC AURUM AUTOS AUXIN AVAIL AVAST AVENS AVERS AVERT AVIAN AVOID AVOIR AVOWS AWAIT AWAKE AWARD AWARE AWASH AWFUL AWING AWNED AWOKE AXIAL AXILS AXING AXIOM AXLES AXONS AYAHS AYINS AZIDE AZINE AZOIC AZOLE AZOTE AZURE BAAED BABAS BABEL BABES BABUL BACCY BACKS BACON BADGE BADLY BAGEL BAGGY BAHTS BAILS BAIRN BAITS BAIZA BAIZE BAKED BAKER BAKES BALAS BALDS BALDY BALED BALER BALES BALKS BALKY BALLS BALLY BALMS BALMY BALSA BANAL BANDS BANDY BANES BANGS BANJO BANKS BANNS BARBS BARDE BARDS BARED BARER BARES BARFS BARGE BARIC BARIT BARKS BARMS BARMY BARNS BARON BARRE BARYE BASAL BASED BASER BASES BASIC BASIL BASIN BASIS BASKS BASSO BASTE BATCH BATED BATES BATHE BATHS BATIK BATON BATTY BAUDS BAWDS BAWDY BAWLS BAYED BAYOU BAZAR BEACH BEADS BEADY BEAKS BEAMS BEAMY BEANO BEANS BEARD BEARS BEAST BEATS BEAUS BEAUT BEBOP BECKS BEDEL BEDEW BEDIM BEECH BEEFS BEEFY BEEPS BEERS BEERY BEETS BEFIT BEFOG BEGAN BEGAT BEGET BEGIN BEGOT BEGUM BEGUN BEIGE BEING BELAY BELCH BELGA BELIE BELLE BELLS BELLY BELOW BELTS BEMAS BENCH BENDS BENDY BENNE BENNY BENTS BERET BERGS BERKS BERMS BERRY BERTH BERYL BESET BESOM BESOT BESTS BETAS BETEL BETHS BETTA BEVEL BEVVY BEZEL BHAJI BHANG BIALY BIBLE BICEP BIDDY BIDES BIDET BIELD BIERS BIFFS BIFID BIGHT BIGOT BIJOU BIKED BIKER BIKES BILBO BILGE BILKS BILLS BILLY BIMAH BIMBO BINAL BINDS BINES BINGE BINGO BIOME BIOTA BIPED BIPOD BIRCH BIRDS BIRLS BIRRS BIRTH BISES BISON BITCH BITER BITES BITTS BITTY BLABS BLACK BLADE BLAGS BLAHS BLAIN BLAME BLAND BLANK BLARE BLASE BLAST BLATE BLATS BLAZE BLEAK BLEAR BLEAT BLEBS BLEED BLEEP BLEND BLESS BLIMP BLIND BLING BLINI BLINK BLIPS BLISS BLITZ BLOAT BLOBS BLOCK BLOCS BLOGS BLOKE BLOND BLOOD BLOOM BLOOP BLOTS BLOWN BLOWS BLOWY BLUED BLUER BLUES BLUET BLUEY BLUFF BLUNT BLURB BLURS BLURT BLUSH BOARD BOARS BOART BOAST BOATS BOBBY BODED BODES BODGE BOFFO BOGEY BOGGY BOGIE BOGLE BOGON BOGUS BOILS BOINK BOLAS BOLES BOLLS BOLOS BOLTS BOLUS BOMBE BOMBS BONCE BONDS BONED BONER BONES BONGO BONGS BONKS BONNE BONNY BONUS BONZE BOOBS BOOBY BOOED BOOKS BOOMS BOONG BOONS BOORS BOOST BOOTH BOOTS BOOTY BOOZE BOOZY BORAK BORAX BORED BORER BORES BORIC BORNE BORON BOSKY BOSOM BOSON BOSSY BOTCH BOTEL BOTHY BOUGH BOULE BOUND BOUSE BOUTS BOVID BOWED BOWEL BOWER BOWLS BOWSE BOXED BOXEN BOXER BOXES BOYAR BOYLA BOZOS BRACE BRACH BRACT BRADS BRAES BRAGS BRAID BRAIL BRAIN BRAKE BRAND BRANT BRASH BRASS BRATS BRAVE BRAVO BRAWL BRAWN BRAXY BRAYS BRAZE BREAD BREAK BREAM BREDE BREED BRENT BREVE BREWS BRIBE BRICK BRIDE BRIEF BRIER BRIGS BRILL BRIMS BRINE BRING BRINK BRINY BRISK BRITS BROAD BROCH BROCK BROIL BROKE BRONC BROOD BROOK BROOM BROSE BROTH BROWN BROWS BRUIN BRUIT BRUME BRUNT BRUSH BRUTE BUBAL BUBBA BUCKO BUCKS BUDDY BUDGE BUENO BUFFO BUFFS BUGGY BUGLE BUHLS BUILD BUILT BULBS BULGE BULGY BULKS BULKY BULLA BULLS BULLY BUMPH BUMPS BUMPY BUNCH BUNCO BUNGS BUNKS BUNNY BUNTS BUOYS BURAN BURBS BURET BURGH BURGS BURIN BURKA BURKE BURLS BURLY BURNS BURNT BURPS BURRO BURRS BURRY BURSA BURSE BURST BUSBY BUSED BUSES BUSHY BUSKS BUSTS BUSTY BUTCH BUTEO BUTTE BUTTS BUTTY BUTUT BUTYL BUXOM BUYER BWANA BYLAW BYRES BYTES BYWAY CABAL CABBY CABER CABIN CABLE CABOB CACAO CACHE CACTI CADET CADGE CADRE CAFES CAFFS CAGED CAGER CAGES CAGEY CAIRD CAIRN CAKED CAKES CALKS CALLA CALLS CALMS CALVE CALYX CAMEL CAMEO CAMPO CAMPS CAMPY CANAL CANDY CANED CANER CANES CANNA CANNY CANOE CANON CANSO CANST CANTO CANTS CANTY CAPED CAPER CAPES CAPON CAPOS CAPUT CARAT CARBS CARDS CARED CARER CARES CARET CARGO CARKS CARNY CAROB CAROL CAROM CARPI CARPS CARRY CARSE CARTE CARTS CARVE CASED CASES CASKS CASTE CASTS CATCH CATER CATTY CAUDA CAULK CAULS CAUSE CAVED CAVER CAVES CAVIE CAVIL CAWED CEASE CECAL CECUM CEDAR CEDED CEDER CEDES CEDIS CEIBA CELEB CELLA CELLO CELLS CELOM CENSE CENTO CENTS CEORL CERED CERES CERIA CERIC CEROS CERTS CESAR CESTA CHADS CHAFE CHAFF CHAIN CHAIR CHALK CHAMP CHANT CHAOS CHAPE CHAPS CHARD CHARE CHARM CHARR CHARS CHART CHARY CHASE CHASM CHATS CHAWS CHEAP CHEAT CHECK CHEEK CHEEP CHEER CHEFS CHELA CHEMO CHERT CHESS CHEST CHEVY CHEWS CHEWY CHIAO CHICK CHICO CHIDE CHIEF CHILD CHILI CHILL CHIMB CHIME CHIMP CHINA CHINE CHING CHINK CHINO CHINS CHIPS CHIRK CHIRM CHIRP CHIRR CHITS CHIVE CHIVY CHOCK CHOCS CHOIR CHOKE CHOLI CHOMP CHOOK CHOPS CHORD CHORE CHOSE CHOWS CHRON CHUBS CHUCK CHUFA CHUFF CHUGS CHUMP CHUMS CHUNK CHURL CHURN CHURR CHUTE CHYLE CHYME CIAOS CIDER CIGAR CILIA CIMEX CINCH CIRCA CIRRI CISCO CITED CITES CIVET CIVIC CIVIL CLACK CLADE CLAIM CLAMP CLAMS CLANG CLANK CLANS CLAPS CLARO CLARY CLASH CLASP CLASS CLAVE CLAVI CLAWS CLAYS CLEAN CLEAR CLEAT CLEEK CLEFS CLEFT CLEPE CLERK CLEWS CLICK CLIFF CLIMB CLIME CLINE CLING CLINK CLIPS CLITS CLOAK CLOCK CLODS CLOGS CLOMB CLOMP CLONE CLONK CLOPS CLOSE CLOTH CLOTS CLOUD CLOUT CLOVE CLOWN CLOYS CLUBS CLUCK CLUED CLUES CLUMP CLUNG CLUNK CLVII CLXII CLXIV CLXIX CLXVI COACH COACT COALS COALY COAST COATI COATS COBIA COBLE COBRA COCCI COCKS COCKY COCOA COCOS CODAS CODED CODER CODES CODEX CODON COEDS COGON COHOS COIFS COIGN COILS COINS COIRS COKED COKES COLAS COLDS COLES COLEY COLIC COLLY COLON COLOR COLTS COLZA COMAS COMBE COMBO COMBS COMDG COMER COMES COMET COMFY COMIC COMMA COMPO COMPS CONCH CONDO CONED CONES CONGA CONIC CONKS CONNS CONTD CONTE CONTO COOED COOEE COOKS COOLS COOMB COONS COOPS COOTS COPAL COPAY COPED COPER COPES COPRA COPSE CORAL CORDS CORED CORER CORES CORGI CORIA CORKS CORKY CORMS CORNS CORNU CORNY CORPS CORSE COSEC COSET COSTA COSTE COSTS COTES COTTA COUCH COUGH COULD COUNT COUPE COUPS COURT COUTH COVEN COVER COVES COVET COVEY COVIN COWED COWER COWLS COXAE COXED COXES COYER COYLY COYPU COZEN CRAAL CRABS CRACK CRAFT CRAGS CRAKE CRAMP CRAMS CRANE CRANK CRAPE CRAPS CRAPY CRASH CRASS CRATE CRAVE CRAWL CRAWS CRAYS CRAZE CRAZY CREAK CREAM CREDO CREED CREEK CREEL CREEP CREME CREPE CREPT CRESS CREST CREWS CRIBS CRICK CRIED CRIER CRIES CRIME CRIMP CRINE CRISP CROAK CROCK CROFT CRONE CRONK CRONY CROOK CROON CROPS CRORE CROSS CROUP CROWD CROWN CROWS CROZE CRUCK CRUDE CRUEL CRUET CRUFT CRUMB CRUMP CRUSE CRUSH CRUST CRWTH CRYPT CRYST CUBBY CUBEB CUBED CUBER CUBES CUBIC CUBIT CUDDY CUFFS CUING CUKES CULCH CULET CULEX CULLS CULLY CULMS CULPA CULTS CUMIN CUNTS CUPEL CUPID CUPPA CURBS CURCH CURDS CURDY CURED CURER CURES CURET CURIA CURIE CURIO CURLS CURLY CURRY CURSE CURVE CURVY CUSEC CUSHY CUSKS CUSPS CUTCH CUTER CUTEY CUTIE CUTIN CUTIS CUTTY CUTUP CYCAD CYCLE CYLIX CYMAR CYMAS CYMES CYNIC CYSTS CYTON CZARS DACES DACHA DADAS DADDY DAFFY DAGOS DAHLS DAILY DAIRY DAISY DALES DALLY DAMAN DAMAR DAMES DAMNS DAMPS DANCE DANDY DANGS DANIO DARED DARER DARES DARIC DARKY DARNS DARTS DATED DATER DATES DATUM DAUBE DAUBS DAUNT DAVIT DAWNS DAZED DAZES DDING DEALS DEALT DEANS DEARS DEARY DEATH DEBAG DEBIT DEBTS DEBUS DEBUT DECAF DECAL DECAY DECKS DECOR DECOY DEDAL DEEDS DEEMS DEEPS DEFER DEIFY DEIGN DEIST DEITY DEKKO DELAY DELFT DELIS DELLS DELTA DELVE DEMIT DEMON DEMOS DEMUR DENAR DENIM DENOM DENSE DENTS DEPTH DERBY DERIV DERMA DERRY DESKS DETER DETOX DEUCE DEVIL DEWAN DHOBI DHOLE DHOTI DHOWS DIALS DIARY DIAZO DICED DICER DICES DICEY DICKS DICOT DICTA DIDST DIETS DIFFS DIGHT DIGIT DIKED DIKES DILDO DILLS DILLY DIMER DIMES DIMLY DINAR DINED DINER DINES DINGE DINGO DINGS DINGY DINKY DINTS DIODE DIPPY DIPSO DIRER DIRGE DIRKS DIRTY DISCO DISCS DISHY DISKS DITCH DITSY DITTO DITTY DIVAN DIVAS DIVED DIVER DIVES DIVOT DIVVY DIWAN DIXIE DIZEN DIZZY DOBBY DOBLA DOBRA DOBRO DOCKS DODGE DODGY DODOS DOERS DOFFS DOGES DOGGO DOGGY DOGIE DOGMA DOILY DOING DOLCE DOLED DOLES DOLLS DOLLY DOLOR DOLTS DOMED DOMES DONAS DONEE DONGA DONGS DONNA DONNE DONOR DOOMS DOORS DOOZY DOPED DOPER DOPES DOPEY DORKS DORKY DORMS DORTY DOSAS DOSED DOSES DOTED DOTER DOTES DOTTY DOUBT DOUCE DOUGH DOUMA DOUSE DOVES DOWDY DOWEL DOWER DOWIE DOWNS DOWNY DOWRY DOWSE DOYEN DOZED DOZEN DOZER DOZES DRABS DRAFF DRAFT DRAGS DRAIN DRAKE DRAMA DRAMS DRANK DRAPE DRAWL DRAWN DRAWS DRAYS DREAD DREAM DREAR DREGS DRESS DRIED DRIER DRIES DRIFT DRILL DRINK DRIPS DRIVE DROID DROIT DROLL DRONE DROOL DROOP DROPS DROSS DROVE DROWN DRUBS DRUGS DRUID DRUMS DRUNK DRUPE DRUSE DRYAD DRYER DRYLY DUADS DUALS DUCAL DUCAT DUCHY DUCKS DUCKY DUCTS DUDED DUDES DUELS DUETS DUFFS DUKES DULIA DULLS DULLY DULSE DUMBO DUMMY DUMPS DUMPY DUNCE DUNES DUNGS DUNKS DUNNO DUOMO DUPED DUPER DUPES DUPLE DUPPY DURRA DURST DURUM DUSKY DUSTS DUSTY DUTCH DUVET DWARF DWEEB DWELL DWELT DYADS DYERS DYING DYKES DYNES EAGER EAGLE EAGRE EARED EARLS EARLY EARNS EARTH EASED EASEL EASES EATEN EATER EAVES EBBED EBONY ECHOS ECLAT EDEMA EDGED EDGER EDGES EDICT EDIFY EDITS EDUCE EDUCT EERIE EFFED EGADS EGEST EGGED EGGER EGRET EIDER EIDOS EIGHT EIKON EJECT EKING ELAND ELATE ELBOW ELDER ELECT ELEGY ELEMI ELFIN ELIDE ELITE ELOPE ELUDE ELUTE ELVER ELVES EMAIL EMBAY EMBED EMBER EMBOW EMBUS EMCEE EMEND EMERY EMIRS EMITS EMMER EMMET EMOJI EMOTE EMPTY ENACT ENATE ENDED ENDOW ENDUE ENEMA ENEMY ENGIN ENJOY ENNUI ENSUE ENTER ENTRY ENVOI ENVOY EOSIN EPACT EPEES EPHAH EPHOD EPHOR EPICS EPOCH EPODE EPOXY EQUAL EQUIP EQUIV ERASE ERECT ERGOT ERNES ERODE EROSE ERRED ERROR ERUCT ERUGO ERUPT ESKER ESSAY ESTER ESTOP ETHER ETHIC ETHOS ETHYL ETNAS ETUDE ETUIS EUROS EVADE EVENS EVENT EVERT EVERY EVICT EVILS EVITE EVOKE EWERS EXACT EXALT EXAMS EXCEL EXEAT EXECS EXERT EXILE EXINE EXIST EXITS EXONS EXPAT EXPEL EXPOS EXTOL EXTRA EXUDE EXULT EXURB EYRAS EYRIR FABLE FACED FACER FACES FACET FACTS FADDY FADED FADER FADES FADGE FAENA FAFFS FAGOT FAILS FAINT FAIRS FAIRY FAITH FAKED FAKER FAKES FAKIR FALLS FALSE FAMED FANCY FANGO FANGS FANNY FANON FAQIR FARAD FARCE FARCI FARCY FARED FARER FARES FARMS FARTS FASTS FATAL FATED FATES FATLY FATSO FATTY FATWA FAUGH FAULT FAUNA FAUNS FAUVE FAVES FAVOR FAVUS FAWNS FAXED FAXES FAYER FAZED FAZES FEARS FEAST FEATS FECAL FECES FECIT FEEDS FEELS FEEZE FEIGN FEINT FELID FELLA FELLS FELLY FELON FELTS FEMME FEMUR FENCE FENDS FENNY FEOFF FERAL FERIA FERMI FERNS FERNY FERRY FESTS FETAL FETCH FETED FETES FETID FETOR FETUS FEUAR FEUDS FEVER FEWER FEYLY FIATS FIBER FICHE FICHU FICUS FIDGE FIEFS FIELD FIEND FIERY FIFER FIFES FIFTH FIFTY FIGHT FILAR FILCH FILED FILER FILES FILET FILLS FILLY FILMS FILMY FILTH FILUM FINAL FINCH FINDS FINED FINER FINES FINIS FINKS FINNY FIRED FIRER FIRES FIRMS FIRRY FIRST FIRTH FISCS FISHY FISTS FITCH FITLY FIVER FIVES FIXED FIXER FIXES FIZZY FJELD FJORD FLACK FLAGS FLAIL FLAIR FLAKE FLAKY FLAME FLANK FLANS FLAPS FLARE FLASH FLASK FLATS FLAWS FLAWY FLAYS FLEAM FLEAS FLECK FLEER FLEES FLEET FLESH FLEWS FLICK FLIED FLIER FLIES FLING FLINT FLIPS FLIRT FLITE FLITS FLOAT FLOCK FLOCS FLOES FLOGS FLONG FLOOD FLOOR FLOPS FLORA FLORY FLOSS FLOUR FLOUT FLOWN FLOWS FLUBS FLUES FLUFF FLUID FLUKE FLUKY FLUME FLUMP FLUNG FLUNK FLUOR FLUSH FLUTE FLUTY FLYBY FLYTE FOALS FOAMS FOAMY FOCAL FOCUS FOEHN FOGGY FOILS FOIST FOLDS FOLIA FOLIC FOLIE FOLIO FOLKS FOLLY FONTS FOODS FOOLS FOOTS FOOTY FORAY FORBY FORCE FORDO FORDS FORES FORGE FORGO FORKS FORME FORMS FORTE FORTH FORTS FORTY FORUM FOSSA FOSSE FOULS FOUND FOUNT FOURS FOVEA FOWLS FOXED FOXES FOYER FRACK FRAGS FRAIL FRAME FRANC FRANK FRAPS FRATS FRAUD FRAYS FREAK FREED FREER FREES FREMD FRENA FRESH FRETS FRIAR FRIED FRIES FRIGS FRILL FRISK FRITH FRITZ FRIZE FRIZZ FROCK FROGS FROND FRONS FRONT FRORE FROSH FROST FROTH FROWN FROZE FRUIT FRUMP FRYER FUBSY FUCKS FUCUS FUDGE FUELS FUGAL FUGGY FUGUE FULLS FULLY FUMED FUMES FUNDS FUNGI FUNGO FUNKS FUNKY FUNNY FURAN FURLS FUROR FURRY FURZE FURZY FUSED FUSEE FUSES FUSIL FUSSY FUSTY FUTON FUZZY GABBY GABLE GADID GAFFE GAFFS GAILY GAINS GAITS GALAH GALAS GALEA GALES GALLS GALOP GAMBA GAMED GAMER GAMES GAMIC GAMIN GAMMA GAMMY GAMPS GAMUT GANEF GANGS GANJA GANOF GAPED GAPES GAPPY GARBS GASES GASPS GASSY GATED GATER GATES GATOR GAUDS GAUDY GAUGE GAUNT GAURS GAUSS GAUZE GAUZY GAVEL GAWKS GAWKY GAWPS GAYER GAZED GAZER GAZES GEANS GEARS GECKO GEEKS GEEKY GEESE GEEST GELDS GELID GEMMA GEMMY GEMOT GENES GENET GENIC GENIE GENII GENIP GENIT GENOA GENRE GENRO GENTS GENUS GEODE GEOID GERAH GERMS GERMY GESSO GETUP GHATS GHAZI GHEES GHOST GHOUL GHYLL GIANT GIBED GIBER GIBES GIDDY GIFTS GIGOT GIGUE GILDS GILLS GILTS GIMEL GIMME GIMPS GIMPY GINNY GIPON GIRDS GIRLS GIRLY GIROS GIRTH GIRTS GITES GIVEN GIVER GIVES GIZMO GLACE GLADE GLADS GLAIR GLAND GLANS GLARE GLARY GLASS GLAZE GLEAM GLEAN GLEBE GLEDE GLEET GLENS GLIAS GLIDE GLINT GLITZ GLOAM GLOAT GLOBE GLOBS GLOMS GLOOM GLORY GLOSS GLOVE GLOWS GLOZE GLUED GLUES GLUEY GLUME GLUON GLUTS GLYPH GNARL GNASH GNATS GNAWS GNOME GOADS GOALS GOATS GODLY GOERS GOFER GOING GOLDS GOLEM GOLFS GOLLY GONAD GONER GONGS GONIF GONKS GONNA GONZO GOODS GOODY GOOEY GOOFS GOOFY GOOKS GOONS GOOSE GOOSY GOPAK GORAL GORED GORES GORGE GORPS GORSE GOTHS GOTTA GOUGE GOURD GOUTY GOWAN GOWNS GOYIM GRABS GRACE GRADE GRADS GRAFT GRAIL GRAIN GRAMS GRAND GRANS GRANT GRAPE GRAPH GRASP GRASS GRATE GRAVE GRAVY GRAYS GRAZE GREAT GREBE GREED GREEN GREET GREPS GRIDE GRIDS GRIEF GRIFT GRILL GRIME GRIMY GRIND GRINS GRIPE GRIPS GRIST GRITH GRITS GROAN GROAT GROIN GROKS GROOM GROPE GROSS GROSZ GROTS GROUP GROUT GROVE GROWL GROWN GROWS GRUBS GRUEL GRUES GRUFF GRUME GRUMP GRUNT GUACO GUANO GUANS GUARD GUARS GUAVA GUCKS GUESS GUEST GUIDE GUILD GUILE GUILT GUISE GULAG GULAS GULCH GULES GULFS GULLS GULLY GULPS GUMBO GUMMA GUMMY GUNGE GUNGY GUNKY GUNNY GUPPY GURGE GURUS GUSHY GUSSY GUSTO GUSTS GUSTY GUTSY GUTTA GUTTY GUYED GUYOT GYPSY GYRAL GYRES GYRON GYROS GYRUS GYVED GYVES HABIT HACEK HACKS HADES HADST HAFIZ HAFTS HAIKU HAILS HAIRS HAIRY HAJES HAJJI HAKES HAKIM HALAL HALED HALER HALES HALLS HALMS HALON HALOS HALTS HALVE HAMAL HAMES HAMMY HAMZA HANCE HANDS HANDY HANGS HANKS HAOLE HAPLY HAPPY HARDS HARDY HARED HAREM HARES HARKS HARMS HARPS HARPY HARRY HARSH HARTS HASPS HASTE HASTY HATCH HATED HATER HATES HAUGH HAULM HAULS HAUNT HAVEN HAVER HAVES HAVOC HAWED HAWKS HAWSE HAYED HAZAN HAZED HAZEL HAZER HAZES HDQRS HEADS HEADY HEALS HEAPS HEARD HEARS HEART HEATH HEATS HEAVE HEAVY HEDER HEDGE HEEDS HEELS HEFTS HEFTY HEIRS HEIST HELIX HELLO HELLS HELMS HELOT HELPS HELVE HEMAL HEMIC HEMIN HENCE HENGE HENNA HENRY HERBS HERBY HERDS HERES HERON HERTZ HETHS HEWED HEWER HEXAD HEXED HEXER HEXES HEXYL HICKS HIDED HIDER HIDES HIGHS HIGHT HIJAB HIKED HIKER HIKES HILLS HILLY HILTS HILUM HINDS HINGE HINGS HINNY HINTS HIPPO HIPPY HIRED HIRER HIRES HITCH HIVED HIVES HOARD HOARS HOARY HOBBY HOBOS HOCKS HOCUS HOERS HOGAN HOICK HOIST HOKED HOKES HOKEY HOKKU HOKUM HOLDS HOLED HOLES HOLEY HOLLY HOMED HOMER HOMES HOMEY HOMOS HONED HONER HONES HONEY HONKS HONKY HONOR HOOCH HOODS HOOEY HOOFS HOOKS HOOKY HOOPS HOOTS HOPED HOPES HORAH HORAL HORAS HORDE HORME HORNS HORNY HOROL HORSE HORST HOSED HOSES HOSTA HOSTS HOTEL HOTLY HOUGH HOUND HOURI HOURS HOUSE HOVEL HOVER HOWDY HOWLS HUBBY HUFFS HUFFY HUGER HULAS HULKS HULKY HULLS HUMAN HUMIC HUMID HUMOR HUMPH HUMPS HUMPY HUMUS HUNCH HUNKS HUNKY HUNTS HURDS HURLS HURRY HURST HURTS HUSKS HUSKY HUSSY HUTCH HYDRA HYDRO HYENA HYING HYMEN HYMNS HYOID HYPED HYPER HYPES HYPHA HYPOS HYRAX HYSON IAMBI IAMBS ICHOR ICILY ICING ICONS ICTUS IDEAL IDEAS IDIOM IDIOT IDLED IDLER IDLES IDLIS IDOLS IDYLL IGLOO IHRAM ILEAC ILEAL ILEUM ILEUS ILIAC ILIUM ILLUS IMAGE IMAGO IMAMS IMBUE IMIDE IMINE IMMIX IMPEL IMPER IMPLY INANE INBOX INCED INCUR INCUS INDEF INDEX INDIC INDIE INDUC INEPT INERT INFER INFIN INFRA INGLE INGOT INION INKED INKLE INNER INNIT INPUT INSTR INTEL INTER INTIS INTRO INURE INURN IOCTL IODIC IONIC IOTAS IRADE IRATE IRKED IRONS IRONY IRREG ISLES ISLET ISSEI ISSUE ISTLE ITCHY ITEMS IVIES IVORY IXTLE IZARD JABOT JACAL JACKS JADED JADES JAGGY JAILS JAKES JALAP JAMBS JAMMY JAPAN JAPED JAPER JAPES JATOS JAUNT JAWED JAZZY JEANS JEBEL JEEPS JEERS JELLO JELLS JELLY JEMMY JENNY JERID JERKS JERKY JERRY JESTS JETTY JEWEL JIBED JIBES JIFFS JIFFY JIHAD JILTS JIMMY JINGO JINKS JINNI JIVED JIVER JIVES JIVEY JOCKO JOCKS JOEYS JOHNS JOINS JOINT JOIST JOKED JOKER JOKES JOKEY JOLLY JOLTS JOLTY JORUM JOULE JOUST JOWLS JOWLY JOYED JUDGE JUGAL JUGUM JUICE JUICY JUJUS JULEP JUMBO JUMPS JUMPY JUNCO JUNKS JUNTA JUPON JURAL JURAT JUREL JUROR JUTTY KAFIR KAIAK KAILS KAKIS KALIF KALIS KALPA KANJI KANZU KAONS KAPHS KAPOK KAPPA KAPUT KARAT KARMA KARST KARTS KASHA KAURI KAVAS KAYAK KAYOS KAZOO KEBAB KEDGE KEELS KEENS KEEPS KELLY KENAF KENDO KENTE KEPIS KERNE KETCH KEVEL KEYED KHAKI KHANS KHEDA KHOUM KIANG KIBES KICKS KICKY KIDDO KIKES KILLS KILNS KILOS KILTS KINAS KINDA KINDS KINES KINGS KININ KINKS KINKY KINOS KIOSK KITED KITES KITTY KIWIS KLONG KLOOF KLUGE KLUTZ KNACK KNAPS KNAVE KNEAD KNEED KNEEL KNEES KNELL KNELT KNIFE KNISH KNITS KNOBS KNOCK KNOLL KNOTS KNOUT KNOWN KNOWS KNURL KOALA KOANS KOBOS KOHLS KOINE KOLAS KOOKS KOOKY KOPJE KORMA KOSES KOTOS KRAAL KRAFT KRAIT KRAUT KRILL KRONA KRONE KROON KUDOS KUDUS KUDZU KUKRI KULAK KURUS KVASS KYATS KYLES KYLIX LABEL LABIA LABOR LACED LACER LACES LACKS LADED LADEN LADES LADLE LAGAN LAGER LAIRD LAIRS LAITY LAKER LAKES LAKHS LAMAS LAMBS LAMED LAMER LAMES LAMIA LAMPS LANAI LANCE LANDS LANES LANKY LAPEL LAPIN LAPSE LARCH LARDS LARDY LARES LARGE LARGO LARKS LARUM LARVA LASED LASER LASES LASSI LASSO LASTS LATCH LATED LATER LATEX LATHE LATHI LATHS LATHY LATKE LATTE LAUDS LAUGH LAVAS LAVED LAVER LAVES LAWNS LAXER LAXLY LAYER LAYUP LAZAR LAZED LAZES LEACH LEADS LEAFS LEAFY LEAKS LEAKY LEANS LEAPS LEAPT LEARN LEASE LEASH LEAST LEAVE LEDGE LEECH LEEKS LEERS LEERY LEFTS LEFTY LEGAL LEGES LEGGY LEGIT LEMAN LEMMA LEMME LEMON LEMUR LENDS LENIS LENTO LEONE LEPER LEPTA LETHE LETUP LEVEE LEVEL LEVER LEVIN LEWIS LEXER LEXIS LIANA LIARD LIARS LIBEL LIBER LIBRA LICIT LICKS LIDOS LIEGE LIENS LIFER LIFTS LIGAN LIGER LIGHT LIKED LIKEN LIKER LIKES LILAC LILOS LILTS LIMBO LIMBS LIMED LIMEN LIMES LIMEY LIMIT LIMNS LIMOS LIMPS LINDY LINED LINEN LINER LINES LINGO LINGS LININ LINKS LINTS LINTY LIONS LIPID LIPPY LISLE LISPS LISTS LITAS LITER LITHE LITHO LIVED LIVEN LIVER LIVES LIVID LIVRE LLAMA LLANO LOACH LOADS LOAFS LOAMS LOAMY LOANS LOATH LOBAR LOBBY LOBED LOBES LOCAL LOCKS LOCOS LOCUM LOCUS LODEN LODES LODGE LOESS LOFTS LOFTY LOGAN LOGES LOGGY LOGIA LOGIC LOGIN LOGON LOGOS LOINS LOLLS LOLLY LONER LONGE LONGS LOOBY LOOKS LOOMS LOONS LOONY LOOPS LOOPY LOOSE LOOTS LOPED LOPER LOPES LOPPY LORAN LORDS LORIS LORRY LOSEL LOSER LOSES LOTAS LOTIC LOTTO LOTUS LOUGH LOUIS LOUPE LOURS LOUSE LOUSY LOUTS LOVED LOVER LOVES LOVEY LOWED LOWER LOWLY LOYAL LUAUS LUBED LUBES LUBRA LUCID LUCKS LUCKY LUCRE LUDIC LUFFA LUFFS LUGED LUGES LULLS LULUS LUMEN LUMPS LUMPY LUNAR LUNCH LUNGE LUNGI LUNGS LUPUS LURCH LURED LURES LUREX LURGY LURID LURKS LUSHY LUSTS LUSTY LUTES LUXES LWEIS LXVII LYING LYMPH LYNCH LYRES LYRIC LYSES LYSIN LYSIS LYSSA LYTIC LYTTA MACAW MACED MACES MACHO MACLE MACRO MADAM MADLY MAFIA MAGES MAGIC MAGMA MAGUS MAIDS MAILS MAIMS MAINS MAIZE MAJOR MAKER MAKES MAKOS MALAR MALES MALLS MALTS MALTY MAMAS MAMBA MAMBO MAMEY MAMMA MAMMY MANAS MANAT MANED MANES MANGA MANGE MANGO MANGY MANIA MANIC MANKY MANLY MANNA MANOR MANSE MANTA MANUF MAPLE MARAS MARCH MARCS MARES MARGE MARIA MARKA MARKS MARLS MARLY MARRY MARSH MARTS MASER MASKS MASON MASSY MASTS MATCH MATED MATER MATES MATEY MATIN MATTE MATZO MAULS MAUND MAUVE MAVEN MAVIS MAXED MAXES MAXIM MAXIS MAYBE MAYOR MAYST MAZER MAZES MEALS MEALY MEANS MEANT MEANY MEATS MEATY MECCA MEDAL MEDIA MEDIC MEETS MEINY MELDS MELEE MELIC MELON MELTS MEMES MEMOS MENDS MENUS MEOWS MERCY MERES MERGE MERIT MERLE MERRY MESAS MESIC MESNE MESON MESSY METAL METED METER METES METHS METIC METIS METRO MEWED MEWLS MEZZO MICKS MICRO MIDDY MIDGE MIDIS MIDST MIENS MIFFS MIFFY MIGHT MIKED MIKES MIKVA MILCH MILER MILES MILFS MILIA MILIT MILKS MILKY MILLS MILOS MILTS MIMED MIMER MIMES MIMIC MINCE MINDS MINED MINER MINES MINGY MINIM MINIS MINKE MINKS MINOR MINTS MINTY MINUS MIRED MIRES MIRIN MIRTH MIRZA MISDO MISER MISSY MISTS MISTY MITER MITES MITIS MITTS MIXED MIXER MIXES MNEME MOANS MOATS MOCHA MOCKS MODAL MODEL MODEM MODES MOGGY MOGUL MOHUR MOILS MOIRE MOIST MOKES MOLAL MOLAR MOLAS MOLDS MOLDY MOLES MOLLS MOLLY MOLTS MOMMY MONAD MONAS MONDE MONEY MONGO MONKS MONTE MONTH MOOCH MOODS MOODY MOOED MOONS MOONY MOORS MOOSE MOOTS MOPED MOPER MOPES MOPEY MORAL MORAY MOREL MORES MORNS MORON MORPH MORSE MOSEY MOSSY MOTEL MOTES MOTET MOTHS MOTHY MOTIF MOTOR MOTTE MOTTO MOUES MOUND MOUNT MOURN MOUSE MOUSY MOUTH MOVED MOVER MOVES MOVIE MOWED MOWER MOXIE MUCIN MUCKS MUCKY MUCOR MUCRO MUCUS MUDDY MUDRA MUFFS MUFTI MUGGY MUJIK MULCH MULCT MULES MULEY MULLA MULLS MULTI MUMMY MUMPS MUNCH MUNGS MUONS MURAL MUREX MURKS MURKY MURRE MUSED MUSER MUSES MUSHY MUSIC MUSKY MUSSY MUSTS MUSTY MUTED MUTER MUTES MUTTS MUZAK MUZZY MYALL MYCOL MYNAS MYRRH MYTHS NAANS NABOB NACHO NACRE NADIR NAEVI NAIAD NAIFS NAILS NAIRA NAIVE NAKED NAKER NAKFA NAMED NAMER NAMES NANCE NANCY NANNY NAPES NAPPE NAPPY NARCS NARDS NARES NARIS NARKY NASAL NASTY NATAL NATCH NATES NATTY NAVAL NAVAR NAVEL NAVES NAVIG NAVVY NAWAB NEAPS NEARS NEATH NECKS NEEDS NEEDY NEGRO NEGUS NEIGH NELLY NEPER NERAL NERDS NERDY NERVE NERVY NESTS NETTY NEUME NEVER NEVUS NEWEL NEWER NEWLY NEWSY NEWTS NEXUS NGWEE NICER NICHE NICKS NIDUS NIECE NIFFY NIFTY NIGGA NIGHT NIHIL NIMBI NIMBY NINES NINJA NINNY NINON NINTH NIPAS NIPPY NISEI NISUS NITER NITID NITRO NITTY NIVAL NIXED NIXES NOBBY NOBLE NOBLY NOCKS NODAL NODDY NODES NODUS NOELS NOHOW NOISE NOISY NOMAD NOMEN NONCE NONES NONET NOOKS NOOKY NOONS NOOSE NORIA NORMS NORTH NOSED NOSES NOTCH NOTED NOTES NOTUM NOUNS NOVAE NOVAS NOVEL NOWAY NUBBY NUDER NUDES NUDGE NUKED NUKES NULLS NUMBS NUMEN NUMIS NURSE NUTTY NYALA NYLON NYMPH OAKEN OAKUM OARED OASES OASIS OASTS OATEN OATHS OBEAH OBELI OBESE OBEYS OBITS OBJET OBOES OBOLI OCCAS OCCUR OCEAN OCHER OCKER OCREA OCTAD OCTAL OCTAN OCTET OCULI ODDER ODDLY ODEON ODEUM ODIUM ODORS OFFAL OFFED OFFER OFTEN OGEED OGHAM OGIVE OGLED OGLER OGLES OGRES OHMIC OILED OILER OINKS OKAPI OKAYS OKRAS OLDEN OLDER OLDIE OLEIC OLEIN OLEUM OLIVE OLLAS OLOGY OMASA OMBER OMEGA OMENS OMITS ONION ONSET ONTIC OOHED OOMPH OOTID OOZED OOZES OPAHS OPALS OPENS OPERA OPINE OPING OPIUM OPTED OPTIC ORALS ORANG ORATE ORBIT ORCAS ORDER OREAD ORGAN ORIEL ORLOP ORNIS ORRIS OSIER OSMIC OTHER OTTAR OTTER OUGHT OUNCE OUPHE OUSEL OUSTS OUTDO OUTED OUTER OUTGO OUTRE OUTTA OUZEL OUZOS OVALS OVARY OVATE OVENS OVERS OVERT OVINE OVOID OVOLO OVULE OWING OWLET OWNED OWNER OXBOW OXIDE OXIME OZONE PACED PACER PACES PACEY PACHA PACKS PACTS PADDY PADRE PAEAN PAEON PAGAN PAGED PAGER PAGES PAILS PAINS PAINT PAIRS PAISA PALED PALEO PALER PALES PALLS PALLY PALMS PALMY PALSY PAMPA PANDA PANED PANEL PANES PANGA PANGS PANIC PANNE PANSY PANTO PANTS PAPAL PAPAS PAPER PAPPY PARAS PARCH PARED PARER PARES PAREU PARKA PARKS PARKY PAROL PARRS PARRY PARSE PARTS PARTY PARVE PASHA PASHM PASSE PASTA PASTE PASTS PASTY PATCH PATEN PATES PATHS PATIN PATIO PATLY PATSY PATTY PAUSE PAVAN PAVED PAVES PAVID PAVIS PAWED PAWLS PAWNS PAXES PAYED PAYEE PAYER PEACE PEACH PEAGS PEAKS PEAKY PEALS PEANS PEARL PEARS PEART PEATY PEBAS PECAN PECKS PEDAL PEEKS PEELS PEENS PEEPS PEERS PEEVE PEKAN PEKES PEKOE PELTS PENAL PENCE PENDS PENIS PENNA PENNE PENNI PENNY PEONS PEONY PEPPY PERCH PERDU PERIL PERIS PERKS PERKY PERMS PERRY PERSE PERVS PESKY PESOS PESTO PESTS PESTY PETAL PETER PETIT PETTY PEWEE PEWIT PHAGE PHASE PHEON PHIAL PHISH PHLOX PHONE PHONS PHONY PHOTO PHOTS PHREN PHYLA PHYLE PIANO PICKS PICKY PICOT PICUL PIECE PIERS PIETA PIETY PIGGY PIING PIKAS PIKED PIKER PIKES PILAF PILCH PILED PILEI PILES PILLS PILOT PIMPS PINCH PINED PINES PINEY PINGS PINKO PINKS PINNA PINNY PINON PINTA PINTO PINTS PINUP PIOUS PIPED PIPER PIPES PIPIT PIQUE PIROG PISTE PITAS PITCH PITHS PITHY PITON PITTA PIVOT PIXEL PIXIE PIZZA PLACE PLAGE PLAID PLAIN PLAIT PLANE PLANK PLANS PLANT PLASH PLASM PLATE PLATS PLATY PLAYA PLAYS PLAZA PLEAD PLEAS PLEAT PLEBE PLEBS PLENA PLICA PLIED PLIES PLOCE PLODS PLONK PLOPS PLOTS PLOWS PLOYS PLUCK PLUGS PLUMB PLUME PLUMP PLUMS PLUMY PLUNK PLUSH POACH POCKS POCKY PODDY POEMS POESY POETS POGEY POGGE POILU POINT POISE POKED POKER POKES POKEY POLAR POLED POLER POLES POLIO POLIS POLIT POLKA POLLS POLYP POLYS POMES POMMY PONCE PONCY PONDS PONES PONGS POOCH POODS POOED POOFS POOHS POOJA POOKA POOLS POONS POOPS POPES POPPA POPPY POPUP PORCH PORED PORER PORES PORGY PORKY PORNO PORTS POSED POSER POSES POSIT POSSE POSTS POTTO POTTY POUCH POUFS POULT POUND POURS POUTS POUTY POWER POXES PRAMS PRANA PRANG PRANK PRASE PRATE PRATS PRAWN PRAYS PREEN PREPS PRESA PRESS PREXY PREYS PRICE PRICK PRIDE PRIED PRIER PRIES PRIGS PRIME PRIMO PRIMP PRINK PRINT PRION PRIOR PRISM PRIVY PRIZE PROBE PRODS PROEM PROFS PROLE PROMO PROMS PRONG PROOF PROPR PROPS PROSE PROSY PROUD PROVE PROWL PROWS PROXY PRUDE PRUNE PSALM PSEUD PSHAW PSOAS PSYCH PUBES PUBIC PUBIS PUCKA PUCKS PUDGY PUFFS PUFFY PUKED PUKES PUKKA PULAS PULED PULER PULES PULLS PULPS PULPY PULSE PUMAS PUMPS PUNCH PUNGS PUNGY PUNKS PUNTS PUPAE PUPAL PUPIL PUPPY PUREE PURER PURGE PURLS PURRS PURSE PURSY PUSHY PUSSY PUTTO PUTTS PUTTY PWNED PYGMY PYLON PYOID PYRES PYXES PYXIE PZAZZ QIBLA QOPHS QUACK QUADS QUAFF QUAIL QUAKE QUAKY QUALE QUALM QUANT QUARK QUART QUASH QUASI QUASS QUAYS QUEAN QUEEN QUEER QUELL QUERN QUERY QUEST QUEUE QUICK QUIDS QUIET QUIFF QUILL QUILT QUINE QUINS QUINT QUIPS QUIPU QUIRE QUIRK QUIRT QUITE QUITS QUOIN QUOIT QUOTA QUOTE RABBI RABID RACED RACER RACES RACKS RACON RADAR RADII RADIO RADIX RADON RAFTS RAGAS RAGED RAGES RAGGA RAGIS RAIDS RAILS RAINS RAINY RAISE RAJAH RAJES RAKED RAKER RAKES RALES RALLY RAMEN RAMIE RAMPS RANCE RANCH RANDY RANEE RANGE RANGY RANKS RANTS RAPED RAPER RAPES RAPID RARED RARER RARES RASPS RASPY RATAL RATAN RATED RATEL RATER RATES RATHE RATIO RATTY RAVED RAVEL RAVEN RAVER RAVES RAVIN RAWER RAYON RAZED RAZEE RAZES RAZOR REACH REACT READS READY REALM REALS REAMS REAPS REARS REATA REAVE REBEC REBEL REBID RECAP RECCE RECON RECTI RECTO RECUR RECUT REDAN REDLY REDYE REEDS REEDY REEFS REEKS REEKY REELS REEST REEVE REFER REFIX REFRY REGAL REGEX REHAB REIFY REIGN REINS REIVE RELAX RELAY RELIC REMEX REMIT REMIX RENAL RENDS RENEW RENIN RENTS REORG REPEL REPLY REPPS REPRO RERUN RESAT RESET RESIN RESOW RESTS RETCH RETRO RETRY REVEL REVET REVUE RHEAS RHEUM RHINO RHOMB RHUMB RHYME RIALS RIANT RIATA RICED RICER RICES RICKS RIDER RIDES RIDGE RIDGY RIELS RIFER RIFFS RIFLE RIFTS RIGHT RIGID RIGOR RILED RILES RILLE RILLS RIMED RIMES RINDS RINGS RINKS RINSE RIOTS RIPEN RIPER RISEN RISER RISES RISHI RISKS RISKY RITES RITZY RIVAL RIVED RIVEN RIVER RIVES RIVET RIYAL ROACH ROADS ROAMS ROANS ROARS ROAST ROATE ROBED ROBES ROBIN ROBLE ROBOT ROCKS ROCKY RODEO ROGER ROGUE ROILS ROILY ROLES ROLLS ROMAN ROMEO ROMPS RONDE RONDO ROODS ROOFS ROOKS ROOKY ROOMS ROOMY ROOSE ROOST ROOTS ROPED ROPER ROPES ROQUE ROSES ROSIN ROTAS ROTIS ROTLS ROTOR ROUES ROUGE ROUGH ROUND ROUSE ROUST ROUTE ROUTS ROVED ROVER ROVES ROWAN ROWDY ROWED ROWEL ROWER ROYAL RUBEL RUBES RUBLE RUCHE RUCKS RUDDS RUDDY RUDER RUFFS RUGBY RUING RUINS RULED RULER RULES RUMAL RUMBA RUMEN RUMMY RUMOR RUMPS RUNES RUNGS RUNIC RUNNY RUNTS RUNTY RUPEE RURAL RUSES RUSHY RUSKS RUSTS RUSTY RUTHS RUTTY SABER SABIN SABLE SABOT SABRA SABZI SACKS SACRA SADES SADHU SADLY SAFER SAFES SAGAS SAGER SAGES SAGGY SAHIB SAIGA SAILS SAINT SAITH SAKER SAKES SALAD SALEP SALES SALLY SALMI SALOL SALON SALPA SALSA SALTS SALTY SALVE SALVO SAMBA SAMBO SAMES SAMEY SANDS SANDY SANER SAPID SAPOR SAPPY SARAN SARDS SARGE SARIS SARKY SAROS SASIN SASSY SATAY SATED SATEM SATES SATIN SATYR SAUCE SAUCY SAUNA SAURY SAUTE SAVED SAVER SAVES SAVOR SAVOY SAVVY SAWED SAWER SAXES SAYER SCABS SCADS SCAGS SCALD SCALE SCALP SCALY SCAMP SCAMS SCANS SCANT SCAPE SCARE SCARF SCARP SCARS SCARY SCATS SCEND SCENE SCENT SCHMO SCHWA SCION SCOFF SCOLD SCONE SCOOP SCOOT SCOPE SCORE SCORN SCOUR SCOUT SCOWL SCOWS SCRAG SCRAM SCRAP SCREE SCREW SCRIM SCRIP SCROD SCROG SCRUB SCRUM SCUBA SCUDO SCUDS SCUFF SCULL SCULP SCUMS SCUPS SCURF SCUTA SCUTE SCUTS SEALS SEAMS SEAMY SEARS SEATS SEBUM SECCO SECTS SEDAN SEDGE SEDGY SEDUM SEEDS SEEDY SEEKS SEELS SEEMS SEEPS SEERS SEGNO SEGUE SEINE SEISE SEISM SEIZE SELAH SELLS SEMEN SEMIS SENDS SENNA SENOR SENSE SENTE SEPAL SEPIA SEPOY SEPTA SEPTS SERAI SERER SERFS SERGE SERIF SERIN SEROW SERUM SERVE SERVO SETAE SETTS SETUP SEVEN SEVER SEWAN SEWED SEWER SEXED SEXES SEXTS SHACK SHADE SHADS SHADY SHAFT SHAGS SHAHS SHAKE SHAKO SHAKY SHALE SHALL SHALT SHAME SHAMS SHANK SHAPE SHARD SHARE SHARK SHARP SHAVE SHAWL SHAWM SHAYS SHEAF SHEAR SHEDS SHEEN SHEEP SHEER SHEET SHELF SHELL SHEND SHEWN SHEWS SHIED SHIER SHIES SHIFT SHILL SHIMS SHINE SHINS SHINY SHIPS SHIRE SHIRK SHIRR SHIRT SHITS SHIVA SHIVS SHOAL SHOAT SHOCK SHOES SHONE SHOOK SHOOL SHOOS SHOOT SHOPS SHORE SHORT SHOTE SHOTS SHOUT SHOVE SHOWN SHOWS SHOWY SHRED SHREW SHRUB SHRUG SHUCK SHUNS SHUNT SHUSH SHUTS SHYER SHYLY SIBYL SICKO SICKS SIDED SIDES SIDLE SIEGE SIEVE SIFTS SIGHS SIGHT SIGIL SIGMA SIGNS SIKAS SILDS SILKS SILKY SILLS SILLY SILOS SILTS SILTY SILVA SIMAR SIMBA SINCE SINES SINEW SINGE SINGS SINKS SINUS SIRED SIREN SIRES SISAL SISES SISSY SITAR SITED SITES SITUS SIXES SIXTH SIXTY SIZAR SIZED SIZER SIZES SKALD SKATE SKEAN SKEET SKEGS SKEIN SKELP SKEPS SKEWS SKIDS SKIED SKIER SKIES SKIFF SKILL SKIMP SKIMS SKINK SKINS SKINT SKIPS SKIRL SKIRR SKIRT SKITE SKITS SKIVE SKOAL SKOSH SKUAS SKULK SKULL SKUNK SLABS SLACK SLAGS SLAIN SLAKE SLAMS SLANG SLANT SLAPS SLASH SLATE SLATS SLATY SLAVE SLAYS SLEDS SLEEK SLEEP SLEET SLEPT SLEWS SLICE SLICK SLIDE SLIER SLIME SLIMS SLIMY SLING SLINK SLIPS SLITS SLOBS SLOES SLOGS SLOOP SLOPE SLOPS SLOSH SLOTH SLOTS SLOWS SLUBS SLUED SLUES SLUFF SLUGS SLUMP SLUMS SLUNG SLUNK SLURP SLURS SLUSH SLUTS SLYLY SLYPE SMACK SMALL SMALT SMARM SMART SMASH SMAZE SMEAR SMELL SMELT SMEWS SMILE SMIRK SMITE SMITH SMOCK SMOGS SMOKE SMOKO SMOKY SMOLT SMOTE SMURF SMUTS SNACK SNAFU SNAGS SNAIL SNAKE SNAKY SNAPS SNARE SNARF SNARK SNARL SNATH SNEAK SNECK SNEER SNICK SNIDE SNIFF SNIPE SNIPS SNITS SNOBS SNOGS SNOOD SNOOK SNOOP SNOOT SNORE SNORT SNOTS SNOUT SNOWS SNOWY SNUBS SNUFF SNUGS SOAKS SOAPS SOAPY SOARE SOARS SOAVE SOBER SOCKS SOCLE SODAS SOFAR SOFAS SOFTA SOFTY SOGGY SOILS SOLAN SOLAR SOLDO SOLED SOLES SOLID SOLON SOLOS SOLUS SOLVE SOMAS SONAR SONDE SONES SONGS SONIC SONLY SONNY SOOTH SOOTY SOPOR SOPPY SORBS SORER SORES SORGO SORRY SORTA SORTS SORUS SOUGH SOUKS SOULS SOUND SOUPS SOUPY SOURS SOUSE SOUTH SOWED SOWER SPACE SPADE SPAHI SPAKE SPALL SPAMS SPANG SPANK SPANS SPARE SPARK SPARS SPASM SPATE SPATS SPAWN SPAYS SPEAK SPEAR SPECK SPECS SPEED SPELL SPEND SPENT SPEOS SPERM SPEWS SPICA SPICE SPICS SPICY SPIED SPIEL SPIER SPIES SPIFF SPIKE SPIKY SPILE SPILL SPINE SPINS SPINY SPIRE SPIRY SPITE SPITS SPITZ SPIVS SPLAT SPLAY SPLIT SPOIL SPOKE SPOOF SPOOK SPOOL SPOON SPOOR SPORE SPORT SPOTS SPOUT SPRAG SPRAT SPRAY SPREE SPRIG SPRIT SPROG SPRUE SPUDS SPUED SPUES SPUME SPUMY SPUNK SPURN SPURS SPURT SPUTA SQUAB SQUAD SQUAT SQUAW SQUIB SQUID SRUTI STABS STACC STACK STAFF STAGE STAGS STAGY STAID STAIN STAIR STAKE STALE STALK STALL STAMP STAND STANE STANG STANK STAPH STARE STARK STARS START STASH STATE STATS STAVE STAYS STDIO STEAD STEAK STEAL STEAM STEED STEEL STEEP STEER STEIN STELA STELE STEMS STENO STENT STEPS STERE STERN STETS STEWS STICH STICK STIES STIFF STILE STILL STILT STING STINK STINT STIPE STIRK STIRS STOAT STOCK STOIC STOKE STOLE STOMA STOMP STONE STONY STOOD STOOK STOOL STOOP STOPE STOPS STORE STORK STORM STORY STOSS STOUP STOUT STOVE STOWS STRAP STRAW STRAY STREP STREW STRIA STRIP STROP STROW STROY STRUM STRUT STUBS STUCK STUDS STUDY STUFF STULL STUMP STUNG STUNK STUNS STUNT STUPA STUPE STYLE STYLI SUAVE SUCKS SUCRE SUDOR SUDSY SUEDE SUETY SUGAR SUING SUINT SUITE SUITS SULCI SULFA SULKS SULKY SULLY SUMAC SUMMA SUMPS SUNNY SUNUP SUPER SUPPL SUPRA SURAH SURAL SURAS SURDS SURER SURFS SURGE SURGY SURLY SURRA SUSHI SUTRA SWABS SWAGE SWAGS SWAIN SWALE SWAMI SWAMP SWANK SWANS SWAPS SWARD SWARM SWART SWASH SWATH SWATS SWAYS SWEAR SWEAT SWEDE SWEEP SWEET SWELL SWEPT SWIFT SWIGS SWILL SWIMS SWINE SWING SWINK SWIPE SWIRL SWISH SWIZZ SWOON SWOOP SWORD SWORE SWORN SWOTS SWUNG SYCEE SYLPH SYNCS SYNOD SYNOP SYRUP SYSOP TABBY TABES TABLA TABLE TABOO TABOR TACET TACHE TACIT TACKS TACKY TACOS TAFFY TAFIA TAIGA TAILS TAINT TAKAS TAKEN TAKER TAKES TAKIN TALAS TALER TALES TALKS TALKY TALLY TALON TALUK TALUS TAMED TAMER TAMES TAMIS TAMMY TAMPS TANGO TANGS TANGY TANKA TANKS TANSY TANTO TAPAS TAPED TAPER TAPES TAPIR TAPIS TARDY TARED TARES TARGE TARNS TAROS TAROT TARPS TARRY TARSI TARTS TARTY TASER TASKS TASSE TASTE TASTY TATER TATTY TAUNT TAUPE TAWNY TAXED TAXER TAXES TAXIS TAXON TAYRA TAZZA TEACH TEAKS TEALS TEAMS TEARS TEARY TEASE TEATS TECHS TECHY TEDDY TEEMS TEENS TEENY TELEG TELEX TELIC TELLS TELLY TEMPO TEMPS TEMPT TENCH TENDS TENET TENGE TENIA TENNE TENNO TENON TENOR TENSE TENTH TENTS TEPEE TEPID TERCE TERMS TERNS TERRA TERRY TERSE TESLA TESTA TESTS TESTY TETHS TETRA TEXTS THANE THANK THAWS THEBE THECA THEES THEFT THEGN THEIR THEME THEOL THERE THERM THESE THETA THEWS THEWY THICK THIEF THIGH THILL THINE THING THINK THINS THIOL THIRD THOLE THONG THORN THORP THOSE THOUS THREE THREW THROB THROE THROW THRUM THUDS THUGS THUJA THUMB THUMP THUNK THUYA THYME TIARA TIBIA TICAL TICKS TIDAL TIDED TIDES TIERS TIFFS TIGER TIGHT TIGON TIKKA TILDE TILED TILER TILES TILLS TILTS TIMED TIMER TIMES TIMID TINCT TINEA TINED TINES TINGE TINGS TINNY TINTS TIPSY TIRED TIRES TITAN TITCH TITER TITHE TITIS TITLE TITTY TIZZY TOADS TOADY TOAST TODAY TODDY TOEAS TOFFS TOGAS TOILE TOILS TOKAY TOKED TOKEN TOKES TOLAN TOLAR TOLLS TOLLY TOLUS TOLYL TOMBS TOMES TONAL TONED TONER TONES TONGA TONGS TONIC TONNE TONUS TOOLS TOOTH TOOTS TOPAZ TOPED TOPEE TOPER TOPES TOPIC TOPOG TOQUE TORCH TORII TORRS TORSE TORSK TORSO TORTE TORTS TORUS TOTAL TOTED TOTEM TOTER TOTES TOUCH TOUGH TOURS TOUTS TOWED TOWEL TOWER TOWNS TOXIC TOXIN TOYED TRACE TRACK TRACT TRADE TRAIL TRAIN TRAIT TRAMP TRAMS TRANS TRAPS TRASH TRASS TRAVE TRAWL TRAYS TREAD TREAS TREAT TREED TREEN TREES TREKS TREND TRESS TREWS TREYS TRIAD TRIAL TRIBE TRICE TRICK TRIED TRIER TRIES TRIKE TRILL TRIMS TRINE TRIOS TRIPE TRIPS TRITE TROAT TROLL TROMP TRONA TRONS TROOP TROPE TROTH TROTS TROUT TROVE TROWS TROYS TRUCE TRUCK TRUED TRUER TRUES TRUGS TRULL TRULY TRUMP TRUNK TRUSS TRUST TRUTH TRYMA TRYST TUBAL TUBAS TUBBY TUBED TUBER TUBES TUCKS TUFTS TUFTY TULIP TULLE TUMID TUMMY TUMOR TUNAS TUNED TUNER TUNES TUNIC TUNNY TUPLE TUQUE TURBO TURDS TURFS TURFY TURNS TURPS TUSHY TUSKS TUTOR TUTTI TUTTY TUTUS TUXES TWAIN TWANG TWATS TWEAK TWEED TWEEN TWEET TWERK TWERP TWICE TWIGS TWILL TWINE TWINK TWINS TWIRL TWIST TWITS TWIXT TYING TYKES TYPAL TYPED TYPES TYPOS TYROS UDDER UHLAN UKASE ULCER ULEMA ULNAE ULNAR ULTRA UMBEL UMBER UMBRA UMIAK UMPED UNAPT UNARY UNBID UNBOX UNCAP UNCLE UNCUT UNDER UNDUE UNFED UNFIT UNIFY UNION UNITE UNITS UNITY UNJAM UNLAY UNLIT UNMET UNPEG UNPEN UNPIN UNRIG UNSAY UNSET UNTIL UNWED UNWON UPEND UPPED UPPER UPSET URBAN UREDO URGED URGER URGES URIAL URINE USAGE USERS USHER USING USUAL USURP USURY UTERI UTILE UTTER UVEAS UVULA VAGAL VAGUE VAGUS VALES VALET VALID VALOR VALSE VALUE VALVE VAMPS VAMPY VANDA VANES VAPED VAPES VAPID VAPOR VARAS VARIA VARIX VARUS VARVE VASES VASTS VASTY VATIC VAULT VAUNT VEDIC VEEPS VEERS VEERY VEGAN VEGES VEILS VEINS VEINY VELAR VELDS VELUM VENAE VENAL VENDS VENGE VENIN VENOM VENTS VENUE VERBS VERGE VERSA VERSE VERSO VERST VERTU VERVE VESTA VESTS VETCH VETER VEXED VEXES VIALS VIAND VIBES VICAR VICED VICES VIDEO VIEWS VIEWY VIGIL VIGOR VILER VILLA VILLI VIMEN VINES VINIC VINYL VIOLA VIOLS VIPER VIRAL VIREO VIRGA VIRTU VIRUS VISAS VISED VISES VISIT VISOR VISTA VITAE VITAL VITTA VIVAS VIVID VIXEN VOCAB VOCAL VODKA VOGUE VOICE VOIDS VOILA VOILE VOLAR VOLES VOLTS VOLVA VOMER VOMIT VOTED VOTER VOTES VOUCH VOUGE VOWED VOWEL VOWER VULVA VYING WACKE WACKO WACKS WACKY WADED WADER WADES WADGE WADIS WAFER WAFTS WAGED WAGER WAGES WAGON WAHOO WAIFS WAILS WAINS WAIST WAITS WAIVE WAKED WAKEN WAKES WALDO WALED WALES WALKS WALLS WALLY WALTZ WANDS WANED WANES WANKS WANLY WANNA WANTS WARDS WARES WAREZ WARMS WARNS WARPS WARTS WARTY WASHY WASPS WASTE WATCH WATER WATTS WAVED WAVER WAVES WAXED WAXEN WAXES WAZOO WEALD WEALS WEANS WEARS WEARY WEAVE WEBBY WEBER WEDGE WEEDS WEEDY WEEKS WEENS WEENY WEEPS WEEPY WEEST WEFTS WEIGH WEIRD WEIRS WEKAS WELDS WELLS WELLY WELSH WELTS WENCH WENDS WERSH WETLY WHACK WHALE WHAMS WHAPS WHARF WHATS WHEAL WHEAT WHEEL WHEEN WHELK WHELM WHELP WHENS WHERE WHETS WHICH WHIFF WHILE WHIMS WHINE WHINS WHINY WHIPS WHIPT WHIRL WHIRS WHISH WHISK WHIST WHITE WHITS WHITY WHOLE WHOMP WHOOP WHOPS WHORE WHORL WHOSE WHOSO WHSLE WHUPS WICKS WIDEN WIDER WIDES WIDOW WIDTH WIELD WIGHT WIKIS WILDS WILED WILES WILLS WILLY WILTS WIMPS WIMPY WINCE WINCH WINDS WINDY WINED WINES WINGS WINKS WINOS WINZE WIPED WIPER WIPES WIRED WIRER WIRES WIRRA WISED WISER WISES WISPS WISPY WITCH WITHE WITHY WITTY WIVED WIVES WIZEN WOALD WODGE WOKEN WOLDS WOLFS WOMAN WOMBS WOMEN WONKS WONKY WOODS WOODY WOOED WOOER WOOFS WOOLS WOOPS WOOZY WORDS WORDY WORKS WORLD WORMS WORMY WORRY WORSE WORST WORTH WOULD WOUND WOVEN WOWED WRACK WRAPS WRATH WREAK WRECK WRENS WREST WRING WRIST WRITE WRITS WRONG WROTE WROTH WRUNG WRYER WRYLY WURST WUSSY XCVII XEBEC XENIA XENON XERIC XEROX XREFS XTERM XVIII XXIII XXVII XXXII XXXIV XXXIX XXXVI XYLEM XYLOL YACHT YAHOO YAKKA YAMEN YANKS YAPOK YAPON YAPPY YARDS YARNS YAWED YAWLS YAWNS YAWPS YEAHS YEANS YEARN YEARS YEAST YEGGS YELLS YELPS YENTA YESES YETIS YIELD YIKES YOBBO YODEL YODLE YOGIC YOGIS YOKED YOKEL YOKES YOLKS YONKS YOUNG YOURS YOUTH YOWLS YUCCA YUCKY YUKKY YULAN YUMMY YURTS ZAIRE ZAMIA ZAPPY ZARFS ZAYIN ZAZEN ZEBEC ZEBRA ZEBUS ZEROS ZESTS ZESTY ZETAS ZIBET ZILCH ZINCS ZINES ZINGS ZINGY ZIPPY ZITIS ZLOTY ZONAL ZONED ZONES ZOOID ZOOMS ZORCH ZORIL',' ')) as w
on conflict(word) do update set solution=excluded.solution;
commit;
