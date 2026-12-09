-- Stable bilingual categories, immutable practice releases and a public version manifest.
begin;
create table lv_private.categories (
 id text primary key check(id ~ '^[a-z][a-z0-9_-]{0,63}$'),
 name_ro text not null check(length(btrim(name_ro)) between 1 and 100),
 name_en text not null check(length(btrim(name_en)) between 1 and 100),
 revision bigint not null default 1,
 updated_at timestamptz not null default now()
);
insert into lv_private.categories(id,name_ro,name_en) values
 ('hyphen','Cratimă','Hyphens'),('spelling','Ortografie','Spelling'),('diacritics','Diacritice','Accents'),
 ('grammar','Gramatică','Grammar'),('punctuation','Punctuație','Punctuation'),('vocabulary','Vocabular','Vocabulary');
create table lv_private.practice_releases (
 language text not null check(language in ('ro','en')),
 revision bigint not null,
 pack jsonb not null,
 prepared_at timestamptz not null default now(),
 published_at timestamptz,
 primary key(language,revision)
);
create table lv_private.public_practice_prompts (
 language text not null check(language in ('ro','en')), prompt_key text not null,
 primary key(language,prompt_key)
);
alter table lv_private.categories enable row level security;
alter table lv_private.practice_releases enable row level security;
alter table lv_private.public_practice_prompts enable row level security;
revoke all on lv_private.categories,lv_private.practice_releases,lv_private.public_practice_prompts from public,anon,authenticated;

create function lv_private.prompt_key(p_prompt text) returns text language sql immutable set search_path = '' as $$
 select lower(normalize(btrim(regexp_replace(p_prompt,'[[:space:]]+',' ','g')),NFC))
