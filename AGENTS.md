# AGENTS.md — Litere Vesele

## Start here

Read this file and [PROGRESS.md](PROGRESS.md) before changing anything. They are the canonical handoff for Codex, ChatGPT, Claude, Copilot and other coding agents. Inspect the checked-out branch, Git history, open PRs and relevant files; documentation describes intent and the last verified state, not proof that a feature works. If instructions conflict with the actual code or the owner's latest request, surface the discrepancy and follow the current request.

Repository: `adrian-marinescu-ch/litere-vesele`. Default branch: `main`. Public frontend: https://adrian-marinescu-ch.github.io/litere-vesele/. The in-progress online feature branch is `feat/social-login-leaderboard` (see PROGRESS.md; recheck whether merged before branching). Do not duplicate its work or accidentally merge incomplete features.

## Product and UX requirements

Litere Vesele / Happy Letters is a multilingual educational game for children, initially Romanian, with English extensibility. It teaches written spelling, hyphenation, diacritics, grammar, punctuation and vocabulary. Keep gameplay text-only until dedicated, reviewed voice-over recordings for questions and answers/explanations are available. Do not reintroduce browser-generated speech or playback controls as a fallback without owner approval. Preserve screen-reader accessibility; do not claim pronunciation assessment without implementing it.

- Keep gameplay accessible without an account. Local practice and authenticated online progress are separate; never silently upload or promote existing guest XP into competitive scores.
- Mobile-first, playful icon-led UI, tactile answers, mascot, positive feedback, progress animations and rewards. Use translated visible instructions and accessible names for icons; support keyboard/screen reader interaction and reduced motion.
- On mobile, use the actual available viewport, including iOS Safari dynamic toolbar/keyboard and safe-area insets. Keep action buttons and bottom navigation in the layout, not overlapping content. Avoid page scrolling in normal gameplay; allow internal overflow when content or accessibility requires it. Test iPhone 14 Pro Max (portrait), smaller phones, landscape and desktop. Hide mobile navigation on desktop; keep useful desktop sidebar.
- Retain 10-question rounds, three question types, optional scrambled answer tiles, adaptive difficulty 1–10 for Romanian, 1–5 for English (+1 after each 3 correct in a streak; -1 after each 2 wrong), XP, streaks and badges unless the owner changes the rules. Assisted spelling gives 80% of normal XP. The server must determine assistance and scores for online play.

## Architecture and file map

GitHub Pages publishes only `site/` via `.github/workflows/pages.yml`; use relative URLs so project subpaths and custom domains work. The baseline uses browser ES modules, HTML/CSS and JSON, with no build step. Do not introduce mandatory services or dependencies for guest practice without a documented reason.

| Path | Responsibility |
| --- | --- |
| `site/index.html`, `site/assets/styles.css` | Responsive game layout |
| `site/assets/js/main.js` | UI, navigation, rounds and interactions |
| `site/assets/js/engine.js` | Pure local validation, scoring and adaptive logic |
| `site/assets/js/storage.js` | Local progress/preferences |
| `site/assets/js/i18n.js`, `site/i18n/{ro,en}.json` | Language loader and translated UI |
| `site/content/{ro,en}.json` | Public practice packs and fallback |
| `site/assets/js/online-config.js`, `online.js` | Optional Supabase config/auth/RPC/UI (online branch) |
| `site/assets/js/practice-cache.js` | Practice-only cache module (online branch; not yet wired) |
| `supabase/migrations/` | Version-controlled DB schema, RPCs and policies (online branch) |
| `site/admin/` | Planned protected question editor; verify implementation status |
| `tests/*.test.mjs` | Node test suite |
| `PROGRESS.md` | Living status, priorities and verification evidence |

For local development: `npm run serve` (Python 3 HTTP server, port 8000), or `python3 -m http.server 8000 --directory site`. Run `npm test` (Node 20+; CI Node 22). Opening files directly via file:// does not work with fetched JSON.

**Explanation rule:** Keep `explanation` hidden until an explicit, localized opt-in before or after grading. Once revealed, the current question yields zero XP; deduct only previously credited XP for that question, exactly once, from lifetime and round totals. Preserve correctness, streak and adaptive level. Never reset reveal state on tile mode changes; reset on the next question. The Explanation Detective badge unlocks at 5 distinct reveals in one 10-question round and has no XP bonus. For future ranked play, keep explanations server-private until a server-authorized reveal/accepted submission and make XP forfeiture authoritative, atomic and idempotent; client-side practice logic is not a trusted ranking mechanism.

## Content contract

Read [docs/QUESTION_FORMAT.md](docs/QUESTION_FORMAT.md) before generating or editing questions.

**Rights boundary:** [LICENSE](LICENSE) reserves application code rights to Adrian Marinescu. [site/content/ro.LICENSE.md](site/content/ro.LICENSE.md) separately reserves the Romanian question-bank rights to Carmen Ivanov, subject to the source publisher's rights. Do not assign software rights to the author, relicense the question bank, upload the source PDF, repurpose its material outside this project, or use the content for model training or fine-tuning. The project-specific permission does not imply training permission. Verify the rights clearance before production publication.

Preserve the repository-compatible JSON format: `{ "schemaVersion": 1, "locale": "ro", "name": "Română", "questions": [...] }`. Each question has a unique string `id`, `type`, `difficulty` (integer 1–10), `category`, `prompt`, `explanation`, and optional `hint`. Types:

