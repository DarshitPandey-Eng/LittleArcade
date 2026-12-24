-- Little Arcade v4 or v5 to v6. Run once between matches.
begin;
-- Guess the Price. The public room only lists who has locked in until reveal.
create table if not exists public.price_items (
 id int primary key, rupees int not null check(rupees>0)
);
create table if not exists public.price_entries (
 room_id uuid primary key references public.arcade_rooms(id) on delete cascade,
 guesses jsonb not null default '{}'
);
alter table public.price_items enable row level security;
alter table public.price_entries enable row level security;
revoke all on public.price_entries, public.price_items from public, anon, authenticated;
insert into public.price_items values
 (0,71),
 (1,380),
 (2,24),
 (3,54),
 (4,26),
 (5,58),
 (6,28),
 (7,76),
 (8,30),
 (9,19),
 (10,111),
 (11,130),
 (12,82),
 (13,52),
 (14,35),
 (15,47),
 (16,1990),
 (17,449),
 (18,5990),
 (19,149),
 (20,2190),
 (21,79),
 (22,13990),
 (23,2990),
 (24,12900),
 (25,3790),
 (26,7900),
 (27,2190),
 (28,8900),
 (29,18900),
 (30,2190),
 (31,11900),
 (32,95),
 (33,199),
 (34,154),
 (35,46),
 (36,124),
 (37,123),
 (38,155),
 (39,289),
 (40,284),
 (41,153),
 (42,257),
 (43,73),
 (44,58),
 (45,209),
 (46,87),
 (47,111),
 (48,59),
 (49,314),
 (50,75),
 (51,14),
 (52,56),
 (53,32),
 (54,10),
 (55,17),
 (56,46),
 (57,41),
 (58,94),
 (59,89),
 (60,22),
 (61,81),
 (62,61),
 (63,29),
 (64,7),
 (65,84),
 (66,60),
 (67,82),
 (68,98),
 (69,12),
 (70,14),
 (71,119),
 (72,42),
 (73,24),
 (74,22),
 (75,12),
 (76,48),
 (77,25),
 (78,14),
 (79,78),
 (80,552),
 (81,962),
 (82,195),
 (83,449),
 (84,120),
 (85,78),
 (86,75),
 (87,386),
 (88,140),
 (89,102),
 (90,165),
 (91,90),
 (92,69),
 (93,138),
 (94,137),
 (95,72),
 (96,80),
 (97,230),
 (98,39),
 (99,139),
 (100,171),
 (101,97),
 (102,200),
 (103,45),
 (104,16),
 (105,99),
 (106,34),
 (107,222),
 (108,104),
 (109,197),
 (110,23),
 (111,115),
 (112,65),
 (113,60),
 (114,40),
 (115,15),
 (116,73),
 (117,59),
 (118,54),
 (119,33),
 (120,365),
 (121,195),
 (122,30),
 (123,58),
 (124,135),
 (125,140),
 (126,679),
 (127,230),
 (128,112),
 (129,2),
 (130,90),
 (131,32),
 (132,105),
 (133,27),
 (134,54),
 (135,20),
 (136,18),
 (137,60),
 (138,101),
 (139,25),
 (140,69),
 (141,125),
 (142,371),
 (143,15),
 (144,45),
 (145,20),
 (146,82),
 (147,38),
 (148,37),
 (149,10),
 (150,18),
 (151,18),
 (152,16),
 (153,40),
 (154,25),
 (155,564),
 (156,92),
 (157,26),
 (158,199),
 (159,168),
 (160,99),
 (161,59),
 (162,199),
 (163,99),
 (164,199),
 (165,249),
 (166,1990),
 (167,199),
 (168,149),
 (169,99),
 (170,299),
 (171,399),
 (172,1290),
 (173,399),
 (174,899),
 (175,1990),
 (176,1490),
 (177,399),
 (178,1490),
 (179,999),
 (180,599),
 (181,189),
 (182,149),
 (183,1490),
 (184,24990),
 (185,8990),
 (186,13990),
 (187,4990),
 (188,1400),
 (189,299),
 (190,499),
 (191,299),
 (192,117),
 (193,60),
 (194,99),
 (195,89),
 (196,60),
 (197,99),
 (198,89),
 (199,29),
 (200,70),
 (201,32),
 (202,237),
 (203,179),
 (204,110),
 (205,179),
 (206,59),
 (207,130),
 (208,328),
 (209,89),
 (210,86),
 (211,56),
 (212,75),
 (213,188),
 (214,99),
 (215,85),
 (216,44),
 (217,326),
 (218,198),
 (219,62),
 (220,378),
 (221,24),
 (222,48),
 (223,80)
on conflict(id) do update set rupees=excluded.rupees;

