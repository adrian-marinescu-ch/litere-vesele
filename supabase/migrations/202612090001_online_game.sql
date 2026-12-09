-- Dedicated Supabase project; no private schema exposed through the Data API.
begin;
create schema lv_private;
revoke all on schema lv_private from public, anon, authenticated;
create table lv_private.profiles (
 id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users(id) on delete cascade,
 nickname text not null unique, avatar text not null check (avatar in ('fox','owl','panda','cat','dragon','rabbit')),
 visible boolean not null default false, authorization_version text not null default 'v1',
 authorized_at timestamptz not null default now(), created_at timestamptz not null default now()
);
create index lv_profiles_owner on lv_private.profiles(owner_id);
create table lv_private.questions (
 language text not null check(language in ('ro','en')), id text not null,
 difficulty int not null check(difficulty between 1 and 5),
 payload jsonb not null check(jsonb_typeof(payload)='object' and payload->>'type' in ('single','multiple','spelling') and payload ? 'prompt' and payload ? 'explanation' and payload ? 'category'),
 primary key(language,id)
);
create table lv_private.progress (
 profile_id uuid references lv_private.profiles(id) on delete cascade, language text check(language in ('ro','en')),
 xp bigint not null default 0, level int not null default 1 check(level between 1 and 5),
 attempts int not null default 0, correct int not null default 0, streak int not null default 0,
 wrong_streak int not null default 0, best_streak int not null default 0, completed_rounds int not null default 0,
 perfect_rounds int not null default 0,
 primary key(profile_id,language)
);
create table lv_private.sessions (
 id uuid primary key default gen_random_uuid(), profile_id uuid not null references lv_private.profiles(id) on delete cascade,
 language text not null check(language in ('ro','en')), created_at timestamptz not null default now(),
 closed_at timestamptz, count int not null default 0 check(count between 0 and 10), correct int not null default 0,
 xp int not null default 0, pending_id text, pending_assisted boolean not null default false,
 issued_at timestamptz, foreign key(language,pending_id) references lv_private.questions(language,id)
);
create unique index lv_active_round on lv_private.sessions(profile_id,language) where closed_at is null;
create table lv_private.attempts (
 session_id uuid not null references lv_private.sessions(id) on delete cascade,
 ordinal int not null check(ordinal between 1 and 10), profile_id uuid not null references lv_private.profiles(id) on delete cascade,
 language text not null check(language in ('ro','en')), question_id text not null, category text not null,
 correct boolean not null, points int not null check(points between 0 and 53), ranked_points int not null check(ranked_points between 0 and points),
 assisted boolean not null, created_at timestamptz not null default now(), result jsonb not null,
 primary key(session_id,ordinal), foreign key(language,question_id) references lv_private.questions(language,id)
);
create index lv_attempts_profile_date on lv_private.attempts(profile_id,language,created_at);
create index lv_attempts_rank on lv_private.attempts(language,created_at,profile_id) where ranked_points>0;
alter table lv_private.profiles enable row level security;
alter table lv_private.questions enable row level security;
alter table lv_private.progress enable row level security;
alter table lv_private.sessions enable row level security;
alter table lv_private.attempts enable row level security;
revoke all on all tables in schema lv_private from public, anon, authenticated;

-- Every entry point checks ownership; a deleted account cannot reuse a stale JWT.
create function lv_private.actor() returns uuid language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid();
begin
 if u is null or not exists(select 1 from auth.users where id=u) then raise exception 'AUTH_REQUIRED'; end if;
 return u;
end $$;
create function lv_private.owned(p_profile uuid) returns lv_private.profiles language plpgsql security definer set search_path = '' as $$
declare p lv_private.profiles;
begin
 select * into p from lv_private.profiles where id=p_profile and owner_id=lv_private.actor() for update;
 if not found then raise exception 'PROFILE_NOT_FOUND'; end if;
 return p;
end $$;
create function lv_private.check_language(p_language text) returns void language plpgsql set search_path = '' as $$
begin
 if p_language is null or p_language not in ('ro','en') then raise exception 'INVALID_LANGUAGE'; end if;
end $$;
create function lv_private.public_question(q lv_private.questions) returns jsonb language sql stable set search_path = '' as $$
 select jsonb_strip_nulls(jsonb_build_object('id',q.id,'difficulty',q.difficulty,'type',q.payload->'type',
 'category',q.payload->'category','prompt',q.payload->'prompt','options',q.payload->'options','hint',q.payload->'hint'))
