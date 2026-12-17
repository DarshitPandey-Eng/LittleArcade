-- =============================================================================
-- Little Arcade — online rooms for "Name Them All"
-- =============================================================================
-- HOW TO RUN: Supabase dashboard -> SQL Editor -> New query -> paste this ENTIRE
-- file -> Run. If the editor warns about "destructive operations" (DROP), that
-- is expected: step 1 removes the older Tic-Tac-Toe / Wordle / Wavelength room
-- tables and functions. It is safe to re-run this file at any time (it rebuilds
-- everything, so any rooms that exist at that moment are deleted).
--
-- ALSO REQUIRED: Authentication -> Sign In / Providers -> turn ON "Anonymous
-- sign-ins". The site signs players in anonymously so nobody needs an account.
-- =============================================================================

-- 1) Remove every older Little Arcade table and function -----------------------
drop table if exists public.arcade_secrets cascade;
drop table if exists public.arcade_rooms cascade;
drop table if exists public.arcade_topics cascade;
drop function if exists public.arcade_words();
drop function if exists public.arcade_new_state(text);
drop function if exists public.arcade_word_feedback(text, text);
drop function if exists public.arcade_action(uuid, text, text);
drop function if exists public.create_arcade_room(text, text);
drop function if exists public.create_arcade_room(text);
drop function if exists public.join_arcade_room(text, text);
drop function if exists public.arcade_snapshot(uuid);
drop function if exists public.arcade_start(uuid);
drop function if exists public.arcade_submit(uuid, text);
drop function if exists public.arcade_norm(text);
drop function if exists public.arcade_close_if_due(uuid);

-- 2) Tables --------------------------------------------------------------------
-- Topics and their accepted answers live ONLY on the server. Each answer is a
-- JSON array: the first text is the name shown to players, the rest are
-- alternative spellings that are also accepted, e.g. ["Eggplant","Aubergine"].
create table public.arcade_topics (
    id      integer generated always as identity primary key,
    title   text  not null,
    prompt  text  not null,
    answers jsonb not null check (jsonb_typeof(answers) = 'array' and jsonb_array_length(answers) >= 5)
);

-- One row per room. member_ids = who may read it (host first, 8 players max).
-- state = everything the players see: phase, topic, found answers, scores.
create table public.arcade_rooms (
    id         uuid primary key default gen_random_uuid(),
    code       text not null unique check (code ~ '^[A-F0-9]{8}$'),
    host_id    uuid not null,
    member_ids uuid[] not null check (cardinality(member_ids) between 1 and 8),
    state      jsonb not null,
    ends_at    timestamptz,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);
create index arcade_rooms_updated_idx on public.arcade_rooms (updated_at);

-- 3) Security: browsers can only READ rooms they belong to ----------------------
alter table public.arcade_topics enable row level security;
alter table public.arcade_rooms  enable row level security;
revoke all on public.arcade_topics from anon, authenticated;
revoke all on public.arcade_rooms  from anon, authenticated;
grant select on public.arcade_rooms to authenticated;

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
    select * into r from public.arcade_rooms where id = p_room;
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
    if not found then return jsonb_build_object('result', 'wrong'); end if;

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

-- 13) Topics and answers --------------------------------------------------------------
-- To add your own topic later, run an INSERT like the ones below in the SQL Editor
-- (do NOT re-run this whole file just to add a topic):
--   insert into public.arcade_topics(title, prompt, answers) values
--     ('Ice cream flavors', 'Name every ice cream flavor', $topic$[["Vanilla"],["Chocolate"],["Strawberry"],["Mint chocolate chip","Mint choc chip"],["Pistachio"]]$topic$::jsonb);