- `spelling`: nonempty string `answer`. Normalize NFC, trim surrounding whitespace, case-insensitive; preserve diacritics, internal spacing, punctuation and hyphens.
- `single`: `options: [{id,text}, ...]`, `correct: "option-id"`.
- `multiple`: same options, `correct: ["option-id", ...]` (all and only the expected choices).

Categories currently: hyphen, spelling, diacritics, grammar, punctuation, vocabulary. Extend languages/categories in UI, content loader, server constraints, migrations and tests together. Maintain matching translation keys in RO/EN. Use clear, unambiguous prompts and pedagogically useful explanations; educator review is required before school rollout.

## Online trust boundary and safety

Supabase is the selected backend, but deployment and credentials are not yet confirmed. Keep the frontend on GitHub Pages. Google, Apple, Microsoft (Azure), Facebook and X are requested authentication providers; verify SDK/provider identifiers, OAuth callbacks, scopes and configuration against current provider documentation before enabling them. Do not treat a configured button as verified login.

- Parent/guardian accounts with multiple child profiles. Generated pseudonyms and predefined avatars only; private by default, opt-in leaderboard, no public personal data, no ads or behavioral tracking. Implement privacy notice, authorization flow, account/profile export/deletion and retention review. Social sign-in is not proof of guardianship or sufficient consent by itself. Do not claim GDPR compliance without review.
- Authenticated server is authoritative for online questions, difficulty, attempts, XP and rankings. Never accept arbitrary client XP, correctness, level, player identity or timestamps. Bind each submission to the authorized profile, assigned session/question/ordinal. Preserve atomic updates, ownership checks, idempotency, rate limits and replay resistance.
- Practice and ranked pools must remain distinct. All browser assets/caches are public or inspectable. Practice packs may include answers and be cached; **never ship unreleased ranked answers or full ranked banks to GitHub, public Storage, localStorage, IndexedDB, Service Workers or shared CDN**. Ranked question payloads exclude solutions and explanations until accepted submission. Assistance may reveal scrambled characters only via server-authorized flow; apply its penalty server-side. No obfuscation/encryption workaround for browser-visible secrets.
- Use private schema `lv_private`, RLS and narrowly scoped RPC grants. Keep SECURITY DEFINER functions with fixed search_path, qualified object names, explicit ownership/admin checks; verify anon/authenticated access and cross-account denials. Never commit service-role keys, OAuth client secrets, private exports, real child records, or production dumps. Only Supabase URL and publishable key belong in frontend configuration.
- Leaderboard is per language and period (weekly/monthly/all-time). Current branch defaults: first 30 eligible answers/day can award ranked points, cap 120 online attempts/day/profile/language (UTC); local practice unlimited. These are configurable decisions, not immutable product requirements. Document changes and test boundaries. Mitigations reduce cheating; do not promise cheating is impossible.

## Question administration and caching

Admin UI must require server-side allowlist membership (`lv_private.question_admins`), not just hiding links. No self-granted administrator access. Use existing question draft/read/save/publish RPCs. Preserve JSON import/export, search/filter, add/edit/delete within draft, preview, validation errors, revision conflict detection and explicit publication. Validate packs both client and server; reject partial/invalid imports. Never publish ranked packs to public Storage, even by accident. Warn admins against reusing public practice prompts (including earlier exports/repository history). Rank publication must retain immutable historical questions and pin active sessions to a bank revision. Treat draft, published and cached versions independently.

Practice delivery goal: database is source of truth; publish validated practice-only snapshots to `lv-practice-cache/{ro,en}.json` (Supabase Storage/CDN); client loads one pack per language with in-memory and persistent cache, 15-minute TTL, request deduplication and fallback to stale cached pack or bundled repository pack. Publication needs explicit success/failure, safe retry and defined cache freshness; do not query DB per practice question. Ranked queries remain private; start with indexed PostgreSQL rather than new infrastructure. Do not cache privileged or personalized responses publicly. Limit imported packs to current bounds (1,500 questions / 2 MB per pool and language) unless deliberately revised.

## Development workflow

1. Read PROGRESS.md and inspect relevant branch/code. Identify whether the task is a continuation of an existing PR/branch. Prefer focused commits and PRs; no destructive history changes or automatic merging without owner direction. Do not deploy database migrations or enable live services without authorization.
2. Keep the static guest game functional with blank online config, missing backend and network errors. Ensure URLs work under the GitHub Pages subpath. No secrets in tests, fixtures or logs.
3. Before marking anything complete, run npm test, JS syntax checks, relevant new unit tests and inspect changes. For online/admin work use disposable/local Supabase, apply migrations in order and test unauthorized access, cross-profile ownership, idempotency, scoring, visibility and data deletion. Test both languages, actual mobile/desktop browsers, OAuth callbacks, and cache fresh/stale/failure paths as appropriate.
4. Update PROGRESS.md in the same change: date, branch/PR, feature state, verification evidence (commands/results/links), outstanding blockers, next action. Update README/ROADMAP when the product/architecture changes. Report untested features and external setup honestly. Do not mark planned or branch-only work as shipped.

Maintain this file as durable engineering guidance; put transient status in PROGRESS.md, not here. Keep changes proportionate to the request.
