# AGENTS.md
Read PROGRESS.md before making changes; inspect the current branch and code. Repository: adrian-marinescu-ch/litere-vesele. Continue existing feat/social-login-leaderboard work rather than duplicating it. Use focused commits/PRs; do not merge or deploy without authorization.

## Architecture
Static GitHub Pages site/ with browser ES modules, RO/EN JSON packs and optional Supabase. Run npm test (Node 20+), npm run serve. Keep guest mode usable without backend. Preserve mobile-first icon-led game, iOS safe areas/dynamic viewport, accessible controls, desktop sidebar without mobile nav, reduced motion. 10-question rounds, adaptive level 1–5, exact spelling incl. diacritics/hyphens, optional tiles, streaks and badges. No pronunciation assessment claim.

## Security and privacy
Parent-managed profiles, pseudonyms, optional leaderboard, no behavioral tracking or public child identities. Social login is not parental consent. Verify all five OAuth providers; never commit secrets. Supabase private schema/RPC authorization, RLS, ownership and idempotent server-side scoring; no client XP trust. Ranked answers must never enter public repo/CDN/browser caches before accepted submission. Separate public practice and private ranked pools. Never upload ranked exports. Admin permission must be checked server-side; never self-grant admin roles.

## Questions/admin/cache
Keep schemaVersion:1, locale, name, questions JSON compatible with site/content. Support spelling(answer), single/multiple(options,correct), category, difficulty, prompt, explanation, optional hint. Validate both client and DB. Categories have stable IDs and editable RO/EN labels; export registry separately. Preserve history and pin ranked rounds to revisions. Admin at site/admin/index.html; admin.js, admin-model.js, admin.css. Practice publication via trusted publish-practice Edge Function, immutable Storage snapshots and public manifest. i18n.js calls practice-cache.js (15m TTL, dedupe, fallback). Only public practice data/labels cached. Never expose private keys or ranked payloads in logs. See docs/ONLINE_SETUP.md.

## Verification
Run unit tests, JS syntax checks, disposable Supabase migration/RLS/RPC tests, real mobile/desktop browser tests and OAuth verification as applicable. Record actual evidence in PROGRESS.md after each change. Distinguish branch code, merged, deployed and verified. Do not claim production readiness without evidence.
