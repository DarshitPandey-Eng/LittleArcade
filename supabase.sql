-- Little Arcade multiplayer schema. Paste/execute this COMPLETE file in Supabase SQL Editor.
-- CREATE OR REPLACE functions and idempotent policies make it safe to rerun after a failed installation.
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

-- Shared 5-letter answer pool: kept identical to WORD_ANSWERS in script.js.
-- Re-running this CREATE OR REPLACE FUNCTION updates future online rounds.
create or replace function public.arcade_words()
returns text[] language sql immutable set search_path = '' as $words$
  select array[
    'ABOUT', 'ABOVE', 'ABUSE', 'ACTOR', 'ACUTE', 'ADAPT', 'ADMIT', 'ADOPT', 'ADULT', 'AFTER',
    'AGAIN', 'AGENT', 'AGILE', 'AGREE', 'AHEAD', 'AISLE', 'ALARM', 'ALBUM', 'ALERT', 'ALIEN',
    'ALIKE', 'ALIVE', 'ALLOW', 'ALONE', 'ALONG', 'ALTER', 'AMBER', 'AMONG', 'ANGEL', 'ANGER',
    'ANGLE', 'ANGRY', 'ANIME', 'ANKLE', 'ANNOY', 'APART', 'APPLE', 'ARENA', 'ARGUE', 'ARISE',
    'ARROW', 'ASIDE', 'ASSET', 'AUDIO', 'AVOID', 'AWAKE', 'AWARD', 'AWARE', 'BADGE', 'BAKER',
    'BASIC', 'BASIS', 'BATCH', 'BATON', 'BEACH', 'BEGIN', 'BEING', 'BELLY', 'BELOW', 'BENCH',
    'BERRY', 'BIRTH', 'BLACK', 'BLADE', 'BLAME', 'BLANK', 'BLAST', 'BLEND', 'BLESS', 'BLIND',
    'BLOCK', 'BLOOM', 'BLOWN', 'BLUES', 'BLUFF', 'BLUNT', 'BOARD', 'BONUS', 'BOOST', 'BOOTH',
    'BOUND', 'BRAIN', 'BRAND', 'BRAVE', 'BREAD', 'BREAK', 'BREED', 'BRICK', 'BRIEF', 'BRING',
    'BROAD', 'BROKE', 'BROWN', 'BRUSH', 'BUILD', 'BUILT', 'BUNCH', 'BURST', 'BUYER', 'CABIN',
    'CABLE', 'CAMEL', 'CANAL', 'CANDY', 'CAPER', 'CARGO', 'CARRY', 'CATCH', 'CAUSE', 'CHAIN',
    'CHAIR', 'CHALK', 'CHAMP', 'CHARM', 'CHART', 'CHASE', 'CHEAP', 'CHEER', 'CHESS', 'CHEST',
    'CHIEF', 'CHILD', 'CHILL', 'CHIPS', 'CHOIR', 'CHOSE', 'CHUNK', 'CIVIC', 'CLAIM', 'CLASS',
    'CLEAN', 'CLEAR', 'CLERK', 'CLICK', 'CLIMB', 'CLOSE', 'CLOTH', 'CLOUD', 'CLOWN', 'COACH',
    'COAST', 'COLOR', 'COMET', 'COMIC', 'CORAL', 'COUNT', 'COURT', 'COVER', 'CRACK', 'CRAFT',
    'CRANE', 'CRASH', 'CRAZY', 'CREAM', 'CREEK', 'CRIME', 'CRISP', 'CROSS', 'CROWD', 'CROWN',
    'CRUSH', 'CURVE', 'CYCLE', 'DAILY', 'DAIRY', 'DANCE', 'DEBUT', 'DECAY', 'DELAY', 'DEPTH',
    'DEVIL', 'DIARY', 'DIGIT', 'DINER', 'DIVER', 'DOING', 'DOUBT', 'DOZEN', 'DRAFT', 'DRAIN',
    'DRAMA', 'DRAWN', 'DREAM', 'DRESS', 'DRIFT', 'DRINK', 'DRIVE', 'DROWN', 'DRUMS', 'DRUNK',
    'DUSTY', 'EAGER', 'EARLY', 'EARTH', 'EASEL', 'EATEN', 'EERIE', 'EIGHT', 'ELBOW', 'ELDER',
    'ELECT', 'ELITE', 'EMPTY', 'ENEMY', 'ENJOY', 'ENTER', 'ENTRY', 'EQUAL', 'ERROR', 'ESSAY',
    'EVENT', 'EVERY', 'EXACT', 'EXIST', 'EXTRA', 'FABLE', 'FACED', 'FACTS', 'FAIRY', 'FAITH',
    'FALSE', 'FANCY', 'FATAL', 'FAVOR', 'FEAST', 'FENCE', 'FEVER', 'FIBER', 'FIELD', 'FIERY',
    'FIFTH', 'FIGHT', 'FILES', 'FINAL', 'FINCH', 'FIRST', 'FIXED', 'FLAIR', 'FLAKE', 'FLAME',
    'FLASH', 'FLEET', 'FLESH', 'FLOAT', 'FLOOD', 'FLOOR', 'FLOUR', 'FLUID', 'FOCUS', 'FORCE',
    'FORGE', 'FORTH', 'FOUND', 'FRAME', 'FRESH', 'FRONT', 'FROST', 'FROZE', 'FRUIT', 'FULLY',
    'FUNNY', 'GAMES', 'GATES', 'GAUGE', 'GEESE', 'GENIE', 'GENRE', 'GHOST', 'GIANT', 'GIVEN',
    'GLARE', 'GLASS', 'GLEAM', 'GLIDE', 'GLOBE', 'GLORY', 'GLOVE', 'GOOSE', 'GRACE', 'GRADE',
    'GRAIN', 'GRAND', 'GRANT', 'GRAPE', 'GRAPH', 'GRASS', 'GRAVY', 'GREAT', 'GREEN', 'GRIEF',
    'GRILL', 'GRIND', 'GRINS', 'GROUP', 'GROVE', 'GUARD', 'GUESS', 'GUEST', 'GUIDE', 'GUILD',
    'GUILT', 'HABIT', 'HANDS', 'HANDY', 'HAPPY', 'HARDY', 'HARSH', 'HASTE', 'HATCH', 'HATED',
    'HAVEN', 'HAZEL', 'HEARD', 'HEART', 'HEAVY', 'HELLO', 'HENCE', 'HERBS', 'HIKER', 'HILLS',
    'HINGE', 'HINTS', 'HIRED', 'HOBBY', 'HOLLY', 'HOMES', 'HONEY', 'HONOR', 'HOOKS', 'HOPES',
    'HORSE', 'HOTEL', 'HOUSE', 'HOVER', 'HUMAN', 'HUMOR', 'HURRY', 'HURTS', 'ICONS', 'IDEAL',
    'IMAGE', 'IMPLY', 'INBOX', 'INDEX', 'INFER', 'INNER', 'INPUT', 'ISSUE', 'ITEMS', 'IVORY',
    'JELLY', 'JEWEL', 'JOINT', 'JOKER', 'JOLLY', 'JUDGE', 'JUICE', 'JUMPS', 'KAYAK', 'KEEPS',
    'KICKS', 'KINDS', 'KINGS', 'KITES', 'KNEEL', 'KNIFE', 'KNOCK', 'KNOWN', 'LABEL', 'LABOR',
    'LACKS', 'LADEN', 'LAKES', 'LARGE', 'LASER', 'LATER', 'LAUGH', 'LAYER', 'LEADS', 'LEAFY',
    'LEAKS', 'LEAPS', 'LEARN', 'LEAST', 'LEAVE', 'LEDGE', 'LEMON', 'LEVEL', 'LEVER', 'LIGHT',
    'LILAC', 'LIMIT', 'LINEN', 'LINKS', 'LIONS', 'LITER', 'LIVED', 'LIVER', 'LOCAL', 'LOGIC',
    'LOOSE', 'LOVED', 'LOVER', 'LUCKY', 'LUNAR', 'LUNCH', 'LYRIC', 'MAGIC', 'MAJOR', 'MAKER',
    'MAKES', 'MANGO', 'MAPLE', 'MARCH', 'MATCH', 'MAYBE', 'MEALS', 'MEANT', 'MEDIA', 'MERGE',
    'MERIT', 'MERRY', 'METAL', 'METER', 'MICRO', 'MIDST', 'MIGHT', 'MILES', 'MINDS', 'MINER',
    'MINUS', 'MIXED', 'MODEL', 'MOIST', 'MOLAR', 'MONEY', 'MONTH', 'MOODY', 'MORAL', 'MOTOR',
    'MOUNT', 'MOUSE', 'MOVER', 'MOVIE', 'MUDDY', 'MURAL', 'MUSIC', 'NAKED', 'NAMES', 'NAVAL',
    'NEEDS', 'NERVE', 'NEVER', 'NEWER', 'NICHE', 'NIGHT', 'NOBLE', 'NOISE', 'NORTH', 'NOTED',
    'NOTES', 'NOVEL', 'NURSE', 'OCCUR', 'OCEAN', 'OFFER', 'OFTEN', 'OLIVE', 'ONION', 'OPERA',
    'ORBIT', 'ORDER', 'ORGAN', 'OTHER', 'OUGHT', 'OUTER', 'OWNER', 'OZONE', 'PACED', 'PAGES',
    'PAINT', 'PALER', 'PANEL', 'PANIC', 'PAPER', 'PARKS', 'PARTS', 'PARTY', 'PATCH', 'PAUSE',
    'PEACH', 'PEARL', 'PEDAL', 'PENNY', 'PERCH', 'PHASE', 'PHONE', 'PIANO', 'PIECE', 'PILOT',
    'PITCH', 'PIXEL', 'PIZZA', 'PLACE', 'PLAIN', 'PLANE', 'PLANT', 'PLATE', 'PLAZA', 'PLEAD',
    'PLEAS', 'PLIED', 'PLUCK', 'PLUMB', 'PLUME', 'POEMS', 'POETS', 'POINT', 'POLAR', 'PONDS',
    'PORCH', 'POSED', 'POUND', 'POWER', 'PRESS', 'PRICE', 'PRIDE', 'PRIME', 'PRINT', 'PRIOR',
    'PRIZE', 'PROBE', 'PROOF', 'PROUD', 'PROVE', 'PULSE', 'PUNCH', 'PUPIL', 'PURSE', 'QUART',
    'QUEEN', 'QUEST', 'QUEUE', 'QUICK', 'QUIET', 'QUITE', 'QUOTA', 'RACES', 'RACKS', 'RADIO',
    'RAINY', 'RAISE', 'RALLY', 'RANCH', 'RANGE', 'RAPID', 'RATIO', 'REACH', 'REACT', 'READY',
    'REALM', 'REBEL', 'REFER', 'RELAX', 'RELAY', 'RENTS', 'REPLY', 'RERUN', 'RESET', 'RIDER',
    'RIDGE', 'RIGHT', 'RINGS', 'RIPEN', 'RISEN', 'RISES', 'RISKY', 'RIVAL', 'RIVER', 'ROADS',
    'ROAST', 'ROBOT', 'ROCKS', 'ROLES', 'ROMAN', 'ROOMS', 'ROOTS', 'ROUGH', 'ROUND', 'ROYAL',
    'RUGBY', 'RULER', 'RURAL', 'SADLY', 'SAINT', 'SALAD', 'SALES', 'SALON', 'SALTY', 'SANDY',
    'SATIN', 'SAUCE', 'SAVED', 'SCALE', 'SCARY', 'SCENE', 'SCENT', 'SCOOP', 'SCOPE', 'SCORE',
    'SCOUT', 'SCRAP', 'SCREW', 'SEATS', 'SEEDS', 'SEEMS', 'SENSE', 'SERVE', 'SETUP', 'SEVEN',
    'SHADE', 'SHAKE', 'SHAPE', 'SHARE', 'SHARP', 'SHEEP', 'SHEET', 'SHELL', 'SHIFT', 'SHINE',
    'SHIRT', 'SHOCK', 'SHOES', 'SHOOT', 'SHORE', 'SHORT', 'SHOWN', 'SIGHT', 'SIGNS', 'SILLY',
    'SINCE', 'SIREN', 'SITES', 'SIXTH', 'SIZED', 'SIZES', 'SKATE', 'SKIES', 'SKILL', 'SLATE',
    'SLEEP', 'SLICE', 'SLIDE', 'SLOPE', 'SMALL', 'SMART', 'SMELL', 'SMILE', 'SMOKE', 'SNACK',
    'SNAKE', 'SNEAK', 'SNOOP', 'SOCKS', 'SOLAR', 'SOLID', 'SOLVE', 'SONGS', 'SORRY', 'SOUND',
    'SOUTH', 'SPACE', 'SPARE', 'SPARK', 'SPEAK', 'SPEED', 'SPELL', 'SPEND', 'SPICE', 'SPICY',
    'SPIKE', 'SPILL', 'SPINE', 'SPLIT', 'SPOIL', 'SPOKE', 'SPOON', 'SPORT', 'SPRAY', 'SQUAD',
    'SQUAT', 'STACK', 'STAGE', 'STAIR', 'STAKE', 'STAND', 'STARK', 'STARS', 'START', 'STATE',
    'STEAK', 'STEAL', 'STEAM', 'STEEL', 'STEEP', 'STICK', 'STIFF', 'STILL', 'STOCK', 'STOLE',
    'STOMP', 'STONE', 'STOOD', 'STORE', 'STORM', 'STORY', 'STRAP', 'STRAW', 'STRIP', 'STUCK',
    'STUFF', 'STYLE', 'SUGAR', 'SUNNY', 'SUPER', 'SURGE', 'SWAMP', 'SWARM', 'SWEAR', 'SWEET',
    'SWEPT', 'SWIFT', 'SWING', 'SWIRL', 'SWORD', 'TABLE', 'TAKEN', 'TALKS', 'TANGO', 'TASTE',
    'TAXES', 'TEACH', 'TEAMS', 'TEARS', 'TEMPO', 'TENDS', 'TENSE', 'THANK', 'THEME', 'THICK',
    'THIEF', 'THING', 'THINK', 'THORN', 'THOSE', 'THREE', 'THROW', 'THUMB', 'TIDAL', 'TIGER',
    'TIGHT', 'TILES', 'TIMER', 'TIMES', 'TIRED', 'TITLE', 'TOAST', 'TODAY', 'TOKEN', 'TOOLS',
    'TOOTH', 'TOPIC', 'TOTAL', 'TOUCH', 'TOUGH', 'TOWER', 'TOWNS', 'TRACE', 'TRACK', 'TRADE',
    'TRAIL', 'TRAIN', 'TRIAL', 'TRIBE', 'TRICK', 'TRIED', 'TRIPS', 'TRUCK', 'TRULY', 'TRUNK',
    'TRUST', 'TULIP', 'TUNED', 'TWICE', 'TWINS', 'TWIST', 'UNCLE', 'UNDER', 'UNFIT', 'UNION',
    'UNITE', 'UNITY', 'UNTIL', 'UPPER', 'UPSET', 'URBAN', 'USAGE', 'USUAL', 'VALID', 'VALUE',
    'VALVE', 'VAPOR', 'VAULT', 'VENOM', 'VENUE', 'VERGE', 'VERSE', 'VESTS', 'VIDEO', 'VIEWS',
    'VIGOR', 'VINYL', 'VIRUS', 'VITAL', 'VIVID', 'VOICE', 'VOTER', 'VOWEL', 'WAGES', 'WAIST',
    'WAITS', 'WALKS', 'WALLS', 'WANTS', 'WASTE', 'WATCH', 'WATER', 'WAVES', 'WEARY', 'WEIGH',
    'WEIRD', 'WHEAT', 'WHEEL', 'WHERE', 'WHILE', 'WHIRL', 'WHITE', 'WHOLE', 'WHOSE', 'WIDER',
    'WIDTH', 'WIELD', 'WINDS', 'WINES', 'WINGS', 'WIPER', 'WIRED', 'WISER', 'WITCH', 'WOMAN',
    'WOMEN', 'WOODS', 'WORLD', 'WORRY', 'WORSE', 'WORTH', 'WOUND', 'WRAPS', 'WRIST', 'WRITE',
    'WRONG', 'YACHT', 'YARDS', 'YEARS', 'YEAST', 'YIELD', 'YOUNG', 'YOUTH', 'ZEBRA', 'ZESTY',
    'ZONAL', 'ZONES'
  ]::text[];
$words$;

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
returns jsonb language plpgsql immutable set search_path = '' as $word_feedback$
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
$word_feedback$;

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
