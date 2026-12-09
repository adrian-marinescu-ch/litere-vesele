# Database infrastructure and compatibility contract

Baseline: migrations 202612090001–003 on PR #3. This is the committed design, not proof of an applied production schema. SQL migrations and the verified PostgreSQL catalog are authoritative. See [setup](ONLINE_SETUP.md), [identity model](IDENTITY.md), and [wire types](../types/database-contracts.ts).

## Architecture and ownership

GitHub Pages serves only site/. Supabase Auth manages account identities; PostgreSQL owns all online game state. No new application users table is needed. A single auth.users UUID can own multiple auth.identities and multiple child profiles. All gameplay references profile IDs; account ownership uses auth.users.id, never email or provider ID. Guest localStorage progress is separate.

```mermaid
erDiagram
 AUTH_USERS ||--o{ AUTH_IDENTITIES : authenticates
 AUTH_USERS ||--o{ PROFILES : owns
 AUTH_USERS ||--o| QUESTION_ADMINS : authorized
 PROFILES ||--o{ PROGRESS : per_language
 PROFILES ||--o{ SESSIONS : plays
 PROFILES ||--o{ ATTEMPTS : records
 SESSIONS ||--o{ ATTEMPTS : contains
 QUESTIONS ||--o{ ATTEMPTS : graded_against
 QUESTIONS o|--o{ SESSIONS : pending_question
```

All application tables are in lv_private, not exposed to the Data API. RLS is enabled, direct table access revoked for public/anon/authenticated. Public RPCs use SECURITY DEFINER with fixed empty search_path, explicit qualified references, narrowly scoped EXECUTE grants and ownership/admin checks. Only the anonymous practice manifest and public practice snapshots are public. Server credentials never enter the frontend.

## Data dictionary after migration 003

PK = primary key (implicitly NOT NULL); NN = NOT NULL; NULL = nullable; FK = foreign key; UQ = unique. int = PostgreSQL integer; bigint = signed 64-bit; timestamptz = time-zone-aware instant. Generated UUID defaults use gen_random_uuid(); timestamp defaults use now(). All tables below are in lv_private.

| Table | Columns (type, nullability, default) | Keys and constraints |
|---|---|---|
| profiles | id uuid PK generated; owner_id uuid NN; nickname text NN; avatar text NN; visible boolean NN false; authorization_version text NN 'v1'; authorized_at, created_at timestamptz NN now() | owner FK auth.users(id) cascade; nickname UQ; avatar fox/owl/panda/cat/dragon/rabbit |
| questions | language text PK; id text PK; difficulty int NN; payload jsonb NN; bank_revision bigint NN 0 | PK(language,id); ro/en; difficulty 1–5; payload object/type/prompt/explanation/category checks; full pack validation at publication; immutable version-qualified id v{revision}:{originalId} |
| progress | profile_id uuid PK; language text PK; xp bigint NN 0; level int NN 1; attempts, correct, streak, wrong_streak, best_streak, completed_rounds, perfect_rounds int NN 0 | PK(profile_id,language); profile FK cascade; ro/en; level 1–5 |
| sessions | id uuid PK generated; profile_id uuid NN; language text NN; created_at timestamptz NN now(); closed_at timestamptz NULL; count, correct, xp int NN 0; pending_id text NULL; pending_assisted boolean NN false; issued_at timestamptz NULL; bank_revision bigint NN 0 | profile FK cascade; (language,pending_id) FK questions; count 0–10; ro/en; one active session per profile/language |
| attempts | session_id uuid PK; ordinal int PK; profile_id uuid NN; language text NN; question_id, category text NN; correct boolean NN; points, ranked_points int NN; assisted boolean NN; created_at timestamptz NN now(); result jsonb NN | PK(session_id,ordinal); session/profile FKs cascade; (language,question_id) FK questions; ordinal 1–10; points 0–53; ranked_points 0–points; ro/en |
| question_admins | user_id uuid PK; granted_at timestamptz NN now() | FK auth.users(id) cascade; explicit allowlist |
| question_drafts | language text PK; pool text PK; pack jsonb NN; revision bigint NN 1; published_revision bigint NULL; updated_at timestamptz NN now() | PK(language,pool); ro/en; practice/ranked; optimistic concurrency on revision |
| categories | id text PK; name_ro, name_en text NN; revision bigint NN 1; updated_at timestamptz NN now() | id regex ^[a-z][a-z0-9_-]{0,63}$; trimmed names 1–100 chars; stable IDs; no deletion RPC |
| practice_releases | language text PK; revision bigint PK; pack jsonb NN; prepared_at timestamptz NN now(); published_at timestamptz NULL | PK(language,revision); ro/en; immutable content |
| public_practice_prompts | language text PK; prompt_key text PK | PK(language,prompt_key); normalized public prompt history, retained after retirement |