insert into public.arcade_topics(title, prompt, answers) values
  ('Fruits', 'Name every fruit you can think of', $topic$[["Apple"],["Banana"],["Orange"],["Strawberry"],["Blueberry"],["Raspberry"],["Blackberry"],["Grape"],["Mango"],["Pineapple"],["Watermelon"],["Cantaloupe"],["Honeydew"],["Peach"],["Pear"],["Plum"],["Cherry"],["Lemon"],["Lime"],["Grapefruit"],["Kiwi"],["Papaya"],["Guava"],["Pomegranate"],["Fig"],["Apricot"],["Coconut"],["Avocado"],["Lychee"],["Dragon fruit","Pitaya","Dragonfruit"],["Passion fruit","Passionfruit"],["Nectarine"],["Tangerine","Mandarin","Clementine","Satsuma"],["Cranberry"],["Date"],["Persimmon"],["Jackfruit"],["Starfruit","Star fruit","Carambola"],["Tamarind"],["Gooseberry"],["Mulberry"],["Currant"],["Melon"],["Custard apple","Sitaphal","Sugar apple"],["Chikoo","Sapota","Sapodilla"],["Jamun","Java plum"],["Rambutan"],["Durian"],["Mangosteen"],["Quince"],["Elderberry"],["Boysenberry"],["Pomelo","Shaddock"],["Plantain"],["Kumquat"],["Amla","Indian gooseberry"],["Soursop"],["Longan"],["Breadfruit"],["Ugli fruit"],["Cloudberry"]]$topic$::jsonb);

insert into public.arcade_topics(title, prompt, answers) values
  ('Animals', 'Name as many animals as you can', $topic$[["Dog"],["Cat"],["Horse"],["Cow"],["Pig"],["Sheep"],["Goat"],["Chicken"],["Duck"],["Goose"],["Rabbit"],["Elephant"],["Lion"],["Tiger"],["Bear"],["Wolf"],["Fox"],["Deer"],["Monkey"],["Gorilla"],["Giraffe"],["Zebra"],["Hippopotamus","Hippo"],["Rhinoceros","Rhino"],["Kangaroo"],["Koala"],["Panda"],["Camel"],["Leopard"],["Cheetah"],["Crocodile"],["Alligator"],["Snake"],["Lizard"],["Turtle"],["Tortoise"],["Frog"],["Toad"],["Dolphin"],["Whale"],["Shark"],["Octopus"],["Penguin"],["Eagle"],["Owl"],["Parrot"],["Squirrel"],["Mouse"],["Rat"],["Bat"],["Hedgehog"],["Otter"],["Seal"],["Walrus"],["Jaguar"],["Buffalo"],["Donkey"],["Peacock"],["Crow"],["Pigeon"],["Swan"],["Bee"],["Ant"],["Butterfly"],["Spider"],["Fish"],["Hawk"],["Falcon"],["Flamingo"],["Ostrich"],["Lynx"],["Moose"],["Reindeer"],["Bison"],["Hyena"],["Meerkat"],["Sloth"],["Armadillo"],["Raccoon"],["Skunk"],["Beaver"],["Chameleon"],["Cobra"],["Python"],["Jellyfish"],["Crab"],["Lobster"],["Starfish"],["Seahorse"],["Squid"],["Hamster"],["Ferret"],["Chimpanzee"],["Orangutan"],["Baboon"],["Antelope"],["Gazelle"],["Warthog"],["Platypus"],["Wombat"],["Dingo"],["Llama"],["Alpaca"],["Yak"],["Mule"],["Turkey"],["Parakeet"],["Sparrow"],["Woodpecker"],["Pelican"],["Vulture"],["Cockroach"],["Mosquito"],["Fly"],["Scorpion"],["Snail"],["Worm"],["Wasp"],["Dragonfly"],["Grasshopper"],["Ladybug"],["Salmon"],["Tuna"],["Goldfish"],["Stingray"],["Manatee"],["Narwhal"],["Orca"],["Puma"],["Cougar"],["Panther"],["Mongoose"],["Tapir"],["Porcupine"],["Weasel"]]$topic$::jsonb);

insert into public.arcade_topics(title, prompt, answers) values
  ('European countries', 'Name every country in Europe', $topic$[["Albania"],["Andorra"],["Austria"],["Belarus"],["Belgium"],["Bosnia and Herzegovina","Bosnia"],["Bulgaria"],["Croatia"],["Cyprus"],["Czech Republic","Czechia"],["Denmark"],["Estonia"],["Finland"],["France"],["Germany"],["Greece"],["Hungary"],["Iceland"],["Ireland"],["Italy"],["Kosovo"],["Latvia"],["Liechtenstein"],["Lithuania"],["Luxembourg"],["Malta"],["Moldova"],["Monaco"],["Montenegro"],["Netherlands","The Netherlands","Holland"],["North Macedonia","Macedonia"],["Norway"],["Poland"],["Portugal"],["Romania"],["Russia"],["San Marino"],["Serbia"],["Slovakia"],["Slovenia"],["Spain"],["Sweden"],["Switzerland"],["Ukraine"],["United Kingdom","UK","Great Britain","Britain","England"],["Vatican City","Vatican","Holy See"]]$topic$::jsonb);