$$;
-- These prompts are ALREADY public in the original repository packs.
-- Retain them even after a practice question is retired or edited.
insert into lv_private.public_practice_prompts(language,prompt_key)
select v.language,lv_private.prompt_key(v.prompt)
from jsonb_to_recordset($public_prompts$[{"language":"ro","prompt":"Completează: „Maria ___ dus la bibliotecă.”"},{"language":"ro","prompt":"Completează: „Copiii ___ jucat în parc.”"},{"language":"ro","prompt":"Completează: „Alegem mere ___ pere?”"},{"language":"ro","prompt":"Completează: „Mama ___ spus să citesc.”"},{"language":"ro","prompt":"Alege propoziția scrisă corect."},{"language":"ro","prompt":"Care variantă este corectă?"},{"language":"ro","prompt":"Care cuvânt are diacriticele corecte?"},{"language":"ro","prompt":"Bifează toate propozițiile scrise corect."},{"language":"ro","prompt":"Completează: „Vreau ___ dau Anei o floare.”"},{"language":"ro","prompt":"Completează: „Tata ___ salutat pe vecin.”"},{"language":"ro","prompt":"Cu ce semn încheiem o întrebare?"},{"language":"ro","prompt":"Selectează toate formele scrise corect."},{"language":"ro","prompt":"Completează: „Îmi place ___ desenez.”"},{"language":"ro","prompt":"Completează: „Bunica ___ citit o poveste.”"},{"language":"ro","prompt":"Completează: „Învățătoarea ___ lăudat.”"},{"language":"ro","prompt":"Completează: „Doamna ___ explicat lecția.”"},{"language":"ro","prompt":"Completează: „Cine ___ dat creionul?”"},{"language":"ro","prompt":"Completează: „Mama ___ oferit Anei o floare.”"},{"language":"ro","prompt":"Completează: „Eu ___ autobuzul dimineața.”"},{"language":"ro","prompt":"Completează: „Colegii ___ oferit Mariei un cadou.”"},{"language":"ro","prompt":"Alege propoziția cu forma corectă de plural."},{"language":"ro","prompt":"Care propoziție este corectă?"},{"language":"ro","prompt":"Alege toate propozițiile scrise corect."},{"language":"ro","prompt":"Completează: „Eu ___ merge la film, dacă aș avea timp.”"},{"language":"ro","prompt":"Alege forma potrivită pentru „eu”."},{"language":"ro","prompt":"Bifează propozițiile scrise corect."},{"language":"ro","prompt":"Completează: „Am intrat ___ încăpere luminoasă.”"},{"language":"ro","prompt":"Completează: „Am găsit un răspuns ___ manual.”"},{"language":"ro","prompt":"Completează: „A ieșit o pisică ___ cutie.”"},{"language":"ro","prompt":"Completează: „Am ales un creion ___ set nou.”"},{"language":"ro","prompt":"Completează: „Ne-am jucat ___ v-ați ascunselea.”"},{"language":"ro","prompt":"Completează: „___ întâlnit după școală.”"},{"language":"ro","prompt":"Completează: „___ gândit la răspuns.”"},{"language":"ro","prompt":"Completează: „___ pregătit pentru concurs?”"},{"language":"ro","prompt":"Care propoziție exprimă că ploaia s-a oprit?"},{"language":"ro","prompt":"Alege propoziția cu diacritice corecte."},{"language":"ro","prompt":"Bifează toate propozițiile cu semne de punctuație potrivite."},{"language":"ro","prompt":"Completează: „___ făcut lecțiile înainte de cină.”"},{"language":"ro","prompt":"Alege scrierea corectă."},{"language":"ro","prompt":"Completează: „Trebuie să ___ atent la explicații.”"},{"language":"ro","prompt":"Completează: „Nu ___ supărat!”"},{"language":"ro","prompt":"Completează: „___ curajos!”"},{"language":"ro","prompt":"Completează: „Poți ___ de ajutor.”"},{"language":"ro","prompt":"Completează: „Sper să ___ înțeles lecția.”"},{"language":"ro","prompt":"Completează: „Vreau să ___ elev bun.”"},{"language":"ro","prompt":"Completează: „Aș ___ venit dacă puteam.”"},{"language":"ro","prompt":"Alege propoziția scrisă corect."},{"language":"ro","prompt":"Alege toate enunțurile corecte."},{"language":"ro","prompt":"Completează: „Mara ___ făcut tema.”"},{"language":"ro","prompt":"Completează: „Elevii ___ pregătit caietele.”"},{"language":"ro","prompt":"Completează: „___ înscris la concurs?”"},{"language":"ro","prompt":"Completează: „___ făcut bagajul?”"},{"language":"ro","prompt":"Alege varianta corectă."},{"language":"ro","prompt":"Completează: „Nu am ___ motiv să întârzii.”"},{"language":"ro","prompt":"Completează: „Nu am ___ întrebare.”"},{"language":"ro","prompt":"Completează: „Ai ___ creion de rezervă?”"},{"language":"ro","prompt":"Completează: „Ai ___ idee pentru proiect?”"},{"language":"ro","prompt":"Completează: „Avem ___ învățătoare ca anul trecut.”"},{"language":"ro","prompt":"Completează: „Au venit ___ copii ca ieri.”"},{"language":"ro","prompt":"Completează: „___ obișnuiam să citesc seara.”"},{"language":"ro","prompt":"Completează: „___, s-a stins lumina.”"},{"language":"ro","prompt":"Completează: „___ mă uit la stele.”"},{"language":"ro","prompt":"Completează: „Ai avut, ___, dreptate.”"},{"language":"ro","prompt":"Completează răspunsul: „— Vrei să vii? — ___!”"},{"language":"ro","prompt":"Completează: „Nu voi uita ___ această zi.”"},{"language":"ro","prompt":"Alege scrierea corectă."},{"language":"ro","prompt":"Selectează toate propozițiile corecte."},{"language":"en","prompt":"Fill in: “I ___ want to be late.”"},{"language":"en","prompt":"Fill in: “___ raining outside.”"},{"language":"en","prompt":"Fill in: “___ going to school.”"},{"language":"en","prompt":"Choose the grammatically correct sentence."},{"language":"en","prompt":"Select every correct sentence."},{"language":"en","prompt":"Fill in: “He ___ like carrots.”"},{"language":"en","prompt":"Fill in: “I ___ find my pencil.”"},{"language":"en","prompt":"Fill in: “___ playing in the garden.”"},{"language":"en","prompt":"Choose the correct spelling."},{"language":"en","prompt":"Select every correct sentence."},{"language":"en","prompt":"Fill in: “___ doing great!”"},{"language":"en","prompt":"Fill in: “The answer ___ difficult.”"},{"language":"en","prompt":"Fill in: “She ___ at home yesterday.”"},{"language":"en","prompt":"Which sentence uses the past tense correctly?"},{"language":"en","prompt":"Select every correct sentence."},{"language":"en","prompt":"Fill in: “It was a ___ story.”"},{"language":"en","prompt":"Fill in: “They made a ___ plan.”"},{"language":"en","prompt":"Fill in: “I counted ___ stars.”"},{"language":"en","prompt":"Choose the correct sentence."},{"language":"en","prompt":"Choose all sentences with correctly placed apostrophes."},{"language":"en","prompt":"Fill in: “My ___ is visiting.”"},{"language":"en","prompt":"Fill in: “This is an ___ map.”"},{"language":"en","prompt":"Fill in: “Practice builds ___.”"},{"language":"en","prompt":"Choose the correct possessive form."},{"language":"en","prompt":"Select every correct sentence."}]$public_prompts$::jsonb) as v(language text,prompt text)
on conflict do nothing;