$$;
create function lv_private.progress_json(p lv_private.progress) returns jsonb language sql stable set search_path = '' as $$
 select jsonb_build_object('xp',p.xp,'level',p.level,'attempts',p.attempts,'correct',p.correct,'streak',p.streak,
 'bestStreak',p.best_streak,'completedRounds',p.completed_rounds,
 'badges',to_jsonb(array_remove(array[case when p.correct>=1 then 'first' end,case when p.best_streak>=5 then 'five' end,
 case when p.attempts>=25 then 'explorer' end,case when p.level>=5 then 'master' end,case when p.perfect_rounds>0 then 'perfect' end],null)))
$$;
create function public.lv_profiles() returns jsonb language sql security definer set search_path = '' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'nickname',p.nickname,'avatar',p.avatar,'visible',p.visible) order by p.created_at),'[]'::jsonb)
 from lv_private.profiles p where p.owner_id=lv_private.actor()
$$;
create function public.lv_create_profile(p_avatar text,p_authorized boolean) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid:=lv_private.actor(); p lv_private.profiles; n text;
begin
 if p_authorized is distinct from true then raise exception 'AUTHORIZATION_REQUIRED'; end if;
 if p_avatar is null or p_avatar not in ('fox','owl','panda','cat','dragon','rabbit') then raise exception 'INVALID_AVATAR'; end if;
 perform 1 from auth.users where id=u for update;
 if (select count(*) from lv_private.profiles where owner_id=u)>=5 then raise exception 'PROFILE_LIMIT'; end if;
 n:=p_avatar||'-'||substr(replace(gen_random_uuid()::text,'-',''),1,12);
 insert into lv_private.profiles(owner_id,nickname,avatar) values(u,n,p_avatar) returning * into p;
 return jsonb_build_object('id',p.id,'nickname',p.nickname,'avatar',p.avatar,'visible',p.visible);