insert into public.arcade_topics(title, prompt, answers) values
  ('Asian countries', 'Name every country in Asia', $topic$[["Afghanistan"],["Armenia"],["Azerbaijan"],["Bahrain"],["Bangladesh"],["Bhutan"],["Brunei"],["Cambodia"],["China"],["Georgia"],["India"],["Indonesia"],["Iran"],["Iraq"],["Israel"],["Japan"],["Jordan"],["Kazakhstan"],["Kuwait"],["Kyrgyzstan"],["Laos"],["Lebanon"],["Malaysia"],["Maldives"],["Mongolia"],["Myanmar","Burma"],["Nepal"],["North Korea"],["Oman"],["Pakistan"],["Palestine"],["Philippines"],["Qatar"],["Saudi Arabia"],["Singapore"],["South Korea"],["Sri Lanka"],["Syria"],["Taiwan"],["Tajikistan"],["Thailand"],["Timor-Leste","East Timor","Timor Leste"],["Turkey","Turkiye"],["Turkmenistan"],["United Arab Emirates","UAE","Emirates"],["Uzbekistan"],["Vietnam"],["Yemen"]]$topic$::jsonb);

insert into public.arcade_topics(title, prompt, answers) values
  ('Vegetables', 'Name every vegetable you can think of', $topic$[["Potato"],["Tomato"],["Onion"],["Garlic"],["Carrot"],["Cabbage"],["Cauliflower"],["Broccoli"],["Spinach"],["Lettuce"],["Cucumber"],["Pumpkin"],["Zucchini","Courgette"],["Eggplant","Aubergine","Brinjal"],["Bell pepper","Capsicum","Sweet pepper"],["Chili","Chilli","Chili pepper","Green chilli","Chilli pepper"],["Pea"],["Green beans","French beans","String beans"],["Bean"],["Corn","Maize","Sweetcorn"],["Beetroot","Beet"],["Radish"],["Turnip"],["Celery"],["Asparagus"],["Mushroom"],["Okra","Lady finger","Ladyfinger","Bhindi"],["Bottle gourd","Lauki","Dudhi"],["Bitter gourd","Karela","Bitter melon"],["Ginger"],["Sweet potato","Yam"],["Kale"],["Leek"],["Spring onion","Scallion","Green onion"],["Artichoke"],["Brussels sprouts","Brussels sprout"],["Parsnip"],["Squash"],["Cassava"],["Fenugreek"],["Drumstick"],["Arugula"],["Bok choy","Pak choi"],["Fennel"],["Kohlrabi"],["Rhubarb"],["Watercress"],["Endive"],["Collard greens"],["Taro","Arbi"],["Ridge gourd","Turai"],["Snake gourd","Padwal"],["Swiss chard"],["Rutabaga"],["Mustard greens","Sarson"]]$topic$::jsonb);

insert into public.arcade_topics(title, prompt, answers) values
  ('Sports', 'Name every sport you can think of', $topic$[["Soccer","Football"],["American football","Gridiron","NFL"],["Basketball"],["Cricket"],["Tennis"],["Baseball"],["Rugby"],["Golf"],["Field hockey","Hockey"],["Ice hockey"],["Volleyball"],["Badminton"],["Table tennis","Ping pong","Pingpong"],["Swimming"],["Athletics","Track and field","Running"],["Boxing"],["Wrestling"],["Judo"],["Karate"],["Taekwondo"],["Archery"],["Cycling"],["Gymnastics"],["Skiing"],["Snowboarding"],["Surfing"],["Skateboarding"],["Rowing"],["Sailing"],["Fencing"],["Weightlifting","Powerlifting"],["Handball"],["Polo"],["Squash"],["Kabaddi"],["Kho kho","Kho-kho"],["Netball"],["Lacrosse"],["Diving"],["Triathlon"],["Marathon"],["Climbing","Rock climbing"],["Bowling","Ten-pin bowling"],["Darts"],["Snooker","Pool","Billiards"],["Horse racing"],["Formula 1","F1","Motor racing","Formula one"],["Mixed martial arts","MMA"],["Sumo"],["Curling"],["Water polo"],["Canoeing","Kayaking"],["Equestrian","Horse riding","Show jumping"],["Skating"],["Figure skating"],["Bobsled"],["Biathlon"],["Pentathlon"],["Decathlon"],["Javelin"],["Shot put"],["High jump"],["Long jump"],["Hurdles"],["Pickleball"],["Ultimate frisbee"],["Parkour"],["Bodybuilding"],["Paragliding"],["Hiking"],["Kickboxing"],["Sepak takraw"],["Gaelic football"],["Hurling"],["Softball"]]$topic$::jsonb);

