-- Question editor: private, versioned drafts; public practice snapshots via Storage.
begin;

create table lv_private.question_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  granted_at timestamptz not null default now()
);
create table lv_private.question_drafts (
  language text not null check(language in ('ro','en')),
  pool text not null check(pool in ('practice','ranked')),
  pack jsonb not null,
  revision bigint not null default 1,
  published_revision bigint,
  updated_at timestamptz not null default now(),
  primary key(language,pool)
);
alter table lv_private.question_admins enable row level security;
alter table lv_private.question_drafts enable row level security;
revoke all on lv_private.question_admins, lv_private.question_drafts from public, anon, authenticated;

create function public.lv_is_question_admin() returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from lv_private.question_admins where user_id=auth.uid())
$$;
revoke all on function public.lv_is_question_admin() from public, anon, authenticated;
grant execute on function public.lv_is_question_admin() to authenticated;

create function lv_private.require_question_admin() returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.lv_is_question_admin() then raise exception 'ADMIN_REQUIRED' using errcode='42501'; end if;
end $$;
create function lv_private.check_pool(p_pool text) returns void language plpgsql set search_path = '' as $$
begin
  if p_pool is null or p_pool not in ('practice','ranked') then raise exception 'INVALID_POOL'; end if;
end $$;
create function lv_private.valid_text(v jsonb, max_len int) returns boolean language sql immutable set search_path = '' as $$
  select coalesce(jsonb_typeof(v)='string' and length(btrim(v#>>'{}')) between 1 and max_len,false)
$$;
create function lv_private.valid_id(v jsonb) returns boolean language sql immutable set search_path = '' as $$
  select coalesce(jsonb_typeof(v)='string' and (v#>>'{}') ~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$',false)
$$;

-- Validate all content on the server, not just in the editor. No silent partial imports.
create function lv_private.validate_question_pack(p_language text,p_pack jsonb) returns void language plpgsql set search_path = '' as $$
declare q jsonb; o jsonb; c jsonb; ids text[]:='{}'; opt_ids text[]; right_ids text[]; id text; kind text;
begin
  perform lv_private.check_language(p_language);
  if p_pack is null or jsonb_typeof(p_pack) is distinct from 'object' or octet_length(p_pack::text)>2000000
     or p_pack->'schemaVersion' is distinct from '1'::jsonb or p_pack->>'locale' is distinct from p_language
     or not lv_private.valid_text(p_pack->'name',100) or jsonb_typeof(p_pack->'questions') is distinct from 'array' then
    raise exception 'INVALID_PACK';
  end if;
  if exists(select 1 from jsonb_object_keys(p_pack) as k(key) where key not in ('schemaVersion','locale','name','questions'))
     or jsonb_array_length(p_pack->'questions')>1500 then raise exception 'INVALID_PACK'; end if;
  for q in select value from jsonb_array_elements(p_pack->'questions') loop
    if jsonb_typeof(q) is distinct from 'object' or not lv_private.valid_id(q->'id') then raise exception 'INVALID_ID'; end if;
    id:=q->>'id';
    if id=any(ids) then raise exception 'DUPLICATE_ID: %',id; end if;
    ids:=array_append(ids,id);kind:=q->>'type';
    if exists(select 1 from jsonb_object_keys(q) as k(key) where key not in ('id','type','difficulty','category','prompt','explanation','hint','answer','options','correct'))
       or kind is null or kind not in ('spelling','single','multiple')
       or q->'difficulty' is null or q->'difficulty' not in ('1'::jsonb,'2'::jsonb,'3'::jsonb,'4'::jsonb,'5'::jsonb)
       or q->>'category' is null or q->>'category' not in ('hyphen','spelling','diacritics','grammar','punctuation','vocabulary')
       or not lv_private.valid_text(q->'prompt',1000) or not lv_private.valid_text(q->'explanation',2000)
       or (q?'hint' and not lv_private.valid_text(q->'hint',1000)) then raise exception 'INVALID_QUESTION: %',id; end if;
    if kind='spelling' then
      if not lv_private.valid_text(q->'answer',100) or q?'options' or q?'correct' then raise exception 'INVALID_ANSWER: %',id; end if;
    else
      if q?'answer' or jsonb_typeof(q->'options') is distinct from 'array' then raise exception 'INVALID_OPTIONS: %',id; end if;
      if jsonb_array_length(q->'options') not between 2 and 12 then raise exception 'INVALID_OPTIONS: %',id; end if;
      opt_ids:='{}';right_ids:='{}';
      for o in select value from jsonb_array_elements(q->'options') loop
        if jsonb_typeof(o) is distinct from 'object' or not lv_private.valid_id(o->'id') or not lv_private.valid_text(o->'text',1000) then raise exception 'INVALID_OPTION: %',id; end if;
        if exists(select 1 from jsonb_object_keys(o) as k(key) where key not in ('id','text')) or (o->>'id')=any(opt_ids) then raise exception 'INVALID_OPTION: %',id; end if;
        opt_ids:=array_append(opt_ids,o->>'id');
      end loop;
      if kind='single' then
        if not lv_private.valid_id(q->'correct') or not ((q->>'correct')=any(opt_ids)) then raise exception 'INVALID_CORRECT: %',id; end if;
      else
        if jsonb_typeof(q->'correct') is distinct from 'array' then raise exception 'INVALID_CORRECT: %',id; end if;
        if jsonb_array_length(q->'correct')<1 then raise exception 'INVALID_CORRECT: %',id; end if;
        for c in select value from jsonb_array_elements(q->'correct') loop
          if not lv_private.valid_id(c) or not ((c#>>'{}')=any(opt_ids)) or (c#>>'{}')=any(right_ids) then raise exception 'INVALID_CORRECT: %',id; end if;
          right_ids:=array_append(right_ids,c#>>'{}');
        end loop;
      end if;
    end if;
  end loop;
end $$;

create function public.lv_admin_read_pack(p_language text,p_pool text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare d lv_private.question_drafts;
begin
  perform lv_private.require_question_admin();perform lv_private.check_language(p_language);perform lv_private.check_pool(p_pool);
  select * into d from lv_private.question_drafts where language=p_language and pool=p_pool;
  return jsonb_build_object('pack',d.pack,'revision',coalesce(d.revision,0),'publishedRevision',d.published_revision,'updatedAt',d.updated_at);
end $$;

create function public.lv_admin_save_pack(p_language text,p_pool text,p_pack jsonb,p_expected_revision bigint) returns jsonb language plpgsql security definer set search_path = '' as $$
declare d lv_private.question_drafts;
begin
  perform lv_private.require_question_admin();perform lv_private.check_language(p_language);perform lv_private.check_pool(p_pool);
  perform lv_private.validate_question_pack(p_language,p_pack);
  perform pg_advisory_xact_lock(hashtext('lv-question-draft:'||p_language||':'||p_pool)::bigint);
  select * into d from lv_private.question_drafts where language=p_language and pool=p_pool for update;
  if p_expected_revision is distinct from coalesce(d.revision,0) then raise exception 'REVISION_CONFLICT'; end if;
  insert into lv_private.question_drafts(language,pool,pack,revision) values(p_language,p_pool,p_pack,1)
  on conflict(language,pool) do update set pack=excluded.pack,revision=lv_private.question_drafts.revision+1,updated_at=now() returning * into d;
  return jsonb_build_object('revision',d.revision,'publishedRevision',d.published_revision,'updatedAt',d.updated_at);
end $$;

-- Existing assigned questions and attempt history are immutable. Each round is pinned
-- to the bank revision that was current when that round began.
alter table lv_private.questions add column bank_revision bigint not null default 0;
alter table lv_private.sessions add column bank_revision bigint not null default 0;
create index lv_question_revision on lv_private.questions(language,bank_revision,difficulty);

create function public.lv_admin_publish_ranked(p_language text,p_expected_revision bigint) returns jsonb language plpgsql security definer set search_path = '' as $$
declare d lv_private.question_drafts; q jsonb; n int;
begin
  perform lv_private.require_question_admin();perform lv_private.check_language(p_language);
  perform pg_advisory_xact_lock(hashtext('lv-question-draft:'||p_language||':ranked')::bigint);
  select * into d from lv_private.question_drafts where language=p_language and pool='ranked' for update;
  if not found or d.revision is distinct from p_expected_revision then raise exception 'REVISION_CONFLICT'; end if;
  perform lv_private.validate_question_pack(p_language,d.pack);
  n:=jsonb_array_length(d.pack->'questions');
  if n<10 then raise exception 'RANKED_BANK_MINIMUM_10'; end if;
  if d.published_revision=d.revision then return jsonb_build_object('revision',d.revision,'count',n); end if;
  -- Catch identical prompts from the current practice draft; administrators must also
  -- avoid any previously published practice questions, including the repository fallback.
  if exists(select 1 from jsonb_array_elements(d.pack->'questions') r
    join lv_private.question_drafts p on p.language=p_language and p.pool='practice'
    cross join lateral jsonb_array_elements(p.pack->'questions') a
    where lower(btrim(r->>'prompt'))=lower(btrim(a->>'prompt'))) then raise exception 'PUBLIC_PRACTICE_OVERLAP'; end if;
  for q in select value from jsonb_array_elements(d.pack->'questions') loop
    insert into lv_private.questions(language,id,difficulty,payload,bank_revision)
    values(p_language,'v'||d.revision||':'||(q->>'id'),(q->>'difficulty')::int,q,d.revision);
  end loop;
  update lv_private.question_drafts set published_revision=d.revision where language=p_language and pool='ranked';
  return jsonb_build_object('revision',d.revision,'count',n);
end $$;

create or replace function public.lv_next(p_profile uuid,p_language text,p_session uuid default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare p lv_private.progress; s lv_private.sessions; q lv_private.questions; day_start timestamptz; bank_version bigint;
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
     select coalesce(max(bank_revision),0) into bank_version from lv_private.questions where language=p_language;
     if (select count(*) from lv_private.questions where language=p_language and bank_revision=bank_version)<10 then raise exception 'BANK_NOT_READY'; end if;
     insert into lv_private.sessions(profile_id,language,bank_revision) values(p_profile,p_language,bank_version) returning * into s;
   end if;
 end if;
 day_start:=date_trunc('day',now() at time zone 'UTC') at time zone 'UTC';
 if (select count(*) from lv_private.attempts where profile_id=p_profile and language=p_language and created_at>=day_start)>=120 then raise exception 'DAILY_LIMIT'; end if;
 if s.pending_id is null then
   select * into q from lv_private.questions b where b.language=p_language and b.bank_revision=s.bank_revision
   and not exists(select 1 from lv_private.attempts a where a.session_id=s.id and a.question_id=b.id)
   order by abs(b.difficulty-p.level),random() limit 1;
   if not found then raise exception 'BANK_NOT_READY'; end if;
   update lv_private.sessions set pending_id=q.id,pending_assisted=false,issued_at=now() where id=s.id returning * into s;
 else select * into q from lv_private.questions where language=p_language and id=s.pending_id;
 end if;
 return jsonb_build_object('session',s.id,'number',s.count+1,'count',s.count,'correct',s.correct,'xp',s.xp,
 'progress',lv_private.progress_json(p),'question',lv_private.public_question(q),'assisted',s.pending_assisted);
end $$;

-- Storage is for publicly shareable practice content ONLY. Public downloads require
-- no auth; only allowlisted editors may upload/overwrite these two exact objects.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('lv-practice-cache','lv-practice-cache',true,2000000,array['application/json'])
on conflict(id) do nothing;
create policy lv_practice_cache_insert on storage.objects for insert to authenticated
with check(bucket_id='lv-practice-cache' and name in ('ro.json','en.json') and (select public.lv_is_question_admin()));
create policy lv_practice_cache_update on storage.objects for update to authenticated
using(bucket_id='lv-practice-cache' and name in ('ro.json','en.json') and (select public.lv_is_question_admin()))
with check(bucket_id='lv-practice-cache' and name in ('ro.json','en.json') and (select public.lv_is_question_admin()));
create policy lv_practice_cache_select on storage.objects for select to authenticated
using(bucket_id='lv-practice-cache' and name in ('ro.json','en.json') and (select public.lv_is_question_admin()));

revoke execute on function lv_private.require_question_admin(),lv_private.check_pool(text),lv_private.valid_text(jsonb,int),lv_private.valid_id(jsonb),lv_private.validate_question_pack(text,jsonb) from public,anon,authenticated;
revoke execute on function public.lv_admin_read_pack(text,text),public.lv_admin_save_pack(text,text,jsonb,bigint),public.lv_admin_publish_ranked(text,bigint) from public,anon,authenticated;
grant execute on function public.lv_admin_read_pack(text,text),public.lv_admin_save_pack(text,text,jsonb,bigint),public.lv_admin_publish_ranked(text,bigint) to authenticated;
commit;