create function public.lv_admin_categories() returns jsonb language plpgsql security definer set search_path = '' as $$
begin
 perform lv_private.require_question_admin();
 return (select coalesce(jsonb_agg(jsonb_build_object('id',id,'ro',name_ro,'en',name_en,'revision',revision) order by id),'[]'::jsonb) from lv_private.categories);
end $$;
create function public.lv_admin_save_category(p_id text,p_ro text,p_en text,p_expected_revision bigint) returns jsonb language plpgsql security definer set search_path = '' as $$
declare c lv_private.categories;
begin
 perform lv_private.require_question_admin();
 if p_id is null or p_id !~ '^[a-z][a-z0-9_-]{0,63}$'
   or p_ro is null or length(btrim(p_ro)) not between 1 and 100
   or p_en is null or length(btrim(p_en)) not between 1 and 100 then raise exception 'INVALID_CATEGORY'; end if;
 perform pg_advisory_xact_lock(hashtext('lv-category:'||p_id)::bigint);
 select * into c from lv_private.categories where id=p_id for update;
 if p_expected_revision is distinct from coalesce(c.revision,0) then raise exception 'REVISION_CONFLICT'; end if;
 insert into lv_private.categories(id,name_ro,name_en) values(p_id,btrim(p_ro),btrim(p_en))
 on conflict(id) do update set name_ro=excluded.name_ro,name_en=excluded.name_en,revision=lv_private.categories.revision+1,updated_at=now()
 returning * into c;
 return jsonb_build_object('id',c.id,'ro',c.name_ro,'en',c.name_en,'revision',c.revision);
end $$;

create or replace function lv_private.validate_question_pack(p_language text,p_pack jsonb) returns void language plpgsql set search_path = '' as $$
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
       or not exists(select 1 from lv_private.categories c where c.id=q->>'category')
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


create or replace function public.lv_admin_publish_ranked(p_language text,p_expected_revision bigint) returns jsonb language plpgsql security definer set search_path = '' as $$
declare d lv_private.question_drafts; q jsonb; n int;
begin
  perform lv_private.require_question_admin();perform lv_private.check_language(p_language);
  perform pg_advisory_xact_lock(hashtext('lv-bank-publication:'||p_language)::bigint);
  perform pg_advisory_xact_lock(hashtext('lv-question-draft:'||p_language||':ranked')::bigint);
  select * into d from lv_private.question_drafts where language=p_language and pool='ranked' for update;
  if not found or d.revision is distinct from p_expected_revision then raise exception 'REVISION_CONFLICT'; end if;
  perform lv_private.validate_question_pack(p_language,d.pack);
  n:=jsonb_array_length(d.pack->'questions');
  if n<10 then raise exception 'RANKED_BANK_MINIMUM_10'; end if;
  if d.published_revision=d.revision then return jsonb_build_object('revision',d.revision,'count',n); end if;
  if exists(select 1 from jsonb_array_elements(d.pack->'questions') r
    join lv_private.public_practice_prompts h on h.language=p_language and h.prompt_key=lv_private.prompt_key(r->>'prompt')) then raise exception 'PUBLIC_PRACTICE_OVERLAP'; end if;
  -- Catch identical prompts from the current practice draft; administrators must also
  -- avoid any previously published practice questions, including the repository fallback.
  if exists(select 1 from jsonb_array_elements(d.pack->'questions') r
    join lv_private.question_drafts p on p.language=p_language and p.pool='practice'
    cross join lateral jsonb_array_elements(p.pack->'questions') a
    where lv_private.prompt_key(r->>'prompt')=lv_private.prompt_key(a->>'prompt')) then raise exception 'PUBLIC_PRACTICE_OVERLAP'; end if;
  for q in select value from jsonb_array_elements(d.pack->'questions') loop
    insert into lv_private.questions(language,id,difficulty,payload,bank_revision)
    values(p_language,'v'||d.revision||':'||(q->>'id'),(q->>'difficulty')::int,q,d.revision);
  end loop;
  update lv_private.question_drafts set published_revision=d.revision where language=p_language and pool='ranked';
  return jsonb_build_object('revision',d.revision,'count',n);
end $$;