insert into public.arcade_topics(title, prompt, answers) values
  ('Colors', 'Name every color you can think of', $topic$[["Red"],["Orange"],["Yellow"],["Green"],["Blue"],["Purple"],["Pink"],["Brown"],["Black"],["White"],["Gray","Grey"],["Violet"],["Indigo"],["Turquoise"],["Teal"],["Cyan"],["Magenta"],["Maroon"],["Navy","Navy blue"],["Beige"],["Gold"],["Silver"],["Lavender"],["Lilac"],["Mint"],["Olive"],["Coral"],["Peach"],["Salmon"],["Crimson"],["Scarlet"],["Amber"],["Ivory"],["Cream"],["Khaki"],["Tan"],["Burgundy"],["Fuchsia"],["Aqua"],["Lime"],["Mustard"],["Rose"],["Bronze"],["Copper"],["Charcoal"],["Azure"],["Cobalt"],["Emerald"],["Ruby"],["Sapphire"],["Rust"],["Lemon"],["Plum"],["Mauve"],["Periwinkle"],["Chartreuse"],["Taupe"],["Sienna"],["Vermilion"],["Saffron"],["Sky blue"],["Royal blue"],["Forest green"],["Hot pink"],["Ochre"],["Sepia"],["Ebony"],["Jade"]]$topic$::jsonb);

insert into public.arcade_topics(title, prompt, answers) values
  ('Car brands', 'Name every car brand you can think of', $topic$[["Toyota"],["Honda"],["Ford"],["Chevrolet","Chevy"],["BMW"],["Mercedes-Benz","Mercedes","Benz","Mercedes Benz"],["Audi"],["Volkswagen","VW"],["Porsche"],["Ferrari"],["Lamborghini"],["Maserati"],["Bentley"],["Rolls-Royce","Rolls Royce"],["Jaguar"],["Land Rover","Landrover"],["Mini"],["Aston Martin"],["McLaren"],["Tesla"],["Nissan"],["Mazda"],["Subaru"],["Suzuki"],["Mitsubishi"],["Lexus"],["Hyundai"],["Kia"],["Volvo"],["Peugeot"],["Renault"],["Citroën","Citroen"],["Fiat"],["Alfa Romeo"],["Skoda","Škoda"],["Seat"],["Dodge"],["Jeep"],["Chrysler"],["Cadillac"],["Buick"],["GMC"],["Lincoln"],["Tata"],["Mahindra"],["Bugatti"],["Genesis"],["Opel"],["Dacia"],["Lotus"],["Pagani"],["MG"],["BYD"],["Rivian"],["Lucid"],["Infiniti"],["Acura"],["Ram"],["Saab"],["Datsun"],["Isuzu"],["Daihatsu"],["Maruti Suzuki","Maruti"],["Polestar"],["Koenigsegg"],["Hummer"],["Pontiac"],["Oldsmobile"],["Plymouth"],["Mercury"],["Daewoo"],["SsangYong"],["Proton"],["Perodua"],["Geely"],["Chery"],["Great Wall"],["Haval"],["NIO"]]$topic$::jsonb);