Indexes beyond PK/UQ: lv_profiles_owner(owner_id); lv_active_round(profile_id,language) unique WHERE closed_at IS NULL; lv_attempts_profile_date(profile_id,language,created_at); lv_attempts_rank(language,created_at,profile_id) WHERE ranked_points>0; lv_question_revision(language,bank_revision,difficulty).

### Invariants and current gaps

- Session/attempt profile, language and revision consistency is enforced by RPC logic, not a composite session FK. Categories are stable text IDs validated during publication, not relational FKs. Some nonnegative counters and consistency inequalities are RPC invariants, not CHECK constraints. Additive constraint hardening requires auditing and upgrade tests.
- Profile deletion cascades progress, sessions and attempts; account deletion removes auth.users and cascades profiles/admin membership. Auth manages identities. Test token revocation and Auth deletion. Ranked content is independent of players.
- Export currently serializes rows using to_jsonb minus owner_id, pending_id or result. Adding sensitive columns can expose them: replace with explicit reviewed projections before such a change.
- Pseudonyms are not anonymous data. Leaderboard is authenticated-only, opt-in and excludes account UUID/email/provider IDs.

## Public RPC API v1

All names in public; other helpers are private. SQL void has no result payload (SDK null); JSONB requires the explicit typed wire shapes in types/database-contracts.ts. All parameters required except defaulted p_session.

| RPC | SQL arguments | SQL result / wire shape | Access |
|---|---|---|---|
| lv_profiles | none | jsonb Profile[] | authenticated, own |
| lv_create_profile | p_avatar text, p_authorized boolean | jsonb Profile | authenticated, declaration true, max 5 |
| lv_visibility | p_profile uuid, p_visible boolean | void | owner |
| lv_delete_profile | p_profile uuid | void | owner |
| lv_delete_account | none | void | authenticated self |
| lv_activity | p_profile uuid, p_language text | jsonb Activity | owner |
| lv_export | p_profile uuid | jsonb ProfileExport | owner |
| lv_leaderboard | p_language text, p_period text | jsonb LeaderboardEntry[] | authenticated |
| lv_next | p_profile uuid, p_language text, p_session uuid DEFAULT NULL | jsonb NextQuestion | owner |
| lv_assist | p_profile uuid, p_session uuid, p_number int | jsonb string[] | owner, assigned spelling |
| lv_submit | p_profile uuid, p_session uuid, p_number int, p_question text, p_answer jsonb | jsonb Submission | owner, assigned ordinal/question |
| lv_is_question_admin | none | boolean | authenticated membership |
| lv_admin_read_pack | p_language text, p_pool text | jsonb Draft | admin |
| lv_admin_save_pack | p_language text, p_pool text, p_pack jsonb, p_expected_revision bigint | jsonb SavedDraft | admin |
| lv_admin_publish_ranked | p_language text, p_expected_revision bigint | jsonb Release | admin |
| lv_admin_categories | none | jsonb Category[] | admin |
| lv_admin_save_category | p_id text, p_ro text, p_en text, p_expected_revision bigint | jsonb Category | admin |
| lv_admin_prepare_practice | p_language text, p_expected_revision bigint | jsonb {revision,pack} | admin |
| lv_admin_finish_practice | p_language text, p_expected_revision bigint | jsonb Release | admin |
| lv_practice_manifest | p_language text | jsonb PracticeManifest | anon/authenticated |

Wire semantics:
- Profile: id, nickname, avatar, visible. Progress: xp, level, attempts, correct, streak, bestStreak, completedRounds, badges (not local wrongStreak/recent). Activity adds categories [{category,attempts,correct}] and days [{day,attempts,xp}], rolling 7-day cutoff grouped by UTC date.
- NextQuestion: session,count,correct,xp,progress; active additionally number (1-based), question, assisted; finished instead finished:true. Public question never includes answer/correct/explanation. Submission: correct,points,rankedPoints,answer,explanation,count,roundCorrect,roundXP,finished,progress.
- Leaderboard: nickname,avatar,score, top 50 descending score then nickname. Weeks Monday UTC; months calendar UTC; all includes history. Opt-out hides all prior scores; opt-in may reveal prior eligible scores, not retroactively grant points.
- Draft: pack nullable, revision 0 for absent, publishedRevision/updatedAt nullable. SavedDraft: revision,publishedRevision nullable,updatedAt non-null. Category: id,ro,en,revision. Release: revision,count. Manifest: revision nullable,categories map.
- SQL bigint is serialized as JSON number in current RPCs. Validate safe integers; if ranges expand beyond 2^53-1, introduce versioned decimal-string representation. Do not silently coerce strings, booleans or numbers.
- Preserve client-used error identifiers, including AUTH_REQUIRED, PROFILE_NOT_FOUND, PROFILE_LIMIT, BANK_NOT_READY, DAILY_LIMIT, SESSION_EXPIRED, QUESTION_NOT_ASSIGNED, INVALID_ANSWER, ADMIN_REQUIRED, REVISION_CONFLICT, PUBLIC_PRACTICE_OVERLAP, PRIVATE_RANKED_OVERLAP and release errors. Unknown errors fail safely; no secrets/internal SQL in UI.