-- A publication is prepared before any public object exists. Reserve prompts now:
-- even if upload/finalization fails, they must never subsequently become ranked.
create function public.lv_admin_prepare_practice(p_language text,p_expected_revision bigint) returns jsonb language plpgsql security definer set search_path = '' as $$
declare d lv_private.question_drafts;
begin
 perform lv_private.require_question_admin(); perform lv_private.check_language(p_language);
 perform pg_advisory_xact_lock(hashtext('lv-bank-publication:'||p_language)::bigint);
 perform pg_advisory_xact_lock(hashtext('lv-question-draft:'||p_language||':practice')::bigint);
 select * into d from lv_private.question_drafts where language=p_language and pool='practice' for update;
 if not found or d.revision is distinct from p_expected_revision then raise exception 'REVISION_CONFLICT'; end if;
 perform lv_private.validate_question_pack(p_language,d.pack);
 if jsonb_array_length(d.pack->'questions')=0 then raise exception 'PRACTICE_BANK_EMPTY'; end if;
 if exists(select 1 from jsonb_array_elements(d.pack->'questions') a join lv_private.questions q
   on q.language=p_language and lv_private.prompt_key(q.payload->>'prompt')=lv_private.prompt_key(a->>'prompt'))
 or exists(select 1 from jsonb_array_elements(d.pack->'questions') a
   join lv_private.question_drafts r on r.language=p_language and r.pool='ranked'
   cross join lateral jsonb_array_elements(r.pack->'questions') q
   where lv_private.prompt_key(q->>'prompt')=lv_private.prompt_key(a->>'prompt')) then raise exception 'PRIVATE_RANKED_OVERLAP'; end if;
 insert into lv_private.practice_releases(language,revision,pack) values(p_language,d.revision,d.pack) on conflict do nothing;
 if not exists(select 1 from lv_private.practice_releases where language=p_language and revision=d.revision and pack=d.pack) then raise exception 'RELEASE_CONFLICT'; end if;
 insert into lv_private.public_practice_prompts(language,prompt_key)
 select p_language,lv_private.prompt_key(q->>'prompt') from jsonb_array_elements(d.pack->'questions') q on conflict do nothing;
 return jsonb_build_object('revision',d.revision,'pack',d.pack);
end $$;

-- Only the trusted Edge Function can create an object. Finalize only after that
-- exact immutable revision exists; a concurrent edit cannot publish an older draft.
create function public.lv_admin_finish_practice(p_language text,p_expected_revision bigint) returns jsonb language plpgsql security definer set search_path = '' as $$
declare d lv_private.question_drafts; n int;
begin
 perform lv_private.require_question_admin(); perform lv_private.check_language(p_language);
 perform pg_advisory_xact_lock(hashtext('lv-bank-publication:'||p_language)::bigint);
 perform pg_advisory_xact_lock(hashtext('lv-question-draft:'||p_language||':practice')::bigint);
 select * into d from lv_private.question_drafts where language=p_language and pool='practice' for update;
 if not found or d.revision is distinct from p_expected_revision then raise exception 'REVISION_CONFLICT'; end if;
 if not exists(select 1 from lv_private.practice_releases r where r.language=p_language and r.revision=d.revision and r.pack=d.pack) then raise exception 'RELEASE_NOT_PREPARED'; end if;
 if not exists(select 1 from storage.objects where bucket_id='lv-practice-cache' and name=p_language||'/'||d.revision::text||'.json') then raise exception 'RELEASE_NOT_UPLOADED'; end if;
 update lv_private.practice_releases set published_at=coalesce(published_at,now()) where language=p_language and revision=d.revision;
 update lv_private.question_drafts set published_revision=d.revision where language=p_language and pool='practice';
 n:=jsonb_array_length(d.pack->'questions');
 return jsonb_build_object('revision',d.revision,'count',n);
end $$;

-- Anonymous manifest contains ONLY public revision and category labels, never questions.
create function public.lv_practice_manifest(p_language text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
 perform lv_private.check_language(p_language);
 return jsonb_build_object('revision',(select max(revision) from lv_private.practice_releases where language=p_language and published_at is not null),
  'categories',(select coalesce(jsonb_object_agg(id,case when p_language='ro' then name_ro else name_en end),'{}'::jsonb) from lv_private.categories));
end $$;

-- Remove browser write access entirely; the authenticated publisher reads only a
-- practice draft via RPC and uploads via a server-only service credential.
drop policy if exists lv_practice_cache_insert on storage.objects;
drop policy if exists lv_practice_cache_update on storage.objects;
drop policy if exists lv_practice_cache_select on storage.objects;

revoke execute on function lv_private.prompt_key(text) from public,anon,authenticated;
revoke execute on function public.lv_admin_categories(),public.lv_admin_save_category(text,text,text,bigint),public.lv_admin_prepare_practice(text,bigint),public.lv_admin_finish_practice(text,bigint) from public,anon,authenticated;
grant execute on function public.lv_admin_categories(),public.lv_admin_save_category(text,text,text,bigint),public.lv_admin_prepare_practice(text,bigint),public.lv_admin_finish_practice(text,bigint) to authenticated;
revoke execute on function public.lv_practice_manifest(text) from public,anon,authenticated;
grant execute on function public.lv_practice_manifest(text) to anon,authenticated;
commit;