insert into public.arcade_topics(title, prompt, answers) values
  ('Body parts', 'Name every part of the body', $topic$[["Head"],["Hair"],["Face"],["Eye"],["Ear"],["Nose"],["Mouth"],["Lip"],["Tongue"],["Tooth","Teeth"],["Neck"],["Shoulder"],["Arm"],["Elbow"],["Wrist"],["Hand"],["Finger"],["Thumb"],["Palm"],["Nail","Fingernail","Toenail"],["Chest"],["Back"],["Stomach","Belly","Tummy","Abdomen"],["Waist"],["Hip"],["Leg"],["Thigh"],["Knee"],["Shin"],["Calf"],["Ankle"],["Foot","Feet"],["Toe"],["Heel"],["Heart"],["Brain"],["Lung"],["Liver"],["Kidney"],["Skin"],["Bone"],["Muscle"],["Spine"],["Rib"],["Skull"],["Chin"],["Cheek"],["Forehead"],["Eyebrow"],["Eyelash"],["Jaw"],["Throat"],["Navel","Belly button","Bellybutton"],["Armpit"],["Knuckle"],["Nostril"],["Eyelid"],["Pupil"],["Gum"],["Tonsil"],["Spleen"],["Pancreas"],["Bladder"],["Intestine"],["Colon"],["Appendix"],["Esophagus"],["Windpipe"],["Artery"],["Vein"],["Tendon"],["Ligament"],["Cartilage"],["Pelvis"],["Collarbone"],["Shoulder blade"],["Temple"],["Earlobe"],["Sole"],["Instep"],["Fist"],["Bicep"],["Tricep"],["Abs"],["Buttocks"],["Groin"],["Scalp"]]$topic$::jsonb);

insert into public.arcade_topics(title, prompt, answers) values
  ('Musical instruments', 'Name every musical instrument', $topic$[["Piano"],["Guitar","Acoustic guitar","Electric guitar"],["Violin"],["Drums"],["Flute"],["Trumpet"],["Saxophone","Sax"],["Clarinet"],["Cello"],["Harp"],["Trombone"],["Tuba"],["Oboe"],["Bassoon"],["Viola"],["Double bass","Contrabass","Upright bass"],["Bass guitar","Bass"],["Synthesizer","Synth","Keyboard"],["Accordion"],["Harmonica"],["Banjo"],["Ukulele"],["Mandolin"],["Xylophone"],["Tambourine"],["Triangle"],["Cymbals"],["Organ"],["Harpsichord"],["Bagpipes","Bagpipe"],["Sitar"],["Tabla"],["Harmonium"],["Sarod"],["Santoor"],["Veena"],["Dholak"],["Mridangam"],["Bansuri"],["Shehnai"],["Maracas"],["Bongo"],["Congas","Conga"],["Didgeridoo"],["Recorder"],["Piccolo"],["French horn","Horn"],["Cornet"],["Kazoo"],["Marimba"],["Glockenspiel"],["Bugle"],["Cowbell"],["Castanets"],["Zither"],["Lute"],["Lyre"],["Pan flute","Panpipes","Pan pipes"],["Timpani"],["Steel drum","Steelpan"],["Theremin"],["Dhol"],["Ektara"],["Tanpura"],["Sarangi"],["Oud"],["Balalaika"],["Bongos"],["Celesta"],["Fiddle"],["Gong"],["Flugelhorn"],["Euphonium"],["Sousaphone"],["Melodica"],["Ocarina"],["Djembe"],["Cajon"],["Koto"],["Shamisen"],["Erhu"],["Pipa"],["Kalimba"],["Hurdy-gurdy"]]$topic$::jsonb);