## Game transactions and publication

lv_next locks owned profile, creates/resumes one active round per language, pins latest bank_revision, chooses nearest-difficulty unseen question, reissues pending question on retry. Rounds expire 24h after creation; 10 accepted answers complete a round. lv_assist marks server-side assistance before returning scrambled characters. lv_submit checks owner/session/ordinal/question; replays stored result, never awards twice; grades and updates attempt, progress and round atomically. Spelling NFC, case-insensitive, btrim outer spaces; preserve internal spacing, punctuation and diacritics. Multiple choice uses mutual JSON containment. Points = round((10+5*difficulty)*(1+0.1*min(previousStreak,5))*(assisted?0.8:1)); wrong=0. +1 level every 3 correct, -1 every 2 wrong, clamp 1–5. Derived badges: first correct, best streak>=5, attempts>=25, current level>=5, perfect round count>0. Online master currently depends on current level; local engine retains earned badges—parity needs review.

Pilot limits: 120 accepted attempts/day/profile/language, first 30 attempts while visible may contribute ranked points (ordinal includes all daily attempts), UTC. Never trust client XP, owner, timestamps, correctness.

Ranked publication validates packs, checks normalized public prompts, creates immutable revision-qualified question rows; old rows kept for history and active sessions. Exact prompt checking is not semantic duplicate detection. Practice prepare freezes a revision and reserves public prompts; trusted publish-practice Edge Function verifies bearer identity/admin, uploads only prepared practice pack to lv-practice-cache/{language}/{revision}.json (no upsert, 2 MB limit), checks content on retry, finalizes manifest only after upload. No cross-service transaction; retry safely. Browser caches practice for 15 minutes, stale/bundled fallback; never overwrite immutable paths or publish/cache ranked answers. All direct browser Storage write policies removed in migration 003.

Content schemaVersion 1; ro/en; name string; <=1500 questions; <=2 MB; spelling answer <=100, choice options 2–12 with unique IDs; difficulty int 1–5; existing category; prompt<=1000, explanation<=2000, optional hint<=1000. IDs regex ^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$. DB rejects extra keys/invalid variants; preserve format. Categories separate.

## Migration and compatibility policy (mandatory)

| Migration | Purpose |
|---|---|
| 202612090001_online_game.sql | core schema, scoring, ownership, leaderboard |
| 202612090002_question_admin.sql | allowlist, drafts, validation, ranked revisions, initial bucket/policies |
| 202612090003_categories_practice_releases.sql | categories, releases, overlap protection, anonymous manifest, removal of browser writes |

Append timestamped migrations. Never edit, rename, delete, reorder or squash recorded migrations. Keep baseline fingerprints; do not refresh old hashes to silence CI. Expand → migrate → contract: additive tables/nullable/defaulted columns first; compatible backfill, client rollout, monitor, later constraints/removals only with owner approval, dependency audit and deprecation window. Keep old browsers/caches and active rounds working. Incompatible RPC changes require a new version/name (lv_submit_v2), retaining v1 during transition. Do not change parameter names/types/defaults, return fields/nullability, grants, ID semantics, UTC rules, storage paths, enum meanings or cascades in place. Additive fields must not break strict validators or leak through exports. Avoid SELECT * at public boundaries.

Test fresh replay AND upgrade from previous version with synthetic records; verify row counts, invariants, RLS/grants, cross-owner denials, retry/concurrency, UTC limits, deletion, old client/new DB compatibility. Review locking, indexes, backfill, backup/restore and rollback/forward fix. Never reset production. Do not deploy DB migrations automatically with frontend PRs. Production requires explicit approval and environment-specific migration tracking. No production DB provisioned/verified.

## Strict typing policy (mandatory)

New code must use strict TypeScript or checked JSDoc with strict, noImplicitAny, strictNullChecks, noUncheckedIndexedAccess, exactOptionalPropertyTypes; no any, unchecked assertions, @ts-ignore or blanket disabling. Use discriminated unions, precise optional vs nullable fields, explicit SQL types, NOT NULL, CHECK/FK/UNIQUE; validate unknown input before coercion. JSONB is not a type contract: validate runtime requests/responses, UUIDs, timestamps, safe integers, enum values, required fields and variants. Generate Supabase catalog types from applied disposable DB (public and lv_private), review diff; generated types cannot infer JSON shapes or privileges. Keep types outside site/.

types/database-contracts.ts is the hand-maintained current wire contract. Strict typing of new identity helper and contract checks does not yet cover all legacy UI/RPC decoding/Edge Function; migrate touched boundaries, add runtime schemas and generated catalog snapshot, require live DB tests before enabling online. Each DB PR updates this reference, types, validators and tests together, records compatibility/rollout/security/privacy implications and actual verification evidence in PROGRESS.md.