end $$;
create function public.lv_visibility(p_profile uuid,p_visible boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
 perform lv_private.owned(p_profile);
 if p_visible is null then raise exception 'INVALID_VISIBILITY'; end if;
 update lv_private.profiles set visible=p_visible where id=p_profile;
end $$;
create function public.lv_delete_profile(p_profile uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
 perform lv_private.owned(p_profile);
 delete from lv_private.profiles where id=p_profile;
end $$;
create function public.lv_delete_account() returns void language plpgsql security definer set search_path = '' as $$
declare u uuid:=lv_private.actor();
begin
 delete from auth.users where id=u;
end $$;
create function public.lv_activity(p_profile uuid,p_language text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare p lv_private.progress; cats jsonb; days jsonb;
begin
 perform lv_private.owned(p_profile); perform lv_private.check_language(p_language);
 insert into lv_private.progress(profile_id,language) values(p_profile,p_language) on conflict do nothing;
 select * into p from lv_private.progress where profile_id=p_profile and language=p_language;
 select coalesce(jsonb_agg(to_jsonb(c) order by c.category),'[]'::jsonb) into cats from
 (select category,count(*) as attempts,count(*) filter(where correct) as correct from lv_private.attempts where profile_id=p_profile and language=p_language group by category) c;
 select coalesce(jsonb_agg(to_jsonb(d) order by d.day),'[]'::jsonb) into days from
 (select (created_at at time zone 'UTC')::date as day,count(*) as attempts,sum(points) as xp from lv_private.attempts
 where profile_id=p_profile and language=p_language and created_at>=now()-interval '7 days' group by 1) d;
 return jsonb_build_object('progress',lv_private.progress_json(p),'categories',cats,'days',days);
end $$;
create function public.lv_export(p_profile uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare p lv_private.profiles:=lv_private.owned(p_profile);
begin
 return jsonb_build_object('profile',to_jsonb(p)-'owner_id',
 'progress',(select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) from lv_private.progress x where profile_id=p.id),
 'sessions',(select coalesce(jsonb_agg(to_jsonb(s)-'pending_id'),'[]'::jsonb) from lv_private.sessions s where profile_id=p.id),
 'attempts',(select coalesce(jsonb_agg(to_jsonb(a)-'result'),'[]'::jsonb) from lv_private.attempts a where profile_id=p.id));
end $$;
create function public.lv_leaderboard(p_language text,p_period text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare cutoff timestamptz; rows jsonb;
begin
 perform lv_private.actor(); perform lv_private.check_language(p_language);
 case p_period
 when 'weekly' then cutoff:=date_trunc('week',now() at time zone 'UTC') at time zone 'UTC';
 when 'monthly' then cutoff:=date_trunc('month',now() at time zone 'UTC') at time zone 'UTC';
 when 'all' then cutoff:='-infinity'::timestamptz;
 else raise exception 'INVALID_PERIOD'; end case;
 select coalesce(jsonb_agg(to_jsonb(r) order by r.score desc,r.nickname),'[]'::jsonb) into rows from
 (select p.nickname,p.avatar,sum(a.ranked_points) as score from lv_private.attempts a
 join lv_private.profiles p on p.id=a.profile_id where p.visible and a.language=p_language and a.created_at>=cutoff and a.ranked_points>0
 group by p.id,p.nickname,p.avatar order by score desc,p.nickname limit 50) r;
 return rows;
end $$;
create function public.lv_next(p_profile uuid,p_language text,p_session uuid default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare p lv_private.progress; s lv_private.sessions; q lv_private.questions; day_start timestamptz;
begin
 perform lv_private.owned(p_profile); perform lv_private.check_language(p_language);
 insert into lv_private.progress(profile_id,language) values(p_profile,p_language) on conflict do nothing;
 select * into p from lv_private.progress where profile_id=p_profile and language=p_language;
 if p_session is not null then
   select * into s from lv_private.sessions where id=p_session and profile_id=p_profile and language=p_language;
   if not found then raise exception 'SESSION_NOT_FOUND'; end if;
   if s.count=10 then return jsonb_build_object('session',s.id,'finished',true,'count',s.count,'correct',s.correct,'xp',s.xp,'progress',lv_private.progress_json(p)); end if;
   if s.closed_at is not null or s.created_at<now()-interval '24 hours' then raise exception 'SESSION_EXPIRED'; end if;
 else
   update lv_private.sessions set closed_at=now(),pending_id=null where profile_id=p_profile and language=p_language and closed_at is null and created_at<now()-interval '24 hours';
   select * into s from lv_private.sessions where profile_id=p_profile and language=p_language and closed_at is null;
   if not found then
     if (select count(*) from lv_private.questions where language=p_language)<10 then raise exception 'BANK_NOT_READY'; end if;
     insert into lv_private.sessions(profile_id,language) values(p_profile,p_language) returning * into s;
   end if;
 end if;
 day_start:=date_trunc('day',now() at time zone 'UTC') at time zone 'UTC';
 if (select count(*) from lv_private.attempts where profile_id=p_profile and language=p_language and created_at>=day_start)>=120 then raise exception 'DAILY_LIMIT'; end if;
 if s.pending_id is null then
   select * into q from lv_private.questions b where b.language=p_language
   and not exists(select 1 from lv_private.attempts a where a.session_id=s.id and a.question_id=b.id)
   order by abs(b.difficulty-p.level),random() limit 1;
   if not found then raise exception 'BANK_NOT_READY'; end if;
   update lv_private.sessions set pending_id=q.id,pending_assisted=false,issued_at=now() where id=s.id returning * into s;
 else select * into q from lv_private.questions where language=p_language and id=s.pending_id;
 end if;
 return jsonb_build_object('session',s.id,'number',s.count+1,'count',s.count,'correct',s.correct,'xp',s.xp,
 'progress',lv_private.progress_json(p),'question',lv_private.public_question(q),'assisted',s.pending_assisted);
end $$;
create function public.lv_assist(p_profile uuid,p_session uuid,p_number int) returns jsonb language plpgsql security definer set search_path = '' as $$
declare s lv_private.sessions; q lv_private.questions; tiles jsonb;
begin
 perform lv_private.owned(p_profile);
 select * into s from lv_private.sessions where id=p_session and profile_id=p_profile and closed_at is null and created_at>=now()-interval '24 hours';
 if not found or p_number is distinct from s.count+1 or s.pending_id is null then raise exception 'QUESTION_NOT_ASSIGNED'; end if;
 select * into q from lv_private.questions where language=s.language and id=s.pending_id;
 if q.payload->>'type'<>'spelling' then raise exception 'NOT_SPELLING'; end if;
 update lv_private.sessions set pending_assisted=true where id=s.id;
 select jsonb_agg(letter order by random()) into tiles from unnest(string_to_array(normalize(q.payload->>'answer', NFC),null)) as letter;
 return coalesce(tiles,'[]'::jsonb);
end $$;
create function public.lv_submit(p_profile uuid,p_session uuid,p_number int,p_question text,p_answer jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare owner_profile lv_private.profiles:=lv_private.owned(p_profile); s lv_private.sessions; q lv_private.questions;
 p lv_private.progress; result jsonb; ok boolean:=false; pts int:=0; rank_pts int:=0; answer_text text; day_start timestamptz; today_count int; kind text;
begin
 select * into s from lv_private.sessions where id=p_session and profile_id=p_profile;
 if not found then raise exception 'SESSION_NOT_FOUND'; end if;
 -- Same ordinal and question can be retried safely after a lost response.
 select a.result into result from lv_private.attempts a where a.session_id=s.id and a.ordinal=p_number and a.question_id=p_question;
 if found then return result; end if;
 if s.closed_at is not null or s.created_at<now()-interval '24 hours' or p_number is distinct from s.count+1 or p_question is distinct from s.pending_id or s.pending_id is null then raise exception 'QUESTION_NOT_ASSIGNED'; end if;
 if p_answer is null or length(p_answer::text)>1000 then raise exception 'INVALID_ANSWER'; end if;
 select * into q from lv_private.questions where language=s.language and id=s.pending_id;
 kind:=q.payload->>'type';
 if kind='spelling' then
   if jsonb_typeof(p_answer)<>'string' then raise exception 'INVALID_ANSWER'; end if;
   answer_text:=q.payload->>'answer';
   ok:=lower(normalize(btrim(p_answer#>>'{}'),NFC))=lower(normalize(btrim(answer_text),NFC));
 elsif kind='single' then
   if jsonb_typeof(p_answer)<>'string' then raise exception 'INVALID_ANSWER'; end if;
   ok:=p_answer=q.payload->'correct';
   select o->>'text' into answer_text from jsonb_array_elements(q.payload->'options') o where o->>'id'=q.payload->>'correct';
 elsif kind='multiple' then
   if jsonb_typeof(p_answer)<>'array' then raise exception 'INVALID_ANSWER'; end if;
   ok:=p_answer @> (q.payload->'correct') and (q.payload->'correct') @> p_answer;
   select string_agg(o->>'text',' · ' order by o->>'id') into answer_text from jsonb_array_elements(q.payload->'options') o where (q.payload->'correct') ? (o->>'id');
 else raise exception 'INVALID_BANK'; end if;
 ok:=coalesce(ok,false);
 select * into p from lv_private.progress where profile_id=p_profile and language=s.language;
 day_start:=date_trunc('day',now() at time zone 'UTC') at time zone 'UTC';
 select count(*) into today_count from lv_private.attempts where profile_id=p_profile and language=s.language and created_at>=day_start;
 if today_count>=120 then raise exception 'DAILY_LIMIT'; end if;
 if ok then pts:=round((10+q.difficulty*5)*(1+least(p.streak,5)*0.1)*case when s.pending_assisted then 0.8 else 1 end); end if;
 if owner_profile.visible and today_count<30 then rank_pts:=pts; end if;
 update lv_private.progress set xp=xp+pts,attempts=attempts+1,correct=correct+ok::int,
 streak=case when ok then streak+1 else 0 end,wrong_streak=case when ok then 0 else wrong_streak+1 end,
 best_streak=greatest(best_streak,case when ok then streak+1 else 0 end),
 level=case when ok and (streak+1)%3=0 then least(5,level+1) when not ok and (wrong_streak+1)%2=0 then greatest(1,level-1) else level end,
 completed_rounds=completed_rounds+case when s.count=9 then 1 else 0 end,
 perfect_rounds=perfect_rounds+case when s.count=9 and s.correct=9 and ok then 1 else 0 end
 where profile_id=p_profile and language=s.language returning * into p;
 result:=jsonb_build_object('correct',ok,'points',pts,'rankedPoints',rank_pts,'answer',answer_text,'explanation',q.payload->>'explanation',
 'count',s.count+1,'roundCorrect',s.correct+ok::int,'roundXP',s.xp+pts,'finished',s.count=9,'progress',lv_private.progress_json(p));
 insert into lv_private.attempts(session_id,ordinal,profile_id,language,question_id,category,correct,points,ranked_points,assisted,result)
 values(s.id,p_number,p_profile,s.language,q.id,q.payload->>'category',ok,pts,rank_pts,s.pending_assisted,result);
 update lv_private.sessions set count=count+1,correct=correct+ok::int,xp=xp+pts,pending_id=null,pending_assisted=false,
 closed_at=case when count=9 then now() else null end where id=s.id;
 return result;
end $$;

-- Only these explicit RPCs are callable; no client may read/write tables directly.
revoke execute on all functions in schema lv_private from public, anon, authenticated;
do $$
declare f regprocedure;
begin
 for f in select p.oid::regprocedure from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid=p.pronamespace
 where n.nspname='public' and p.proname in ('lv_profiles','lv_create_profile','lv_visibility','lv_delete_profile','lv_delete_account','lv_activity','lv_export','lv_leaderboard','lv_next','lv_assist','lv_submit')
 loop
 execute format('revoke execute on function %s from public, anon, authenticated',f);
 execute format('grant execute on function %s to authenticated',f);
 end loop;
end $$;
commit;