create or replace function public.price_start(r public.arcade_rooms)
returns void language plpgsql security definer set search_path='' as $$
declare
 seen jsonb:=coalesce(r.state->'seen','[]');
 history jsonb:=coalesce(r.state->'price_history',seen);
 previous jsonb:=seen;
 item_id int;
 roster jsonb;
begin
 if jsonb_array_length(seen)>=5 then seen:='[]'; end if;
 -- Rotate through the full catalog. Keep both sides of a cycle boundary distinct.
 if jsonb_array_length(history)>=224 then history:='[]'; end if;
 select id into strict item_id from public.price_items t
 where id between 0 and 223 and not history @> jsonb_build_array(id)
 and not seen @> jsonb_build_array(id)
 order by exists(select 1 from jsonb_array_elements_text(previous) v where v::int=id),
          exists(select 1 from jsonb_array_elements_text(seen) v where v::int/16=t.id/16),
          random() limit 1;
 select jsonb_agg(p||jsonb_build_object('round_score',0,'match_points',
 case when seen='[]' then 0 else coalesce((p->>'match_points')::int,0) end) order by n)
 into roster from jsonb_array_elements(r.state->'players') with ordinality t(p,n);
 insert into public.price_entries(room_id) values(r.id)
 on conflict(room_id) do update set guesses='{}';
 update public.arcade_rooms set state=jsonb_build_object('game','price','phase','playing',
 'round',(r.state->>'round')::int+1,'players',roster,'used',r.state->'used',
 'price_history',history||jsonb_build_array(item_id),'seen',seen||jsonb_build_array(item_id),'locked','[]'::jsonb,'round_seconds',20),
 ends_at=clock_timestamp()+interval '20 seconds',updated_at=clock_timestamp() where id=r.id;
end $$;

create or replace function public.price_finish(r public.arcade_rooms)
returns void language plpgsql security definer set search_path='' as $$
declare target int; answers jsonb; roster jsonb;
begin
 select rupees into strict target from public.price_items where id=(r.state->'seen'->>-1)::int;
 delete from public.price_entries where room_id=r.id returning guesses into strict answers;
 with results as (
 select p,n,case when g is null then 0 when g=target then 100
 else greatest(0,100-greatest(1,round(100.0*abs(g-target)/target)::int)) end as pts
 from jsonb_array_elements(r.state->'players') with ordinality t(p,n)
 cross join lateral (select (answers->>(p->>'id'))::int as g) v
 )
 select jsonb_agg(p||jsonb_build_object('round_score',pts,
 'score',(p->>'score')::int+(pts>0 and pts=(select max(pts) from results))::int,
 'match_points',(p->>'match_points')::int+pts) order by n) into roster from results;
 update public.arcade_rooms set state=r.state||jsonb_build_object('phase','finished',
 'players',roster,'target',target,'guesses',answers),ends_at=null,updated_at=clock_timestamp() where id=r.id;
end $$;

create or replace function public.price_submit(p_room uuid,p_round int,p_guess int)
returns void language plpgsql security definer set search_path='' as $$
declare r public.arcade_rooms%rowtype; me uuid:=auth.uid();
begin
 select * into r from public.arcade_rooms where id=p_room for update;
 if not found or me is null or not(me=any(r.member_ids)) then raise exception 'Join this room first.'; end if;
 if r.state->>'game' is distinct from 'price' or r.state->>'phase'<>'playing'
 or (r.state->>'round')::int is distinct from p_round then raise exception 'This item has closed.'; end if;
 if r.ends_at<=clock_timestamp() then perform public.price_finish(r); return; end if;
 if p_guess is null or p_guess not between 1 and 999999 then raise exception 'Use whole rupees from 1 to 999999.'; end if;
 if (r.state->'locked') ? me::text then raise exception 'Guess already locked.'; end if;
 update public.price_entries set guesses=guesses||jsonb_build_object(me::text,p_guess) where room_id=r.id;
 r.state:=jsonb_set(r.state,'{locked}',(r.state->'locked')||jsonb_build_array(me));
 if jsonb_array_length(r.state->'locked')=cardinality(r.member_ids) then
 perform public.price_finish(r);
 else
 update public.arcade_rooms set state=r.state,updated_at=clock_timestamp() where id=r.id;
 end if;
end $$;
revoke all on function public.price_start(public.arcade_rooms), public.price_finish(public.arcade_rooms),
 public.price_submit(uuid,int,int) from public,anon,authenticated;
grant execute on function public.price_submit(uuid,int,int) to authenticated;