insert into public.arcade_topics(title, prompt, answers) values
  ('Kitchen items', 'Name everything you''d find in a kitchen', $topic$[["Spoon"],["Fork"],["Knife"],["Plate"],["Bowl"],["Cup"],["Mug"],["Glass"],["Pot"],["Pan","Frying pan"],["Kettle"],["Toaster"],["Blender"],["Microwave"],["Oven"],["Stove","Cooker","Hob","Cooktop"],["Fridge","Refrigerator"],["Freezer"],["Dishwasher"],["Sink"],["Cutting board","Chopping board"],["Rolling pin","Belan"],["Whisk"],["Ladle"],["Spatula"],["Tongs"],["Colander","Strainer"],["Grater"],["Peeler"],["Can opener","Tin opener"],["Bottle opener"],["Corkscrew"],["Measuring cup"],["Measuring spoon"],["Mixing bowl"],["Baking tray","Baking sheet"],["Casserole"],["Teapot"],["Coffee maker","Coffee machine"],["Pressure cooker"],["Wok"],["Skillet"],["Saucepan"],["Sieve"],["Mortar and pestle","Mortar","Pestle"],["Apron"],["Oven mitt","Oven glove"],["Tea towel","Dish towel"],["Napkin"],["Chopsticks"],["Pitcher","Jug"],["Lid"],["Food processor"],["Stand mixer","Mixer"],["Rice cooker"],["Air fryer"],["Tawa"],["Kadai"],["Thermos"],["Tupperware"],["Paper towel","Kitchen roll"],["Trash can","Bin","Dustbin","Garbage can"],["Dish rack"],["Sponge"],["Scale"],["Kitchen scissors"],["Funnel"],["Ramekin"],["Tray"],["Basket"],["Cookbook"],["Timer"],["Salt shaker"],["Pepper mill"],["Cake pan"],["Muffin tin"],["Pizza cutter"],["Ice tray"],["Cleaver"],["Skewer"],["Steamer"],["Tiffin"],["Juicer"]]$topic$::jsonb);

insert into public.arcade_topics(title, prompt, answers) values
  ('Programming languages', 'Name every programming language', $topic$[["Python"],["JavaScript","JS"],["Java"],["C"],["C++","Cpp","C plus plus"],["C#","C sharp","Csharp"],["Go","Golang"],["Rust"],["Ruby"],["PHP"],["Swift"],["Kotlin"],["TypeScript","TS"],["Perl"],["R"],["MATLAB"],["Scala"],["Haskell"],["Lua"],["Dart"],["Objective-C","Objective C","ObjC"],["SQL"],["Bash","Shell","Shell script"],["Assembly","Assembler","ASM"],["COBOL"],["Fortran"],["Pascal"],["Lisp","Common Lisp"],["Scheme"],["Prolog"],["Erlang"],["Elixir"],["Clojure"],["F#","F sharp","Fsharp"],["Visual Basic","VB","VBA","VB.NET"],["Julia"],["Groovy"],["Ada"],["Delphi"],["Scratch"],["Zig"],["OCaml"],["Racket"],["Smalltalk"],["Solidity"],["VHDL"],["Verilog"],["Basic"],["Apex"],["ABAP"],["PowerShell"],["Awk"],["Tcl"],["Crystal"],["Nim"],["Elm"],["Dylan"],["D"],["Forth"],["APL"],["Brainfuck"],["LabVIEW"],["Logo"],["Eiffel"],["Haxe"],["Hack"],["Raku"],["Q#"],["Lean"],["Coq"],["Idris"],["Fish"],["Vala"]]$topic$::jsonb);

insert into public.arcade_topics(title, prompt, answers) values
  ('Indian states and union territories', 'Name every Indian state and union territory', $topic$[["Andhra Pradesh"],["Arunachal Pradesh"],["Assam"],["Bihar"],["Chhattisgarh"],["Goa"],["Gujarat"],["Haryana"],["Himachal Pradesh"],["Jharkhand"],["Karnataka"],["Kerala"],["Madhya Pradesh"],["Maharashtra"],["Manipur"],["Meghalaya"],["Mizoram"],["Nagaland"],["Odisha","Orissa"],["Punjab"],["Rajasthan"],["Sikkim"],["Tamil Nadu"],["Telangana"],["Tripura"],["Uttar Pradesh"],["Uttarakhand","Uttaranchal"],["West Bengal"],["Andaman and Nicobar Islands","Andaman and Nicobar","Andaman","Nicobar"],["Chandigarh"],["Dadra and Nagar Haveli and Daman and Diu","Dadra and Nagar Haveli","Daman and Diu","Daman","Diu","Dadra"],["Delhi","New Delhi","NCT of Delhi"],["Jammu and Kashmir","J&K","Kashmir","Jammu"],["Ladakh"],["Lakshadweep"],["Puducherry","Pondicherry"]]$topic$::jsonb);

-- 14) Check: this should show 13 topics ------------------------------------------------
select count(*) as topics_installed from public.arcade_topics;