create or replace function public.party_switch(p_room uuid,p_game text)
returns void language plpgsql security definer set search_path='' as $$
declare r public.arcade_rooms%rowtype; roster jsonb;
begin
 select * into r from public.arcade_rooms where id=p_room for update;
 if not found or r.host_id is distinct from auth.uid() then raise exception 'Only the host can change games.'; end if;
 if p_game is null or p_game not in ('wordle','nta','draw','spy','price') or r.state->>'phase'='playing' then raise exception 'Choose another game between rounds.'; end if;
 select jsonb_agg(p||'{"round_score":0,"tries":0}'::jsonb order by n) into roster
 from jsonb_array_elements(r.state->'players') with ordinality t(p,n);
 delete from public.party_secret where room_id=p_room;
 delete from public.race_private where room_id=p_room;
 update public.arcade_rooms set state=jsonb_build_object('game',p_game,'phase','lobby',
 'round', (r.state->>'round')::int+1,'players',roster,'used',r.state->'used','round_seconds',60,
 'found','[]'::jsonb,'total',0,'turn',coalesce((r.state->>'turn')::int,0)),
 ends_at=null,updated_at=now() where id=p_room;
end $$;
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
    if r.state->>'game'='price' then perform public.price_finish(r); return; end if;
    if r.state->>'game' in ('spy','draw') then perform public.party_finish(r); return; end if;
    if r.state->>'game'='wordle' then
        update public.arcade_rooms set state=r.state||jsonb_build_object('phase','finished',
          'answer',(select answer from public.race_private where room_id=r.id)),updated_at=now() where id=r.id;
        return;
    end if;
    select coalesce(p.answers,t.answers) into v_answers from public.arcade_topics t
    left join public.nta_pool p on p.room_id=r.id and p.round_num=(r.state->>'round')::int where t.id=(r.state->'topic'->>'id')::int;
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
    if r.state->>'game' in ('spy','draw','price') and r.state->>'phase'='playing' then raise exception 'Join when this round finishes.'; end if;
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

    if r.state->>'game'='price' then perform public.price_start(r); return true; end if;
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
    v_side int:=0;
    v_points int:=1;
    v_last int;
begin
    if me is null then raise exception 'Sign in first'; end if;
    select * into r from public.arcade_rooms where id = p_room for update;
    if not found or not (me = any (r.member_ids)) then raise exception 'You are not in this room'; end if;

    if r.state->>'phase' <> 'playing' then return jsonb_build_object('result', 'late'); end if;
    if r.ends_at <= now() then
        perform public.arcade_close_if_due(r.id);
        return jsonb_build_object('result', 'late');
    end if;

    if r.state->>'game' in ('wordle','spy','draw','price') then raise exception 'Use the race board.'; end if;
    v_norm := public.arcade_norm(p_text);
    if v_norm = '' or char_length(p_text) > 60 then return jsonb_build_object('result', 'invalid'); end if;

    select coalesce(p.answers,t.answers) into v_answers from public.arcade_topics t
    left join public.nta_pool p on p.room_id=r.id and p.round_num=(r.state->>'round')::int where t.id=(r.state->'topic'->>'id')::int;

    -- The exact text first, then simple plural forms (apples -> apple, boxes -> box, berries -> berry).
    v_cands := array[v_norm];
    if r.state->'topic'->>'title' like 'Five letters%' and p_text !~ '^[a-zA-Z]{5}$' then return jsonb_build_object('result','wrong');end if;
    if char_length(v_norm) > 3 then
        if v_norm like '%ies' then v_cands := v_cands || (left(v_norm, -3) || 'y'); end if;
        if v_norm like '%es'  then v_cands := v_cands || left(v_norm, -2); end if;
        if v_norm like '%s'   then v_cands := v_cands || left(v_norm, -1); end if;
    end if;

    select e.n - 1, e.a->>0 into v_idx, v_label
    from jsonb_array_elements(coalesce(v_answers, '[]'::jsonb)) with ordinality as e(a, n)
    cross join lateral jsonb_array_elements_text(e.a) as al(v)
    where public.arcade_norm(al.v) = any (v_cands)
    order by array_position(v_cands, public.arcade_norm(al.v)),e.n
    limit 1;
    if not found then
        if r.state->'topic'->>'title' like 'Five letters%' then return jsonb_build_object('result','wrong');end if;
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

    if r.state->'topic'->>'other' is not null then
      v_side:=(v_idx>=(r.state->'topic'->>'split')::int)::int;
      select (f->>'side')::int into v_last from jsonb_array_elements(r.state->'found') with ordinality t(f,n) where f->>'by'=me::text order by n desc limit 1;
      if v_last<>v_side then v_points:=2; end if;
    end if;
    v_found := (r.state->'found') || jsonb_build_array(jsonb_build_object('i', v_idx, 'label', v_label, 'by', me,'side',v_side,'points',v_points));
    select jsonb_agg(
               case when p->>'id' = me::text
                    then jsonb_set(jsonb_set(p, '{score}', to_jsonb((p->>'score')::int + v_points)),
                                   '{round_score}', to_jsonb((p->>'round_score')::int + v_points))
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

    return jsonb_build_object('result', 'correct', 'label', v_label,'points',v_points,'side',v_side);
end;
$$;
commit;
